import React, { useRef } from 'react';
import { WelcomeScreen, PasswordPrompt, type ComicViewerHandle } from '../components/organisms';
import { ComicReaderTemplate } from '../components/templates';
import { useComicReader } from '../hooks/useComicReader';
import { useViewMode } from '../hooks/useViewMode';
import { useUIState } from '../hooks/useUIState';
import { useKeyboardNavigation } from '../hooks/useKeyboardNavigation';
import { useTheme } from '../hooks/useTheme';
import { useWakeLock } from '../hooks/useWakeLock';
import { ConfigOption } from '../types';

export const ComicReaderPage: React.FC = () => {
  // Hooks
  const {
    pages,
    currentPanel,
    comicName,
    isLoading,
    showButtons,
    passwordRequired,
    passwordError,
    errorMessage,
    fileInputRef,
    handleFilesChange,
    triggerFileInput,
    closeComic,
    goToPage,
    submitPassword,
    cancelPassword,
    clearError
  } = useComicReader();

  const {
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
  } = useViewMode();

  const {
    showConfigMenu,
    barsVisible,
    toggleBars,
    showBars,
    hideBars,
    toggleConfigMenu,
    closeConfigMenu
  } = useUIState();

  const { theme, toggleTheme } = useTheme();

  // Navegación por teclado
  const viewerRef = useRef<ComicViewerHandle>(null);
  useKeyboardNavigation(viewerRef, pages.length, currentPanel, cascadeMode, readingDirection, hideBars);

  useWakeLock(pages.length > 0);

  // Las barras quedaron escondidas del cómic anterior
  const handleClose = () => {
    closeComic();
    showBars();
  };

  // Configurar opciones del menú
  const configOptions: ConfigOption[] = [
    {
      id: 'cascade-mode',
      icon: cascadeMode ? 'file-earmark-text' : 'layers',
      title: cascadeMode ? 'Modo Página' : 'Modo Cascada',
      description: cascadeMode 
        ? 'Ver una página a la vez' 
        : 'Ver todas las páginas en secuencia',
      status: 'Activar',
      action: () => {
        toggleCascadeMode();
        closeConfigMenu();
      }
    },
    {
      id: 'page-fit',
      icon: pageFit === 'width' ? 'arrows-angle-contract' : 'arrows-expand-vertical',
      title: pageFit === 'width' ? 'Ver la página entera' : 'Ajustar al ancho',
      description: cascadeMode
        ? 'Solo en Modo Página'
        : pageFit === 'width'
          ? 'Achicarla para que entre en la pantalla sin bajar'
          : 'Página más grande; hay que bajar para terminarla',
      status: 'Cambiar',
      disabled: cascadeMode,
      action: () => {
        togglePageFit();
        closeConfigMenu();
      }
    },
    {
      id: 'fullscreen',
      icon: isFullscreen ? 'fullscreen-exit' : 'arrows-fullscreen',
      title: isFullscreen ? 'Salir de Pantalla Completa' : 'Pantalla Completa',
      description: isFullscreen 
        ? 'Volver al modo ventana normal' 
        : 'Expandir a pantalla completa',
      status: isFullscreen ? 'Salir' : 'Activar',
      action: () => {
        toggleFullscreen();
        closeConfigMenu();
      }
    },
    {
      id: 'reading-direction',
      icon: readingDirection === 'manga' ? 'arrow-left-circle' : 'arrow-right-circle',
      title: readingDirection === 'manga' ? 'Modo Manga' : 'Modo Comic',
      description: readingDirection === 'manga'
        ? 'Tocar la izquierda avanza (lectura derecha a izquierda)'
        : 'Tocar la derecha avanza (lectura izquierda a derecha)',
      status: 'Cambiar',
      action: () => {
        toggleReadingDirection();
        closeConfigMenu();
      }
    },
    {
      id: 'theme',
      icon: theme === 'dark' ? 'sun' : 'moon-stars',
      title: theme === 'dark' ? 'Tema Claro' : 'Tema Oscuro',
      description: theme === 'dark'
        ? 'Cambiar a un fondo claro'
        : 'Volver al fondo oscuro',
      status: 'Cambiar',
      action: () => {
        toggleTheme();
        closeConfigMenu();
      }
    }
  ];

  // Archivo protegido con contraseña: pedirla antes de mostrar cualquier otra pantalla
  if (passwordRequired) {
    return (
      <PasswordPrompt
        fileName={comicName}
        errorMessage={passwordError}
        onSubmit={submitPassword}
        onCancel={cancelPassword}
      />
    );
  }

  // Pantalla de bienvenida cuando no hay cómics cargados
  if (!showButtons && !isLoading) {
    return (
      <WelcomeScreen
        fileInputRef={fileInputRef}
        onFilesChange={handleFilesChange}
        onTriggerFileInput={triggerFileInput}
        errorMessage={errorMessage}
        onDismissError={clearError}
      />
    );
  }

  // Template principal del lector
  return (
    <ComicReaderTemplate 
      pages={pages}
      currentPanel={currentPanel}
      comicName={comicName}
      isLoading={isLoading}
      viewerRef={viewerRef}
      cascadeMode={cascadeMode}
      zoomLevel={zoomLevel}
      readingDirection={readingDirection}
      pageFit={pageFit}
      rotation={rotation}
      barsVisible={barsVisible}
      showConfigMenu={showConfigMenu}
      configOptions={configOptions}
      onToggleConfigMenu={toggleConfigMenu}
      onCloseConfigMenu={closeConfigMenu}
      onCloseComic={handleClose}
      onPageChange={goToPage}
      onZoomChange={setZoom}
      onRotate={rotateClockwise}
      onToggleBars={toggleBars}
      onHideBars={hideBars}
      errorMessage={errorMessage}
      onDismissError={clearError}
    />
  );
};
