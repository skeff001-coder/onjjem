import React, { useState } from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet, Linking, LayoutChangeEvent } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Stop, Rect, Path, Ellipse, Line, Polygon, ClipPath, G } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";

// Product previews drawn on the phone with the user's own photo: no template
// images, no server, no cost per scan. Each scene is laid out on a fixed-size
// "studio" and then scaled to fit the card.

interface ProductMockupProps {
  photoUri: string | null;
  /** A photo of the same breed, shown if the dog's own photo is gone. */
  sampleUri?: string | null;
}

const PRODUCTS = {
  mug: { label: "Magic Mug", price: "£13.99", url: "https://onjjem.com/product/photo-mugs" },
  magnet: { label: "Fridge Magnet", price: "From £6.99", url: "https://onjjem.com/product/photo-magnets" },
  canvas: { label: "Eco Canvas", price: "From £16.99", url: "https://onjjem.com/product/eco-rolled-canvas" },
} as const;

// ── Bending the photo ──

interface Slice {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Which part of the square photo (0 to 1, left to right) this strip shows. */
  from: number;
  to: number;
}

const SRC = 200;

/**
 * The photo as a square of the given size, zoomed in a little so that a white
 * border on the saved picture (usually deepest at the bottom) is cropped away.
 */
function Photo({ uri, size }: { uri: string; size: number }) {
  return (
    <View style={{ width: size, height: size, overflow: "hidden" }}>
      <Image
        source={{ uri }}
        resizeMode="cover"
        fadeDuration={0}
        style={{ position: "absolute", width: size * 1.2, height: size * 1.2, left: -size * 0.1, top: -size * 0.072 }}
      />
    </View>
  );
}

/**
 * Lays the photo out as narrow upright strips, each squeezed and shifted on its
 * own, which is how it can wrap round a mug or lean away on a canvas.
 */
function PhotoStrips({ uri, slices }: { uri: string; slices: Slice[] }) {
  return (
    <>
      {slices.map((s, i) => {
        const a = s.from * SRC;
        const sx = s.w / ((s.to - s.from) * SRC);
        const sy = s.h / SRC;
        const last = i === slices.length - 1;
        return (
          <View
            key={i}
            style={{ position: "absolute", left: s.x, top: s.y, width: s.w + (last ? 0 : 0.7), height: s.h, overflow: "hidden" }}
          >
            <View
              style={{
                position: "absolute",
                width: SRC,
                height: SRC,
                left: -SRC / 2 - (a - SRC / 2) * sx,
                top: -SRC / 2 + (SRC / 2) * sy,
                transform: [{ scaleX: sx }, { scaleY: sy }],
              }}
            >
              <Photo uri={uri} size={SRC} />
            </View>
          </View>
        );
      })}
    </>
  );
}

/** Draws a scene at its design size, then scales it to the width available. */
function Studio({ w, h, children }: { w: number; h: number; children: React.ReactNode }) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const k = width / w;
  return (
    <View onLayout={onLayout} style={{ width: "100%", aspectRatio: w / h, borderRadius: 18, overflow: "hidden" }}>
      {width > 0 && (
        <View
          style={{ position: "absolute", left: (width - w) / 2, top: (h * k - h) / 2, width: w, height: h, transform: [{ scale: k }] }}
        >
          {children}
        </View>
      )}
    </View>
  );
}

const layer = (w: number, h: number) => ({ width: w, height: h, style: { position: "absolute" as const, left: 0, top: 0 } });

// ── Magic Mug ──

// Front of the mug: x 78..238, rim at y 62, base at y 228.
const MUG_SLICES: Slice[] = (() => {
  const count = 28;
  const centre = 158;
  const half = 68;
  const spread = 1.2; // radians of the mug's surface the photo covers each side
  return Array.from({ length: count }, (_, i) => {
    const t0 = -spread + (2 * spread * i) / count;
    const t1 = -spread + (2 * spread * (i + 1)) / count;
    const x0 = centre + (half * Math.sin(t0)) / Math.sin(spread);
    const x1 = centre + (half * Math.sin(t1)) / Math.sin(spread);
    const dip = 11 * Math.cos((t0 + t1) / 2); // the print curves like the rim does
    return { x: x0, y: 82 + dip, w: x1 - x0, h: 122, from: i / count, to: (i + 1) / count };
  });
})();

// Smooth curved top and bottom for the print, laid over the ends of the strips.
const printEdge = (y: number) =>
  Array.from({ length: 25 }, (_, i) => {
    const x = 89 + (138 * i) / 24;
    const t = Math.asin(Math.max(-1, Math.min(1, ((x - 158) / 68) * Math.sin(1.2))));
    return `${x.toFixed(1)} ${(y + 11 * Math.cos(t)).toFixed(1)}`;
  });
const TOP_MASK = `M${printEdge(76).join(" L")} L${printEdge(85).reverse().join(" L")} Z`;
const BOTTOM_MASK = `M${printEdge(201).join(" L")} L${printEdge(212).reverse().join(" L")} Z`;

const MUG_BODY = "M78 62 L78 212 C78 226 114 238 158 238 C202 238 238 226 238 212 L238 62 Z";

function MugScene({ uri }: { uri: string }) {
  const L = layer(340, 270);
  return (
    <Studio w={340} h={270}>
      <Svg {...L}>
        <Defs>
          <LinearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#f4efe8" />
            <Stop offset="0.72" stopColor="#e3dbd0" />
            <Stop offset="0.73" stopColor="#c7a67f" />
            <Stop offset="1" stopColor="#a98760" />
          </LinearGradient>
          <RadialGradient id="shadow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#000" stopOpacity="0.5" />
            <Stop offset="1" stopColor="#000" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="handle" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#4a4f5c" />
            <Stop offset="0.5" stopColor="#1b1e26" />
            <Stop offset="1" stopColor="#090a0d" />
          </LinearGradient>
          <LinearGradient id="body" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#0c0d11" />
            <Stop offset="0.28" stopColor="#3a3f4c" />
            <Stop offset="0.6" stopColor="#20232c" />
            <Stop offset="1" stopColor="#07080a" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="340" height="270" fill="url(#wall)" />
        <Ellipse cx="172" cy="234" rx="128" ry="20" fill="url(#shadow)" />
        {/* handle */}
        <Path d="M232 88 C300 76 302 188 232 196" stroke="url(#handle)" strokeWidth="21" strokeLinecap="round" fill="none" />
        <Path d="M240 85 C292 82 298 150 274 174" stroke="#fff" strokeOpacity="0.28" strokeWidth="3" strokeLinecap="round" fill="none" />
        <Path d={MUG_BODY} fill="url(#body)" />
      </Svg>

      <PhotoStrips uri={uri} slices={MUG_SLICES} />

      <Svg {...L}>
        <Defs>
          <LinearGradient id="round" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#000" stopOpacity="0.85" />
            <Stop offset="0.14" stopColor="#000" stopOpacity="0.25" />
            <Stop offset="0.24" stopColor="#fff" stopOpacity="0.22" />
            <Stop offset="0.34" stopColor="#000" stopOpacity="0" />
            <Stop offset="0.74" stopColor="#000" stopOpacity="0.08" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.8" />
          </LinearGradient>
          <LinearGradient id="edge" x1="78" y1="0" x2="238" y2="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#0c0d11" />
            <Stop offset="0.28" stopColor="#3a3f4c" />
            <Stop offset="0.6" stopColor="#20232c" />
            <Stop offset="1" stopColor="#07080a" />
          </LinearGradient>
          <LinearGradient id="tea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3b2314" />
            <Stop offset="1" stopColor="#8a5a34" />
          </LinearGradient>
        </Defs>
        <Path d={TOP_MASK} fill="url(#edge)" />
        <Path d={BOTTOM_MASK} fill="url(#edge)" />
        {/* curve the light over the print and the ceramic together */}
        <Path d="M78 62 C78 72 114 80 158 80 C202 80 238 72 238 62 L238 212 C238 226 202 238 158 238 C114 238 78 226 78 212 Z" fill="url(#round)" />
        <Rect x="101" y="88" width="7" height="118" rx="3.5" fill="#fff" opacity="0.28" />
        <Rect x="113" y="94" width="3" height="106" rx="1.5" fill="#fff" opacity="0.18" />
        {/* rim and drink */}
        <Ellipse cx="158" cy="62" rx="80" ry="18" fill="#2b2f3a" />
        <Ellipse cx="158" cy="62" rx="72" ry="13.5" fill="#0b0c10" />
        <Ellipse cx="158" cy="65" rx="65" ry="9.5" fill="url(#tea)" />
        <Path d="M80 61 C84 38 232 38 236 61" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.6" fill="none" />
        <Path d="M84 70 C112 84 204 84 232 70" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" fill="none" />
        {/* steam */}
        <Path d="M132 52 C116 38 146 28 132 8" stroke="#fff" strokeOpacity="0.85" strokeWidth="7" strokeLinecap="round" fill="none" />
        <Path d="M164 50 C182 34 148 22 166 4" stroke="#fff" strokeOpacity="0.7" strokeWidth="9" strokeLinecap="round" fill="none" />
        <Path d="M190 54 C178 44 200 34 190 20" stroke="#fff" strokeOpacity="0.55" strokeWidth="5" strokeLinecap="round" fill="none" />
      </Svg>
    </Studio>
  );
}

// ── Fridge Magnet ──

function MagnetScene({ uri }: { uri: string }) {
  const L = layer(170, 200);
  return (
    <Studio w={170} h={200}>
      <Svg {...L}>
        <Defs>
          <LinearGradient id="steel" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#aeb4bb" />
            <Stop offset="0.35" stopColor="#e4e7ea" />
            <Stop offset="0.6" stopColor="#c3c8ce" />
            <Stop offset="1" stopColor="#9aa1a9" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="170" height="200" fill="url(#steel)" />
        {/* brush marks */}
        {Array.from({ length: 66 }, (_, i) => (
          <Line
            key={i}
            x1={(i * 37) % 50 - 20}
            x2={130 + ((i * 53) % 70)}
            y1={i * 3 + 1}
            y2={i * 3 + 1}
            stroke={i % 2 ? "#fff" : "#6d747c"}
            strokeOpacity={0.14 + ((i * 7) % 5) * 0.05}
            strokeWidth="0.8"
          />
        ))}
        {/* soft shadow, built up in layers */}
        {[10, 8, 6, 4, 2].map((g) => (
          <Rect key={g} x={30 - g / 2} y={48 - g / 2} width={122 + g} height={122 + g} rx={14 + g / 2} fill="#1d232b" opacity="0.09" />
        ))}
        {/* thickness of the block */}
        <Rect x="27" y="42" width="122" height="122" rx="13" fill="#8b6a46" />
        <Rect x="25" y="39" width="122" height="122" rx="13" fill="#c9a57a" />
      </Svg>

      <View style={{ position: "absolute", left: 23, top: 36, width: 122, height: 122, borderRadius: 13, overflow: "hidden", backgroundColor: "#fff" }}>
        <Photo uri={uri} size={122} />
      </View>

      <Svg {...L}>
        <Defs>
          <LinearGradient id="gloss" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.5" />
            <Stop offset="0.42" stopColor="#fff" stopOpacity="0.12" />
            <Stop offset="0.43" stopColor="#fff" stopOpacity="0" />
            <Stop offset="1" stopColor="#fff" stopOpacity="0.08" />
          </LinearGradient>
          <LinearGradient id="bevel" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0.95" />
            <Stop offset="0.5" stopColor="#fff" stopOpacity="0.25" />
            <Stop offset="1" stopColor="#000" stopOpacity="0.5" />
          </LinearGradient>
        </Defs>
        <Rect x="23" y="36" width="122" height="122" rx="13" fill="url(#gloss)" />
        <Rect x="25.5" y="38.5" width="117" height="117" rx="11" fill="none" stroke="url(#bevel)" strokeWidth="5" />
      </Svg>
    </Studio>
  );
}

// ── Eco Canvas ──

// Front face corners: the right-hand edge is nearer, the left leans away.
const FACE = "38,42 136,30 136,172 38,160";

const CANVAS_SLICES: Slice[] = Array.from({ length: 28 }, (_, i) => {
  const count = 28;
  const mid = (i + 0.5) / count;
  return { x: 38 + (98 * i) / count, y: 42 - 12 * mid, w: 98 / count, h: 118 + 24 * mid, from: i / count, to: (i + 1) / count };
});

function CanvasScene({ uri }: { uri: string }) {
  const L = layer(170, 200);
  return (
    <Studio w={170} h={200}>
      <Svg {...L}>
        <Defs>
          <LinearGradient id="plaster" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#f7f3ec" />
            <Stop offset="1" stopColor="#d9d1c4" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="170" height="200" fill="url(#plaster)" />
        {[0, 3, 6, 9].map((g) => (
          <Polygon key={g} points={`${38 + g},${48 + g} ${152 + g},${40 + g} ${152 + g},${176 + g} ${38 + g},${166 + g}`} fill="#3c3022" opacity="0.08" />
        ))}
      </Svg>

      <PhotoStrips uri={uri} slices={CANVAS_SLICES} />

      <Svg {...L}>
        <Defs>
          <ClipPath id="face">
            <Polygon points={FACE} />
          </ClipPath>
          <LinearGradient id="wood" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#d9b380" />
            <Stop offset="1" stopColor="#8d6535" />
          </LinearGradient>
          <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#000" stopOpacity="0.18" />
            <Stop offset="0.5" stopColor="#000" stopOpacity="0" />
            <Stop offset="1" stopColor="#fff" stopOpacity="0.12" />
          </LinearGradient>
        </Defs>
        {/* canvas weave */}
        <G clipPath="url(#face)">
          {Array.from({ length: 50 }, (_, i) => (
            <Line key={`v${i}`} x1={39 + i * 2} x2={39 + i * 2} y1="28" y2="174" stroke={i % 2 ? "#fff" : "#000"} strokeOpacity="0.05" strokeWidth="0.6" />
          ))}
          {Array.from({ length: 73 }, (_, i) => (
            <Line key={`h${i}`} x1="36" x2="138" y1={29 + i * 2} y2={29 + i * 2} stroke={i % 2 ? "#000" : "#fff"} strokeOpacity="0.045" strokeWidth="0.6" />
          ))}
        </G>
        <Polygon points={FACE} fill="url(#sheen)" />
        {/* the wooden side, with its grain and the fold of canvas along the front */}
        <Polygon points="136,30 152,39 152,168 136,172" fill="url(#wood)" />
        <Line x1="141" y1="34" x2="141" y2="170" stroke="#6f4d26" strokeOpacity="0.45" strokeWidth="1" />
        <Line x1="146.5" y1="37" x2="146.5" y2="169" stroke="#6f4d26" strokeOpacity="0.35" strokeWidth="0.8" />
        <Line x1="136.5" y1="30" x2="136.5" y2="172" stroke="#fff" strokeOpacity="0.8" strokeWidth="1.6" />
        <Line x1="38" y1="42" x2="136" y2="30" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.4" />
        <Line x1="38" y1="160" x2="136" y2="172" stroke="#5b4a35" strokeOpacity="0.7" strokeWidth="1.4" />
      </Svg>
    </Studio>
  );
}

// ── The section ──

export function ProductMockup({ photoUri, sampleUri }: ProductMockupProps) {
  const colors = useColors();
  // No photo of their own: show a labelled sample of the breed, never blank products.

  const card = (id: keyof typeof PRODUCTS, scene: React.ReactNode, style?: object) => {
    const p = PRODUCTS[id];
    return (
      <TouchableOpacity
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          Linking.openURL(p.url);
        }}
        activeOpacity={0.85}
        style={style}
        accessibilityRole="link"
        accessibilityLabel={`${p.label}, ${p.price}`}
      >
        {scene}
        <View style={styles.caption}>
          <Text style={[styles.cardLabel, { color: colors.foreground }]}>{p.label}</Text>
          <Text style={[styles.cardPrice, { color: colors.gold }]}>{p.price}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const sample = !photoUri;
  const uri = photoUri ?? sampleUri;
  if (!uri) return null;

  return (
    <View style={styles.container}>
      <Text style={[styles.heading, { color: colors.foreground }]}>See it as a gift</Text>
      <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
        {sample
          ? "Shown with a sample dog, because your own dog's saved photo couldn't be found. Scan them again to see them here."
          : "A preview. Save your photo to your phone, then tap a product to upload it at ONJJEM."}
      </Text>
      {card("mug", <MugScene uri={uri} />)}
      <View style={styles.row}>
        {card("magnet", <MagnetScene uri={uri} />, styles.half)}
        {card("canvas", <CanvasScene uri={uri} />, styles.half)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 20, paddingHorizontal: 4 },
  heading: { fontSize: 18, fontWeight: "800" },
  subheading: { fontSize: 12, marginTop: 2, marginBottom: 14 },
  row: { flexDirection: "row", gap: 12, marginTop: 12 },
  half: { flex: 1 },
  caption: { alignItems: "center", marginTop: 8 },
  cardLabel: { fontSize: 13, fontWeight: "700", textAlign: "center" },
  cardPrice: { fontSize: 13, fontWeight: "700", marginTop: 1 },
});
