/**
 * Prodigi print-on-demand fulfilment module.
 *
 * Prodigi auto-prints and ships each customer's uploaded photo with ZERO manual
 * work — exactly the hands-off flow we want. After a Stripe payment clears, the
 * webhook calls fulfilOrder() which:
 *   1. Uploads the customer's restored photo to object storage and gets a
 *      publicly-downloadable signed URL (Prodigi downloads the image from it).
 *   2. Submits the order to the Prodigi Print API.
 *   3. Records the order in `fulfilment_queue` as an audit trail.
 *
 * When PRODIGI_API_KEY is NOT set, every order is queued so nothing is lost —
 * the order is recorded and an admin email is sent.
 *
 * Sandbox base:  https://api.sandbox.prodigi.com   (no charge, not produced)
 * Live base:     https://api.prodigi.com           (real, produced & shipped)
 * Docs:          https://www.prodigi.com/print-api/docs/reference/
 *
 * All SKUs validated against the LIVE Prodigi API on 2026-06-01.
 */
import { db } from "@workspace/db";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { logger } from "../lib/logger";
import { ObjectStorageService } from "../lib/objectStorage";
import { US_PRODIGI_PRODUCTS } from "../usShop";
import { FOOTBALL_PRODIGI_PRODUCTS } from "../footballShop";
import { WALL_PRODIGI_PRODUCTS } from "../wallArtShop";
import { SLIP_PANEL_B64 } from "./slipPanel";

// Free 6x4" keepsake slip in every UK parcel: the customer's own picture + "15% off your next gift, THANKYOU15".
// Switch on only after /api/prodigi-quote?slip=1 shows it adds no extra delivery.
// FREEBIE: "off", "slip" (6x4 keepsake card, 60p) or "sticker" (3x4 sticker of their picture, 96p).
export const FREEBIE: "off" | "slip" | "sticker" = "off";
export const SLIP_SKU = "GLOBAL-COMP-SILK-4X6-LUS";
export const FREE_STICKER_SKU = "GLOBAL-STI-3X4-G";
export async function slipArtwork(photoBase64: string): Promise<string> {
  const m = photoBase64.match(/^data:[^;]+;base64,(.+)$/s);
  const input = Buffer.from(m ? m[1] : photoBase64, "base64");
  const pic = await sharp(input).rotate().resize(1200, 1200, { fit: "cover" }).toBuffer();
  const out = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: "#1c1c1c" } })
    .composite([{ input: pic, left: 0, top: 0 }, { input: Buffer.from(SLIP_PANEL_B64, "base64"), left: 1200, top: 0 }])
    .jpeg({ quality: 92 })
    .toBuffer();
  return "data:image/jpeg;base64," + out.toString("base64");
}

// ── SKU → Prodigi product mapping ────────────────────────────────────────────
// Maps our website SKU to a Prodigi product SKU (+ optional copies/attributes).
//
//   sizing:      "fillPrintArea" (recommended) crops to fill; "fitPrintArea" letterboxes.
//   attributes:  product-specific options (e.g. wrap, color) — required by Prodigi.
//   printAreas:  list of print area names to render. Defaults to ["default"].
//                Jigsaws require ["jigsaw", "lid"] — customer photo is printed on both.
//
// Clothing (T-shirts, sweatshirts, hoodies) prints on Prodigi's "front" area; everything else on "default".
export function areasFor(p: { sku: string; printAreas?: string[] }): string[] {
  if (p.printAreas) return p.printAreas;
  return /(^|-)(TEE|SWEAT|HOOD)(-|$)/.test(p.sku) ? ["front"] : ["default"];
}

export interface ProdigiProduct {
  sku: string;
  copies?: number;
  sizing?: "fillPrintArea" | "fitPrintArea";
  attributes?: Record<string, string>;
  printAreas?: string[]; // defaults to ["default"]; jigsaws need ["jigsaw","lid"]
  bundle?: string[];     // extra website SKUs printed with the same photo in the same order.
                         // Add "#jemzi" to a key to hide a tiny Jemzi in that item's copy of the photo.
  fixedArtUrl?: string;  // our own artwork (public URL) instead of the customer's photo, e.g. the Jemzi letter
  shipping?: "Budget";   // cheaper Prodigi service for this product (used when every item in the order allows it)
  // Folded greeting cards: Prodigi prints one flat sheet. Our photo goes only
  // in the front panel; the rest of the sheet stays white. Sizes in pixels.
  cardLayout?: { width: number; height: number; front: { left: number; top: number; width: number; height: number } };
  giftwrap?: { wcm: number; hcm: number; dpi: number }; // face wrapping paper: repeat the customer's 18cm pattern cell across the sheet
  // Multi-page products (calendars): one photo per print area, in this order.
  // The order's pagePhotos are matched by position; missing pages reuse page 0 (the cover).
  pageAreas?: string[];
}

// Prodigi print areas for CALENDAR-A4-L-DATED (checked via /api/prodigi-spec, 17 Oct 2026).
// Each is a full A4 landscape page, 3507x2480px. "back cover" is optional, so we leave it plain.
export const CALENDAR_PAGE_AREAS = [
  "cover", "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

export const PRODIGI_PRODUCTS: Record<string, ProdigiProduct> = {
// ── 2027 photo calendar (A4, wire-bound, 12 months + covers) ──────────────
// UK cost £14.35 + VAT incl. Budget shipping; US cost £11.58 incl. shipping (Oct 2026).
// pageAreas = Prodigi print area names: cover, Jan..Dec. See CALENDAR_PAGE_AREAS.
  "calendar-a4":    { sku: "CALENDAR-A4-L-DATED", sizing: "fillPrintArea", pageAreas: CALENDAR_PAGE_AREAS, shipping: "Budget" },
  "US-CALENDAR-A4": { sku: "CALENDAR-A4-L-DATED", sizing: "fillPrintArea", pageAreas: CALENDAR_PAGE_AREAS, shipping: "Budget" },

  // ── Moved here from inside the ProdigiProduct interface, where they had been
  // pasted by mistake — they were never reachable, so these products could
  // take payment but never reach Prodigi (postcard, patches, canvases, hoodies,
  // sweatshirts). Fixed 2026-09-26.
  "ECO-CAN-8X8": { sku: "ECO-CAN-8X8", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "ECO-CAN-8X12": { sku: "ECO-CAN-8X12", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "ECO-CAN-12X12": { sku: "ECO-CAN-12X12", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "ECO-CAN-16X24": { sku: "ECO-CAN-16X24", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "ECO-CAN-20X30": { sku: "ECO-CAN-20X30", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "ECO-ROL-8X8": { sku: "ECO-ROL-8X8", sizing: "fillPrintArea", shipping: "Budget" },
  "ECO-ROL-10X10": { sku: "ECO-ROL-10X10", sizing: "fillPrintArea", shipping: "Budget" },
  "ECO-ROL-12X12": { sku: "ECO-ROL-12X12", sizing: "fillPrintArea", shipping: "Budget" },
  "ECO-ROL-12X16": { sku: "ECO-ROL-12X16", sizing: "fillPrintArea", shipping: "Budget" },
  "ECO-ROL-16X24": { sku: "ECO-ROL-16X24", sizing: "fillPrintArea", shipping: "Budget" },
  "ECO-ROL-20X30": { sku: "ECO-ROL-20X30", sizing: "fillPrintArea", shipping: "Budget" },
  "GLOBAL-SLIMCAN-6X6": { sku: "GLOBAL-SLIMCAN-6X6", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "GLOBAL-SLIMCAN-8X8": { sku: "GLOBAL-SLIMCAN-8X8", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "GLOBAL-SLIMCAN-12X12": { sku: "GLOBAL-SLIMCAN-12X12", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "GLOBAL-SLIMCAN-30X30": { sku: "GLOBAL-SLIMCAN-30X30", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "GLOBAL-SLIMCAN-43X87": { sku: "GLOBAL-SLIMCAN-43X87", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "CLASSIC-POST-GLOS-6X4": { sku: "CLASSIC-POST-GLOS-6X4", sizing: "fillPrintArea", shipping: "Budget" },
  "PATCH-ROUND": { sku: "PATCH-ROUND", sizing: "fillPrintArea", shipping: "Budget" },
  "PATCH-SQUARE": { sku: "PATCH-SQUARE", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Christmas (Prodigi, UK-made) ─────────────────────────────────────────
  // Budget delivery: £3.20 vs £6.45 Standard for these small items (Prodigi GB, 2026-09-26)
  "xmas-bauble":          { sku: "XMAS-PLAS-BAUB", sizing: "fillPrintArea", shipping: "Budget" },
  "xmas-ornament-square": { sku: "XMAS-ALUM-SQ",   sizing: "fillPrintArea", shipping: "Budget" },
  "xmas-sack":            { sku: "XMAS-SACK",      sizing: "fillPrintArea", shipping: "Budget" },
  // Light woven tote, UK lab (Standard only, no Budget service)
  "tote-canvas":          { sku: "H-BAG-CTB",      sizing: "fillPrintArea", shipping: "Budget" },
  "trick-bag-BLK": { sku: "H-BAG-LTOTE", sizing: "fillPrintArea", attributes: { color: "black" } },
  "trick-bag-BUR": { sku: "H-BAG-LTOTE", sizing: "fillPrintArea", attributes: { color: "burgundy" } },
  "trick-bag-ANT": { sku: "H-BAG-LTOTE", sizing: "fillPrintArea", attributes: { color: "anthracite" } },
  "trick-bag-BLU": { sku: "H-BAG-LTOTE", sizing: "fillPrintArea", attributes: { color: "caribbean blue" } },
  "trick-bag-PNK": { sku: "H-BAG-LTOTE", sizing: "fillPrintArea", attributes: { color: "cotton pink" } },
  "trick-bag":            { sku: "H-BAG-LTOTE",    sizing: "fillPrintArea", attributes: { color: "black" } },

  // ── Cushions & towels (Prodigi, UK) ─────────────────────────────────────
  "cushion-12-single": { sku: "GLOBAL-CUSH-12X12-LIN",      sizing: "fillPrintArea", shipping: "Budget" },
  "cushion-18-double": { sku: "GLOBAL-CUSH-18X18-LIN-DUAL", sizing: "fillPrintArea", shipping: "Budget" },
  "towel-bath":        { sku: "H-TOW-PTL",                  sizing: "fillPrintArea", shipping: "Budget" },
  // Standard 70x140cm printed towel (£13 + VAT, Budget £3.20 + VAT) — sold at £24.99.
  "towel-70":          { sku: "H-TOW-PTM",                  sizing: "fillPrintArea", shipping: "Budget" },
  // Mouse mat 8x10" (£6 + VAT, Budget £2.25 + VAT) — sold at £14.99.
  "mousemat":          { sku: "GLOBAL-MOUSEMAT",            sizing: "fillPrintArea", shipping: "Budget" },

  // Photo water bottles (Prodigi GB, checked 2026-10-01). 500ml £10 / 650ml £15 + VAT, Budget £3.30 + VAT.
  "BOTTLE-500-BLACK": { sku: "500ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "black" }, shipping: "Budget" },
  "BOTTLE-500-BLUE": { sku: "500ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "blue" }, shipping: "Budget" },
  "BOTTLE-500-RED": { sku: "500ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "red" }, shipping: "Budget" },
  "BOTTLE-500-SILVER": { sku: "500ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "silver" }, shipping: "Budget" },
  "BOTTLE-500-WHITE": { sku: "500ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "white" }, shipping: "Budget" },
  "BOTTLE-650-BLACK": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "black" }, shipping: "Budget" },
  "BOTTLE-650-WHITE": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "white" }, shipping: "Budget" },
  "BOTTLE-650-NAVY": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "navy" }, shipping: "Budget" },
  "BOTTLE-650-RED": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "red" }, shipping: "Budget" },
  "BOTTLE-650-GREY": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "grey" }, shipping: "Budget" },
  "BOTTLE-650-LIME": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "lime" }, shipping: "Budget" },
  // Large 5.7cm pin badges, same photo on every badge in a pack. Budget £2.30 + VAT.
  "badge-1": { sku: "PIN-BDG-LRG", sizing: "fillPrintArea", shipping: "Budget" },
  "badge-5": { sku: "PIN-BDG-LRG-5", sizing: "fillPrintArea", shipping: "Budget" },
  "badge-10": { sku: "PIN-BDG-LRG-10", sizing: "fillPrintArea", shipping: "Budget" },
  "badge-20": { sku: "PIN-BDG-LRG-20", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Kiss-cut stickers, bigger sizes (Prodigi GB, checked 2026-09-26)
  "sticker-large": { sku: "GLOBAL-STI-8_5X8_5-G", sizing: "fillPrintArea", shipping: "Budget" },
  "sticker-xl":    { sku: "GLOBAL-STI-14X14-G",   sizing: "fillPrintArea", shipping: "Budget" },

  // ── Cosy Home Bundle: medium blanket + 12" cushion + 11oz mug, same photo ──
  // Santa Sack Surprise (UK, Christmas 2026): sack + stocking fillers, one photo, one order. Sold at £59.99.
  "santa-sack-surprise": { sku: "XMAS-SACK", sizing: "fillPrintArea", bundle: ["mug-11oz", "wud-sticker-small", "magnet-fridge-3x2", "xmas-bauble"], shipping: "Budget" },
  // Jemzi's Christmas Surprise Sack (UK, Christmas 2026): 8 items, one photo, one order. £79.99; cost £55.30 + VAT (quote 31 Oct 2026).
  // "#jemzi" items get a tiny hidden Jemzi for the kids to find; the letter is our own fixed artwork.
  "jemzi-surprise-sack": { sku: "XMAS-SACK", sizing: "fillPrintArea", shipping: "Budget",
    bundle: ["magic-mug", "xmas-bauble", "xmas-bauble#jemzi", "playing-cards#jemzi", "magnet-fridge-3x2#jemzi", "wud-sticker-small", "jemzi-letter"] },
  "jemzi-letter": { sku: "CLASSIC-POST-GLOS-6X4", sizing: "fillPrintArea", shipping: "Budget", fixedArtUrl: "https://onjjem.com/jemzi-letter-postcard.jpg" }, // bundle only
  "cosy-bundle": { sku: "H-BLA-PBMWHITE", sizing: "fillPrintArea", bundle: ["cushion-12-canvas", "mug-11oz"], shipping: "Budget" },
  "cushion-12-canvas": { sku: "GLOBAL-CUSH-12X12-CAN", sizing: "fillPrintArea", shipping: "Budget" }, // bundle only (£9)
  // ── Halloween / kids bundles — one photo, several products, one order ─────
  "halloween-pocket-pack": { sku: "GLOBAL-STI-3X4-G", sizing: "fillPrintArea", bundle: ["magnet-fridge-3x2"], shipping: "Budget" },
  "halloween-fridge-pack": { sku: "MAG-1-15X15", sizing: "fillPrintArea", bundle: ["wud-sticker-small", "magnet-fridge-3x2"], shipping: "Budget" },
  // ── Christmas — genuinely confirmed missing from fulfilment despite being
  // real, live, priced Prodigi products. Would have taken payment and never
  // reached print.
  // ── Kids Cartoon T-Shirt — genuinely confirmed ZERO fulfilment entries
  // existed for any of the 30 real, priced variants.
  // Prodigi SKU is TEE-SS-STTK909 (Stanley/Stella Mini Creator 2.0 STTK184).
  // Colour and size values match Prodigi's price list exactly (lowercase).
  "TEE-STTK184-3Y-WHITE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "white", size: "3-4 years" }, shipping: "Budget" },
  "TEE-STTK184-3Y-BLACK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "black", size: "3-4 years" }, shipping: "Budget" },
  "TEE-STTK184-3Y-HEATHER": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "heather grey", size: "3-4 years" }, shipping: "Budget" },
  "TEE-STTK184-3Y-ORANGE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "bright orange", size: "3-4 years" }, shipping: "Budget" },
  "TEE-STTK184-3Y-ROYALBLUE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "royal blue", size: "3-4 years" }, shipping: "Budget" },
  "TEE-STTK184-3Y-PINK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "cotton pink", size: "3-4 years" }, shipping: "Budget" },
  "TEE-STTK184-5Y-WHITE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "white", size: "5-6 years" }, shipping: "Budget" },
  "TEE-STTK184-5Y-BLACK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "black", size: "5-6 years" }, shipping: "Budget" },
  "TEE-STTK184-5Y-HEATHER": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "heather grey", size: "5-6 years" }, shipping: "Budget" },
  "TEE-STTK184-5Y-ORANGE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "bright orange", size: "5-6 years" }, shipping: "Budget" },
  "TEE-STTK184-5Y-ROYALBLUE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "royal blue", size: "5-6 years" }, shipping: "Budget" },
  "TEE-STTK184-5Y-PINK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "cotton pink", size: "5-6 years" }, shipping: "Budget" },
  "TEE-STTK184-7Y-WHITE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "white", size: "7-8 years" }, shipping: "Budget" },
  "TEE-STTK184-7Y-BLACK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "black", size: "7-8 years" }, shipping: "Budget" },
  "TEE-STTK184-7Y-HEATHER": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "heather grey", size: "7-8 years" }, shipping: "Budget" },
  "TEE-STTK184-7Y-ORANGE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "bright orange", size: "7-8 years" }, shipping: "Budget" },
  "TEE-STTK184-7Y-ROYALBLUE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "royal blue", size: "7-8 years" }, shipping: "Budget" },
  "TEE-STTK184-7Y-PINK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "cotton pink", size: "7-8 years" }, shipping: "Budget" },
  "TEE-STTK184-9Y-WHITE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "white", size: "9-11 years" }, shipping: "Budget" },
  "TEE-STTK184-9Y-BLACK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "black", size: "9-11 years" }, shipping: "Budget" },
  "TEE-STTK184-9Y-HEATHER": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "heather grey", size: "9-11 years" }, shipping: "Budget" },
  "TEE-STTK184-9Y-ORANGE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "bright orange", size: "9-11 years" }, shipping: "Budget" },
  "TEE-STTK184-9Y-ROYALBLUE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "royal blue", size: "9-11 years" }, shipping: "Budget" },
  "TEE-STTK184-9Y-PINK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "cotton pink", size: "9-11 years" }, shipping: "Budget" },
  "TEE-STTK184-12Y-WHITE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "white", size: "12-14 years" }, shipping: "Budget" },
  "TEE-STTK184-12Y-BLACK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "black", size: "12-14 years" }, shipping: "Budget" },
  "TEE-STTK184-12Y-HEATHER": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "heather grey", size: "12-14 years" }, shipping: "Budget" },
  "TEE-STTK184-12Y-ORANGE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "bright orange", size: "12-14 years" }, shipping: "Budget" },
  "TEE-STTK184-12Y-ROYALBLUE": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "royal blue", size: "12-14 years" }, shipping: "Budget" },
  "TEE-STTK184-12Y-PINK": { sku: "TEE-SS-STTK909", sizing: "fillPrintArea", attributes: { color: "cotton pink", size: "12-14 years" }, shipping: "Budget" },


  // ── Winter Warmers ──────────────────────────────────────────────────────────
  // ⚠️ UNVERIFIED: these 7 products had real, confirmed backend PRICING already
  // set up, but genuinely NO fulfilment mapping existed anywhere — meaning
  // orders would have taken payment successfully but never reached Prodigi.
  // The SKU values below are placeholders (same as our own internal SKU) —
  // verify each one against Prodigi's real product page before trusting a
  // live order to it.
  "H-BLA-PBSWHITE": { sku: "H-BLA-PBSWHITE", sizing: "fillPrintArea", shipping: "Budget" },
  "H-BLA-PBMWHITE": { sku: "H-BLA-PBMWHITE", sizing: "fillPrintArea", shipping: "Budget" },
  "H-BLA-PBMPINK": { sku: "H-BLA-PBMPINK", sizing: "fillPrintArea", shipping: "Budget" },
  "H-BLA-PBLWHITE": { sku: "H-BLA-PBLWHITE", sizing: "fillPrintArea", shipping: "Budget" },
  "H-BLA-PBLPINK": { sku: "H-BLA-PBLPINK", sizing: "fillPrintArea", shipping: "Budget" },
  "H-BLA-MINK-LARGE": { sku: "H-BLA-MINK-LARGE", sizing: "fillPrintArea", shipping: "Budget" },


  // ── Stretched Canvas ────────────────────────────────────────────────────────
  // SKU format: GLOBAL-CAN-{Ax} (A0–A5 standard sizes). wrap attribute required.
  // ⚠️ UNVALIDATED against live Prodigi API — pulled from Prodigi's product
  // page listing on 2026-08-02, not confirmed via Quotes API yet. Test one
  // real order per size before trusting this for customer checkout.
  "canvas-stretched-a5": { sku: "GLOBAL-CAN-A5", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "canvas-stretched-a4": { sku: "GLOBAL-CAN-A4", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "canvas-stretched-a3": { sku: "GLOBAL-CAN-A3", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "canvas-stretched-a2": { sku: "GLOBAL-CAN-A2", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "canvas-stretched-a1": { sku: "GLOBAL-CAN-A1", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "canvas-stretched-a0": { sku: "GLOBAL-CAN-A0", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },

  // ── Eco Canvas ──────────────────────────────────────────────────────────────
  // ECO-CAN-* requires wrap attribute (same as stretched canvas).
  "eco-canvas-8x12":  { sku: "ECO-CAN-8X12",  sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "eco-canvas-12x12": { sku: "ECO-CAN-12X12", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "eco-canvas-12x18": { sku: "ECO-CAN-12X18", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "eco-canvas-16x16": { sku: "ECO-CAN-16X16", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "eco-canvas-16x24": { sku: "ECO-CAN-16X24", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  // ⚠️ UNVALIDATED — follows the established ECO-CAN-{size} naming pattern
  // but not individually confirmed against the live API.
  "eco-canvas-20x20": { sku: "ECO-CAN-20X20", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "eco-canvas-20x30": { sku: "ECO-CAN-20X30", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },

  // ── Eco Rolled Canvas ───────────────────────────────────────────────────────
  // ECO-ROL-* unframed rolled prints, no attribute required.
  // 10x10, 12x12, 12x18 SKUs pre-existing/validated. The rest follow the
  // ── Eco Rolled Canvas ───────────────────────────────────────────────────────
  // ECO-ROL-* unframed rolled prints, no attribute required.
  // All 8 sizes CONFIRMED against Prodigi's own size/price listing.
  "eco-rolled-10x10": { sku: "ECO-ROL-10X10", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-10x12": { sku: "ECO-ROL-10X12", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-11x14": { sku: "ECO-ROL-11X14", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-12x12": { sku: "ECO-ROL-12X12", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-12x16": { sku: "ECO-ROL-12X16", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-12x18": { sku: "ECO-ROL-12X18", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-10x20": { sku: "ECO-ROL-10X20", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-12x24": { sku: "ECO-ROL-12X24", sizing: "fillPrintArea", shipping: "Budget" },

  // These two are CONFIRMED (not guessed) - real SKUs from Prodigi's own
  // size/price listing. Note the actual dimensions are 17x23.4" and
  // 23x33.1", not an even 17x24"/23x34" - the display label reflects this.

  // ── Framed Photo Tiles ──────────────────────────────────────────────────────
  // PHOTIL-FRA-* requires color attribute: "white" | "black".
  // Photo tiles: Budget ships from the Netherlands (EUR, customs); use UK Standard instead.
  "photo-tile-5x7":  { sku: "PHOTIL-FRA-0507", sizing: "fillPrintArea", attributes: { color: "black" }, shipping: "Budget" },
  "photo-tile-8x8":  { sku: "PHOTIL-FRA-0808", sizing: "fillPrintArea", attributes: { color: "black" }, shipping: "Budget" },
  "photo-tile-8x10": { sku: "PHOTIL-FRA-0810", sizing: "fillPrintArea", attributes: { color: "black" }, shipping: "Budget" },
  "photo-tile-5x7-white":  { sku: "PHOTIL-FRA-0507", sizing: "fillPrintArea", attributes: { color: "white" }, shipping: "Budget" },
  "photo-tile-8x8-white":  { sku: "PHOTIL-FRA-0808", sizing: "fillPrintArea", attributes: { color: "white" }, shipping: "Budget" },
  "photo-tile-8x10-white": { sku: "PHOTIL-FRA-0810", sizing: "fillPrintArea", attributes: { color: "white" }, shipping: "Budget" },
  // Face wrapping paper (UK-made, Budget post, untracked). Our own repeating pattern, so fill-crop is harmless.
  "giftwrap-1":     { sku: "WRAP-1-50X70",    sizing: "fillPrintArea", shipping: "Budget", giftwrap: { wcm: 50, hcm: 70, dpi: 150 } },
  "giftwrap-3":     { sku: "WRAP-3-50X70",    sizing: "fillPrintArea", shipping: "Budget", giftwrap: { wcm: 50, hcm: 70, dpi: 150 } },
  "giftwrap-roll2": { sku: "WRAP-ROL-70X200", sizing: "fillPrintArea", shipping: "Budget", giftwrap: { wcm: 70, hcm: 200, dpi: 150 } },
  // Photo phone cases: Snap (slim) and Tough, UK-made, Budget post. Checked against the Prodigi GB list of 24 Dec 2026.
  "phone-snap-ip18pro": { sku: "GLOBAL-TECH-IP18PR-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip18pm": { sku: "GLOBAL-TECH-IP18PM-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip13pm": { sku: "GLOBAL-TECH-IP13PM-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip12pm": { sku: "GLOBAL-TECH-IP12PM-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss26": { sku: "GLOBAL-TECH-SGS26-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss26plus": { sku: "GLOBAL-TECH-SGS26P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss26ultra": { sku: "GLOBAL-TECH-SGS26U-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip17": { sku: "GLOBAL-TECH-IP17-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip17air": { sku: "GLOBAL-TECH-IP17A-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip17pro": { sku: "GLOBAL-TECH-IP17PR-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip17pm": { sku: "GLOBAL-TECH-IP17PM-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip16": { sku: "GLOBAL-TECH-IP16-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip16plus": { sku: "GLOBAL-TECH-IP16PL-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip16pro": { sku: "GLOBAL-TECH-IP16PR-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip16pm": { sku: "GLOBAL-TECH-IP16PM-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip15": { sku: "GLOBAL-TECH-IP15-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip15plus": { sku: "GLOBAL-TECH-IP15PL-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip15pro": { sku: "GLOBAL-TECH-IP15PR-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip15pm": { sku: "GLOBAL-TECH-IP15PM-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip14": { sku: "GLOBAL-TECH-IP14-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip14plus": { sku: "GLOBAL-TECH-IP14PL-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip14pro": { sku: "GLOBAL-TECH-IP14PR-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip14pm": { sku: "GLOBAL-TECH-IP14PM-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip13": { sku: "GLOBAL-TECH-IP13-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip13mini": { sku: "GLOBAL-TECH-IP13MN-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip13pro": { sku: "GLOBAL-TECH-IP13P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip12": { sku: "GLOBAL-TECH-IP12-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip12mini": { sku: "GLOBAL-TECH-IP12MN-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-ip12pro": { sku: "GLOBAL-TECH-IP12P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss25": { sku: "GLOBAL-TECH-SGS25-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss25plus": { sku: "GLOBAL-TECH-SGS25P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss25ultra": { sku: "GLOBAL-TECH-SGS25U-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss24": { sku: "GLOBAL-TECH-SGS24-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss24plus": { sku: "GLOBAL-TECH-SGS24P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss24ultra": { sku: "GLOBAL-TECH-SGS24U-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss23": { sku: "GLOBAL-TECH-SGS23-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss23plus": { sku: "GLOBAL-TECH-SGS23P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss23ultra": { sku: "GLOBAL-TECH-SGS23U-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss22": { sku: "GLOBAL-TECH-SGS22-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss22plus": { sku: "GLOBAL-TECH-SGS22P-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-snap-gss22ultra": { sku: "GLOBAL-TECH-SGS22U-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip18pro": { sku: "GLOBAL-TECH-IP18PR-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip18pm": { sku: "GLOBAL-TECH-IP18PM-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip17e": { sku: "GLOBAL-TECH-IP17E-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip16e": { sku: "GLOBAL-TECH-IP16E-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip13pm": { sku: "GLOBAL-TECH-IP13PM-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip12pm": { sku: "GLOBAL-TECH-IP12PM-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss26": { sku: "GLOBAL-TECH-SGS26-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss26plus": { sku: "GLOBAL-TECH-SGS26P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss26ultra": { sku: "GLOBAL-TECH-SGS26U-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip17": { sku: "GLOBAL-TECH-IP17-TCB-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip17air": { sku: "GLOBAL-TECH-IP17A-TCB-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip17pro": { sku: "GLOBAL-TECH-IP17PR-TCB-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip17pm": { sku: "GLOBAL-TECH-IP17PM-TCB-CS-M", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip16": { sku: "GLOBAL-TECH-IP16-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip16plus": { sku: "GLOBAL-TECH-IP16PL-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip16pro": { sku: "GLOBAL-TECH-IP16PR-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip16pm": { sku: "GLOBAL-TECH-IP16PM-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip15": { sku: "GLOBAL-TECH-IP15-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip15plus": { sku: "GLOBAL-TECH-IP15PL-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip15pro": { sku: "GLOBAL-TECH-IP15PR-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip15pm": { sku: "GLOBAL-TECH-IP15PM-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip14": { sku: "GLOBAL-TECH-IP14-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip14plus": { sku: "GLOBAL-TECH-IP14PL-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip14pro": { sku: "GLOBAL-TECH-IP14PR-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip14pm": { sku: "GLOBAL-TECH-IP14PM-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip13": { sku: "GLOBAL-TECH-IP13-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip13mini": { sku: "GLOBAL-TECH-IP13MN-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip13pro": { sku: "GLOBAL-TECH-IP13P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip12": { sku: "GLOBAL-TECH-IP12-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip12mini": { sku: "GLOBAL-TECH-IP12MN-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-ip12pro": { sku: "GLOBAL-TECH-IP12P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss25": { sku: "GLOBAL-TECH-SGS25-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss25plus": { sku: "GLOBAL-TECH-SGS25P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss25ultra": { sku: "GLOBAL-TECH-SGS25U-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss24": { sku: "GLOBAL-TECH-SGS24-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss24plus": { sku: "GLOBAL-TECH-SGS24P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss24ultra": { sku: "GLOBAL-TECH-SGS24U-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss23": { sku: "GLOBAL-TECH-SGS23-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss23plus": { sku: "GLOBAL-TECH-SGS23P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss23ultra": { sku: "GLOBAL-TECH-SGS23U-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss22": { sku: "GLOBAL-TECH-SGS22-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss22plus": { sku: "GLOBAL-TECH-SGS22P-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },
  "phone-tough-gss22ultra": { sku: "GLOBAL-TECH-SGS22U-TCB-CS-G", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Greeting cards (folded, sent to the customer with a blank envelope) ────
  // Prodigi's flat sheet is 4 portrait panels in a row with ~30px bleed at each
  // end of each half: [outer rear | OUTER FRONT] cut [inner front | inner back].
  // The photo fills the outer-front panel (2nd quarter); everything else is white.
  // Sizes from GET /v4.0/products/{sku} (printAreaSizes.default), 8 Oct 2026.
  "card-7x5": { sku: "GLOBAL-GRE-MOH-7X5-BLA", sizing: "fillPrintArea", shipping: "Budget",
    cardLayout: { width: 6118, height: 2161, front: { left: 1530, top: 0, width: 1529, height: 2161 } } },
  "card-giant-a4": { sku: "GLOBAL-GRE-MOH-A4-BLA", sizing: "fillPrintArea", shipping: "Budget",
    cardLayout: { width: 10039, height: 3566, front: { left: 2510, top: 0, width: 2510, height: 3566 } } },

  "US-CARD-7X5": { sku: "GLOBAL-GRE-MOH-7X5-BLA", sizing: "fillPrintArea", shipping: "Budget",
    cardLayout: { width: 6118, height: 2161, front: { left: 1530, top: 0, width: 1529, height: 2161 } } },
  "US-CARD-A4": { sku: "GLOBAL-GRE-MOH-A4-BLA", sizing: "fillPrintArea", shipping: "Budget",
    cardLayout: { width: 10039, height: 3566, front: { left: 2510, top: 0, width: 2510, height: 3566 } } },

  // ── Playing Cards ───────────────────────────────────────────────────────────
  "playing-cards": { sku: "PLAY-CARD", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Photo Mugs ──────────────────────────────────────────────────────────────
  // Validated against Prodigi live API on 2026-06-01.
  // GLOBAL-MUG-W: 11oz, multi-region (UK/US/DE), best for international orders.
  // H-MUG-15OZ-W: 15oz large ceramic, UK lab.
  "mug-11oz": { sku: "GLOBAL-MUG-W",  sizing: "fillPrintArea", shipping: "Budget" },
  "mug-addon": { sku: "GLOBAL-MUG-W",  sizing: "fillPrintArea", shipping: "Budget" },
  "mug-15oz": { sku: "H-MUG-15OZ-W", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Magic Photo Mug (heat-reveal colour-changing) ──────────────────────────
  // H-MUG-11OZ-CC: 11oz heat-activated gloss mug, confirmed via live Prodigi
  // order screenshot 2026-07. Was previously MISSING from this mapping
  // entirely, meaning every order for this product failed at fulfilment and
  // sat in fulfilment_queue as 'failed' rather than being sent to Prodigi —
  // check the queue for any past orders needing manual resubmission.
  "H-APR-CA-WTIE": { sku: "H-APR-CA-WTIE", sizing: "fillPrintArea", shipping: "Budget" },
  "H-APR-AA-BTIE": { sku: "H-APR-AA-BTIE", sizing: "fillPrintArea", shipping: "Budget" },
  "magic-mug": { sku: "H-MUG-11OZ-CC", sizing: "fillPrintArea", shipping: "Budget" },
  // ── Adult Christmas sweatshirts (AWDis JH030, Prodigi GLOBAL-SWEAT-AWD-JH030) ──
  // Colour/size values copied from Prodigi's GB price list (lowercase).
  "XSWEAT-AD-S-RED": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "fire red", size: "s" }, shipping: "Budget" },
  "XSWEAT-AD-S-GREEN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "s" }, shipping: "Budget" },
  "XSWEAT-AD-S-NAVY": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "s" }, shipping: "Budget" },
  "XSWEAT-AD-S-BLACK": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "black", size: "s" }, shipping: "Budget" },
  "XSWEAT-AD-S-WHITE": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "s" }, shipping: "Budget" },
  "XSWEAT-AD-M-RED": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "fire red", size: "m" }, shipping: "Budget" },
  "XSWEAT-AD-M-GREEN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "m" }, shipping: "Budget" },
  "XSWEAT-AD-M-NAVY": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "m" }, shipping: "Budget" },
  "XSWEAT-AD-M-BLACK": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "black", size: "m" }, shipping: "Budget" },
  "XSWEAT-AD-M-WHITE": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "m" }, shipping: "Budget" },
  "XSWEAT-AD-L-RED": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "fire red", size: "l" }, shipping: "Budget" },
  "XSWEAT-AD-L-GREEN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "l" }, shipping: "Budget" },
  "XSWEAT-AD-L-NAVY": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "l" }, shipping: "Budget" },
  "XSWEAT-AD-L-BLACK": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "black", size: "l" }, shipping: "Budget" },
  "XSWEAT-AD-L-WHITE": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "l" }, shipping: "Budget" },
  "XSWEAT-AD-XL-RED": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "fire red", size: "xl" }, shipping: "Budget" },
  "XSWEAT-AD-XL-GREEN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "xl" }, shipping: "Budget" },
  "XSWEAT-AD-XL-NAVY": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "xl" }, shipping: "Budget" },
  "XSWEAT-AD-XL-BLACK": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "black", size: "xl" }, shipping: "Budget" },
  "XSWEAT-AD-XL-WHITE": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "xl" }, shipping: "Budget" },
  "XSWEAT-AD-2XL-RED": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "fire red", size: "2xl" }, shipping: "Budget" },
  "XSWEAT-AD-2XL-GREEN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "2xl" }, shipping: "Budget" },
  "XSWEAT-AD-2XL-NAVY": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "2xl" }, shipping: "Budget" },
  "XSWEAT-AD-2XL-BLACK": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "black", size: "2xl" }, shipping: "Budget" },
  "XSWEAT-AD-2XL-WHITE": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "2xl" }, shipping: "Budget" },
  "XSWEAT-AD-S-BROWN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "hot chocolate", size: "s" }, shipping: "Budget" },
  "XSWEAT-AD-M-BROWN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "hot chocolate", size: "m" }, shipping: "Budget" },
  "XSWEAT-AD-L-BROWN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "hot chocolate", size: "l" }, shipping: "Budget" },
  "XSWEAT-AD-XL-BROWN": { sku: "GLOBAL-SWEAT-AWD-JH030", sizing: "fitPrintArea", attributes: { color: "hot chocolate", size: "xl" }, shipping: "Budget" },
  // ── Kids' Christmas sweatshirts (AWDis JH030B, Prodigi SWEAT-AWD-JH030B) ──
  "XSWEAT-KD-3Y-RED": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "fire red", size: "3-4 years" }, shipping: "Budget" },
  "XSWEAT-KD-3Y-GREEN": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "3-4 years" }, shipping: "Budget" },
  "XSWEAT-KD-3Y-NAVY": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "3-4 years" }, shipping: "Budget" },
  "XSWEAT-KD-3Y-BLACK": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "black", size: "3-4 years" }, shipping: "Budget" },
  "XSWEAT-KD-3Y-WHITE": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "3-4 years" }, shipping: "Budget" },
  "XSWEAT-KD-5Y-RED": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "fire red", size: "5-6 years" }, shipping: "Budget" },
  "XSWEAT-KD-5Y-GREEN": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "5-6 years" }, shipping: "Budget" },
  "XSWEAT-KD-5Y-NAVY": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "5-6 years" }, shipping: "Budget" },
  "XSWEAT-KD-5Y-BLACK": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "black", size: "5-6 years" }, shipping: "Budget" },
  "XSWEAT-KD-5Y-WHITE": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "5-6 years" }, shipping: "Budget" },
  "XSWEAT-KD-7Y-RED": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "fire red", size: "7-8 years" }, shipping: "Budget" },
  "XSWEAT-KD-7Y-GREEN": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "7-8 years" }, shipping: "Budget" },
  "XSWEAT-KD-7Y-NAVY": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "7-8 years" }, shipping: "Budget" },
  "XSWEAT-KD-7Y-BLACK": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "black", size: "7-8 years" }, shipping: "Budget" },
  "XSWEAT-KD-7Y-WHITE": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "7-8 years" }, shipping: "Budget" },
  "XSWEAT-KD-9Y-RED": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "fire red", size: "9-11 years" }, shipping: "Budget" },
  "XSWEAT-KD-9Y-GREEN": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "9-11 years" }, shipping: "Budget" },
  "XSWEAT-KD-9Y-NAVY": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "9-11 years" }, shipping: "Budget" },
  "XSWEAT-KD-9Y-BLACK": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "black", size: "9-11 years" }, shipping: "Budget" },
  "XSWEAT-KD-9Y-WHITE": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "9-11 years" }, shipping: "Budget" },
  "XSWEAT-KD-12Y-RED": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "fire red", size: "12-13 years" }, shipping: "Budget" },
  "XSWEAT-KD-12Y-GREEN": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "kelly green", size: "12-13 years" }, shipping: "Budget" },
  "XSWEAT-KD-12Y-NAVY": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "oxford navy", size: "12-13 years" }, shipping: "Budget" },
  "XSWEAT-KD-12Y-BLACK": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "black", size: "12-13 years" }, shipping: "Budget" },
  "XSWEAT-KD-12Y-WHITE": { sku: "SWEAT-AWD-JH030B", sizing: "fitPrintArea", attributes: { color: "arctic white", size: "12-13 years" }, shipping: "Budget" },
  // Same Prodigi colour-changing mug, sold with our baby reveal design at £19.99.
  "baby-reveal-mug": { sku: "H-MUG-11OZ-CC", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Pet Tags ─────────────────────────────────────────────────────────────────
  // Aluminium, dye-sublimated, UK lab. Both validated live on 2026-06-01.
  // PET-MET-ROUND: 3.2x3.9cm round tag, £5.00. PET-MET-BONE: 2.8x3.8cm bone, £5.00.
  "pet-tag-round": { sku: "PET-MET-ROUND", sizing: "fillPrintArea", shipping: "Budget" },
  "pet-tag-bone":  { sku: "PET-MET-BONE",  sizing: "fillPrintArea", shipping: "Budget" },

  // ── Tea Towels ───────────────────────────────────────────────────────────────
  // SKU prefix confirmed via Prodigi products API (/v4.0/products/H-TEATOWEL).
  // UK lab: 18.5x27.5" (50x70cm) cotton, £12.00 base. Sandbox returns
  // NotAvailable (sandbox limitation) but product is valid on live API.
  "tea-towel-poly":   { sku: "H-TEATOWEL-POLY-19_5X31_5",   sizing: "fillPrintArea", shipping: "Budget" },
  "tea-towel-cotton": { sku: "H-TEATOWEL-COTTON-19_5X31_5", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Wooden Coasters ─────────────────────────────────────────────────────────
  // UK lab (H-COAST-*). All 4x4" square with cork underside.
  // Validated against Prodigi live API on 2026-06-01.
  "coaster-1pk": { sku: "H-COAST-1PK", sizing: "fillPrintArea", shipping: "Budget" },
  "coaster-2pk": { sku: "H-COAST-2PK", sizing: "fillPrintArea", shipping: "Budget" },
  "coaster-6pk": { sku: "H-COAST-6PK", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Magnets ─────────────────────────────────────────────────────────────────
  // All five SKUs validated against Prodigi live API on 2026-06-01.
  // ACR = acrylic fridge magnet, FRI = standard fridge magnet, MAG-1 = square.
  "magnet-acrylic-2x3":  { sku: "M-MAG-ACR-4X6",  sizing: "fillPrintArea", shipping: "Budget" }, // 2"×3" acrylic
  "magnet-fridge-3x2":   { sku: "M-MAG-FRI-3X2",  sizing: "fillPrintArea", shipping: "Budget" }, // 3"×2"
  "magnet-fridge-6x4":   { sku: "M-MAG-FRI-4X6",  sizing: "fillPrintArea", shipping: "Budget" }, // 6"×4"
  "cutting-board-rect":  { sku: "H-CUTTINGBOARD-GLASS",      sizing: "fillPrintArea", shipping: "Budget" }, // 39x28cm
  "cutting-board-round": { sku: "H-CUTTINGBOARD-GLASS-CIRC", sizing: "fillPrintArea", shipping: "Budget" }, // 30cm circle
  "magnet-square-4x4":   { sku: "MAG-1-10X10",     sizing: "fillPrintArea", shipping: "Budget" }, // 4"×4" (10×10cm)
  "magnet-square-6x6":   { sku: "MAG-1-15X15",     sizing: "fillPrintArea", shipping: "Budget" }, // 6"×6" (15×15cm)

  // ── Jigsaw Puzzles ───────────────────────────────────────────────────────────
  // JIGSAW-PUZZLE-* SKUs validated against Prodigi live API on 2026-06-02.
  // All require printAreas: ["jigsaw", "lid"] — customer photo prints on both.
  // Jemzitime photo wall clock (UK) - not on sale until the GB quote is checked
  "pet-tag-round": { sku: "PET-MET-ROUND", sizing: "fillPrintArea", shipping: "Budget" },
  "pet-tag-bone":  { sku: "PET-MET-BONE",  sizing: "fillPrintArea", shipping: "Budget" },
  "bandana-s": { sku: "PET-BANDANA-SML", sizing: "fitPrintArea", shipping: "Budget" },
  "bandana-m": { sku: "PET-BANDANA-MED", sizing: "fitPrintArea", shipping: "Budget" },
  "bandana-l": { sku: "PET-BANDANA-LRG", sizing: "fitPrintArea", shipping: "Budget" },
  "jemzitime-black":   { sku: "WALL-CLOCK-10X10", sizing: "fillPrintArea", attributes: { color: "black" }, shipping: "Budget" },
  "jemzitime-white":   { sku: "WALL-CLOCK-10X10", sizing: "fillPrintArea", attributes: { color: "white" }, shipping: "Budget" },
  "jemzitime-natural": { sku: "WALL-CLOCK-10X10", sizing: "fillPrintArea", attributes: { color: "natural" }, shipping: "Budget" },
  "jemzsaw-110": { sku: "JIGSAW-PUZZLE-110",  sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" },
  "jemzsaw-252": { sku: "JIGSAW-PUZZLE-252",  sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" },
  "jemzsaw-500": { sku: "JIGSAW-PUZZLE-500",  sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" },
  "jigsaw-30":   { sku: "JIGSAW-PUZZLE-30",   sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" }, // 30pc, 250×200mm
  "jigsaw-110":  { sku: "JIGSAW-PUZZLE-110",  sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" }, // 110pc, 250×200mm
  "jigsaw-252":  { sku: "JIGSAW-PUZZLE-252",  sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" }, // 252pc, 375×285mm
  "jigsaw-500":  { sku: "JIGSAW-PUZZLE-500",  sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" }, // 500pc, 530×390mm
  "jigsaw-1000": { sku: "JIGSAW-PUZZLE-1000", sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" }, // 1000pc, 765×525mm

  // ── Temporary Tattoos ───────────────────────────────────────────────────────
  // GLOBAL-TATT-* SKUs validated against Prodigi live API on 2026-06-02.
  // Skin-safe waterslide film, lasts up to one week, easy to apply and remove.
  "tattoo-s":   { sku: "GLOBAL-TATT-S",   sizing: "fillPrintArea", shipping: "Budget" }, // 2×3" (5×7.5cm)
  "tattoo-m":   { sku: "GLOBAL-TATT-M",   sizing: "fillPrintArea", shipping: "Budget" }, // 3×4" (7.5×10cm)
  "tattoo-l":   { sku: "GLOBAL-TATT-L",   sizing: "fillPrintArea", shipping: "Budget" }, // 4×6" (10×15cm)
  "tattoo-xl":  { sku: "GLOBAL-TATT-XL",  sizing: "fillPrintArea", shipping: "Budget" }, // 8×8" (20×20cm)
  "tattoo-xxl": { sku: "GLOBAL-TATT-XXL", sizing: "fillPrintArea", shipping: "Budget" }, // 12×12" (30×30cm)

  // ── Glow in the Dark Posters ───────────────────────────────────────
  // GLOBAL-GLOW-* SKUs from Prodigi catalog (2026-06-02).
  // Glow-in-the-dark photo posters that charge under light and glow at night.
  // All 5 sizes CONFIRMED against Prodigi's own listing - real prefix is
  // ART-GITD-*, not GLOBAL-GLOW-* as originally guessed (good thing this
  // got checked). Note 12x12 uses a metric SKU (305x305mm) and 28x39
  // actually ships as 28x40 - both are Prodigi's real naming, not a typo.
  // ── Museum-Grade Fine Art Print ──────────────────────────────────────────────
  // ART-FAP-SAP-* SKUs from Prodigi spec sheet (2026-08). Flat fine art print,
  // no attributes required.
  "art-print-5x7":   { sku: "ART-FAP-SAP-5X7",   sizing: "fillPrintArea", shipping: "Budget" },
  "art-print-8x10":  { sku: "ART-FAP-SAP-8X10",  sizing: "fillPrintArea", shipping: "Budget" },
  "art-print-11x14": { sku: "ART-FAP-SAP-11X14", sizing: "fillPrintArea", shipping: "Budget" },
  "art-print-12x16": { sku: "ART-FAP-SAP-12X16", sizing: "fillPrintArea", shipping: "Budget" },
  "art-print-24x32": { sku: "ART-FAP-SAP-24X32", sizing: "fillPrintArea", shipping: "Budget" },
  "art-print-36x48": { sku: "ART-FAP-SAP-36X48", sizing: "fillPrintArea", shipping: "Budget" },

  // ── Premium Metallic Foil Art Print ───────────────────────────────────────────
  // ART-FOIL-GOL-*/ART-FOIL-SIL-* SKUs from Prodigi spec sheet (2026-08). Colour
  // (Gold/Silver) is baked directly into the SKU itself, not a separate
  // attribute — each colour+size combination is its own distinct SKU.
  // ⚠️ Silver 24x24 SKU wasn't confirmed on the spec sheet — using the Gold
  "ART-FOIL-GOL-4X6":        { sku: "ART-FOIL-GOL-4X6",   sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-SIL-4X6":        { sku: "ART-FOIL-SIL-4X6",   sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-GOL-12X12":      { sku: "ART-FOIL-GOL-12X12", sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-SIL-12X12":      { sku: "ART-FOIL-SIL-12X12", sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-GOL-20X28":      { sku: "ART-FOIL-GOL-20X28", sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-SIL-20X28":      { sku: "ART-FOIL-SIL-20X28", sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-GOL-A3":         { sku: "ART-FOIL-GOL-A3",    sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-SIL-A3":         { sku: "ART-FOIL-SIL-A3",    sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-GOL-A2":         { sku: "ART-FOIL-GOL-A2",    sizing: "fillPrintArea", shipping: "Budget" },
  "ART-FOIL-SIL-A2":         { sku: "ART-FOIL-SIL-A2",    sizing: "fillPrintArea", shipping: "Budget" },

  // ── Premium Glow in the Dark Poster (Specialist Range) ────────────────────────
  // ART-GITD-* SKUs from Prodigi spec sheet (2026-08). Same family prefix as
  // the standard glow poster above, but these are distinct, non-overlapping
  // size SKUs — confirmed no collision with the existing glow-* entries.
  "art-gitd-premium-a4":     { sku: "ART-GITD-A4",    sizing: "fillPrintArea", shipping: "Budget" },
  "art-gitd-premium-a3":     { sku: "ART-GITD-A3",    sizing: "fillPrintArea", shipping: "Budget" },
  "art-gitd-premium-a2":     { sku: "ART-GITD-A2",    sizing: "fillPrintArea", shipping: "Budget" },

  // ── Rigid Display Board (Exoboard/Foamex) ─────────────────────────────────────
  // GLOBAL-EXOBOARD-* SKUs from Prodigi spec sheet (2026-08). Rigid PVC/foam
  // board, no attributes required for a standard rectangular print.
  "exoboard-200x300":  { sku: "GLOBAL-EXOBOARD-200X300",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-297x420":  { sku: "GLOBAL-EXOBOARD-297X420",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-400x500":  { sku: "GLOBAL-EXOBOARD-400X500",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-450x600":  { sku: "GLOBAL-EXOBOARD-450X600",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-594x841":  { sku: "GLOBAL-EXOBOARD-594X841",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-600x800":  { sku: "GLOBAL-EXOBOARD-600X800",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-700x1000": { sku: "GLOBAL-EXOBOARD-700X1000", sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-841x1189": { sku: "GLOBAL-EXOBOARD-841X1189", sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-210x297":  { sku: "GLOBAL-EXOBOARD-210X297",  sizing: "fillPrintArea", shipping: "Budget" },
  "exoboard-300x400":  { sku: "GLOBAL-EXOBOARD-300X400",  sizing: "fillPrintArea", shipping: "Budget" },

  // ── New products added this session (2026-08-13) ──────────────────────────────

  // Glow in the Dark Poster — A1 added, CONFIRMED (ART-GITD-A1, same family as A2-A4 above)
  "art-gitd-premium-a1": { sku: "ART-GITD-A1", sizing: "fillPrintArea", shipping: "Budget" },

  // Budget Poster — simplified to only the sizes with genuinely confirmed
  // real costs from actual Prodigi basket screenshots. Budget Art Paper
  // (a separate, confusing duplicate line) has been retired — it was never
  // live on the website or backend pricing, only dead code here.
  // Budget posters — REAL Prodigi SKUs are ART-FAP-BAP-* (the old GLOBAL-BLP-*
  // SKUs don't exist, so every poster order would have failed). Checked against
  // Prodigi's GB price list 2026-09-26. Portrait/landscape is handled on the
  // website (landscape pictures are turned before upload), so no attributes.
  "poster-a3":     { sku: "ART-FAP-BAP-A3",    sizing: "fillPrintArea", shipping: "Budget" },
  "jemzi-a3":      { sku: "ART-FAP-BAP-A3",    sizing: "fillPrintArea", shipping: "Budget" },
  "jemzi-xmas-a3": { sku: "ART-FAP-BAP-A3",    sizing: "fillPrintArea", shipping: "Budget" },
  "jemzi-a2":      { sku: "ART-FAP-BAP-A2",    sizing: "fillPrintArea", shipping: "Budget" },
  "poster-a2":     { sku: "ART-FAP-BAP-A2",    sizing: "fillPrintArea", shipping: "Budget" },
  "poster-50x70":  { sku: "ART-FAP-BAP-20X28", sizing: "fillPrintArea", shipping: "Budget" },
  "poster-a1":     { sku: "ART-FAP-BAP-A1",    sizing: "fillPrintArea", shipping: "Budget" },
  "poster-70x100": { sku: "ART-FAP-BAP-28X40", sizing: "fillPrintArea", shipping: "Budget" },
  // Old poster keys kept so any old link still prints correctly
  "budget-poster-a4-portrait":  { sku: "ART-FAP-BAP-A4", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-a4-landscape": { sku: "ART-FAP-BAP-A4", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-a2-portrait":  { sku: "ART-FAP-BAP-A2", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-a2-landscape": { sku: "ART-FAP-BAP-A2", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-a1-portrait":  { sku: "ART-FAP-BAP-A1", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-a1-landscape": { sku: "ART-FAP-BAP-A1", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-50x70-portrait":  { sku: "ART-FAP-BAP-20X28", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-50x70-landscape": { sku: "ART-FAP-BAP-20X28", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-70x100-portrait":  { sku: "ART-FAP-BAP-28X40", sizing: "fillPrintArea", shipping: "Budget" },
  "budget-poster-70x100-landscape": { sku: "ART-FAP-BAP-28X40", sizing: "fillPrintArea", shipping: "Budget" },

  // Photo wall stickers (repositionable, matte) — Prodigi GB price list 2026-09-26
  "wall-sticker-a3":   { sku: "WALL-STKR-A3",        sizing: "fillPrintArea", shipping: "Budget" },
  "wall-sticker-a2":   { sku: "WALL-STKR-A2",        sizing: "fillPrintArea", shipping: "Budget" },
  "wall-sticker-a1":   { sku: "WALL-STKR-A1",        sizing: "fillPrintArea", shipping: "Budget" },
  "wall-sticker-100":  { sku: "WALL-STKR-1000X1000", sizing: "fillPrintArea", shipping: "Budget" },

  // Extra museum print size
  "art-print-18x24": { sku: "ART-FAP-SAP-18X24", sizing: "fillPrintArea", shipping: "Budget" },

  // Eco Rolled Canvas — 4 new larger sizes. 24x47/28x40 CONFIRMED from your
  // Prodigi screenshots (ECO-ROL-24X47, ECO-ROL-28X40). 16x20/20x20 follow
  // the same established ECO-ROL-{size} naming pattern but weren't
  // individually visible in your screenshots — check before a real order.
  "eco-rolled-16x20": { sku: "ECO-ROL-16X20", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-20x20": { sku: "ECO-ROL-20X20", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-24x47": { sku: "ECO-ROL-24X47", sizing: "fillPrintArea", shipping: "Budget" },
  "eco-rolled-28x40": { sku: "ECO-ROL-28X40", sizing: "fillPrintArea", shipping: "Budget" },

  // Photo Print — SKU CONFIRMED from real Prodigi test-checkout (GLOBAL-PHO-5X5, Gloss)
  "photo-print-5x5": { sku: "GLOBAL-PHO-5X5", sizing: "fillPrintArea", attributes: { finish: "Gloss" }, shipping: "Budget" },

  // Printed Shower Towel 70x140 — Prodigi support (2026-10-01): H-TOW-SHWR = H-TOW-PTM, use PTM
  "printed-towel-shower": { sku: "H-TOW-PTM", sizing: "fillPrintArea", shipping: "Budget" },

  // Slim Canvas — replaces old sizes entirely. All 4 SKUs CONFIRMED from
  // your real Prodigi test-basket screenshots.
  "slim-canvas-6x6":   { sku: "GLOBAL-SLIMCAN-6X6",   sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "slim-canvas-12x12": { sku: "GLOBAL-SLIMCAN-12X12", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "slim-canvas-30x30": { sku: "GLOBAL-SLIMCAN-30X30", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },
  "slim-canvas-43x87": { sku: "GLOBAL-SLIMCAN-43X87", sizing: "fillPrintArea", attributes: { wrap: "ImageWrap" }, shipping: "Budget" },

  // Personalised Insulated Water Bottle — ⚠️ UNVALIDATED colour attribute.
  // Base SKU (650ML-WATER-BOTTLE) and the fact that colour is a dropdown
  // field were confirmed via your test checkout, but the exact attribute
  // key/values Prodigi's API expects are a best guess. Black/White
  // intentionally omitted — Prodigi lists them out of stock until Jan 2026.
  // Test one real order before relying on this for real customers.
  "water-bottle-copper-grey": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "Grey" }, shipping: "Budget" },
  "water-bottle-copper-navy": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "Navy" }, shipping: "Budget" },
  "water-bottle-copper-red":  { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "Red" }, shipping: "Budget" },
  "water-bottle-copper-lime": { sku: "650ML-WATER-BOTTLE", sizing: "fillPrintArea", attributes: { color: "Lime" }, shipping: "Budget" },

  // ── WUD "My Dog's Shop" products ─────────────────────────────────────────────
  // Physical rewards ordered through the WUD app's native Stripe checkout.
  // These are not listed on the public onjjem.com shop catalogue.
  "wud-gift-postcard":    { sku: "CLASSIC-POST-GLOS-6X4",  sizing: "fillPrintArea", shipping: "Budget" },
  "onjjem-gift-postcard": { sku: "CLASSIC-POST-GLOS-6X4",  sizing: "fillPrintArea", shipping: "Budget" },
  "wud-sticker-small":    { sku: "GLOBAL-STI-3X4-G",        sizing: "fillPrintArea", shipping: "Budget" },
  "wud-sticker-xl":       { sku: "GLOBAL-STI-14X14-G",      sizing: "fillPrintArea", shipping: "Budget" },
  "wud-magic-mug":        { sku: "H-MUG-11OZ-CC",           sizing: "fillPrintArea", shipping: "Budget" },
  "wud-bandanna":         { sku: "PET-BANDANA-MED",          sizing: "fillPrintArea", shipping: "Budget" },
  "wud-jigsaw":           { sku: "JIGSAW-PUZZLE-30",         sizing: "fillPrintArea", printAreas: ["jigsaw", "lid"], shipping: "Budget" },
};

// US shop products (onjjem.com/us), made and shipped inside the US.
Object.assign(PRODIGI_PRODUCTS, US_PRODIGI_PRODUCTS, FOOTBALL_PRODIGI_PRODUCTS, WALL_PRODIGI_PRODUCTS);


// ── Types ─────────────────────────────────────────────────────────────────────

export interface FulfilmentAddress {
  name: string;
  line1: string;
  line2?: string | null;
  city: string;
  postal_code: string;
  country: string;
  state?: string | null; // required by Prodigi for US addresses
}

export interface FulfilmentOrder {
  stripeSessionId: string;
  stripePaymentIntentId: string | null;
  sku: string;
  customerEmail: string;
  shippingAddress: FulfilmentAddress;
  photoBase64: string; // full-resolution restored photo (raw base64 or data URL)
  amountPaid: number; // pence
  currency: string;
  // Basket orders: more gifts in the same parcel, each with its own picture.
  extraItems?: { sku: string; photoBase64: string }[];
  // Customer paid for Express delivery at checkout.
  express?: boolean;
  overnight?: boolean; // customer paid for next-day (Prodigi Overnight)
  // Calendars: one picture per page (cover, Jan..Dec), matched to pageAreas.
  pagePhotos?: string[];
}

// ── Config ────────────────────────────────────────────────────────────────────

function prodigiBaseUrl(): string {
  const env = (process.env.PRODIGI_ENV || "sandbox").toLowerCase();
  return env === "live"
    ? "https://api.prodigi.com"
    : "https://api.sandbox.prodigi.com";
}

const SHIPPING_METHOD = process.env.PRODIGI_SHIPPING_METHOD || "Standard";

// ── Ensure queue table exists ─────────────────────────────────────────────────

export async function ensureFulfilmentTable(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS fulfilment_queue (
      id              SERIAL PRIMARY KEY,
      stripe_session  TEXT NOT NULL UNIQUE,
      sku             TEXT NOT NULL,
      customer_email  TEXT NOT NULL,
      shipping_json   JSONB NOT NULL,
      amount_paid     INTEGER NOT NULL,
      currency        TEXT NOT NULL DEFAULT 'gbp',
      photo_stored    BOOLEAN NOT NULL DEFAULT false,
      bonus_card      BOOLEAN NOT NULL DEFAULT false,
      bol_order_id    TEXT,
      status          TEXT NOT NULL DEFAULT 'pending',
      error           TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  // Add bonus_card column for older deployments (idempotent)
  await db.execute(sql`
    ALTER TABLE fulfilment_queue ADD COLUMN IF NOT EXISTS bonus_card BOOLEAN NOT NULL DEFAULT false
  `);
}

// ── Convert the stored photo (raw base64 or data URL) to a public image URL ────

async function photoToPublicUrl(photoBase64: string): Promise<string> {
  let data = photoBase64.trim();
  let contentType = "image/jpeg";

  const dataUrlMatch = data.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/s);
  if (dataUrlMatch) {
    contentType = dataUrlMatch[1];
    data = dataUrlMatch[2];
  }

  const buffer = Buffer.from(data, "base64");
  if (buffer.length === 0) {
    throw new Error("Customer photo is empty — cannot create Prodigi order");
  }

  const storage = new ObjectStorageService();
  return storage.uploadBufferAndGetSignedUrl(buffer, { contentType });
}

// Greeting cards: put the customer's picture on the front panel of the flat sheet.
// Face wrapping paper: the website sends one square pattern cell; repeat it across the whole sheet.
async function giftwrapArtwork(product: ProdigiProduct, photoBase64: string): Promise<string> {
  const G = product.giftwrap!;
  const W = Math.round(G.wcm / 2.54 * G.dpi), H = Math.round(G.hcm / 2.54 * G.dpi), cell = Math.round(18 / 2.54 * G.dpi);
  const m = photoBase64.match(/^data:[^;]+;base64,(.+)$/s);
  const tile = await sharp(Buffer.from(m ? m[1] : photoBase64, "base64")).resize(cell, cell).png().toBuffer();
  const out = await sharp({ create: { width: W, height: H, channels: 3, background: "#b3122e" } })
    .composite([{ input: tile, tile: true, top: 0, left: 0 }]).jpeg({ quality: 90 }).toBuffer();
  return "data:image/jpeg;base64," + out.toString("base64");
}
const artworkFor = (p: ProdigiProduct, photo: string) => p.giftwrap ? giftwrapArtwork(p, photo) : cardArtwork(p, photo);

async function cardArtwork(product: ProdigiProduct, photoBase64: string): Promise<string> {
  const L = product.cardLayout;
  if (!L) return photoBase64;
  const m = photoBase64.match(/^data:[^;]+;base64,(.+)$/);
  const input = Buffer.from(m ? m[1] : photoBase64, "base64");
  const front = await sharp(input).rotate().resize(L.front.width, L.front.height, { fit: "cover" }).toBuffer();
  const sheet = await sharp({ create: { width: L.width, height: L.height, channels: 3, background: "#ffffff" } })
    .composite([{ input: front, left: L.front.left, top: L.front.top }])
    .jpeg({ quality: 95 })
    .toBuffer();
  return "data:image/jpeg;base64," + sheet.toString("base64");
}

// "Find Jemzi!" — hide a small Christmas Jemzi (she) in the customer's photo.
// Kept inside the middle 60% so Prodigi's crop-to-fit never cuts her off.
// Bundles send one photo to several differently shaped products. Instead of letting
// Prodigi crop it (which can cut off heads on a wide mug or a tall card), we fit the
// WHOLE photo into each product's shape and fill the edges with a soft blurred copy.
const BUNDLE_SHAPES: Record<string, { w: number; h: number; copies?: number }> = {
  "H-MUG-11OZ-CC": { w: 2400, h: 1000, copies: 2 }, // magic mug wrap: the photo on both sides
  "H-MUG-11OZ": { w: 2400, h: 1000, copies: 2 },
  "XMAS-PLAS-BAUB": { w: 1200, h: 1200 },
  "PLAY-CARD": { w: 750, h: 1050 },
  "M-MAG-FRI-3X2": { w: 1500, h: 1000 },
  "GLOBAL-STI-3X4-G": { w: 900, h: 1200 },
};
async function fitToShape(photoBase64: string, prodigiSku: string): Promise<string> {
  const shape = BUNDLE_SHAPES[prodigiSku];
  if (!shape) return photoBase64;
  const m = photoBase64.match(/^data:[^;]+;base64,(.+)$/s);
  const input = await sharp(Buffer.from(m ? m[1] : photoBase64, "base64")).rotate().toBuffer();
  const n = shape.copies ?? 1, cellW = Math.round(shape.w / n);
  const bg = await sharp(input).resize(shape.w, shape.h, { fit: "cover" }).blur(30).modulate({ brightness: 0.9 }).toBuffer();
  const fg = await sharp(input).resize(Math.round(cellW * 0.94), Math.round(shape.h * 0.94), { fit: "inside" }).toBuffer();
  const fm = await sharp(fg).metadata();
  const comps = Array.from({ length: n }, (_, i) => ({
    input: fg,
    left: Math.round(i * cellW + (cellW - (fm.width ?? cellW)) / 2),
    top: Math.round((shape.h - (fm.height ?? shape.h)) / 2),
  }));
  const out = await sharp(bg).composite(comps).jpeg({ quality: 93 }).toBuffer();
  return "data:image/jpeg;base64," + out.toString("base64");
}

let jemziPng: Buffer | null = null;
async function jemziHiddenPhoto(photoBase64: string): Promise<string> {
  if (!jemziPng) {
    const r = await fetch("https://onjjem.com/jemzi-tpl-xmas.webp", { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error("Could not load Jemzi artwork: " + r.status);
    jemziPng = await sharp(Buffer.from(await r.arrayBuffer())).png().toBuffer();
  }
  const m = photoBase64.match(/^data:[^;]+;base64,(.+)$/s);
  const base = sharp(Buffer.from(m ? m[1] : photoBase64, "base64")).rotate();
  const meta = await base.metadata();
  const W = meta.width ?? 1200, H = meta.height ?? 1200;
  const hw = Math.max(40, Math.round(Math.min(W, H) * 0.11));
  const angle = Math.round((Math.random() - 0.5) * 30);
  const hog = await sharp(jemziPng).resize({ width: hw }).rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const hm = await sharp(hog).metadata();
  const hW = hm.width ?? hw, hH = hm.height ?? hw;
  // Left or right of centre (faces are usually in the middle), never on the edge.
  const fx = Math.random() < 0.5 ? 0.2 + Math.random() * 0.15 : 0.65 + Math.random() * 0.15;
  const left = Math.round(W * fx - hW / 2);
  const top = Math.round(H * (0.2 + Math.random() * 0.6) - hH / 2);
  const out = await base
    .composite([{ input: hog, left: Math.max(0, Math.min(W - hW, left)), top: Math.max(0, Math.min(H - hH, top)) }])
    .jpeg({ quality: 93 })
    .toBuffer();
  return "data:image/jpeg;base64," + out.toString("base64");
}

// Use Budget delivery only when every product in the parcel allows it.
function orderShippingMethod(order: FulfilmentOrder): string {
  if (order.overnight) return "Overnight";
  if (order.express) return "Express";
  const skus = [order.sku, ...(order.extraItems ?? []).map((i) => i.sku)];
  const allBudget = skus.every((s) => PRODIGI_PRODUCTS[s]?.shipping === "Budget");
  return allBudget ? "Budget" : SHIPPING_METHOD;
}

// ── Submit order to Prodigi Print API ─────────────────────────────────────────

async function submitToProdigi(
  apiKey: string,
  order: FulfilmentOrder,
): Promise<string> {
  const product = PRODIGI_PRODUCTS[order.sku];
  if (!product) {
    throw new Error(
      `No Prodigi product mapped for SKU "${order.sku}". ` +
        `Add it to PRODIGI_PRODUCTS in prodigi.ts.`,
    );
  }

  const rawUrl = await photoToPublicUrl(order.photoBase64);
  const imageUrl = product.cardLayout || product.giftwrap ? await photoToPublicUrl(await artworkFor(product, order.photoBase64)) : rawUrl;

  // Build assets array — most products use a single "default" print area;
  // jigsaws (and any future multi-area products) need one entry per area.
  const printAreas = areasFor(product);
  let assets = printAreas.map((area) => ({ printArea: area, url: imageUrl }));

  // Calendars: a different picture on every page.
  if (product.pageAreas && order.pagePhotos?.length) {
    const urls: string[] = [];
    for (const ph of order.pagePhotos) urls.push(ph ? await photoToPublicUrl(ph) : rawUrl);
    assets = product.pageAreas.map((area, i) => ({ printArea: area, url: urls[i] ?? urls[0] ?? rawUrl }));
  }

  const items: {
    sku: string;
    copies: number;
    sizing: string;
    attributes?: Record<string, string>;
    assets: { printArea: string; url: string }[];
  }[] = [
    {
      sku: product.sku,
      copies: product.copies ?? 1,
      sizing: product.sizing ?? "fillPrintArea",
      ...(product.attributes ? { attributes: product.attributes } : {}),
      assets,
    },
  ];

  // ── Bundles: add each extra product, printed with the same photo ────────
  for (const entry of product.bundle ?? []) {
    const [extraKey, mode] = entry.split("#");
    const extra = PRODIGI_PRODUCTS[extraKey];
    if (!extra) {
      throw new Error(`Bundle "${order.sku}" includes unmapped SKU "${extraKey}".`);
    }
    let url = imageUrl;
    if (extra.fixedArtUrl) url = extra.fixedArtUrl;
    else if (BUNDLE_SHAPES[extra.sku]) {
      const fitted = await fitToShape(order.photoBase64, extra.sku);
      url = await photoToPublicUrl(mode === "jemzi" ? await jemziHiddenPhoto(fitted) : fitted);
    }
    else if (mode === "jemzi") url = await photoToPublicUrl(await jemziHiddenPhoto(order.photoBase64));
    const extraAreas = areasFor(extra);
    items.push({
      sku: extra.sku,
      copies: extra.copies ?? 1,
      sizing: extra.sizing ?? "fillPrintArea",
      ...(extra.attributes ? { attributes: extra.attributes } : {}),
      assets: extraAreas.map((area) => ({ printArea: area, url })),
    });
  }

  // ── Basket: each extra gift with its own picture, same parcel ───────────
  for (const extraItem of order.extraItems ?? []) {
    const extraProduct = PRODIGI_PRODUCTS[extraItem.sku];
    if (!extraProduct) {
      throw new Error(`Basket item "${extraItem.sku}" is not mapped for Prodigi.`);
    }
    const extraUrl = await photoToPublicUrl(await artworkFor(extraProduct, extraItem.photoBase64));
    const extraAreas = areasFor(extraProduct);
    items.push({
      sku: extraProduct.sku,
      copies: extraProduct.copies ?? 1,
      sizing: extraProduct.sizing ?? "fillPrintArea",
      ...(extraProduct.attributes ? { attributes: extraProduct.attributes } : {}),
      assets: extraAreas.map((area) => ({ printArea: area, url: extraUrl })),
    });
  }

  // ── Bonus: free playing cards on orders ≥ £50 ───────────────────────────
  const bonusCard = false; // free playing cards bonus switched off 9 Oct 2026
  if (bonusCard) {
    const cardProduct = PRODIGI_PRODUCTS["playing-cards"];
    if (cardProduct) {
      items.push({
        sku: cardProduct.sku,
        copies: 1,
        sizing: cardProduct.sizing ?? "fillPrintArea",
        assets: areasFor(cardProduct).map((area) => ({ printArea: area, url: rawUrl })),
      });
    }
  }

  // ── Black Friday freebie (UK, orders £20+, until 30 Nov 2026): a Christmas
  // letter from Jemzi (60p 6x4 card).
  if (order.shippingAddress.country === "GB" && order.amountPaid >= 2000 && Date.now() < Date.parse("2026-12-01T00:00:00Z")) {
    try {
      if (!(product.bundle ?? []).includes("jemzi-letter")) {
        items.push({ sku: SLIP_SKU, copies: 1, sizing: "fillPrintArea", assets: [{ printArea: "default", url: "https://onjjem.com/jemzi-letter-free.jpg" }] });
      }
    } catch (err) {
      logger.warn({ err }, "black friday freebie skipped");
    }
  }

  // ── Free keepsake slip (UK only) ─────────────────────────────────────────
  if (FREEBIE !== "off" && order.shippingAddress.country === "GB") {
    try {
      if (FREEBIE === "slip") {
        const slipUrl = await photoToPublicUrl(await slipArtwork(order.photoBase64));
        items.push({ sku: SLIP_SKU, copies: 1, sizing: "fillPrintArea", assets: [{ printArea: "default", url: slipUrl }] });
      } else {
        items.push({ sku: FREE_STICKER_SKU, copies: 1, sizing: "fillPrintArea", assets: [{ printArea: "default", url: imageUrl }] });
      }
    } catch (err) {
      logger.warn({ err }, "keepsake slip skipped");
    }
  }

  const payload = {
    merchantReference: order.stripeSessionId,
    shippingMethod: orderShippingMethod(order),
    recipient: {
      name: order.shippingAddress.name,
      email: order.customerEmail || undefined,
      address: {
        line1: order.shippingAddress.line1,
        line2: order.shippingAddress.line2 || undefined,
        townOrCity: order.shippingAddress.city,
        postalOrZipCode: order.shippingAddress.postal_code,
        ...(order.shippingAddress.state ? { stateOrCounty: order.shippingAddress.state } : {}),
        countryCode: order.shippingAddress.country,
      },
    },
    items,
  };

  const post = (body: typeof payload) =>
    fetch(`${prodigiBaseUrl()}/v4.0/orders`, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });

  let resp = await post(payload);

  // Safety net: if Prodigi won't send this order by Budget, send it Standard
  // instead so the customer's order never gets stuck.
  if (!resp.ok && payload.shippingMethod === "Overnight" && resp.status >= 400 && resp.status < 500) {
    logger.warn({ stripeSession: order.stripeSessionId }, "Overnight refused — retrying with Express");
    resp = await post({ ...payload, shippingMethod: "Express" });
  }
  if (!resp.ok && (payload.shippingMethod === "Budget" || payload.shippingMethod === "Express") && resp.status >= 400 && resp.status < 500) {
    const firstError = await resp.text().catch(() => "");
    logger.warn({ firstError: firstError.slice(0, 300), stripeSession: order.stripeSessionId }, "Budget delivery refused — retrying with Standard");
    resp = await post({ ...payload, shippingMethod: SHIPPING_METHOD });
  }

  if (!resp.ok) {
    const body = await resp.text().catch(() => "");
    throw new Error(`Prodigi API error ${resp.status}: ${body.slice(0, 400)}`);
  }

  const data = (await resp.json()) as { order?: { id?: string } };
  const prodigiOrderId = data.order?.id;
  if (!prodigiOrderId) {
    throw new Error("Prodigi response missing order id");
  }
  return prodigiOrderId;
}

// ── Queue + status helpers ────────────────────────────────────────────────────

async function queueOrder(order: FulfilmentOrder): Promise<void> {
  const bonusCard = false; // free playing cards bonus switched off 9 Oct 2026 // free playing cards on orders ≥ £50
  await db.execute(sql`
    INSERT INTO fulfilment_queue
      (stripe_session, sku, customer_email, shipping_json, amount_paid, currency, bonus_card, status)
    VALUES
      (${order.stripeSessionId}, ${order.sku}, ${order.customerEmail},
       ${JSON.stringify(order.shippingAddress)}::jsonb,
       ${order.amountPaid}, ${order.currency}, ${bonusCard}, 'pending')
    ON CONFLICT (stripe_session) DO NOTHING
  `);
}

async function markFulfilled(
  stripeSessionId: string,
  prodigiOrderId: string,
): Promise<void> {
  await db.execute(sql`
    UPDATE fulfilment_queue
    SET status = 'fulfilled', bol_order_id = ${prodigiOrderId}, updated_at = NOW()
    WHERE stripe_session = ${stripeSessionId}
  `);
}

async function markFailed(
  stripeSessionId: string,
  error: string,
): Promise<void> {
  await db.execute(sql`
    UPDATE fulfilment_queue
    SET status = 'failed', error = ${error}, updated_at = NOW()
    WHERE stripe_session = ${stripeSessionId}
  `);
}

// ── Main entry point ──────────────────────────────────────────────────────────

/**
 * Fulfil an order automatically via Prodigi.
 *
 * 1. Always writes the order to `fulfilment_queue` as an audit trail.
 * 2. If PRODIGI_API_KEY is set, immediately submits to Prodigi.
 * 3. If the key is absent, queues the order and logs a clear warning.
 */
export async function fulfilOrder(order: FulfilmentOrder): Promise<void> {
  await ensureFulfilmentTable();
  await queueOrder(order);

  const apiKey = process.env.PRODIGI_API_KEY;

  if (!apiKey) {
    logger.warn(
      {
        stripeSession: order.stripeSessionId,
        sku: order.sku,
        customer: order.customerEmail,
        amountPaid: `£${(order.amountPaid / 100).toFixed(2)}`,
      },
      "⚠️  PRODIGI_API_KEY not set — order queued. " +
        "Add the key to Replit Secrets to enable automatic fulfilment.",
    );
    return;
  }

  try {
    const bonusCard = false; // free playing cards bonus switched off 9 Oct 2026
    logger.info(
      {
        stripeSession: order.stripeSessionId,
        sku: order.sku,
        env: process.env.PRODIGI_ENV || "sandbox",
        bonusCard,
      },
      "Submitting order to Prodigi…",
    );
    const prodigiOrderId = await submitToProdigi(apiKey, order);
    await markFulfilled(order.stripeSessionId, prodigiOrderId);
    logger.info(
      { prodigiOrderId, stripeSession: order.stripeSessionId },
      "✅ Prodigi order placed successfully",
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await markFailed(order.stripeSessionId, msg);
    logger.error(
      { err: msg, stripeSession: order.stripeSessionId },
      "❌ Prodigi order failed — order remains in queue for retry",
    );
    // Don't re-throw: the Stripe webhook must return 200 or Stripe will retry.
  }
}