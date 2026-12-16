// "Buy now, add your photo later" (Dec 2026).
//
// A customer can pay without a photo. The paid order is held here (not sent to
// Prodigi) and they get an email link back to the product page, where they add
// their photo exactly as they would before paying. When the photo arrives the
// held order is sent to Prodigi as normal.
//
// No photo after 2 days: reminder. After 7 days: last reminder. After 14 days:
// the order is cancelled and refunded in full automatically.

import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "../lib/logger";
import { fulfilOrder, type FulfilmentAddress } from "./prodigi";
import { sendPhotoLaterEmail, sendAdminText } from "../email/mailer";
import { getUncachableStripeClient } from "../stripeClient";

const SITE = "https://onjjem.com";

let tableReady = false;
export async function ensurePhotoLaterTable(): Promise<void> {
  if (tableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS photo_later_orders (
      token              TEXT PRIMARY KEY,
      session_id         TEXT UNIQUE NOT NULL,
      payment_intent     TEXT,
      sku                TEXT NOT NULL,
      product_name       TEXT NOT NULL,
      email              TEXT NOT NULL,
      customer_name      TEXT,
      shipping_json      TEXT NOT NULL,
      amount_paid        INTEGER NOT NULL,
      currency           TEXT NOT NULL,
      express            BOOLEAN NOT NULL DEFAULT FALSE,
      overnight          BOOLEAN NOT NULL DEFAULT FALSE,
      page               TEXT NOT NULL,
      status             TEXT NOT NULL DEFAULT 'waiting',
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reminder1_at       TIMESTAMPTZ,
      reminder2_at       TIMESTAMPTZ,
      photo_at           TIMESTAMPTZ,
      refunded_at        TIMESTAMPTZ
    )
  `);
  tableReady = true;
}

// Product pages are paths like "/mug" or "/us/blanket". Anything else goes to the homepage.
export function cleanPage(page: unknown): string {
  const s = String(page || "");
  return /^\/[a-z0-9/._-]{0,80}$/i.test(s) && !s.includes("//") && !s.includes("..") ? s : "/";
}

function uploadUrl(page: string, token: string): string {
  return `${SITE}${page}?addphoto=${token}#order`;
}

type Row = {
  token: string; session_id: string; payment_intent: string | null; sku: string; product_name: string;
  email: string; customer_name: string | null; shipping_json: string; amount_paid: number; currency: string;
  express: boolean; overnight: boolean; page: string; status: string;
};

// Called from the Stripe webhook instead of sending the order to Prodigi.
// Safe to call twice for the same payment (Stripe retries webhooks).
export async function holdForPhoto(o: {
  sessionId: string; paymentIntent: string | null; sku: string; productName: string; email: string;
  customerName: string; shippingAddress: FulfilmentAddress; amountPaid: number; currency: string;
  express: boolean; overnight: boolean; page: string;
}): Promise<void> {
  await ensurePhotoLaterTable();
  const token = crypto.randomBytes(18).toString("base64url");
  const ins = await db.execute(sql`
    INSERT INTO photo_later_orders
      (token, session_id, payment_intent, sku, product_name, email, customer_name, shipping_json, amount_paid, currency, express, overnight, page)
    VALUES (${token}, ${o.sessionId}, ${o.paymentIntent}, ${o.sku}, ${o.productName}, ${o.email}, ${o.customerName},
            ${JSON.stringify(o.shippingAddress)}, ${o.amountPaid}, ${o.currency}, ${o.express}, ${o.overnight}, ${cleanPage(o.page)})
    ON CONFLICT (session_id) DO NOTHING
    RETURNING token
  `);
  if (!ins.rows.length) {
    logger.info({ sessionId: o.sessionId }, "Photo-later order already held (webhook retry)");
    return;
  }
  const isUSD = o.currency.toLowerCase() === "usd";
  const url = uploadUrl(cleanPage(o.page), token);
  await Promise.allSettled([
    o.email
      ? sendPhotoLaterEmail({ kind: "link", customerEmail: o.email, customerName: o.customerName, productName: o.productName, uploadUrl: url, isUSD })
      : Promise.resolve(),
    sendAdminText(
      `📸 New order WAITING FOR PHOTO: ${o.productName}`,
      `Paid: ${isUSD ? "$" : "£"}${(o.amountPaid / 100).toFixed(2)}\nCustomer: ${o.customerName} <${o.email}>\nSKU: ${o.sku}\nStripe: ${o.sessionId}\n\n` +
      `They chose "add photo later". Nothing goes to Prodigi until they upload it.\n` +
      `Reminders go on day 2 and day 7; it refunds itself on day 14.\nTheir upload link: ${url}`,
    ),
  ]);
  logger.info({ sessionId: o.sessionId, sku: o.sku }, "Order held waiting for photo");
}

export async function getHeld(token: string): Promise<Row | null> {
  await ensurePhotoLaterTable();
  const r = await db.execute(sql`SELECT * FROM photo_later_orders WHERE token = ${token} LIMIT 1`);
  return (r.rows[0] as unknown as Row) ?? null;
}

// The customer has added their photo: send the held order to Prodigi.
export async function releaseWithPhoto(token: string, printBase64: string): Promise<"ok" | "not_found" | "done" | "refunded"> {
  await ensurePhotoLaterTable();
  // Claim it once, so two taps can never send two orders.
  const claim = await db.execute(sql`
    UPDATE photo_later_orders SET status = 'sending', photo_at = NOW()
    WHERE token = ${token} AND status = 'waiting'
    RETURNING *
  `);
  const row = claim.rows[0] as unknown as Row | undefined;
  if (!row) {
    const existing = await getHeld(token);
    if (!existing) return "not_found";
    return existing.status === "refunded" ? "refunded" : "done";
  }
  try {
    await fulfilOrder({
      stripeSessionId: row.session_id,
      stripePaymentIntentId: row.payment_intent,
      sku: row.sku,
      customerEmail: row.email,
      shippingAddress: JSON.parse(row.shipping_json) as FulfilmentAddress,
      photoBase64: printBase64,
      amountPaid: row.amount_paid,
      currency: row.currency,
      ...(row.express ? { express: true } : {}),
      ...(row.overnight ? { overnight: true } : {}),
    });
  } catch (err) {
    // fulfilOrder queues the order before calling Prodigi, so it can be retried from the queue.
    logger.error({ err: err instanceof Error ? err.message : String(err), token }, "Photo-later release: fulfilment error");
  }
  await db.execute(sql`UPDATE photo_later_orders SET status = 'sent' WHERE token = ${token}`);
  const isUSD = row.currency.toLowerCase() === "usd";
  await Promise.allSettled([
    sendPhotoLaterEmail({ kind: "received", customerEmail: row.email, customerName: row.customer_name ?? undefined, productName: row.product_name, uploadUrl: uploadUrl(row.page, token), isUSD }),
    sendAdminText(`✅ Photo received, order sent to Prodigi: ${row.product_name}`, `Customer: ${row.customer_name} <${row.email}>\nSKU: ${row.sku}\nStripe: ${row.session_id}`),
  ]);
  return "ok";
}

// Reminders and refunds. Runs every hour.
export async function runPhotoLaterJobs(): Promise<void> {
  await ensurePhotoLaterTable();

  const due1 = await db.execute(sql`
    UPDATE photo_later_orders SET reminder1_at = NOW()
    WHERE status = 'waiting' AND reminder1_at IS NULL AND created_at < NOW() - INTERVAL '2 days'
    RETURNING *`);
  for (const r of due1.rows as unknown as Row[]) {
    await sendPhotoLaterEmail({ kind: "reminder1", customerEmail: r.email, customerName: r.customer_name ?? undefined, productName: r.product_name, uploadUrl: uploadUrl(r.page, r.token), isUSD: r.currency.toLowerCase() === "usd" }).catch(() => {});
  }

  const due2 = await db.execute(sql`
    UPDATE photo_later_orders SET reminder2_at = NOW()
    WHERE status = 'waiting' AND reminder2_at IS NULL AND created_at < NOW() - INTERVAL '7 days'
    RETURNING *`);
  for (const r of due2.rows as unknown as Row[]) {
    await sendPhotoLaterEmail({ kind: "reminder2", customerEmail: r.email, customerName: r.customer_name ?? undefined, productName: r.product_name, uploadUrl: uploadUrl(r.page, r.token), isUSD: r.currency.toLowerCase() === "usd", amountPaid: r.amount_paid }).catch(() => {});
  }

  const due3 = await db.execute(sql`
    UPDATE photo_later_orders SET status = 'refunding'
    WHERE status = 'waiting' AND created_at < NOW() - INTERVAL '14 days'
    RETURNING *`);
  for (const r of due3.rows as unknown as Row[]) {
    try {
      if (!r.payment_intent) throw new Error("no payment intent saved");
      const stripe = await getUncachableStripeClient();
      await stripe.refunds.create(
        { payment_intent: r.payment_intent, reason: "requested_by_customer", metadata: { reason: "no photo within 14 days" } },
        { idempotencyKey: `photo-later-refund-${r.session_id}` },
      );
      await db.execute(sql`UPDATE photo_later_orders SET status = 'refunded', refunded_at = NOW() WHERE token = ${r.token}`);
      await sendPhotoLaterEmail({ kind: "refunded", customerEmail: r.email, customerName: r.customer_name ?? undefined, productName: r.product_name, uploadUrl: uploadUrl(r.page, r.token), isUSD: r.currency.toLowerCase() === "usd", amountPaid: r.amount_paid }).catch(() => {});
      await sendAdminText(`↩️ Refunded (no photo in 14 days): ${r.product_name}`, `Customer: ${r.customer_name} <${r.email}>\nStripe: ${r.session_id}`).catch(() => {});
      logger.info({ sessionId: r.session_id }, "Photo-later order refunded");
    } catch (err) {
      // Stop here (no hourly retries or repeat emails) and tell Owen once.
      await db.execute(sql`UPDATE photo_later_orders SET status = 'refund_failed' WHERE token = ${r.token}`);
      const msg = err instanceof Error ? err.message : String(err);
      logger.error({ err: msg, sessionId: r.session_id }, "Photo-later refund failed");
      await sendAdminText(`⚠️ Automatic refund FAILED: ${r.product_name}`, `Please refund this in Stripe by hand.\nCustomer: ${r.customer_name} <${r.email}>\nStripe: ${r.session_id}\nError: ${msg}`).catch(() => {});
    }
  }
}

let started = false;
export function startPhotoLaterJobs(): void {
  if (started) return;
  started = true;
  const run = () => runPhotoLaterJobs().catch((err) => logger.error({ err: err instanceof Error ? err.message : String(err) }, "Photo-later jobs failed"));
  setTimeout(run, 60_000);
  setInterval(run, 60 * 60 * 1000);
}
