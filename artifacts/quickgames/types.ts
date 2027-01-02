import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Design } from './game/catalog';
import type { Stats } from './game/engine';

export type Screens = {
  Home: undefined;
  Design: undefined;
  Building: { design: Design };
  /** `target` is set when playing a friend's game: it is the score to beat. */
  Game: { design: Design; seed: number; target?: number };
  /** `played` is when the game ended. It stops the same score being saved twice. */
  HallOfFame: { score?: number; gameName?: string; played?: string } | undefined;
  Store: undefined;
  Share: { design: Design; seed: number; score: number; stats: Stats };
  Code: undefined;
};

export type ScreenProps<K extends keyof Screens> = NativeStackScreenProps<Screens, K>;
