import React from "react";
import { Dimensions, Linking, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";

import { BrandHeader } from "@/components/BrandHeader";
import { Pic } from "@/components/Pic";
import { ACCENT, GREEN, INK, LINE, MUTED, SOFT, WHITE } from "@/constants/theme";
import { DELIVERY_URL, GIFT_CARD_URL, IS_US, MUG_URL, SHOP_TILES, SITE } from "@/lib/region";

const SCREEN_W = Dimensions.get("window").width;
const PAD = 18;
const GAP = 12;
const TILE_W = Math.floor((SCREEN_W - PAD * 2 - GAP) / 2);
const WIDE_W = TILE_W * 2 + GAP;
const REVIEW_W = Math.min(290, SCREEN_W - 70);

// Real customer reviews only. Keep in step with the reviews on onjjem.com.
const REVIEWS = [
  { name: "Louise", product: "Blanket and wrapping paper", text: "Easy to order from, fast delivery and great quality." },
  { name: "Worz", product: "Personalised gifts", text: "Very professional, fast and friendly. Would recommend to anyone." },
  { name: "Lee Jones", product: "Personalised gift", text: "Brilliant product... & well worth the money." },
];

const TICKS = IS_US
  ? ["Delivered across the USA", "See it before you pay", "Secure checkout"]
  : ["Free UK delivery", "See it before you pay", "Secure checkout"];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const openUrl = (u: string) => WebBrowser.openBrowserAsync(u);
  const openShop = () => openUrl(SITE);

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={[s.scroll, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 36 }]}
        showsVerticalScrollIndicator={false}
      >
        <BrandHeader />

        <TouchableOpacity onPress={openShop} activeOpacity={0.92}>
          {IS_US ? (
            <Pic file="us-hero.jpg" local={require("@/assets/images/tiles/us-hero.jpg")} style={s.heroImg} />
          ) : (
            <Pic file="hero.jpg" local={require("@/assets/images/tiles/hero.jpg")} style={s.heroImg} />
          )}
        </TouchableOpacity>

        <View style={{ gap: 6 }}>
          <Text style={s.heroTitle}>Turn their {IS_US ? "favorite" : "favourite"} photo into an unforgettable gift</Text>
          <Text style={s.heroSub}>
            {IS_US
              ? "Mugs, blankets, tapestries and wall art with your own photo, made to order."
              : "Cartoon pet portraits, face wrapping paper and magic reveal mugs, made to order in the UK."}
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          <TouchableOpacity style={s.btn} onPress={openShop} activeOpacity={0.85} accessibilityRole="button">
            <Text style={s.btnText}>Shop gifts</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.btnLine} onPress={() => openUrl(GIFT_CARD_URL)} activeOpacity={0.8} accessibilityRole="button">
            <Text style={s.btnLineText}>Send a gift e-card</Text>
          </TouchableOpacity>
        </View>

        <View style={s.ticks}>
          {TICKS.map((t) => (
            <View key={t} style={s.tick}>
              <Ionicons name="checkmark" size={16} color={GREEN} />
              <Text style={s.tickText}>{t}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity style={s.cartoonCard} onPress={() => router.push("/cartoon")} activeOpacity={0.88} accessibilityRole="button">
          <Pic file="cartoon-face.jpg" local={require("@/assets/images/tiles/cartoon-face.jpg")} style={s.cartoonImg} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.cartoonTitle}>Try Cartoon-ify ✨</Text>
            <Text style={s.cartoonSub}>Turn any photo into a bright, animated-movie style cartoon</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={ACCENT} />
        </TouchableOpacity>

        <View style={{ gap: 4, marginTop: 6 }}>
          <Text style={s.sectionTitle}>Shop by gift</Text>
          <Text style={s.sectionSub}>Pick a gift, upload a photo and see it before you pay.</Text>
        </View>
        <View style={s.grid}>
          {SHOP_TILES.map((t) => (
            <TouchableOpacity key={t.name} style={[s.card, t.wide && s.cardWide]} onPress={() => openUrl(t.url)} activeOpacity={0.85} accessibilityRole="button">
              <Pic file={t.img} local={t.local} style={t.wide ? s.cardImgWide : s.cardImg} />
              <Text style={s.cardName} numberOfLines={2}>{t.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {!IS_US && (
          <TouchableOpacity style={s.mugFeature} onPress={() => openUrl(MUG_URL)} activeOpacity={0.9}>
            <Pic file="magic-mug.jpg" local={require("@/assets/images/tiles/magic-mug.jpg")} style={s.mugImg} />
            <View style={s.mugBody}>
              <Text style={s.mugLabel}>OUR BESTSELLER</Text>
              <Text style={s.mugTitle}>The Magic Reveal Mug</Text>
              <Text style={s.mugDesc}>It starts black. Pour in a hot drink and your photo appears ✨</Text>
              <View style={[s.btn, { marginTop: 8 }]}>
                <Text style={s.btnText}>Make my magic mug</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}

        <Text style={[s.sectionTitle, { marginTop: 6 }]}>What our customers say</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} snapToInterval={REVIEW_W + GAP} decelerationRate="fast">
          {REVIEWS.map((r) => (
            <View key={r.name} style={s.reviewCard}>
              <View style={s.reviewStarsRow}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Ionicons key={n} name="star" size={14} color="#C77700" />
                ))}
              </View>
              <Text style={s.reviewText} numberOfLines={6}>“{r.text}”</Text>
              <Text style={s.reviewName}>{r.name} · {r.product}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={s.deliveryBox}>
          <Ionicons name="cube-outline" size={26} color={GREEN} />
          <View style={{ flex: 1 }}>
            <Text style={s.deliveryTitle}>{IS_US ? "US Delivery" : "Free UK Delivery"}</Text>
            <Text style={s.deliverySub}>
              {IS_US ? "Delivery across the USA. Every gift is made to order with your photo." : "Free delivery to your door. Every gift is made to order with your photo."}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={s.btn} onPress={openShop} activeOpacity={0.85} accessibilityRole="button">
          <Ionicons name="camera-outline" size={20} color={WHITE} />
          <Text style={s.btnText}>Upload your photo and create</Text>
        </TouchableOpacity>

        <View style={s.footer}>
          <Text style={s.footerSub}>ONJJEM · Personalised gifts, made to order by a UK family business</Text>
          <View style={s.footerLinks}>
            <TouchableOpacity onPress={() => Linking.openURL(DELIVERY_URL)}><Text style={s.footerLinkText}>Delivery</Text></TouchableOpacity>
            <Text style={s.footerDot}>·</Text>
            <TouchableOpacity onPress={() => Linking.openURL("https://onjjem.com/terms")}><Text style={s.footerLinkText}>Terms</Text></TouchableOpacity>
            <Text style={s.footerDot}>·</Text>
            <TouchableOpacity onPress={() => Linking.openURL("https://skeff001-coder.github.io/PRIVACY-POLICY-FOR-ONJJEM/")}><Text style={s.footerLinkText}>Privacy</Text></TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: WHITE },
  scroll: { paddingHorizontal: PAD, gap: 16 },

  heroImg: { width: SCREEN_W - PAD * 2, height: Math.round((SCREEN_W - PAD * 2) * 0.6), borderRadius: 16, backgroundColor: SOFT },
  heroTitle: { fontSize: 27, lineHeight: 33, letterSpacing: -0.4, color: INK, fontFamily: "Inter_700Bold" },
  heroSub: { fontSize: 15, lineHeight: 22, color: "#3C4043", fontFamily: "Inter_400Regular" },

  btn: { backgroundColor: ACCENT, borderRadius: 12, minHeight: 52, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  btnText: { color: WHITE, fontSize: 16, fontFamily: "Inter_600SemiBold" },
  btnLine: { backgroundColor: WHITE, borderWidth: 1, borderColor: "#D6D3CF", borderRadius: 12, minHeight: 52, alignItems: "center", justifyContent: "center" },
  btnLineText: { color: INK, fontSize: 16, fontFamily: "Inter_600SemiBold" },

  ticks: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6 },
  tick: { flexDirection: "row", alignItems: "center", gap: 5 },
  tickText: { fontSize: 14, color: "#3C4043", fontFamily: "Inter_500Medium" },

  cartoonCard: { backgroundColor: "#FDF0F2", borderWidth: 1, borderColor: "#F6D5DB", borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 14, padding: 12 },
  cartoonImg: { width: 68, height: 68, borderRadius: 12, backgroundColor: SOFT },
  cartoonTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: INK },
  cartoonSub: { fontSize: 13.5, lineHeight: 19, color: "#3C4043", fontFamily: "Inter_400Regular" },

  sectionTitle: { fontSize: 22, letterSpacing: -0.2, color: INK, fontFamily: "Inter_700Bold" },
  sectionSub: { fontSize: 14.5, lineHeight: 20, color: MUTED, fontFamily: "Inter_400Regular" },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  card: { width: TILE_W, backgroundColor: WHITE, borderRadius: 14, borderWidth: 1, borderColor: LINE, overflow: "hidden" },
  cardWide: { width: WIDE_W },
  cardImg: { width: "100%", height: TILE_W, backgroundColor: SOFT },
  cardImgWide: { width: "100%", height: Math.round(WIDE_W / 2), backgroundColor: SOFT },
  cardName: { fontSize: 15, lineHeight: 20, fontFamily: "Inter_600SemiBold", color: INK, paddingHorizontal: 12, paddingVertical: 11 },

  mugFeature: { backgroundColor: WHITE, borderWidth: 1, borderColor: LINE, borderRadius: 16, overflow: "hidden" },
  mugImg: { width: "100%", height: Math.round(SCREEN_W * 0.62), backgroundColor: SOFT },
  mugBody: { padding: 16, gap: 5 },
  mugLabel: { fontSize: 11.5, color: ACCENT, letterSpacing: 1.6, fontFamily: "Inter_700Bold" },
  mugTitle: { fontSize: 20, color: INK, fontFamily: "Inter_700Bold" },
  mugDesc: { fontSize: 14.5, color: "#3C4043", lineHeight: 21, fontFamily: "Inter_400Regular" },

  rail: { gap: GAP, paddingRight: PAD },
  reviewCard: { width: REVIEW_W, backgroundColor: SOFT, borderRadius: 14, padding: 16, gap: 8 },
  reviewStarsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  reviewText: { fontSize: 14.5, color: INK, lineHeight: 21, fontFamily: "Inter_400Regular" },
  reviewName: { fontSize: 13, color: MUTED, fontFamily: "Inter_500Medium" },

  deliveryBox: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: "#EEF7F0", borderRadius: 14, padding: 16 },
  deliveryTitle: { fontSize: 15.5, fontFamily: "Inter_700Bold", color: "#1E4620", marginBottom: 2 },
  deliverySub: { fontSize: 13.5, color: "#3C4043", lineHeight: 19, fontFamily: "Inter_400Regular" },

  footer: { alignItems: "center", gap: 10, paddingTop: 6 },
  footerSub: { fontSize: 12.5, lineHeight: 18, color: MUTED, textAlign: "center", fontFamily: "Inter_400Regular" },
  footerLinks: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10 },
  footerLinkText: { fontSize: 14, color: "#3C4043", fontFamily: "Inter_600SemiBold", paddingVertical: 6 },
  footerDot: { color: "#9AA0A6" },
});
