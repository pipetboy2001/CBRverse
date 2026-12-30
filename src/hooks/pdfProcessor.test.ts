import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'mock-worker-url' }));

const getDocument = vi.fn();
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: (...args: unknown[]) => getDocument(...args),
}));

const { openPdf } = await import('./pdfProcessor');

const fakePdf = (width: number, height: number) => ({
  numPages: 3,
  getPage: () =>
    Promise.resolve({
      getViewport: ({ scale }: { scale: number }) => ({ width: width * scale, height: height * scale }),
      render: () => ({ promise: Promise.resolve() }),
      cleanup: () => {},
    }),
});

let canvases: HTMLCanvasElement[];

beforeEach(() => {
  canvases = [];
  getDocument.mockReset();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, cb, type) {
    canvases.push(this);
    cb(new Blob(['page'], { type }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('openPdf', () => {
  it('no dibuja nada hasta que se pide una página, y la dibuja a 1600 px de ancho', async () => {
    getDocument.mockReturnValue({ promise: Promise.resolve(fakePdf(400, 600)) });
    const source = await openPdf(new File(['x'], 'comic.pdf'));

    expect(source.count).toBe(3);
    expect(canvases).toHaveLength(0);

    expect((await source.load(1)).type).toBe('image/jpeg');
    expect([canvases[0].width, canvases[0].height]).toEqual([1600, 2400]);
  });

  it('limita el alto de una página muy larga', async () => {
    getDocument.mockReturnValue({ promise: Promise.resolve(fakePdf(100, 2000)) });
    const source = await openPdf(new File(['x'], 'tira.pdf'));
    await source.load(0);

    expect(canvases[0].height).toBe(6400);
  });

  it('propaga el error si el canvas no puede crear un contexto 2D', async () => {
    getDocument.mockReturnValue({ promise: Promise.resolve(fakePdf(10, 10)) });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const source = await openPdf(new File(['x'], 'comic.pdf'));

    await expect(source.load(0)).rejects.toThrow('No se pudo crear el contexto del canvas');
  });
});
