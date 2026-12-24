// Pure game rules: no DOM, so they can be tested in Node.
export const N = 8;
export const COLORS = 6;
export const MATERIALS = 7;
export const MAX_GLOW = 8;
const GRACE = 2; // placements without a line before the glow goes out

const S = (weight, ...rows) => {
  const cells = [];
  rows.forEach((r, y) => [...r].forEach((c, x) => c === '#' && cells.push([x, y])));
  return { weight, cells, w: Math.max(...rows.map((r) => r.length)), h: rows.length };
};
export const SHAPES = [
  S(2, '#'), S(3, '##'), S(3, '#', '#'),
  S(4, '###'), S(4, '#', '#', '#'),
  S(4, '####'), S(4, '#', '#', '#', '#'),
  S(2, '#####'), S(2, '#', '#', '#', '#', '#'),
  S(6, '##', '##'), S(4, '###', '###'), S(4, '##', '##', '##'), S(2, '###', '###', '###'),
  S(2, '#.', '##'), S(2, '.#', '##'), S(2, '##', '#.'), S(2, '##', '.#'),
  S(2, '#..', '###'), S(2, '..#', '###'), S(2, '###', '#..'), S(2, '###', '..#'),
  S(2, '#.', '#.', '##'), S(2, '.#', '.#', '##'), S(2, '##', '#.', '#.'), S(2, '##', '.#', '.#'),
  S(2, '.#.', '###'), S(2, '###', '.#.'), S(2, '#.', '##', '#.'), S(2, '.#', '##', '.#'),
  S(2, '##.', '.##'), S(2, '.##', '##.'), S(2, '#.', '##', '.#'), S(2, '.#', '##', '#.'),
  S(1, '#..', '#..', '###'), S(1, '..#', '..#', '###'), S(1, '###', '#..', '#..'), S(1, '###', '..#', '..#'),
];
const TOTAL = SHAPES.reduce((a, s) => a + s.weight, 0);

export const canPlace = (b, s, x, y) =>
  x >= 0 && y >= 0 && x + s.w <= N && y + s.h <= N &&
  s.cells.every(([cx, cy]) => !b[(y + cy) * N + x + cx]);

export function fits(b, s) {
  for (let y = 0; y <= N - s.h; y++) for (let x = 0; x <= N - s.w; x++) if (canPlace(b, s, x, y)) return true;
  return false;
}

/** Board after placing, plus the rows, columns and cells that clear. */
export function drop(b, s, x, y, color = 1) {
  const board = b.slice();
  for (const [cx, cy] of s.cells) board[(y + cy) * N + x + cx] = color;
  const rows = [], cols = [];
  for (let i = 0; i < N; i++) {
    let r = true, c = true;
    for (let j = 0; j < N; j++) { r &&= !!board[i * N + j]; c &&= !!board[j * N + i]; }
    if (r) rows.push(i);
    if (c) cols.push(i);
  }
  const full = board.slice();
  const cleared = [];
  for (let i = 0; i < N * N; i++) {
    if (rows.includes((i / N) | 0) || cols.includes(i % N)) { cleared.push(i); board[i] = 0; }
  }
  return { board, full, rows, cols, cleared, lines: rows.length + cols.length };
}

const count = (b) => b.reduce((a, v) => a + (v ? 1 : 0), 0);
function* moves(b, s) {
  for (let y = 0; y <= N - s.h; y++) for (let x = 0; x <= N - s.w; x++) if (canPlace(b, s, x, y)) yield drop(b, s, x, y).board;
}

/** Can all shapes be placed in some order? The search is capped, so a "no" may be a "too hard to find". */
export function solvable(b, shapes, budget = { n: 3000 }) {
  if (!shapes.length) return true;
  for (let i = 0; i < shapes.length; i++) {
    const rest = shapes.filter((_, j) => j !== i);
    for (const next of moves(b, shapes[i])) {
      if (budget.n-- <= 0) return false;
      if (solvable(next, rest, budget)) return true;
    }
  }
  return false;
}

/** Tidiest ending a careful player could reach with these shapes (small beam search), with its steps. */
export function tidiest(b, shapes, width = 6) {
  let beam = [{ b, rest: shapes.map((_, i) => i), c: Infinity, steps: [] }];
  for (let k = 0; k < shapes.length; k++) {
    const next = [];
    for (const st of beam) for (const i of st.rest) {
      const s = shapes[i];
      for (let y = 0; y <= N - s.h; y++) for (let x = 0; x <= N - s.w; x++) {
        if (!canPlace(st.b, s, x, y)) continue;
        const nb = drop(st.b, s, x, y).board;
        next.push({ b: nb, rest: st.rest.filter((j) => j !== i), c: count(nb), steps: [...st.steps, { i, x, y }] });
      }
    }
    if (!next.length) return { c: Infinity, steps: [] };
    beam = next.sort((p, q) => p.c - q.c).slice(0, width);
    if (!beam[0].c) return beam[0]; // swept early; the rest go on a bare board
  }
  return beam[0];
}

const SWEEP_MAX = 44;
// Help starts generous and fades a little as the score grows.
const sweepChance = (score) => 0.65 - 0.15 * Math.min(1, score / 25000);

/** Three pieces that can sweep the board, or tidy it as much as possible, so sweeping is a real goal. */
export function sweepSet(board, rng = Math.random) {
  let beam = [{ b: board, set: [] }];
  for (let k = 0; k < 3; k++) {
    const next = [];
    for (const st of beam) SHAPES.forEach((s, i) => {
      if (st.set.includes(i)) return; // keep the set varied
      for (const b of moves(st.b, s)) next.push({ b, set: [...st.set, i], c: count(b) + rng() * 3 });
    });
    if (!next.length) return null;
    beam = next.sort((p, q) => p.c - q.c).slice(0, 5);
    const done = beam.find((n) => !count(n.b));
    if (done) {
      while (done.set.length < 3) done.set.push(Math.floor(rng() * SHAPES.length)); // fits a bare board
      return done.set.map((v) => [rng(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
    }
  }
  return beam[0].set; // no sweep yet, but this set brings one closer
}

export function deal(board, rng = Math.random, score = 0) {
  const pick = () => {
    let r = rng() * TOTAL;
    return Math.max(0, SHAPES.findIndex((s) => (r -= s.weight) < 0));
  };
  const trio = () => {
    for (let i = 0; i < 40; i++) {
      const t = [pick(), pick(), pick()];
      if (solvable(board, t.map((k) => SHAPES[k]))) return t;
    }
    return [0, 0, 0]; // single blocks always fit
  };
  const filled = count(board);
  const best = (filled > 0 && filled <= SWEEP_MAX && rng() < sweepChance(score) && sweepSet(board, rng)) || trio();
  return best.map((shape) => ({ shape, color: 1 + Math.floor(rng() * COLORS) }));
}

export function newGame(rng = Math.random, useShelf = false) {
  const board = Array(N * N).fill(0);
  return { board, tray: deal(board, rng), shelf: null, useShelf, score: 0, glow: 0, quiet: 0, material: 0, benches: 0, over: false };
}

const settle = (g, rng) => {
  if (g.tray.every((p) => !p)) g.tray = deal(g.board, rng, g.score);
  g.over = isOver(g);
  return g;
};

export function isOver(g) {
  const left = g.tray.filter(Boolean);
  if ([...left, g.shelf].some((p) => p && fits(g.board, SHAPES[p.shape]))) return false;
  return !(g.useShelf && !g.shelf && left.length === 1); // shelving the last piece still brings a new set
}

/** slot 0-2 is the tray, 3 the shelf. Returns null for an illegal move. */
export function play(g, slot, x, y, rng = Math.random) {
  const piece = slot === 3 ? g.shelf : g.tray[slot];
  if (!piece || g.over || !canPlace(g.board, SHAPES[piece.shape], x, y)) return null;
  const s = SHAPES[piece.shape];
  const r = drop(g.board, s, x, y, piece.color);
  const n = { ...g, board: r.board, tray: g.tray.slice() };
  if (slot === 3) n.shelf = null; else n.tray[slot] = null;
  let gained = s.cells.length;
  if (r.lines) {
    n.glow = Math.min(MAX_GLOW, g.glow + r.lines);
    n.quiet = 0;
    gained += 5 * r.lines * (r.lines + 1) * n.glow;
  } else if (g.glow && ++n.quiet > GRACE) { n.glow = 0; n.quiet = 0; }
  const swept = r.lines > 0 && r.board.every((c) => !c);
  if (swept) { gained += 250; n.benches++; n.material = (g.material + 1) % MATERIALS; }
  n.score += gained;
  return { state: settle(n, rng), gained, swept, piece, ...r, board: undefined };
}

export function shelve(g, slot, rng = Math.random) {
  if (!g.useShelf || g.over || g.shelf || slot > 2 || !g.tray[slot]) return null;
  const n = { ...g, tray: g.tray.slice(), shelf: g.tray[slot] };
  n.tray[slot] = null;
  return settle(n, rng);
}

/** Guards against damaged or outdated saves. */
export function validSave(g) {
  const piece = (p) => p === null || (p && SHAPES[p.shape] && p.color >= 1 && p.color <= COLORS);
  return !!g && Array.isArray(g.board) && g.board.length === N * N &&
    g.board.every((c) => Number.isInteger(c) && c >= 0 && c <= COLORS) &&
    Array.isArray(g.tray) && g.tray.length === 3 && g.tray.every(piece) && piece(g.shelf) &&
    [g.score, g.glow, g.quiet, g.benches].every((v) => Number.isInteger(v) && v >= 0) &&
    g.material >= 0 && g.material < MATERIALS;
}
