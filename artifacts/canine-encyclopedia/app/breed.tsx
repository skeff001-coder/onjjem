import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Dimensions,
  Share,
  Linking,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import Purchases from "react-native-purchases";
import { useColors } from "@/hooks/useColors";
import { useSubscription } from "@/lib/revenuecat";
import { useApp } from "@/context/AppContext";
import { KnowledgeSection, InfoRow, TagList } from "@/components/KnowledgeSection";
import { ProductMockup } from "@/components/ProductMockup";
import { ReportLink } from "@/components/ReportLink";
import VibeCard from "@/components/VibeCard";
import { resolvePhoto } from "@/lib/photoStore";
import { Episode, getEpisodeVideo, hasEpisodeVideo, makeAndShare, photoToBase64 } from "@/lib/episodeVideo";
import { useTreatJar } from "@/components/TreatJar";
import { canMake, loadTreats, spendTreat } from "@/lib/treats";
import { playVoice, stopVoice } from "@/lib/characterVoice";
import { VOICE_PERSONAS, getPersona } from "@/lib/voicePersonas";
import { PickerRow } from "@/components/PickerRow";
import { getInnerVoice, InnerVoiceResult, getBreedKnowledge } from "@/lib/gemini";

const { width } = Dimensions.get("window");
const PHOTO_SIZE = width * 0.42;

function breedSlug(breedName: string): string[] {
  const lower = breedName.toLowerCase().trim();
  const words = lower.split(/\s+/);
  const candidates: string[] = [];

  if (words.length >= 2) {
    // Try "lastword/restjoined" e.g. retriever/golden
    candidates.push(`${words[words.length - 1]}/${words.slice(0, -1).join("-")}`);
    // Try last word alone
    candidates.push(words[words.length - 1]);
    // Try first word alone
    candidates.push(words[0]);
    // Try all words joined
    candidates.push(words.join(""));
  } else {
    candidates.push(lower);
  }
  return candidates;
}

async function fetchBreedPhotos(breedName: string, count = 12): Promise<string[]> {
  const slugs = breedSlug(breedName);
  for (const slug of slugs) {
    try {
      const res = await fetch(`https://dog.ceo/api/breed/${slug}/images/random/${count}`);
      const data = await res.json();
      if (data.status === "success" && Array.isArray(data.message) && data.message.length > 0) {
        return data.message;
      }
    } catch {
      // try next slug
    }
  }
  // Fallback: random dog photos
  try {
    const res = await fetch(`https://dog.ceo/api/breeds/image/random/${count}`);
    const data = await res.json();
    if (Array.isArray(data.message)) return data.message;
  } catch {}
  return [];
}

// Bold, playful "sticker" look shared with the Scanner screen.
const INK = "#2b1a10";
const SUN = "#ffc933";
const TENNIS = "#c6f135";
const HERO_HEIGHT = 310;
const BUBBLE = "#ff8fb1";
const SKY = "#8ec9ff";
const stickerShadow = (offset = 4, color = INK) => ({
  shadowColor: color,
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: offset, height: offset },
});

const SOCIALS = [
  { id: "whatsapp",  label: "WhatsApp",  icon: "logo-whatsapp", color: "#25D366", bg: "#25D36618" },
  { id: "facebook",  label: "Facebook",  icon: "logo-facebook", color: "#1877F2", bg: "#1877F218" },
  { id: "tiktok",    label: "TikTok",    icon: "logo-tiktok", color: "#ff0050",  bg: "#ff005018" },
  { id: "instagram", label: "Instagram", icon: "logo-instagram", color: "#C13584", bg: "#C1358418" },
  { id: "more",      label: "More",      icon: "share-outline",  color: "#c9a84c", bg: "#c9a84c18" },
] as const;

async function trackShare(platform: string, breed: string) {
  try {
    await Purchases.setAttributes({
      last_share_platform: platform,
      last_share_breed: breed,
      shared_app: "true",
    });
  } catch {}
}

const APP_STORE_SHARE_URL = "https://apps.apple.com/app/id6771118261?pt=128902508&ct=share&mt=8";

function buildShareText(breed: string, dogName: string) {
  const name = dogName ? `${dogName} the` : "my";
  return `🐾 Just found out ${name} ${breed} with What's Up Dog! — the ultimate dog encyclopedia.\n\nFind your dog's breed free 👇\n${APP_STORE_SHARE_URL}\n\n#WhatsUpDog #DogEncyclopedia #${breed.replace(/\s+/g, "")}`;
}

/** Make (or reuse) the Inner Voice video and open the share sheet with it. */
async function shareEpisode(episode: Episode, napping: () => void) {
  stopVoice();
  const fresh = !hasEpisodeVideo(episode);
  if (fresh && !canMake(await loadTreats(), "video", Date.now())) return napping();
  await makeAndShare(async () => {
    const video = await getEpisodeVideo(episode);
    // Only a finished, voiced video counts.
    if (fresh && video.voiced) await spendTreat("video");
    return video;
  });
}

interface ShareStripProps {
  breed: string;
  dogName: string;
  /** Set once an Inner Voice script exists: WhatsApp, TikTok and Instagram then share its video. */
  episode: Episode | null;
}

const VIDEO_SOCIALS = ["whatsapp", "tiktok", "instagram"];

function ShareStrip({ breed, dogName, episode }: ShareStripProps) {
  const [filming, setFilming] = useState<string | null>(null);
  const jar = useTreatJar();
  const colors = useColors();
  const text = buildShareText(breed, dogName);
  const encoded = encodeURIComponent(text);

  const handlePress = async (id: (typeof SOCIALS)[number]["id"]) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await trackShare(id, breed);

    if (episode && VIDEO_SOCIALS.includes(id)) {
      if (filming) return;
      setFilming(id);
      await shareEpisode(episode, () => jar.show({ dogName, kind: "video" }));
      setFilming(null);
      return;
    }

    try {
      if (id === "whatsapp") {
        const url = `whatsapp://send?text=${encoded}`;
        const canOpen = await Linking.canOpenURL(url);
        if (canOpen) { await Linking.openURL(url); return; }
        await Linking.openURL(`https://wa.me/?text=${encoded}`);
      } else if (id === "facebook") {
        const url = `fb://facewebmodal/f?href=${encodeURIComponent(APP_STORE_SHARE_URL)}`;
        const canOpen = await Linking.canOpenURL(url);
        if (canOpen) { await Linking.openURL(url); return; }
        await Linking.openURL(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(APP_STORE_SHARE_URL)}&quote=${encoded}`);
      } else if (id === "tiktok") {
        const canOpen = await Linking.canOpenURL("tiktok://");
        if (canOpen) {
          await Share.share({ message: text });
        } else {
          await Linking.openURL(`https://www.tiktok.com`);
        }
      } else if (id === "instagram") {
        const canOpen = await Linking.canOpenURL("instagram://");
        if (canOpen) {
          await Share.share({ message: text });
        } else {
          await Linking.openURL(`https://www.instagram.com`);
        }
      } else {
        await Share.share({ message: text, url: APP_STORE_SHARE_URL });
      }
    } catch (e: any) {
      if (!e?.message?.includes("cancel")) {
        Alert.alert("Couldn't share", "Please try again.");
      }
    }
  };

  return (
    <View style={[shareStyles.wrap, { backgroundColor: "#fff9ed", borderColor: INK }]}>
      {jar.element}
      <View style={shareStyles.header}>
        <Ionicons name="share-social-outline" size={15} color={colors.gold} />
        <Text style={[shareStyles.heading, { color: INK }]}>Share the breed</Text>
      </View>
      <Text style={[shareStyles.sub, { color: colors.mutedForeground }]}>
        {filming
          ? "Making the video, this takes about half a minute…"
          : episode
            ? `WhatsApp, TikTok and Instagram share ${dogName || "your dog"}'s Inner Voice video`
            : `Tell your followers ${dogName || "your dog"}'s breed`}
      </Text>
      <View style={shareStyles.row}>
        {SOCIALS.map((s) => (
          <TouchableOpacity
            key={s.id}
            onPress={() => handlePress(s.id)}
            style={[shareStyles.btn, { backgroundColor: s.color }, s.id === "more" && shareStyles.moreBar]}
            activeOpacity={0.75}
          >
            {filming === s.id ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Ionicons name={s.icon} size={24} color={s.id === "more" ? INK : "#ffffff"} />
            )}
            <Text style={[shareStyles.btnLabel, { color: s.id === "more" ? INK : "#ffffff" }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{s.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const shareStyles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 22,
    borderWidth: 3,
    padding: 16,
    gap: 8,
    ...stickerShadow(4),
  },
  header: { flexDirection: "row", alignItems: "center", gap: 7 },
  heading: { fontSize: 18, fontFamily: "Inter_700Bold", letterSpacing: -0.3 },
  sub: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 17 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 },
  // Full-width slim bar under the four social buttons.
  moreBar: { flexBasis: "100%", height: 52, flexDirection: "row", gap: 8 },
  btn: {
    // Two to a row, all the same height.
    flexBasis: "45%",
    flexGrow: 1,
    height: 72,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: INK,
    gap: 3,
    ...stickerShadow(2),
  },
  btnLabel: { fontSize: 13, fontFamily: "Inter_700Bold", letterSpacing: 0 },
});

function InnerVoiceCard({
  breed,
  dogName,
  photoUri,
  persona,
  onPersonaChange,
  episode,
  onEpisode,
}: {
  breed: string;
  dogName: string;
  photoUri: string | null;
  persona?: string;
  onPersonaChange?: (id: string) => void;
  episode: Episode | null;
  onEpisode: (episode: Episode | null) => void;
}) {
  const [filming, setFilming] = useState(false);
  const jar = useTreatJar();
  const colors = useColors();
  const [result, setResult] = useState<InnerVoiceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [fetchingVoice, setFetchingVoice] = useState(false);
  // The saved persona is permanent for the dog; this local copy just makes the picker respond instantly.
  const [personaId, setPersonaId] = useState(getPersona(persona).id);
  useEffect(() => setPersonaId(getPersona(persona).id), [persona]);
  const current = getPersona(personaId);
  const label = dogName || "your dog";

  // Stop any speech if the screen closes.
  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, []);

  const choosePersona = (id: string) => {
    if (id === personaId || loading || filming) return;
    if (Platform.OS !== "web") Haptics.selectionAsync();
    stopVoice();
    setSpeaking(false);
    setPersonaId(getPersona(id).id);
    setResult(null); // the old script was written in a different voice
    onEpisode(null);
    onPersonaChange?.(id);
  };

  const scriptLines = result ? (result.lines?.length ? result.lines : [result.voice]) : [];

  const listen = async () => {
    if (!result || fetchingVoice) return;
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (speaking) {
      stopVoice();
      return;
    }
    setFetchingVoice(true);
    try {
      if (await playVoice(scriptLines, personaId, () => setSpeaking(false))) setSpeaking(true);
    } catch {
      Alert.alert("Couldn't get the voice", "Please check your connection and try again.");
    } finally {
      setFetchingVoice(false);
    }
  };

  const hear = async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    stopVoice();
    setSpeaking(false);
    setLoading(true);
    try {
      const photo = await photoToBase64(photoUri);
      const next = await getInnerVoice(breed, dogName || undefined, { persona: personaId, ...(photo ?? {}) });
      setResult(next);
      onEpisode(
        photoUri
          ? { lines: next.lines?.length ? next.lines : [next.voice], persona: personaId, dogName, photoUri }
          : null,
      );
    } catch {
      Alert.alert("Couldn't get a thought", "Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const shareVideo = async () => {
    if (!episode || filming) return;
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setFilming(true);
    setSpeaking(false);
    await trackShare("inner_voice_video", breed);
    await shareEpisode(episode, () => jar.show({ dogName, kind: "video" }));
    setFilming(false);
  };

  const share = async () => {
    if (!result) return;
    await trackShare("inner_voice", breed);
    try {
      await Share.share({
        message: `${result.emoji} ${dogName || "My dog"} the ${breed} as ${current.label}:\n\n${scriptLines.map((l) => `"${l}"`).join("\n")}\n\nMood: ${result.mood}\n\nHear what YOUR dog is thinking 👇\n${APP_STORE_SHARE_URL}\n\n#WhatsUpDog #DogsInnerVoice`,
      });
    } catch {}
  };

  return (
    <View style={[voiceStyles.wrap, { backgroundColor: colors.navyMid, borderColor: colors.border }]}>
      {jar.element}
      <View style={voiceStyles.header}>
        <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.gold} />
        <Text style={[voiceStyles.heading, { color: colors.cream }]}>Dog's Inner Voice</Text>
      </View>

      {/* Persona picker — saved for this dog and used every time */}
      <Text style={[voiceStyles.sub, { color: colors.creamMuted }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {label}'s voice: {current.emoji} {current.label}
      </Text>
      <PickerRow
        items={VOICE_PERSONAS}
        selected={personaId}
        contentContainerStyle={voiceStyles.personaRow}
        renderItem={(p) => {
          const active = p.id === personaId;
          return (
            <TouchableOpacity
              onPress={() => choosePersona(p.id)}
              activeOpacity={0.8}
              style={[
                voiceStyles.personaChip,
                {
                  backgroundColor: active ? colors.gold : "transparent",
                  borderColor: active ? colors.gold : colors.creamMuted,
                },
              ]}
            >
              <Text style={voiceStyles.personaEmoji} allowFontScaling={false}>{p.emoji}</Text>
              <Text style={[voiceStyles.personaLabel, { color: active ? colors.navy : colors.cream }]} numberOfLines={3} maxFontSizeMultiplier={1.1}>
                {p.label}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      {result ? (
        <>
          <View style={[voiceStyles.bubble, { backgroundColor: colors.gold + "18", borderColor: colors.gold + "44" }]}>
            <Text style={voiceStyles.emoji}>{result.emoji}</Text>
            {/* One caption beat per line, the way it would appear in a video */}
            {scriptLines.map((line, i) => (
              <Text key={i} style={[voiceStyles.quote, { color: colors.cream }]}>{line}</Text>
            ))}
            <Text style={[voiceStyles.mood, { color: colors.gold }]}>Mood: {result.mood}</Text>
          </View>
          <TouchableOpacity
            onPress={listen}
            style={[voiceStyles.btn, { backgroundColor: colors.gold, borderColor: colors.gold }]}
            activeOpacity={0.75}
          >
            <Text style={[voiceStyles.btnText, { color: colors.navy }]}>
              {fetchingVoice ? "Getting into character…" : speaking ? "⏹ Stop" : "🔊 Listen"}
            </Text>
          </TouchableOpacity>
          {episode ? (
            <TouchableOpacity
              onPress={shareVideo}
              disabled={filming || loading}
              style={[voiceStyles.btn, { backgroundColor: TENNIS, borderColor: INK, flexDirection: "row", gap: 8 }]}
              activeOpacity={0.75}
            >
              {filming ? <ActivityIndicator color={INK} size="small" /> : null}
              <Text style={[voiceStyles.btnText, { color: INK }]}>
                {filming ? "Making the video, about half a minute…" : "🎬 Share Video"}
              </Text>
            </TouchableOpacity>
          ) : null}
          <View style={voiceStyles.row}>
            <TouchableOpacity
              onPress={hear}
              disabled={loading || filming}
              style={[voiceStyles.btn, { borderColor: colors.creamMuted }]}
              activeOpacity={0.75}
            >
              {loading ? (
                <ActivityIndicator color={colors.gold} size="small" />
              ) : (
                <Text style={[voiceStyles.btnText, { color: colors.cream }]}>Again 🔄</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={share}
              style={[voiceStyles.btn, { borderColor: colors.creamMuted }]}
              activeOpacity={0.75}
            >
              <Text style={[voiceStyles.btnText, { color: colors.cream }]}>Share text 📤</Text>
            </TouchableOpacity>
          </View>
          <ReportLink content={`Inner Voice, ${current.label}: ${scriptLines.join(" / ")}`} color={colors.creamMuted} />
        </>
      ) : (
        <TouchableOpacity
          onPress={hear}
          disabled={loading}
          style={[voiceStyles.btn, { backgroundColor: colors.gold, borderColor: colors.gold }]}
          activeOpacity={0.75}
        >
          {loading ? (
            <ActivityIndicator color={colors.navy} size="small" />
          ) : (
            <Text style={[voiceStyles.btnText, { color: colors.navy }]}>What is {label} thinking? 🐶</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

const voiceStyles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 7 },
  heading: { fontSize: 14, fontFamily: "Inter_700Bold" },
  sub: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
  bubble: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8, alignItems: "center" },
  emoji: { fontSize: 36 },
  quote: { fontSize: 16, fontFamily: "Inter_600SemiBold", lineHeight: 23, textAlign: "center" },
  mood: { fontSize: 12, fontFamily: "Inter_700Bold", letterSpacing: 0.4 },
  personaRow: { gap: 8, paddingVertical: 2 },
  personaChip: {
    width: 128,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 4,
  },
  personaEmoji: { fontSize: 22 },
  personaLabel: { fontSize: 12, fontFamily: "Inter_700Bold", textAlign: "center", lineHeight: 15 },
  row: { flexDirection: "row", gap: 10 },
  btn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 44,
  },
  btnText: { fontSize: 14, fontFamily: "Inter_700Bold", textAlign: "center" },
});

export default function BreedScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    currentScan,
    currentKnowledge,
    setCurrentKnowledge,
    knowledgeCache,
    cacheKnowledge,
    currentDogName,
    currentPhotoUri,
    currentGalleryId,
    updateVoicePersona,
    gallery,
  } = useApp();
  const { hasMixedBreed } = useSubscription();
  const [breedPhotos, setBreedPhotos] = useState<string[]>([]);
  const [photosLoading, setPhotosLoading] = useState(true);
  const [pastHero, setPastHero] = useState(false);
  const [lostPhoto, setLostPhoto] = useState<string | null>(null);
  const [sampleUri, setSampleUri] = useState<string | null>(null);

  const isWeb = Platform.OS === "web";

  // currentPhotoUri is set directly by the naming screen right before
  // navigating here, so it's always the exact photo just scanned — unlike
  // looking it up from the gallery by matching breed name, which could
  // both race against the gallery state finishing its update AND
  // accidentally match a different dog of the same breed scanned earlier.
  // The saved dog is found by its own id, so two dogs of the same breed never mix.
  const galleryEntry = currentGalleryId ? gallery.find((g) => g.id === currentGalleryId) ?? null : null;
  const savedPhotoUri = currentPhotoUri ?? (galleryEntry ? resolvePhoto(galleryEntry.uri) : null);
  // A saved photo can go missing from the phone. Treat that as having no photo,
  // so every card uses its stand-in instead of showing a blank space.
  const photoLost = !!savedPhotoUri && savedPhotoUri === lostPhoto;
  const dogPhotoUri = photoLost ? null : savedPhotoUri;
  const [episode, setEpisode] = useState<Episode | null>(null);

  const dogName = currentDogName || galleryEntry?.dogName || "";
  const displayName = dogName || currentScan?.breed || "your dog";
  const isPersonalised = !!dogName;

  useEffect(() => {
    if (!savedPhotoUri?.startsWith("file:")) return;
    FileSystem.getInfoAsync(savedPhotoUri)
      .then((info) => { if (!info.exists) setLostPhoto(savedPhotoUri); })
      .catch(() => {});
  }, [savedPhotoUri]);

  // The gift previews then use a dog of the same breed. For a mix that means its
  // main breed: the photo service's own "mix" album is random dogs.
  const sampleBreed = currentScan?.mixBreeds?.[0] ?? currentScan?.breed;
  useEffect(() => {
    if (dogPhotoUri || !sampleBreed) return;
    let current = true;
    fetchBreedPhotos(sampleBreed, 1).then(([uri]) => { if (current) setSampleUri(uri ?? null); });
    return () => { current = false; };
  }, [dogPhotoUri, sampleBreed]);

  useEffect(() => {
    if (!currentScan?.breed) return;
    setPhotosLoading(true);
    fetchBreedPhotos(currentScan.breed, 12)
      .then(setBreedPhotos)
      .finally(() => setPhotosLoading(false));
  }, [currentScan?.breed]);

  // Breed facts are normally fetched right after a scan, but they are only kept
  // in memory. Opening a saved dog from My Pack after the app restarted (or when
  // the facts on screen are for a different breed) left this screen spinning
  // forever, so fetch them here when they are missing.
  const sameBreed = (a?: string, b?: string) =>
    !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

  useEffect(() => {
    const breed = currentScan?.breed;
    if (!breed) return;
    const cached = knowledgeCache[breed];
    if (cached) {
      if (currentKnowledge !== cached) setCurrentKnowledge(cached);
      return;
    }
    if (sameBreed(currentKnowledge?.breed, breed)) return;
    let cancelled = false;
    getBreedKnowledge(breed)
      .then((knowledge) => {
        if (cancelled) return;
        setCurrentKnowledge(knowledge);
        cacheKnowledge(breed, knowledge);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentScan?.breed, currentKnowledge?.breed, currentScan?.breed ? knowledgeCache[currentScan.breed] : undefined]);

  if (!currentScan) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  const k =
    knowledgeCache[currentScan.breed] ??
    (sameBreed(currentKnowledge?.breed, currentScan.breed) ? currentKnowledge : null);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar style={pastHero ? "dark" : "light"} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => setPastHero(e.nativeEvent.contentOffset.y > HERO_HEIGHT - insets.top)}
        contentContainerStyle={{ paddingBottom: isWeb ? 34 + insets.bottom : insets.bottom + 100 }}
      >
        {/* Hero */}
        <View style={styles.heroSection}>
          {dogPhotoUri ? (
            <Image source={{ uri: dogPhotoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setLostPhoto(dogPhotoUri)} />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.navyMid, alignItems: "center", justifyContent: "center" }]}>
              <Ionicons name="paw-outline" size={60} color={colors.gold + "44"} />
            </View>
          )}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(43,26,16,0.38)" }]} />

          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.backBtn, { backgroundColor: "#fff9ed", borderWidth: 2.5, borderColor: INK }]}
          >
            <Ionicons name="chevron-back" size={22} color={INK} />
          </TouchableOpacity>

          <View style={styles.heroMeta}>
            {isPersonalised && (
              <View style={[styles.dogNameBadge, { backgroundColor: BUBBLE, borderWidth: 2, borderColor: INK }]}>
                <Ionicons name="heart" size={12} color={INK} />
                <Text style={[styles.dogNameBadgeText, { color: INK }]}>{dogName}</Text>
              </View>
            )}
            <Text style={styles.breedTitle}>{currentScan.breed}</Text>
            {currentScan.isMix && currentScan.mixBreeds && (
              <Text style={styles.breedMix}>Mix: {currentScan.mixBreeds.join(" · ")}</Text>
            )}
            {k && (
              <Text style={[styles.groupLabel, { color: TENNIS }]}>
                {k.functionalGroup.group}
              </Text>
            )}
          </View>
        </View>

        {/* Vibe & Crime Report — the shareable mugshot / cast card (free for everyone) */}
        {currentScan.vibeReport && (
          <VibeCard
            report={currentScan.vibeReport}
            breed={currentScan.breed}
            dogName={dogName}
            photoUri={dogPhotoUri}
            shareMessage={`🚨 ${dogName || "My dog"} is WANTED for: ${currentScan.vibeReport.wantedFor}\n\nFind out your dog's crime 👇\n${APP_STORE_SHARE_URL}`}
            onShared={() => trackShare("vibe_card", currentScan.breed)}
          />
        )}

        {/* Gentle reminder — only shown if not yet purchased */}
        {!hasMixedBreed && (
          <TouchableOpacity
            onPress={() => router.back()}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              backgroundColor: SUN,
              borderWidth: 3,
              borderColor: INK,
              borderRadius: 20,
              marginHorizontal: 16,
              marginTop: 18,
              padding: 16,
              ...stickerShadow(4),
            }}
          >
            <Ionicons name="sparkles" size={26} color={INK} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: "Inter_700Bold", color: INK, letterSpacing: -0.3 }}>
                Unlock everything for {displayName} — £2.99
              </Text>
              <Text style={{ fontSize: 13, fontFamily: "Inter_500Medium", color: INK, marginTop: 2 }}>
                Personality, health guide, tricks, human age and 3 cartoons
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={INK} />
          </TouchableOpacity>
        )}

        {/* Breed Photo Gallery */}
        <View style={[styles.photoSection, { backgroundColor: SKY, borderColor: INK }]}>
          <View style={styles.photoHeader}>
            <Ionicons name="images-outline" size={18} color={INK} />
            <Text style={[styles.photoHeading, { color: INK }]}>
              {currentScan.breed} Gallery
            </Text>
          </View>
          {photosLoading ? (
            <View style={styles.photosLoading}>
              <ActivityIndicator color={colors.gold} size="small" />
              <Text style={[styles.photosLoadingText, { color: colors.mutedForeground }]}>Loading photos…</Text>
            </View>
          ) : breedPhotos.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photosScroll}
              decelerationRate="fast"
              snapToInterval={PHOTO_SIZE + 10}
            >
              {dogPhotoUri && (
                <View style={styles.photoWrap}>
                  <Image source={{ uri: dogPhotoUri }} style={[styles.photoTile, { width: PHOTO_SIZE, height: PHOTO_SIZE }]} resizeMode="cover" />
                  <View style={[styles.yourDogBadge, { backgroundColor: SUN, borderWidth: 2, borderColor: INK }]}>
                    <Text style={[styles.yourDogBadgeText, { color: INK }]}>
                      {dogName || "Your dog"}
                    </Text>
                  </View>
                </View>
              )}
              {breedPhotos.map((uri, i) => (
                <Image
                  key={i}
                  source={{ uri }}
                  style={[styles.photoTile, { width: PHOTO_SIZE, height: PHOTO_SIZE }]}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Dog's Inner Voice */}
        <InnerVoiceCard
          breed={currentScan.breed}
          dogName={dogName}
          photoUri={dogPhotoUri}
          persona={galleryEntry?.voicePersona}
          episode={episode}
          onEpisode={setEpisode}
          onPersonaChange={currentGalleryId ? (id) => updateVoicePersona(currentGalleryId, id) : undefined}
        />

        {/* Social Share */}
        <ShareStrip breed={currentScan.breed} dogName={dogName} episode={episode} />

        {/* Knowledge */}
        <View style={styles.content}>
          {k ? (
            <>
              <KnowledgeSection title="Habitat & Origin" icon="globe-outline" defaultExpanded>
                <InfoRow label="Country of Origin" value={k.habitat.countryOfOrigin} />
                <InfoRow label="Climate Adapted To" value={k.habitat.climate} />
                <InfoRow label="Coat Adaptation" value={k.habitat.coatAdaptation} />
                <Text style={[styles.prose, { color: colors.mutedForeground }]}>{k.habitat.geographicNotes}</Text>
              </KnowledgeSection>

              <KnowledgeSection title="Ancient Lineage" icon="git-branch-outline">
                <InfoRow label="Wolf Population Ancestry" value={k.history.wolfPopulation} />
                <InfoRow label="First Recorded Use" value={k.history.firstRecordedUse} />
                <Text style={[styles.prose, { color: colors.mutedForeground }]}>{k.history.ancientLineage}</Text>
                <Text style={[styles.prose, { color: colors.mutedForeground }]}>{k.history.evolutionSummary}</Text>
              </KnowledgeSection>

              <KnowledgeSection title="Grooming Guide" icon="cut-outline">
                <InfoRow label="Coat Type" value={k.grooming.coatType} />
                <InfoRow label="Brushing" value={k.grooming.brushingFrequency} />
                <InfoRow label="Bathing" value={k.grooming.bathingFrequency} />
                <InfoRow label="Nail Trimming" value={k.grooming.nailCare} />
                <InfoRow label="Ear Care" value={k.grooming.earCare} />
                <InfoRow label="Nose Leather Care" value={k.grooming.noseLearherCare} />
                <InfoRow label="Paw Pad Care" value={k.grooming.pawPadCare} />
                <InfoRow label="Professional Grooming" value={k.grooming.professionalGroomingFrequency} />
              </KnowledgeSection>

              <KnowledgeSection title="Health & Lifespan" icon="heart-outline">
                <InfoRow label="Lifespan" value={k.health.lifespan} />
                <InfoRow label="Exercise Needs" value={k.health.exerciseNeeds} />
                <Text style={[styles.tagLabel, { color: colors.mutedForeground }]}>Common conditions</Text>
                <TagList items={k.health.commonConditions} />
                <Text style={[styles.tagLabel, { color: colors.mutedForeground }]}>Genetic predispositions</Text>
                <TagList items={k.health.geneticPredispositions} color={colors.destructive} />
                <Text style={[styles.tagLabel, { color: colors.mutedForeground }]}>Parasite risks</Text>
                <TagList items={k.health.parasiteRisks} />
              </KnowledgeSection>

              <KnowledgeSection title="Purpose & Role" icon="ribbon-outline">
                <InfoRow label="Historical Job" value={k.functionalGroup.historicalJob} />
                <InfoRow label="Modern Role" value={k.functionalGroup.modernRole} />
              </KnowledgeSection>

              <KnowledgeSection title="Fun Facts" icon="star-outline" defaultExpanded>
                {k.funFacts.map((fact, i) => (
                  <View key={i} style={[styles.factRow, { borderColor: colors.border }]}>
                    <Text style={[styles.factNum, { color: colors.gold }]}>{i + 1}</Text>
                    <Text style={[styles.factText, { color: colors.foreground }]}>{fact}</Text>
                  </View>
                ))}
              </KnowledgeSection>
            </>
          ) : (
            <View style={styles.loadingKnowledge}>
              <ActivityIndicator color={colors.gold} />
              <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
                Loading {isPersonalised ? `${dogName}'s` : "breed"} knowledge...
              </Text>
            </View>
          )}

          {/* onjjem product previews */}
          <ProductMockup photoUri={dogPhotoUri} sampleUri={sampleUri} />
        </View>
      </ScrollView>

      {/* Once the photo has scrolled away, keep the page from running under the clock */}
      {pastHero && (
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.background }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroSection: {
    height: HERO_HEIGHT,
    position: "relative",
    justifyContent: "flex-end",
    overflow: "hidden",
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    borderBottomWidth: 4,
    borderColor: INK,
  },
  backBtn: {
    position: "absolute",
    top: 52,
    left: 16,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  heroMeta: { padding: 20, gap: 5 },
  dogNameBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 4,
  },
  dogNameBadgeText: { fontSize: 12, fontFamily: "Inter_700Bold", letterSpacing: 0.3 },
  breedTitle: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: INK,
    letterSpacing: -0.8,
    alignSelf: "flex-start",
    maxWidth: "100%",
    backgroundColor: SUN,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: INK,
    overflow: "hidden",
    transform: [{ rotate: "-2deg" }],
  },
  breedMix: { fontSize: 14, fontFamily: "Inter_700Bold", color: "#ffffff" },
  groupLabel: { fontSize: 14, fontFamily: "Inter_700Bold" },

  photoSection: {
    paddingVertical: 16,
    gap: 12,
    marginTop: 18,
    borderTopWidth: 3,
    borderBottomWidth: 3,
  },
  photoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 16,
  },
  photoHeading: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  photosLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  photosLoadingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  photosScroll: {
    paddingHorizontal: 16,
    gap: 10,
  },
  photoWrap: {
    position: "relative",
  },
  photoTile: {
    borderRadius: 16,
    borderWidth: 3,
    borderColor: INK,
    overflow: "hidden",
  },
  yourDogBadge: {
    position: "absolute",
    bottom: 6,
    left: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  yourDogBadgeText: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.2,
  },

  content: { padding: 16, gap: 0 },
  prose: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20, marginTop: 4 },
  tagLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.8, marginTop: 8, marginBottom: 4 },
  factRow: { flexDirection: "row", gap: 12, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  factNum: { fontSize: 15, fontFamily: "Inter_700Bold", width: 20 },
  factText: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20, flex: 1 },
  loadingKnowledge: { alignItems: "center", gap: 12, paddingVertical: 40 },
  loadingText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  merchCTA: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 12,
  },
  merchThumb: { width: 60, height: 60, borderRadius: 12 },
  merchCTATitle: { fontSize: 15, fontFamily: "Inter_700Bold", letterSpacing: -0.1 },
  merchCTASub: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 17 },
  merchPowered: { fontSize: 10, fontFamily: "Inter_500Medium", letterSpacing: 0.3, marginTop: 2 },
});