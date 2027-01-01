import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import ComicFormats from '../modules/comic-formats';
import { storage } from './AuthContext';

// Reading preferences shared by the reader and the settings tab (stored with AuthContext's storage).
export const READER_MODE_KEY = 'reader_mode';
export const READER_ORIENTATION_KEY = 'reader_orientation';
export const MANGA_SIDE_KEY = 'reader_manga_side';

export const READER_MODES = {
  vertical: { label: 'Cascada', icon: 'reorder-four', hint: 'Desliza hacia abajo para leer de corrido.' },
  paged: { label: 'Libro', icon: 'book', hint: 'Desliza a los lados para pasar de página.' },
  // Las viñetas las encuentra el módulo nativo.
  ...(ComicFormats && {
    guided: { label: 'Viñetas', icon: 'scan', hint: 'Toca a los lados o desliza para ir de viñeta en viñeta.' },
  }),
};

// Se elige por serie (ver loadDirection).
export const READER_DIRECTIONS = {
  comic: { label: 'Cómic', icon: 'arrow-forward', hint: 'Se lee de izquierda a derecha.' },
  manga: { label: 'Manga', icon: 'arrow-back', hint: 'Se lee de derecha a izquierda.' },
};

// Hacia qué lado se avanza en manga. Es costumbre de quien lee, así que vale para todas las series.
export const MANGA_SIDES = {
  left: { label: 'Izquierda', icon: 'chevron-back', hint: 'También avanzas deslizando el dedo hacia la derecha.' },
  right: { label: 'Derecha', icon: 'chevron-forward', hint: 'También avanzas deslizando el dedo hacia la izquierda.' },
};

export const READER_ORIENTATIONS = {
  portrait: { label: 'Vertical', icon: 'phone-portrait-outline' },
  landscape: { label: 'Horizontal', icon: 'phone-landscape-outline' },
};

// Ajustes del modo Viñetas. Con estos se dibujan los controles del lector y los de Ajustes.
export const PANEL_PREFS = {
  shade: {
    key: 'reader_panel_shade',
    title: 'Oscurecer alrededor',
    initial: 'medium',
    options: {
      none: { label: 'Nada', opacity: 0 },
      soft: { label: 'Poco', opacity: 0.35 },
      medium: { label: 'Medio', opacity: 0.65 },
      full: { label: 'Todo', opacity: 1 },
    },
  },
  speed: {
    key: 'reader_panel_speed',
    title: 'Movimiento entre viñetas',
    initial: 'normal',
    options: {
      slow: { label: 'Lento', ms: 600 },
      normal: { label: 'Normal', ms: 300 },
      fast: { label: 'Rápido', ms: 150 },
      none: { label: 'Ninguno', ms: 0 },
    },
  },
  start: {
    key: 'reader_panel_start',
    title: 'Al llegar a una página',
    initial: 'panel',
    options: {
      panel: { label: 'Primera viñeta' },
      page: { label: 'Página entera' },
    },
  },
};

const PANEL_ENTRIES = Object.entries(PANEL_PREFS);

// Devuelve [{ shade, speed, start }, save(nombre, valor)].
export function usePanelPrefs() {
  const [prefs, setPrefs] = useState(() => Object.fromEntries(PANEL_ENTRIES.map(([name, p]) => [name, p.initial])));
  useFocusEffect(
    useCallback(() => {
      PANEL_ENTRIES.forEach(([name, { key, options }]) =>
        storage.getItemAsync(key).then((v) => options[v] && setPrefs((prev) => ({ ...prev, [name]: v })))
      );
    }, [])
  );
  const save = (name, v) => {
    setPrefs((prev) => ({ ...prev, [name]: v }));
    storage.setItemAsync(PANEL_PREFS[name].key, v);
  };
  return [prefs, save];
}

export function useReaderPrefs() {
  const [mode, setMode] = useState('vertical');
  const [orientation, setOrientation] = useState('portrait');
  const [mangaSide, setMangaSide] = useState('left');
  // Re-read on focus: the reader and the settings screens all change these.
  useFocusEffect(
    useCallback(() => {
      storage.getItemAsync(READER_MODE_KEY).then((m) => READER_MODES[m] && setMode(m));
      storage.getItemAsync(READER_ORIENTATION_KEY).then((o) => READER_ORIENTATIONS[o] && setOrientation(o));
      storage.getItemAsync(MANGA_SIDE_KEY).then((side) => MANGA_SIDES[side] && setMangaSide(side));
    }, [])
  );
  const save = (key, setter) => (v) => {
    setter(v);
    storage.setItemAsync(key, v);
  };
  return {
    mode,
    orientation,
    mangaSide,
    saveMode: save(READER_MODE_KEY, setMode),
    saveOrientation: save(READER_ORIENTATION_KEY, setOrientation),
    saveMangaSide: save(MANGA_SIDE_KEY, setMangaSide),
  };
}
