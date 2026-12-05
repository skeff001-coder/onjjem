import React from "react";

import {

Linking,

ScrollView,

StyleSheet,

Text,

TouchableOpacity,

View,

Dimensions,

Image,

Platform,

} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";

import { BrandHeader } from "@/components/BrandHeader";
import { IS_US, SITE, SHOP_TILES, MUG_URL, DEALS_URL, DELIVERY_URL } from "@/lib/region";

const { width: SCREEN_W } = Dimensions.get("window");

const TILES = SHOP_TILES;

// Real customer reviews only (same as onjjem.com).
const REVIEWS = [
  { name: "Worz", product: "Christmas gifts", text: "Very professional, fast and friendly. Good communication, would recommend to anyone. Very happy with all my purchases." },
  { name: "C. Murphy", product: "Magic Reveal mug", text: "My Yorkshire terrier on the Magic mug is class in the cartoon style. Kids love it!" },
  { name: "W Taylor", product: "Cartoon prints", text: "My cartoon style prints of my kids arrived in just 3 days, and the colours look brilliant. Will definitely buy again! Thanks ONJJEM" },
  { name: "Niamh", product: "Colour-changing mug", text: "Love the mug I ordered. Such a cute design and the heat-activated effect works perfectly. Really happy with it!" },
];

const SHOWN_REVIEWS = IS_US ? REVIEWS.filter(r => !/magic|colour-changing/i.test(r.product)) : REVIEWS;

// Seasonal banner that changes by itself, so the app never shows an out-of-date offer.
function seasonBanner() {
  const now = new Date();
  const m = now.getMonth(), d = now.getDate();
  if (IS_US) {
    if (m === 10 || (m === 11 && d <= 10)) return { title: "HOLIDAY GIFTS", icon: "gift-outline", text: "Personalized gifts made with your photo · order early for the holidays" };
    return { title: "GIFT IDEAS", icon: "gift-outline", text: "Personalized photo gifts for every occasion" };
  }
  if (m === 10) return { title: "BLACK FRIDAY", icon: "pricetag-outline", text: "15% off + a FREE £5 gift card with every order · ends 30 Nov" };
  if (m === 11 && d <= 12) return { title: "CHRISTMAS GIFTS", icon: "gift-outline", text: "Order by 12 December for Christmas delivery" };
  if (m === 1 && d <= 14) return { title: "VALENTINE'S DAY", icon: "heart-outline", text: "Personalised gifts for someone special" };
  return { title: "GIFT IDEAS", icon: "gift-outline", text: "Personalised photo gifts for every occasion" };
}

const CARD_W = Math.min(190, SCREEN_W * 0.5);
const REVIEW_W = Math.min(290, SCREEN_W - 70);

const FAVOURITES = IS_US
  ? [
      { name: "Christmas Jumpers", sub: "Your photo on a sweatshirt", img: "christmas-sweatshirt-hero-photo.jpg", path: "shop-christmas" },
      { name: "Gift Wrap", sub: "Wrap it in their face", img: "giftwrap-hero.jpg", path: "shop-christmas" },
      { name: "Cushions", sub: "Cosy and personal", img: "cushion-mockup.jpg", path: "shop-home" },
      { name: "Christmas Cards", sub: "Your family on the card", img: "christmas-card-hero.jpg", path: "shop-christmas" },
    ]
  : [
      { name: "Christmas Jumpers", sub: "Family, dog or baby · £29.99", img: "christmas-sweatshirt-hero-photo.jpg", path: "christmas-sweatshirt" },
      { name: "Photo Tattoos", sub: "Stocking filler · from £6.99", img: "tattoo-hero.jpg", path: "frames-gifts.html" },
      { name: "Gift Wrap", sub: "Wrap it in their face", img: "giftwrap-hero.jpg", path: "giftwrap" },
      { name: "Magic Reveal Mug", sub: "Your photo appears with hot water", img: "magic-mug-hero.jpg", path: "mug" },
      { name: "Playing Cards", sub: "Your photo on every card · £15.99", img: "playing-cards-hero.jpg", path: "playing-cards" },
      { name: "Cushions", sub: "Cosy and personal", img: "cushion-mockup.jpg", path: "cushions" },
      { name: "Christmas Cards", sub: "Your family on the card", img: "christmas-card-hero.jpg", path: "cards" },
      { name: "Photo Baubles", sub: "Your dog on the tree", img: "bauble-hero.jpg", path: "bauble" },
      { name: "Photo Jigsaw", sub: "From £20.99", img: "jigsaw-hero.jpg", path: "jemzsaw" },
    ];

// Days left to order for Christmas (UK cut-off 12 December). Null outside the window.
function daysLeftToOrder(): number | null {
  if (IS_US) return null;
  const now = new Date();
  const end = new Date(now.getFullYear(), 11, 12, 23, 59, 59);
  const d = Math.ceil((end.getTime() - now.getTime()) / 86400000);
  return d >= 1 && d <= 30 && now.getMonth() === 11 ? d : null;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const openShop = () => WebBrowser.openBrowserAsync(SITE);
  const openUrl = (u: string) => WebBrowser.openBrowserAsync(u);
  const banner = seasonBanner();
  const left = daysLeftToOrder();
  const base = IS_US ? "https://onjjem.com/us/" : "https://onjjem.com/";
  const jumperUrl = IS_US ? "https://onjjem.com/us/shop-christmas" : "https://onjjem.com/christmas-sweatshirt";

  return (
    <View style={s.root}>
      <ScrollView
        contentContainerStyle={[s.scroll, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity style={s.offerBar} onPress={() => openUrl(DEALS_URL)} activeOpacity={0.85}>
          <Text style={s.offerBarText}>
            <Text style={s.offerBarStrong}>{banner.title}</Text> · {banner.text}
            {left !== null ? `  ·  ${left} ${left === 1 ? "day" : "days"} left` : ""}
          </Text>
        </TouchableOpacity>

        <BrandHeader />

        {/* Big Christmas hero */}
        <TouchableOpacity style={s.hero} onPress={() => openUrl(jumperUrl)} activeOpacity={0.92}>
          <Image source={{ uri: SITE + "christmas-sweatshirt-hero-photo.jpg" }} style={s.heroImg} resizeMode="cover" />
          <LinearGradient colors={["rgba(0,0,0,0)", "rgba(10,8,4,0.82)", "rgba(10,8,4,0.97)"]} locations={[0, 0.45, 1]} style={s.heroFade} />
          <View style={s.heroText}>
            <Text style={s.heroKicker}>CHRISTMAS JUMPERS</Text>
            <Text style={s.heroTitle}>Your family on a sweatshirt</Text>
            <Text style={s.heroSub}>Any photo, any design · made to order{IS_US ? "" : " · £29.99 delivered"}</Text>
            <View style={s.heroBtn}>
              <Text style={s.heroBtnText}>Create yours</Text>
              <Ionicons name="arrow-forward" size={16} color="#0A0804" />
            </View>
          </View>
        </TouchableOpacity>

        <View style={s.badgeRow}>
          <View style={s.badgeItem}>
            <Ionicons name="shield-checkmark-outline" size={18} color="#C9960C" />
            <Text style={s.badgeText}>UK Family{"\n"}Business</Text>
          </View>
          <View style={s.badgeItem}>
            <Ionicons name="rocket-outline" size={18} color="#C9960C" />
            <Text style={s.badgeText}>{IS_US ? "Delivered" : "Free UK"}{"\n"}{IS_US ? "across the USA" : "Delivery"}</Text>
          </View>
          <View style={s.badgeItem}>
            <Ionicons name="lock-closed-outline" size={18} color="#C9960C" />
            <Text style={s.badgeText}>Secure{"\n"}Checkout</Text>
          </View>
        </View>

        {/* Swipeable picture row */}
        <Text style={s.sectionTitle}>Christmas gift ideas</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} snapToInterval={CARD_W + 12} decelerationRate="fast">
          {FAVOURITES.map((f, i) => (
            <TouchableOpacity key={i} style={s.railCard} onPress={() => openUrl(base + f.path)} activeOpacity={0.88}>
              <Image source={{ uri: SITE + f.img }} style={s.railImg} resizeMode="cover" />
              <View style={s.railBody}>
                <Text style={s.railName} numberOfLines={1}>{f.name}</Text>
                <Text style={s.railSub} numberOfLines={1}>{f.sub}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <TouchableOpacity style={s.cartoonCard} onPress={() => router.push("/cartoon")} activeOpacity={0.88}>
          <View style={s.cartoonIconWrap}>
            <Ionicons name="color-wand-outline" size={28} color="#0A0804" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.cartoonTitle}>Try Cartoon-ify ✨</Text>
            <Text style={s.cartoonSub}>Turn any photo into a vibrant animated illustration</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#0A0804" style={{ opacity: 0.6 }} />
        </TouchableOpacity>

        <Text style={s.sectionTitle}>Browse all gifts</Text>
        <View style={s.grid}>
          {TILES.map((t, i) => (
            <TouchableOpacity key={i} style={s.card} onPress={() => openUrl(t.url)} activeOpacity={0.8}>
              <Ionicons name={t.icon as any} size={26} color="#C9960C" />
              <Text style={s.cardName}>{t.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {!IS_US && (
          <TouchableOpacity style={s.mugFeature} onPress={() => openUrl(MUG_URL)} activeOpacity={0.9}>
            <Image source={{ uri: "https://onjjem.com/magic-mug-hero.jpg" }} style={s.mugImg} resizeMode="cover" />
            <View style={s.mugBody}>
              <Text style={s.mugLabel}>OUR BESTSELLER</Text>
              <Text style={s.mugTitle}>The Magic Reveal Mug</Text>
              <Text style={s.mugDesc}>Starts black. Add hot water and your photo appears ✨</Text>
              <View style={s.mugBtn}>
                <Text style={s.mugBtnText}>Order the Magic Reveal Mug</Text>
                <Ionicons name="chevron-forward" size={14} color="#0A0804" />
              </View>
            </View>
          </TouchableOpacity>
        )}

        <Text style={s.sectionTitle}>What our customers say</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} snapToInterval={REVIEW_W + 12} decelerationRate="fast">
          {SHOWN_REVIEWS.map((r, i) => (
            <View key={i} style={s.reviewCard}>
              <View style={s.reviewStarsRow}>
                {[1, 2, 3, 4, 5].map(n => (
                  <Ionicons key={n} name="star" size={13} color="#C9960C" />
                ))}
              </View>
              <Text style={s.reviewText} numberOfLines={6}>{r.text}</Text>
              <Text style={s.reviewName}>{r.name} <Text style={s.reviewProduct}>· {r.product}</Text></Text>
            </View>
          ))}
        </ScrollView>

        <View style={s.deliveryBox}>
          <Ionicons name="rocket-outline" size={26} color="#A8D878" />
          <View style={{ flex: 1 }}>
            <Text style={s.deliveryTitle}>{IS_US ? "US Delivery" : "Free UK Delivery"}</Text>
            <Text style={s.deliverySub}>
              {IS_US ? "Delivery across the USA. Every gift is made to order with your photo." : "Free delivery to your door. Every gift is made to order with your photo."}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={s.ctaGold} onPress={openShop} activeOpacity={0.85}>
          <Ionicons name="camera-outline" size={20} color="#0A0804" />
          <Text style={s.ctaGoldText}>Upload Your Photo and Create</Text>
          <Ionicons name="chevron-forward" size={16} color="#0A0804" />
        </TouchableOpacity>

        <View style={s.footerBrandWrap}>
          <Text style={s.footerBrand}>ONJJEM</Text>
          <Text style={s.footerSub}>Personalised Photo Gifts · A UK family business</Text>
        </View>

        <View style={s.footerLinks}>
          <TouchableOpacity onPress={() => Linking.openURL(DELIVERY_URL)}><Text style={s.footerLinkText}>Delivery</Text></TouchableOpacity>
          <Text style={s.footerDot}>·</Text>
          <TouchableOpacity onPress={() => Linking.openURL("https://onjjem.com/terms.html")}><Text style={s.footerLinkText}>Terms</Text></TouchableOpacity>
          <Text style={s.footerDot}>·</Text>
          <TouchableOpacity onPress={() => Linking.openURL("https://skeff001-coder.github.io/PRIVACY-POLICY-FOR-ONJJEM/")}><Text style={s.footerLinkText}>Privacy</Text></TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const GOLD = "#C9960C";

const GOLD_LIGHT = "#F5D060";

const DARK = "#1f1f1f";

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: DARK },
  scroll: { paddingHorizontal: 18, gap: 14 },

  offerBar: { backgroundColor: "#0d0d0d", borderBottomWidth: 2, borderBottomColor: "#d4af37", borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  offerBarText: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold", textAlign: "center", lineHeight: 18 },
  offerBarStrong: { color: "#f3d078", fontFamily: "Inter_700Bold" },

  hero: { height: SCREEN_W * 0.98, borderRadius: 22, overflow: "hidden", backgroundColor: "#0F0A04", borderWidth: 1, borderColor: "rgba(201,150,12,0.4)" },
  heroImg: { position: "absolute", top: 0, left: 0, width: SCREEN_W - 36, height: (SCREEN_W - 36) * 1.12 },
  heroFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "75%" },
  heroText: { position: "absolute", left: 18, right: 18, bottom: 18, gap: 4 },
  heroKicker: { fontSize: 11, color: "#F3D078", letterSpacing: 2.5, fontFamily: "Inter_700Bold" },
  heroTitle: { fontSize: 26, color: "#FFF6DD", fontFamily: "Inter_700Bold", lineHeight: 31 },
  heroSub: { fontSize: 13, color: "rgba(255,246,226,0.85)", marginBottom: 8 },
  heroBtn: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#d4af37", borderRadius: 999, paddingVertical: 12, paddingHorizontal: 20 },
  heroBtnText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#0A0804" },

  badgeRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingVertical: 6, paddingHorizontal: 8 },
  badgeItem: { flex: 1, alignItems: "center" },
  badgeDivider: { width: 1, height: 12, backgroundColor: "rgba(201,150,12,0.25)" },
  badgeText: { fontSize: 12, fontWeight: "600", color: "rgba(245,237,216,0.8)", textAlign: "center", marginTop: 4 },

  sectionTitle: { fontSize: 19, color: "#F5D78E", fontFamily: "Inter_700Bold", marginTop: 6 },

  rail: { gap: 12, paddingRight: 18 },
  railCard: { width: CARD_W, backgroundColor: "#1C1A14", borderRadius: 16, borderWidth: 1, borderColor: "rgba(201,150,12,0.25)", overflow: "hidden" },
  railImg: { width: CARD_W, height: CARD_W, backgroundColor: "#0F0A04" },
  railBody: { padding: 12, gap: 2 },
  railName: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#F5EDD8" },
  railSub: { fontSize: 11.5, color: "rgba(245,237,216,0.6)" },

  cartoonCard: { backgroundColor: GOLD, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  cartoonIconWrap: { width: 48, height: 48, borderRadius: 12, backgroundColor: "rgba(10,8,4,0.12)", alignItems: "center", justifyContent: "center" },
  cartoonTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#0A0804" },
  cartoonSub: { fontSize: 12, color: "rgba(10,8,4,0.75)", marginTop: 2 },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  card: { width: (SCREEN_W - 46) / 2, backgroundColor: "#1C1A14", borderRadius: 14, borderWidth: 1, borderColor: "rgba(201,150,12,0.2)", padding: 14, alignItems: "center", gap: 8, minHeight: 88, justifyContent: "center" },
  cardName: { fontSize: 13, fontWeight: "700", color: "#F5EDD8", textAlign: "center" },

  mugFeature: { backgroundColor: "#0F0A04", borderWidth: 1, borderColor: "rgba(201,150,12,0.35)", borderRadius: 18, overflow: "hidden" },
  mugImg: { width: "100%", height: SCREEN_W * 0.62, backgroundColor: "#0F0A04" },
  mugBody: { padding: 14, gap: 6 },
  mugLabel: { fontSize: 10, color: GOLD, letterSpacing: 2.5, fontWeight: "700" },
  mugTitle: { fontSize: 18, color: "#FFF5E0", fontFamily: "Inter_700Bold" },
  mugDesc: { fontSize: 13, color: "rgba(245,237,216,0.8)", lineHeight: 19 },
  mugBtn: { backgroundColor: GOLD, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 6 },
  mugBtnText: { fontSize: 14, fontWeight: "700", color: "#0A0804" },

  reviewCard: { width: REVIEW_W, backgroundColor: "#141008", borderWidth: 1, borderColor: "rgba(201,150,12,0.2)", borderRadius: 16, padding: 16, gap: 8 },
  reviewStarsRow: { flexDirection: "row", alignItems: "center", gap: 2 },
  reviewText: { fontSize: 13, color: "rgba(245,237,216,0.9)", lineHeight: 20, fontStyle: "italic" },
  reviewName: { fontSize: 12, color: GOLD, fontWeight: "700" },
  reviewProduct: { color: "rgba(201,150,12,0.65)", fontWeight: "500" },

  deliveryBox: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#0F1A0A", borderWidth: 1, borderColor: "rgba(100,180,80,0.25)", borderRadius: 16, padding: 16 },
  deliveryTitle: { fontSize: 14, fontWeight: "700", color: "#A8D878", marginBottom: 3 },
  deliverySub: { fontSize: 12, color: "rgba(245,237,216,0.65)", lineHeight: 18 },

  ctaGold: { backgroundColor: GOLD, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16, paddingHorizontal: 20 },
  ctaGoldText: { fontSize: 15, color: "#0A0804", fontWeight: "700", flex: 1, textAlign: "center" },

  footerBrandWrap: { alignItems: "center", gap: 4, paddingTop: 10 },
  footerBrand: { fontSize: 18, color: GOLD, fontWeight: "700", letterSpacing: 5 },
  footerSub: { fontSize: 10, color: "rgba(245,215,142,0.45)", textAlign: "center" },
  footerLinks: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10, paddingBottom: 6 },
  footerLinkText: { fontSize: 12, color: "rgba(245,215,142,0.7)", fontWeight: "600" },
  footerDot: { color: "rgba(245,215,142,0.4)" },
});
