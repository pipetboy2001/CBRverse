import test from 'node:test';
import assert from 'node:assert';
import { WHOLE_PAGE, frameFocus, readingSteps, zoneFrame } from '../src/panelMath.js';

const VIEW = [390, 844];
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} != ${b}`);

test('small panels are shown one by one, in the order given', () => {
  const grid = [
    [0, 0, 0.5, 0.5],
    [0.5, 0, 1, 0.5],
    [0, 0.5, 0.5, 1],
    [0.5, 0.5, 1, 1],
  ];
  assert.deepStrictEqual(readingSteps(grid, 1.5), grid);
});

test('a page without panels, or a cover, is a single step', () => {
  assert.deepStrictEqual(readingSteps([], 1.5), [WHOLE_PAGE]);
  assert.deepStrictEqual(readingSteps([[0, 0, 1, 0.5], [0, 0.5, 1, 1]], 1.5, { isCover: true }), [WHOLE_PAGE]);
});

test('the whole page can go before the first panel, but never twice', () => {
  const halves = [[0, 0, 1, 0.4], [0, 0.4, 1, 0.8]];
  assert.deepStrictEqual(readingSteps(halves, 1.5, { pageFirst: true }), [WHOLE_PAGE, ...halves]);
  assert.deepStrictEqual(readingSteps([], 1.5, { pageFirst: true }), [WHOLE_PAGE]);
  assert.deepStrictEqual(readingSteps([WHOLE_PAGE], 1.5, { pageFirst: true }), readingSteps([WHOLE_PAGE], 1.5));
});

test('a big zone is shown whole and then in overlapping parts that cover it', () => {
  const [whole, ...parts] = readingSteps([WHOLE_PAGE], 1.5);
  assert.deepStrictEqual(whole, WHOLE_PAGE);
  assert.strictEqual(parts.length, 4);
  const [a, b, c, d] = parts;
  assert.ok(a[2] > b[0] && a[3] > c[1]);
  assert.deepStrictEqual([a[0], a[1], d[2], d[3]], WHOLE_PAGE);
  // A double page joined in one image: left page, then right page.
  assert.strictEqual(readingSteps([WHOLE_PAGE], 0.77).length, 3);
});

test('in manga the parts of a zone go from right to left, still from top to bottom', () => {
  const [, a, b, c, d] = readingSteps([WHOLE_PAGE], 1.5);
  assert.deepStrictEqual(readingSteps([WHOLE_PAGE], 1.5, { rtl: true }), [WHOLE_PAGE, b, a, d, c]);
});

test('the focus centers the panel and fits it in the view with some margin', () => {
  const ratio = 1.5; // page drawn at 390x585, centered in 390x844
  const zone = [0.5, 0, 1, 0.25];
  const frame = zoneFrame(zone, ratio, ...VIEW);
  close(frame.left, 195);
  close(frame.top, 129.5);
  const { scale, x, y } = frameFocus(frame, ...VIEW);
  assert.ok(scale > 1.7 && scale < 2, `${scale}`);
  // ZoomablePage scales around the center and then translates.
  close((frame.left + frame.width / 2 - 195) * scale + x, 0);
  close((frame.top + frame.height / 2 - 422) * scale + y, 0);
  assert.strictEqual(frameFocus(zoneFrame([0, 0, 0.05, 0.02], ratio, ...VIEW), ...VIEW).scale, 4);
  assert.strictEqual(frameFocus(zoneFrame([0, 0, 1, 0.3], ratio, ...VIEW), ...VIEW).scale, 1);
});
