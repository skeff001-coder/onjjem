import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../art/icons';
import { NO_NAME } from '../game/catalog';
import { buzz } from '../lib/haptics';
import { addScore, loadScores, type Entry } from '../lib/scores';
import type { ScreenProps } from '../types';
import { Btn, Card, TopBar, Txt } from '../ui/kit';
import { C } from '../ui/theme';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MEDALS = ['medal1', 'medal2', 'medal3'] as const;

export default function HallOfFameScreen({ route, navigation }: ScreenProps<'HallOfFame'>) {
  const insets = useSafeAreaInsets();
  const score = route.params?.score;
  const gameName = route.params?.gameName;
  const played = route.params?.played;
  const [entries, setEntries] = useState<Entry[] | null>(null); // null until loaded
  const [initials, setInitials] = useState(['A', 'A', 'A']);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    loadScores().then((list) => {
      if (played && list.some((e) => e.date === played)) setSaved(played); // already on the board
      setEntries(list);
    });
  }, [played]);

  const turn = (slot: number, by: number) => {
    buzz.pick();
    setInitials((now) => now.map((l, i) => (i === slot ? ALPHABET[(ALPHABET.indexOf(l) + by + 26) % 26] : l)));
  };

  const save = async () => {
    if (saved || score === undefined) return;
    const date = played ?? new Date().toISOString();
    setSaved(date);
    try {
      setEntries(await addScore({ initials: initials.join(''), score, gameName: gameName || NO_NAME, date }));
      buzz.win();
    } catch (e) {
      console.log('Could not save score', e);
      setSaved(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <TopBar title="HALL OF FAME" color={C.gold} onBack={() => navigation.goBack()} right={<Icon name="trophy" size={30} />} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
        {entries && score !== undefined && !saved ? (
          <Card style={{ alignItems: 'center', marginBottom: 18 }}>
            <Txt v="display" size={19} color={C.gold} center>YOUR SCORE</Txt>
            <Txt v="display" size={58} color={C.cyan} center numberOfLines={1} adjustsFontSizeToFit>{score.toLocaleString('en-GB')}</Txt>
            <Txt size={15} color={C.dim} center>Enter your initials</Txt>
            <View style={styles.slots}>
              {initials.map((l, i) => (
                <View key={i} style={{ alignItems: 'center' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Letter ${i + 1}, next`} onPress={() => turn(i, 1)} style={styles.arrow}><Icon name="up" size={22} color={C.orange} /></Pressable>
                  <View style={styles.letter}><Txt v="display" size={40} center>{l}</Txt></View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Letter ${i + 1}, previous`} onPress={() => turn(i, -1)} style={styles.arrow}><Icon name="down" size={22} color={C.orange} /></Pressable>
                </View>
              ))}
            </View>
            <Btn label="SAVE SCORE" kind="hot" icon="check" onPress={save} style={{ alignSelf: 'stretch' }} />
          </Card>
        ) : null}

        {!entries ? null : entries.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 50, gap: 8 }}>
            <Icon name="trophy" size={84} />
            <Txt v="display" size={22} center>NO SCORES YET</Txt>
            <Txt size={15} color={C.dim} center>Play a game to get on the board!</Txt>
          </View>
        ) : (
          entries.map((e, i) => (
            <View key={`${e.date}${i}`} style={[styles.row, i < 3 && { borderColor: 'rgba(255,201,60,0.3)' }, saved === e.date && { borderColor: C.cyan, borderWidth: 2 }]}>
              <View style={{ width: 36, alignItems: 'center' }}>{i < 3 ? <Icon name={MEDALS[i]} size={33} /> : <Txt v="display" size={18} color={C.dim} center>{i + 1}</Txt>}</View>
              <Txt v="display" size={21}>{e.initials}</Txt>
              <Txt size={14} color={C.dim} numberOfLines={1} style={{ flex: 1 }}>{e.gameName}</Txt>
              <Txt v="display" size={21} color={i < 3 ? C.cyan : C.text}>{e.score.toLocaleString('en-GB')}</Txt>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  slots: { flexDirection: 'row', gap: 14, marginVertical: 8 },
  arrow: { paddingVertical: 9, paddingHorizontal: 22 },
  letter: { width: 66, height: 70, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 2, borderColor: 'rgba(61,243,255,0.4)', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingVertical: 11, paddingHorizontal: 12, marginBottom: 9 },
});
