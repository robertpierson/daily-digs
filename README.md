# Daily Digs

A free, open-source, ad-free daily word game. Your groundhog saw its shadow, so it's digging instead. Every rare answer takes it deeper.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frobertpierson%2Fdaily-digs)

## How to play

- **7 prompts a day, 20 seconds each**: "Name a fruit", "Name something with stripes"...
- Say what everybody says and you barely scratch the dirt. Say something rare and you dig deep.
- Every answer gets a rank: *One in a molehill*, *One in a hole lot*, *One in a burrillion*, *One in a chuckillion*, and the rarest, **One in a groundhogillion**.
- **Endless burrow**: prompts never stop. Run out of time three times and you're out of shovels.
- Dig through 9 zones, from Frozen Topsoil to The Core, and turn up 13 finds along the way.
- Tap the groundhog for a boop.
- Everyone gets the same daily prompts. Streaks are saved in your browser. No accounts, ads or tracking.

## The AI judge

There are no answer lists. Every answer is checked live (`judge.js`):

1. **Is it real?** It's looked up on Wikipedia and Wiktionary. No entry means it's made up and gets rejected on the spot. Typos get fixed by Wikipedia's "did you mean" (kilimanjro -> Kilimanjaro).
2. **Does it fit?** An AI **on your own device** reads the entry and answers a strict yes/no ("is a bat, a flying mammal, really a bird?" No). Words with several meanings get a second look ("Mastodon (social network)").
3. **How rare is it?** The AI's guess, blended with how famous the thing is (Wikipedia views), becomes depth.

About one second per answer. Play starts instantly: while the AI is still loading, Wikipedia judges alone.

Which AI runs:

- **[Qwen3.5-2B](https://huggingface.co/Qwen)** in the browser via [WebLLM](https://github.com/mlc-ai/web-llm) and WebGPU. About 1.2 GB, downloaded once, then cached.
- **Chrome's built-in AI** (Gemini Nano) only if there's no WebGPU.

The AI runs on your device. The only thing sent anywhere is your answer word, to Wikipedia and Wiktionary. Without WebGPU the game still works, judged by Wikipedia alone. Power users can try a bigger model with `?model=<WebLLM model id>`, e.g. `?model=Qwen3.5-4B-q4f16_1-MLC`.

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
| `logic.js` | Depth, rarity names, word-play rules, daily rotation |
| `scene.js` | Pixel-art renderer: surface, strata, tunnel, groundhog, finds |
| `game.js` | UI and game flow |

Inspired by rare-answer daily trivia games. Not affiliated with any of them. MIT licensed.
