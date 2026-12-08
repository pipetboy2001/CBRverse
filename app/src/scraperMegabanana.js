// Scraping de megabanana.mx, segunda fuente de comics. El catalogo sin filtro y el
// lector exponen JSON propio (Angular + un endpoint REST de WordPress); los filtros por
// editorial en cambio solo existen como archivo clasico de WordPress (igual que marmota),
// asi que ahi si hace falta parsear HTML.
import { parse } from 'node-html-parser';

export const PREFIX = 'mb:';
const BASE = 'https://megabanana.mx';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`fetch ${url} failed: ${res.status}`);
  return res.text();
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`fetch ${url} failed: ${res.status}`);
  return res.json();
}

function slugFromUrl(url) {
  return url.replace(/\/+$/, '').split('/').pop();
}

// Los titulos vienen como "Leer X Comic Online en Español"; nos quedamos solo con X.
function cleanTitle(raw) {
  return raw
    .replace(/^Leer\s+/i, '')
    .replace(/\s+Comics?\s+Online\s+en\s+Español\s*$/i, '')
    .trim() || raw;
}

function parseCategoryArchive(html) {
  const root = parse(html);
  const items = [];
  root.querySelectorAll('article').forEach((el) => {
    const link = el.querySelector('.entry-title a');
    const title = link ? link.text.trim() : '';
    const seriesUrl = link ? link.getAttribute('href') : null;
    if (!title || !seriesUrl) return;
    const img = el.querySelector('img');
    const cover = img ? img.getAttribute('src') || null : null;
    items.push({ slug: PREFIX + slugFromUrl(seriesUrl), title: cleanTitle(title), cover });
  });
  const hasNext = !!root.querySelector('.nav-links a.next');
  return { items, hasNext };
}

export async function searchCatalog({ q = '', page = 1, filter = '' }) {
  if (!filter) {
    const search = q ? `&search=${encodeURIComponent(q)}` : '';
    const data = await fetchJson(`${BASE}/wp-json/megabanana/v1/catalog?categoria=comics&page=${page}${search}`);
    return {
      items: data.items.map((it) => ({
        slug: PREFIX + slugFromUrl(it.url),
        title: cleanTitle(it.title),
        cover: it.thumbnail || null,
      })),
      hasNext: data.page < data.pages,
    };
  }

  const base = `${BASE}/category/comics/${filter}/${page > 1 ? `page/${page}/` : ''}`;
  const url = q ? `${base}?s=${encodeURIComponent(q)}` : base;
  const html = await fetchText(url);
  return parseCategoryArchive(html);
}

export async function getSeries(fullSlug) {
  const slug = fullSlug.slice(PREFIX.length);
  const html = await fetchText(`${BASE}/${slug}/`);

  const readerMatch = html.match(/window\.MegaBananaReader\s*=\s*(\{[\s\S]*?\});/);
  if (!readerMatch) throw new Error(`megabanana: no se encontro el lector en ${slug}`);
  const reader = JSON.parse(readerMatch[1]);

  const coverMatch = html.match(/"@type":"BlogPosting"[\s\S]{0,400}?"image":\{"@type":"ImageObject","url":"([^"]+)"/);
  const cover = coverMatch ? coverMatch[1].replace(/\\\//g, '/') : null;
  const descMatch = html.match(/<meta property="og:description" content="([^"]*)"/);
  const description = descMatch ? descMatch[1] : null;

  const chapters = reader.data.chapters.map((ch) => ({
    slug: `${reader.postId}:${ch.number}`,
    title: ch.title,
    date: null,
  }));

  return {
    slug: fullSlug,
    title: cleanTitle(reader.data.title),
    cover,
    description,
    authors: null,
    artists: null,
    genres: null,
    status: null,
    chapters,
  };
}

export async function getChapterImages(seriesSlug, chapterSlug) {
  const [postId, number] = chapterSlug.split(':');
  const data = await fetchJson(`${BASE}/wp-json/megabanana/v1/reader/${postId}?chapter=${number}`);
  const chapterMeta = data.chapters?.find((c) => String(c.number) === String(number));
  return { title: chapterMeta?.title || data.title, images: data.pages };
}
