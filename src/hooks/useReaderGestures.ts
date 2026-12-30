import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const DOUBLE_TAP_MS = 280;
const DRAG_SLOP = 6;
const HIDE_SCROLL = 30; // px de scroll que cuentan como "está leyendo"
const SWIPE_MIN = 50;

export interface GestureHandlers {
  // x, y: posición en la ventana. true si el toque ya hizo algo y no hay que esperar un segundo toque.
  onTap: (x: number, y: number) => boolean;
  onCenterTap: () => void;
  onDoubleTap: (x: number, y: number) => void;
  onSwipe: (direction: 'left' | 'right') => void;
  onReadingScroll: () => void;
  // Escala respecto del momento en que empezó el gesto, alrededor de (x, y).
  onPinchStart: (x: number, y: number) => void;
  onPinch: (scale: number, x: number, y: number) => void;
  onPinchEnd: () => void;
  // Pellizco de trackpad o Ctrl + rueda: factor sobre el zoom actual.
  onWheelZoom: (factor: number, x: number, y: number) => void;
}

// Toques, pellizco, arrastre con mouse y rueda sobre el contenedor que scrollea.
// Son listeners nativos porque los de React no permiten preventDefault en touchmove y wheel.
export const useReaderGestures = (ref: RefObject<HTMLElement>, handlers: GestureHandlers) => {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let tapTimer = 0;
    let dragged = false;
    let mouse: { x: number; y: number; left: number; top: number } | null = null;
    let pinch: number | null = null;
    let swipe: { x: number; y: number; left: number } | null = null;
    let wheeled = 0;

    const onClick = (e: MouseEvent) => {
      if (dragged) return;
      if (tapTimer) {
        clearTimeout(tapTimer);
        tapTimer = 0;
        latest.current.onDoubleTap(e.clientX, e.clientY);
      } else if (!latest.current.onTap(e.clientX, e.clientY)) {
        tapTimer = window.setTimeout(() => {
          tapTimer = 0;
          latest.current.onCenterTap();
        }, DOUBLE_TAP_MS);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      dragged = false;
      const onScrollbar = e.offsetX > el.clientWidth && e.target === el;
      if (e.pointerType === 'mouse' && e.button === 0 && !onScrollbar) {
        mouse = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!(e.buttons & 1)) mouse = null; // se soltó fuera de la ventana
      if (!mouse) return;
      const dx = e.clientX - mouse.x;
      const dy = e.clientY - mouse.y;
      if (!dragged && Math.hypot(dx, dy) < DRAG_SLOP) return;
      dragged = true;
      el.scrollTo(mouse.left - dx, mouse.top - dy);
    };
    const onPointerUp = () => {
      mouse = null;
    };

    const center = (t: TouchList) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2] as const;
    const distance = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onTouchStart = (e: TouchEvent) => {
      const [touch] = e.touches;
      swipe = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY, left: el.scrollLeft } : null;
      if (e.touches.length === 2) {
        pinch = distance(e.touches);
        latest.current.onPinchStart(...center(e.touches));
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (pinch !== null && e.touches.length === 2) {
        e.preventDefault();
        latest.current.onPinch(distance(e.touches) / pinch, ...center(e.touches));
      } else if (swipe && Math.abs(e.touches[0].clientY - swipe.y) > HIDE_SCROLL) {
        latest.current.onReadingScroll();
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (pinch !== null && e.touches.length < 2) {
        pinch = null;
        latest.current.onPinchEnd();
      }
      if (e.type === 'touchend' && swipe && e.touches.length === 0) {
        const dx = e.changedTouches[0].clientX - swipe.x;
        const dy = e.changedTouches[0].clientY - swipe.y;
        // Con zoom, arrastrar a los lados mueve la página en vez de pasarla
        if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > 2 * Math.abs(dy) && el.scrollLeft === swipe.left) {
          latest.current.onSwipe(dx < 0 ? 'left' : 'right');
        }
      }
      swipe = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
        latest.current.onWheelZoom(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
        return;
      }
      wheeled += Math.abs(e.deltaY);
      if (wheeled > HIDE_SCROLL) {
        wheeled = 0;
        latest.current.onReadingScroll();
      }
    };

    el.addEventListener('click', onClick);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      clearTimeout(tapTimer);
      el.removeEventListener('click', onClick);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, [ref]);
};
