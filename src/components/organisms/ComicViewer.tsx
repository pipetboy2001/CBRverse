import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState
} from 'react';
import { flushSync } from 'react-dom';
import { PageView } from '../molecules';
import { DEFAULT_RATIO, clamp, pageAt, pageWidth, tapAction } from '../../hooks/readerMath';
import { useReaderGestures } from '../../hooks/useReaderGestures';
import { ZOOM_DEFAULT, ZOOM_MAX } from '../../hooks/useViewMode';
import type { ComicPage, PageFit, ReadingDirection, Rotation } from '../../types';

const TAP_SCROLL = 0.75; // fracción de pantalla que avanza un toque en cascada
const READING_LINE = 0.2; // la página actual es la que cruza esta altura de la pantalla
const DOUBLE_TAP_ZOOM = 250;
const HINT_MS = 2500;

// Lo que otros controles (teclado, barras) le piden al visor.
export interface ComicViewerHandle {
  goTo: (page: number) => void;
  // Avanza dentro de la página si queda algo por ver; si no, pasa a la siguiente.
  advance: (step: 1 | -1) => void;
  zoomBy: (step: number) => void;
}

interface ComicViewerProps {
  pages: ComicPage[];
  currentPanel: number;
  cascadeMode: boolean;
  zoomLevel: number;
  readingDirection: ReadingDirection;
  pageFit: PageFit;
  rotation: Rotation;
  onPageChange: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onToggleBars: () => void;
  onHideBars: () => void;
}

// Un punto de una página (fx, fy: de 0 a 1) y en qué lugar de la pantalla tiene que quedar (x, y).
// Es lo que mantiene quieta la lectura cuando cambia el zoom, el tamaño o el alto de otras páginas.
interface Anchor {
  page: number;
  fx: number;
  fy: number;
  x: number;
  y: number;
}

const smooth = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

export const ComicViewer = forwardRef<ComicViewerHandle, ComicViewerProps>(function ComicViewer(
  {
    pages,
    currentPanel,
    cascadeMode,
    zoomLevel,
    readingDirection,
    pageFit,
    rotation,
    onPageChange,
    onZoomChange,
    onToggleBars,
    onHideBars
  },
  ref
) {
  const scroller = useRef<HTMLDivElement>(null);
  const anchor = useRef<Anchor | null>(null);
  const zooming = useRef(false); // durante un pellizco el ancla es el punto entre los dedos
  const corrected = useRef(false); // el próximo evento de scroll es de restore, no de quien lee
  const zoomAtStart = useRef(ZOOM_DEFAULT);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [hint, setHint] = useState(true);
  const manga = readingDirection === 'manga';

  const pageBox = (index: number) =>
    scroller.current?.querySelector(`[data-page="${index}"]`)?.getBoundingClientRect();

  // Ancla en lo que hay ahora en (x, y), medido desde la esquina del visor.
  const anchorAt = (x: number, y: number) => {
    const el = scroller.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const page = cascadeMode
      ? pageAt(pages.length, (i) => (pageBox(i)?.bottom ?? 0) - top, y)
      : currentPanel;
    const box = pageBox(page);
    if (!box) return;
    anchor.current = {
      page,
      fx: clamp((x - box.left) / box.width, 0, 1),
      fy: clamp((y + top - box.top) / box.height, 0, 1),
      x,
      y
    };
  };

  // El comienzo de una página arriba de todo; en manga se empieza por la derecha.
  const anchorToStart = (page: number) => {
    const width = scroller.current?.clientWidth ?? 0;
    anchor.current = cascadeMode
      ? { page, fx: 0.5, fy: 0, x: width / 2, y: 0 }
      : { page, fx: manga ? 1 : 0, fy: 0, x: manga ? width : 0, y: 0 };
  };

  const restore = () => {
    const el = scroller.current;
    const at = anchor.current;
    const box = at && pageBox(at.page);
    if (!el || !at || !box) return;
    const view = el.getBoundingClientRect();
    const dx = box.left + at.fx * box.width - view.left - at.x;
    const dy = box.top + at.fy * box.height - view.top - at.y;
    // Asignar el scroll corta la inercia del dedo: solo si de verdad hay que corregir
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    corrected.current = true;
    el.scrollLeft += dx;
    el.scrollTop += dy;
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setView({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    el.tabIndex = 0; // para que las flechas y la barra espaciadora scrolleen sin tener que hacer clic
    el.focus({ preventScroll: true });
    return () => observer.disconnect();
  }, []);

  // Al cambiar de modo, de página (en modo página) o al abrir, se empieza por el comienzo de la página.
  const start = cascadeMode ? 'cascade' : `${currentPanel}`;
  useLayoutEffect(() => {
    anchorToStart(currentPanel);
    restore();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- en cascada, currentPanel sigue al scroll
  }, [start]);

  // Cualquier otro cambio de tamaño deja en su lugar lo que se estaba leyendo.
  useLayoutEffect(restore, [pages, zoomLevel, rotation, view, pageFit]);

  useEffect(() => {
    setHint(true);
    const timer = setTimeout(() => setHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, [cascadeMode, manga]);

  const goTo = (page: number) => {
    const target = clamp(page, 0, pages.length - 1);
    onPageChange(target);
    if (cascadeMode) {
      anchorToStart(target);
      restore();
    }
  };

  const turn = (step: 1 | -1) => {
    onHideBars();
    const el = scroller.current;
    if (cascadeMode) el?.scrollBy({ top: step * el.clientHeight * TAP_SCROLL, behavior: smooth() });
    else goTo(currentPanel + step);
  };

  const advance = (step: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const left = step > 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
    if (cascadeMode || left > 1) {
      onHideBars();
      el.scrollBy({ top: step * el.clientHeight * TAP_SCROLL, behavior: smooth() });
    } else {
      turn(step);
    }
  };

  const zoomAt = (zoom: number, x: number, y: number) => {
    anchorAt(x, y);
    // Se dibuja ya: el próximo evento de la rueda tiene que medir sobre el zoom nuevo
    flushSync(() => onZoomChange(zoom));
  };

  const toView = (x: number, y: number) => {
    const box = scroller.current!.getBoundingClientRect();
    return [x - box.left, y - box.top] as const;
  };

  useImperativeHandle(ref, () => ({
    goTo,
    advance,
    zoomBy: (step) => {
      const el = scroller.current;
      if (el) zoomAt(zoomLevel + step, el.clientWidth / 2, el.clientHeight / 2);
    }
  }));

  useReaderGestures(scroller, {
    onTap: (clientX, clientY) => {
      setHint(false);
      const [x, y] = toView(clientX, clientY);
      const action = tapAction(x / view.width, y / view.height, cascadeMode, manga);
      if (action === 'center') return false;
      turn(action === 'next' ? 1 : -1);
      return true;
    },
    onCenterTap: onToggleBars,
    onDoubleTap: (x, y) =>
      zoomAt(zoomLevel > ZOOM_DEFAULT ? ZOOM_DEFAULT : DOUBLE_TAP_ZOOM, ...toView(x, y)),
    onSwipe: (direction) => {
      if (!cascadeMode) turn((direction === 'left') === manga ? -1 : 1);
    },
    onReadingScroll: onHideBars,
    onPinchStart: (x, y) => {
      zooming.current = true;
      zoomAtStart.current = zoomLevel;
      anchorAt(...toView(x, y));
    },
    onPinch: (scale, clientX, clientY) => {
      if (!anchor.current) return;
      const [x, y] = toView(clientX, clientY);
      anchor.current = { ...anchor.current, x, y };
      const min = Math.min(ZOOM_DEFAULT, zoomAtStart.current); // achicar más es para los botones
      flushSync(() => onZoomChange(clamp(zoomAtStart.current * scale, min, ZOOM_MAX)));
      restore(); // los dedos también arrastran, aunque el zoom no haya cambiado
    },
    onPinchEnd: () => {
      zooming.current = false;
    },
    onWheelZoom: (factor, x, y) => zoomAt(zoomLevel * factor, ...toView(x, y))
  });

  const onScroll = () => {
    const el = scroller.current;
    if (!el || zooming.current) return;
    if (corrected.current) {
      corrected.current = false; // volver a medir acá acumularía el redondeo de cada corrección
      return;
    }
    anchorAt(el.clientWidth / 2, el.clientHeight * READING_LINE);
    if (!cascadeMode || !anchor.current) return;
    // La última página puede ser más baja que la pantalla y no llegar nunca a la línea
    const atEnd = el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop < 2;
    const page = atEnd ? pages.length - 1 : anchor.current.page;
    if (page !== currentPanel) onPageChange(page);
  };

  const zoom = zoomLevel / 100;
  const fallbackRatio = pages.find((p) => p.ratio !== null)?.ratio ?? DEFAULT_RATIO;
  const widthInPageMode = useCallback(
    (page: ComicPage) => {
      const ratio = page.ratio ?? fallbackRatio;
      return pageWidth(pageFit, rotation % 180 === 0 ? ratio : 1 / ratio, view.width, view.height) * zoom;
    },
    [fallbackRatio, pageFit, rotation, view, zoom]
  );

  return (
    <>
      <div
        ref={scroller}
        className={`reader-scroller ${cascadeMode ? '' : 'reader-scroller-page'}`}
        onScroll={onScroll}
      >
        {cascadeMode ? (
          <div className="reader-cascade" style={{ '--zoom': zoom } as React.CSSProperties}>
            {pages.map((page, i) => (
              <PageView key={i} page={page} index={i} rotation={rotation} fallbackRatio={fallbackRatio} lazy />
            ))}
          </div>
        ) : (
          // Las vecinas quedan montadas y ocultas para que pasar de página sea instantáneo
          pages.map((page, i) =>
            Math.abs(i - currentPanel) > 1 ? null : (
              <div
                key={i}
                className={i === currentPanel ? 'reader-current' : 'reader-neighbor'}
                style={{ width: widthInPageMode(page) }}
                aria-hidden={i !== currentPanel}
              >
                <PageView page={page} index={i} rotation={rotation} fallbackRatio={fallbackRatio} />
              </div>
            )
          )
        )}
      </div>

      {hint && (
        <div className={`reader-hint ${cascadeMode ? 'reader-hint-cascade' : ''}`} aria-hidden="true">
          <span>{manga && !cascadeMode ? 'Avanzar' : 'Retroceder'}</span>
          <span>{manga && !cascadeMode ? 'Retroceder' : 'Avanzar'}</span>
        </div>
      )}
    </>
  );
});
