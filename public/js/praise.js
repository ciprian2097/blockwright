// When the voice speaks and what it says: big clears, and runs of smaller ones.
// Rest is how many silent moves must pass before that level may speak again.
export const LEVELS = {
  good: { words: ['Great', 'Awesome', 'Excellent'], rest: 2 },
  run: { words: ['Great', 'Awesome', 'Excellent', 'Amazing'], rest: 3 },
  longRun: { words: ['Excellent', 'Amazing', 'Incredible'], rest: 3 },
  triple: { words: ['Amazing', 'Incredible'], rest: 1 },
  huge: { words: ['Incredible', 'Unbelievable'], rest: 0 },
  sweep: { words: ['Perfect'], rest: 0 },
};
/** streak: clearing moves in a row, where the combo has not gone out in between. */
export function level({ lines, swept, streak }) {
  if (swept) return 'sweep';
  if (lines >= 4) return 'huge';
  if (lines === 3) return 'triple';
  if (lines === 2) return 'good';
  if (!lines || streak < 2) return null;
  return streak >= 6 ? 'longRun' : 'run';
}
/** Call the result once per move. It returns the word to say, or null for silence. */
export function cheerleader(rng = Math.random) {
  const bags = {}; // each level's words are shuffled and used up before any returns
  let silent = 99, last = '';
  return (move) => {
    silent++;
    const k = level(move);
    if (!k || silent <= LEVELS[k].rest) return null;
    if (!bags[k]?.length) bags[k] = LEVELS[k].words.map((w) => [rng(), w]).sort((a, b) => a[0] - b[0]).map((w) => w[1]);
    if (bags[k][0] === last && bags[k].length > 1) bags[k].push(bags[k].shift());
    silent = 0;
    return (last = bags[k].shift());
  };
}
