// Buying packs, and making sure every paid pack arrives.
//
// A purchase does not always finish while the Store screen is waiting. With "Ask to Buy" a parent
// can approve it hours later, and the app can be closed in between. So RevenueCat's list of
// purchases is the record of what was paid for, and a small ledger on the phone records which of
// them have been added to the player's packs.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';
import { changeCredits } from './credits';

const REVENUECAT_IOS_KEY = 'appl_uXlJeiiSsMbfvSPyanijeXzukjl';
const KEY = '@quickgamer_purchases';
const DAY = 24 * 60 * 60 * 1000;

// ── In-app purchases (6 in total). `id` is the package name in RevenueCat. ──
export type Product = { id: string; label: string; price: string; badge?: string; games?: number; shields?: number; rockets?: number };

export const GAME_PACKS: Product[] = [
  { id: 'game_1', label: '1 Game', games: 1, price: '49p' },
  { id: 'game_3', label: '3 Games', games: 3, price: '99p', badge: 'POPULAR' },
  { id: 'game_8', label: '8 Games', games: 8, price: '£1.99', badge: 'VALUE' },
  { id: 'game_20', label: '20 Games', games: 20, price: '£3.99', badge: 'BEST VALUE' },
];
export const POWER_PACKS: Product[] = [
  { id: 'power_mini', label: 'Mini Power Pack', shields: 2, rockets: 2, price: '99p' },
  { id: 'power_full', label: 'Power Pack', shields: 10, rockets: 10, price: '£4.99', badge: 'BEST VALUE' },
];
const findPack = (id: string) => [...GAME_PACKS, ...POWER_PACKS].find((p) => p.id === id);

type Ledger = {
  since: number; // purchases made before this ledger existed were dealt with already
  packs: Record<string, string>; // App Store product id -> pack id, noted before each purchase
  done: string[]; // purchases already added
  added: Record<string, number>; // how many times each product has been added
  early: Record<string, number>; // added before RevenueCat listed it, so don't add it twice
};

// One change at a time, so a late approval and a fresh purchase can't add the same pack twice.
let queue: Promise<unknown> = Promise.resolve();

function withLedger<T>(work: (l: Ledger) => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const raw = await AsyncStorage.getItem(KEY);
    const l: Ledger = raw ? JSON.parse(raw) : { since: Date.now(), packs: {}, done: [], added: {}, early: {} };
    const result = await work(l);
    await AsyncStorage.setItem(KEY, JSON.stringify(l));
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

async function give(pack: Product) {
  await changeCredits((c) => ({
    gamesRemaining: c.gamesRemaining + (pack.games || 0),
    shields: c.shields + (pack.shields || 0),
    rockets: c.rockets + (pack.rockets || 0),
  }));
}

/** Adds every paid-for pack that hasn't been added yet, and returns them. */
function addMissing(info: CustomerInfo): Promise<Product[]> {
  return withLedger(async (l) => {
    const added: Product[] = [];
    for (const t of info.nonSubscriptionTransactions) {
      const product = t.productIdentifier;
      const pack = findPack(l.packs[product]);
      if (!pack || l.done.includes(t.transactionIdentifier) || Date.parse(t.purchaseDate) < l.since - DAY) continue;
      l.done.push(t.transactionIdentifier);
      if (l.early[product] > 0) {
        l.early[product] -= 1;
        continue;
      }
      await give(pack);
      l.added[product] = (l.added[product] || 0) + 1;
      added.push(pack);
    }
    return added;
  });
}

type Listener = (packs: Product[]) => void;
const listeners = new Set<Listener>();

/** Hear about packs that arrive on their own, for example after a parent approves. */
export function onPacksArrived(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function collect(info: CustomerInfo) {
  try {
    const packs = await addMissing(info);
    if (packs.length) listeners.forEach((l) => l(packs));
  } catch (e) {
    console.log('Could not add a purchase', e);
  }
}

let configured = false;
let buying = false;

export function configurePurchases() {
  if (configured) return;
  Purchases.configure({ apiKey: REVENUECAT_IOS_KEY });
  configured = true;
  // While buy() is running it adds the pack itself.
  Purchases.addCustomerInfoUpdateListener((info) => {
    if (!buying) collect(info);
  });
}

/**
 * Run when the app opens or comes back to the front. Only connects to RevenueCat
 * if a purchase has ever been started on this phone.
 */
export async function checkForPurchases() {
  try {
    const started = await withLedger(async (l) => Object.keys(l.packs).length > 0);
    if (!started || buying) return;
    configurePurchases();
    await collect(await Purchases.getCustomerInfo());
  } catch (e) {
    console.log('Could not check for purchases', e);
  }
}

export type BuyResult = 'added' | 'waiting' | 'cancelled' | 'failed';

export async function buyPack(pack: Product, pkg: PurchasesPackage): Promise<BuyResult> {
  const product = pkg.product.identifier;
  buying = true;
  try {
    const before = await withLedger(async (l) => {
      l.packs[product] = pack.id;
      return l.added[product] || 0;
    });
    let info: CustomerInfo;
    try {
      ({ customerInfo: info } = await Purchases.purchasePackage(pkg));
    } catch (e) {
      const err = e as { userCancelled?: boolean; code?: string };
      if (err.userCancelled) return 'cancelled';
      if (err.code === Purchases.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return 'waiting';
      console.log('Purchase failed', e);
      return 'failed';
    }
    const others = (await addMissing(info)).filter((p) => p.id !== pack.id);
    if (others.length) listeners.forEach((l) => l(others));
    await withLedger(async (l) => {
      // Paid, but not in the list yet: add it now and remember that we did.
      if ((l.added[product] || 0) > before) return;
      await give(pack);
      l.added[product] = before + 1;
      l.early[product] = (l.early[product] || 0) + 1;
    });
    return 'added';
  } finally {
    buying = false;
  }
}
