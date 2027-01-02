import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Shared look for the Roast Battle and demo screens, matching Home.
export const PALETTE = {
  cream: "#F7F1E5",
  paper: "#FFF9ED",
  espresso: "#3B2818",
  gold: "#F5C242",
  goldDeep: "#D99B26",
  soft: "#7A6350",
};

export const hardShadow = (offset = 4, color = PALETTE.espresso) => ({
  shadowColor: color,
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: offset, height: offset },
});

export function BigButton({
  label,
  sub,
  onPress,
  busy = false,
  disabled = false,
  kind = "dark",
}: {
  label: string;
  /** Smaller second line. */
  sub?: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  kind?: "dark" | "gold" | "light";
}) {
  const dark = kind === "dark";
  const ink = dark ? PALETTE.gold : PALETTE.espresso;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy}
      activeOpacity={0.85}
      accessibilityRole="button"
      style={[
        styles.button,
        { backgroundColor: dark ? PALETTE.espresso : kind === "gold" ? PALETTE.gold : PALETTE.paper, opacity: disabled ? 0.45 : 1 },
        hardShadow(4, dark ? PALETTE.goldDeep : PALETTE.espresso),
      ]}
    >
      {busy ? <ActivityIndicator color={ink} size="small" /> : null}
      <View style={{ flexShrink: 1 }}>
        <Text style={[styles.buttonText, { color: ink }]} maxFontSizeMultiplier={1.15}>{label}</Text>
        {sub ? <Text style={[styles.buttonSub, { color: ink }]} maxFontSizeMultiplier={1.15}>{sub}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

/** Title bar that sits below the clock, with a back button. */
export function TopBar({ title }: { title: string }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8 }]}>
      <StatusBar style="dark" />
      <TouchableOpacity onPress={() => router.back()} style={styles.back} accessibilityLabel="Back" hitSlop={8}>
        <Ionicons name="chevron-back" size={22} color={PALETTE.espresso} />
      </TouchableOpacity>
      <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row", gap: 8, minHeight: 54, alignItems: "center", justifyContent: "center",
    borderRadius: 18, borderWidth: 2.5, borderColor: PALETTE.espresso, paddingVertical: 13, paddingHorizontal: 12,
  },
  buttonSub: { fontSize: 12, fontFamily: "Inter_500Medium", textAlign: "center", marginTop: 1 },
  buttonText: { fontSize: 16, fontFamily: "Inter_700Bold", textAlign: "center" },
  bar: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: PALETTE.cream },
  back: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: PALETTE.espresso,
    backgroundColor: PALETTE.paper, alignItems: "center", justifyContent: "center",
  },
  title: { flex: 1, fontSize: 22, fontFamily: "Inter_700Bold", color: PALETTE.espresso, letterSpacing: -0.5 },
});
