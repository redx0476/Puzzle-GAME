import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/logic.js';
const { INK, LEVELS, blend, same, solve, level, daily } = globalThis.Overprint;

const dot = ink => ({ ink, h: 1, w: 1, cells: [[0, 0]] });

test('inks mix where they overlap', () => {
  assert.deepEqual(blend(2, [dot('B'), dot('Y')], [[0, 0], [0, 0]]), [INK.B | INK.Y, 0, 0, 0]);
  assert.deepEqual(blend(2, [dot('B'), dot('B')], [[0, 0], [0, 0]]), [INK.B, 0, 0, 0]);
});

test('a frisket blocks ink whatever the order, and unplaced plates do nothing', () => {
  assert.deepEqual(blend(2, [dot('X'), dot('B')], [[0, 0], [0, 0]]), [0, 0, 0, 0]);
  assert.deepEqual(blend(2, [dot('B'), dot('X')], [[0, 0], [0, 0]]), [0, 0, 0, 0]);
  assert.deepEqual(blend(2, [dot('B'), dot('X')], [[0, 0], null]), [INK.B, 0, 0, 0]);
});

const check = p => {
  assert.ok(same(blend(p.n, p.plates, p.solution), p.target));
  assert.deepEqual(solve(p.n, p.plates, p.target), [p.solution]);
};

LEVELS.forEach((_, i) => test(`level ${i + 1} has exactly one solution`, () => check(level(i))));

test('a year of daily puzzles generates, each with one solution', () => {
  let worst = 0;
  for (let d = 0; d < 365; d++) {
    const t = performance.now();
    const p = daily(new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10));
    worst = Math.max(worst, performance.now() - t);
    check(p);
  }
  console.log(`slowest daily: ${worst.toFixed(0)} ms`);
});

test('daily is the same for the same date', () => {
  assert.equal(daily('2027-01-01'), daily('2027-01-01'));
});
