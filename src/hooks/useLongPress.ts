import { useEffect, useRef } from 'react';
import { CARD_INSPECT_HOLD_MS } from '@/constants';

const MOVE_TOLERANCE_PX = 8;

/** Long press / right click handlers; `consumeClick` swallows the click fired when a long press is released. */
export function useLongPress(onLongPress?: () => void) {
  const pressTimer = useRef<number | undefined>(undefined);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => () => window.clearTimeout(pressTimer.current), []);

  const clearPress = () => {
    window.clearTimeout(pressTimer.current);
    pressStart.current = null;
  };

  const consumeClick = () => {
    const suppressed = suppressClick.current;
    suppressClick.current = false;
    return suppressed;
  };

  const handlers = onLongPress
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          suppressClick.current = false;
          pressStart.current = { x: e.clientX, y: e.clientY };
          window.clearTimeout(pressTimer.current);
          pressTimer.current = window.setTimeout(() => {
            suppressClick.current = true;
            pressStart.current = null;
            onLongPress();
          }, CARD_INSPECT_HOLD_MS);
        },
        onPointerMove: (e: React.PointerEvent) => {
          const s = pressStart.current;
          if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE_PX) clearPress();
        },
        onPointerUp: clearPress,
        onPointerLeave: clearPress,
        onPointerCancel: clearPress,
        onContextMenu: (e: React.MouseEvent) => {
          e.preventDefault();
          clearPress();
          onLongPress();
        },
      }
    : {};

  return { handlers, consumeClick };
}
