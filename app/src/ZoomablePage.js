import { useEffect, useRef } from 'react';
import { Animated, PanResponder, Platform, View } from 'react-native';
import { focalOffset, panScroll } from './readerMath';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;
const FOCUS_MS = 300;
const SWIPE_MIN = 40; // px
const FLING_MIN_SPEED = 0.1; // px/ms
const FLING_MAX_PAUSE = 50; // ms: si el dedo se detuvo antes de soltar, no hay inercia

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const distance = ([a, b]) => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
const middle = ([a, b]) => ({ x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2 });

// Pinch / double-tap zoom with drag-to-pan, built on PanResponder so it runs in Expo Go without extra deps.
// Zooms around the touched point (the middle of both fingers when pinching).
// insetX/insetY: margin kept free on both sides, so the content stays centered.
// children: lo que se escala - una sola página en modo libro, o toda la lista en modo cascada
// (así el pellizco agranda todas las páginas visibles juntas en vez de una sola).
// scroll: { get, max, to } de la lista vertical que hay dentro de children (modo cascada). El scroll nativo
// se queda con el gesto entero y no deja mover en diagonal, así que con zoom el arrastre se maneja acá en
// los dos ejes, inercia incluida, y la lista se mueve con scroll.to. Quien la usa debe apagar el scroll
// nativo mientras onZoomChange informe zoom.
// focus: { scale, x, y } a donde llevar la vista (modo Viñetas). Mientras no se haga zoom a mano, arrastrar a los
// lados no mueve la página sino que llama a onSwipe(1 | -1), y un toque responde sin esperar un segundo toque.
export default function ZoomablePage({
  children,
  width,
  height,
  insetX = 0,
  insetY = 0,
  onTap,
  onZoomChange,
  scroll,
  focus,
  onSwipe,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const fling = useRef(new Animated.Value(0)).current;
  const g = useRef({ scale: 1, x: 0, y: 0, start: null, pinchDist: 0, pinchMid: null, moved: false, lastTap: 0, tapTimer: null }).current;
  // The responder below is created once; read live props through the ref.
  Object.assign(g, { width, height, onTap, onZoomChange, scroll, focus, onSwipe });

  const bound = (x, y, s) => {
    // Una viñeta del borde se centra dejando ver fuera de la página; al moverla a mano no tiene que saltar.
    const slack = g.focus && s > 1 ? s : s - 1;
    return {
      x: clamp(x, (-slack * g.width) / 2, (slack * g.width) / 2),
      y: clamp(y, (-slack * g.height) / 2, (slack * g.height) / 2),
    };
  };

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
    moveTo(s, b.x, b.y, animate ? 180 : 0);
    g.onZoomChange?.(s > 1 || g.pinchDist > 0);
  };

  const moveTo = (s, x, y, duration) => {
    Object.assign(g, { scale: s, x, y });
    if (duration) {
      Animated.parallel([
        Animated.timing(scale, { toValue: s, duration, useNativeDriver: true }),
        Animated.timing(tx, { toValue: x, duration, useNativeDriver: true }),
        Animated.timing(ty, { toValue: y, duration, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(s);
      tx.setValue(x);
      ty.setValue(y);
    }
  };

  useEffect(() => {
    if (!focus) return;
    g.manual = false;
    moveTo(focus.scale, focus.x, focus.y, g.focused ? FOCUS_MS : 0); // la primera vez aparece ya en su lugar
    g.focused = true;
  }, [focus?.scale, focus?.x, focus?.y]);

  const startPan = (scrollFrom = g.scroll?.get()) => {
    g.start = { scale: g.scale, x: g.x, y: g.y, scroll: scrollFrom };
    g.scrolledTo = g.start.scroll;
  };

  // dx/dy: distancia desde el último startPan.
  const panBy = (dx, dy) => {
    if (!g.scroll) return apply(g.scale, g.start.x + dx, g.start.y + dy, false);
    const next = panScroll(dy, g.start, g.scroll.max());
    if (next.scroll !== g.scrolledTo) {
      g.scrolledTo = next.scroll;
      g.scroll.to(next.scroll);
    }
    apply(g.scale, g.start.x + dx, next.y, false);
  };

  // Los dos ejes frenan juntos: un solo valor decae y se multiplica por la velocidad de cada uno.
  const startFling = (vx, vy) => {
    startPan(g.scrolledTo); // la posición que informa la lista puede venir un cuadro atrasada
    g.flinging = true;
    fling.setValue(0);
    fling.addListener(({ value }) => {
      const { x, y, scrolledTo } = g;
      panBy(vx * value, vy * value);
      const moved = Math.abs(g.x - x) + Math.abs(g.y - y) + Math.abs(g.scrolledTo - scrolledTo) * g.scale;
      // En el borde ya no se ve moverse nada: si siguiera, se tragaría el próximo toque (ver stopFling).
      if (value > 1 && moved < 0.3) fling.stopAnimation();
    });
    Animated.decay(fling, { velocity: 1, deceleration: 0.998, useNativeDriver: false }).start(() => {
      g.flinging = false;
      fling.removeAllListeners();
    });
  };

  // Devuelve si había inercia: el toque que la frena no cuenta como toque para avanzar.
  const stopFling = () => {
    const was = !!g.flinging;
    if (was) fling.stopAnimation();
    return was;
  };

  useEffect(() => () => fling.stopAnimation(), []);

  // x/y: posición del toque relativa a este contenedor (pageX/pageY, no
  // locationX/locationY: en Android ese queda relativo a la vista nativa más
  // profunda tocada -p.ej. una imagen más alta que la pantalla- y no a este
  // contenedor, asi que da casi siempre un valor chico sin importar donde se
  // toque. ZoomablePage asume que ocupa toda la pantalla (cascada) o que es la
  // única página visible en su eje (libro con paging), asi que pageX/pageY ya
  // equivale a la posición dentro de este contenedor.
  const handleTap = (x, y) => {
    if (g.focus) return g.onTap?.(x, y);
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
  const watchTaps = Platform.OS === 'android' && !!scroll;
  const tapWatcher = {
    onTouchStart: ({ nativeEvent: { touches, pageX, pageY } }) => {
      const stopped = stopFling();
      g.tapStart = touches.length === 1 && !stopped ? { x: pageX, y: pageY } : null;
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

  const wantsCapture = (e) => e.nativeEvent.touches.length === 2 || g.scale > 1;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !watchTaps,
      onMoveShouldSetPanResponderCapture: wantsCapture,
      // At 1x let the list scroll/page natively; once zoomed, keep the gesture for panning.
      onShouldBlockNativeResponder: wantsCapture,
      onPanResponderTerminationRequest: () => g.scale === 1 && !g.pinchDist,
      onPanResponderGrant: () => {
        g.moved = stopFling();
        startPan();
        g.pinchDist = 0;
      },
      onPanResponderMove: (e, { dx, dy }) => {
        const { touches, timestamp } = e.nativeEvent;
        g.lastMove = timestamp;
        if (touches.length === 2) {
          const d = distance(touches);
          if (!g.pinchDist) {
            g.manual = true;
            g.pinchDist = d;
            g.pinchMid = middle(touches);
            startPan();
            g.onZoomChange?.(true); // stop the list from scrolling under the pinch
          }
          g.moved = true;
          zoomAt(clamp((g.start.scale * d) / g.pinchDist, 1, MAX_SCALE), g.pinchMid, middle(touches), g.start, false);
        } else if (!g.pinchDist && g.scale > 1 && (!g.focus || g.manual)) {
          if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
          panBy(dx, dy);
        } else if (Math.abs(dx) + Math.abs(dy) > 8) {
          g.moved = true;
        }
      },
      onPanResponderRelease: (e, { dx, dy, vx, vy }) => {
        const pinched = g.pinchDist > 0;
        g.pinchDist = 0;
        if (!g.moved && !watchTaps) {
          handleTap(e.nativeEvent.pageX, e.nativeEvent.pageY);
          return;
        }
        if (g.focus && !g.manual) {
          if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) g.onSwipe?.(dx < 0 ? 1 : -1);
          return;
        }
        apply(g.scale < 1.05 ? 1 : g.scale, g.x, g.y, g.scale < 1.05);
        const released = e.nativeEvent.timestamp - g.lastMove < FLING_MAX_PAUSE;
        if (g.scroll && g.scale > 1 && g.moved && !pinched && released && Math.hypot(vx, vy) > FLING_MIN_SPEED) {
          startFling(vx, vy);
        }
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
