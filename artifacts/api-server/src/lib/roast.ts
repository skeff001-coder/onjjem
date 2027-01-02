import sharp from "sharp";
import { GoogleGenAI } from "@google/genai";
import { plain } from "./script";

// Writes the four-line, back-and-forth roast for a 2-Dog Roast Battle.

export interface RoastDog {
  name: string;
  breed: string;
  persona: string;
  photo: Buffer;
}

/** Four lines, each short, 40 words at most, or null if the reply doesn't fit. */
export function cleanRoast(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const lines = raw.map((l) => plain(l, 70));
  const counts = lines.map((l) => l.split(/\s+/).filter(Boolean).length);
  if (counts.some((n) => n < 2 || n > 9)) return null;
  if (counts.reduce((a, b) => a + b, 0) > 40) return null;
  return lines;
}

const small = async (photo: Buffer) =>
  (await sharp(photo, { failOn: "none" }).rotate().resize(768, 768, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer()).toString("base64");

export async function writeRoast(a: RoastDog, b: RoastDog, describe: (persona: string) => string): Promise<string[]> {
  const apiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini AI integration not configured");
  const ai = new GoogleGenAI({ apiKey });
  const who = (d: RoastDog, label: string) =>
    `${label} is ${d.name || "a dog"}${d.breed ? `, a ${d.breed}` : ""}, speaking as ${describe(d.persona)}`;

  const parts = [
    { text: "Photo of Dog A:" },
    { inlineData: { mimeType: "image/jpeg", data: await small(a.photo) } },
    { text: "Photo of Dog B:" },
    { inlineData: { mimeType: "image/jpeg", data: await small(b.photo) } },
    {
      text: `Write a playful comedy roast battle between two dogs.
${who(a, "Dog A")}.
${who(b, "Dog B")}.

Exactly 4 lines: line 1 Dog A, line 2 Dog B, line 3 Dog A, line 4 Dog B. Each line is 3 to 8 words and the whole script is at most 40 words. Each dog mocks the other's looks, expression, pose or breed, using what is visible in the photos, stays in character, and replies to the line before. Line 4 lands the best punchline.

Keep it gentle and family-friendly. Joke only about the dogs: never mention or describe any person who appears in a photo. No swearing, slurs, real people, brands, or anything about weight-shaming people, health or death. No emoji, and do not mention being an AI.

Return ONLY valid JSON: {"lines": ["...", "...", "...", "..."]}`,
    },
  ];

  let problem: unknown = new Error("The roast didn't come out right");
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: [{ role: "user", parts }],
        config: { maxOutputTokens: 512, responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } },
      });
      const text = (response.text ?? "").replace(/```(json)?/g, "").trim();
      const lines = cleanRoast(JSON.parse(text)?.lines);
      if (lines) return lines;
    } catch (e) {
      problem = e;
    }
  }
  throw problem;
}
