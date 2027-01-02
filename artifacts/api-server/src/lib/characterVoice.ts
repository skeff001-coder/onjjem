// Real character voiceovers for the What's Up Dog! episode videos, using
// Gemini text-to-speech with the same API key as the rest of the app.
//
// Called over REST rather than through @google/genai because the SDK version
// this server uses silently drops the `speechMetadata` field, and without it
// the newer voice models would read the acting directions out loud.

export interface EpisodeVoice {
  label: string;
  voiceName: string;
  style: string;
  tempo: number;
}

// Keep ids in step with canine-encyclopedia/lib/voicePersonas.ts.
export const EPISODE_VOICES: Record<string, EpisodeVoice> = {
  classic: { label: "Classic Pup", voiceName: "Puck", style: "cheeky, bouncy and wide-eyed with excitement", tempo: 1.05 },
  victorian: { label: "Grumpy Victorian Landlord", voiceName: "Gacrux", style: "pompous, grumpy and disapproving, slow and formal", tempo: 1 },
  soap: { label: "Dramatic Soap Opera Star", voiceName: "Despina", style: "wildly melodramatic, breathless and tearful, with long theatrical pauses", tempo: 1 },
  mafia: { label: "Mafia Boss", voiceName: "Algenib", style: "low, slow, calm and quietly menacing", tempo: 0.95 },
  podcaster: { label: "Over-caffeinated Podcaster", voiceName: "Fenrir", style: "hyper, rapid-fire and overexcited", tempo: 1.12 },
  nature: { label: "Nature Documentary Narrator", voiceName: "Charon", style: "hushed, reverent and full of wonder", tempo: 0.97 },
  chef: { label: "Furious Celebrity Chef", voiceName: "Orus", style: "exasperated, furious and theatrical, building to a shout", tempo: 1.05 },
  sports: { label: "Excitable Sports Commentator", voiceName: "Sadachbia", style: "frantic live commentary, loud and building to a roar", tempo: 1.1 },
};

/** Pull raw 16-bit PCM out of the reply: newer models send a WAV file, older ones send bare PCM. */
export function decodeSpeech(data: Buffer, mimeType: string): { pcm: Buffer; rate: number } {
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

async function callModel(model: string, parts: unknown[], voiceName: string, apiKey: string) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
      },
    }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!r.ok) throw new Error(`${model} replied ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const body: any = await r.json();
  const audio = body?.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data)?.inlineData;
  if (!audio) throw new Error(`${model} sent no audio`);
  const out = decodeSpeech(Buffer.from(audio.data, "base64"), String(audio.mimeType ?? ""));
  if (out.pcm.length < out.rate) throw new Error(`${model} sent less than half a second of audio`);
  return out;
}

export async function speakInCharacter(lines: string[], voice: EpisodeVoice): Promise<{ pcm: Buffer; rate: number }> {
  const apiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini AI integration not configured");
  const script = lines.map((l) => (/[.!?…,]$/.test(l) ? l : `${l}.`)).join(" ");

  const attempts: Array<() => Promise<{ pcm: Buffer; rate: number }>> = [
    // Directions go in speechMetadata: this model reads `text` word for word.
    () => callModel("gemini-3.8-flash-tts", [{ text: script, speechMetadata: { style: voice.style } }], voice.voiceName, apiKey),
    // The older model takes its directions inside the text.
    () => callModel("gemini-3.1-flash-tts-preview", [{ text: `Say in a ${voice.style} voice: ${script}` }], voice.voiceName, apiKey),
  ];
  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (e: any) {
      errors.push(e?.message ?? String(e));
    }
  }
  throw new Error(errors.join(" | "));
}
