// The ONJJEM header, the same logo and line as the top of onjjem.com.
import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { MUTED } from "@/constants/theme";

export function BrandHeader() {
  return (
    <View style={st.wrap}>
      <Image source={require("@/assets/images/onjjem-logo.png")} style={st.logo} accessibilityLabel="ONJJEM Personalised Gifts" accessible />
      <Text style={st.tagline}>Capture the moment. Treasure the gift.</Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { alignItems: "center", paddingTop: 2, paddingBottom: 2, gap: 9 },
  logo: { width: 156, height: 76, borderRadius: 16 },
  tagline: { fontFamily: "Inter_400Regular", fontSize: 14.5, color: MUTED, textAlign: "center" },
});
