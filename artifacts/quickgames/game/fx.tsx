// The "juice": particle bursts, shock waves, score pop-ups, the neon trail, speed lines and flashes.
// Bursts and pop-ups are created once and reused, and run on the phone's own animation engine,
// so a big explosion never makes the game stutter.
import React, { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { NATIVE, Txt } from '../ui/kit';
import { place } from './place';

const GLOW = require('../assets/fx/glow.png');
const TRAIL_BEAD = require('../assets/fx/trail.png');
const STREAK = require('../assets/fx/streak.png');
const RING = require('../assets/fx/ring.png');
const VIGNETTE = require('../assets/fx/vignette.png');

const run = (v: Animated.Value, duration: number, easing = Easing.out(Easing.quad)) => {
  v.stopAnimation();
  v.setValue(0);
  Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: NATIVE }).start();
};

// ───────────────────── Particle bursts ─────────────────────

const PARTICLES = 18;
const BURSTS = 6;

type BurstHandle = { fire(x: number, y: number, colors: string[], power: number): void };

const Burst = forwardRef<BurstHandle, { seed: number }>(function Burst({ seed }, ref) {
  const wrap = useRef<View>(null);
  const t = useRef(new Animated.Value(1)).current;
  const [colors, setColors] = useState<string[]>(['#FFFFFF']);

  const parts = useMemo(
    () =>
      Array.from({ length: PARTICLES }, (_, i) => {
        const wob = Math.sin((i + 1) * 12.9898 * (seed + 1)) * 43758.5453;
        const r = wob - Math.floor(wob);
        const a = (i / PARTICLES) * Math.PI * 2 + r * 0.5;
        const far = 46 + r * 84 + (i % 3) * 16;
        const size = i % 4 === 0 ? 54 : 26 + r * 20;
        // fly out, then sag a little under gravity
        const fall = (p: number) => Math.sin(a) * far * p + 46 * p * p;
        return {
          size,
          x: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * far] }),
          y: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, fall(0.25), fall(0.5), fall(0.75), fall(1)] }),
          scale: t.interpolate({ inputRange: [0, 0.14, 1], outputRange: [0.5, 1.25, 0.1] }),
        };
      }),
    [seed, t],
  );
  const fade = useMemo(() => t.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 0.95, 0] }), [t]);

  useImperativeHandle(ref, () => ({
    fire(x, y, next, power) {
      setColors(next);
      place(wrap.current, x, y, 0, power);
      run(t, 620);
    },
  }), [t]);

  return (
    <View ref={wrap} style={styles.point}>
      {parts.map((p, i) => (
        <Animated.Image
          key={i}
          source={GLOW}
          style={{
            position: 'absolute', width: p.size, height: p.size, left: -p.size / 2, top: -p.size / 2,
            tintColor: colors[i % colors.length], opacity: fade,
            transform: [{ translateX: p.x }, { translateY: p.y }, { scale: p.scale }],
          }}
        />
      ))}
    </View>
  );
});

type WaveHandle = { fire(x: number, y: number, color: string, size: number): void };

/** Ring of light that races outwards. */
const Wave = forwardRef<WaveHandle>(function Wave(_, ref) {
  const wrap = useRef<View>(null);
  const t = useRef(new Animated.Value(1)).current;
  const [color, setColor] = useState('#FFFFFF');
  useImperativeHandle(ref, () => ({
    fire(x, y, c, size) {
      setColor(c);
      place(wrap.current, x, y, 0, size / 200);
      run(t, 480);
    },
  }), [t]);
  return (
    <View ref={wrap} style={styles.point}>
      <Animated.Image
        source={RING}
        style={{
          position: 'absolute', width: 200, height: 200, left: -100, top: -100, tintColor: color,
          opacity: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.95, 0.8, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }) }],
        }}
      />
    </View>
  );
});

// ───────────────────── Score pop-ups ─────────────────────

const POPUPS = 5;
const RISE = 62; // how far a message floats up
type Pop = { text: string; sub?: string; color: string; size: number };
type PopHandle = { show(x: number, y: number, p: Pop): void };

const Popup = forwardRef<PopHandle>(function Popup(_, ref) {
  const wrap = useRef<View>(null);
  const t = useRef(new Animated.Value(1)).current;
  const [p, setP] = useState<Pop>({ text: '', color: '#FFFFFF', size: 20 });
  useImperativeHandle(ref, () => ({
    show(x, y, next) {
      setP(next);
      place(wrap.current, x, y);
      run(t, next.size > 22 ? 950 : 620, Easing.linear);
    },
  }), [t]);
  return (
    <View ref={wrap} style={styles.point}>
      <Animated.View
        style={{
          position: 'absolute', width: 340, left: -170, top: -34, alignItems: 'center',
          opacity: t.interpolate({ inputRange: [0, 0.06, 0.72, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -RISE] }) },
            { scale: t.interpolate({ inputRange: [0, 0.12, 0.24, 1], outputRange: [0.4, 1.22, 1, 1] }) },
          ],
        }}
      >
        <Txt v="display" size={p.size} color={p.color} center allowFontScaling={false} numberOfLines={1} style={styles.popText}>
          {p.text}
        </Txt>
        {p.sub ? (
          <Txt v="display" size={p.size * 0.66} color="#FFFFFF" center allowFontScaling={false} numberOfLines={1} style={[styles.popText, { marginTop: -4 }]}>
            {p.sub}
          </Txt>
        ) : null}
      </Animated.View>
    </View>
  );
});

// ───────────────────── All together ─────────────────────

export type FxHandle = {
  burst(x: number, y: number, colors: string[], power?: number): void;
  wave(x: number, y: number, color: string, size?: number): void;
  pop(x: number, y: number, p: Pop): void;
};

export const Fx = React.memo(
  forwardRef<FxHandle, { width: number; top: number }>(function Fx({ width, top }, ref) {
    const bursts = useRef<(BurstHandle | null)[]>([]);
    const waves = useRef<(WaveHandle | null)[]>([]);
    const pops = useRef<(PopHandle | null)[]>([]);
    const next = useRef({ b: 0, w: 0, p: 0 });
    const last = useRef({ t: 0, x: 0, y: 0 });
    useImperativeHandle(ref, () => ({
      burst(x, y, colors, power = 1) { bursts.current[next.current.b++ % BURSTS]?.fire(x, y, colors, power); },
      wave(x, y, color, size = 200) { waves.current[next.current.w++ % 3]?.fire(x, y, color, size); },
      pop(x, y, p) {
        // keep the whole message on screen, and never print one big message over another
        const half = Math.min(width / 2, p.size * p.text.length * 0.3 + 12);
        const at = Math.max(half, Math.min(width - half, x));
        y = Math.max(top + RISE + (p.sub ? 30 : 22), y); // it floats up, but never over the score
        if (p.size > 20) {
          const l = last.current;
          const now = Date.now();
          if (now - l.t < 600 && Math.abs(at - l.x) < 190 && Math.abs(y - l.y) < 50) y = l.y + 52;
          last.current = { t: now, x: at, y };
        }
        pops.current[next.current.p++ % POPUPS]?.show(at, y, p);
      },
    }), [width, top]);
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {[0, 1, 2].map((i) => <Wave key={i} ref={(r) => { waves.current[i] = r; }} />)}
        {Array.from({ length: BURSTS }, (_, i) => <Burst key={i} seed={i} ref={(r) => { bursts.current[i] = r; }} />)}
        {Array.from({ length: POPUPS }, (_, i) => <Popup key={i} ref={(r) => { pops.current[i] = r; }} />)}
      </View>
    );
  }),
);

// ───────────────────── Neon trail ─────────────────────

const TRAIL = 17;
const CORE = 9; // the nearest beads get a white-hot centre
const TRAIL_STEP = 11; // points between beads
const TRAIL_LAG = 24; // ms between beads
const BEAD_W = 22; // exactly two steps, so neighbouring beads overlap perfectly
const BEAD_H = 44;

export type TrailHandle = {
  /** x and y are the back of the ride. `boost` is 0 to 1. */
  push(now: number, x: number, y: number, boost: number): void;
  reset(): void;
};

/** A ribbon of light that bends to follow wherever the ride has just been. */
export const Trail = React.memo(
  forwardRef<TrailHandle, { color: string }>(function Trail({ color }, ref) {
    const nodes = useRef<(Image | null)[]>([]);
    const core = useRef<(Image | null)[]>([]);
    const log = useRef<{ t: number; x: number; y: number }[]>([]);
    useImperativeHandle(ref, () => ({
      reset() { log.current = []; },
      push(now, x, y, boost) {
        const h = log.current;
        h.push({ t: now, x, y });
        while (h.length > 2 && h[1].t < now - TRAIL * TRAIL_LAG - 50) h.shift();
        let j = h.length - 1;
        let px = x, py = y;
        for (let i = 0; i < TRAIL; i++) {
          const at = now - i * TRAIL_LAG;
          while (j > 0 && h[j].t > at) j--;
          const p = h[j];
          const q = h[Math.min(j + 1, h.length - 1)];
          const u = q.t > p.t ? Math.max(0, Math.min(1, (at - p.t) / (q.t - p.t))) : 0;
          const bx = p.x + (q.x - p.x) * u - i * TRAIL_STEP;
          const by = p.y + (q.y - p.y) * u;
          const run = Math.max(4, px - bx), rise = py - by;
          const slope = i ? (Math.atan2(rise, run) * 180) / Math.PI : 0;
          const reach = i ? Math.max(1, Math.hypot(run, rise) / TRAIL_STEP) : 1;
          const f = 1 - i / TRAIL;
          const thick = (0.55 + 0.75 * boost) * f ** 0.65 + 0.06;
          place(nodes.current[i], bx, by, slope, reach, thick, f * (0.72 + 0.28 * boost));
          if (i < CORE) place(core.current[i], bx, by, slope, reach, thick * 0.34, (1 - i / CORE) * 0.95);
          px = bx; py = by;
        }
      },
    }), []);
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: TRAIL }, (_, i) => <Image key={i} ref={(r) => { nodes.current[i] = r; }} source={TRAIL_BEAD} resizeMode="stretch" style={[styles.bead, { tintColor: color }]} />)}
        {Array.from({ length: CORE }, (_, i) => <Image key={`c${i}`} ref={(r) => { core.current[i] = r; }} source={TRAIL_BEAD} resizeMode="stretch" style={styles.bead} />)}
      </View>
    );
  }),
);

// ───────────────────── Speed lines ─────────────────────

const LINES = Array.from({ length: 10 }, (_, i) => {
  const r = (n: number) => { const v = Math.sin((i + 1) * n) * 43758.5453; return v - Math.floor(v); };
  return { y: 0.06 + ((i * 0.618) % 1) * 0.86, speed: 1.9 + r(12.99) * 2.1, len: 70 + r(78.23) * 120, phase: r(37.7) * 1000, alpha: 0.14 + r(4.14) * 0.24 };
});

export type LinesHandle = { move(distance: number, boost: number): void };

export const SpeedLines = React.memo(
  forwardRef<LinesHandle, { width: number; top: number; bottom: number }>(function SpeedLines({ width, top, bottom }, ref) {
    const nodes = useRef<(Image | null)[]>([]);
    useImperativeHandle(ref, () => ({
      move(distance, boost) {
        LINES.forEach((l, i) => {
          const loop = width + 420;
          const x = width + 200 - ((distance * l.speed + l.phase) % loop);
          place(nodes.current[i], x, top + (bottom - top) * l.y, 0, (l.len / 128) * (1 + boost), 1, Math.min(0.75, l.alpha * (1 + boost * 1.4)));
        });
      },
    }), [width, top, bottom]);
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {LINES.map((_, i) => <Image key={i} ref={(r) => { nodes.current[i] = r; }} source={STREAK} style={styles.line} />)}
      </View>
    );
  }),
);

// ───────────────────── Edges of the screen ─────────────────────

export type Mood = 'fire' | 'slow' | null;
export type FlashHandle = { near(): void; hurt(): void; tick(): void; bright(): void; mood(m: Mood): void };

export const Edges = React.memo(
  forwardRef<FlashHandle, { calm: boolean }>(function Edges({ calm }, ref) {
    const near = useRef(new Animated.Value(0)).current;
    const hurt = useRef(new Animated.Value(0)).current;
    const white = useRef(new Animated.Value(0)).current;
    const fire = useRef(new Animated.Value(0)).current;
    const slow = useRef(new Animated.Value(0)).current;
    useImperativeHandle(ref, () => {
      const flash = (v: Animated.Value, peak: number, ms: number) => {
        v.stopAnimation();
        v.setValue(calm ? peak * 0.4 : peak);
        Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
      };
      const ease = (v: Animated.Value, to: number) => Animated.timing(v, { toValue: to, duration: 350, useNativeDriver: NATIVE }).start();
      return {
        near: () => flash(near, 0.75, 380),
        hurt: () => flash(hurt, 0.95, 620),
        tick: () => flash(hurt, 0.5, 700),
        bright: () => flash(white, 0.7, 420),
        // a steady glow round the screen while FIRE or SLOW-MO is running
        mood: (m) => { ease(fire, m === 'fire' ? 0.5 : 0); ease(slow, m === 'slow' ? 0.5 : 0); },
      };
    }, [calm, near, hurt, white, fire, slow]);
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={VIGNETTE} resizeMode="stretch" style={[styles.full, { tintColor: '#02040F', opacity: 0.62 }]} />
        <Animated.Image source={VIGNETTE} resizeMode="stretch" style={[styles.full, { tintColor: '#FF6A1F', opacity: fire }]} />
        <Animated.Image source={VIGNETTE} resizeMode="stretch" style={[styles.full, { tintColor: '#3D8BFF', opacity: slow }]} />
        <Animated.Image source={VIGNETTE} resizeMode="stretch" style={[styles.full, { tintColor: '#3DF3FF', opacity: near }]} />
        <Animated.Image source={VIGNETTE} resizeMode="stretch" style={[styles.full, { tintColor: '#FF1F4B', opacity: hurt }]} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: white }]} />
      </View>
    );
  }),
);

/** Soft dark oval that grounds whatever floats above it. */
export const Shadow = React.memo(
  forwardRef<Image, { size: number }>(function Shadow({ size }, ref) {
    return <Image ref={ref} source={GLOW} style={{ position: 'absolute', left: -size / 2, top: -size / 2, width: size, height: size, tintColor: '#02030C' }} />;
  }),
);

const styles = StyleSheet.create({
  point: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  full: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  bead: { position: 'absolute', left: -BEAD_W / 2, top: -BEAD_H / 2, width: BEAD_W, height: BEAD_H },
  line: { position: 'absolute', left: -64, top: -3, width: 128, height: 5 },
  popText: { textShadowColor: 'rgba(4,6,24,0.85)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4, paddingVertical: 3, paddingHorizontal: 8 },
});
