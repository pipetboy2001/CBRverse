import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import ComicFormats from '../modules/comic-formats';
import { storage } from './AuthContext';

// Reading preferences shared by the reader and the settings tab (stored with AuthContext's storage).
export const READER_MODE_KEY = 'reader_mode';
export const READER_ORIENTATION_KEY = 'reader_orientation';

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
  manga: { label: 'Manga', icon: 'arrow-back', hint: 'Se lee de derecha a izquierda: la izquierda avanza.' },
};

export const READER_ORIENTATIONS = {
  portrait: { label: 'Vertical', icon: 'phone-portrait-outline' },
  landscape: { label: 'Horizontal', icon: 'phone-landscape-outline' },
};

export function useReaderPrefs() {
  const [mode, setMode] = useState('vertical');
  const [orientation, setOrientation] = useState('portrait');
  // Re-read on focus: the reader and the settings screens all change these.
  useFocusEffect(
    useCallback(() => {
      storage.getItemAsync(READER_MODE_KEY).then((m) => READER_MODES[m] && setMode(m));
      storage.getItemAsync(READER_ORIENTATION_KEY).then((o) => READER_ORIENTATIONS[o] && setOrientation(o));
    }, [])
  );
  const save = (key, setter) => (v) => {
    setter(v);
    storage.setItemAsync(key, v);
  };
  return {
    mode,
    orientation,
    saveMode: save(READER_MODE_KEY, setMode),
    saveOrientation: save(READER_ORIENTATION_KEY, setOrientation),
  };
}
