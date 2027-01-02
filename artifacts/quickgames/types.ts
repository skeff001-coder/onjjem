import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Design } from './game/catalog';

export type Screens = {
  Home: undefined;
  Design: undefined;
  Building: { design: Design; blitz: boolean };
  /** `target` is set when playing a friend's game: it is the score to beat. */
  Game: { design: Design; seed: number; blitz: boolean; target?: number };
  /** `played` is when the game ended. It stops the same score being saved twice. */
  HallOfFame: { score?: number; gameName?: string; played?: string } | undefined;
  Store: undefined;
  /** `score` is from the first 30 seconds, `total` is the whole game. `beat` is the friend's score you just beat. */
  Share: { design: Design; seed: number; score: number; total: number; beat?: number };
  Code: undefined;
};

export type ScreenProps<K extends keyof Screens> = NativeStackScreenProps<Screens, K>;
