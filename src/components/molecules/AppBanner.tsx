import React, { useState } from 'react';
import { Button, Icon } from '../atoms';

const LATEST_RELEASE = 'https://github.com/pipetboy2001/CBRverse/releases/latest';
const DISMISSED_KEY = 'cbrverse:appBannerDismissed';

// La app es solo para Android: en un iPhone o iPad el aviso no serviría de nada.
// (iPadOS se presenta como Mac, pero con pantalla táctil.)
const isAppleMobile = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const wasDismissed = (): boolean => {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
};

export const AppBanner: React.FC = () => {
  const [visible, setVisible] = useState(() => !isAppleMobile() && !wasDismissed());
  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // localStorage puede no estar disponible (ej. navegación privada); no es crítico
    }
  };

  return (
    <aside className="app-banner" aria-label="App para Android">
      <Icon name="android2" className="app-banner-icon" />
      <p>
        <strong>CBRverse para Android</strong>
        <span>Catálogo online, listas y lectura sin conexión.</span>
      </p>
      <a href={LATEST_RELEASE} target="_blank" rel="noopener noreferrer">
        Descargar
      </a>
      <Button variant="navbar" onClick={dismiss} aria-label="Cerrar aviso">
        <Icon name="x-lg" />
      </Button>
    </aside>
  );
};
