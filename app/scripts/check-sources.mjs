#!/usr/bin/env node
// Prueba de punta a punta de cada fuente (catálogo -> serie -> capítulo), tal como la usa
// la app. Pensado para correr semanalmente y avisar si un sitio cambió su HTML o se cayó.
import * as marmota from '../src/scraper.js';
import * as megabanana from '../src/scraperMegabanana.js';

async function checkSource(name, scraper, q) {
  const steps = [];
  try {
    const catalog = await scraper.searchCatalog({ page: 1, q });
    steps.push(`catálogo: ${catalog.items.length} obras`);
    if (!catalog.items.length) throw new Error('el catálogo vino vacío');
    const first = catalog.items[0];

    const series = await scraper.getSeries(first.slug);
    steps.push(`serie: "${series.title}", ${series.chapters.length} capítulo(s)`);
    if (!series.chapters.length) throw new Error('la serie no tiene capítulos');

    const chapter = await scraper.getChapterImages(first.slug, series.chapters[0].slug);
    steps.push(`capítulo: ${chapter.images.length} página(s)`);
    if (!chapter.images.length) throw new Error('el capítulo no tiene páginas');

    return { name, ok: true, steps };
  } catch (err) {
    return { name, ok: false, steps, error: err.message };
  }
}

const results = await Promise.all([
  checkSource('marmota', marmota),
  checkSource('megabanana', megabanana),
  checkSource('megabanana (PDF)', megabanana, 'moon girl'), // sus capítulos son PDF de Google Drive
]);

for (const r of results) {
  console.log(`\n== ${r.name} ==`);
  r.steps.forEach((s) => console.log(`  ✓ ${s}`));
  if (!r.ok) console.log(`  ✗ ${r.error}`);
}

const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log(`\n${failed.length} fuente(s) con problemas: ${failed.map((r) => r.name).join(', ')}`);
  // marmota bloquea IPs de datacenter (ver scraper.js): un fallo acá puede ser eso, no
  // necesariamente que el sitio cambió su HTML. Conviene revisar el log antes de "arreglar" algo.
  console.log('Nota: un fallo puede ser que el sitio bloqueó la IP del runner, no que cambió su estructura.');
  process.exit(1);
}
console.log('\nTodo OK.');
