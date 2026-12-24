// Seven hand-coded materials. Each draws a block of size s at 0,0.
const rand = (a) => () => { a = (a * 16807 + 11) % 2147483647; return a / 2147483647; };
const mix = (hex, to, k) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex), b = p(to);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;
};
const lite = (c, k) => mix(c, '#ffffff', k), dark = (c, k) => mix(c, '#000000', k);
const box = (x, i, s, r) => { x.beginPath(); x.roundRect(i, i, s - 2 * i, s - 2 * i, r); };
const line = (x, ...pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };

function glass(x, s, c, r) {
  box(x, s * 0.025, s, s * 0.2); x.fillStyle = dark(c, 0.55); x.fill();
  box(x, s * 0.07, s, s * 0.16); x.clip();
  const g = x.createRadialGradient(s * 0.6, s * 0.65, 0, s / 2, s / 2, s * 0.75);
  g.addColorStop(0, lite(c, 0.5)); g.addColorStop(0.55, c); g.addColorStop(1, dark(c, 0.22));
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  x.lineWidth = s * 0.03;
  for (let i = 0; i < 4; i++) { // ripples in the pane
    const y = s * (0.1 + r() * 0.8);
    x.strokeStyle = `rgba(255,255,255,${0.1 + r() * 0.15})`;
    x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(s * 0.3, y - s * 0.15, s * 0.6, y + s * 0.15, s, y - s * 0.05); x.stroke();
  }
  // a curved window reflection
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = s * 0.07; x.lineCap = 'round';
  x.beginPath(); x.arc(s * 0.5, s * 0.5, s * 0.31, Math.PI * 1.05, Math.PI * 1.4); x.stroke();
}
function tile(x, s, c) {
  box(x, s * 0.035, s, s * 0.1); x.fillStyle = '#f3ead8'; x.fill(); x.clip();
  x.fillStyle = c;
  for (const [a, b] of [[0, 0], [s, 0], [0, s], [s, s]]) { x.beginPath(); x.arc(a, b, s * 0.36, 0, 7); x.fill(); }
  x.strokeStyle = '#f3ead8'; x.lineWidth = s * 0.03;
  for (const [a, b] of [[0, 0], [s, 0], [0, s], [s, s]]) { x.beginPath(); x.arc(a, b, s * 0.26, 0, 7); x.stroke(); }
  x.translate(s / 2, s / 2); x.fillStyle = dark(c, 0.15);
  for (let i = 0; i < 4; i++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, -s * 0.2, s * 0.075, s * 0.17, 0, 0, 7); x.fill(); }
  x.fillStyle = '#f3ead8'; x.beginPath(); x.arc(0, 0, s * 0.06, 0, 7); x.fill();
}
function wood(x, s, c, r) {
  box(x, s * 0.03, s, s * 0.05); x.fillStyle = c; x.fill(); x.clip();
  x.fillStyle = dark(c, 0.22);
  x.beginPath(); x.moveTo(0, s); x.lineTo(s, 0); x.lineTo(s, s); x.fill();
  x.lineWidth = Math.max(0.6, s * 0.018); // grain runs a different way in each half
  for (let i = 1; i < 9; i++) {
    const t = (s * (i + r() * 0.6)) / 9;
    x.strokeStyle = dark(c, 0.3); line(x, [0, t], [Math.max(0, s - t), t]);
    x.strokeStyle = dark(c, 0.45); line(x, [t, Math.min(s, s - t)], [t, s]);
  }
  x.strokeStyle = lite(c, 0.45); x.lineWidth = s * 0.03; line(x, [0, s], [s, 0]);
}
function paper(x, s, c) {
  x.beginPath(); x.rect(s * 0.04, s * 0.04, s * 0.92, s * 0.92); x.clip();
  x.translate(s / 2, s / 2); // a folded pinwheel
  for (let i = 0; i < 4; i++) {
    x.rotate(Math.PI / 2);
    x.fillStyle = [lite(c, 0.1), dark(c, 0.12), dark(c, 0.2), lite(c, 0.02)][i];
    x.beginPath(); x.moveTo(0, 0); x.lineTo(-s / 2, -s / 2); x.lineTo(s / 2, -s / 2); x.fill();
    x.fillStyle = [lite(c, 0.65), lite(c, 0.5), lite(c, 0.4), lite(c, 0.55)][i];
    x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -s / 2); x.lineTo(s / 2, -s / 2); x.fill();
  }
}
function wool(x, s, c) {
  box(x, s * 0.02, s, s * 0.16); x.fillStyle = dark(c, 0.38); x.fill(); x.clip();
  x.lineCap = 'round'; x.lineWidth = s * 0.1;
  const w = s / 3, h = s / 4.5;
  for (let j = -1; j < 5; j++) for (let i = 0; i < 3; i++) {
    const a = i * w + w / 2, b = j * h + h * 0.5;
    x.strokeStyle = lite(c, 0.16); line(x, [a - w * 0.33, b], [a - w * 0.05, b + h]);
    x.strokeStyle = c; line(x, [a + w * 0.33, b], [a + w * 0.05, b + h]);
  }
}
function metal(x, s, c, r) {
  box(x, s * 0.035, s, s * 0.2);
  const g = x.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, lite(c, 0.4)); g.addColorStop(0.5, c); g.addColorStop(1, dark(c, 0.4));
  x.fillStyle = g; x.fill(); x.clip();
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { // hammer marks
    const a = s * (0.13 + i * 0.25 + (r() - 0.5) * 0.08), b = s * (0.13 + j * 0.25 + (r() - 0.5) * 0.08), q = s * 0.13;
    const d = x.createRadialGradient(a + q * 0.4, b + q * 0.4, 0, a, b, q);
    d.addColorStop(0, 'rgba(255,255,255,.34)'); d.addColorStop(0.7, 'rgba(0,0,0,.1)'); d.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = d; x.beginPath(); x.arc(a, b, q, 0, 7); x.fill();
  }
}
function night(x, s, c, r) {
  box(x, s * 0.04, s, s * 0.24); x.fillStyle = dark(c, 0.6); x.fill();
  x.strokeStyle = c; x.lineWidth = s * 0.055; x.stroke(); x.clip();
  const p = Array.from({ length: 4 }, (_, i) => [s * (0.2 + i * 0.2), s * (0.24 + r() * 0.52)]);
  x.strokeStyle = lite(c, 0.2); x.lineWidth = s * 0.02; line(x, ...p);
  p.forEach(([a, b], i) => { x.fillStyle = lite(c, 0.75); x.beginPath(); x.arc(a, b, s * (i % 2 ? 0.045 : 0.07), 0, 7); x.fill(); });
}

export const MATS = [
  { name: 'Stained glass', draw: glass, bg: ['#17a08c', '#0a5a5c'], bench: '#073b40', cell: '#0e4d52', accent: '#ffd34d', colors: ['#ff3b4e', '#ff9d1c', '#4ed444', '#2f9bff', '#b04dff', '#ff5fb2'] },
  { name: 'Glazed tile', draw: tile, bg: ['#f0785a', '#b03a4c'], bench: '#5c1b32', cell: '#74263e', accent: '#ffe27a', colors: ['#e23b2e', '#f29a1f', '#0fa37f', '#2160d6', '#8a35b0', '#1ba7d9'] },
  { name: 'Marquetry', draw: wood, bg: ['#8fb23c', '#3f7038'], bench: '#24421f', cell: '#31552a', accent: '#ffe48a', colors: ['#c94a26', '#f0ab45', '#a5c23c', '#8a4a28', '#ec7f3c', '#f6dca0'] },
  { name: 'Folded paper', draw: paper, bg: ['#f277a0', '#a83a86'], bench: '#571a50', cell: '#702a66', accent: '#fff08a', colors: ['#ff5a45', '#ffc21f', '#3ecf7c', '#3a96ff', '#b562ff', '#ff86b0'] },
  { name: 'Knitted wool', draw: wool, bg: ['#f2a63a', '#c2602c'], bench: '#5c2a18', cell: '#743a22', accent: '#fff3b0', colors: ['#f0443e', '#ffc02e', '#5fc24a', '#3f8fe0', '#b45ad0', '#fff0d2'] },
  { name: 'Hammered metal', draw: metal, bg: ['#a05fd0', '#56308f'], bench: '#2c1750', cell: '#3d2368', accent: '#ffc46b', colors: ['#f2743a', '#ffc933', '#35c99a', '#5aa2f0', '#ea6bb8', '#e2e8f2'] },
  { name: 'Night sky', draw: night, bg: ['#5a3fb0', '#251653'], bench: '#140b33', cell: '#21154a', accent: '#8dfff2', colors: ['#ff6f6a', '#ffd84d', '#6cf07f', '#58b0ff', '#d28aff', '#4ff0e6'] },
];

const cache = new Map();
/** Pre-rendered block, so frames only copy pixels. */
export function sprite(mat, color, size) {
  const px = Math.max(4, Math.round(size)), key = `${mat}|${color}|${px}`;
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 160) cache.clear();
    c = document.createElement('canvas'); c.width = c.height = px;
    MATS[mat].draw(c.getContext('2d'), px, MATS[mat].colors[color - 1], rand(color * 977 + mat * 31));
    cache.set(key, c);
  }
  return c;
}
