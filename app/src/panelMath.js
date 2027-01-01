// Cálculos del modo Viñetas, sin React Native, para poder probarlos con node.
// Una zona es [x0, y0, x1, y1], de 0 a 1 sobre la página.

export const WHOLE_PAGE = [0, 0, 1, 1];

const BIG_AREA = 0.5; // desde media página, la zona se muestra entera y después por partes
const OVERLAP = 0.06; // lo que se repite entre partes vecinas, para no partir un globo justo en el borde
const MAX_SCALE = 4;
const FILL = 0.92; // el resto es margen: los globos suelen salirse de su viñeta

// `ratio` es alto/ancho de la página. Las partes van por filas, de arriba abajo; en manga (rtl), desde la derecha.
function parts([x0, y0, x1, y1], ratio, rtl) {
  const width = x1 - x0;
  const height = y1 - y0;
  const cols = width > 0.6 ? 2 : 1;
  const rows = Math.max(1, Math.round((height * ratio) / (width / cols) / 1.5));
  if (cols * rows === 1) return [];
  return Array.from({ length: cols * rows }, (_, i) => {
    const col = rtl ? cols - 1 - (i % cols) : i % cols;
    const row = Math.floor(i / cols);
    return [
      Math.max(x0, x0 + width * (col / cols - OVERLAP)),
      Math.max(y0, y0 + height * (row / rows - OVERLAP)),
      Math.min(x1, x0 + width * ((col + 1) / cols + OVERLAP)),
      Math.min(y1, y0 + height * ((row + 1) / rows + OVERLAP)),
    ];
  });
}

// Lo que se va mostrando de una página, en orden. Una portada se ve entera, sin recorrerla.
// `panels` ya viene en el orden de lectura. Con pageFirst, antes de la primera viñeta se ve la página entera.
export function readingSteps(panels, ratio, { isCover, rtl, pageFirst } = {}) {
  if (isCover || !panels.length) return [WHOLE_PAGE];
  const steps = panels.flatMap((p) => {
    const big = (p[2] - p[0]) * (p[3] - p[1]) >= BIG_AREA;
    return big ? [p, ...parts(p, ratio, rtl)] : [p];
  });
  return pageFirst && panels.length > 1 ? [WHOLE_PAGE, ...steps] : steps; // una sola viñeta ya es casi la página
}

// Dónde cae una zona dentro de una vista que muestra la página entera y centrada.
export function zoneFrame([x0, y0, x1, y1], ratio, viewWidth, viewHeight) {
  const width = Math.min(viewWidth, viewHeight / ratio);
  const height = width * ratio;
  return {
    left: (viewWidth - width) / 2 + x0 * width,
    top: (viewHeight - height) / 2 + y0 * height,
    width: (x1 - x0) * width,
    height: (y1 - y0) * height,
  };
}

// Escala y desplazamiento desde el centro para que ese marco ocupe la vista; nunca más chico que la página entera.
export function frameFocus({ left, top, width, height }, viewWidth, viewHeight) {
  const scale = Math.max(1, Math.min(FILL * Math.min(viewWidth / width, viewHeight / height), MAX_SCALE));
  return {
    scale,
    x: (viewWidth / 2 - left - width / 2) * scale,
    y: (viewHeight / 2 - top - height / 2) * scale,
  };
}
