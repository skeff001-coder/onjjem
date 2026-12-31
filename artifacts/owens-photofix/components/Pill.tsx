// The big round-ended button used across the app.
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { ACCENT, BUTTON, F, GROW, INK, WHITE } from "@/constants/theme";

type Props = {
  text: string;
  note?: string;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
  plain?: boolean;
};

export function Pill({ text, note, icon, onPress, plain }: Props) {
  const inner = (
    <>
      {icon && <Ionicons name={icon} size={21} color={plain ? ACCENT : WHITE} />}
      <View style={{ flexShrink: 1 }}>
        <Text maxFontSizeMultiplier={GROW} style={[p.text, plain && { color: INK }]}>{text}</Text>
        {!!note && <Text maxFontSizeMultiplier={GROW} style={[p.note, plain && { color: "#6B635B" }]}>{note}</Text>}
      </View>
    </>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [p.wrap, plain ? p.shadowSoft : p.shadow, pressed && { transform: [{ scale: 0.98 }], opacity: 0.94 }]}
    >
      {plain ? (
        <View style={[p.btn, p.plain]}>{inner}</View>
      ) : (
        <LinearGradient colors={BUTTON} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={p.btn}>{inner}</LinearGradient>
      )}
    </Pressable>
  );
}

const p = StyleSheet.create({
  wrap: { borderRadius: 32 },
  shadow: { shadowColor: "#8C2837", shadowOpacity: 0.26, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  shadowSoft: { shadowColor: "#5A4632", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  btn: { minHeight: 60, borderRadius: 32, paddingHorizontal: 24, paddingVertical: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  plain: { backgroundColor: WHITE, borderWidth: 1, borderColor: "#DCD3C6" },
  text: { color: WHITE, fontSize: 17.5, lineHeight: 23, fontFamily: F.semi, textAlign: "center" },
  note: { color: "#FFFFFF", fontSize: 13.5, lineHeight: 18, fontFamily: F.text, textAlign: "center" },
});
