import { getUncachableStripeClient } from "./stripeClient";
import { fulfilOrder, ensureFulfilmentTable } from "./fulfilment/prodigi";
import { holdForPhoto } from "./fulfilment/photoLater";
import { sendOrderConfirmation, sendAdminNotification, sendCartoonImage, sendGiftCardEmail, sendApronLoyaltyEmail, sendTapestryCreditEmail, sendCartRecovery, sendPrintableEmail, sendFreeGiftCardEmail } from "./email/mailer";
import { getPrintable, PRINTABLES } from "./routes/printables";
import { confirmCartoonPack } from "./routes/cartoonPack";
import { logger } from "./lib/logger";
import { cleanGiftNote, type GiftNote } from "./giftVerses";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import Stripe from "stripe";
import crypto from "node:crypto";

// ── Photo store ───────────────────────────────────────────────────────────────

async function ensurePhotoStore(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pending_photos (
      token       TEXT PRIMARY KEY,
      photo_b64   TEXT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await db.execute(sql`
    DELETE FROM pending_photos WHERE created_at < NOW() - INTERVAL '7 days'
  `);
}

export async function storePhoto(
  token: string,
  photoBase64: string,
  cartoonBase64?: string,
): Promise<void> {
  await ensurePhotoStore();
  // If a cartoon version was successfully generated, that's what gets
  // printed on the physical order — not the original uploaded photo.
  const finalPhoto = cartoonBase64 || photoBase64;
  await db.execute(sql`
    INSERT INTO pending_photos (token, photo_b64)
    VALUES (${token}, ${finalPhoto})
    ON CONFLICT (token) DO UPDATE SET photo_b64 = EXCLUDED.photo_b64, created_at = NOW()
  `);
}

async function retrieveAndDeletePhoto(token: string): Promise<string | null> {
  await ensurePhotoStore();
  const rows = await db.execute(sql`
    DELETE FROM pending_photos WHERE token = ${token} RETURNING photo_b64
  `);
  return (rows.rows[0]?.photo_b64 as string) ?? null;
}

// Phones often store photos sideways with an EXIF "rotate me" tag. Apply it so
// the print comes out the right way up.
async function applyExifRotation(photoBase64: string): Promise<string> {
  if (!photoBase64) return photoBase64;
  try {
    const sharp = (await import("sharp")).default;
    const commaIdx = photoBase64.indexOf(",");
    const prefix = commaIdx >= 0 ? photoBase64.slice(0, commaIdx + 1) : "data:image/jpeg;base64,";
    const rawBase64 = commaIdx >= 0 ? photoBase64.slice(commaIdx + 1) : photoBase64;
    const correctedBuffer = await sharp(Buffer.from(rawBase64, "base64")).rotate().toBuffer();
    return prefix + correctedBuffer.toString("base64");
  } catch (err) {
    logger.warn({ err }, "EXIF auto-rotation failed — using photo as uploaded");
    return photoBase64;
  }
}

// ── Checkout completed → fulfilment ───────────────────────────────────────────

async function sendApronLoyaltyDiscount(sessionId: string, email: string): Promise<void> {
  try {
    const stripe = await getUncachableStripeClient();

    // Genuine, real Stripe coupon — 15% off, usable once, on a single order.
    const coupon = await stripe.coupons.create({
      percent_off: 15,
      duration: "once",
      max_redemptions: 1,
      name: "Apron Loyalty — 15% Off",
    });

    const code = "APRON15-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    await stripe.promotionCodes.create({
      coupon: coupon.id,
      code,
      max_redemptions: 1,
    });

    await sendApronLoyaltyEmail({ email, code });

    logger.info({ sessionId, email, code }, "Apron loyalty discount code generated and sent");
  } catch (err) {
    logger.error({ err, sessionId }, "Apron loyalty discount generation failed");
  }
}

// Tapestry buyers get a real one-time Stripe gift code: $5 on the two small
// sizes, $10 on the two large ones. Minimum order $25 so it can't cover a whole cheap item.
async function sendTapestryCredit(sessionId: string, sku: string, email: string): Promise<void> {
  try {
    const dollars = sku === "US-TAP-M" || sku === "US-TAP-L" ? 10 : 5;
    const stripe = await getUncachableStripeClient();
    const coupon = await stripe.coupons.create({
      amount_off: dollars * 100,
      currency: "usd",
      duration: "once",
      max_redemptions: 1,
      name: `Tapestry thank-you gift card ($${dollars})`,
    });
    const code = "TAP" + dollars + "-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    await stripe.promotionCodes.create({
      coupon: coupon.id,
      code,
      max_redemptions: 1,
      expires_at: Math.floor(Date.now() / 1000) + 180 * 24 * 3600,
      restrictions: { minimum_amount: 2500, minimum_amount_currency: "usd" },
    });
    await sendTapestryCreditEmail({ email, code, dollars });
    logger.info({ sessionId, email, code }, "Tapestry credit code generated and sent");
  } catch (err) {
    logger.error({ err, sessionId }, "Tapestry credit generation failed");
  }
}

async function handleGiftCardPurchase(sessionId: string, sku: string, email: string, giftNote: GiftNote | null = null, buyerName = ""): Promise<void> {
  if (!email) {
    logger.warn({ sessionId }, "Gift card purchase has no email — cannot deliver code");
    return;
  }

  const amountBySku: Record<string, number> = {
    "giftcard-5": 500,
    "giftcard-10": 1000,
    "giftcard-20": 2000,
    "giftcard-30": 3000,
    "giftcard-50": 5000,
    "giftcard-75": 7500,
    "giftcard-100": 10000,
  };
  const isUSCard = sku.startsWith("us-giftcard-");
  const usCents: Record<string, number> = { "us-giftcard-10": 1000, "us-giftcard-25": 2500, "us-giftcard-50": 5000, "us-giftcard-75": 7500, "us-giftcard-100": 10000 };
  const amountPence = isUSCard ? usCents[sku] : amountBySku[sku];
  if (!amountPence) {
    logger.error({ sessionId, sku }, "Unknown gift card SKU");
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();

    // Genuine, real Stripe coupon worth the exact gift card amount, off a
    // single order, usable once — this is what actually gets redeemed.
    const coupon = await stripe.coupons.create({
      amount_off: amountPence,
      currency: isUSCard ? "usd" : "gbp",
      duration: "once",
      max_redemptions: 1,
      name: `ONJJEM Gift Card (${isUSCard ? "$" : "£"}${(amountPence / 100).toFixed(2)})`,
    });

    // No O, 0, I or 1 in new codes, so they can't be misread.
    const SAFE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const pick = (n: number) => Array.from({ length: n }, () => SAFE[Math.floor(Math.random() * SAFE.length)]).join("");
    const code = "GIFT" + pick(6);
    await stripe.promotionCodes.create({
      coupon: coupon.id,
      code,
      max_redemptions: 1,
    });

    // Black Friday only (until Mon 30 Nov): a 100 gift card gets a 20 bonus code. No other gift card bonuses.
    const t = Date.now();
    let bonusCode: string | undefined;
    const bonusPence = amountPence >= 10000 && t < Date.parse("2026-12-01T00:00:00Z") ? 2000 : 0;
    if (bonusPence) {
      const bc = await stripe.coupons.create({ amount_off: bonusPence, currency: isUSCard ? "usd" : "gbp", duration: "once", max_redemptions: 1, name: `ONJJEM Bonus (${isUSCard ? "$" : "£"}${bonusPence / 100})` });
      bonusCode = "BONUS" + pick(5);
      await stripe.promotionCodes.create({ coupon: bc.id, code: bonusCode, max_redemptions: 1 });
    }

    await sendGiftCardEmail({
      email,
      code,
      amount: (amountPence / 100).toFixed(2),
      currency: isUSCard ? "usd" : "gbp",
      bonusCode,
      bonusAmount: bonusPence / 100,
      giftNote,
      buyerName,
    });

    logger.info({ sessionId, email, code }, "Gift card code generated and sent");
  } catch (err) {
    logger.error({ err, sessionId }, "Gift card generation failed");
  }
}

async function handleCheckoutCompleted(sessionId: string): Promise<void> {
  const stripe = await getUncachableStripeClient();

  const session = (await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items", "line_items.data.price.product"],
  })) as unknown as Record<string, unknown>;

  const details = session["customer_details"] as Record<string, unknown> | undefined;
  const email =
    (details?.["email"] as string | undefined) ??
    (session["customer_email"] as string | undefined) ??
    "";

  let meta = session["metadata"] as Record<string, string> | undefined;
  // Paid through a "finish your order" link: make sure we use the original order's details (photo etc.).
  const recoveredFrom = session["recovered_from"] as string | undefined;
  if (recoveredFrom && (!meta || Object.keys(meta).length === 0)) {
    try {
      const orig = await stripe.checkout.sessions.retrieve(recoveredFrom);
      meta = (orig.metadata ?? {}) as Record<string, string>;
      session["metadata"] = meta;
    } catch (err) { logger.error({ err, recoveredFrom }, "Could not load recovered order details"); }
  }
  const earlySku = meta?.["sku"] ?? "";

  // Instant digital printables: email the file, no Prodigi order.
  if (earlySku.startsWith("printable-")) {
    try {
      const id = meta?.["printable_id"] ?? "";
      const p = id ? await getPrintable(id) : null;
      const isUS = String(session["currency"] || "").toLowerCase() === "usd";
      if (p && email) {
        await sendPrintableEmail({
          to: email, name: (details?.["name"] as string | undefined) ?? undefined, product: p.product, isUS,
          downloadUrl: `https://onjjem.com/api/printable-download?session_id=${sessionId}&dl=1`,
          contestUrl: `https://onjjem.com/${isUS ? "us/" : ""}printables?paid=1&session_id=${sessionId}#contest`,
          filename: PRINTABLES[p.product]?.file || "onjjem.png", base64: p.image_b64, xmasBase64: (p as any).xmas_b64 ?? null,
        });
      }
      const admin = process.env.EMAIL_ADMIN;
      if (admin) await sendAdminNotification({ customerEmail: email, customerName: (details?.["name"] as string) || "", productName: `${earlySku} (digital download)`, amountPaid: (session["amount_total"] as number) || 0, currency: String(session["currency"] || "gbp"), sku: earlySku, shippingAddress: { line1: "Digital download (emailed)", city: "-", postal_code: "-", country: "-" }, stripeSessionId: sessionId } as any).catch(() => {});
      logger.info({ sessionId, earlySku }, "Printable delivered");
    } catch (err) { logger.error({ err: err instanceof Error ? err.message : String(err), sessionId }, "Printable delivery failed"); }
    return;
  }
  // Cartoon packs are downloads too: mark it paid and email their private link.
  if (earlySku.startsWith("cartoon-pack-")) {
    await confirmCartoonPack(sessionId);
    return;
  }
  // Gift cards are digital — no photo, no shipping address, no Prodigi order.
  // Handle them completely separately before any of the physical-order logic
  // below (which would otherwise skip the order entirely for lacking an address).
  if (earlySku.startsWith("giftcard-") || earlySku.startsWith("us-giftcard-")) {
    let giftNote: GiftNote | null = null;
    try { giftNote = meta?.["gift_json"] ? cleanGiftNote(JSON.parse(meta["gift_json"])) : null; } catch { giftNote = null; }
    await handleGiftCardPurchase(sessionId, earlySku, email, giftNote, (details?.["name"] as string | undefined) ?? "");
    return;
  }

  // Apron buyers get a genuine 15%-off code for a second apron, emailed
  // separately — this is instead of a bundled two-item order, since our
  // fulfilment currently sends one physical item per order. The apron
  // itself still goes through the normal fulfilment flow below.
  if ((earlySku === "H-APR-CA-WTIE" || earlySku === "H-APR-AA-BTIE") && email) {
    void sendApronLoyaltyDiscount(sessionId, email).catch((err) => {
      logger.error({ err, sessionId }, "Apron loyalty discount generation failed");
    });
  }

  if (earlySku.startsWith("US-TAP-") && email) {
    void sendTapestryCredit(sessionId, earlySku, email).catch((err) => {
      logger.error({ err, sessionId }, "Tapestry credit generation failed");
    });
  }

  const collectedInfo = session["collected_information"] as Record<string, unknown> | undefined;
  const shippingDetails = (session["shipping_details"] ??
    collectedInfo?.["shipping_details"]) as Record<string, unknown> | undefined;

  const addr = shippingDetails?.["address"] as Record<string, unknown> | undefined;

  if (!addr) {
    logger.warn({ sessionId }, "Checkout session has no shipping address — skipping fulfilment");
    return;
  }

  const photoToken = meta?.["photo_token"] ?? null;

  let photoBase64 = "";
  if (photoToken) {
    photoBase64 = (await retrieveAndDeletePhoto(photoToken)) ?? "";
    // Many phone cameras store photos with the pixels in one orientation and
    // an EXIF "Orientation" tag telling viewers to rotate for display — the
    // photo looks correct on the customer's phone, but printing the raw
    // pixels without applying that rotation can result in a sideways or
    // incorrectly-cropped print. sharp's .rotate() with no arguments reads
    // the EXIF tag and physically applies the correct rotation.
    if (photoBase64) {
      try {
        const sharp = (await import("sharp")).default;
        const commaIdx = photoBase64.indexOf(",");
        const prefix = commaIdx >= 0 ? photoBase64.slice(0, commaIdx + 1) : "data:image/jpeg;base64,";
        const rawBase64 = commaIdx >= 0 ? photoBase64.slice(commaIdx + 1) : photoBase64;
        const inputBuffer = Buffer.from(rawBase64, "base64");
        const correctedBuffer = await sharp(inputBuffer).rotate().toBuffer();
        photoBase64 = prefix + correctedBuffer.toString("base64");
      } catch (err) {
        logger.warn({ err }, "EXIF auto-rotation failed — using photo as uploaded");
      }
    }
  }

  // Calendars: one picture per page, stored as <token>-0 .. <token>-12.
  let pagePhotos: string[] | undefined;
  const calendarToken = meta?.["calendar_token"];
  if (calendarToken) {
    pagePhotos = [photoBase64];
    for (let i = 1; i < 13; i++) {
      const pg = await retrieveAndDeletePhoto(`${calendarToken}-${i}`);
      pagePhotos.push(pg ? await applyExifRotation(pg) : photoBase64);
    }
  }

  let sku = meta?.["sku"] ?? "";
  if (!sku) {
    const lineItems = session["line_items"] as { data?: unknown[] } | undefined;
    const lineItem = lineItems?.data?.[0] as Record<string, unknown> | undefined;
    const price = lineItem?.["price"] as Record<string, unknown> | undefined;
    const product = price?.["product"] as Record<string, unknown> | undefined;
    const productMeta = product?.["metadata"] as Record<string, string> | undefined;
    sku = productMeta?.["sku"] ?? "";
  }

  if (!sku) {
    logger.warn({ sessionId }, "Could not determine SKU — skipping fulfilment");
    return;
  }

  await ensureFulfilmentTable();

  const paymentIntent = session["payment_intent"];
  const amountPaid = (session["amount_total"] as number | undefined) ?? 0;
  const currency = (session["currency"] as string | undefined) ?? "gbp";
  const bonusCard = false; // free playing cards bonus switched off 9 Oct 2026

  const customerName =
    (shippingDetails?.["name"] as string | undefined) ??
    (details?.["name"] as string | undefined) ??
    "Customer";

  // If the customer chose to send this directly to someone else, their
  // typed recipient details take priority over whatever address Stripe
  // collected from the payer — the payer's own address is just for billing
  // in that case, not where the item should actually be delivered.
  let recipientMessage: string | undefined;
  let shippingAddress = {
    name: customerName,
    line1: (addr["line1"] as string | undefined) ?? "",
    line2: addr["line2"] as string | undefined,
    city: (addr["city"] as string | undefined) ?? "",
    postal_code: (addr["postal_code"] as string | undefined) ?? "",
    country: (addr["country"] as string | undefined) ?? "GB",
    state: (addr["state"] as string | undefined) ?? null,
  };

  const recipientJson = meta?.["recipient_json"];
  if (recipientJson) {
    try {
      const recipient = JSON.parse(recipientJson) as {
        name?: string;
        line1?: string;
        line2?: string;
        city?: string;
        postcode?: string;
        message?: string;
      };
      if (recipient.line1 && recipient.city && recipient.postcode) {
        shippingAddress = {
          name: recipient.name || "Recipient",
          line1: recipient.line1,
          line2: recipient.line2,
          city: recipient.city,
          postal_code: recipient.postcode,
          country: shippingAddress.country, // recipient form is UK-only for now
          state: shippingAddress.state,
        };
        recipientMessage = recipient.message;
      }
    } catch (err) {
      logger.warn({ err }, "Could not parse recipient_json — falling back to payer's address");
    }
  }

  let productName = sku;
  try {
    const lineItems2 = session["line_items"] as { data?: unknown[] } | undefined;
    const li = lineItems2?.data?.[0] as Record<string, unknown> | undefined;
    const desc = li?.["description"] as string | undefined;
    if (desc) productName = desc;
  } catch {}

  // Basket orders: collect the other gifts and their pictures
  const extraItems: { sku: string; photoBase64: string }[] = [];
  const cartCount = parseInt(meta?.["cart_count"] ?? "1", 10) || 1;
  const extraIndex: number[] = [];
  for (let i = 1; i < cartCount; i++) {
    const entry = meta?.[`item_${i}`];
    if (!entry) continue;
    const [itemSku, itemToken] = entry.split("|");
    const itemPhoto = itemToken ? (await retrieveAndDeletePhoto(itemToken)) ?? "" : "";
    if (!itemSku || !itemPhoto) {
      logger.error({ sessionId, entry }, "Basket item photo missing — item not sent to Prodigi");
      continue;
    }
    extraItems.push({ sku: itemSku, photoBase64: await applyExifRotation(itemPhoto) });
    extraIndex.push(i);
  }
  if (cartCount > 1) {
    productName = `${cartCount} gifts (basket order)`;
  }

  // Express delivery: the customer picked our £6.99 Express option at checkout.
  const shippingCost = session["shipping_cost"] as Record<string, unknown> | undefined;
  const expressAmt = shippingCost?.["amount_total"] as number | undefined;
  const isOvernight = expressAmt === 1499 &&
    String((addr?.["country"] as string | undefined) ?? "GB").toUpperCase() === "GB";
  const isExpress = (expressAmt === 699 || expressAmt === 799) &&
    String((addr?.["country"] as string | undefined) ?? "GB").toUpperCase() === "GB";
  if (isExpress) logger.info({ sessionId }, "Express delivery requested");

  // Christmas offer: free £10 gift card for mug and wrapping paper orders.
  await freeGiftCardOffer({ sessionId, currency, skus: [sku, ...extraItems.map((it) => it.sku)], amountPaid, email, customerName });

  // Paid without a photo ("add your photo later"): hold the order and email them a link.
  if (meta?.["photo_later"] === "true" && !photoBase64 && cartCount <= 1 && !calendarToken) {
    await holdForPhoto({
      sessionId,
      paymentIntent: typeof paymentIntent === "string" ? paymentIntent : null,
      sku,
      productName,
      email,
      customerName,
      shippingAddress,
      amountPaid,
      currency,
      express: isExpress,
      overnight: isOvernight,
      page: meta?.["photo_page"] ?? "/",
    });
    return;
  }

  await fulfilOrder({
    stripeSessionId: sessionId,
    stripePaymentIntentId: typeof paymentIntent === "string" ? paymentIntent : null,
    sku,
    customerEmail: email,
    shippingAddress,
    photoBase64,
    amountPaid,
    currency,
    ...(extraItems.length ? { extraItems } : {}),
    ...(isExpress ? { express: true } : {}),
    ...(isOvernight ? { overnight: true } : {}),
    ...(pagePhotos ? { pagePhotos } : {}),
  });

  const bolOrderId = await getBolOrderId(sessionId);
  const fulfilmentStatus = bolOrderId ? "auto" : "queued";

  // Free gift: every cartoon in the order goes to the buyer as a digital file.
  const cartoonSet = new Set(String(meta?.["cartoon_items"] ?? "").split(",").filter(Boolean).map(Number));
  if (meta?.["cartoon_addon"] === "true") cartoonSet.add(0);
  const cartoonFiles: string[] = [];
  if (cartoonSet.has(0) && photoBase64) cartoonFiles.push(photoBase64);
  extraItems.forEach((it, k) => { if (cartoonSet.has(extraIndex[k])) cartoonFiles.push(it.photoBase64); });

  const giftCode = await nextOrderGiftCode(sessionId, currency, sku, amountPaid);

  await Promise.allSettled([
    sendOrderConfirmation({
      customerName,
      customerEmail: email,
      productName,
      amountPaid,
      currency,
      shippingAddress,
      stripeSessionId: sessionId,
      bonusCard,
      giftCode,
    }),
    sendAdminNotification({
      customerName,
      customerEmail: email,
      productName,
      amountPaid,
      currency,
      sku,
      shippingAddress,
      stripeSessionId: sessionId,
      bolOrderId,
      fulfilmentStatus,
      bonusCard,
      recipientMessage,
    }),
    ...(cartoonFiles.length
      ? [
          sendCartoonImage({
            customerName,
            customerEmail: email,
            productName,
            cartoonBase64: cartoonFiles[0],
            cartoonMimeType: "image/png",
            extraCartoons: cartoonFiles.slice(1),
          }),
        ]
      : []),
  ]);
}

// Christmas offer (UK only): any mug or wrapping paper order paid by Sun 20 Dec 2026
// earns a free £10 gift card: one use, orders of £20+, valid to 31 March 2027.
// Same code every time for the same order, so a retried webhook never makes two.
const FREE_CARD_ENDS = Date.parse("2026-12-20T23:59:59Z");
const FREE_CARD_EXPIRES = Math.floor(Date.parse("2027-03-31T22:59:59Z") / 1000);
const FREE_CARD_SKU = /^(mug-11oz|mug-15oz|magic-mug|baby-reveal-mug|giftwrap-.+)$/;
export async function freeGiftCardOffer(opts: { sessionId: string; currency: string; skus: string[]; amountPaid: number; email: string; customerName: string }): Promise<void> {
  try {
    if (Date.now() > FREE_CARD_ENDS) return;
    if ((opts.currency || "gbp").toLowerCase() !== "gbp") return;
    if (opts.amountPaid <= 0 || !opts.email) return;
    if (!opts.skus.some((s) => FREE_CARD_SKU.test(s))) return;
    const code = "GIFT10" + crypto.createHash("sha256").update("free10:" + opts.sessionId).digest("hex").slice(0, 6).toUpperCase();
    const stripe = await getUncachableStripeClient();
    const found = await stripe.promotionCodes.list({ code, limit: 1 });
    if (found.data[0]) return; // already made and emailed
    const coupon = await stripe.coupons.create({ amount_off: 1000, currency: "gbp", duration: "once", max_redemptions: 1, redeem_by: FREE_CARD_EXPIRES, name: "Free £10 gift card (Christmas offer)" });
    const restrictions = { minimum_amount: 2000, minimum_amount_currency: "gbp" };
    try { await stripe.promotionCodes.create({ coupon: coupon.id, code, max_redemptions: 1, expires_at: FREE_CARD_EXPIRES, restrictions } as any); }
    catch { await stripe.promotionCodes.create({ promotion: { type: "coupon", coupon: coupon.id }, code, max_redemptions: 1, expires_at: FREE_CARD_EXPIRES, restrictions } as any); }
    await sendFreeGiftCardEmail({ customerEmail: opts.email, customerName: opts.customerName === "Customer" ? "" : opts.customerName, code });
  } catch (err) {
    logger.warn({ err, sessionId: opts.sessionId }, "free gift card not sent");
  }
}

// Christmas 2026: every order gets its own one-use £5 ($5) code for their NEXT order
// (min spend 25, valid to 31 Jan 2027). Same code every time for the same order, never made twice.
const NEXT_ORDER_GIFT_OFF = false;
async function nextOrderGiftCode(sessionId: string, currency: string, sku: string, amountPaid: number): Promise<string | null> {
  try {
    if (NEXT_ORDER_GIFT_OFF) return null;
    if (amountPaid <= 0 || /^giftcard/.test(sku)) return null;
    // Orders placed up to the 12 December Christmas cut-off earn 10% off their next order.
    if (Date.now() >= Date.parse("2026-12-13T00:00:00Z")) return null;
    const cur = (currency || "gbp").toLowerCase() === "usd" ? "usd" : "gbp";
    const code = "NEXT10" + crypto.createHash("sha256").update("next10:" + sessionId).digest("hex").slice(0, 6).toUpperCase();
    const stripe = await getUncachableStripeClient();
    const found = await stripe.promotionCodes.list({ code, limit: 1 });
    if (found.data[0]) return code;
    const expires = Math.floor(Date.parse("2027-01-31T23:59:59Z") / 1000);
    const coupon = await stripe.coupons.create({ percent_off: 10, duration: "once", max_redemptions: 1, redeem_by: expires, name: "10% off your next order (thank you)" });
    const restrictions = { minimum_amount: 2500, minimum_amount_currency: cur };
    try { await stripe.promotionCodes.create({ coupon: coupon.id, code, max_redemptions: 1, expires_at: expires, restrictions } as any); }
    catch { await stripe.promotionCodes.create({ promotion: { type: "coupon", coupon: coupon.id }, code, max_redemptions: 1, expires_at: expires, restrictions } as any); }
    return code;
  } catch (err) {
    logger.warn({ err, sessionId }, "next-order code not created");
    return null;
  }
}

async function getBolOrderId(stripeSessionId: string): Promise<string | null> {
  try {
    const rows = await db.execute(sql`
      SELECT bol_order_id FROM fulfilment_queue
      WHERE stripe_session = ${stripeSessionId} AND bol_order_id IS NOT NULL
      LIMIT 1
    `);
    return (rows.rows[0]?.bol_order_id as string) ?? null;
  } catch {
    return null;
  }
}

// ── Stripe webhook processor (FINAL, FIXED VERSION) ───────────────────────────

export class WebhookHandlers {
  static async processWebhook(
    payload: Buffer,
    signature: string,
  ): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error("Payload must be a Buffer");
    }

    const stripe = new Stripe(process.env.STRIPE_KEY_TEMP);

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        payload,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      throw new Error("Invalid Stripe signature: " + (err as Error).message);
    }

    logger.info(
      { type: event.type, objectId: event.data?.object?.id },
      `Received webhook ${event.type}`,
    );

    if (event.type === "checkout.session.expired") {
      // Someone left the payment page. Email them their saved checkout link once.
      try {
        const sess = event.data.object as Record<string, any>;
        const email: string | undefined = sess.customer_details?.email ?? sess.customer_email ?? undefined;
        const url: string | undefined = sess.after_expiration?.recovery?.url ?? undefined;
        const consent: string | undefined = sess.consent?.promotions ?? undefined;
        const isUSD = String(sess.currency || "").toLowerCase() === "usd";
        // UK/EU: only with a ticked opt-in. US: one reminder is fine unless they opted out.
        // They ticked "email me a link to finish" on our site (that's the only way recovery is switched on).
        const ticked = sess.after_expiration?.recovery?.enabled === true;
        const allowed = consent === "opt_in" || ticked || (isUSD && consent !== "opt_out");
        if (email && url && allowed) {
          await sendCartRecovery({
            customerEmail: email,
            customerName: sess.customer_details?.name ?? undefined,
            recoveryUrl: url,
            isUSD,
          });
        } else {
          logger.info({ id: sess.id, hasEmail: !!email, hasUrl: !!url, consent }, "Expired checkout: no recovery email sent");
        }
      } catch (err) {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, "Cart recovery handling failed");
      }
    }

    if (event.type === "checkout.session.completed") {
      const sessionId = event.data.object.id;
      try {
        await handleCheckoutCompleted(sessionId);
      } catch (err) {
        logger.error(
          { err: err instanceof Error ? err.message : String(err), sessionId },
          "Fulfilment error after checkout.session.completed",
        );
      }
    }
  }
}