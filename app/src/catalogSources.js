// Las fuentes del catálogo. Cada módulo declara todo lo suyo en `source`; para sumar o quitar una alcanza con esta lista.
//   prefix: con qué empiezan los slugs de sus series. Solo marmota va sin prefijo, porque así están guardados
//           los historiales y las listas.
//   filters, orders: las opciones de Explorar; `key` es el parámetro propio de cada sitio.
//   blocksDatacenters: no se puede comprobar desde GitHub Actions (ver scripts/check-sources.mjs).
//   searchCatalog({ q, page, filter, order }) -> { items: [{ slug, title, cover, latest? }], hasNext }
//   getSeries(slug) -> { slug, title, cover, description, authors, artists, genres, status, chapters }
//   getChapterImages(seriesSlug, chapterSlug) -> { title, images }
import { source as marmota } from './scraper.js';
import { source as megabanana } from './scraperMegabanana.js';

export const SOURCES = { marmota, megabanana };

export function sourceOf(slug) {
  const prefix = slug.match(/^\w+:/)?.[0] ?? '';
  const source = Object.values(SOURCES).find((s) => s.prefix === prefix);
  if (!source) throw new Error(`fuente desconocida: ${slug}`);
  return source;
}
