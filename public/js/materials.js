// Seven hand-coded looks. A piece is drawn as one solid shape: every block knows which
// sides are joined (mask: 1 up, 2 right, 4 down, 8 left), and patterns continue across joins.
const rand = (a) => () => { a = (a * 16807 + 11) % 2147483647; return a / 2147483647; };
const mix = (hex, to, k) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(to);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;
};
const lite = (c, k) => mix(c, '#ffffff', k), dark = (c, k) => mix(c, '#0a0420', k);

/** Outline of one block; joined sides run to the edge, open corners are round. */
function outline(x, s, m, gap, lip = 0) {
  const u = m & 1, r = m & 2, d = m & 4, l = m & 8, R = s * 0.22;
  const x0 = l ? 0 : gap, y0 = u ? 0 : gap, x1 = r ? s : s - gap, y1 = d ? s : s - gap - lip;
  x.beginPath();
  x.roundRect(x0, y0, x1 - x0, y1 - y0, [u || l ? 0 : R, u || r ? 0 : R, d || r ? 0 : R, d || l ? 0 : R]);
}

const PATTERN = {
  candy() {},
  terrazzo(x, s, c, r) {
    const tones = [lite(c, 0.75), dark(c, 0.3), lite(c, 0.45)];
    [[0.24, 0.32], [0.62, 0.24], [0.45, 0.56], [0.78, 0.6], [0.22, 0.74], [0.6, 0.82]].forEach(([a, b], i) => {
      x.save(); x.translate(s * (a + (r() - 0.5) * 0.08), s * (b + (r() - 0.5) * 0.08)); x.rotate(r() * 6);
      x.fillStyle = tones[i % 3]; x.beginPath();
      const q = s * (0.05 + r() * 0.035);
      x.moveTo(-q, -q * 0.6); x.lineTo(q * 0.7, -q); x.lineTo(q, q * 0.5); x.lineTo(-q * 0.4, q); x.fill(); x.restore();
    });
  },
  wood(x, s, c) {
    x.lineWidth = s * 0.035;
    [0.14, 0.33, 0.5, 0.68, 0.86].forEach((y, i) => {
      x.strokeStyle = i % 2 ? dark(c, 0.16) : lite(c, 0.16);
      x.beginPath();
      for (let k = 0; k <= 12; k++) x.lineTo((s * k) / 12, s * (y + 0.025 * Math.sin((k / 12) * Math.PI * 2 + i)));
      x.stroke();
    });
  },
  stripes(x, s, c) {
    x.strokeStyle = lite(c, 0.32); x.lineWidth = s * 0.16;
    for (let i = -2; i < 5; i++) { x.beginPath(); x.moveTo(s * i * 0.5 - s * 0.1, s * 1.1); x.lineTo(s * i * 0.5 + s * 1.1, -s * 0.1); x.stroke(); }
  },
  knit(x, s, c) {
    x.lineCap = 'round'; x.lineWidth = s * 0.075; x.strokeStyle = lite(c, 0.3);
    for (let j = -1; j < 4; j++) for (let i = 0; i < 3; i++) {
      const a = ((i + 0.5) * s) / 3, b = (j * s) / 4 + s * 0.08;
      x.beginPath(); x.moveTo(a - s * 0.1, b); x.lineTo(a, b + s * 0.13); x.lineTo(a + s * 0.1, b); x.stroke();
    }
  },
  neon(x, s, c) { // dark body with a lit ring in every block
    x.fillStyle = dark(c, 0.5); x.fillRect(0, 0, s, s);
    x.strokeStyle = c; x.globalAlpha = 0.3; x.lineWidth = s * 0.2; x.beginPath(); x.arc(s / 2, s / 2, s * 0.21, 0, 7); x.stroke();
    x.globalAlpha = 1; x.strokeStyle = lite(c, 0.35); x.lineWidth = s * 0.07; x.stroke();
  },
  metal(x, s, c, r) {
    for (let i = 0; i < 22; i++) {
      x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(10,4,32,.1)';
      x.fillRect(0, s * r(), s, s * 0.022);
    }
    x.fillStyle = dark(c, 0.35); x.beginPath(); x.arc(s / 2, s / 2, s * 0.09, 0, 7); x.fill();
    x.fillStyle = lite(c, 0.55); x.beginPath(); x.arc(s / 2, s * 0.485, s * 0.07, 0, 7); x.fill();
  },
};

function block(x, s, c, m, look, r) {
  const u = m & 1, rt = m & 2, d = m & 4, l = m & 8, gap = s * 0.025;
  const lip = s * 0.1;
  outline(x, s, m, gap); x.fillStyle = dark(c, 0.38); x.fill();
  outline(x, s, m, gap, lip); x.save(); x.clip();
  x.fillStyle = c; x.fillRect(0, 0, s, s);
  PATTERN[look](x, s, c, r);
  x.fillStyle = 'rgba(10,4,32,.13)'; // hairline where blocks join, just enough to count them
  if (rt) x.fillRect(s - s * 0.012, 0, s * 0.012, s);
  if (l) x.fillRect(0, 0, s * 0.012, s);
  if (d) x.fillRect(0, s - s * 0.012, s, s * 0.012);
  if (u) x.fillRect(0, 0, s, s * 0.012);
  if (!u) { // light along the top edge of the piece
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = s * 0.075; x.lineCap = 'butt';
    const y = s * 0.125, a = l ? 0 : s * 0.24, b = rt ? s : s * 0.76;
    x.beginPath(); x.moveTo(a, y); x.lineTo(b, y); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.55)';
    if (!l) { x.beginPath(); x.arc(a, y, s * 0.0375, Math.PI / 2, -Math.PI / 2); x.fill(); }
    if (!rt) { x.beginPath(); x.arc(b, y, s * 0.0375, -Math.PI / 2, Math.PI / 2); x.fill(); }
  }
  x.restore();
}

const BRIGHT = ['#ff4d67', '#ff9a2e', '#ffd02e', '#35cf7f', '#2fb4ff', '#a56bff'];
export const MATS = [
  { name: 'Candy', look: 'candy', bg: ['#4a3490', '#24164f'], board: '#1b103d', cell: '#2a1b57', accent: '#ffd02e', colors: BRIGHT },
  { name: 'Terrazzo', look: 'terrazzo', bg: ['#12707a', '#093b4a'], board: '#062c39', cell: '#0c3f4e', accent: '#ffc27a', colors: ['#f2604c', '#f59f3d', '#f3e2c0', '#4fc08d', '#58b7e0', '#b58be0'] },
  { name: 'Wood', look: 'wood', bg: ['#3d6b4f', '#1b3b2f'], board: '#122a22', cell: '#1d3d31', accent: '#ffd58a', colors: ['#d9593d', '#eb9447', '#f3cb7c', '#93b94e', '#5fa5a0', '#a5643c'] },
  { name: 'Stripes', look: 'stripes', bg: ['#a13a72', '#521a4c'], board: '#3b1139', cell: '#521d4e', accent: '#ffe07a', colors: ['#ff5d5d', '#ff9f43', '#ffd23f', '#2fcf9a', '#4aa8ff', '#b57bff'] },
  { name: 'Knit', look: 'knit', bg: ['#a5503a', '#552333'], board: '#3b1626', cell: '#532336', accent: '#ffe0a3', colors: ['#e8474f', '#f08c36', '#f4c44d', '#6bb86a', '#4d9bd1', '#b57fc4'] },
  { name: 'Metal', look: 'metal', bg: ['#46566e', '#1f2838'], board: '#161d2a', cell: '#242e40', accent: '#ffb95e', colors: ['#e8685a', '#e8964f', '#e6c34f', '#4fbf95', '#5c9fe0', '#a98be0'] },
  { name: 'Neon', look: 'neon', bg: ['#1c1740', '#0a0819'], board: '#0c0920', cell: '#191437', accent: '#5ff2e4', colors: ['#ff4f7b', '#ff9b3d', '#ffe14d', '#4dff9a', '#3fc8ff', '#b77bff'] },
];

const cache = new Map();
/** Pre-rendered block, so frames only copy pixels. Size is in device pixels. */
export function sprite(mat, color, size, mask = 0) {
  const px = Math.max(4, Math.round(size)), key = `${mat}|${color}|${px}|${mask}`;
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 500) cache.clear();
    c = document.createElement('canvas'); c.width = c.height = px;
    block(c.getContext('2d'), px, MATS[mat].colors[color - 1], mask, MATS[mat].look, rand(color * 977 + 7));
    cache.set(key, c);
  }
  return c;
}

// The brand mark: a 4x4 set with its last piece on the way in.
const MARK = ['AACC', 'ABBC', 'DBEC', 'DDEE'];
const MARK_COLOR = { A: 5, B: 3, C: 1, D: 4, E: 6 };
/** Fits a square of the given size. Pieces fade in by enter(index); lift is how far the last one hovers. */
export function drawMark(x, left, top, size, { mat = 0, enter = () => 1, lift = 1 } = {}) {
  const c = Math.floor(size / 4.95), pad = c * 0.17, ox = Math.round(left + pad), oy = Math.round(top + size - pad - c * 4);
  const at = (i, j) => MARK[j]?.[i], m = MATS[mat];
  x.fillStyle = m.board; x.beginPath(); x.roundRect(ox - pad, oy - pad, c * 4 + pad * 2, c * 4 + pad * 2, c * 0.38); x.fill();
  const piece = (k, dx, dy) => MARK.forEach((row, j) => [...row].forEach((v, i) => {
    if (v !== k) return;
    const mask = (at(i, j - 1) === k && 1) | (at(i + 1, j) === k && 2) | (at(i, j + 1) === k && 4) | (at(i - 1, j) === k && 8);
    x.drawImage(sprite(mat, MARK_COLOR[k], c, mask), dx + i * c, dy + j * c);
  }));
  x.fillStyle = m.cell; // the empty spot waiting for it
  MARK.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'C') { x.beginPath(); x.roundRect(ox + i * c + c * 0.04, oy + j * c + c * 0.04, c * 0.92, c * 0.92, c * 0.16); x.fill(); } }));
  ['D', 'E', 'B', 'A'].forEach((k, i) => {
    const e = enter(i);
    if (e > 0) { x.globalAlpha = Math.min(1, e * 3); piece(k, ox, Math.round(oy - (1 - e) * c * 1.4)); x.globalAlpha = 1; }
  });
  const e = enter(4);
  if (e <= 0) return;
  // Rendered flat first, so the tilted piece and its shadow stay in one part.
  const t = document.createElement('canvas'); t.width = t.height = c * 4;
  const main = x; x = t.getContext('2d'); piece('C', 0, 0); x = main;
  x.save(); x.globalAlpha = Math.min(1, e * 3);
  x.translate(ox + c * (3 + 0.42 * lift), oy + c * (1.5 - 0.52 * lift - (1 - e) * 1.4));
  x.rotate(0.17 * lift); x.scale(1 + 0.09 * lift, 1 + 0.09 * lift);
  x.shadowColor = 'rgba(8,3,26,.6)'; x.shadowBlur = c * 0.35 * lift; x.shadowOffsetX = -c * 0.16 * lift; x.shadowOffsetY = c * 0.3 * lift;
  x.drawImage(t, -c * 3, -c * 1.5); x.restore();
}
