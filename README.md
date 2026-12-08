# Daily Digs

A free, open-source, ad-free daily word game. Your groundhog saw its shadow, so it's digging instead. Every rare answer takes it deeper.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Frobertpierson%2Fdaily-digs)

## How to play

- **7 prompts a day**. Pick a speed: *Chill* 45 s, *Normal* 30 s, *Hard* 20 s (1.5x coins) or *Frantic* 12 s (2x coins). The clock pauses while the judge thinks. Prompts like "Name a fruit", "Name something with stripes"...
- Say what everybody says and you barely scratch the dirt. Say something rare and you dig deep.
- Every answer gets a rank: *Common as dirt*, *Groundhog approved*, *Deep dig*, *Burrow legend*, and the rarest, **One in a groundhogillion**.
- **Endless burrow**: prompts never stop. Run out of time three times and you're out of shovels.
- Dig through 9 zones, from Frozen Topsoil to The Core.
- The rank colors fill a five-step ladder after every answer. Rare answers glow, burst and shake the screen.
- **Presets**: 7 prompts from one topic (Food & Drink, Animals, Geography, Sports & Games, Music & Movies, Science & Space, Around the House, History & Myth; 30 prompts each). A preset never repeats a prompt until you've seen all 30.
- **Party**: make a party, share the 4-letter code, and up to 8 friends dig the same 7 prompts at the same time with a live scoreboard. Your squad waits beside you on the snow in their costumes. The party leader (crown) picks the topic and speed, starts the dig, can lock the party, kick players and pass the crown.
- **Coins, boxes and a locker**: every answer earns coins (rarer answers earn more), plus a depth bonus of 1 coin per 150 m, so deeper digs always pay more. Endless, presets and parties pay half of the daily rate. Spend them in the Shop:
  - **Backyard Box**: mouse, house cat, bunny, raccoon, beaver, and the mythic moon bunny
  - **Snowy Box**: penguin, husky, polar bear, arctic fox, snowy husky, snow leopard, and the mythic yeti
  - **Wild Box**: red fox, red panda, baby dragon, unicorn, the legendary golden groundhog, and the mythic galaxy unicorn

  Rarities: common, uncommon, rare, epic, legendary, and mythic (0.5% per box).

  Every box opening is a show: the chest rattles harder the rarer the prize, light leaks out, the lid blows off. Epic and up take over the whole screen. Mythics black out the screen, set off rainbow fireworks everywhere, then everything rushes into the chest and it bursts. Spares stack up in your Locker; sell them for part of a box's price (common 4 coins up to mythic 150).
- **Burrow Pass**: play the daily dig days in a row. Your best streak unlocks coins (30, 60, 100, 200 and 300: enough for five Wild Boxes by day 14) and pass-only costumes: hamster (day 2), frog (day 5), koala (day 10) and the royal groundhog (day 30).
- The groundhog wears the costume while it digs. Its buck teeth always give it away. Give a *Burrow legend* or better in costume and the disguise slips.
- Tap the groundhog: every costume has its own move and pops its own emote (the cat wiggles for a fish, the husky shakes for a bone).
- Everyone gets the same daily prompts. Streaks are saved in your browser. No accounts, ads or tracking.

## The AI judge

There are no answer lists. Every answer is checked live (`judge.js`):

1. **Is it real?** It's looked up on Wikipedia and Wiktionary. No entry means it's made up and gets rejected on the spot. Typos get fixed by Wikipedia's "did you mean" (kilimanjro -> Kilimanjaro).
2. **Does it fit?** An AI **on your own device** reads the entry and answers a strict yes/no ("is a bat, a flying mammal, really a bird?" No). Words with several meanings get a second look ("Mastodon (social network)").
3. **How rare is it?** The AI's guess, blended with how famous the thing is (Wikipedia views), becomes depth.

About one second per answer. Play starts instantly: while the AI is still loading, Wikipedia judges alone.

Which AI runs:

- **[Qwen3.5](https://huggingface.co/Qwen)** in the browser via [WebLLM](https://github.com/mlc-ai/web-llm) and WebGPU: the 0.8B model on phones (about 400 MB), the 2B model on computers (about 1.2 GB). Downloaded once, then cached; the page shows the megabytes as they come in.
- **Chrome's built-in AI** (Gemini Nano) only if there's no WebGPU.

The AI runs on your device. The only thing sent anywhere is your answer word, to Wikipedia and Wiktionary. Without WebGPU the game still works, judged by Wikipedia alone. Power users can try a bigger model with `?model=<WebLLM model id>`, e.g. `?model=Qwen3.5-4B-q4f16_1-MLC`.

Parties connect players directly (WebRTC through [PeerJS](https://peerjs.com)). PeerJS's free public server only introduces players to each other. What gets shared with your party: your name, costume and scores.

## Flashing lights

Rare box openings flash, shake and fill the screen with color, and the shop says so up front. Everything that flickers stays under three flashes a second (the WCAG 2.3.1 limit for seizure safety): the screen pulse is under 2 Hz, fireworks burst at most three times a second, and each opening has one soft flash. **Calm mode** (in the shop and the page footer) turns off flashing, shaking and screen effects; it's on automatically if your device asks for reduced motion.

## Run locally

No build step. Any static server works:

```sh
python -m http.server 5173
```

Logic checks: `node test.js`

To add a daily prompt, add a line to `PROMPTS` in `prompts.js`; preset prompts live in `PACKS` in the same file. Costume art is generated: edit `tools/costumes.py`, then run `python tools/costumes.py` (add `--preview` for a PNG, needs Pillow).

## Files

| File | What |
|------|------|
| `prompts.js` | Daily prompt pool and topic presets |
| `judge.js` | On-device AI judge |
| `logic.js` | Depth, rarity names, word-play rules, daily rotation |
| `scene.js` | Pixel-art renderer: surface, strata, tunnel, groundhog |
| `game.js` | UI and game flow, packs, party, pass, coins, boxes, locker |
| `costumes.js` | Costume pixel art, generated by `tools/costumes.py` |

Inspired by rare-answer daily trivia games. Not affiliated with any of them. MIT licensed.

## School version: /nb

[daily-digs.vercel.app/nb](https://daily-digs.vercel.app/nb) is the same game, saves and parties included, for networks
whose filters block code and AI hosts. It loads nothing from unpkg, esm.run, Google Fonts or Hugging Face:

- PeerJS, the WebLLM engine, the model library and the fonts are served from this site (`vendor/`).
- The AI judge model (Qwen3.5 0.8B) comes from our own copy on GitHub Pages,
  [robertpierson/daily-digs-judge](https://github.com/robertpierson/daily-digs-judge), with Hugging Face as a backup.
  Its biggest file is stored in two parts (GitHub's 100 MB limit) and joined in the browser.
- Still outside: Wikipedia (the reference judge) and the PeerJS party server. If a network blocks those,
  the game says so and keeps going.

`vendor/web-llm-0.2.89.js` is the npm build of @mlc-ai/web-llm 0.2.89 with one change: model files are fetched
through `self.ddFetch` so the split file can be joined.

## Accounts (built, switched off)

Guests play with their save on this device only. An account keeps coins and skins on every device, and a guest
who signs in brings their skins along. Sign in with a username, an email, or Google. The admin sandbox never syncs.

- `account.js`: the sign-in screen and save sync. Off while `BACKEND` is `null`.
- `supabase/migrations/`: a `profiles` table (one save per player, row-level security: you can only read and write your own save).
- `supabase/functions/signup`: makes username or email accounts already confirmed, so sign up never needs to send email.
  Username accounts sign in as `name@players.daily-digs.vercel.app`, an address that never gets mail.

To switch it on: create a free Supabase project, run the migration, deploy `signup` (with JWT checks off, it validates its own input),
fill in `BACKEND` with the project URL and publishable key, and add a `/sb/:path*` rewrite to the project URL in `vercel.json`
so `/nb` reaches it through this site. For Google: make an OAuth client in Google Cloud, turn on the Google provider in
Supabase Auth with it, set the Site URL to https://daily-digs.vercel.app, then set `google: true`.

