// Balance check: a bot plays full games, stopping at 400 moves. Slips makes it misjudge spots like a casual player.
// Usage: node tools/simulate.js [games] [assisted|easy|normal] [slips, e.g. 0 or 8]
import { N, SHAPES, canPlace, drop, newGame, play, findSweep, bestUse, pack } from '../public/js/core.js';
import { cheerleader } from '../public/js/praise.js';
const holes = (b) => { let p = 0; for (let i = 0; i < 64; i++) { const x = i % N; if (x < 7 && !b[i] !== !b[i + 1]) p++; if (i < 56 && !b[i] !== !b[i + N]) p++; } return p; };
const mode = process.argv[3] || 'assisted', slips = +process.argv[4] || 0;
const res = [], sizes = [], uses = [], lines = [0, 0, 0, 0, 0, 0, 0]; let slow = 0, cheers = 0;
for (let k = 0; k < (+process.argv[2] || 6); k++) {
  let g = newGame(Math.random, false, mode), n = 0;
  const cheer = cheerleader();
  while (!g.over && n < 400) {
    let best = null;
    const live = g.tray.map((p, i) => p && i).filter((i) => i !== null);
    const plan = !slips && findSweep(g.board, live.map((i) => g.tray[i].shape));
    if (plan) best = { ...plan[0], i: live[plan[0].i] };
    else
    g.tray.forEach((p, i) => { if (p) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (canPlace(g.board, SHAPES[p.shape], x, y)) {
      const r = drop(g.board, SHAPES[p.shape], x, y), v = holes(r.board) + r.board.filter(Boolean).length + Math.random() * slips;
      if (!best || v < best.v) best = { v, i, x, y };
    } });
    if (!best) break;
    const t = performance.now(); const r = play(g, best.i, best.x, best.y); g = r.state; slow = Math.max(slow, performance.now() - t); n++;
    lines[r.lines]++; if (cheer({ ...r, streak: g.streak })) cheers++;
    if (g.tray.every(Boolean)) uses.push(g.tray.map((p) => { const u = bestUse(pack(g.board), p.shape); return { clear: u.clears > 0, good: u.clears > 0 || u.fit >= 0.8 }; }));
    if (g.tray.every(Boolean)) sizes.push(...g.tray.map((p) => SHAPES[p.shape].cells.length));
  }
  res.push({ moves: n, score: g.score, sweeps: g.benches });
}
const med = (f) => res.map((r) => r[f]).sort((a, b) => a - b)[res.length >> 1];
const pct = (f) => Math.round(100 * uses.filter(f).length / uses.length) + '%';
const all = lines.reduce((a, b) => a + b, 0), share = (from) => +(100 * lines.slice(from).reduce((a, b) => a + b, 0) / all).toFixed(1) + '%';
console.log({ mode, movesPerCheer: +(all / cheers).toFixed(1), oneLine: +(100 * lines[1] / all).toFixed(1) + '%', twoOrMore: share(2), threeOrMore: share(3), setsWithInstantClear: pct((s) => s.some((u) => u.clear)), setsAllPiecesFit: pct((s) => s.every((u) => u.good)), slips, shortest: Math.min(...res.map((r) => r.moves)), medianMoves: med('moves'), medianScore: med('score'), medianSweeps: med('sweeps'), movesPerSweep: Math.round(res.reduce((a, r) => a + r.moves, 0) / res.reduce((a, r) => a + r.sweeps, 0)), averagePiece: +(sizes.reduce((a, b) => a + b, 0) / sizes.length).toFixed(2), tinyShare: +(sizes.filter((s) => s < 3).length / sizes.length).toFixed(3), slowestMoveMs: Math.round(slow) });
