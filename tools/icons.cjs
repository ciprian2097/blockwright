// Redraws the app icons with the game's own pieces. Needs Playwright and the dev server on :8080.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('http://localhost:8080/');
  for (const [name, size, pad] of [['icon-192', 192, 0.075], ['icon-512', 512, 0.075], ['icon-maskable-512', 512, 0.17], ['apple-touch-icon', 180, 0.075]]) {
    const url = await p.evaluate(async ([size, pad]) => {
      const { drawMark } = await import('./js/materials.js');
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, size);
      g.addColorStop(0, '#4a3490'); g.addColorStop(1, '#24164f'); x.fillStyle = g; x.fillRect(0, 0, size, size);
      drawMark(x, size * pad, size * pad, size * (1 - 2 * pad));
      return c.toDataURL();
    }, [size, pad]);
    fs.writeFileSync(path.join(__dirname, '../public/icons', name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
