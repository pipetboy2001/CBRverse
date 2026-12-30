// Cálculos del visor, sin DOM. Es la versión web de app/src/readerMath.js.

import type { PageFit } from '../types';

// Alto/ancho que se supone hasta que se prepara la primera página y se conoce el real.
export const DEFAULT_RATIO = 1.5;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const MAX_WIDTH = 1000; // igual que .reader-cascade: más ancho cansa la vista en un monitor

// Ancho de una página en modo página, sin zoom. ratio: alto/ancho.
export const pageWidth = (fit: PageFit, ratio: number, viewWidth: number, viewHeight: number): number =>
  Math.min(viewWidth, fit === 'screen' ? viewHeight / ratio : MAX_WIDTH);

// Primera página cuyo borde inferior pasa de la línea `y`; bottoms viene ordenado.
export const pageAt = (count: number, bottomOf: (index: number) => number, y: number): number => {
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (bottomOf(middle) > y) high = middle;
    else low = middle + 1;
  }
  return low;
};

export type TapAction = 'previous' | 'next' | 'center';

const EDGE = 0.3; // fracción de cada lado que pasa de página

// x, y: posición del toque de 0 a 1. En cascada los bordes son arriba y abajo; en página, los costados.
export const tapAction = (x: number, y: number, cascade: boolean, manga: boolean): TapAction => {
  const position = cascade ? y : manga ? 1 - x : x;
  if (position < EDGE) return 'previous';
  if (position > 1 - EDGE) return 'next';
  return 'center';
};
