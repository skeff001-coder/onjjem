// Small helpers shared by every piece of vector art in the game.
//
// Rules that keep the art identical on iPhone and in tests:
//  - gradient stops use plain 6-digit hex plus an opacity (iPhone ignores rgba() in stops)
//  - no masks, filters, patterns or SVG text
//  - sharp outlines use round joins
import React from 'react';
import { LinearGradient, RadialGradient, Stop } from 'react-native-svg';

export type StopDef = [offset: number, color: string, opacity?: number];

const stops = (s: StopDef[]) =>
  s.map(([o, c, a = 1], i) => <Stop key={i} offset={o} stopColor={c} stopOpacity={a} />);

type LinProps = { id: string; s: StopDef[]; v?: [number, number, number, number] };

/** Straight gradient. `v` is x1,y1,x2,y2 as fractions of the shape (default: top to bottom). */
export const Lin = ({ id, s, v = [0, 0, 0, 1] }: LinProps) => (
  <LinearGradient id={id} x1={v[0]} y1={v[1]} x2={v[2]} y2={v[3]}>
    {stops(s)}
  </LinearGradient>
);

type RadProps = { id: string; s: StopDef[]; c?: [number, number]; r?: number };

/** Round gradient. `c` is the centre and `r` the radius, as fractions of the shape. */
export const Rad = ({ id, s, c = [0.5, 0.5], r = 0.5 }: RadProps) => (
  <RadialGradient id={id} cx={c[0]} cy={c[1]} r={r}>
    {stops(s)}
  </RadialGradient>
);

/** A soft round glow that fades to nothing. */
export const Glow = ({ id, color, power = 0.7 }: { id: string; color: string; power?: number }) => (
  <Rad id={id} s={[[0, color, power], [0.45, color, power * 0.42], [1, color, 0]]} />
);

export const url = (id: string) => `url(#${id})`;
