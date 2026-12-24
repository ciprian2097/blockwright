// Everything is synthesised here: only the voice is recorded.
// Music and effects share F major pentatonic, so effects are always in tune with the track.
let ctx, sfx, speech, music, duck, echo, noise, timer, step = 0, at = 0, key = 0, nextKey = 0;
const level = { sfx: 0.8, music: 0.5, voice: true };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const PENTA = [0, 2, 4, 7, 9];
const penta = (i, root = 65) => root + PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
const musicGain = () => level.music ** 1.5 * 2.3;
const sfxGain = () => level.sfx ** 1.5 * 1.15;

function build(context) {
  ctx = context;
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -10; out.ratio.value = 6; out.attack.value = 0.003; out.release.value = 0.15;
  out.connect(ctx.destination);
  sfx = ctx.createGain(); music = ctx.createGain(); duck = ctx.createGain();
  speech = ctx.createGain(); speech.connect(out);
  sfx.connect(out); music.connect(duck); duck.connect(out);
  echo = ctx.createDelay(1); echo.delayTime.value = STEP * 3;
  const fb = ctx.createGain(), lp = ctx.createBiquadFilter();
  fb.gain.value = 0.32; lp.frequency.value = 2400;
  echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(music);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  sfx.gain.value = sfxGain(); music.gain.value = musicGain();
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // Mix with Spotify and other apps instead of pausing them (iPhone); must be set before sound starts.
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* older phones */ }
    build(new AC());
    loadVoice();
    setLevels(level);
  }
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
}
export function setLevels(l) {
  Object.assign(level, l);
  if (!ctx) return;
  sfx.gain.setTargetAtTime(sfxGain(), ctx.currentTime, 0.02);
  music.gain.setTargetAtTime(musicGain(), ctx.currentTime, 0.08);
  if (level.music > 0 && !timer) { at = ctx.currentTime + 0.1; timer = setInterval(() => ctx.state === 'running' && schedule(0.4), 100); }
  if (!(level.music > 0) && timer) { clearInterval(timer); timer = 0; }
}
/** Each look has its own key; the music moves there at the next bar. */
export const setKey = (material) => { nextKey = [0, 2, -3, 4, -1, 3, -5][material] ?? 0; if (!ctx) key = nextKey; };
export const pause = () => ctx?.suspend().catch(() => {});

/* ---------- voice: short recordings ---------- */
export const WORDS = ['Great', 'Awesome', 'Excellent', 'Amazing', 'Incredible', 'Unbelievable', 'Perfect'];
const clips = {};
let talking = null; // the word being said, faded out if a new one starts
function loadVoice() {
  for (const w of WORDS) fetch(`./voice/${w.toLowerCase()}.mp3`).then((r) => r.arrayBuffer())
    .then((d) => new Promise((ok, no) => ctx.decodeAudioData(d, ok, no))).then((b) => { clips[w] = b; }).catch(() => {});
}
/** Says one of WORDS. Returns whether it could be heard. */
export function say(word) {
  if (ctx?.state !== 'running' || !level.voice || !clips[word]) return false;
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.12;
  s.buffer = clips[word]; g.gain.value = 0.25 + 0.75 * level.sfx;
  if (talking) { talking.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); talking.s.stop(t + 0.05); }
  talking = { s, g };
  s.onended = () => { if (talking?.s === s) talking = null; };
  s.connect(g); g.connect(speech); s.start(t);
  dip(ctx.currentTime, 0.3, s.buffer.duration + 0.1);
  return true;
}

/* ---------- instruments ---------- */
function tone(dest, f, t, dur, vol, { type = 'sine', attack = 0.004, to = 0, glide = dur, cut = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (cut) {
    const q = ctx.createBiquadFilter();
    q.frequency.setValueAtTime(cut, t); q.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.3), t + dur);
    o.connect(q); q.connect(g);
  } else o.connect(g);
  g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
function air(dest, t, dur, vol, from, to = from, type = 'bandpass', attack = 0.002) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.4, dur + 0.02);
}
const pluck = (dest, f, t, dur, vol) => { // soft mallet: body plus a quick bright tap
  tone(dest, f, t, dur, vol);
  tone(dest, f * 2, t, dur * 0.5, vol * 0.3);
  tone(dest, f * 4, t, 0.05, vol * 0.22);
};
function dip(t, to, back) { // the music steps aside for big moments
  duck.gain.cancelScheduledValues(t);
  duck.gain.setTargetAtTime(to, t, 0.015); duck.gain.setTargetAtTime(1, t + back, 0.18);
}

/* ---------- effects ---------- */
const FX = {
  lift: (t) => tone(sfx, 620, t, 0.06, 0.4, { to: 980 }),
  back: (t) => tone(sfx, 420, t, 0.12, 0.42, { to: 240 }),
  shelf: (t) => { tone(sfx, hz(penta(3)), t, 0.09, 0.4); tone(sfx, hz(penta(5)), t + 0.06, 0.13, 0.4); },
  place: (t) => { // rounded "thock"
    tone(sfx, 480, t, 0.13, 0.95, { to: 190, glide: 0.06 });
    tone(sfx, 1250, t, 0.035, 0.28, { to: 700 });
    air(sfx, t, 0.04, 0.6, 2600);
  },
  clear: (t, combo) => { // climbs one note with every combo step
    const n = Math.min(combo, 8) - 1;
    dip(t, 0.6, 0.3);
    air(sfx, t, 0.28, 0.32, 900, 6500, 'bandpass', 0.03);
    for (let i = 0; i < 4; i++) pluck(sfx, hz(penta(n + i * 2) + key), t + i * 0.05, 0.42, 0.24);
  },
  sweep: (t) => {
    dip(t, 0.35, 1.3);
    air(sfx, t, 0.45, 0.35, 500, 7000, 'bandpass', 0.35);
    for (let i = 0; i < 8; i++) pluck(sfx, hz(penta(i) + key), t + i * 0.055, 0.35, 0.16);
    [0, 2, 3, 5].forEach((i) => pluck(sfx, hz(penta(i + 5) + key), t + 0.47, 1.3, 0.12));
    tone(sfx, 160, t + 0.47, 0.35, 0.3, { to: 55, glide: 0.12 });
  },
  over: (t) => { dip(t, 0.35, 1.2); [5, 3, 2, 0].forEach((i, k) => pluck(sfx, hz(penta(i) + key), t + k * 0.15, k === 3 ? 0.9 : 0.35, 0.26)); },
};
export function play(name, n = 1) {
  if (ctx?.state === 'running' && level.sfx) FX[name]?.(ctx.currentTime, n);
}

/* ---------- music: a light 104 bpm groove that keeps varying ---------- */
const STEP = 60 / 104 / 4;
const CHORDS = [ // bass, then the voicing
  [41, 57, 60, 64, 67], [45, 55, 60, 64, 67], [38, 57, 60, 65, 69], [46, 58, 62, 65, 69],
  [41, 57, 60, 64, 67], [48, 55, 60, 64, 67], [38, 57, 60, 65, 69], [46, 58, 62, 65, 67],
];
const RHYTHMS = [[0, 3, 6, 10, 12], [0, 3, 6, 8, 11, 14], [2, 4, 7, 10, 14], [0, 4, 6, 9, 12]];
let hook = [];
function writeHook() { // two bars of tune, reused so it feels like a tune
  let n = 5;
  hook = [0, 1].map(() => RHYTHMS[Math.floor(Math.random() * RHYTHMS.length)].map((s) => {
    n = Math.max(2, Math.min(10, n + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    return [s, n];
  }));
}
function schedule(ahead) {
  if (at < ctx.currentTime) at = ctx.currentTime + 0.05;
  for (; at < ctx.currentTime + ahead; step++, at += STEP) {
    const s = step % 16, bar = Math.floor(step / 16), part = Math.floor(bar / 8) % 4;
    if (!s) key = nextKey;
    if (step % 256 === 0) writeHook();
    const ch = CHORDS[bar % 8], t = at + (s % 2 ? STEP * 0.14 : 0); // a touch of swing
    const drums = bar >= 4 && !(part === 3 && bar % 8 < 4);
    if (s === 0 || s === 6 || s === 11) ch.slice(1).forEach((m) => tone(music, hz(m + key), t, s ? 0.3 : 0.75, 0.08, { type: 'triangle', attack: 0.01, cut: 3200 }));
    if ([0, 3, 8, 11, 14].includes(s)) { // the upper octave keeps the bass audible on phone speakers
      const f = hz(ch[0] + key + (s === 14 ? 12 : 0));
      tone(music, f, t, 0.26, 0.13); tone(music, f * 2, t, 0.22, 0.12, { type: 'triangle' });
    }
    if (drums) {
      if (s === 0 || s === 8 || (s === 10 && bar % 2)) tone(music, 170, t, 0.2, 0.3, { to: 52, glide: 0.09 });
      if (s === 4 || s === 12) { air(music, t, 0.13, 0.26, 1900); tone(music, 240, t, 0.07, 0.08, { to: 170 }); }
      if (s % 2 === 0) air(music, t, s % 4 ? 0.06 : 0.03, s % 4 ? 0.13 : 0.07, 7000, 8000, 'highpass');
    }
    if (bar >= 2 && part !== 1) for (const [w, n] of hook[bar % 2]) {
      if (w !== s || (bar % 4 === 3 && s > 8)) continue; // leave a breath every fourth bar
      const f = hz(penta(n, 65) + key);
      pluck(music, f, t, 0.38, 0.21); tone(echo, f, t, 0.2, 0.08);
    }
  }
}

/** Offline render used by tools/audio-check.cjs. */
export async function render(what, seconds, n = 1) {
  const keep = [ctx, sfx, speech, music, duck, echo, noise, step, at, key, nextKey, timer];
  const off = new OfflineAudioContext(1, 44100 * seconds, 44100);
  build(off); step = 0; at = 0.05;
  if (what === 'music') schedule(seconds); else FX[what](0.02, n);
  [ctx, sfx, speech, music, duck, echo, noise, step, at, key, nextKey, timer] = keep;
  return (await off.startRendering()).getChannelData(0);
}
