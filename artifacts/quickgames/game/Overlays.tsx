// What sits over the game before it starts, when lives run out, and at the end.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { EnemySprite } from '../art/enemies';
import { Icon, type IconName } from '../art/icons';
import { GoalSprite } from '../art/items';
import { Btn, NATIVE, Txt } from '../ui/kit';
import { C } from '../ui/theme';
import { loadCredits, waitText, type Credits } from '../lib/credits';
import { onPacksArrived } from '../lib/purchases';
import { GOAL_LABEL, LABEL, properName, type Design } from './catalog';
import type { Stats } from './engine';
import { Offer } from './Offer';

const num = (n: number) => n.toLocaleString('en-GB');

/** Shorter screens (iPhone SE, and iPhone apps running on an iPad) get a tighter layout. */
const useShort = () => useWindowDimensions().height < 700;

const useIn = () => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(t, { toValue: 1, speed: 13, bounciness: 9, useNativeDriver: NATIVE }).start(); }, [t]);
  return { opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1] }), transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] };
};

export function StartCard({ design, shields, rockets, blitz, target, top }: { design: Design; shields: number; rockets: number; blitz: boolean; target?: number; top: number }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const show = useIn();
  const short = useShort();
  const name = properName(design.name);
  const art = short ? 38 : 46;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(pulse, { toValue: 0, duration: 620, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
    ]));
    a.start();
    return () => a.stop();
  }, [pulse]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { paddingTop: short ? top - 14 : top }]}>
      <Animated.View style={[styles.start, short && { gap: 3 }, show]}>
        {target ? <Txt v="display" size={short ? 15 : 17} color={C.gold} center style={styles.shade}>{`FRIEND CHALLENGE: BEAT ${num(target)}`}</Txt> : null}
        <Txt v="display" size={name ? (short ? 15 : 17) : short ? 26 : 31} color={C.cyan} center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} allowFontScaling={false} style={[styles.shade, { alignSelf: 'stretch' }]}>{blitz ? '30-SECOND BLITZ' : 'ENDLESS MODE'}</Txt>
        {name ? <Txt v="display" size={short ? 32 : 40} center numberOfLines={short ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.55} style={styles.shade}>{name}</Txt> : null}
        <View style={styles.mission}>
          <View style={styles.missionRow}>
            <EnemySprite enemy={design.enemy} size={art} />
            <Txt v="display" size={short ? 15 : 17}>{`DODGE THE ${LABEL[design.enemy].toUpperCase()}`}</Txt>
          </View>
          <View style={styles.missionRow}>
            <GoalSprite goal={design.goal} size={art} />
            <Txt v="display" size={short ? 15 : 17}>{`GRAB THE ${GOAL_LABEL[design.goal].toUpperCase()}`}</Txt>
          </View>
        </View>
        {!short && !target && (shields > 0 || rockets > 0) ? (
          <View style={styles.load}>
            {shields > 0 ? <><Icon name="shield" size={20} /><Txt v="display" size={18}>{shields}</Txt></> : null}
            {rockets > 0 ? <><Icon name="rocket" size={20} /><Txt v="display" size={18}>{rockets}</Txt></> : null}
          </View>
        ) : null}
      </Animated.View>
      <Animated.View style={[styles.tap, { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }]}>
        <Txt v="display" size={28} color={C.cyan} center style={styles.shade}>TAP TO LAUNCH</Txt>
        <Txt size={15} center style={styles.shade}>Drag anywhere on the screen to fly</Txt>
      </Animated.View>
    </View>
  );
}

export function ContinueCard({ score, onContinue, onEnd }: { score: number; onContinue: () => void; onEnd: () => void }) {
  const [left, setLeft] = useState(10);
  const bar = useRef(new Animated.Value(1)).current;
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    Animated.timing(bar, { toValue: 0, duration: 10000, easing: Easing.linear, useNativeDriver: NATIVE }).start();
    const id = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(id);
  }, [bar]);
  useEffect(() => { if (left <= 0) end.current(); }, [left]);
  return (
    <View style={styles.cover}>
      <Animated.View style={[styles.panel, useIn()]}>
        <Txt v="display" size={36} center>CONTINUE?</Txt>
        <Txt size={16} color={C.dim} center>{`Keep your score of ${num(score)}`}</Txt>
        <Txt v="display" size={72} color={C.cyan} center style={{ marginVertical: 2 }}>{Math.max(0, left)}</Txt>
        <View style={styles.track}>
          <Animated.View style={[styles.trackFill, { transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-240, 0] }) }] }]} />
        </View>
        <Btn label="CONTINUE" icon="continue" kind="cool" size="lg" onPress={onContinue} sub="Uses 1 continue" style={styles.wide} />
        <Pressable accessibilityRole="button" onPress={onEnd} hitSlop={12} style={{ paddingVertical: 8 }}>
          <Txt size={16} color={C.dim} center>End game</Txt>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const Stat = ({ icon, value, label }: { icon: IconName; value: string; label: string }) => (
  <View style={styles.stat}>
    <Icon name={icon} size={22} color={C.cyan} />
    <Txt v="display" size={22} center>{value}</Txt>
    <Txt size={11.5} color={C.dim} center numberOfLines={1}>{label}</Txt>
  </View>
);

/** Counts up to the final score. */
function CountUp({ to, color, size }: { to: number; color: string; size: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let id = 0;
    const from = Date.now();
    const tick = () => {
      const u = Math.min(1, (Date.now() - from) / 800);
      setN(Math.round(to * (1 - (1 - u) ** 3)));
      if (u < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [to]);
  return <Txt v="display" size={size} color={color} center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} allowFontScaling={false}>{num(n)}</Txt>;
}

type OverProps = {
  name: string;
  score: number;
  stats: Stats;
  target?: number;
  /** This run was a 30-second Blitz, and whether the clock ran out. */
  blitz: boolean;
  timeUp: boolean;
  onAgain: () => void;
  onChallenge: () => void;
  onFame: () => void;
  onHome: () => void;
};

export function OverCard({ name, score, stats, target, blitz, timeUp, onAgain, onChallenge, onFame, onHome }: OverProps) {
  const won = !!target && score > target;
  const short = useShort();
  const [credits, setCredits] = useState<Credits | null>(null);
  const refresh = useCallback(() => { loadCredits().then(setCredits); }, []);
  useFocusEffect(refresh); // also after a visit to the Store
  useEffect(() => onPacksArrived(refresh), [refresh]);
  const title = target ? (won ? 'YOU WIN!' : 'SO CLOSE!') : timeUp ? "TIME'S UP!" : 'GAME OVER';
  const note = !target ? properName(name) : won ? `You beat your friend by ${num(score - target)}` : `${num(target - score + 1)} more to take the lead`;
  // playing your own game again uses a game; a friend's challenge is always free
  const paid = credits?.gamesRemaining ?? 0;
  const games = paid + (credits?.freeGames ?? 0);
  const againSub = target ? 'Free' : paid > 0 ? (paid === 1 ? 'Endless Mode, uses your last game' : `Endless Mode, uses 1 of your ${paid} games`) : 'Uses your free 30-second game';
  const offer = blitz && credits !== null && paid === 0; // no need to sell Endless Mode to someone who has it
  return (
    <View style={styles.cover}>
      <Animated.View style={[styles.panel, { maxHeight: '94%' }, useIn()]}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ alignSelf: 'stretch' }} contentContainerStyle={{ alignItems: 'center' }}>
          {won ? <Icon name="crown" size={short ? 36 : 48} /> : null}
          <Txt v="display" size={short ? 30 : 38} color={won ? C.gold : C.text} center>{title}</Txt>
          {note ? <Txt size={15} color={C.dim} center numberOfLines={2}>{note}</Txt> : null}
          <CountUp to={score} color={won ? C.gold : C.cyan} size={short ? 46 : blitz ? 60 : 72} />
          {short && blitz ? null : (
            <View style={styles.stats}>
              <Stat icon="check" value={num(stats.dodged)} label="Dodged" />
              <Stat icon="target" value={num(stats.closeCalls)} label="Close calls" />
              <Stat icon="bolt" value={`x${Math.max(1, stats.bestCombo)}`} label="Best combo" />
            </View>
          )}
          <Btn label={target ? 'CHALLENGE BACK' : 'CHALLENGE A FRIEND'} icon="share" kind="hot" size={short ? 'md' : 'lg'} onPress={onChallenge} style={styles.wide} />
          {offer ? <Offer onAdded={refresh} /> : null}
          {target || games > 0 ? <Btn label="PLAY AGAIN" icon="play" kind="cool" onPress={onAgain} sub={againSub} style={styles.wide} /> : null}
          {!target && !blitz && credits && games === 0 ? <Btn label="GET MORE GAMES" icon="store" kind="cool" onPress={onAgain} style={styles.wide} /> : null}
          {!target && credits?.freeAt ? <Txt size={13.5} color={C.dim} center style={{ marginTop: 9 }}>{`Next free game in ${waitText(credits.freeAt)}`}</Txt> : null}
          <View style={styles.pair}>
            <Btn label="SCORES" icon="trophy" kind="plain" size="sm" onPress={onFame} style={{ flex: 1 }} />
            <Btn label="HOME" kind="plain" size="sm" onPress={onHome} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  shade: { textShadowColor: 'rgba(4,6,24,0.8)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6, paddingHorizontal: 12, paddingVertical: 2 },
  start: { alignItems: 'center', paddingHorizontal: 22, gap: 8 },
  mission: { gap: 0, marginTop: 2, backgroundColor: 'rgba(6,10,34,0.55)', borderRadius: 20, paddingVertical: 6, paddingLeft: 10, paddingRight: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  missionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  load: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(6,10,34,0.55)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 5 },
  tap: { position: 'absolute', left: 0, right: 0, bottom: '21%', alignItems: 'center' },
  cover: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(5,8,28,0.72)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  panel: { width: '100%', maxWidth: 380, alignItems: 'center', backgroundColor: 'rgba(17,24,58,0.96)', borderRadius: 28, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 20, paddingVertical: 20 },
  wide: { alignSelf: 'stretch', marginTop: 11 },
  pair: { flexDirection: 'row', gap: 10, marginTop: 11, alignSelf: 'stretch' },
  stats: { flexDirection: 'row', alignSelf: 'stretch', gap: 8, marginTop: 2, marginBottom: 3 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 16, paddingVertical: 9 },
  track: { width: 240, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden', marginBottom: 6 },
  trackFill: { width: 240, height: 8, borderRadius: 4, backgroundColor: C.cyan },
});
