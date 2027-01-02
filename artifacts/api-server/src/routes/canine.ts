import { Router, Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";
import { rateLimit } from "../middlewares/rateLimit";
import { drawPicture, nearestShape } from "../lib/drawPicture";

const router = Router();

// Cap how often one IP can call the (paid) Gemini endpoints: 60 requests per
// 10 minutes. Applies only to these paths, not to other routes on the server.
router.use(
  [
    "/scan-breed",
    "/breed-knowledge",
    "/glowup",
    "/mixed-breed-dna",
    "/age-estimate",
    "/personality-scan",
    "/health-guide",
    "/trick-trainer",
    "/inner-voice",
    "/dog-cartoon",
    "/movie-poster",
  ],
  rateLimit({ windowMs: 10 * 60 * 1000, max: 60 }),
);

function getAI() {
  const apiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Gemini AI integration not configured");
  }
  return new GoogleGenAI({ apiKey });
}

// Appended to every prompt that asks Gemini for JSON. The model
// occasionally forgets to escape a double quote or apostrophe inside a
// text field (e.g. a nickname in quotes, or a possessive), which produces
// JSON that looks valid at a glance but fails to parse with an error like
// "Unterminated string in JSON at position X". Telling it explicitly to
// avoid/escape these characters cuts down how often this happens at all.
const JSON_SAFETY_NOTE =
  "\n\nImportant formatting rule: your entire reply must be a single valid JSON object. Inside any text value, never use an unescaped double quote character — if you need to quote something, use single quotes instead. Do not include literal line breaks inside a string value.";

type GeminiParts = ({ text: string } | { inlineData: { mimeType: string; data: string } })[];

// Calls Gemini and parses its JSON response, automatically retrying the
// whole call once if parsing fails. A malformed-JSON response from the
// model is usually a one-off formatting slip rather than something that
// will happen identically twice in a row, so a single retry resolves the
// large majority of cases without the person needing to manually try
// again themselves.
async function generateAndParseJSON<T>(
  parts: GeminiParts,
  maxOutputTokens: number,
  useThinkingBudgetZero: boolean,
): Promise<T> {
  const ai = getAI();
  const config: Record<string, unknown> = {
    maxOutputTokens,
    responseMimeType: "application/json",
  };
  if (useThinkingBudgetZero) {
    config.thinkingConfig = { thinkingBudget: 0 };
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
            const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: [{ role: "user", parts }],
        config,
      });

      const text = response.text ?? "{}";
      const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      try {
        return JSON.parse(cleaned) as T;
      } catch (parseErr) {
        const finishReason = (response as any)?.candidates?.[0]?.finishReason ?? "unknown";
        const snippet = cleaned.slice(0, 120);
        throw new Error(
          `AI returned incomplete JSON (finishReason: ${finishReason}, length: ${cleaned.length}). Snippet: ${snippet}`,
        );
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

// The vibe report is model-written comedy, so never trust its shape: clamp the
// number, trim and cap every string, and drop the report if anything is missing.
function cleanBreedScan(raw: any) {
  const r = raw && typeof raw === "object" ? raw : {};
  const v = r.vibeReport;
  const clean = (x: unknown, max: number) =>
    typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "";
  if (v && typeof v === "object" && r.breed && r.breed !== "Unknown") {
    const pct = Math.round(Number(v.primaryPercent));
    const chaosLabel = clean(v.chaosLabel, 30);
    const wantedFor = clean(v.wantedFor, 90);
    const archetype = clean(v.archetype, 40);
    if (Number.isFinite(pct) && chaosLabel && wantedFor && archetype) {
      r.vibeReport = {
        primaryPercent: Math.min(99, Math.max(50, pct)),
        chaosLabel,
        wantedFor,
        archetype,
      };
      return r;
    }
  }
  delete r.vibeReport;
  return r;
}

router.post("/scan-breed", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg" } = req.body;

  if (!base64Image) {
    res.status(400).json({ error: "base64Image is required" });
    return;
  }

  try {
    const result = await generateAndParseJSON(
      [
        { inlineData: { mimeType, data: base64Image } },
        {
          text: `You are an expert canine breed identifier. Analyze this image and identify the dog breed(s).

Return ONLY valid JSON with this exact structure:
{
  "breed": "Primary breed name (e.g. 'Golden Retriever' or 'Labrador Retriever Mix')",
  "confidence": "high | medium | low",
  "isMix": true or false,
  "mixBreeds": ["Breed1", "Breed2"] (only if isMix is true, otherwise omit or empty array),
  "vibeReport": {
    "primaryPercent": whole number from 60 to 99: how much of this dog reads as the primary breed,
    "chaosLabel": "A made-up, funny, family-friendly 'breed' for the remaining percentage, 2-3 words (e.g. 'Chaos Goblin', 'Sofa Gremlin', 'Professional Menace')",
    "wantedFor": "A funny, family-friendly 'crime' this exact dog is wanted for, inspired by the expression, pose and mood you can actually see in THIS photo. One short sentence fragment, max 70 characters (e.g. 'Tax evasion and barking at imaginary ghosts')",
    "archetype": "A Reality TV cast archetype for this dog, 2-4 words, starting with 'The' (e.g. 'The Dramatic Villain', 'The Unbothered Boss', 'The Loyal Sidekick')"
  }
}

The vibeReport is pure comedy: warm, playful, never cruel, and never about real crimes, violence, drugs, or anything about people. Keep it specific to what is visible in the photo, not generic.
If no dog is detected, return: {"breed": "Unknown", "confidence": "low", "isMix": false} and omit vibeReport.
If it's a mix, list the most likely component breeds in mixBreeds.
Do not include any text outside the JSON.${JSON_SAFETY_NOTE}`,
        },
      ],
      768,
      true,
    );
    res.json(cleanBreedScan(result));
  } catch (e: any) {
    req.log.error({ err: e }, "Breed scan failed");
    res.status(500).json({ error: "Breed identification failed", details: e?.message });
  }
});

router.post("/breed-knowledge", async (req: Request, res: Response) => {
  const { breed } = req.body;

  if (!breed) {
    res.status(400).json({ error: "breed is required" });
    return;
  }

  try {
    const result = await generateAndParseJSON(
      [
        {
          text: `You are a world-class canine encyclopaedia with deep knowledge of all dog breeds. 
Provide a comprehensive knowledge report for the breed: "${breed}"

Return ONLY valid JSON with this EXACT structure (no markdown, no extra text):
{
  "breed": "${breed}",
  "habitat": {
    "countryOfOrigin": "Country name",
    "climate": "Climate description (e.g. 'Temperate oceanic')",
    "coatAdaptation": "How the coat evolved for the environment",
    "geographicNotes": "2-3 sentences about the geographic origins and how the environment shaped the breed"
  },
  "history": {
    "ancientLineage": "2-3 sentences tracing ancient ancestry",
    "wolfPopulation": "Eurasian wolf / Siberian wolf / South Asian wolf (pick closest ancestor)",
    "firstRecordedUse": "Earliest documented use (e.g. 'Medieval hunting, 14th century England')",
    "evolutionSummary": "2-3 sentences on how the breed was developed over centuries"
  },
  "functionalGroup": {
    "group": "Hound OR Gundog OR Terrier OR Working OR Pastoral OR Toy OR Utility OR Mixed",
    "historicalJob": "Specific historical role in one sentence",
    "modernRole": "Modern use in one sentence",
    "groupDescription": "2 sentences about the group's broader characteristics"
  },
  "grooming": {
    "coatType": "e.g. Double coat, long, wavy",
    "brushingFrequency": "e.g. Daily brushing required",
    "bathingFrequency": "e.g. Every 4-6 weeks",
    "nailCare": "e.g. Trim every 3-4 weeks",
    "earCare": "e.g. Check and clean weekly",
    "noseLearherCare": "e.g. Moisturise with dog-safe balm if dry",
    "pawPadCare": "e.g. Check for cracks, apply paw balm in winter",
    "professionalGroomingFrequency": "e.g. Every 8-12 weeks"
  },
  "health": {
    "lifespan": "e.g. 10-12 years",
    "commonConditions": ["Condition 1", "Condition 2", "Condition 3"],
    "geneticPredispositions": ["Genetic issue 1", "Genetic issue 2"],
    "parasiteRisks": ["Fleas", "Ticks", "Roundworm"],
    "lethargyWarnings": ["Warning sign 1", "Warning sign 2"],
    "exerciseNeeds": "e.g. 60-90 minutes per day"
  },
  "funFacts": [
    "Interesting fact 1",
    "Interesting fact 2",
    "Interesting fact 3"
  ],
  "mapHighlight": "Country/region to highlight on a world map (e.g. 'United Kingdom')"
}${JSON_SAFETY_NOTE}`,
        },
      ],
      8192,
      false,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Breed knowledge fetch failed");
    res.status(500).json({ error: "Knowledge generation failed", details: e?.message });
  }
});

router.post("/glowup", async (req: Request, res: Response) => {
  const { breed, style, dogName } = req.body;

  if (!breed || !style) {
    res.status(400).json({ error: "breed and style are required" });
    return;
  }

  try {
    const name = dogName ? `a ${breed} named ${dogName}` : `a ${breed}`;
    const result = await generateAndParseJSON(
      [
        {
          text: `You are a world-class fine art critic and portrait painter. Imagine ${name} has been immortalised as a "${style}" artwork.

Write a vivid, evocative description of this portrait — as if you are standing in front of it in a gallery. Be specific about brushwork, colours, composition, lighting, and mood. Make it feel real and beautiful. 3–5 sentences, rich and poetic.

Also suggest 3 hex colour codes that capture the palette of this artwork.

Return ONLY valid JSON:
{
  "title": "Portrait title (e.g. 'Biscuit in Golden Hour, after Van Gogh')",
  "vision": "The vivid gallery description here...",
  "palette": ["#hexcode1", "#hexcode2", "#hexcode3"]
}${JSON_SAFETY_NOTE}`,
        },
      ],
      512,
      true,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Glowup generation failed");
    res.status(500).json({ error: "Glow-Up generation failed", details: e?.message });
  }
});

// ─── Premium Scanner Endpoints ───────────────────────────────────────────────

router.post("/mixed-breed-dna", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg" } = req.body;
  if (!base64Image) { res.status(400).json({ error: "base64Image is required" }); return; }
  try {
    const result = await generateAndParseJSON(
      [
        { inlineData: { mimeType, data: base64Image } },
        {
          text: `Analyse this dog photo as a canine geneticist producing a thorough, premium DNA-style heritage report — this is a paid product, so it needs to feel genuinely comprehensive and personal, not a quick summary.

Return ONLY valid JSON:
{
  "primaryBreed": "Main breed",
  "secondaryBreed": "Secondary breed or 'None'",
  "confidence": 85,
  "geneticMarkers": ["Visual marker 1", "Visual marker 2", "Visual marker 3", "Visual marker 4", "Visual marker 5"],
  "ancestralBreeds": [
    { "breed": "Ancestor breed name", "estimatedPercentage": 45, "traitContribution": "What this breed likely contributed (coat, build, temperament)" },
    { "breed": "Ancestor breed name", "estimatedPercentage": 30, "traitContribution": "What this breed likely contributed" }
  ],
  "dnaSummary": "A rich, engaging paragraph (4-5 sentences) telling the story of this dog's genetic heritage, written to be shared and enjoyed",
  "inheritedTraits": [
    { "trait": "Specific behaviour or physical trait", "likelySource": "Which breed in the mix this probably comes from" },
    { "trait": "Specific behaviour or physical trait", "likelySource": "Which breed in the mix this probably comes from" },
    { "trait": "Specific behaviour or physical trait", "likelySource": "Which breed in the mix this probably comes from" }
  ],
  "healthConsiderations": ["Mix-specific health note 1", "Mix-specific health note 2", "Mix-specific health note 3"],
  "geneticFunFact": "One genuinely interesting, specific fact about this breed combination's ancestral history"
}${JSON_SAFETY_NOTE}`,
        },
      ],
      4096,
      true,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Mixed breed DNA failed");
    res.status(500).json({ error: "Mixed breed DNA analysis failed", details: e?.message });
  }
});

router.post("/age-estimate", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg" } = req.body;
  if (!base64Image) { res.status(400).json({ error: "base64Image is required" }); return; }
  try {
    const result = await generateAndParseJSON(
      [
        { inlineData: { mimeType, data: base64Image } },
        {
          text: `Estimate this dog's age from visual cues in the photo (coat condition, eye clarity, muscle tone, grey muzzle, teeth if visible), and produce a thorough, premium age report — this is a paid product, so it needs to feel genuinely comprehensive and personal, not a quick estimate.

Return ONLY valid JSON:
{
  "estimatedAge": "e.g. 3-4 years",
  "ageRange": "e.g. 2-5 years",
  "confidence": 78,
  "lifeStage": "Puppy / Adolescent / Young Adult / Mature Adult / Senior",
  "signs": ["Visual sign 1", "Visual sign 2", "Visual sign 3", "Visual sign 4", "Visual sign 5"],
  "birthdayEstimate": "Born around season year",
  "humanYearsEquivalent": "e.g. Around 28-31 in human years",
  "lifeStageDescription": "2-3 sentences on what this specific life stage means for this dog day-to-day right now",
  "whatsNextMilestone": "1-2 sentences on the next life stage ahead and roughly when to expect it",
  "careRecommendations": ["Age-specific care tip 1", "Age-specific care tip 2", "Age-specific care tip 3"]
}${JSON_SAFETY_NOTE}`,
        },
      ],
      4096,
      true,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Age estimate failed");
    res.status(500).json({ error: "Age estimation failed", details: e?.message });
  }
});

router.post("/personality-scan", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg", breed } = req.body;
  if (!base64Image) { res.status(400).json({ error: "base64Image is required" }); return; }
  try {
    const breedHint = breed ? `The dog is identified as a ${breed}.` : "Identify the breed from the image first.";
    const result = await generateAndParseJSON(
      [
        { inlineData: { mimeType, data: base64Image } },
        {
          text: `Analyse this dog's personality from its expression, posture, and appearance. ${breedHint} Produce a thorough, premium personality profile — this is a paid product, so it needs to feel genuinely comprehensive and personal, not a quick description.

Return ONLY valid JSON:
{
  "traits": ["Trait 1", "Trait 2", "Trait 3", "Trait 4", "Trait 5", "Trait 6"],
  "dominantTrait": "Most dominant personality trait",
  "socialStyle": "How they interact with people and dogs",
  "energyLevel": "e.g. High — needs 90+ min exercise daily",
  "description": "A rich, engaging paragraph (4-5 sentences) describing this dog's personality, written to be shared and enjoyed",
  "idealOwnerMatch": "2-3 sentences on the kind of owner and lifestyle this dog would thrive with",
  "trainingStyle": "2 sentences on how this personality type responds best to training — what motivates them",
  "behaviouralQuirk": "One specific, charming quirk or habit this personality type likely has",
  "compatibilityNotes": "2 sentences on how this dog would likely do with children and other pets"
}${JSON_SAFETY_NOTE}`,
        },
      ],
      3072,
      true,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Personality scan failed");
    res.status(500).json({ error: "Personality scan failed", details: e?.message });
  }
});

router.post("/health-guide", async (req: Request, res: Response) => {
  const { breed, dogName } = req.body;
  if (!breed) { res.status(400).json({ error: "breed is required" }); return; }
  try {
    const name = dogName ? `${dogName} the ${breed}` : `a ${breed}`;
    const result = await generateAndParseJSON(
      [
        {
          text: `Create a personalised health and care guide for ${name}. Include ONJJEM product recommendations (personalised dog merchandise) naturally within the health tips.

Return ONLY valid JSON:
{
  "healthTips": ["Tip 1", "Tip 2", "Tip 3", "Tip 4"],
  "productRecommendations": [
    { "name": "Product name", "description": "Why it helps this breed", "url": "https://onjjem.com" }
  ],
  "exercisePlan": "Daily exercise recommendation",
  "dietNotes": "Diet and nutrition advice",
  "vetChecklist": ["Check 1", "Check 2", "Check 3"]
}${JSON_SAFETY_NOTE}`,
        },
      ],
      8192,
      false,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Health guide failed");
    res.status(500).json({ error: "Health guide generation failed", details: e?.message });
  }
});

router.post("/trick-trainer", async (req: Request, res: Response) => {
  const { breed, dogName } = req.body;
  if (!breed) { res.status(400).json({ error: "breed is required" }); return; }
  try {
    const name = dogName ? `${dogName} the ${breed}` : `a ${breed}`;
    const result = await generateAndParseJSON(
      [
        {
          text: `Create a fun, personalised trick training plan for ${name}. Tailor difficulty and tricks to the breed's intelligence and physical ability.

Return ONLY valid JSON:
{
  "difficulty": "Beginner / Intermediate / Advanced",
  "tricks": [
    { "name": "Trick name", "steps": 3, "time": "2-3 days" }
  ],
  "trainingSchedule": "Daily training routine",
  "tips": ["Tip 1", "Tip 2", "Tip 3"],
  "estimatedTime": "Total time to master all tricks"
}${JSON_SAFETY_NOTE}`,
        },
      ],
      8192,
      false,
    );
    res.json(result);
  } catch (e: any) {
    req.log.error({ err: e }, "Trick trainer failed");
    res.status(500).json({ error: "Trick trainer generation failed", details: e?.message });
  }
});

// Dog's Inner Voice — a short, funny first-person thought from the dog,
// built from breed + name only (no image), so it is cheap and fast. Each
// call picks a random theme so pressing "Again" gives a different line.
const INNER_VOICE_THEMES = [
  "food and snacks",
  "walkies",
  "the postman",
  "the sofa",
  "squirrels",
  "bedtime",
  "their human leaving the house",
  "a trip to the vet",
  "the vacuum cleaner",
  "visitors at the door",
];

// Voice personas. The app sends only the persona id; the comedy direction for
// each one lives here so it can be tuned without an app update. Keep ids in
// step with canine-encyclopedia/lib/voicePersonas.ts.
export const VOICE_PERSONAS: Record<string, { name: string; style: string }> = {
  classic: {
    name: "Classic Pup",
    style: "a cheeky, warm, wide-eyed dog thinking out loud; simple words, big feelings",
  },
  victorian: {
    name: "Grumpy Victorian Landlord",
    style: "a pompous, tight-fisted 1800s landlord; complains about rent, draughts, 'the state of this household' and anyone who touches his furniture; formal, prickly, secretly soft",
  },
  soap: {
    name: "Dramatic Soap Opera Star",
    style: "a melodramatic soap opera lead; gasps, betrayals, shocking revelations, everything is a tragedy or a scandal; long dramatic pauses written as short separate lines",
  },
  mafia: {
    name: "Mafia Boss",
    style: "a calm, menacing gangster-movie boss talking about 'respect', 'the family', 'a little arrangement' and who owes him; low-key threats about snacks and sofa territory; cinematic crime-movie phrasing only, never mocking any real group",
  },
  podcaster: {
    name: "Over-caffeinated Podcaster",
    style: "a breathless, hyper podcaster on their fifth espresso; 'okay so', 'here's the thing', hot takes, plugging their own show and begging for subscribers; rapid-fire",
  },
  nature: {
    name: "Nature Documentary Narrator",
    style: "a hushed, reverent wildlife documentary narrator observing the dog in its natural habitat; treats tiny domestic events as epic survival drama",
  },
  chef: {
    name: "Furious Celebrity Chef",
    style: "an exasperated, theatrical TV chef critiquing everything in the dog's world like a kitchen inspection, but never swearing; passionate, sarcastic, ends with a grudging compliment",
  },
  sports: {
    name: "Excitable Sports Commentator",
    style: "a breathless live sports commentator calling the dog's every move like a championship final; play-by-play, crowd-going-wild energy",
  },
};

// The model writes comedy, so never trust its shape: keep 2-8 short caption
// lines and make sure the whole script stays under 35 words.
function cleanInnerVoice(raw: any) {
  const wc = (l: string) => l.split(/\s+/).filter(Boolean).length;
  let lines: string[] = Array.isArray(raw?.lines)
    ? raw.lines
        .filter((l: unknown) => typeof l === "string")
        .map((l: string) => l.replace(/\s+/g, " ").trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 8)
    : [];
  if (lines.length === 0 && typeof raw?.voice === "string") {
    lines = [raw.voice.replace(/\s+/g, " ").trim().slice(0, 200)];
  }
  // Too long: drop lines from the middle so the opening hook and the punchline survive.
  while (lines.length > 3 && lines.reduce((n, l) => n + wc(l), 0) > 34) {
    lines.splice(Math.floor(lines.length / 2), 1);
  }
  if (lines.length === 0) throw new Error("No script returned");
  const mood = typeof raw?.mood === "string" ? raw.mood.trim().slice(0, 30) : "Deeply Suspicious";
  const emoji = typeof raw?.emoji === "string" && raw.emoji.trim() ? Array.from(raw.emoji.trim())[0] : "🐶";
  return { lines, voice: lines.join(" "), mood, emoji };
}

router.post("/inner-voice", async (req: Request, res: Response) => {
  const { breed, dogName, persona, base64Image, mimeType = "image/jpeg" } = req.body;
  if (!breed) { res.status(400).json({ error: "breed is required" }); return; }
  try {
    const name = dogName ? `${dogName} the ${breed}` : `a ${breed}`;
    const theme = INNER_VOICE_THEMES[Math.floor(Math.random() * INNER_VOICE_THEMES.length)];
    const p = Object.hasOwn(VOICE_PERSONAS, String(persona)) ? VOICE_PERSONAS[String(persona)] : VOICE_PERSONAS.classic;
    const hasPhoto = typeof base64Image === "string" && base64Image.length > 0;

    const parts: GeminiParts = [];
    if (hasPhoto) parts.push({ inlineData: { mimeType, data: base64Image } });
    parts.push({
      text: `You are writing a 10-15 second video voiceover in which ${name} speaks straight to camera, in the voice of: ${p.name} (${p.style}).

${hasPhoto ? "Look closely at the photo. Use this dog's actual expression, pose, surroundings and anything visible (toys, sofa, food, lead, garden) as the comic trigger for the monologue. " : ""}Let the breed's real personality show. ${hasPhoto ? `Only fall back on this topic if the photo gives you nothing better: ${theme}.` : `The monologue is about: ${theme}.`}

Rules:
- The whole script is UNDER 35 words in total (aim for 22 to 32).
- Split it into 4 to 7 short caption lines. Each line is 2 to 7 words and reads as one on-screen caption beat.
- First person, as the dog. Open with a hook, end on the punchline.
- Commit fully to the ${p.name} voice through word choice and rhythm, not spelled-out accents.
- Family-friendly, no swearing, no real people or brands, and do not mention being an AI.

Return ONLY valid JSON:
{
  "lines": ["Caption line one", "Caption line two"],
  "mood": "2-3 word mood label, e.g. Deeply Suspicious",
  "emoji": "One single emoji that matches the mood"
}${JSON_SAFETY_NOTE}`,
    });

    const result = await generateAndParseJSON(parts, 768, true);
    res.json(cleanInnerVoice(result));
  } catch (e: any) {
    req.log.error({ err: e }, "Inner voice failed");
    res.status(500).json({ error: "Inner voice generation failed", details: e?.message });
  }
});

// Cartoon-ify — unlike every other route in this file, this one asks
// Gemini's image model to generate a new image rather than analyse the
// photo and return JSON.
//
// `style` selects which look to generate:
//   "default"       - free, always available, one generation per dog
//   "oil-painting"  - paid, part of the £3.99 unlock
//   "anime"         - paid, part of the £3.99 unlock
//   "pop-art"       - paid, part of the £3.99 unlock
//
// Paid styles are gated app-side via entitlement check before this is ever
// called - this endpoint itself doesn't verify purchase status.
const CARTOON_STYLE_PROMPTS: Record<string, string> = {
  default:
    "Turn this dog photo into a charming, vibrant 3D-animated cartoon character illustration in the style of a modern animated family film. Keep the dog's real markings, coat colour, and breed features recognisable, but render them as a playful, expressive cartoon character. Clean background, warm lighting, high detail.",
  "oil-painting":
    "Turn this dog photo into a rich, textured oil painting portrait in the style of a classical fine art masterpiece. Keep the dog's real markings, coat colour, and breed features clearly recognisable. Use visible brushstrokes, warm gallery lighting, and a painterly, timeless quality — as if it belongs on a gallery wall.",
  anime:
    "Turn this dog photo into a vibrant Japanese anime-style illustration. Keep the dog's real markings, coat colour, and breed features recognisable, but render with bold clean linework, expressive large eyes, and classic anime shading and colour style. Clean, dynamic background.",
  "pop-art":
    "Turn this dog photo into a bold pop art illustration in the style of Andy Warhol / Roy Lichtenstein. Keep the dog's real markings, coat colour, and breed features recognisable, but render with bold flat colours, high contrast, halftone dot shading, and graphic outlines. Vibrant, punchy colour palette.",
};

router.post("/dog-cartoon", async (req: Request, res: Response) => {
  const { base64Image, mimeType = "image/jpeg", style = "default" } = req.body;
  if (!base64Image) { res.status(400).json({ error: "base64Image is required" }); return; }

  const promptText = CARTOON_STYLE_PROMPTS[style];
  if (!promptText) {
    res.status(400).json({ error: `Unknown style: ${style}` });
    return;
  }

  try {
    const picture = await drawPicture(getAI(), {
      shape: await nearestShape(base64Image),
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: base64Image } },
            { text: `${promptText} Do not add any text, watermark, or logo to the image.` },
          ],
        },
      ],
    });

    res.json({
      imageBase64: picture.base64Image,
      mimeType: picture.mimeType,
    });
  } catch (e: any) {
    req.log.error({ err: e }, "Dog cartoon generation failed");
    res.status(500).json({ error: "Cartoon generation failed", details: e?.message });
  }
});

// Fun default movie titles for the "You + Your Dog" poster feature — picked
// randomly server-side so the client always has something to show before
// the user edits it themselves.
const MOVIE_POSTER_TITLES = [
  "PAWS & ORDER",
  "BEST IN SHOW, BEST IN LIFE",
  "THE GOOD BOY CHRONICLES",
  "A TAIL OF TWO BEST FRIENDS",
  "UNLEASHED",
  "FETCH: THE MOVIE",
];

router.post("/movie-poster", async (req: Request, res: Response) => {
  const {
    ownerSelfieBase64,
    ownerMimeType = "image/jpeg",
    dogPhotoBase64,
    dogMimeType = "image/jpeg",
    ownerName,
    dogName,
    festive,
  } = req.body;

  if (!ownerSelfieBase64) { res.status(400).json({ error: "ownerSelfieBase64 is required" }); return; }
  if (!dogPhotoBase64) { res.status(400).json({ error: "dogPhotoBase64 is required" }); return; }

  const basePromptText =
    "Create a heartwarming 3D animated movie poster featuring the exact person from the first photo and the exact dog from the second photo standing side-by-side as best friends. Keep the person's exact facial features, hair, and smile/glasses, and keep the dog's exact fur colors, markings, breed traits, and ear shape. Warm golden sunlight, expressive eyes, vibrant Pixar-inspired 3D animation style, vertical 3:4 portrait framing with clean open space at the top and bottom for poster titles. Do not render any text inside the image.";

  const promptText = festive
    ? basePromptText.replace(
        "Warm golden sunlight,",
        "Set in a cozy living room with twinkling fairy lights, soft blankets, and a warm lamp glowing by the window. Warm golden lamplight,",
      )
    : basePromptText;

  try {
    const picture = await drawPicture(getAI(), {
      shape: "3:4",
      contents: [
        {
          role: "user",
          parts: [
            { text: promptText },
            { inlineData: { mimeType: ownerMimeType, data: ownerSelfieBase64 } },
            { inlineData: { mimeType: dogMimeType, data: dogPhotoBase64 } },
          ],
        },
      ],
    });

    const name = typeof dogName === "string" && dogName.trim() ? dogName.trim() : null;
    const defaultTitle = name
      ? `${name}'S BIG ADVENTURE`
      : MOVIE_POSTER_TITLES[Math.floor(Math.random() * MOVIE_POSTER_TITLES.length)];

    const billing = `STARRING ${(typeof ownerName === "string" && ownerName.trim()) ? ownerName.trim().toUpperCase() : "ME"} & ${name ? name.toUpperCase() : "MY DOG"} • A WHAT'S UP DOG! ORIGINAL`;

    res.json({
      imageBase64: picture.base64Image,
      mimeType: picture.mimeType,
      defaultTitle,
      billing,
    });
  } catch (e: any) {
    req.log.error({ err: e }, "Movie poster generation failed");
    res.status(500).json({ error: "Movie poster generation failed", details: e?.message });
  }
});

export default router;
