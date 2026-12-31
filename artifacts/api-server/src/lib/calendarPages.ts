// Pet's Secret Diary calendar: each of the 13 pages is a painted picture on plain cream, with the month's
// words in a band across the top. The band keeps the words clear of the date grid at the bottom.
// The website draws the band (in the same type and layout as the preview) and sends it with the look.
import sharp from "sharp";

// A4 landscape at 300dpi (Prodigi CALENDAR-A4-L-DATED print areas are 3507 × 2480).
export const PAGE = { w: 3507, h: 2480, band: 330, x: 220, y: 380, bw: 3067, bh: 1900 } as const;
const CREAM = { r: 0xfb, g: 0xf6, b: 0xec };

export type Diary = { looks: string[]; bands: (string | null)[] };

// Checks what the website sent: 13 looks, and a band (or nothing) for each page. The cover (page 0) has no words.
export function readDiary(raw: unknown): Diary | { error: string } | null {
  if (raw === undefined || raw === null) return null;
  const d = raw as { looks?: unknown; bands?: unknown };
  if (!Array.isArray(d.looks) || d.looks.length !== 13 || !Array.isArray(d.bands) || d.bands.length !== 13) {
    return { error: "Please paint all 13 pictures before you buy." };
  }
  const looks = d.looks.map((id) => String(id));
  if (looks.some((id) => !/^[a-z0-9]{8,40}$/i.test(id))) return { error: "Please paint all 13 pictures again before you buy." };
  const bands = d.bands.map((b, i) => {
    if (i === 0 || b === null || b === undefined || b === "") return null;
    return typeof b === "string" && b.length < 2_000_000 && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(b) ? b : "bad";
  });
  if (bands.includes("bad")) return { error: "One of the words couldn't be read. Please check them and try again." };
  return { looks, bands: bands as (string | null)[] };
}

// One page: the painting fitted into its box, centred, with the band across the top.
export async function diaryPage(paint: Buffer, band: Buffer | null): Promise<Buffer> {
  const meta = await sharp(paint).metadata();
  if (!meta.width || !meta.height) throw new Error("painting has no size");
  const k = Math.min(PAGE.bw / meta.width, PAGE.bh / meta.height);
  const pw = Math.round(meta.width * k), ph = Math.round(meta.height * k);
  const layers: sharp.OverlayOptions[] = [
    { input: await sharp(paint).resize(pw, ph, { fit: "fill" }).jpeg({ quality: 96 }).toBuffer(), left: Math.round(PAGE.x + (PAGE.bw - pw) / 2), top: Math.round(PAGE.y + (PAGE.bh - ph) / 2) },
  ];
  if (band) layers.push({ input: await sharp(band).resize(PAGE.w, PAGE.band, { fit: "fill" }).png().toBuffer(), left: 0, top: 0 });
  return sharp({ create: { width: PAGE.w, height: PAGE.h, channels: 3, background: CREAM } })
    .composite(layers)
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
    .toBuffer();
}

// All 13 pages as data URLs, or null if any painting has timed out (2 hours) and must be made again.
export async function diaryPages(
  diary: Diary,
  getClean: (id: string) => { base64Image: string } | null,
): Promise<string[] | null> {
  const paints = diary.looks.map((id) => getClean(id));
  if (paints.some((p) => !p)) return null;
  const out: string[] = [];
  for (let i = 0; i < 13; i++) {
    const band = diary.bands[i] ? Buffer.from(diary.bands[i]!.split(",")[1], "base64") : null;
    const page = await diaryPage(Buffer.from(paints[i]!.base64Image, "base64"), band);
    out.push("data:image/jpeg;base64," + page.toString("base64"));
  }
  return out;
}
