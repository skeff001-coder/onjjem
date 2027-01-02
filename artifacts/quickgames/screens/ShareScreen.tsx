// Challenge a Friend: a picture of your score with a game code on it. Your friend types the
// code into Quick Gamer and plays the very same game, trying to beat you.
import React, { useMemo, useRef, useState } from 'react';
import { Alert, Clipboard, Image, Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { EnemySprite } from '../art/enemies';
import { Icon } from '../art/icons';
import { Flame, GoalSprite } from '../art/items';
import { RIDE_ART, RideSprite } from '../art/rides';
import { APP_STORE_URL, encodeChallenge } from '../game/challenge';
import { SCENES } from '../game/Scene';
import { buzz } from '../lib/haptics';
import type { ScreenProps } from '../types';
import { Btn, TopBar, Txt } from '../ui/kit';
import { C } from '../ui/theme';

const num = (n: number) => n.toLocaleString('en-GB');

export default function ShareScreen({ route, navigation }: ScreenProps<'Share'>) {
  const { design, seed, score, stats } = route.params;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const card = useRef<View>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const code = useMemo(() => encodeChallenge({ design, seed, score }), [design, seed, score]);

  const cw = Math.min(width - 40, 350);
  const k = cw / 350;
  const jet = RIDE_ART[design.ride].jet;

  const message =
    `I scored ${num(score)} on Quick Gamer. Can you beat me?\n\n` +
    `1. Get Quick Gamer: ${APP_STORE_URL}\n` +
    `2. Tap "Got a friend's code?"\n` +
    `3. Enter my code: ${code}\n\n` +
    `You'll play the exact game I built!`;

  const send = async () => {
    if (busy) return;
    setBusy(true);
    buzz.medium();
    try {
      let url: string | undefined;
      try {
        url = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
        if (url && !url.startsWith('file:')) url = `file://${url}`;
      } catch (e) {
        console.log('Could not make the picture, sending words only', e);
      }
      await Share.share(Platform.OS === 'ios' && url ? { message, url } : { message });
    } catch (e) {
      console.log('Share failed', e);
      Alert.alert('Could not share', `You can still send your friend this code: ${code}`);
    } finally {
      setBusy(false);
    }
  };

  const copy = () => {
    Clipboard.setString(code);
    buzz.light();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <TopBar title="CHALLENGE" onBack={() => navigation.goBack()} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
        {/* ── The scorecard. This view is what gets turned into a picture. ── */}
        <View ref={card} collapsable={false} style={[styles.card, { width: cw, height: 438 * k }]}>
          <Image source={SCENES[design.world].sky} resizeMode="cover" style={{ position: 'absolute', width: cw, height: 438 * k }} />
          <Image source={SCENES[design.world].mid} resizeMode="stretch" style={{ position: 'absolute', left: -60 * k, bottom: 96 * k, width: 560 * k, height: 297 * k }} />
          <Image source={SCENES[design.world].near} resizeMode="stretch" style={{ position: 'absolute', left: -40 * k, bottom: 82 * k, width: 480 * k, height: 197 * k }} />
          <Image source={SCENES[design.world].ground} resizeMode="stretch" style={{ position: 'absolute', left: -20 * k, bottom: 0, width: 460 * k, height: 100 * k }} />
          <View style={[styles.cardShade, { height: 438 * k }]} />

          <View style={{ alignItems: 'center', paddingTop: 14 * k }}>
            <Txt v="display" size={18 * k} allowFontScaling={false} style={styles.shade}>QUICK <Text style={{ color: C.cyan }}>GAMER</Text></Txt>
            <Txt v="display" size={25 * k} center allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.shade, { maxWidth: cw - 30, marginTop: -3 * k }]}>{design.name}</Txt>
            <Txt v="display" size={66 * k} center allowFontScaling={false} color={C.gold} numberOfLines={1} style={[styles.shade, { marginTop: -8 * k }]}>{num(score)}</Txt>
          </View>

          <View style={{ position: 'absolute', left: 18 * k, top: 156 * k }}>
            {jet.s ? <View style={{ position: 'absolute', left: jet.x * 0.92 * k - 62 * k, top: jet.y * 0.92 * k - 20 * k * jet.s }}><Flame kind="jet" width={70 * k} height={40 * k * jet.s} /></View> : null}
            <RideSprite ride={design.ride} hero={design.hero} width={184 * k} />
          </View>
          <View style={{ position: 'absolute', right: 0, top: 168 * k }}><EnemySprite enemy={design.enemy} size={128 * k} /></View>
          <View style={{ position: 'absolute', right: 128 * k, top: 142 * k }}><GoalSprite goal={design.goal} size={50 * k} /></View>

          <View style={[styles.code, { left: 14 * k, right: 14 * k, bottom: 14 * k, paddingVertical: 9 * k, borderRadius: 20 * k }]}>
            <Txt v="display" size={18 * k} center allowFontScaling={false}>CAN YOU BEAT ME?</Txt>
            <Txt v="display" size={28 * k} center allowFontScaling={false} color={C.cyan} numberOfLines={1} adjustsFontSizeToFit>{code}</Txt>
            <Txt size={12 * k} center allowFontScaling={false} color="#C9D3F7">Enter this code in Quick Gamer to play my game</Txt>
          </View>
        </View>

        <Txt size={14.5} color={C.dim} center style={{ marginTop: 13 }}>
          {`${num(stats.dodged)} dodged, ${num(stats.closeCalls)} close calls, best combo x${Math.max(1, stats.bestCombo)}`}
        </Txt>

        <Btn label={busy ? 'GETTING READY...' : 'CHALLENGE A FRIEND'} icon="share" size="lg" onPress={send} disabled={busy} style={{ alignSelf: 'stretch', marginTop: 14 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Copy game code" onPress={copy} style={({ pressed }) => [styles.copy, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name={copied ? 'check' : 'copy'} size={19} color={copied ? C.green : C.cyan} />
          <Txt v="display" size={17} color={copied ? C.green : C.text}>{copied ? 'COPIED!' : 'COPY CODE'}</Txt>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#0B1028' },
  cardShade: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: 'rgba(6,9,32,0.2)' },
  shade: { textShadowColor: 'rgba(4,6,24,0.85)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  code: { position: 'absolute', backgroundColor: 'rgba(6,10,34,0.86)', borderWidth: 1.5, borderColor: 'rgba(61,243,255,0.55)', alignItems: 'center' },
  copy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', marginTop: 11, paddingVertical: 14, borderRadius: 19, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)' },
});
