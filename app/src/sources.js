// Which catalog sources the user wants to see in Explorar. Shared by the
// settings screen (toggles them) and the catalog screen (reads them).
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { storage } from './AuthContext';
import { SOURCES } from './catalogSources';

export const SOURCES_KEY = 'enabled_sources';

// enabled === [] means the user never configured this (first run): Explorar
// should point them at Ajustes instead of silently picking one for them.
export function useSources() {
  const [enabled, setEnabled] = useState(null);
  useFocusEffect(
    useCallback(() => {
      storage.getItemAsync(SOURCES_KEY).then((raw) => {
        try {
          setEnabled(raw ? JSON.parse(raw).filter((key) => SOURCES[key]) : []); // one may be gone after an update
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
      const next = isOn ? cur.filter((k) => k !== key) : [...cur, key];
      storage.setItemAsync(SOURCES_KEY, JSON.stringify(next));
      return next;
    });
  };

  return { enabled: enabled ?? [], loaded: enabled !== null, toggle };
}
