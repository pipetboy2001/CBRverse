#!/usr/bin/env node
// Prueba de punta a punta de cada fuente (catálogo -> serie -> capítulo), tal como la usa
// la app. Pensado para correr semanalmente y avisar si un sitio cambió su HTML o se cayó.
import { SOURCES } from '../src/catalogSources.js';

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
    // Un 403 de un sitio que bloquea datacenters no dice nada sobre si cambió: queda sin verificar.
    const blocked = !!scraper.blocksDatacenters && /: 403$/.test(err.message);
    return { name, ok: false, blocked, steps, error: err.message };
  }
}

const results = await Promise.all([
  ...Object.entries(SOURCES).map(([name, source]) => checkSource(name, source)),
  checkSource('megabanana (PDF)', SOURCES.megabanana, 'moon girl'), // sus capítulos son PDF de Google Drive
]);

for (const r of results) {
  console.log(`\n== ${r.name} ==`);
  r.steps.forEach((s) => console.log(`  ✓ ${s}`));
  if (!r.ok) console.log(`  ${r.blocked ? '?' : '✗'} ${r.error}`);
}

const blocked = results.filter((r) => r.blocked).map((r) => r.name);
if (blocked.length) {
  const note = `Sin verificar, bloquea esta red: ${blocked.join(', ')}. Para comprobarlo, corre este script desde una conexión hogareña.`;
  console.log(`\n${process.env.GITHUB_ACTIONS ? '::warning::' : ''}${note}`);
}

const failed = results.filter((r) => !r.ok && !r.blocked);
if (failed.length) {
  console.log(`\n${failed.length} fuente(s) con problemas: ${failed.map((r) => r.name).join(', ')}`);
  process.exit(1);
}
console.log(blocked.length ? '\nEl resto, OK.' : '\nTodo OK.');
