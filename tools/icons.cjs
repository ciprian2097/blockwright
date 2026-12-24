// Redraws the app icons with the game's own glass blocks. Needs Playwright and the dev server on :8080.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('http://localhost:8080/');
  for (const [name, size, pad] of [['icon-192', 192, 0.14], ['icon-512', 512, 0.14], ['icon-maskable-512', 512, 0.23], ['apple-touch-icon', 180, 0.14]]) {
    const url = await p.evaluate(async ([size, pad]) => {
      const { sprite } = await import('./js/materials.js');
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d'); x.fillStyle = '#0e7a72'; x.fillRect(0, 0, size, size);
      const s = (size * (1 - 2 * pad)) / 3, o = size * pad;
      ['24.', '235', '215'].forEach((r, j) => [...r].forEach((v, i) => v !== '.' && x.drawImage(sprite(0, +v, s), o + i * s, o + j * s, s, s)));
      return c.toDataURL();
    }, [size, pad]);
    fs.writeFileSync(path.join(__dirname, '../public/icons', name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
