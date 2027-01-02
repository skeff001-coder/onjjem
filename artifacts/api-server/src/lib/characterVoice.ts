import { createHash } from "node:crypto";
import { pipeFfmpeg } from "./ffmpeg";

// Real character voices for What's Up Dog!, used by both the Listen button and
// the shareable video.
//
// Each persona has its own custom voice, built once from the description below
// with Gemini "voice design" and then kept in the Google project. Who the
// character IS (age, accent, gravel) belongs in `design`; how they feel in the
// moment belongs in the short `style`. To change how a character sounds, edit
// `design` AND raise that persona's `version`, otherwise the stored voice is
// reused. Raise only the one you changed: a rebuilt voice never sounds quite the
// same, so the others should be left alone.
//
// Called over REST because the @google/genai version on this server predates
// these features.

const API = "https://generativelanguage.googleapis.com/v1beta";
const MODEL = "gemini-3.8-flash-tts";

export interface CharacterVoice {
  label: string;
  design: { gender: "male" | "female"; language: string; input: string };
  /** Raise after editing `design` (1 if not set). */
  version?: number;
  style: string;
  /** Beat of silence between caption lines. */
  pauses: boolean;
  /** Fastest allowed delivery in words per second. Normal chat is about 2.5. */
  maxWps: number;
  /** Ready-made voice used only if the custom one can't be built. */
  backup: string;
  sample: string[];
}

// Keep ids in step with canine-encyclopedia/lib/voicePersonas.ts.
export const CHARACTER_VOICES: Record<string, CharacterVoice> = {
  classic: {
    label: "Classic Pup",
    design: { gender: "male", language: "en-GB", input: "A cartoon puppy character in an animated film, performed as a creature voice and clearly not a grown man. Very high-pitched, small, light and squeaky, bouncy and breathless with excitement, with a cheeky British accent and little yappy lifts at the ends of phrases. Every word stays clear." },
    version: 2,
    style: "cheeky and delighted",
    pauses: false,
    maxWps: 2.6,
    backup: "Puck",
    sample: ["Hello! It's me.", "You opened the fridge.", "I heard it from upstairs.", "So. What are we having?"],
  },
  victorian: {
    label: "Grumpy Victorian Landlord",
    design: { gender: "male", language: "en-GB", input: "A pompous Victorian gentleman in his late 60s with a plummy, upper-class English accent. Deep, nasal and crusty, rolling his words with disdain, speaking slowly and very precisely." },
    style: "grumpy and disapproving",
    pauses: true,
    maxWps: 2.1,
    backup: "Gacrux",
    sample: ["Good evening, tenant.", "The draughts are appalling.", "The rent is two months late.", "And someone has moved my cushion."],
  },
  soap: {
    label: "Dramatic Soap Opera Star",
    design: { gender: "female", language: "en-US", input: "A glamorous American daytime soap opera actress in her 40s. Rich, velvety and trembling with emotion, lingering on every word, with sharp gasps and a slow, theatrical delivery." },
    style: "heartbroken and melodramatic",
    pauses: true,
    maxWps: 2.0,
    backup: "Despina",
    sample: ["You went to the park.", "Without me.", "I smelled another dog on your coat.", "How could you, Brenda?"],
  },
  mafia: {
    label: "Mafia Boss",
    design: { gender: "male", language: "en-US", input: "An ageing mob boss in his 60s from an old gangster film, with a thick New York accent. Very deep, hoarse and gravelly, almost a whisper, speaking slowly and calmly as if nobody would dare interrupt." },
    style: "quietly menacing",
    pauses: true,
    maxWps: 1.9,
    backup: "Algenib",
    sample: ["Come here. Sit down.", "We need to talk about the sausage.", "I ask for a little respect.", "And maybe a biscuit."],
  },
  podcaster: {
    label: "Over-caffeinated Podcaster",
    design: { gender: "male", language: "en-US", input: "An energetic American podcast host in his early 30s with a bright, slightly nasal, close-to-the-microphone voice. Wired and chatty, but every word is clear and easy to follow." },
    style: "buzzing with excitement",
    pauses: false,
    maxWps: 2.9,
    backup: "Fenrir",
    sample: ["Okay so, here's the thing.", "Nobody is talking about squirrels.", "I have done the research.", "Hit subscribe. Hit it!"],
  },
  nature: {
    label: "Nature Documentary Narrator",
    design: { gender: "male", language: "en-GB", input: "A distinguished English wildlife documentary narrator in his 70s. Soft, breathy and refined, full of hushed wonder, speaking slowly with long, thoughtful phrasing." },
    style: "hushed and full of wonder",
    pauses: true,
    maxWps: 2.0,
    backup: "Charon",
    sample: ["Here, on the living room rug,", "a remarkable creature stirs.", "He has sensed cheese.", "The hunt begins."],
  },
  chef: {
    label: "Furious Celebrity Chef",
    design: { gender: "male", language: "en-GB", input: "A fiery British television chef in his 50s with a rough, forceful London voice. Loud and exasperated, biting off his words, punching the important ones." },
    style: "furious and exasperated",
    pauses: false,
    maxWps: 2.6,
    backup: "Orus",
    sample: ["What is THIS?", "Dry biscuits? AGAIN?", "My nan's cat eats better!", "Fine. It's quite nice, actually."],
  },
  sports: {
    label: "Excitable Sports Commentator",
    design: { gender: "male", language: "en-GB", input: "A veteran British football commentator in his 50s with a strong, ringing, slightly hoarse voice that soars with excitement. Big stadium energy with clear, punchy phrasing." },
    style: "thrilled, building to a roar",
    pauses: false,
    maxWps: 2.8,
    backup: "Sadachbia",
    sample: ["He's seen the ball!", "He's past the sofa!", "Surely not from there...", "HE'S GOT IT! Unbelievable!"],
  },
};

export function getCharacter(id: unknown): { id: string; voice: CharacterVoice } {
  const key = Object.hasOwn(CHARACTER_VOICES, String(id)) ? String(id) : "classic";
  return { id: key, voice: CHARACTER_VOICES[key] };
}

function apiKey(): string {
  const key = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (!key) throw new Error("Gemini AI integration not configured");
  return key;
}

async function google(path: string, body: unknown, timeoutMs: number): Promise<any> {
  const r = await fetch(`${API}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey() },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`${path.split("?")[0]} replied ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

// ── Custom voices: find the stored one, or build it the first time ──

const voiceIds = new Map<string, Promise<string>>();

async function findOrDesign(id: string, v: CharacterVoice): Promise<string> {
  const name = `WUD ${id} v${v.version ?? 1}`;
  const listed = await google("voices?type=prompted&page_size=1000", null, 15_000);
  const match = (listed?.voices ?? []).find((x: any) => (x?.display_name ?? x?.displayName) === name);
  if (match?.id) return match.id;
  const made = await google(
    "voices",
    {
      store: true,
      voice: {
        model: MODEL,
        type: "prompted",
        display_name: name,
        gender: v.design.gender,
        language_code: v.design.language,
        prompted: { input: v.design.input },
      },
    },
    60_000,
  );
  const voiceId = made?.id ?? made?.voice?.id;
  if (!voiceId) throw new Error("Voice design sent no id");
  return voiceId;
}

function customVoice(id: string, v: CharacterVoice): Promise<string> {
  const existing = voiceIds.get(id);
  if (existing) return existing;
  const job = findOrDesign(id, v);
  voiceIds.set(id, job);
  // After a failure, leave it a minute before trying again.
  job.catch(() => setTimeout(() => voiceIds.delete(id), 60_000).unref());
  return job;
}

// ── Speech ──

interface Speech {
  pcm: Buffer;
  rate: number;
}

/** Pull raw 16-bit PCM out of the reply: newer models send a WAV file, older ones send bare PCM. */
export function decodeSpeech(data: Buffer, mimeType: string): Speech {
  if (data.length > 44 && data.toString("latin1", 0, 4) === "RIFF") {
    let rate = 24000;
    let at = 12;
    while (at + 8 <= data.length) {
      const id = data.toString("latin1", at, at + 4);
      const size = data.readUInt32LE(at + 4);
      if (id === "fmt ") rate = data.readUInt32LE(at + 12);
      if (id === "data") return { pcm: data.subarray(at + 8, Math.min(data.length, at + 8 + size)), rate };
      at += 8 + size + (size % 2);
    }
    throw new Error("WAV reply had no audio in it");
  }
  const rate = Number(/rate=(\d+)/.exec(mimeType)?.[1]) || 24000;
  return { pcm: data, rate };
}

/** Find the audio wherever it sits in the reply. */
function findAudio(node: any): { data: string; mime: string } | null {
  if (!node || typeof node !== "object") return null;
  const mime = String(node.mime_type ?? node.mimeType ?? "");
  if (typeof node.data === "string" && node.data.length > 1000 && (node.type === "audio" || mime.startsWith("audio"))) {
    return { data: node.data, mime };
  }
  for (const child of Object.values(node)) {
    const hit = findAudio(child);
    if (hit) return hit;
  }
  return null;
}

function toSpeech(reply: any): Speech {
  const audio = findAudio(reply);
  if (!audio) throw new Error("Reply had no audio");
  const out = decodeSpeech(Buffer.from(audio.data, "base64"), audio.mime);
  if (out.pcm.length < out.rate) throw new Error("Reply had less than half a second of audio");
  return out;
}

const withStop = (l: string) => (/[.!?…,]$/.test(l) ? l : `${l}.`);

async function speakCustom(lines: string[], id: string, v: CharacterVoice): Promise<Speech> {
  const voiceId = await customVoice(id, v);
  const text = lines.map(withStop).join(v.pauses ? " <short pause> " : " ");
  return toSpeech(
    await google(
      "interactions",
      {
        model: MODEL,
        input: [
          {
            type: "user_input",
            content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style: v.style }] }],
          },
        ],
        response_format: { type: "audio" },
        generation_config: { speech_config: [{ voice: voiceId }] },
      },
      45_000,
    ),
  );
}

async function speakBackup(lines: string[], v: CharacterVoice): Promise<Speech> {
  return toSpeech(
    await google(
      `models/${MODEL}:generateContent`,
      {
        contents: [{ role: "user", parts: [{ text: lines.map(withStop).join(" "), speechMetadata: { style: v.style } }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: v.backup } } },
        },
      },
      45_000,
    ),
  );
}

/** Cut the silence off both ends. */
export function trimSilence({ pcm, rate }: Speech): Speech {
  const n = Math.floor(pcm.length / 2);
  const loud = (i: number) => Math.abs(pcm.readInt16LE(i * 2)) > 400;
  let a = 0;
  let b = n - 1;
  while (a < n && !loud(a)) a++;
  while (b > a && !loud(b)) b--;
  if (b <= a) return { pcm, rate };
  const pad = Math.round(rate * 0.08);
  return { pcm: pcm.subarray(Math.max(0, a - pad) * 2, Math.min(n, b + pad) * 2), rate };
}

/** How much to slow a take so it never goes over the persona's speed limit (1 = leave alone). */
export function paceFor(lines: string[], seconds: number, maxWps: number): number {
  const words = lines.join(" ").split(/\s+/).filter(Boolean).length;
  const wps = words / Math.max(0.5, seconds);
  return wps > maxWps ? Math.max(0.8, maxWps / wps) : 1;
}

export interface Take extends Speech {
  custom: boolean;
}

async function record(lines: string[], id: string, v: CharacterVoice, onProblem: (e: unknown) => void): Promise<Take> {
  let raw: Speech;
  let custom = true;
  try {
    raw = await speakCustom(lines, id, v);
  } catch (e) {
    onProblem(e);
    custom = false;
    raw = await speakBackup(lines, v);
  }
  const take = trimSilence(raw);
  const pace = paceFor(lines, take.pcm.length / 2 / take.rate, v.maxWps);
  if (pace < 0.98) {
    const fmt = ["-f", "s16le", "-ar", String(take.rate), "-ac", "1"];
    take.pcm = await pipeFfmpeg([...fmt, "-i", "pipe:0", "-af", `atempo=${pace.toFixed(3)}`, ...fmt, "pipe:1"], take.pcm);
  }
  return { ...take, custom };
}

// Keep recent takes, so Listen and Share Video use the very same recording.
const takes = new Map<string, Promise<Take>>();
const MAX_TAKES = 60;

export function speakInCharacter(lines: string[], persona: string, onProblem: (e: unknown) => void): Promise<Take> {
  const { id, voice } = getCharacter(persona);
  const key = createHash("sha256").update(JSON.stringify([id, lines])).digest("hex");
  const existing = takes.get(key);
  if (existing) return existing;
  const job = record(lines, id, voice, onProblem);
  takes.set(key, job);
  if (takes.size > MAX_TAKES) takes.delete(takes.keys().next().value!);
  // Don't hold on to failures or stand-in voices: try for the real one next time.
  job.then((t) => { if (!t.custom) takes.delete(key); }, () => takes.delete(key));
  return job;
}

/** Phone-friendly audio file. */
export function toMp3(take: Speech): Promise<Buffer> {
  return pipeFfmpeg(
    ["-f", "s16le", "-ar", String(take.rate), "-ac", "1", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", "96k", "-f", "mp3", "pipe:1"],
    take.pcm,
  );
}
