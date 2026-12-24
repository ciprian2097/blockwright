import test from 'node:test';
import assert from 'node:assert/strict';
import { N, SHAPES, MATERIALS, canPlace, drop, deal, newGame, play, shelve, isOver, solvable, validSave, pack, put, MODES, housed } from '../public/js/core.js';

const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const idx = (w, h) => SHAPES.findIndex((s) => s.w === w && s.h === h && s.cells.length === w * h);
const p = (shape) => ({ shape, color: 1 });
const game = (o) => ({ ...newGame(seeded(1), true), ...o });

test('pieces stay in bounds and never overlap', () => {
  const b = Array(64).fill(0); b[0] = 1;
  const sq = SHAPES[idx(2, 2)];
  assert.equal(canPlace(b, sq, 0, 0), false);
  assert.equal(canPlace(b, sq, 1, 0), true);
  assert.equal(canPlace(b, sq, 7, 0), false);
  assert.equal(canPlace(b, sq, -1, 3), false);
});

test('a crossing row and column clear together', () => {
  const b = Array(64).fill(0);
  for (let i = 1; i < N; i++) { b[i] = 1; b[i * N] = 1; }
  b[63] = 2;
  const r = drop(b, SHAPES[0], 0, 0);
  assert.equal(r.lines, 2);
  assert.equal(r.cleared.length, 15);
  assert.equal(r.board[63], 2);
});

test('sweeping the board changes material, and the materials wrap', () => {
  const b = Array(64).fill(0);
  for (let i = 1; i < N; i++) b[i] = 1;
  const r = play(game({ board: b, tray: [p(0), p(0), p(0)], material: MATERIALS - 1 }), 0, 0, 0);
  assert.equal(r.swept, true);
  assert.equal(r.state.material, 0);
  assert.equal(r.state.benches, 1);
  assert.equal(r.gained, 1 + 10 + 250);
});

test('glow survives two quiet moves and goes out on the third', () => {
  let g = game({ glow: 3, tray: [p(0), p(0), p(0)] });
  g = play(g, 0, 0, 0).state; g = play(g, 1, 2, 0).state;
  assert.equal(g.glow, 3);
  assert.equal(play(g, 2, 4, 0).state.glow, 0);
});

test('the shelf holds one piece and refills an emptied tray', () => {
  const g = shelve(game({ tray: [null, p(3), null] }), 1);
  assert.equal(g.shelf.shape, 3);
  assert.ok(g.tray.every(Boolean));
  assert.equal(shelve(g, 0), null);
});

test('the game ends only when nothing can be done', () => {
  const b = Array.from({ length: 64 }, (_, i) => ((i % N) + ((i / N) | 0)) % 2);
  const sq = p(idx(2, 2));
  assert.equal(isOver(game({ board: b, tray: [sq, sq, null] })), true);
  assert.equal(isOver(game({ board: b, tray: [sq, null, null] })), false);
  assert.equal(isOver(game({ board: b, tray: [sq, null, null], shelf: sq })), true);
  assert.equal(isOver(game({ board: b, tray: [sq, sq, p(0)] })), false);
});

test('without the shelf, a last piece that does not fit ends the game', () => {
  const b = Array.from({ length: 64 }, (_, i) => ((i % N) + ((i / N) | 0)) % 2);
  const g = game({ board: b, tray: [p(idx(2, 2)), null, null], useShelf: false });
  assert.equal(isOver(g), true);
  assert.equal(shelve(g, 0), null);
});

test('every dealt set can be placed', () => {
  const rng = seeded(7);
  for (let k = 0; k < 60; k++) {
    const b = Array.from({ length: 64 }, () => (rng() < 0.5 ? 1 : 0));
    for (let i = 0; i < N; i++) { b[i * N + i] = 0; b[i * N + ((i + 3) % N)] = 0; }
    assert.ok(solvable(pack(b), deal(b, rng, MODES[k % 3]).map((q) => q.shape), { n: 1e6 }));
  }
});

test('damaged saves are rejected', () => {
  assert.ok(validSave(JSON.parse(JSON.stringify(newGame()))));
  assert.equal(validSave(null), false);
  assert.equal(validSave({ ...newGame(), tray: [] }), false);
  assert.equal(validSave({ ...newGame(), board: Array(64).fill(99) }), false);
});

test('sets are varied, with some small pieces but never mostly small', () => {
  const rng = seeded(5), sizes = [];
  for (let k = 0; k < 150; k++) {
    const b = Array.from({ length: 64 }, () => (rng() < (k % 5) * 0.09 ? 1 : 0));
    for (let i = 0; i < N; i++) { b[i * N + i] = 0; b[i * N + ((i + 3) % N)] = 0; }
    const set = deal(b, rng).map((q) => SHAPES[q.shape].cells.length);
    sizes.push(...set);
    if (k % 5 < 3) assert.ok(set.filter((n) => n < 3).length <= 1, String(set));
  }
  const avg = sizes.reduce((a, n) => a + n, 0) / sizes.length;
  const small = sizes.filter((n) => n < 3).length / sizes.length;
  assert.ok(avg >= 3.7, `average ${avg}`);
  assert.ok(small > 0.07 && small < 0.22, `small ${small}`);
});

test('the fast board agrees with the real rules', () => {
  const rng = seeded(9);
  for (let k = 0; k < 3000; k++) {
    const b = Array.from({ length: 64 }, () => (rng() < 0.85 ? 1 : 0));
    const s = SHAPES[k % SHAPES.length], x = Math.floor(rng() * (N - s.w + 1)), y = Math.floor(rng() * (N - s.h + 1));
    for (const [cx, cy] of s.cells) b[(y + cy) * N + x + cx] = 0;
    const piece = Array(64).fill(0);
    for (const [cx, cy] of s.cells) piece[(y + cy) * N + x + cx] = 1;
    const [lo, hi] = pack(piece);
    assert.deepEqual(put(pack(b), { lo, hi }), pack(drop(b, s, x, y).board));
  }
});

test('each mode helps less than the one before', () => {
  const cleared = (mode) => {
    const rng = seeded(21); let total = 0;
    for (let k = 0; k < 200; k++) {
      const b = Array.from({ length: 64 }, (_, i) => (i >= 32 && rng() < 0.7 ? 1 : 0));
      for (let y = 4; y < N; y++) b[y * N + ((k + y) % N)] = 0;
      let best = 0;
      for (const { shape } of deal(b, rng, mode)) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (canPlace(b, SHAPES[shape], x, y)) best = Math.max(best, drop(b, SHAPES[shape], x, y).lines);
      }
      total += best;
    }
    return total;
  };
  const [a, e, n] = MODES.map(cleared);
  assert.ok(a > e && e > n, `${a}, ${e}, ${n}`);
});

test('helpful modes deal pieces that each have a spot of their own', () => {
  // Two gaps to finish and one corner to fill, far apart from each other.
  const board = Array(64).fill(0);
  for (let x = 0; x < 6; x++) board[x] = board[8 + x] = 1;
  for (let x = 2; x < 8; x++) board[5 * 8 + x] = 2;
  for (let x = 3; x < 8; x++) board[7 * 8 + x] = 3;
  for (let i = 0; i < 20; i++) assert.equal(housed(pack(board), deal(board, Math.random, 'assisted').map((p) => p.shape)), 3);
  let two = 0;
  for (let i = 0; i < 40; i++) if (housed(pack(board), deal(board, Math.random, 'easy').map((p) => p.shape)) >= 2) two++;
  assert.equal(two, 40);
});
