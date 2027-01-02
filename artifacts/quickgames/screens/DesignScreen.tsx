import React, { useRef, useState } from 'react';
import { Animated, Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EnemySprite } from '../art/enemies';
import { Icon } from '../art/icons';
import { GoalSprite } from '../art/items';
import { HeroSprite, RideSprite } from '../art/rides';
import { ENEMIES, GOAL_LABEL, GOALS, HEROES_LIST, LABEL, NO_NAME, RIDES, WORLDS, type Design, type EnemyId, type GoalId, type HeroId, type RideId, type WorldId } from '../game/catalog';
import { SCENES } from '../game/Scene';
import { spendGame } from '../lib/credits';
import { buzz } from '../lib/haptics';
import type { ScreenProps } from '../types';
import { Btn, NATIVE, RoundBtn, Txt } from '../ui/kit';
import { C, FONT } from '../ui/theme';

type Key = 'world' | 'ride' | 'hero' | 'enemy' | 'goal';
type Choices = Partial<Omit<Design, 'name'>>;

const STEPS: { key: Key | 'name'; title: string; hint: string; options: readonly string[] }[] = [
  { key: 'world', title: 'Pick your world', hint: 'Where does your game take place?', options: WORLDS },
  { key: 'ride', title: 'Choose your ride', hint: 'What will you fly in?', options: RIDES },
  { key: 'hero', title: 'Pick your hero', hint: 'Who is in the driving seat?', options: HEROES_LIST },
  { key: 'enemy', title: 'Pick your enemies', hint: 'What will you be dodging?', options: ENEMIES },
  { key: 'goal', title: 'Set your goal', hint: 'What will you collect?', options: GOALS },
  { key: 'name', title: 'Name your game', hint: 'Give it a cool name, or leave it blank.', options: [] },
];

function Art({ step, id, size, hero }: { step: Key; id: string; size: number; hero: HeroId }) {
  if (step === 'world') return <Image source={SCENES[id as WorldId].thumb} style={{ width: size, height: size * 0.82, borderRadius: 14 }} resizeMode="cover" />;
  if (step === 'ride') return <RideSprite ride={id as RideId} hero={hero} width={size} />;
  if (step === 'hero') return <HeroSprite hero={id as HeroId} width={size * 1.04} />;
  if (step === 'enemy') return <EnemySprite enemy={id as EnemyId} size={size * 0.84} />;
  return <GoalSprite goal={id as GoalId} size={size * 0.84} />;
}

export default function DesignScreen({ navigation }: ScreenProps<'Design'>) {
  const { width: W } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [choices, setChoices] = useState<Choices>({});
  const [name, setName] = useState('');
  const fade = useRef(new Animated.Value(1)).current;
  const building = useRef(false);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const card = (W - 52) / 2;

  const turn = (to: number) => {
    Animated.timing(fade, { toValue: 0, duration: 120, useNativeDriver: NATIVE }).start(() => {
      setStep(to);
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: NATIVE }).start();
    });
  };

  const next = async () => {
    if (building.current) return;
    buzz.light();
    if (!last) { turn(step + 1); return; }
    building.current = true;
    // a game is only used up here, so changing your mind while choosing costs nothing
    let used: 'paid' | 'free' | null = 'free';
    try {
      used = await spendGame();
    } catch (e) {
      console.log('Could not update credits', e);
    }
    if (!used) { building.current = false; navigation.navigate('Store'); return; }
    navigation.replace('Building', { design: { ...(choices as Omit<Design, 'name'>), name: name.trim() || NO_NAME }, blitz: used === 'free' });
  };
  const back = () => (step === 0 ? navigation.goBack() : turn(step - 1));

  const ready = s.key === 'name' || !!choices[s.key]; // a name is optional

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.top}>
        <RoundBtn icon="back" label="Back" onPress={back} />
        <View style={styles.dots}>
          {STEPS.map((_, i) => <View key={i} style={[styles.dot, i < step ? { backgroundColor: C.cyan } : i === step ? { backgroundColor: C.orange, flex: 2 } : null]} />)}
        </View>
        <Txt v="display" size={17} color={C.dim}>{step + 1}/{STEPS.length}</Txt>
      </View>

      <Animated.View style={{ flex: 1, opacity: fade }}>
        <View style={{ paddingHorizontal: 20, marginBottom: 12 }}>
          <Txt v="display" size={31} style={{ paddingHorizontal: 0 }}>{s.title}</Txt>
          <Txt size={16} color={C.dim}>{s.hint}</Txt>
        </View>

        {s.key === 'name' ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}>
            <TextInput
              style={styles.input}
              placeholder="Type a name"
              placeholderTextColor="#6672A6"
              value={name}
              onChangeText={setName}
              maxLength={24}
              autoFocus
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => { if (ready) next(); }}
            />
            <Txt size={13} color={C.dim} style={{ textAlign: 'right', marginTop: 5 }}>{name.length}/24</Txt>
            {choices.world && choices.ride && choices.hero ? (
              <View style={styles.preview}>
                <Image source={SCENES[choices.world].thumb} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={{ position: 'absolute', left: '5%', top: '26%' }}><RideSprite ride={choices.ride} hero={choices.hero} width={W * 0.4} /></View>
                {choices.goal ? <View style={{ position: 'absolute', right: '30%', top: '9%' }}><GoalSprite goal={choices.goal} size={54} /></View> : null}
                {choices.enemy ? <View style={{ position: 'absolute', right: '2%', top: '24%' }}><EnemySprite enemy={choices.enemy} size={W * 0.3} /></View> : null}
              </View>
            ) : null}
          </ScrollView>
        ) : (
          // a fresh list for each step, so it always starts at the top
          <ScrollView key={s.key} showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
            {s.options.map((id) => {
              const key = s.key as Key;
              const on = choices[key] === id;
              const label = key === 'goal' ? GOAL_LABEL[id as GoalId] : LABEL[id as keyof typeof LABEL];
              return (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={label}
                  onPress={() => { buzz.pick(); setChoices((c) => ({ ...c, [key]: id })); }}
                  style={({ pressed }) => [styles.option, { width: card, transform: [{ scale: pressed ? 0.97 : 1 }] }, on && styles.optionOn]}
                >
                  <View style={{ height: card * 0.72, alignItems: 'center', justifyContent: 'center' }}>
                    <Art step={key} id={id} size={card - 24} hero={choices.hero ?? 'robot'} />
                  </View>
                  <Txt v="display" size={16} center color={on ? C.gold : C.text} numberOfLines={1}>{label}</Txt>
                  {on ? <View style={styles.tick}><Icon name="check" size={15} color={C.ink} /></View> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </Animated.View>

      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 14) + 4 }}>
        <Btn label={last ? 'BUILD MY GAME' : 'NEXT'} icon={last ? 'bolt' : 'arrow'} size="lg" disabled={!ready} onPress={next} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  dots: { flex: 1, flexDirection: 'row', gap: 5 },
  dot: { flex: 1, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, paddingBottom: 16 },
  option: { backgroundColor: C.card, borderRadius: 22, borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.07)', padding: 10, alignItems: 'center', gap: 4 },
  optionOn: { borderColor: C.gold, backgroundColor: '#26305F' },
  tick: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  input: { fontFamily: FONT.display, fontSize: 25, color: C.text, backgroundColor: C.card, borderRadius: 18, borderWidth: 2, borderColor: 'rgba(61,243,255,0.45)', paddingHorizontal: 18, paddingVertical: 14, textAlign: 'center' },
  preview: { marginTop: 14, height: 210, borderRadius: 22, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.14)' },
});
