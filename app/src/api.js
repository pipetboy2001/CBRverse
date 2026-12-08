import { isLocal, getLocalChapter, getLocalSeries, setLocalRead } from './localComics';
import { searchCatalog, getSeries as scrapeSeries, getChapterImages } from './scraper';

export const BASE_URL = 'https://vigneta.vercel.app';
// Páginas estáticas del lector web (public/).
export const PRIVACY_URL = 'https://cbrverse.vercel.app/privacidad.html';
export const TERMS_URL = 'https://cbrverse.vercel.app/terminos.html';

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

// Estas tres llaman directo a marmota.me desde el dispositivo: ese sitio
// bloquea las IPs de datacenter (Vercel incluido) pero no las de usuarios.
export function getCatalog(q, page, filter) {
  return searchCatalog({ q, page, filter });
}

export async function getSeries(slug, token) {
  if (isLocal(slug)) return getLocalSeries(slug);
  const [series, status] = await Promise.all([
    scrapeSeries(slug),
    get(`/api/read-status/${slug}`, token),
  ]);
  return { ...series, readSlugs: status.readSlugs };
}

export function getChapter(seriesSlug, chapterSlug) {
  if (isLocal(seriesSlug)) return getLocalChapter(seriesSlug, chapterSlug);
  return getChapterImages(seriesSlug, chapterSlug);
}

export function getLibrary(token) {
  return get('/api/library', token);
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
  return send('DELETE', `/api/read/${seriesSlug}/${chapterSlug}`, token);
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
  return send('DELETE', `/api/tags/${tagId}/series/${seriesSlug}`, token);
}
