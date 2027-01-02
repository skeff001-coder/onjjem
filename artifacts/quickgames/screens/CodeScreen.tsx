// Type in (or paste) a friend's code, see the game they built, and take them on.
import React, { useMemo, useState } from 'react';
import { Clipboard, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EnemySprite } from '../art/enemies';
import { Icon } from '../art/icons';
import { GoalSprite } from '../art/items';
import { RideSprite } from '../art/rides';
import { LABEL } from '../game/catalog';
import { decodeChallenge, findCode, formatTyping } from '../game/challenge';
import { SCENES } from '../game/Scene';
import { buzz } from '../lib/haptics';
import type { ScreenProps } from '../types';
import { Btn, TopBar, Txt } from '../ui/kit';
import { C, FONT } from '../ui/theme';

export default function CodeScreen({ navigation }: ScreenProps<'Code'>) {
  const { width: W } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const found = useMemo(() => decodeChallenge(text), [text]);
  const full = text.length >= 17; // QG-XXXX-XXXX-XXXX

  const change = (raw: string) => {
    setNote('');
    if (raw.length < text.length && /^QG?-?$/.test(raw)) { setText(''); return; } // deleting back past the prefix
    // a whole pasted message works too: pick the code out of it
    const inside = raw.length > 20 ? findCode(raw) : null;
    const next = formatTyping(inside ?? raw);
    setText(next);
    if (next.length >= 17) { if (decodeChallenge(next)) buzz.win(); else buzz.lose(); }
  };

  const paste = async () => {
    const raw = await Clipboard.getString();
    if (raw && findCode(raw)) change(raw);
    else setNote("There's no game code copied. Copy it from your friend's message first.");
  };

  const play = () => {
    if (!found) return;
    buzz.medium();
    const name = `${LABEL[found.design.world]} Showdown`;
    navigation.replace('Game', { design: { ...found.design, name }, seed: found.seed, blitz: true, target: Math.max(1, found.score) });
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <TopBar title="FRIEND'S CODE" onBack={() => navigation.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
        <Txt size={16} color={C.dim} center style={{ marginBottom: 14 }}>Type the code from your friend's message or picture to play the game they built.</Txt>
        <TextInput
          style={[styles.input, full && { borderColor: found ? C.green : C.pink }]}
          value={text}
          onChangeText={change}
          placeholder="QG-____-____-____"
          placeholderTextColor="#5A6699"
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          autoFocus
          returnKeyType="go"
          onSubmitEditing={play}
          accessibilityLabel="Game code"
        />
        {!found ? (
          <Pressable accessibilityRole="button" onPress={paste} style={({ pressed }) => [styles.paste, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="paste" size={19} color={C.cyan} />
            <Txt v="display" size={17}>PASTE CODE</Txt>
          </Pressable>
        ) : null}
        {full && !found ? <Txt size={15} color="#FF9DBB" center style={{ marginTop: 12 }}>That code isn't quite right. Check each letter and number.</Txt> : null}
        {note ? <Txt size={15} color="#FFD79A" center style={{ marginTop: 12 }}>{note}</Txt> : null}

        {found ? (
          <View>
            <View style={styles.preview}>
              <Image source={SCENES[found.design.world].thumb} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <View style={{ position: 'absolute', left: '4%', top: '24%' }}><RideSprite ride={found.design.ride} hero={found.design.hero} width={W * 0.42} /></View>
              <View style={{ position: 'absolute', right: '32%', top: '6%' }}><GoalSprite goal={found.design.goal} size={52} /></View>
              <View style={{ position: 'absolute', right: '1%', top: '20%' }}><EnemySprite enemy={found.design.enemy} size={W * 0.31} /></View>
            </View>
            <View style={styles.beat}>
              <Icon name="target" size={22} color={C.gold} />
              <Txt v="display" size={W < 350 ? 18 : 21} color={C.gold} numberOfLines={1}>{`BEAT ${found.score.toLocaleString('en-GB')} IN 30 SECONDS`}</Txt>
            </View>
            <Txt size={14.5} color={C.dim} center>Free to play. The same game with the same obstacles. You get 3 shields.</Txt>
            <Btn label="TAKE THEM ON" icon="play" size="lg" onPress={play} style={{ marginTop: 14 }} />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: { fontFamily: FONT.display, fontSize: 25, color: C.text, backgroundColor: C.card, borderRadius: 20, borderWidth: 2.5, borderColor: 'rgba(61,243,255,0.4)', paddingHorizontal: 10, paddingVertical: 15, textAlign: 'center' },
  paste: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 11, paddingVertical: 14, borderRadius: 19, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)' },
  preview: { marginTop: 16, height: 200, borderRadius: 24, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.14)' },
  beat: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 },
});
