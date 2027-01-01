// CBZ reading without loading the whole file: only the zip directory and one page at a time are in memory.
import { inflateSync, strFromU8 } from 'fflate';

const IMAGE = /\.(jpe?g|png|webp|gif|bmp)$/i;
const MAX_PAGE_BYTES = 150 * 1024 * 1024; // a bigger "page" is a damaged or malicious file
const MAX_INFO_BYTES = 1024 * 1024;
const u16 = (b, i) => b[i] | (b[i + 1] << 8);
const u32 = (b, i) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0;

// "page 2" before "page 10"
const sortKey = (s) => s.toLowerCase().replace(/\d+/g, (d) => d.padStart(12, '0'));
export const byName = (a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

// code: 'rar' | 'format' | 'encrypted' | 'empty' | 'damaged'
export class ComicError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// read: async (offset, length) => Uint8Array. Returns { pages, info }: the pages in reading order and the entry of
// its ComicInfo.xml, if any. Both are read with readPage.
export async function listPages(read, size) {
  const head = await read(0, Math.min(4, size));
  if (strFromU8(head, true) === 'Rar!') throw new ComicError('rar'); // go by content: many .cbr files are really zips
  if (head[0] !== 0x50 || head[1] !== 0x4b) throw new ComicError('format');

  // The directory's location is in a record at the very end, before a comment of up to 64 KB.
  const tail = await read(Math.max(0, size - 65557), Math.min(size, 65557));
  let end = tail.length - 22;
  while (end >= 0 && u32(tail, end) !== 0x06054b50) end--;
  if (end < 0) throw new ComicError('damaged');
  const dirSize = u32(tail, end + 12);
  const dirOffset = u32(tail, end + 16);
  // shortcut: no ZIP64, so files over 4 GB are rejected; add it if someone has one.
  if (dirOffset + dirSize > size) throw new ComicError('damaged');
  const dir = await read(dirOffset, dirSize);

  const pages = [];
  let info = null;
  for (let i = 0; i + 46 <= dir.length && u32(dir, i) === 0x02014b50; ) {
    const nameLength = u16(dir, i + 28);
    const name = strFromU8(dir.subarray(i + 46, i + 46 + nameLength));
    const base = name.split('/').pop();
    const isInfo = base.toLowerCase() === 'comicinfo.xml';
    if ((isInfo || IMAGE.test(base)) && !base.startsWith('.') && !name.startsWith('__MACOSX/')) {
      const entry = {
        name,
        encrypted: (u16(dir, i + 8) & 1) === 1,
        method: u16(dir, i + 10),
        packed: u32(dir, i + 20),
        unpacked: u32(dir, i + 24),
        offset: u32(dir, i + 42),
      };
      if (!isInfo) pages.push(entry);
      else if (!entry.encrypted && entry.unpacked <= MAX_INFO_BYTES) info = entry;
    }
    i += 46 + nameLength + u16(dir, i + 30) + u16(dir, i + 32);
  }
  if (!pages.length) throw new ComicError('empty');
  if (pages.some((p) => p.encrypted)) throw new ComicError('encrypted');
  return { pages: pages.sort((a, b) => byName(a.name, b.name)), info };
}

export async function readPage(read, page) {
  if (page.unpacked > MAX_PAGE_BYTES || page.packed > MAX_PAGE_BYTES) throw new ComicError('damaged');
  const header = await read(page.offset, 30);
  if (header.length < 30 || u32(header, 0) !== 0x04034b50) throw new ComicError('damaged');
  const data = await read(page.offset + 30 + u16(header, 26) + u16(header, 28), page.packed);
  if (data.length !== page.packed) throw new ComicError('damaged');
  if (page.method === 0) return data;
  if (page.method !== 8) throw new ComicError('format');
  try {
    return inflateSync(data, { out: new Uint8Array(page.unpacked) });
  } catch {
    throw new ComicError('damaged');
  }
}

// "Batman_001 (2016) (Digital).cbz" -> { series: 'Batman', title: 'Batman #1', number: '1', year: 2016 }
export function parseFileName(fileName) {
  const year = Number(fileName.match(/[([]((?:19|20)\d{2})(?!\d)/)?.[1]) || null;
  const clean =
    fileName
      .replace(/\.[a-z0-9]{3}$/i, '')
      .replace(/_/g, ' ')
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || fileName;
  // Up to 3 digits unless marked with #, so "Spider-Man 2099" stays a title.
  const m = clean.match(/^(.+?)[\s-]+(?:#(\d+(?:\.\d+)?)|(\d{1,3}(?:\.\d+)?))(?:\s+(?:-|of)\s.*)?$/i);
  if (!m) return { series: clean, title: clean, number: null, year };
  const number = String(Number(m[2] ?? m[3]));
  return { series: m[1], title: `${m[1]} #${number}`, number, year };
}
