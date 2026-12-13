// The AI judge: Qwen3.5 9B on the owner's home PC, reached through /api/ai. It decides everything: does the answer
// count, why, its spelling, and how common it is. No answer lists, no reference site, no other judge to fall back on:
// when the PC is off the game says so and digging is closed (game.js, wakeJudge).
const AI_URL = location.origin + '/api/ai';

const RARITIES = ['very common', 'common', 'uncommon', 'rare', 'very rare', 'ultra rare'];

const JUDGE = {
  system: `You are the host of a fun word game. Players get a prompt and type one answer. You decide if it counts. Be fair: say yes whenever a sensible person would nod.
Reply with JSON only: {"spelling": "...", "reason": "...", "fits": "yes/no", "rarity": "..."}
- spelling: the player's answer with typos fixed. Never swap in a different answer.
- reason: 10 words at most. First what the answer really is, then why it counts or doesn't ("a car, it bounces on its suspension", "a sea reptile, not a dinosaur", "a city, not a mountain").
- fits: must agree with your reason.
Prompts like "Name something that/with/you..." are open. Say "yes" if it is true in any real way: what the thing does, has or comes with, another meaning of the word, or a common saying (a check bounces, thunder rolls, a tailcoat has tails, a guard carries keys, a comb has teeth, a needle has an eye). A brand or kind of something that fits also fits: any car, truck or car brand bounces and has wheels. Say "no" if it is plainly untrue (a brick does not bounce) or only true by imagination or poetry (a cloud has no teeth).
Prompts like "Name a bird" or "Name a fruit" need a real member of that group. Say "no" to near misses (a bat is not a bird, a carrot is not a fruit, pterodactyls and sea reptiles are not dinosaurs, a character is not a game). Describing words in front are fine ("yellow cardigan" is clothing).
Always say "no" to made-up words ("not a real word"), to the category itself ("fruit" for a fruit), to jokes about people ("your mom") and to anything not family friendly.
- rarity: if 100 random people got this prompt, how many would say this? "very common" = the first thing people say. "common" = often said. "uncommon" = few think of it. "rare" = most would never say it. "very rare" = maybe one person. "ultra rare" = almost nobody even knows it. Describing words don't make it rarer.`,
  schema: {
    type: 'object',
    properties: { spelling: { type: 'string', maxLength: 40 }, reason: { type: 'string', maxLength: 60 }, fits: { type: 'string', enum: ['yes', 'no'] }, rarity: { type: 'string', enum: RARITIES } },
    required: ['spelling', 'reason', 'fits', 'rarity'],
  },
  maxTokens: 60,
};
// Open prompts ("Name something that bounces", "a sea creature with tentacles") reward creative answers, so a "no" there
// gets one more look. Plain categories don't: there the second look waves through near misses (steel, Pluto).
const SECOND = {
  system: `A player of a word game gave an answer that sounds wrong at first. Look again for a true, well-known way it fits: another meaning of the word, a common saying, a special kind of it, or something it does, carries or comes with. Examples: light bounces off mirrors, cheddar is called sharp, a nurse has patients, some bikes fold up, a tire has a tread. It must be true in real life, not imagination, poetry or a stretch.
Reply with JSON only: {"way": "...", "fits": "yes/no"}
- way: 10 words at most, the true way it fits, or "none".
- fits: "yes" only if most people would agree that way is true.`,
  schema: { type: 'object', properties: { way: { type: 'string', maxLength: 60 }, fits: { type: 'string', enum: ['yes', 'no'] } }, required: ['way', 'fits'] },
  maxTokens: 34,
};
// The survey: the answers most people would give, most popular first. Your answer's place in it sets how common it is,
// like a real survey. Same prompt, same list for everyone.
const TOP = {
  system: `You run a survey for a word game. For the prompt, list the 20 answers people give most often, most popular first.
Each answer is one specific thing, named the way people say it ("corn dog", not "corn"; "keys", not "items").
Picture 100 ordinary people answering out loud. Lowercase, no duplicates. Reply with JSON only: {"answers": ["...", "..."]}`,
  schema: { type: 'object', properties: { answers: { type: 'array', items: { type: 'string', maxLength: 30 }, maxItems: 20 } }, required: ['answers'] },
  maxTokens: 220,
};
const TOP_KEY = 'daily-digs:top3';
// Endless burrow: the home PC invents fresh prompts, so nobody gets the same run as their friends
const INVENT = {
  system: `You write prompts for a word game where players try to name an answer few other people would think of.
Write ONE new prompt. Rules: it starts with "Name a", "Name an" or "Name something"; at most 7 words; a clear category with at least 40 real answers that an ordinary 12-year-old could name several of; no breeds, species, varieties or expert-only lists; family friendly; no spelling or letter rules; nothing that needs an opinion.
Reply with JSON only: {"prompt": "..."}`,
  schema: { type: 'object', properties: { prompt: { type: 'string', maxLength: 60 } }, required: ['prompt'] },
  maxTokens: 30, temp: 1,
};
const THEMES = ['animals', 'food', 'drinks', 'places', 'the ocean', 'space', 'school', 'sports', 'music', 'movies', 'jobs', 'the kitchen',
  'the body', 'weather', 'plants', 'history', 'science', 'tools', 'clothes', 'toys', 'holidays', 'vehicles', 'the city', 'farms', 'camping',
  'art', 'games', 'insects', 'birds', 'materials', 'buildings', 'famous people', 'brands', 'countries', 'colors and shapes', 'things at home',
  'the beach', 'winter', 'breakfast', 'desserts', 'fantasy', 'inventions', 'rivers and mountains', 'the internet'];
async function inventPrompt(avoid) {
  if (!judgeBackend) return null;
  const theme = THEMES[(Math.random() * THEMES.length) | 0], r = await judgeBackend.ask(INVENT,
    `Theme: ${theme}. Seed: ${(Math.random() * 1e6) | 0}. Don't repeat any of these: ${avoid.slice(-15).join('; ')}`).catch(() => ({}));
  const p = String(r.prompt || '').replace(/[."!?]+$/, '').replace(/\s+/g, ' ').trim();
  return /^Name (a|an|something)\b/i.test(p) && p.length <= 60 && !/\b(word|letter|rhymes?|breeds?|species|variet(y|ies)|genus)\b/i.test(p) && !isAdult(p, '') && !avoid.includes(p) ? p : null;
}
const topCache = (() => { try { return JSON.parse(localStorage.getItem(TOP_KEY)) || {}; } catch { return {}; } })();
const topWait = {};
// starts when the prompt shows (game.js), so the list is ready by the time you answer
function topList(q) {
  if (topCache[q]) return Promise.resolve(topCache[q]);
  if (!judgeBackend) return Promise.resolve(null);
  return (topWait[q] ||= judgeBackend.ask(TOP, `Prompt: "${q}"`).then(r => {
    const a = Array.isArray(r.answers) ? [...new Set(r.answers.map(x => norm(String(x))).filter(Boolean))].slice(0, 20) : [];
    if (a.length < 5) return null;
    topCache[q] = a; try { localStorage.setItem(TOP_KEY, JSON.stringify(topCache)); } catch {}
    return a;
  }).catch(() => null).finally(() => { delete topWait[q]; }));
}
// "rhino" or "rhinoceros", "goat" or "goats", "helmet" or "viking helmet"
// "hotdog" is "hot dog"
const sameAnswer = (item, words) => { const bare = w => norm(w).replace(/ /g, '').replace(/e?s$/, ''); return words.some(w => w && (bare(item) === bare(w) || bare(item.split(' ').pop()) === bare(w))); };

// bump JUDGE_KEY whenever judging changes, so old verdicts are dropped
const JUDGE_KEY = 'daily-digs:judge13';
try { Object.keys(localStorage).filter(k => /^daily-digs:(judge|smart)/.test(k) && k !== JUDGE_KEY).forEach(k => localStorage.removeItem(k)); } catch {}
const judgeCache = (() => { try { return JSON.parse(localStorage.getItem(JUDGE_KEY)) || {}; } catch { return {}; } })();
const saveJudgeCache = () => { try { localStorage.setItem(JUDGE_KEY, JSON.stringify(judgeCache)); } catch {} };

let judgeBackend = null, judgeLoading = null, judgeAt = 0; // judgeAt: when the AI last answered
// backend.ask(task, text) -> the model's JSON. One quick retry, then it throws: the AI is down.
const homeAI = {
  async ask(task, text) {
    const go = async () => {
      const r = await fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(9000),
        body: JSON.stringify({ system: task.system, text, schema: task.schema, max: task.maxTokens, temp: task.temp || 0 }) });
      if (!r.ok) throw new Error('home PC ' + r.status);
      return r.json();
    };
    const r = await go().catch(() => new Promise(f => setTimeout(f, 400)).then(go)).catch(e => { judgeBackend = null; throw e; });
    judgeAt = Date.now();
    return r;
  },
};
const askJudge = (q, a) => homeAI.ask(JUDGE, `Prompt: "${q}"\nAnswer: ${a}`);
// The PC lets go of the model after 30 idle minutes; loading it again takes ~30 s. Resolves once it really answers.
function loadJudge() {
  if (judgeBackend && Date.now() - judgeAt < 20 * 60e3) return Promise.resolve(judgeBackend);
  return judgeLoading ||= (async () => {
    const r = await fetch(AI_URL, { signal: AbortSignal.timeout(10000) }).then(r => r.json()).catch(() => ({}));
    if (!r.ok) throw new Error('the home PC is off');
    // a made-up seed, so the PC can't answer from memory while the model is still loading
    for (let i = 0; ; i++) try { await askJudge('Name a fruit', `apple ${(Math.random() * 1e6) | 0}`); break; } catch (e) { if (i >= 2) throw e; }
    return (judgeBackend = homeAI);
  })().catch(e => { judgeBackend = null; throw e; }).finally(() => { judgeLoading = null; });
}

// Familiarity: how often a word turns up in what people read and write (Datamuse, per million words). Krillion scores
// word prompts this way; the AI's guess is only the fallback. null when unknown or offline, 0 when the word doesn't exist.
async function familiarity(w) {
  try {
    const j = await (await fetch('https://api.datamuse.com/words?max=1&md=f&sp=' + encodeURIComponent(norm(w)), { signal: AbortSignal.timeout(1500) })).json();
    const hit = j[0]; if (!hit || norm(hit.word) !== norm(w)) return 0;
    return +(hit.tags || []).find(t => t.startsWith('f:'))?.slice(2) || 0.001;
  } catch { return null; }
}
const FAMILIAR = [20, 4, 0.8, 0.1, 0.02]; // per million: very common .. very rare, below that ultra rare
const familiarIdx = f => { const i = FAMILIAR.findIndex(v => f >= v); return i < 0 ? 5 : i; };


// -> { valid, answer, what, rarity, why }. Throws when the AI can't be reached.
async function judge(q, typed) {
  typed = typed.trim().slice(0, 40);
  const key = `${q}|${typed.toLowerCase()}`;
  if (judgeCache[key]) return judgeCache[key];
  const keep = r => { judgeCache[key] = r; saveJudgeCache(); return r; };
  const low = typed.toLowerCase(), no = why => ({ valid: false, answer: low, why });
  // the easy ones never reach the AI
  if (!/[a-z0-9]/i.test(norm(typed))) return no('not a real word');
  if (!wordRule(q, low)) {
    const m = q.match(/(start|end|rhyme)s with (\w+)/i);
    return no(m ? `${low} doesn't ${m[1].toLowerCase()} with ${m[2].toUpperCase()}` : "that doesn't match the rule");
  }
  const head = headNoun(q), bare = w => norm(w).replace(/e?s$/, '');
  if (head && bare(low) === bare(head)) return no(`that's just the category. Name a kind of ${head}`); // "candy" for "Name a candy"
  if (isAdult(low)) return no('keep it family friendly');
  if (/\b(your|ur|yo) ?(mom|mum|mama|momma|mother|dad)\b/i.test(typed)) return no('nice try');

  const fam = familiarity(typed);
  if (/\bword\b/i.test(q)) { // word play: the spelling rule passed, so it only has to be a word
    const f = await fam;
    if (f === 0) return keep(no('not a real word'));
    if (f) return keep({ valid: true, answer: low, what: '', rarity: RARITIES[familiarIdx(f)] });
  }
  const ask = askJudge(q, typed), top = topList(q); // the verdict goes first in line at the PC
  const r = await ask;
  const said = String(r.reason || '').replace(/[.\s]+$/, '');
  let valid = r.fits === 'yes', why = said;
  if (!valid && /^name something\b|\b(with|that|you|which|who)\b/i.test(q) && !/not a real|made.?up|gibberish/i.test(said)) {
    const z = await homeAI.ask(SECOND, `Prompt: "${q}"\nAnswer: ${typed}`);
    if (z.fits === 'yes') { valid = true; why = String(z.way || '').replace(/[.\s]+$/, ''); }
  }
  // the AI may fix the spelling, never swap in another answer
  const fixed = String(r.spelling || '').toLowerCase().trim(), answer = fixed && closeEnough(typed, fixed) ? fixed : low;
  if (!valid) return keep({ valid, answer, why });
  // How common: the AI's guess averaged with how often the word turns up, then the survey has the last word:
  // top 3 very common, next 5 common, the rest uncommon. Not in it: at least uncommon.
  const ai = Math.max(0, RARITIES.indexOf(r.rarity)), f = answer === low ? await fam : await familiarity(answer);
  let i = f && !/\s/.test(answer) ? Math.round((ai + familiarIdx(f)) / 2) : ai;
  const list = await top;
  if (list) {
    const at = list.findIndex(x => sameAnswer(x, [answer, low, answer.split(' ').pop()])); // "red ball" counts as ball
    i = at < 0 ? Math.max(2, i) : at < 3 ? 0 : at < 8 ? 1 : 2;
  }
  return keep({ valid, answer, what: why, rarity: RARITIES[i] });
}
