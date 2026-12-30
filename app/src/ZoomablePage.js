import { useRef } from 'react';
import { Animated, PanResponder, Platform, View } from 'react-native';
import { focalOffset } from './readerMath';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const distance = ([a, b]) => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
const middle = ([a, b]) => ({ x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2 });

// Pinch / double-tap zoom with drag-to-pan, built on PanResponder so it runs in Expo Go without extra deps.
// Zooms around the touched point (the middle of both fingers when pinching).
// insetX/insetY: margin kept free on both sides, so the content stays centered.
// children: lo que se escala - una sola página en modo libro, o toda la lista en modo cascada
// (así el pellizco agranda todas las páginas visibles juntas en vez de una sola).
// scrollAxis: eje que ya scrollea nativamente dentro de children (ej. 'vertical' para la
// FlatList de modo cascada). Con zoom, el arrastre en ese eje se deja pasar al scroll nativo
// en vez de usarlo como paneo, para no quedar atrapado sin poder bajar; el otro eje sigue
// paneando. Sin scrollAxis (modo libro, una sola página) se captura el arrastre completo, como antes.
export default function ZoomablePage({ children, width, height, insetX = 0, insetY = 0, onTap, onZoomChange, scrollAxis }) {
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const g = useRef({ scale: 1, x: 0, y: 0, start: null, pinchDist: 0, pinchMid: null, moved: false, lastTap: 0, tapTimer: null }).current;
  // The responder below is created once; read live props through the ref.
  Object.assign(g, { width, height, onTap, onZoomChange, scrollAxis });

  const bound = (x, y, s) => ({
    x: clamp(x, -((s - 1) * g.width) / 2, ((s - 1) * g.width) / 2),
    y: clamp(y, -((s - 1) * g.height) / 2, ((s - 1) * g.height) / 2),
  });

  // Escala a `s` llevando el punto que estaba en `from` a `to` (posiciones de pantalla).
  const zoomAt = (s, from, to, base, animate) =>
    apply(
      s,
      focalOffset(from.x - g.width / 2, to.x - g.width / 2, base.x, base.scale, s),
      focalOffset(from.y - g.height / 2, to.y - g.height / 2, base.y, base.scale, s),
      animate
    );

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

  // x/y: posición del toque relativa a este contenedor (pageX/pageY, no
  // locationX/locationY: en Android ese queda relativo a la vista nativa más
  // profunda tocada -p.ej. una imagen más alta que la pantalla- y no a este
  // contenedor, asi que da casi siempre un valor chico sin importar donde se
  // toque. ZoomablePage asume que ocupa toda la pantalla (cascada) o que es la
  // única página visible en su eje (libro con paging), asi que pageX/pageY ya
  // equivale a la posición dentro de este contenedor.
  const handleTap = (x, y) => {
    const now = Date.now();
    if (now - g.lastTap < DOUBLE_TAP_MS) {
      clearTimeout(g.tapTimer);
      g.lastTap = 0;
      zoomAt(g.scale > 1 ? 1 : DOUBLE_TAP_SCALE, { x, y }, { x, y }, { scale: g.scale, x: g.x, y: g.y }, true);
    } else {
      g.lastTap = now;
      g.tapTimer = setTimeout(() => g.onTap?.(x, y), DOUBLE_TAP_MS);
    }
  };

  // En Android, si esta vista pide el gesto al apoyar el dedo, la lista que tiene adentro lo pierde y no
  // scrollea. Ahí los toques se detectan mirando los eventos, sin pedirlo (el arrastre lateral y el
  // pellizco lo siguen capturando después). Si la lista empieza a scrollear, onTouchEnd no llega.
  const watchTaps = Platform.OS === 'android' && !!scrollAxis;
  const tapWatcher = {
    onTouchStart: ({ nativeEvent: { touches, pageX, pageY } }) => {
      g.tapStart = touches.length === 1 ? { x: pageX, y: pageY } : null;
    },
    onTouchEnd: ({ nativeEvent: { pageX, pageY } }) => {
      const start = g.tapStart;
      g.tapStart = null;
      if (start && Math.abs(pageX - start.x) + Math.abs(pageY - start.y) <= 8) handleTap(pageX, pageY);
    },
    onTouchCancel: () => {
      g.tapStart = null;
    },
  };

  // Con zoom, solo se captura el arrastre si no coincide con el eje de scroll nativo
  // (o si no hay eje de scroll que respetar); el pellizco con 2 dedos siempre se captura.
  const wantsCapture = (e, { dx, dy }) => {
    if (e.nativeEvent.touches.length === 2) return true;
    if (g.scale <= 1) return false;
    if (!g.scrollAxis) return true;
    return g.scrollAxis === 'vertical' ? Math.abs(dx) > Math.abs(dy) : Math.abs(dy) > Math.abs(dx);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !watchTaps,
      onMoveShouldSetPanResponderCapture: wantsCapture,
      // At 1x let the list scroll/page natively; once zoomed, keep the gesture for panning
      // unless it matches the native scroll axis (see wantsCapture).
      onShouldBlockNativeResponder: wantsCapture,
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
            g.pinchMid = middle(touches);
            g.start = { scale: g.scale, x: g.x, y: g.y };
            g.onZoomChange?.(true); // stop the list from scrolling under the pinch
          }
          g.moved = true;
          zoomAt(clamp((g.start.scale * d) / g.pinchDist, 1, MAX_SCALE), g.pinchMid, middle(touches), g.start, false);
        } else if (!g.pinchDist && g.scale > 1) {
          if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
          // El eje que scrollea nativamente no se panea también acá: se movería dos veces.
          const panX = g.scrollAxis === 'horizontal' ? 0 : dx;
          const panY = g.scrollAxis === 'vertical' ? 0 : dy;
          apply(g.scale, g.start.x + panX, g.start.y + panY, false);
        } else if (Math.abs(dx) + Math.abs(dy) > 8) {
          g.moved = true;
        }
      },
      onPanResponderRelease: (e) => {
        g.pinchDist = 0;
        if (!g.moved && !watchTaps) handleTap(e.nativeEvent.pageX, e.nativeEvent.pageY);
        else apply(g.scale < 1.05 ? 1 : g.scale, g.x, g.y, g.scale < 1.05);
      },
      onPanResponderTerminate: () => {
        g.pinchDist = 0;
        g.onZoomChange?.(g.scale > 1);
      },
    })
  ).current;

  return (
    <View style={{ width, height, overflow: 'hidden' }} {...responder.panHandlers} {...(watchTaps && tapWatcher)}>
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
