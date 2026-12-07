// Run: node test.js
const assert = require('assert');
const PROMPTS = require('./prompts.js');
const BANK = require('./bank.js');
const L = require('./logic.js');

const P = PROMPTS.map(p => L.prepare(p, BANK[p.q]));
const get = q => P.find(p => p.q === q);
P.forEach(p => assert(p.answers.length >= 20, `too few answers: ${p.q}`));
Object.keys(BANK).forEach(q => assert(PROMPTS.some(p => p.q === q), `bank prompt not in prompts.js: ${q}`));

const fruit = get('Name a fruit'), mammal = get('Name a mammal');
const is = (p, input, want) => {
  const r = L.match(p, input);
  assert(r && r.display === want, `${p.q}: "${input}" -> ${r && r.display}, wanted ${want}`);
  return r;
};
is(fruit, 'Apple', 'apple');
is(fruit, '  The BANANA ', 'banana');
is(fruit, 'cherries', 'cherry');
is(fruit, 'dragonfruit', 'dragon fruit');
is(mammal, 'horses', 'horse');
is(mammal, 'Mountain Lion', 'cougar');
assert.equal(L.match(fruit, 'apples').fixed, false);

// autocorrect
for (const [p, typo, want] of [
  [fruit, 'pinapple', 'pineapple'], [fruit, 'bananna', 'banana'], [fruit, 'strawbery', 'strawberry'],
  [fruit, 'watermellon', 'watermelon'], [fruit, 'pomegranite', 'pomegranate'],
  [mammal, 'tigr', 'tiger'], [mammal, 'lino', 'lion'], [mammal, 'girafe', 'giraffe'], [mammal, 'elefant', 'elephant'],
  [mammal, 'rhinocerous', 'rhino'], [mammal, 'hippopotamous', 'hippo'], [mammal, 'kangeroo', 'kangaroo'],
  [get('Name a holiday'), 'chrismas', 'christmas'], [get('Name a vegetable'), 'brocolli', 'broccoli'],
  [get('Name a US state'), 'massachusets', 'massachusetts'], [get('Name a US state'), 'missisippi', 'mississippi'],
]) assert(is(p, typo, want).fixed);

// junk still rejected, short words not over-corrected
for (const junk of ['asdfgh', 'zzzz', 'qwertyuiop', 'car', 'hammer']) assert.equal(L.match(fruit, junk), null, `fruit accepted ${junk}`);
assert.equal(L.match(mammal, 'cat').display, 'cat');

// bank grows recognition
assert(L.match(fruit, 'jujube'), 'jujube');
assert(L.match(mammal, 'pronghorn'), 'pronghorn');
assert(L.match(get('Name a bird'), 'bobolink'), 'bobolink');

// depth
assert(L.meters(0, 200) < 100, 'top answer is shallow');
assert.equal(L.meters(1999, 2000), 1000);
assert(L.meters(49, 50) < 600, 'closed lists (US states) cap lower');
for (let r = 1; r < 500; r++) assert(L.meters(r, 500) >= L.meters(r - 1, 500));
assert.equal(L.tier(L.meters(1999, 2000)).label, 'One in a groundhog');
assert.equal(L.odds(0, 1), 1);

// daily rotation
assert.equal(L.dayNumber('2026-12-06'), 1);
assert.equal(L.dayNumber('2027-03-01'), 86);
const d1 = L.dailyIndices(1, P.length);
assert.equal(d1.length, 7);
assert.deepEqual(d1, L.dailyIndices(1, P.length));
const seen = new Set();
for (let d = 1; d <= Math.floor(P.length / 7); d++) L.dailyIndices(d, P.length).forEach(i => {
  assert(!seen.has(i), 'repeat within first cycle'); seen.add(i);
});
for (let d = -5; d < 400; d++) assert.equal(new Set(L.dailyIndices(d, P.length)).size, 7);

console.log(`ok — ${P.length} prompts, ${P.reduce((s, p) => s + p.answers.length, 0)} answers`);
