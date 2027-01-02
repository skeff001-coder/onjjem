// A living backdrop for menus: a world drifting by, with a ride hovering in front.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Flame } from '../art/items';
import { RIDE_ART, RIDE_W, RideSprite } from '../art/rides';
import type { HeroId, RideId, WorldId } from '../game/catalog';
import { Scene, type SceneHandle } from '../game/Scene';
import { NATIVE } from './kit';
import { C } from './theme';

export function Drift({ world, dim = 0.35, speed = 0.05 }: { world: WorldId; dim?: number; speed?: number }) {
  const { width, height } = useWindowDimensions();
  const scene = useRef<SceneHandle>(null);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    let id = 0;
    let last = 0;
    let d = 0;
    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      d += Math.min(50, last ? now - last : 16) * speed;
      last = now;
      scene.current?.scroll(d);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [focused, speed]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Scene ref={scene} world={world} width={width} height={height} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: dim }]} />
    </View>
  );
}

/** A ride bobbing in mid-air with its engine running. */
export function HoverRide({ ride, hero, width }: { ride: RideId; hero: HeroId; width: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const f = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const ease = Easing.inOut(Easing.sin);
    const loop = (v: Animated.Value, ms: number) => Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: ms, easing: ease, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: ms, easing: ease, useNativeDriver: NATIVE }),
    ]));
    const a = loop(t, 1300);
    const b = loop(f, 90);
    a.start();
    b.start();
    return () => { a.stop(); b.stop(); };
  }, [t, f]);
  const k = width / RIDE_W;
  const { jet } = RIDE_ART[ride];
  return (
    <Animated.View
      style={{
        width, height: width * 0.7,
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.025, width * 0.025] }) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '2deg'] }) },
        ],
      }}
    >
      {jet.s ? <Animated.View style={{ position: 'absolute', left: jet.x * k - 88 * k, top: jet.y * k - 22 * k * jet.s, opacity: f.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }), transform: [{ scaleX: f.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] }) }] }}>
        <Flame kind="jet" width={96 * k} height={44 * k * jet.s} />
      </Animated.View> : null}
      <RideSprite ride={ride} hero={hero} width={width} />
    </Animated.View>
  );
}
