import React, { useState } from "react";
import { Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";

import { BrandHeader } from "@/components/BrandHeader";
import { Pic } from "@/components/Pic";
import { Pill } from "@/components/Pill";
import { ACCENT, F, GROW, GROW_HEAD, GROW_NAME, INK, LINE, MUTED, PAPER, SOFT, WHITE } from "@/constants/theme";
import { IS_US, MUG_URL } from "@/lib/region";

const PAD = 20;
const GAP = 14;
const W = IS_US ? "https://onjjem.com/us/" : "https://onjjem.com/";

// Each of these opens a gift with the cartoon button on it, where the preview is free.
const GIFTS = IS_US
  ? [
      { name: "Mug", from: "From $19.99", url: MUG_URL, img: "toon-mug.jpg" },
      { name: "Canvas", from: "From $64.99", url: W + "canvas", img: "toon-canvas.jpg" },
      { name: "Blanket", from: "From $49.99", url: W + "blanket", img: "blanket.jpg" },
      { name: "T-shirt", from: "From $24.99", url: W + "tshirts", img: "us-tees.jpg" },
    ]
  : [
      { name: "Mug", from: "From £12.99", url: MUG_URL, img: "toon-mug.jpg" },
      { name: "Canvas", from: "From £19.99", url: W + "canvas", img: "toon-canvas.jpg" },
      { name: "Cushion", from: "From £23.49", url: W + "cushions", img: "toon-cushion.jpg" },
      { name: "Sweatshirt", from: "From £23.99", url: W + "photo-sweatshirt", img: "apparel.jpg" },
    ];

const STEPS = [
  "Add a photo to any gift",
  "See it as a cartoon, free",
  IS_US ? "Love it? It's free on your gift" : "Love it? Add it for £1.99",
];

const open = (u: string) => WebBrowser.openBrowserAsync(u, { controlsColor: ACCENT });

export default function CartoonScreen() {
  const insets = useSafeAreaInsets();
  const { width: w } = useWindowDimensions();
  const [moved, setMoved] = useState(false);
  const inner = w - PAD * 2;
  const tile = Math.floor((inner - GAP) / 2);

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" />
      <BrandHeader line={moved} back />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: 6, paddingBottom: insets.bottom + 40 }}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const m = e.nativeEvent.contentOffset.y > 6;
          if (m !== moved) setMoved(m);
        }}
      >
        <View style={[s.pic, { height: Math.round(inner * 1.16) }]}>
          <Pic file="cartoon-family.jpg" style={s.fill} label="A family and their dog drawn as cartoon characters" />
          <View style={s.polaroid}>
            <Pic file="cartoon-photo.jpg" style={{ width: 104, height: 78, backgroundColor: SOFT }} label="The real photo of the same family" />
            <Text maxFontSizeMultiplier={1} style={s.polaroidText}>The real photo</Text>
          </View>
        </View>

        <Text maxFontSizeMultiplier={GROW_HEAD} style={s.h1} accessibilityRole="header">{"Turn any photo\ninto a cartoon"}</Text>
        <Text maxFontSizeMultiplier={GROW} style={s.lead}>The people you love and the pets you adore, drawn as characters in their own animated film.</Text>

        <View style={s.steps}>
          {STEPS.map((t, i) => (
            <View key={t} style={[s.step, i > 0 && s.stepLine]}>
              <Text maxFontSizeMultiplier={GROW} style={s.num}>{i + 1}</Text>
              <Text maxFontSizeMultiplier={GROW} style={s.stepText}>{t}</Text>
            </View>
          ))}
        </View>

        <Text maxFontSizeMultiplier={GROW_HEAD} style={s.h2} accessibilityRole="header">Put your cartoon on</Text>
        <View style={s.grid}>
          {GIFTS.map((g) => (
            <Pressable key={g.name} onPress={() => open(g.url)} accessibilityRole="button" accessibilityLabel={`${g.name}, ${g.from}`} style={({ pressed }) => [{ width: tile }, pressed && { opacity: 0.8 }]}>
              <Pic file={g.img} style={{ width: tile, height: tile, borderRadius: 20, backgroundColor: SOFT }} />
              <Text maxFontSizeMultiplier={GROW_NAME} style={s.tileName}>{g.name}</Text>
              <Text maxFontSizeMultiplier={GROW_NAME} style={s.tileFrom}>{g.from}</Text>
            </Pressable>
          ))}
        </View>

        <View style={{ marginTop: 30 }}>
          <Pill text="Start with a mug" onPress={() => open(MUG_URL)} />
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },
  // Width and height are spelled out: without them a picture stored in the app shows at its full, zoomed-in size.
  fill: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  pic: { borderRadius: 24, overflow: "hidden", backgroundColor: "#F6E3A4" },
  polaroid: { position: "absolute", right: 14, top: 14, backgroundColor: WHITE, padding: 6, paddingBottom: 5, transform: [{ rotate: "4deg" }], shadowColor: "#3C1E0C", shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  polaroidText: { fontSize: 11.5, lineHeight: 16, marginTop: 4, color: INK, fontFamily: F.medium, textAlign: "center" },
  h1: { fontSize: 33, lineHeight: 39, letterSpacing: -0.4, color: INK, fontFamily: F.head, textAlign: "center", marginTop: 24 },
  lead: { fontSize: 17, lineHeight: 25, color: MUTED, fontFamily: F.text, textAlign: "center", marginTop: 10 },
  steps: { marginTop: 22, backgroundColor: WHITE, borderRadius: 22, borderWidth: 1, borderColor: LINE, paddingHorizontal: 18 },
  step: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  stepLine: { borderTopWidth: 1, borderTopColor: LINE },
  num: { width: 24, fontSize: 27, lineHeight: 32, color: ACCENT, fontFamily: F.head, textAlign: "center" },
  stepText: { flex: 1, fontSize: 16.5, lineHeight: 23, color: INK, fontFamily: F.text },
  h2: { fontSize: 29, lineHeight: 35, letterSpacing: -0.3, color: INK, fontFamily: F.head, marginTop: 36 },
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 22, marginTop: 16 },
  tileName: { fontSize: 16.5, lineHeight: 22, color: INK, fontFamily: F.semi, marginTop: 10, paddingHorizontal: 2 },
  tileFrom: { fontSize: 14.5, lineHeight: 20, color: MUTED, fontFamily: F.text, marginTop: 1, paddingHorizontal: 2 },
});
