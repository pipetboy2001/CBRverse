// Types for CBRverse application

// Una página del cómic abierto. Sin url todavía se está preparando, salvo que haya fallado.
export interface ComicPage {
  url: string | null;
  ratio: number | null; // alto/ancho
  failed: boolean;
}

export type ReadingDirection = 'comic' | 'manga';

// En modo página: al ancho (hay que bajar para terminarla) o completa en la pantalla.
export type PageFit = 'width' | 'screen';

export type Rotation = 0 | 90 | 180 | 270;

// Config types
export interface ConfigOption {
  id: string;
  icon: string;
  title: string;
  description: string;
  status: string;
  action: () => void;
  disabled?: boolean;
}

// Entrada de un archivo CBR/CBZ, tal como la expone public/lib/uncompress.js
export interface ArchiveEntry {
  name: string;
  is_file: boolean;
  readData: (cb: (data: ArrayBuffer | null, err: unknown) => void) => void;
}

export interface Archive {
  archive_type: string;
  entries: ArchiveEntry[];
}

// Window extensions for external libraries
declare global {
  interface Window {
    loadArchiveFormats?: (formats: string[], callback: () => void) => void;
    archiveOpenFile?: (file: File, password: string | null, callback: (archive: Archive | null, err: unknown) => void) => void;
    JSZip?: unknown;
  }
}
