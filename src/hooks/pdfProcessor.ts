import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PageSource } from './pageSource';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PAGE_WIDTH = 1600; // el mismo ancho que usa la app: se lee bien también con zoom
const MAX_HEIGHT = 4 * PAGE_WIDTH;

// Cada página del PDF se dibuja recién cuando se pide.
export const openPdf = async (file: File): Promise<PageSource> => {
  const task = pdfjsLib.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;

  return {
    count: pdf.numPages,
    load: async (index) => {
      const page = await pdf.getPage(index + 1);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(PAGE_WIDTH / width, MAX_HEIGHT / height) });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo crear el contexto del canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: context, viewport, canvas }).promise;
      page.cleanup();

      return new Promise((resolve, reject) => {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error(`No se pudo generar la página ${index + 1}`))),
          'image/jpeg',
          0.9
        );
      });
    },
    close: () => void task.destroy(),
  };
};
