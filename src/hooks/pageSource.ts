import type { Archive } from '../types';

// Un cómic abierto: sabe cuántas páginas tiene y entrega cada una por separado,
// para poder empezar a leer sin esperar a que se procese el archivo entero.
export interface PageSource {
  count: number;
  load: (index: number) => Promise<Blob>;
  close?: () => void;
}

const IMAGE = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

const isPage = (path: string): boolean => {
  const name = path.split(/[\\/]/).pop() ?? '';
  return IMAGE.test(name) && !name.startsWith('.') && !path.startsWith('__MACOSX/');
};

export const archiveSource = (archive: Archive): PageSource => {
  const pages = archive.entries
    .filter((e) => e.is_file && isPage(e.name))
    // numeric: "página 2" va antes que "página 10"
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  return {
    count: pages.length,
    load: (index) =>
      new Promise((resolve, reject) => {
        pages[index].readData((data, err) => {
          if (data) resolve(new Blob([data]));
          else reject(err instanceof Error ? err : new Error(String(err)));
        });
      }),
  };
};

const NEAR_AHEAD = 6;
const NEAR_BEHIND = 3;

// Qué página conviene preparar ahora: la actual, las que siguen, unas pocas de atrás
// (por si se retomó a la mitad) y después el resto. null si no queda ninguna.
export const nextToLoad = (done: boolean[], current: number): number | null => {
  const pending = (from: number, to: number, step: 1 | -1): number | null => {
    for (let i = from; step > 0 ? i <= to : i >= to; i += step) if (!done[i]) return i;
    return null;
  };
  const last = done.length - 1;
  return (
    pending(current, Math.min(current + NEAR_AHEAD, last), 1) ??
    pending(current - 1, Math.max(current - NEAR_BEHIND, 0), -1) ??
    pending(current, last, 1) ??
    pending(current - 1, 0, -1)
  );
};
