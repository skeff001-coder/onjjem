// Shared building blocks for every screen: text, gradient fills, buttons and panels.
import React, { useRef } from 'react';
import { Animated, Dimensions, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, TextProps, TextStyle, ViewStyle } from 'react-native';
import Svg, { Defs, Rect } from 'react-native-svg';
import { Icon, type IconName } from '../art/icons';
import { Lin, url } from '../art/kit';
import { C, FONT } from './theme';

/** Animations run on the phone's own animation engine. The browser used for testing has none. */
export const NATIVE = Platform.OS !== 'web';

/** Big button text, sized so the longest label fits on every iPhone. */
const SCREEN = Dimensions.get('window').width;
const BIG = SCREEN < 350 ? 18 : SCREEN < 385 ? 21 : 23;

type TxtProps = TextProps & { v?: 'display' | 'text'; size?: number; color?: string; center?: boolean };

/** All text goes through here. The slanted display font needs a little side room or iPhone trims it. */
export function Txt({ v = 'text', size = 15, color = C.text, center, style, ...rest }: TxtProps) {
  const base: TextStyle = {
    fontFamily: FONT[v],
    fontSize: size,
    lineHeight: Math.ceil(size * 1.26),
    color,
    textAlign: center ? 'center' : undefined,
    paddingHorizontal: v === 'display' ? Math.ceil(size * 0.1) : 0,
  };
  return <Text maxFontSizeMultiplier={1.1} style={[base, style]} {...rest} />;
}

/** Fills its parent with a gradient, with a soft sheen fading down from the top. */
export const Fill = React.memo(function Fill({ from, to, gloss = 0.18, across = false }: { from: string; to: string; gloss?: number; across?: boolean }) {
  const id = `fill${from}${to}${across ? 'x' : 'y'}`.replace(/#/g, '');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <Lin id={id} v={across ? [0, 0, 1, 0] : [0, 0, 0, 1]} s={[[0, from], [1, to]]} />
          <Lin id={`${id}s`} s={[[0, '#FFFFFF', gloss * 1.9], [0.55, '#FFFFFF', 0], [0.8, '#000000', 0], [1, '#000000', gloss * 0.8]]} />
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill={url(id)} />
        {gloss ? <Rect x={0} y={0} width={100} height={100} fill={url(`${id}s`)} /> : null}
      </Svg>
    </View>
  );
});

const KINDS = {
  hot: { from: '#FF8A3D', to: '#FF2E7A', text: '#FFFFFF', across: true },
  cool: { from: '#3DF3FF', to: '#2F8CFF', text: C.ink, across: true },
  gold: { from: '#FFE27A', to: '#FF9F1C', text: '#3A1A00', across: false },
  plain: { from: '#2A3670', to: '#1C2652', text: '#FFFFFF', across: false },
};

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: keyof typeof KINDS;
  icon?: IconName;
  size?: 'lg' | 'md' | 'sm';
  sub?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Btn({ label, onPress, kind = 'hot', icon, size = 'md', sub, disabled, style }: BtnProps) {
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(s, { toValue: v, speed: 40, bounciness: 8, useNativeDriver: NATIVE }).start();
  const k = KINDS[kind];
  const h = size === 'lg' ? 66 : size === 'md' ? 54 : 46;
  const f = size === 'lg' ? BIG : size === 'md' ? 18 : 15;
  return (
    <Animated.View style={[{ transform: [{ scale: s }], opacity: disabled ? 0.38 : 1 }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => to(0.95)}
        onPressOut={() => to(1)}
        style={[styles.btn, { minHeight: sub ? h + 12 : h, borderRadius: h * 0.36 }]}
      >
        <Fill from={k.from} to={k.to} across={k.across} gloss={kind === 'plain' ? 0.05 : 0.18} />
        <View style={styles.btnRow}>
          {icon ? <Icon name={icon} size={f * 1.3} color={k.text} /> : null}
          <Txt v="display" size={f} color={k.text} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ flexShrink: 1 }}>
            {label}
          </Txt>
        </View>
        {sub ? (
          <Txt size={12.5} color={k.text} style={{ opacity: 0.75, marginTop: -2 }}>
            {sub}
          </Txt>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export function RoundBtn({ icon, onPress, label, size = 44 }: { icon: IconName; onPress: () => void; label: string; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [styles.round, { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={size * 0.46} />
    </Pressable>
  );
}

export const Card = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[styles.card, style]}>{children}</View>
);

/** Title bar with a back button, used by every screen except Home and the game itself. */
export function TopBar({ title, onBack, right, color = C.text }: { title: string; onBack: () => void; right?: React.ReactNode; color?: string }) {
  return (
    <View style={styles.bar}>
      <RoundBtn icon="back" label="Back" onPress={onBack} />
      <Txt v="display" size={24} color={color} center style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </Txt>
      <View style={{ width: 44, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, paddingVertical: 8 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '100%' },
  round: { backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  card: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 16 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
});
