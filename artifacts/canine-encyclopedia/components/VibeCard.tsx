import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { captureRef } from "react-native-view-shot";
import type { VibeReport } from "@/lib/gemini";

// Same "sticker" palette as the Scanner and Breed screens.
const INK = "#2b1a10";
const SUN = "#ffc933";
const TENNIS = "#c6f135";
const BUBBLE = "#ff8fb1";
const PAPER = "#fff9ed";

const CARD_WIDTH = 330;
const PHOTO_HEIGHT = 300;

function caseNumber(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return String(1000 + (h % 9000));
}

type Props = {
  report: VibeReport;
  breed: string;
  dogName: string;
  photoUri: string | null;
  /** Text sent along with the picture when sharing (include the App Store link). */
  shareMessage: string;
  onShared?: () => void;
};

export default function VibeCard({ report, breed, dogName, photoUri, shareMessage, onShared }: Props) {
  const cardRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const name = dogName.trim() || "Unnamed suspect";
  const caseNo = useMemo(() => caseNumber(`${name}|${breed}`), [name, breed]);
  const remaining = 100 - report.primaryPercent;

  const share = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const uri = await captureRef(cardRef, { format: "png", quality: 1, result: "tmpfile" });
      // The iOS share sheet has "Save Image" as well as WhatsApp, Instagram, Messages and the rest.
      await Share.share(Platform.OS === "ios" ? { url: uri, message: shareMessage } : { message: shareMessage });
      onShared?.();
    } catch {
      Alert.alert("Couldn't make the card", "Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.wrap}>
      {/* Everything inside this view is what gets saved / shared as the picture. */}
      <View ref={cardRef} collapsable={false} style={s.card}>
        <View style={s.topBand}>
          <Text allowFontScaling={false} style={s.topBandText}>WANTED</Text>
        </View>

        <View style={s.photoFrame}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: SUN, alignItems: "center", justifyContent: "center" }]}>
              <Text allowFontScaling={false} style={{ fontSize: 64 }}>🐶</Text>
            </View>
          )}
          {/* Mugshot height chart */}
          <View style={s.chart} pointerEvents="none">
            {Array.from({ length: 13 }).map((_, i) => (
              <View key={i} style={[s.tick, { width: i % 4 === 0 ? 22 : 12 }]} />
            ))}
          </View>
          <View style={s.placard}>
            <Text allowFontScaling={false} style={[s.placardName, name.length > 14 && { fontSize: 15 }]} numberOfLines={1}>
              {name}
            </Text>
            <Text allowFontScaling={false} style={s.placardCase}>Case #{caseNo}</Text>
          </View>
        </View>

        <View style={s.body}>
          <Text allowFontScaling={false} style={s.mix} numberOfLines={3}>
            {report.primaryPercent}% {breed}, {remaining}% {report.chaosLabel}
          </Text>

          <View style={s.crimeBox}>
            <Text allowFontScaling={false} style={s.crimeLabel}>Wanted for</Text>
            <Text allowFontScaling={false} style={s.crime}>{report.wantedFor}</Text>
          </View>

          <View style={s.archetypeRow}>
            <View style={s.archetype}>
              <Text allowFontScaling={false} style={s.archetypeText} numberOfLines={2}>
                🎬 {report.archetype}
              </Text>
            </View>
          </View>

          <Text allowFontScaling={false} style={s.footer}>What's Up Dog! · free on the App Store</Text>
        </View>
      </View>

      <TouchableOpacity onPress={share} activeOpacity={0.85} style={s.shareBtn} disabled={busy}>
        {busy ? (
          <ActivityIndicator color={INK} />
        ) : (
          <>
            <Ionicons name="share-outline" size={20} color={INK} />
            <Text style={s.shareText}>Save or share {name === "Unnamed suspect" ? "this card" : `${name}'s card`}</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

const sticker = {
  shadowColor: INK,
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: 5, height: 6 },
} as const;

const s = StyleSheet.create({
  wrap: { alignItems: "center", marginTop: 18, paddingHorizontal: 16, gap: 14 },
  card: {
    width: CARD_WIDTH,
    backgroundColor: PAPER,
    borderWidth: 3,
    borderColor: INK,
    borderRadius: 22,
    overflow: "hidden",
  },
  topBand: { backgroundColor: INK, paddingVertical: 8, alignItems: "center" },
  topBandText: { color: SUN, fontSize: 26, fontFamily: "Inter_700Bold", letterSpacing: 6 },
  photoFrame: { height: PHOTO_HEIGHT, width: "100%", backgroundColor: "#d9c7a3", borderBottomWidth: 3, borderColor: INK },
  chart: { position: "absolute", right: 0, top: 0, bottom: 44, justifyContent: "space-between", paddingVertical: 10, alignItems: "flex-end" },
  tick: { height: 3, backgroundColor: "rgba(255,255,255,0.85)", borderTopLeftRadius: 2, borderBottomLeftRadius: 2 },
  placard: {
    position: "absolute",
    left: 12,
    bottom: 12,
    right: 12,
    backgroundColor: PAPER,
    borderWidth: 2.5,
    borderColor: INK,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  placardName: { flex: 1, fontSize: 20, fontFamily: "Inter_700Bold", color: INK, letterSpacing: -0.4 },
  placardCase: { fontSize: 12, fontFamily: "Inter_700Bold", color: INK },
  body: { padding: 16, gap: 12 },
  mix: { fontSize: 20, lineHeight: 24, fontFamily: "Inter_700Bold", color: INK, letterSpacing: -0.5 },
  crimeBox: { backgroundColor: SUN, borderWidth: 2.5, borderColor: INK, borderRadius: 14, padding: 12, gap: 2 },
  crimeLabel: { fontSize: 13, fontFamily: "Inter_700Bold", color: INK },
  crime: { fontSize: 17, lineHeight: 22, fontFamily: "Inter_700Bold", color: INK, letterSpacing: -0.3 },
  archetypeRow: { flexDirection: "row" },
  archetype: {
    backgroundColor: BUBBLE,
    borderWidth: 2.5,
    borderColor: INK,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    maxWidth: "100%",
    transform: [{ rotate: "-2deg" }],
  },
  archetypeText: { fontSize: 16, fontFamily: "Inter_700Bold", color: INK },
  footer: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#8a7259", textAlign: "center" },
  shareBtn: {
    width: CARD_WIDTH,
    backgroundColor: TENNIS,
    borderWidth: 3,
    borderColor: INK,
    borderRadius: 18,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...sticker,
  },
  shareText: { fontSize: 16, fontFamily: "Inter_700Bold", color: INK },
});
