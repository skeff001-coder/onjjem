// What the player owns: games, shields, rockets and continues. Saved on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@quickgamer_credits';

export type Credits = { gamesRemaining: number; shields: number; rockets: number; continueTokens: number };

/** Everyone starts with one free game, three shields and one continue. */
export const STARTER: Credits = { gamesRemaining: 1, shields: 3, rockets: 0, continueTokens: 1 };

const whole = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : fallback);

export async function loadCredits(): Promise<Credits> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return {
        gamesRemaining: whole(d.gamesRemaining, 0),
        shields: whole(d.shields, 0),
        rockets: whole(d.rockets, 0),
        continueTokens: whole(d.continueTokens, 0),
      };
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(STARTER));
  } catch (e) {
    console.log('Could not read credits', e);
  }
  return { ...STARTER };
}

// Changes run one after another, so a purchase and a used shield can never overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

export function changeCredits(change: (c: Credits) => Partial<Credits>): Promise<Credits> {
  const run = queue.then(async () => {
    const now = await loadCredits();
    const next = { ...now, ...change(now) };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });
  queue = run.catch(() => {});
  return run;
}
