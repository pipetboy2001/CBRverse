import React, { memo } from 'react';
import { DEFAULT_RATIO } from '../../hooks/readerMath';
import type { ComicPage, Rotation } from '../../types';

interface PageViewProps {
  page: ComicPage;
  index: number;
  rotation: Rotation;
  fallbackRatio?: number; // mientras la página se prepara
  lazy?: boolean;
}

// Una página ocupa su alto real aunque la imagen todavía no esté, para que nada salte al cargar.
// El ancho lo pone quien la contiene.
export const PageView: React.FC<PageViewProps> = memo(
  ({ page, index, rotation, fallbackRatio = DEFAULT_RATIO, lazy = false }) => {
    const ratio = page.ratio ?? fallbackRatio;
    const sideways = rotation % 180 !== 0;
    return (
      <div
        className="reader-page"
        data-page={index}
        style={{ aspectRatio: sideways ? `${ratio}` : `${1 / ratio}` }}
      >
        {page.url && (
          <img
            src={page.url}
            alt={`Página ${index + 1}`}
            draggable={false}
            decoding={lazy ? 'async' : 'sync'}
            loading={lazy ? 'lazy' : 'eager'}
            style={
              rotation === 0
                ? undefined
                : {
                    width: sideways ? `${100 / ratio}%` : '100%',
                    height: sideways ? `${100 * ratio}%` : '100%',
                    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                    left: '50%',
                    top: '50%'
                  }
            }
          />
        )}
        {page.failed && <p className="reader-page-message">No se pudo abrir la página {index + 1}.</p>}
        {!page.url && !page.failed && (
          <div className="reader-page-message" role="status">
            <span className="spinner-border" aria-hidden="true" />
            <span className="visually-hidden">Preparando la página {index + 1}</span>
          </div>
        )}
      </div>
    );
  }
);
PageView.displayName = 'PageView';
