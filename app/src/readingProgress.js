// Última página leída de cada capítulo, guardada solo en el dispositivo.
// `store` es el de AuthContext; SecureStore solo admite letras, números, ".", "-" y "_" en las claves.
const key = (series, chapter) => `page_${series}_${chapter}`.replace(/[^\w.-]/g, '_');

// Se guarda como "página/total"; las versiones anteriores guardaban solo la página, y ahí total es null.
// Devuelve null si el capítulo no quedó a medias.
export async function loadProgress(store, series, chapter) {
  const saved = await store.getItemAsync(key(series, chapter)).catch(() => null);
  const [page, total] = (saved ?? '').split('/').map(Number);
  return Number.isInteger(page) && page > 0 ? { page, total: total || null } : null;
}

// Dónde abrir un capítulo que ahora tiene `total` páginas. Si tenía más y la guardada ya no existe, se empieza de
// nuevo: abrir en la última lo daría por leído.
export async function loadPage(store, series, chapter, total) {
  const page = (await loadProgress(store, series, chapter))?.page ?? 0;
  return page < total ? page : 0;
}

// Al llegar a la última página se olvida: la próxima lectura empieza desde el principio.
export function savePage(store, series, chapter, { page, total, done }) {
  const k = key(series, chapter);
  return (done || page === 0 ? store.deleteItemAsync(k) : store.setItemAsync(k, `${page}/${total}`)).catch(() => {});
}

// Último capítulo abierto por serie, aunque no se haya terminado: "Continuar" lo
// prioriza sobre el cálculo basado solo en capítulos leídos (nextUnread en queries.js).
const lastChapterKey = (series) => `last_chapter_${series}`.replace(/[^\w.-]/g, '_');

export async function loadLastChapterSlug(store, series) {
  return (await store.getItemAsync(lastChapterKey(series)).catch(() => null)) || null;
}

export function saveLastChapterSlug(store, series, chapterSlug) {
  return store.setItemAsync(lastChapterKey(series), chapterSlug).catch(() => {});
}

// Sentido de lectura de cada serie: 'manga' (de derecha a izquierda) o 'comic'.
const directionKey = (series) => `direction_${series}`.replace(/[^\w.-]/g, '_');

export async function loadDirection(store, series) {
  return (await store.getItemAsync(directionKey(series)).catch(() => null)) === 'manga' ? 'manga' : 'comic';
}

export function saveDirection(store, series, direction) {
  return store.setItemAsync(directionKey(series), direction).catch(() => {});
}
