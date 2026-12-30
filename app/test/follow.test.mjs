import test from 'node:test';
import assert from 'node:assert';
import { countNew, loadKnown, startFollowing } from '../src/follow.js';
import { issueLabel, releaseLabel } from '../src/issueLabels.js';
import { searchCatalog } from '../src/scraper.js';

const memoryStore = () => {
  const data = new Map();
  return {
    data,
    getItemAsync: async (k) => data.get(k) ?? null,
    setItemAsync: async (k, v) => void data.set(k, v),
  };
};
const issues = (...n) => n.map((i) => ({ slug: `thor-${i}`, title: `Thor #${i}` }));

test('only issues released after saving count as new, not the backlog', async () => {
  const store = memoryStore();
  await startFollowing(store, 'thor', issues(1, 2, 3, 4));
  const known = await loadKnown(store, 'thor', issues(1, 2, 3, 4, 5));
  assert.strictEqual(countNew({ chapters: issues(1, 2, 3, 4), readSlugs: ['thor-1'] }, known), 0);
  assert.strictEqual(countNew({ chapters: issues(1, 2, 3, 4, 5), readSlugs: ['thor-1'] }, known), 1);
  // a skipped issue uploaded later goes in the middle of the list
  assert.strictEqual(countNew({ chapters: issues(1, 2, 2.5, 3, 4, 5), readSlugs: [] }, known), 2);
});

test('the mark stays until that issue is read', async () => {
  const known = await startFollowing(memoryStore(), 'thor', issues(1));
  const chapters = issues(1, 2);
  assert.strictEqual(countNew({ chapters, readSlugs: ['thor-1'] }, known), 1);
  assert.strictEqual(countNew({ chapters, readSlugs: ['thor-2'] }, known), 0);
});

test('a series saved elsewhere starts counting now, and the old format still works', async () => {
  const store = memoryStore();
  assert.strictEqual(countNew({ chapters: issues(1, 2), readSlugs: [] }, await loadKnown(store, 'thor', issues(1, 2))), 0);
  store.data.set('seen_chapters_hulk', JSON.stringify(['thor-1']));
  assert.strictEqual(countNew({ chapters: issues(1, 2), readSlugs: [] }, await loadKnown(store, 'hulk', issues(1, 2))), 1);
});

test('issue labels', () => {
  assert.strictEqual(issueLabel('Avengers: Armageddon #5'), '#5');
  assert.strictEqual(issueLabel('Nightwing #142 - Bad Seeds Tie In'), '#142');
  assert.strictEqual(issueLabel('#1 – #16 · Parte 2'), 'Parte 2');
  assert.strictEqual(issueLabel('#7 – #13'), '#7 – #13');
  assert.strictEqual(issueLabel('The War (TPB)'), 'The War (TPB)');
});

test('release dates in every form the site uses', () => {
  const now = new Date(2026, 11, 30);
  assert.strictEqual(releaseLabel('10 horas ago', now), 'hace 10 h');
  assert.strictEqual(releaseLabel('1 día ago', now), 'hace 1 día');
  assert.strictEqual(releaseLabel('26 de diciembre de 2026', now), '26 dic');
  assert.strictEqual(releaseLabel('9 de octubre de 2025', now), '9 oct 2025');
  assert.strictEqual(releaseLabel('2026-12-02 11:59:46', now), '2 dic');
  assert.strictEqual(releaseLabel('', now), '');
});

test('the catalog is ordered except when searching by text', async (t) => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url);
    return new Response(`<div class="page-item-detail"><div class="post-title"><a href="https://marmota.me/comic/thor/">Thor</a></div>
      <div class="chapter-item"><span class="chapter"><a href="#">Thor #802</a></span><span class="post-on"><a title="10 horas ago"></a></span></div>
      <div class="chapter-item"><span class="chapter"><a href="#">Thor #801</a></span><span class="post-on">2 de mayo de 2026</span></div></div>`);
  });
  const { items } = await searchCatalog({ page: 2, order: 'new-manga' });
  assert.deepStrictEqual(items[0].latest, { title: 'Thor #802', date: '10 horas ago' });
  await searchCatalog({ filter: 'genre[]=dc-comics' });
  await searchCatalog({ q: 'thor' });
  assert.match(urls[0], /\/comic\/page\/2\/\?m_orderby=new-manga$/);
  assert.match(urls[1], /genre\[\]=dc-comics&m_orderby=latest$/);
  assert.doesNotMatch(urls[2], /m_orderby/);
});
