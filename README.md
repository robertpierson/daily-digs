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
- **Coins, boxes and a locker**: every answer earns coins (rarer answers earn more), plus a depth bonus of 1 coin per 150 m, so deeper digs always pay more. Endless, presets and parties pay half of the daily rate. Spend them on boxes at the top of the Locker:
  - **Backyard Box**: mouse, house cat, bunny, raccoon, beaver, and the mythic moon bunny
  - **Snowy Box**: penguin, husky, polar bear, arctic fox, snowy husky, snow leopard, and the mythic yeti
  - **Wild Box**: red fox, red panda, baby dragon, unicorn, the legendary golden groundhog, and the mythic galaxy unicorn

  Rarities: common, uncommon, rare, epic, legendary, and mythic (0.5% per box).

  Every box opening is a show: the chest rattles harder the rarer the prize, light leaks out, the lid blows off. Epic and up take over the whole screen. Mythics black out the screen, set off rainbow fireworks everywhere, then everything rushes into the chest and it bursts. Spares stack up in your Locker; sell them for part of a box's price (common 4 coins up to mythic 150).
- **Friends**: sign in, pick a username, add friends by theirs. See how deep each of them dug in today's daily, where you rank against everyone, and the day's deepest digs. The board shows usernames and depths only, never emails (`supabase/migrations/20261212000000_daily_board_friends.sql`).
- **Prompts per round**: presets and party digs can be 1, 3, 5 or 7 prompts. The daily is always 7, so everyone (and the friends board) plays the same dig.
- **Burrow Pass**: play the daily dig days in a row. Your best streak unlocks coins (30, 60, 100, 200 and 300: enough for five Wild Boxes by day 14) and pass-only costumes: hamster (day 2), frog (day 5), koala (day 10) and the royal groundhog (day 30).
- The groundhog wears the costume while it digs.
- Tap the groundhog: every costume has its own move and pops its own emote (the cat wiggles for a fish, the husky shakes for a bone).
- Everyone gets the same daily prompts. Streaks are saved in your browser. Accounts are optional. No ads or tracking.
- **Wrong call?** Tap it next to a rejection or a result when the judge gets one wrong. It sends only the prompt, the answer and the judge's call, with no name or account, so the judge can be tuned from real mistakes.

## The AI judge

There are no answer lists and no reference site. One AI decides everything (`judge.js`): Qwen3.5 9B, running on the owner's home PC (RTX 4070).

1. **Does it count?** One call fixes the spelling, says what the answer is, and rules on it. Open prompts ("Name something that bounces") reward creative answers, so a "no" there gets a second look. A rejection always says why.
2. **How rare is it?** The AI's guess averaged with how often the word turns up in everyday text ([Datamuse](https://www.datamuse.com/api/)), then checked against a survey the AI makes of the 20 most popular answers to that prompt.

Under a second per answer. The clock keeps running while an answer is judged, so junk answers don't buy thinking time. An answer sent before the bell still counts.

**When the PC is off, digging is closed.** The game says so, hides every way to start, and opens again by itself when the PC is back. If it drops out in the middle of a dig, the clock stops until it returns.

How it works: `tools/home-ai/bridge.js` runs on the PC next to [Ollama](https://ollama.com). It opens a free Cloudflare quick tunnel and posts the tunnel's address to Supabase (`ai_host`, migration `20261208000000_home_ai_host.sql`). `api/ai.js` on Vercel looks the address up and passes judge calls through, so school filters only ever see daily-digs.vercel.app. The bridge only takes judge-shaped calls (short text in, at most 240 tokens of JSON out), is rate limited, and remembers answers it already judged. `start-hidden.vbs` starts it at login with no window and restarts it if it stops; the bridge restarts Ollama if that stops.

Parties talk through this site: each player's game posts and picks up party messages about twice a second (`/sb` -> Supabase `party_sync`, migration `20261208010000_party_relay.sql`). No peer-to-peer, so school Wi-Fi that blocks WebRTC can't stop a join. Messages are deleted once delivered and anything left over after 10 minutes. What gets shared with your party: your name, costume and scores.

## Flashing lights

Rare box openings flash, shake and fill the screen with color, and the Locker says so up front. Everything that flickers stays under three flashes a second (the WCAG 2.3.1 limit for seizure safety): the screen pulse is under 2 Hz, fireworks burst at most three times a second, and each opening has one soft flash. **Calm mode** (in the Locker and the page footer) turns off flashing, shaking and screen effects; it's on automatically if your device asks for reduced motion.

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
| `judge.js` | AI judge (asks the home PC) |
| `logic.js` | Depth, rarity names, word-play rules, daily rotation |
| `scene.js` | Pixel-art renderer: surface, strata, tunnel, groundhog |
| `game.js` | UI and game flow, packs, party, pass, coins, boxes, locker |
| `costumes.js` | Costume pixel art, generated by `tools/costumes.py` |

Inspired by rare-answer daily trivia games. Not affiliated with any of them. MIT licensed.

## School version: /nb

[daily-digs.vercel.app/nb](https://daily-digs.vercel.app/nb) is the same game, saves and parties included, for networks
whose filters block code and AI hosts. It loads nothing from unpkg or Google Fonts:

- The fonts are served from this site (`vendor/`). Parties and the AI judge also go through this site.
- Still outside: Datamuse (how common a word is). If a network blocks it, the AI's own guess is used.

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


## Admin app (owner only)

`tools/admin/` is a desktop app for the owner's PC: give coins or skins by username or email, look up players
(coins, skins, digs, streak, today's depth), rename, ban (off every board) or reset them, see the AI judge's speed and
restart it, and read "Wrong call?" reports. The desktop icon runs `start-admin.vbs`, which starts `server.js` and opens
it in its own Edge window.

How it stays locked:
- It only listens on 127.0.0.1, so nothing on the internet can reach it, and it refuses requests that aren't addressed to 127.0.0.1.
- Each launch makes a new random token. Only the window it opens gets it, and the server quits a minute after the window closes.
- The real secret is `%USERPROFILE%\dd-ai\key.txt` (the same one the AI bridge uses). It never leaves the server process or
  goes on GitHub. The database's `admin_*` functions do nothing without it (`supabase/migrations/20261214000000_admin_tools.sql`),
  so there's no master database key anywhere.
- Gifts wait in a `mail` table until the player's game picks them up, so a gift can't be lost to an old save overwriting it.
