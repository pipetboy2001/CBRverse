import React from 'react';
import { Header, ComicViewer, type ComicViewerHandle } from '../organisms';
import { LoadingModal, ErrorAlert, PageBar } from '../molecules';
import { ComicPage, ConfigOption, PageFit, ReadingDirection, Rotation } from '../../types';

interface ComicReaderTemplateProps {
  // Comic state
  pages: ComicPage[];
  currentPanel: number;
  comicName: string;
  isLoading: boolean;

  // View mode
  viewerRef: React.RefObject<ComicViewerHandle>;
  cascadeMode: boolean;
  zoomLevel: number;
  readingDirection: ReadingDirection;
  pageFit: PageFit;
  rotation: Rotation;

  // UI state
  barsVisible: boolean;
  showConfigMenu: boolean;

  // Config options
  configOptions: ConfigOption[];

  // Event handlers
  onToggleConfigMenu: () => void;
  onCloseConfigMenu: () => void;
  onCloseComic: () => void;
  onPageChange: (page: number) => void;
  onZoomChange: (zoom: number) => void;
  onRotate: () => void;
  onToggleBars: () => void;
  onHideBars: () => void;

  // Errores
  errorMessage: string | null;
  onDismissError: () => void;
}

const ZOOM_STEP = 10;

export const ComicReaderTemplate: React.FC<ComicReaderTemplateProps> = ({
  pages,
  currentPanel,
  comicName,
  isLoading,
  viewerRef,
  cascadeMode,
  zoomLevel,
  readingDirection,
  pageFit,
  rotation,
  barsVisible,
  showConfigMenu,
  configOptions,
  onToggleConfigMenu,
  onCloseConfigMenu,
  onCloseComic,
  onPageChange,
  onZoomChange,
  onRotate,
  onToggleBars,
  onHideBars,
  errorMessage,
  onDismissError
}) => {
  return (
    <div className="reader">
      <Header
        comicName={comicName}
        currentPanel={currentPanel}
        totalPanels={pages.length}
        hidden={!barsVisible}
        zoomLevel={zoomLevel}
        showConfigMenu={showConfigMenu}
        onToggleConfigMenu={onToggleConfigMenu}
        onCloseConfigMenu={onCloseConfigMenu}
        onCloseComic={onCloseComic}
        configOptions={configOptions}
        onZoomIn={() => viewerRef.current?.zoomBy(ZOOM_STEP)}
        onZoomOut={() => viewerRef.current?.zoomBy(-ZOOM_STEP)}
        onRotate={onRotate}
      />

      <LoadingModal isVisible={isLoading} />

      <div className="reader-errors">
        <ErrorAlert message={errorMessage} onDismiss={onDismissError} />
      </div>

      {pages.length > 0 && (
        <>
          <ComicViewer
            ref={viewerRef}
            pages={pages}
            currentPanel={currentPanel}
            cascadeMode={cascadeMode}
            zoomLevel={zoomLevel}
            readingDirection={readingDirection}
            pageFit={pageFit}
            rotation={rotation}
            onPageChange={onPageChange}
            onZoomChange={onZoomChange}
            onToggleBars={onToggleBars}
            onHideBars={onHideBars}
          />
          <PageBar
            current={currentPanel}
            total={pages.length}
            manga={readingDirection === 'manga' && !cascadeMode}
            hidden={!barsVisible}
            onGoTo={(page) => viewerRef.current?.goTo(page)}
          />
        </>
      )}
    </div>
  );
};
