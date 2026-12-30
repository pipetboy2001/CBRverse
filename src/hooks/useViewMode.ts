import { useState, useEffect } from 'react';
import type { PageFit, ReadingDirection, Rotation } from '../types';
import { clamp } from './readerMath';

export const ZOOM_MIN = 50;
export const ZOOM_MAX = 400;
export const ZOOM_DEFAULT = 100;

const CASCADE_KEY = 'cbrverse:cascade';
const DIRECTION_KEY = 'cbrverse:direction';
const FIT_KEY = 'cbrverse:pageFit';

const load = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // localStorage puede no estar disponible (ej. navegación privada); no es crítico
  }
};

export const useViewMode = () => {
  const [cascadeMode, setCascadeMode] = useState<boolean>(() => load(CASCADE_KEY) === 'true');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(ZOOM_DEFAULT);
  const [readingDirection, setReadingDirection] = useState<ReadingDirection>(() =>
    load(DIRECTION_KEY) === 'manga' ? 'manga' : 'comic'
  );
  const [pageFit, setPageFit] = useState<PageFit>(() => (load(FIT_KEY) === 'screen' ? 'screen' : 'width'));
  const [rotation, setRotation] = useState<Rotation>(0);

  useEffect(() => save(CASCADE_KEY, String(cascadeMode)), [cascadeMode]);
  useEffect(() => save(DIRECTION_KEY, readingDirection), [readingDirection]);
  useEffect(() => save(FIT_KEY, pageFit), [pageFit]);

  // Detectar cambios en el modo pantalla completa
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleCascadeMode = () => {
    setCascadeMode((prev) => !prev);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      // Entrar en pantalla completa
      document.documentElement.requestFullscreen().catch(err => {
        console.error('Error al intentar entrar en pantalla completa:', err);
      });
    } else {
      // Salir de pantalla completa
      document.exitFullscreen().catch(err => {
        console.error('Error al intentar salir de pantalla completa:', err);
      });
    }
  };

  const setZoom = (zoom: number) => {
    setZoomLevel(clamp(zoom, ZOOM_MIN, ZOOM_MAX));
  };

  const toggleReadingDirection = () => {
    setReadingDirection((prev) => (prev === 'comic' ? 'manga' : 'comic'));
  };

  const togglePageFit = () => {
    setPageFit((prev) => (prev === 'width' ? 'screen' : 'width'));
  };

  const rotateClockwise = () => {
    setRotation((prev) => ((prev + 90) % 360) as Rotation);
  };

  return {
    cascadeMode,
    isFullscreen,
    zoomLevel,
    readingDirection,
    pageFit,
    rotation,
    toggleCascadeMode,
    toggleFullscreen,
    setZoom,
    toggleReadingDirection,
    togglePageFit,
    rotateClockwise
  };
};
