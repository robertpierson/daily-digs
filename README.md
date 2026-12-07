# Daily Digs ⛏

A free, open-source, ad-free daily word game about a groundhog digging toward the center of the earth.

**Play:** https://robertpierson.github.io/daily-digs/

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frobertpierson%2Fdaily-digs)

- **7 prompts a day, 20 seconds each** ("Name a fruit", "Name something with stripes"…)
- Obvious answers barely scratch the dirt. **Rare answers dig deep** (up to 1,000 m per prompt).
- Everyone gets the same daily dig. Reach 7,000 m to hit the core.
- Unlimited practice digs. Stats and streaks saved in your browser. No accounts, no ads, no tracking.

## Run locally

No build step. Any static server works:

```sh
python -m http.server 5173
# open http://localhost:5173
```

Run the logic checks:

```sh
node test.js
```

## How it works

| File | What |
|------|------|
| `prompts.js` | Prompt pool. Each answer list is ordered most common → rarest. `/` separates aliases. |
| `logic.js` | Answer matching (plurals, spacing, typos), scoring, daily prompt rotation. |
| `game.js` | Canvas scene (strata, tunnel, groundhog) + UI. |

Rarity is a hand-curated ranking, not live player data. Adding a prompt = add one line to `prompts.js` and run `node test.js`.

## Contributing

PRs welcome, especially new prompts and missing answers. Keep lists ordered from most common to rarest.

## Deploy

Static site, deploys to Vercel with zero config.

Inspired by rare-answer daily trivia games. Not affiliated with any of them.

MIT licensed.
