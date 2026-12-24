import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

test('every file the game needs is stored for offline play', () => {
  const root = new URL('../public/', import.meta.url), src = readFileSync(new URL('sw.js', root), 'utf8');
  const files = new Function('self', `${src}; return FILES;`)({ addEventListener() {} });
  const skip = ['_headers', 'sw.js', 'index.html', 'fonts/LICENSE.txt'];
  const real = readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => `${e.parentPath}/${e.name}`.replace(/\/+/g, '/').split('/public/')[1]).filter((f) => !skip.includes(f));
  assert.deepEqual(files.filter((f) => f !== './').map((f) => f.slice(2)).sort(), real.sort());
});
