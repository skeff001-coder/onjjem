import React, { useEffect, useRef, useState } from "react";
import { Alert, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { Asset } from "expo-asset";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BigButton, hardShadow, PALETTE, TopBar } from "@/components/StickerUI";
import { playVoice, stopVoice } from "@/lib/characterVoice";
import { getEpisodeVideo, makeAndShare } from "@/lib/episodeVideo";

// One-tap demo: a ready-made dog and script, so anyone can hear a character
// voice and make a video without a photo, a scan or a sign-in.

const PHOTO = require("../assets/images/demo-poppi.jpg");
const LINES = ["You come into my garden.", "You throw the ball.", "But you never throw it... with respect.", "Now. We talk about biscuits."];

export default function DemoScreen() {
  const insets = useSafeAreaInsets();
  const [voice, setVoice] = useState<"idle" | "loading" | "playing">("idle");
  const [filming, setFilming] = useState(false);
  const open = useRef(true);

  const listen = async () => {
    if (voice === "playing") return stopVoice();
    setVoice("loading");
    try {
      const started = await playVoice(LINES, "mafia", () => open.current && setVoice("idle"));
      if (open.current) setVoice(started ? "playing" : "idle");
    } catch {
      if (!open.current) return;
      setVoice("idle");
      Alert.alert("Couldn't get the voice", "Please check your connection and try again.");
    }
  };

  // Start talking as soon as the demo opens.
  useEffect(() => {
    open.current = true;
    listen();
    return () => {
      open.current = false;
      stopVoice();
    };
  }, []);

  const share = async () => {
    stopVoice();
    setFilming(true);
    await makeAndShare(async () => {
      const asset = await Asset.fromModule(PHOTO).downloadAsync();
      return getEpisodeVideo({ lines: LINES, persona: "mafia", dogName: "Poppi", photoUri: asset.localUri ?? asset.uri });
    });
    setFilming(false);
  };

  return (
    <View style={styles.screen}>
      <TopBar title="Poppi as Mafia Boss" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.card}>
          <View style={styles.photo}>
            <Image source={PHOTO} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          </View>
          <View style={styles.lines}>
            {LINES.map((line) => (
              <Text key={line} style={styles.line} maxFontSizeMultiplier={1.2}>{line}</Text>
            ))}
          </View>
        </View>
        <BigButton
          label={voice === "loading" ? "Getting into character…" : voice === "playing" ? "⏹ Stop" : "▶️ Hear Poppi"}
          busy={voice === "loading"}
          onPress={listen}
          kind="gold"
        />
        <BigButton label={filming ? "Making the video, about half a minute…" : "📲 Share Demo Video"} busy={filming} onPress={share} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PALETTE.cream },
  content: { padding: 16, gap: 16 },
  card: { backgroundColor: PALETTE.paper, borderRadius: 24, borderWidth: 3, borderColor: PALETTE.espresso, padding: 12, ...hardShadow(5) },
  photo: { width: "100%", aspectRatio: 1, borderRadius: 16, overflow: "hidden" },
  lines: { paddingVertical: 14, gap: 4 },
  line: { fontSize: 18, lineHeight: 25, fontFamily: "Inter_700Bold", color: PALETTE.espresso, textAlign: "center" },
});
