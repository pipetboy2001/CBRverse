// Cálculos del lector, sin React Native, para poder probarlos con node.

// Alto/ancho que se supone hasta que la imagen carga y se conoce el real.
export const DEFAULT_RATIO = 1.5;

// Posición de cada elemento de la cascada: una página ocupa su alto real; el cartel de fin, una pantalla.
export function cascadeLayouts(items, ratios, width, viewHeight) {
  let offset = 0;
  return items.map((item, index) => {
    const length =
      item.type === 'end' ? viewHeight : Math.round(width * (ratios[item.uri] ?? DEFAULT_RATIO));
    const layout = { index, length, offset };
    offset += length;
    return layout;
  });
}

// La página actual es la que cruza una línea cerca del borde superior: así retomar en una página
// da esa misma página aunque entren varias en pantalla.
const ANCHOR = 0.2;

// done: el final de la última página del capítulo ya se vio (o quedó atrás).
export function cascadePosition(items, layouts, scrollY, viewHeight) {
  const line = scrollY + viewHeight * ANCHOR;
  let i = layouts.findIndex((l) => l.offset + l.length > line);
  if (i === -1) i = layouts.length - 1;
  if (items[i].type === 'end') i--; // el cartel cuenta como la última página de su capítulo
  const { ci, page } = items[i];
  let last = i;
  while (!items[last].last) last++;
  const end = layouts[last].offset + layouts[last].length;
  return { ci, page, done: end <= scrollY + viewHeight + 1 }; // +1: el scroll llega con decimales
}

// Desplazamiento (en un eje, desde el centro) para que lo que estaba bajo `from` quede bajo `to` al cambiar la escala.
export const focalOffset = (from, to, offset, scale, nextScale) => to - ((from - offset) * nextScale) / scale;
