// Taps and thuds. Every call is safe: on a device with no haptics nothing happens.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const on = Platform.OS === 'ios' || Platform.OS === 'android';
let last = 0;

const play = (fn: () => Promise<void>, gap = 40) => {
  const now = Date.now();
  if (!on || now - last < gap) return;
  last = now;
  fn().catch(() => {});
};

const { ImpactFeedbackStyle: I, NotificationFeedbackType: N } = Haptics;

export const buzz = {
  light: () => play(() => Haptics.impactAsync(I.Light)),
  tap: () => play(() => Haptics.impactAsync(I.Rigid)),
  medium: () => play(() => Haptics.impactAsync(I.Medium)),
  heavy: () => play(() => Haptics.impactAsync(I.Heavy), 0),
  win: () => play(() => Haptics.notificationAsync(N.Success), 0),
  lose: () => play(() => Haptics.notificationAsync(N.Error), 0),
  pick: () => play(() => Haptics.selectionAsync()),
};
