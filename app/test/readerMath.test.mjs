import test from 'node:test';
import assert from 'node:assert';
import { cascadeLayouts, cascadePosition, focalOffset, panScroll } from '../src/readerMath.js';

const chapter = (ci, pages) => [
  ...Array.from({ length: pages }, (_, page) => ({
    type: 'page',
    uri: `${ci}/${page}`,
    ci,
    page,
    last: page === pages - 1,
  })),
  { type: 'end', ci },
];

test('landscape: pages taller than the screen still advance and finish', () => {
  const items = chapter(0, 3);
  const layouts = cascadeLayouts(items, {}, 844, 390); // 1266 px pages, 390 px screen
  const at = (y) => cascadePosition(items, layouts, y, 390);
  assert.deepStrictEqual(at(0), { ci: 0, page: 0, done: false });
  assert.deepStrictEqual(at(1266), { ci: 0, page: 1, done: false });
  assert.deepStrictEqual(at(2532), { ci: 0, page: 2, done: false }); // last page open, its end not seen yet
  assert.deepStrictEqual(at(3798 - 390), { ci: 0, page: 2, done: true });
  assert.deepStrictEqual(at(3798), { ci: 0, page: 2, done: true }); // end card
});

test('resuming at any page reports that page, even when several fit on screen', () => {
  const items = [...chapter(0, 4), ...chapter(1, 2)];
  const ratios = { '0/0': 0.7, '0/1': 0.7, '0/2': 4, '0/3': 0.7 };
  const layouts = cascadeLayouts(items, ratios, 390, 844);
  for (const [i, item] of items.entries()) {
    if (item.type !== 'page') continue;
    const { ci, page } = cascadePosition(items, layouts, layouts[i].offset, 844);
    assert.deepStrictEqual([ci, page], [item.ci, item.page]);
  }
});

test('layouts are contiguous and use the real height once known', () => {
  const layouts = cascadeLayouts(chapter(0, 2), { '0/0': 5 }, 400, 800);
  assert.deepStrictEqual(layouts.map((l) => [l.offset, l.length]), [[0, 2000], [2000, 600], [2600, 800]]);
});

test('zoomed drag follows the finger and reaches past both ends of the list', () => {
  const start = { scroll: 100, y: 0, scale: 2 };
  assert.deepStrictEqual(panScroll(-50, start, 1000), { scroll: 125, y: 0 });
  assert.deepStrictEqual(panScroll(300, start, 1000), { scroll: 0, y: 100 }); // 200 px de lista + 100 de vista
  assert.deepStrictEqual(panScroll(-2000, start, 1000), { scroll: 1000, y: -200 });
});

test('zoom keeps the touched point in place', () => {
  const offset = focalOffset(100, 100, 0, 1, 2.5);
  assert.strictEqual(offset + 100 * 2.5, 100); // point at 100 from the center stays at 100
  const next = focalOffset(100, 130, offset, 2.5, 4); // fingers moved while pinching
  assert.strictEqual(next + 100 * 4, 130);
});
