// Comics imported from the device. Pages are unpacked into the app's documents, so the reader, the series
// screen and the history treat them like catalog ones. Nothing about them is sent to the backend.
import { Platform } from 'react-native';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { byName, listPages, parseFileName, readPage } from './cbz';
import ComicFormats from '../modules/comic-formats';
import { withPassword } from './passwordRetry';

export const LOCAL_SUPPORTED = Platform.OS !== 'web';
const PREFIX = 'local:';
export const isLocal = (slug) => !!slug?.startsWith(PREFIX);

const root = () => new Directory(Paths.document, 'comics');
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// index.json: [{ id, title, issues: [{ id, title, file, pages: ['0001.jpg'], readAt }] }]
// Read and written synchronously, so two changes can't interleave. Paths are relative: iOS moves the app's folder.
function load() {
  const file = new File(root(), 'index.json');
  return file.exists ? JSON.parse(file.textSync()) : [];
}

function save(index) {
  const tmp = new File(root(), 'index.tmp');
  tmp.create({ overwrite: true, intermediates: true });
  tmp.writeSync(JSON.stringify(index));
  tmp.moveSync(new File(root(), 'index.json'), { overwrite: true }); // never leaves a half-written index
}

const pageUri = (issue, page) => new File(root(), issue.id, page).uri;

function findSeries(index, slug) {
  const series = index.find((s) => PREFIX + s.id === slug);
  if (!series) throw new Error('local series not found');
  return series;
}

export async function listLocal() {
  return load()
    .map((s) => {
      const reads = s.issues.map((i) => i.readAt).filter(Boolean).sort();
      // openedAt covers chapters that were opened but not finished, so the series still shows up in history.
      const dates = [reads.at(-1), s.openedAt].filter(Boolean).sort();
      return {
        slug: PREFIX + s.id,
        title: s.title,
        cover: pageUri(s.issues[0], s.issues[0].pages[0]),
        readCount: reads.length,
        lastReadAt: dates.at(-1) ?? null,
      };
    })
    .sort((a, b) => byName(a.title, b.title));
}

// Same shape as the scraped series plus its read status.
export async function getLocalSeries(slug) {
  const s = findSeries(load(), slug);
  return {
    slug,
    title: s.title,
    cover: pageUri(s.issues[0], s.issues[0].pages[0]),
    chapters: s.issues.map((i) => ({
      slug: i.id,
      title: i.title,
      date: `${i.pages.length} ${i.pages.length === 1 ? 'página' : 'páginas'}`,
    })),
    readSlugs: s.issues.filter((i) => i.readAt).map((i) => i.id),
  };
}

export async function getLocalChapter(slug, issueId) {
  const issue = findSeries(load(), slug).issues.find((i) => i.id === issueId);
  return { title: issue.title, images: issue.pages.map((p) => pageUri(issue, p)) };
}

export async function setLocalRead(slug, issueId, read) {
  const index = load();
  const issue = findSeries(index, slug).issues.find((i) => i.id === issueId);
  issue.readAt = read ? new Date().toISOString() : null;
  save(index);
}

// Se llama al abrir un capítulo (terminado o no), para que la serie entre al historial.
export async function touchLocalOpen(slug) {
  const index = load();
  findSeries(index, slug).openedAt = new Date().toISOString();
  save(index);
}

// Quita la serie del historial (leídos y "abierta"); el cómic en sí sigue en la biblioteca.
export async function clearLocalHistory(slug) {
  const index = load();
  const series = findSeries(index, slug);
  series.issues.forEach((i) => {
    i.readAt = null;
  });
  delete series.openedAt;
  save(index);
}

export async function deleteLocalSeries(slug) {
  const index = load();
  const series = findSeries(index, slug);
  save(index.filter((s) => s !== series));
  for (const issue of series.issues) deleteDir(issue.id);
}

function deleteDir(id) {
  const dir = new Directory(root(), id);
  if (dir.exists) dir.delete();
}

// Folders of imports that were cut short (the app was closed midway).
function deleteLeftovers() {
  if (!root().exists) return;
  const known = new Set(load().flatMap((s) => s.issues.map((i) => i.id)));
  for (const entry of root().list()) if (entry instanceof Directory && !known.has(entry.name)) entry.delete();
}

async function unpack(file, id, isCancelled) {
  const handle = file.open(FileMode.ReadOnly);
  try {
    const read = async (offset, length) => {
      handle.offset = offset;
      return handle.readBytes(length);
    };
    const dir = new Directory(root(), id);
    const pages = [];
    for (const page of await listPages(read, handle.size ?? file.size)) {
      if (isCancelled()) return null;
      if (!pages.length) dir.create({ intermediates: true });
      const name = `${String(pages.length + 1).padStart(4, '0')}.${page.name.split('.').pop().toLowerCase()}`;
      await new File(dir, name).write(await readPage(read, page));
      pages.push(name);
    }
    return pages;
  } finally {
    handle.close();
  }
}

// ZIP normal en JS; RAR, PDF y ZIP con contraseña pasan al módulo nativo.
async function extractPages(file, id, isCancelled, askPassword) {
  try {
    return await unpack(file, id, isCancelled);
  } catch (e) {
    if (!ComicFormats || !['rar', 'encrypted', 'format'].includes(e.code)) throw e;
  }
  // shortcut: la extracción nativa no se puede cancelar a la mitad de un archivo.
  const pages = await withPassword((password) => {
    deleteDir(id); // restos de un intento anterior
    return ComicFormats.extract(file.uri, new Directory(root(), id).uri, password);
  }, askPassword);
  return isCancelled() ? null : pages;
}

const FAILURES = {
  password: 'está protegido con contraseña.',
  rar: 'es un CBR comprimido con RAR, que no podemos abrir en este dispositivo. Conviértelo a CBZ.',
  format: 'no es un cómic que podamos abrir.',
  encrypted: 'está protegido con contraseña.',
  empty: 'no contiene imágenes.',
  damaged: 'está dañado o incompleto.',
};

// Resolves to null when the user backs out of the picker; otherwise { files, seriesTitle? }.
export async function pickComics(source) {
  if (source === 'folder') {
    let folder;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return null; // this picker rejects on cancel
    }
    const files = folder.list().filter((f) => f instanceof File && /\.(cbz|cbr|zip|rar|pdf)$/i.test(f.name));
    return { files, seriesTitle: folder.name };
  }
  // Any type: Android doesn't agree on a MIME type for CBZ, so the contents decide.
  const picked = await File.pickFileAsync({ multipleFiles: true });
  return picked.canceled ? null : { files: picked.result };
}

// A folder becomes one series; loose files are grouped by the series in their names.
export async function importComics({ files, seriesTitle }, onProgress, isCancelled, askPassword) {
  const result = { added: 0, repeated: 0, failed: [] };
  deleteLeftovers();
  const sorted = [...files].sort((a, b) => byName(a.name, b.name));
  for (const [i, file] of sorted.entries()) {
    if (isCancelled()) break;
    const parsed = parseFileName(file.name);
    const title = seriesTitle || parsed.series;
    const sameTitle = (s) => s.title.toLowerCase() === title.toLowerCase();
    onProgress({ current: i + 1, total: sorted.length, title: parsed.title });
    if (load().find(sameTitle)?.issues.some((x) => x.file === file.name)) {
      result.repeated++;
      continue;
    }
    const id = newId();
    let pages = null;
    try {
      pages = await extractPages(file, id, isCancelled, (wrong) => askPassword(file.name, wrong));
    } catch (e) {
      const reason = FAILURES[e.code] ?? 'no se pudo copiar. Revisa el espacio disponible.';
      result.failed.push(`${file.name} ${reason}`);
    }
    if (!pages) {
      deleteDir(id);
      continue;
    }
    const index = load();
    let series = index.find(sameTitle);
    if (!series) index.push((series = { id: newId(), title, issues: [] }));
    series.issues.push({ id, title: parsed.title, file: file.name, pages, readAt: null });
    series.issues.sort((a, b) => byName(a.title, b.title));
    save(index);
    result.added++;
  }
  return result;
}
