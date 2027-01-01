import test from 'node:test';
import assert from 'node:assert';
import { createDownloadQueue, downloadOptions, downloadPercent } from '../src/downloadQueue.js';

const series = { slug: 'flash', title: 'Flash' };
const chapters = (n) => Array.from({ length: n }, (_, i) => ({ slug: `n${i + 1}`, title: `#${i + 1}` }));
const tick = () => new Promise((resolve) => setImmediate(resolve));

// Downloads advance only when the test says so.
function setup(keep = () => {}) {
  const started = [];
  const saved = [];
  const queue = createDownloadQueue(
    (_, chapter, onProgress) =>
      new Promise((resolve, reject) =>
        started.push({
          slug: chapter.slug,
          page(done, total) {
            try {
              onProgress(done, total);
            } catch (e) {
              reject(e);
            }
          },
          finish: resolve,
          fail: () => reject(new Error('offline')),
        })
      ),
    () => saved.push(started.at(-1).slug),
    keep
  );
  const state = () => queue.getItems().map((i) => `${i.chapter.slug}:${i.status}`);
  return { queue, started, saved, state };
}

test('downloads one chapter at a time, in order, reporting its progress', async () => {
  const { queue, started, saved, state } = setup();
  queue.add(series, chapters(2));
  assert.deepStrictEqual(state(), ['n1:downloading', 'n2:queued']);
  started[0].page(5, 20);
  assert.strictEqual(downloadPercent(queue.find('flash', 'n1')), 25);
  assert.strictEqual(downloadPercent(queue.find('flash', 'n2')), 0);
  started[0].finish();
  await tick();
  assert.deepStrictEqual(saved, ['n1']);
  assert.deepStrictEqual(state(), ['n2:downloading']);
  started[1].finish();
  await tick();
  assert.deepStrictEqual(state(), []);
});

test('asking again for a chapter does not queue it twice', () => {
  const { queue, state } = setup();
  queue.add(series, chapters(1));
  queue.add(series, chapters(2));
  assert.deepStrictEqual(state(), ['n1:downloading', 'n2:queued']);
});

test('a failed chapter does not stop the rest and can be retried', async () => {
  const { queue, started, state } = setup();
  queue.add(series, chapters(2));
  started[0].fail();
  await tick();
  assert.deepStrictEqual(state(), ['n1:failed', 'n2:downloading']);
  queue.retryFailed();
  assert.deepStrictEqual(state(), ['n1:queued', 'n2:downloading']);
  started[1].finish();
  await tick();
  assert.deepStrictEqual(state(), ['n1:downloading']);
});

test('cancelling stops the current download and moves on', async () => {
  const { queue, started, saved, state } = setup();
  queue.add(series, chapters(3));
  queue.cancel('flash/n1');
  queue.cancel('flash/n2');
  started[0].page(1, 20);
  await tick();
  assert.deepStrictEqual(started.map((s) => s.slug), ['n1', 'n3']);
  assert.deepStrictEqual(state(), ['n3:downloading']);
  assert.deepStrictEqual(saved, []);
});

test('a chapter cancelled and asked again starts over after the old download stops', async () => {
  const { queue, started, state } = setup();
  queue.add(series, chapters(1));
  queue.cancel('flash/n1');
  queue.add(series, chapters(1));
  assert.strictEqual(started.length, 1);
  started[0].page(1, 20);
  await tick();
  assert.strictEqual(started.length, 2);
  assert.deepStrictEqual(state(), ['n1:downloading']);
});

test('what is left survives closing the app, including what failed', async () => {
  let kept;
  let writes = 0;
  const first = setup((pending) => {
    kept = JSON.parse(JSON.stringify(pending));
    writes++;
  });
  first.queue.add(series, chapters(4));
  first.started[0].finish();
  await tick();
  first.started[1].fail();
  await tick();
  first.queue.cancel('flash/n4');
  const before = writes;
  first.started[2].page(3, 20);
  assert.strictEqual(writes, before); // not on every page

  const second = setup();
  second.queue.restore(kept);
  assert.deepStrictEqual(second.state(), ['n2:downloading', 'n3:queued']);
});

test('the queue goes on when it cannot be written down', async () => {
  const { queue, started, state } = setup(() => {
    throw new Error('disk full');
  });
  queue.add(series, chapters(2));
  started[0].finish();
  await tick();
  assert.deepStrictEqual(state(), ['n2:downloading']);
});

test('cancelling a series leaves the others', () => {
  const { queue, state } = setup();
  queue.add(series, chapters(2));
  queue.add({ slug: 'thor' }, [{ slug: 't1' }]);
  queue.cancelSeries('flash');
  assert.deepStrictEqual(state(), ['t1:queued']);
});

test('the next issues are counted from the current one, skipping read and downloaded ones', () => {
  const options = downloadOptions({ chapters: chapters(12), readSlugs: ['n2', 'n5'], from: 3, skip: new Set(['n4', 'n12']) });
  const slugs = Object.fromEntries(options.map((o) => [o.key, o.chapters.map((ch) => ch.slug).join(' ')]));
  assert.deepStrictEqual(slugs, {
    next1: 'n6',
    next5: 'n6 n7 n8 n9 n10',
    unread: 'n1 n3 n6 n7 n8 n9 n10 n11',
    all: 'n1 n2 n3 n5 n6 n7 n8 n9 n10 n11',
  });
});

test('only offers what is left to download', () => {
  const all = chapters(3);
  const readSlugs = all.map((ch) => ch.slug);
  assert.deepStrictEqual(downloadOptions({ chapters: all, readSlugs, from: -1, skip: new Set() }).map((o) => o.key), ['all']);
  assert.deepStrictEqual(downloadOptions({ chapters: all, readSlugs: [], from: 0, skip: new Set(readSlugs) }), []);
});
