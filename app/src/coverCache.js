// A veces una portada falla de red justo cuando se pide y el cache de imágenes de React
// Native se queda con esa falla pegada (no reintenta solo). "Refrescar portadas" cambia
// la URL efectiva de todas las portadas de la app, lo que fuerza a pedirlas de nuevo.
import { createContext, useContext, useEffect, useState } from 'react';
import { storage } from './AuthContext';

const KEY = 'cover_version';
const CoverCacheContext = createContext({ version: 0, refresh: () => {} });

export function CoverCacheProvider({ children }) {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    storage.getItemAsync(KEY).then((v) => v && setVersion(Number(v)));
  }, []);

  const refresh = async () => {
    const v = Date.now();
    setVersion(v);
    await storage.setItemAsync(KEY, String(v));
  };

  return <CoverCacheContext.Provider value={{ version, refresh }}>{children}</CoverCacheContext.Provider>;
}

export const useCoverCache = () => useContext(CoverCacheContext);
