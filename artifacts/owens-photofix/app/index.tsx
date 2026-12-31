import React, { useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";

import { BrandHeader } from "@/components/BrandHeader";
import { Pic } from "@/components/Pic";
import { Pill } from "@/components/Pill";
import { ACCENT, F, GREEN, GROW, GROW_HEAD, GROW_NAME, INK, LINE, MUTED, PAPER, SAND, SOFT, STAR, WHITE } from "@/constants/theme";
import { useHome } from "@/lib/home";
import { DELIVERY_URL, EMAIL, PRIVACY_URL } from "@/lib/region";

const PAD = 20;
const GAP = 14;

const FOLLOW = [
  { name: "Instagram", icon: "logo-instagram", url: "https://www.instagram.com/onjjemgifts" },
  { name: "TikTok", icon: "logo-tiktok", url: "https://www.tiktok.com/@onjjem123" },
  { name: "Pinterest", icon: "logo-pinterest", url: "https://uk.pinterest.com/onjjem" },
] as const;

const open = (u: string) => WebBrowser.openBrowserAsync(u, { controlsColor: ACCENT });

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { width: w, height: h } = useWindowDimensions();
  const home = useHome();
  const page = useRef<ScrollView>(null);
  const sheet = useRef(0);
  const gifts = useRef(0);
  const [moved, setMoved] = useState(false);

  const tile = Math.floor((w - PAD * 2 - GAP) / 2);
  const inner = w - PAD * 2;
  const heroH = Math.round(Math.min(w * 1.04, h * 0.53));
  const k = inner / 362;
  const starH = Math.round(inner * 1.6);
  // Sized to the phone, so the headline always sits on two full lines.
  const big = Math.min(34, Math.floor(inner / 12.1));
  const review = Math.min(300, w - 84);

  const toGifts = () => page.current?.scrollTo({ y: sheet.current + gifts.current + 14, animated: true });

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" />
      <BrandHeader line={moved} />

      <ScrollView
        ref={page}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const m = e.nativeEvent.contentOffset.y > 6;
          if (m !== moved) setMoved(m);
        }}
      >
        {home.notice && (
          <Pressable style={s.notice} disabled={!home.notice.url} onPress={() => home.notice?.url && open(home.notice.url)}>
            <Text maxFontSizeMultiplier={GROW} style={s.noticeText}>{home.notice.text}</Text>
          </Pressable>
        )}

        {/* On a short phone the wall is trimmed at the top, never the gifts on the table */}
        <Pressable onPress={toGifts} accessible={false} style={{ height: heroH, overflow: "hidden", justifyContent: "flex-end", backgroundColor: SOFT }}>
          <Pic file={home.hero.img} style={{ width: w, height: Math.round(w * 1.054) }} label="A family photo on a canvas, a mug and presents" />
        </Pressable>

        <View style={s.sheet} onLayout={(e) => { sheet.current = e.nativeEvent.layout.y; }}>
          <Text maxFontSizeMultiplier={1} style={[s.h1, { fontSize: big, lineHeight: Math.round(big * 1.2) }]} accessibilityRole="header">{home.hero.title}</Text>
          <Text maxFontSizeMultiplier={GROW_HEAD} style={s.lead}>{home.hero.text}</Text>

          <View style={{ gap: 12, marginTop: 22 }}>
            <Pill text="Choose a gift" onPress={toGifts} />
            <Pill plain icon="color-wand-outline" text="Cartoon my photo" onPress={() => router.push("/cartoon")} />
          </View>

          <View style={s.points}>
            {home.points.map((p) => (
              <View key={p.text} style={s.point}>
                <Ionicons name={p.icon as any} size={23} color={GREEN} />
                <Text maxFontSizeMultiplier={1.15} style={s.pointText}>{p.text}</Text>
              </View>
            ))}
          </View>

          {/* The cartoon, the thing nobody else does this well */}
          <Pressable onPress={() => router.push("/cartoon")} accessibilityRole="button" accessibilityLabel={home.cartoon.button} style={[s.star, { height: starH }]}>
            <Pic file="cartoon-star.jpg" style={s.fill} />
            <Text maxFontSizeMultiplier={1.1} style={s.starTitle}>{home.cartoon.title}</Text>
            <View style={[s.polaroid, { top: 86 * k }]}>
              <Pic file="cartoon-photo.jpg" style={{ width: 104 * k, height: 78 * k, backgroundColor: SOFT }} />
              <Text maxFontSizeMultiplier={1} style={s.polaroidText}>The real photo</Text>
            </View>
            <LinearGradient colors={["rgba(60,30,12,0)", "rgba(60,30,12,0.42)"]} style={s.starFade} pointerEvents="none" />
            <View style={s.starBtn}>
              <Pill plain icon="color-wand-outline" text={home.cartoon.button} note={home.cartoon.note} onPress={() => router.push("/cartoon")} />
            </View>
          </Pressable>

          <View onLayout={(e) => { gifts.current = e.nativeEvent.layout.y; }}>
            <Text maxFontSizeMultiplier={GROW_HEAD} style={s.h2} accessibilityRole="header">Shop by gift</Text>
            <Text maxFontSizeMultiplier={GROW} style={s.sub}>See it before you pay.</Text>
          </View>
          <View style={s.grid}>
            {home.tiles.map((t) => (
              <Pressable
                key={t.name}
                onPress={() => open(t.url)}
                accessibilityRole="button"
                accessibilityLabel={t.from ? `${t.name}, ${t.from}` : t.name}
                style={({ pressed }) => [{ width: tile }, pressed && { opacity: 0.8 }]}
              >
                <Pic file={t.img} style={{ width: tile, height: tile, borderRadius: 20, backgroundColor: SOFT }} />
                <Text maxFontSizeMultiplier={GROW_NAME} style={s.tileName}>{t.name}</Text>
                {!!t.from && <Text maxFontSizeMultiplier={GROW_NAME} style={s.tileFrom}>{t.from}</Text>}
              </Pressable>
            ))}
          </View>

          {home.feature && (
            <Pressable onPress={() => open(home.feature!.url)} accessibilityRole="button" style={s.feature}>
              <Pic file={home.feature.img} style={{ width: "100%", height: Math.round(inner * 0.69), backgroundColor: SOFT }} label="The mug cold, warming up and hot, with the photo appearing" />
              <View style={s.featureBody}>
                {!!home.feature.label && <Text maxFontSizeMultiplier={GROW} style={s.label}>{home.feature.label}</Text>}
                <Text maxFontSizeMultiplier={GROW_HEAD} style={s.h3}>{home.feature.title}</Text>
                <Text maxFontSizeMultiplier={GROW} style={s.featureText}>{home.feature.text}</Text>
                {!!home.feature.price && <Text maxFontSizeMultiplier={GROW} style={s.price}>{home.feature.price}</Text>}
                <View style={{ marginTop: 14 }}>
                  <Pill text={home.feature.button} onPress={() => open(home.feature!.url)} />
                </View>
              </View>
            </Pressable>
          )}

          {home.gift && (
            <Pressable onPress={() => open(home.gift!.url)} accessibilityRole="button" style={({ pressed }) => [s.gift, pressed && { opacity: 0.85 }]}>
              <Pic file={home.gift.img} style={s.giftImg} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text maxFontSizeMultiplier={GROW_NAME} style={s.giftTitle}>{home.gift.title}</Text>
                <Text maxFontSizeMultiplier={GROW} style={s.giftText}>{home.gift.text}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={ACCENT} />
            </Pressable>
          )}

          <Text maxFontSizeMultiplier={GROW_HEAD} style={[s.h2, { marginTop: 40, marginBottom: 14 }]} accessibilityRole="header">What customers say</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ paddingHorizontal: PAD, gap: GAP }} snapToInterval={review + GAP} decelerationRate="fast">
            {home.reviews.map((r) => (
              <View key={r.name} style={[s.review, { width: review }]}>
                <View style={{ flexDirection: "row", gap: 3 }} accessible accessibilityLabel="5 stars">
                  {[1, 2, 3, 4, 5].map((n) => <Ionicons key={n} name="star" size={15} color={STAR} />)}
                </View>
                <Text maxFontSizeMultiplier={GROW} style={s.reviewText}>“{r.text}”</Text>
                <Text maxFontSizeMultiplier={GROW} style={s.reviewName}>{r.name} · {r.bought}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={[s.footer, { paddingBottom: insets.bottom + 26 }]}>
          <Text maxFontSizeMultiplier={GROW_HEAD} style={s.footTitle}>{"Capture the moment.\nTreasure the gift."}</Text>
          <Text maxFontSizeMultiplier={GROW_NAME} style={s.footText}>A UK family business. Every gift is made to order from your own photo.</Text>
          <View style={s.follow}>
            {FOLLOW.map((f) => (
              <Pressable key={f.name} onPress={() => Linking.openURL(f.url)} accessibilityRole="link" accessibilityLabel={`ONJJEM on ${f.name}`} style={({ pressed }) => [s.followBtn, pressed && { opacity: 0.7 }]}>
                <Ionicons name={f.icon} size={22} color={WHITE} />
              </Pressable>
            ))}
          </View>
          <View style={s.links}>
            <Pressable hitSlop={6} onPress={() => open(DELIVERY_URL)}><Text maxFontSizeMultiplier={GROW} style={s.link}>Delivery</Text></Pressable>
            <Pressable hitSlop={6} onPress={() => Linking.openURL("mailto:" + EMAIL)}><Text maxFontSizeMultiplier={GROW} style={s.link}>Contact us</Text></Pressable>
            <Pressable hitSlop={6} onPress={() => open("https://onjjem.com/terms")}><Text maxFontSizeMultiplier={GROW} style={s.link}>Terms</Text></Pressable>
            <Pressable hitSlop={6} onPress={() => open(PRIVACY_URL)}><Text maxFontSizeMultiplier={GROW} style={s.link}>Privacy</Text></Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const card = { shadowColor: "#5A4632", shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } };

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: PAPER },

  notice: { backgroundColor: INK, minHeight: 40, paddingHorizontal: PAD, paddingVertical: 9, alignItems: "center", justifyContent: "center" },
  noticeText: { color: WHITE, fontSize: 14.5, lineHeight: 20, fontFamily: F.medium, textAlign: "center" },

  sheet: { marginTop: -26, backgroundColor: PAPER, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: PAD, paddingTop: 28, paddingBottom: 44 },
  h1: { letterSpacing: -0.3, color: INK, fontFamily: F.head, textAlign: "center" },
  lead: { fontSize: 17, lineHeight: 25, color: MUTED, fontFamily: F.text, textAlign: "center", marginTop: 11, paddingHorizontal: 4 },

  points: { flexDirection: "row", marginTop: 24, gap: 8 },
  point: { flex: 1, alignItems: "center", gap: 7 },
  pointText: { fontSize: 13.5, lineHeight: 18, color: INK, fontFamily: F.medium, textAlign: "center", paddingHorizontal: 4 },

  // Width and height are spelled out: without them a picture stored in the app shows at its full, zoomed-in size.
  fill: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  star: { marginTop: 32, borderRadius: 24, overflow: "hidden", backgroundColor: "#F6E3A4" },
  starTitle: { position: "absolute", left: 20, top: 20, fontSize: 32, lineHeight: 36, letterSpacing: -0.4, color: INK, fontFamily: F.head },
  polaroid: { position: "absolute", right: 14, backgroundColor: WHITE, padding: 6, paddingBottom: 5, transform: [{ rotate: "4deg" }], shadowColor: "#3C1E0C", shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
  polaroidText: { fontSize: 11.5, lineHeight: 16, marginTop: 4, color: INK, fontFamily: F.medium, textAlign: "center" },
  starFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 150 },
  starBtn: { position: "absolute", left: 14, right: 14, bottom: 14 },

  h2: { fontSize: 29, lineHeight: 35, letterSpacing: -0.3, color: INK, fontFamily: F.head, marginTop: 40 },
  sub: { fontSize: 16, lineHeight: 23, color: MUTED, fontFamily: F.text, marginTop: 5 },
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 22, marginTop: 18 },
  tileName: { fontSize: 16.5, lineHeight: 22, color: INK, fontFamily: F.semi, marginTop: 10, paddingHorizontal: 2 },
  tileFrom: { fontSize: 14.5, lineHeight: 20, color: MUTED, fontFamily: F.text, marginTop: 1, paddingHorizontal: 2 },

  feature: { marginTop: 38, backgroundColor: WHITE, borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: LINE },
  featureBody: { padding: 20, paddingTop: 18 },
  label: { fontSize: 17, lineHeight: 22, color: ACCENT, fontFamily: F.headItalic },
  h3: { fontSize: 26, lineHeight: 32, letterSpacing: -0.2, color: INK, fontFamily: F.head, marginTop: 2 },
  featureText: { fontSize: 16, lineHeight: 23, color: MUTED, fontFamily: F.text, marginTop: 5 },
  price: { fontSize: 19, lineHeight: 25, color: INK, fontFamily: F.semi, marginTop: 8 },

  gift: { marginTop: 18, backgroundColor: WHITE, borderRadius: 22, padding: 12, paddingRight: 16, flexDirection: "row", alignItems: "center", gap: 14, ...card },
  giftImg: { width: 98, height: 98, borderRadius: 14, backgroundColor: SOFT },
  giftTitle: { fontSize: 21, lineHeight: 26, color: INK, fontFamily: F.head },
  giftText: { fontSize: 14.5, lineHeight: 20, color: MUTED, fontFamily: F.text },

  review: { backgroundColor: WHITE, borderRadius: 20, borderWidth: 1, borderColor: LINE, padding: 18, gap: 10 },
  reviewText: { fontSize: 16, lineHeight: 24, color: INK, fontFamily: F.text },
  reviewName: { fontSize: 14, lineHeight: 19, color: MUTED, fontFamily: F.text },

  footer: { backgroundColor: SAND, borderTopWidth: 1, borderTopColor: LINE, paddingHorizontal: PAD, paddingTop: 30, alignItems: "center" },
  footTitle: { fontSize: 22, lineHeight: 29, color: INK, fontFamily: F.headItalic, textAlign: "center" },
  footText: { fontSize: 15, lineHeight: 22, color: MUTED, fontFamily: F.text, textAlign: "center", marginTop: 8, maxWidth: 330 },
  follow: { flexDirection: "row", gap: 14, marginTop: 20 },
  followBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: INK, alignItems: "center", justifyContent: "center" },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: 16, rowGap: 8, marginTop: 22 },
  link: { fontSize: 15, lineHeight: 24, color: INK, fontFamily: F.medium },
});
