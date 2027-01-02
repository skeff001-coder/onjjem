/** Small seeded random generator. The same seed always gives the same numbers. */
export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeds fit in 16 bits so they can travel inside a game code. */
export const SEED_MAX = 0xffff;
export const newSeed = () => 1 + Math.floor(Math.random() * SEED_MAX);
