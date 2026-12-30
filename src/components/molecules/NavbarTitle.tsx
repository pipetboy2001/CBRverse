import React from 'react';

interface NavbarTitleProps {
  comicName: string;
  currentPanel: number;
  totalPanels: number;
}

export const NavbarTitle: React.FC<NavbarTitleProps> = ({
  comicName,
  currentPanel,
  totalPanels
}) => {
  return (
    <div className="navbar-title">
      <span className="title-text">
        {comicName || "CBRVerse"}
      </span>
      {totalPanels > 0 && (
        <span className="page-info">
          Página {currentPanel + 1} de {totalPanels}
        </span>
      )}
    </div>
  );
};
