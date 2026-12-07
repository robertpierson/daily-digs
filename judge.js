// AI judge: decides if an answer fits the prompt, fixes typos, and guesses how rare it is.
// Runs entirely on the player's device. No answer lists, no server.
//   1. Chrome's built-in AI (Gemini Nano) when the browser has it.
//   2. Otherwise an open model in the browser via WebLLM + WebGPU (~1.2 GB, downloaded once, then cached).
// Per answer: 1) the AI fixes spelling, says what it is, rates rarity; 2) we fetch the Wikipedia intro
// for it (facts for the AI, plus pageviews as a fame signal); 3) a strict yes/no "does it really fit?".
const WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89';
// ?model=<WebLLM model id> picks another model (e.g. a bigger one on a strong PC).
const WEBLLM_MODEL = new URLSearchParams(location.search).get('model') || 'Qwen3.5-2B-q4f16_1-MLC';

const RARITIES = ['very common', 'common', 'uncommon', 'rare', 'very rare', 'ultra rare'];

const DESCRIBE = {
  system: `You help judge a word game. Players get a prompt like "Name a fruit" and type one answer.
Reply with JSON only: {"answer": "...", "rarity": "...", "what": "..."}
- answer: the player's answer in lowercase with typos fixed (pinapple -> pineapple, elefant -> elephant). Never swap in a different answer.
- what: at most 6 honest words saying what that thing actually is (e.g. "a root vegetable", "a flying mammal", "a city in Canada", "not a real word").
- rarity: if you asked 100 random people the prompt, how many would give this answer?
  "very common" = the first thing most people say (apple for fruit, dog for mammal)
  "common" = well known, often said (mango, kiwi)
  "uncommon" = known but few think of it (pomegranate, apricot)
  "rare" = most people would never say it (lychee, persimmon)
  "very rare" = few people even know it (durian, rambutan)
  "ultra rare" = obscure, expert level (salak, ackee, cupuacu)`,
  schema: {
    type: 'object',
    properties: { answer: { type: 'string', maxLength: 40 }, rarity: { type: 'string', enum: RARITIES }, what: { type: 'string', maxLength: 60 } },
    required: ['answer', 'rarity', 'what'],
  },
  maxTokens: 48,
};

const VERIFY = {
  system: `You are a strict, literal fact checker for a word game. Decide if an answer truly fits the prompt.
You may get a Wikipedia note about the answer. Trust it over your own memory. Words can have several meanings: the answer fits if any real meaning of it fits the prompt.
Wrong category is "no" (a carrot is not a fruit, a bat is not a bird, a shark is not a mammal, Toronto is not a US state).
Made-up words are "no". For rhymes, the word must really rhyme. Obscure answers that truly fit are "yes".
Reply with JSON only: {"fits": "yes"} or {"fits": "no"}`,
  schema: { type: 'object', properties: { fits: { type: 'string', enum: ['yes', 'no'] } }, required: ['fits'] },
  maxTokens: 12,
};

const judgeCache = (() => { try { return JSON.parse(localStorage.getItem('daily-digs:judge')) || {}; } catch { return {}; } })();
const saveJudgeCache = () => { try { localStorage.setItem('daily-digs:judge', JSON.stringify(judgeCache)); } catch {} };

let judgeBackend = null, judgeLoading = null;

const hasChromeAI = async () => {
  try { return typeof LanguageModel !== 'undefined' && (await LanguageModel.availability()) !== 'unavailable'; } catch { return false; }
};
const canRunAI = async () => (await hasChromeAI()) || (!!navigator.gpu && !!(await navigator.gpu.requestAdapter().catch(() => null)));

// backend.ask(task, text) -> parsed JSON. onProgress(fraction 0..1, text)
function loadJudge(onProgress = () => {}) {
  if (judgeBackend) return Promise.resolve(judgeBackend);
  return judgeLoading ||= (async () => {
    if (await hasChromeAI()) {
      const make = task => LanguageModel.create({
        initialPrompts: [{ role: 'system', content: task.system }],
        monitor: m => m.addEventListener('downloadprogress', e => onProgress(e.loaded, 'Downloading the AI judge')),
      });
      const bases = new Map([[DESCRIBE, await make(DESCRIBE)], [VERIFY, await make(VERIFY)]]);
      return (judgeBackend = {
        name: 'Chrome built-in AI',
        ask: async (task, text) => parseJSON(await (await bases.get(task).clone()).prompt(text, { responseConstraint: task.schema })),
      });
    }
    const webllm = await import(WEBLLM_URL);
    const engine = await webllm.CreateMLCEngine(WEBLLM_MODEL, {
      initProgressCallback: p => onProgress(p.progress, p.text.startsWith('Fetching') ? 'Downloading the AI judge (once)' : 'Waking up the AI judge'),
    });
    const b = {
      name: WEBLLM_MODEL,
      ask: async (task, text) => parseJSON((await engine.chat.completions.create({
        messages: [{ role: 'system', content: task.system }, { role: 'user', content: text }],
        temperature: 0, max_tokens: task.maxTokens,
        response_format: { type: 'json_object', schema: JSON.stringify(task.schema) },
        extra_body: { enable_thinking: false },
      })).choices[0].message.content),
    };
    // warm up: the first run of each JSON schema compiles GPU kernels and a grammar, which is slow
    onProgress(1, 'Waking up the AI judge');
    await b.ask(DESCRIBE, 'Prompt: "Name a fruit"\nPlayer\'s answer: "apple"');
    await b.ask(VERIFY, 'Prompt: "Name a fruit"\nAnswer: apple\nIs apple really a fruit?');
    return (judgeBackend = b);
  })().catch(e => { judgeLoading = null; throw e; });
}

// Wikipedia article for an answer: its opening (so a small model isn't guessing about obscure things)
// and its views over 30 days (a fame signal for rarity). { note: '', views: null } for word-play or misses.
async function wikiLookup(answer, ask) {
  const none = { note: '', views: null };
  if (/\bword\b/i.test(ask)) return none;
  const api = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&pvipdays=30'
    + '&prop=extracts|pageprops|pageviews&ppprop=disambiguation&exintro=1&explaintext=1&exsentences=4';
  const get = async q => {
    const res = await fetch(api + q, { signal: AbortSignal.timeout(2500) });
    const page = Object.values((await res.json()).query?.pages || {})[0];
    if (!page?.extract || page.pageprops) return null;
    return {
      note: `${page.title}: ${page.extract.replace(/\s+/g, ' ').slice(0, 600)}`,
      views: Object.values(page.pageviews || {}).reduce((s, v) => s + (v || 0), 0),
    };
  };
  try {
    // exact article first ("okapi" -> Okapi), then best search hit for misses
    return (await get(`&titles=${encodeURIComponent(answer)}`))
      || (await get(`&generator=search&gsrlimit=1&gsrsearch=${encodeURIComponent(answer)}`)) || none;
  } catch { return none; }
}

// Parse the model's JSON; if it got cut off, salvage the "key": "value" pairs it did finish.
function parseJSON(raw) {
  try { return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch {
    return Object.fromEntries([...raw.matchAll(/"(\w+)"\s*:\s*"([^"]*)"/g)].map(m => [m[1], m[2]]));
  }
}

// -> { valid, answer, what, rarity }
async function judge(q, typed) {
  typed = typed.trim().slice(0, 40);
  const key = `${q}|${typed.toLowerCase()}`;
  if (judgeCache[key]) return judgeCache[key];
  const b = await loadJudge();
  const d = await b.ask(DESCRIBE, `Prompt: "${q}"\nPlayer's answer: "${typed}"`);
  // the model may fix spelling only; a different word ("fig" -> "dig") means we judge what was typed
  const fixed = String(d.answer || '').toLowerCase().trim().slice(0, 40);
  const ok = fixed && closeEnough(typed, fixed);
  const answer = ok ? fixed : typed.toLowerCase();
  const what = ok ? String(d.what || '').split(/[,;.]/)[0].trim().slice(0, 60) : ''; // first clause only
  const ask = q.replace(/^name /i, '');
  const wiki = await wikiLookup(answer, ask);
  const v = await b.ask(VERIFY, `Prompt: "${q}"\nAnswer: ${answer}${what ? ` (${what})` : ''}`
    + (wiki.note ? `\nWikipedia note: ${wiki.note}` : '') + `\nIs ${answer} really ${ask}?`);
  // word-play prompts must pass the spelling rule; otherwise the model's own description can back up a flaky "no"
  const valid = wordRule(q, answer) && (v.fits === 'yes' || (!/\bword\b/i.test(q) && topicHit(q, what)));
  const aiIdx = Math.max(0, RARITIES.indexOf(d.rarity));
  const r = { valid, answer, what, rarity: RARITIES[blendRarity(aiIdx, wiki.views)] };
  judgeCache[key] = r; saveJudgeCache();
  return r;
}
