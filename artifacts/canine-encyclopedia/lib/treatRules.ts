// Dog Treats: the rules only, with no storage or UI, so they can be tested.
// Everyone gets 2 talking dog videos and 2 roast battles free every 24 hours.
// After that, each one costs 1 treat.

export type TreatKind = "video" | "roast";

export const DAILY_FREE = 2;
export const SHARE_REWARD = 2;
export const BUNDLE_BONUS = 10;
export const DAY_MS = 24 * 60 * 60 * 1000;

export const TREAT_PACKS = [
  { id: "dog_treats_10", treats: 10, label: "🦴 10 Dog Treats" },
  { id: "dog_treats_35", treats: 35, label: "🥩 35 Dog Treats · Best value" },
] as const;

export interface TreatState {
  treats: number;
  videoUsed: number;
  roastUsed: number;
  /** When today's free ones were first used. 0 means none used yet. */
  windowStart: number;
  lastShareAt: number;
  bonusGiven: boolean;
  /** Treat pack purchases already added to the jar. */
  credited: string[];
}

export interface PackPurchase {
  transactionIdentifier: string;
  productIdentifier: string;
  purchaseDate: string;
}

export const EMPTY: TreatState = { treats: 0, videoUsed: 0, roastUsed: 0, windowStart: 0, lastShareAt: 0, bonusGiven: false, credited: [] };

/** Start a fresh day once 24 hours have passed (or if the clock was moved back). */
export function refresh(s: TreatState, now: number): TreatState {
  if (!s.windowStart) return s;
  const age = now - s.windowStart;
  if (age >= 0 && age < DAY_MS) return s;
  return { ...s, videoUsed: 0, roastUsed: 0, windowStart: 0 };
}

export const freeLeft = (s: TreatState, kind: TreatKind, now: number) =>
  Math.max(0, DAILY_FREE - refresh(s, now)[kind === "video" ? "videoUsed" : "roastUsed"]);

export const canMake = (s: TreatState, kind: TreatKind, now: number) => freeLeft(s, kind, now) > 0 || s.treats > 0;

/** Pay for one: a free one first, otherwise a treat. */
export function spend(s: TreatState, kind: TreatKind, now: number): TreatState {
  const t = refresh(s, now);
  if (freeLeft(t, kind, now) > 0) {
    const field = kind === "video" ? "videoUsed" : "roastUsed";
    return { ...t, [field]: t[field] + 1, windowStart: t.windowStart || now };
  }
  return { ...t, treats: Math.max(0, t.treats - 1) };
}

export const msUntilReset = (s: TreatState, now: number) => {
  const t = refresh(s, now);
  return t.windowStart ? t.windowStart + DAY_MS - now : 0;
};

export const msUntilShare = (s: TreatState, now: number) => {
  const age = now - s.lastShareAt;
  return s.lastShareAt && age >= 0 && age < DAY_MS ? DAY_MS - age : 0;
};

export const claimShare = (s: TreatState, now: number): TreatState =>
  msUntilShare(s, now) ? s : { ...s, treats: s.treats + SHARE_REWARD, lastShareAt: now };

export const claimBundleBonus = (s: TreatState): TreatState =>
  s.bonusGiven ? s : { ...s, treats: s.treats + BUNDLE_BONUS, bonusGiven: true };

/**
 * Add any paid packs not yet in the jar. Each purchase counts once, so this is
 * safe to run again after a crash or a parent's late approval. Only the last
 * week counts, so restoring old purchases can't refill the jar.
 */
export function creditPacks(s: TreatState, purchases: PackPurchase[], now: number): TreatState {
  let { treats, credited } = s;
  for (const p of purchases) {
    const pack = TREAT_PACKS.find((x) => x.id === p.productIdentifier);
    if (!pack || credited.includes(p.transactionIdentifier)) continue;
    if (now - Date.parse(p.purchaseDate) > 7 * DAY_MS) continue;
    treats += pack.treats;
    credited = [...credited, p.transactionIdentifier];
  }
  return { ...s, treats, credited };
}

/** HH:MM, rounded up so it never shows 00:00 while still waiting. */
export function hhmm(ms: number): string {
  const mins = Math.max(0, Math.ceil(ms / 60000));
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}
