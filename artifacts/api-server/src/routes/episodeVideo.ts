import { Router, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rateLimit } from "../middlewares/rateLimit";
import { EPISODE_VOICES, speakInCharacter } from "../lib/characterVoice";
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

let ffmpegPath: string | null = null;
async function findFfmpeg(): Promise<string> {
  if (ffmpegPath) return ffmpegPath;
  let found = process.env.FFMPEG_PATH || "";
  if (!found) {
    try {
      found = createRequire(import.meta.url)("@ffmpeg-installer/ffmpeg").path;
      await chmod(found, 0o755).catch(() => {});
    } catch {
      found = "ffmpeg";
    }
  }
  ffmpegPath = found;
  return found;
}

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

// The caption font has no emoji, so they would show up as empty boxes.
const plain = (x: unknown, max: number) =>
  typeof x === "string"
    ? x
        .replace(/[^\p{Script=Latin}\p{M}\p{N}\p{P}£$€%+=<>\s]/gu, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
        .trim()
    : "";

router.post(
  "/generate-episode-video",
  rateLimit({ windowMs: 10 * 60 * 1000, max: 12 }),
  (req: Request, res: Response) => {
    const { base64Image, lines: rawLines, persona, dogName } = req.body ?? {};
    const lines = (Array.isArray(rawLines) ? rawLines : []).slice(0, 8).map((l) => plain(l, 90)).filter(Boolean);
    const words = lines.join(" ").split(/\s+/).filter(Boolean).length;
    if (typeof base64Image !== "string" || !base64Image) {
      res.status(400).json({ error: "base64Image is required" });
      return;
    }
    if (!lines.length || words > 45) {
      res.status(400).json({ error: "lines must hold 1 to 45 words" });
      return;
    }
    if (waiting >= MAX_WAITING) {
      res.status(503).json({ error: "Busy", details: "Lots of dogs are filming right now. Try again in a minute." });
      return;
    }

    const voice = Object.hasOwn(EPISODE_VOICES, String(persona)) ? EPISODE_VOICES[String(persona)] : EPISODE_VOICES.classic;
    const name = plain(dogName, 24);
    const photo = Buffer.from(base64Image, "base64");
    const id = randomBytes(16).toString("hex");
    const job: Job = { status: "working" };
    const workDir = path.join(ROOT, id);
    jobs.set(id, job);
    waiting++;

    // Start the voice straight away; only the heavy render waits its turn.
    const speech = speakInCharacter(lines, voice).catch((e) => {
      req.log.error({ err: e }, "Episode voiceover failed, making a captions-only video");
      return null;
    });

    queue = queue.then(async () => {
      try {
        await mkdir(workDir, { recursive: true });
        const audio = await speech;
        const file = path.join(workDir, "video.mp4");
        const made = await renderEpisodeVideo({
          photo,
          pcm: audio?.pcm ?? null,
          pcmRate: audio?.rate ?? 24000,
          tempo: voice.tempo,
          lines,
          dogName: name,
          personaLabel: voice.label,
          outPath: file,
          workDir,
          ffmpegPath: await findFfmpeg(),
          fontPath: findFont(),
        });
        job.voiced = made.voiced;
        job.file = file;
        job.status = "ready";
      } catch (e) {
        req.log.error({ err: e }, "Episode video failed");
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
