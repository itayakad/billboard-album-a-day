/**
 * Where a dragged bottom sheet (components/Sheet.tsx) settles when let go, iOS-style.
 *  dy: how far the finger moved (px, + is down); vy: its speed at release (px/ms, + is down).
 *  Down far enough, or flicked down, closes (an expanded sheet first shrinks back unless the drag was big);
 *  up far enough, or flicked up, expands; anything smaller springs back.
 */
export const DRAG_CLOSE_PX = 120;
export const DRAG_EXPAND_PX = 60;
export const FLICK = 0.5;

export type Settle = "close" | "collapse" | "expand" | "stay";

export function settle(dy: number, vy: number, expanded: boolean): Settle {
  const down = dy > DRAG_CLOSE_PX || (vy > FLICK && dy > 10);
  const up = dy < -DRAG_EXPAND_PX || (vy < -FLICK && dy < -10);
  if (expanded) {
    if (dy > DRAG_CLOSE_PX * 2.5) return "close";
    if (down || dy > DRAG_EXPAND_PX) return "collapse";
    return "stay";
  }
  if (down) return "close";
  if (up) return "expand";
  return "stay";
}
