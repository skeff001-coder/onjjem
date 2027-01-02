import React, { createContext, useContext, useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { rescuePhoto } from "@/lib/photoStore";
import { useEffect } from "react";
import type { BreedScanResult, BreedKnowledge, VibeReport } from "@/lib/gemini";

export interface GalleryEntry {
  id: string;
  uri: string;
  breed: string;
  dogName?: string;
  isMix: boolean;
  mixBreeds?: string[];
  timestamp: number;
  hasDeepKnowledge: boolean;
  vibeReport?: VibeReport;
  voicePersona?: string; // permanent Inner Voice persona for this dog (see lib/voicePersonas.ts)
}

interface AppContextValue {
  gallery: GalleryEntry[];
  addToGallery: (entry: GalleryEntry) => Promise<void>;
  removeFromGallery: (id: string) => Promise<void>;
  updateDogName: (id: string, name: string) => Promise<void>;
  updateVoicePersona: (id: string, persona: string) => Promise<void>;
  currentGalleryId: string | null;
  setCurrentGalleryId: (id: string | null) => void;
  currentScan: BreedScanResult | null;
  setCurrentScan: (scan: BreedScanResult | null) => void;
  currentPhotoUri: string | null;
  setCurrentPhotoUri: (uri: string | null) => void;
  currentDogName: string;
  setCurrentDogName: (name: string) => void;
  currentKnowledge: BreedKnowledge | null;
  setCurrentKnowledge: (k: BreedKnowledge | null) => void;
  selectedGalleryEntry: GalleryEntry | null;
  setSelectedGalleryEntry: (e: GalleryEntry | null) => void;
  knowledgeCache: Record<string, BreedKnowledge>;
  cacheKnowledge: (breed: string, knowledge: BreedKnowledge) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const GALLERY_STORAGE_KEY = "@canine_gallery";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [gallery, setGallery] = useState<GalleryEntry[]>([]);
  const [currentScan, setCurrentScan] = useState<BreedScanResult | null>(null);
  const [currentPhotoUri, setCurrentPhotoUri] = useState<string | null>(null);
  const [currentDogName, setCurrentDogName] = useState("");
  const [currentGalleryId, setCurrentGalleryId] = useState<string | null>(null);
  const [currentKnowledge, setCurrentKnowledge] = useState<BreedKnowledge | null>(null);
  const [selectedGalleryEntry, setSelectedGalleryEntry] = useState<GalleryEntry | null>(null);
  const [knowledgeCache, setKnowledgeCache] = useState<Record<string, BreedKnowledge>>({});

  useEffect(() => {
    AsyncStorage.getItem(GALLERY_STORAGE_KEY).then((data) => {
      if (data) {
        try {
          const saved: GalleryEntry[] = JSON.parse(data);
          setGallery(saved);
          rescuePhotos(saved);
        } catch {}
      }
    });
  }, []);

  // Move any photo still in temporary storage before iOS deletes it.
  const rescuePhotos = async (entries: GalleryEntry[]) => {
    for (const entry of entries) {
      const uri = await rescuePhoto(entry.uri, entry.id);
      if (!uri) continue;
      setGallery((prev) => {
        const next = prev.map((e) => (e.id === entry.id ? { ...e, uri } : e));
        AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const addToGallery = useCallback(async (entry: GalleryEntry) => {
    setGallery((prev) => {
      const next = [entry, ...prev];
      AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const removeFromGallery = useCallback(async (id: string) => {
    setGallery((prev) => {
      const next = prev.filter((e) => e.id !== id);
      AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateDogName = useCallback(async (id: string, name: string) => {
    setGallery((prev) => {
      const next = prev.map((e) => (e.id === id ? { ...e, dogName: name } : e));
      AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateVoicePersona = useCallback(async (id: string, persona: string) => {
    setGallery((prev) => {
      const next = prev.map((e) => (e.id === id ? { ...e, voicePersona: persona } : e));
      AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const cacheKnowledge = useCallback((breed: string, knowledge: BreedKnowledge) => {
    setKnowledgeCache((prev) => ({ ...prev, [breed]: knowledge }));
  }, []);

  return (
    <AppContext.Provider
      value={{
        gallery,
        addToGallery,
        removeFromGallery,
        updateDogName,
        updateVoicePersona,
        currentGalleryId,
        setCurrentGalleryId,
        currentScan,
        setCurrentScan,
        currentPhotoUri,
        setCurrentPhotoUri,
        currentDogName,
        setCurrentDogName,
        currentKnowledge,
        setCurrentKnowledge,
        selectedGalleryEntry,
        setSelectedGalleryEntry,
        knowledgeCache,
        cacheKnowledge,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
