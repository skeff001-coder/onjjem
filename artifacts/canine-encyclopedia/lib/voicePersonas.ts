// Voice personas for the Dog's Inner Voice. The id is saved with each dog and
// sent to the server, which owns both the comedy direction (routes/canine.ts)
// and how each character sounds (lib/characterVoice.ts in api-server).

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
}

export const VOICE_PERSONAS: VoicePersona[] = [
  { id: "classic", label: "Classic Pup", emoji: "🐶" },
  { id: "victorian", label: "Grumpy Victorian Landlord", emoji: "🎩" },
  { id: "soap", label: "Dramatic Soap Opera Star", emoji: "🎭" },
  { id: "mafia", label: "Mafia Boss", emoji: "🤵" },
  { id: "podcaster", label: "Over-caffeinated Podcaster", emoji: "🎙️" },
  { id: "nature", label: "Nature Documentary Narrator", emoji: "🌿" },
  { id: "chef", label: "Furious Celebrity Chef", emoji: "👨‍🍳" },
  { id: "sports", label: "Excitable Sports Commentator", emoji: "📣" },
];

export const DEFAULT_PERSONA_ID: VoicePersonaId = "classic";

export function getPersona(id?: string | null): VoicePersona {
  return VOICE_PERSONAS.find((p) => p.id === id) ?? VOICE_PERSONAS[0];
}
