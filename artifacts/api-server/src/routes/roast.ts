import { Router, type Request, type Response } from "express";
import { rateLimit } from "../middlewares/rateLimit";
import { getCharacter, speakInCharacter } from "../lib/characterVoice";
import { plain } from "../lib/script";
import { cleanRoast, writeRoast, type RoastDog } from "../lib/roast";
import { renderRoastVideo } from "../lib/roastVideo";
import { VOICE_PERSONAS } from "./canine";
import { queueVideo, videosBusy } from "./episodeVideo";

// 2-Dog Roast Battle.
//
//   POST /roast-script         { dogA, dogB }          -> { lines }      four lines, A B A B
//   POST /generate-roast-video { dogA, dogB, lines? }  -> 202 { id, lines }
//
// A dog is { base64Image, name?, breed?, persona? }. The finished video is
// collected from /episode-video/:id, the same as Inner Voice videos.

const router = Router();

function readDog(raw: any): RoastDog | null {
  if (typeof raw?.base64Image !== "string" || !raw.base64Image) return null;
  return {
    name: plain(raw.name, 24),
    breed: plain(raw.breed, 40),
    persona: getCharacter(raw.persona).id,
    photo: Buffer.from(raw.base64Image, "base64"),
  };
}

/** All lines share one audio track, so bring any odd one to the same sample rate. */
function atRate(pcm: Buffer, from: number, to: number): Buffer {
  if (from === to) return pcm;
  const n = Math.floor(((pcm.length / 2) * to) / from);
  const out = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) out.writeInt16LE(pcm.readInt16LE(Math.floor((i * from) / to) * 2), i * 2);
  return out;
}

const describe = (persona: string) => {
  const p = VOICE_PERSONAS[persona] ?? VOICE_PERSONAS.classic;
  return `${p.name} (${p.style})`;
};

router.post("/roast-script", rateLimit({ windowMs: 10 * 60 * 1000, max: 30 }), async (req: Request, res: Response) => {
  const a = readDog(req.body?.dogA);
  const b = readDog(req.body?.dogB);
  if (!a || !b) {
    res.status(400).json({ error: "Two dogs with photos are needed" });
    return;
  }
  try {
    res.json({ lines: await writeRoast(a, b, describe) });
  } catch (e) {
    req.log.error({ err: e }, "Roast script failed");
    res.status(502).json({ error: "The roast couldn't be written" });
  }
});

router.post("/generate-roast-video", rateLimit({ windowMs: 10 * 60 * 1000, max: 12 }), async (req: Request, res: Response) => {
  const a = readDog(req.body?.dogA);
  const b = readDog(req.body?.dogB);
  if (!a || !b) {
    res.status(400).json({ error: "Two dogs with photos are needed" });
    return;
  }
  if (videosBusy(res)) return;

  let lines = cleanRoast(req.body?.lines);
  try {
    lines ??= await writeRoast(a, b, describe);
  } catch (e) {
    req.log.error({ err: e }, "Roast script failed");
    res.status(502).json({ error: "The roast couldn't be written" });
    return;
  }

  // Record all four lines at once; only the heavy render waits its turn.
  const speech = lines.map((line, i) =>
    speakInCharacter([line], (i % 2 ? b : a).persona, (e) =>
      req.log.error({ err: e }, "Custom character voice failed, using the backup voice"),
    ).catch((e) => {
      req.log.error({ err: e }, "Roast voiceover failed for one line");
      return null;
    }),
  );
  const script = lines;

  const id = queueVideo(req, async ({ file, workDir, ffmpegPath, fontPath }) => {
    const takes = await Promise.all(speech);
    const made = await renderRoastVideo({
      photos: [a.photo, b.photo],
      names: [a.name, b.name],
      lines: script,
      clips: takes.map((t) => (t ? atRate(t.pcm, t.rate, 24000) : null)),
      pcmRate: 24000,
      outPath: file,
      workDir,
      ffmpegPath,
      fontPath,
    });
    return made.voiced;
  });

  res.status(202).json({ id, lines: script });
});

export default router;
