// The icon set used in menus and the score bar. Every icon is drawn on a 48 x 48 canvas.
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { Lin, Rad, url } from './kit';

export type IconName =
  | 'heart' | 'heartOff' | 'shield' | 'rocket' | 'game' | 'continue' | 'trophy' | 'medal1' | 'medal2' | 'medal3'
  | 'bolt' | 'store' | 'close' | 'back' | 'share' | 'copy' | 'paste' | 'target' | 'flame' | 'clock' | 'check'
  | 'plus' | 'code' | 'play' | 'arrow' | 'up' | 'down' | 'lock' | 'crown';

const line = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

const medal = (n: 1 | 2 | 3) => {
  const [hi, mid, lo] = { 1: ['#FFF3B0', '#FFC93C', '#B8690A'], 2: ['#FFFFFF', '#C4D0E8', '#66769E'], 3: ['#FFD9B0', '#E08A4A', '#7A3A10'] }[n];
  const digit = {
    1: 'M21 26L25 23L25 35',
    2: 'M20.5 26C20.500 22 27.500 22 27.500 26C27.500 29 21 31 20.500 35L28 35',
    3: 'M20.5 24C22 22 27.500 22 27.500 25.500C27.500 28 25 29 23.500 29C25 29 28 30 28 32.500C28 36 22 36 20.500 33.500',
  }[n];
  return (
    <>
      <Defs>
        <Lin id={`md${n}`} v={[0, 0, 1, 1]} s={[[0, hi], [0.5, mid], [1, lo]]} />
      </Defs>
      <Path d="M14 3L22 18L30 18L22 3Z" fill="#FF3D6E" />
      <Path d="M34 3L26 18L18 18L26 3Z" fill="#3D7BFF" />
      <Circle cx={24} cy={29} r={15} fill={url(`md${n}`)} />
      <Circle cx={24} cy={29} r={11} stroke={lo} strokeOpacity={0.45} strokeWidth={1.6} fill="none" />
      <Path d={digit} stroke={lo} strokeWidth={3.2} {...line} />
      <Path d="M14 24C16 20 19 18 23 17.500" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={2} {...line} />
    </>
  );
};

const stroke = (d: string, c: string, w = 4.5) => <Path d={d} stroke={c} strokeWidth={w} {...line} />;

const ICONS: Record<IconName, (c: string) => React.ReactNode> = {
  heart: () => (
    <>
      <Defs>
        <Rad id="ih" c={[0.34, 0.28]} r={0.85} s={[[0, '#FFC9D6'], [0.3, '#FF5C86'], [0.7, '#F0184F'], [1, '#8A0636']]} />
      </Defs>
      <Path d="M24 42C9 32 4 24 4 17C4 10.500 8.500 6 14 6C18 6 22 8 24 12C26 8 30 6 34 6C39.500 6 44 10.500 44 17C44 24 39 32 24 42Z" fill={url('ih')} />
      <Path d="M9.500 17C9.500 13 12 11 15 11" stroke="#FFFFFF" strokeWidth={3.4} {...line} />
    </>
  ),
  heartOff: () => (
    <Path d="M24 41C10 32 5 24 5 17.500C5 11 9 7 14.500 7C18 7 22 9 24 13C26 9 30 7 33.500 7C39 7 43 11 43 17.500C43 24 38 32 24 41Z" fill="#0A0F24" fillOpacity={0.55} stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={2.4} strokeLinejoin="round" />
  ),
  shield: () => (
    <>
      <Defs>
        <Lin id="is1" v={[0, 0, 1, 1]} s={[[0, '#E2FFF2'], [0.45, '#2BFFA0'], [1, '#067A54']]} />
      </Defs>
      <Path d="M24 4L41 10C42 26 36 38 24 45C12 38 6 26 7 10Z" fill={url('is1')} />
      <Path d="M24 10L24 38.500C16 33 12 25 12 14Z" fill="#FFFFFF" fillOpacity={0.5} />
    </>
  ),
  rocket: () => (
    <>
      <Defs>
        <Lin id="ir1" v={[0, 0, 1, 1]} s={[[0, '#FFFFFF'], [0.5, '#E3EAFB'], [1, '#7C8DBC']]} />
        <Lin id="ir2" v={[1, 0, 0, 1]} s={[[0, '#FFF0A8'], [1, '#FF5A1F']]} />
      </Defs>
      <G transform="rotate(45 24 24)">
        <Path d="M18 36L30 36L24 49Z" fill={url('ir2')} />
        <Path d="M15 25L6 38L17 35ZM33 25L42 38L31 35Z" fill="#FF3D6E" />
        <Path d="M24 -1C34 8 36 22 32 36L16 36C12 22 14 8 24 -1Z" fill={url('ir1')} />
        <Path d="M24 -1C28.500 3 31.500 8 33 14L15 14C16.500 8 19.500 3 24 -1Z" fill="#FF3D6E" />
        <Circle cx={24} cy={22} r={5.5} fill="#123A8C" />
        <Circle cx={24} cy={22} r={3.6} fill="#5BD6FF" />
      </G>
    </>
  ),
  game: () => (
    <>
      <Defs>
        <Lin id="ig1" s={[[0, '#8FF3FF'], [0.5, '#1FC8FF'], [1, '#1455C8']]} />
      </Defs>
      <Path d="M15 13L33 13C41 13 45 21 46 30C47 38 40 41 35 35L32 32L16 32L13 35C8 41 1 38 2 30C3 21 7 13 15 13Z" fill={url('ig1')} />
      <Path d="M15 17L33 17" stroke="#FFFFFF" strokeOpacity={0.8} strokeWidth={2.4} {...line} />
      <Path d="M11.500 24L19.500 24M15.500 20L15.500 28" stroke="#06174A" strokeWidth={3.6} {...line} />
      <Circle cx={31} cy={27} r={2.6} fill="#FF3D6E" />
      <Circle cx={36.500} cy={22.500} r={2.6} fill="#FFD92E" />
    </>
  ),
  continue: () => (
    <>
      <Defs>
        <Lin id="ic1" v={[0, 0, 1, 1]} s={[[0, '#F0D9FF'], [0.5, '#B06BFF'], [1, '#5A1FD0']]} />
      </Defs>
      <Path d="M24 5A19 19 0 1 1 6.500 31.500" stroke={url('ic1')} strokeWidth={6.5} {...line} />
      <Path d="M2 24L7 33.500L15.500 27" stroke="#B06BFF" strokeWidth={5.5} {...line} />
      <Path d="M24 31C17 26.500 14.800 23.500 14.800 20.300C14.800 17.300 17 15.500 19.300 15.500C21.300 15.500 23.200 16.600 24 18.500C24.800 16.600 26.700 15.500 28.700 15.500C31 15.500 33.200 17.300 33.200 20.300C33.200 23.500 31 26.500 24 31Z" fill="#FF5C86" />
    </>
  ),
  trophy: () => (
    <>
      <Defs>
        <Lin id="it1" v={[0, 0, 1, 0.3]} s={[[0, '#FFF8CE'], [0.35, '#FFCF33'], [0.7, '#F0980F'], [1, '#A85A06']]} />
      </Defs>
      <Path d="M12 10L5 10C4 19 8 24 16 25M36 10L43 10C44 19 40 24 32 25" stroke="#E8960F" strokeWidth={3.8} {...line} />
      <Path d="M21 28L27 28L28 37L20 37Z" fill="#C97A08" />
      <Path d="M11.500 5L36.500 5C37.500 20 33 31 24 31C15 31 10.500 20 11.500 5Z" fill={url('it1')} />
      <Path d="M10.500 5.500L37.500 5.500" stroke="#FFF3B0" strokeWidth={3.4} {...line} />
      <Rect x={14} y={36} width={20} height={7} rx={2.4} fill="#35406F" />
      <Path d="M16 11C16 17 17 22 19.500 25" stroke="#FFFFFF" strokeWidth={2.6} {...line} />
    </>
  ),
  medal1: () => medal(1),
  medal2: () => medal(2),
  medal3: () => medal(3),
  bolt: () => (
    <>
      <Defs>
        <Lin id="ib1" v={[0, 0, 0.6, 1]} s={[[0, '#FFF8C2'], [0.5, '#FFD22E'], [1, '#FF8A0C']]} />
      </Defs>
      <Path d="M28 3L9 27L21 27L18 45L39 19L26 19Z" fill={url('ib1')} stroke="#FFB81F" strokeWidth={2} strokeLinejoin="round" />
    </>
  ),
  store: () => (
    <>
      <Defs>
        <Lin id="iz1" s={[[0, '#FFC27A'], [1, '#FF6A2F']]} />
      </Defs>
      <Path d="M10 16L38 16L42 42C42 44 40.500 45 39 45L9 45C7.500 45 6 44 6 42Z" fill={url('iz1')} />
      <Path d="M16 21L16 13C16 8 19 4 24 4C29 4 32 8 32 13L32 21" stroke="#FFF3E0" strokeWidth={3.8} {...line} />
      <Path d="M24 26L26 31L31.500 31.500L27.300 35L28.700 40.500L24 37.500L19.300 40.500L20.700 35L16.500 31.500L22 31Z" fill="#FFFFFF" />
    </>
  ),
  close: (c) => stroke('M12 12L36 36M36 12L12 36', c, 5),
  back: (c) => stroke('M29 9L14 24L29 39', c, 5.5),
  arrow: (c) => stroke('M9 24L38 24M27 12L39 24L27 36', c, 5),
  up: (c) => <Path d="M24 12L40 33L8 33Z" fill={c} stroke={c} strokeWidth={4} strokeLinejoin="round" />,
  down: (c) => <Path d="M24 36L40 15L8 15Z" fill={c} stroke={c} strokeWidth={4} strokeLinejoin="round" />,
  check: (c) => stroke('M9 25L20 36L40 13', c, 6),
  plus: (c) => stroke('M24 9L24 39M9 24L39 24', c, 6),
  play: (c) => <Path d="M15 8L39 24L15 40Z" fill={c} stroke={c} strokeWidth={4} strokeLinejoin="round" />,
  share: (c) => (
    <>
      <Path d="M44 5L4 20L19 27L26 43Z" fill={c} stroke={c} strokeWidth={3.5} strokeLinejoin="round" />
      <Path d="M43 6L20 27.500" stroke="#B0175A" strokeWidth={3.2} {...line} />
    </>
  ),
  copy: (c) => (
    <>
      <Rect x={6} y={6} width={25} height={28} rx={5} stroke={c} strokeWidth={3.8} fill="none" />
      <Rect x={17} y={15} width={25} height={28} rx={5} fill={c} />
    </>
  ),
  paste: (c) => (
    <>
      <Rect x={8} y={9} width={32} height={35} rx={6} stroke={c} strokeWidth={4} fill="none" />
      <Rect x={16} y={3} width={16} height={11} rx={4} fill={c} />
      <Path d="M17 25L31 25M17 34L27 34" stroke={c} strokeWidth={3.8} {...line} />
    </>
  ),
  target: (c) => (
    <>
      <Circle cx={24} cy={24} r={18} stroke={c} strokeWidth={4} fill="none" />
      <Circle cx={24} cy={24} r={9.500} stroke={c} strokeWidth={4} fill="none" />
      <Circle cx={24} cy={24} r={3} fill={c} />
    </>
  ),
  flame: () => (
    <>
      <Defs>
        <Lin id="if1" s={[[0, '#FFC23D'], [0.55, '#FF5A1F'], [1, '#D4143C']]} />
      </Defs>
      <Path d="M25 2C26 13 41 17 41 29C41 39 33 46 24 46C15 46 7 39 7 29C7 22 11 18 13 13C16 16 17 18 18 21C21 15 20 9 25 2Z" fill={url('if1')} />
      <Path d="M24.500 21C26 27 32 29 32 35C32 40 28.500 43 24 43C19.500 43 16 40 16 35C16 31.500 18 29 19.500 27C20.500 28.500 21 29.500 21.500 31C23 28 23 24.500 24.500 21Z" fill="#FFE58A" />
    </>
  ),
  clock: () => (
    <>
      <Circle cx={24} cy={24} r={19} fill="#0A2C7A" stroke="#7CC8FF" strokeWidth={4.5} />
      <Path d="M24 13L24 24L32 29" stroke="#FFFFFF" strokeWidth={4.5} {...line} />
    </>
  ),
  code: (c) => (
    <>
      <Path d="M7 13L41 13C42.700 13 44 14.300 44 16L44 20C41.500 20.500 40 22 40 24C40 26 41.500 27.500 44 28L44 32C44 33.700 42.700 35 41 35L7 35C5.300 35 4 33.700 4 32L4 28C6.500 27.500 8 26 8 24C8 22 6.500 20.500 4 20L4 16C4 14.300 5.300 13 7 13Z" stroke={c} strokeWidth={3.6} {...line} />
      <Path d="M17 20L17 28M24 20L24 28M31 20L31 28" stroke={c} strokeWidth={3.8} {...line} />
    </>
  ),
  lock: (c) => (
    <>
      <Rect x={9} y={21} width={30} height={23} rx={6} fill={c} />
      <Path d="M15 21L15 14C15 8.500 19 5 24 5C29 5 33 8.500 33 14L33 21" stroke={c} strokeWidth={4.5} {...line} />
    </>
  ),
  crown: () => (
    <>
      <Defs>
        <Lin id="icr" v={[0, 0, 1, 1]} s={[[0, '#FFF6C2'], [0.45, '#FFC93C'], [1, '#D07A08']]} />
      </Defs>
      <Path d="M5 15L15 25L24 8L33 25L43 15L39 39L9 39Z" fill={url('icr')} stroke="#FFC93C" strokeWidth={3} strokeLinejoin="round" />
      <Ellipse cx={24} cy={31} rx={3.6} ry={4.2} fill="#FF3D6E" />
      <Circle cx={14} cy={32} r={2.6} fill="#3DF3FF" />
      <Circle cx={34} cy={32} r={2.6} fill="#3DF3FF" />
    </>
  ),
};

/** `color` only affects the single-colour icons (arrows, close, copy...). */
export const Icon = React.memo(function Icon({ name, size = 24, color = '#FFFFFF' }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="-1 -2 50 51">
      {ICONS[name](color)}
    </Svg>
  );
});

export const ALL_ICONS = Object.keys(ICONS) as IconName[];
