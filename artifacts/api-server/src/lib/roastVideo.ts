import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { trimWhiteEdges } from "./trimWhite";
import { fitSize, run, wrapCaption, esc } from "./episodeVideo";

// Renders the 1080x1920 split-screen roast: Dog A on top, Dog B below. Whoever
// is talking is bright, framed in gold and slowly zoomed; the other is dimmed.
// It ends on a "WHO WON?" banner.

const W = 1080;
const H = 1920;
const HALF = H / 2;
const FPS = 30;
const GOLD = "0xF5C242";
const ESPRESSO = "0x3B2818";

export interface RoastRenderOptions {
  photos: [Buffer, Buffer];
  names: [string, string];
  lines: string[];
  /** One voice clip per line (16-bit mono PCM at `pcmRate`), or null for silence. */
  clips: (Buffer | null)[];
  pcmRate: number;
  outPath: string;
  workDir: string;
  ffmpegPath: string;
  fontPath: string;
}

export async function renderRoastVideo(o: RoastRenderOptions): Promise<{ durationSec: number; voiced: boolean }> {
  await mkdir(o.workDir, { recursive: true });
  const file = (name: string) => path.join(o.workDir, name);

  // Each dog's panel: sharp and double size (for a smooth zoom), and dimmed.
  for (let d = 0; d < 2; d++) {
    const upright = await sharp(o.photos[d], { failOn: "none" })
      .rotate()
      .resize(3000, 3000, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff9ed" })
      .toColourspace("srgb")
      .png({ compressionLevel: 1 })
      .toBuffer();
    const panel = await sharp(await trimWhiteEdges(upright))
      .resize(W * 2, HALF * 2, { fit: "cover", position: "attention" })
      .png({ compressionLevel: 1 })
      .toBuffer();
    await writeFile(file(`on${d}.png`), panel);
    await sharp(panel).resize(W, HALF).modulate({ brightness: 0.45, saturation: 0.7 }).png({ compressionLevel: 1 }).toFile(file(`off${d}.png`));
    await sharp(panel).resize(W, HALF).png({ compressionLevel: 1 }).toFile(file(`still${d}.png`));
  }

  let textNo = 0;
  const text = async (value: string, size: number, y: number, colour = "white", boxed = true) => {
    const f = file(`t${textNo++}.txt`);
    await writeFile(f, value, "utf8");
    const style = boxed ? `:box=1:boxcolor=${ESPRESSO}@0.85:boxborderw=20` : "";
    return `drawtext=fontfile=${esc(o.fontPath)}:textfile=${esc(f)}:fontsize=${size}:fontcolor=${colour}:expansion=none${style}:x=(w-text_w)/2:y=${y}`;
  };
  const nameTags = async (bottomY = H - 110) => {
    const out: string[] = [];
    for (let d = 0; d < 2; d++) {
      if (o.names[d]) out.push(await text(o.names[d], fitSize([o.names[d]], 60), d === 0 ? 110 : bottomY));
    }
    return out;
  };
  const encode = ["-threads", "2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p", "-r", String(FPS)];

  const audio: Buffer[] = [];
  const segments: string[] = [];
  let totalFrames = 0;
  const addAudio = (frames: number, clip: Buffer | null, leadSec: number) => {
    const track = Buffer.alloc(Math.round((frames / FPS) * o.pcmRate) * 2);
    clip?.copy(track, Math.round(leadSec * o.pcmRate) * 2);
    audio.push(track);
    totalFrames += frames;
  };

  // ── One segment per line ──
  for (let i = 0; i < o.lines.length; i++) {
    const on = i % 2;
    const off = 1 - on;
    const clip = o.clips[i];
    const spoken = clip ? clip.length / 2 / o.pcmRate : Math.max(1.8, o.lines[i].split(/\s+/).length * 0.4);
    const lead = 0.15;
    const frames = Math.ceil((lead + Math.min(8, spoken) + 0.35) * FPS);

    const rows = wrapCaption(o.lines[i], 18);
    const size = fitSize(rows, 80);
    const rowH = Math.round(size * 1.6);
    const top = HALF - Math.round((rows.length * rowH) / 2) + 14;
    const draws = [
      `drawbox=x=0:y=${on * HALF}:w=${W}:h=${HALF}:color=${GOLD}:t=16`,
      ...(await nameTags()),
    ];
    for (let r = 0; r < rows.length; r++) draws.push(await text(rows[r], size, top + r * rowH, on === 0 ? GOLD : "white"));

    const graph = [
      `[0:v]zoompan=z='1+0.10*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${HALF}:fps=${FPS},pad=${W}:${H}:0:${on * HALF}[moving]`,
      `[moving][1:v]overlay=0:${off * HALF}[both]`,
      `[both]${draws.join(",")},format=yuv420p[v]`,
    ].join(";");
    const seg = file(`seg${i}.mp4`);
    await run(
      o.ffmpegPath,
      ["-y", "-hide_banner", "-loglevel", "error", "-i", file(`on${on}.png`), "-i", file(`off${off}.png`),
        "-filter_complex", graph, "-map", "[v]", ...encode, "-frames:v", String(frames), seg],
      90_000,
    );
    segments.push(seg);
    addAudio(frames, clip, lead);
  }

  // ── Closing card: both dogs and the "who won?" banner ──
  const endFrames = Math.round(2.8 * FPS);
  // The caption font has no emoji, so the pointing-down arrow is drawn here.
  const banner = Buffer.from(
    `<svg width="${W}" height="330"><rect x="30" y="10" width="${W - 60}" height="310" rx="44" fill="#F5C242" stroke="#3B2818" stroke-width="10"/><path d="M505 150 h70 v40 h30 l-65 60 l-65 -60 h30 z" fill="#3B2818"/></svg>`,
  );
  await sharp({ create: { width: W, height: H, channels: 3, background: "#3B2818" } })
    .composite([
      { input: file("still0.png"), left: 0, top: 0 },
      { input: file("still1.png"), left: 0, top: HALF },
      { input: banner, left: 0, top: 1560 },
    ])
    .png({ compressionLevel: 1 })
    .toFile(file("end.png"));
  const endDraws = [
    ...(await nameTags(HALF + 50)), // the banner takes the bottom
    await text("WHO WON? Comment", 76, 1600, ESPRESSO, false),
    await text("Made with What's Up Dog!", 46, 1826, ESPRESSO, false),
  ];
  const endSeg = file("end.mp4");
  await run(
    o.ffmpegPath,
    ["-y", "-hide_banner", "-loglevel", "error", "-loop", "1", "-framerate", String(FPS), "-i", file("end.png"),
      "-vf", `${endDraws.join(",")},format=yuv420p`, ...encode, "-frames:v", String(endFrames), endSeg],
    90_000,
  );
  segments.push(endSeg);
  addAudio(endFrames, null, 0);

  // ── Join the segments and lay the one voice track over them ──
  await writeFile(file("list.txt"), segments.map((s) => `file '${path.basename(s)}'`).join("\n"));
  await writeFile(file("voices.pcm"), Buffer.concat(audio));
  const voiced = o.clips.every(Boolean);
  await run(
    o.ffmpegPath,
    ["-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", file("list.txt"),
      "-f", "s16le", "-ar", String(o.pcmRate), "-ac", "1", "-i", file("voices.pcm"),
      "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
      "-movflags", "+faststart", o.outPath],
    60_000,
  );
  return { durationSec: Math.round((totalFrames / FPS) * 10) / 10, voiced };
}
