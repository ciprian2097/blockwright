import { N, SHAPES, canPlace, drop, isOver, newGame, play as move, shelve, validSave } from './core.js';
import { MATS, sprite, drawMark, warm } from './materials.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('blockwright.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('blockwright.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const canvas = $('stage'), x = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const settings = { sfxOn: true, sfx: 80, musicOn: true, music: 50, mode: 'easy', voice: true, haptics: true, shelf: false, ...store.get('settings', {}) };
let best = store.get('best', 0);
// Remembers the record to beat, so "New best!" survives closing the game.
const fresh = (mode = settings.mode) => ({ ...newGame(Math.random, settings.shelf, mode), toBeat: best });
let saved = store.get('game', null);
let game = validSave(saved) ? { ...saved, useShelf: settings.shelf, mode: saved.mode ?? settings.mode } : fresh();
let shake = null, dealt = -1e4, landed = null;
let L = {}, drag = null, fx = [], raf = 0, shown = game.score;

/* ---------- layout ---------- */
function layout() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  if (!r.width || !r.height) return;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  const W = r.width, H = r.height, snap = (v) => Math.round(v * dpr) / dpr;
  // score (0.24) + board (1) + tray (0.36) + gaps; blocks are whole device pixels so joins never show gaps
  const cell = Math.floor((Math.min(W - 28, (H - 60) / 1.6, 560) / N) * dpr) / dpr, B = cell * N;
  const free = Math.max(0, H - B * 1.6 - 60), top = 6 + free * 0.25;
  L = { W, H, dpr, B, cell, bx: snap((W - B) / 2), by: snap(top + B * 0.24 + 14), head: B * 0.24, ty: 0, th: B * 0.36 };
  L.ty = L.by + B + 14 + free * 0.3;
  kick();
}
export const metrics = () => ({ ...L, slots: [0, 1, 2, 3].map(slotBox) }); // for the browser tests
// A shelved piece stays reachable even if the shelf is switched off.
const slots = () => (game.useShelf || game.shelf ? 4 : 3);
const slotBox = (i) => {
  const n = slots(), gap = L.B * 0.025, w = (L.B - (n - 1) * gap) / n;
  return { x: L.bx + i * (w + gap), y: L.ty, w, h: L.th };
};
const pieceAt = (i) => (i === 3 ? game.shelf : game.tray[i]);

/* ---------- drawing ---------- */
const snap = (v) => Math.round(v * L.dpr) / L.dpr;
function drawPiece(p, px, py, size, alpha = 1, shadow = 0, mat = game.material) {
  const c = Math.max(1, Math.round(size * L.dpr)) / L.dpr, s = SHAPES[p.shape];
  const ox = snap(px + ((size - c) * s.w) / 2), oy = snap(py + ((size - c) * s.h) / 2);
  x.globalAlpha = alpha;
  if (shadow) { // one soft-edged silhouette under the whole piece
    x.fillStyle = `rgba(0,0,0,${0.3 * alpha})`;
    for (const [cx, cy] of s.cells) { x.beginPath(); x.roundRect(ox + cx * c + shadow, oy + cy * c + shadow * 1.3, c, c, c * 0.13); x.fill(); }
  }
  for (const [cx, cy] of s.cells) x.drawImage(sprite(mat, p.color, c * L.dpr, cx + cy * 3), ox + cx * c, oy + cy * c, c, c);
  x.globalAlpha = 1;
}
function drawScore(m) {
  const cx = L.W / 2;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `600 ${L.head * 0.62}px ${FONT}`;
  x.fillText(Math.round(shown).toLocaleString('en'), cx, L.by - 14 - L.head * 0.62, L.B);
  if (game.glow > 1) {
    x.fillStyle = m.accent; x.font = `600 ${Math.max(15, L.head * 0.23)}px ${FONT}`;
    x.fillText(`Combo ×${game.glow}`, cx, L.by - 14 - L.head * 0.14);
  }
}
const popIn = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2); // overshoots a little
// Words by size of the clear. Each list is shuffled and used up before any word returns.
const PRAISE = { 3: ['Great', 'Awesome', 'Excellent', 'Amazing'], 4: ['Excellent', 'Amazing', 'Incredible'], 5: ['Incredible', 'Unbelievable'] };
const VOICE_REST = { 3: 5, 4: 3, 5: 1 }; // moves of silence needed before the voice speaks again
const bags = {};
let lastWord = '', quietMoves = 99;
function praise(lines) {
  const tier = Math.min(5, lines);
  if (!bags[tier]?.length) bags[tier] = PRAISE[tier].map((w) => [Math.random(), w]).sort((a, b) => a[0] - b[0]).map((w) => w[1]);
  if (bags[tier][0] === lastWord && bags[tier].length > 1) bags[tier].push(bags[tier].shift());
  return (lastWord = bags[tier].shift());
}
const FONT = 'Fredoka, ui-rounded, system-ui, sans-serif';

function draw(now) {
  const m = MATS[game.material], { cell, bx, by, B } = L;
  x.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); x.clearRect(0, 0, L.W, L.H);
  const jolt = shake && now < shake.t0 + 320 ? shake.power * (1 - (now - shake.t0) / 320) : 0;
  if (jolt > 0) x.translate(Math.sin(now / 14) * jolt, Math.cos(now / 19) * jolt); else shake = null;
  drawScore(m);
  x.fillStyle = m.board; x.beginPath(); x.roundRect(bx - 7, by - 7, B + 14, B + 14, 16); x.fill();
  const land = landing(), target = land.spot;
  const hit = target ? drop(game.board, SHAPES[drag.piece.shape], target.x, target.y, drag.piece.color) : null;
  const hot = new Set(hit?.cleared);
  for (let i = 0; i < N * N; i++) {
    const px = bx + (i % N) * cell, py = by + ((i / N) | 0) * cell;
    x.fillStyle = m.cell; x.beginPath(); x.roundRect(px + 1, py + 1, cell - 2, cell - 2, cell * 0.13); x.fill();
    if (game.board[i]) {
      x.globalAlpha = game.over ? 0.35 : 1;
      x.drawImage(sprite(game.material, hot.has(i) ? drag.piece.color : game.board[i], cell * L.dpr, (i % N) + ((i / N) | 0) * 3), px, py, cell, cell);
      x.globalAlpha = 1;
      const q = landed?.cells.has(i) ? 1 - (now - landed.t0) / 240 : 0;
      if (q > 0) { x.fillStyle = `rgba(255,255,255,${q * 0.5})`; x.fillRect(px + 1, py + 1, cell - 2, cell - 2); }
    }
  }
  if (target) drawPiece(drag.piece, bx + target.x * cell, by + target.y * cell, cell, 0.42);
  if (hot.size) { x.fillStyle = 'rgba(255,255,255,.25)'; for (const i of hot) x.fillRect(bx + (i % N) * cell, by + ((i / N) | 0) * cell, cell, cell); }

  for (let i = 0; i < slots(); i++) {
    const s = slotBox(i), p = pieceAt(i);
    if (i === 3) {
      const over = land.hold;
      x.fillStyle = m.board; x.strokeStyle = over ? '#fff' : m.accent; x.lineWidth = over ? 3 : 1.5;
      x.beginPath(); x.roundRect(s.x, s.y, s.w, s.h, 14); x.fill(); x.stroke();
      if (!p || drag?.slot === 3) {
        x.fillStyle = m.accent; x.font = `600 ${Math.max(12, s.w * 0.17)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('Hold', s.x + s.w / 2, s.y + s.h / 2);
      }
    }
    if (!p || drag?.slot === i) continue;
    // Every tray piece uses the same block size, so sizes compare at a glance.
    const sh = SHAPES[p.shape], c = Math.min(cell * 0.52, (slotBox(0).w - 8) / 5, s.h / 5) * (i < 3 ? popIn((now - dealt - i * 70) / 300) : 1);
    if (c < 1) continue;
    const dead = game.over || !anywhere(sh);
    drawPiece(p, s.x + (s.w - sh.w * c) / 2, s.y + (s.h - sh.h * c) / 2, c, dead ? 0.3 : 1, dead ? 0 : c * 0.12);
  }
  drawFx(now);
  if (drag) { const o = dragOrigin();
    drawPiece(drag.piece, o.x, o.y, cell, 1, cell * 0.16); }
}
const anywhere = (s) => { for (let i = 0; i < N * N; i++) if (canPlace(game.board, s, i % N, (i / N) | 0)) return true; return false; };

function drawFx(now) {
  fx = fx.filter((f) => now < f.t0 + f.dur);
  for (const f of fx) {
    const k = (now - f.t0) / f.dur;
    if (k < 0) { if (f.type === 'cell') x.drawImage(sprite(f.mat, f.color, L.cell * L.dpr), f.x, f.y, L.cell, L.cell); continue; }
    if (f.type === 'cell') {
      const s = L.cell * (1 - k), o = (L.cell - s) / 2;
      x.globalAlpha = 1 - k; x.drawImage(sprite(f.mat, f.color, L.cell * L.dpr), f.x + o, f.y + o, s, s);
    } else if (f.type === 'chip') {
      const t = k * f.dur / 1000;
      x.save(); x.globalAlpha = 1 - k; x.translate(f.x + f.vx * t, f.y + f.vy * t + 420 * t * t); x.rotate(f.spin * t);
      x.fillStyle = f.color; x.beginPath(); x.roundRect(-f.s / 2, -f.s / 2, f.s, f.s, f.s * 0.3); x.fill(); x.restore();
    } else if (f.type === 'beam') { // light racing along a cleared line
      x.globalAlpha = (1 - k) * 0.85; x.fillStyle = f.color;
      const len = L.B * Math.min(1, k * 2.2), th = L.cell * (0.75 * (1 - k) + 0.05), mid = (f.i + 0.5) * L.cell;
      if (f.row) x.fillRect(L.bx + (L.B - len) / 2, L.by + mid - th / 2, len, th);
      else x.fillRect(L.bx + mid - th / 2, L.by + (L.B - len) / 2, th, len);
    } else if (f.type === 'text') {
      x.globalAlpha = Math.min(1, (1 - k) * 2.5); x.font = `700 ${f.size * (calm.matches ? 1 : Math.max(0.1, popIn(k * 5)))}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = f.size * 0.22; x.lineJoin = 'round'; x.strokeStyle = MATS[game.material].board;
      x.save(); x.translate(f.x, f.y - (calm.matches ? 0 : 26 * k * k)); x.rotate(f.tilt || 0);
      x.strokeText(f.text, 0, f.size * 0.07, L.W - 30); x.strokeText(f.text, 0, 0, L.W - 30);
      const g = x.createLinearGradient(0, -f.size * 0.4, 0, f.size * 0.4);
      g.addColorStop(0.2, '#fff'); g.addColorStop(1, f.color);
      x.fillStyle = g; x.fillText(f.text, 0, 0, L.W - 30); x.restore();
    } else if (f.type === 'wave') {
      x.save(); x.beginPath(); x.rect(L.bx, L.by, L.B, L.B); x.clip();
      for (let i = 0; i < N * N; i++) {
        const cx = i % N, cy = (i / N) | 0, d = k * 1.6 - (cx + cy) / (2 * N);
        if (d > 0 && d < 0.6) { x.globalAlpha = Math.sin((d / 0.6) * Math.PI); x.drawImage(sprite(f.mat, 1 + ((cx + cy) % 6), L.cell * L.dpr), L.bx + cx * L.cell, L.by + cy * L.cell, L.cell, L.cell); }
      }
      x.restore();
    }
    x.globalAlpha = 1;
  }
}
function frame(now) {
  raf = 0;
  if (!L.B) return;
  shown += (game.score - shown) * 0.18;
  if (Math.abs(game.score - shown) < 0.6) shown = game.score;
  draw(now);
  if (drag || fx.length || shake || now < dealt + 480 || (landed && now < landed.t0 + 240) || shown !== game.score) kick();
}
function kick() { raf ||= requestAnimationFrame(frame); }

/* ---------- dragging ---------- */
const inside = (b, px, py) => px >= b.x && px <= b.x + b.w && py >= b.y - 8 && py <= b.y + b.h + 12;
function dragOrigin() {
  const s = SHAPES[drag.piece.shape];
  return { x: drag.px - (s.w * L.cell) / 2, y: drag.py - drag.lift - (s.h * L.cell) / (drag.lift ? 1 : 2) };
}
function findTarget() {
  const s = SHAPES[drag.piece.shape], o = dragOrigin();
  const fx0 = (o.x - L.bx) / L.cell, fy0 = (o.y - L.by) / L.cell;
  let win = null, d = 0.95; // snap to the nearest legal spot within about a cell
  for (let y = Math.floor(fy0) - 1; y <= fy0 + 1.5; y++) for (let c = Math.floor(fx0) - 1; c <= fx0 + 1.5; c++) {
    const q = Math.hypot(c - fx0, y - fy0);
    if (q < d && canPlace(game.board, s, c, y)) { d = q; win = { x: c, y, off: q }; }
  }
  return win;
}
const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
/** Where the held piece would land: the hold slot, a board spot, or nowhere. */
function landing() {
  if (!drag?.moved) return {};
  const spot = findTarget(), hold = game.useShelf && drag.slot < 3 && !game.shelf && inside(slotBox(3), drag.px, drag.py);
  // The bottom row and the hold slot overlap under a finger; a close board match wins.
  return hold && !(spot && spot.off < 0.5) ? { hold: true } : { spot };
}
canvas.addEventListener('pointerdown', (e) => {
  if (drag || game.over || home.inert === false || (e.button ?? 0) > 0) return;
  const [px, py] = pos(e);
  for (let i = 0; i < slots(); i++) if (pieceAt(i) && inside(slotBox(i), px, py)) {
    drag = { id: e.pointerId, slot: i, piece: pieceAt(i), px, py, sx: px, sy: py, moved: false, lift: e.pointerType === 'mouse' ? 0 : L.cell * 1.1 };
    canvas.setPointerCapture(e.pointerId); audio.play('lift'); kick();
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  [drag.px, drag.py] = pos(e);
  if (Math.hypot(drag.px - drag.sx, drag.py - drag.sy) > 8) drag.moved = true;
  kick();
});
canvas.addEventListener('pointerup', (e) => {
  if (drag?.id !== e.pointerId) return;
  [drag.px, drag.py] = pos(e);
  const d = drag, { hold, spot } = landing();
  drag = null;
  if (hold) {
    game = shelve(game, d.slot); audio.play('shelf'); buzz(10); after();
  } else if (spot) place(d.slot, spot);
  else if (d.moved) audio.play('back');
  kick();
});
canvas.addEventListener('pointercancel', () => { drag = null; kick(); });
addEventListener('contextmenu', (e) => e.preventDefault());

const buzz = (p) => { if (settings.haptics) navigator.vibrate?.(p); };
function place(slot, { x: tx, y: ty }) {
  const mat = game.material, r = move(game, slot, tx, ty);
  if (!r) return;
  game = r.state; $('hint').hidden = true; store.set('seen', true);
  const now = performance.now(), s = SHAPES[r.piece.shape];
  const mx = L.bx + (tx + s.w / 2) * L.cell, my = L.by + (ty + s.h / 2) * L.cell;
  audio.play('place'); buzz(12);
  if (!calm.matches) {
    landed = { t0: now, cells: new Set(s.cells.map(([cx, cy]) => (ty + cy) * N + tx + cx)) };
    if (r.lines > 1 || r.swept) shake = { t0: now, power: Math.min(9, 2 + r.lines * 2) };
    r.rows.forEach((i) => fx.push({ type: 'beam', row: true, i, color: '#fff', t0: now, dur: 380 }));
    r.cols.forEach((i) => fx.push({ type: 'beam', row: false, i, color: '#fff', t0: now, dur: 380 }));
  }
  if (game.tray.every(Boolean)) dealt = calm.matches ? -1e4 : now + 120;
  quietMoves++;
  const word = r.swept ? 'Perfect' : r.lines >= 3 ? praise(r.lines) : r.lines === 2 ? 'Nice' : '';
  if ((r.lines >= 3 || r.swept) && quietMoves > VOICE_REST[r.swept ? 4 : Math.min(5, r.lines)] && audio.say(word)) quietMoves = 0;
  if (r.lines) {
    audio.play('clear', game.glow); buzz([15, 30, 25]);
    for (const i of r.cleared) {
      const cx = L.bx + (i % N) * L.cell, cy = L.by + ((i / N) | 0) * L.cell;
      const t0 = now + (calm.matches ? 0 : Math.hypot(cx + L.cell / 2 - mx, cy + L.cell / 2 - my) * 0.7);
      fx.push({ type: 'cell', mat, color: r.full[i], x: cx, y: cy, t0, dur: 240 });
      if (!calm.matches) for (let k = 0; k < 5; k++) fx.push({ type: 'chip', x: cx + L.cell / 2, y: cy + L.cell / 2, vx: (Math.random() - 0.5) * 240, vy: -Math.random() * 220, spin: Math.random() * 12 - 6, s: L.cell * (0.1 + Math.random() * 0.14), color: MATS[mat].colors[r.full[i] - 1], t0: t0 + 80, dur: 650 });
    }
    const tx2 = Math.max(80, Math.min(L.W - 80, mx));
    if (!r.swept) fx.push({ type: 'text', text: `+${r.gained}`, x: tx2, y: my, size: 30, color: '#fff', t0: now + 60, dur: 1000 });
    if (r.lines > 1 && !r.swept) fx.push({ type: 'text', text: `${word}!`, x: L.W / 2, y: L.by + L.B * (my < L.by + L.B / 2 ? 0.72 : 0.22), size: Math.min(58, (L.W - 40) / ((word.length + 1) * 0.56)), tilt: -0.07, color: MATS[mat].accent, t0: now + 120, dur: 1100 });
  }
  if (r.swept) {
    setTimeout(() => warm((game.material + 1) % MATS.length), 2500);
    audio.setKey(game.material); audio.play('sweep'); buzz([30, 40, 30, 40, 60]);
    if (!calm.matches) fx.push({ type: 'wave', mat: game.material, t0: now + 300, dur: 1100 });
    fx.push({ type: 'text', text: 'Perfect!', x: L.W / 2, y: L.by + L.B * 0.42, size: 66, tilt: -0.07, color: MATS[game.material].accent, t0: now + 450, dur: 1900 });
    fx.push({ type: 'text', text: `+${r.gained}`, x: L.W / 2, y: L.by + L.B * 0.42 + 60, size: 34, color: '#fff', t0: now + 600, dur: 1900 });
  }
  after();
}
function after() {
  if (game.score > best) { best = game.score; store.set('best', best); }
  store.set('game', game);
  paint();
  if (game.over) { audio.play('over'); setTimeout(showOver, 900); }
}
function paint() {
  const m = MATS[game.material], st = document.documentElement.style;
  st.setProperty('--bg1', m.bg[0]); st.setProperty('--bg2', m.bg[1]); st.setProperty('--accent', m.accent); st.setProperty('--panel', m.cell);
  document.querySelector('meta[name=theme-color]').content = m.bg[0];
  $('best').textContent = $('homeBest').querySelector('strong').textContent = best.toLocaleString('en');
  $('homeBest').hidden = !best;
  canvas.setAttribute('aria-label', `Game board. Score ${game.score}.`);
}

/* ---------- home ---------- */
const home = $('home'), mark = $('mark');
let markStart = 0;
function drawHome(now) {
  if (home.inert || document.hidden) return;
  const px = Math.round(mark.clientWidth * Math.min(3, devicePixelRatio || 1));
  if (px) {
    if (mark.width !== px) mark.width = mark.height = px;
    const m = mark.getContext('2d'), t = calm.matches ? 1e4 : now - markStart;
    m.clearRect(0, 0, px, px);
    drawMark(m, px * 0.02, 0, px * 0.94, {
      enter: (i) => popIn(Math.min(1, (t - i * 90) / 420)),
      lift: calm.matches ? 1 : 0.9 + 0.1 * Math.cos(t / 520),
    });
  }
  if (!calm.matches) { cancelAnimationFrame(homeRaf); homeRaf = requestAnimationFrame(drawHome); }
}
let homeRaf = 0;
const inProgress = () => !game.over && game.score > 0;
let reload = false;
const MODE_NAMES = { assisted: 'Assisted', easy: 'Easy', normal: 'Normal' };
function homeButtons() {
  const on = inProgress();
  $('playBtn').textContent = on ? 'Continue' : 'Play';
  $('newBtn').hidden = $('current').hidden = !on; $('homeModes').hidden = on;
  $('current').textContent = `${MODE_NAMES[game.mode] ?? 'Easy'} · ${game.score.toLocaleString('en')}`;
}
function goHome() {
  if (reload) return location.reload();
  $('game').inert = true; home.inert = false; drag = null;
  homeButtons();
  markStart = performance.now(); requestAnimationFrame(drawHome);
}
function goPlay() {
  if (!inProgress()) restart(settings.mode); // deals the first set with the chosen difficulty
  home.inert = true; $('game').inert = false; $('hint').hidden = store.get('seen', false) || game.score > 0;
  dealt = calm.matches ? -1e4 : performance.now(); kick();
}
$('playBtn').onclick = goPlay;
$('newBtn').onclick = () => askNew(false);

/* ---------- dialogs ---------- */
const open = (id) => { if (!$(id).open) $(id).showModal(); };
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d && d.id !== 'over') d.close(); }));
function showOver() {
  if (!game.over || !home.inert) return;
  const record = game.score > (game.toBeat ?? 0) && game.score > 0;
  $('overTitle').textContent = record ? 'New best!' : 'Game over';
  $('overScore').textContent = game.score.toLocaleString('en');
  $('overInfo').textContent = record ? '' : `Best ${best.toLocaleString('en')}`;
  open('over');
}
function restart(mode = game.mode) { // same difficulty unless a new one was picked
  game = fresh(mode); shown = 0; fx = []; landed = shake = null; dealt = calm.matches ? -1e4 : performance.now();
  audio.setKey(0); after(); kick();
}
$('again').onclick = () => { $('over').close(); restart(); };
$('overHome').onclick = () => { $('over').close(); goHome(); };
$('over').addEventListener('cancel', (e) => e.preventDefault());
function openMenu(paused) {
  $('setTitle').textContent = paused ? 'Paused' : 'Settings'; $('resume').textContent = paused ? 'Resume' : 'Done';
  $('pauseOnly').hidden = $('toHome').hidden = !paused;
  drag = null; open('settings');
}
$('gear').onclick = () => openMenu(true);
$('homeGear').onclick = () => openMenu(false);
$('pauseHelp').onclick = () => open('help');
// These sit on top of the menu, so backing out returns to it.
$('toHome').onclick = () => { if (inProgress()) open('leave'); else { $('settings').close(); goHome(); } };
// Leaving ends the game. Continue is only for games cut short by closing the app.
$('leaveYes').onclick = () => { $('leave').close(); $('settings').close(); restart(); goHome(); };
function askNew(restarting) {
  $('confirmTitle').textContent = restarting ? 'Restart?' : 'New game'; $('confirmYes').textContent = restarting ? 'Restart' : 'Start';
  $('newModes').hidden = restarting; open('confirm');
}
$('homeHelp').onclick = () => open('help');
$('restart').onclick = () => { if (inProgress()) askNew(true); else { $('settings').close(); restart(); } };
$('confirmYes').onclick = () => { $('confirm').close(); $('settings').close(); if (home.inert) restart(); else { game = { ...game, over: true }; goPlay(); } };
function applySettings(save = true) {
  for (const k of ['sfx', 'music']) { $(k).value = settings[k]; $(k + 'On').checked = settings[k + 'On']; $(k).disabled = !settings[k + 'On']; }
  $('haptics').checked = settings.haptics; $('voice').checked = settings.voice;
  document.querySelectorAll('.modes input').forEach((o) => { o.checked = o.value === settings.mode; }); $('shelf').checked = settings.shelf;
  audio.setLevels({ sfx: settings.sfxOn ? settings.sfx / 100 : 0, voice: settings.voice, music: settings.musicOn ? settings.music / 100 : 0 });
  if (save) store.set('settings', settings);
}
for (const k of ['sfx', 'music']) {
  $(k).oninput = () => { settings[k] = +$(k).value; applySettings(); };
  $(k + 'On').onchange = () => { settings[k + 'On'] = $(k + 'On').checked; applySettings(); };
}
$('sfx').onchange = () => audio.play('place');
// Only chooses the mode of the next game; a running game keeps its own.
document.querySelectorAll('.modes input').forEach((o) => {
  o.onchange = () => { settings.mode = o.value; applySettings(); };
});
$('voice').onchange = () => { settings.voice = $('voice').checked; applySettings(); };
$('haptics').onchange = () => { settings.haptics = $('haptics').checked; applySettings(); buzz(20); };
$('shelf').onchange = () => {
  settings.shelf = $('shelf').checked; applySettings();
  game = { ...game, useShelf: settings.shelf }; game.over = isOver(game);
  if (game.over) $('settings').close();
  after(); homeButtons(); kick();
};
$('hapticsRow').hidden = !navigator.vibrate;

/* ---------- lifecycle ---------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let prompt, worker;
addEventListener('gesturestart', (e) => e.preventDefault()); // no pinch zoom on iPhone
$('install').hidden = !ios || standalone;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; $('install').hidden = false; });
$('install').onclick = () => { if (prompt) { prompt.prompt(); prompt = null; $('install').hidden = true; } else open('installHelp'); };
for (const ev of ['pointerdown', 'pointerup', 'keydown']) addEventListener(ev, () => audio.unlock(), { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { audio.pause(); drag = null; } else { audio.unlock(); kick(); drawHome(performance.now()); worker?.update().catch(() => {}); } });
new ResizeObserver(layout).observe(canvas);
audio.setKey(game.material); applySettings(false); paint(); layout();
document.fonts?.ready.then(kick);
setTimeout(() => warm((game.material + 1) % MATS.length), 1500);
goHome();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const updating = !window.firstVisit; // registered in index.html
  $('saving').hidden = updating;
  // The worker is only active once every file is stored on the phone.
  navigator.serviceWorker.ready.then((w) => { worker = w; $('offline').hidden = false; $('saving').textContent = 'Ready to play offline'; });
  navigator.storage?.persist?.().catch(() => {}); // ask the phone not to clear the game to save space
  // A new version waits until the player is on the home screen, never mid-game.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updating) return;
    if (home.inert || document.querySelector('dialog[open]')) reload = true; else location.reload();
  });
}
