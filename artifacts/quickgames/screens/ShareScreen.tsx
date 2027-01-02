// Challenge a Friend: a tall picture of your 30-second score with a game code on it. Your friend
// types the code into Quick Gamer and plays the very same game, trying to beat you.
import React, { useMemo, useRef, useState } from 'react';
import { Alert, Clipboard, Image, Keyboard, KeyboardAvoidingView, PixelRatio, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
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
import { C, FONT } from '../ui/theme';

const num = (n: number) => n.toLocaleString('en-GB');

/** What the picture and the message say. `who` is the friend's first name, or empty. */
function banter(score: number, who: string, beat?: number) {
  const s = num(score);
  const steps = (code: string) => `\n\nPlay my game free:\n1. Get Quick Gamer: ${APP_STORE_URL}\n2. Tap "Got a friend's code?"\n3. Enter my code: ${code}`;
  if (beat) {
    return {
      top: who ? `HEY ${who.toUpperCase()}, I BEAT YOU!` : 'I BEAT YOUR SCORE!',
      dare: 'BET YOU CAN\'T WIN IT BACK!',
      message: (code: string) => `${who ? `Hey ${who}, I` : 'I'} beat your ${num(beat)} on Quick Gamer with ${s} in 30 seconds. Bet you can't win it back!${steps(code)}`,
    };
  }
  if (who) {
    return {
      top: `HEY ${who.toUpperCase()}, BEAT MY`,
      dare: 'OR BUY ME AN ICE CREAM!',
      message: (code: string) => `Hey ${who}, beat my ${s} in 30 seconds on Quick Gamer, or buy me an ice cream!${steps(code)}`,
    };
  }
  return {
    top: 'I JUST SCORED',
    dare: 'BET YOU CAN\'T BEAT ME!',
    message: (code: string) => `I just scored ${s} in 30 seconds on Quick Gamer. Bet you can't beat me!${steps(code)}`,
  };
}

export default function ShareScreen({ route, navigation }: ScreenProps<'Share'>) {
  const { design, seed, score, total, beat } = route.params;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const card = useRef<View>(null);
  const [friend, setFriend] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const code = useMemo(() => encodeChallenge({ design, seed, score }), [design, seed, score]);
  const words = banter(score, friend.trim(), beat);

  // 9:16, the shape of a story. Everything on the card is sized from k, so it looks the same on every phone.
  const cw = Math.min(width - 40, 350);
  const ch = (cw * 16) / 9;
  const k = cw / 350;
  const jet = RIDE_ART[design.ride].jet;

  const send = async () => {
    if (busy) return;
    setBusy(true);
    Keyboard.dismiss();
    buzz.medium();
    try {
      let url: string | undefined;
      try {
        // the size is in points, so divide to get exactly 1080 x 1920 pixels
        const px = PixelRatio.get();
        url = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile', width: 1080 / px, height: 1920 / px });
        if (url && !url.startsWith('file:')) url = `file://${url}`;
      } catch (e) {
        console.log('Could not make the picture, sending words only', e);
      }
      const message = words.message(code);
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
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <TopBar title="CHALLENGE" onBack={() => navigation.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }}>
        <TextInput
          style={styles.friend}
          value={friend}
          onChangeText={setFriend}
          placeholder="Friend's name (optional)"
          allowFontScaling={false}
          placeholderTextColor="#7E8ABF"
          maxLength={12}
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel="Friend's first name, optional"
        />
        <Btn label={busy ? 'GETTING READY...' : 'CHALLENGE A FRIEND'} icon="share" size="lg" onPress={send} disabled={busy} style={{ alignSelf: 'stretch', marginTop: 10, marginBottom: 14 }} />

        {/* ── The scorecard. This view is what gets turned into a picture. ── */}
        <View ref={card} collapsable={false} style={[styles.card, { width: cw, height: ch }]}>
          <Image source={SCENES[design.world].sky} resizeMode="cover" style={{ position: 'absolute', width: cw, height: ch }} />
          <Image source={SCENES[design.world].mid} resizeMode="stretch" style={{ position: 'absolute', left: -60 * k, bottom: 138 * k, width: 560 * k, height: 297 * k }} />
          <Image source={SCENES[design.world].near} resizeMode="stretch" style={{ position: 'absolute', left: -40 * k, bottom: 112 * k, width: 480 * k, height: 197 * k }} />
          <Image source={SCENES[design.world].ground} resizeMode="stretch" style={{ position: 'absolute', left: -20 * k, bottom: 0, width: 460 * k, height: 142 * k }} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,9,32,0.3)' }]} />

          <View style={{ alignItems: 'center', paddingTop: 20 * k }}>
            <Txt v="display" size={21 * k} allowFontScaling={false} style={styles.shade}>QUICK <Text style={{ color: C.cyan }}>GAMER</Text></Txt>
            {/* long names get smaller letters, so the whole line always fits */}
            <Txt v="display" size={Math.min(31, 460 / words.top.length) * k} center allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.shade, { marginTop: 16 * k }]}>{words.top}</Txt>
            <Txt v="display" size={(score >= 100000 ? 74 : 92) * k} center allowFontScaling={false} color={C.gold} numberOfLines={1} style={[styles.shade, { marginTop: -12 * k }]}>{num(score)}</Txt>
            <View style={[styles.time, { borderRadius: 18 * k, paddingHorizontal: 14 * k, paddingVertical: 3 * k, marginTop: -10 * k }]}>
              <Icon name="clock" size={20 * k} />
              <Txt v="display" size={21 * k} allowFontScaling={false}>IN 30 SECONDS</Txt>
            </View>
            <Txt v="display" size={Math.min(24, 520 / words.dare.length) * k} center allowFontScaling={false} numberOfLines={1} color={C.cyan} style={[styles.shade, { marginTop: 8 * k }]}>{words.dare}</Txt>
          </View>

          <View style={{ position: 'absolute', left: 16 * k, top: 346 * k }}>
            {jet.s ? <View style={{ position: 'absolute', left: jet.x * 0.96 * k - 62 * k, top: jet.y * 0.96 * k - 20 * k * jet.s }}><Flame kind="jet" width={70 * k} height={40 * k * jet.s} /></View> : null}
            <RideSprite ride={design.ride} hero={design.hero} width={192 * k} />
          </View>
          <View style={{ position: 'absolute', right: 2 * k, top: 352 * k }}><EnemySprite enemy={design.enemy} size={134 * k} /></View>
          <View style={{ position: 'absolute', right: 128 * k, top: 318 * k }}><GoalSprite goal={design.goal} size={54 * k} /></View>

          <View style={[styles.code, { left: 14 * k, right: 14 * k, bottom: 38 * k, paddingVertical: 9 * k, borderRadius: 22 * k }]}>
            <Txt v="display" size={15 * k} center allowFontScaling={false}>MY GAME CODE</Txt>
            <Txt v="display" size={24 * k} center allowFontScaling={false} color={C.cyan} numberOfLines={1} adjustsFontSizeToFit>{code}</Txt>
          </View>
          <Txt size={13 * k} center allowFontScaling={false} color="#FFFFFF" style={[styles.shade, { position: 'absolute', left: 0, right: 0, bottom: 10 * k }]}>Play my game free on Quick Gamer (iOS)</Txt>
        </View>

        {total > score ? (
          <Txt size={14.5} color={C.dim} center style={{ marginTop: 13 }}>
            {`You scored ${num(total)} altogether. Your friend gets 30 seconds, so the card shows your first 30 seconds.`}
          </Txt>
        ) : null}

        <Pressable accessibilityRole="button" accessibilityLabel="Copy game code" onPress={copy} style={({ pressed }) => [styles.copy, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name={copied ? 'check' : 'copy'} size={19} color={copied ? C.green : C.cyan} />
          <Txt v="display" size={17} color={copied ? C.green : C.text}>{copied ? 'COPIED!' : 'COPY CODE'}</Txt>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  friend: { alignSelf: 'stretch', fontFamily: FONT.display, fontSize: 18, color: C.text, backgroundColor: C.card, borderRadius: 18, borderWidth: 2, borderColor: 'rgba(61,243,255,0.4)', paddingHorizontal: 14, paddingVertical: 11, textAlign: 'center' },
  card: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#0B1028' },
  shade: { textShadowColor: 'rgba(4,6,24,0.9)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 7, paddingHorizontal: 8, paddingVertical: 2 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(6,10,34,0.8)', borderWidth: 2, borderColor: '#3DF3FF' },
  code: { position: 'absolute', backgroundColor: 'rgba(6,10,34,0.9)', borderWidth: 2, borderColor: '#3DF3FF', alignItems: 'center' },
  copy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'stretch', marginTop: 14, paddingVertical: 14, borderRadius: 19, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.16)' },
});
