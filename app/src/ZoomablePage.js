import { useRef } from 'react';
import { Animated, PanResponder, View } from 'react-native';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const distance = ([a, b]) => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);

// Pinch / double-tap zoom with drag-to-pan, built on PanResponder so it runs in Expo Go without extra deps.
// shortcut: zooms around the page center, not the pinch focal point; upgrade to react-native-gesture-handler if that matters.
// insetX/insetY: margin kept free on both sides, so the content stays centered.
// children: lo que se escala - una sola página en modo libro, o toda la lista en modo cascada
// (así el pellizco agranda todas las páginas visibles juntas en vez de una sola).
export default function ZoomablePage({ children, width, height, insetX = 0, insetY = 0, onTap, onZoomChange }) {
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const g = useRef({ scale: 1, x: 0, y: 0, start: null, pinchDist: 0, moved: false, lastTap: 0, tapTimer: null }).current;
  // The responder below is created once; read live props through the ref.
  Object.assign(g, { width, height, onTap, onZoomChange });

  const bound = (x, y, s) => ({
    x: clamp(x, -((s - 1) * g.width) / 2, ((s - 1) * g.width) / 2),
    y: clamp(y, -((s - 1) * g.height) / 2, ((s - 1) * g.height) / 2),
  });

  const apply = (s, x, y, animate) => {
    const b = bound(x, y, s);
    Object.assign(g, { scale: s, x: b.x, y: b.y });
    if (animate) {
      Animated.parallel([
        Animated.timing(scale, { toValue: s, duration: 180, useNativeDriver: true }),
        Animated.timing(tx, { toValue: b.x, duration: 180, useNativeDriver: true }),
        Animated.timing(ty, { toValue: b.y, duration: 180, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(s);
      tx.setValue(b.x);
      ty.setValue(b.y);
    }
    g.onZoomChange?.(s > 1 || g.pinchDist > 0);
  };

  const handleTap = () => {
    const now = Date.now();
    if (now - g.lastTap < DOUBLE_TAP_MS) {
      clearTimeout(g.tapTimer);
      g.lastTap = 0;
      apply(g.scale > 1 ? 1 : DOUBLE_TAP_SCALE, 0, 0, true);
    } else {
      g.lastTap = now;
      g.tapTimer = setTimeout(() => g.onTap?.(), DOUBLE_TAP_MS);
    }
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length === 2 || g.scale > 1,
      // At 1x let the list scroll/page natively; once zoomed, keep the gesture for panning.
      onShouldBlockNativeResponder: () => g.scale > 1,
      onPanResponderTerminationRequest: () => g.scale === 1 && !g.pinchDist,
      onPanResponderGrant: () => {
        g.start = { scale: g.scale, x: g.x, y: g.y };
        g.pinchDist = 0;
        g.moved = false;
      },
      onPanResponderMove: (e, { dx, dy }) => {
        const touches = e.nativeEvent.touches;
        if (touches.length === 2) {
          const d = distance(touches);
          if (!g.pinchDist) {
            g.pinchDist = d;
            g.start = { scale: g.scale, x: g.x, y: g.y };
            g.onZoomChange?.(true); // stop the list from scrolling under the pinch
          }
          g.moved = true;
          apply(clamp((g.start.scale * d) / g.pinchDist, 1, MAX_SCALE), g.start.x, g.start.y, false);
        } else if (!g.pinchDist && g.scale > 1) {
          if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
          apply(g.scale, g.start.x + dx, g.start.y + dy, false);
        } else if (Math.abs(dx) + Math.abs(dy) > 8) {
          g.moved = true;
        }
      },
      onPanResponderRelease: () => {
        g.pinchDist = 0;
        if (!g.moved) handleTap();
        else apply(g.scale < 1.05 ? 1 : g.scale, g.x, g.y, g.scale < 1.05);
      },
      onPanResponderTerminate: () => {
        g.pinchDist = 0;
        g.onZoomChange?.(g.scale > 1);
      },
    })
  ).current;

  return (
    <View style={{ width, height, overflow: 'hidden' }} {...responder.panHandlers}>
      <Animated.View
        style={{
          width: width - insetX * 2,
          height: height - insetY * 2,
          marginHorizontal: insetX,
          marginVertical: insetY,
          transform: [{ translateX: tx }, { translateY: ty }, { scale }],
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}
