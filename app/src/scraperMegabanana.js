// Scraping de megabanana.mx, segunda fuente de comics. El catalogo sin filtro y el
// lector exponen JSON propio (Angular + un endpoint REST de WordPress); los filtros por
// editorial en cambio solo existen como archivo clasico de WordPress (igual que marmota),
// asi que ahi si hace falta parsear HTML.
// La mayoria de los comics (los mas viejos) no usan ese lector: son paginas con uno o mas
// PDF de Google Drive incrustados. Cada PDF se trata como un capitulo.
import { parse } from 'node-html-parser';
import { getPdfPages } from './drivePdf.js';

const PREFIX = 'mb:';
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

// El sitio mezcla noticias viejas con los comics. Los comics se titulan "Leer X Online...", las noticias no.
const isComicTitle = (raw) => /leer|online/i.test(raw);

function parseCategoryArchive(html) {
  const root = parse(html);
  const items = [];
  root.querySelectorAll('article').forEach((el) => {
    const link = el.querySelector('.entry-title a');
    const title = link ? link.text.trim() : '';
    const seriesUrl = link ? link.getAttribute('href') : null;
    if (!title || !seriesUrl || !isComicTitle(title)) return;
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
      items: data.items.filter((it) => it.readerReady || isComicTitle(it.title)).map((it) => ({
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

const PDF_CHAPTER = 'pdf:'; // slug de capitulo: pdf:<id del archivo en Drive>
const PART = /^p(?:arte)?\s*\.?\s*(\d+)$/i;
const LABEL = /^(?:#|vol|tomo|cap|n[uú]m|parte|libro|temporada|anual|especial|one.?shot|p\s*\d|\d)/i;

// Los PDF van sueltos en el texto, cada uno despues de su rotulo: "#1 – #16", "p1", [PDF], "p2", [PDF]...
export function parsePdfChapters(html) {
  const content = parse(html).querySelector('.mb-legacy-content');
  if (!content) return [];
  content.querySelectorAll('script, style').forEach((el) => el.remove());
  content.querySelectorAll('iframe').forEach((el) => {
    const id = el.getAttribute('src')?.match(/drive\.google\.com\/file\/d\/([\w-]+)/)?.[1];
    if (id) el.replaceWith(`<p>@@${id}</p>`);
  });
  // Un renglon por bloque de texto o PDF, en el orden de la pagina.
  const lines = parse(content.innerHTML.replace(/<br[^>]*>|<\/?(?:p|h\d|li|div|figure)\b[^>]*>/gi, '\n$&'))
    .text.split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim());

  const found = []; // { id, group, part }
  let group = '';
  let labels = [];
  for (const line of lines) {
    if (!line.startsWith('@@')) {
      if (line.length <= 40 && LABEL.test(line)) labels.push(line);
      continue;
    }
    const id = line.slice(2);
    const part = labels.map((l) => l.match(PART)?.[1]).filter(Boolean).pop();
    const named = labels.filter((l) => !PART.test(l));
    // "p2" solo sigue al rotulo anterior; un rotulo nuevo lo reemplaza.
    if (named.length) group = named.join(' · ');
    else if (!part) group = '';
    labels = [];
    if (!found.some((f) => f.id === id)) found.push({ id, group, part });
  }

  return found.map(({ id, group: name, part }, i) => ({
    slug: PDF_CHAPTER + id,
    title: [name, part && `Parte ${part}`].filter(Boolean).join(' · ') || (found.length === 1 ? 'Completo' : `Parte ${i + 1}`),
    date: null,
  }));
}

export async function getSeries(fullSlug) {
  const slug = fullSlug.slice(PREFIX.length);
  const html = await fetchText(`${BASE}/${slug}/`);

  const readerMatch = html.match(/window\.MegaBananaReader\s*=\s*(\{[\s\S]*?\});/);
  const reader = readerMatch && JSON.parse(readerMatch[1]);

  const coverMatch = html.match(/"@type":"BlogPosting"[\s\S]{0,400}?"image":\{"@type":"ImageObject","url":"([^"]+)"/);
  const cover = coverMatch ? coverMatch[1].replace(/\\\//g, '/') : null;
  const descMatch = html.match(/<meta property="og:description" content="([^"]*)"/);
  const description = descMatch ? descMatch[1] : null;

  const chapters = reader
    ? reader.data.chapters.map((ch) => ({
        slug: `${reader.postId}:${ch.number}`,
        title: ch.title,
        date: null,
      }))
    : parsePdfChapters(html);
  if (!chapters.length) throw new Error(`megabanana: no hay nada para leer en ${slug}`);
  const title = reader ? reader.data.title : parse(html).querySelector('h1').text.trim();

  return {
    slug: fullSlug,
    title: cleanTitle(title),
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
  // El titulo lo pone la lista de capitulos de la serie; el nombre del archivo en Drive no dice nada.
  if (chapterSlug.startsWith(PDF_CHAPTER)) {
    return { title: null, images: await getPdfPages(chapterSlug.slice(PDF_CHAPTER.length)) };
  }
  const [postId, number] = chapterSlug.split(':');
  const data = await fetchJson(`${BASE}/wp-json/megabanana/v1/reader/${postId}?chapter=${number}`);
  const chapterMeta = data.chapters?.find((c) => String(c.number) === String(number));
  return { title: chapterMeta?.title || data.title, images: data.pages };
}

export const source = {
  label: 'MegaBanana',
  icon: 'newspaper-outline',
  prefix: PREFIX,
  filters: [
    { key: '', label: 'Todos' },
    { key: 'marvel', label: 'Marvel' },
    { key: 'dc', label: 'DC' },
    { key: 'image', label: 'Image' },
    { key: 'dark-horse', label: 'Dark Horse' },
    { key: 'independientes', label: 'Indies' },
  ],
  // No publica por número y siempre da primero sus series nuevas: se muestra esa única opción para que se sepa
  // qué se está viendo.
  orders: [{ key: 'new-manga', label: 'Series nuevas' }],
  searchCatalog,
  getSeries,
  getChapterImages,
};
