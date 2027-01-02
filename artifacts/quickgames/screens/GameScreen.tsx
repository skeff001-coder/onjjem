// The game itself. The engine (game/engine.ts) decides what happens; this screen draws it.
//
// Every sprite is created once, when the screen opens, and then only moved about. Nothing is
// created or redrawn while you play, which is what keeps it smooth.
import React, { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { GestureResponderEvent, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ENEMY_ART, EnemySprite } from '../art/enemies';
import { Flame, GOAL_ART, GoalSprite, POWER_ART, PowerOrb, PowerRing, RocketShot, ShieldBubble, type PowerId } from '../art/items';
import { RIDE_ART, RIDE_CX, RIDE_CY, RIDE_W, RideSprite } from '../art/rides';
import type { EnemyId, GoalId } from '../game/catalog';
import { BLITZ_MS, Engine, FIRE_LEN, GOAL_SLOTS, OBSTACLE_SLOTS, ORBS, ROCKET_SLOTS, TWIN_DX, VARIANTS, type GameEvent } from '../game/engine';
import { Edges, Fx, Shadow, SpeedLines, Trail, type FlashHandle, type FxHandle, type LinesHandle, type TrailHandle } from '../game/fx';
import { Hud, type HudState } from '../game/Hud';
import { ContinueCard, OverCard, StartCard } from '../game/Overlays';
import { park, place } from '../game/place';
import { groundHeight, Scene, type SceneHandle } from '../game/Scene';
import { changeCredits, loadCredits, spendGame } from '../lib/credits';
import { buzz } from '../lib/haptics';
import type { ScreenProps } from '../types';

const RIDE_SIZE = 100; // width of the ride on screen
const K = RIDE_SIZE / RIDE_W; // drawing units to points
const DRAG = 1.3; // the ride moves a bit further than the finger, so you never have to stretch

// 30-second games are a fair fight: same start for everyone, nothing used from your own stock.
const BLITZ_SHIELDS = 3;

// ── Sprites ──

const ENEMY_SIZE = 150;
const EU = ENEMY_SIZE / 168;

const EnemySlot = React.memo(
  forwardRef<View, { enemy: EnemyId; variant: number }>(function EnemySlot({ enemy, variant }, ref) {
    const { hit } = ENEMY_ART[enemy];
    return (
      <View ref={ref} style={[styles.box, { left: -ENEMY_SIZE / 2, top: -ENEMY_SIZE / 2, width: ENEMY_SIZE, height: ENEMY_SIZE }]}>
        <View style={{ position: 'absolute', left: ENEMY_SIZE / 2 + 5, top: ENEMY_SIZE / 2 + hit.r * EU * 1.02, opacity: 0.5, transform: [{ scaleY: 0.34 }] }}><Shadow size={hit.r * EU * 3.1} /></View>
        <View style={{ position: 'absolute', left: ENEMY_SIZE / 2 - (hit.x + 8) * EU, top: ENEMY_SIZE / 2 - (hit.y + 12) * EU }}>
          <EnemySprite enemy={enemy} variant={variant} size={ENEMY_SIZE} />
        </View>
      </View>
    );
  }),
);

const GOAL_SIZE = 56;
const GoalSlot = React.memo(
  forwardRef<View, { goal: GoalId }>(function GoalSlot({ goal }, ref) {
    return <View ref={ref} style={[styles.box, { left: -GOAL_SIZE / 2, top: -GOAL_SIZE / 2 }]}><GoalSprite goal={goal} size={GOAL_SIZE} /></View>;
  }),
);

const ORB_SIZE = 98;
const OrbSlot = React.memo(
  forwardRef<View, { power: PowerId; ring: (v: View | null) => void }>(function OrbSlot({ power, ring }, ref) {
    return (
      <View ref={ref} style={[styles.box, { left: -ORB_SIZE / 2, top: -ORB_SIZE / 2 }]}>
        <PowerOrb power={power} size={ORB_SIZE} />
        <View ref={ring} style={styles.box}><PowerRing power={power} size={ORB_SIZE} /></View>
      </View>
    );
  }),
);

type Phase = 'ready' | 'play' | 'continue' | 'over';
const startHud = (e: Engine): HudState => ({ score: 0, lives: e.lives, shields: e.shields, rockets: e.rockets, combo: 0, power: null, time: e.o.blitz ? BLITZ_MS / 1000 : null });

export default function GameScreen({ route, navigation }: ScreenProps<'Game'>) {
  const { design, seed, target } = route.params;
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const safeTop = Math.max(insets.top, 10);
  const ground = groundHeight(H);
  const top = safeTop + 86; // clear of the score, the clock and the target
  const bottom = H - ground + 10;
  const ride = RIDE_ART[design.ride];
  const foe = ENEMY_ART[design.enemy];

  const blitz = useRef(route.params.blitz || !!target); // can change with "Play again"
  const timeUp = useRef(false);
  const restarting = useRef(false);

  const makeEngine = useCallback(
    (shields: number, rockets: number) => new Engine({ width: W, top, bottom, seed, shields, rockets, target, blitz: blitz.current }),
    [W, top, bottom, seed, target],
  );

  const engine = useRef<Engine>();
  if (!engine.current) engine.current = makeEngine(blitz.current ? BLITZ_SHIELDS : 0, 0);

  const [phase, setPhaseState] = useState<Phase>('ready');
  const phaseRef = useRef<Phase>('ready');
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const [hud, setHud] = useState<HudState>(() => startHud(engine.current!));
  const hudRef = useRef(hud);
  const [calm, setCalm] = useState(false); // "Reduce Motion" is on
  const calmRef = useRef(false);

  // what the player owned when this run started, to work out what has been used up
  const stock = useRef({ shields: 0, rockets: 0, continues: 0 });
  const continued = useRef(false);
  const loaded = useRef(false); // no launching until the saved shields and rockets are in
  const crash = useRef<ReturnType<typeof setTimeout>>();
  const played = useRef(''); // when this run ended

  // ── Things that move ──
  const scene = useRef<SceneHandle>(null);
  const fx = useRef<FxHandle>(null);
  const trail = useRef<TrailHandle>(null);
  const lines = useRef<LinesHandle>(null);
  const edges = useRef<FlashHandle>(null);
  const stage = useRef<View>(null);
  const player = useRef<View>(null);
  const jet = useRef<View>(null);
  const bubble = useRef<View>(null);
  const breath = useRef<View>(null);
  const twin = useRef<View>(null);
  const foes = useRef<(View | null)[]>([]);
  const foeShade = useRef<(Image | null)[]>([]);
  const goals = useRef<(View | null)[]>([]);
  const shots = useRef<(View | null)[]>([]);
  const orbs = useRef<Partial<Record<PowerId, View | null>>>({});
  const rings = useRef<Partial<Record<PowerId, View | null>>>({});
  const playerShade = useRef<Image>(null);
  const playerDrop = useRef<Image>(null);
  const shown = useRef(new Set<string>());
  const shake = useRef(0);
  const time = useRef(0);
  const scrolled = useRef(0);
  const powerId = useRef(0);
  const glow = useRef(0);
  const bubbleUntil = useRef(0); // the shield bubble only flashes up, so the ride is never hidden behind it

  // ── Saved shields and rockets ──
  const prepare = useCallback(async () => {
    loaded.current = false;
    const c = blitz.current ? null : await loadCredits();
    stock.current = { shields: c?.shields ?? 0, rockets: c?.rockets ?? 0, continues: c?.continueTokens ?? 0 };
    engine.current = makeEngine(c ? c.shields : BLITZ_SHIELDS, c ? c.rockets : 0);
    timeUp.current = false;
    continued.current = false;
    trail.current?.reset();
    hudRef.current = startHud(engine.current);
    setHud(hudRef.current);
    loaded.current = true;
  }, [makeEngine]);

  /** Take used shields and rockets off the saved total. Ones picked up in the game are used first. */
  const settle = useCallback(() => {
    if (blitz.current) return;
    const g = engine.current!;
    const s = stock.current;
    const shields = Math.min(s.shields, g.shields);
    const rockets = Math.min(s.rockets, g.rockets);
    const [ds, dr] = [s.shields - shields, s.rockets - rockets];
    if (!ds && !dr) return;
    s.shields = shields;
    s.rockets = rockets;
    changeCredits((c) => ({ shields: Math.max(0, c.shields - ds), rockets: Math.max(0, c.rockets - dr) })).catch(() => {});
  }, []);

  useEffect(() => { prepare(); }, [prepare]);
  useEffect(() => () => clearTimeout(crash.current), []);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { calmRef.current = v; setCalm(v); }).catch(() => {});
  }, []);

  // ── Reacting to what happened ──
  const react = useCallback((e: GameEvent) => {
    const g = engine.current!;
    const f = fx.current;
    const kick = (n: number) => { shake.current = Math.max(shake.current, n); };
    const clear = g.py - 40 > top + 92 ? g.py - 40 : g.py + 128; // above the ride, or below it near the top, never over it
    switch (e.t) {
      case 'near':
        buzz.tap();
        edges.current?.near();
        f?.burst(e.x, e.y, ['#FFFFFF', '#3DF3FF', ride.glow], 0.6);
        f?.pop(g.px + 34, clear, { text: `+${e.points} CLOSE CALL!`, sub: e.combo > 1 ? `COMBO x${e.combo}` : undefined, color: e.combo > 2 ? '#FFD23F' : '#5CF6FF', size: 22 + e.combo * 1.2 });
        break;
      case 'goal':
        buzz.light();
        f?.burst(e.x, e.y, GOAL_ART[design.goal].sparks, 0.5);
        f?.pop(e.x + 8, e.y - 20, { text: `+${e.points}`, color: GOAL_ART[design.goal].glow, size: 18 });
        break;
      case 'orb':
        buzz.medium();
        f?.burst(e.x, e.y, POWER_ART[e.kind].sparks, 0.95);
        f?.wave(e.x, e.y, POWER_ART[e.kind].glow, 240);
        f?.pop(e.x + 10, e.y - 34, { text: POWER_ART[e.kind].name, color: POWER_ART[e.kind].glow, size: 24 });
        if (e.kind === 'fire' || e.kind === 'slow') powerId.current += 1;
        if (e.kind === 'shield') bubbleUntil.current = time.current + 1300;
        break;
      case 'smash':
        buzz.medium();
        f?.burst(e.x, e.y, foe.sparks, 0.7 + e.r / 62);
        f?.wave(e.x, e.y, foe.sparks[0], e.r * 6.5);
        f?.pop(e.x, e.y - 14, { text: `+${e.points}`, color: '#FFFFFF', size: 20 });
        kick(8);
        break;
      case 'nuke':
        buzz.heavy();
        edges.current?.bright();
        f?.wave(e.x, e.y, '#FFE58A', W * 2.6);
        kick(17);
        break;
      case 'saved':
        buzz.heavy();
        f?.burst(e.x, e.y, e.by === 'shield' ? POWER_ART.shield.sparks : POWER_ART.twin.sparks, 1.05);
        f?.wave(g.px, g.py, e.by === 'shield' ? '#2BFFA0' : '#B06BFF', 260);
        f?.pop(g.px + 30, clear, { text: e.by === 'shield' ? 'SHIELD HIT!' : 'TWIN SAVED YOU!', color: e.by === 'shield' ? '#7CFFC8' : '#D9BBFF', size: 21 });
        kick(9);
        if (e.by === 'shield') bubbleUntil.current = time.current + 520;
        settle();
        break;
      case 'hit':
        buzz.heavy();
        edges.current?.hurt();
        f?.burst(e.x, e.y, ['#FFFFFF', '#FF4D6D', '#FF9F1C', ride.glow], 1.25);
        f?.burst(e.x, e.y, foe.sparks, 0.85);
        f?.wave(e.x, e.y, '#FF4D6D', 280);
        kick(16);
        break;
      case 'launch':
        buzz.light();
        settle();
        break;
      case 'beat':
        buzz.win();
        f?.burst(W * 0.3, top + 90, ['#FFD23F', '#FF4D8D', '#FFFFFF', '#3DF3FF'], 1.3);
        f?.burst(W * 0.7, top + 120, ['#2BFFA0', '#FFD23F', '#FFFFFF', '#8F5CFF'], 1.3);
        f?.pop(W / 2, top + 150, { text: 'YOU BEAT THEIR SCORE!', color: '#FFD23F', size: 25 });
        edges.current?.bright();
        break;
      case 'time':
        settle();
        timeUp.current = true;
        played.current = new Date().toISOString();
        edges.current?.mood(null);
        edges.current?.bright();
        buzz.win();
        f?.pop(W / 2, top + 190, { text: "TIME'S UP!", color: '#5CF6FF', size: 32 });
        crash.current = setTimeout(() => setPhase('over'), 650);
        break;
      case 'over': {
        settle();
        played.current = new Date().toISOString();
        edges.current?.mood(null);
        const more = !blitz.current && !continued.current && stock.current.continues > 0;
        if (!more) buzz.lose();
        // let the crash play out before covering it up
        crash.current = setTimeout(() => setPhase(more ? 'continue' : 'over'), 650);
        break;
      }
    }
  }, [W, design.goal, foe, ride.glow, setPhase, settle, top]);

  // ── Drawing one frame ──
  const draw = useCallback((dt: number) => {
    const g = engine.current!;
    const live = phaseRef.current === 'play';
    const t = (time.current += dt);
    if (!g.running) scrolled.current += dt * (live ? 0.05 : 0.075);
    const distance = g.distance + scrolled.current;
    const boost = Math.max(0, Math.min(1, (g.mult - 1) * 0.9 + Math.max(0, g.vx) * 0.7 + (g.onFire ? 0.4 : 0)));

    scene.current?.scroll(distance);
    lines.current?.move(distance, g.inSlowMo ? 0 : boost);

    shake.current *= Math.exp(-dt / 95);
    const s = calmRef.current ? 0 : shake.current;
    place(stage.current, s > 0.3 ? (Math.random() * 2 - 1) * s : 0, s > 0.3 ? (Math.random() * 2 - 1) * s : 0);

    // player
    const bob = live ? Math.sin(t * 0.005) * 1.5 : Math.sin(t * 0.0028) * 7;
    const y = g.py + bob;
    const dead = g.lives <= 0 && phaseRef.current !== 'continue';
    const blink = dead ? 0 : live && g.safe && g.now > 700 ? 0.35 + 0.65 * Math.abs(Math.sin(t * 0.013)) : 1;
    place(player.current, g.px, y, g.tilt, 1, 1 - Math.abs(g.tilt) / 260, blink);
    const puff = 0.8 + 0.13 * Math.sin(t * 0.05) + 0.1 * Math.sin(t * 0.113) + boost * 0.55;
    place(jet.current, (1 - puff) * 26, 0, 0, puff, 0.86 + 0.14 * Math.sin(t * 0.08));
    const guard = Math.max(0, Math.min(1, (bubbleUntil.current - t) / 420));
    place(bubble.current, 0, 0, 0, 1.16 - 0.16 * guard, undefined, guard * (0.9 + 0.1 * Math.sin(t * 0.02)));
    const gust = 0.96 + 0.07 * Math.sin(t * 0.04) + 0.05 * Math.sin(t * 0.091);
    place(breath.current, (gust - 1) * (FIRE_LEN / 2), 0, 0, gust, 0.94 + 0.12 * Math.sin(t * 0.063), g.onFire ? 1 : 0);
    const floor = H - ground * 0.66;
    const drop = Math.max(0, 1 - (floor - y) / (H * 0.72));
    place(playerShade.current, g.px, floor, 0, 1.25 + 0.5 * drop, 0.2 + 0.06 * drop, dead ? 0 : 0.4 + 0.6 * drop);
    place(playerDrop.current, g.px + 2, y + 25, g.tilt * 0.4, 1, 0.26, dead ? 0 : 0.55 * blink);
    // the trail flares up whenever you steer
    const swoosh = live ? Math.min(1, (Math.abs(g.vx) + Math.abs(g.vy)) * 1.9) : 0;
    glow.current += (swoosh - glow.current) * Math.min(1, dt / (swoosh > glow.current ? 60 : 380));
    trail.current?.push(t, g.px + (ride.jet.x - RIDE_CX) * K - 4, y + (ride.jet.y - RIDE_CY) * K, dead ? 0 : Math.min(1, 0.22 + boost * 0.5 + glow.current * 0.7));
    if (g.twin) { shown.current.add('wingman'); place(twin.current, g.px + TWIN_DX, g.twinY + bob, g.tilt * 0.8, 1, 1, 0.92); }
    else if (shown.current.delete('wingman')) park(twin.current); // not 'twin': that is the pick-up

    g.obstacles.forEach((q, i) => {
      const key = `f${i}`;
      if (q.on) {
        shown.current.add(key);
        const scale = (q.r * 1.1) / (foe.hit.r * EU);
        place(foes.current[i], q.x, q.y, Math.sin(g.clock * 0.0019 + q.sway) * foe.sway, scale);
        const d = Math.max(0, 1 - (floor - q.y) / (H * 0.72));
        place(foeShade.current[i], q.x, floor, 0, (q.r / 40) * (1.25 + 0.5 * d), (q.r / 40) * 0.24, 0.35 + 0.6 * d);
      } else if (shown.current.delete(key)) { park(foes.current[i]); park(foeShade.current[i]); }
    });

    g.goals.forEach((q, i) => {
      const key = `g${i}`;
      if (q.on) {
        shown.current.add(key);
        const spin = Math.cos(t * 0.0042 + i * 0.5);
        const flat = design.goal === 'coins' ? Math.sign(spin || 1) * Math.max(0.16, Math.abs(spin)) : 1 + 0.07 * spin;
        place(goals.current[i], q.x, q.y + Math.sin(t * 0.004 + i * 0.6) * 2.5, 0, flat, design.goal === 'coins' ? 1 : flat);
      } else if (shown.current.delete(key)) park(goals.current[i]);
    });

    for (const k of ORBS) {
      const o = g.orbs[k];
      if (o.on) {
        shown.current.add(k);
        place(orbs.current[k], o.x, o.y, 0, 1 + 0.05 * Math.sin(t * 0.007));
        place(rings.current[k], 0, 0, (t * 0.11) % 360);
      } else if (shown.current.delete(k)) park(orbs.current[k]);
    }

    g.shots.forEach((q, i) => {
      const key = `s${i}`;
      if (q.on) { shown.current.add(key); place(shots.current[i], q.x, q.y); }
      else if (shown.current.delete(key)) park(shots.current[i]);
    });
  }, [H, design.goal, foe, ground, ride]);

  const sync = useCallback(() => {
    const g = engine.current!;
    const p = hudRef.current;
    const kind = g.onFire ? 'fire' : g.inSlowMo ? 'slow' : null;
    const power = kind ? (p.power?.kind === kind && p.power.id === powerId.current ? p.power : { kind, ms: kind === 'fire' ? g.fireUntil - g.now : g.slowUntil - g.now, id: powerId.current } as const) : null;
    const time = g.o.blitz ? Math.ceil(g.timeLeft / 1000) : null;
    if (time !== p.time && time !== null && time <= 5 && time > 0) { buzz.tap(); edges.current?.tick(); }
    if (p.time !== time || p.score !== g.score || p.lives !== g.lives || p.shields !== g.shields || p.rockets !== g.rockets || p.combo !== g.combo || p.power !== power) {
      if (p.power?.kind !== power?.kind) edges.current?.mood(power ? power.kind : null);
      hudRef.current = { score: g.score, lives: g.lives, shields: g.shields, rockets: g.rockets, combo: g.combo, power, time };
      setHud(hudRef.current);
    }
  }, []);

  // ── The loop. Stops whenever another screen is on top. ──
  useEffect(() => {
    let id = 0;
    let last = 0;
    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      const g = engine.current!;
      if (phaseRef.current === 'play' && g.running) {
        g.step(dt);
        if (g.events.length) { const list = g.events; g.events = []; list.forEach(react); }
        sync();
      }
      draw(dt);
    };
    const go = () => { if (!id) { last = 0; id = requestAnimationFrame(frame); } };
    const halt = () => { cancelAnimationFrame(id); id = 0; };
    go();
    const offFocus = navigation.addListener('focus', go);
    const offBlur = navigation.addListener('blur', halt);
    return () => { halt(); offFocus(); offBlur(); };
  }, [draw, navigation, react, sync]);

  // ── Touch: drag from anywhere, so a finger never covers the ride ──
  const finger = useRef<{ id: string | number; x: number; y: number } | null>(null);
  const touchStart = (e: GestureResponderEvent) => {
    const c = e.nativeEvent.changedTouches[0];
    if (!c) return;
    if (phaseRef.current === 'ready') {
      if (!loaded.current) return;
      setPhase('play');
      engine.current!.start();
      buzz.medium();
    }
    if (!finger.current) finger.current = { id: c.identifier, x: c.pageX, y: c.pageY };
  };
  const touchMove = (e: GestureResponderEvent) => {
    const f = finger.current;
    if (!f) {
      // the steering finger was lifted but another is still down: carry on with that one
      const c = e.nativeEvent.changedTouches[0];
      if (c) finger.current = { id: c.identifier, x: c.pageX, y: c.pageY };
      return;
    }
    for (const c of Array.from(e.nativeEvent.changedTouches)) {
      if (c.identifier !== f.id) continue;
      engine.current!.drag((c.pageX - f.x) * DRAG, (c.pageY - f.y) * DRAG);
      f.x = c.pageX;
      f.y = c.pageY;
    }
  };
  const touchEnd = (e: GestureResponderEvent) => {
    for (const c of Array.from(e.nativeEvent.changedTouches)) if (finger.current?.id === c.identifier) finger.current = null;
  };

  // ── Buttons ──
  const home = useCallback(() => { settle(); navigation.reset({ index: 0, routes: [{ name: 'Home' }] }); }, [navigation, settle]);
  const fire = useCallback(() => { engine.current!.fireRocket(); }, []);
  // (each of these checks the phase first, so a double tap or a tap just as the clock runs out counts once)
  const again = async () => {
    if (phaseRef.current !== 'over' || !loaded.current || restarting.current) return;
    restarting.current = true;
    try {
      if (!target) {
        const used = await spendGame();
        if (!used) { navigation.navigate('Store'); return; }
        blitz.current = used === 'free';
      }
      await prepare();
      finger.current = null;
      setPhase('ready');
    } finally {
      restarting.current = false;
    }
  };
  const keepGoing = () => {
    if (phaseRef.current !== 'continue') return;
    continued.current = true;
    stock.current.continues -= 1;
    changeCredits((c) => ({ continueTokens: Math.max(0, c.continueTokens - 1) })).catch(() => {});
    finger.current = null;
    engine.current!.revive();
    setPhase('play');
  };
  const giveUp = useCallback(() => {
    if (phaseRef.current !== 'continue') return;
    buzz.lose();
    setPhase('over');
  }, [setPhase]);

  // ── All the sprites, created once ──
  const sprites = useMemo(() => (
    <>
      {Array.from({ length: OBSTACLE_SLOTS }, (_, i) => <Shadow key={`sh${i}`} ref={(v) => { foeShade.current[i] = v; }} size={130} />)}
      <Shadow ref={playerShade} size={130} />
      <Shadow ref={playerDrop} size={116} />
      {Array.from({ length: GOAL_SLOTS }, (_, i) => <GoalSlot key={`g${i}`} ref={(v) => { goals.current[i] = v; }} goal={design.goal} />)}
      {Array.from({ length: OBSTACLE_SLOTS }, (_, i) => <EnemySlot key={`f${i}`} ref={(v) => { foes.current[i] = v; }} enemy={design.enemy} variant={i % VARIANTS} />)}
      {ORBS.map((k) => <OrbSlot key={k} ref={(v) => { orbs.current[k] = v; }} ring={(v) => { rings.current[k] = v; }} power={k} />)}
      {Array.from({ length: ROCKET_SLOTS }, (_, i) => <View key={`s${i}`} ref={(v) => { shots.current[i] = v; }} style={[styles.box, { left: -42, top: -12 }]}><RocketShot width={56} /></View>)}
      <Trail ref={trail} color={ride.glow} />
      <View ref={twin} style={[styles.box, { left: -33, top: -26 }]}><RideSprite ride={design.ride} hero={design.hero} width={66} /></View>
      <View ref={player} style={[styles.box, { left: -RIDE_CX * K, top: -RIDE_CY * K, width: RIDE_SIZE, height: RIDE_SIZE * 0.7 }]}>
        {ride.jet.s ? <View ref={jet} style={[styles.box, { left: ride.jet.x * K - 50, top: ride.jet.y * K - 11 * ride.jet.s }]}><Flame kind="jet" width={54} height={22 * ride.jet.s} /></View> : null}
        <View ref={breath} style={[styles.box, { left: RIDE_SIZE - 8, top: RIDE_CY * K - 34, opacity: 0 }]}><Flame kind="dragon" width={FIRE_LEN} height={68} /></View>
        <RideSprite ride={design.ride} hero={design.hero} width={RIDE_SIZE} />
        <View ref={bubble} style={[styles.box, { left: -12, top: -14, opacity: 0 }]}><ShieldBubble width={RIDE_SIZE + 24} height={RIDE_SIZE * 0.7 + 30} /></View>
      </View>
    </>
  ), [design, ride]);

  // park everything that is not in play yet, before the first frame is shown
  useLayoutEffect(() => {
    foes.current.forEach(park);
    foeShade.current.forEach(park);
    goals.current.forEach(park);
    shots.current.forEach(park);
    ORBS.forEach((k) => park(orbs.current[k]));
    park(twin.current);
    draw(16);
  }, [draw]);

  return (
    <View style={styles.root}>
      <Scene ref={scene} world={design.world} width={W} height={H} />
      <View ref={stage} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <SpeedLines ref={lines} width={W} top={top - 40} bottom={bottom} />
        {sprites}
        <Fx ref={fx} width={W} top={top} />
      </View>
      <Edges ref={edges} calm={calm} />

      <View collapsable={false} style={StyleSheet.absoluteFill} onTouchStart={touchStart} onTouchMove={touchMove} onTouchEnd={touchEnd} onTouchCancel={touchEnd} />

      {phase === 'ready' ? <StartCard design={design} shields={hud.shields} rockets={hud.rockets} blitz={blitz.current} target={target} top={safeTop + 108} /> : null}
      <Hud hud={hud} top={safeTop} bottom={Math.max(insets.bottom, 8)} target={target} playing={phase === 'play'} onQuit={home} onFire={fire} />
      {phase === 'continue' ? <ContinueCard score={hud.score} onContinue={keepGoing} onEnd={giveUp} /> : null}
      {phase === 'over' ? (
        <OverCard
          name={design.name}
          score={hud.score}
          stats={engine.current.stats}
          target={target}
          blitz={blitz.current}
          timeUp={timeUp.current}
          onAgain={again}
          onChallenge={() => navigation.navigate('Share', { design, seed, score: engine.current!.mark, total: hud.score, beat: target && hud.score > target ? target : undefined })}
          onFame={() => navigation.navigate('HallOfFame', { score: hud.score, gameName: design.name, played: played.current })}
          onHome={home}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1028', overflow: 'hidden' },
  box: { position: 'absolute', left: 0, top: 0 },
});
