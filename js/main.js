import { N, SHAPES, MAX_GLOW, canPlace, drop, newGame, play as move, shelve, validSave } from './core.js';
import { MATS, sprite } from './materials.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('blockwright.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('blockwright.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const canvas = $('stage'), x = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const settings = { sfxOn: true, sfx: 80, musicOn: true, music: 50, haptics: true, ...store.get('settings', {}) };
let best = store.get('best', 0);
let saved = store.get('game', null);
let game = validSave(saved) ? saved : newGame();
let L = {}, drag = null, fx = [], raf = 0, shown = game.score, bestAtStart = best;

/* ---------- layout ---------- */
function layout() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  if (!r.width || !r.height) return;
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  const W = r.width, H = r.height;
  // fanlight (0.36) + gap + board (1) + gap + tray (0.3)
  const B = Math.floor(Math.min(W - 28, (H - 40) / 1.66, 560) / N) * N;
  const free = Math.max(0, H - B * 1.66 - 40), top = 8 + free * 0.3;
  L = { W, H, dpr, B, cell: B / N, bx: (W - B) / 2, by: top + B * 0.36 + 8, fan: B * 0.36, ty: 0, th: B * 0.3 };
  L.ty = L.by + B + 16 + free * 0.35;
  kick();
}
const slotBox = (i) => {
  const gap = L.B * 0.025, w = (L.B - 3 * gap) / 4;
  return { x: L.bx + i * (w + gap), y: L.ty, w, h: L.th };
};
const pieceAt = (i) => (i === 3 ? game.shelf : game.tray[i]);

/* ---------- drawing ---------- */
function drawPiece(p, px, py, cell, mat = game.material, alpha = 1) {
  const sp = sprite(mat, p.color, cell * L.dpr);
  x.globalAlpha = alpha;
  for (const [cx, cy] of SHAPES[p.shape].cells) x.drawImage(sp, px + cx * cell, py + cy * cell, cell, cell);
  x.globalAlpha = 1;
}
function drawFan(m, now) {
  const cx = L.W / 2, cy = L.by - 8, R = L.fan, rx = L.B / 2, hub = 0.5;
  const pane = (a, b, r0, r1) => {
    x.beginPath(); x.ellipse(cx, cy, rx * r1, R * r1, 0, a, b); x.ellipse(cx, cy, rx * r0, R * r0, 0, b, a, true); x.closePath();
  };
  for (let i = 0; i < MAX_GLOW; i++) {
    const a = Math.PI * (1 + i / MAX_GLOW), b = Math.PI * (1 + (i + 1) / MAX_GLOW), lit = i < game.glow;
    pane(a + 0.018, b - 0.018, hub + 0.04, 1);
    const pulse = lit && game.quiet && !calm.matches ? 0.6 + 0.25 * Math.sin(now / 180) : 1;
    x.globalAlpha = lit ? pulse : 1;
    x.fillStyle = lit ? m.colors[i % 6] : m.cell; x.fill();
    if (!lit) { x.fillStyle = 'rgba(255,255,255,.07)'; x.fill(); }
    if (lit) { x.globalAlpha = pulse * 0.35; pane(a + 0.06, b - 0.06, hub + 0.1, 0.8); x.fillStyle = '#fff'; x.fill(); }
    x.globalAlpha = 1;
  }
  x.beginPath(); x.ellipse(cx, cy, rx * hub, R * hub * 1.25, 0, Math.PI, 0); x.closePath(); x.fillStyle = m.bench; x.fill();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = `700 ${R * 0.34}px ${FONT}`;
  x.fillText(Math.round(shown).toLocaleString('en'), cx, cy - R * 0.12, rx * 0.8);
}
const FONT = '"Avenir Next", "Segoe UI", Roboto, system-ui, sans-serif';

function draw(now) {
  const m = MATS[game.material], { cell, bx, by, B } = L;
  x.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); x.clearRect(0, 0, L.W, L.H);
  drawFan(m, now);
  x.fillStyle = m.bench; x.beginPath(); x.roundRect(bx - 6, by - 6, B + 12, B + 12, 8); x.fill();
  const target = drag && drag.moved ? findTarget() : null;
  const hit = target ? drop(game.board, SHAPES[drag.piece.shape], target.x, target.y, drag.piece.color) : null;
  const hot = new Set(hit?.cleared);
  for (let i = 0; i < N * N; i++) {
    const px = bx + (i % N) * cell, py = by + ((i / N) | 0) * cell;
    x.fillStyle = m.cell; x.beginPath(); x.roundRect(px + 1, py + 1, cell - 2, cell - 2, 3); x.fill();
    if (game.board[i]) {
      x.globalAlpha = game.over ? 0.4 : 1;
      x.drawImage(sprite(game.material, hot.has(i) ? drag.piece.color : game.board[i], cell * L.dpr), px, py, cell, cell);
      x.globalAlpha = 1;
    }
  }
  if (target) drawPiece(drag.piece, bx + target.x * cell, by + target.y * cell, cell, game.material, 0.45);
  if (hot.size) { x.fillStyle = 'rgba(255,255,255,.22)'; for (const i of hot) x.fillRect(bx + (i % N) * cell, by + ((i / N) | 0) * cell, cell, cell); }

  for (let i = 0; i < 4; i++) {
    const s = slotBox(i), p = pieceAt(i);
    if (i === 3) {
      const over = drag?.moved && drag.slot < 3 && !game.shelf && inside(s, drag.px, drag.py);
      x.fillStyle = m.bench; x.strokeStyle = over ? '#fff' : m.accent; x.lineWidth = over ? 3 : 1.5;
      x.beginPath(); x.roundRect(s.x, s.y, s.w, s.h, 8); x.fill(); x.stroke();
      if (!p || drag?.slot === 3) {
        x.fillStyle = m.accent; x.font = `600 ${Math.max(12, s.w * 0.17)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('Shelf', s.x + s.w / 2, s.y + s.h / 2);
      }
    }
    if (!p || drag?.slot === i) continue;
    const sh = SHAPES[p.shape], c = Math.min((s.w - 10) / Math.max(sh.w, 3.6), (s.h - 10) / Math.max(sh.h, 3.6));
    const dead = game.over || !anywhere(sh);
    drawPiece(p, s.x + (s.w - sh.w * c) / 2, s.y + (s.h - sh.h * c) / 2, c, game.material, dead ? 0.35 : 1);
  }
  drawFx(now);
  if (drag) { const o = dragOrigin(); drawPiece(drag.piece, o.x, o.y, cell, game.material, 0.95); }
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
      x.fillStyle = f.color; x.fillRect(-f.s / 2, -f.s / 2, f.s, f.s); x.restore();
    } else if (f.type === 'text') {
      x.globalAlpha = Math.min(1, (1 - k) * 2.5); x.font = `800 ${f.size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = f.size * 0.2; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.65)';
      const y = f.y - (calm.matches ? 0 : 34 * k);
      x.strokeText(f.text, f.x, y, L.W - 20); x.fillStyle = f.color; x.fillText(f.text, f.x, y, L.W - 20);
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
  if (drag || fx.length || shown !== game.score || (game.glow && game.quiet && !calm.matches && !game.over)) kick();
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
    if (q < d && canPlace(game.board, s, c, y)) { d = q; win = { x: c, y }; }
  }
  return win;
}
const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
canvas.addEventListener('pointerdown', (e) => {
  if (drag || game.over || (e.button ?? 0) > 0) return;
  const [px, py] = pos(e);
  for (let i = 0; i < 4; i++) if (pieceAt(i) && inside(slotBox(i), px, py)) {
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
  const d = drag, target = d.moved ? findTarget() : null;
  const onShelf = d.moved && d.slot < 3 && inside(slotBox(3), d.px, d.py);
  drag = null;
  if (onShelf && !game.shelf) {
    game = shelve(game, d.slot); audio.play('shelf'); buzz(10); after();
  } else if (target) place(d.slot, target);
  else if (d.moved) audio.play('back');
  kick();
});
canvas.addEventListener('pointercancel', () => { drag = null; kick(); });
addEventListener('contextmenu', (e) => e.preventDefault());

const buzz = (p) => { if (settings.haptics) navigator.vibrate?.(p); };
function place(slot, { x: tx, y: ty }) {
  const mat = game.material, r = move(game, slot, tx, ty);
  if (!r) return;
  game = r.state;
  const now = performance.now(), s = SHAPES[r.piece.shape];
  const mx = L.bx + (tx + s.w / 2) * L.cell, my = L.by + (ty + s.h / 2) * L.cell;
  audio.play('place'); buzz(12);
  if (r.lines) {
    audio.play('clear', game.glow); buzz([15, 30, 25]);
    for (const i of r.cleared) {
      const cx = L.bx + (i % N) * L.cell, cy = L.by + ((i / N) | 0) * L.cell;
      const t0 = now + (calm.matches ? 0 : Math.hypot(cx + L.cell / 2 - mx, cy + L.cell / 2 - my) * 0.7);
      fx.push({ type: 'cell', mat, color: r.full[i], x: cx, y: cy, t0, dur: 240 });
      if (!calm.matches) for (let k = 0; k < 3; k++) fx.push({ type: 'chip', x: cx + L.cell / 2, y: cy + L.cell / 2, vx: (Math.random() - 0.5) * 240, vy: -Math.random() * 220, spin: Math.random() * 12 - 6, s: L.cell * (0.1 + Math.random() * 0.14), color: MATS[mat].colors[r.full[i] - 1], t0: t0 + 80, dur: 650 });
    }
    const tx2 = Math.max(80, Math.min(L.W - 80, mx));
    if (!r.swept) fx.push({ type: 'text', text: `+${r.gained}`, x: tx2, y: my, size: 30, color: '#fff', t0: now + 60, dur: 1000 });
    if (game.glow > 1 && !r.swept) fx.push({ type: 'text', text: `Glow ×${game.glow}`, x: tx2, y: my + 30, size: 19, color: MATS[mat].accent, t0: now + 160, dur: 1000 });
  }
  if (r.swept) {
    audio.setKey(game.material); audio.play('sweep'); buzz([30, 40, 30, 40, 60]);
    if (!calm.matches) fx.push({ type: 'wave', mat: game.material, t0: now + 300, dur: 1100 });
    fx.push({ type: 'text', text: 'Bench cleared!', x: L.W / 2, y: L.by + L.B * 0.42, size: 32, color: '#fff', t0: now + 450, dur: 1900 });
    fx.push({ type: 'text', text: `+${r.gained} · ${MATS[game.material].name}`, x: L.W / 2, y: L.by + L.B * 0.42 + 38, size: 22, color: MATS[game.material].accent, t0: now + 600, dur: 1900 });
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
  st.setProperty('--bg1', m.bg[0]); st.setProperty('--bg2', m.bg[1]); st.setProperty('--accent', m.accent); st.setProperty('--panel', m.bench);
  document.querySelector('meta[name=theme-color]').content = m.bg[0];
  $('best').textContent = best.toLocaleString('en'); $('material').textContent = m.name;
  canvas.setAttribute('aria-label', `Game board. Score ${game.score}.`);
}

/* ---------- dialogs ---------- */
const open = (id) => { if (!$(id).open) $(id).showModal(); };
function showOver() {
  if (!game.over) return;
  const record = game.score > bestAtStart && game.score > 0;
  $('overTitle').textContent = record ? 'New best score' : 'No room left';
  $('overScore').textContent = game.score.toLocaleString('en');
  $('overInfo').textContent = `Best ${best.toLocaleString('en')} · Benches cleared ${game.benches}`;
  open('over');
}
function restart() {
  game = newGame(); shown = 0; fx = []; bestAtStart = best; audio.setKey(0); after(); kick();
}
$('again').onclick = () => { $('over').close(); restart(); };
$('over').addEventListener('cancel', (e) => e.preventDefault());
$('gear').onclick = () => { resetConfirm(); open('settings'); };
$('done').onclick = () => $('settings').close();
$('helpBtn').onclick = () => { $('settings').close(); open('help'); };
$('start').onclick = () => { $('help').close(); store.set('seen', true); };
let armed = false;
const resetConfirm = () => { armed = false; $('restart').textContent = 'Start a new game'; };
$('restart').onclick = () => {
  if (!armed && game.score) { armed = true; $('restart').textContent = 'Tap again to discard this game'; return; }
  $('settings').close(); restart();
};
function applySettings(save = true) {
  for (const k of ['sfx', 'music']) { $(k).value = settings[k]; $(k + 'On').checked = settings[k + 'On']; $(k).disabled = !settings[k + 'On']; }
  $('haptics').checked = settings.haptics;
  audio.setLevels({ sfx: settings.sfxOn ? settings.sfx / 100 : 0, music: settings.musicOn ? settings.music / 100 : 0 });
  if (save) store.set('settings', settings);
}
for (const k of ['sfx', 'music']) {
  $(k).oninput = () => { settings[k] = +$(k).value; applySettings(); };
  $(k + 'On').onchange = () => { settings[k + 'On'] = $(k + 'On').checked; applySettings(); };
}
$('sfx').onchange = () => audio.play('place');
$('haptics').onchange = () => { settings.haptics = $('haptics').checked; applySettings(); buzz(20); };
$('hapticsRow').hidden = !navigator.vibrate;

/* ---------- lifecycle ---------- */
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let prompt;
$('iosInstall').hidden = !ios || standalone;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; $('install').hidden = false; });
$('install').onclick = async () => { $('install').hidden = true; await prompt?.prompt(); prompt = null; };
for (const ev of ['pointerdown', 'pointerup', 'keydown']) addEventListener(ev, () => audio.unlock(), { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { audio.pause(); drag = null; } else { audio.unlock(); kick(); } });
new ResizeObserver(layout).observe(canvas);
audio.setKey(game.material); applySettings(false); paint(); layout();
if (!store.get('seen', false)) open('help'); else if (game.over) showOver();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
