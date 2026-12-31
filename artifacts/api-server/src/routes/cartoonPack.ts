// ── Cartoon packs and 2027 time capsules (New Year 2027) ──────────────────────
// See it free, pay to keep it.
//   1. onjjem.com/cartoon makes a free preview with our watermark (routes/cartoonify.ts).
//   2. They pay for 1, 3 or 5 cartoons. The one they've just seen is the first.
//   3. They land back on /cartoon?pack=<private id>: save it, add more photos,
//      or seal one in a time capsule with a note and a date.
//   4. On that date we email the cartoon and the note back to them.
// Clean pictures are only ever sent out for a pack Stripe says is paid.
import { Router } from "express";
import type { Request, Response } from "express";
import crypto from "node:crypto";
import sharp from "sharp";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { getUncachableStripeClient } from "../stripeClient";
import { generateCartoon, generateTogether, getCleanPreview, readTogether } from "./cartoonify";
import { sendRawEmail, sendAdminText } from "../email/mailer";
import { SITE, esc, p, button, codeBox, lightEmail, ukToday, ukHour, addDays, isDay, niceDay, personalTenPercent, clientIp, dailyLimit } from "../email/light";
import { logger } from "../lib/logger";

const router = Router();

// Prices in pence. Keep in step with onjjem.com/cartoon and the homepage.
export const PACKS: Record<number, number> = { 1: 199, 3: 499, 5: 699 };
const KEEP_DAYS = 60; // how long the download page works
const gbp = (pence: number) => "£" + (pence / 100).toFixed(2);
const packName = (n: number) => (n === 1 ? "Your cartoon" : `${n} cartoons`);
const STYLES = new Set(["", "royal", "storybook", "together"]); // together = two photos in one Storybook picture

type Pack = { id: string; session_id: string | null; size: number; used: number; status: string; email: string | null; amount: number };
type PackItem = { id: string; pack_id: string; style: string; image_b64: string; can_redraw: boolean; n: number };

let ready = false;
async function ensureTables(): Promise<void> {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS cartoon_packs (
      id         TEXT PRIMARY KEY,
      session_id TEXT UNIQUE,
      size       INTEGER NOT NULL,
      used       INTEGER NOT NULL DEFAULT 0,
      status     TEXT NOT NULL DEFAULT 'pending',
      email      TEXT,
      amount     INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at    TIMESTAMPTZ
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS cartoon_pack_items (
      id         TEXT PRIMARY KEY,
      pack_id    TEXT NOT NULL REFERENCES cartoon_packs(id) ON DELETE CASCADE,
      n          SERIAL,
      style      TEXT NOT NULL DEFAULT '',
      image_b64  TEXT NOT NULL,
      can_redraw BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS time_capsules (
      token      TEXT PRIMARY KEY,
      item_id    TEXT UNIQUE NOT NULL,
      email      TEXT NOT NULL,
      note       TEXT NOT NULL DEFAULT '',
      open_on    TEXT NOT NULL,
      image_b64  TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      sent_at    TIMESTAMPTZ,
      fails      INTEGER NOT NULL DEFAULT 0
    )`);
  ready = true;
}

const newId = () => crypto.randomBytes(18).toString("base64url");
const okId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{20,40}$/.test(v);
const packUrl = (id: string) => `${SITE}/cartoon?pack=${id}`;
const toJpeg = async (b64: string) =>
  (await sharp(Buffer.from(b64, "base64")).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer()).toString("base64");

async function getPack(id: string): Promise<Pack | null> {
  await ensureTables();
  return ((await db.execute(sql`SELECT * FROM cartoon_packs WHERE id = ${id}`)).rows[0] as unknown as Pack) ?? null;
}
async function getItems(packId: string): Promise<PackItem[]> {
  return (await db.execute(sql`SELECT id, pack_id, n, style, can_redraw FROM cartoon_pack_items WHERE pack_id = ${packId} ORDER BY n`)).rows as unknown as PackItem[];
}

// ── Pay ──────────────────────────────────────────────────────────────────────
const tooManyCheckouts = dailyLimit(25);

router.post("/cartoon-pack/checkout", async (req: Request, res: Response) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const size = Number(b.size);
  if (!PACKS[size]) { res.status(400).json({ error: "Please choose 1, 3 or 5 cartoons." }); return; }
  if (tooManyCheckouts(clientIp(req as any))) { res.status(429).json({ error: "Too many tries today. Please try again tomorrow." }); return; }
  const clean = typeof b.previewId === "string" && b.previewId ? getCleanPreview(b.previewId) : null;
  if (b.previewId && !clean) { res.status(410).json({ expired: true, error: "That preview has timed out. Make it again (it's free), then tap keep." }); return; }
  try {
    await ensureTables();
    const id = newId();
    const style = STYLES.has(String(b.style ?? "")) ? String(b.style ?? "") : "";
    await db.execute(sql`INSERT INTO cartoon_packs (id, size, used) VALUES (${id}, ${size}, ${clean ? 1 : 0})`);
    if (clean) await db.execute(sql`INSERT INTO cartoon_pack_items (id, pack_id, style, image_b64) VALUES (${newId()}, ${id}, ${style}, ${await toJpeg(clean.base64Image)})`);
    const stripe = await getUncachableStripeClient();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: PACKS[size], product_data: { name: `${packName(size)}: full quality, no watermark (digital download)` } } }],
      metadata: { sku: `cartoon-pack-${size}`, cartoon_pack: id },
      custom_text: { submit: { message: "Digital download, ready straight away. By paying you agree we start now, so it can't be cancelled afterwards. If a cartoon isn't right, email us and we'll redraw it or refund you." } },
      success_url: `${packUrl(id)}&paid=1`,
      cancel_url: `${SITE}/cartoon?back=1`,
    });
    await db.execute(sql`UPDATE cartoon_packs SET session_id = ${session.id} WHERE id = ${id}`);
    res.json({ url: session.url });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "cartoon pack checkout failed");
    res.status(500).json({ error: "Checkout didn't start. Please try again." });
  }
});

// Called by the Stripe webhook and by the download page, whichever comes first.
// Marks the pack paid once, and emails the customer and Owen once.
export async function confirmCartoonPack(sessionId: string): Promise<Pack | null> {
  await ensureTables();
  const stripe = await getUncachableStripeClient();
  const s = await stripe.checkout.sessions.retrieve(sessionId);
  const id = s.metadata?.cartoon_pack;
  if (!okId(id) || s.payment_status !== "paid") return null;
  const email = s.customer_details?.email ?? "";
  const amount = s.amount_total ?? 0;
  const first = (await db.execute(sql`
    UPDATE cartoon_packs SET status = 'paid', paid_at = NOW(), session_id = ${sessionId}, email = ${email}, amount = ${amount}
    WHERE id = ${id} AND status = 'pending' RETURNING *`)).rows[0] as unknown as Pack | undefined;
  if (!first) return getPack(id);

  const items = await getItems(id);
  const left = first.size - first.used;
  sendAdminText(`💷 Cartoon${first.size > 1 ? "s" : ""} sold: ${packName(first.size)}, ${gbp(amount)}`, `${email}\nNothing to do: it's a download, and they've been emailed their link.\nStripe: ${sessionId}`).catch(() => {});
  if (email) {
    let attachment: { filename: string; content: string }[] = [];
    if (items[0]) {
      const img = (await db.execute(sql`SELECT image_b64 FROM cartoon_pack_items WHERE id = ${items[0].id}`)).rows[0] as { image_b64: string } | undefined;
      if (img) attachment = [{ filename: "my-cartoon.jpg", content: img.image_b64 }];
    }
    sendRawEmail(email, first.size === 1 ? "Your cartoon is ready ✨" : `Your ${first.size} cartoons ✨`, lightEmail({
      preheader: "Save it, print it, or seal it in a time capsule.",
      heading: items.length ? "Your cartoon is ready" : "You're ready to go",
      body: p(items.length ? "It's attached to this email in full quality, with no watermark." : "Your payment went through. Now add your photos and we'll draw them.") +
        (left > 0 ? p(`<b>You have ${left} more to make.</b> Add your next photo whenever you like.`) : "") +
        button(packUrl(id), left > 0 ? "Add my next photo" : "Open my cartoon page") +
        p(`On that page you can also seal a cartoon in a time capsule: write a note, pick a date, and we'll send it back to you that day.`) +
        p(`<span style="font-size:14px;color:#5f6368">Keep this email. The link is private to you and works for ${KEEP_DAYS} days.</span>`),
      footer: "Something not right? Just reply and we'll redraw it or refund you.",
    }), { attachments: attachment }).catch((err) => logger.warn({ err }, "cartoon pack email failed"));
  }
  logger.info({ sessionId, size: first.size, amount }, "Cartoon pack paid");
  return first;
}

// ── The customer's private page ──────────────────────────────────────────────
async function paidPack(id: unknown): Promise<Pack | null> {
  if (!okId(id)) return null;
  let pack = await getPack(id);
  if (pack && pack.status === "pending" && pack.session_id) pack = (await confirmCartoonPack(pack.session_id)) ?? pack;
  return pack;
}
const mask = (e: string | null) => (e ? e.replace(/^(.{1,2}).*(@.*)$/, "$1•••$2") : "");

router.get("/cartoon-pack/:id", async (req: Request, res: Response) => {
  try {
    const pack = await paidPack(req.params.id);
    if (!pack) { res.status(404).json({ error: "We couldn't find those cartoons. The link works for 60 days." }); return; }
    if (pack.status !== "paid") { res.json({ paid: false }); return; }
    const items = await getItems(pack.id);
    const caps = items.length ? ((await db.execute(sql`SELECT item_id, open_on FROM time_capsules WHERE sent_at IS NULL AND item_id IN (${sql.join(items.map((i) => sql`${i.id}`), sql`, `)})`)).rows as { item_id: string; open_on: string }[]) : [];
    const today = ukToday();
    res.set("Cache-Control", "no-store").json({
      paid: true, size: pack.size, left: pack.size - pack.used, email: mask(pack.email), value: pack.amount / 100,
      items: items.map((i) => ({ id: i.id, style: i.style, canRedraw: i.can_redraw, sealed: caps.find((c) => c.item_id === i.id) ? niceDay(caps.find((c) => c.item_id === i.id)!.open_on, true) : null })),
      capsule: { min: addDays(today, 1), max: addDays(today, 366) },
    });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "cartoon pack page failed");
    res.status(500).json({ error: "Something went wrong. Please refresh the page." });
  }
});

router.get("/cartoon-pack/:id/image/:item", async (req: Request, res: Response) => {
  try {
    const pack = await paidPack(req.params.id);
    if (!pack || pack.status !== "paid" || !okId(req.params.item)) { res.status(404).send("Not found"); return; }
    const row = (await db.execute(sql`SELECT image_b64 FROM cartoon_pack_items WHERE id = ${req.params.item} AND pack_id = ${pack.id}`)).rows[0] as { image_b64: string } | undefined;
    if (!row) { res.status(404).send("Not found"); return; }
    res.set("Content-Type", "image/jpeg").set("Cache-Control", "private, max-age=3600");
    if (req.query.dl) res.set("Content-Disposition", 'attachment; filename="my-cartoon.jpg"');
    res.send(Buffer.from(row.image_b64, "base64"));
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "cartoon pack image failed");
    res.status(500).send("Something went wrong. Please try again.");
  }
});

// Draw the next photo in the pack, or redraw one once for free.
router.post("/cartoon-pack/:id/draw", async (req: Request, res: Response) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const m = /^data:(image\/[a-z+]+);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo ?? ""));
  if (!m || m[2].length > 12_000_000) { res.status(400).json({ error: "Please choose a photo (JPG or PNG)." }); return; }
  const together = readTogether(b); // two photos in one picture
  if (together && "error" in together) { res.status(400).json({ error: together.error }); return; }
  const style = together ? "together" : b.style !== "together" && STYLES.has(String(b.style ?? "")) ? String(b.style ?? "") : "";
  const redraw = okId(b.redraw) ? b.redraw : null;
  try {
    const pack = await paidPack(req.params.id);
    if (!pack || pack.status !== "paid") { res.status(402).json({ error: "We can't see a payment for this page yet." }); return; }

    // Take the credit first, so two taps can't use one credit twice. It's given back if drawing fails.
    const claim = redraw
      ? await db.execute(sql`UPDATE cartoon_pack_items SET can_redraw = FALSE WHERE id = ${redraw} AND pack_id = ${pack.id} AND can_redraw RETURNING id`)
      : await db.execute(sql`UPDATE cartoon_packs SET used = used + 1 WHERE id = ${pack.id} AND used < size RETURNING id`);
    if (!claim.rows.length) { res.status(409).json({ error: redraw ? "That one has already been redrawn." : "You've used all the cartoons in this pack." }); return; }
    const giveBack = () => redraw
      ? db.execute(sql`UPDATE cartoon_pack_items SET can_redraw = TRUE WHERE id = ${redraw}`)
      : db.execute(sql`UPDATE cartoon_packs SET used = GREATEST(used - 1, 0) WHERE id = ${pack.id}`);

    try {
      const out = together
        ? await generateTogether([{ data: m[2], mimeType: m[1] }, together.photo2], together.scene, together.details)
        : await generateCartoon(m[2], m[1], style || undefined);
      const id = newId();
      await db.execute(sql`INSERT INTO cartoon_pack_items (id, pack_id, style, image_b64, can_redraw) VALUES (${id}, ${pack.id}, ${style}, ${await toJpeg(out.base64Image)}, ${!redraw})`);
      res.json({ ok: true, item: id });
    } catch (err: any) {
      await giveBack();
      logger.warn({ err: err?.message ?? String(err) }, "cartoon pack drawing failed");
      res.status(err?.noImage ? 422 : 500).json({ error: err?.noImage ? "We couldn't draw that photo. Try a different one. You haven't used a cartoon." : "That didn't work. Please try again. You haven't used a cartoon." });
    }
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "cartoon pack draw failed");
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// ── Time capsule: a cartoon and a note, emailed back on the date they pick ────
router.post("/cartoon-pack/:id/capsule", async (req: Request, res: Response) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const note = String(b.note ?? "").replace(/[\u0000-\u0009\u000B-\u001F]/g, "").trim().slice(0, 500);
  const today = ukToday();
  if (!isDay(b.date) || b.date <= today || b.date > addDays(today, 366)) { res.status(400).json({ error: "Please pick a date between tomorrow and a year from now." }); return; }
  try {
    const pack = await paidPack(req.params.id);
    if (!pack || pack.status !== "paid" || !okId(b.item)) { res.status(404).json({ error: "We couldn't find that cartoon." }); return; }
    if (!pack.email) { res.status(400).json({ error: "We don't have an email address for this order." }); return; }
    const token = newId();
    const saved = await db.execute(sql`
      INSERT INTO time_capsules (token, item_id, email, note, open_on, image_b64)
      SELECT ${token}, i.id, ${pack.email}, ${note}, ${b.date}, i.image_b64 FROM cartoon_pack_items i WHERE i.id = ${b.item} AND i.pack_id = ${pack.id}
      ON CONFLICT (item_id) DO NOTHING RETURNING token`);
    if (!saved.rows.length) { res.status(409).json({ error: "That cartoon is already sealed." }); return; }
    const when = niceDay(b.date, true);
    sendRawEmail(pack.email, `Sealed until ${when} 🔒`, lightEmail({
      preheader: "Your time capsule is locked. No peeking.",
      heading: "Your time capsule is sealed",
      body: p(`We've locked away your cartoon and your note. They'll land in this inbox on <b>${esc(when)}</b>.`) + p("Nothing else to do. Just forget about it."),
      footer: `Changed your mind? <a href="${SITE}/api/time-capsule/delete?t=${token}" style="color:#5f6368">Delete this time capsule</a>`,
    })).catch((err) => logger.warn({ err }, "time capsule confirmation failed"));
    res.json({ ok: true, date: when });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "time capsule failed");
    res.status(500).json({ error: "That didn't save. Please try again." });
  }
});

const page = (title: string, text: string, form = "") => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | ONJJEM</title>
<body style="margin:0;font:17px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1a1a1a;text-align:center;padding:48px 20px"><h1 style="font-size:26px;margin:0 0 10px">${title}</h1><p style="max-width:440px;margin:0 auto 22px;color:#3c4043">${text}</p>${form}<p><a href="${SITE}" style="color:#d6304a">Back to onjjem.com</a></p></body></html>`;
router.get("/time-capsule/delete", (req: Request, res: Response) => {
  if (!okId(req.query.t)) { res.status(400).type("html").send(page("That link isn't complete", "Email us and we'll delete it for you.")); return; }
  res.type("html").send(page("Delete your time capsule?", "Your cartoon and note will be deleted and won't be sent.",
    `<form method="post" action="/api/time-capsule/delete?t=${req.query.t}"><button style="font:700 17px/1 inherit;font-family:inherit;background:#d6304a;color:#fff;border:0;border-radius:8px;padding:16px 28px;margin:0 0 22px;cursor:pointer">Yes, delete it</button></form>`));
});
router.post("/time-capsule/delete", async (req: Request, res: Response) => {
  await ensureTables();
  await db.execute(sql`DELETE FROM time_capsules WHERE token = ${String(req.query.t ?? "")}`);
  res.type("html").send(page("Deleted", "Your time capsule is gone and won't be sent."));
});

export function capsuleEmail(note: string, sealedOn: string, code: string, codeEnds: string) {
  return lightEmail({
    preheader: "From you, to you.",
    heading: "Your time capsule is open",
    body: p(`On ${esc(sealedOn)} you locked this away for today. Your cartoon is attached.`) +
      (note ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="background:#f7f6f4;border-radius:12px;padding:20px 22px"><div style="font-size:13px;color:#5f6368;margin:0 0 8px">Your note</div><div style="font-size:18px;line-height:1.6;color:#1a1a1a">${esc(note).replace(/\n/g, "<br>")}</div></td></tr></table>` : "") +
      p("Want it somewhere you'll see it every day? Put it on a canvas, mug or cushion.") +
      codeBox(code, `Enter it at checkout. One use, on orders of £25 or more, until ${esc(niceDay(codeEnds))}.`) +
      button(`${SITE}/?utm_source=capsule&utm_medium=email&utm_campaign=time_capsule`, "Put it on a gift"),
    footer: "You're getting this one email because you sealed a time capsule on onjjem.com. We've now deleted our copy.",
  });
}

// Runs every hour: opens the capsules that are due (8am to 8pm UK) and tidies up old packs.
export async function runTimeCapsules(now = new Date(), gap = 600): Promise<{ sent: number; failed: number }> {
  const out = { sent: 0, failed: 0 };
  await ensureTables();
  // Unpaid packs go after 7 days, paid ones after the promised 60. Sealed capsules keep their own copy.
  await db.execute(sql`DELETE FROM cartoon_packs WHERE (status = 'pending' AND created_at < NOW() - INTERVAL '7 days') OR paid_at < NOW() - make_interval(days => ${KEEP_DAYS})`);
  const hour = ukHour(now);
  if (hour < 8 || hour >= 20) return out;
  const today = ukToday(now);
  const due = (await db.execute(sql`SELECT token, email, note, open_on, created_at, fails FROM time_capsules WHERE sent_at IS NULL AND open_on <= ${today} AND fails < 5 ORDER BY created_at LIMIT 200`)).rows as unknown as { token: string; email: string; note: string; open_on: string; created_at: string; fails: number }[];
  for (const c of due) {
    const claim = (await db.execute(sql`UPDATE time_capsules SET sent_at = NOW() WHERE token = ${c.token} AND sent_at IS NULL RETURNING image_b64`)).rows[0] as { image_b64: string } | undefined;
    if (!claim) continue;
    try {
      const ends = addDays(today, 30);
      const code = await personalTenPercent("CAPS10", "time-capsule:" + c.token, ends);
      await sendRawEmail(c.email, "Your time capsule is open 🔓", capsuleEmail(c.note, niceDay(ukToday(new Date(c.created_at)), true), code, ends), { attachments: [{ filename: "my-cartoon.jpg", content: claim.image_b64 }] });
      await db.execute(sql`DELETE FROM time_capsules WHERE token = ${c.token}`); // sent, so our copy goes
      out.sent++;
    } catch (err) {
      out.failed++;
      await db.execute(sql`UPDATE time_capsules SET sent_at = NULL, fails = fails + 1 WHERE token = ${c.token}`);
      logger.warn({ err: err instanceof Error ? err.message : String(err) }, "time capsule not sent");
      if (c.fails + 1 >= 5) sendAdminText("⚠️ A time capsule couldn't be sent", `Tried 5 times.\n${c.email}\nDue ${c.open_on}`).catch(() => {});
    }
    if (gap) await new Promise((ok) => setTimeout(ok, gap));
  }
  if (out.sent || out.failed) logger.info(out, "Time capsules run");
  return out;
}

export default router;
