import { Router, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rateLimit } from "../middlewares/rateLimit";
import { getCharacter, speakInCharacter } from "../lib/characterVoice";
import { findFfmpeg } from "../lib/ffmpeg";
import { cleanScript, plain } from "../lib/script";
import { renderEpisodeVideo } from "../lib/episodeVideo";

// Turns a dog's Inner Voice script into a shareable 9:16 video.
//
//   POST /generate-episode-video       -> 202 { id }   (work carries on in the background)
//   GET  /episode-video/:id            -> { status: "working" | "ready" | "failed", voiced?, url?, error? }
//   GET  /episode-video/:id/video.mp4  -> the finished file
//
// It is a background job because voice + render can outlast a phone's request
// timeout. Videos render one at a time so they can't starve the shop, which
// shares this server, and each is deleted 20 minutes after it is made.

const router = Router();
const ROOT = path.join(tmpdir(), "wud-episodes");
const KEEP_MS = 20 * 60 * 1000;
const MAX_WAITING = 8;

interface Job {
  status: "working" | "ready" | "failed";
  voiced?: boolean;
  file?: string;
  error?: string;
}
const jobs = new Map<string, Job>();
let waiting = 0;
let queue: Promise<void> = Promise.resolve();

// Clear anything left behind by a previous run.
rm(ROOT, { recursive: true, force: true }).catch(() => {});

function findFont(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const places = [
    path.resolve(here, "../assets/fonts/Poppins-Bold.ttf"), // dist/index.mjs
    path.resolve(here, "../../assets/fonts/Poppins-Bold.ttf"), // src/routes
    path.resolve(process.cwd(), "assets/fonts/Poppins-Bold.ttf"),
  ];
  const hit = places.find((p) => existsSync(p));
  if (!hit) throw new Error("Caption font is missing");
  return hit;
}

const BUSY = { error: "Busy", details: "Lots of dogs are filming right now. Try again in a minute." };
export const videosBusy = (res: Response) => {
  if (waiting < MAX_WAITING) return false;
  res.status(503).json(BUSY);
  return true;
};

/**
 * Queue a video. `render` runs when it is this job's turn and returns whether
 * the video has its voices; the finished file is then served by the GET routes.
 */
export function queueVideo(
  req: Request,
  render: (paths: { file: string; workDir: string; ffmpegPath: string; fontPath: string }) => Promise<boolean>,
): string {
  const id = randomBytes(16).toString("hex");
  const job: Job = { status: "working" };
  const workDir = path.join(ROOT, id);
  jobs.set(id, job);
  waiting++;

  queue = queue.then(async () => {
    try {
      await mkdir(workDir, { recursive: true });
      const file = path.join(workDir, "video.mp4");
      job.voiced = await render({ file, workDir, ffmpegPath: await findFfmpeg(), fontPath: findFont() });
      job.file = file;
      job.status = "ready";
    } catch (e) {
      req.log.error({ err: e }, "Video failed");
      job.status = "failed";
      job.error = "The video couldn't be made from this photo.";
    } finally {
      waiting--;
      setTimeout(() => {
        jobs.delete(id);
        rm(workDir, { recursive: true, force: true }).catch(() => {});
      }, KEEP_MS).unref();
    }
  });
  return id;
}

router.post(
  "/generate-episode-video",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 12 }),
  (req: Request, res: Response) => {
    const { base64Image, lines: rawLines, persona, dogName } = req.body ?? {};
    const lines = cleanScript(rawLines);
    if (typeof base64Image !== "string" || !base64Image) {
      res.status(400).json({ error: "base64Image is required" });
      return;
    }
    if (!lines) {
      res.status(400).json({ error: "lines must hold 1 to 45 words" });
      return;
    }
    if (videosBusy(res)) return;

    const { id: character, voice } = getCharacter(persona);
    const name = plain(dogName, 24);
    const photo = Buffer.from(base64Image, "base64");

    // Start the voice straight away; only the heavy render waits its turn.
    const speech = speakInCharacter(lines, character, (e) =>
      req.log.error({ err: e }, "Custom character voice failed, using the backup voice"),
    ).catch((e) => {
      req.log.error({ err: e }, "Episode voiceover failed, making a captions-only video");
      return null;
    });

    const id = queueVideo(req, async ({ file, workDir, ffmpegPath, fontPath }) => {
      const audio = await speech;
      const made = await renderEpisodeVideo({
        photo,
        pcm: audio?.pcm ?? null,
        pcmRate: audio?.rate ?? 24000,
        tempo: 1, // already paced
        lines,
        dogName: name,
        personaLabel: voice.label,
        outPath: file,
        workDir,
        ffmpegPath,
        fontPath,
      });
      return made.voiced;
    });

    res.status(202).json({ id });
  },
);

router.get("/episode-video/:id", (req: Request, res: Response) => {
  const id = String(req.params.id);
  const job = jobs.get(id);
  res.setHeader("Cache-Control", "no-store");
  if (!job) {
    res.status(404).json({ status: "failed", error: "This video has expired. Please make it again." });
    return;
  }
  res.json({
    status: job.status,
    voiced: job.voiced,
    error: job.error,
    url: job.status === "ready" ? `/api/episode-video/${id}/video.mp4` : undefined,
  });
});

router.get("/episode-video/:id/video.mp4", (req: Request, res: Response) => {
  const job = jobs.get(String(req.params.id));
  if (!job?.file) {
    res.status(404).json({ error: "Video not found" });
    return;
  }
  res.setHeader("Cache-Control", "private, no-store");
  res.type("video/mp4").sendFile(job.file);
});

export default router;
