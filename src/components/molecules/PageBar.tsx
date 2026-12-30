import React from 'react';
import { Button, Icon } from '../atoms';

interface PageBarProps {
  current: number;
  total: number;
  manga: boolean;
  hidden: boolean;
  onGoTo: (page: number) => void;
}

// Barra inferior: anterior, siguiente y un deslizador para saltar a cualquier página.
// En manga va de derecha a izquierda, como la lectura.
export const PageBar: React.FC<PageBarProps> = ({ current, total, manga, hidden, onGoTo }) => (
  <div className={`page-bar ${hidden ? 'reader-bar-hidden' : ''}`} dir={manga ? 'rtl' : 'ltr'}>
    <Button
      variant="navbar"
      onClick={() => onGoTo(current - 1)}
      disabled={current === 0}
      aria-label="Página anterior"
    >
      <Icon name={manga ? 'chevron-right' : 'chevron-left'} />
    </Button>
    <span className="page-bar-number">{current + 1}</span>
    <input
      type="range"
      min={1}
      max={total}
      value={current + 1}
      onChange={(e) => onGoTo(Number(e.target.value) - 1)}
      aria-label="Página"
    />
    <span className="page-bar-number">{total}</span>
    <Button
      variant="navbar"
      onClick={() => onGoTo(current + 1)}
      disabled={current >= total - 1}
      aria-label="Página siguiente"
    >
      <Icon name={manga ? 'chevron-left' : 'chevron-right'} />
    </Button>
  </div>
);
