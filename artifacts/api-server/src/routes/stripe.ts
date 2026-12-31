import { Router } from "express";
import type { Request, Response } from "express";
import crypto from "node:crypto";
import {
  getUncachableStripeClient,
  getPublishableKey,
} from "../stripeClient";
import { applyEnhancements } from "./process";
import type { EnhancementMode } from "./process";
import { storePhoto } from "../webhookHandlers";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { SHOP_SKU_PRICES } from "../shopPrices";
import { US_SKU_PRICES, NO_BUNDLE_DISCOUNT, US_GIFT_CARDS } from "../usShop";
import { PRODIGI_PRODUCTS } from "../fulfilment/prodigi";
import { cleanPage } from "../fulfilment/photoLater";
import { GoogleGenAI } from "@google/genai";
import { cleanGiftNote } from "../giftVerses";
import { drawPicture, nearestShape } from "../lib/drawPicture";
import { getCleanPreview } from "./cartoonify";
import { readDiary, diaryPages } from "../lib/calendarPages";


async function regenerateCartoonForOrder(base64Image: string, mimeType: string): Promise<string> {
  const apiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini AI integration not configured");
  const ai = new GoogleGenAI({ apiKey });
  const picture = await drawPicture(ai, {
    shape: await nearestShape(base64Image),
    contents: [
      { inlineData: { mimeType, data: base64Image } },
      {
        text:
          "Completely redraw this photo from scratch as a professional 3D " +
          "animated character illustration, in the polished style of a " +
          "modern Pixar or DreamWorks film. This must NOT look like the " +
          "original photo with a filter or minor edits applied — it must " +
          "look like a genuine, hand-crafted animated character. " +
          "Specifically: smooth and simplify the skin/fur texture into " +
          "clean animated shading with soft gradients (no visible pores, " +
          "wrinkles, or photographic texture), simplify and stylise the " +
          "hair into clumped, sculpted animated strands, gently enlarge " +
          "and stylise the eyes with glossy animated highlights, soften " +
          "and round the nose and other facial features into a friendly " +
          "animated proportion, and apply rich, warm, saturated cartoon " +
          "colour grading throughout the whole image, not just the face. " +
          "Keep the subject's pose, clothing colours, and general " +
          "identity recognisable, but the final result must clearly and " +
          "unmistakably read as an animated character on first glance, " +
          "not a photo with eyes edited. Use a simple, softly blurred " +
          "background that doesn't distract from the character. Output " +
          "only the image, no text.",
      },
    ],
  });
  return picture.base64Image;
}

const router = Router();

// ── Config (publishable key for frontend Stripe.js) ──────────────────────────

router.get("/stripe/config", async (_req: Request, res: Response) => {
  try {
    const publishableKey = await getPublishableKey();
    res.json({ publishableKey });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: msg });
  }
});

// ── Create payment intent for photo restoration (£1.99) ───────────────────────

router.post("/stripe/create-intent", async (req: Request, res: Response) => {
  try {
    const stripe = await getUncachableStripeClient();
    const intent = await stripe.paymentIntents.create({
      amount: 149,
      currency: "gbp",
      description: "ONJJEM Photo Restoration — HD result",
      metadata: { product: "photo_restoration" },
    });
    res.json({ clientSecret: intent.client_secret });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: msg });
  }
});

// ── Verify payment + process HD photo ─────────────────────────────────────────

router.post("/stripe/verify-process", async (req: Request, res: Response) => {
  const body = req.body as {
    paymentIntentId?: string;
    imageBase64?: string;
    modes?: EnhancementMode[];
  };

  const { paymentIntentId, imageBase64, modes } = body;

  if (!paymentIntentId || !imageBase64 || !modes?.length) {
    res
      .status(400)
      .json({ error: "paymentIntentId, imageBase64, and modes are required" });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (intent.status !== "succeeded") {
      res
        .status(402)
        .json({ error: "Payment not completed", status: intent.status });
      return;
    }

    const inputBuffer = Buffer.from(imageBase64, "base64");
    const outputBuffer = await applyEnhancements(inputBuffer, modes);
    const resultBase64 = outputBuffer.toString("base64");

    res.json({ resultBase64 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    req.log.error({ msg }, "stripe/verify-process error");
    res.status(500).json({ error: msg });
  }
});

// ── Create Stripe checkout for physical products ───────────────────────────────
// Accepts `sku` only. Price is always looked up from the server-side catalog
// (SHOP_SKU_PRICES) — client-supplied amounts are intentionally ignored to
// prevent price-tampering attacks.

// ── Express delivery ─────────────────────────────────────────────────────────
// Offered only where Prodigi's Express (tracked, next working day once made)
// costs us less than the £6.99 we charge. Checked against Prodigi GB price
// lists 2026-10-01: colour-changing mug H-MUG-11OZ-CC, towel H-TOW-PTM.
export const EXPRESS_PENCE = 699;
const EXPRESS_OK = new Set(["magic-mug", "baby-reveal-mug", "towel-70", "mousemat"]);
const FREE_UK_RATE = "shr_1U88e4LkpMwsJmFN2uGD9IvH";
// ── Late Christmas delivery (UK): free delivery ends 12 Dec; after that these gifts can still be
// made in time by paying for Prodigi Express. Quotes checked 2026-12-04 (Prodigi GB, ex VAT):
// card £6.60, mug 11oz £11.05, canvas A4 £11.05, adult sweatshirt £10.75, wrapping roll £6.90.
// Flat £7.99 covers the extra over our normal free postage. Only listed SKUs with a confirmed Express quote.
export const LATE_EXPRESS_PENCE = 799;
const FREE_DELIVERY_ENDS = Date.parse("2026-12-12T15:55:00Z"); // Owen ended free Christmas delivery early, Sat 12 Dec afternoon
const LATE_EXPRESS_RULES: [RegExp, string][] = [
  [/^XSWEAT-AD-/, "2026-12-14T23:59:59Z"],
  [/^mug-11oz$/, "2026-12-16T23:59:59Z"],
  [/^giftwrap-roll2$/, "2026-12-17T23:59:59Z"],
  [/^(canvas-stretched-a5|canvas-stretched-a4)$/, "2026-12-18T23:59:59Z"],
  [/^(card-7x5|card-giant-a4)$/, "2026-12-17T23:59:59Z"], // Prodigi fine-art cards: Express last order Thu 17 Dec
];
// Next-day (Prodigi Overnight £11.05 quote, 4 Dec 2026): cards and wrapping roll only, last order Sat 19 Dec.
export const NEXTDAY_PENCE = 1499;
const NEXTDAY_RE = /^(card-7x5|card-giant-a4|giftwrap-roll2)$/;
const NEXTDAY_END = Date.parse("2026-12-19T23:59:59Z");
function nextDayOk(skus: string[], now = Date.now()): boolean {
  return skus.length > 0 && now > FREE_DELIVERY_ENDS && now <= NEXTDAY_END && skus.every((s) => NEXTDAY_RE.test(s));
}
function lateExpressOk(skus: string[], now = Date.now()): boolean {
  if (!skus.length || now <= FREE_DELIVERY_ENDS) return false;
  let end = Infinity;
  for (const s of skus) {
    const rule = LATE_EXPRESS_RULES.find(([re]) => re.test(s));
    if (!rule) return false;
    end = Math.min(end, Date.parse(rule[1]));
  }
  return now <= end;
}
function ukShippingOptions(skus: string[]) {
  const opts: any[] = [{ shipping_rate: FREE_UK_RATE }];
  if (nextDayOk(skus)) {
    opts.push({
      shipping_rate_data: {
        type: "fixed_amount",
        display_name: "Next-day delivery: tracked, arrives the day after we post it",
        fixed_amount: { amount: NEXTDAY_PENCE, currency: "gbp" },
        metadata: { onjjem_express: "true" },
      },
    });
  }
  if (lateExpressOk(skus)) {
    opts.push({
      shipping_rate_data: {
        type: "fixed_amount",
        display_name: "Late Christmas delivery: tracked express (best chance of arriving by Christmas)",
        fixed_amount: { amount: LATE_EXPRESS_PENCE, currency: "gbp" },
        metadata: { onjjem_express: "true" },
      },
    });
  }
  if (skus.length && skus.every((s) => EXPRESS_OK.has(s))) {
    opts.push({
      shipping_rate_data: {
        type: "fixed_amount",
        display_name: "Jemzi Priority: tracked express, next working day once made",
        fixed_amount: { amount: EXPRESS_PENCE, currency: "gbp" },
        metadata: { onjjem_express: "true" },
      },
    });
  }
  return opts;
}

// ── US shop (onjjem.com/us) ─────────────────────────────────────────────────
// Charged in USD, US addresses only, free US shipping, cartoon always free.
function usShippingOptions() {
  return [{
    shipping_rate_data: {
      type: "fixed_amount" as const,
      display_name: "Free US shipping",
      fixed_amount: { amount: 0, currency: "usd" },
      delivery_estimate: {
        minimum: { unit: "business_day" as const, value: 4 },
        maximum: { unit: "business_day" as const, value: 10 },
      },
    },
  }];
}
// ── "Finish your order" emails ──────────────────────────────────────────────
// Checkout links expire after 2 hours. Stripe then gives us a recovery link,
// and webhookHandlers emails it once (see checkout.session.expired).
// Stripe's consent_collection isn't available on UK accounts, so the customer
// ticks "email me a link to finish" on OUR basket/product page instead (remindMe).
// Only then do we turn recovery on, with a 1-hour checkout link.
const cartRecovery = (remindMe: unknown) => remindMe === true
  ? { expires_at: Math.floor(Date.now() / 1000) + 3600, after_expiration: { recovery: { enabled: true } } }
  : {};
// If Stripe ever refuses the recovery settings, still let the customer pay.
async function createSessionSafe(stripe: any, params: any) {
  try { return await stripe.checkout.sessions.create(params); }
  catch (err) {
    if (!params.after_expiration) throw err;
    const { after_expiration, expires_at, ...rest } = params;
    return await stripe.checkout.sessions.create(rest);
  }
}
// Halloween special (UK): the cartoon is free on the Halloween page's gifts,
// matching the "the cartoon was FREE" promise in our TikTok videos.
const HALLOWEEN_FREE_CARTOON = (sku: string) =>
  sku.startsWith("TEE-STTK184-") || sku.startsWith("trick-bag") ||
  ["halloween-fridge-pack", "halloween-pocket-pack", "magic-mug", "magnet-fridge-3x2", "wud-sticker-small"].includes(sku);
// Black Friday (UK): 15% off automatically on gifts with room for it, 29 Oct - Mon 30 Nov 2026.
const BF_ACTIVE = () => { const t = Date.now(); return t >= Date.parse("2026-10-29T00:00:00Z") && t < Date.parse("2026-12-01T00:00:00Z"); };
const HALF_CUSHION_ANCHOR = (sku: string) => /^(H-BLA-|canvas-|ECO-CAN-|ECO-ROL-|eco-rolled-|GLOBAL-SLIMCAN-|GLOBAL-CAN-|art-print-|poster-|budget-poster-|framed|GLOBAL-FRA|GLOBAL-BOX)/i.test(sku);
const BF_ELIGIBLE = (sku: string) => /^(canvas-|mug-11oz$|mug-15oz$|magic-mug$|art-print-|poster-|cushion-|CLASSIC-POST)/.test(sku);
// Christmas special: the cartoon is free on every UK gift from 1 Nov to 12 Dec 2026.
const XMAS_FREE_CARTOON = () => { const t = Date.now(); return t >= Date.parse("2026-11-01T00:00:00Z") && t < Date.parse("2026-12-13T00:00:00Z"); };
// Giveaway entrants (Oct 2026) get the cartoon free on any gift until 30 Nov 2026.
async function isGiveawayEntrant(email?: string): Promise<boolean> {
  if (!email || Date.now() > Date.parse("2026-11-30T23:59:59Z")) return false;
  try {
    const r = await db.execute(sql`SELECT 1 FROM giveaway_entries WHERE email = ${email.trim().toLowerCase()} LIMIT 1`);
    return r.rows.length > 0;
  } catch { return false; }
}
const US_CHECKOUT_NOTE = "Made to order in the USA in 1–3 business days, then shipped free. Most orders arrive within 4–10 business days.";

// Find an active gift card code, forgiving O/0 and I/1 mix-ups.
async function findGiftPromo(stripe: any, raw: string) {
  const code = raw.trim().toUpperCase().slice(0, 40);
  if (!/^(GIFT|BONUS)[A-Z0-9]+$/.test(code)) return undefined;
  const head = code.startsWith("GIFT") ? "GIFT" : "BONUS", tail = code.slice(head.length);
  const tries = [code, head + tail.replace(/O/g, "0"), head + tail.replace(/0/g, "O"), head + tail.replace(/I/g, "1"), head + tail.replace(/1/g, "I")];
  for (const c of [...new Set(tries)]) {
    const pc = (await stripe.promotionCodes.list({ code: c, active: true, limit: 1, expand: ["data.coupon"] })).data[0];
    if (pc) return pc;
  }
  return undefined;
}

// Check a Jemz Platinum code before paying: is it real, unused, and how much is it worth?
router.get("/giftcode-check", async (req: Request, res: Response) => {
  const code = String(req.query.code || "").trim().toUpperCase().slice(0, 40);
  if (!/^(GIFT|BONUS)[A-Z0-9]+$/.test(code)) { res.json({ ok: false, error: "That doesn't look like a gift card code. They start with GIFT or BONUS." }); return; }
  try {
    const stripe = await getUncachableStripeClient();
    const pc = (await findGiftPromo(stripe, code)) as any;
    if (!pc) { res.json({ ok: false, error: "That code isn't valid or has already been used." }); return; }
    const c = pc.coupon || {};
    res.json({ ok: true, amount: (c.amount_off || 0) / 100, currency: c.currency || "gbp" });
  } catch { res.json({ ok: false, error: "Couldn't check the code just now. Please try again." }); }
});

router.post("/stripe/checkout", async (req: Request, res: Response) => {
  const body = req.body as {
    sku?: string;
    photoBase64?: string;
    successUrl?: string;
    cancelUrl?: string;
    addCartoon?: boolean;
    cartoonEmail?: string;
    confirmedCartoonBase64?: string;
    international?: boolean;
    region?: string;
    cartoonFree?: boolean;
    photoLater?: boolean; // pay now, add the photo afterwards from an emailed link
    page?: string;        // the product page to come back to for the photo
    giveawayEmail?: string;
    giftNote?: unknown; // Jemz Platinum: to/from, recipient email, chosen verse, message
    giftCode?: string;  // a Jemz Platinum code used to pay for another gift card
    recipient?: {
      name?: string;
      line1?: string;
      line2?: string;
      city?: string;
      postcode?: string;
      message?: string;
    };
  };

  if (!body.sku) {
    res.status(400).json({ error: "sku is required" });
    return;
  }
  const isUS = body.region === "us";
  const isGiftCard = /giftcard-/.test(body.sku);
  const giftNote = isGiftCard ? cleanGiftNote(body.giftNote) : null;
  if (isUS && (!US_SKU_PRICES[body.sku] || !PRODIGI_PRODUCTS[body.sku])) {
    res.status(400).json({ error: `Sorry, "${body.sku}" isn't available in the US shop.` });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();

    // ── Resolve price from server-side catalog (trusted) ────────────────────
    // Fall back to a Stripe product/price lookup only when the SKU is not yet
    // in the local catalog (e.g. a newly-added product not yet deployed).
    let lineItem: {
      price?: string;
      price_data?: {
        currency: string;
        unit_amount: number;
        product_data: { name: string; metadata: { sku: string } };
      };
      quantity: number;
    };

    const catalogEntry = isUS ? undefined : SHOP_SKU_PRICES[body.sku];

    if (isUS) {
      const us = US_SKU_PRICES[body.sku];
      lineItem = {
        price_data: {
          currency: "usd",
          unit_amount: us.priceCents,
          product_data: { name: us.name, metadata: { sku: body.sku } },
        },
        quantity: 1,
      };
    } else if (catalogEntry) {
      lineItem = {
        price_data: {
          currency: "gbp",
          unit_amount: catalogEntry.pricePence,
          product_data: {
            name: catalogEntry.name,
            metadata: { sku: body.sku },
          },
        },
        quantity: 1,
      };
    } else {
      // SKU not in local catalog — try the Stripe product index as a fallback.
      // Try the search index first (fast). Newly-created products may not be
      // indexed yet, so fall back to a full paginated list scan if needed.
      let product:
        | Awaited<ReturnType<typeof stripe.products.list>>["data"][number]
        | undefined;

      const searchResults = await stripe.products.search({
        query: `active:"true" AND metadata["sku"]:"${body.sku}"`,
        limit: 1,
      });
      product = searchResults.data[0];

      if (!product) {
        for await (const p of stripe.products.list({ active: true, limit: 100 })) {
          if (p.metadata?.sku === body.sku) {
            product = p;
            break;
          }
        }
      }

      if (!product) {
        res.status(404).json({ error: "Product not found. Please contact onjjemgifts@gmail.com." });
        return;
      }

      const priceList = await stripe.prices.list({
        product: product.id,
        active: true,
        limit: 1,
      });

      if (!priceList.data[0]) {
        res.status(404).json({ error: "Price not found. Please contact onjjemgifts@gmail.com." });
        return;
      }

      lineItem = { price: priceList.data[0].id, quantity: 1 };
    }

    // ── Handle cartoon addon (if applicable) ─────────────────────────────────
    let cartoonBase64: string | undefined;
    if (body.addCartoon && body.confirmedCartoonBase64) {
      // Customer already saw and approved this exact result during the free
      // preview step — use it directly rather than generating a fresh,
      // potentially different-looking version now.
      cartoonBase64 = body.confirmedCartoonBase64;
    } else if (body.addCartoon && body.photoBase64) {
      try {
        const rawBase64 = body.photoBase64.includes(",")
          ? body.photoBase64.split(",")[1]
          : body.photoBase64;
        cartoonBase64 = await regenerateCartoonForOrder(
          rawBase64,
          "image/jpeg"
        );
      } catch (err) {
        req.log.error(
          { err },
          "cartoon regeneration failed but proceeding without it"
        );
      }
    }

    // "Buy now, add your photo later": physical gifts only, never gift cards or printables.
    const photoLater = !!body.photoLater && !body.photoBase64 && !isGiftCard && !body.sku.startsWith("printable-");
    if (photoLater) { body.addCartoon = false; }

    // ── Store photo(s) + generate token ──────────────────────────────────────
    let photoToken: string | undefined;
    let photoStored: Promise<void> = Promise.resolve();
    if (body.photoBase64) {
      photoToken = crypto.randomBytes(16).toString("hex");
      // Saved while Stripe builds the checkout page; both finish before we reply.
      photoStored = storePhoto(photoToken, body.photoBase64, cartoonBase64);
      photoStored.catch(() => {}); // handled by the await below
    }

    // ── Build line items (always include product; add cartoon if paid) ───────
    const lineItems: Parameters<typeof stripe.checkout.sessions.create>[0]["line_items"] = [
      lineItem as any,
    ];

    // Christmas sweatshirts include the cartoon for free.
    const gwFreeCartoon = body.addCartoon && !isUS ? await isGiveawayEntrant(body.giveawayEmail) : false;
    if (body.addCartoon && !isUS && !XMAS_FREE_CARTOON() && !body.sku.startsWith("XSWEAT-") && !(body.cartoonFree && HALLOWEEN_FREE_CARTOON(body.sku)) && !gwFreeCartoon) {
      lineItems.push({
        price_data: {
          currency: "gbp",
          unit_amount: 199, // £1.99
          product_data: {
            name: "Custom Cartoon Print Upgrade (+£1.99)",
            metadata: { sku: "cartoon_addon" },
          },
        },
        quantity: 1,
      });
    }

    const origin = `${req.protocol}://${req.get("host")}`;

    let bfDiscount: { coupon?: string; promotion_code?: string }[] | undefined;
    // Buying a gift card: Jemz Platinum codes (GIFT…/BONUS…) work like money; discount vouchers don't.
    if (isGiftCard && body.giftCode) {
      const found = await findGiftPromo(stripe, String(body.giftCode));
      if (!found) { res.status(400).json({ error: "That gift card code isn't valid or has already been used." }); return; }
      bfDiscount = [{ promotion_code: found.id }];
    }
    if (!isUS && BF_ACTIVE() && BF_ELIGIBLE(body.sku)) {
      // Take 15% off the price itself (not a coupon), so gift card / promo codes still work at checkout.
      const pd = (lineItem as any).price_data;
      if (pd?.unit_amount && pd.product_data) {
        pd.unit_amount = Math.round((pd.unit_amount as number) * 0.85);
        pd.product_data.name = `${pd.product_data.name} (Black Friday 15% off)`;
      }
    }

    const session = await createSessionSafe(stripe, {
      payment_method_types: ["card"],
      line_items: lineItems,
      mode: "payment",
      // No discount codes can be used to buy a gift card (the £100 card gets its £20 bonus instead).
      ...(bfDiscount ? { discounts: bfDiscount } : /giftcard-/.test(body.sku) ? {} : { allow_promotion_codes: true }),
      ...cartRecovery(body.remindMe),
      // Gift cards are emailed: no address or delivery step at checkout.
      ...(isGiftCard ? {} : {
      shipping_address_collection: {
        allowed_countries: isUS ? ["US"] : body.international
          ? ["US", "CA", "AU", "DE", "FR", "IE", "NL", "SE", "NO", "DK", "ID", "ET", "RO", "SG", "ES", "IT", "PT", "BE", "AT", "CH", "PL", "FI", "NZ", "JP", "AE", "SA", "IN", "MY", "PH", "TH", "ZA", "MX", "BR"]
          : ["GB"],
      },
      shipping_options: isUS ? usShippingOptions() : body.international
        ? [{
            shipping_rate: body.sku === "CLASSIC-POST-GLOS-6X4"
              ? "shr_1UEtVZLkpMwsJmFNIQcFuntm" // International Postcard Delivery — £4.99
              : "shr_1UEeO9LkpMwsJmFNVCYOdr52", // International delivery — £14.99
          }]
        : ukShippingOptions([body.sku]), // Free UK, plus Express where available
      }),
      success_url: body.successUrl || `${origin}/?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: body.cancelUrl || `${origin}/#shop`,
      metadata: {
        sku: body.sku,
        ...(photoToken ? { photo_token: photoToken } : {}),
        ...(photoLater ? { photo_later: "true", photo_page: cleanPage(body.page) } : {}),
        ...(body.addCartoon ? { cartoon_addon: "true" } : {}),
        ...(body.recipient ? { recipient_json: JSON.stringify(body.recipient).slice(0, 490) } : {}),
        ...(giftNote ? { gift_json: JSON.stringify(giftNote).slice(0, 499) } : {}),
        ...(isUS ? { region: "us" } : {}),
      },
      custom_text: {
        submit: {
          message: isGiftCard ? "💳 Your Jemz Platinum gift card is emailed the moment you pay." : photoLater ? "📸 After you pay, we'll email you a link to add your photo. We start making your gift as soon as it arrives." : isUS ? US_CHECKOUT_NOTE : "Made to order in 1–3 working days, then 1–3 days in the post. Most orders arrive within a week.",
        },
      },
    });

    await photoStored;
    res.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    req.log.error({ msg }, "stripe/checkout error");
    res.status(500).json({ error: msg });
  }
});

// ── 2027 photo calendar: up to 13 pictures (cover + Jan..Dec), one order ─────
// Fewer photos are repeated in order to fill all 13 pages. Prices come only
// from the server-side catalogues. Promo codes and gift cards work as usual.
router.post("/stripe/calendar-checkout", async (req: Request, res: Response) => {
  const body = req.body as { region?: string; photos?: unknown; successUrl?: string; cancelUrl?: string };
  const isUS = body.region === "us";
  const sku = isUS ? "US-CALENDAR-A4" : "calendar-a4";
  // Pet's Secret Diary: the 13 pages are painted and worded by us, from the pictures they approved.
  const diary = readDiary((req.body as { diary?: unknown }).diary);
  if (diary && "error" in diary) {
    res.status(400).json({ error: diary.error });
    return;
  }
  const photos = Array.isArray(body.photos)
    ? body.photos.filter((p): p is string => typeof p === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p) && p.length < 3_000_000)
    : [];
  if (!diary && (!photos.length || photos.length > 13)) {
    res.status(400).json({ error: "Please add between 1 and 13 photos." });
    return;
  }
  try {
    const stripe = await getUncachableStripeClient();
    const token = crypto.randomBytes(16).toString("hex");
    let pages: string[];
    if (diary) {
      const made = await diaryPages(diary, getCleanPreview);
      if (!made) {
        res.status(410).json({ expired: true, error: "Some of your pictures have timed out. Please paint them again (it's free), then buy." });
        return;
      }
      pages = made;
    } else {
      pages = Array.from({ length: 13 }, (_, i) => photos[i % photos.length]);
    }
    for (let i = 0; i < pages.length; i++) await storePhoto(`${token}-${i}`, pages[i]);

    const price = isUS ? US_SKU_PRICES[sku] : undefined;
    const uk = isUS ? undefined : SHOP_SKU_PRICES[sku as keyof typeof SHOP_SKU_PRICES];
    const lineItem = {
      price_data: {
        currency: isUS ? "usd" : "gbp",
        unit_amount: isUS ? price!.priceCents : uk!.pricePence,
        product_data: { name: isUS ? price!.name : uk!.name, metadata: { sku } },
      },
      quantity: 1,
    };
    const origin = `${req.protocol}://${req.get("host")}`;
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [lineItem],
      mode: "payment",
      allow_promotion_codes: true,
      shipping_address_collection: { allowed_countries: isUS ? ["US"] : ["GB"] },
      shipping_options: isUS ? usShippingOptions() : ukShippingOptions([sku]),
      success_url: body.successUrl || `${origin}/${isUS ? "us/" : ""}?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: body.cancelUrl || `${origin}/${isUS ? "us/" : ""}calendar`,
      metadata: { sku, photo_token: `${token}-0`, calendar_token: token, ...(isUS ? { region: "us" } : {}) },
      custom_text: {
        submit: {
          message: isUS ? US_CHECKOUT_NOTE : "Your calendar is made to order in the UK in about 5 working days, then posted free.",
        },
      },
    });
    res.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    req.log.error({ msg }, "stripe/calendar-checkout error");
    res.status(500).json({ error: msg });
  }
});

// ── Basket checkout: several gifts, each with its own picture, one order ─────
// Prices come only from SHOP_SKU_PRICES. Every item must also be mapped for
// Prodigi, so nothing can be paid for that we can't print. Baskets of 2+
// gifts get an automatic bundle discount (10% for 2, 12% for 3+) instead of
// promo codes, so the two can never stack.
const BUNDLE_COUPONS: Record<number, string> = { 10: "ONJJEM-BUNDLE-10", 12: "ONJJEM-BUNDLE-12" };

router.post("/stripe/cart-checkout", async (req: Request, res: Response) => {
  const body = req.body as {
    items?: { sku?: string; photoBase64?: string; cartoon?: boolean; cartoonFree?: boolean }[];
    successUrl?: string;
    cancelUrl?: string;
    region?: string;
    giveawayEmail?: string;
  };
  const isUS = body.region === "us";
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    res.status(400).json({ error: "Your basket is empty." });
    return;
  }
  if (items.length > 8) {
    res.status(400).json({ error: "Please keep it to 8 gifts per order." });
    return;
  }
  for (const it of items) {
    const sku = it.sku || "";
    const priced = isUS ? !!US_SKU_PRICES[sku] : !!SHOP_SKU_PRICES[sku as keyof typeof SHOP_SKU_PRICES];
    if (!priced || !PRODIGI_PRODUCTS[sku]) {
      res.status(400).json({ error: `Sorry, "${sku}" can't be ordered in a basket right now.` });
      return;
    }
    if (!it.photoBase64) {
      res.status(400).json({ error: "One of your gifts is missing its picture." });
      return;
    }
  }

  try {
    const stripe = await getUncachableStripeClient();

    const gwFreeCartoonBasket = !isUS && items.some((x) => x.cartoon) ? await isGiveawayEntrant(body.giveawayEmail) : false;
    const lineItems: any[] = [];
    const metadata: Record<string, string> = {};
    let firstToken = "";
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const entry = isUS
        ? { name: US_SKU_PRICES[it.sku!].name, pricePence: US_SKU_PRICES[it.sku!].priceCents }
        : (SHOP_SKU_PRICES as Record<string, { name: string; pricePence: number }>)[it.sku!];
      const token = crypto.randomBytes(12).toString("hex");
      await storePhoto(token, it.photoBase64!);
      if (i === 0) firstToken = token;
      else metadata[`item_${i}`] = `${it.sku}|${token}`;
      lineItems.push({
        price_data: {
          currency: isUS ? "usd" : "gbp",
          unit_amount: entry.pricePence,
          product_data: { name: entry.name, metadata: { sku: it.sku! } },
        },
        quantity: 1,
      });
      if (it.cartoon && !isUS && !XMAS_FREE_CARTOON() && !(it.sku || "").startsWith("XSWEAT-") && !(it.cartoonFree && HALLOWEEN_FREE_CARTOON(it.sku || "")) && !gwFreeCartoonBasket) {
        lineItems.push({
          price_data: {
            currency: "gbp",
            unit_amount: 199,
            product_data: { name: "Custom Cartoon Upgrade", metadata: { sku: "cartoon_addon" } },
          },
          quantity: 1,
        });
      }
    }

    metadata.sku = items[0].sku!;
    metadata.photo_token = firstToken;
    // Which basket gifts are cartoons, so the buyer gets their free digital copy.
    const cartoonIdx = items.map((it, i) => (it.cartoon ? String(i) : "")).filter(Boolean);
    if (cartoonIdx.length) metadata.cartoon_items = cartoonIdx.join(",");
    metadata.cart_count = String(items.length);
    if (isUS) metadata.region = "us";

    // 3 rolls of face wrapping paper (each with its own picture) = £39.99 (UK). Every full set of 3 is
    // priced at £13.33 a roll, and those rolls are left out of the bundle % so the two never stack.
    let rollDeal = false;
    if (false && !isUS) { // 3 rolls for £39.99 deal ended 19 Dec 2026
      const rollLines = (lineItems as any[]).filter((li) => li?.price_data?.product_data?.metadata?.sku === "giftwrap-roll2");
      for (let i = 0; i + 2 < rollLines.length; i += 3) {
        rollLines.slice(i, i + 3).forEach((li) => {
          li.price_data.unit_amount = 1333;
          li.price_data.product_data.name = `${li.price_data.product_data.name} (3 rolls for £39.99)`;
          li.price_data.product_data.metadata.rolldeal = "1";
        });
        rollDeal = true;
      }
    }

    // Automatic bundle discount
    const countable = items.filter((it) => it.sku !== "mug-addon").length;
    const percent = 0; // multi-buy discount switched off (was 10% for 2, 12% for 3+)
    let discounts: { coupon: string }[] | undefined;
    const hasExcluded = rollDeal || items.some((it) => NO_BUNDLE_DISCOUNT(it.sku || ""));
    // Black Friday (UK, to 30 Nov): one 12" cushion half price when the basket has a blanket or wall art of £30+.
    if (!isUS && BF_ACTIVE()) {
      const anchor = items.some((it) => HALF_CUSHION_ANCHOR(it.sku || "") && ((SHOP_SKU_PRICES as Record<string, { pricePence: number }>)[it.sku || ""]?.pricePence ?? 0) >= 3000);
      const cush = anchor ? (lineItems as any[]).find((li) => /^cushion-12-single$/.test(li?.price_data?.product_data?.metadata?.sku || "")) : null;
      if (cush) {
        cush.price_data.unit_amount = Math.round((cush.price_data.unit_amount as number) / 2);
        cush.price_data.product_data.name = `${cush.price_data.product_data.name} (HALF PRICE with your blanket / wall art)`;
        cush.price_data.product_data.metadata.halfprice = "1";
      }
    }
    const bfBasket = !isUS && BF_ACTIVE() && items.some((it) => BF_ELIGIBLE(it.sku || ""));
    if (bfBasket) {
      // Black Friday: 15% off eligible gifts, the normal bundle % on the others (never both on one gift).
      // Prices are lowered directly (not a coupon), so gift card / promo codes still work at checkout.
      for (const li of lineItems as any[]) {
        const sku = li?.price_data?.product_data?.metadata?.sku as string | undefined;
        if (!sku || sku === "cartoon_addon" || li.price_data.product_data.metadata?.halfprice) continue;
        const pct = BF_ELIGIBLE(sku) ? 15 : NO_BUNDLE_DISCOUNT(sku) ? 0 : percent;
        if (!pct) continue;
        li.price_data.unit_amount = Math.round((li.price_data.unit_amount as number) * (100 - pct) / 100);
        li.price_data.product_data.name = `${li.price_data.product_data.name} (${BF_ELIGIBLE(sku) ? "Black Friday 15% off" : `${pct}% bundle discount`})`;
      }
    } else if (percent && hasExcluded) {
      // Take the bundle % off the eligible gifts only (one-off amount coupon).
      const eligible = lineItems.reduce((sum: number, li: any, idx: number) => {
        const sku = li?.price_data?.product_data?.metadata?.sku as string | undefined;
        return sku && !NO_BUNDLE_DISCOUNT(sku) && !li?.price_data?.product_data?.metadata?.rolldeal ? sum + (li.price_data.unit_amount as number) * (li.quantity || 1) : sum;
      }, 0);
      const amountOff = Math.round((eligible * percent) / 100);
      if (amountOff > 0) {
        const c = await stripe.coupons.create({
          amount_off: amountOff,
          currency: isUS ? "usd" : "gbp",
          duration: "once",
          max_redemptions: 1,
          name: `Bundle discount (${percent}% off)`,
        });
        discounts = [{ coupon: c.id }];
      }
    } else if (percent) {
      const couponId = BUNDLE_COUPONS[percent];
      try {
        await stripe.coupons.retrieve(couponId);
      } catch {
        await stripe.coupons.create({
          id: couponId,
          percent_off: percent,
          duration: "forever",
          name: `Bundle discount (${percent}% off)`,
        });
      }
      discounts = [{ coupon: couponId }];
    }

    const origin = `${req.protocol}://${req.get("host")}`;
    const session = await createSessionSafe(stripe, {
      payment_method_types: ["card"],
      line_items: lineItems,
      mode: "payment",
      ...(discounts ? { discounts } : { allow_promotion_codes: true }),
      ...cartRecovery(body.remindMe),
      shipping_address_collection: { allowed_countries: isUS ? ["US"] : ["GB"] },
      shipping_options: isUS ? usShippingOptions() : ukShippingOptions(items.map((it) => it.sku || "")), // Free UK, plus Express where available
      success_url: body.successUrl || `${origin}/?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: body.cancelUrl || `${origin}/`,
      metadata,
      custom_text: {
        submit: {
          message: isUS ? US_CHECKOUT_NOTE : `Your ${items.length > 1 ? items.length + " gifts are" : "gift is"} made to order in the UK and posted together. Most orders arrive within a week.`,
        },
      },
    });

    res.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    req.log.error({ msg }, "stripe/cart-checkout error");
    res.status(500).json({ error: msg });
  }
});

// ── Create Stripe checkout for web subscriptions (monthly / annual) ───────────

router.post("/stripe/subscribe", async (req: Request, res: Response) => {
  const body = req.body as { plan?: "monthly" | "annual" };

  if (!body.plan || !["monthly", "annual"].includes(body.plan)) {
    res.status(400).json({ error: "plan must be 'monthly' or 'annual'" });
    return;
  }

  const interval = body.plan === "monthly" ? "month" : "year";

  try {
    const stripe = await getUncachableStripeClient();

    // Look up the subscription price directly via the Stripe API.
    // This avoids any dependency on the stripe-sync database schema.
    const priceList = await stripe.prices.list({
      active: true,
      type: "recurring",
      limit: 100,
    });

    const price = priceList.data.find(
      (p) => p.recurring?.interval === interval,
    );

    if (!price) {
      res.status(404).json({ error: `No active ${body.plan} subscription price found.` });
      return;
    }

    const priceId = price.id;
    const origin = `${req.protocol}://${req.get("host")}`;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "subscription",
      success_url: `${origin}/?subscribed=success`,
      cancel_url: `${origin}/#pricing`,
      custom_text: {
        submit: {
          message: "Your subscription starts immediately. Cancel anytime from your account.",
        },
      },
    });

    res.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    req.log.error({ msg }, "stripe/subscribe error");
    res.status(500).json({ error: msg });
  }
});

// ── Redeem free postcard gift ────────────────────────────────────────────────

router.post("/stripe/redeem-gift", async (req: Request, res: Response) => {
  const body = req.body as {
    giftSku?: string;
    photoBase64?: string;
    dogName?: string;
    successUrl?: string;
    cancelUrl?: string;
    couponCode?: string;
    international?: boolean;
  };

  if (!body.giftSku) {
    res.status(400).json({ error: "giftSku is required" });
    return;
  }

  try {
    const stripe = await getUncachableStripeClient();

    // ── Resolve gift price from server catalog ───────────────────────────────
    const catalogEntry = SHOP_SKU_PRICES[body.giftSku];
    let finalPrice: number;

    if (catalogEntry) {
      finalPrice = catalogEntry.pricePence;
    } else {
      // Fallback to Stripe product lookup
      const searchResults = await stripe.products.search({
        query: `active:"true" AND metadata["sku"]:"${body.giftSku}"`,
        limit: 1,
      });
      const product = searchResults.data[0];

      if (!product) {
        res.status(404).json({ error: "Gift product not found." });
        return;
      }

      const priceList = await stripe.prices.list({
        product: product.id,
        active: true,
        limit: 1,
      });

      if (!priceList.data[0]) {
        res.status(404).json({ error: "Gift price not found." });
        return;
      }

      finalPrice = priceList.data[0].unit_amount || 0;
    }

    // ── Handle photo storage + coupons ───────────────────────────────────────
    let photoToken: string | undefined;
    if (body.photoBase64) {
      photoToken = crypto.randomBytes(16).toString("hex");
      await storePhoto(photoToken, body.photoBase64);
    }

    const sessionDiscounts: { coupon: string }[] = [];
    if (body.couponCode) {
      const coupon = await stripe.coupons.retrieve(body.couponCode);
      if (coupon && coupon.valid) {
        sessionDiscounts.push({ coupon: body.couponCode });
      }
    }

    // ── Fetch gift details for product_data ──────────────────────────────────
    const gift = Object.values(SHOP_SKU_PRICES).find(
      (p) => p.sku === body.giftSku,
    );

    const origin = `${req.protocol}://${req.get("host")}`;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "gbp",
            unit_amount: finalPrice,
            product_data: {
              name: gift?.name || "Free Gift Postcard",
              metadata: { sku: body.giftSku },
            },
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      ...(sessionDiscounts.length > 0 ? { discounts: sessionDiscounts } : {}),
      shipping_address_collection: {
        allowed_countries: body.international
          ? ["US", "CA", "AU", "DE", "FR", "IE", "NL", "SE", "NO", "DK", "ID", "ET", "RO", "SG", "ES", "IT", "PT", "BE", "AT", "CH", "PL", "FI", "NZ", "JP", "AE", "SA", "IN", "MY", "PH", "TH", "ZA", "MX", "BR"]
          : ["GB"],
      },
      shipping_options: [
        { shipping_rate: body.international ? "shr_1UEeO9LkpMwsJmFNVCYOdr52" : "shr_1U88e4LkpMwsJmFN2uGD9IvH" },
      ],
      success_url: body.successUrl || `${origin}/?gift=claimed`,
      cancel_url: body.cancelUrl || `${origin}/`,
      metadata: {
        sku: body.giftSku,
        photo_token: photoToken,
        gift_redemption: "true",
        ...(body.dogName ? { dog_name: body.dogName } : {}),
      },
      custom_text: {
        submit: {
          message: `Your free ${body.dogName ? body.dogName + "'s" : "dog's"} postcard will be printed and dispatched within 3–5 working days.`,
        },
      },
    });

    res.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    req.log.error({ msg }, "stripe/redeem-gift error");
    res.status(500).json({ error: msg });
  }
});

// ── Fetch Stripe session details for GA4 purchase tracking ───────────────────
// Called by the frontend after successful checkout to log item-level data
router.get("/stripe/session/:sessionId", async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.params;
    if (!sessionId) {
      res.status(400).json({ error: "session_id required" });
      return;
    }
    const stripe = await getUncachableStripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["line_items", "line_items.data.price.product"],
    });
    res.status(200).json({
      id: session.id,
      amount_total: session.amount_total,
      currency: session.currency,
      payment_status: session.payment_status,
      line_items: {
        data: session.line_items?.data?.map((item: any) => ({
          quantity: item.quantity,
          price: {
            unit_amount: item.price?.unit_amount,
            product: {
              id: item.price?.product?.id,
              name: item.price?.product?.name,
            },
          },
        })) || [],
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not retrieve session";
    res.status(500).json({ error: msg });
  }
});

// US gift cards: digital, no shipping address needed. The webhook emails a one-time USD code.
router.post("/stripe/gift-card-checkout", async (req: Request, res: Response) => {
  const body = req.body as { sku?: string; successUrl?: string; cancelUrl?: string };
  const sku = body.sku || "";
  const cents = US_GIFT_CARDS[sku];
  if (!cents) { res.status(400).json({ error: "Unknown gift card." }); return; }
  try {
    const stripe = await getUncachableStripeClient();
    const origin = `${req.protocol}://${req.get("host")}`;
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      line_items: [{
        price_data: {
          currency: "usd",
          unit_amount: cents,
          product_data: { name: `ONJJEM Gift Card ($${cents / 100})`, metadata: { sku } },
        },
        quantity: 1,
      }],
      success_url: body.successUrl || `${origin}/us/?order=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: body.cancelUrl || `${origin}/us/gift-cards`,
      metadata: { sku, region: "us" },
      custom_text: { submit: { message: "Your gift card code is emailed to you straight after payment. It works on onjjem.com/us." } },
    });
    res.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: msg });
  }
});

export default router;
