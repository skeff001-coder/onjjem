import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { startEpisodeVideo, getEpisodeStatus, getApiBase } from "@/lib/gemini";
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

async function build(ep: Episode): Promise<EpisodeVideo> {
  const photo = await photoToBase64(ep.photoUri);
  if (!photo) throw new Error("This dog's photo couldn't be opened.");
  const id = await startEpisodeVideo({
    base64Image: photo.base64Image,
    lines: ep.lines,
    persona: ep.persona,
    dogName: ep.dogName || undefined,
  });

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
      const safe = (ep.dogName || "my-dog").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "my-dog";
      const target = `${FileSystem.cacheDirectory}${safe}-${getPersona(ep.persona).id}-${id.slice(0, 6)}.mp4`;
      const got = await FileSystem.downloadAsync(`${getApiBase()}${status.url}`, target);
      if (got.status !== 200) throw new Error("The video didn't download.");
      return { localUri: got.uri, voiced: !!status.voiced };
    }
  }
  throw new Error("The video is taking too long. Please try again.");
}

export async function getEpisodeVideo(ep: Episode): Promise<EpisodeVideo> {
  const key = JSON.stringify(ep);
  const existing = made.get(key);
  if (existing) {
    const video = await existing;
    const info = await FileSystem.getInfoAsync(video.localUri).catch(() => null);
    if (info?.exists) return video;
  }
  const job = build(ep).then(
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

export async function shareVideoFile(video: EpisodeVideo): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  await Sharing.shareAsync(video.localUri, { mimeType: "video/mp4", UTI: "public.mpeg-4", dialogTitle: "Share video" });
}
