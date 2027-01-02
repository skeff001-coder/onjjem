/** Plain caption-safe text: the caption font has no emoji, and < > would be read as voice tags. */
export const plain = (x: unknown, max: number): string =>
  typeof x === "string"
    ? x
        .replace(/[^\p{Script=Latin}\p{M}\p{N}\p{P}£$€%+=\s]/gu, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
        .trim()
    : "";

/** Up to 8 caption lines and 45 words, or null if there is nothing usable. */
export function cleanScript(raw: unknown): string[] | null {
  const lines = (Array.isArray(raw) ? raw : []).slice(0, 8).map((l) => plain(l, 90)).filter(Boolean);
  const words = lines.join(" ").split(/\s+/).filter(Boolean).length;
  return lines.length && words <= 45 ? lines : null;
}
