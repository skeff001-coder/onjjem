import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../art/icons';
import { loadCredits, STARTER, type Credits } from '../lib/credits';
import { GAME_PACKS, onPacksArrived, POWER_PACKS } from '../lib/purchases';
import { usePacks } from '../lib/usePacks';
import type { ScreenProps } from '../types';
import { Card, Fill, TopBar, Txt } from '../ui/kit';
import { C } from '../ui/theme';

const OWNED: { icon: IconName; key: keyof Credits; label: string }[] = [
  { icon: 'game', key: 'gamesRemaining', label: 'Games' },
  { icon: 'shield', key: 'shields', label: 'Shields' },
  { icon: 'rocket', key: 'rockets', label: 'Rockets' },
  { icon: 'continue', key: 'continueTokens', label: 'Continues' },
];

const Badge = ({ text }: { text?: string }) =>
  text ? (
    <View style={styles.badge}>
      <Fill from="#FF8A3D" to="#FF2E7A" across gloss={0} />
      <Txt v="display" size={11}>{text}</Txt>
    </View>
  ) : null;

export default function StoreScreen({ navigation }: ScreenProps<'Store'>) {
  const insets = useSafeAreaInsets();
  const [credits, setCredits] = useState<Credits>(STARTER);
  const refresh = useCallback(() => { loadCredits().then(setCredits); }, []);
  const { priceOf, buy, buying } = usePacks(refresh);

  useEffect(() => {
    refresh();
    return onPacksArrived(refresh);
  }, [refresh]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <TopBar title="STORE" onBack={() => navigation.goBack()} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 28 }}>
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12 }}>
          {OWNED.map((o) => (
            <View key={o.key} style={{ flex: 1, alignItems: 'center' }}>
              <Icon name={o.icon} size={31} />
              <Txt v="display" size={25} center color={C.cyan}>{o.key === 'gamesRemaining' ? credits.gamesRemaining + credits.freeGames : credits[o.key]}</Txt>
              <Txt size={12} color={C.dim} center>{o.label}</Txt>
            </View>
          ))}
        </Card>

        <Txt v="display" size={21} style={styles.head}>GAME PACKS</Txt>
        <Txt size={14} color={C.dim} style={{ marginBottom: 10, marginTop: -4 }}>Bought games play in Endless Mode, with no 30-second limit. Your shields and rockets work there too.</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {GAME_PACKS.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.label}, ${priceOf(p)}`} onPress={() => buy(p)} style={({ pressed }) => [styles.pack, { opacity: pressed ? 0.75 : 1 }]}>
              <Icon name="game" size={40} />
              <Txt v="display" size={34} center>{p.games}</Txt>
              <Txt size={14} color={C.dim} center style={{ marginTop: -4 }}>{p.games === 1 ? 'Game' : 'Games'}</Txt>
              <View style={styles.price}><Fill from="#3DF3FF" to="#2F8CFF" across /><Txt v="display" size={17} color={C.ink}>{buying === p.id ? '...' : priceOf(p)}</Txt></View>
              <Badge text={p.badge} />
            </Pressable>
          ))}
        </View>

        <Txt v="display" size={21} style={styles.head}>POWER PACKS</Txt>
        {POWER_PACKS.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.label}, ${p.shields} shields and ${p.rockets} rockets, ${priceOf(p)}`} onPress={() => buy(p)} style={({ pressed }) => [styles.power, { opacity: pressed ? 0.75 : 1 }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt v="display" size={18} numberOfLines={1}>{p.label.toUpperCase()}</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Icon name="shield" size={23} /><Txt v="display" size={17}>x{p.shields}</Txt>
                <View style={{ width: 8 }} />
                <Icon name="rocket" size={23} /><Txt v="display" size={17}>x{p.rockets}</Txt>
              </View>
            </View>
            <View style={[styles.price, { marginTop: 0 }]}><Fill from="#3DF3FF" to="#2F8CFF" across /><Txt v="display" size={17} color={C.ink}>{buying === p.id ? '...' : priceOf(p)}</Txt></View>
            <Badge text={p.badge} />
          </Pressable>
        ))}
        <Txt size={13.5} color={C.dim} center style={{ marginTop: 8 }}>Shields save you from a crash. Rockets blast a path through. They stay yours until you use them.</Txt>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { marginTop: 24, marginBottom: 11, paddingHorizontal: 2 },
  pack: { flexBasis: '45%', flexGrow: 1, backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.line, alignItems: 'center', paddingTop: 16, paddingBottom: 14, overflow: 'hidden' },
  price: { marginTop: 9, borderRadius: 15, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 6, minWidth: 84, alignItems: 'center' },
  power: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.line, padding: 18, paddingTop: 22, marginBottom: 12, overflow: 'hidden' },
  badge: { position: 'absolute', top: 0, right: 0, borderBottomLeftRadius: 14, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3 },
});
