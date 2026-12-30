import test from 'node:test';
import assert from 'node:assert';
import { getChapterImages, getSeries, searchCatalog } from '../src/scraperMegabanana.js';

const pdf = (id) => `<iframe src="https://drive.google.com/file/d/${id}/preview" width="640"></iframe>`;
const page = (body) => `<html><body><h1>Leer Hulk &#8211; Gris Comic Online en Español</h1>
  <section class="mb-legacy-content" aria-label="Lector del cómic">
    <script>var ad = "<p>#99</p>";</script><p><strong>7 villanos persiguen a Hulk por todo el desierto de Nevada.</strong></p>
    ${body}</section></article><article><p>#50</p>${pdf('recomendado')}</article></body></html>`;

function serve(t, routes) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    return key ? new Response(routes[key]) : new Response('', { status: 404 });
  });
  return calls;
}
const chaptersOf = async (t, body) => {
  serve(t, { 'megabanana.mx/hulk/': page(body) });
  return (await getSeries('mb:hulk')).chapters.map((c) => [c.slug, c.title]);
};

test('each embedded PDF is a chapter named after its label', async (t) => {
  const body = `<p>#1 &#8211; #16</p><p>p1</p>${pdf('a')}<p>p2</p>${pdf('b')}<h3>Volumen 2</h3><p>#1</p>${pdf('c')}<p>#3 (en espera)</p>`;
  assert.deepStrictEqual(await chaptersOf(t, body), [
    ['pdf:a', '#1 – #16 · Parte 1'],
    ['pdf:b', '#1 – #16 · Parte 2'],
    ['pdf:c', 'Volumen 2 · #1'],
  ]);
});

test('PDFs without labels still get distinct names', async (t) => {
  assert.deepStrictEqual(await chaptersOf(t, pdf('a')), [['pdf:a', 'Completo']]);
  t.mock.restoreAll();
  assert.deepStrictEqual(await chaptersOf(t, pdf('a') + pdf('b')), [
    ['pdf:a', 'Parte 1'],
    ['pdf:b', 'Parte 2'],
  ]);
});

test('a post with nothing to read is an error, not an empty series', async (t) => {
  await assert.rejects(chaptersOf(t, '<p>Solo una noticia.</p>'), /nada para leer/);
});

test('a PDF chapter is read as one image per page, with stable addresses', async (t) => {
  const calls = serve(t, {
    '/file/d/abc/preview': String.raw`x,"https://drive.google.com/viewer/upload?ds\u003dTOKEN\u0026ck\u003ddrive",y`,
    'viewer/upload?ds=TOKEN&ck=drive': `)]}'\n{"img":"img?id=1","meta":"meta?id=1"}`,
    'viewer/meta?id=1': `)]}'\n{"pages":3,"maxPageWidth":3200}`,
  });
  const { images } = await getChapterImages('mb:hulk', 'pdf:abc');
  assert.strictEqual(images.length, 3);
  assert.match(images[2], /^https:\/\/drive\.google\.com\/viewer\/img\?id=1&page=2&/);
  const again = await getChapterImages('mb:hulk', 'pdf:abc');
  assert.deepStrictEqual(again.images, images);
  assert.strictEqual(calls.length, 3); // the second time asks for nothing
});

test('the catalog leaves out news but keeps paging', async (t) => {
  const item = (title, slug, readerReady) => ({ title, url: `https://megabanana.mx/${slug}/`, readerReady });
  serve(t, {
    'v1/catalog': JSON.stringify({
      page: 1,
      pages: 2,
      items: [
        item('Leer Hulk Comic Online en Español', 'hulk', false),
        item('La biblia negra de Cobol Libro Online en Español', 'cobol', false),
        item('Los 6 Pokémon más fuertes de Ash', 'ash', false),
        item('Hulk', 'hulk-lector', true),
      ],
    }),
    '/category/comics/marvel/': `<article><h2 class="entry-title"><a href="https://megabanana.mx/thor/">Leer Thor Comic Online en Español</a></h2></article>
      <article><h2 class="entry-title"><a href="https://megabanana.mx/snyder/">Zack Snyder revela su plan</a></h2></article>`,
  });
  const all = await searchCatalog({});
  assert.deepStrictEqual(all.items.map((i) => i.slug), ['mb:hulk', 'mb:cobol', 'mb:hulk-lector']);
  assert.strictEqual(all.hasNext, true);
  const marvel = await searchCatalog({ filter: 'marvel' });
  assert.deepStrictEqual(marvel.items.map((i) => i.slug), ['mb:thor']);
});

test('a deleted or private PDF fails', async (t) => {
  serve(t, { '/file/d/gone/preview': '<title>Google Drive</title>' });
  await assert.rejects(getChapterImages('mb:hulk', 'pdf:gone'), /borrado o privado/);
});
