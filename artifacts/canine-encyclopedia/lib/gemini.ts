export interface VibeReport {
  primaryPercent: number; // 50–99, share of the primary breed
  chaosLabel: string; // funny made-up "breed" for the remainder
  wantedFor: string; // the "crime" this dog is wanted for
  archetype: string; // Reality TV cast tag, e.g. "The Dramatic Villain"
}

export interface BreedScanResult {
  breed: string;
  confidence: string;
  mixBreeds?: string[];
  isMix: boolean;
  vibeReport?: VibeReport; // absent for older scans and when the AI returns nothing usable
}
export interface BreedKnowledge {
  breed: string;
  habitat: {
    countryOfOrigin: string;
    climate: string;
    coatAdaptation: string;
    geographicNotes: string;
  };
  history: {
    ancientLineage: string;
    wolfPopulation: string;
    firstRecordedUse: string;
    evolutionSummary: string;
  };
  functionalGroup: {
    group: "Hound" | "Gundog" | "Terrier" | "Working" | "Pastoral" | "Toy" | "Utility" | "Mixed";
    historicalJob: string;
    modernRole: string;
    groupDescription: string;
  };
  grooming: {
    coatType: string;
    brushingFrequency: string;
    bathingFrequency: string;
    nailCare: string;
    earCare: string;
    noseLearherCare: string;
    pawPadCare: string;
    professionalGroomingFrequency: string;
  };
  health: {
    lifespan: string;
    commonConditions: string[];
    geneticPredispositions: string[];
    parasiteRisks: string[];
    lethargyWarnings: string[];
    exerciseNeeds: string;
  };
  funFacts: string[];
  mapHighlight: string;
}

export function getApiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (!domain) throw new Error("EXPO_PUBLIC_DOMAIN is not set");
  return `https://${domain}`;
}

export async function identifyBreedFromBase64(
  base64Image: string,
  mimeType: string = "image/jpeg",
): Promise<BreedScanResult> {
  const response = await fetch(`${getApiBase()}/api/scan-breed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64Image, mimeType }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Breed scan failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }

  return response.json();
}

export interface GlowupResult {
  title: string;
  vision: string;
  palette: string[];
}

export async function getGlowup(breed: string, style: string, dogName?: string): Promise<GlowupResult> {
  const response = await fetch(`${getApiBase()}/api/glowup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ breed, style, dogName }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Glow-Up failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }

  return response.json();
}

export async function getBreedKnowledge(breed: string): Promise<BreedKnowledge> {
  const response = await fetch(`${getApiBase()}/api/breed-knowledge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ breed }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Knowledge fetch failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }

  return response.json();
}

// ─── Premium Scanner APIs ──────────────────────────────────────────────────

export interface AncestralBreedEntry {
  breed: string;
  estimatedPercentage: number;
  traitContribution: string;
}

export interface InheritedTrait {
  trait: string;
  likelySource: string;
}

export interface MixedBreedResult {
  primaryBreed: string;
  secondaryBreed: string;
  confidence: number;
  geneticMarkers: string[];
  ancestralBreeds: AncestralBreedEntry[];
  dnaSummary: string;
  inheritedTraits: InheritedTrait[];
  healthConsiderations: string[];
  geneticFunFact: string;
}

export async function getMixedBreedDNA(
  base64Image: string,
  mimeType: string = "image/jpeg",
): Promise<MixedBreedResult> {
  const response = await fetch(`${getApiBase()}/api/mixed-breed-dna`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64Image, mimeType }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Mixed breed DNA failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export interface AgeEstimateResult {
  estimatedAge: string;
  ageRange: string;
  confidence: number;
  lifeStage: string;
  signs: string[];
  birthdayEstimate: string;
  humanYearsEquivalent: string;
  lifeStageDescription: string;
  whatsNextMilestone: string;
  careRecommendations: string[];
}

export async function getAgeEstimate(
  base64Image: string,
  mimeType: string = "image/jpeg",
): Promise<AgeEstimateResult> {
  const response = await fetch(`${getApiBase()}/api/age-estimate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64Image, mimeType }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Age estimate failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export interface PersonalityResult {
  traits: string[];
  dominantTrait: string;
  socialStyle: string;
  energyLevel: string;
  description: string;
  idealOwnerMatch: string;
  trainingStyle: string;
  behaviouralQuirk: string;
  compatibilityNotes: string;
}

export async function getPersonalityScan(
  base64Image: string,
  mimeType: string = "image/jpeg",
  breed?: string,
): Promise<PersonalityResult> {
  const response = await fetch(`${getApiBase()}/api/personality-scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64Image, mimeType, breed }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Personality scan failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export interface OnjjemProduct {
  name: string;
  description: string;
  url: string;
}

export interface HealthGuideResult {
  healthTips: string[];
  productRecommendations: OnjjemProduct[];
  exercisePlan: string;
  dietNotes: string;
  vetChecklist: string[];
}

export async function getHealthGuide(breed: string, dogName?: string): Promise<HealthGuideResult> {
  const response = await fetch(`${getApiBase()}/api/health-guide`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ breed, dogName }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Health guide failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export interface Trick {
  name: string;
  steps: number;
  time: string;
}

export interface TrickTrainerResult {
  difficulty: string;
  tricks: Trick[];
  trainingSchedule: string;
  tips: string[];
  estimatedTime: string;
}

export async function getTrickTrainer(breed: string, dogName?: string): Promise<TrickTrainerResult> {
  const response = await fetch(`${getApiBase()}/api/trick-trainer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ breed, dogName }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Trick trainer failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export interface InnerVoiceResult {
  voice: string; // the whole script as one string (also what older app versions read)
  lines?: string[]; // the script split into short caption beats
  mood: string;
  emoji: string;
}

export async function getInnerVoice(
  breed: string,
  dogName?: string,
  options?: { persona?: string; base64Image?: string; mimeType?: string },
): Promise<InnerVoiceResult> {
  const response = await fetch(`${getApiBase()}/api/inner-voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ breed, dogName, ...options }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Inner voice failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export async function getCharacterVoice(lines: string[], persona: string): Promise<{ base64: string }> {
  const response = await fetch(`${getApiBase()}/api/character-voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lines, persona }),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return response.json();
}

export async function startEpisodeVideo(body: {
  base64Image: string;
  lines: string[];
  persona: string;
  dogName?: string;
}): Promise<string> {
  const response = await fetch(`${getApiBase()}/api/generate-episode-video`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || !data.id) throw new Error(data.details ?? "The video couldn't be started.");
  return data.id;
}

export interface RoastDogInput {
  base64Image: string;
  name?: string;
  breed?: string;
  persona: string;
}

export async function getRoastScript(dogA: RoastDogInput, dogB: RoastDogInput): Promise<string[]> {
  const response = await fetch(`${getApiBase()}/api/roast-script`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dogA, dogB }),
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data.lines)) throw new Error("The roast couldn't be written. Please try again.");
  return data.lines;
}

export async function startRoastVideo(dogA: RoastDogInput, dogB: RoastDogInput, lines: string[]): Promise<string> {
  const response = await fetch(`${getApiBase()}/api/generate-roast-video`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dogA, dogB, lines }),
  });
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || !data.id) throw new Error(data.details ?? "The video couldn't be started.");
  return data.id;
}

export interface EpisodeStatus {
  status: "working" | "ready" | "failed";
  voiced?: boolean;
  url?: string;
  error?: string;
}

export async function getEpisodeStatus(id: string): Promise<EpisodeStatus> {
  const response = await fetch(`${getApiBase()}/api/episode-video/${id}`);
  if (!response.ok && response.status !== 404) throw new Error(`status ${response.status}`);
  return response.json();
}

export interface DogCartoonResult {
  imageBase64: string;
  mimeType: string;
}

export type CartoonStyle = "default" | "oil-painting" | "anime" | "pop-art";

export async function getDogCartoon(
  base64Image: string,
  mimeType: string,
  style: CartoonStyle = "default",
): Promise<DogCartoonResult> {
  const response = await fetch(`${getApiBase()}/api/dog-cartoon`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64Image, mimeType, style }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Cartoon generation failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}

export interface MoviePosterResult {
  imageBase64: string;
  mimeType: string;
  defaultTitle: string;
  billing: string;
}

export async function getMoviePoster(
  ownerSelfieBase64: string,
  ownerMimeType: string,
  dogPhotoBase64: string,
  dogMimeType: string,
  ownerName?: string,
  dogName?: string,
  festive?: boolean,
): Promise<MoviePosterResult> {
  const response = await fetch(`${getApiBase()}/api/movie-poster`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ownerSelfieBase64,
      ownerMimeType,
      dogPhotoBase64,
      dogMimeType,
      ownerName,
      dogName,
      festive,
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`${(err as any)?.error ?? "Movie poster generation failed"}: ${(err as any)?.details ?? `status ${response.status}`}`);
  }
  return response.json();
}
