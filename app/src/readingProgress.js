// Última página leída de cada capítulo, guardada solo en el dispositivo.
// `store` es el de AuthContext; SecureStore solo admite letras, números, ".", "-" y "_" en las claves.
const key = (series, chapter) => `page_${series}_${chapter}`.replace(/[^\w.-]/g, '_');

export async function loadPage(store, series, chapter) {
  const page = Number(await store.getItemAsync(key(series, chapter)).catch(() => null));
  return Number.isInteger(page) && page > 0 ? page : 0;
}

// Al llegar a la última página se olvida: la próxima lectura empieza desde el principio.
export function savePage(store, series, chapter, page, isLast) {
  const k = key(series, chapter);
  const done = isLast || page === 0;
  return (done ? store.deleteItemAsync(k) : store.setItemAsync(k, String(page))).catch(() => {});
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
