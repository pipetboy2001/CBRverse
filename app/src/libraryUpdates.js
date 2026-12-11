// Qué series de tus listas tienen capítulos nuevos, y qué comics se agregaron al catálogo
// de ambas fuentes, desde la última revisión. No hay nada en segundo plano (en Expo eso no
// es confiable): se dispara cuando el usuario abre Novedades, comparando contra qué capítulos
// y catálogo ya se habían visto, guardado en el dispositivo.
import { storage } from './AuthContext';
import { getAllLibrarySeries, getSeries, getCatalog } from './api';
import { SOURCES } from './sources';

const key = (seriesSlug) => `seen_chapters_${seriesSlug}`.replace(/[^\w.-]/g, '_');
const catalogKey = (source) => `seen_catalog_${source}`;

async function getSeen(seriesSlug) {
  const raw = await storage.getItemAsync(key(seriesSlug)).catch(() => null);
  return raw ? JSON.parse(raw) : null; // null = nunca se revisó esta serie
}

function setSeen(seriesSlug, slugs) {
  return storage.setItemAsync(key(seriesSlug), JSON.stringify(slugs)).catch(() => {});
}

async function getSeenCatalog(source) {
  const raw = await storage.getItemAsync(catalogKey(source)).catch(() => null);
  return raw ? JSON.parse(raw) : null; // null = nunca se revisó esta fuente
}

function setSeenCatalog(source, slugs) {
  return storage.setItemAsync(catalogKey(source), JSON.stringify(slugs)).catch(() => {});
}

// Comics nuevos en la primera página del catálogo de cada fuente desde la última revisión.
async function checkCatalogUpdates() {
  const results = await Promise.all(
    Object.keys(SOURCES).map(async (source) => {
      try {
        const { items } = await getCatalog('', 1, '', source);
        const currentSlugs = items.map((i) => i.slug);
        const seen = await getSeenCatalog(source);
        await setSeenCatalog(source, currentSlugs);
        // Primera vez que se revisa esta fuente: se toma como punto de partida, no se avisa
        // que "todo" el catálogo es nuevo.
        if (!seen) return [];
        return items.filter((i) => !seen.includes(i.slug)).map((i) => ({ ...i, source }));
      } catch {
        return []; // sitio caído o sin red: se saltea esta fuente, no corta el resto
      }
    })
  );
  return results.flat();
}

export async function checkLibraryUpdates(token) {
  const [library, newComics] = await Promise.all([getAllLibrarySeries(token), checkCatalogUpdates()]);
  const results = await Promise.all(
    library.map(async (item) => {
      try {
        const fresh = await getSeries(item.slug, token);
        const currentSlugs = fresh.chapters.map((c) => c.slug);
        const seen = await getSeen(item.slug);
        await setSeen(item.slug, currentSlugs);
        // La primera vez que se revisa una serie no hay nada con que comparar: se toma como
        // punto de partida en vez de avisar que "todos" sus capítulos son nuevos.
        if (!seen) return null;
        const newCount = currentSlugs.filter((s) => !seen.includes(s)).length;
        return newCount > 0 ? { slug: item.slug, title: fresh.title, cover: fresh.cover, newCount } : null;
      } catch {
        return null; // sitio caído o sin red: se saltea esta serie, no corta el resto
      }
    })
  );
  return { updates: results.filter(Boolean), libraryCount: library.length, newComics };
}
