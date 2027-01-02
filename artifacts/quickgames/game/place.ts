import { Platform } from 'react-native';

/* Moves a view straight away, without asking React to redraw anything. This is what keeps
 * the game smooth: a frame costs a few dozen of these instead of a full redraw of the screen. */

type Movable = { setNativeProps(p: object): void } | null | undefined;

const WEB = Platform.OS === 'web';

export function place(node: Movable, x: number, y: number, rot = 0, sx = 1, sy = sx, opacity = 1) {
  if (!node) return;
  if (WEB) {
    // browser version, only used when testing on a computer
    const s = (node as unknown as { style: { transform: string; opacity: string } }).style;
    s.transform = `translate(${x}px,${y}px) rotate(${rot}deg) scale(${sx},${sy})`;
    s.opacity = String(opacity);
    return;
  }
  node.setNativeProps({
    style: {
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${rot}deg` }, { scaleX: sx }, { scaleY: sy }],
      opacity,
    },
  });
}

/** Where unused sprites wait. */
export const park = (node: Movable) => place(node, -2000, -2000, 0, 1, 1, 0);
