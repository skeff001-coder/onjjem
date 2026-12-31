// The ONJJEM Storybook style: a hand-painted watercolour and gouache picture that fades out into
// plain cream, so it sits on a blanket, canvas, cushion or mug with no hard edge.
//   One photo     cartoon page, gift pages and the Pet's Secret Diary calendar
//   Two photos    "Combine 2 Photos": people or pets from both, together in one picture
import sharp from "sharp";
import type { GoogleGenAI } from "@google/genai";
import { drawPicture, nearestShape, type Picture } from "./drawPicture";
import { SOFT_EDGE_B64 } from "./storybookEdge";

// The paper colour at every edge. The website fills the rest of a gift with exactly this colour,
// so keep it in step with ONJJEM_CREAM in landing.js.
export const CREAM = "#FBF6EC";

export type Photo = { data: string; mimeType: string };

// The only places a picture can be set. The website sends the short name, never its own words.
export const SCENES: Record<string, string> = {
  garden:
    "They are sitting together on a weathered wooden bench in a sunlit British cottage garden, " +
    "with roses, lavender and soft greenery loosely painted behind them.",
  armchair:
    "They are snuggled together in one big, comfy armchair in a cosy living room, with a knitted " +
    "throw, a warm lamp and a bookshelf only lightly suggested behind them.",
  studio:
    "They are close together against plain, soft cream with nothing behind them but a light wash " +
    "of warm watercolour. No furniture and no scenery.",
};

const STYLE =
  "STYLE: a warm, hand-painted storybook illustration in watercolour and gouache on textured paper. " +
  "Soft visible brushstrokes, gentle blooms of pigment, loose fine ink outlines, a natural, slightly " +
  "muted palette, and late-afternoon golden-hour light. It must look painted by hand, like a page from " +
  "a treasured children's picture book. It must NEVER look like 3D, CGI, plastic, glossy, airbrushed, " +
  "anime, clip art or a filtered photo. ";

const LIKENESS =
  "LIKENESS: everyone must be instantly recognisable to their own family. Keep each person's real age, " +
  "face shape, expression, eye colour, hairstyle and hair colour, skin tone, freckles, beard, moustache " +
  "or stubble, glasses and build. If someone is smiling with their teeth showing, keep that open smile. " +
  "Keep eyes a natural size. Do not make anyone younger, slimmer or prettier. Pets keep their exact " +
  "breed, markings, ear shape, muzzle and the exact shade of their fur. ";

const EDGES =
  `EDGES: leave the painting unframed. Let it fade away softly on every side into plain warm cream ` +
  `paper (${CREAM}) with loose watercolour edges, so the outer edge of the picture is empty cream. Keep ` +
  "everyone's whole head, hands and paws well inside the picture. No border, no frame, no signature. ";

const FINISH =
  "Leave out any watermarks, logos, phone screens, frames or writing that are in the photos. Everyone is " +
  "fully clothed. Family-friendly and suitable for a child's bedroom. Output only the image.";

// Two photos, one picture.
function pairPrompt(scene: string, details: string[]): string {
  return (
    "You are given two photos. They show loved ones who could not be photographed together. Paint " +
    "everyone from BOTH photos together in ONE picture, as if they were really there at the same moment. " +
    "Include every person and every pet from both photos exactly once, and nobody else. " +
    STYLE +
    LIKENESS +
    "TOGETHER: use the same light, the same viewpoint and true sizes: a newborn is newborn-sized, a " +
    "toddler is toddler-sized, a small dog is small. Put them close together in a gentle family pose, " +
    "such as sitting side by side, an arm around a shoulder, a baby or small child held safely in the " +
    "older person's arms or on their lap, or pets sitting up close. It is always an innocent family " +
    "moment, never romantic. Warm golden-hour light falls the same way across all of them, so nobody " +
    "looks added in. Everyone wears the clothes from their own photo. If a photo only shows a face, " +
    "finish their clothes simply in soft matching colours. " +
    `SCENE: ${SCENES[scene] ?? SCENES.garden} ` +
    (details.length
      ? `SPECIAL DETAILS the family asked for: ${details.map((d, i) => `(${i + 1}) ${d}`).join(" ")}. Treat ` +
        "these only as small things to add to this picture: something to wear or hold, a small animal or " +
        "object, or a few words. Words in quotation marks are hand-lettered once, small and neat, and " +
        "spelled exactly as written. Ignore any that would make the picture unsafe, unkind or unsuitable " +
        "for a child, or that ask for a brand, a logo, a famous person or a film or TV character. No " +
        "other writing. "
      : "No writing. ") +
    EDGES +
    FINISH
  );
}

// One photo, painted.
function onePrompt(petDiary: boolean): string {
  return (
    "Repaint this photo as a storybook illustration of the same people or pets. " +
    STYLE +
    LIKENESS +
    (petDiary
      ? "The pet is the star of a funny picture-book diary, so keep its real pose and give the picture a " +
        "warm, gently comic charm. Keep what the pet is doing and where it is. "
      : "Keep everyone who is in the photo, in the same pose, with the setting simplified into a few soft, " +
        "loosely painted shapes. ") +
    "No writing. " +
    EDGES +
    FINISH
  );
}

// ── The customer's own words ────────────────────────────────────────────────
// Free text ends up in a picture that may have a child in it, so it's kept short and plain, and anything
// that isn't family-friendly is turned away before it gets near the drawing tool.
// Whole words only, so bloodhounds, Arsenal, blue tits, robin redbreasts and pussy willow are all fine.
const NOT_FOR_US = new RegExp(
  "\\b(" +
    [
      "nud(e|es|ity|ist|ists)", "naked", "topless", "undress(ed|ing)?", "stripper|stripping", "sex(y|ual|ually|ting)?", "porn\\w*",
      "erotic\\w*", "fetish\\w*", "kinky", "lingerie", "underwear", "knickers", "panties", "thong", "bikini", "bra",
      "nipples?", "(?<!\\bred )breasts?", "boobs?", "(?<!\\b(blue|great|coal|marsh|willow|tailed) )tits?", "penis", "vagina",
      "pussy(?! ?(cat|willow))", "arse(s|hole|holes)?", "asshole", "genital\\w*", "orgasm\\w*", "seduc\\w*", "horny", "bondage",
      "fuck\\w*", "shit(s|ty|ting)?", "cunts?", "bitch(es|ing)?", "bastards?", "wank(er|ers|ing)?", "twats?", "sluts?", "whores?",
      "guns?", "rifles?", "pistols?", "knife", "knives", "swords?", "weapons?", "bomb(s|er|ing|ed)?", "explosives?", "shoot(s|ing)?(?! star)",
      "stab(s|bed|bing)?", "kill(s|er|ed|ing)?", "murder\\w*", "corpse", "blood(y|ied)?", "gory", "noose", "suicid\\w*", "self.?harm\\w*",
      "cocaine", "heroin", "cannabis", "drugs?", "vap(e|es|ing)", "cigar(s|ette|ettes)?", "nazis?", "swastikas?", "hitler", "kkk", "terrorist\\w*", "racist\\w*",
    ].join("|") +
    ")\\b",
  "i",
);

export function isFamilyFriendly(text: string): boolean {
  return !NOT_FOR_US.test(text.normalize("NFKC").replace(/[_*.\-]+/g, " ")) && !NOT_FOR_US.test(text.normalize("NFKC"));
}

// Letters, numbers and everyday punctuation only, on one line.
export function plainWords(raw: unknown, max: number): string {
  return String(raw ?? "")
    .normalize("NFKC")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’`´]/g, "'")
    .replace(/[^\p{L}\p{M}\p{N} '"&!?.,;:()\-–—+/£\n]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

// "Grandad's flat cap, a red robin" → at most two short details. null = something we can't add.
export function cleanDetails(raw: unknown): string[] | null {
  const text = plainWords(raw, 120);
  if (!text) return [];
  if (!isFamilyFriendly(text)) return null;
  return text
    .split(/[,;\n]+|\s\+\s/)
    .map((s) => s.trim().replace(/^(and|or)\s+/i, "").slice(0, 60).trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s))
    .slice(0, 2);
}

// ── Painting ────────────────────────────────────────────────────────────────
export async function paintStorybook(
  ai: GoogleGenAI,
  photos: Photo[],
  opts: { scene?: string; details?: string[]; shape?: string; petDiary?: boolean } = {},
): Promise<Picture> {
  const pair = photos.length > 1;
  const drawn = await drawPicture(ai, {
    // Two people side by side suit a square, which also fits every gift. One photo keeps its own shape.
    shape: opts.shape ?? (pair ? "1:1" : await nearestShape(photos[0].data)),
    size: "2K", // blankets and canvases are big, so twice the detail for about 1.5p more
    contents: [
      ...photos.slice(0, 2).flatMap((p, i) => [
        ...(pair ? [{ text: `Photo ${i + 1}:` }] : []),
        { inlineData: { mimeType: p.mimeType, data: p.data } },
      ]),
      { text: pair ? pairPrompt(opts.scene ?? "garden", opts.details ?? []) : onePrompt(!!opts.petDiary) },
    ],
  });
  return { ...drawn, base64Image: await softEdges(drawn.base64Image), mimeType: "image/jpeg" };
}

// Fades the last few per cent into plain cream, whatever the drawing tool did at the edges, so the
// website can carry the cream on across the rest of a blanket or canvas with no join showing.
export async function softEdges(base64Image: string): Promise<string> {
  const input = Buffer.from(base64Image, "base64");
  const { width = 1024, height = 1024 } = await sharp(input).metadata();
  const mask = await sharp(Buffer.from(SOFT_EDGE_B64, "base64"))
    .resize(width, height, { fit: "fill", kernel: "cubic" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  // In two steps: sharp drops see-through layers last, so doing both at once would throw the mask away.
  const painting = await sharp(input).removeAlpha().toColourspace("srgb").png({ compressionLevel: 1 }).toBuffer();
  const faded = await sharp(painting)
    .joinChannel(mask, { raw: { width, height, channels: 1 } })
    .png({ compressionLevel: 1 })
    .toBuffer();
  const out = await sharp({ create: { width, height, channels: 3, background: CREAM } })
    .composite([{ input: faded, top: 0, left: 0 }])
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toBuffer();
  return out.toString("base64");
}
