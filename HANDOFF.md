# Handoff

Where Torchlight Dungeons stands, and how to pick it up.

## Where it came from

Phases 0 to 7 were built as a cartridge of the ASCII BaseCommander arcade (`~/Downloads/ASCII_BaseCommander`,
github.com/hendrasaputra/asciibasecommander, served at games.hendrasaputra.com). In October 2026 it moved here
to get its own domain. The history was carried over with `git filter-branch`: the 11 commits that touched the
game's files, rewritten to hold only those files. Commit messages still mention the other cartridges they changed.
The carve-out commit then made it stand alone:

- `src/torch/*` moved to `src/`, and the built page is `index.html` instead of `torchlight-dungeons.html`.
- `src/lib.js` holds the only arcade helpers the game used (`prefs`, `scoreTable`, `onResize`, `startLoop`), copied
  unchanged from the arcade's `src/arcade.js`. `core.js`, `menu.js` and the gamepad styles are no longer needed.
- Detail, which came from the arcade's shared Settings page, is now a row in the game's menu (saved as `detail`).
  The menu's "Display settings" and "Back to cartridges" rows, and the header's link to the shelf, are gone.
- The page's base styles (from the arcade's `pad.css`) are inlined in `src/head.html`.
- A new torch favicon; the cover art prompt is in `cartridges/PROMPT.md`.

Still to decide or do (not done here):

- **Remote and domain.** `origin` is github.com/hendrasaputra/torchlight_dungeon (private; its only commit was a
  LICENSE identical to ours). The domain is dungeon.hensap.id (DNS at Hostinger); `CNAME` holds it. Still to do:
  push, and turn on GitHub Pages from `main` (the page is `index.html`).
- **Saved data does not carry over.** localStorage belongs to a domain, so players' keys, high scores and monster
  recall from games.hendrasaputra.com will not appear on the new domain. The keys keep the same names.
- **The cover art** shows the old ASCII look; `cartridges/PROMPT.md` now has a prompt for the pixel-art look.

## State of the game

Phases 0 to 10 of [TORCHLIGHT_PLAN.md](TORCHLIGHT_PLAN.md) are done; its Progress table says what each phase built
and what it left out. Phases 11 (the lore in the game), 12 (a skippable tutorial in a new player's first game), 13 (the rings of light,
the lore's goal) 14 (game feel: hit-stop, shake, particles, and sprites at twice the detail; `index.html?sheet`
shows them all) and 15 (the mouse and touch, a phone layout, and 64-pixel sprites on high-density screens) are done
too. Every phase in the plan is built. What is left needs a person: playing a long game
through the rings to tune the numbers in `src/rings.js` (starting light, relight and harvest amounts, the drain, the
town's thresholds) and the balance from town to boss. Saves are at version 3 (version 3 added the home); see `MIGRATIONS` in `src/save.js`. When the lore in `lore/*.md` changes, update the short versions in `src/lore.js` to match. What is left needs a person: listening to the sounds (`audio/torch/*.mp3`; change them in
`audio/torch-sfx.py`, run it, then `./build.sh`), making the pixel-art cover from `cartridges/PROMPT.md`, and
playing a full game from the town to the boss to tune the balance.

**The voice.** The lore and every line of flavour in the game (monsters, items, spells, peoples, shopkeepers, level
feelings, Lore pages, Sister Ilvane, the endings) were retold in December 2026 as an old chronicle, with the dry
humour of the world's own people; `lore/VOICE.md` is the guide, so write anything new to match it. Keys, menus,
options and combat log lines stay plain. In the lore Markdown, notes about the game go on their own
`*At the table:*` lines, which the lore pages set apart in smaller type. A fact changed in one place (the lore,
`src/lore.js`, the game's data) must change in the others too.

Saves are versioned (`SAVE_VERSION` in `src/save.js`). Any change to what a save holds (a new field the game needs, a
renamed item or monster id, a new flavoured item kind, which old saves have no flavour for) needs the version raised
and a step in `MIGRATIONS`, with an old save kept in `tests/torch.js` to prove it still loads.

Known gaps and bugs:

- Fixed or built since: plurals of names already plural; haggling and "-more-" prompts (both options, off by default);
  a home in town (`HOME` in `src/shops.js`); closing doors, iron spikes and a repeat key (X and N, or c, j and n in
  the classic keys; Enter in all); monsters fighting each other (confusion, breath, grudges: `monsterStrike` in
  `src/game.js`); the iris now closes on the old level before it opens on the new one.
- Monster recall is kept across characters in localStorage.
- No person has yet played a full game to the boss. The bots die at 200 to 450 ft without cheating, and
  `tests/balance.js` rates every depth band as winnable, but that is expected values, not play.

## How to work on it

- Build with `./build.sh`; never edit `index.html` by hand.
- Before calling a change done: `node tests/torch.js`, `node tests/balance.js`, and a look in a browser.
- `.claude/launch.json` has a static server on port 8766 (`python3 -m http.server 8766`).
- Everything in the page is a top-level global, so a browser console (or a test script) can drive the game
  directly: `startCreate(); cr.race = 0; cr.cls = 1; begin(); newLevel(10);`, then call `act(() => tryMove(1, 0))`,
  `attackKey()`, `spellKey()`, `drinkKey()`, `grabKey()`, `openTab("pack")`, `itemDialog(player.inv[0])` and so on,
  and `drawWorld(performance.now(), 0.05); drawUI(1)` to draw a frame. The phase 6 and 7 checks were bots built
  this way: thousands of random actions across many levels, watching for thrown errors.
- A browser tab that is in the background may not repaint, so a screenshot can show an old frame. Take another
  after a second.
- Test runs in a browser write monster recall to localStorage; remove `torchlightDungeons.v1.lore` afterwards.
- Ground rules: keyboard, mouse and touch (phase 15); one self-contained page; all content original (see "Licence" in the plan); commit
  or push only when asked, with no attribution lines.
