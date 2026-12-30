import { describe, it, expect } from 'vitest';
import { archiveSource, nextToLoad } from './pageSource';
import { pageWidth, pageAt, tapAction } from './readerMath';

const archive = (names: string[]) => ({
  archive_type: 'zip',
  entries: names.map((name) => ({
    name,
    is_file: !name.endsWith('/'),
    readData: (cb: (data: ArrayBuffer | null, err: unknown) => void) =>
      cb(new TextEncoder().encode(name).buffer as ArrayBuffer, null),
  })),
});

describe('archiveSource', () => {
  it('ordena por número y deja afuera lo que no es una página', async () => {
    const source = archiveSource(
      archive(['Comic 10.jpg', 'Comic 2.jpg', 'ComicInfo.xml', '__MACOSX/._Comic 2.jpg', '.oculta.png', 'extras/', 'Comic 1.JPG'])
    );
    const names = [];
    for (let i = 0; i < source.count; i++) names.push(await (await source.load(i)).text());
    expect(names).toEqual(['Comic 1.JPG', 'Comic 2.jpg', 'Comic 10.jpg']);
  });
});

describe('nextToLoad', () => {
  it('prepara primero lo que se está por leer, después unas de atrás y al final el resto', () => {
    const done = new Array(20).fill(false);
    const order = [];
    for (let i = nextToLoad(done, 10); i !== null; i = nextToLoad(done, 10)) {
      order.push(i);
      done[i] = true;
    }
    expect(order).toEqual([10, 11, 12, 13, 14, 15, 16, 9, 8, 7, 17, 18, 19, 6, 5, 4, 3, 2, 1, 0]);
  });
});

describe('readerMath', () => {
  it('ajuste de la página: completa en la pantalla o al ancho', () => {
    expect(pageWidth('screen', 1.5, 1200, 900)).toBe(600);
    expect(pageWidth('screen', 0.5, 1200, 900)).toBe(1200);
    expect(pageWidth('width', 1.5, 390, 800)).toBe(390);
    expect(pageWidth('width', 1.5, 1920, 900)).toBe(1000);
  });

  it('encuentra la página que cruza una altura', () => {
    const bottoms = [100, 500, 600];
    const at = (y: number) => pageAt(3, (i) => bottoms[i], y);
    expect([at(0), at(99), at(100), at(550), at(9999)]).toEqual([0, 0, 1, 2, 2]);
  });

  it('zonas para tocar según el modo', () => {
    expect(tapAction(0.1, 0.5, false, false)).toBe('previous');
    expect(tapAction(0.1, 0.5, false, true)).toBe('next');
    expect(tapAction(0.5, 0.5, false, false)).toBe('center');
    expect(tapAction(0.1, 0.9, true, true)).toBe('next');
    expect(tapAction(0.1, 0.5, true, false)).toBe('center');
  });
});
