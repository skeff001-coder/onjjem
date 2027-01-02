// "Want more?" on the card at the end of a 30-second game: the four game packs, one tap each.
import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Icon } from '../art/icons';
import { GAME_PACKS } from '../lib/purchases';
import { usePacks } from '../lib/usePacks';
import { Txt } from '../ui/kit';
import { C } from '../ui/theme';

export function Offer({ onAdded }: { onAdded: () => void }) {
  const { priceOf, buy, buying } = usePacks(onAdded);
  const small = useWindowDimensions().width < 350;
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Icon name="flame" size={small ? 15 : 18} />
        <Txt v="display" size={small ? 11 : 14} numberOfLines={1} allowFontScaling={false}>WANT ENDLESS MODE & MORE GAMES?</Txt>
      </View>
      <View style={styles.row}>
        {GAME_PACKS.map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.label}, ${priceOf(p)}`} onPress={() => buy(p)} style={({ pressed }) => [styles.pack, { opacity: pressed ? 0.7 : 1 }]}>
            <Txt v="display" size={22} center>{p.games}</Txt>
            <Txt size={11} color={C.dim} center>{p.games === 1 ? 'Game' : 'Games'}</Txt>
            <Txt v="display" size={13} color={C.cyan} center numberOfLines={1} adjustsFontSizeToFit>{buying === p.id ? '...' : priceOf(p)}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', marginTop: 11, padding: 9, borderRadius: 20, backgroundColor: 'rgba(255,138,61,0.14)', borderWidth: 1.5, borderColor: 'rgba(255,138,61,0.65)' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, marginBottom: 7 },
  row: { flexDirection: 'row', gap: 6 },
  pack: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 14, backgroundColor: 'rgba(6,10,34,0.75)' },
});
