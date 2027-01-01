// Capítulos descargados para leer sin conexión. A diferencia de los cómics importados
// (localComics.js), estos siguen pegados a la serie online: mismo slug, mismo historial
// en la cuenta. Solo las imágenes y los datos básicos de la serie (para poder abrir la
// pantalla sin internet) quedan cacheados en el dispositivo.
import { Directory, File, Paths } from 'expo-file-system';

const root = () => new Directory(Paths.document, 'downloads');
const indexFile = () => new File(root(), 'index.json');
const queueFile = () => new File(root(), 'queue.json');

// index.json: { [seriesSlug]: { title, cover, description, ..., chapters: [...],
//   downloaded: { [chapterSlug]: { title, pages: ['0001.webp', ...] } } } }
function load() {
  const file = indexFile();
  return file.exists ? JSON.parse(file.textSync()) : {};
}

function writeJson(file, data) {
  if (!root().exists) root().create({ intermediates: true });
  const tmp = new File(root(), 'write.tmp');
  tmp.create({ overwrite: true, intermediates: true });
  tmp.writeSync(JSON.stringify(data));
  tmp.moveSync(file, { overwrite: true }); // nunca deja el archivo a medio escribir
}

const save = (index) => writeJson(indexFile(), index);

const dirKey = (seriesSlug, chapterSlug) => `dl_${seriesSlug}_${chapterSlug}`.replace(/[^\w.-]/g, '_');
const chapterDir = (seriesSlug, chapterSlug) => new Directory(root(), dirKey(seriesSlug, chapterSlug));
const extOf = (url) => (url.match(/\.(\w{2,5})(?:\?|$)/)?.[1] || 'jpg').toLowerCase();

// Para que la portada también se vea sin conexión; si falla, se sigue usando la URL remota.
async function cacheCover(seriesSlug, url) {
  if (!url) return null;
  try {
    if (!root().exists) root().create({ intermediates: true });
    const file = new File(root(), `cover_${seriesSlug}`.replace(/[^\w.-]/g, '_') + `.${extOf(url)}`);
    if (!file.exists) await File.downloadFileAsync(url, file, { idempotent: true });
    return file.uri;
  } catch {
    return null;
  }
}

// Para marcar varias filas a la vez sin leer el índice una vez por capítulo.
export function getDownloadedChapterSlugs(seriesSlug) {
  return Object.keys(load()[seriesSlug]?.downloaded ?? {});
}

export function isChapterDownloaded(seriesSlug, chapterSlug) {
  return !!load()[seriesSlug]?.downloaded?.[chapterSlug];
}

// Serie cacheada para poder abrir su pantalla sin internet. readSlugs no se cachea: lo sabe el backend.
export function getCachedSeries(seriesSlug) {
  const entry = load()[seriesSlug];
  if (!entry) return null;
  const { downloaded, ...meta } = entry;
  return { slug: seriesSlug, ...meta };
}

export function getDownloadedChapter(seriesSlug, chapterSlug) {
  const entry = load()[seriesSlug]?.downloaded?.[chapterSlug];
  if (!entry) return null;
  const dir = chapterDir(seriesSlug, chapterSlug);
  return { title: entry.title, images: entry.pages.map((p) => new File(dir, p).uri) };
}

// seriesMeta: lo que devuelve getSeries sin readSlugs (title, cover, chapters, etc).
export async function downloadChapter(seriesSlug, seriesMeta, chapter, images, onProgress) {
  const dir = chapterDir(seriesSlug, chapter.slug);
  dir.create({ intermediates: true, overwrite: true });
  try {
    const pages = [];
    for (const [i, url] of images.entries()) {
      const name = `${String(i + 1).padStart(4, '0')}.${extOf(url)}`;
      await File.downloadFileAsync(url, new File(dir, name), { idempotent: true });
      pages.push(name);
      onProgress?.(i + 1, images.length);
    }
    const { readSlugs, ...meta } = seriesMeta;
    const cachedCover = await cacheCover(seriesSlug, meta.cover);
    const index = load(); // sin esperas hasta save(): si en el medio se borra otra descarga, no reaparece
    const prev = index[seriesSlug] ?? { downloaded: {} };
    const cover = cachedCover || prev.cover || meta.cover;
    index[seriesSlug] = {
      ...prev,
      ...meta,
      cover,
      downloaded: { ...prev.downloaded, [chapter.slug]: { title: chapter.title, pages } },
    };
    save(index);
  } catch (e) {
    if (dir.exists) dir.delete(); // no dejar una descarga a medias
    throw e;
  }
}

// Lo que falta descargar, para retomarlo al volver a abrir la app. pending: [{ series, chapter }]
// queue.json: { series: { [slug]: serie }, chapters: [[slug de la serie, capítulo], ...] }
export function savePending(pending) {
  const series = Object.fromEntries(pending.map((p) => [p.series.slug, p.series]));
  writeJson(queueFile(), { series, chapters: pending.map((p) => [p.series.slug, p.chapter]) });
}

// Un capítulo que quedó a medias se vuelve a bajar entero: sus páginas sueltas se borran acá.
export function loadPending() {
  const file = queueFile();
  if (!file.exists) return [];
  const { series, chapters } = JSON.parse(file.textSync());
  const index = load();
  const pending = chapters.filter(([slug, chapter]) => !index[slug]?.downloaded?.[chapter.slug]);
  for (const [slug, chapter] of pending) {
    const dir = chapterDir(slug, chapter.slug);
    if (dir.exists) dir.delete();
  }
  return pending.map(([slug, chapter]) => ({ series: series[slug], chapter }));
}

// La portada cacheada es un archivo local; si no se pudo cachear, cover sigue siendo la URL remota.
function deleteCachedCover(entry) {
  if (!entry.cover?.startsWith('file://')) return;
  const cover = new File(entry.cover);
  if (cover.exists) cover.delete();
}

export function deleteDownloadedChapter(seriesSlug, chapterSlug) {
  const dir = chapterDir(seriesSlug, chapterSlug);
  if (dir.exists) dir.delete();
  const index = load();
  const entry = index[seriesSlug];
  if (!entry?.downloaded?.[chapterSlug]) return;
  delete entry.downloaded[chapterSlug];
  if (Object.keys(entry.downloaded).length === 0) {
    delete index[seriesSlug]; // último capítulo de la serie
    deleteCachedCover(entry);
  }
  save(index);
}

// Para la pantalla de "Descargas": una fila por serie, con el tamaño de cada capítulo.
export function listDownloads() {
  const index = load();
  return Object.entries(index).map(([seriesSlug, entry]) => {
    const chapters = Object.entries(entry.downloaded ?? {}).map(([chapterSlug, ch]) => ({
      slug: chapterSlug,
      title: ch.title,
      bytes: chapterDir(seriesSlug, chapterSlug).size ?? 0,
    }));
    return {
      slug: seriesSlug,
      title: entry.title,
      cover: entry.cover,
      chapters,
      totalBytes: chapters.reduce((sum, c) => sum + c.bytes, 0),
    };
  });
}

export function deleteDownloadedSeries(seriesSlug) {
  const index = load();
  const entry = index[seriesSlug];
  if (!entry) return;
  for (const chapterSlug of Object.keys(entry.downloaded ?? {})) {
    const dir = chapterDir(seriesSlug, chapterSlug);
    if (dir.exists) dir.delete();
  }
  deleteCachedCover(entry);
  delete index[seriesSlug];
  save(index);
}
