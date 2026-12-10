// AI judge: decides if an answer fits the prompt, fixes typos, and guesses how rare it is.
// Runs entirely on the player's device. No answer lists, no server.
//   1. An open model in the browser via WebLLM + WebGPU (~1.2 GB, downloaded once, then cached).
//   2. Chrome's built-in AI (Gemini Nano) only when there's no WebGPU.
// Per answer: 1) look it up on Wikipedia / Wiktionary (no entry = made up, rejected; typos fixed by
// Wikipedia's "did you mean"); 2) one short AI call reads the entry: does it fit, how rare is it.
const NB = !!window.NB; // /nb: the AI engine comes from this site, the model from our own GitHub Pages copy
const WEBLLM_URL = NB ? '/vendor/web-llm-0.2.89.js' : 'https://esm.run/@mlc-ai/web-llm@0.2.89';
const NB_MODEL_HOST = 'https://robertpierson.github.io/daily-digs-judge/';
// GitHub won't hold files over 100 MB, so the biggest shard is stored as .part1 + .part2 and joined here
if (NB) self.ddFetch = async req => {
  if (!req.url.startsWith(NB_MODEL_HOST) || !req.url.endsWith('params_shard_0.bin')) return fetch(req);
  const parts = await Promise.all(['.part1', '.part2'].map(p => fetch(req.url + p, { signal: req.signal })));
  const bad = parts.find(r => !r.ok); if (bad) return bad;
  return new Response(new Blob(await Promise.all(parts.map(r => r.blob()))), { headers: { 'Content-Type': 'application/octet-stream' } });
};
// How smart the judge is, picked by the player (saved). Bigger models judge better but load and think slower.
//   home (default): a 9B model on the owner's home PC, reached through /api/ai.
//   When the PC is off, the game drops to what this device can run: low on Chromebooks/phones, else mid or high.
//   low: no AI, Wikipedia alone (instant, nothing to download).
//   mid / high: an open model in the browser (~0.5 GB / ~1.2 GB). /nb only hosts the mid one.
// ?model=<WebLLM model id> forces a browser model (e.g. a bigger one on a strong PC).
const WEAK_DEVICE = /CrOS/.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) < 8;
const SMARTS = {
  low: { name: 'Low', note: 'instant' },
  mid: { name: 'Medium', note: '0.5 GB', model: 'Qwen3.5-0.8B-q4f16_1-MLC' },
  ...(NB ? {} : { high: { name: 'High', note: '1.2 GB', model: 'Qwen3.5-2B-q4f16_1-MLC' } }),
  home: { name: 'Home PC', note: '9B' },
};
const FORCED = new URLSearchParams(location.search).get('model');
let smart = (() => { try { return localStorage.getItem('daily-digs:smart'); } catch { return null; } })();
if (!SMARTS[smart]) smart = 'home'; // everyone starts on the home PC; the picker is the fallback
const deviceSmart = () => (WEAK_DEVICE ? 'low' : NB ? 'mid' : 'high'); // when the home PC is off: what this device can run without lag
const AI_URL = location.origin + '/api/ai';

const RARITIES = ['very common', 'common', 'uncommon', 'rare', 'very rare', 'ultra rare'];

// Two tiny AI calls per answer. RATE runs while Wikipedia loads, FIT reads the reference entry.
// The model never decides on its own whether a word exists: no reference entry = made up.
const RATE = {
  system: `You help judge a word game. Players get a prompt like "Name a fruit" and type one answer.
Reply with JSON only: {"rarity": "...", "what": "..."}
- what: at most 6 honest words saying what the answer actually is, and how it fits the prompt if it does (e.g. "a tropical fruit", "a flying mammal", "a vehicle with a horn").
- rarity: if you asked 100 random people the prompt, how many would give this answer?
  "very common" = the first thing most people say (apple for fruit, dog for mammal)
  "common" = well known, often said (mango, kiwi)
  "uncommon" = known but few think of it (pomegranate, apricot)
  "rare" = most people would never say it (lychee, persimmon)
  "very rare" = few people even know it (durian, rambutan)
  "ultra rare" = obscure, expert level (salak, ackee, cupuacu)`,
  schema: {
    type: 'object',
    properties: { rarity: { type: 'string', enum: RARITIES }, what: { type: 'string', maxLength: 50 } },
    required: ['rarity', 'what'],
  },
  maxTokens: 40,
};
const FIT = {
  system: `You are a strict, literal fact checker for a word game. Decide if an answer truly fits the prompt.
You get a reference note (Wikipedia or a dictionary) that says what the answer is. Use it to know what the thing is, then use common knowledge for the rest: the note won't list every feature (a bull has horns even if the note never says so). Words can have several meanings: the answer fits if any real meaning of it fits the prompt.
Prompts that describe a feature (something with horns, something huge, something red, something that has wheels) fit if the thing usually has that feature in any real sense (a car has a horn, a tower is huge, a ladybug is red). A part called by that word counts too: a car has a horn, a needle has an eye, a bed has a head.
Wrong category is "no" (a carrot is not a fruit, a bat is not a bird, a shark is not a mammal, Toronto is not a US state).
A plain dictionary word is not the name of a game, app or brand. Obscure answers that truly fit are "yes".
Some prompts name a use, not a kind of thing (a pizza topping, an ice cream flavor, a sandwich filling). The note only says what the answer is, so judge the use: it fits if people really use it that way (ham is a pizza topping even though the note calls it pork; mango is an ice cream flavor). Things that are not food, and parts of the dish itself, are "no" (an oven, a country or the crust is not a pizza topping; a spoon is not an ice cream flavor).
Jokes, insults and pranks are "no" ("your mom" is not something huge, a person you know is not an answer).
Reply with JSON only: {"fits": "yes"} or {"fits": "no"}`,
  schema: { type: 'object', properties: { fits: { type: 'string', enum: ['yes', 'no'] } }, required: ['fits'] },
  maxTokens: 14,
};
const HOST = {
  system: `You are a fair game-show host for a word game. Players answer prompts like "Name something with horns". Accept an answer if it fits the prompt in any real, common-sense way, including a part or feature called by that word (a car has a horn, a needle has an eye, a shoe has a tongue). Reject answers that don't fit, and reject jokes, insults and pranks (\"your mom\" is not something huge). Reply with JSON only: {"fits": "yes"} or {"fits": "no"}`,
  schema: FIT.schema, maxTokens: 14,
};
// The survey: the answers most people would give, most popular first. Your answer's place in it sets how common it is,
// like a real survey. Home PC only (a browser model is too slow for a list). Same prompt, same list for everyone.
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
  if (judgeBackend?.name !== 'Home PC') return null;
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
  if (judgeBackend?.name !== 'Home PC') return Promise.resolve(null);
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

// bump JUDGE_KEY whenever judging changes, so old verdicts (e.g. made-up words let through) are dropped
const JUDGE_KEY = 'daily-digs:judge11';
try { Object.keys(localStorage).filter(k => k.startsWith('daily-digs:judge') && k !== JUDGE_KEY && k !== 'daily-digs:judge-ready').forEach(k => localStorage.removeItem(k)); } catch {}
const judgeCache = (() => { try { return JSON.parse(localStorage.getItem(JUDGE_KEY)) || {}; } catch { return {}; } })();
const saveJudgeCache = () => { try { localStorage.setItem(JUDGE_KEY, JSON.stringify(judgeCache)); } catch {} };

let judgeBackend = null, judgeLoading = null;

const hasChromeAI = async () => {
  try { return typeof LanguageModel !== 'undefined' && (await LanguageModel.availability()) !== 'unavailable'; } catch { return false; }
};
const hasWebGPU = async () => !!navigator.gpu && !!(await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null));
const canRunAI = async () => (await hasWebGPU()) || (await hasChromeAI());

// backend.ask(task, text) -> parsed JSON. onProgress(fraction 0..1, text)
// WebGPU model first: it's much faster than Chrome's built-in AI, which can also sit on a silent multi-GB install.
function setSmart(level, keep = true) {
  if (!SMARTS[level] || level === smart) return;
  smart = level; if (keep) try { localStorage.setItem('daily-digs:smart', level); } catch {}
  const old = judgeBackend; judgeBackend = null; judgeLoading = null; old?.unload?.(); // free the GPU
}
// the home PC answers in ~0.3 s when it's on; one quick check before trusting it
const homeBackend = () => ({
  name: 'Home PC',
  ask: async (task, text) => {
    const r = await fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ system: task.system, text, schema: task.schema, max: task.maxTokens, temp: task.temp || 0 }) });
    if (!r.ok) throw new Error('home PC ' + r.status);
    return r.json();
  },
});
function loadJudge(onProgress = () => {}) {
  if (judgeBackend) return Promise.resolve(judgeBackend);
  if (smart === 'low' && !FORCED) return Promise.reject(new Error('low'));
  const level = smart;
  return judgeLoading ||= (async () => {
    if (level === 'home' && !FORCED) {
      onProgress(0.5, 'Calling the home PC');
      const r = await fetch(AI_URL, { signal: AbortSignal.timeout(6000) }).then(r => r.json()).catch(() => ({}));
      if (!r.ok) throw new Error('the home PC is off');
      const b = homeBackend();
      onProgress(0.8, 'Waking up the home PC AI');
      for (let i = 0; ; i++) { // a cold PC takes ~30 s to load the model into its GPU
        try { await b.ask(FIT, 'Prompt: "Name a fruit"\nAnswer: apple\nNote: Apple: An apple is the round, edible fruit of an apple tree.\nIs apple really a fruit?'); break; }
        catch (e) { if (i >= 4 || level !== smart) throw e; }
      }
      return level === smart ? (judgeBackend = b) : Promise.reject(new Error('changed'));
    }
    if (!(await hasWebGPU()) && (await hasChromeAI())) {
      const make = task => LanguageModel.create({
        initialPrompts: [{ role: 'system', content: task.system }],
        monitor: m => m.addEventListener('downloadprogress', e => onProgress(e.loaded, 'Downloading the AI judge')),
      });
      const bases = new Map([[RATE, await make(RATE)], [FIT, await make(FIT)]]);
      return (judgeBackend = {
        name: 'Chrome built-in AI',
        ask: async (task, text) => parseJSON(await (await bases.get(task).clone()).prompt(text, { responseConstraint: task.schema })),
      });
    }
    navigator.storage?.persist?.().catch(() => {}); // ask the browser not to evict the download
    const WEBLLM_MODEL = FORCED || SMARTS[level].model;
    const webllm = await import(WEBLLM_URL);
    const make = appConfig => webllm.CreateMLCEngine(WEBLLM_MODEL, {
      appConfig,
      initProgressCallback: p => {
        const mb = +(/(\d+)MB fetched/.exec(p.text) || [])[1];
        onProgress(p.progress, mb && p.progress > 0.01
          ? `Downloading the AI judge, one time only: ${mb} of ${Math.round(mb / p.progress)} MB`
          : /^Loading model/.test(p.text) ? 'Loading the AI judge' : 'Getting the AI judge ready');
      },
    });
    const base = webllm.prebuiltAppConfig.model_list.find(r => r.model_id === WEBLLM_MODEL);
    const ours = NB && base && { ...webllm.prebuiltAppConfig, model_list: [{ ...base,
      model: NB_MODEL_HOST + 'qwen-0.8b', model_lib: location.origin + '/vendor/' + base.model_lib.split('/').pop() }] };
    const engine = ours ? await make(ours).catch(() => make(undefined)) : await make(undefined); // our copy first, then Hugging Face
    const b = {
      name: WEBLLM_MODEL,
      unload: () => engine.unload().catch(() => {}),
      ask: async (task, text) => parseJSON((await engine.chat.completions.create({
        messages: [{ role: 'system', content: task.system }, { role: 'user', content: text }],
        temperature: 0, max_tokens: task.maxTokens,
        response_format: { type: 'json_object', schema: JSON.stringify(task.schema) },
        extra_body: { enable_thinking: false },
      })).choices[0].message.content),
    };
    // warm up: the first run of each JSON schema compiles GPU kernels and a grammar, which is slow
    onProgress(1, 'Waking up the AI judge');
    await b.ask(RATE, 'Prompt: "Name a fruit"\nAnswer: apple');
    await b.ask(FIT, 'Prompt: "Name a fruit"\nAnswer: apple\nNote: Apple: An apple is the round, edible fruit of an apple tree.\nIs apple really a fruit?');
    try { localStorage.setItem('daily-digs:judge-ready', '1'); } catch {}
    if (level !== smart) { b.unload(); throw new Error('changed'); } // picked another level while loading
    return (judgeBackend = b);
  })().catch(e => { judgeLoading = null; throw e; });
}

// Reference lookup: Wikipedia article (exact title, redirects fix common typos) or Wiktionary entry.
// -> { found, title, note, desc, views } ; found is null if the lookup itself failed (offline, rate limit).
const WP = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&pvipdays=30'
  + '&prop=extracts|description|pageprops|pageviews&ppprop=disambiguation&exintro=1&explaintext=1&exsentences=3';
const WT = 'https://en.wiktionary.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=extracts&explaintext=1';
const getJSON = async url => (await fetch(url, { signal: AbortSignal.timeout(3000) })).json();
const firstPage = j => Object.values(j.query?.pages || {})[0];

async function lookup(word) {
  const [wp, wt] = await Promise.all([
    getJSON(WP + '&titles=' + encodeURIComponent(word)).catch(() => null),
    getJSON(WT + '&titles=' + encodeURIComponent(word.toLowerCase())).catch(() => null),
  ]);
  if (!wp && !wt) return { found: null };
  const p = wp && firstPage(wp), d = wt && firstPage(wt);
  const views = p && !('missing' in p) ? Object.values(p.pageviews || {}).reduce((s, v) => s + (v || 0), 0) : null;
  if (p && !('missing' in p) && !p.pageprops && p.extract)
    return { found: true, title: p.title, desc: p.description || '', views,
      note: `${p.title}: ${p.extract.replace(/\s+/g, ' ').slice(0, 500)}` };
  if (d && !('missing' in d) && d.extract) {
    // English section of the dictionary entry only
    const en = (d.extract.split(/\n== /).find(x => x.startsWith('English')) || '').replace(/\s+/g, ' ').slice(0, 500);
    if (en) return { found: true, title: d.title, desc: '', views, note: `${d.title} (dictionary): ${en}` };
  }
  // disambiguation page: the word is real, the note is a list of meanings
  if (p && p.pageprops) return { found: true, title: p.title, desc: '', views, note: `${p.title}: ${(p.extract || '').replace(/\s+/g, ' ').slice(0, 500)}` };
  return { found: false };
}

// second chance for words with several meanings: "mastodon" the animal vs "Mastodon (social network)"
async function otherMeaning(answer, ask) {
  try {
    const j = await getJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=search&srlimit=5&srsearch='
      + encodeURIComponent(`${answer} ${ask}`));
    const hit = (j.query?.search || []).find(h => h.title.toLowerCase().startsWith(answer + ' ('));
    return hit ? await lookup(hit.title) : null;
  } catch { return null; }
}

// a phrase with no page of its own: the top search hit, only if every word of the phrase is in its title or snippet
async function phraseHit(typed) {
  try {
    const j = await getJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=search&srlimit=3&srsearch=' + encodeURIComponent(typed));
    const words = norm(typed).split(' ').filter(w => w.length > 2);
    return (j.query?.search || []).find(h => { const t = norm(`${h.title} ${h.snippet.replace(/<[^>]+>/g, '')}`); return words.every(w => t.includes(w)); })?.title || null;
  } catch { return null; }
}

// Familiarity: how often a word turns up in what people read and write (Datamuse, per million words). Krillion scores
// word prompts this way; the AI's guess is only the fallback. null when unknown or offline.
async function familiarity(w) {
  try {
    const j = await getJSON('https://api.datamuse.com/words?max=1&md=f&sp=' + encodeURIComponent(norm(w)));
    const hit = j[0]; if (!hit || norm(hit.word) !== norm(w)) return null;
    return +(hit.tags || []).find(t => t.startsWith('f:'))?.slice(2) || null;
  } catch { return null; }
}
const FAMILIAR = [20, 4, 0.8, 0.1, 0.02]; // per million: very common .. very rare, below that ultra rare
const familiarIdx = f => { const i = FAMILIAR.findIndex(v => f >= v); return i < 0 ? 5 : i; };

// typo fix: Wikipedia's "did you mean", or a top search hit spelled almost the same
async function suggest(typed, strict) {
  try {
    const j = await getJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&list=search&srinfo=suggestion&srlimit=5&srsearch='
      + encodeURIComponent(typed));
    const opts = [j.query?.searchinfo?.suggestion, ...(j.query?.search || []).flatMap(h => [h.title, h.title.split(' ').pop()])];
    // word-play prompts: the spelling is the answer, so only a one-letter slip gets fixed ("undertry" is not "underarm")
    return opts.find(t => t && (strict ? typoDist(norm(typed).replace(/ /g, ''), norm(t).replace(/ /g, ''), 1) <= 1 : closeEnough(typed, t))) || null;
  } catch { return null; }
}

// Parse the model's JSON; if it got cut off, salvage the "key": "value" pairs it did finish.
function parseJSON(raw) {
  try { return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch {
    return Object.fromEntries([...raw.matchAll(/"(\w+)"\s*:\s*"([^"]*)"/g)].map(m => [m[1], m[2]]));
  }
}

// No AI yet: the short description or first sentence must name what the prompt asks for,
// or mention the prompt's topic there while the full entry names it ("Pepperoni ... pizza ... topping").
function looseFit(q, r) {
  // ponytail: open "Name something huge / with horns" prompts can't be checked from an entry; without the AI any real word counts
  if (/^name (something|anything|a thing)\b/i.test(q)) return true;
  const short = `${r.desc || ''} ${(r.note || '').split(/\. /)[0]}`;
  return headHit(q, short) || (mentions(q, short) && headHit(q, r.note)) || foodRole(q, r);
}

// -> { valid, answer, what, rarity, why }
// Until the AI has loaded, answers are judged from the reference entry alone, so play starts instantly.
async function judge(q, typed) {
  typed = typed.trim().slice(0, 40);
  const key = `${q}|${typed.toLowerCase()}`;
  if (judgeCache[key]) return judgeCache[key];
  const word = /\bword\b/i.test(q), ask = q.replace(/^name /i, '');
  const b = judgeBackend; // null while still loading
  const top = topList(q), fam = familiarity(typed);
  const rate = b ? b.ask(RATE, `Prompt: "${q}"\nAnswer: ${typed}`).catch(() => ({})) : Promise.resolve({}); // runs during lookup
  let answer = typed.toLowerCase(), ref = await lookup(typed), fixed = false;
  // before any typo fix ("big ball" is not "big bill"): "lotus fruit" tries "lotus", then Wikipedia's best page, then the last word
  if (ref.found === false && /\s/.test(typed)) {
    const h = headNoun(q), short = h && typed.replace(new RegExp(`\\b${h}(e?s)?\\b`, 'i'), ' ').replace(/\s+/g, ' ').trim();
    for (const hit of short && short !== typed ? [short] : [await phraseHit(typed), typed.split(/\s+/).pop()]) {
      const r2 = hit ? await lookup(hit) : { found: false };
      if (r2.found) { ref = r2; break; }
    }
  }
  if (ref.found === false) {
    const fix = await suggest(typed, word);
    if (fix) { const r2 = await lookup(fix); if (r2.found) { ref = r2; answer = fix.toLowerCase(); fixed = true; } }
  }
  if (ref.found === false) return { valid: false, answer, why: 'not a real word' }; // made up: no AI needed
  if (ref.found && !word && closeEnough(typed, ref.title)) answer = ref.title.toLowerCase();
  if (!wordRule(q, answer)) {
    const m = q.match(/(start|end|rhyme)s with (\w+)/i);
    return { valid: false, answer, why: m ? `${answer} doesn't ${m[1].toLowerCase()} with ${m[2].toUpperCase()}` : "that doesn't match the rule" };
  }
  // "candy" for "Name a candy" is the category, not an answer
  const head = headNoun(q), bare = w => norm(w).replace(/e?s$/, '');
  if (!word && head && bare(answer) === bare(head)) return { valid: false, answer, why: `that's just the category. Name a kind of ${head}` };
  if (isAdult(`${typed} ${answer}`, ref.desc)) return { valid: false, answer, why: 'keep it family friendly' };
  if (/\b(your|ur|yo) ?(mom|mum|mama|momma|mother|dad)\b/i.test(typed)) return { valid: false, answer, why: 'nice try' };
  const rated = await rate;
  const said = fixed ? '' : String(rated.what || '').split(/[;.]/)[0].trim().slice(0, 50); // after a typo fix it describes the typo
  // no AI yet: the short description or first sentence must name what the prompt asks for
  let offline = false; // the AI dropped out mid-answer (home PC went off): judge from the entry, don't cache
  const fit = async r => !b ? looseFit(q, r)
    : (await b.ask(FIT, `Prompt: "${q}"\nAnswer: ${answer}${said && !/^something\b/i.test(ask) ? ` (${said})` : ''}` // a guessed description steers feature prompts wrong ("car: a vehicle with a grille")
      + `\nNote: ${r.note || 'none (lookup failed)'}\n${/^something\b/i.test(ask)
        ? `Does ${answer} fit "${ask}" in any real sense (a part or feature with that name counts)?` : `Is ${answer} really ${ask}?`}`)
      .catch(() => { offline = true; return { fits: looseFit(q, r) ? 'yes' : 'no' }; })).fits === 'yes'
      || (topicHit(q, said) && mentions(q, r.note)) // backstop a flaky "no" only when the reference agrees
      || foodRole(q, r); // "chicken" for a pizza topping: the entry is about the bird, but it's a food
  // word-play prompts are settled by the spelling rule plus the dictionary
  let valid = word || await fit(ref);
  if (!valid && ref.found) {
    const alt = await otherMeaning(answer, headNoun(q) || ask); // "mole animal" finds Mole (animal)
    if (alt?.found && await fit(alt)) { valid = true; ref = alt; }
  }
  // feature prompts get a second opinion without the note, which anchors the model on what the thing is (car: no horns?)
  if (!valid && b && !offline && /^something\b/i.test(ask))
    valid = (await b.ask(HOST, `Prompt: "${q}"\nAnswer: ${answer}\nDoes it fit?`).catch(() => ({}))).fits === 'yes';
  const what = valid ? said || (word ? '' : (ref.desc || '').split(/[,;]/)[0].slice(0, 60)) : '';
  // a survey counts "red ball" and "school globe" as ball and globe: a describing word in front doesn't make it rarer.
  // A thing with its own Wikipedia article ("snow globe") is its own answer
  const t = norm(answer), rt = ref.found ? norm(ref.title || '') : '';
  const own = rt === t && !/\(dictionary\):/.test(ref.note || '');
  const plain = word || !/\s/.test(t) || own ? answer : rt && rt !== t && t.includes(rt) ? rt : t.split(' ').pop();
  const pref = plain === answer || norm(plain) === rt ? ref : await lookup(plain);
  const aiIdx = rated.rarity && plain === answer ? Math.max(0, RARITIES.indexOf(rated.rarity)) : null; // the AI rated the whole phrase
  const f = plain !== answer || fixed ? await familiarity(plain) : await fam, famIdx = f ? familiarIdx(f) : null;
  const viewIdx = word || pref.views == null ? null : blendRarity(null, pref.views);
  // three signals, like a survey would see them: the AI's guess, how famous the thing is, how often the word turns up.
  // The middle one wins, so one odd signal (a viral Wikipedia page, a rare spelling) can't swing it
  const sig = (word && famIdx != null ? [famIdx] : [aiIdx, viewIdx, famIdx]).filter(x => x != null).sort((a, b) => a - b);
  let rIdx = sig.length ? sig[(sig.length - 1) >> 1] : 3;
  const list = valid && await top;
  if (list) { // in the survey: top 3 very common, next 5 common, the rest uncommon. Not in it: at least uncommon
    const i = list.findIndex(x => sameAnswer(x, [answer, typed, answer.replace(/ \(.*\)$/, ''), plain]));
    rIdx = i < 0 ? Math.max(2, rIdx) : i < 3 ? 0 : i < 8 ? 1 : 2;
  }
  const r = { valid, answer: answer.replace(/ \(.*\)$/, ''), what, rarity: RARITIES[rIdx] };
  if (!valid) { // say what it is, so a "no" isn't a mystery: Wikipedia's own description first, the AI's guess second
    const is = (!word && (ref.desc || '').split(/[,;]/)[0].trim().slice(0, 60)) || said;
    if (is) r.why = `${r.answer}: ${is[0].toLowerCase() + is.slice(1)}`;
  }
  if (ref.found && b && !offline) { judgeCache[key] = r; saveJudgeCache(); }
  return r;
}
