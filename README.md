# Daily Digs

A free, open-source, ad-free daily word game. Your groundhog saw its shadow, so it's digging instead. Every rare answer takes it deeper.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frobertpierson%2Fdaily-digs)

## How to play

- **7 prompts a day, 20 seconds each**: "Name a fruit", "Name something with stripes"...
- Say what everybody says and you barely scratch the dirt. Say something rare and you dig deep.
- Every answer gets odds ("about 1 in 340 people would say that") and a rank, from *One in a handful* down to **One in a groundhog**.
- Dig through 9 zones, from Frozen Topsoil to The Core, and turn up 13 finds along the way.
- Everyone gets the same daily dig. Unlimited practice burrows. Streaks are saved in your browser. No accounts, ads or tracking.

## How rarity works

1. **Answers you can give** (~12,900): a hand-written core list per prompt (`prompts.js`) plus thousands more pulled from [WordNet](https://wordnet.princeton.edu/), an open English dictionary (`bank.js`).
2. **How rare each answer is**: a local AI model, [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), reads each prompt and scores how likely a person is to give each answer. That score is blended with how common the word is in everyday English. It runs once, offline, on a dev machine, and the result is baked into `bank.js`, so players never download a model and everyone gets identical scores.
3. **Depth**: the ranked list becomes odds on a Zipf curve, and the odds become meters on a log scale.

Typos are forgiven: one slip for short words, two or three for long ones (`pinapple`, `girafe`, `missisippi`).

## Run locally

No build step. Any static server works:

```sh
python -m http.server 5173
```

Logic checks: `node test.js`

## Rebuild the answer bank

```sh
pip install nltk wordfreq
python tools/expand.py            # WordNet -> tools/extras.json
cd tools && npm install
node score.mjs                    # local AI scores (resumable, ~1 hour on a laptop CPU)
node build.mjs                    # -> bank.js
```

To add a prompt, add a line to `prompts.js` (most common answers first), map it to WordNet roots in `tools/expand.py` if it fits, and rebuild.

## Files

| File | What |
|------|------|
| `prompts.js` | Prompts and hand-curated common answers |
| `bank.js` | Generated: extra answers ranked by AI and word frequency |
| `logic.js` | Matching, autocorrect, odds, depth, daily rotation |
| `scene.js` | Pixel-art renderer: surface, strata, tunnel, sprites, finds |
| `game.js` | UI and game flow |
| `tools/` | Offline bank builders (not needed to play or deploy) |

Inspired by rare-answer daily trivia games. Not affiliated with any of them. MIT licensed. Word data: WordNet 3.0 (Princeton license), wordfreq (MIT; data CC BY-SA 4.0).
