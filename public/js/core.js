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
  S(1, '#'), S(2, '##'), S(2, '#', '#'),
  S(3, '###'), S(3, '#', '#', '#'),
  S(4, '####'), S(4, '#', '#', '#', '#'),
  S(2, '#####'), S(2, '#', '#', '#', '#', '#'),
  S(6, '##', '##'), S(4, '###', '###'), S(4, '##', '##', '##'), S(2, '###', '###', '###'),
  S(1.5, '#.', '##'), S(1.5, '.#', '##'), S(1.5, '##', '#.'), S(1.5, '##', '.#'),
  S(2, '#..', '###'), S(2, '..#', '###'), S(2, '###', '#..'), S(2, '###', '..#'),
  S(2, '#.', '#.', '##'), S(2, '.#', '.#', '##'), S(2, '##', '#.', '#.'), S(2, '##', '.#', '.#'),
  S(2, '.#.', '###'), S(2, '###', '.#.'), S(2, '#.', '##', '#.'), S(2, '.#', '##', '.#'),
  S(2, '##.', '.##'), S(2, '.##', '##.'), S(2, '#.', '##', '.#'), S(2, '.#', '##', '#.'),
  S(1, '#..', '#..', '###'), S(1, '..#', '..#', '###'), S(1, '###', '#..', '#..'), S(1, '###', '..#', '..#'),
];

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

/* ---------- fast search: the board as two 32-bit halves ---------- */
const PLACES = SHAPES.map((s) => {
  const all = [];
  for (let y = 0; y <= N - s.h; y++) for (let x = 0; x <= N - s.w; x++) {
    let lo = 0, hi = 0;
    for (const [cx, cy] of s.cells) {
      const i = (y + cy) * N + x + cx;
      if (i < 32) lo |= 1 << i; else hi |= 1 << (i - 32);
    }
    all.push({ lo, hi, x, y });
  }
  return all;
});
const ROWS = [0, 1, 2, 3].map((r) => (0xff << (8 * r)) | 0);
const COLS = Array.from({ length: N }, (_, c) => (0x01010101 << c) | 0);
// For every spot: the neighbouring cells on each side, and how many edges touch the wall.
PLACES.forEach((all, k) => all.forEach((p) => {
  const mine = new Set(SHAPES[k].cells.map(([cx, cy]) => (p.y + cy) * N + p.x + cx));
  p.near = []; p.wall = 0; p.edges = 0;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    let lo = 0, hi = 0;
    for (const [cx, cy] of SHAPES[k].cells) {
      const x = p.x + cx + dx, y = p.y + cy + dy, i = y * N + x;
      if (x < 0 || y < 0 || x >= N || y >= N) { p.wall++; p.edges++; } else if (!mine.has(i)) {
        p.edges++;
        if (i < 32) lo |= 1 << i; else hi |= 1 << (i - 32);
      }
    }
    p.near.push(lo, hi);
  }
}));
export const pack = (b) => b.reduce((p, v, i) => { if (v) p[i >> 5] |= 1 << (i & 31); return p; }, [0, 0]);
/** Places a piece and clears full lines. */
export function put([lo, hi], p) {
  lo |= p.lo; hi |= p.hi;
  let a = 0, b = 0;
  for (const m of ROWS) { if ((lo & m) === m) a |= m; if ((hi & m) === m) b |= m; }
  for (const m of COLS) if ((lo & m) === m && (hi & m) === m) { a |= m; b |= m; }
  return [lo & ~a, hi & ~b];
}
const open = (b, i) => PLACES[i].filter((p) => !(p.lo & b[0]) && !(p.hi & b[1]));
const bits = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };
const count = (b) => bits(b[0]) + bits(b[1]);
/** Edges between full and empty spots: low means a tidy board with room for big pieces. */
const rough = ([lo, hi]) => bits((lo ^ (lo >>> 1)) & 0x7f7f7f7f) + bits((hi ^ (hi >>> 1)) & 0x7f7f7f7f) +
  bits((lo ^ (lo >>> 8)) & 0x00ffffff) + bits((hi ^ (hi >>> 8)) & 0x00ffffff) + bits(((lo >>> 24) ^ hi) & 0xff);

/** How snugly a piece sits in a spot: 1 means every edge touches a block or the wall. */
function snug(b, p) {
  let n = p.wall;
  for (let d = 0; d < 8; d += 2) n += bits(p.near[d] & b[0]) + bits(p.near[d + 1] & b[1]);
  return n / p.edges;
}
/** Extra worth of clearing several lines with one piece: 1 for two lines, 2 for three. Two crossing lines are 15 blocks. */
const multi = (cleared) => (cleared < 15 ? 0 : cleared < 22 ? 1 : 2);

/** The best use of a piece on its own: blocks it clears, and how snugly it can sit. */
export function bestUse(b, i) {
  let clears = 0, fit = 0;
  const before = count(b) + SHAPES[i].cells.length;
  for (const p of open(b, i)) { clears = Math.max(clears, before - count(put(b, p))); fit = Math.max(fit, snug(b, p)); }
  return { clears, fit };
}

/** Spots where a piece belongs right now: it completes a line there or slots in snugly. */
const GOOD_FIT = 0.8;
export function homes(b, i) {
  const before = count(b) + SHAPES[i].cells.length;
  return open(b, i).filter((p) => count(put(b, p)) < before || snug(b, p) >= GOOD_FIT);
}
/** How many of these pieces have a home at the same time, without needing the same spot. */
export function housed(b, set) {
  const all = set.map((i) => homes(b, i));
  const best = (k, lo, hi) => {
    if (k === set.length) return 0;
    let n = best(k + 1, lo, hi);
    for (const p of all[k]) {
      if (n === set.length - k) break;
      if (!(p.lo & lo) && !(p.hi & hi)) n = Math.max(n, 1 + best(k + 1, lo | p.lo, hi | p.hi));
    }
    return n;
  };
  return best(0, 0, 0);
}

/** Can all shapes (indexes) be placed in some order? The search is capped, so a "no" may be a "too hard to find". */
export function solvable(b, set, budget = { n: 6000 }) {
  if (!set.length) return true;
  for (let i = 0; i < set.length; i++) {
    const rest = set.filter((_, j) => j !== i);
    for (const p of open(b, set[i])) {
      if (budget.n-- <= 0) return false;
      if (solvable(put(b, p), rest, budget)) return true;
    }
  }
  return false;
}

// How often a set is chosen to help. In every mode the set fits the board in at least one order.
const HELP = { assisted: 1, easy: 1, normal: 0.22 };
const EASY_CHANCE = 0.25; // how often one of its three pieces is random
export const MODES = Object.keys(HELP);
const SMALL_CHANCE = 0.42; // share of sets with one small piece (1 or 2 blocks)
const size = (i) => SHAPES[i].cells.length;
const draw = (rng, ok = () => true) => {
  const pool = SHAPES.map((s, i) => i).filter(ok);
  let r = rng() * pool.reduce((a, i) => a + SHAPES[i].weight, 0);
  return pool.find((i) => (r -= SHAPES[i].weight) < 0) ?? pool[0];
};
/** A set worth playing: varied, with at most one tiny piece. */
export const goodSet = (t) => new Set(t).size === 3 && t.filter((i) => size(i) < 3).length <= 1 && t.reduce((a, i) => a + size(i), 0) >= 9;

/** Three pieces (one small at most) that sweep the board or clear as many blocks as possible. */
export function sweepSet(board, rng = Math.random, small = false) {
  let beam = [{ b: pack(board), set: [], placed: 0 }];
  for (let k = 0; k < 3; k++) {
    const next = [];
    let done = null;
    for (const st of beam) SHAPES.forEach((s, i) => {
      if (st.set.includes(i) || (s.cells.length < 3) !== (small && k === 2)) return;
      for (const p of open(st.b, i)) {
        const b = put(st.b, p), left = count(b), placed = st.placed + s.cells.length, n = { b, set: [...st.set, i], placed };
        // Judge by blocks cleared, not blocks left: that would always favour tiny pieces.
        n.c = left - placed + rough(b) * 0.35 + rng() * 3;
        if (!left && (!done || n.c < done.c)) done = n;
        next.push(n);
      }
    });
    if (done) {
      while (done.set.length < 3) {
        const tiny = small && done.set.length === 2;
        done.set.push(draw(rng, (i) => (size(i) < 3) === tiny && !done.set.includes(i)));
      }
      return done.set.map((v) => [rng(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
    }
    if (!next.length) return null;
    beam = next.sort((p, q) => p.c - q.c).slice(0, 6);
  }
  return beam[0].set;
}

/** Three pieces that each have a home of their own on the board right now, and together clear a lot. */
export function perfectSet(board, rng = Math.random) {
  const start = pack(board), full = count(start);
  // What each spot is worth to someone looking at the board now.
  const value = SHAPES.map((s, i) => new Map(open(start, i).map((p) => {
    const cleared = full + s.cells.length - count(put(start, p)), fit = snug(start, p);
    return [p, (cleared || fit >= GOOD_FIT ? 40 : 0) + (cleared ? 6 + cleared * 0.25 + multi(cleared) * 12 : 0) + fit * 10];
  })));
  let beam = [{ b: start, set: [], placed: 0, tiny: 0, sum: 0, lo: 0, hi: 0 }];
  for (let k = 0; k < 3; k++) {
    const next = [];
    for (const st of beam) SHAPES.forEach((s, i) => {
      const n = s.cells.length, tiny = st.tiny + (n < 3 ? 1 : 0);
      if (st.set.includes(i) || tiny > 1) return;
      const taste = n * 0.8 + rng() * 5; // a little chance keeps sets from repeating
      const placed = st.placed + n, had = count(st.b) + n;
      let top = null, second = null; // only a piece's two best spots go on
      for (const p of open(st.b, i)) {
        const b = put(st.b, p), left = count(b);
        const own = !(p.lo & st.lo) && !(p.hi & st.hi) && value[i].get(p); // no two pieces want the same spot
        const sum = st.sum + taste + (own || snug(st.b, p) * 10 + (left < had ? 8 : 0)) + multi(had - left) * 6;
        const v = sum + (placed - left) - rough(b) * 0.5 + (left ? 0 : 20);
        if (!top || v > top.v) { second = top; top = { b, sum, v, p }; } else if (!second || v > second.v) second = { b, sum, v, p };
      }
      for (const t of [top, second]) if (t) next.push({ ...t, set: [...st.set, i], placed, tiny, lo: st.lo | t.p.lo, hi: st.hi | t.p.hi });
    });
    if (!next.length) return null;
    next.sort((p, q) => q.v - p.v);
    // The same pieces in another order lead to the same place: keep each trio once or twice.
    const seen = {};
    beam = next.filter((n) => { const key = [...n.set].sort((a, b) => a - b).join(); return (seen[key] = (seen[key] ?? 0) + 1) <= 2; }).slice(0, 24);
  }
  return beam[0].set.map((v) => [rng(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
}
/** Easy: a perfect set, but now and then one of its pieces is left to chance. */
function easySet(board, rng) {
  const set = perfectSet(board, rng);
  if (!set || rng() >= EASY_CHANCE) return set;
  const k = Math.floor(rng() * 3), b = pack(board);
  for (let n = 0; n < 12; n++) {
    const t = set.slice();
    t[k] = draw(rng, (i) => size(i) > 2);
    if (goodSet(t) && solvable(b, t)) return t;
  }
  return set;
}

export function deal(board, rng = Math.random, mode = 'easy') {
  const packed = pack(board), small = rng() < SMALL_CHANCE;
  const trio = () => {
    for (let i = 0; i < 40; i++) {
      const t = [draw(rng, (k) => (size(k) < 3) === small), draw(rng, (k) => size(k) > 2), draw(rng, (k) => size(k) > 2)]
        .map((v) => [rng(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
      if (goodSet(t) && solvable(packed, t)) return t;
    }
    // Crowded board: build a set piece by piece from whatever still fits.
    const t = [];
    for (let b = packed; t.length < 3;) {
      const roomy = SHAPES.some((q, i) => q.cells.length > 2 && open(b, i).length);
      const next = draw(rng, (i) => open(b, i).length && (!roomy || size(i) > 2));
      t.push(next);
      b = open(b, next).map((p) => put(b, p)).sort((p, q) => count(p) - count(q))[0];
    }
    return t;
  };
  const filled = count(packed);
  const best = (filled > 0 && rng() < HELP[mode] && (mode === 'normal' ? sweepSet(board, rng, small) : mode === 'easy' ? easySet(board, rng) : perfectSet(board, rng))) || trio();
  const first = Math.floor(rng() * COLORS), hop = 1 + Math.floor(rng() * 2);
  return best.map((shape, i) => ({ shape, color: 1 + ((first + i * hop) % COLORS) })); // three different colours
}

export function newGame(rng = Math.random, useShelf = false, mode = 'easy') {
  const board = Array(N * N).fill(0);
  return { board, tray: deal(board, rng, mode), shelf: null, useShelf, mode, score: 0, glow: 0, quiet: 0, streak: 0, material: 0, benches: 0, over: false };
}

const settle = (g, rng) => {
  if (g.tray.every((p) => !p)) g.tray = deal(g.board, rng, HELP[g.mode] ? g.mode : 'easy');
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
    n.streak = (g.streak ?? 0) + 1; // clearing moves in this combo; older saves have none
    gained += 5 * r.lines * (r.lines + 1) * n.glow;
  } else if (g.glow && ++n.quiet > GRACE) { n.glow = 0; n.quiet = 0; n.streak = 0; }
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
    g.material >= 0 && g.material < MATERIALS && (g.streak === undefined || (Number.isInteger(g.streak) && g.streak >= 0));
}

/** Order and spots that sweep the board with these shapes, if there is one. For tools/simulate.js. */
export function findSweep(board, set) {
  let beam = [{ b: pack(board), rest: set.map((_, i) => i), steps: [] }];
  while (beam.length && beam[0].rest.length) {
    const next = [];
    for (const st of beam) for (const i of st.rest) for (const p of open(st.b, set[i])) {
      const b = put(st.b, p), n = { b, rest: st.rest.filter((j) => j !== i), steps: [...st.steps, { i, x: p.x, y: p.y }], c: count(b) };
      if (!n.c) return n.steps;
      next.push(n);
    }
    beam = next.sort((p, q) => p.c - q.c).slice(0, 12);
  }
  return null;
}
