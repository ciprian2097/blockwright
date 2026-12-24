// Seven hand-coded materials. Each block is lit from a small height map (rounded edges plus the
// material's own relief), so it looks like a real object. No image files.
const SIZE = 112; // blocks are shaded once at this size, then scaled
const VARIANTS = 4; // different cuts of the same material, so neighbours never match
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
}
const cloud = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.15;
/** Distance to the nearest and second nearest random point, and which point it was. */
function cells(x, y, s) {
  let a = 9, b = 9, id = 0;
  for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
    const d = Math.hypot(i + hash(i, j, s) - x, j + hash(i, j, s + 9) - y);
    if (d < a) { b = a; a = d; id = hash(i, j, s + 5); } else if (d < b) b = d;
  }
  return [a, b, id];
}

// relief(u, v, seed, edge) returns [height, tone]: tone below 0 darkens, above 0 lightens.
const LOOKS = {
  marble: { gloss: 0.5, bevel: 0.11, relief(u, v, s) {
    const w = cloud(u * 1.8, v * 1.8, s), soft = cloud(u * 1.3 + 7, v * 1.3, s + 4);
    const vein = Math.abs(Math.sin((u * 0.7 + v) * 4 + w * 3.4 + s)), thin = Math.abs(Math.sin((u - v * 0.6) * 4.6 + w * 4 + s * 2));
    return [0, (soft - 0.5) * 0.7 + smooth(0.4, 0, vein) * 0.16 + smooth(0.07, 0, vein) * 0.16 + smooth(0.05, 0, thin) * 0.12];
  } },
  wood: { gloss: 0.12, bevel: 0.1, relief(u, v, s) {
    const bend = cloud(u * 1.2, v * 2.5, s) * 1.5, ring = Math.sin((v * 5.2 + bend) * 6.28), pore = noise(u * 7, v * 75, s);
    return [ring * 0.0035 - smooth(0.72, 0.95, pore) * 0.008, ring * 0.13 - smooth(0.7, 0.95, pore) * 0.22];
  } },
  glaze: { gloss: 0.75, bevel: 0.19, relief(u, v, s) {
    const [a, b] = cells(u * 3.4, v * 3.4, s);
    return [-smooth(0.06, 0, b - a) * 0.004, -smooth(0.05, 0, b - a) * 0.28 + (cloud(u * 2, v * 2, s) - 0.5) * 0.25];
  } },
  leather: { gloss: 0.16, bevel: 0.14, relief(u, v, s, e) {
    const [a, b] = cells(u * 13, v * 13, s), along = Math.min(u, 1 - u) < Math.min(v, 1 - v) ? v : u;
    const seam = smooth(0.016, 0.006, Math.abs(e - 0.15)), stitch = seam * smooth(0.28, 0.36, Math.abs(((along * 7) % 1) - 0.5) * -1 + 0.64);
    return [smooth(0, 0.35, b - a) * 0.014 + stitch * 0.012 - seam * 0.004, (smooth(0, 0.3, b - a) - 0.6) * 0.18 + stitch * 0.75];
  } },
  felt: { gloss: 0, bevel: 0.2, relief(u, v, s) {
    const f = noise(u * 46 + v * 18, v * 9 - u * 5, s) + noise(u * 8 - v * 6, v * 44 + u * 16, s + 3);
    return [f * 0.013, (f - 1) * 0.3];
  } },
  terrazzo: { gloss: 0.35, bevel: 0.09, relief(u, v, s) {
    const [a, b, id] = cells(u * 5 + cloud(u * 6, v * 6, s) * 0.5, v * 5, s), chip = id > 0.35 ? smooth(0.12, 0.17, b - a) : 0;
    return [0, chip * (id > 0.72 ? 0.62 : id > 0.55 ? -0.42 : 0.28) + (noise(u * 60, v * 60, s) - 0.5) * 0.08];
  } },
  metal: { gloss: 0.6, bevel: 0.08, relief(u, v, s) {
    const g = noise(u * 2.5, v * 95, s), sheen = Math.sin((u + v * 0.55) * 5.4 + s);
    return [g * 0.004, (g - 0.5) * 0.24 + sheen * 0.17];
  } },
};

export const MATS = [
  { name: 'Marble', look: 'marble', bg: ['#2f6f68', '#143b3d'], board: '#0c2729', cell: '#143638', accent: '#ffcf70', colors: ['#c9574f', '#dc9148', '#d9c79c', '#5f9d74', '#4d86ae', '#8a6bab'] },
  { name: 'Wood', look: 'wood', bg: ['#3e5478', '#1c2a45'], board: '#121c30', cell: '#1c2942', accent: '#ffcb7d', colors: ['#a9503a', '#cd8546', '#dfb878', '#8a9455', '#8d6a52', '#6f8f98'] },
  { name: 'Glaze', look: 'glaze', bg: ['#7a4766', '#3b2039'], board: '#281427', cell: '#3a2038', accent: '#ffd08a', colors: ['#d4564e', '#e0934a', '#ecdcb4', '#5cab93', '#4f8ec4', '#a988cc'] },
  { name: 'Leather', look: 'leather', bg: ['#4a6350', '#212f29'], board: '#15201b', cell: '#213029', accent: '#f4c983', colors: ['#a5443a', '#c0763b', '#cda45c', '#5d7f4c', '#3f6f8a', '#7d5474'] },
  { name: 'Felt', look: 'felt', bg: ['#4b4a80', '#232247'], board: '#171632', cell: '#242349', accent: '#ffd58c', colors: ['#d85a5a', '#e58f4d', '#efc65c', '#63ab76', '#5596cb', '#a779c4'] },
  { name: 'Terrazzo', look: 'terrazzo', bg: ['#a0605a', '#54303a'], board: '#381e28', cell: '#4b2a35', accent: '#ffdc9c', colors: ['#cf5d50', '#db9552', '#e6d7bd', '#6ba48b', '#6494b8', '#957aa8'] },
  { name: 'Metal', look: 'metal', bg: ['#3a4250', '#171b23'], board: '#0f1218', cell: '#1b2029', accent: '#ffbe72', colors: ['#b9584a', '#c98348', '#cfae5c', '#5f9a80', '#5d86b4', '#8f7bb0'] },
];

const shades = new Map();
/** Light and tone for one cut of a material, shared by all its colours. */
function shade(look, variant) {
  const key = look + variant;
  if (shades.has(key)) return shades.get(key);
  const { gloss, bevel, relief } = LOOKS[look], n = SIZE, seed = variant * 17 + 3;
  const height = new Float32Array(n * n), tone = new Float32Array(n * n), alpha = new Float32Array(n * n);
  const R = 0.13, GAP = 0.012;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, v = (j + 0.5) / n, k = j * n + i;
    const qx = Math.abs(u - 0.5) - (0.5 - GAP - R), qy = Math.abs(v - 0.5) - (0.5 - GAP - R);
    const e = R - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0); // distance to the edge
    const [h, t] = relief(u, v, seed, e), c = 1 - clamp(e / bevel);
    alpha[k] = clamp(e * n + 0.5);
    height[k] = bevel * 0.62 * Math.sqrt(Math.max(0, 1 - c * c)) + h * smooth(0, 0.05, e);
    tone[k] = t;
  }
  const light = new Float32Array(n * n), shine = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, at = (a, b) => height[clamp(b, 0, n - 1) * n + clamp(a, 0, n - 1)];
    const nx = (at(i - 1, j) - at(i + 1, j)) * n / 2, ny = (at(i, j - 1) - at(i, j + 1)) * n / 2, len = Math.hypot(nx, ny, 1);
    const d = (-0.42 * nx - 0.62 * ny + 0.66) / len; // lit from the upper left
    light[k] = d / 0.66;
    shine[k] = gloss * clamp((-0.24 * nx - 0.38 * ny + 0.89) / len) ** 40 * smooth(1.05, 1.35, d / 0.66);
  }
  const out = { light, shine, tone, alpha };
  shades.set(key, out);
  return out;
}

const cache = new Map();
/** Finished block, cached, so frames only copy pixels. Size is in device pixels. */
export function sprite(mat, color, size, variant = 0) {
  const px = Math.max(4, Math.round(size)), key = `${mat}|${color}|${px}|${variant % VARIANTS}`;
  let c = cache.get(key);
  if (c) return c;
  if (cache.size > 600) cache.clear();
  const big = document.createElement('canvas'); big.width = big.height = SIZE;
  const g = big.getContext('2d'), img = g.createImageData(SIZE, SIZE), { light, shine, tone, alpha } = shade(MATS[mat].look, variant % VARIANTS);
  const rgb = [1, 3, 5].map((i) => parseInt(MATS[mat].colors[color - 1].slice(i, i + 2), 16));
  for (let k = 0; k < SIZE * SIZE; k++) {
    const t = tone[k], l = light[k];
    for (let q = 0; q < 3; q++) {
      let v = t > 0 ? rgb[q] + (255 - rgb[q]) * t : rgb[q] * (1 + t);
      v = l > 1 ? v + (255 - v) * Math.min(0.55, (l - 1) * 0.85) : v * (0.25 + 0.75 * Math.max(0, l));
      img.data[k * 4 + q] = v + (255 - v) * shine[k];
    }
    img.data[k * 4 + 3] = alpha[k] * 255;
  }
  g.putImageData(img, 0, 0);
  c = document.createElement('canvas'); c.width = c.height = px;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, px, px);
  cache.set(key, c);
  return c;
}
/** Prepares a material ahead of time so changing to it does not stutter. */
export const warm = (mat) => { for (let v = 0; v < VARIANTS; v++) shade(MATS[mat].look, v); };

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
    x.drawImage(sprite(mat, MARK_COLOR[k], c, i + j * 3), dx + i * c, dy + j * c);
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
