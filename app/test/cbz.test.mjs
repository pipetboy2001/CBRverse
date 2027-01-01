import { test } from 'node:test';
import assert from 'node:assert';
import { zipSync, strToU8 } from 'fflate';
import { listPages, readPage, parseFileName } from '../src/cbz.js';

const open = (bytes) => [async (o, n) => bytes.subarray(o, o + n), bytes.length];
const page = (s) => strToU8(s.repeat(500));

test('reads stored and deflated pages in natural order, ignoring everything else', async () => {
  const bytes = zipSync({
    'c/page10.jpg': page('ten'),
    'c/page2.JPG': [page('two'), { level: 0 }],
    'c/page1.png': [page('one'), { level: 9 }],
    'ComicInfo.xml': strToU8('<x/>'),
    '__MACOSX/c/._page1.png': strToU8('junk'),
    'c/.hidden.jpg': strToU8('junk'),
  });
  const [read, size] = open(bytes);
  const { pages, info } = await listPages(read, size);
  assert.deepStrictEqual(await readPage(read, info), strToU8('<x/>'));
  assert.deepStrictEqual(pages.map((p) => p.name), ['c/page1.png', 'c/page2.JPG', 'c/page10.jpg']);
  const out = await Promise.all(pages.map((p) => readPage(read, p)));
  assert.deepStrictEqual(out, [page('one'), page('two'), page('ten')]);
});

test('finds the directory behind an archive comment', async () => {
  const zip = zipSync({ 'a.jpg': page('a') });
  const bytes = new Uint8Array(zip.length + 300).fill(65);
  bytes.set(zip);
  assert.strictEqual((await listPages(...open(bytes))).pages.length, 1);
});

test('rejects what it cannot read with a specific reason', async () => {
  const code = (bytes) => listPages(...open(bytes)).then(() => 'ok', (e) => e.code);
  const zip = zipSync({ 'a.jpg': page('a') });
  assert.strictEqual(await code(strToU8('Rar!\x1a\x07\x00 and more')), 'rar');
  assert.strictEqual(await code(strToU8('%PDF-1.7 something')), 'format');
  assert.strictEqual(await code(new Uint8Array(0)), 'format');
  assert.strictEqual(await code(zipSync({ 'notes.txt': strToU8('hi') })), 'empty');
  assert.strictEqual(await code(zip.subarray(0, zip.length - 30)), 'damaged');
  const locked = zip.slice();
  locked[locked.findIndex((_, i) => locked[i] === 0x50 && locked[i + 2] === 1 && locked[i + 3] === 2) + 8] |= 1;
  assert.strictEqual(await code(locked), 'encrypted');
});

test('derives series and issue from file names', () => {
  const t = (f, series, title = series) => {
    const parsed = parseFileName(f);
    assert.deepStrictEqual([parsed.series, parsed.title], [series, title], f);
  };
  t('Batman_001 (2016) (Digital).cbz', 'Batman', 'Batman #1');
  t('Saga #12.cbr', 'Saga', 'Saga #12');
  t('Action Comics #1000.cbz', 'Action Comics', 'Action Comics #1000');
  t('Batman 003 - The Court of Owls.cbz', 'Batman', 'Batman #3');
  t('Watchmen 02 of 12.cbz', 'Watchmen', 'Watchmen #2');
  t('Spider-Man 2099.cbz', 'Spider-Man 2099');
  t('Maus.cbz', 'Maus');
  t('(2016).cbz', '(2016).cbz');
});
