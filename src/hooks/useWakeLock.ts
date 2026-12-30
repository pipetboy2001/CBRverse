import { useEffect } from 'react';

// Evita que la pantalla se apague mientras se lee. El navegador suelta el bloqueo al
// cambiar de pestaña, así que se vuelve a pedir al regresar.
export const useWakeLock = (active: boolean) => {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (cancelled) granted.release();
        else lock = granted;
      } catch {
        // El sistema puede negarlo (ej. batería baja); leer sigue funcionando
      }
    };

    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release();
    };
  }, [active]);
};
