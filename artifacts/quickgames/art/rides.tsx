// The eight rides, drawn facing right on a 200 x 140 canvas.
// Each one is split into a back layer and a front layer so the hero can sit inside it.
import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { HeroId, RideId } from '../game/catalog';
import { HEROES, RiderBody } from './heroes';
import { Glow, Lin, Rad, url } from './kit';

export const RIDE_W = 200;
export const RIDE_H = 140;
/** The point the ride tilts around and the middle of its hit area. */
export const RIDE_CX = 100;
export const RIDE_CY = 78;

type RideArt = {
  defs: React.ReactNode;
  back: React.ReactNode;
  front: React.ReactNode;
  /** Parts that go over the top of a rider, like the dragon's near wing. */
  over?: React.ReactNode;
  seat: { x: number; y: number; s: number };
  pose?: 'stand' | 'ride';
  /** Where the exhaust comes out: x, y and size. Size 0 means no flame, just the trail. */
  jet: { x: number; y: number; s: number };
  /** Main glow colour, used for the trail. */
  glow: string;
};

const wheel = (x: number, y: number, r: number, key: string) => (
  <G key={key}>
    <Circle cx={x} cy={y} r={r + 9} fill={url('rcGlow')} />
    <Circle cx={x} cy={y} r={r} fill={url('rcTyre')} />
    <Circle cx={x} cy={y} r={r * 0.7} stroke="#3DF3FF" strokeWidth={r * 0.14} fill="#0A1230" />
    <Circle cx={x} cy={y} r={r * 0.5} fill={url('rcHub')} />
    <Path
      d={`M${x} ${y - r * 0.46}V${y + r * 0.46}M${x - r * 0.46} ${y}H${x + r * 0.46}M${x - r * 0.33} ${y - r * 0.33}L${x + r * 0.33} ${y + r * 0.33}M${x + r * 0.33} ${y - r * 0.33}L${x - r * 0.33} ${y + r * 0.33}`}
      stroke="#1B2650"
      strokeWidth={r * 0.1}
      strokeLinecap="round"
    />
    <Circle cx={x} cy={y} r={r * 0.15} fill="#FF3D5E" />
    <Path
      d={`M${x - r * 0.8} ${y - r * 0.3}C${x - r * 0.62} ${y - r * 0.72} ${x - r * 0.2} ${y - r * 0.9} ${x + r * 0.2} ${y - r * 0.84}`}
      stroke="#FFFFFF"
      strokeOpacity={0.4}
      strokeWidth={r * 0.1}
      strokeLinecap="round"
      fill="none"
    />
  </G>
);

export const RIDE_ART: Record<RideId, RideArt> = {
  car: {
    glow: '#FF3D5E',
    seat: { x: 104, y: 51, s: 0.52 },
    jet: { x: 20, y: 86, s: 1 },
    defs: (
      <>
        <Lin id="rc1" v={[0, 0, 0.1, 1]} s={[[0, '#FF8A7A'], [0.28, '#FF3354'], [0.7, '#C40E3D'], [1, '#6B0427']]} />
        <Lin id="rc2" v={[0, 0, 0, 1]} s={[[0, '#2C3767'], [1, '#090D20']]} />
        <Lin id="rc3" v={[0, 0, 0, 1]} s={[[0, '#FFFFFF'], [1, '#B6C3E6']]} />
        <Lin id="rc4" v={[0, 0, 1, 0.4]} s={[[0, '#7A0630'], [0.6, '#D5153F'], [1, '#FF5A62']]} />
        <Rad id="rcTyre" c={[0.4, 0.3]} r={0.75} s={[[0, '#3A4272'], [0.6, '#151A36'], [1, '#05070F']]} />
        <Rad id="rcHub" c={[0.4, 0.3]} r={0.8} s={[[0, '#F4F8FF'], [1, '#7487B5']]} />
        <Glow id="rcGlow" color="#2BE9FF" power={0.55} />
      </>
    ),
    back: (
      <>
        <Circle cx={62} cy={90} r={17} fill="#05070F" />
        <Circle cx={164} cy={92} r={14} fill="#05070F" />
        <Path d="M30 46L36 82L48 82L44 46Z" fill={url('rc2')} />
        <Path d="M10 40C8 37 10 33 14 33L46 36C50 36 52 39 51 42L50 47L12 46Z" fill={url('rc1')} />
        <Path d="M13 36L46 39" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={2.400} strokeLinecap="round" />
        <Path d="M70 66C72 48 80 36 92 36C98 36 99 42 98 50L96 70Z" fill={url('rc2')} />
        <Ellipse cx={93} cy={42} rx={4} ry={5} fill="#3DF3FF" fillOpacity={0.9} />
      </>
    ),
    front: (
      <>
        <Path d="M26 98C24 84 34 76 62 64C72 59 80 56 90 56L95 70C104 76 116 75 126 68C146 72 168 82 192 96C196 99 194 104 189 104L36 105C30 105 26 103 26 98Z" fill={url('rc1')} />
        <Path d="M34 86C48 75 64 68 88 61" stroke="#FFD9D2" strokeOpacity={0.85} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M132 73C150 77 166 84 180 92" stroke="#FFD9D2" strokeOpacity={0.85} strokeWidth={2.600} strokeLinecap="round" fill="none" />
        <Path d="M60 84C78 75 108 77 130 86C137 90 134 100 126 101L58 102C52 97 52 89 60 84Z" fill={url('rc4')} />
        <Path d="M112 82C122 83 132 88 131 94C130 99 122 100 114 99C109 94 108 87 112 82Z" fill="#0A0D20" />
        <Path d="M116 86C122 87 127 90 127 94" stroke="#3DF3FF" strokeWidth={2} strokeLinecap="round" fill="none" />
        <Path d="M142 76C160 81 178 90 192 97C195 100 194 103 190 103L176 103C166 92 154 83 142 76Z" fill={url('rc3')} />
        <Path d="M46 82L62 74L58 92L42 98Z" fill="#FFFFFF" fillOpacity={0.9} />
        <Path d="M36 88L43 84L39 99L33 101Z" fill="#FFFFFF" fillOpacity={0.55} />
        <Path d="M158 104L198 104C200 107 198 110 194 110L154 109Z" fill={url('rc2')} />
        <Path d="M180 99L197 98L198 106L184 107Z" fill={url('rc1')} />
        <Path d="M90 57C100 50 122 52 131 70" stroke="#10152E" strokeWidth={5} strokeLinecap="round" fill="none" />
        <Path d="M91 56C101 50 120 52 129 67" stroke="#7D90C4" strokeOpacity={0.8} strokeWidth={1.600} strokeLinecap="round" fill="none" />
        <Path d="M10 80L26 78L28 95L12 93C8 90 7 84 10 80Z" fill={url('rc2')} />
        {wheel(47, 94, 22, 'a')}
        {wheel(150, 97, 18, 'b')}
      </>
    ),
  },

  spaceship: {
    glow: '#4DE8FF',
    seat: { x: 116, y: 58, s: 0.5 },
    jet: { x: 16, y: 78, s: 1.15 },
    defs: (
      <>
        <Lin id="rs1" v={[0, 0, 0.05, 1]} s={[[0, '#FFFFFF'], [0.38, '#DFE8FB'], [0.66, '#8FA3CF'], [1, '#3C4A7C']]} />
        <Lin id="rs2" v={[0, 0, 1, 1]} s={[[0, '#9DB0DC'], [0.5, '#5A6CA3'], [1, '#232D57']]} />
        <Lin id="rs3" v={[0, 0, 1, 0]} s={[[0, '#FF6A3D'], [1, '#FFB23D']]} />
        <Lin id="rs4" v={[0, 0, 0, 1]} s={[[0, '#6FE8FF', 0.62], [0.55, '#2C7BFF', 0.3], [1, '#1B2F8F', 0.5]]} />
        <Lin id="rs5" v={[0, 0, 0, 1]} s={[[0, '#56648F'], [0.5, '#1C2447'], [1, '#090C1C']]} />
        <Glow id="rsG" color="#45E9FF" power={0.9} />
      </>
    ),
    back: (
      <>
        <Path d="M42 66L26 26C25 22 28 20 32 21L48 25C60 36 72 50 82 62Z" fill={url('rs2')} />
        <Path d="M30 25L45 28C54 37 62 46 70 57" stroke="#DCE8FF" strokeOpacity={0.7} strokeWidth={2.500} strokeLinecap="round" fill="none" />
        <Path d="M33 32L45 35L54 46L39 46Z" fill={url('rs3')} />
        <Path d="M70 62L112 50L146 62L126 68Z" fill="#2A3564" />
      </>
    ),
    front: (
      <>
        <Path d="M90 64C90 40 108 27 124 29C142 31 152 46 155 65C136 74 108 74 90 64Z" fill={url('rs4')} />
        <Path d="M20 78C24 62 56 58 92 62C112 70 138 70 158 63C174 67 188 73 197 81C198 83 197 84 195 85C178 96 148 103 110 103L48 102C30 100 20 92 20 78Z" fill={url('rs1')} />
        <Path d="M30 72C48 65 70 64 90 66" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M34 88C78 93 138 93 190 82C172 93 146 99 110 99L50 98C42 97 37 93 34 88Z" fill="#3C4A7C" fillOpacity={0.45} />
        <Path d="M60 80L150 80C162 80 174 81 184 82C168 88 148 90 128 90L54 90C52 86 55 80 60 80Z" fill={url('rs3')} />
        <Path d="M64 82.500L150 82.500" stroke="#FFF2CF" strokeOpacity={0.85} strokeWidth={1.800} strokeLinecap="round" />
        <Path d="M94 62C95 46 106 34 120 33" stroke="#FFFFFF" strokeWidth={3.400} strokeLinecap="round" fill="none" />
        <Path d="M143 44C147 50 150 56 151 61" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={2.600} strokeLinecap="round" fill="none" />
        <Path d="M88 64C106 75 138 75 157 64" stroke="#3C4A7C" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M58 92L120 94L74 131C71 133 68 133 64 132L42 128C40 127 39 125 40 123Z" fill={url('rs2')} />
        <Path d="M60 94L116 95.500" stroke="#E6EEFF" strokeOpacity={0.9} strokeWidth={2.400} strokeLinecap="round" />
        <Path d="M52 110L84 112L72 122L47 120Z" fill={url('rs3')} />
        <Circle cx={68} cy={130} r={13} fill={url('rsG')} />
        <Circle cx={68} cy={130} r={3.500} fill="#D8FCFF" />
        <Path d="M10 64L30 60C34 70 34 88 30 97L10 92C5 84 5 72 10 64Z" fill={url('rs5')} />
        <Path d="M12 68C10 75 10 82 12 88" stroke="#6FF1FF" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Path d="M22 63.500C26 72 26 86 22 94" stroke="#8FA3CF" strokeWidth={2.500} strokeLinecap="round" fill="none" />
        <Circle cx={192} cy={82} r={10} fill={url('rsG')} />
      </>
    ),
  },

  skateboard: {
    glow: '#C24BFF',
    seat: { x: 104, y: 33, s: 0.49 },
    pose: 'stand',
    jet: { x: 22, y: 112, s: 0.8 },
    defs: (
      <>
        <Lin id="rk1" v={[0, 0, 1, 0]} s={[[0, '#FF3D9A'], [0.5, '#A43DFF'], [1, '#33C9FF']]} />
        <Lin id="rk2" v={[0, 0, 0, 1]} s={[[0, '#35406F'], [1, '#0A0E22']]} />
        <Glow id="rkG" color="#5CF2FF" power={0.95} />
        <Glow id="rkH" color="#C24BFF" power={0.7} />
      </>
    ),
    back: (
      <>
        <Ellipse cx={100} cy={120} rx={84} ry={18} fill={url('rkH')} />
      </>
    ),
    front: (
      <>
        <Path d="M12 90C10 87 13 83 17 85C26 91 34 98 48 98L152 98C166 98 176 91 184 84C188 81 192 85 190 89C184 102 170 112 152 112L48 112C30 112 18 102 12 90Z" fill={url('rk2')} />
        <Path d="M14 87C22 94 32 102 48 102L152 102C168 102 180 95 188 86C184 99 169 107 152 107L48 107C32 107 20 98 14 87Z" fill={url('rk1')} />
        <Path d="M46 98.500L154 98.500" stroke="#FFFFFF" strokeOpacity={0.75} strokeWidth={2.400} strokeLinecap="round" />
        <Rect x={38} y={110} width={32} height={10} rx={5} fill={url('rk2')} />
        <Rect x={130} y={110} width={32} height={10} rx={5} fill={url('rk2')} />
        <Ellipse cx={54} cy={121} rx={24} ry={11} fill={url('rkG')} />
        <Ellipse cx={146} cy={121} rx={24} ry={11} fill={url('rkG')} />
        <Rect x={42} y={117} width={24} height={4.500} rx={2.200} fill="#D9FDFF" />
        <Rect x={134} y={117} width={24} height={4.500} rx={2.200} fill="#D9FDFF" />
      </>
    ),
  },

  plane: {
    glow: '#FFC93C',
    seat: { x: 96, y: 52, s: 0.5 },
    jet: { x: 12, y: 74, s: 0.75 },
    defs: (
      <>
        <Lin id="rp1" v={[0, 0, 0.04, 1]} s={[[0, '#FFF3B0'], [0.3, '#FFC42E'], [0.7, '#F08A12'], [1, '#8C3F06']]} />
        <Lin id="rp2" v={[0, 0, 1, 1]} s={[[0, '#5AA2FF'], [0.5, '#1F5FE0'], [1, '#0B2370']]} />
        <Lin id="rp3" v={[0, 0, 0, 1]} s={[[0, '#FFFFFF'], [1, '#AEBCE0']]} />
        <Lin id="rp4" v={[0, 0, 0, 1]} s={[[0, '#C7F4FF', 0.7], [1, '#3FA9FF', 0.3]]} />
        <Lin id="rp5" v={[0, 0, 0, 1]} s={[[0, '#FFFFFF', 0], [0.5, '#FFFFFF', 0.55], [1, '#FFFFFF', 0]]} />
      </>
    ),
    back: (
      <>
        <Path d="M84 70L112 40C115 37 119 36 123 37L139 40C142 41 142 44 140 46L122 70Z" fill="#123089" />
        <Path d="M12 66L8 30C8 26 11 24 15 25L32 29C42 40 50 52 56 64Z" fill={url('rp2')} />
        <Path d="M14 30L30 34C37 42 43 50 47 58" stroke="#BFDBFF" strokeOpacity={0.8} strokeWidth={2.400} strokeLinecap="round" fill="none" />
      </>
    ),
    front: (
      <>
        <Path d="M10 70C22 58 50 58 78 62C88 70 106 71 118 64C146 62 168 64 178 70C182 74 182 92 177 97C160 104 120 104 84 100C50 96 20 86 10 78C8 75 8 72 10 70Z" fill={url('rp1')} />
        <Path d="M20 68C38 63 58 64 76 67" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M124 67C142 65 158 66 170 70" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M18 79C60 86 130 88 180 84L179 92C130 98 62 94 24 84Z" fill={url('rp2')} />
        <Path d="M118 64C118 50 124 44 132 43C140 48 144 56 146 63Z" fill={url('rp4')} />
        <Path d="M120 62C121 53 125 47 131 45" stroke="#FFFFFF" strokeWidth={2.600} strokeLinecap="round" fill="none" />
        <Path d="M76 62C88 72 108 72 120 64" stroke="#8C3F06" strokeWidth={3.400} strokeLinecap="round" fill="none" />
        <Path d="M78 86L138 88C142 88 144 91 142 94L112 126C110 129 106 130 102 130L72 127C68 126 67 123 69 120Z" fill={url('rp2')} />
        <Path d="M80 88.500L138 90.500" stroke="#CFE3FF" strokeOpacity={0.95} strokeWidth={2.600} strokeLinecap="round" />
        <Path d="M84 104L124 106L116 115L78 113Z" fill={url('rp3')} />
        <Path d="M8 72L30 74L18 90C16 92 13 92 11 90L2 80C0 76 3 71 8 72Z" fill={url('rp2')} />
        <Path d="M172 66C182 66 186 74 186 83C186 92 182 100 172 100C176 90 176 76 172 66Z" fill={url('rp3')} />
        <Path d="M184 76C191 78 195 81 195 83C195 85 191 88 184 90Z" fill="#FF3D5E" />
        <Ellipse cx={188} cy={83} rx={6} ry={42} fill={url('rp5')} />
      </>
    ),
  },

  boat: {
    glow: '#35E0FF',
    seat: { x: 92, y: 50, s: 0.5 },
    jet: { x: 14, y: 94, s: 1 },
    defs: (
      <>
        <Lin id="rb1" v={[0, 0, 0.04, 1]} s={[[0, '#FFFFFF'], [0.42, '#E8F1FF'], [0.43, '#1AA7FF'], [0.72, '#1160D8'], [1, '#0A1F66']]} />
        <Lin id="rb2" v={[0, 0, 0, 1]} s={[[0, '#47537F'], [0.5, '#1B2346'], [1, '#080B1A']]} />
        <Lin id="rb3" v={[0, 0, 0, 1]} s={[[0, '#D6FAFF', 0.75], [1, '#38B6FF', 0.35]]} />
        <Lin id="rb4" v={[0, 0, 1, 0]} s={[[0, '#FF5A3D'], [1, '#FFB23D']]} />
        <Glow id="rbG" color="#6FF6FF" power={0.85} />
      </>
    ),
    back: (
      <>
        <Path d="M26 66L40 34C42 30 46 29 50 30L60 33L54 66Z" fill={url('rb2')} />
        <Path d="M30 33L66 37C69 38 69 42 66 43L30 40C26 39 26 33 30 33Z" fill={url('rb4')} />
        <Path d="M58 72C60 56 66 50 74 50L82 74Z" fill={url('rb2')} />
      </>
    ),
    front: (
      <>
        <Path d="M16 72C14 68 16 65 20 65L72 68C84 76 104 76 116 68L150 64C170 61 184 56 195 50C198 49 200 52 199 55C192 84 172 106 142 108L44 108C28 106 18 92 16 72Z" fill={url('rb1')} />
        <Path d="M22 69L72 72C86 80 104 80 117 72L152 68C168 66 181 61 192 55" stroke="#FFFFFF" strokeWidth={2.600} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M22 82C76 86 146 84 190 70C188 76 185 81 181 86C140 92 74 94 25 90Z" fill={url('rb4')} />
        <Path d="M112 70C112 54 118 46 126 44C140 48 150 57 156 65Z" fill={url('rb3')} />
        <Path d="M115 67C116 56 120 49 126 47" stroke="#FFFFFF" strokeWidth={2.800} strokeLinecap="round" fill="none" />
        <Path d="M48 108L64 126L140 124L156 104L142 108Z" fill="#0A1F66" />
        <Path d="M60 124C88 130 120 130 146 120" stroke="#7FF7FF" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Ellipse cx={104} cy={126} rx={58} ry={11} fill={url('rbG')} />
        <Path d="M8 78L28 76L32 106L14 108C7 100 5 88 8 78Z" fill={url('rb2')} />
        <Path d="M10 84C9 91 10 98 13 103" stroke="#6FF1FF" strokeWidth={4} strokeLinecap="round" fill="none" />
        <Circle cx={176} cy={74} r={3} fill="#FFFFFF" />
        <Circle cx={164} cy={77} r={3} fill="#FFFFFF" />
      </>
    ),
  },

  bike: {
    glow: '#28F0FF',
    seat: { x: 104, y: 35, s: 0.46 },
    pose: 'ride',
    jet: { x: 18, y: 84, s: 0.85 },
    defs: (
      <>
        <Lin id="rq1" v={[0, 0, 0.1, 1]} s={[[0, '#6B7DC4'], [0.4, '#27326B'], [1, '#080C1F']]} />
        <Lin id="rq2" v={[0, 0, 1, 0]} s={[[0, '#12D8FF'], [0.6, '#5B8CFF'], [1, '#D64BFF']]} />
        <Rad id="rqT" c={[0.5, 0.5]} r={0.5} s={[[0, '#16204A'], [0.55, '#0B1230'], [0.78, '#1E2858'], [1, '#04060F']]} />
        <Glow id="rqG" color="#25EDFF" power={0.8} />
      </>
    ),
    back: (
      <>
        {[46, 156].map((x) => (
          <G key={x}>
            <Circle cx={x} cy={98} r={39} fill={url('rqG')} />
            <Circle cx={x} cy={98} r={29} fill={url('rqT')} />
            <Path
              d={`M${x} 98L${x} 80M${x} 98L${x + 16} 107M${x} 98L${x - 16} 107`}
              stroke="#33407E"
              strokeWidth={5}
              strokeLinecap="round"
            />
            <Circle cx={x} cy={98} r={21} stroke="#3DF3FF" strokeWidth={5} fill="none" />
            <Circle cx={x} cy={98} r={21} stroke="#E4FEFF" strokeWidth={1.600} fill="none" />
            <Circle cx={x} cy={98} r={5} fill="#D64BFF" />
            <Path
              d={`M${x - 24} 84C${x - 18} 75 ${x - 8} 71 ${x + 4} 72`}
              stroke="#FFFFFF"
              strokeOpacity={0.35}
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
            />
          </G>
        ))}
      </>
    ),
    front: (
      <>
        <Path d="M12 62C18 54 40 60 60 70C74 77 92 74 108 64C122 56 138 56 150 64C164 72 174 86 177 98L165 100C158 88 148 83 138 88C130 106 112 115 90 115C72 115 64 104 62 96C56 84 44 79 32 82C20 78 8 70 12 62Z" fill={url('rq1')} />
        <Path d="M18 62C40 64 56 74 74 78C98 82 114 68 132 66C148 66 159 76 167 89" stroke={url('rq2')} strokeWidth={5} strokeLinecap="round" fill="none" />
        <Path d="M18 61C40 63 56 73 74 77C98 81 114 67 132 65" stroke="#F0FEFF" strokeOpacity={0.9} strokeWidth={1.600} strokeLinecap="round" fill="none" />
        <Path d="M78 92C92 98 112 94 126 86C122 100 108 107 90 107C80 106 76 100 78 92Z" fill={url('rq2')} />
        <Path d="M128 66L130 60L140 56" stroke="#9FB2F2" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M150 63C161 65 170 71 175 79L161 76Z" fill="#D9FDFF" />
        <Circle cx={171} cy={75} r={13} fill={url('rqG')} />
      </>
    ),
  },

  dragon: {
    glow: '#5BFF8A',
    seat: { x: 92, y: 33, s: 0.44 },
    pose: 'ride',
    jet: { x: 12, y: 92, s: 0 },
    defs: (
      <>
        <Lin id="rd1" v={[0, 0, 0.15, 1]} s={[[0, '#9CFFB0'], [0.35, '#27C76F'], [0.75, '#0B7A58'], [1, '#04383A']]} />
        <Lin id="rd2" v={[0, 0, 0, 1]} s={[[0, '#FFF2B8'], [1, '#E7A23A']]} />
        <Lin id="rd3" v={[0.1, 0, 0.7, 1]} s={[[0, '#FFD36B'], [0.5, '#FF7A3D'], [1, '#B8203F']]} />
        <Lin id="rd4" v={[0, 0, 0, 1]} s={[[0, '#FFFFFF'], [1, '#D9C48A']]} />
        <Lin id="rd5" v={[0, 0, 0, 1]} s={[[0, '#1FA866'], [1, '#05484A']]} />
        <Glow id="rdG" color="#FFE45C" power={0.9} />
      </>
    ),
    back: (
      <>
        <Path d="M84 74C80 44 62 18 34 6C38 18 37 27 32 35C42 36 47 43 46 53C56 52 63 59 64 70Z" fill="#8C1A38" />
        <Path d="M8 94C0 86 2 76 10 72C8 82 14 88 24 92C38 98 50 92 60 84L70 104C50 120 20 114 8 94Z" fill={url('rd1')} />
        <Path d="M10 75C1 69-2 59 5 50C8 59 16 62 23 59C21 68 17 73 10 75Z" fill={url('rd3')} />
        <Path d="M112 104C120 108 122 116 114 122L102 124C98 124 97 120 101 119L108 116Z" fill="#05484A" />
      </>
    ),
    front: (
      <>
        <Path d="M48 88C54 72 76 66 98 70C116 74 126 66 134 54C142 42 158 36 172 42C186 48 198 58 198 66C198 72 190 74 182 73C172 73 164 72 158 76C152 96 132 112 100 112C72 112 46 106 48 88Z" fill={url('rd1')} />
        <Path d="M64 98C82 108 112 106 128 94C140 86 146 76 150 66C156 70 158 76 156 82C148 100 128 112 100 112C82 112 68 108 64 98Z" fill={url('rd2')} />
        <Path d="M92 107L97 100M110 105L113 98M126 98L126 91M139 87L137 80" stroke="#B9741C" strokeOpacity={0.7} strokeWidth={2.400} strokeLinecap="round" />
        <Path d="M116 66L122 54L128 61L132 47L138 52M139 49L142 38L149 43" stroke="#FFB03D" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M152 41C146 30 134 24 122 24C130 30 136 40 142 49Z" fill={url('rd4')} />
        <Path d="M164 39C160 27 150 18 140 15C146 24 150 35 154 42Z" fill={url('rd4')} />
        <Path d="M58 82C66 74 80 70 94 72" stroke="#E4FFE8" strokeOpacity={0.85} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M152 46C160 42 168 43 176 48" stroke="#E4FFE8" strokeOpacity={0.9} strokeWidth={2.800} strokeLinecap="round" fill="none" />
        <Circle cx={168} cy={54} r={11} fill={url('rdG')} />
        <Ellipse cx={168} cy={54} rx={6} ry={6.500} fill="#FFF6B8" />
        <Ellipse cx={170} cy={54} rx={2} ry={5} fill="#3A0F1C" />
        <Path d="M160 47C166 45 172 46 177 50" stroke="#04383A" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Circle cx={191} cy={60} r={2} fill="#04383A" />
        <Path d="M196 67C188 70 178 68 170 66" stroke="#04383A" strokeWidth={2.400} strokeLinecap="round" fill="none" />
        <Path d="M190 69L187 76L183 70Z" fill="#FFFFFF" />
        <Path d="M66 90C80 86 92 94 90 106C88 114 82 118 76 120L62 124C57 125 56 120 60 119L68 115C60 110 58 96 66 90Z" fill={url('rd5')} />
        <Path d="M62 124L52 126M60 121L50 121M114 122L104 126" stroke="#FFF2C9" strokeWidth={3.400} strokeLinecap="round" />
        <Path d="M67 94C74 90 82 93 85 99" stroke="#9CFFB0" strokeOpacity={0.6} strokeWidth={2.400} strokeLinecap="round" fill="none" />
      </>
    ),
    over: (
      <>
        <Path d="M90 92C84 62 52 42 14 40C22 50 22 60 17 69C30 68 38 75 39 87C50 82 60 86 64 97C72 91 82 90 90 92Z" fill={url('rd3')} />
        <Path d="M88 90C70 66 44 52 20 46M88 90C70 76 50 72 30 72M88 90C76 84 62 82 50 86" stroke="#8C1A38" strokeOpacity={0.7} strokeWidth={2.600} strokeLinecap="round" fill="none" />
        <Path d="M16 41C50 44 78 60 89 88" stroke="#FFE9A8" strokeOpacity={0.9} strokeWidth={3} strokeLinecap="round" fill="none" />
      </>
    ),
  },

  ufo: {
    glow: '#B6FF5C',
    seat: { x: 102, y: 50, s: 0.55 },
    jet: { x: 16, y: 92, s: 0 },
    defs: (
      <>
        <Lin id="ru1" v={[0, 0, 0, 1]} s={[[0, '#FFFFFF'], [0.35, '#C5D2F2'], [0.7, '#6E7FB2'], [1, '#2A3260']]} />
        <Lin id="ru2" v={[0, 0, 1, 0.2]} s={[[0, '#7A3DFF'], [0.5, '#C24BFF'], [1, '#FF5CC8']]} />
        <Lin id="ru3" v={[0, 0, 0.4, 1]} s={[[0, '#D8FBFF', 0.5], [0.45, '#5CC7FF', 0.08], [1, '#2F6BFF', 0.26]]} />
        <Lin id="ru4" v={[0, 0, 0, 1]} s={[[0, '#3B4680'], [1, '#0A0E24']]} />
        <Glow id="ruG" color="#B6FF5C" power={0.95} />
        <Glow id="ruH" color="#FFE45C" power={0.95} />
      </>
    ),
    back: (
      <>
        <Ellipse cx={100} cy={118} rx={64} ry={20} fill={url('ruG')} />
        <Ellipse cx={100} cy={76} rx={52} ry={14} fill="#1A2148" />
      </>
    ),
    front: (
      <>
        <Path d="M50 78C48 40 72 14 100 14C128 14 152 40 150 78C134 88 66 88 50 78Z" fill={url('ru3')} />
        <Path d="M60 68C60 46 72 28 90 22" stroke="#FFFFFF" strokeWidth={4.500} strokeLinecap="round" fill="none" />
        <Path d="M132 34C138 42 141 50 142 60" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M4 90C12 76 44 70 54 74C78 86 122 86 146 74C156 70 188 76 196 90C186 106 146 112 100 112C54 112 14 106 4 90Z" fill={url('ru1')} />
        <Path d="M14 86C24 78 40 75 52 77M148 77C160 75 176 78 186 86" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Path d="M6 92C26 102 60 106 100 106C140 106 174 102 194 92C184 107 146 113 100 113C54 113 16 107 6 92Z" fill={url('ru2')} />
        <Path d="M62 112C72 124 128 124 138 112C122 114 78 114 62 112Z" fill={url('ru4')} />
        <Path d="M74 119C88 123 112 123 126 119" stroke="#E6FFB8" strokeWidth={4} strokeLinecap="round" fill="none" />
        {[28, 62, 100, 138, 172].map((x, i) => (
          <G key={x}>
            <Circle cx={x} cy={i === 0 || i === 4 ? 92 : i === 2 ? 97 : 96} r={10} fill={url(i % 2 ? 'ruH' : 'ruG')} />
            <Circle cx={x} cy={i === 0 || i === 4 ? 92 : i === 2 ? 97 : 96} r={4.200} fill={i % 2 ? '#FFF7C4' : '#EFFFD0'} />
          </G>
        ))}
      </>
    ),
  },
};

type Props = { ride: RideId; hero: HeroId; width: number };

/** A ride with its hero on board. Height is always 0.7 x width. */
export const RideSprite = React.memo(function RideSprite({ ride, hero, width }: Props) {
  const r = RIDE_ART[ride];
  const h = HEROES[hero];
  const seat = `translate(${r.seat.x} ${r.seat.y}) scale(${r.seat.s})`;
  return (
    <Svg width={width} height={width * (RIDE_H / RIDE_W)} viewBox={`0 0 ${RIDE_W} ${RIDE_H}`}>
      <Defs>
        {r.defs}
        {h.defs}
      </Defs>
      {r.back}
      {r.pose ? r.front : null}
      <G transform={seat}>
        {h.behind}
        {r.pose ? <RiderBody hero={hero} pose={r.pose} /> : null}
        {h.head}
      </G>
      {r.pose ? r.over : r.front}
    </Svg>
  );
});

/** Just the hero, for the picker. The frame is wide enough for the longest cape and scarf. */
export const HeroSprite = React.memo(function HeroSprite({ hero, width }: { hero: HeroId; width: number }) {
  const h = HEROES[hero];
  return (
    <Svg width={width} height={width * (148 / 196)} viewBox="-98 -74 196 148">
      <Defs>{h.defs}</Defs>
      {h.behind}
      {h.head}
    </Svg>
  );
});
