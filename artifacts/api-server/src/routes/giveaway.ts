import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { sendGiveawayConfirmation, sendGiveawayAdminEntry, giveawayPromoEmail, sendRawEmail, giveawayCartoonEmail, sendEmailWithAttachment, giveawayWinnerEmail, giveawayWinnerHeadsUpEmail, giveawayConsolationEmail } from "../email/mailer";
import { generateCartoon, addCornerBadge } from "./cartoonify";
import crypto from "node:crypto";
import { logger } from "../lib/logger";
import { getUncachableStripeClient } from "../stripeClient";

// Ignore spaces/case so a stray space in the Railway value still works
const normKey = (v: unknown) => String(v ?? "").replace(/\s+/g, "").toLowerCase();

// Giveaway, Oct 2026: free entry by web form (alongside comments on social posts).
// Closes Sun 1 Nov 2026, 8pm UK (20:00 UTC).
const router = Router();
const CLOSES = new Date("2026-11-01T20:00:00Z");
const ipHits = new Map<string, { day: string; n: number }>();

async function ensureTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS giveaway_entries (
      email      TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      pet_name   TEXT NOT NULL,
      country    TEXT NOT NULL,
      marketing  BOOLEAN NOT NULL DEFAULT FALSE,
      ip         TEXT,
      entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await db.execute(sql`ALTER TABLE giveaway_entries ADD COLUMN IF NOT EXISTS photo TEXT`);
  await db.execute(sql`ALTER TABLE giveaway_entries ADD COLUMN IF NOT EXISTS promo1_sent_at TIMESTAMPTZ`);
  await db.execute(sql`ALTER TABLE giveaway_entries ADD COLUMN IF NOT EXISTS promo2_sent_at TIMESTAMPTZ`);
  await db.execute(sql`ALTER TABLE giveaway_entries ADD COLUMN IF NOT EXISTS cartoon TEXT`);
  await db.execute(sql`ALTER TABLE giveaway_entries ADD COLUMN IF NOT EXISTS cartoon_sent_at TIMESTAMPTZ`);
}

router.post("/giveaway-entry", async (req: Request, res: Response) => {
  if (new Date() >= CLOSES) { res.status(410).json({ error: "Sorry, this giveaway has closed." }); return; }
  const b = (req.body ?? {}) as Record<string, unknown>;
  if (typeof b.website === "string" && b.website) { res.json({ ok: true }); return; } // honeypot
  const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const email = clean(b.email, 200).toLowerCase();
  const name = clean(b.name, 60);
  const petName = clean(b.petName, 60);
  const country = clean(b.country, 2).toUpperCase();
  const marketing = b.marketing === true;
  const adult = b.adult === true;
  // Optional pet photo: a JPEG data URL already shrunk in the browser (max ~4.5MB).
  let photo: string | null = null;
  if (typeof b.photo === "string" && b.photo) {
    const m = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.exec(b.photo);
    if (!m || b.photo.length > 4_500_000) { res.status(400).json({ error: "That photo couldn't be used. Please try a different one (or enter without a photo)." }); return; }
    photo = b.photo;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !petName) { res.status(400).json({ error: "Please fill in your name, who's in your photo and a valid email." }); return; }
  if (country !== "GB" && country !== "US") { res.status(400).json({ error: "The giveaway is open to the UK and the US only." }); return; }
  if (!adult) { res.status(400).json({ error: "You must be 18 or over to enter." }); return; }

  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const hit = ipHits.get(ip);
  const n = hit && hit.day === day ? hit.n + 1 : 1;
  ipHits.set(ip, { day, n });
  if (n > 5) { res.status(429).json({ error: "Too many entries from this device today." }); return; }

  try {
    await ensureTable();
    const ins = await db.execute(sql`
      INSERT INTO giveaway_entries (email, name, pet_name, country, marketing, ip, photo)
      VALUES (${email}, ${name}, ${petName}, ${country}, ${marketing}, ${ip}, ${photo})
      ON CONFLICT (email) DO NOTHING RETURNING email`);
    if (ins.rows.length === 0) { res.json({ ok: true, already: true }); return; }
    if (marketing) {
      await db.execute(sql`CREATE TABLE IF NOT EXISTS email_subscribers (email TEXT PRIMARY KEY, subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
      await db.execute(sql`INSERT INTO email_subscribers (email) VALUES (${email}) ON CONFLICT DO NOTHING`);
    }
    const cnt = await db.execute(sql`SELECT COUNT(*)::int AS n FROM giveaway_entries`);
    const total = Number((cnt.rows[0] as { n: number }).n);
    sendGiveawayConfirmation({ email, name, petName, marketing, country }).catch((err) => logger.warn({ err }, "giveaway confirmation failed"));
    sendGiveawayAdminEntry({ email, name, petName, country, marketing, total, photo }).catch((err) => logger.warn({ err }, "giveaway admin email failed"));
    logger.info({ total, country }, "Giveaway entry");
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "Giveaway entry failed");
    res.status(500).json({ error: "Something went wrong, please try again." });
  }
});

// Public: number of web-form entries (for the counter on the giveaway page).
let countCache = { at: 0, n: 0 };
router.get("/giveaway-count", async (_req: Request, res: Response) => {
  try {
    if (Date.now() - countCache.at > 30_000) {
      await ensureTable();
      const cnt = await db.execute(sql`SELECT COUNT(*)::int AS n FROM giveaway_entries`);
      countCache = { at: Date.now(), n: Number((cnt.rows[0] as { n: number }).n) };
    }
    res.set("Cache-Control", "public, max-age=30").json({ count: countCache.n });
  } catch { res.json({ count: 0 }); }
});

// Owner-only: count entries and pick a random winner.
// Needs Railway variable GIVEAWAY_KEY; visit /api/giveaway-draw?key=YOURKEY
router.get("/giveaway-draw", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    await ensureTable();
    const cnt = await db.execute(sql`SELECT COUNT(*)::int AS n FROM giveaway_entries`);
    const win = await db.execute(sql`SELECT name, email, pet_name, country, entered_at, (photo IS NOT NULL) AS has_photo FROM giveaway_entries ORDER BY random() LIMIT 1`);
    res.json({ totalEntries: (cnt.rows[0] as { n: number }).n, randomWinner: win.rows[0] ?? null, closed: new Date() >= CLOSES });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "error" });
  }
});


// Owner-only: give the £40 winner their Jemzcard and email it. Safe to open twice (won't resend).
// /api/giveaway-winner?key=YOURKEY&email=winner@example.com            -> preview only
// /api/giveaway-winner?key=YOURKEY&email=winner@example.com&send=1     -> make code + email
router.get("/giveaway-winner", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).send("Forbidden"); return; }
  const email = String(req.query.email || "").trim().toLowerCase();
  const page = (m: string) => res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:18px system-ui;padding:18px;max-width:640px;margin:auto">${m}</body>`);
  try {
    await ensureTable();
    const r = await db.execute(sql`SELECT name, email FROM giveaway_entries WHERE lower(email) = ${email} LIMIT 1`);
    const w = r.rows[0] as { name: string; email: string } | undefined;
    if (!w) { page("❌ No entry with that email."); return; }
    const code = "WIN40" + crypto.createHash("sha256").update(email + key).digest("hex").slice(0, 5).toUpperCase();
    const stripe = await getUncachableStripeClient();
    const found = await stripe.promotionCodes.list({ code, limit: 1 });
    if (found.data[0]) { page(`✅ Already done. ${w.name}'s code is <b>${code}</b> (email already sent, not sent again).`); return; }
    if (String(req.query.notify) === "1") {
      const m = giveawayWinnerHeadsUpEmail({ name: w.name });
      await sendRawEmail(w.email, m.subject, m.html);
      page(`✅ "You've won" email sent to ${w.name}. Come back on Wednesday and tap the gold button to send the £40 code.`);
      return;
    }
    if (String(req.query.send) !== "1") {
      const k = encodeURIComponent(String(req.query.key)), e = encodeURIComponent(email);
      page(`<h2>🎉 Winner: ${w.name}</h2><p>Tap below to create their £40 Jemzcard code and email it to them.</p><p><a href="/api/giveaway-winner?key=${k}&email=${e}&send=1" style="display:inline-block;background:#C9960C;color:#fff;padding:14px 26px;border-radius:12px;font-weight:800;text-decoration:none">Send £40 prize email</a></p><hr style="margin:26px 0"><p>Not ready to send the code yet? Tell them they've won first:</p><p><a href="/api/giveaway-winner?key=${k}&email=${e}&notify=1" style="display:inline-block;background:#12100B;color:#F5D78E;padding:14px 26px;border-radius:12px;font-weight:800;text-decoration:none">Send "You've won" email (no code)</a></p>`);
      return;
    }
    const coupon = await stripe.coupons.create({ amount_off: 4000, currency: "gbp", duration: "once", max_redemptions: 1, name: "ONJJEM Giveaway Winner (£40)" });
    try { await stripe.promotionCodes.create({ coupon: coupon.id, code, max_redemptions: 1 } as any); }
    catch { await stripe.promotionCodes.create({ promotion: { type: "coupon", coupon: coupon.id }, code, max_redemptions: 1 } as any); }
    const m = giveawayWinnerEmail({ name: w.name, code });
    await sendRawEmail(w.email, m.subject, m.html);
    page(`✅ Done! £40 code <b>${code}</b> created and emailed to ${w.name}.`);
  } catch (err) {
    page("❌ " + (err instanceof Error ? err.message : String(err)));
  }
});
// Owner-only: email the 15% thank-you code to runners-up who said yes to offers. Never sends twice to anyone.
// /api/giveaway-consolation?key=YOURKEY  -> preview;  &send=1 -> send
router.get("/giveaway-consolation", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).send("Forbidden"); return; }
  const page = (m: string) => res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:18px system-ui;padding:18px;max-width:640px;margin:auto">${m}</body>`);
  try {
    await ensureTable();
    await db.execute(sql`CREATE TABLE IF NOT EXISTS giveaway_mail_log (email TEXT NOT NULL, kind TEXT NOT NULL, sent_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (email, kind))`);
    const stripe = await getUncachableStripeClient();
    const winners = new Set<string>();
    const rows = (await db.execute(sql`SELECT e.name, e.email, e.country FROM giveaway_entries e WHERE e.marketing = TRUE AND NOT EXISTS (SELECT 1 FROM giveaway_mail_log l WHERE l.email = lower(e.email) AND l.kind = 'consolation')`)).rows as { name: string; email: string; country: string }[];
    for (const r of rows) {
      const wc = "WIN40" + crypto.createHash("sha256").update(r.email.toLowerCase() + key).digest("hex").slice(0, 5).toUpperCase();
      const f = await stripe.promotionCodes.list({ code: wc, limit: 1 });
      if (f.data[0]) winners.add(r.email.toLowerCase());
    }
    const todo = rows.filter((r) => !winners.has(r.email.toLowerCase()));
    if (String(req.query.send) !== "1") {
      const k = encodeURIComponent(String(req.query.key));
      page(`<h2>💛 Thank-you emails</h2><p><b>${todo.length}</b> people said yes to offers and haven't had this email yet (the winner is left out).</p><p>They'll get <b>15% off</b> with code <b>SORRY15</b> (until 30 Nov) and the Christmas giveaway link.</p>${todo.length ? `<p><a href="/api/giveaway-consolation?key=${k}&send=1" style="display:inline-block;background:#C9960C;color:#fff;padding:14px 26px;border-radius:12px;font-weight:800;text-decoration:none">Send ${todo.length} thank-you emails</a></p>` : "<p>✅ Nothing left to send.</p>"}`);
      return;
    }
    const found = await stripe.promotionCodes.list({ code: "SORRY15", limit: 1 });
    if (!found.data[0]) {
      const coupon = await stripe.coupons.create({ id: "SORRY15-COUPON", percent_off: 15, duration: "once", name: "Giveaway thank you: 15% off" }).catch(async () => stripe.coupons.retrieve("SORRY15-COUPON"));
      const exp = Math.floor(Date.parse("2026-12-01T00:00:00Z") / 1000);
      try { await stripe.promotionCodes.create({ coupon: coupon.id, code: "SORRY15", expires_at: exp } as any); }
      catch { await stripe.promotionCodes.create({ promotion: { type: "coupon", coupon: coupon.id }, code: "SORRY15", expires_at: exp } as any); }
    }
    let sent = 0; const failed: string[] = [];
    for (const r of todo) {
      try {
        const m = giveawayConsolationEmail({ name: r.name, code: "SORRY15", country: r.country });
        await sendRawEmail(r.email, m.subject, m.html);
        await db.execute(sql`INSERT INTO giveaway_mail_log (email, kind) VALUES (${r.email.toLowerCase()}, 'consolation') ON CONFLICT DO NOTHING`);
        sent++;
      } catch { failed.push(r.name); }
      await new Promise((ok) => setTimeout(ok, 600));
    }
    page(`✅ Sent ${sent} thank-you emails with code <b>SORRY15</b>.${failed.length ? `<br>❌ Failed: ${failed.join(", ")} (open this link again later to retry them).` : ""}`);
  } catch (err) {
    page("❌ " + (err instanceof Error ? err.message : String(err)));
  }
});

// Owner-only: list every web-form entry. /api/giveaway-entries?key=YOURKEY
router.get("/giveaway-entries", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).send("Forbidden: add ?key= with your GIVEAWAY_KEY"); return; }
  try {
    await ensureTable();
    const r = await db.execute(sql`SELECT name, email, pet_name, country, marketing, entered_at, (photo IS NOT NULL) AS has_photo FROM giveaway_entries ORDER BY entered_at`);
    const esc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
    const k = encodeURIComponent(String(req.query.key));
    const all = r.rows as any[];
    const rows = all.map((e, i) => `<tr><td>${i + 1}</td><td><b>${esc(e.name)}</b><br><small>${esc(e.email)}</small></td><td>${esc(e.country)}</td><td>${new Date(e.entered_at).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td>${e.marketing ? "✅" : "–"}</td><td>${e.has_photo ? `<a href="/api/giveaway-photo?key=${k}&email=${encodeURIComponent(e.email)}">📸 view</a>` : "–"}</td></tr>`).reverse().join("");
    const optIn = all.filter((e) => e.marketing).map((e) => String(e.email));
    const photos = all.filter((e) => e.has_photo).length;
    const today = new Date().toLocaleDateString("en-GB", { timeZone: "Europe/London" });
    const todayN = all.filter((e) => new Date(e.entered_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" }) === today).length;
    const us = all.filter((e) => e.country === "US").length;
    const box = (n: number | string, l: string) => `<div style="flex:1 1 30%;background:#f6f0fa;border-radius:12px;padding:10px;text-align:center"><div style="font-size:26px;font-weight:800">${n}</div><div style="font-size:13px;color:#555">${l}</div></div>`;
    const stats = `<div style="display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px">${box(all.length, "Total")}${box(todayN, "Today")}${box(optIn.length, "✅ Said yes to offers")}${box(photos, "📸 Uploaded a photo")}${box(all.length - us, "🇬🇧 UK")}${box(us, "🇺🇸 US")}</div>`;
    const list = `<details style="margin:0 0 14px"><summary style="font-weight:700;cursor:pointer">📧 Emails that said yes to offers (${optIn.length})</summary><textarea id=ol readonly style="width:100%;height:110px;margin-top:8px;font:13px monospace">${esc(optIn.join(", "))}</textarea><button onclick="navigator.clipboard.writeText(document.getElementById('ol').value);this.textContent='Copied ✓'" style="padding:10px 16px;border-radius:10px;border:0;background:#8E2DE2;color:#fff;font-weight:700">Copy all</button></details>`;
    res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Giveaway entries</title><body style="font:15px system-ui;padding:14px;max-width:760px;margin:auto"><h2>🎁 Giveaway entries: ${r.rows.length}</h2><p style="color:#666">Website form only. Add comment entrants from TikTok, Instagram and Facebook by hand. Newest at the top.</p>${stats}${list}<table style="border-collapse:collapse;width:100%" cellpadding=7 border=1><tr style="background:#f3f3f3"><th>#</th><th>Name</th><th>Country</th><th>Entered</th><th>Offers</th><th>Photo</th></tr>${rows}</table>`);
  } catch (err) {
    res.status(500).send(err instanceof Error ? err.message : "error");
  }
});

// Owner-only: view an entrant's pet photo. /api/giveaway-photo?key=YOURKEY&email=them@example.com
router.get("/giveaway-photo", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).json({ error: "Forbidden" }); return; }
  const email = String(req.query.email ?? "").trim().toLowerCase();
  const r = await db.execute(sql`SELECT photo FROM giveaway_entries WHERE email = ${email}`);
  const photo = (r.rows[0] as { photo?: string } | undefined)?.photo;
  if (!photo) { res.status(404).send("No photo"); return; }
  const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(photo);
  if (!m) { res.status(404).send("No photo"); return; }
  res.type(m[1]).send(Buffer.from(m[2], "base64"));
});



// ---- Follow-up offer email to entrants who opted in to offers ----
const unsubToken = (email: string) => crypto.createHmac("sha256", "onjjem-unsub:" + normKey(process.env.GIVEAWAY_KEY)).update(email.toLowerCase()).digest("hex").slice(0, 24);
const promoFor = (e: { name: string; email: string; country: string }) => {
  const em = encodeURIComponent(e.email);
  return giveawayPromoEmail({
    name: e.name, country: e.country,
    claimUrl: `https://onjjem.com/claim.html?e=${em}${e.country === "US" ? "&us=1" : ""}`,
    unsubUrl: `https://onjjem.com/api/unsubscribe?e=${em}&t=${unsubToken(e.email)}`,
  });
};
let promoRunning = false;

// Owner-only. ?mode=preview (default) shows the email + who gets it; mode=test sends one to EMAIL_ADMIN; mode=send emails everyone not yet sent.
router.get("/giveaway-promo", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).send("Forbidden"); return; }
  try {
    await ensureTable();
    const r = await db.execute(sql`SELECT name, email, country FROM giveaway_entries WHERE marketing = TRUE AND promo1_sent_at IS NULL ORDER BY entered_at`);
    const todo = r.rows as { name: string; email: string; country: string }[];
    const mode = String(req.query.mode || "preview");
    const k = encodeURIComponent(String(req.query.key));
    if (mode === "test") {
      const admin = process.env.EMAIL_ADMIN || "";
      const sample = todo.find((e) => e.country !== "US") || { name: "Owen", email: admin, country: "GB" };
      const m = promoFor({ ...sample, email: admin });
      await sendRawEmail(admin, "[TEST] " + m.subject, m.html);
      res.type("html").send(`<body style="font:17px system-ui;padding:20px">✅ Test email sent to <b>${admin}</b>. Check your inbox (and Spam).<br><br><a href="/api/giveaway-promo?key=${k}">← Back</a></body>`);
      return;
    }
    if (mode === "send") {
      if (promoRunning) { res.type("html").send(`<body style="font:17px system-ui;padding:20px">Already sending, please wait a minute and refresh.</body>`); return; }
      promoRunning = true;
      (async () => {
        let ok = 0;
        for (const e of todo) {
          try { const m = promoFor(e); await sendRawEmail(e.email, m.subject, m.html); await db.execute(sql`UPDATE giveaway_entries SET promo1_sent_at = NOW() WHERE email = ${e.email}`); ok++; }
          catch (err) { logger.warn({ err, email: e.email }, "promo email failed"); }
          await new Promise((r) => setTimeout(r, 700));
        }
        logger.info({ ok, total: todo.length }, "Giveaway promo sent");
        promoRunning = false;
      })();
      res.type("html").send(`<body style="font:17px system-ui;padding:20px">🚀 Sending to <b>${todo.length}</b> people now. It takes about ${Math.ceil(todo.length * 0.8)} seconds.<br><br>Refresh <a href="/api/giveaway-promo?key=${k}">this page</a> in a minute: "Still to send" should be 0. Anyone already sent is never emailed twice.</body>`);
      return;
    }
    const sample = promoFor(todo[0] || { name: "Owen", email: "you@example.com", country: "GB" });
    res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:16px system-ui;padding:14px;max-width:640px;margin:auto">
      <h2>📧 Giveaway offer email</h2><p><b>Still to send: ${todo.length}</b> people who ticked "send me offers" (UK ${todo.filter((e) => e.country !== "US").length}, US ${todo.filter((e) => e.country === "US").length}).</p>
      <p><a href="/api/giveaway-promo?key=${k}&mode=test" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#eee;color:#111;font-weight:700;text-decoration:none">1️⃣ Send a test to myself</a></p>
      <p><a href="/api/giveaway-promo?key=${k}&mode=send" onclick="return confirm('Send to ${todo.length} people now?')" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#8E2DE2;color:#fff;font-weight:700;text-decoration:none">2️⃣ Send to all ${todo.length} now</a></p>
      <p style="color:#666">Subject: <b>${sample.subject}</b></p><iframe srcdoc="${sample.html.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="width:100%;height:900px;border:1px solid #ddd;border-radius:12px"></iframe></body>`);
  } catch (err) {
    promoRunning = false;
    res.status(500).send(err instanceof Error ? err.message : "error");
  }
});

// ---- Second offer email: WINNER15 (15% off a cartoon blanket, until Mon 2 Nov) ----
const blanketEmailFor = (e: { name: string; email: string; country: string }) => {
  const us = e.country === "US";
  const first = (e.name || "there").trim().split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase()).replace(/[<>&]/g, "");
  const link = `https://onjjem.com${us ? "/us/blanket" : "/blanket"}?utm_source=email&utm_campaign=winner15`;
  const unsub = `https://onjjem.com/api/unsubscribe?e=${encodeURIComponent(e.email)}&t=${unsubToken(e.email)}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#222;line-height:1.6">
  <div style="background:#12100B;color:#fff;text-align:center;padding:18px;border-radius:12px 12px 0 0"><div style="font-size:11px;letter-spacing:.2em;color:#C9960C">UK FAMILY BUSINESS</div><div style="font-size:28px;font-weight:800;letter-spacing:.12em">ONJJEM</div></div>
  <div style="border:1px solid #eee;border-top:0;padding:22px;border-radius:0 0 12px 12px">
  <h2 style="margin:0 0 10px">A thank-you while you wait for the draw 🎁</h2>
  <p>Hi ${first}, thanks again for entering our giveaway! The winner is drawn on Mon 2 Nov and we'll email them that day.</p>
  <p>As a thank-you, here's <b>15% off your own cartoon photo blanket</b>: we turn your photo of your pet, kids or family into a cute cartoon and print it on a soft fleece blanket${us ? ", shipped free in the USA" : ", delivered free in the UK"}.</p>
  <p style="text-align:center;margin:20px 0"><span style="display:inline-block;border:2px dashed #E8287F;border-radius:10px;padding:10px 18px;font-size:20px;font-weight:800;color:#E8287F;letter-spacing:.08em">WINNER15</span><br><span style="font-size:13px;color:#666">Enter it at checkout. First order only, valid until Mon 2 Nov.</span></p>
  <p style="text-align:center"><a href="${link}" style="display:inline-block;background:#E8287F;color:#fff;font-weight:800;padding:14px 26px;border-radius:30px;text-decoration:none">See cartoon blankets →</a></p>
  <p style="font-size:12px;color:#888;margin-top:22px">You're getting this because you ticked "send me offers" when you entered. <a href="${unsub}" style="color:#888">Unsubscribe</a></p>
  </div></div>`;
  return { subject: "A thank-you while you wait for the draw 🎁 15% off", html };
};
let promo2Running = false;
router.get("/giveaway-promo2", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).send("Forbidden"); return; }
  try {
    await ensureTable();
    const r = await db.execute(sql`SELECT name, email, country FROM giveaway_entries WHERE marketing = TRUE AND promo2_sent_at IS NULL ORDER BY entered_at`);
    const todo = r.rows as { name: string; email: string; country: string }[];
    const mode = String(req.query.mode || "preview");
    const k = encodeURIComponent(String(req.query.key));
    if (mode === "test") {
      const admin = process.env.EMAIL_ADMIN || "";
      const m = blanketEmailFor({ name: "Owen", email: admin, country: "GB" });
      await sendRawEmail(admin, "[TEST] " + m.subject, m.html);
      res.type("html").send(`<body style="font:17px system-ui;padding:20px">✅ Test email sent to <b>${admin}</b>. Check your inbox (and Spam).<br><br><a href="/api/giveaway-promo2?key=${k}">← Back</a></body>`);
      return;
    }
    if (mode === "send") {
      if (promo2Running) { res.type("html").send(`<body style="font:17px system-ui;padding:20px">Already sending, please wait a minute and refresh.</body>`); return; }
      promo2Running = true;
      (async () => {
        for (const e of todo) {
          try { const m = blanketEmailFor(e); await sendRawEmail(e.email, m.subject, m.html); await db.execute(sql`UPDATE giveaway_entries SET promo2_sent_at = NOW() WHERE email = ${e.email}`); }
          catch (err) { logger.warn({ err, email: e.email }, "promo2 email failed"); }
          await new Promise((r) => setTimeout(r, 700));
        }
        promo2Running = false;
      })();
      res.type("html").send(`<body style="font:17px system-ui;padding:20px">🚀 Sending to <b>${todo.length}</b> people now (about ${Math.ceil(todo.length * 0.8)} seconds).<br><br>Refresh <a href="/api/giveaway-promo2?key=${k}">this page</a> in a minute: "Still to send" should be 0. Nobody is emailed twice.</body>`);
      return;
    }
    const sample = blanketEmailFor(todo[0] || { name: "Owen", email: "you@example.com", country: "GB" });
    res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:16px system-ui;padding:14px;max-width:640px;margin:auto">
      <h2>📧 WINNER15 blanket email</h2><p><b>Still to send: ${todo.length}</b> people who ticked "send me offers" (UK ${todo.filter((e) => e.country !== "US").length}, US ${todo.filter((e) => e.country === "US").length}).</p>
      <p><a href="/api/giveaway-promo2?key=${k}&mode=test" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#eee;color:#111;font-weight:700;text-decoration:none">1️⃣ Send a test to myself</a></p>
      <p><a href="/api/giveaway-promo2?key=${k}&mode=send" onclick="return confirm('Send to ${todo.length} people now?')" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#8E2DE2;color:#fff;font-weight:700;text-decoration:none">2️⃣ Send to all ${todo.length} now</a></p>
      <p style="color:#666">Subject: <b>${sample.subject}</b></p><iframe srcdoc="${sample.html.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="width:100%;height:760px;border:1px solid #ddd;border-radius:12px"></iframe></body>`);
  } catch (err) {
    promo2Running = false;
    res.status(500).send(err instanceof Error ? err.message : "error");
  }
});

// One-click unsubscribe from offer emails.
router.get("/unsubscribe", async (req: Request, res: Response) => {
  const email = String(req.query.e || "").toLowerCase().trim();
  if (!email || String(req.query.t || "") !== unsubToken(email)) { res.status(400).send("This unsubscribe link isn't valid. Email onjjemgifts@gmail.com and we'll remove you."); return; }
  try {
    await ensureTable();
    await db.execute(sql`UPDATE giveaway_entries SET marketing = FALSE WHERE LOWER(email) = ${email}`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS email_subscribers (email TEXT PRIMARY KEY, subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await db.execute(sql`DELETE FROM email_subscribers WHERE LOWER(email) = ${email}`);
    res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:17px system-ui;padding:30px;text-align:center"><h2>You're unsubscribed</h2><p>We won't send you any more offers. You're still in the giveaway draw.</p><p><a href="https://onjjem.com">onjjem.com</a></p></body>`);
  } catch (err) {
    res.status(500).send("Something went wrong. Email onjjemgifts@gmail.com and we'll remove you.");
  }
});


// ---- Free cartoon email for entrants who uploaded a photo ----
const imgToken = (email: string) => crypto.createHmac("sha256", "onjjem-cimg:" + normKey(process.env.GIVEAWAY_KEY)).update(email.toLowerCase()).digest("hex").slice(0, 24);
let cartoonRunning = false;
let cartoonLog = "";

async function makeAndSendCartoon(e: { name: string; email: string; country: string; photo: string }, to: string): Promise<void> {
  const m = /^data:(image\/[a-z+]+);base64,(.*)$/s.exec(e.photo || "");
  if (!m) throw new Error("photo not readable");
  const raw = await generateCartoon(m[2], m[1]);
  let out: { base64Image: string; mimeType: string } = raw;
  try { out = await addCornerBadge(raw.base64Image); } catch (err) { logger.warn({ err }, "corner badge failed, sending plain cartoon"); }
  const dataUrl = `data:${out.mimeType};base64,${out.base64Image}`;
  await db.execute(sql`UPDATE giveaway_entries SET cartoon = ${dataUrl} WHERE email = ${e.email}`);
  const em = encodeURIComponent(e.email);
  const mail = giveawayCartoonEmail({
    name: e.name, country: e.country,
    imgUrl: `https://onjjem.com/api/giveaway-cartoon-img?e=${em}&t=${imgToken(e.email)}`,
    claimUrl: `https://onjjem.com/claim.html?e=${em}${e.country === "US" ? "&us=1" : ""}`,
  });
  const ext = out.mimeType.includes("png") ? "png" : "jpg";
  await sendEmailWithAttachment(to, (to === e.email ? "" : "[TEST] ") + mail.subject, mail.html, `my-cartoon.${ext}`, out.base64Image);
}

router.get("/giveaway-cartoon-img", async (req: Request, res: Response) => {
  const email = String(req.query.e || "").toLowerCase().trim();
  if (!email || String(req.query.t || "") !== imgToken(email)) { res.status(404).end(); return; }
  try {
    const r = await db.execute(sql`SELECT cartoon FROM giveaway_entries WHERE LOWER(email) = ${email}`);
    const c = (r.rows[0] as { cartoon?: string } | undefined)?.cartoon;
    const m = c ? /^data:(image\/[a-z+]+);base64,(.*)$/s.exec(c) : null;
    if (!m) { res.status(404).end(); return; }
    res.set("Content-Type", m[1]).set("Cache-Control", "public, max-age=604800").send(Buffer.from(m[2], "base64"));
  } catch { res.status(500).end(); }
});

// Owner-only. preview (default) / test (first entrant's cartoon sent to EMAIL_ADMIN) / send (everyone not yet sent).
router.get("/giveaway-cartoons", async (req: Request, res: Response) => {
  const key = normKey(process.env.GIVEAWAY_KEY);
  if (!key || normKey(req.query.key) !== key) { res.status(403).send("Forbidden"); return; }
  const k = encodeURIComponent(String(req.query.key));
  const page = (inner: string) => res.type("html").send(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:17px system-ui;padding:18px;max-width:640px;margin:auto">${inner}</body>`);
  try {
    await ensureTable();
    const r = await db.execute(sql`SELECT name, email, country, photo FROM giveaway_entries WHERE photo IS NOT NULL AND cartoon_sent_at IS NULL ORDER BY entered_at`);
    const todo = r.rows as { name: string; email: string; country: string; photo: string }[];
    const mode = String(req.query.mode || "preview");
    if (mode === "test") {
      if (!todo.length) { page(`Nobody left to send to.`); return; }
      const admin = process.env.EMAIL_ADMIN || "";
      cartoonLog = "🎨 Your artwork is on the easel… sketching, colouring and adding the sparkle.";
      makeAndSendCartoon(todo[0], admin)
        .then(() => { cartoonLog = `✅ Test sent to ${admin} (${todo[0].name}'s photo). Check Yahoo + Spam.`; })
        .catch((err) => { cartoonLog = `❌ Test failed: ${err instanceof Error ? err.message : String(err)}`; logger.warn({ err }, "cartoon test failed"); });
      page(`<div style="text-align:center;padding-top:30px"><div style="font-size:64px">🎨</div><h2>Your artwork is on the easel…</h2><p id=st style="font-size:19px;color:#8E2DE2;font-weight:700">Sketching the outline ✏️</p><p style="color:#666">One-of-a-kind cartoons take about 30 seconds. This page checks by itself.</p></div><script>var m=["Sketching the outline ✏️","Mixing the colours 🎨","Painting the details 🖌️","Adding the sparkle ✨","Framing your masterpiece 🖼️","Popping it in the post 💌"],i=0;setInterval(function(){i=Math.min(i+1,m.length-1);document.getElementById("st").textContent=m[i]},5000);setTimeout(function(){location.href="/api/giveaway-cartoons?key=${k}"},35000)</script>`);
      return;
    }
    if (mode === "send") {
      if (cartoonRunning) { page(`Already sending… ${cartoonLog}<br><br><a href="/api/giveaway-cartoons?key=${k}">Refresh</a>`); return; }
      cartoonRunning = true; cartoonLog = `0 of ${todo.length} done`;
      (async () => {
        let ok = 0, fail = 0;
        for (const e of todo) {
          try { await makeAndSendCartoon(e, e.email); await db.execute(sql`UPDATE giveaway_entries SET cartoon_sent_at = NOW() WHERE email = ${e.email}`); ok++; }
          catch (err) { fail++; logger.warn({ err, email: e.email }, "giveaway cartoon failed"); }
          cartoonLog = `${ok} sent, ${fail} failed, of ${todo.length}`;
          await new Promise((r) => setTimeout(r, 1500));
        }
        logger.info({ ok, fail }, "Giveaway cartoons done");
        cartoonRunning = false;
      })();
      page(`<div style="text-align:center;padding-top:30px"><div style="font-size:64px">🖼️</div><h2>The studio is busy!</h2><p style="font-size:19px;color:#8E2DE2;font-weight:700">Hand-crafting ${todo.length} one-of-a-kind cartoons ✨</p><p style="color:#666">About ${Math.ceil(todo.length * 18 / 60)} minutes. You can close this page, it carries on by itself. Nobody gets it twice.</p><p><a href="/api/giveaway-cartoons?key=${k}">Check progress</a></p></div><script>setTimeout(function(){location.href="/api/giveaway-cartoons?key=${k}"},60000)</script>`);
      return;
    }
    page(`<h2>🎨 Free cartoon email</h2><p><b>Still to send: ${todo.length}</b> entrants who uploaded a photo.${cartoonRunning ? `<br>🖌️ In the studio: ${cartoonLog}` : (cartoonLog ? `<br><b>Status:</b> ${cartoonLog}` : "")}</p>
      <p><a href="/api/giveaway-cartoons?key=${k}&mode=test" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#eee;color:#111;font-weight:700;text-decoration:none">1️⃣ Send a test to myself (takes ~20 sec)</a></p>
      <p><a href="/api/giveaway-cartoons?key=${k}&mode=send" onclick="return confirm('Make and send ${todo.length} cartoons now?')" style="display:block;text-align:center;padding:14px;border-radius:12px;background:#8E2DE2;color:#fff;font-weight:700;text-decoration:none">2️⃣ Send to all ${todo.length} now</a></p>
      <p style="color:#666">Each person gets their own photo turned into a cartoon, shown in the email and attached, with a "Put it on a gift" button. Costs a few pence each in Google credit.</p>`);
  } catch (err) {
    res.status(500).send(err instanceof Error ? err.message : "error");
  }
});

export default router;
