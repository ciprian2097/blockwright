// Balance check: a greedy bot that also takes a sweep when it sees one plays full games. Games stop at 400 moves. Usage: node tools/simulate.js [games]
import { N, SHAPES, canPlace, drop, newGame, play, tidiest } from '../public/js/core.js';
const holes = (b) => { let p = 0; for (let i = 0; i < 64; i++) { const x = i % N; if (x < 7 && !b[i] !== !b[i + 1]) p++; if (i < 56 && !b[i] !== !b[i + N]) p++; } return p; };
const res = [], sizes = []; let slow = 0;
for (let k = 0; k < (+process.argv[2] || 6); k++) {
  let g = newGame(), n = 0;
  while (!g.over && n < 400) {
    let best = null;
    const live = g.tray.map((p, i) => p && i).filter((i) => i !== null);
    const plan = tidiest(g.board, live.map((i) => SHAPES[g.tray[i].shape]));
    if (plan.c === 0) best = { ...plan.steps[0], i: live[plan.steps[0].i] };
    else
    g.tray.forEach((p, i) => { if (p) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (canPlace(g.board, SHAPES[p.shape], x, y)) {
      const r = drop(g.board, SHAPES[p.shape], x, y), v = holes(r.board) + r.board.filter(Boolean).length;
      if (!best || v < best.v) best = { v, i, x, y };
    } });
    if (!best) break;
    const t = performance.now(); g = play(g, best.i, best.x, best.y).state; slow = Math.max(slow, performance.now() - t); n++;
    if (g.tray.every(Boolean)) sizes.push(...g.tray.map((p) => SHAPES[p.shape].cells.length));
  }
  res.push({ moves: n, score: g.score, sweeps: g.benches });
}
const med = (f) => res.map((r) => r[f]).sort((a, b) => a - b)[res.length >> 1];
console.log({ medianMoves: med('moves'), medianScore: med('score'), medianSweeps: med('sweeps'), movesPerSweep: Math.round(res.reduce((a, r) => a + r.moves, 0) / res.reduce((a, r) => a + r.sweeps, 0)), averagePiece: +(sizes.reduce((a, b) => a + b, 0) / sizes.length).toFixed(2), tinyShare: +(sizes.filter((s) => s < 3).length / sizes.length).toFixed(3), slowestMoveMs: Math.round(slow) });
