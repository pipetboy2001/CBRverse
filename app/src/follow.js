// Marca de "nuevo" de las series guardadas: cuántos números salieron desde que se guardó y todavía no
// se leyeron. Los que ya estaban y siguen pendientes no cuentan. Al guardar se anota, en el dispositivo,
// qué números existían.
const key = (series) => `seen_chapters_${series}`.replace(/[^\w.-]/g, '_');

// SecureStore está pensado para valores de hasta 2 KB: de cada número se guardan 4 letras, no el slug entero.
const HASH = 4;
function hash(slug) {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (Math.imul(h, 31) + slug.charCodeAt(i)) >>> 0;
  return h.toString(36).padStart(HASH, '0').slice(-HASH);
}
const pack = (slugs) => slugs.map(hash).join('');

export async function startFollowing(store, series, chapters) {
  const known = pack(chapters.map((ch) => ch.slug));
  await store.setItemAsync(key(series), known).catch(() => {});
  return known;
}

// Sin nada anotado (guardada desde otro teléfono, o antes de que esto existiera) se empieza a contar desde ahora.
export async function loadKnown(store, series, chapters) {
  const raw = await store.getItemAsync(key(series)).catch(() => null);
  if (!raw) return startFollowing(store, series, chapters);
  return raw.startsWith('[') ? pack(JSON.parse(raw)) : raw; // versiones anteriores guardaban la lista de slugs
}

export function countNew({ chapters, readSlugs }, known) {
  const seen = new Set(known.match(new RegExp(`.{${HASH}}`, 'g')));
  return chapters.filter((ch) => !seen.has(hash(ch.slug)) && !readSlugs.includes(ch.slug)).length;
}
