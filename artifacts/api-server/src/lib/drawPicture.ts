// Every picture Google draws for us goes through here: the cartoons on onjjem.com, the
// colouring pages, and the cartoons and posters in the What's Up Dog! app.
//
// Best tool first. If one errors, takes too long or sends no picture back, the next one has
// a go, so a customer never loses their cartoon because Google changed something.
//   gemini-nano-banana-2.1   newest and cheapest, about 4p a picture with VAT (since 31 Dec 2026)
//   gemini-3.1-flash-image   what we used before, about 6p. Google is phasing it out
//   gemini-2.5-flash-image   the oldest. Google is closing it
//
// To go back to the old one without changing any code, set PICTURE_TOOLS in Railway to
//   gemini-3.1-flash-image,gemini-2.5-flash-image
import sharp from "sharp";
import type { GoogleGenAI } from "@google/genai";
import { logger } from "./logger";
import { sendAdminText } from "../email/mailer";

export const PICTURE_TOOLS = (
  process.env.PICTURE_TOOLS || "gemini-nano-banana-2.1,gemini-3.1-flash-image,gemini-2.5-flash-image"
).split(",").map((s) => s.trim()).filter(Boolean);

const FIRST_TRY_MS = 40_000; // the newest tool thinks before it draws, so it gets longer
const ALL_TRIES_MS = 58_000; // phones give up after a minute
const SHAPES = ["1:1", "4:5", "5:4", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9", "21:9"];

// Families, babies and pets, so Google's extra checks are switched on (they are off unless you ask).
// Its own rules protecting children are always on and can't be changed.
export const FAMILY_SAFE = [
  "HARM_CATEGORY_SEXUALLY_EXPLICIT",
  "HARM_CATEGORY_HARASSMENT",
  "HARM_CATEGORY_HATE_SPEECH",
  "HARM_CATEGORY_DANGEROUS_CONTENT",
].map((category) => ({ category, threshold: "BLOCK_MEDIUM_AND_ABOVE" }));

export type Picture = { base64Image: string; mimeType: string; tool: string };

// The shape nearest to the customer's photo, so the cartoon fits the same gifts and frames.
// (Left to itself, the newest tool picks whatever shape it likes.)
export async function nearestShape(base64Image: string): Promise<string | undefined> {
  try {
    const m = await sharp(Buffer.from(base64Image, "base64")).metadata();
    if (!m.width || !m.height) return undefined;
    const onItsSide = (m.orientation ?? 1) >= 5; // phone photo saved sideways
    const want = Math.log(onItsSide ? m.height / m.width : m.width / m.height);
    const gap = (s: string) => {
      const [w, h] = s.split(":").map(Number);
      return Math.abs(Math.log(w / h) - want);
    };
    return SHAPES.reduce((best, s) => (gap(s) < gap(best) ? s : best));
  } catch {
    return undefined;
  }
}

// Tell Owen when the newest tool stops answering, once a day at most.
let lastWarned = 0;
function warnOwner(used: string | null, why: string): void {
  if (Date.now() - lastWarned < 24 * 60 * 60 * 1000) return;
  lastWarned = Date.now();
  const what = used
    ? "The older one drew it instead, so the customer still got their picture.\nNothing to do if this is a one-off. If you get this again tomorrow, send it to Claude."
    : "The older ones didn't answer either, so the customer was told to try again.\nPlease make a cartoon yourself on onjjem.com/cartoon. If it fails, send this to Claude.";
  sendAdminText(
    used ? "Cartoons: the newer drawing tool didn't answer" : "⚠️ Cartoons: none of the drawing tools answered",
    `${what}\n\nNewer tool: ${PICTURE_TOOLS[0]}\nIt said: ${why.slice(0, 400)}${used ? `\nDrawn by: ${used}` : ""}`,
  ).catch(() => {});
}

export async function drawPicture(
  ai: GoogleGenAI,
  request: { contents: any; shape?: string; size?: "1K" | "2K" },
): Promise<Picture> {
  const started = Date.now();
  const notes: string[] = [];
  let firstError = "";
  let turnedDown = 0;

  for (const [i, tool] of PICTURE_TOOLS.entries()) {
    const left = ALL_TRIES_MS - (Date.now() - started);
    if (i && left < 8_000) break;
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const reply: any = await Promise.race([
        ai.models.generateContent({
          model: tool,
          contents: request.contents,
          config: {
            responseModalities: ["IMAGE"],
            safetySettings: FAMILY_SAFE as any,
            ...(request.shape || request.size
              ? {
                  imageConfig: {
                    ...(request.shape ? { aspectRatio: request.shape } : {}),
                    // The oldest tool only draws at one size and turns the request down if you ask for another.
                    ...(request.size && !tool.startsWith("gemini-2") ? { imageSize: request.size } : {}),
                  },
                }
              : {}),
            abortSignal: stop.signal,
          },
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error("took too long"));
            stop.abort();
          }, i ? left : Math.min(FIRST_TRY_MS, left));
        }),
      ]);
      // The newest tool can send rough drafts first. The last picture is the finished one.
      const parts: any[] = reply?.candidates?.[0]?.content?.parts ?? [];
      const drawn = parts.filter((p) => p?.inlineData?.data && !p.thought).pop();
      if (drawn) {
        logger.info({ tool, shape: request.shape, ms: Date.now() - started }, "picture drawn");
        if (firstError) warnOwner(tool, firstError);
        return {
          base64Image: drawn.inlineData.data as string,
          mimeType: (drawn.inlineData.mimeType as string) ?? "image/png",
          tool,
        };
      }
      notes.push(`${tool}: ${[reply?.promptFeedback?.blockReason, reply?.candidates?.[0]?.finishReason].filter(Boolean).join("/") || "no image"}`);
      if (++turnedDown === 2) break; // two tools have turned this photo down, so a third won't help
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      notes.push(`${tool}: ${why.slice(0, 300)}`);
      if (!i) firstError = why;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!turnedDown) warnOwner(null, firstError);
  const e: any = new Error(`No picture came back (${notes.join("; ")}).`);
  e.noImage = turnedDown > 0; // the photo was the problem, not us
  throw e;
}
