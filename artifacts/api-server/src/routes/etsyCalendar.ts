// Calendar orders already paid for on Etsy (Jan 2027).
//
// One link for every buyer: onjjem.com/etsy-calendar. The buyer gives their Etsy
// order number, delivery address and photos. NOTHING is printed or charged here.
// The upload is held and the owner gets an email with a private review link; only
// the "Send to print" button on that page places the print order. So a stranger
// who finds the link can never get a free calendar.

import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import { logger } from "../lib/logger";
import { fulfilOrder, ensureFulfilmentTable } from "../fulfilment/prodigi";
import { sendAdminText } from "../email/mailer";
import { clientIp, dailyLimit } from "../email/light";

const router: IRouter = Router();
const SITE = "https://onjjem.com";
const MONTHS = ["Cover", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const overIp = dailyLimit(8);
const overAll = dailyLimit(60);

type Addr = { name: string; line1: string; line2?: string; city: string; postal_code: string; country: "GB" };
type Row = { token: string; order_no: string; address: string; chosen: number; status: string; created_at: string };

let ready = false;
async function ensureTables(): Promise<void> {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS etsy_calendar_orders (
      token      TEXT PRIMARY KEY,
      order_no   TEXT NOT NULL,
      address    TEXT NOT NULL,
      chosen     INTEGER NOT NULL,
      status     TEXT NOT NULL DEFAULT 'waiting',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS etsy_calendar_pages (
      token TEXT NOT NULL REFERENCES etsy_calendar_orders(token) ON DELETE CASCADE,
      n     INTEGER NOT NULL,
      photo TEXT NOT NULL,
      PRIMARY KEY (token, n)
    )`);
  // One Etsy order can only ever be sent to print once.
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS etsy_calendar_once ON etsy_calendar_orders (order_no) WHERE status IN ('sending', 'sent')`);
  ready = true;
}

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

router.post("/etsy-calendar", async (req: Request, res: Response) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const orderNo = text(b.orderNumber, 20).replace(/[#\s]/g, "");
  const addr: Addr = {
    name: text(b.name, 80),
    line1: text(b.line1, 100),
    line2: text(b.line2, 100) || undefined,
    city: text(b.town, 60),
    postal_code: text(b.postcode, 10).toUpperCase(),
    country: "GB",
  };
  const fail = (error: string, code = 400) => { res.status(code).json({ error }); };
  if (!/^\d{8,14}$/.test(orderNo)) return fail("Please enter your Etsy order number. It's the number on your Etsy receipt.");
  if (addr.name.length < 2 || addr.line1.length < 3 || addr.city.length < 2) return fail("Please fill in your name, address and town.");
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(addr.postal_code)) return fail("Please check your postcode. We post to UK addresses only.");
  // 13 places: cover, then January to December. An empty place is null.
  const slots = Array.isArray(b.photos) ? b.photos.slice(0, 13) : [];
  const given = slots.map((p) => (typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p) && p.length < 3_000_000 ? p : null));
  const got = given.filter((p): p is string => !!p);
  if (!got.length) return fail("Please add your photos.");
  if (overIp(clientIp(req)) || overAll("all")) return fail("Too many uploads today. Please send us a message on Etsy.", 429);

  try {
    await ensureTables();
    const done = await db.execute(sql`SELECT 1 FROM etsy_calendar_orders WHERE order_no = ${orderNo} AND status IN ('sending', 'sent') LIMIT 1`);
    if (done.rows.length) return fail("This order is already being made. Please send us a message on Etsy if something needs changing.", 409);

    // Empty places repeat the photos in order, the same as on the website.
    const pages: string[] = [];
    try {
      for (let i = 0; i < 13; i++) {
        const src = given[i] ?? got[i % got.length];
        const jpg = await sharp(Buffer.from(src.slice(src.indexOf(",") + 1), "base64")).rotate().jpeg({ quality: 90 }).toBuffer();
        pages.push("data:image/jpeg;base64," + jpg.toString("base64"));
      }
    } catch {
      return fail("One of your photos couldn't be opened. Please try a different one.");
    }

    await db.execute(sql`DELETE FROM etsy_calendar_orders WHERE created_at < NOW() - INTERVAL '90 days'`);
    const token = crypto.randomBytes(24).toString("base64url");
    const chosen = got.length;
    await db.execute(sql`INSERT INTO etsy_calendar_orders (token, order_no, address, chosen) VALUES (${token}, ${orderNo}, ${JSON.stringify(addr)}, ${chosen})`);
    for (let i = 0; i < pages.length; i++) await db.execute(sql`INSERT INTO etsy_calendar_pages (token, n, photo) VALUES (${token}, ${i}, ${pages[i]})`);

    const told = await sendAdminText(
      `📅 Etsy calendar photos received: order ${orderNo}`,
      `Check this is a real paid order in your Etsy shop, and the address matches.\n\nThen open this private page to see the photos and send it to print:\n${SITE}/api/etsy-calendar/review/${token}\n\nNothing is printed until you press the button. Don't share that link.`,
    );
    // If the owner can't be told, don't let the buyer think it has arrived.
    if (!told) {
      await db.execute(sql`DELETE FROM etsy_calendar_orders WHERE token = ${token}`);
      return fail("Sorry, that didn't send. Please try again, or send us a message on Etsy.", 503);
    }
    logger.info({ orderNo, chosen }, "Etsy calendar photos held for approval");
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "etsy-calendar upload failed");
    fail("Sorry, that didn't send. Please try again.", 500);
  }
});

// ── The owner's private review page ──────────────────────────────────────────

const shell = (title: string, body: string) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title>
<style>body{font-family:-apple-system,Arial,sans-serif;max-width:640px;margin:0 auto;padding:16px;color:#1a1a1a;line-height:1.5}img{width:100%;border-radius:8px;display:block}.g{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0}figure{margin:0}figcaption{font-size:13px;color:#5f6368}button{display:block;width:100%;padding:16px;border-radius:12px;font-size:17px;font-weight:700;border:2px solid #1c1c1e;margin:10px 0}.p{background:#1c1c1e;color:#fff}.r{background:#fff;color:#1c1c1e}.w{background:#fff3d6;padding:10px 12px;border-radius:10px}</style></head><body><h2>${esc(title)}</h2>${body}</body></html>`;

async function getRow(token: string): Promise<Row | null> {
  await ensureTables();
  if (!/^[\w-]{30,40}$/.test(token)) return null;
  const r = await db.execute(sql`SELECT * FROM etsy_calendar_orders WHERE token = ${token}`);
  return (r.rows[0] as unknown as Row) ?? null;
}
async function getPages(token: string): Promise<string[]> {
  const r = await db.execute(sql`SELECT photo FROM etsy_calendar_pages WHERE token = ${token} ORDER BY n`);
  return (r.rows as { photo: string }[]).map((x) => x.photo);
}
const show = (res: Response, code: number, title: string, body: string) => {
  res.status(code).set("Cache-Control", "no-store").type("html").send(shell(title, body));
};

router.get("/etsy-calendar/review/:token", async (req: Request, res: Response) => {
  try {
    const row = await getRow(String(req.params.token));
    if (!row) return show(res, 404, "Not found", "<p>This link isn't valid.</p>");
    const a = JSON.parse(row.address) as Addr;
    const pages = await getPages(row.token);
    let figs = "";
    let small = 0;
    for (let i = 0; i < pages.length; i++) {
      const buf = Buffer.from(pages[i].slice(pages[i].indexOf(",") + 1), "base64");
      const meta = await sharp(buf).metadata();
      const low = Math.max(meta.width ?? 0, meta.height ?? 0) < 1400;
      if (low) small++;
      const thumb = await sharp(buf).resize(480, 340, { fit: "cover" }).jpeg({ quality: 70 }).toBuffer();
      figs += `<figure><img src="data:image/jpeg;base64,${thumb.toString("base64")}" alt=""><figcaption>${MONTHS[i]}${low ? " · small photo" : ""}</figcaption></figure>`;
    }
    const other = await db.execute(sql`SELECT COUNT(*)::int AS n FROM etsy_calendar_orders WHERE order_no = ${row.order_no} AND token <> ${row.token}`);
    const more = Number((other.rows[0] as { n: number }).n);
    const state = row.status === "sent" ? '<p class="w">Already sent to print.</p>'
      : row.status === "sending" ? '<p class="w">Being sent now. Refresh in a minute.</p>'
      : row.status === "rejected" ? '<p class="w">You deleted this one.</p>'
      : `${row.status === "failed" ? '<p class="w">The printer refused it last time. Check Prodigi has no order for it before trying again.</p>' : ""}
<form method="post" onsubmit="return confirm('Send this calendar to print? You will be charged for it.')"><input type="hidden" name="action" value="print"><button class="p">Send to print</button></form>
<form method="post" onsubmit="return confirm('Delete this upload?')"><input type="hidden" name="action" value="reject"><button class="r">Delete, don't print</button></form>`;
    show(res, 200, `Etsy order ${row.order_no}`,
      `<p class="w">Check Etsy shows this order as paid, and the address matches.</p>
<p><b>${esc(a.name)}</b><br>${esc(a.line1)}<br>${a.line2 ? esc(a.line2) + "<br>" : ""}${esc(a.city)}<br>${esc(a.postal_code)}</p>
<p>${row.chosen} of 13 pictures chosen${row.chosen < 13 ? ", the rest repeat" : ""}.${small ? ` ${small} page(s) use a small photo and may print soft.` : ""}${more ? ` <b>There are ${more} other upload(s) for this order number.</b>` : ""}</p>
<div class="g">${figs}</div>${state}`);
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "etsy-calendar review failed");
    show(res, 500, "Something went wrong", "<p>Please try the link again.</p>");
  }
});

router.post("/etsy-calendar/review/:token", async (req: Request, res: Response) => {
  try {
    const row = await getRow(String(req.params.token));
    if (!row) return show(res, 404, "Not found", "<p>This link isn't valid.</p>");
    const action = (req.body as { action?: string })?.action;
    if (action === "reject") {
      const r = await db.execute(sql`UPDATE etsy_calendar_orders SET status = 'rejected' WHERE token = ${row.token} AND status IN ('waiting', 'failed') RETURNING token`);
      if (r.rows.length) await db.execute(sql`DELETE FROM etsy_calendar_pages WHERE token = ${row.token}`);
      return show(res, 200, r.rows.length ? "Deleted" : "Nothing changed", "<p>Nothing was sent to print by this.</p>");
    }
    if (action !== "print") return show(res, 400, "Nothing changed", "<p>Please use the buttons on the review page.</p>");

    // Claim it first, so two taps (or two uploads of one order) can't print twice.
    let claimed = false;
    try {
      const r = await db.execute(sql`UPDATE etsy_calendar_orders SET status = 'sending' WHERE token = ${row.token} AND status IN ('waiting', 'failed') RETURNING token`);
      claimed = r.rows.length > 0;
    } catch { claimed = false; }
    if (!claimed) return show(res, 409, "Not sent again", "<p>This Etsy order has already been sent to print, or was deleted.</p>");

    const pages = await getPages(row.token);
    const a = JSON.parse(row.address) as Addr;
    const ref = `etsy-${row.order_no}`;
    let outcome = "failed";
    let why = "";
    try {
      await ensureFulfilmentTable();
      await fulfilOrder({
        stripeSessionId: ref, stripePaymentIntentId: null, sku: "calendar-a4", customerEmail: "",
        shippingAddress: a, photoBase64: pages[0], pagePhotos: pages, amountPaid: 0, currency: "gbp",
      });
      const q = await db.execute(sql`SELECT status, error FROM fulfilment_queue WHERE stripe_session = ${ref}`);
      const got = q.rows[0] as { status?: string; error?: string } | undefined;
      outcome = got?.status === "fulfilled" ? "sent" : "failed";
      why = outcome === "sent" ? "" : got?.error || "The print service isn't connected.";
    } catch (err) {
      why = err instanceof Error ? err.message : String(err);
    }
    await db.execute(sql`UPDATE etsy_calendar_orders SET status = ${outcome} WHERE token = ${row.token}`);
    if (outcome !== "sent") return show(res, 502, "Not sent to print", `<p>${esc(why.slice(0, 300))}</p><p><a href="">Back to the order</a></p>`);
    await db.execute(sql`DELETE FROM etsy_calendar_pages WHERE token = ${row.token}`);
    show(res, 200, "Sent to print ✓", `<p>Etsy order ${esc(row.order_no)} is on its way to the printer. Mark it as dispatched in Etsy once it ships.</p>`);
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, "etsy-calendar approve failed");
    show(res, 500, "Something went wrong", "<p>Please check Prodigi before trying again.</p>");
  }
});

export default router;
