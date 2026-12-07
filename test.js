// Run: node test.js   (game logic only; the AI judge runs in the browser)
const assert = require('assert');
const PROMPTS = require('./prompts.js');
const L = require('./logic.js');

assert.equal(new Set(PROMPTS).size, PROMPTS.length, 'duplicate prompt');

// the AI may fix spelling, not swap answers
for (const [typed, fixed] of [['pinapple', 'pineapple'], ['elefant', 'elephant'], ['The Bananas', 'banana'], ['missisippi', 'mississippi'], ['dog', 'dogs']])
  assert(L.closeEnough(typed, fixed), `${typed} -> ${fixed}`);
for (const [typed, fixed] of [['plutonium', 'cheese'], ['car', 'cat'], ['asdfgh', 'apple']])
  assert(!L.closeEnough(typed, fixed), `${typed} -> ${fixed} should be refused`);

// word-play rules
const W = (q, a) => L.wordRule(q, a);
assert(W('Name a word that rhymes with DIG', 'fig') && W('Name a word that rhymes with DIG', 'shindig'));
assert(!W('Name a word that rhymes with DIG', 'dog') && !W('Name a word that rhymes with DIG', 'dig'));
assert(W('Name a word that starts with UNDER', 'underdog') && !W('Name a word that starts with UNDER', 'under'));
assert(W('Name a word that ends with HOG', 'groundhog') && !W('Name a word that ends with HOG', 'hogwash'));
assert(W('Name a word with a double O', 'moon') && !W('Name a word with a double O', 'mon'));
assert(W('Name a fruit', 'anything'));

// the AI's description backs up its verdict
assert(L.topicHit('Name a fruit', 'a tropical fruit with spiky skin'));
assert(L.topicHit('Name a social media app', 'a social media platform'));
assert(L.topicHit('Name something with stripes', 'a horse with black and white stripes'));
assert(!L.topicHit('Name a fruit', 'a root vegetable'));
assert(!L.topicHit('Name a bird', 'a flying mammal'));
assert(!L.topicHit('Name a fruit', 'not a real fruit'));
assert(!L.topicHit('Name a fruit', 'a made-up fruit'));
assert(!L.topicHit('Name a US state', 'a city in Canada'));

// rarity blend: AI call + fame
assert.equal(L.blendRarity(0, 60000), 0);          // apple
assert.equal(L.blendRarity(5, 58000), 3);          // kilimanjaro: AI said ultra rare, it's famous
assert.equal(L.blendRarity(1, 1908), 3);           // bobolink: AI said common, few know it
assert.equal(L.blendRarity(1, 139), 3);            // shindig
assert.equal(L.blendRarity(4, null), 4);           // no article

// depth: each rarity bucket stays in its band, deterministic per answer
const want = { 'very common': 1, common: 1, uncommon: 2, rare: 3, 'very rare': 4, 'ultra rare': 5 };
for (const w of ['apple', 'kiwi', 'salak', 'casu marzu', 'x'])
  for (const [b, level] of Object.entries(want)) {
    const m = L.meters(b, w);
    assert.equal(L.tier(m).level, level, `${b} ${w} ${m}`);
    assert.equal(m, L.meters(b, w.toUpperCase()));
  }
assert.equal(L.tier(1000).label, 'One in a groundhogillion');
assert.equal(L.tier(0).label, 'Not a scratch');
assert(L.mentions('Name a fruit', 'Apple: An apple is the round, edible fruit of a tree.') && !L.mentions('Name a fruit', 'a root vegetable'));
assert.equal(L.blendRarity(null, 60000), 0);
assert(L.mentions('Name something in a toy box', 'A teddy bear is a stuffed toy in the form of a bear.'));
assert(!L.mentions('Name something you can open', 'You can see it.'));

// daily rotation
assert.equal(L.dayNumber('2026-12-06'), 1);
assert.equal(L.dayNumber('2027-03-01'), 86);
const d1 = L.dailyIndices(1, PROMPTS.length);
assert.equal(d1.length, 7);
assert.deepEqual(d1, L.dailyIndices(1, PROMPTS.length));
const seen = new Set();
for (let d = 1; d <= Math.floor(PROMPTS.length / 7); d++) L.dailyIndices(d, PROMPTS.length).forEach(i => {
  assert(!seen.has(i), 'repeat within first cycle'); seen.add(i);
});
for (let d = -5; d < 400; d++) assert.equal(new Set(L.dailyIndices(d, PROMPTS.length)).size, 7);

console.log(`ok — ${PROMPTS.length} prompts`);
