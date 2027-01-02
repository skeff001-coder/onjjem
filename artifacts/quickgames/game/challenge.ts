// Game codes: everything about a game (picks, obstacle layout and score to beat) packed
// into twelve letters and numbers, like QG-7K2M-9XQ4-B3TD.
//
// The code works on its own, with no internet and no server. It never holds the game's
// typed name, so nothing a child writes is passed on through the app.
import { ENEMIES, GOALS, HEROES_LIST, RIDES, WORLDS, type Design } from './catalog';
import { SEED_MAX } from './rng';

export type Challenge = { design: Omit<Design, 'name'>; seed: number; score: number };

/** No I, L, O or U, so letters and numbers are never mixed up. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const VERSION = 2; // 2: the score to beat is a 30-second score
export const SCORE_MAX = (1 << 20) - 1;

export const APP_STORE_URL = 'https://apps.apple.com/app/id6807554956';

// fields and their sizes in bits: 60 altogether = 12 characters
const FIELDS = [2, 3, 3, 3, 3, 3, 16, 20] as const;

const checksum = (bits: number[]) => {
  let h = 0x5d;
  bits.forEach((b) => { h = ((h << 1) | (h >> 6)) & 0x7f; h ^= b ? 0x2b : 0x11; h = (h * 5 + 3) & 0x7f; });
  return h;
};
const toBits = (v: number, n: number) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (n - 1 - i)) % 2);
const fromBits = (b: number[]) => b.reduce((s, x) => s * 2 + x, 0);

/** Shuffles the middle of the code so that similar games still get very different codes. */
const scramble = (bits: number[], key: number) => {
  let s = key * 2654435 + 97;
  return bits.map((b) => { s = (s * 1103515 + 12345) % 2147483647; return b ^ ((s >> 7) & 1); });
};

export function encodeChallenge(c: Challenge): string {
  const d = c.design;
  const values = [
    VERSION,
    WORLDS.indexOf(d.world), RIDES.indexOf(d.ride), HEROES_LIST.indexOf(d.hero), ENEMIES.indexOf(d.enemy), GOALS.indexOf(d.goal),
    Math.min(SEED_MAX, Math.max(0, Math.round(c.seed))),
    Math.min(SCORE_MAX, Math.max(0, Math.round(c.score))),
  ];
  const body = values.flatMap((v, i) => toBits(Math.max(0, v), FIELDS[i]));
  const sum = checksum(body);
  const bits = [...scramble(body, sum), ...toBits(sum, 7)];
  let out = '';
  for (let i = 0; i < 60; i += 5) out += ALPHABET[fromBits(bits.slice(i, i + 5))];
  // A code never starts with Q, so a typed "QG" can only ever be the prefix. U is otherwise unused.
  if (out[0] === 'Q') out = `U${out.slice(1)}`;
  return `QG-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8)}`;
}

/** Forgives the usual mix-ups when a code is copied by hand. */
const tidy = (s: string) => s.replace(/O/g, '0').replace(/[IL]/g, '1');

/** Finds the code inside whatever was typed or pasted, even a whole message. */
export function findCode(text: string): string | null {
  const t = text.toUpperCase();
  const m =
    t.match(/QG[\s\-–—.]*([0-9A-Z]{4})[\s\-–—.]*([0-9A-Z]{4})[\s\-–—.]*([0-9A-Z]{4})(?![0-9A-Z])/) ||
    t.match(/(?:^|[^0-9A-Z])([0-9A-Z]{4})[-–—]([0-9A-Z]{4})[-–—]([0-9A-Z]{4})(?![0-9A-Z])/) ||
    t.trim().match(/^([0-9A-Z]{4})([0-9A-Z]{4})([0-9A-Z]{4})$/);
  return m ? tidy(m[1] + m[2] + m[3]) : null;
}

export function decodeChallenge(text: string): Challenge | null {
  const found = findCode(text);
  if (!found) return null;
  const raw = found[0] === 'U' ? `Q${found.slice(1)}` : found;
  const bits: number[] = [];
  for (const ch of raw) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    bits.push(...toBits(v, 5));
  }
  const sum = fromBits(bits.slice(53));
  const body = scramble(bits.slice(0, 53), sum);
  if (checksum(body) !== sum) return null;
  const v: number[] = [];
  let at = 0;
  for (const n of FIELDS) { v.push(fromBits(body.slice(at, at + n))); at += n; }
  const [version, w, r, h, e, g, seed, score] = v;
  if (version !== VERSION || g >= GOALS.length || seed < 1) return null;
  return { design: { world: WORLDS[w], ride: RIDES[r], hero: HEROES_LIST[h], enemy: ENEMIES[e], goal: GOALS[g] }, seed, score };
}

/** Puts the dashes in while someone types a code. */
export function formatTyping(text: string): string {
  const all = text.toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (all === 'Q') return 'Q';
  if (all === 'QG') return 'QG-';
  const parts = all.replace(/^(QG)+/, '').slice(0, 12).match(/.{1,4}/g) || [];
  return parts.length ? `QG-${parts.join('-')}` : '';
}
