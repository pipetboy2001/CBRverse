// A qué serie pertenece un cómic importado: por su carpeta, su ComicInfo.xml o su nombre de archivo.
import { parseFileName } from './cbz.js';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) =>
    name ? ENTITIES[name.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec))
  );

// ComicInfo.xml: la ficha que ComicRack, ComicTagger, Komga y otros guardan dentro del archivo.
export function parseComicInfo(xml) {
  const text = (tag) => decode(xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'))?.[1] ?? '').trim() || null;
  const positive = (tag) => (Number(text(tag)) > 0 ? Number(text(tag)) : null); // -1 significa "sin dato"
  return {
    series: text('Series'),
    number: text('Number'),
    title: text('Title'),
    volume: positive('Volume'),
    year: positive('Year'),
    summary: text('Summary'),
  };
}

// El volumen suele ser el año en que empezó la serie, y a veces su número de orden.
function withVolume(series, volume) {
  if (!volume || volume === 1 || series.includes(String(volume))) return series;
  return volume >= 1900 ? `${series} (${volume})` : `${series} vol. ${volume}`;
}

const START_YEAR = /\s*\((\d{4})\)$/;
const plainNumber = (n) => (/^\d+(\.\d+)?$/.test(n) ? String(Number(n)) : n);

// exact: la serie ya está identificada y no hay que deducir el volumen con seriesFor.
export function describeIssue(fileName, info, folder) {
  const parsed = parseFileName(fileName);
  const name = info?.series ?? (folder && !parsed.number ? folder : parsed.series); // "01.cbz" solo no dice la serie
  const number = info?.number ? plainNumber(info.number) : parsed.number;
  const extra = info?.title && info.title !== name ? ` - ${info.title}` : '';
  const series = folder ?? withVolume(name, info?.volume);
  return {
    series,
    title: info?.series || info?.number || info?.title ? `${name}${number ? ` #${number}` : ''}${extra}` : parsed.title,
    number,
    year: info?.year ?? parsed.year,
    exact: !!(folder || info?.volume || START_YEAR.test(series)),
  };
}

const sameText = (a, b) => a.toLowerCase() === b.toLowerCase();
const issueNumber = (issue) => issue.title.match(/#(\S+)/)?.[1] ?? null;
const issueYear = (issue) => issue.year ?? parseFileName(issue.file).year;

// Título de la serie donde va un cómic. El año de un archivo suele ser el de publicación, no el del volumen: por sí
// solo no separa nada. Recién cuando se repite un número con otro año se entiende que son volúmenes distintos.
export function seriesFor(index, { series, number, title, year, exact }) {
  if (exact || !year) return series;
  const startYear = (s) => Number(s.title.match(START_YEAR)?.[1]) || null;
  const volumes = index.filter((s) => sameText(s.title.replace(START_YEAR, ''), series));
  const isSame = (issue) => (number ? issueNumber(issue) === number : sameText(issue.title, title));
  const open = volumes.filter(
    (s) => !(startYear(s) > year) && !s.issues.some((i) => isSame(i) && issueYear(i) && issueYear(i) !== year)
  );
  const distance = (s) =>
    Math.min(...[startYear(s), ...s.issues.map(issueYear)].filter(Boolean).map((y) => Math.abs(y - year)));
  if (open.length) return open.reduce((best, s) => (distance(s) < distance(best) ? s : best)).title;
  return volumes.some((s) => sameText(s.title, series)) ? `${series} (${year})` : series;
}

// El selector de Android antepone el nombre del almacenamiento a las carpetas de primer nivel ("primary:Deadpool").
// Las importadas antes de quitarlo lo conservan en el título.
const withoutStorage = (name) => name.replace(/^(?:primary|[\dA-F]{4}-[\dA-F]{4}):/, '');
export const sameSeries = (a, b) => sameText(withoutStorage(a), withoutStorage(b));

// Mismo archivo en la misma serie, o el mismo archivo (nombre y tamaño) en cualquier otra.
export const isImported = (index, file, series) =>
  index.some((s) =>
    s.issues.some((i) => i.file === file.name && (sameSeries(s.title, series) || (!!i.size && i.size === file.size)))
  );

const YEARS = /^\(?(\d{4}(?:\s*-\s*\d{4})?)\)?$/;
const PART =
  /^(?:(?:v|vol|volumen|volume|tomo|parte|temporada)?[\s.]*\d{1,3}|anual(?:es)?|annuals?|especial(?:es)?|specials?|extras?|one[\s-]?shots?|tie[\s-]?ins?)$/i;

// ['Deadpool', '1997'] -> 'Deadpool (1997)'; ['Marvel', 'Deadpool'] -> 'Deadpool'
export const folderTitle = (path) =>
  path.map(withoutStorage).reduce((title, name) => {
    const years = name.match(YEARS)?.[1];
    if (years) return `${title} (${years})`;
    return PART.test(name) ? `${title} - ${name}` : name;
  });
