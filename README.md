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
- **Shadow Dodge** (a party game, full screen): every groundhog sits in its own burrow. Whoever is up names an answer to duck back down, and the next groundhog pops up. The clouds part on a hidden clock (10 to 30 seconds, still running between turns; ducking with under 8 seconds left tops it back up to 8). When the sun breaks through, whoever is up sees their shadow and loses a life (2 each), and a new prompt starts. No repeats within a prompt. Last groundhog standing wins.
- **Pokes**: in a party, tap a friend's groundhog to poke them. They feel it, and everyone sees it.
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

Pick how smart the judge is on the home screen (**AI smartness**):

- **Low**: no AI, Wikipedia judges alone. Instant, nothing to download. The default on Chromebooks, phones and low-memory devices, where a browser model makes the game lag.
- **Medium / High**: [Qwen3.5](https://huggingface.co/Qwen) 0.8B (about 0.5 GB) or 2B (about 1.2 GB) in the browser via [WebLLM](https://github.com/mlc-ai/web-llm) and WebGPU. Downloaded once, then cached. High is the default on computers. Without WebGPU, Chrome's built-in AI (Gemini Nano) is used instead.
- **Home PC**: Qwen3.5 9B on the owner's home PC (RTX 4070), reached through `/api/ai`. Smartest, and light on the device playing. When the PC is off, Wikipedia judges alone.

With Low, Medium and High only your answer word leaves your device (to Wikipedia and Wiktionary). With Home PC the prompt, your answer and its Wikipedia note also go to the home PC. Power users can force a browser model with `?model=<WebLLM model id>`, e.g. `?model=Qwen3.5-4B-q4f16_1-MLC`.

How Home PC works: `tools/home-ai/bridge.js` runs on the PC next to [Ollama](https://ollama.com). It opens a free Cloudflare quick tunnel and posts the tunnel's address to Supabase (`ai_host`, migration `20261208000000_home_ai_host.sql`). `api/ai.js` on Vercel looks the address up and passes judge calls through, so school filters only ever see daily-digs.vercel.app. The bridge only takes judge-shaped calls (short text in, at most 64 tokens of JSON out) and is rate limited. `start-hidden.vbs` starts it at login with no window.

Parties talk through this site: each player's game posts and picks up party messages about twice a second (`/sb` -> Supabase `party_sync`, migration `20261208010000_party_relay.sql`). No peer-to-peer, so school Wi-Fi that blocks WebRTC can't stop a join. Messages are deleted once delivered and anything left over after 10 minutes. What gets shared with your party: your name, costume and scores.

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

- The WebLLM engine, the model library and the fonts are served from this site (`vendor/`). Parties and the Home PC AI also go through this site.
- The AI judge model (Qwen3.5 0.8B) comes from our own copy on GitHub Pages,
  [robertpierson/daily-digs-judge](https://github.com/robertpierson/daily-digs-judge), with Hugging Face as a backup.
  Its biggest file is stored in two parts (GitHub's 100 MB limit) and joined in the browser.
- Still outside: Wikipedia (the reference judge). If a network blocks it,
  the game says so and keeps going.

`vendor/web-llm-0.2.89.js` is the npm build of @mlc-ai/web-llm 0.2.89 with one change: model files are fetched
through `self.ddFetch` so the split file can be joined.

## Accounts

Guests play with their save on this device only. An account keeps coins and skins on every device, and a guest
who signs in brings their skins along. Sign in with a username, an email, or Google. The admin sandbox never syncs.

- `account.js`: the sign-in screen and save sync. Setting `BACKEND` to `null` switches accounts off.
- `supabase/migrations/`: a `profiles` table (one save per player, row-level security: you can only read and write your own save).
- `supabase/functions/signup`: makes username or email accounts already confirmed, so sign up never needs to send email.
  Username accounts sign in as `name@players.daily-digs.vercel.app`, an address that never gets mail.

Username and email sign-in are live on the free Supabase project `daily-digs`. `/nb` reaches it through the `/sb/:path*`
rewrite in `vercel.json`, so filters only see this site. Google sign-in is on too. How it was set up: make an OAuth client in Google Cloud, turn on the Google provider in
Supabase Auth with it, set the Site URL to https://daily-digs.vercel.app, then set `google: true`.

