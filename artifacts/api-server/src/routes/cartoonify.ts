import { Router, Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { drawPicture, nearestShape, PICTURE_TOOLS, type Picture } from "../lib/drawPicture";
import { paintStorybook, cleanDetails, SCENES, type Photo } from "../lib/storybook";
import { clientIp, dailyLimit } from "../email/light";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const router = Router();

// ── Free preview tracking ────────────────────────────────────────────────────
// One free watermarked preview per email address — trying a different result
// after that is a paid £1.99 attempt, not another free retry — capped
// further by a limit per IP address (so someone can't just type a new fake
// email each time).
const DATA_DIR = process.env.RAILWAY_VOLUME_MOUNT_PATH || "/tmp";
const DATA_FILE = join(DATA_DIR, "cartoonify_free_previews.json");
const MAX_PREVIEWS_PER_IP_PER_DAY = 3;
// Phones on the same mobile network share one address, so the website is allowed more per address
// (it counts each phone's own free looks itself). The daily total stops a viral post, or someone
// playing about, from running up a big bill: each look costs about 4p.
const MAX_WEB_PREVIEWS_PER_IP_PER_DAY = 30;
const MAX_WEB_PREVIEWS_PER_DAY = Number(process.env.FREE_LOOKS_PER_DAY) || 1000;
const MAX_PREVIEWS_PER_EMAIL = 1;

function readStore(): { emails: Record<string, number>; ipDaily: Record<string, { day: string; count: number }> } {
  try {
    if (!existsSync(DATA_FILE)) return { emails: {}, ipDaily: {} };
    const parsed = JSON.parse(readFileSync(DATA_FILE, "utf8"));
    return { emails: parsed.emails ?? {}, ipDaily: parsed.ipDaily ?? {} };
  } catch {
    return { emails: {}, ipDaily: {} };
  }
}

function writeStore(store: ReturnType<typeof readStore>): void {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(DATA_FILE, JSON.stringify(store), "utf8");
  } catch (err) {
    console.error("cartoonify: failed to write preview tracking store", err);
  }
}

function recordEmailPreview(email: string): void {
  const store = readStore();
  const key = email.toLowerCase().trim();
  store.emails[key] = (store.emails[key] ?? 0) + 1;
  writeStore(store);
}

function emailPreviewsRemaining(email: string): number {
  const store = readStore();
  const used = store.emails[email.toLowerCase().trim()] ?? 0;
  return Math.max(0, MAX_PREVIEWS_PER_EMAIL - used);
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function hasIpExceededDailyLimit(ip: string): boolean {
  const store = readStore();
  const entry = store.ipDaily[ip];
  if (!entry || entry.day !== todayKey()) return false;
  return entry.count >= MAX_PREVIEWS_PER_IP_PER_DAY;
}

function recordIpPreview(ip: string): void {
  const store = readStore();
  const today = todayKey();
  const entry = store.ipDaily[ip];
  if (!entry || entry.day !== today) {
    store.ipDaily[ip] = { day: today, count: 1 };
  } else {
    entry.count += 1;
  }
  writeStore(store);
}

// Website free looks. Counted before the drawing starts, so lots of requests at once can't slip past the
// limit, and handed back if the drawing fails.
const webLooks = { day: "", total: 0, byIp: new Map<string, number>() };
function loadWebLooks(): void {
  const today = todayKey();
  if (webLooks.day === today) return;
  const saved = readStore().ipDaily["web:total"];
  webLooks.day = today;
  webLooks.total = saved && saved.day === today ? saved.count : 0;
  webLooks.byIp.clear();
}
function saveWebTotal(): void {
  const store = readStore();
  store.ipDaily["web:total"] = { day: webLooks.day, count: webLooks.total };
  writeStore(store);
}
function takeWebLook(ip: string): boolean {
  loadWebLooks();
  const mine = webLooks.byIp.get(ip) ?? 0;
  if (mine >= MAX_WEB_PREVIEWS_PER_IP_PER_DAY || webLooks.total >= MAX_WEB_PREVIEWS_PER_DAY) return false;
  webLooks.byIp.set(ip, mine + 1);
  webLooks.total += 1;
  saveWebTotal();
  return true;
}
function giveBackWebLook(ip: string, day: string): void {
  if (webLooks.day !== day) return;
  webLooks.byIp.set(ip, Math.max(0, (webLooks.byIp.get(ip) ?? 1) - 1));
  webLooks.total = Math.max(0, webLooks.total - 1);
  saveWebTotal();
}

function getAI() {
  const apiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Gemini AI integration not configured");
  }
  return new GoogleGenAI({ apiKey });
}

// ── Seasonal styles ──────────────────────────────────────────────────────────
// Extra instructions added to the main prompt when the page asks for a theme.
const STYLE_EXTRAS: Record<string, string> = {
  halloween:
    " THEME: Halloween. Dress the subject in a cute, friendly Halloween " +
    "costume that suits them (for example a little witch hat, a pumpkin " +
    "outfit, a friendly vampire cape or cat ears). Replace the background " +
    "with a cosy Halloween night: glowing jack-o'-lanterns, autumn leaves, " +
    "a big orange full moon, a few friendly cartoon bats and warm orange and " +
    "purple lighting, all drawn in the same cartoon style as the " +
    "characters. Keep it cheerful and cute, never scary or gory, " +
    "suitable for young children. The theme must not make anyone look " +
    "less cartoon-like: every face is still a fully animated character.",
  royal:
    " THEME: Royal portrait. Dress every person and pet as royalty: a " +
    "sparkling golden jewelled crown, a rich red velvet royal robe with a " +
    "white ermine fur collar and gold trim, and a regal pose, like a grand " +
    "old palace portrait. Replace the background with an elegant palace " +
    "room: rich drapes, a gilded frame feel and warm candlelight, all in " +
    "the same animated cartoon style. Funny, charming and grand, never " +
    "scary. Everyone stays instantly recognisable.",
  christmas:
    " THEME: Christmas. Dress the subject in a cosy festive outfit (for " +
    "example a Santa hat, an elf hat or a Christmas jumper). Replace the " +
    "background with a warm Christmas scene: twinkling fairy lights, a " +
    "decorated tree, wrapped presents and gentle falling snow. Cheerful, " +
    "cosy and suitable for all ages.",
};

// ── Preview cache ────────────────────────────────────────────────────────────
// The free preview and the paid final version must be the SAME picture. We
// keep the clean (unwatermarked) version of each preview for 2 hours, so the
// final request returns exactly what the customer approved instead of
// generating a new, different-looking cartoon.
const PREVIEW_TTL_MS = 2 * 60 * 60 * 1000;
const previewCache = new Map<string, Picture & { at: number }>();
function cachePreview(result: Picture): string {
  const now = Date.now();
  for (const [key, value] of previewCache) {
    if (now - value.at > PREVIEW_TTL_MS) previewCache.delete(key);
  }
  const id = Math.random().toString(36).slice(2) + now.toString(36);
  previewCache.set(id, { ...result, at: now });
  return id;
}

// The clean copy of a preview (kept for 2 hours), for a pack that is being paid for.
export function getCleanPreview(id: string): { base64Image: string; mimeType: string } | null {
  const hit = previewCache.get(id);
  return hit && Date.now() - hit.at <= PREVIEW_TTL_MS ? hit : null;
}

// Clean cartoons asked for without a preview first (the app's paid credits, or "previews used up"
// on a gift page). Without a limit, anyone who found this address could make endless free ones on our bill.
const MAX_CLEAN_PER_IP_PER_DAY = 15;
const cleanToday = new Map<string, { day: string; count: number }>();

// "Combine 2 Photos": people or pets from two photos, painted together in one Storybook picture.
export async function generateTogether(photos: Photo[], scene: string, details: string[]): Promise<Picture> {
  return paintStorybook(getAI(), photos, { scene, details });
}

export async function generateCartoon(base64Image: string, mimeType: string, style?: string): Promise<Picture> {
  if (style === "storybook") return paintStorybook(getAI(), [{ data: base64Image, mimeType }]);
  if (style === "pet-diary") return paintStorybook(getAI(), [{ data: base64Image, mimeType }], { petDiary: true });
  return drawPicture(getAI(), {
    shape: await nearestShape(base64Image),
    contents: [
      { inlineData: { mimeType, data: base64Image } },
      {
        text:
          "Turn the person or pet in this photo into a highly stylised 3D " +
          "animated-film caricature. It must clearly look like an animated " +
          "movie character on first glance, never a photo with edits. " +
          "Make a highly stylised 3D " +
          "caricature of the same person or pet, with expressive features and " +
          "gentle exaggeration: a slightly larger head and slightly bigger " +
          "eyes, while keeping the subject's own expression and eye shape. " +
          "A calm or sleepy face stays calm and a closed mouth stays closed. " +
          "If someone is smiling with their teeth showing, draw that same " +
          "open smile, just as wide, with their teeth showing: never swap it " +
          "for a small closed-mouth smile. Keep the EXACT eye colour from " +
          "the photo, easy to see in a coloured iris: blue eyes stay blue, " +
          "green stay green, brown stay brown. " +
          "Rendered in a smooth, polished " +
          "animated-film style with clean materials and soft lighting. It " +
          "must be the SAME person, instantly recognisable to their family: " +
          "keep their real age, face shape, hairstyle and hair colour " +
          "(including darker roots and highlights), skin tone, any freckles, " +
          "beard, moustache or stubble, earrings and other jewellery, and " +
          "glasses in exactly the same shape and colour. Pets keep their exact breed, head shape, " +
          "ear shape and length, muzzle, markings and the EXACT shade of " +
          "their fur as in the photo: do not make pale or cream fur more " +
          "orange, darker or more saturated, and do not swap it for a " +
          "generic version of the breed. Their owner must recognise this " +
          "specific animal. Keep everyone who is in the photo. Ornaments, " +
          "figurines and statues become living animated characters, not " +
          "ceramic. Replace the background with a simple, softly lit, " +
          "colourful animated background. Remove any watermarks, logos, " +
          "phone screens or text. Family-friendly. Output only the image." +
          (style && STYLE_EXTRAS[style] ? STYLE_EXTRAS[style] : ""),
      },
    ],
  });
}


// ── Printable Halloween colouring page (digital product) ─────────────────────
const COLORING_PROMPT =
  "Turn this photo into a printable children's colouring page. Black outlines " +
  "only on a pure white background: no colour at all, no grey shading, no " +
  "filled black areas (except tiny details like pupils). Every outline must be " +
  "BOLD, thick (about 4 pixels), dark black and fully joined up, with no gaps, " +
  "no faint, sketchy or broken lines. Draw the same people " +
  "and pets from the photo as cute, friendly cartoon characters dressed in fun " +
  "Halloween costumes that suit them (a witch hat, a pumpkin outfit, a friendly " +
  "vampire cape, cat ears, a superhero cape). They must stay recognisable to " +
  "their family: same number of people and pets, same hairstyles, glasses, " +
  "ages and breeds. Around them add simple Halloween things to colour in: " +
  "smiling jack-o'-lanterns, friendly bats, a big moon, sweets and a cute " +
  "haunted house. Thick, clean, smooth, closed outlines with big areas to " +
  "colour, suitable for children aged 3 to 10 using crayons. Portrait " +
  "layout. Cute and cheerful, never scary. No text, no letters, no " +
  "watermarks. Output only the image.";

const XMAS_COLORING_PROMPT = COLORING_PROMPT_BASE()
  .replace("fun Halloween costumes that suit them (a witch hat, a pumpkin outfit, a friendly vampire cape, cat ears, a superhero cape)", "cosy Christmas outfits that suit them (Santa hats, elf hats, reindeer antlers, Christmas jumpers, scarves)")
  .replace("simple Halloween things to colour in: smiling jack-o'-lanterns, friendly bats, a big moon, sweets and a cute haunted house", "simple Christmas things to colour in: a decorated Christmas tree, wrapped presents, stockings, snowflakes, a smiling snowman and stars")
  .replace("Cute and cheerful, never scary.", "Cosy, festive and cheerful.");
function COLORING_PROMPT_BASE() { return COLORING_PROMPT; }

export async function generateColoringPage(base64Image: string, mimeType: string, theme: "halloween" | "christmas" = "halloween") {
  const page = await drawPicture(getAI(), {
    shape: "3:4",
    contents: [{ inlineData: { mimeType, data: base64Image } }, { text: theme === "christmas" ? XMAS_COLORING_PROMPT : COLORING_PROMPT }],
  });
  // Clean pure black-and-white lines, centred on an A4 portrait page (300dpi) ready to print.
  const art = await sharp(Buffer.from(page.base64Image, "base64"))
    .flatten({ background: "#ffffff" }).grayscale().normalise().blur(0.8).threshold(215)
    .resize(2180, 3100, { fit: "inside", withoutEnlargement: false }).png().toBuffer();
  const meta = await sharp(art).metadata();
  const sheet = await sharp({ create: { width: 2480, height: 3508, channels: 3, background: "#ffffff" } })
    .composite([{ input: art, left: Math.round((2480 - (meta.width ?? 2180)) / 2), top: Math.round((3508 - (meta.height ?? 3100)) / 2) }])
    .png({ compressionLevel: 9 }).toBuffer();
  return { base64Image: sheet.toString("base64"), mimeType: "image/png" };
}

// "ONJJEM" drawn as a shape (letters from Poppins Medium converted to an SVG
// path, Medium weight). The server has no fonts installed, so <text> watermarks rendered as
// empty boxes; a path needs no font and always looks the same.
const ONJJEM_PATH = "M37 351Q37 249 84.5 168.0Q132 87 213.5 41.5Q295 -4 392 -4Q490 -4 571.5 41.5Q653 87 700.0 168.0Q747 249 747 351Q747 453 700.0 534.5Q653 616 571.5 661.5Q490 707 392 707Q295 707 213.5 661.5Q132 616 84.5 534.5Q37 453 37 351ZM630 351Q630 274 599.5 216.0Q569 158 515.0 127.0Q461 96 392 96Q323 96 269.0 127.0Q215 158 184.5 216.0Q154 274 154 351Q154 428 184.5 486.5Q215 545 269.0 576.5Q323 608 392 608Q461 608 515.0 576.5Q569 545 599.5 486.5Q630 428 630 351ZM1470 700H1356L1013 181V700H899V4H1013L1356 522V4H1470ZM2039 5V506Q2039 599 1982.5 653.0Q1926 707 1834 707Q1742 707 1685.5 653.0Q1629 599 1629 506H1744Q1745 552 1767.5 579.0Q1790 606 1834 606Q1878 606 1901.0 578.5Q1924 551 1924 506V5ZM2643 5V506Q2643 599 2586.5 653.0Q2530 707 2438 707Q2346 707 2289.5 653.0Q2233 599 2233 506H2348Q2349 552 2371.5 579.0Q2394 606 2438 606Q2482 606 2505.0 578.5Q2528 551 2528 506V5ZM2982 97V301H3222V394H2982V607H3252V700H2868V4H3252V97ZM4164 5V700H4050V224L3838 700H3759L3546 224V700H3432V5H3555L3799 550L4042 5Z";
const ONJJEM_PATH_W = 4279;
const ONJJEM_PATH_H = 720;


// Small "ONJJEM" badge in the bottom-right corner, so shared or screenshotted
// cartoons advertise the shop. Used on the free cartoon emailed to giveaway entrants.
export async function addCornerBadge(base64Image: string): Promise<{ base64Image: string; mimeType: string }> {
  const image = sharp(Buffer.from(base64Image, "base64"));
  const meta = await image.metadata();
  const width = meta.width ?? 1024;
  const height = meta.height ?? 1024;
  const textW = width * 0.2;
  const scale = textW / ONJJEM_PATH_W;
  const textH = ONJJEM_PATH_H * scale;
  const padX = textH * 0.75, padY = textH * 0.5;
  const pillW = textW + padX * 2, pillH = textH + padY * 2;
  const margin = width * 0.03;
  const x = width - pillW - margin, y = height - pillH - margin;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect x="${x}" y="${y}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="rgba(20,8,30,0.62)"/>
    <g transform="translate(${x + padX} ${y + padY}) scale(${scale})"><path d="${ONJJEM_PATH}" fill="#FFFFFF"/></g>
  </svg>`;
  const out = await image.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).jpeg({ quality: 90 }).toBuffer();
  return { base64Image: out.toString("base64"), mimeType: "image/jpeg" };
}

// The name in straight diagonal lines across the free preview, repeated edge to edge along each line.
// Faces stay clear, the mark can't be cropped out in one piece, and pale, bright and dark pictures all show it.
// This is the mark on the preview only. The paid, full-quality picture is made separately and has no mark.
export async function addWatermark(base64Image: string, mimeType: string): Promise<string> {
  const inputBuffer = Buffer.from(base64Image, "base64");
  const image = sharp(inputBuffer);
  const meta = await image.metadata();
  const width = meta.width ?? 800;
  const height = meta.height ?? 800;

  const diagonal = Math.hypot(width, height);
  const angle = (-Math.atan2(height, width) * 180) / Math.PI;
  const scale = (diagonal * 0.06) / ONJJEM_PATH_W; // one ONJJEM is 6% of the picture's diagonal
  const step = diagonal * 0.078; // distance from one ONJJEM to the next along a line
  const rowGap = diagonal * 0.09; // distance between lines
  const cols = Math.ceil(diagonal / step) + 2;
  const rows = Math.ceil(diagonal / rowGap) + 2;
  // A thin dark edge keeps the white letters visible on pale pictures.
  const edge = (1.2 / scale).toFixed(3);

  let marks = "";
  for (let r = -rows; r <= rows; r++) {
    for (let c = -cols; c <= cols; c++) {
      const x = (c * step).toFixed(1);
      const y = (r * rowGap).toFixed(1);
      marks += `<use href="#m" transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(${-ONJJEM_PATH_W / 2} ${-ONJJEM_PATH_H / 2})"/>`;
    }
  }

  const watermarkSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">
      <defs>
        <path id="m" d="${ONJJEM_PATH}" fill="rgba(255,255,255,0.26)" stroke="rgba(60,42,30,0.22)" stroke-width="${edge}"/>
      </defs>
      <g transform="translate(${width / 2} ${height / 2}) rotate(${angle})">${marks}</g>
    </svg>
  `;

  const watermarkedBuffer = await image
    .composite([{ input: Buffer.from(watermarkSvg), top: 0, left: 0 }])
    .png()
    .toBuffer();

  return watermarkedBuffer.toString("base64");
}

// Storybook pictures are twice the size, so the preview is made smaller before the mark goes on. It loads
// quickly on a phone, and a preview that size is no use for printing.
async function previewOf(result: Picture, storybook: boolean): Promise<{ base64Image: string; mimeType: string }> {
  if (!storybook) return { base64Image: await addWatermark(result.base64Image, result.mimeType), mimeType: "image/png" };
  const small = await sharp(Buffer.from(result.base64Image, "base64")).resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
  const marked = await sharp(Buffer.from(await addWatermark(small.toString("base64"), "image/jpeg"), "base64")).jpeg({ quality: 86 }).toBuffer();
  return { base64Image: marked.toString("base64"), mimeType: "image/jpeg" };
}

// ── Pet's Secret Diary calendar: one painted look per photo ───────────────────
// A look is a watermarked preview. Its clean copy is kept for 2 hours (getCleanPreview), and the paid calendar
// uses exactly those pictures. Limits: 40 looks per device per day, and 2,000 looks in total per day.
const tooManyCalendarLooks = dailyLimit(40);
const calendarLooksToday = { day: "", n: 0 };

router.post("/calendar-look", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg" } = (req.body ?? {}) as { base64Image?: unknown; mimeType?: unknown };
  if (typeof base64Image !== "string" || base64Image.length < 100 || base64Image.length > 4_000_000) {
    res.status(400).json({ error: "Please add a photo first." });
    return;
  }
  const day = new Date().toISOString().slice(0, 10);
  if (calendarLooksToday.day !== day) { calendarLooksToday.day = day; calendarLooksToday.n = 0; }
  if (tooManyCalendarLooks(clientIp(req as any)) || calendarLooksToday.n >= 2000) {
    res.status(429).json({ error: "That's a lot of pictures for one day. Please try again tomorrow." });
    return;
  }
  calendarLooksToday.n += 1;
  const raw = base64Image.includes(",") ? base64Image.split(",")[1] : base64Image;
  try {
    const result = await generateCartoon(raw, String(mimeType).startsWith("image/") ? String(mimeType) : "image/jpeg", "pet-diary");
    const preview = await previewOf(result, true);
    res.json({ base64Image: preview.base64Image, mimeType: preview.mimeType, previewId: cachePreview(result) });
  } catch (e: any) {
    req.log.error({ err: e }, "Calendar look failed");
    res.status(e?.noImage ? 422 : 500).json({ noImage: !!e?.noImage, error: "We couldn't paint that picture. Please try another photo." });
  }
});

// Reads the second photo, scene and special details for "Combine 2 Photos".
export type Together = { photo2: Photo; scene: string; details: string[] };
export function readTogether(b: Record<string, unknown>): Together | { error: string } | null {
  if (b.photo2 === undefined || b.photo2 === null) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo2));
  if (!m || m[2].length > 12_000_000) return { error: "Please choose a second photo (JPG or PNG)." };
  const details = cleanDetails(b.details);
  if (!details) return { error: "We can't add one of those special details. Please try something family-friendly, like a flat cap or a red robin." };
  return { photo2: { mimeType: m[1], data: m[2] }, scene: SCENES[String(b.scene)] ? String(b.scene) : "garden", details };
}

// Owner only: /api/cartoon-clean?key=... shows the latest clean (no watermark) previews from the last 2 hours.
router.get("/cartoon-clean", (req: Request, res: Response) => {
  const want = String(process.env.GIVEAWAY_KEY ?? "").replace(/\s+/g, "").toLowerCase();
  if (!want || String(req.query.key ?? "").replace(/\s+/g, "").toLowerCase() !== want) { res.status(403).send("Wrong key"); return; }
  const items = [...previewCache.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, 6);
  const html = items.map(([id, v]) => `<div style="margin:0 0 24px"><p style="font:14px system-ui;color:#555">${new Date(v.at).toLocaleTimeString("en-GB", { timeZone: "Europe/London" })}, ${v.tool === PICTURE_TOOLS[0] ? "newer" : "older"} drawing tool: press and hold the picture, then Save to Photos</p><img src="data:${v.mimeType};base64,${v.base64Image}" style="width:100%;max-width:700px;border-radius:12px"></div>`).join("") || "<p>No previews in the last 2 hours.</p>";
  res.type("html").send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:16px;font-family:system-ui"><h2>Clean cartoon previews</h2>${html}</body>`);
});

router.post("/cartoonify", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg", email, watermark, style, previewId, web, exact } = req.body as {
    base64Image?: string;
    mimeType?: string;
    email?: string;
    watermark?: boolean;
    style?: string;
    previewId?: string;
    web?: boolean; // sent by onjjem.com, which counts each phone's free looks itself
    exact?: boolean; // only the picture they've already seen will do: never draw a new one instead
  };

  // Final (paid) version of a preview the customer already approved: return
  // that exact picture if we still have it.
  if (!watermark && previewId) {
    const cached = previewCache.get(previewId);
    if (cached) {
      res.json({ base64Image: cached.base64Image, mimeType: cached.mimeType });
      return;
    }
    if (exact) {
      res.status(410).json({ expired: true, error: "That picture has timed out. Please make it again. It's free." });
      return;
    }
  }

  if (!base64Image) {
    res.status(400).json({ error: "base64Image is required" });
    return;
  }

  // The frontend sends a full data URL (data:image/jpeg;base64,...) — Gemini
  // needs just the raw base64 data, or it rejects the request entirely.
  const rawBase64Image = base64Image.includes(",")
    ? base64Image.split(",")[1]
    : base64Image;

  const together = readTogether(req.body ?? {});
  if (together && "error" in together) {
    res.status(400).json({ error: together.error });
    return;
  }

  // If this is a free preview request, enforce up to 2 tries per email
  // (their first go, plus one retry) AND a per-IP daily cap, so someone
  // can't just type a new fake email each time for unlimited free previews.
  // Email is optional — if not given, IP limiting alone still applies.
  let remaining = MAX_PREVIEWS_PER_EMAIL;
  const webLook = !!watermark && web === true;
  const webIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
  let webDay = "";
  if (webLook) {
    if (!takeWebLook(webIp)) {
      res.json({ alreadyUsed: true, limitReason: "too_many_from_this_device" });
      return;
    }
    webDay = webLooks.day;
  } else if (watermark) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
    if (hasIpExceededDailyLimit(ip)) {
      res.json({ alreadyUsed: true, limitReason: "too_many_from_this_device" });
      return;
    }
    if (email) {
      remaining = emailPreviewsRemaining(email);
      if (remaining <= 0) {
        res.json({ alreadyUsed: true });
        return;
      }
    }
  }

  if (!watermark) {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
    const today = todayKey();
    if (cleanToday.size > 5000) for (const [k, v] of cleanToday) if (v.day !== today) cleanToday.delete(k);
    const seen = cleanToday.get(ip);
    const count = seen && seen.day === today ? seen.count + 1 : 1;
    cleanToday.set(ip, { day: today, count });
    if (count > MAX_CLEAN_PER_IP_PER_DAY) {
      res.status(429).json({ error: "That's a lot of cartoons for one day. Please try again tomorrow." });
      return;
    }
  }

  try {
    const result = together
      ? await generateTogether([{ data: rawBase64Image, mimeType }, together.photo2], together.scene, together.details)
      : await generateCartoon(rawBase64Image, mimeType, style);

    if (watermark) {
      const preview = await previewOf(result, !!together || style === "storybook");
      if (!webLook) {
        if (email) recordEmailPreview(email);
        const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "unknown";
        recordIpPreview(ip);
      }
      res.json({
        base64Image: preview.base64Image,
        mimeType: preview.mimeType,
        previewId: cachePreview(result),
        retriesLeft: remaining - 1, // how many more tries after this one
      });
      return;
    }

    res.json({ base64Image: result.base64Image, mimeType: result.mimeType });
  } catch (e: any) {
    if (webLook) giveBackWebLook(webIp, webDay);
    req.log.error({ err: e }, "Cartoonify generation failed");
    res.status(e?.noImage ? 422 : 500).json({
      noImage: !!e?.noImage,
      error: "Could not generate the cartoon version. Please try again.",
      details: e?.message,
    });
  }
});

export default router;
