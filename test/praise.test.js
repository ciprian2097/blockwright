import test from 'node:test';
import assert from 'node:assert/strict';
import { cheerleader, level, LEVELS } from '../public/js/praise.js';
import { WORDS } from '../public/js/audio.js';

const one = (streak) => ({ lines: 1, swept: false, streak });
test('single lines are praised only in a run', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => level(one(s))), [null, 'run', 'run', 'run', 'run', 'longRun', 'longRun', 'longRun', 'longRun']);
  assert.equal(level({ lines: 0, swept: false, streak: 3 }), null);
  assert.equal(level({ lines: 2, swept: false, streak: 1 }), 'good');
});
test('the voice rests between words, except for the biggest moments', () => {
  const cheer = cheerleader(), two = { lines: 2, swept: false, streak: 1 }, none = { lines: 0, swept: false, streak: 0 };
  assert.ok(cheer(two));
  for (const m of [two, none]) assert.equal(cheer(m), null);
  assert.ok(cheer(two));
  for (const m of [one(3), one(4), none]) assert.equal(cheer(m), null);
  assert.ok(cheer(one(5)));
  assert.ok(cheer({ lines: 4, swept: false, streak: 2 }));
  assert.equal(cheer({ lines: 1, swept: true, streak: 3 }), 'Perfect');
});
test('every word has a recording and none repeats back to back', () => {
  for (const l of Object.values(LEVELS)) for (const w of l.words) assert.ok(WORDS.includes(w));
  const cheer = cheerleader(); let last = '';
  for (let i = 0; i < 200; i++) { const w = cheer({ lines: 4 , swept: false, streak: 1 }); assert.notEqual(w, last); last = w; }
});
