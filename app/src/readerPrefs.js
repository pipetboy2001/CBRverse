// Reading preferences shared by the reader and the settings tab (stored with AuthContext's storage).
export const READER_MODE_KEY = 'reader_mode';
export const READER_ORIENTATION_KEY = 'reader_orientation';

export const READER_MODES = {
  vertical: { label: 'Cascada', icon: 'reorder-four', hint: 'Desliza hacia abajo para leer de corrido.' },
  paged: { label: 'Libro', icon: 'book', hint: 'Desliza a los lados para pasar de pagina.' },
};

export const READER_ORIENTATIONS = {
  portrait: { label: 'Vertical', icon: 'phone-portrait-outline' },
  landscape: { label: 'Horizontal', icon: 'phone-landscape-outline' },
};
