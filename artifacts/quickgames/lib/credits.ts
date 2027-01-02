// What the player owns, saved on the phone: bought games, the free daily game, shields, rockets and continues.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@quickgamer_credits';
export const FREE_WAIT = 24 * 60 * 60 * 1000;

export type Credits = {
  /** Bought games. These play in Endless Mode. */
  gamesRemaining: number;
  /** The free 30-second Blitz game. Never more than one. */
  freeGames: number;
  /** When the next free game arrives. 0 while there is still a game to play. */
  freeAt: number;
  shields: number;
  rockets: number;
  continueTokens: number;
};

/** Everyone starts with one free game, three shields and one continue. */
export const STARTER: Credits = { gamesRemaining: 0, freeGames: 1, freeAt: 0, shields: 3, rockets: 0, continueTokens: 1 };

const whole = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : fallback);

/** With no games left, a free one arrives 24 hours later. */
function refill(c: Credits, now = Date.now()): Credits {
  if (c.gamesRemaining + c.freeGames > 0) return { ...c, freeAt: 0 };
  if (!c.freeAt) return { ...c, freeAt: now + FREE_WAIT };
  if (now >= c.freeAt) return { ...c, freeGames: 1, freeAt: 0 };
  return { ...c, freeAt: Math.min(c.freeAt, now + FREE_WAIT) };
}

async function read(): Promise<Credits> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return { ...STARTER };
  const d = JSON.parse(raw);
  return {
    gamesRemaining: whole(d.gamesRemaining, 0),
    freeGames: whole(d.freeGames, 1), // saved before free games existed: start with one
    freeAt: whole(d.freeAt, 0),
    shields: whole(d.shields, 0),
    rockets: whole(d.rockets, 0),
    continueTokens: whole(d.continueTokens, 0),
  };
}

// Changes run one after another, so a purchase and a used shield can never overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

export function changeCredits(change: (c: Credits) => Partial<Credits>): Promise<Credits> {
  const run = queue.then(async () => {
    const now = refill(await read());
    const next = refill({ ...now, ...change(now) });
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  queue = run.catch(() => {});
  return run;
}

export async function loadCredits(): Promise<Credits> {
  try {
    return await changeCredits(() => ({}));
  } catch (e) {
    console.log('Could not read credits', e);
    return { ...STARTER };
  }
}

/** Uses up one game, bought ones first. Returns which kind, or null if there are none. */
export async function spendGame(): Promise<'paid' | 'free' | null> {
  let used: 'paid' | 'free' | null = null;
  await changeCredits((c) => {
    if (c.gamesRemaining > 0) { used = 'paid'; return { gamesRemaining: c.gamesRemaining - 1 }; }
    if (c.freeGames > 0) { used = 'free'; return { freeGames: c.freeGames - 1 }; }
    return {};
  });
  return used;
}

/** "23:59" until the next free game. */
export function waitText(freeAt: number, now = Date.now()) {
  const mins = Math.max(1, Math.ceil((freeAt - now) / 60000));
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}
