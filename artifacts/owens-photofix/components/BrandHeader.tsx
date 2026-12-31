// The bar across the top: the same logo as onjjem.com. It stays put, so nothing slides under the clock.
import React from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { INK, LINE, PAPER } from "@/constants/theme";

export function BrandHeader({ line, back }: { line?: boolean; back?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[b.bar, { paddingTop: insets.top + 2 }, line && b.line]}>
      <Image source={require("@/assets/images/wordmark.png")} style={b.logo} accessibilityLabel="ONJJEM Personalised Gifts" accessible />
      {back && (
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [b.back, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="chevron-back" size={26} color={INK} />
        </Pressable>
      )}
    </View>
  );
}

const b = StyleSheet.create({
  bar: { backgroundColor: PAPER, alignItems: "center", paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: PAPER },
  line: { borderBottomColor: LINE },
  logo: { width: 146, height: 46 },
  back: { position: "absolute", left: 10, bottom: 10, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
