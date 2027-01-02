// The eight enemies, drawn facing left (the way they travel).
// `hit` is the solid middle of the drawing, so what you see is what you crash into.
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path } from 'react-native-svg';
import type { EnemyId } from '../game/catalog';
import { Glow, Lin, Rad, url } from './kit';
import { ROCKS, SNOW, type RockShape } from './rocks';

export const ENEMY_BOX = 160;
export const ENEMY_VARIANTS = 3;

type EnemyArt = {
  /** Centre and radius of the solid part, in the 160 x 160 drawing. */
  hit: { x: number; y: number; r: number };
  /** Burst colours when it is smashed. */
  sparks: string[];
  /** Gentle wobble, in degrees. */
  sway: number;
  draw: (variant: number) => { defs: React.ReactNode; art: React.ReactNode };
};

const ROCK_TONES = {
  stone: ['#1B2033', '#2A3149', '#3D4661', '#556080', '#707DA0', '#8F9CBE', '#B3BFDB', '#DCE5F7'],
  meteor: ['#170B1C', '#28121F', '#402026', '#5E3230', '#7F4A3E', '#A26753', '#C98D70', '#F0BC97'],
  ice: ['#1E4B86', '#2E6BB0', '#4A8FD2', '#6FB2EA', '#98CFF7', '#BFE5FD', '#DFF4FF', '#FFFFFF'],
};

function Rock({ shape, tones }: { shape: RockShape; tones: string[] }) {
  return (
    <G>
      <Path d={shape.outline} fill={tones[3]} stroke="#070912" strokeOpacity={0.55} strokeWidth={4} strokeLinejoin="round" />
      {shape.tones.map((d, i) =>
        d ? <Path key={i} d={d} fill={tones[i]} stroke={tones[i]} strokeWidth={0.8} strokeLinejoin="round" /> : null,
      )}
    </G>
  );
}

const cracks = (shape: RockShape, glow: string, core: string) => (
  <G>
    <Path d={shape.cracks} stroke={glow} strokeOpacity={0.28} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Path d={shape.cracks} stroke={glow} strokeOpacity={0.9} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Path d={shape.cracks} stroke={core} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </G>
);

// Fire that wraps round the front of a rock and streams out behind it.
const flameTail = (v: number) => (
  <G>
    <Path d="M158 4C126 18 96 6 62 9C28 12 9 34 9 60C9 86 28 110 62 111C98 112 116 98 146 108C126 84 132 72 158 76C136 60 138 48 158 46C146 36 144 22 158 4Z" fill={url(`emF1${v}`)} />
    <Path d="M136 22C112 30 88 16 60 17C34 19 16 38 16 60C16 82 34 102 60 103C90 103 106 88 128 94C112 76 114 66 134 62C116 50 120 38 136 22Z" fill={url(`emF2${v}`)} />
    <Path d="M112 40C94 42 82 32 62 32L62 88C82 88 92 76 108 78C98 68 98 58 112 40Z" fill={url(`emF3${v}`)} />
  </G>
);

const flameDefs = (v: number, a: string, b: string, c: string) => (
  <>
    <Lin id={`emF1${v}`} v={[0, 0, 1, 0]} s={[[0, a, 0.35], [0.3, a, 0.95], [0.6, a, 0.7], [1, a, 0]]} />
    <Lin id={`emF2${v}`} v={[0, 0, 1, 0]} s={[[0, c, 0.85], [0.3, b, 1], [0.65, b, 0.8], [1, b, 0]]} />
    <Lin id={`emF3${v}`} v={[0, 0, 1, 0]} s={[[0, c, 1], [0.5, c, 0.9], [1, c, 0]]} />
  </>
);

export const ENEMY_ART: Record<EnemyId, EnemyArt> = {
  meteors: {
    hit: { x: 60, y: 60, r: 44 },
    sparks: ['#FFD166', '#FF7A2F', '#FF3D2E', '#FFE9B0'],
    sway: 7,
    draw: (v) => {
      const shape = ROCKS[v % ROCKS.length];
      return {
        defs: (
          <>
            {flameDefs(v, '#FF4A1C', '#FF9A2B', '#FFF0A8')}
            <Glow id={`emG${v}`} color="#FF7A2F" power={0.85} />
          </>
        ),
        art: (
          <>
            <Circle cx={66} cy={60} r={60} fill={url(`emG${v}`)} />
            {flameTail(v)}
            <Rock shape={shape} tones={ROCK_TONES.meteor} />
            {cracks(shape, '#FF6A1F', '#FFF1B8')}
          </>
        ),
      };
    },
  },

  boulders: {
    hit: { x: 60, y: 60, r: 45 },
    sparks: ['#DCE5F7', '#8F9CBE', '#4DF3FF', '#556080'],
    sway: 12,
    draw: (v) => {
      const shape = ROCKS[v % ROCKS.length];
      const glow = ['#22E6FF', '#B45CFF', '#FFB02E'][v % 3];
      const core = ['#E6FEFF', '#F4E4FF', '#FFF5D0'][v % 3];
      return {
        defs: <Glow id={`ebG${v}`} color={glow} power={0.4} />,
        art: (
          <>
            <Circle cx={60} cy={60} r={58} fill={url(`ebG${v}`)} />
            <Rock shape={shape} tones={ROCK_TONES.stone} />
            {cracks(shape, glow, core)}
          </>
        ),
      };
    },
  },

  snowballs: {
    hit: { x: 64, y: 64, r: 46 },
    sparks: ['#FFFFFF', '#BFE5FD', '#6FB2EA', '#DFF4FF'],
    sway: 14,
    draw: (v) => {
      const shape = SNOW[v % SNOW.length];
      const spikes = [
        'M60 60L44 2L70 22ZM60 60L112 18L96 44ZM60 60L126 74L98 84ZM60 60L84 126L62 104ZM60 60L14 110L24 82ZM60 60L-2 44L24 36Z',
        'M60 60L72 0L82 28ZM60 60L124 44L100 62ZM60 60L112 108L86 102ZM60 60L48 126L40 100ZM60 60L-2 84L18 62ZM60 60L12 14L40 22Z',
        'M60 60L30 6L58 20ZM60 60L98 4L92 34ZM60 60L128 58L102 74ZM60 60L100 118L76 106ZM60 60L36 124L36 98ZM60 60L-4 62L18 46Z',
      ][v % 3];
      return {
        defs: (
          <>
            <Glow id={`esG${v}`} color="#8FDCFF" power={0.6} />
            <Lin id={`es1${v}`} v={[0, 0, 1, 1]} s={[[0, '#FFFFFF'], [0.5, '#8FD6FF'], [1, '#2F7FD0']]} />
            <Rad id={`es2${v}`} c={[0.34, 0.26]} r={0.8} s={[[0, '#FFFFFF', 0.95], [0.5, '#FFFFFF', 0.1], [1, '#1B4F95', 0.5]]} />
          </>
        ),
        art: (
          <G transform="translate(4 4)">
            <Circle cx={60} cy={60} r={60} fill={url(`esG${v}`)} />
            <Path d={spikes} fill={url(`es1${v}`)} stroke="#FFFFFF" strokeOpacity={0.8} strokeWidth={1.5} strokeLinejoin="round" />
            <G transform="translate(6 6) scale(0.9)">
              <Rock shape={shape} tones={ROCK_TONES.ice} />
              <Circle cx={60} cy={60} r={42} fill={url(`es2${v}`)} />
            </G>
            <Path d="M34 44C38 34 46 28 56 26" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
          </G>
        ),
      };
    },
  },

  fireballs: {
    hit: { x: 60, y: 60, r: 42 },
    sparks: ['#FFF0A8', '#FFB02E', '#FF5A1F', '#FF2E63'],
    sway: 4,
    draw: (v) => {
      const [a, b, c] = [
        ['#FF2E1C', '#FF8A1F', '#FFF2B0'],
        ['#FF1F6B', '#FF6A3D', '#FFE0B8'],
        ['#FF4A00', '#FFB800', '#FFFFD8'],
      ][v % 3];
      return {
        defs: (
          <>
            {flameDefs(v, a, b, c)}
            <Glow id={`efG${v}`} color={b} power={0.95} />
            <Rad id={`ef1${v}`} c={[0.38, 0.4]} r={0.66} s={[[0, '#FFFFFF'], [0.28, c], [0.6, b], [1, a]]} />
          </>
        ),
        art: (
          <>
            <Circle cx={62} cy={60} r={62} fill={url(`efG${v}`)} />
            {flameTail(v)}
            <Circle cx={58} cy={60} r={42} fill={url(`ef1${v}`)} />
            <Path d="M30 46C38 34 52 28 66 30C54 36 46 44 44 54C38 56 32 54 30 46Z" fill="#FFFFFF" fillOpacity={0.75} />
            <Path d="M28 74C36 88 52 96 70 92C60 88 54 82 52 74" stroke={a} strokeOpacity={0.7} strokeWidth={4} strokeLinecap="round" fill="none" />
            <Path d="M74 42C84 50 86 62 80 74" stroke={c} strokeWidth={3.5} strokeLinecap="round" fill="none" />
          </>
        ),
      };
    },
  },

  lasers: {
    hit: { x: 72, y: 66, r: 44 },
    sparks: ['#FF3D6E', '#FFC2D2', '#6FF1FF', '#8FA3CF'],
    sway: 5,
    draw: (v) => {
      const beam = ['#FF2E63', '#FF8A1F', '#C24BFF'][v % 3];
      const hot = ['#FFD7E2', '#FFEBD0', '#F0D9FF'][v % 3];
      return {
        defs: (
          <>
            <Lin id={`el1${v}`} v={[0, 0, 0.3, 1]} s={[[0, '#E8F0FF'], [0.35, '#8597C6'], [0.7, '#36426F'], [1, '#0C1129']]} />
            <Lin id={`el2${v}`} v={[0, 0, 0, 1]} s={[[0, '#55649A'], [1, '#121832']]} />
            <Rad id={`el3${v}`} c={[0.4, 0.4]} r={0.6} s={[[0, '#FFFFFF'], [0.3, hot], [0.62, beam], [1, '#3A0420']]} />
            <Glow id={`elG${v}`} color={beam} power={0.9} />
            <Glow id={`elB${v}`} color="#52E9FF" power={0.9} />
          </>
        ),
        art: (
          <>
            <Path d="M64 24L44 4C41 1 44-1 48 0L86 10C90 11 92 15 90 19L86 30Z" fill={url(`el2${v}`)} />
            <Path d="M64 108L44 128C41 131 44 133 48 132L86 122C90 121 92 117 90 113L86 102Z" fill={url(`el2${v}`)} />
            <Path d="M104 44L140 30C146 28 150 32 149 38L142 66L149 94C150 100 146 104 140 102L104 88Z" fill={url(`el2${v}`)} />
            <Circle cx={140} cy={66} r={16} fill={url(`elB${v}`)} />
            <Path d="M137 54L137 78" stroke="#C9FAFF" strokeWidth={5} strokeLinecap="round" />
            <Circle cx={46} cy={5} r={12} fill={url(`elG${v}`)} />
            <Circle cx={46} cy={127} r={12} fill={url(`elG${v}`)} />
            <Circle cx={72} cy={66} r={45} fill={url(`el1${v}`)} />
            <Path d="M42 38C52 26 68 22 84 26" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={4} strokeLinecap="round" fill="none" />
            <Path d="M98 32C106 40 112 52 112 66C112 80 106 92 98 100" stroke="#0C1129" strokeWidth={4} strokeLinecap="round" fill="none" />
            <Circle cx={54} cy={66} r={42} fill={url(`elG${v}`)} />
            <Circle cx={54} cy={66} r={27} fill="#0A0E22" />
            <Circle cx={54} cy={66} r={21} fill={url(`el3${v}`)} />
            <Path d="M42 56C46 50 52 48 58 49" stroke="#FFFFFF" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Path d="M28 66L2 66" stroke={beam} strokeOpacity={0.45} strokeWidth={9} strokeLinecap="round" />
            <Path d="M28 66L4 66" stroke={hot} strokeWidth={3.5} strokeLinecap="round" />
          </>
        ),
      };
    },
  },

  monsters: {
    hit: { x: 68, y: 70, r: 47 },
    sparks: ['#D64BFF', '#8BFF6B', '#FFD166', '#FF6BB5'],
    sway: 6,
    draw: (v) => {
      const [hi, mid, lo, horn] = [
        ['#F0A8FF', '#A531F0', '#3A0A78', '#FFE08A'],
        ['#C8FF9A', '#3CC94E', '#07503A', '#FFC2E6'],
        ['#FFC08A', '#FF4F5E', '#7A0D3C', '#BDF3FF'],
      ][v % 3];
      const eyes = [1, 3, 2][v % 3];
      return {
        defs: (
          <>
            <Rad id={`eo1${v}`} c={[0.34, 0.24]} r={0.86} s={[[0, hi], [0.42, mid], [1, lo]]} />
            <Glow id={`eoG${v}`} color={mid} power={0.55} />
            <Rad id={`eo2${v}`} c={[0.4, 0.35]} r={0.65} s={[[0, '#FFFFFF'], [0.7, '#F1ECFF'], [1, '#B9A8E0']]} />
            <Lin id={`eo3${v}`} v={[0, 0, 1, 1]} s={[[0, '#FFFFFF'], [0.4, horn], [1, lo]]} />
          </>
        ),
        art: (
          <>
            <Circle cx={68} cy={70} r={66} fill={url(`eoG${v}`)} />
            <Path d="M34 38C22 30 16 16 20 2C32 8 44 18 52 30Z" fill={url(`eo3${v}`)} />
            <Path d="M100 36C112 28 120 16 118 2C106 8 92 16 84 28Z" fill={url(`eo3${v}`)} />
            <Path d="M68 20C100 20 118 42 118 70C118 84 116 96 122 110C112 106 106 108 102 118C94 110 86 110 80 122C72 112 62 112 56 122C50 110 42 110 34 118C32 108 26 106 14 110C20 96 18 84 18 70C18 42 36 20 68 20Z" fill={url(`eo1${v}`)} />
            <Path d="M32 50C38 36 52 28 68 28" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={6} strokeLinecap="round" fill="none" />
            <Circle cx={100} cy={76} r={5} fill={lo} fillOpacity={0.5} />
            <Circle cx={106} cy={62} r={3.5} fill={lo} fillOpacity={0.5} />
            <Circle cx={94} cy={90} r={3.5} fill={lo} fillOpacity={0.5} />
            {eyes === 1 ? (
              <G>
                <Circle cx={54} cy={60} r={23} fill={url(`eo2${v}`)} />
                <Circle cx={48} cy={61} r={12} fill="#FF9A1F" />
                <Circle cx={47} cy={61} r={6.5} fill="#160724" />
                <Circle cx={43} cy={55} r={4} fill="#FFFFFF" />
                <Path d="M28 46C38 32 62 30 76 42" stroke={lo} strokeWidth={7} strokeLinecap="round" fill="none" />
              </G>
            ) : eyes === 2 ? (
              <G>
                <Circle cx={40} cy={60} r={15} fill={url(`eo2${v}`)} />
                <Circle cx={74} cy={58} r={17} fill={url(`eo2${v}`)} />
                <Circle cx={36} cy={61} r={7} fill="#160724" />
                <Circle cx={69} cy={60} r={8} fill="#160724" />
                <Circle cx={33.5} cy={57.5} r={2.6} fill="#FFFFFF" />
                <Circle cx={66} cy={56} r={3} fill="#FFFFFF" />
                <Path d="M24 42L50 52M62 48L92 38" stroke={lo} strokeWidth={7} strokeLinecap="round" />
              </G>
            ) : (
              <G>
                <Circle cx={34} cy={62} r={12} fill={url(`eo2${v}`)} />
                <Circle cx={58} cy={48} r={14} fill={url(`eo2${v}`)} />
                <Circle cx={84} cy={60} r={13} fill={url(`eo2${v}`)} />
                <Circle cx={31} cy={63} r={6} fill="#160724" />
                <Circle cx={54} cy={49} r={7} fill="#160724" />
                <Circle cx={80} cy={61} r={6.5} fill="#160724" />
                <Circle cx={29} cy={60} r={2.2} fill="#FFFFFF" />
                <Circle cx={51.5} cy={46} r={2.6} fill="#FFFFFF" />
                <Circle cx={77.5} cy={58} r={2.4} fill="#FFFFFF" />
              </G>
            )}
            <Path d="M30 84C44 92 66 92 82 82C82 98 70 106 56 106C42 106 32 98 30 84Z" fill="#22062E" />
            <Path d="M35 87L40 96L45 89.500ZM54 90.500L59 99L64 89.500ZM72 87L75 94L79 84.500Z" fill="#FFFFFF" />
            <Path d="M46 103C50 98 62 98 66 103C60 106 52 106 46 103Z" fill="#FF6B8A" />
          </>
        ),
      };
    },
  },

  ghosts: {
    hit: { x: 64, y: 66, r: 44 },
    sparks: ['#FFFFFF', '#A8F0FF', '#8FA8FF', '#D9CCFF'],
    sway: 5,
    draw: (v) => {
      const [hi, mid, glow] = [
        ['#FFFFFF', '#8FD8FF', '#5CC8FF'],
        ['#FFFFFF', '#C6A8FF', '#9A6BFF'],
        ['#FFFFFF', '#8FFFD2', '#3DF0B0'],
      ][v % 3];
      return {
        defs: (
          <>
            <Rad id={`eg1${v}`} c={[0.32, 0.3]} r={0.9} s={[[0, hi, 1], [0.45, mid, 0.92], [1, glow, 0.25]]} />
            <Glow id={`egG${v}`} color={glow} power={0.75} />
            <Glow id={`egE${v}`} color={glow} power={1} />
          </>
        ),
        art: (
          <>
            <Circle cx={66} cy={66} r={66} fill={url(`egG${v}`)} />
            <Path d="M62 16C90 14 106 34 110 56C116 76 134 78 154 70C148 88 138 94 128 96C138 102 144 104 152 104C138 116 118 116 106 110C106 118 110 124 116 128C98 128 88 120 82 112C76 118 70 124 60 124C62 118 60 112 54 110C46 114 36 114 28 108C34 104 34 98 30 90C20 74 18 54 24 40C32 24 46 17 62 16Z" fill={url(`eg1${v}`)} />
            <Path d="M34 46C38 34 48 26 60 24" stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" fill="none" />
            <Ellipse cx={44} cy={58} rx={10} ry={14} transform="rotate(8 44 58)" fill="#120A33" />
            <Ellipse cx={72} cy={56} rx={10} ry={14} transform="rotate(-8 72 56)" fill="#120A33" />
            <Circle cx={42} cy={60} r={10} fill={url(`egE${v}`)} />
            <Circle cx={70} cy={58} r={10} fill={url(`egE${v}`)} />
            <Circle cx={42} cy={60} r={3.6} fill="#FFFFFF" />
            <Circle cx={70} cy={58} r={3.6} fill="#FFFFFF" />
            <Path d="M46 82C50 76 64 75 70 80C72 92 66 98 58 98C50 98 44 92 46 82Z" fill="#120A33" />
            <Path d="M26 78C18 80 10 76 6 70M90 82C98 90 108 90 116 84" stroke={hi} strokeOpacity={0.7} strokeWidth={9} strokeLinecap="round" fill="none" />
          </>
        ),
      };
    },
  },

  sharks: {
    hit: { x: 72, y: 62, r: 42 },
    sparks: ['#6FF1FF', '#FFFFFF', '#3F7FC8', '#FF4D6D'],
    sway: 7,
    draw: (v) => {
      const [hi, mid, lo] = [
        ['#B8E4FF', '#3F7FC8', '#0B2450'],
        ['#D3D9F5', '#6470A8', '#1B1F47'],
        ['#A8FFF0', '#1FA39A', '#053B47'],
      ][v % 3];
      return {
        defs: (
          <>
            <Lin id={`eh1${v}`} v={[0, 0, 0.05, 1]} s={[[0, hi], [0.32, mid], [0.78, lo], [1, lo]]} />
            <Lin id={`eh2${v}`} v={[0, 0, 0, 1]} s={[[0, '#FFFFFF'], [1, '#B9CBE8']]} />
            <Glow id={`ehG${v}`} color="#FF3D5E" power={0.95} />
            <Glow id={`ehB${v}`} color={mid} power={0.45} />
          </>
        ),
        art: (
          <>
            <Ellipse cx={74} cy={64} rx={74} ry={54} fill={url(`ehB${v}`)} />
            <Path d="M62 32C68 14 80 4 96 0C94 14 96 26 104 36Z" fill={url(`eh1${v}`)} />
            <Path d="M124 60C136 46 146 32 158 24C158 40 154 52 148 62C154 74 158 86 156 102C144 94 134 84 124 74Z" fill={url(`eh1${v}`)} />
            <Path d="M4 56C14 34 46 24 76 28C104 32 122 46 138 62C122 82 104 96 74 98C48 100 28 92 22 82L44 72L10 66C5 64 2 60 4 56Z" fill={url(`eh1${v}`)} />
            <Path d="M22 82L44 72C66 80 100 78 128 68C114 86 98 96 74 98C48 100 28 92 22 82Z" fill={url(`eh2${v}`)} />
            <Path d="M10 66L44 72L22 82C18 76 12 72 10 66Z" fill="#4A0820" />
            <Path d="M12 66L15 74L19 67.500L24 75L28 69L33 75.500L37 70.500L40 73ZM24 81L26 75L30 79L34 73.500L37 76Z" fill="#FFFFFF" />
            <Path d="M18 44C30 34 50 30 72 33" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={4.500} strokeLinecap="round" fill="none" />
            <Circle cx={34} cy={54} r={13} fill={url(`ehG${v}`)} />
            <Circle cx={34} cy={54} r={6} fill="#12040C" />
            <Circle cx={33} cy={53} r={3.400} fill="#FF4D6D" />
            <Path d="M24 45L44 50" stroke={lo} strokeWidth={5} strokeLinecap="round" />
            <Path d="M64 50C60 58 60 66 64 73M73 50C69 58 69 66 73 73M82 50C78 58 78 66 82 73" stroke={lo} strokeWidth={3.400} strokeLinecap="round" fill="none" />
            <Path d="M78 84C84 100 98 112 114 116C112 102 108 90 102 80Z" fill={url(`eh1${v}`)} />
          </>
        ),
      };
    },
  },
};

type Props = { enemy: EnemyId; variant?: number; size: number };

/** One enemy. `size` is the width of its whole 160 x 160 drawing. */
export const EnemySprite = React.memo(function EnemySprite({ enemy, variant = 0, size }: Props) {
  const { defs, art } = ENEMY_ART[enemy].draw(variant);
  return (
    <Svg width={size} height={size} viewBox="-8 -12 168 168">
      <Defs>{defs}</Defs>
      {art}
    </Svg>
  );
});
