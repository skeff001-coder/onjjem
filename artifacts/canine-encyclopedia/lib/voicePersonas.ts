// Voice personas for the Dog's Inner Voice. The id is saved with each dog and
// sent to the server (which owns the comedy direction, see VOICE_PERSONAS in
// api-server/src/routes/canine.ts). The `tts` block is how each persona
// sounds when spoken aloud on the phone.
//
// Each persona uses a different mix of language (which picks a different
// built-in iOS voice and accent), pitch (0.5–2.0) and rate (1.0 = normal),
// so they sound clearly different from each other even though they all use
// the phone's own speech engine.

export type VoicePersonaId =
  | "classic"
  | "victorian"
  | "soap"
  | "mafia"
  | "podcaster"
  | "nature"
  | "chef"
  | "sports";

export interface VoicePersona {
  id: VoicePersonaId;
  label: string;
  emoji: string;
  tts: { language: string; pitch: number; rate: number };
}

export const VOICE_PERSONAS: VoicePersona[] = [
  { id: "classic",   label: "Classic Pup",                emoji: "🐶", tts: { language: "en-GB", pitch: 1.5,  rate: 1.0 } },
  { id: "victorian", label: "Grumpy Victorian Landlord",  emoji: "🎩", tts: { language: "en-GB", pitch: 0.7,  rate: 0.85 } },
  { id: "soap",      label: "Dramatic Soap Opera Star",   emoji: "🌹", tts: { language: "en-US", pitch: 1.3,  rate: 0.8 } },
  { id: "mafia",     label: "Mafia Boss",                 emoji: "🕴️", tts: { language: "en-US", pitch: 0.5,  rate: 0.82 } },
  { id: "podcaster", label: "Over-caffeinated Podcaster", emoji: "☕", tts: { language: "en-US", pitch: 1.35, rate: 1.3 } },
  { id: "nature",    label: "Nature Documentary Narrator", emoji: "🌿", tts: { language: "en-AU", pitch: 0.85, rate: 0.8 } },
  { id: "chef",      label: "Furious Celebrity Chef",     emoji: "🔥", tts: { language: "en-IE", pitch: 0.95, rate: 1.25 } },
  { id: "sports",    label: "Excitable Sports Commentator", emoji: "🏟️", tts: { language: "en-ZA", pitch: 1.1,  rate: 1.35 } },
];

export const DEFAULT_PERSONA_ID: VoicePersonaId = "classic";

export function getPersona(id?: string | null): VoicePersona {
  return VOICE_PERSONAS.find((p) => p.id === id) ?? VOICE_PERSONAS[0];
}
