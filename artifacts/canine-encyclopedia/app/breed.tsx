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
import * as Haptics from "expo-haptics";
import * as Speech from "expo-speech";
import Purchases from "react-native-purchases";
import { useColors } from "@/hooks/useColors";
import { useSubscription } from "@/lib/revenuecat";
import { useApp } from "@/context/AppContext";
import { KnowledgeSection, InfoRow, TagList } from "@/components/KnowledgeSection";
import { ProductMockup } from "@/components/ProductMockup";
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
const BUBBLE = "#ff8fb1";
const SKY = "#8ec9ff";
const stickerShadow = (offset = 4, color = INK) => ({
  shadowColor: color,
  shadowOpacity: 1,
  shadowRadius: 0,
  shadowOffset: { width: offset, height: offset },
});

const SOCIALS = [
  { id: "whatsapp",  label: "WhatsApp",  emoji: "💬", color: "#25D366", bg: "#25D36618" },
  { id: "facebook",  label: "Facebook",  emoji: "📘", color: "#1877F2", bg: "#1877F218" },
  { id: "tiktok",    label: "TikTok",    emoji: "🎵", color: "#ff0050",  bg: "#ff005018" },
  { id: "instagram", label: "Instagram", emoji: "📸", color: "#C13584", bg: "#C1358418" },
  { id: "more",      label: "More",      emoji: "↗️",  color: "#c9a84c", bg: "#c9a84c18" },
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

interface ShareStripProps {
  breed: string;
  dogName: string;
}

function ShareStrip({ breed, dogName }: ShareStripProps) {
  const colors = useColors();
  const text = buildShareText(breed, dogName);
  const encoded = encodeURIComponent(text);

  const handlePress = async (id: (typeof SOCIALS)[number]["id"]) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await trackShare(id, breed);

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
      <View style={shareStyles.header}>
        <Ionicons name="share-social-outline" size={15} color={colors.gold} />
        <Text style={[shareStyles.heading, { color: INK }]}>Share the breed</Text>
      </View>
      <Text style={[shareStyles.sub, { color: colors.mutedForeground }]}>
        Tell your followers what breed {dogName || "your dog"} is
      </Text>
      <View style={shareStyles.row}>
        {SOCIALS.map((s) => (
          <TouchableOpacity
            key={s.id}
            onPress={() => handlePress(s.id)}
            style={[shareStyles.btn, { backgroundColor: s.color }]}
            activeOpacity={0.75}
          >
            <Text style={shareStyles.btnEmoji}>{s.emoji}</Text>
            <Text style={[shareStyles.btnLabel, { color: s.id === "more" ? INK : "#ffffff" }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{s.label}</Text>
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
  btn: {
    flex: 1,
    minWidth: 60,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: INK,
    gap: 3,
    ...stickerShadow(2),
  },
  btnEmoji: { fontSize: 20 },
  btnLabel: { fontSize: 11, fontFamily: "Inter_700Bold", letterSpacing: 0 },
});

function InnerVoiceCard({ breed, dogName }: { breed: string; dogName: string }) {
  const colors = useColors();
  const [result, setResult] = useState<InnerVoiceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const label = dogName || "your dog";

  // Stop any speech if the screen closes.
  useEffect(() => {
    return () => {
      Speech.stop();
    };
  }, []);

  const listen = () => {
    if (!result) return;
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Speech.stop();
    setSpeaking(true);
    // Higher pitch and a slightly quicker pace so it sounds like a cheeky dog.
    Speech.speak(result.voice, {
      language: "en-GB",
      pitch: 1.5,
      rate: 1.0,
      // Use the system's own audio session for speech so it isn't muted by
      // the app's default session (which follows the iPhone silent switch).
      useApplicationAudioSession: false,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const hear = async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Speech.stop();
    setSpeaking(false);
    setLoading(true);
    try {
      setResult(await getInnerVoice(breed, dogName || undefined));
    } catch {
      Alert.alert("Couldn't get a thought", "Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const share = async () => {
    if (!result) return;
    await trackShare("inner_voice", breed);
    try {
      await Share.share({
        message: `${result.emoji} ${dogName || "My dog"} the ${breed} is thinking:\n\n"${result.voice}"\n\nMood: ${result.mood}\n\nHear what YOUR dog is thinking 👇\n${APP_STORE_SHARE_URL}\n\n#WhatsUpDog #DogsInnerVoice`,
      });
    } catch {}
  };

  return (
    <View style={[voiceStyles.wrap, { backgroundColor: colors.navyMid, borderColor: colors.border }]}>
      <View style={voiceStyles.header}>
        <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.gold} />
        <Text style={[voiceStyles.heading, { color: colors.cream }]}>Dog's Inner Voice</Text>
      </View>

      {result ? (
        <>
          <View style={[voiceStyles.bubble, { backgroundColor: colors.gold + "18", borderColor: colors.gold + "44" }]}>
            <Text style={voiceStyles.emoji}>{result.emoji}</Text>
            <Text style={[voiceStyles.quote, { color: colors.cream }]}>"{result.voice}"</Text>
            <Text style={[voiceStyles.mood, { color: colors.gold }]}>Mood: {result.mood}</Text>
          </View>
          <TouchableOpacity
            onPress={listen}
            style={[voiceStyles.btn, { backgroundColor: colors.gold, borderColor: colors.gold }]}
            activeOpacity={0.75}
          >
            <Text style={[voiceStyles.btnText, { color: colors.navy }]}>
              {speaking ? "Speaking… 🔊" : "🔊 Listen"}
            </Text>
          </TouchableOpacity>
          <View style={voiceStyles.row}>
            <TouchableOpacity
              onPress={hear}
              disabled={loading}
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
              <Text style={[voiceStyles.btnText, { color: colors.cream }]}>Share 📤</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <Text style={[voiceStyles.sub, { color: colors.creamMuted }]}>
            Find out what {label} is really thinking right now, then hear it out loud
          </Text>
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
        </>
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
  btnText: { fontSize: 14, fontFamily: "Inter_700Bold" },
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
    gallery,
  } = useApp();
  const { hasMixedBreed } = useSubscription();
  const [breedPhotos, setBreedPhotos] = useState<string[]>([]);
  const [photosLoading, setPhotosLoading] = useState(true);

  const isWeb = Platform.OS === "web";

  // currentPhotoUri is set directly by the naming screen right before
  // navigating here, so it's always the exact photo just scanned — unlike
  // looking it up from the gallery by matching breed name, which could
  // both race against the gallery state finishing its update AND
  // accidentally match a different dog of the same breed scanned earlier.
  const galleryEntry = currentScan
    ? gallery.find((g) => g.breed === currentScan.breed)
    : null;

  const dogName = currentDogName || galleryEntry?.dogName || "";
  const displayName = dogName || currentScan?.breed || "your dog";
  const isPersonalised = !!dogName;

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
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: isWeb ? 34 + insets.bottom : insets.bottom + 100 }}
      >
        {/* Hero */}
        <View style={styles.heroSection}>
          {currentPhotoUri ? (
            <Image source={{ uri: currentPhotoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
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
              {currentPhotoUri && (
                <View style={styles.photoWrap}>
                  <Image source={{ uri: currentPhotoUri }} style={[styles.photoTile, { width: PHOTO_SIZE, height: PHOTO_SIZE }]} resizeMode="cover" />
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
        <InnerVoiceCard breed={currentScan.breed} dogName={dogName} />

        {/* Social Share */}
        <ShareStrip breed={currentScan.breed} dogName={dogName} />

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
          {currentPhotoUri && <ProductMockup photoUri={currentPhotoUri} />}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroSection: {
    height: 310,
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