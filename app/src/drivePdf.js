// PDFs alojados en Google Drive, leídos página por página como imágenes. Es lo mismo que hace el visor
// de Drive que se ve al abrir el archivo en un navegador: evita bajar el PDF entero (50 a 100 MB) y le da
// al lector una lista de imágenes, igual que cualquier otro capítulo.
// shortcut: el visor de Drive no es una API pública; si cambia, avisa scripts/check-sources.mjs.
const VIEWER = 'https://drive.google.com/viewer/';
const PAGE_WIDTH = 1200; // ~1,4 MB por página; a 1600 pesa 50 % más
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Las direcciones de las páginas llevan un permiso temporal y cambian en cada pedido. Se reutilizan un
// rato para que volver a abrir el capítulo aproveche las imágenes ya bajadas.
const REUSE_MS = 30 * 60 * 1000;
const opened = new Map(); // id -> { images, at }

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`drive: ${res.status}`);
  return res.text();
}

// Las respuestas del visor empiezan con )]}' para que no se puedan ejecutar como script.
const fetchViewerJson = async (url) => JSON.parse((await fetchText(url)).replace(/^\)\]\}'/, ''));

export async function getPdfPages(id) {
  const known = opened.get(id);
  if (known && Date.now() - known.at < REUSE_MS) return known.images;

  const html = await fetchText(`https://drive.google.com/file/d/${id}/preview`);
  const upload = html.match(/"https:\/\/drive\.google\.com\/viewer\/upload\?[^"]+"/);
  if (!upload) throw new Error(`drive: ${id} no se puede ver (borrado o privado)`);
  const { img, meta } = await fetchViewerJson(JSON.parse(upload[0]));
  const { pages } = await fetchViewerJson(VIEWER + meta);

  const images = Array.from({ length: pages }, (_, i) => `${VIEWER}${img}&page=${i}&w=${PAGE_WIDTH}&webp=true`);
  opened.set(id, { images, at: Date.now() });
  return images;
}
