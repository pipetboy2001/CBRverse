import { useState, useEffect, useRef } from 'react';
import type { ComicPage } from '../types';
import { archiveSource, nextToLoad, type PageSource } from './pageSource';

const loadScript = (src: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });

// Promesa compartida a nivel de módulo: window.loadArchiveFormats/jszip/libunrar
// son estado global de la librería vendored, así que la carga también tiene que
// coordinarse a nivel global. Sin esto, el doble montaje de React StrictMode en
// desarrollo dispara este efecto dos veces y la segunda vez nunca llega a
// llamar setupDragAndDrop (ver issue #26).
let archiveLibsReady: Promise<void> | null = null;

const ensureArchiveLibsLoaded = (): Promise<void> => {
  if (!archiveLibsReady) {
    archiveLibsReady = (async () => {
      if (!window.JSZip) {
        await loadScript('/lib/jszip.js');
      }
      if (!window.loadArchiveFormats) {
        await loadScript('/lib/uncompress.js');
      }
      if (window.loadArchiveFormats) {
        await new Promise<void>((resolve) => {
          window.loadArchiveFormats!(['rar', 'zip'], resolve);
        });
      }
    })();
  }
  return archiveLibsReady;
};

// Progreso de lectura por cómic, identificado por nombre+tamaño de archivo
// (no hay hash de contenido ni biblioteca persistente todavía).
const PROGRESS_STORAGE_PREFIX = 'cbrverse:lastPage:';

const getComicKey = (file: File) => `${file.name}:${file.size}`;

const getSavedPage = (key: string, totalPages: number): number => {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_PREFIX + key);
    const page = raw ? parseInt(raw, 10) : NaN;
    return Number.isInteger(page) && page >= 0 && page < totalPages ? page : 0;
  } catch {
    return 0;
  }
};

const openArchive = (file: File, password: string | null): Promise<PageSource> =>
  new Promise((resolve, reject) => {
    if (!window.archiveOpenFile) {
      reject(new Error('No se pudo cargar el lector de archivos comprimidos. Recargá la página e intentá de nuevo.'));
      return;
    }
    window.archiveOpenFile(file, password, (archive, err) => {
      if (archive) resolve(archiveSource(archive));
      else reject(err instanceof Error ? err : new Error(String(err)));
    });
  });

const openSource = async (file: File, password: string | null): Promise<PageSource> => {
  if (!/\.pdf$/i.test(file.name)) return openArchive(file, password);
  // pdfjs-dist es pesado (~1.3MB con su worker); se carga solo cuando
  // se abre un PDF, no en el bundle principal.
  const { openPdf } = await import('./pdfProcessor');
  return openPdf(file);
};

const measure = (url: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalHeight / image.naturalWidth);
    image.onerror = () => reject(new Error('La imagen está dañada'));
    image.src = url;
  });

// El cómic abierto. Vive en un ref: las páginas se preparan de fondo mientras se lee.
interface Session {
  source: PageSource;
  done: boolean[];
  current: number;
  urls: string[];
  closed: boolean;
}

const loadPage = async (session: Session, index: number): Promise<ComicPage> => {
  const url = URL.createObjectURL(await session.source.load(index));
  session.urls.push(url);
  return { url, ratio: await measure(url), failed: false };
};

const closeSession = (session: Session | null) => {
  if (!session) return;
  session.closed = true;
  session.urls.forEach((url) => URL.revokeObjectURL(url));
  session.source.close?.();
};

const isPasswordError = (err: unknown): boolean => err instanceof Error && /password/i.test(err.message);

export const useComicReader = () => {
  const [pages, setPages] = useState<ComicPage[]>([]);
  const [currentPanel, setCurrentPanel] = useState<number>(0);
  const [comicName, setComicName] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [showButtons, setShowButtons] = useState<boolean>(false);
  const [passwordRequired, setPasswordRequired] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingFileRef = useRef<File | null>(null);
  const comicKeyRef = useRef<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const attemptRef = useRef(0); // para descartar una apertura si mientras tanto se eligió otro archivo

  // Guarda la página actual para retomar en la misma donde se quedó
  useEffect(() => {
    if (!comicKeyRef.current || pages.length === 0) return;
    try {
      localStorage.setItem(PROGRESS_STORAGE_PREFIX + comicKeyRef.current, String(currentPanel));
    } catch {
      // localStorage puede no estar disponible (ej. navegación privada); no es crítico
    }
  }, [currentPanel, pages.length]);

  // Libera las imágenes y el archivo al desmontar
  useEffect(() => () => closeSession(sessionRef.current), []);

  // Antes insertaba el alert a mano en el DOM (#alertArea), pero esa pantalla
  // puede desmontarse/remontarse como parte del mismo cambio de estado que
  // dispara el error (ej. isLoading pasa a false y se vuelve a la pantalla de
  // bienvenida), asi que el nodo donde se insertaba podia ya no existir mas,
  // ni con un setTimeout(0) de por medio (la carrera con el commit de React
  // no es determinista). Ahora es estado de React: cada pantalla que lo
  // necesite lo renderiza ella misma via errorMessage/clearError.
  const doError = (message: string) => {
    setErrorMessage(message);
  };

  const clearError = () => {
    setErrorMessage(null);
  };

  // shortcut: tope arbitrario para evitar que el navegador se cuelgue
  // decodificando un archivo gigante en el hilo principal; subir si algún
  // formato legítimo lo necesita.
  const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024;

  const askPassword = (retry: boolean) => {
    closeSession(sessionRef.current);
    sessionRef.current = null;
    setPages([]);
    setShowButtons(false);
    setIsLoading(false);
    setPasswordRequired(true);
    setPasswordError(retry ? 'Contraseña incorrecta, probá de nuevo.' : null);
  };

  // Prepara el resto de las páginas de a una, siempre las más cercanas a la que se está leyendo.
  const loadRest = async (session: Session, password: string | null) => {
    for (;;) {
      const index = nextToLoad(session.done, session.current);
      if (index === null || session.closed) return;
      let page: ComicPage;
      try {
        page = await loadPage(session, index);
      } catch (err) {
        if (session.closed) return;
        if (isPasswordError(err)) return askPassword(password !== null);
        page = { url: null, ratio: null, failed: true };
      }
      if (session.closed) return;
      session.done[index] = true;
      setPages((prev) => prev.map((p, i) => (i === index ? page : p)));
    }
  };

  const open = async (file: File, password: string | null) => {
    const attempt = ++attemptRef.current;
    try {
      const source = await openSource(file, password);
      if (attempt !== attemptRef.current) return source.close?.();
      if (source.count === 0) {
        source.close?.();
        throw new Error('El archivo no contiene imágenes.');
      }

      const start = getSavedPage(getComicKey(file), source.count);
      const session: Session = {
        source,
        done: new Array(source.count).fill(false),
        current: start,
        urls: [],
        closed: false
      };
      sessionRef.current = session;

      // Alcanza con tener lista la página donde se retoma para empezar a leer
      let first: ComicPage;
      try {
        first = await loadPage(session, start);
      } catch (err) {
        if (isPasswordError(err)) throw err;
        first = { url: null, ratio: null, failed: true };
      }
      if (session.closed) return;
      session.done[start] = true;
      setPages(
        session.done.map((_, i) => (i === start ? first : { url: null, ratio: null, failed: false }))
      );
      setCurrentPanel(start);
      setIsLoading(false);
      setShowButtons(true);
      loadRest(session, password);
    } catch (err) {
      if (attempt !== attemptRef.current) return;
      if (isPasswordError(err)) return askPassword(password !== null);
      console.error(err);
      const message = err instanceof Error ? err.message : String(err);
      doError(
        /encrypted/i.test(message)
          ? 'Este archivo está protegido con un método de cifrado que todavía no soportamos (CBZ/ZIP cifrado). Probá con la contraseña solo si es un CBR/RAR.'
          : message
      );
      setIsLoading(false);
    }
  };

  const handleFile = (file: File, password: string | null = null) => {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      doError(`El archivo es demasiado grande (máximo ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB).`);
      return;
    }

    pendingFileRef.current = file;
    closeSession(sessionRef.current);
    sessionRef.current = null;

    // Extraer nombre del archivo sin extensión
    setComicName(file.name.replace(/\.(cbr|cbz|zip|rar|pdf)$/i, ''));
    comicKeyRef.current = getComicKey(file);

    setPages([]);
    setCurrentPanel(0);
    setShowButtons(false);
    setPasswordRequired(false);
    setPasswordError(null);
    setErrorMessage(null);
    setIsLoading(true);

    open(file, password);
  };

  // Initialize external scripts
  useEffect(() => {
    let cancelled = false;

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "move";
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;
      if (files.length > 1) {
        doError("You may only drop one file.");
        return;
      }

      handleFile(files[0]);
    };

    const setupDragAndDrop = () => {
      document.removeEventListener("dragover", handleDragOver);
      document.removeEventListener("drop", handleDrop);
      document.addEventListener("dragover", handleDragOver);
      document.addEventListener("drop", handleDrop);
    };

    ensureArchiveLibsLoaded()
      .then(() => {
        if (!cancelled) setupDragAndDrop();
      })
      .catch((error) => console.error('Error loading external scripts:', error));

    // Cleanup function to remove event listeners
    return () => {
      cancelled = true;
      document.removeEventListener("dragover", handleDragOver);
      document.removeEventListener("drop", handleDrop);
    };
  }, []);

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const closeComic = () => {
    pendingFileRef.current = null;
    attemptRef.current++;
    closeSession(sessionRef.current);
    sessionRef.current = null;
    setPages([]);
    setCurrentPanel(0);
    setShowButtons(false);
    setComicName("");
    setIsLoading(false);
    setPasswordRequired(false);
    setPasswordError(null);
    setErrorMessage(null);
  };

  const submitPassword = (password: string) => {
    if (!pendingFileRef.current) return;
    handleFile(pendingFileRef.current, password);
  };

  const cancelPassword = () => {
    pendingFileRef.current = null;
    setPasswordRequired(false);
    setPasswordError(null);
  };

  const goToPage = (page: number) => {
    if (page < 0 || page >= pages.length) return;
    if (sessionRef.current) sessionRef.current.current = page;
    setCurrentPanel(page);
  };

  return {
    // State
    pages,
    currentPanel,
    comicName,
    isLoading,
    showButtons,
    passwordRequired,
    passwordError,
    errorMessage,
    fileInputRef,

    // Actions
    handleFile,
    handleFilesChange,
    triggerFileInput,
    closeComic,
    goToPage,
    submitPassword,
    cancelPassword,
    clearError
  };
};
