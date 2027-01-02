// The eight heroes. Each head is drawn around (0,0), about 72 units wide, facing right.
import React from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { HeroId } from '../game/catalog';
import { Glow, Lin, Rad, url } from './kit';

export type HeroArt = {
  defs: React.ReactNode;
  /** Capes, tails and scarves that sit behind everything else. */
  behind?: React.ReactNode;
  head: React.ReactNode;
  /** Suit colours for the body: main, shade, trim. */
  suit: [string, string, string];
};

const bust = (id: string) => (
  <Path d="M-32 62C-34 38-18 27 0 27C18 27 34 38 32 62Z" fill={url(id)} />
);

export const HEROES: Record<HeroId, HeroArt> = {
  astronaut: {
    suit: ['#F4F7FF', '#9DAFD0', '#FF7A2F'],
    defs: (
      <>
        <Rad id="hAs1" c={[0.36, 0.28]} r={0.8} s={[[0, '#FFFFFF'], [0.5, '#E4EBFA'], [1, '#8EA0C6']]} />
        <Lin id="hAs2" v={[0, 0, 0.7, 1]} s={[[0, '#FFE08A'], [0.35, '#FF9A3D'], [0.72, '#C93A7C'], [1, '#3A1B6B']]} />
        <Lin id="hAs3" s={[[0, '#FFFFFF'], [1, '#A9B8D8']]} />
      </>
    ),
    head: (
      <>
        {bust('hAs3')}
        <Path d="M-27 33C-12 44 12 44 27 33L29 40C12 52-12 52-29 40Z" fill="#FF7A2F" />
        <Circle cx={0} cy={0} r={36} fill={url('hAs1')} />
        <Path d="M-10-19C2-29 26-25 32-6C36 10 27 24 8 25C-6 26-17 17-18 3C-18-7-16-14-10-19Z" fill="#2A1A4A" />
        <Path d="M-7-16C4-25 24-21 29-5C33 9 25 21 8 22C-5 22-14 14-15 3C-15-6-13-12-7-16Z" fill={url('hAs2')} />
        <Path d="M-2-14C6-19 14-19 20-15C12-15 2-11-5-2C-7-7-6-11-2-14Z" fill="#FFFFFF" fillOpacity={0.85} />
        <Path d="M25 6C23 13 18 17 12 18C17 14 21 9 22 3Z" fill="#FFFFFF" fillOpacity={0.35} />
        <Circle cx={-25} cy={4} r={9} fill="#6E80A8" />
        <Circle cx={-25} cy={4} r={5.5} fill="#FF7A2F" />
        <Path d="M-27-5L-31-32" stroke="#8EA0C6" strokeWidth={3} strokeLinecap="round" />
        <Circle cx={-31} cy={-34} r={4.5} fill="#FF4D6D" />
      </>
    ),
  },

  ninja: {
    suit: ['#3B3F75', '#15172F', '#FF2E63'],
    defs: (
      <>
        <Rad id="hNi1" c={[0.34, 0.24]} r={0.85} s={[[0, '#565C9C'], [0.45, '#2B2F5C'], [1, '#0E1026']]} />
        <Lin id="hNi2" v={[1, 0, 0, 0]} s={[[0, '#FF5C86'], [0.5, '#F0235A'], [1, '#8E0D3A']]} />
        <Glow id="hNi3" color="#35F2FF" power={0.95} />
        <Lin id="hNi4" s={[[0, '#3B3F75'], [1, '#15172F']]} />
        <Lin id="hNi5" s={[[0, '#FFFFFF'], [1, '#8FA2C8']]} />
      </>
    ),
    behind: (
      <>
        <Path d="M-24-14C-44-26-58-14-80-24C-74-12-64-6-52-5C-62 0-72 2-84 0C-68 14-42 12-22 2Z" fill={url('hNi2')} />
        <Path d="M-26-10C-44-16-56-10-70-16" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={2} strokeLinecap="round" fill="none" />
      </>
    ),
    head: (
      <>
        {bust('hNi4')}
        <Path d="M-22 34L10 58M22 34L-10 58" stroke="#FF2E63" strokeWidth={4} strokeLinecap="round" />
        <Circle cx={0} cy={0} r={35} fill={url('hNi1')} />
        <Path d="M-13-10C4-16 24-15 33-8C35 0 33 7 29 9C14 14-5 12-16 5C-18-1-17-7-13-10Z" fill="#070816" />
        <Circle cx={6} cy={-1} r={13} fill={url('hNi3')} />
        <Circle cx={24} cy={-1} r={11} fill={url('hNi3')} />
        <Path d="M-3-4C2-7 9-5 13 1C7 4 0 4-3-4Z" fill="#CFFCFF" />
        <Path d="M30-4C26-7 20-5 17 1C22 4 28 3 30-4Z" fill="#CFFCFF" />
        <Path d="M-34-10C-20-27 16-31 31-17L34-8C18-21-16-19-35-3Z" fill={url('hNi2')} />
        <Rect x={4} y={-28} width={19} height={12} rx={3} transform="rotate(10 13 -22)" fill={url('hNi5')} />
        <Path d="M10-24L17-19M17-24.500L10-18.500" stroke="#3B3F75" strokeWidth={2} strokeLinecap="round" />
      </>
    ),
  },

  robot: {
    suit: ['#C9D8F0', '#5B7099', '#18E0C8'],
    defs: (
      <>
        <Lin id="hRo1" v={[0, 0, 0.5, 1]} s={[[0, '#F6FAFF'], [0.5, '#BACAE6'], [1, '#6E82AC']]} />
        <Lin id="hRo2" v={[0, 0, 1, 1]} s={[[0, '#1B2C5C'], [1, '#050A1C']]} />
        <Glow id="hRo3" color="#2BFFE0" power={0.9} />
        <Glow id="hRo4" color="#FF4D6D" power={0.9} />
      </>
    ),
    head: (
      <>
        {bust('hRo1')}
        <Rect x={-10} y={40} width={22} height={13} rx={4} fill="#18E0C8" />
        <Path d="M-4-28L-8-46" stroke="#7F93BC" strokeWidth={4} strokeLinecap="round" />
        <Circle cx={-9} cy={-49} r={13} fill={url('hRo4')} />
        <Circle cx={-9} cy={-49} r={5.5} fill="#FF6F87" />
        <Rect x={-42} y={-10} width={14} height={22} rx={6} fill="#5B7099" />
        <Rect x={-34} y={-30} width={68} height={58} rx={19} fill={url('hRo1')} />
        <Path d="M-24-25C-10-29 12-29 24-24" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Rect x={-19} y={-17} width={50} height={35} rx={12} fill={url('hRo2')} />
        <Circle cx={-2} cy={-2} r={13} fill={url('hRo3')} />
        <Circle cx={19} cy={-2} r={13} fill={url('hRo3')} />
        <Rect x={-7} y={-9} width={9} height={14} rx={4.5} fill="#8BFFF0" />
        <Rect x={15} y={-9} width={9} height={14} rx={4.5} fill="#8BFFF0" />
        <Path d="M3 11C7 14 12 14 16 11" stroke="#8BFFF0" strokeWidth={2.600} strokeLinecap="round" fill="none" />
        <Path d="M-14-11C-10-15-4-16 2-16" stroke="#FFFFFF" strokeOpacity={0.4} strokeWidth={2.500} strokeLinecap="round" fill="none" />
      </>
    ),
  },

  wizard: {
    suit: ['#7A3FF2', '#35147E', '#FFC93C'],
    defs: (
      <>
        <Lin id="hWi1" v={[0, 0, 1, 1]} s={[[0, '#B07CFF'], [0.45, '#7433EE'], [1, '#2F0F7A']]} />
        <Rad id="hWi2" c={[0.45, 0.35]} r={0.7} s={[[0, '#FFDDBF'], [1, '#E29A6C']]} />
        <Lin id="hWi3" s={[[0, '#FFFFFF'], [0.6, '#E6EBFB'], [1, '#A9B5DA']]} />
        <Lin id="hWi4" s={[[0, '#FFE48A'], [1, '#F0A018']]} />
        <Glow id="hWi5" color="#FFE27A" power={0.8} />
      </>
    ),
    head: (
      <>
        {bust('hWi1')}
        <Circle cx={4} cy={6} r={26} fill={url('hWi2')} />
        <Path d="M-22 8C-30 36-10 62 12 60C34 56 38 30 31 12C24 20 16 17 12 14C4 20-8 18-12 8C-16 6-19 6-22 8Z" fill={url('hWi3')} />
        <Path d="M-8 30C-4 42 4 50 12 52M12 28C12 38 14 44 18 48" stroke="#9AA7CF" strokeOpacity={0.6} strokeWidth={2} strokeLinecap="round" fill="none" />
        <Path d="M1-3C5-7 11-7 14-3M21-3C24-6 28-6 30-3" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Circle cx={8} cy={4} r={3.400} fill="#2A1746" />
        <Circle cx={25} cy={4} r={3.400} fill="#2A1746" />
        <Circle cx={18} cy={10} r={4.500} fill="#F0A57A" />
        <Path d="M-24-10C-18-34-22-54-44-64C-14-72 16-48 28-12C12-18-8-18-24-10Z" fill={url('hWi1')} />
        <Path d="M-14-22C-10-38-14-54-28-62" stroke="#E3CCFF" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M-26-9C-10-19 16-19 30-10L31-17C16-26-10-26-25-17Z" fill={url('hWi4')} />
        <Path d="M-44-4C-26-18 26-20 46-6C32 0 20-6 2-6C-16-6-32 2-44-4Z" fill={url('hWi1')} />
        <Circle cx={2} cy={-36} r={14} fill={url('hWi5')} />
        <Path d="M2-45L4.700-39L11-38.400L6.300-34L7.700-27.700L2-31L-3.700-27.700L-2.300-34L-7-38.400L-.700-39Z" fill="#FFF3B8" />
      </>
    ),
  },

  pirate: {
    suit: ['#D7263D', '#6E0E1E', '#FFD166'],
    defs: (
      <>
        <Rad id="hPi1" c={[0.45, 0.35]} r={0.75} s={[[0, '#FFD3A8'], [1, '#CF7F4E']]} />
        <Lin id="hPi2" v={[0, 0, 0.3, 1]} s={[[0, '#4A4668'], [0.5, '#232038'], [1, '#0C0A18']]} />
        <Lin id="hPi3" s={[[0, '#FF5A6E'], [1, '#A3122A']]} />
        <Lin id="hPi4" s={[[0, '#FFF1B0'], [1, '#E29A15']]} />
      </>
    ),
    behind: (
      <Path d="M-26-4C-42-8-52 2-66-2C-60 8-50 10-44 10C-52 16-58 18-66 18C-52 28-34 20-24 8Z" fill={url('hPi3')} />
    ),
    head: (
      <>
        {bust('hPi3')}
        <Path d="M-14 30L2 50L18 30Z" fill="#FFF7E8" />
        <Circle cx={2} cy={5} r={30} fill={url('hPi1')} />
        <Path d="M-26 14C-22 34-6 40 8 38C22 36 32 26 32 12C26 22 18 24 10 23C-4 24-16 22-26 14Z" fill="#4B2A1C" />
        <Path d="M6 24C12 28 20 27 25 22" stroke="#FFF7E8" strokeWidth={3.500} strokeLinecap="round" fill="none" />
        <Path d="M-28-4C-10-14 18-14 33-4L32 2C16-8-10-8-29 3Z" fill={url('hPi3')} />
        <Circle cx={7} cy={4} r={9} fill="#14101F" />
        <Path d="M-27 2L2 2M14 1L32-3" stroke="#14101F" strokeWidth={3.400} strokeLinecap="round" />
        <Circle cx={25} cy={5} r={5} fill="#FFFFFF" />
        <Circle cx={26.500} cy={5.500} r={2.800} fill="#23130C" />
        <Circle cx={-25} cy={20} r={5} stroke="#FFD166" strokeWidth={3} fill="none" />
        <Path d="M-50-8C-40-26-22-46 4-44C30-46 42-28 54-12C36-20 22-14 2-14C-18-14-34-18-50-8Z" fill={url('hPi2')} />
        <Path d="M-48-10C-34-19-18-16 2-16C22-16 36-21 51-13" stroke={url('hPi4')} strokeWidth={4} strokeLinecap="round" fill="none" />
        <Circle cx={4} cy={-30} r={7} fill="#FFFFFF" />
        <Rect x={0} y={-26} width={8} height={5} rx={2} fill="#FFFFFF" />
        <Circle cx={1.500} cy={-30} r={1.900} fill="#14101F" />
        <Circle cx={6.500} cy={-30} r={1.900} fill="#14101F" />
      </>
    ),
  },

  superhero: {
    suit: ['#12B5A6', '#07524F', '#FFB627'],
    defs: (
      <>
        <Rad id="hSu1" c={[0.45, 0.4]} r={0.7} s={[[0, '#FFD9B8'], [1, '#DE9466']]} />
        <Lin id="hSu2" v={[0, 0, 0.6, 1]} s={[[0, '#FFC46B'], [0.5, '#F08A24'], [1, '#9A4208']]} />
        <Lin id="hSu3" v={[0, 0, 1, 0]} s={[[0, '#8A3FFC'], [1, '#C86BFF']]} />
        <Lin id="hSu4" s={[[0, '#22D9C5'], [1, '#0A7E77']]} />
        <Lin id="hSu5" v={[1, 0, 0, 0.6]} s={[[0, '#FF9F45'], [0.5, '#FF5D3A'], [1, '#A81E3A']]} />
      </>
    ),
    behind: (
      <>
        <Path d="M-14 30C-40 20-62 36-92 22C-88 40-74 48-64 48C-74 56-84 58-94 56C-70 80-34 70-10 56Z" fill={url('hSu5')} />
        <Path d="M-20 36C-42 30-60 42-80 34" stroke="#FFE0B0" strokeOpacity={0.5} strokeWidth={2.500} strokeLinecap="round" fill="none" />
      </>
    ),
    head: (
      <>
        {bust('hSu4')}
        <Path d="M2 36L10 44L2 56L-6 44Z" fill="#FFD25E" />
        <Circle cx={2} cy={2} r={31} fill={url('hSu1')} />
        <Path d="M-31 6C-40-24-16-44 10-40C32-40 42-22 32-10C26-20 10-22-4-18C-16-16-20-8-20 4C-24 10-28 10-31 6Z" fill={url('hSu2')} />
        <Path d="M10-39C20-52 38-46 40-32C36-38 28-38 22-32Z" fill={url('hSu2')} />
        <Path d="M-18-30C-8-38 8-38 18-34" stroke="#FFF0C9" strokeOpacity={0.7} strokeWidth={3.500} strokeLinecap="round" fill="none" />
        <Path d="M-28-4C-8-12 20-12 34-6C36 4 30 11 23 10C18 9 17 5 14 5C11 5 9 11 1 11C-10 12-20 8-29 6Z" fill={url('hSu3')} />
        <Path d="M0-2C4-5 9-4 11 1C7 5 1 4 0-2Z" fill="#FFFFFF" />
        <Path d="M29-2C26-5 22-4 20 1C23 4 28 4 29-2Z" fill="#FFFFFF" />
        <Path d="M8 20C14 24 22 23 26 17" stroke="#8C3F22" strokeWidth={3} strokeLinecap="round" fill="none" />
      </>
    ),
  },

  alien: {
    suit: ['#7B5CFF', '#2D1A80', '#B6FF3C'],
    defs: (
      <>
        <Rad id="hAl1" c={[0.36, 0.26]} r={0.85} s={[[0, '#E6FF9E'], [0.4, '#8BE83A'], [1, '#1F7A2E']]} />
        <Lin id="hAl2" v={[0, 0, 0.4, 1]} s={[[0, '#3D2A78'], [1, '#05030F']]} />
        <Lin id="hAl3" s={[[0, '#8F73FF'], [1, '#35208F']]} />
        <Glow id="hAl4" color="#D6FF6B" power={0.95} />
      </>
    ),
    head: (
      <>
        {bust('hAl3')}
        <Path d="M-12-32C-16-46-24-50-30-54M12-34C16-46 24-50 30-52" stroke="#5FBF35" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Circle cx={-31} cy={-55} r={12} fill={url('hAl4')} />
        <Circle cx={31} cy={-53} r={12} fill={url('hAl4')} />
        <Circle cx={-31} cy={-55} r={5} fill="#F0FFC4" />
        <Circle cx={31} cy={-53} r={5} fill="#F0FFC4" />
        <Path d="M0-37C32-38 42-14 36 6C32 22 18 36 4 36C-14 36-34 22-37 0C-38-22-26-37 0-37Z" fill={url('hAl1')} />
        <Ellipse cx={4} cy={-1} rx={11} ry={15} transform="rotate(-14 4 -1)" fill={url('hAl2')} />
        <Ellipse cx={27} cy={-2} rx={8} ry={13} transform="rotate(12 27 -2)" fill={url('hAl2')} />
        <Ellipse cx={0} cy={-8} rx={4} ry={5} fill="#FFFFFF" fillOpacity={0.95} />
        <Ellipse cx={25} cy={-8} rx={2.800} ry={4} fill="#FFFFFF" fillOpacity={0.95} />
        <Circle cx={8} cy={5} r={2.200} fill="#B9A4FF" />
        <Path d="M10 23C15 26 21 25 24 21" stroke="#1B5E20" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M-24-20C-18-28-8-31 2-31" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={4} strokeLinecap="round" fill="none" />
      </>
    ),
  },

  cat: {
    suit: ['#2E6BFF', '#102A7A', '#FFD23F'],
    defs: (
      <>
        <Rad id="hCa1" c={[0.4, 0.28]} r={0.85} s={[[0, '#FFD08A'], [0.45, '#FF9E3D'], [1, '#C4540D']]} />
        <Lin id="hCa2" s={[[0, '#FFB45C'], [1, '#D9650F']]} />
        <Rad id="hCa3" c={[0.5, 0.4]} r={0.6} s={[[0, '#D6FF7A'], [1, '#3FBF5A']]} />
        <Lin id="hCa4" v={[0, 0, 1, 1]} s={[[0, '#9DF3FF'], [0.5, '#2AA9FF'], [1, '#1B3FBF']]} />
        <Lin id="hCa5" s={[[0, '#4C84FF'], [1, '#1738A0']]} />
      </>
    ),
    head: (
      <>
        {bust('hCa5')}
        <Path d="M-31-10L-32-46C-20-44-10-38-4-30Z" fill={url('hCa2')} />
        <Path d="M31-12L34-46C22-44 14-38 8-30Z" fill={url('hCa2')} />
        <Path d="M-25-18L-26-36C-19-34-14-31-11-27Z" fill="#FF8FA3" />
        <Path d="M26-20L28-36C22-34 17-31 14-27Z" fill="#FF8FA3" />
        <Path d="M0-32C24-33 38-16 36 4C34 24 18 34 2 34C-18 34-36 22-36 2C-36-18-22-31 0-32Z" fill={url('hCa1')} />
        <Path d="M-35 4L-22 4M-33 14L-21 11M-28-22L-20-14" stroke="#B5480A" strokeWidth={4.500} strokeLinecap="round" />
        <Path d="M12 30C0 30-6 22-2 15C4 8 24 8 30 14C33 22 26 30 12 30Z" fill="#FFF6E6" />
        <Ellipse cx={2} cy={3} rx={9} ry={10} fill={url('hCa3')} />
        <Ellipse cx={25} cy={3} rx={7.500} ry={9.500} fill={url('hCa3')} />
        <Ellipse cx={4} cy={3} rx={3.400} ry={7.500} fill="#10220F" />
        <Ellipse cx={26} cy={3} rx={3} ry={7} fill="#10220F" />
        <Circle cx={1} cy={-1} r={2.400} fill="#FFFFFF" />
        <Circle cx={23.500} cy={-1} r={2.200} fill="#FFFFFF" />
        <Path d="M12 14L20 14L16 19Z" fill="#FF6B8A" stroke="#FF6B8A" strokeWidth={2} strokeLinejoin="round" />
        <Path d="M16 19C15 24 10 25 7 22M16 19C17 24 22 25 25 22" stroke="#9C4A1A" strokeWidth={2} strokeLinecap="round" fill="none" />
        <Path d="M-4 18L-20 15M-4 22L-19 24M33 17L46 14M33 21L45 23" stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={1.800} strokeLinecap="round" />
        <Path d="M-34-12C-16-24 20-25 34-14" stroke="#4A2C12" strokeWidth={6} strokeLinecap="round" fill="none" />
        <Ellipse cx={3} cy={-20} rx={12} ry={9} fill="#4A2C12" />
        <Ellipse cx={24} cy={-19} rx={10} ry={8.500} fill="#4A2C12" />
        <Ellipse cx={3} cy={-20} rx={9} ry={6.500} fill={url('hCa4')} />
        <Ellipse cx={24} cy={-19} rx={7.300} ry={6} fill={url('hCa4')} />
        <Path d="M-2-22C0-25 4-25.500 7-24.500M20-21C22-23.500 25-24 28-23" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" fill="none" />
      </>
    ),
  },
};

/** Arms, legs and torso for open rides. Same scale and origin as the heads. */
export function RiderBody({ hero, pose }: { hero: HeroId; pose: 'stand' | 'ride' }) {
  const [main, shade, trim] = HEROES[hero].suit;
  const limb = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  if (pose === 'stand') {
    return (
      <G>
        <Path d="M-10 44L-44 52L-62 34" stroke={shade} strokeWidth={14} {...limb} />
        <Path d="M-10 84L-40 96L-46 128" stroke={shade} strokeWidth={19} {...limb} />
        <Path d="M-46 132L-30 132" stroke={trim} strokeWidth={13} {...limb} />
        <Path d="M-4 40L-8 82" stroke={main} strokeWidth={36} {...limb} />
        <Path d="M-16 38L-20 80" stroke={shade} strokeOpacity={0.55} strokeWidth={10} {...limb} />
        <Path d="M4 86L34 98L36 128" stroke={main} strokeWidth={20} {...limb} />
        <Path d="M34 132L52 132" stroke={trim} strokeWidth={13} {...limb} />
        <Path d="M-22 78L12 78" stroke={trim} strokeWidth={7} {...limb} />
        <Path d="M8 44L36 58L58 44" stroke={main} strokeWidth={14} {...limb} />
        <Circle cx={60} cy={42} r={8} fill={trim} />
        <Circle cx={-64} cy={31} r={8} fill={trim} />
      </G>
    );
  }
  return (
    <G>
      <Path d="M-4 40L-34 74" stroke={main} strokeWidth={34} {...limb} />
      <Path d="M-17 34L-46 66" stroke={shade} strokeOpacity={0.55} strokeWidth={10} {...limb} />
      <Path d="M-34 80L10 86L-4 120" stroke={main} strokeWidth={19} {...limb} />
      <Path d="M-34 88L4 94" stroke={shade} strokeOpacity={0.5} strokeWidth={5} {...limb} />
      <Path d="M-6 126L14 126" stroke={trim} strokeWidth={13} {...limb} />
      <Path d="M0 44L26 66L60 54" stroke={shade} strokeWidth={17} {...limb} />
      <Path d="M0 44L26 65L60 53" stroke={main} strokeWidth={13} {...limb} />
      <Circle cx={63} cy={52} r={9} fill={trim} />
    </G>
  );
}
