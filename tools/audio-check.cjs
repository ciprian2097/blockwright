// Renders music and effects to WAV and measures them. Needs Playwright and the dev server on :8080.
// Usage: node tools/audio-check.cjs <output folder>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const out = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('http://localhost:8080/');
  const jobs = [['music', 74], ['lift', 0.5], ['back', 0.5], ['shelf', 0.5], ['place', 0.5], ['clear', 1.2, 1], ['clear', 1.2, 4], ['clear', 1.2, 8], ['sweep', 2.5], ['over', 2]];
  const table = [];
  for (const [name, sec, n = 1] of jobs) {
    const b64 = await p.evaluate(async ([name, sec, n]) => {
      const d = await (await import('./js/audio.js')).render(name, sec, n), i16 = new Int16Array(d.length);
      d.forEach((v, i) => { i16[i] = Math.max(-1, Math.min(1, v)) * 32767; });
      const u = new Uint8Array(i16.buffer); let s = '';
      for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
      return btoa(s);
    }, [name, sec, n]);
    const pcm = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
    h.writeUInt32LE(44100, 24); h.writeUInt32LE(88200, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    const file = name + (name === 'clear' ? '-x' + n : '');
    fs.writeFileSync(path.join(out, file + '.wav'), Buffer.concat([h, pcm]));
    let peak = 0, loud = 0;
    for (let i = 0; i + 8820 <= pcm.length / 2; i += 2205) { // loudest 200 ms
      let e = 0;
      for (let j = i; j < i + 8820; j++) { const v = pcm.readInt16LE(j * 2) / 32768; e += v * v; peak = Math.max(peak, Math.abs(v)); }
      loud = Math.max(loud, Math.sqrt(e / 8820));
    }
    table.push({ sound: file, peak: +peak.toFixed(3), loudestDb: +(20 * Math.log10(loud)).toFixed(1) });
  }
  console.table(table);
  await b.close();
})();
