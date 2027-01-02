import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../art/icons';
import { HEROES_LIST, RIDES, WORLDS } from '../game/catalog';
import { loadCredits, waitText, type Credits } from '../lib/credits';
import { buzz } from '../lib/haptics';
import { loadScores, type Entry } from '../lib/scores';
import type { ScreenProps } from '../types';
import { Btn, Card, NATIVE, Txt } from '../ui/kit';
import { Drift, HoverRide } from '../ui/Stage';
import { C } from '../ui/theme';

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

const Count = ({ icon, n, label }: { icon: IconName; n: number; label: string }) => (
  <View style={styles.count} accessible accessibilityLabel={`${n} ${label}`}>
    <Icon name={icon} size={25} />
    <Txt v="display" size={21}>{n}</Txt>
  </View>
);

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [credits, setCredits] = useState<Credits | null>(null);
  const [scores, setScores] = useState<Entry[]>([]);
  // a different world, ride and hero every time the app opens
  const [show] = useState(() => ({ world: pick(WORLDS), ride: pick(RIDES), hero: pick(HEROES_LIST) }));
  const enter = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);

  useEffect(() => { Animated.spring(enter, { toValue: 1, speed: 8, bounciness: 10, useNativeDriver: NATIVE }).start(); }, [enter]);

  useFocusEffect(
    useCallback(() => {
      busy.current = false;
      loadCredits().then(setCredits);
      loadScores().then((s) => setScores(s.slice(0, 3)));
    }, []),
  );

  const paid = credits?.gamesRemaining ?? 0;
  const games = paid + (credits?.freeGames ?? 0);
  // while waiting for the free game, keep the time up to date
  const [, setTick] = useState(0);
  const freeAt = credits?.freeAt ?? 0;
  useEffect(() => {
    if (!freeAt) return;
    const id = setInterval(() => {
      if (Date.now() >= freeAt) loadCredits().then(setCredits);
      else setTick((n) => n + 1);
    }, 5000);
    return () => clearInterval(id);
  }, [freeAt]);

  const build = () => {
    if (!credits || busy.current) return;
    buzz.medium();
    if (games <= 0) { navigation.navigate('Store'); return; }
    busy.current = true;
    navigation.navigate('Design');
  };

  const rideW = Math.min(width * 0.62, 260);

  return (
    <View style={styles.root}>
      <Drift world={show.world} dim={0.3} speed={0.07} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: Math.max(insets.top, 14) + 6, paddingBottom: insets.bottom + 28, paddingHorizontal: 20 }}>
        <Animated.View style={{ alignItems: 'center', transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
          <HoverRide ride={show.ride} hero={show.hero} width={rideW} />
          <View style={{ flexDirection: 'row', marginTop: 2 }}>
            <Txt v="display" size={width < 360 ? 42 : 50} style={styles.logo} allowFontScaling={false}>QUICK</Txt>
            <Txt v="display" size={width < 360 ? 42 : 50} color={C.cyan} style={styles.logo} allowFontScaling={false}>GAMER</Txt>
          </View>
          <Txt size={15} color="#DDE5FF" style={styles.tag}>Design it. Build it. Play it.</Txt>
        </Animated.View>

        <Pressable accessibilityRole="button" accessibilityLabel="Open store" onPress={() => navigation.navigate('Store')} style={styles.counts}>
          <Count icon="game" n={games} label="games" />
          <Count icon="shield" n={credits?.shields ?? 0} label="shields" />
          <Count icon="rocket" n={credits?.rockets ?? 0} label="rockets" />
          <View style={styles.plus}><Icon name="plus" size={16} color={C.ink} /></View>
        </Pressable>

        <Btn
          label="BUILD YOUR GAME"
          icon="bolt"
          size="lg"
          onPress={build}
          sub={!credits ? ' ' : paid > 0 ? `${paid} endless game${paid === 1 ? '' : 's'} to play` : games > 0 ? 'Free 30-second Blitz ready!' : freeAt ? `Next free game in ${waitText(freeAt)}` : 'Get more games in the store'}
        />
        <Btn label="GOT A FRIEND'S CODE?" icon="code" kind="cool" onPress={() => navigation.navigate('Code')} style={{ marginTop: 12 }} />

        <Card style={{ marginTop: 22, paddingBottom: 8, backgroundColor: 'rgba(17,24,58,0.9)' }}>
          <View style={styles.fameTop}>
            <Icon name="trophy" size={24} />
            <Txt v="display" size={19} style={{ flex: 1 }}>HALL OF FAME</Txt>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => navigation.navigate('HallOfFame')}><Txt size={14} color={C.cyan}>See all</Txt></Pressable>
          </View>
          {scores.length === 0 ? (
            <Txt size={15} color={C.dim} style={{ paddingVertical: 12 }}>No scores yet. Build a game and set the first one!</Txt>
          ) : (
            scores.map((s, i) => (
              <View key={i} style={styles.fameRow}>
                <Icon name={(['medal1', 'medal2', 'medal3'] as const)[i]} size={30} />
                <Txt v="display" size={19}>{s.initials}</Txt>
                <Txt size={14} color={C.dim} numberOfLines={1} style={{ flex: 1 }}>{s.gameName}</Txt>
                <Txt v="display" size={20} color={C.cyan}>{s.score.toLocaleString('en-GB')}</Txt>
              </View>
            ))
          )}
        </Card>

        <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
          <Btn label="STORE" icon="store" kind="plain" onPress={() => navigation.navigate('Store')} style={{ flex: 1 }} />
          <Btn label="SCORES" icon="trophy" kind="plain" onPress={() => navigation.navigate('HallOfFame')} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  logo: { textShadowColor: 'rgba(4,6,24,0.7)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 8, paddingVertical: 4 },
  tag: { textShadowColor: 'rgba(4,6,24,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4, paddingHorizontal: 6, marginTop: -6 },
  counts: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(10,15,42,0.78)', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 20, paddingVertical: 11, marginTop: 16, marginBottom: 14 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  plus: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  fameTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  fameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
});
