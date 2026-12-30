import { isLocal, getLocalChapter, getLocalSeries, setLocalRead, touchLocalOpen, clearLocalHistory } from './localComics';
import { searchCatalog, getSeries as scrapeSeries, getChapterImages } from './scraper';
import {
  PREFIX as MEGABANANA_PREFIX,
  searchCatalog as searchCatalogMegabanana,
  getSeries as scrapeSeriesMegabanana,
  getChapterImages as getChapterImagesMegabanana,
} from './scraperMegabanana';
import { getCachedSeries, getDownloadedChapter, downloadChapter as saveDownloadedChapter } from './downloads';

const isMegabanana = (slug) => !!slug?.startsWith(MEGABANANA_PREFIX);

export const BASE_URL = 'https://vigneta.vercel.app';
// Páginas estáticas del lector web (public/).
export const PRIVACY_URL = 'https://cbrverse.vercel.app/privacidad.html';
export const TERMS_URL = 'https://cbrverse.vercel.app/terminos.html';

const LATEST_RELEASE_URL = 'https://api.github.com/repos/pipetboy2001/CBRverse/releases/latest';

export async function getLatestRelease() {
  const res = await fetch(LATEST_RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub releases -> ${res.status}`);
  return res.json();
}

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function get(path, token) {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders(token) });
  if (!res.ok) throw new Error(`API ${path} -> ${res.status}`);
  return res.json();
}

async function postAuth(path, email, password) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (res.status === 429) throw new Error('Demasiados intentos. Espera 15 minutos.');
  if (!res.ok) throw new Error(data.error || 'auth failed');
  return data;
}

export function login(email, password) {
  return postAuth('/api/auth/login', email, password);
}

export function register(email, password) {
  return postAuth('/api/auth/register', email, password);
}

// Estas tres llaman directo al sitio fuente desde el dispositivo: marmota.me
// bloquea las IPs de datacenter (Vercel incluido) pero no las de usuarios.
export function getCatalog(q, page, filter, source, order) {
  if (source === 'megabanana') return searchCatalogMegabanana({ q, page, filter });
  return searchCatalog({ q, page, filter, order });
}

export async function getSeries(slug, token) {
  if (isLocal(slug)) return getLocalSeries(slug);
  try {
    const scrape = isMegabanana(slug) ? scrapeSeriesMegabanana(slug) : scrapeSeries(slug);
    const [series, status] = await Promise.all([
      scrape,
      get(`/api/read-status/${encodeURIComponent(slug)}`, token),
    ]);
    return { ...series, readSlugs: status.readSlugs };
  } catch (err) {
    // Sin internet (u otra falla): si hay capítulos descargados, se abre con esos datos.
    const cached = getCachedSeries(slug);
    if (!cached) throw err;
    return { ...cached, readSlugs: [], offline: true };
  }
}

export function getChapter(seriesSlug, chapterSlug) {
  const downloaded = getDownloadedChapter(seriesSlug, chapterSlug);
  if (downloaded) return downloaded;
  if (isLocal(seriesSlug)) return getLocalChapter(seriesSlug, chapterSlug);
  if (isMegabanana(seriesSlug)) return getChapterImagesMegabanana(seriesSlug, chapterSlug);
  return getChapterImages(seriesSlug, chapterSlug);
}

// series: lo que devuelve getSeries (con readSlugs, que acá no hace falta). chapter: { slug, title }.
export async function downloadChapter(series, chapter, onProgress) {
  const { readSlugs, ...meta } = series;
  // Las imágenes para descargar siempre vienen de la fuente, nunca de una descarga previa.
  const { images } = isMegabanana(series.slug)
    ? await getChapterImagesMegabanana(series.slug, chapter.slug)
    : await getChapterImages(series.slug, chapter.slug);
  return saveDownloadedChapter(series.slug, meta, chapter, images, onProgress);
}

export function getLibrary(token) {
  return get('/api/library', token);
}

// Borra una serie del historial (leídos y "abierta"); no borra el cómic ni lo descargado.
export function removeFromHistory(token, seriesSlug) {
  if (isLocal(seriesSlug)) return clearLocalHistory(seriesSlug);
  return send('DELETE', `/api/library/${encodeURIComponent(seriesSlug)}`, token);
}

// Se llama al abrir un capítulo (terminado o no), para que la serie entre al historial.
export function touchSeriesOpen(token, { seriesSlug, seriesTitle, cover }) {
  if (isLocal(seriesSlug)) return touchLocalOpen(seriesSlug);
  return fetch(`${BASE_URL}/api/open`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ seriesSlug, seriesTitle, cover }),
  });
}

export async function markRead(token, { seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }) {
  if (isLocal(seriesSlug)) return setLocalRead(seriesSlug, chapterSlug, true);
  const res = await fetch(`${BASE_URL}/api/read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }),
  });
  if (!res.ok) throw new Error(`markRead -> ${res.status}`);
  return res.json();
}

export function markUnread(token, seriesSlug, chapterSlug) {
  if (isLocal(seriesSlug)) return setLocalRead(seriesSlug, chapterSlug, false);
  return send('DELETE', `/api/read/${encodeURIComponent(seriesSlug)}/${encodeURIComponent(chapterSlug)}`, token);
}

async function send(method, path, token, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `${method} ${path} -> ${res.status}`);
  return data;
}

export function forgotPassword(email) {
  return send('POST', '/api/auth/forgot', null, { email });
}

export function resetPassword(values) {
  return send('POST', '/api/auth/reset', null, values);
}

export function getAccount(token) {
  return get('/api/auth/me', token);
}

export function changePassword(token, { password, newPassword }) {
  return send('POST', '/api/auth/password', token, { password, newPassword });
}

export function deleteAccount(token, password) {
  return send('DELETE', '/api/auth/me', token, { password });
}

export function getTags(token, seriesSlug) {
  const qs = seriesSlug ? `?seriesSlug=${encodeURIComponent(seriesSlug)}` : '';
  return get(`/api/tags${qs}`, token);
}

export function getTagDetail(token, tagId) {
  return get(`/api/tags/${tagId}`, token);
}

// Todas las series guardadas en cualquiera de tus listas, sin repetir.
export async function getSavedSeries(token) {
  const tags = await getTags(token);
  const details = await Promise.all(
    tags.filter((t) => Number(t.seriesCount) > 0).map((t) => getTagDetail(token, t.id))
  );
  const bySlug = new Map();
  for (const tag of details) for (const s of tag.series) bySlug.set(s.slug, s);
  return [...bySlug.values()];
}

export function createTag(token, name) {
  return send('POST', '/api/tags', token, { name });
}

export function renameTag(token, tagId, name) {
  return send('PATCH', `/api/tags/${tagId}`, token, { name });
}

export function deleteTag(token, tagId) {
  return send('DELETE', `/api/tags/${tagId}`, token);
}

export function addSeriesToTag(token, tagId, { seriesSlug, seriesTitle, cover }) {
  return send('POST', `/api/tags/${tagId}/series`, token, { seriesSlug, seriesTitle, cover });
}

export function removeSeriesFromTag(token, tagId, seriesSlug) {
  return send('DELETE', `/api/tags/${tagId}/series/${encodeURIComponent(seriesSlug)}`, token);
}
