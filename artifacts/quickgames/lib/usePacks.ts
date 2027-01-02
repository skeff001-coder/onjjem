// Prices and buying, shared by the Store and the offer at the end of a game.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';
import { buzz } from './haptics';
import { buyPack, configurePurchases, type Product } from './purchases';

export function usePacks(onAdded: () => void) {
  const [packages, setPackages] = useState<Record<string, PurchasesPackage>>({});
  const [buying, setBuying] = useState<string | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    const map: Record<string, PurchasesPackage> = {};
    try {
      configurePurchases();
      const offerings = await Purchases.getOfferings();
      offerings.current?.availablePackages.forEach((p) => { map[p.identifier] = p; });
      setPackages(map);
    } catch (e) {
      console.log('Could not load the store', e);
    }
    return map;
  }, []);

  useEffect(() => { load(); }, [load]);

  /** The real price from the App Store, or the built-in one until it loads. */
  const priceOf = (p: Product) => packages[p.id]?.product?.priceString || p.price;

  const buy = async (p: Product) => {
    if (busy.current) return;
    busy.current = true;
    setBuying(p.id);
    try {
      const pkg = packages[p.id] || (await load())[p.id];
      if (!pkg) {
        Alert.alert('Store not ready', 'We could not reach the App Store. Please check your internet connection and try again.');
        return;
      }
      const result = await buyPack(p, pkg);
      if (result === 'added') {
        onAdded();
        buzz.win();
        Alert.alert('Success!', `${p.label} added!`);
      } else if (result === 'waiting') {
        Alert.alert('Waiting for approval', `Your ${p.label} will be added when the purchase is approved.`);
      } else if (result === 'failed') {
        Alert.alert('Purchase not completed', 'If you were charged, your pack will be added the next time you open the app.');
      }
    } finally {
      busy.current = false;
      setBuying(null);
    }
  };

  return { priceOf, buy, buying };
}
