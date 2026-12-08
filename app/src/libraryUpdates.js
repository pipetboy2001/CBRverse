// Qué series de tus listas tienen capítulos nuevos desde la última revisión. No hay nada en
// segundo plano (en Expo eso no es confiable): se dispara cuando el usuario abre Novedades,
// comparando contra qué capítulos ya se habían visto, guardado en el dispositivo.
import { storage } from './AuthContext';
import { getAllLibrarySeries, getSeries } from './api';

const key = (seriesSlug) => `seen_chapters_${seriesSlug}`.replace(/[^\w.-]/g, '_');

async function getSeen(seriesSlug) {
  const raw = await storage.getItemAsync(key(seriesSlug)).catch(() => null);
  return raw ? JSON.parse(raw) : null; // null = nunca se revisó esta serie
}

function setSeen(seriesSlug, slugs) {
  return storage.setItemAsync(key(seriesSlug), JSON.stringify(slugs)).catch(() => {});
}

export async function checkLibraryUpdates(token) {
  const library = await getAllLibrarySeries(token);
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
  return { updates: results.filter(Boolean), libraryCount: library.length };
}
