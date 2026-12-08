// Which catalog sources the user wants to see in Explorar. Shared by the
// settings screen (toggles them) and the catalog screen (reads them).
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { storage } from './AuthContext';

export const SOURCES_KEY = 'enabled_sources';

export const SOURCES = {
  marmota: { label: 'Marmota', icon: 'book-outline' },
  megabanana: { label: 'MegaBanana', icon: 'newspaper-outline' },
};

// enabled === [] means the user never configured this (first run): Explorar
// should point them at Configuración instead of silently picking one for them.
export function useSources() {
  const [enabled, setEnabled] = useState(null);
  useFocusEffect(
    useCallback(() => {
      storage.getItemAsync(SOURCES_KEY).then((raw) => {
        try {
          setEnabled(raw ? JSON.parse(raw) : []);
        } catch {
          setEnabled([]);
        }
      });
    }, [])
  );

  const toggle = (key) => {
    setEnabled((prev) => {
      const cur = prev ?? [];
      const isOn = cur.includes(key);
      if (isOn && cur.length === 1) return cur; // always keep at least one enabled
      const next = isOn ? cur.filter((k) => k !== key) : [...cur, key];
      storage.setItemAsync(SOURCES_KEY, JSON.stringify(next));
      return next;
    });
  };

  return { enabled: enabled ?? [], loaded: enabled !== null, toggle };
}
