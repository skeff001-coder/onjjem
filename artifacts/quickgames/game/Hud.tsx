// The score bar, hearts, power-ups and the rocket button.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Icon } from '../art/icons';
import { NATIVE, RoundBtn, Txt } from '../ui/kit';
import { C } from '../ui/theme';
import { LIVES } from './engine';

export type HudState = {
  score: number;
  lives: number;
  shields: number;
  rockets: number;
  combo: number;
  /** Seconds left in a Blitz game, or null in Endless Mode. */
  time: number | null;
  /** Current power-up with its full length in ms, so the bar can drain. `id` changes each time. */
  power: { kind: 'fire' | 'slow'; ms: number; id: number } | null;
};

type Props = { hud: HudState; top: number; bottom: number; target?: number; playing: boolean; onQuit: () => void; onFire: () => void };

const usePop = (value: number, from: number) => {
  const s = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    s.setValue(from);
    Animated.spring(s, { toValue: 1, speed: 26, bounciness: 12, useNativeDriver: NATIVE }).start();
  }, [value, from, s]);
  return s;
};

function PowerBar({ power }: { power: NonNullable<HudState['power']> }) {
  const t = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    t.setValue(1);
    const a = Animated.timing(t, { toValue: 0, duration: power.ms, easing: Easing.linear, useNativeDriver: NATIVE });
    a.start();
    return () => a.stop();
  }, [power.id, power.ms, t]);
  const fire = power.kind === 'fire';
  const color = fire ? '#FF8A2F' : '#5CB8FF';
  return (
    <View style={[styles.power, { borderColor: color }]}>
      <Icon name={fire ? 'flame' : 'clock'} size={18} />
      <Txt v="display" size={13} allowFontScaling={false} style={{ marginRight: 2 }}>{fire ? 'FIRE' : 'SLOW-MO'}</Txt>
      <View style={styles.track}>
        <Animated.View style={[styles.trackFill, { backgroundColor: color, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-58, 0] }) }] }]} />
      </View>
    </View>
  );
}

/** The Blitz countdown. It turns red and thumps for the last five seconds. */
function Clock({ left }: { left: number }) {
  const thump = useRef(new Animated.Value(1)).current;
  const low = left <= 5;
  useEffect(() => {
    if (!low) return;
    thump.setValue(1.32);
    Animated.spring(thump, { toValue: 1, speed: 14, bounciness: 8, useNativeDriver: NATIVE }).start();
  }, [left, low, thump]);
  return (
    <Animated.View style={[styles.clock, low ? styles.clockLow : null, { transform: [{ scale: thump }] }]}>
      <Icon name="clock" size={20} />
      <Txt v="display" size={24} allowFontScaling={false} color={low ? '#FFB3C6' : '#FFFFFF'}>{`0:${String(left).padStart(2, '0')}`}</Txt>
    </Animated.View>
  );
}

export const Hud = React.memo(function Hud({ hud, top, bottom, target, playing, onQuit, onFire }: Props) {
  const scorePop = usePop(hud.score, 1.16);
  const comboPop = usePop(hud.combo, 1.5);
  const beaten = !!target && hud.score > target;
  // on the narrowest phones the clock and target shrink a little, to miss the shield count
  const narrow = useWindowDimensions().width < 360;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!beaten) { flash.setValue(0); return; }
    const a = Animated.loop(Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 230, useNativeDriver: NATIVE }),
      Animated.timing(flash, { toValue: 0, duration: 230, useNativeDriver: NATIVE }),
    ]), { iterations: 6 });
    a.start();
    return () => a.stop();
  }, [beaten, flash]);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={[styles.row, { top: top + 4 }]}>
        <View pointerEvents="none" style={styles.left}>
          <View style={styles.hearts}>
            {Array.from({ length: LIVES }, (_, i) => <Icon key={i} name={i < hud.lives ? 'heart' : 'heartOff'} size={25} />)}
          </View>
          <View style={[styles.chip, hud.shields > 0 ? styles.chipOn : null]}>
            <Icon name="shield" size={17} />
            <Txt v="display" size={15} allowFontScaling={false}>{hud.shields}</Txt>
          </View>
        </View>

        <View pointerEvents="none" style={styles.middle}>
          <Animated.View style={{ transform: [{ scale: scorePop }] }}>
            <Txt v="display" size={44} center allowFontScaling={false} style={styles.score} numberOfLines={1}>{hud.score.toLocaleString('en-GB')}</Txt>
          </Animated.View>
          {hud.time !== null || target ? (
            <View style={[styles.pills, narrow && target ? { transform: [{ scale: 0.85 }] } : null]}>
              {hud.time !== null ? <Clock left={hud.time} /> : null}
              {target ? (
                <Animated.View style={[styles.target, beaten ? styles.targetBeaten : null, { transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.13] }) }] }]}>
                  <Icon name={beaten ? 'crown' : 'target'} size={16} color={C.gold} />
                  <Txt v="display" size={15} numberOfLines={1} allowFontScaling={false} color={beaten ? '#FFFFFF' : C.gold}>{beaten ? 'YOU BEAT IT!' : `TARGET: ${target.toLocaleString('en-GB')}`}</Txt>
                </Animated.View>
              ) : null}
            </View>
          ) : null}
          {hud.combo > 1 ? (
            <Animated.View style={{ transform: [{ scale: comboPop }], marginTop: 2 }}>
              <Txt v="display" size={20} center allowFontScaling={false} color={C.gold} style={styles.score}>COMBO x{hud.combo}</Txt>
            </Animated.View>
          ) : null}
        </View>

        <View pointerEvents="box-none" style={styles.right}>
          <RoundBtn icon="close" label="Leave game" size={38} onPress={onQuit} />
        </View>
      </View>

      {hud.power ? (
        <View pointerEvents="none" style={[styles.powerRow, { bottom: bottom + 22 }]}>
          <PowerBar key={hud.power.id} power={hud.power} />
        </View>
      ) : null}

      {playing ? (
        // onTouchStart, not onPress: it fires instantly and works while another finger is steering
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Fire rocket, ${hud.rockets} left`}
          onTouchStart={onFire}
          style={[styles.fire, { bottom: bottom + 12, opacity: hud.rockets > 0 ? 1 : 0.35 }]}
        >
          <Icon name="rocket" size={34} />
          <View style={styles.count}>
            <Txt v="display" size={14} allowFontScaling={false} color={C.ink}>{hud.rockets}</Txt>
          </View>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'flex-start' },
  left: { width: 84, gap: 7 },
  middle: { flex: 1, alignItems: 'center', marginTop: -8 },
  right: { width: 84, alignItems: 'flex-end' },
  hearts: { flexDirection: 'row', gap: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 3, backgroundColor: 'rgba(6,10,34,0.5)', borderRadius: 13, paddingLeft: 8, paddingRight: 7, paddingVertical: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  chipOn: { borderColor: 'rgba(43,255,160,0.7)' },
  score: { textShadowColor: 'rgba(4,6,24,0.75)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 5, paddingHorizontal: 10 },
  // wider than the middle column, so the clock and the target fit side by side on every iPhone
  pills: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11, width: 280, marginTop: -3, marginBottom: 3 },
  // (solid backgrounds: iPhone can only draw the glow quickly round a solid shape)
  clock: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 36, backgroundColor: '#0A1334', borderRadius: 18, paddingLeft: 9, paddingRight: 7, borderWidth: 2, borderColor: '#3DF3FF', shadowColor: '#3DF3FF', shadowOpacity: 0.95, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  clockLow: { backgroundColor: '#3A0A22', borderColor: '#FF4D7D', shadowColor: '#FF4D7D' },
  target: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, backgroundColor: '#1D1A3A', borderRadius: 18, paddingLeft: 10, paddingRight: 8, borderWidth: 2, borderColor: '#FFC93C' },
  targetBeaten: { backgroundColor: '#0E9A5C', borderColor: '#7CFFC8', shadowColor: '#2BFFA0', shadowOpacity: 1, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  powerRow: { position: 'absolute', left: 14, right: 100, alignItems: 'flex-start' },
  power: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(6,10,34,0.62)', borderRadius: 17, borderWidth: 1.5, paddingLeft: 9, paddingRight: 12, paddingVertical: 6 },
  track: { width: 58, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  trackFill: { width: 58, height: 7, borderRadius: 4 },
  fire: { position: 'absolute', right: 14, width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(255,61,110,0.34)', borderWidth: 2.5, borderColor: '#FF6B96', alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -5, right: -5, minWidth: 25, height: 23, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
});
