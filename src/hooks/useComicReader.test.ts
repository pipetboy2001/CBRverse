import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor, cleanup } from '@testing-library/react';
import { useComicReader } from './useComicReader';

// jsdom no carga imágenes: esta avisa que cargó, salvo que el blob diga "rota".
const blobs = new Map<string, Blob>();

beforeEach(() => {
  localStorage.clear();
  blobs.clear();
  vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
    const url = `blob:test-${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 100;
      naturalHeight = 150;
      onload = () => {};
      onerror = () => {};
      set src(url: string) {
        blobs.get(url)!.text().then((text) => (text.includes('rota') ? this.onerror() : this.onload()));
      }
    }
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete window.archiveOpenFile;
});

const open = (names: string[], file = new File(['x'], 'mi-comic.cbz'), delays?: Record<string, number>) => {
  window.archiveOpenFile = (_file, _password, cb) => cb(fakeArchive(names, delays), null);
  const hook = renderHook(() => useComicReader());
  act(() => hook.result.current.handleFile(file));
  return hook;
};
const allReady = (pages: { url: string | null; failed: boolean }[]) =>
  pages.length > 0 && pages.every((p) => p.url || p.failed);

const fakeArchive = (names: string[], delays?: Record<string, number>) => ({
  archive_type: 'zip',
  entries: names.map((name) => ({
    name,
    is_file: true,
    readData: (cb: (data: ArrayBuffer | null, err: unknown) => void) => {
      // Delay configurable por entrada: simula que la descompresión no
      // siempre termina en el orden en que se pidió (ver issue #28).
      setTimeout(() => cb(new TextEncoder().encode(name).buffer, null), delays?.[name] ?? 0);
    },
  })),
});


describe('useComicReader.handleFile', () => {
  it('carga todas las páginas de un cómic, en orden, y quita la extensión del nombre', async () => {
    const { result } = open(['03.png', '01.png', '02.png']);
    await waitFor(() => expect(allReady(result.current.pages)).toBe(true));

    const names = await Promise.all(result.current.pages.map((p) => blobs.get(p.url!)!.text()));
    expect(names).toEqual(['01.png', '02.png', '03.png']);
    expect(result.current.pages[0].ratio).toBe(1.5);
    expect(result.current.comicName).toBe('mi-comic');
    expect(result.current.showButtons).toBe(true);
  });

  it('deja leer apenas está la primera página, sin esperar al resto', async () => {
    const { result } = open(['01.png', '02.png'], undefined, { '02.png': 200 });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.pages.map((p) => p.url !== null)).toEqual([true, false]);
    await waitFor(() => expect(allReady(result.current.pages)).toBe(true));
  });

  it('retoma en la página guardada y es la primera que prepara', async () => {
    const file = new File(['x'], 'mi-comic.cbz');
    localStorage.setItem(`cbrverse:lastPage:${file.name}:${file.size}`, '2');
    const { result } = open(['01.png', '02.png', '03.png'], file, { '01.png': 100, '02.png': 100 });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.currentPanel).toBe(2);
    expect(result.current.pages.map((p) => p.url !== null)).toEqual([false, false, true]);
  });

  it('una página dañada se marca y no frena a las demás', async () => {
    const { result } = open(['01.png', '02-rota.png', '03.png']);
    await waitFor(() => expect(allReady(result.current.pages)).toBe(true));

    expect(result.current.pages.map((p) => p.failed)).toEqual([false, true, false]);
  });

  it('avisa si el archivo no tiene imágenes', async () => {
    const { result } = open(['ComicInfo.xml', '__MACOSX/._01.png']);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.pages).toHaveLength(0);
    expect(result.current.errorMessage).toMatch(/no contiene imágenes/);
  });

  it('pide la contraseña aunque recién se note al leer una página', async () => {
    window.archiveOpenFile = (_file, _password, cb) =>
      cb(
        {
          archive_type: 'rar',
          entries: [{ name: '1.png', is_file: true, readData: (done) => done(null, new Error('Missing password')) }]
        },
        null
      );
    const { result } = renderHook(() => useComicReader());
    act(() => result.current.handleFile(new File(['x'], 'cifrado.cbr')));

    await waitFor(() => expect(result.current.passwordRequired).toBe(true));
    expect(result.current.isLoading).toBe(false);
  });

  it('al cerrar libera las imágenes', async () => {
    const { result } = open(['01.png', '02.png']);
    await waitFor(() => expect(allReady(result.current.pages)).toBe(true));
    act(() => result.current.closeComic());

    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(result.current.pages).toHaveLength(0);
  });

  it('rechaza un archivo que supera el límite de tamaño sin intentar abrirlo (issue #41)', () => {
    const archiveOpenFile = vi.fn();
    window.archiveOpenFile = archiveOpenFile;

    const hugeFile = new File(['x'], 'enorme.cbz');
    Object.defineProperty(hugeFile, 'size', { value: 600 * 1024 * 1024 });

    const { result } = renderHook(() => useComicReader());

    act(() => {
      result.current.handleFile(hugeFile);
    });

    expect(archiveOpenFile).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
  });

  it('no se queda cargando para siempre si el lector de archivos no llegó a cargar (issue #31)', async () => {
    delete window.archiveOpenFile;

    const { result } = renderHook(() => useComicReader());

    act(() => {
      result.current.handleFile(new File(['x'], 'mi-comic.cbz'));
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.pages).toHaveLength(0);
    expect(result.current.showButtons).toBe(false);
  });

  it('muestra un error y no se queda cargando si el archivo no es un cómic válido', async () => {
    window.archiveOpenFile = (_file, _password, cb) => {
      cb(null, new Error('The archive type is unknown'));
    };

    const { result } = renderHook(() => useComicReader());

    act(() => {
      result.current.handleFile(new File(['x'], 'no-es-un-comic.txt'));
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.pages).toHaveLength(0);
    expect(result.current.showButtons).toBe(false);
  });
});
