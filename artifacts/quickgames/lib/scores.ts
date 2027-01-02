// The Hall of Fame, saved on the phone.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@quickgamer_halloffame';
const KEEP = 20;

export type Entry = { initials: string; score: number; gameName: string; date: string };

export async function loadScores(): Promise<Entry[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    console.log('Could not read scores', e);
    return [];
  }
}

export async function addScore(entry: Entry): Promise<Entry[]> {
  const next = [...(await loadScores()), entry].sort((a, b) => b.score - a.score).slice(0, KEEP);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
