import { test } from 'node:test';
import assert from 'node:assert';
import { describeIssue, folderTitle, isImported, parseComicInfo, sameSeries, seriesFor } from '../src/comicMeta.js';

// Importa en orden, como localComics, y devuelve { serie: [títulos] }.
function importAll(files, index = []) {
  for (const [file, info, folder] of files.map((f) => [f].flat())) {
    const issue = describeIssue(file, info, folder);
    const title = seriesFor(index, issue);
    let series = index.find((s) => sameSeries(s.title, title));
    if (!series) index.push((series = { title, issues: [] }));
    series.issues.push({ title: issue.title, file, year: issue.year });
  }
  return Object.fromEntries(index.map((s) => [s.title, s.issues.map((i) => i.title)]));
}

test('a repeated number from another year starts another volume', () => {
  const files = ['Deadpool #01 (1997).cbz', 'Deadpool #01 (2012).cbz', 'Deadpool #02 (1997).cbz', 'Deadpool #02 (2012).cbz'];
  assert.deepStrictEqual(importAll([...files, 'Deadpool #03 (2013).cbz', 'Deadpool #03 (1998).cbz']), {
    Deadpool: ['Deadpool #1', 'Deadpool #2', 'Deadpool #3'],
    'Deadpool (2012)': ['Deadpool #1', 'Deadpool #2', 'Deadpool #3'],
  });
});

test('a volume published over several years stays together', () => {
  assert.deepStrictEqual(Object.keys(importAll(['Batman 001 (2016).cbz', 'Batman 010 (2017).cbz', 'Batman 050 (2018).cbz'])), ['Batman']);
});

test('comics imported before years were stored also count', () => {
  const old = [{ title: 'Deadpool', issues: [{ title: 'Deadpool #1', file: 'Deadpool #01 (1997).cbz' }] }];
  assert.deepStrictEqual(Object.keys(importAll(['Deadpool #01 (2012).cbz'], old)), ['Deadpool', 'Deadpool (2012)']);
});

test('without a year nothing is split', () => {
  assert.deepStrictEqual(Object.keys(importAll(['Saga #1.cbz', 'Saga #01 (2012).cbz', 'Saga #1 (c2c).cbz'])), ['Saga']);
});

test('ComicInfo.xml names the series, volume and issue', () => {
  const info = parseComicInfo(`<?xml version="1.0"?><ComicInfo><Title>Paybacks &amp; &#191;qu&#xE9;?</Title><Series>Deadpool</Series>
    <Number>05</Number><Volume>1997</Volume><Year>1998</Year><Summary>Uno.\nDos.</Summary><Pages><Page Image="0"/></Pages></ComicInfo>`);
  assert.strictEqual(info.summary, 'Uno.\nDos.');
  const { series, title, year } = describeIssue('scan_xyz.cbz', info);
  assert.deepStrictEqual([series, title, year], ['Deadpool (1997)', 'Deadpool #5 - Paybacks & ¿qué?', 1998]);
});

test('partial or empty ComicInfo.xml falls back to the file name', () => {
  const describe = (xml, file = 'Saga 012 (2013).cbz') => {
    const { series, title } = describeIssue(file, parseComicInfo(xml));
    return [series, title];
  };
  assert.deepStrictEqual(describe('<ComicInfo/>'), ['Saga', 'Saga #12']);
  assert.deepStrictEqual(describe('no es xml'), ['Saga', 'Saga #12']);
  assert.deepStrictEqual(describe('<Series>Saga</Series><Volume>-1</Volume>'), ['Saga', 'Saga #12']);
  assert.deepStrictEqual(describe('<Series>X-Men</Series><Volume>2</Volume><Number>1.MU</Number>'), ['X-Men vol. 2', 'X-Men #1.MU']);
  assert.deepStrictEqual(describe('<Series>Maus</Series><Title>Maus</Title>', 'maus.cbz'), ['Maus', 'Maus']);
});

test('the folder decides the series, even against ComicInfo.xml', () => {
  const info = parseComicInfo('<Series>Deadpool</Series><Number>1</Number><Volume>2012</Volume>');
  assert.deepStrictEqual(importAll([['01.cbz', info, 'Mis favoritos'], ['Hulk 2 (1999).cbz', null, 'Mis favoritos']]), {
    'Mis favoritos': ['Deadpool #1', 'Hulk #2'],
  });
});

test('a file named only with its number takes the series from its folder', () => {
  const title = (info) => describeIssue('01.cbz', info, 'Deadpool (1997)').title;
  assert.strictEqual(title(parseComicInfo('<Number>1</Number><Title>Hola</Title>')), 'Deadpool (1997) #1 - Hola');
  assert.strictEqual(title(null), '01');
});

test('titles for nested folders', () => {
  const t = (path, title) => assert.strictEqual(folderTitle(path.split('/')), title);
  t('Deadpool', 'Deadpool');
  t('Deadpool/1997', 'Deadpool (1997)');
  t('Deadpool/(2012 - 2015)', 'Deadpool (2012 - 2015)');
  t('Deadpool/Vol. 2', 'Deadpool - Vol. 2');
  t('Deadpool/1997/Anuales', 'Deadpool (1997) - Anuales');
  t('primary:Marvel/Deadpool', 'Deadpool');
  t('primary:Deadpool/1997', 'Deadpool (1997)');
  t('Marvel/Spider-Man 2099', 'Spider-Man 2099');
});

test('recognizes what was already imported', () => {
  const index = [
    { title: 'primary:Saga', issues: [{ file: '01.cbz' }] },
    { title: 'Deadpool (1997)', issues: [{ file: '01.cbz', size: 10 }] },
  ];
  assert.strictEqual(isImported(index, { name: '01.cbz', size: 5 }, 'Saga'), true); // misma carpeta, título viejo
  assert.strictEqual(isImported(index, { name: '01.cbz', size: 10 }, '01'), true); // ComicInfo.xml lo había movido
  assert.strictEqual(isImported(index, { name: '01.cbz', size: 12 }, 'Deadpool (2012)'), false);
  assert.strictEqual(isImported([{ title: 'A', issues: [{ file: '01.cbz' }] }], { name: '01.cbz' }, 'B'), false);
});
