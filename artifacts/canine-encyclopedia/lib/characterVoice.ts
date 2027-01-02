import * as FileSystem from "expo-file-system/legacy";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { getCharacterVoice } from "@/lib/gemini";

// Plays an Inner Voice script in its real character voice. The recording comes
// from our server, and Share Video uses the same one.

const clips = new Map<string, Promise<string>>();
let player: AudioPlayer | null = null;
let onEnd: (() => void) | null = null;
let turn = 0;
let fileNo = 0;

function getClip(lines: string[], persona: string): Promise<string> {
  const key = JSON.stringify([persona, lines]);
  const existing = clips.get(key);
  if (existing) return existing;
  const job = (async () => {
    const { base64 } = await getCharacterVoice(lines, persona);
    const uri = `${FileSystem.cacheDirectory}voice-${Date.now()}-${fileNo++}.mp3`;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
    return uri;
  })();
  clips.set(key, job);
  job.catch(() => clips.delete(key));
  return job;
}

/** Fetch a recording ahead of time so it plays without a gap. */
export const prepareVoice = (lines: string[], persona: string) => getClip(lines, persona);

export function stopVoice() {
  turn++;
  const old = player;
  const done = onEnd;
  player = null;
  onEnd = null;
  try {
    old?.pause();
    old?.remove();
  } catch {}
  done?.();
}

/** Resolves once the voice starts; `onDone` runs when it ends or is stopped. Returns false if it was overtaken. */
export async function playVoice(lines: string[], persona: string, onDone: () => void): Promise<boolean> {
  stopVoice();
  const mine = turn;
  const uri = await getClip(lines, persona);
  if (mine !== turn) return false;
  // Play even when the iPhone's silent switch is on.
  await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  if (mine !== turn) return false;
  const p = createAudioPlayer({ uri });
  player = p;
  onEnd = onDone;
  p.addListener("playbackStatusUpdate", (status) => {
    if (status.didJustFinish && player === p) stopVoice();
  });
  p.play();
  return true;
}
