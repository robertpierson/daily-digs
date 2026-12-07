// Run: node test.js
const assert = require('assert');
const PROMPTS = require('./prompts.js');
const L = require('./logic.js');

const P = PROMPTS.map(L.prepare);

// data sanity: report answers dropped as duplicates
PROMPTS.forEach((p, i) => {
  const raw = p.a.split(',').length;
  if (P[i].answers.length !== raw) {
    const kept = new Set(P[i].answers.map(a => a.display));
    const dropped = p.a.split(',').map(s => s.split('/')[0].trim()).filter(s => !kept.has(s));
    console.warn(`dup in "${p.q}":`, dropped.join(', '));
  }
  assert(P[i].answers.length >= 20, `too few answers: ${p.q}`);
});

const fruit = P.find(p => p.q === 'Name a fruit');
assert.equal(L.match(fruit, 'Apple').rank, 0);
assert.equal(L.match(fruit, 'apples').rank, 0);
assert.equal(L.match(fruit, '  The BANANA ').rank, 1);
assert.equal(L.match(fruit, 'cherries').display, 'cherry');
assert.equal(L.match(fruit, 'pinapple').display, 'pineapple'); // typo
assert.equal(L.match(fruit, 'dragonfruit').display, 'dragon fruit');
assert.equal(L.match(fruit, 'car'), null);
assert.equal(L.match(fruit, ''), null);
const mammal = P.find(p => p.q === 'Name a mammal');
assert.equal(L.match(mammal, 'horses').display, 'horse');
assert.equal(L.match(mammal, 'Mountain Lion').display, 'cougar');

assert.equal(L.meters(0, 50), 50);
assert.equal(L.meters(49, 50), 1000);
assert(L.meters(25, 50) > 400 && L.meters(25, 50) < 600);

assert.equal(L.dayNumber('2026-12-06'), 1);
assert.equal(L.dayNumber('2027-03-01'), 86);
const d1 = L.dailyIndices(1, P.length);
assert.equal(d1.length, 7);
assert.deepEqual(d1, L.dailyIndices(1, P.length)); // deterministic
assert.equal(new Set(d1).size, 7);
// first full cycle has no repeats across days
const seen = new Set();
for (let d = 1; d <= Math.floor(P.length / 7); d++) L.dailyIndices(d, P.length).forEach(i => {
  assert(!seen.has(i), 'repeat within first cycle'); seen.add(i);
});
for (let d = -5; d < 400; d++) assert.equal(new Set(L.dailyIndices(d, P.length)).size, 7);

console.log(`ok — ${P.length} prompts, ${P.reduce((s, p) => s + p.answers.length, 0)} answers`);
