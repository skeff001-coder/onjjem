import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EnemySprite } from '../art/enemies';
import { GoalSprite } from '../art/items';
import { GOAL_LABEL, LABEL } from '../game/catalog';
import { newSeed } from '../game/rng';
import { buzz } from '../lib/haptics';
import type { ScreenProps } from '../types';
import { NATIVE, Txt } from '../ui/kit';
import { Drift, HoverRide } from '../ui/Stage';
import { C } from '../ui/theme';

const BUILD_MS = 3800;

export default function BuildingScreen({ route, navigation }: ScreenProps<'Building'>) {
  const { design, blitz } = route.params;
  const { width: W } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [line, setLine] = useState(0);
  const t = useRef(new Animated.Value(0)).current;

  const lines = [
    `Rolling out the ${LABEL[design.world].toLowerCase()}`,
    `Fuelling the ${LABEL[design.ride].toLowerCase()}`,
    `Strapping in the ${LABEL[design.hero].toLowerCase()}`,
    `Letting the ${LABEL[design.enemy].toLowerCase()} loose`,
    `Scattering the ${GOAL_LABEL[design.goal].toLowerCase()}`,
    'Hiding the power-ups',
  ];

  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: BUILD_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }).start();
    const step = setInterval(() => { buzz.light(); setLine((n) => n + 1); }, BUILD_MS / 6);
    const done = setTimeout(() => { buzz.win(); navigation.replace('Game', { design, seed: newSeed(), blitz }); }, BUILD_MS + 250);
    return () => { clearInterval(step); clearTimeout(done); };
  }, [blitz, design, navigation, t]);

  const pop = (at: number) => ({
    opacity: t.interpolate({ inputRange: [0, at, at + 0.08, 1], outputRange: [0, 0, 1, 1] }),
    transform: [{ scale: t.interpolate({ inputRange: [0, at, at + 0.1, at + 0.17, 1], outputRange: [0.2, 0.2, 1.18, 1, 1] }) }],
  });
  const bar = W - 72;

  return (
    <View style={styles.root}>
      <Drift world={design.world} dim={0.22} speed={0.16} />
      <View style={[styles.middle, { paddingTop: insets.top + 30 }]}>
        <Txt size={17} color="#DDE5FF" center style={styles.shade}>Building</Txt>
        <Txt v="display" size={38} center numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.shade}>{design.name}</Txt>
        <View style={{ height: 250, width: W, marginTop: 24 }}>
          <Animated.View style={[{ position: 'absolute', left: W * 0.07, top: 46 }, pop(0.1)]}><HoverRide ride={design.ride} hero={design.hero} width={W * 0.52} /></Animated.View>
          <Animated.View style={[{ position: 'absolute', right: 6, top: 62 }, pop(0.46)]}><EnemySprite enemy={design.enemy} size={W * 0.36} /></Animated.View>
          {[0, 1, 2].map((i) => <Animated.View key={i} style={[{ position: 'absolute', left: W * (0.4 + i * 0.14), top: i === 1 ? -8 : 6 }, pop(0.62 + i * 0.05)]}><GoalSprite goal={design.goal} size={62} /></Animated.View>)}
        </View>
      </View>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 20) + 34 }]}>
        <Txt v="display" size={19} center style={styles.shade}>{lines[Math.min(line, lines.length - 1)]}</Txt>
        <View style={[styles.track, { width: bar }]}>
          <Animated.View style={[styles.fill, { width: bar, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-bar, 0] }) }] }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  middle: { flex: 1, alignItems: 'center', paddingHorizontal: 0 },
  foot: { alignItems: 'center', gap: 12 },
  shade: { textShadowColor: 'rgba(4,6,24,0.8)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6, paddingHorizontal: 20, paddingVertical: 2 },
  track: { height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: 'rgba(6,10,34,0.65)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  fill: { height: 14, borderRadius: 7, backgroundColor: C.orange },
});
