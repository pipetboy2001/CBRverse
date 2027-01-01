// Scraping del lado del cliente: marmota.me bloquea las IPs de datacenter
// (Vercel incluido), pero no las IPs residenciales/moviles de los usuarios.
// node-html-parser (no cheerio): cheerio tira de undici/node:stream, que no
// existe en el runtime nativo de React Native.
import { parse } from 'node-html-parser';

const BASE = 'https://marmota.me';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchHtml(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { 'User-Agent': UA, ...(opts.headers || {}) },
  });
  if (!res.ok) throw new Error(`fetch ${url} failed: ${res.status}`);
  return res.text();
}

function slugFromUrl(url) {
  return url.replace(/\/+$/, '').split('/').pop();
}

function text(el) {
  return el ? el.text.trim() : '';
}

function attr(el, name) {
  return el ? el.getAttribute(name) : null;
}

// Las paginas de capitulo vienen con src http:// (las portadas no); Android bloquea
// ese trafico sin cifrar por defecto y la imagen queda en negro.
function toHttps(url) {
  return url ? url.replace(/^http:/, 'https:') : url;
}

function parseCatalogPage(html) {
  const root = parse(html);
  const items = [];
  let containers = root.querySelectorAll('.page-item-detail');
  if (!containers.length) containers = root.querySelectorAll('.row.c-tabs-item__content');
  containers.forEach((el) => {
    const link = el.querySelector('.post-title a');
    const title = text(link);
    const seriesUrl = attr(link, 'href');
    if (!title || !seriesUrl) return;
    const img = el.querySelector('img');
    const cover = attr(img, 'data-src') || attr(img, 'src');
    const issue = text(el.querySelector('.chapter a')); // el primero es el último que salió
    const posted = el.querySelector('.post-on');
    const date = text(posted) || attr(posted?.querySelector('a'), 'title') || '';
    items.push({
      slug: slugFromUrl(seriesUrl),
      title,
      cover: cover ? toHttps(cover.trim()) : null,
      latest: issue ? { title: issue, date } : null,
    });
  });
  const hasNext =
    root.querySelectorAll('.wp-pagenavi a').length > 0 || root.querySelectorAll('nav.navigation a').length > 0;
  return { items, hasNext };
}

// No q or filter -> browse full catalog; otherwise the site's search.
// filter: extra query string for that search, e.g. 'genre[]=marvel-comics'
// order: 'latest' (series with the newest issues first) or 'new-manga' (newest series first).
// A text search keeps the site's own order, by relevance.
export async function searchCatalog({ q = '', page = 1, filter = '', order = 'latest' }) {
  const sort = q ? '' : `m_orderby=${order}`;
  const url = q || filter
    ? `${BASE}/page/${page}/?s=${encodeURIComponent(q)}&post_type=wp-manga${filter && `&${filter}`}${sort && `&${sort}`}`
    : `${BASE}/comic/${page > 1 ? `page/${page}/` : ''}?${sort}`;
  const html = await fetchHtml(url);
  return parseCatalogPage(html);
}

function parseMeta(root) {
  const meta = {};
  root.querySelectorAll('.post-content_item').forEach((el) => {
    const heading = text(el.querySelector('.summary-heading'));
    const content = text(el.querySelector('.summary-content'));
    if (heading) meta[heading] = content;
  });
  return meta;
}

export async function getSeries(slug) {
  const seriesUrl = `${BASE}/comic/${slug}/`;
  const html = await fetchHtml(seriesUrl);
  const root = parse(html);
  const title = text(root.querySelector('.post-title h1')) || text(root.querySelector('title'));
  const coverImg = root.querySelector('.summary_image img');
  const cover = toHttps(attr(coverImg, 'data-src') || attr(coverImg, 'src') || null);
  const description = text(root.querySelector('.summary__content')) || null;
  const meta = parseMeta(root);
  const authors = meta['Autores'] || null;
  const artists = meta['Artistas'] || null;
  const genres = meta['Género(s)'] || null;
  const status = meta['Estado'] || null;

  const chaptersHtml = await fetchHtml(`${seriesUrl}ajax/chapters/?t=1`, { method: 'POST' });
  const chaptersRoot = parse(chaptersHtml);
  const chapters = [];
  chaptersRoot.querySelectorAll('li.wp-manga-chapter').forEach((el) => {
    const a = el.querySelector('a');
    const chapterTitle = text(a);
    const chapterUrl = attr(a, 'href');
    const date = text(el.querySelector('.chapter-release-date i')) || null;
    if (!chapterTitle || !chapterUrl) return;
    chapters.push({ slug: slugFromUrl(chapterUrl), title: chapterTitle, date });
  });
  chapters.reverse();

  return { slug, title, cover, description, authors, artists, genres, status, chapters };
}

export async function getChapterImages(seriesSlug, chapterSlug) {
  const url = `${BASE}/comic/${seriesSlug}/${chapterSlug}/`;
  const html = await fetchHtml(url);
  const root = parse(html);
  const images = [];
  root.querySelectorAll('img.wp-manga-chapter-img').forEach((el) => {
    const src = attr(el, 'data-src') || attr(el, 'src');
    if (src) images.push(toHttps(src.trim()));
  });
  const crumbs = root.querySelectorAll('.c-breadcrumb .breadcrumb li');
  const title = text(crumbs[crumbs.length - 1]) || chapterSlug;
  return { title, images };
}

export const source = {
  label: 'Marmota',
  icon: 'book-outline',
  prefix: '',
  blocksDatacenters: true,
  filters: [
    { key: '', label: 'Todos' },
    { key: 'genre[]=marvel-comics', label: 'Marvel' },
    { key: 'genre[]=dc-comics', label: 'DC' },
    { key: 'genre[]=image-comics', label: 'Image' },
    { key: 'genre[]=dark-horse', label: 'Dark Horse' },
    { key: 'genre[]=indies', label: 'Indies' },
    { key: 'status[]=on-going', label: 'En emisión' },
  ],
  orders: [
    { key: 'latest', label: 'Recientes', showsLatest: true },
    { key: 'new-manga', label: 'Series nuevas' },
  ],
  searchCatalog,
  getSeries,
  getChapterImages,
};
