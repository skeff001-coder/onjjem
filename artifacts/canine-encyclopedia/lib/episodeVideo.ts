import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Alert } from "react-native";
import { startEpisodeVideo, startRoastVideo, getEpisodeStatus, getApiBase, type RoastDogInput } from "@/lib/gemini";
import { getPersona } from "@/lib/voicePersonas";

// Makes the Inner Voice video on our server, downloads the .mp4 and opens the
// share sheet. The finished file is remembered, so sharing the same script to
// WhatsApp and then TikTok only makes the video once.

export interface Episode {
  lines: string[];
  persona: string;
  dogName: string;
  photoUri: string;
}

export interface EpisodeVideo {
  localUri: string;
  voiced: boolean;
}

const made = new Map<string, Promise<EpisodeVideo>>();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_WAIT_MS = 4 * 60 * 1000;

export async function photoToBase64(uri: string | null): Promise<{ base64Image: string; mimeType: string } | null> {
  if (!uri) return null;
  try {
    const base64Image = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    return { base64Image, mimeType: uri.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" };
  } catch {
    return null;
  }
}

/** Wait for the server to finish a video, then download it. */
async function collect(id: string, label: string): Promise<EpisodeVideo> {
  const giveUpAt = Date.now() + MAX_WAIT_MS;
  let misses = 0;
  while (Date.now() < giveUpAt) {
    await wait(2000);
    let status;
    try {
      status = await getEpisodeStatus(id);
      misses = 0;
    } catch (e) {
      // A dropped signal shouldn't throw away a video that is nearly ready.
      if (++misses >= 5) throw e;
      continue;
    }
    if (status.status === "failed") throw new Error(status.error ?? "The video couldn't be made.");
    if (status.status === "ready" && status.url) {
      const safe = label.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "my-dog";
      const target = `${FileSystem.cacheDirectory}${safe}-${id.slice(0, 6)}.mp4`;
      const got = await FileSystem.downloadAsync(`${getApiBase()}${status.url}`, target);
      if (got.status !== 200) throw new Error("The video didn't download.");
      return { localUri: got.uri, voiced: !!status.voiced };
    }
  }
  throw new Error("The video is taking too long. Please try again.");
}

async function build(ep: Episode): Promise<EpisodeVideo> {
  const photo = await photoToBase64(ep.photoUri);
  if (!photo) throw new Error("This dog's photo couldn't be opened.");
  const id = await startEpisodeVideo({
    base64Image: photo.base64Image,
    lines: ep.lines,
    persona: ep.persona,
    dogName: ep.dogName || undefined,
  });
  return collect(id, `${ep.dogName || "my-dog"}-${getPersona(ep.persona).id}`);
}

/** Make a video once and remember it, so sharing it twice is instant. */
async function once(key: string, make: () => Promise<EpisodeVideo>): Promise<EpisodeVideo> {
  const existing = made.get(key);
  if (existing) {
    const video = await existing;
    const info = await FileSystem.getInfoAsync(video.localUri).catch(() => null);
    if (info?.exists) return video;
  }
  const job = make().then(
    (video) => {
      // A captions-only video means the voice service had a wobble: share it,
      // but try for a proper voice next time.
      if (!video.voiced) made.delete(key);
      return video;
    },
    (e) => {
      made.delete(key);
      throw e;
    },
  );
  made.set(key, job);
  return job;
}

export const getEpisodeVideo = (ep: Episode) => once(JSON.stringify(ep), () => build(ep));
/** True if this video is already made (or being made), so it costs nothing to share again. */
export const hasEpisodeVideo = (ep: Episode) => made.has(JSON.stringify(ep));

// ── 2-Dog Roast Battle ──

export interface RoastDog {
  photoUri: string;
  name: string;
  breed: string;
  persona: string;
}

export async function toRoastInput(dog: RoastDog): Promise<RoastDogInput> {
  const photo = await photoToBase64(dog.photoUri);
  if (!photo) throw new Error(`${dog.name || "That dog"}'s photo couldn't be opened. Please pick another photo.`);
  return { base64Image: photo.base64Image, name: dog.name || undefined, breed: dog.breed || undefined, persona: dog.persona };
}

export const getRoastVideo = (a: RoastDog, b: RoastDog, lines: string[]) =>
  once(JSON.stringify(["roast", a, b, lines]), async () => {
    const id = await startRoastVideo(await toRoastInput(a), await toRoastInput(b), lines);
    return collect(id, `${a.name || "dog"}-vs-${b.name || "dog"}`);
  });

/** Make a video and open the share sheet, explaining anything that goes wrong. */
export async function makeAndShare(make: () => Promise<EpisodeVideo>): Promise<void> {
  try {
    const video = await make();
    if (!video.voiced) {
      const carryOn = await new Promise<boolean>((resolve) =>
        Alert.alert(
          "Some of the voice is missing",
          "The voiceover didn't fully come through, so parts of this video have captions only. Share it anyway?",
          [
            { text: "Not now", style: "cancel", onPress: () => resolve(false) },
            { text: "Share", onPress: () => resolve(true) },
          ],
        ),
      );
      if (!carryOn) return;
    }
    await shareVideoFile(video);
  } catch (e: any) {
    Alert.alert("Couldn't make the video", e?.message ?? "Please try again.");
  }
}

export async function shareVideoFile(video: EpisodeVideo): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  await Sharing.shareAsync(video.localUri, { mimeType: "video/mp4", UTI: "public.mpeg-4", dialogTitle: "Share video" });
}
