import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import * as rules from "@/lib/treatRules";

export * from "@/lib/treatRules";

const KEY = "wud_treats";
const listeners = new Set<(s: rules.TreatState) => void>();
// Changes are queued so two quick ones can't overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

export async function loadTreats(): Promise<rules.TreatState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return rules.refresh({ ...rules.EMPTY, ...(raw ? JSON.parse(raw) : {}) }, Date.now());
  } catch {
    return rules.EMPTY;
  }
}

function change(update: (s: rules.TreatState) => rules.TreatState): Promise<rules.TreatState> {
  const job = queue.then(async () => {
    const next = update(await loadTreats());
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    listeners.forEach((l) => l(next));
    return next;
  });
  queue = job.catch(() => {});
  return job;
}

export const spendTreat = (kind: rules.TreatKind) => change((s) => rules.spend(s, kind, Date.now()));
export const creditPurchases = (purchases: rules.PackPurchase[]) => change((s) => rules.creditPacks(s, purchases, Date.now()));
export const claimShareReward = () => change((s) => rules.claimShare(s, Date.now()));
export const claimBonusTreats = () => change(rules.claimBundleBonus);

export function useTreats(): rules.TreatState {
  const [state, setState] = useState(rules.EMPTY);
  useEffect(() => {
    listeners.add(setState);
    loadTreats().then(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return state;
}
