import { useState, useEffect } from 'react';

export const useUIState = () => {
  const [showConfigMenu, setShowConfigMenu] = useState<boolean>(false);
  const [barsVisible, setBarsVisible] = useState<boolean>(true);

  // Cerrar menú de configuración al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (showConfigMenu && !target.closest('.config-menu-container')) {
        setShowConfigMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showConfigMenu]);

  // Las barras se esconden al leer. Vuelven con un toque al centro, acercando el mouse al borde
  // o con Tab, para poder llegar a sus botones con el teclado.
  useEffect(() => {
    const EDGE = 60;
    const handleMouse = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      if (e.clientY < EDGE || e.clientY > window.innerHeight - EDGE) setBarsVisible(true);
    };
    const handleTab = (e: KeyboardEvent) => {
      if (e.key === 'Tab') setBarsVisible(true);
    };
    document.addEventListener('pointermove', handleMouse);
    document.addEventListener('keydown', handleTab);
    return () => {
      document.removeEventListener('pointermove', handleMouse);
      document.removeEventListener('keydown', handleTab);
    };
  }, []);

  const toggleBars = () => {
    setBarsVisible((prev) => !prev);
  };

  const showBars = () => {
    setBarsVisible(true);
  };

  const hideBars = () => {
    setBarsVisible(false);
    setShowConfigMenu(false);
  };

  const toggleConfigMenu = () => {
    setShowConfigMenu(prev => !prev);
  };

  const closeConfigMenu = () => {
    setShowConfigMenu(false);
  };

  return {
    showConfigMenu,
    barsVisible,
    toggleBars,
    showBars,
    hideBars,
    toggleConfigMenu,
    closeConfigMenu
  };
};
