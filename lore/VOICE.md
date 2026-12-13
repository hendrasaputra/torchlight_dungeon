# The voice of Torchlight

How the lore (`lore/*.md`) and every line of flavour in the game are written, so the whole of it reads as one book.
The lore and the game's text were retold in this voice in December 2026; write anything new the same way.

## The voice

- An old chronicle, told like a story: long ages, loss, real things you can see and touch (oil, stone, soot, rope,
  bread, iron), the dark always close. Sentences may run long and join with "and"; now and then a line is inverted
  ("Malice it had none"). Vary sentence length: a long rolling sentence, then a short one that lands.
- Someone is always telling it. The lore's sources disagree (Keepers' day-books, the Collegium's lectures, miners
  over their ale, Stonekin pride, Ashborn belief). Let them speak, and let them be wrong.
- Archaic words sparingly: "ere", "save" (= except), "nigh", "deep-delved" type compounds at most once in a while.
  Never "thee/thou/thy", never "verily", no fake Middle English.
- British spelling, as now (colour, armour, grey).

## Humour

- It belongs to the people of the world, never to a modern narrator winking at the reader. Grumbling miners, proud
  Stonekin, rival scholars who despise each other, tavern tales that are half wrong, a weary Keeper's marginal note,
  a shopkeeper's pride. Dry, earthy, brief: one wry turn in a paragraph, not a joke in every line.
- Monsters can be funny in how people talk about them; the dark itself (Morrowgloom, the Unlit Ring, grief) is
  never played for laughs. A death is never a joke.

Examples:

> Before the first morning, before there was any thing to count the days by, there was the Gloam. It lay still and
> without end, a sea that had neither shore nor floor, and no light had ever touched it. Malice it had none, for it
> had no shape to keep malice in; it had but one desire, and that was to fill. Into every hollow it flowed, and every
> hollow it made dark.

> There is no thought in it. Morrowgloom is hunger and nothing besides: it lays no plans and speaks no word, and it
> bears the world no more ill will than the frost bears the last apple on the bough. It reaches for the nearest
> light, and then the next, and it does not tire. "You cannot reason with it," wrote one Keeper, "which puts it in
> good company with my abbot."

> Lamp to lamp the long way down, / stone to stone beneath the town; / let one burn, and the dark lies still; /
> let all go out, and the dark will fill. (a lamplighters' walking song; the children of Lanternhollow sing it
> faster, and wrong)

- "Delvers swear a wick moth will drink a torch dry. Those who have walked home in the dark behind one do not laugh
  at the tale; those who have not, laugh loudest."
- "A hydra grows a head for every hundred years it lives, or so it is told in the alehouses. No scholar has lived
  long enough to prove otherwise, and none has volunteered to count."
- "Fenwick Gutterking rules them from a throne of stolen mine carts, and has been overthrown eleven times, most often
  by himself."
- Level feelings: "Stonekin cut these halls, and cut them true: you could not slip a hair between the stones." /
  "A lamp on every tomb, and every lamp is cold." / unchanged: "The dark here is thick enough to lean on. Something
  below it is awake." (good lines stay)

## Cut these tics (they read as machine-written)

- "It was not X. It was Y." / "never X and never Y. It is Z." / "not evil, only hungry". Say what a thing IS, in
  story; at most one such contrast in a whole chapter.
- "That is why...", "which is why...", "This is why..." closing a paragraph. Let the reader see the cause.
- Meta that breaks the fiction: "and the game agrees", "in the game", "the draft", "delvers (players)". In the lore
  markdown, game notes that are useful to the designer go in a separate short line starting `*At the table:*` (keep
  them, just set apart and dry); in-game text has none.
- Office words: dropouts, rejects, proof, explanation, usual, ends, process, system, key, ensure, leverage, notably,
  crucial, delve into, tapestry, testament, journey, realm (except the two magic realms, a game term).
- Em-dash chains, triplets of adjectives, "a sense of", "whispers of", "echoes of", stacked rhetorical questions.

## Must not change

- Every name, place, date, number, depth, damage value, monster/item id, and every fact. Rewrite how it is told,
  not what is true. If a fact looks wrong, settle it in every place it appears (the lore, `src/lore.js` and the game's data), not in one.
- Markdown structure: headings (exact text; the lore build matches `## Name (...)` headings of uniques to the
  game's monsters), tables and their columns, links. You may add a short italic epigraph or a `>` blockquote of
  verse under a heading.
- Code: only edit string literals. Keep quotes/escapes valid, keep ids, keys, `{placeholders}`/template parts and
  any text tests match. Never edit `index.html`; run `./build.sh`.
- Licence: all original. Style only from the old chronicles: NO names, places, phrases, songs or ideas from Tolkien
  (no Shire, Mordor, elves/hobbits/orcs/balrogs, "one ring", "fly you fools", "not all who wander", "elder days",
  "second breakfast", etc.), nothing from Moria/Umoria.

## Length and clarity

- Lore markdown: about the same length as now (up to +25%). Tables stay terse; their "Lore" cells may grow a little.
- In-game text must fit where it is shown: keep each string about as long as it is now (item cards, recall lines,
  level feelings are one or two lines). Level feelings stay one line.
- Instructions stay plain: keys, controls, how-to-play, prompts, menus, option labels, errors, save messages, and
  combat/status log lines that tell the player what happened ("You are poisoned.") stay clear and short. Give the
  voice to flavour: descriptions, story, speech of characters (Sister Ilvane, shopkeepers, townsfolk), feelings,
  deaths, tombstones, endings, lore books.
