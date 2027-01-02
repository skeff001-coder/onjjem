import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { trimWhiteEdges } from "./trimWhite";

// Renders a 1080x1920 (9:16) "episode" video: the dog's photo on a blurred
// backdrop with a slow zoom, a voiceover, big burned-in captions and a
// watermark. Pure function of its inputs so it can be tested on its own.

const W = 1080;
const H = 1920;
const FPS = 30;
const INK = "0x2b1a10";
// The photo fits inside this box, centred on PHOTO_CY.
const PHOTO_W = 960;
const PHOTO_H = 960;
const PHOTO_CY = 830;

export interface EpisodeRenderOptions {
  photo: Buffer;
  /** Raw 16-bit mono PCM from the TTS service, or null for a silent video. */
  pcm: Buffer | null;
  pcmRate: number;
  /** Playback speed for the voice (pitch preserved). 1 = unchanged. */
  tempo: number;
  lines: string[];
  dogName: string;
  personaLabel: string;
  outPath: string;
  workDir: string;
  ffmpegPath: string;
  fontPath: string;
}

/** Break a caption into rows that fit the screen width at the caption font size. */
export function wrapCaption(text: string, maxChars = 17): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (row && (row + " " + word).length > maxChars) {
      rows.push(row);
      row = word;
    } else {
      row = row ? `${row} ${word}` : word;
    }
  }
  if (row) rows.push(row);
  return rows.length ? rows : [""];
}

/** Shrink the font so the longest row always fits across the screen. */
export function fitSize(rows: string[], max: number): number {
  const longest = Math.max(1, ...rows.map((r) => r.length));
  return Math.min(max, Math.floor(1000 / (longest * 0.62)));
}

/** When each caption line appears (seconds): proportional to its length across the speech window. */
export function captionTimes(lines: string[], speechStart: number, speechLen: number, total: number) {
  const weights = lines.map((l) => Math.max(8, l.length));
  const sum = weights.reduce((a, b) => a + b, 0);
  let t = speechStart;
  return lines.map((_, i) => {
    const start = i === 0 ? 0 : t;
    t += (weights[i] / sum) * speechLen;
    const end = i === lines.length - 1 ? total : t;
    return { start, end };
  });
}

export function run(bin: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let tail = "";
    child.stderr.on("data", (d) => {
      tail = (tail + d.toString()).slice(-1500);
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("ffmpeg timed out"));
    }, timeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${tail}`));
    });
  });
}

// Filter-graph values are passed as one argument (no shell), but `,` and `:`
// still separate filters/options inside the graph, so escape them.
export const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/,/g, "\\,");

export async function renderEpisodeVideo(o: EpisodeRenderOptions): Promise<{ durationSec: number; voiced: boolean }> {
  await mkdir(o.workDir, { recursive: true });

  // ── Photo: one still with a blurred full-screen backdrop and the rounded,
  // sharp photo on top. Built at 2x so the slow zoom below stays smooth. ──
  const upright = await trimWhiteEdges(
    await sharp(o.photo, { failOn: "none" })
      .rotate()
      .resize(2160, 2160, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff9ed" })
      .toColourspace("srgb")
      .png({ compressionLevel: 1 })
      .toBuffer(),
  );
  const backdrop = await sharp(upright)
    .resize(W / 2, H / 2, { fit: "cover" })
    .blur(20)
    .modulate({ brightness: 0.6, saturation: 1.15 })
    .png({ compressionLevel: 1 })
    .toBuffer();
  const fitted = await sharp(upright)
    .resize(PHOTO_W * 2, PHOTO_H * 2, { fit: "inside" })
    .png({ compressionLevel: 1 })
    .toBuffer({ resolveWithObject: true });
  const { width: fw, height: fh } = fitted.info;
  const mask = Buffer.from(
    `<svg width="${fw}" height="${fh}"><rect width="${fw}" height="${fh}" rx="96" ry="96" fill="#fff"/></svg>`,
  );
  const rounded = await sharp(fitted.data)
    .ensureAlpha()
    .composite([{ input: mask, blend: "dest-in" }])
    .png({ compressionLevel: 1 })
    .toBuffer();
  const backdropFull = await sharp(backdrop).resize(W * 2, H * 2).png({ compressionLevel: 1 }).toBuffer();
  const stillPath = path.join(o.workDir, "still.jpg");
  await sharp(backdropFull)
    .composite([
      { input: rounded, left: Math.round(W - fw / 2), top: Math.round(PHOTO_CY * 2 - fh / 2) },
    ])
    .jpeg({ quality: 92 })
    .toFile(stillPath);

  // ── Audio ──
  const voiced = !!(o.pcm && o.pcm.length > 2000);
  const lead = 0.4;
  const tail = 1.1;
  let speechLen: number;
  if (voiced) {
    speechLen = o.pcm!.length / 2 / o.pcmRate / o.tempo;
  } else {
    const words = o.lines.join(" ").split(/\s+/).length;
    speechLen = Math.max(4.5, words * 0.4);
  }
  const total = Math.min(30, lead + speechLen + tail);
  const pcmPath = path.join(o.workDir, "voice.pcm");
  if (voiced) await writeFile(pcmPath, o.pcm!);

  // ── Captions, title and watermark as text files (no quoting problems) ──
  const drawtexts: string[] = [];
  let fileNo = 0;
  const addText = async (
    text: string,
    opts: { size: number; y: number; start?: number; end?: number; box?: boolean },
  ) => {
    const file = path.join(o.workDir, `t${fileNo++}.txt`);
    await writeFile(file, text, "utf8");
    const enable =
      opts.start !== undefined && opts.end !== undefined
        ? `:enable=between(t\\,${opts.start.toFixed(2)}\\,${opts.end.toFixed(2)})`
        : "";
    const style = opts.box
      ? `:box=1:boxcolor=black@0.5:boxborderw=22`
      : `:borderw=${Math.round(opts.size / 9)}:bordercolor=${INK}`;
    drawtexts.push(
      `drawtext=fontfile=${esc(o.fontPath)}:textfile=${esc(file)}:fontsize=${opts.size}:fontcolor=white:expansion=none` +
        `${style}:x=(w-text_w)/2:y=${opts.y}${enable}`,
    );
  };

  const times = captionTimes(o.lines, lead, speechLen, total);
  for (let i = 0; i < o.lines.length; i++) {
    const rows = wrapCaption(o.lines[i]);
    const CAP_SIZE = fitSize(rows, rows.length > 3 ? 72 : 92);
    const ROW_H = Math.round(CAP_SIZE * 1.2);
    const blockTop = 1460 - ((rows.length - 1) * ROW_H) / 2;
    for (let r = 0; r < rows.length; r++) {
      await addText(rows[r], { size: CAP_SIZE, y: Math.round(blockTop + r * ROW_H), start: times[i].start, end: times[i].end });
    }
  }
  if (o.dogName) await addText(o.dogName, { size: fitSize([o.dogName], 76), y: 96 });
  await addText(o.personaLabel, { size: 44, y: o.dogName ? 196 : 110, box: true });
  await addText("Made with What's Up Dog!", { size: 46, y: 1700, box: true });

  // ── Filter graph: slow zoom on the photo, captions on top ──
  const frames = Math.round(total * FPS);
  const graph = [
    `[0:v]zoompan=z='1+0.07*on/${frames}':x='iw/2-(iw/zoom/2)':y='${PHOTO_CY * 2}-(${PHOTO_CY * 2}/zoom)':d=${frames}:s=${W}x${H}:fps=${FPS}[v0]`,
    `[v0]${drawtexts.join(",")},format=yuv420p[v]`,
  ].join(";");

  const args = [
    "-y", "-hide_banner", "-loglevel", "error",
    "-i", stillPath,
  ];
  if (voiced) args.push("-f", "s16le", "-ar", String(o.pcmRate), "-ac", "1", "-i", pcmPath);
  args.push("-filter_complex", graph, "-map", "[v]");
  if (voiced) {
    const delay = Math.round(lead * 1000);
    const tempo = Math.min(2, Math.max(0.5, o.tempo));
    args.push("-map", "1:a", "-af", `atempo=${tempo},adelay=${delay}|${delay},apad`, "-c:a", "aac", "-b:a", "128k", "-ar", "44100");
  }
  args.push(
    "-threads", "2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-t", total.toFixed(2), "-movflags", "+faststart", o.outPath,
  );

  await run(o.ffmpegPath, args, 150_000);
  return { durationSec: Math.round(total * 10) / 10, voiced };
}
