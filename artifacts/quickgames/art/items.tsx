// Things you collect: the six goals, and the power-up orbs.
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { GoalId } from '../game/catalog';
import { Glow, Lin, Rad, url } from './kit';

// ───────────────────────── Goals ─────────────────────────

type GoalArt = { glow: string; sparks: string[]; defs: React.ReactNode; art: React.ReactNode };

export const GOAL_ART: Record<GoalId, GoalArt> = {
  coins: {
    glow: '#FFC93C',
    sparks: ['#FFE58A', '#FFC93C', '#FFFFFF', '#FF9F1C'],
    defs: (
      <>
        <Lin id="gc1" v={[0, 0, 1, 1]} s={[[0, '#FFF6C2'], [0.4, '#FFC93C'], [1, '#B8690A']]} />
        <Lin id="gc2" v={[0, 0, 1, 1]} s={[[0, '#F5A51B'], [1, '#FFE07A']]} />
      </>
    ),
    art: (
      <>
        <Ellipse cx={52} cy={50} rx={30} ry={32} fill="#8C4A06" />
        <Ellipse cx={48} cy={50} rx={30} ry={32} fill={url('gc1')} />
        <Ellipse cx={48} cy={50} rx={22.5} ry={24.500} fill={url('gc2')} />
        <Path d="M48 33L52.600 44L64 45L55.400 52.600L58 64L48 57.800L38 64L40.600 52.600L32 45L43.400 44Z" fill="#FFF3B0" stroke="#FFF3B0" strokeWidth={2} strokeLinejoin="round" />
        <Path d="M26 38C30 28 38 22 48 21" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
      </>
    ),
  },
  stars: {
    glow: '#FFE45C',
    sparks: ['#FFF6B8', '#FFE45C', '#FFFFFF', '#FFB02E'],
    defs: (
      <>
        <Lin id="gs1" v={[0.1, 0, 0.9, 1]} s={[[0, '#FFFBD0'], [0.42, '#FFD92E'], [1, '#F08A0C']]} />
      </>
    ),
    art: (
      <>
        <Path d="M50 16L60.500 38.500L85 41.500L67 58.500L71.500 83L50 71L28.500 83L33 58.500L15 41.500L39.500 38.500Z" fill={url('gs1')} stroke="#B8660A" strokeWidth={9} strokeLinejoin="round" />
        <Path d="M50 16L60.500 38.500L85 41.500L67 58.500L71.500 83L50 71L28.500 83L33 58.500L15 41.500L39.500 38.500Z" fill={url('gs1')} stroke="#FFE774" strokeWidth={5} strokeLinejoin="round" />
        <Path d="M50 24L50 71L71.500 83L67 58.500L85 41.500L60.500 38.500Z" fill="#E88408" fillOpacity={0.22} />
        <Path d="M24 43L41 41L48 26" stroke="#FFFFFF" strokeWidth={4.500} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </>
    ),
  },
  gems: {
    glow: '#4DE8FF',
    sparks: ['#D6FBFF', '#4DE8FF', '#FFFFFF', '#7A8CFF'],
    defs: <Lin id="gg1" v={[0, 0, 0.3, 1]} s={[[0, '#BFF8FF'], [0.5, '#27B8FF'], [1, '#2440C8']]} />,
    art: (
      <>
        <Path d="M30 22L70 22L88 44L50 86L12 44Z" fill={url('gg1')} stroke="#12268A" strokeWidth={6} strokeLinejoin="round" />
        <Path d="M30 22L70 22L88 44L50 86L12 44Z" fill={url('gg1')} />
        <Path d="M30 22L36 44L12 44Z" fill="#E6FDFF" />
        <Path d="M30 22L50 22L36 44Z" fill="#9BEFFF" />
        <Path d="M50 22L70 22L64 44L36 44Z" fill="#5BD6FF" />
        <Path d="M70 22L88 44L64 44Z" fill="#2E9BFF" />
        <Path d="M36 44L64 44L50 86Z" fill="#2FA8FF" />
        <Path d="M12 44L36 44L50 86Z" fill="#7FE4FF" />
        <Path d="M64 44L88 44L50 86Z" fill="#1B56DB" />
        <Path d="M33 27L46 27" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" />
      </>
    ),
  },
  hearts: {
    glow: '#FF4D7D',
    sparks: ['#FFC2D2', '#FF4D7D', '#FFFFFF', '#FF8FA3'],
    defs: <Rad id="gh1" c={[0.34, 0.28]} r={0.85} s={[[0, '#FFC9D6'], [0.3, '#FF5C86'], [0.68, '#F0184F'], [1, '#8A0636']]} />,
    art: (
      <>
        <Path d="M50 84C22 66 12 50 12 37C12 25 21 17 31 17C39 17 46 21 50 29C54 21 61 17 69 17C79 17 88 25 88 37C88 50 78 66 50 84Z" fill={url('gh1')} stroke="#5E0426" strokeOpacity={0.7} strokeWidth={4} strokeLinejoin="round" />
        <Path d="M21 38C20 30 25 25 32 25" stroke="#FFFFFF" strokeWidth={6} strokeLinecap="round" fill="none" />
        <Circle cx={23} cy={48} r={3} fill="#FFFFFF" />
        <Path d="M78 46C75 56 66 66 54 74" stroke="#FFB0C4" strokeOpacity={0.6} strokeWidth={3.500} strokeLinecap="round" fill="none" />
      </>
    ),
  },
  candy: {
    glow: '#FF6BD0',
    sparks: ['#FFFFFF', '#FF6BD0', '#6BE8FF', '#FFE45C'],
    defs: (
      <>
        <Rad id="gk1" c={[0.36, 0.3]} r={0.8} s={[[0, '#FFD6F2'], [0.45, '#FF5CC0'], [1, '#B3127E']]} />
        <Lin id="gk2" v={[0, 0, 1, 1]} s={[[0, '#8FF3FF'], [1, '#1FA8E8']]} />
      </>
    ),
    art: (
      <>
        <Path d="M28 42L8 26C6 38 8 46 12 52C8 58 8 66 12 76L30 60Z" fill={url('gk2')} stroke="#0E6BA8" strokeWidth={2.500} strokeLinejoin="round" />
        <Path d="M72 42L92 26C94 38 92 46 88 52C92 58 92 66 88 76L70 60Z" fill={url('gk2')} stroke="#0E6BA8" strokeWidth={2.500} strokeLinejoin="round" />
        <Circle cx={50} cy={51} r={27} fill={url('gk1')} stroke="#8A0A60" strokeWidth={3} />
        <Path d="M36 30C44 40 44 60 34 72M52 25C62 38 62 64 52 77M67 31C74 42 74 60 68 70" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={5.500} strokeLinecap="round" fill="none" />
        <Path d="M31 42C34 35 40 31 46 30" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" fill="none" />
      </>
    ),
  },
  trophies: {
    glow: '#FFD23F',
    sparks: ['#FFF3B0', '#FFD23F', '#FFFFFF', '#FF9F1C'],
    defs: (
      <>
        <Lin id="gt1" v={[0, 0, 1, 0.3]} s={[[0, '#FFF8CE'], [0.35, '#FFCF33'], [0.7, '#F0980F'], [1, '#A85A06']]} />
        <Lin id="gt2" v={[0, 0, 0, 1]} s={[[0, '#56639A'], [1, '#161C3C']]} />
      </>
    ),
    art: (
      <>
        <Path d="M28 26L14 26C12 44 20 54 34 56M72 26L86 26C88 44 80 54 66 56" stroke="#E8960F" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M44 60L56 60L58 74L42 74Z" fill="#C97A08" />
        <Path d="M26 16L74 16C76 44 68 64 50 64C32 64 24 44 26 16Z" fill={url('gt1')} />
        <Path d="M24 14L76 14" stroke="#FFF3B0" strokeWidth={6} strokeLinecap="round" />
        <Path d="M50 26L53.500 34.500L62.500 35.300L55.600 41.200L57.800 50L50 45.200L42.200 50L44.400 41.200L37.500 35.300L46.500 34.500Z" fill="#FFFFFF" />
        <Rect x={32} y={73} width={36} height={13} rx={4} fill={url('gt2')} />
        <Path d="M33 24C33 36 35 46 40 53" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={4} strokeLinecap="round" fill="none" />
      </>
    ),
  },
};

export const GoalSprite = React.memo(function GoalSprite({ goal, size, glow = true }: { goal: GoalId; size: number; glow?: boolean }) {
  const g = GOAL_ART[goal];
  return (
    <Svg width={size} height={size} viewBox={glow ? '-16 -16 132 132' : '4 4 92 92'}>
      <Defs>
        {g.defs}
        <Glow id={`gl_${goal}`} color={g.glow} power={0.75} />
      </Defs>
      {glow ? <Circle cx={50} cy={50} r={65} fill={url(`gl_${goal}`)} /> : null}
      {g.art}
    </Svg>
  );
});

// ─────────────────────── Power-ups ───────────────────────

export type PowerId = 'shield' | 'rocket' | 'nuke' | 'slow' | 'twin' | 'fire';

type PowerArt = { name: string; glow: string; deep: string; sparks: string[]; defs?: React.ReactNode; art: React.ReactNode };

export const POWER_ART: Record<PowerId, PowerArt> = {
  shield: {
    name: 'SHIELD',
    glow: '#2BFFA0',
    deep: '#04553F',
    sparks: ['#CFFFE8', '#2BFFA0', '#FFFFFF', '#1FD8FF'],
    defs: (
      <>
        <Lin id="ps1" v={[0, 0, 1, 1]} s={[[0, '#FFFFFF'], [0.45, '#6BFFC2'], [1, '#0CA870']]} />
      </>
    ),
    art: (
      <>
        <Path d="M50 27L70 34C71 52 64 66 50 74C36 66 29 52 30 34Z" fill={url('ps1')} stroke="#034231" strokeWidth={3} strokeLinejoin="round" />
        <Path d="M50 34L50 66C41 60 36.500 51 36.500 39Z" fill="#FFFFFF" fillOpacity={0.5} />
      </>
    ),
  },
  rocket: {
    name: 'ROCKET',
    glow: '#FF4D8D',
    deep: '#6B0636',
    sparks: ['#FFD0E0', '#FF4D8D', '#FFFFFF', '#FFB02E'],
    defs: (
      <>
        <Lin id="pr1" v={[0, 0, 1, 1]} s={[[0, '#FFFFFF'], [0.5, '#E3EAFB'], [1, '#8A9AC6']]} />
        <Lin id="pr2" v={[1, 0, 0, 1]} s={[[0, '#FFF0A8'], [1, '#FF5A1F']]} />
      </>
    ),
    art: (
      <G transform="rotate(45 50 50)">
        <Path d="M43 68L57 68L50 86Z" fill={url('pr2')} stroke="#FF7A2F" strokeWidth={2} strokeLinejoin="round" />
        <Path d="M40 52L28 68L41 66ZM60 52L72 68L59 66Z" fill="#FF3D6E" stroke="#FF3D6E" strokeWidth={2.500} strokeLinejoin="round" />
        <Path d="M50 18C60 28 62 44 59 68L41 68C38 44 40 28 50 18Z" fill={url('pr1')} />
        <Path d="M50 18C55 23 57.500 29 58.700 35L41.300 35C42.500 29 45 23 50 18Z" fill="#FF3D6E" />
        <Circle cx={50} cy={46} r={6} fill="#123A8C" />
        <Circle cx={50} cy={46} r={4} fill="#5BD6FF" />
      </G>
    ),
  },
  nuke: {
    name: 'NUKE',
    glow: '#FFB02E',
    deep: '#7A2A04',
    sparks: ['#FFFFFF', '#FFE58A', '#FF9F1C', '#FF5A1F'],
    defs: (
      <>
        <Rad id="pn1" s={[[0, '#FFFFFF'], [0.35, '#FFF3B0'], [0.75, '#FFB02E'], [1, '#FF5A1F']]} />
      </>
    ),
    art: (
      <>
        <Path d="M50 20L56 38L72 28L62 44L80 50L62 56L72 72L56 62L50 80L44 62L28 72L38 56L20 50L38 44L28 28L44 38Z" fill={url('pn1')} stroke="#FFE58A" strokeWidth={2.500} strokeLinejoin="round" />
        <Circle cx={50} cy={50} r={9} fill="#FFFFFF" />
      </>
    ),
  },
  slow: {
    name: 'SLOW-MO',
    glow: '#3DA9FF',
    deep: '#0A2C7A',
    sparks: ['#D6EEFF', '#3DA9FF', '#FFFFFF', '#8F7BFF'],
    art: (
      <>
        <Circle cx={50} cy={50} r={25} fill="#06174A" stroke="#BFE6FF" strokeWidth={4.500} />
        <Path d="M50 30.500L50 34M69.500 50L66 50M50 69.500L50 66M30.500 50L34 50" stroke="#7CC8FF" strokeWidth={3} strokeLinecap="round" />
        <Path d="M50 50L50 38M50 50L59 55" stroke="#FFFFFF" strokeWidth={4.500} strokeLinecap="round" />
        <Circle cx={50} cy={50} r={3.500} fill="#FFFFFF" />
        <Path d="M20 42C18 48 18 54 20 60M80 42C82 48 82 54 80 60" stroke="#9AD6FF" strokeWidth={3.500} strokeLinecap="round" fill="none" />
      </>
    ),
  },
  twin: {
    name: 'TWIN',
    glow: '#B06BFF',
    deep: '#33107A',
    sparks: ['#E9D6FF', '#B06BFF', '#FFFFFF', '#5CF2FF'],
    defs: (
      <>
        <Lin id="pt1" v={[0, 0, 1, 1]} s={[[0, '#FFFFFF'], [0.5, '#D9BBFF'], [1, '#7A3DFF']]} />
        <Lin id="pt2" v={[0, 0, 1, 1]} s={[[0, '#D6FDFF'], [0.5, '#5CF2FF'], [1, '#1478C8']]} />
      </>
    ),
    art: (
      <>
        <Path d="M24 48L48 60L24 72L30 60Z" fill={url('pt2')} stroke="#0A3F7A" strokeWidth={2.500} strokeLinejoin="round" />
        <Path d="M44 28L78 44L44 60L52 44Z" fill={url('pt1')} stroke="#2A0A6B" strokeWidth={2.500} strokeLinejoin="round" />
      </>
    ),
  },
  fire: {
    name: 'FIRE',
    glow: '#FF6A1F',
    deep: '#7A1204',
    sparks: ['#FFF0A8', '#FF9F1C', '#FF4A1C', '#FFFFFF'],
    defs: (
      <>
        <Lin id="pf1" v={[0, 0, 0, 1]} s={[[0, '#FFC23D'], [0.55, '#FF5A1F'], [1, '#D4143C']]} />
        <Lin id="pf2" v={[0, 0, 0, 1]} s={[[0, '#FFF7C2'], [1, '#FFB02E']]} />
      </>
    ),
    art: (
      <>
        <Path d="M52 18C54 32 72 38 72 56C72 69 62 77 50 77C38 77 28 69 28 56C28 46 34 41 37 34C40 38 42 41 43 45C47 38 46 28 52 18Z" fill={url('pf1')} stroke="#7A1204" strokeWidth={2.500} strokeLinejoin="round" />
        <Path d="M51 44C53 51 61 54 61 62C61 69 56 73 50 73C44 73 39 69 39 62C39 57 42 54 44 51C45 53 46 55 47 57C49 53 49 48 51 44Z" fill={url('pf2')} />
      </>
    ),
  },
};

/** The still glass orb with its symbol. The spinning ring is a separate sprite. */
export const PowerOrb = React.memo(function PowerOrb({ power, size }: { power: PowerId; size: number }) {
  const p = POWER_ART[power];
  return (
    <Svg width={size} height={size} viewBox="-20 -20 140 140">
      <Defs>
        {p.defs}
        <Glow id={`pgl_${power}`} color={p.glow} power={0.9} />
        <Rad id={`pgb_${power}`} c={[0.5, 0.62]} r={0.62} s={[[0, p.deep, 0.95], [0.72, p.deep, 0.9], [0.92, p.glow, 0.85], [1, '#FFFFFF', 0.95]]} />
        <Lin id={`pgs_${power}`} s={[[0, '#FFFFFF', 0.75], [1, '#FFFFFF', 0]]} />
      </Defs>
      <Circle cx={50} cy={50} r={69} fill={url(`pgl_${power}`)} />
      <Circle cx={50} cy={50} r={43} fill={url(`pgb_${power}`)} />
      {p.art}
      <Ellipse cx={50} cy={24} rx={28} ry={14} fill={url(`pgs_${power}`)} />
      <Path d="M20 72C28 84 40 90 54 89" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" fill="none" />
    </Svg>
  );
});

/** Broken neon ring that spins round an orb. */
export const PowerRing = React.memo(function PowerRing({ power, size }: { power: PowerId; size: number }) {
  const c = POWER_ART[power].glow;
  return (
    <Svg width={size} height={size} viewBox="-20 -20 140 140">
      <Circle cx={50} cy={50} r={55} stroke={c} strokeOpacity={0.35} strokeWidth={9} strokeDasharray={[62, 53.19]} strokeLinecap="round" fill="none" />
      <Circle cx={50} cy={50} r={55} stroke={c} strokeWidth={4.5} strokeDasharray={[62, 53.19]} strokeLinecap="round" fill="none" />
      <Circle cx={50} cy={50} r={55} stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={1.6} strokeDasharray={[62, 53.19]} strokeLinecap="round" fill="none" />
    </Svg>
  );
});

/** See-through bubble round the player while shields are left. */
export const ShieldBubble = React.memo(function ShieldBubble({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 200 140" preserveAspectRatio="none">
      <Defs>
        <Rad id="sb1" s={[[0, '#2BFFA0', 0], [0.72, '#2BFFA0', 0.05], [0.92, '#2BFFA0', 0.3], [1, '#CFFFE8', 0.75]]} />
      </Defs>
      <Ellipse cx={100} cy={70} rx={97} ry={67} fill={url('sb1')} />
      <Path d="M30 44C44 20 74 8 106 8" stroke="#FFFFFF" strokeOpacity={0.8} strokeWidth={4} strokeLinecap="round" fill="none" />
    </Svg>
  );
});

/** Flames: small for the exhaust, long for FIRE mode. Points left by default. */
export const Flame = React.memo(function Flame({ kind, width, height }: { kind: 'jet' | 'dragon'; width: number; height: number }) {
  if (kind === 'jet') {
    return (
      <Svg width={width} height={height} viewBox="0 0 100 40" preserveAspectRatio="none">
        <Defs>
          <Lin id="fj1" v={[1, 0, 0, 0]} s={[[0, '#3DF3FF', 0.95], [0.45, '#3D7BFF', 0.65], [1, '#7A3DFF', 0]]} />
          <Lin id="fj2" v={[1, 0, 0, 0]} s={[[0, '#FFFFFF', 1], [0.5, '#B8FBFF', 0.9], [1, '#3DF3FF', 0]]} />
        </Defs>
        <Path d="M100 4C70 0 30 12 0 20C30 28 70 40 100 36Z" fill={url('fj1')} />
        <Path d="M100 12C78 10 54 16 36 20C54 24 78 30 100 28Z" fill={url('fj2')} />
      </Svg>
    );
  }
  return (
    <Svg width={width} height={height} viewBox="0 0 200 80" preserveAspectRatio="none">
      <Defs>
        <Lin id="fd1" v={[0, 0, 1, 0]} s={[[0, '#FF7A1F', 0.95], [0.55, '#FF3D1C', 0.85], [1, '#D4143C', 0]]} />
        <Lin id="fd2" v={[0, 0, 1, 0]} s={[[0, '#FFE58A', 1], [0.6, '#FF9F1C', 0.9], [1, '#FF5A1F', 0]]} />
        <Lin id="fd3" v={[0, 0, 1, 0]} s={[[0, '#FFFFFF', 1], [0.6, '#FFF6C2', 0.95], [1, '#FFE58A', 0]]} />
      </Defs>
      <Path d="M0 34C30 18 50 4 84 10C76 16 78 20 86 22C112 4 140 2 166 14C154 18 154 24 164 28C178 26 190 32 200 40C188 50 176 54 162 52C156 58 158 64 168 68C140 80 112 76 88 58C78 60 78 66 86 72C52 78 30 62 0 46Z" fill={url('fd1')} />
      <Path d="M0 36C26 24 50 16 78 22C100 14 128 14 152 26C146 32 154 36 176 40C154 44 148 50 152 56C128 66 100 66 78 58C50 64 26 56 0 44Z" fill={url('fd2')} />
      <Path d="M0 38C30 30 60 26 90 32C112 30 130 34 148 40C130 46 112 50 90 48C60 54 30 50 0 42Z" fill={url('fd3')} />
    </Svg>
  );
});

/** A fired rocket, flying right. */
export const RocketShot = React.memo(function RocketShot({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 0.44} viewBox="0 0 100 44">
      <Defs>
        <Lin id="rsh1" v={[1, 0, 0, 0]} s={[[0, '#FFF6C2', 1], [0.4, '#FFB02E', 0.95], [1, '#FF3D1C', 0]]} />
        <Lin id="rsh2" s={[[0, '#FFFFFF'], [0.5, '#DDE6FA'], [1, '#7C8DBC']]} />
      </Defs>
      <Path d="M50 12C34 10 16 18 0 22C16 26 34 34 50 32Z" fill={url('rsh1')} />
      <Path d="M52 14L42 3L60 12ZM52 30L42 41L60 32Z" fill="#FF3D6E" stroke="#FF3D6E" strokeWidth={2} strokeLinejoin="round" />
      <Path d="M48 12L78 12C88 13 95 17 99 22C95 27 88 31 78 32L48 32Z" fill={url('rsh2')} />
      <Path d="M80 12.200C89 13.500 95 17 99 22C95 27 89 30.500 80 31.800Z" fill="#FF3D6E" />
      <Circle cx={66} cy={22} r={5} fill="#1B56DB" />
    </Svg>
  );
});
