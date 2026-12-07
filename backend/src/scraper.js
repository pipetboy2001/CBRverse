const cheerio = require('cheerio');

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

function parseCatalogPage(html) {
  const $ = cheerio.load(html);
  const items = [];
  // browse grid (/comic/) uses .page-item-detail; search results use .row.c-tabs-item__content
  const containers = $('.page-item-detail').length ? $('.page-item-detail') : $('.row.c-tabs-item__content');
  containers.each((_, el) => {
    const link = $(el).find('.post-title a').first();
    const title = link.text().trim();
    const seriesUrl = link.attr('href');
    if (!title || !seriesUrl) return;
    const img = $(el).find('img').first();
    const cover = img.attr('data-src') || img.attr('src') || null;
    items.push({ slug: slugFromUrl(seriesUrl), title, cover: cover ? cover.trim() : null });
  });
  const hasNext = $('.wp-pagenavi a, nav.navigation a').length > 0;
  return { items, hasNext };
}

// q empty -> browse full catalog; q set -> search
async function searchCatalog({ q = '', page = 1 }) {
  const url = q
    ? `${BASE}/page/${page}/?s=${encodeURIComponent(q)}&post_type=wp-manga`
    : page <= 1
      ? `${BASE}/comic/`
      : `${BASE}/comic/page/${page}/`;
  const html = await fetchHtml(url);
  return parseCatalogPage(html);
}

async function getSeries(slug) {
  const seriesUrl = `${BASE}/comic/${slug}/`;
  const html = await fetchHtml(seriesUrl);
  const $ = cheerio.load(html);
  const title = $('.post-title h1').first().text().trim() || $('title').text().trim();
  const cover = $('.summary_image img').first().attr('data-src') || $('.summary_image img').first().attr('src') || null;
  const description = $('.summary__content').first().text().trim() || null;

  const chaptersHtml = await fetchHtml(`${seriesUrl}ajax/chapters/?t=1`, { method: 'POST' });
  const $c = cheerio.load(chaptersHtml);
  const chapters = [];
  $c('li.wp-manga-chapter').each((_, el) => {
    const a = $c(el).find('a').first();
    const chapterTitle = a.text().trim();
    const chapterUrl = a.attr('href');
    const date = $c(el).find('.chapter-release-date i').first().text().trim() || null;
    if (!chapterTitle || !chapterUrl) return;
    chapters.push({ slug: slugFromUrl(chapterUrl), title: chapterTitle, date });
  });
  // site lists newest first; reverse so index 0 = chapter 1
  chapters.reverse();

  return { slug, title, cover, description, chapters };
}

async function getChapterImages(seriesSlug, chapterSlug) {
  const url = `${BASE}/comic/${seriesSlug}/${chapterSlug}/`;
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);
  const images = [];
  $('img.wp-manga-chapter-img').each((_, el) => {
    const src = $(el).attr('data-src') || $(el).attr('src');
    if (src) images.push(src.trim());
  });
  const title = $('.c-breadcrumb .breadcrumb li').last().text().trim() || chapterSlug;
  return { title, images };
}

module.exports = { searchCatalog, getSeries, getChapterImages, slugFromUrl };
