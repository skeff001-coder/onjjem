import React, { useEffect, useRef, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReportLink } from "@/components/ReportLink";
import { BigButton, hardShadow, PALETTE, TopBar } from "@/components/StickerUI";
import { useApp, type GalleryEntry } from "@/context/AppContext";
import { waitForCapture } from "@/lib/captureBridge";
import { playVoice, prepareVoice, stopVoice } from "@/lib/characterVoice";
import { getRoastVideo, makeAndShare, toRoastInput, type RoastDog } from "@/lib/episodeVideo";
import { getRoastScript } from "@/lib/gemini";
import { resolvePhoto } from "@/lib/photoStore";
import { DEFAULT_PERSONA_ID, getPersona, VOICE_PERSONAS } from "@/lib/voicePersonas";
import { PickerRow } from "@/components/PickerRow";
import { useTreatJar } from "@/components/TreatJar";
import { canMake, loadTreats, spendTreat } from "@/lib/treats";

type Slot = 0 | 1;
interface Fighter extends RoastDog {
  /** Set when the dog came from My Pack; otherwise it's a photo added here. */
  packId?: string;
}

const fromPack = (g: GalleryEntry): Fighter => ({
  packId: g.id,
  photoUri: resolvePhoto(g.uri),
  name: g.dogName ?? "",
  breed: g.breed,
  persona: getPersona(g.voicePersona).id,
});

function DogPhoto({ uri, style }: { uri: string; style: { width: number; height: number; borderRadius: number } }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === uri) {
    return (
      <View style={[style, { backgroundColor: PALETTE.gold, alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ fontSize: style.width * 0.5 }} allowFontScaling={false}>🐶</Text>
      </View>
    );
  }
  return <Image source={{ uri }} style={style} resizeMode="cover" onError={() => setFailed(uri)} />;
}

export default function RoastScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { gallery } = useApp();
  const [dogs, setDogs] = useState<[Fighter | null, Fighter | null]>(() => [gallery[0] ? fromPack(gallery[0]) : null, null]);
  const [lines, setLines] = useState<string[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [voice, setVoice] = useState<"idle" | "loading" | "playing">("idle");
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [filming, setFilming] = useState(false);
  const show = useRef(0); // goes up whenever playback should stop
  const scroller = useRef<ScrollView>(null);
  const jar = useTreatJar();
  const locked = writing || filming;

  const stop = () => {
    show.current++;
    stopVoice();
    setVoice("idle");
    setSpeaking(null);
  };
  useEffect(() => () => { show.current++; stopVoice(); }, []);

  const change = (slot: Slot, next: Fighter | null) => {
    stop();
    setLines(null); // the old script was about different dogs
    setDogs((prev) => (slot === 0 ? [next, prev[1]] : [prev[0], next]));
  };

  const addPhoto = async (slot: Slot, source: "camera" | "library") => {
    try {
      let uri: string | undefined;
      if (source === "camera") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") return Alert.alert("Camera access needed", "Please allow camera access to snap the dog.");
        router.push("/camera-capture");
        uri = (await waitForCapture())?.uri;
      } else {
        const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsEditing: true, aspect: [1, 1] });
        uri = picked.canceled ? undefined : picked.assets[0]?.uri;
      }
      if (uri) change(slot, { photoUri: uri, name: "", breed: "", persona: slot === 0 ? DEFAULT_PERSONA_ID : "mafia" });
    } catch {
      Alert.alert("Couldn't get that photo", "Please try again.");
    }
  };

  const [a, b] = dogs;

  const write = async () => {
    if (!a || !b || locked) return;
    if (!canMake(await loadTreats(), "roast", Date.now())) return jar.show({ dogName: a.name, kind: "roast" });
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    stop();
    setWriting(true);
    try {
      const [inA, inB] = await Promise.all([toRoastInput(a), toRoastInput(b)]);
      setLines(await getRoastScript(inA, inB));
      // A battle is paid for once written; playing and sharing it are included.
      await spendTreat("roast");
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 150);
    } catch (e: any) {
      Alert.alert("No roast yet", e?.message ?? "Please try again.");
    } finally {
      setWriting(false);
    }
  };

  const play = async () => {
    if (!a || !b || !lines) return;
    if (voice !== "idle") return stop();
    const mine = ++show.current;
    const personaOf = (i: number) => (i % 2 ? b : a).persona;
    setVoice("loading");
    try {
      // Fetch all four first, so the comebacks land without gaps.
      await Promise.all(lines.map((line, i) => prepareVoice([line], personaOf(i))));
      for (let i = 0; i < lines.length; i++) {
        if (mine !== show.current) return;
        setVoice("playing");
        setSpeaking(i);
        await new Promise<void>((done, fail) => {
          playVoice([lines[i]], personaOf(i), done).then((started) => { if (!started) done(); }, fail);
        });
      }
    } catch {
      if (mine === show.current) Alert.alert("Couldn't get the voices", "Please check your connection and try again.");
    }
    if (mine === show.current) {
      setVoice("idle");
      setSpeaking(null);
    }
  };

  const share = async () => {
    if (!a || !b || !lines || locked) return;
    stop();
    setFilming(true);
    await makeAndShare(() => getRoastVideo(a, b, lines));
    setFilming(false);
  };

  const nameOf = (slot: Slot) => dogs[slot]?.name || `Dog ${slot + 1}`;

  const renderSlot = (slot: Slot) => {
    const dog = dogs[slot];
    const other = dogs[slot === 0 ? 1 : 0];
    const pack = gallery.filter((g) => g.id !== other?.packId);
    return (
      <View style={styles.card} pointerEvents={locked ? "none" : "auto"}>
        <Text style={styles.cardTitle} maxFontSizeMultiplier={1.15}>{slot === 0 ? "🥊 Dog 1" : "🥊 Dog 2: yours or a friend's"}</Text>

        {dog ? (
          <View style={styles.chosen}>
            <DogPhoto uri={dog.photoUri} style={styles.photo} />
            <View style={{ flex: 1, gap: 6 }}>
              {dog.packId ? (
                <>
                  <Text style={styles.name} numberOfLines={1}>{dog.name || dog.breed}</Text>
                  <Text style={styles.soft} numberOfLines={2}>{dog.breed}</Text>
                </>
              ) : (
                <TextInput
                  value={dog.name}
                  onChangeText={(name) => change(slot, { ...dog, name })}
                  placeholder="Dog's name"
                  placeholderTextColor={PALETTE.soft}
                  maxLength={24}
                  returnKeyType="done"
                  style={styles.input}
                />
              )}
              <Text style={styles.soft} numberOfLines={2}>{getPersona(dog.persona).emoji} {getPersona(dog.persona).label}</Text>
            </View>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip}>
          {(["camera", "library"] as const).map((source) => (
            <TouchableOpacity key={source} onPress={() => addPhoto(slot, source)} style={[styles.pick, styles.pickAdd]} accessibilityRole="button">
              <Text style={{ fontSize: 22 }} allowFontScaling={false}>{source === "camera" ? "📸" : "🖼️"}</Text>
              <Text style={styles.pickText} maxFontSizeMultiplier={1.05}>{source === "camera" ? "Snap" : "Photos"}</Text>
            </TouchableOpacity>
          ))}
          {pack.map((g) => (
            <TouchableOpacity
              key={g.id}
              onPress={() => change(slot, fromPack(g))}
              style={[styles.pick, dog?.packId === g.id && styles.pickOn]}
              accessibilityRole="button"
              accessibilityLabel={`Pick ${g.dogName || g.breed}`}
            >
              <DogPhoto uri={resolvePhoto(g.uri)} style={styles.pickPhoto} />
              <Text style={styles.pickText} numberOfLines={1} maxFontSizeMultiplier={1.05}>{g.dogName || g.breed}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {dog ? (
          <PickerRow
            items={VOICE_PERSONAS}
            selected={dog.persona}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.strip}
            renderItem={(p) => (
              <TouchableOpacity
                onPress={() => p.id !== dog.persona && change(slot, { ...dog, persona: p.id })}
                style={[styles.voice, dog.persona === p.id && styles.voiceOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: dog.persona === p.id }}
              >
                <Text style={styles.voiceText} maxFontSizeMultiplier={1.05}>{p.emoji} {p.label}</Text>
              </TouchableOpacity>
            )}
          />
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <TopBar title="⚔️ 2-Dog Roast Battle" />
      {jar.element}
      <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        {renderSlot(0)}
        <Text style={styles.versus} allowFontScaling={false}>VS</Text>
        {renderSlot(1)}

        <BigButton
          label={writing ? "Sharpening the insults…" : lines ? "🔄 Write another roast" : a && b ? "🔥 Start the Roast" : "Pick two dogs to start"}
          onPress={write}
          busy={writing}
          disabled={!a || !b || filming}
          kind={lines ? "light" : "dark"}
        />

        {lines ? (
          <>
            <View style={[styles.card, { gap: 10 }]}>
              {lines.map((line, i) => (
                <View key={i} style={[styles.bubble, i % 2 ? styles.bubbleRight : styles.bubbleLeft, speaking === i && styles.bubbleOn]}>
                  <Text style={styles.soft} numberOfLines={1}>{nameOf((i % 2) as Slot)}</Text>
                  <Text style={styles.line} maxFontSizeMultiplier={1.2}>{line}</Text>
                </View>
              ))}
              <ReportLink content={`Roast Battle: ${lines.join(" / ")}`} />
            </View>
            <BigButton
              label={voice === "loading" ? "Getting into character…" : voice === "playing" ? "⏹ Stop" : "▶️ Play the Battle"}
              onPress={play}
              busy={voice === "loading"}
              disabled={locked}
              kind="gold"
            />
            <BigButton
              label={filming ? "Making the video, about a minute…" : "📲 Share Roast Video"}
              sub={filming ? undefined : "TikTok / WhatsApp"}
              onPress={share}
              busy={filming}
              disabled={writing}
            />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PALETTE.cream },
  content: { paddingHorizontal: 16, paddingTop: 6, gap: 14 },
  card: { backgroundColor: PALETTE.paper, borderRadius: 22, borderWidth: 2.5, borderColor: PALETTE.espresso, paddingVertical: 14, gap: 12, ...hardShadow(4) },
  cardTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: PALETTE.espresso, paddingHorizontal: 14 },
  chosen: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  photo: { width: 92, height: 92, borderRadius: 18, borderWidth: 2.5, borderColor: PALETTE.espresso, backgroundColor: PALETTE.gold },
  name: { fontSize: 19, fontFamily: "Inter_700Bold", color: PALETTE.espresso },
  soft: { fontSize: 13, fontFamily: "Inter_500Medium", color: PALETTE.soft },
  input: {
    borderWidth: 2, borderColor: PALETTE.espresso, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9,
    fontSize: 16, fontFamily: "Inter_500Medium", color: PALETTE.espresso, backgroundColor: "#ffffff",
  },
  strip: { gap: 8, paddingHorizontal: 14 },
  pick: { width: 68, alignItems: "center", gap: 4, borderRadius: 14, borderWidth: 2, borderColor: "transparent", padding: 3 },
  pickAdd: { borderColor: PALETTE.espresso, backgroundColor: PALETTE.gold, justifyContent: "center", minHeight: 84 },
  pickOn: { borderColor: PALETTE.goldDeep, backgroundColor: PALETTE.cream },
  pickPhoto: { width: 58, height: 58, borderRadius: 12, backgroundColor: PALETTE.gold },
  pickText: { fontSize: 11, fontFamily: "Inter_700Bold", color: PALETTE.espresso, textAlign: "center" },
  voice: { borderRadius: 999, borderWidth: 2, borderColor: PALETTE.goldDeep, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: PALETTE.cream },
  voiceOn: { backgroundColor: PALETTE.gold, borderColor: PALETTE.espresso },
  voiceText: { fontSize: 13, fontFamily: "Inter_700Bold", color: PALETTE.espresso },
  versus: { alignSelf: "center", fontSize: 26, fontFamily: "Inter_700Bold", color: PALETTE.goldDeep },
  bubble: { maxWidth: "84%", marginHorizontal: 14, borderRadius: 16, borderWidth: 2, borderColor: PALETTE.espresso, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleLeft: { alignSelf: "flex-start", backgroundColor: PALETTE.cream },
  bubbleRight: { alignSelf: "flex-end", backgroundColor: "#ffffff" },
  bubbleOn: { backgroundColor: PALETTE.gold },
  line: { fontSize: 17, lineHeight: 23, fontFamily: "Inter_700Bold", color: PALETTE.espresso },
});
