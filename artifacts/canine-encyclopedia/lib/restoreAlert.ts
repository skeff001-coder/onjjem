import { Alert } from "react-native";

/** Restore purchases and always say what happened. Returns true if something was restored. */
export async function restoreWithAlert(
  restore: () => Promise<{ entitlements: { active: Record<string, unknown> } }>,
): Promise<boolean> {
  try {
    const info = await restore();
    const found = Object.keys(info?.entitlements?.active ?? {}).length > 0;
    Alert.alert(
      found ? "Purchases restored" : "No previous purchases found",
      found
        ? "Everything you've bought is unlocked again."
        : "We couldn't find any purchases on this Apple account. Check you're signed in with the one you used to buy.",
    );
    return found;
  } catch (e: any) {
    if (!e?.userCancelled) Alert.alert("Couldn't restore", "Please check your connection and try again.");
    return false;
  }
}
