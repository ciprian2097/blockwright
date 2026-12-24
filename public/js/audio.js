// Everything is synthesised here: no audio files, so it works offline.
let ctx, sfx, music, echo, timer, step = 0, at = 0, key = 0;
const level = { sfx: 0.8, music: 0.5 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    sfx = ctx.createGain(); music = ctx.createGain(); sfx.connect(out); music.connect(out);
    echo = ctx.createDelay(1); echo.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.frequency.value = 1800;
    echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(music);
    setLevels(level);
  }
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
}
export function setLevels(l) {
  Object.assign(level, l);
  if (!ctx) return;
  sfx.gain.setTargetAtTime(level.sfx ** 1.5, ctx.currentTime, 0.02);
  music.gain.setTargetAtTime(level.music ** 1.5 * 0.55, ctx.currentTime, 0.08);
  if (level.music > 0 && !timer) { at = ctx.currentTime + 0.1; timer = setInterval(schedule, 120); }
  if (!(level.music > 0) && timer) { clearInterval(timer); timer = 0; }
}
export const setKey = (material) => { key = [0, 5, -2, 3, -4, 2, -5][material] ?? 0; };
export const pause = () => ctx?.suspend().catch(() => {});

function note(dest, f, t, dur, vol, type = 'sine', attack = 0.005, bend = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (bend) o.frequency.exponentialRampToValueAtTime(bend, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(t, dur, vol, freq) {
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(sfx); s.start(t);
}
const SCALE = [0, 2, 4, 7, 9]; // pentatonic: any mix of notes sounds fine
export function play(name, n = 1) {
  if (!ctx || ctx.state !== 'running' || !level.sfx) return;
  const t = ctx.currentTime, tone = (i) => hz(67 + key + SCALE[i % 5] + 12 * ((i / 5) | 0));
  if (name === 'lift') note(sfx, 520, t, 0.07, 0.12, 'triangle', 0.004, 700);
  if (name === 'place') { note(sfx, 190, t, 0.13, 0.5, 'triangle', 0.003, 85); hiss(t, 0.05, 0.5, 1400); }
  if (name === 'back') note(sfx, 260, t, 0.14, 0.14, 'sine', 0.005, 170);
  if (name === 'shelf') { note(sfx, 330, t, 0.1, 0.25, 'triangle'); note(sfx, 440, t + 0.07, 0.14, 0.22, 'triangle'); }
  if (name === 'clear') {
    for (let i = 0; i < 4; i++) { note(sfx, tone(n + i), t + i * 0.055, 0.5, 0.22); note(sfx, tone(n + i) * 2.76, t + i * 0.055, 0.18, 0.05); }
    hiss(t, 0.25, 0.25, 5200);
  }
  if (name === 'sweep') for (let i = 0; i < 12; i++) note(sfx, tone(i), t + 0.15 + i * 0.06, 1.1, 0.16, i % 2 ? 'triangle' : 'sine');
  if (name === 'over') [7, 5, 3, 0].forEach((i, k) => note(sfx, tone(i) / 2, t + k * 0.2, 0.7, 0.24, 'triangle'));
}

// Generative background music: slow pads, a soft bass and wandering plucks.
const CHORDS = [[50, 57, 60, 65], [46, 53, 57, 62], [53, 57, 60, 64], [48, 55, 60, 62], [43, 50, 58, 62], [45, 52, 55, 60]];
const ORDER = [0, 1, 2, 3, 0, 4, 1, 5];
let last = 3;
function schedule() {
  if (ctx.state !== 'running') return;
  if (at < ctx.currentTime) at = ctx.currentTime + 0.05;
  while (at < ctx.currentTime + 0.4) {
    const beat = step % 16, ch = CHORDS[ORDER[((step / 16) | 0) % ORDER.length]];
    if (!beat) {
      ch.forEach((m) => note(music, hz(m + key + 12), at, 6.4, 0.045, 'triangle', 1.8));
      note(music, hz(ch[0] + key - 12), at, 3, 0.2, 'sine', 0.05);
    }
    if (beat === 10) note(music, hz(ch[1] + key - 12), at, 1.6, 0.12, 'sine', 0.05);
    if (Math.random() < (beat % 4 ? 0.28 : 0.62)) {
      last = Math.max(0, Math.min(7, last + Math.floor(Math.random() * 5) - 2));
      const f = hz(ch[last % 4] + key + 12 + 12 * ((last / 4) | 0));
      note(music, f, at, 1.1, 0.1); note(music, f * 2, at, 0.35, 0.025); note(echo, f, at, 0.6, 0.05);
    }
    step++; at += 0.36;
  }
}
