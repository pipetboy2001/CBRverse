import { useEffect } from 'react';
import type { ReadingDirection } from '../types';
import type { ComicViewerHandle } from '../components/organisms/ComicViewer';

export const useKeyboardNavigation = (
  viewer: React.RefObject<ComicViewerHandle>,
  totalPages: number,
  currentPanel: number,
  cascadeMode: boolean,
  readingDirection: ReadingDirection,
  onNavigate: () => void
) => {
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      const reader = viewer.current;
      if (totalPages === 0 || !reader || e.ctrlKey || e.metaKey || e.altKey) return;
      // Los controles enfocados (deslizador, botones, menú) usan estas mismas teclas
      if ((e.target as Element).closest?.('input, button, [role="menuitem"]')) return;

      // En manga la izquierda avanza; en cascada se lee hacia abajo y no cambia nada
      const forward = !cascadeMode && readingDirection === 'manga' ? -1 : 1;
      const goBy = (step: number) => reader.goTo(currentPanel + step);

      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          goBy(-forward);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          goBy(forward);
          break;
        case ' ':
          reader.advance(e.shiftKey ? -1 : 1);
          break;
        case 'PageDown':
          reader.advance(1);
          break;
        case 'PageUp':
          reader.advance(-1);
          break;
        case 'Home':
          reader.goTo(0);
          break;
        case 'End':
          reader.goTo(totalPages - 1);
          break;
        default:
          return;
      }
      e.preventDefault();
      onNavigate();
    };

    document.addEventListener('keydown', handleKeyPress);
    return () => document.removeEventListener('keydown', handleKeyPress);
  }, [viewer, totalPages, currentPanel, cascadeMode, readingDirection, onNavigate]);
};
