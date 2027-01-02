import React, { useEffect, useState } from "react";
import { Alert, Modal, Platform, Share, StyleSheet, Text, View } from "react-native";
import Purchases, { type PurchasesStoreProduct } from "react-native-purchases";
import { BigButton, hardShadow, PALETTE } from "@/components/StickerUI";
import { claimShareReward, creditPurchases, hhmm, msUntilReset, msUntilShare, SHARE_REWARD, TREAT_PACKS, useTreats, type TreatKind } from "@/lib/treats";

const SHARE_LINK = "https://apps.apple.com/app/apple-store/id6771118261?pt=128902508&ct=treats&mt=8";

interface Open {
  /** Set when a dog is napping; left out when opened from the Treats badge. */
  napping?: { dogName: string; kind: TreatKind };
}

/** The Treat Jar / catnap card. Call show() and render `element` on the screen. */
export function useTreatJar() {
  const [open, setOpen] = useState<Open | null>(null);
  return {
    show: (napping?: Open["napping"]) => setOpen({ napping }),
    element: open ? <TreatJar napping={open.napping} onClose={() => setOpen(null)} /> : null,
  };
}

function TreatJar({ napping, onClose }: Open & { onClose: () => void }) {
  const state = useTreats();
  const [now, setNow] = useState(Date.now());
  const [products, setProducts] = useState<PurchasesStoreProduct[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  // Keep the countdowns right the moment the jar changes, not at the next tick.
  useEffect(() => setNow(Date.now()), [state]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    // Packs only appear once Apple returns them, so there is never a dead button.
    Purchases.getProducts(TREAT_PACKS.map((p) => p.id), Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION)
      .then(setProducts)
      .catch(() => {});
  }, []);

  const shareWait = msUntilShare(state, now);

  const share = async () => {
    if (busy || shareWait) return;
    setBusy("share");
    try {
      const result = await Share.share({
        message: `Make your dog talk with What's Up Dog! 🐶\n${SHARE_LINK}`,
      });
      if (result.action !== Share.dismissedAction) {
        await claimShareReward();
        Alert.alert("Treats delivered! 🦴", `+${SHARE_REWARD} Dog Treats in your jar.`);
      }
    } catch {
      Alert.alert("Couldn't share", "Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const buy = async (product: PurchasesStoreProduct, treats: number) => {
    if (busy) return;
    setBusy(product.identifier);
    try {
      const { customerInfo } = await Purchases.purchaseStoreProduct(product);
      const before = state.treats;
      const after = await creditPurchases(customerInfo.nonSubscriptionTransactions);
      if (after.treats > before) Alert.alert("Treats delivered! 🦴", `+${treats} Dog Treats in your jar.`);
      else Alert.alert("Thank you! 🦴", "Your Treats are on their way. They'll be in your jar next time you open the app.");
    } catch (e: any) {
      if (!e?.userCancelled) Alert.alert("Purchase failed", e?.message ?? "Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const things = napping?.kind === "roast" ? "roast battles" : "videos";

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.shade}>
        <View style={styles.card}>
          <Text style={styles.title} maxFontSizeMultiplier={1.2}>
            {napping ? `😴 ${napping.dogName || "Your dog"} is taking a catnap!` : "🦴 Your Treat Jar"}
          </Text>
          <Text style={styles.sub} maxFontSizeMultiplier={1.2}>
            {napping
              ? state.treats > 0
                ? `Wide awake again! You have ${state.treats} Treats. Close this and carry on.`
                : `Your next free ${things} unlock in ${hhmm(msUntilReset(state, now))} — or toss a 🦴 Treat to wake them up right now!`
              : `You have ${state.treats} Treats. You get 2 free videos and 2 free roast battles every day. After that, each one uses 1 Treat.`}
          </Text>
          <BigButton
            label={shareWait ? `Share reward back in ${hhmm(shareWait)}` : `📲 Share with a Friend (+${SHARE_REWARD} Treats)`}
            onPress={share}
            disabled={!!shareWait || !!busy}
            busy={busy === "share"}
            kind="gold"
          />
          {TREAT_PACKS.map((pack) => {
            const product = products.find((p) => p.identifier === pack.id);
            return product ? (
              <BigButton
                key={pack.id}
                label={`${pack.label} · ${product.priceString}`}
                onPress={() => buy(product, pack.treats)}
                disabled={!!busy}
                busy={busy === pack.id}
                kind="light"
              />
            ) : null;
          })}
          <Text style={styles.close} onPress={onClose} accessibilityRole="button">
            {napping && state.treats > 0 ? "Carry on" : "Maybe later"}
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: "rgba(46,32,19,0.6)", justifyContent: "center", padding: 22 },
  card: { backgroundColor: PALETTE.cream, borderRadius: 24, borderWidth: 2.5, borderColor: PALETTE.espresso, padding: 18, gap: 12, ...hardShadow(5) },
  title: { fontSize: 21, fontFamily: "Inter_700Bold", color: PALETTE.espresso, textAlign: "center" },
  sub: { fontSize: 15, lineHeight: 21, fontFamily: "Inter_500Medium", color: PALETTE.soft, textAlign: "center" },
  close: { fontSize: 15, fontFamily: "Inter_700Bold", color: PALETTE.soft, textAlign: "center", paddingVertical: 8 },
});
