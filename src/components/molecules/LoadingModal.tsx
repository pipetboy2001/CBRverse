import React from 'react';

interface LoadingModalProps {
  isVisible: boolean;
}

export const LoadingModal: React.FC<LoadingModalProps> = ({ isVisible }) => {
  if (!isVisible) return null;

  return (
    <div className="modal-overlay">
      <div role="status" className="reader-opening">
        <span className="spinner-border" aria-hidden="true" />
        Abriendo el cómic...
      </div>
    </div>
  );
};
