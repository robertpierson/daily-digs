# Daily Digs

A free, open-source, ad-free daily word game. Your groundhog saw its shadow, so it's digging instead. Every rare answer takes it deeper.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frobertpierson%2Fdaily-digs)

## How to play

- **7 prompts a day, 20 seconds each**: "Name a fruit", "Name something with stripes"...
- Say what everybody says and you barely scratch the dirt. Say something rare and you dig deep.
- Every answer gets odds ("about 1 in 340 people would say that") and a rank: *One in a molehill*, *One in a hole lot*, *One in a burrillion*, *One in a chuckillion*, and the rarest, **One in a groundhogillion**.
- Dig through 9 zones, from Frozen Topsoil to The Core, and turn up 13 finds along the way.
- Tap the groundhog for a boop.
- Everyone gets the same daily prompts. Unlimited practice burrows. Streaks are saved in your browser. No accounts, ads or tracking.

## The AI judge

There are no answer lists. An AI running **on your own device** rules on every answer (`judge.js`):

1. It fixes your spelling, says what the thing is, and rates how rare the answer is (very common ... ultra rare).
2. It reads the opening of the Wikipedia article for your answer, so it doesn't have to guess about obscure things (solenodon, rambutan, casu marzu).
3. A second, strict question checks that it really fits ("is a bat, a flying mammal, really a bird?" No). Word-play prompts ("rhymes with DIG") are also checked by spelling.
4. The rarity becomes depth. The clock pauses while the judge thinks.

Which AI runs:

- **Chrome's built-in AI** (Gemini Nano) if your browser has it.
- Otherwise **[Qwen3.5-2B](https://huggingface.co/Qwen)** in the browser via [WebLLM](https://github.com/mlc-ai/web-llm) and WebGPU. About 1.2 GB, downloaded once on your first dig, then cached.

The AI runs on your device. The only thing sent anywhere is your answer word, to Wikipedia's public search. Needs a browser with WebGPU (recent Chrome, Edge, or Safari) or Chrome's built-in AI. Power users can try a bigger model with `?model=<WebLLM model id>`, e.g. `?model=Qwen3.5-4B-q4f16_1-MLC`.

## Run locally

No build step. Any static server works:

```sh
python -m http.server 5173
```

Logic checks: `node test.js`

To add a prompt, add a line to `prompts.js`.

## Files

| File | What |
|------|------|
| `prompts.js` | Prompt pool |
| `judge.js` | On-device AI judge |
| `logic.js` | Depth, odds, rarity names, word-play rules, daily rotation |
| `scene.js` | Pixel-art renderer: surface, strata, tunnel, groundhog, finds |
| `game.js` | UI and game flow |

Inspired by rare-answer daily trivia games. Not affiliated with any of them. MIT licensed.
