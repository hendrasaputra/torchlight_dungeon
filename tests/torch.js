// Checks for Torchlight Dungeons' rules. Run: node tests/torch.js
// Loads the game's logic files without a browser: random numbers, sight and light, turns, levels and data.
const fs = require("fs"), vm = require("vm"), path = require("path");
const files = ["rng.js", "fov.js", "turn.js", "gen.js", "data.js", "bestiary.js", "items.js", "shops.js", "chars.js", "spells.js", "lore.js", "rings.js", "save.js", "sprites.js", "tutorial.js"].map(f => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8"));
const G = vm.runInNewContext("var depth = 1;\n" + files.join("\n") + "\n;({ FAMILIES, KIN, SHAPES, PLAN, RNG, fov, addLight, lum, nextActor, generateLevel, generateTown, reachable, T, TRAPS, encodeSave, decodeSave, SAVE_VERSION, MON, RINGS, pageArt, monsterArt, itemArt, LORE_SITE, ringOf, LORE_PAGES, LORE_START, FAMILY_LORE, EGO_LORE, BOOK_LORE, TUT_STEPS, TUT_KEYS, soulPrice, clockOf, DAY_TURNS, RING_START, CAGE_RINGS, newRings, ringKey, relightRing, dimRing, drainRings, townShade, worldDark, cageFinished, bossFactor, RELIGHT, TAKE_FLAME, DIG_CRYSTAL, START_LIGHT, isShrine, firstSpell, CLASSES, HARDNESS, rocky, MW, MH, passable, opaque, MONSTERS, ITEMS, ITEM, EGOS, ARTIFACTS, CAT, SLOTS, newKnowledge, makeItem, rollItem, itemName, itemPowers, kindKnown, SHOPS, newShops, restock, itemValue, buyPrice, sellPrice, shopBuys, HOME, haggleChance, HAGGLE, generateTown, TW, TH, RACES, CLASSES, RACE, CLASS, STATS, SKILLS, rollStats, finalStats, skillOf, expNeeded, maxMana, firstHp, levelHp, titleOf, buySpent, BUY_POINTS, randomName, SPELLS, SPELL, spellLevel, spellFail, learnable, bookOf, firstSpell, keepOf, openKept, keepLevel, KEEP_LEVELS, arriveAt })", { Math, console });

let failed = 0;
const check = (name, ok, detail) => { console.log((ok ? "ok    " : "FAIL  ") + name + (detail ? "  (" + detail + ")" : "")); if (!ok) failed++; };
const { MW, MH, T } = G;

{ // every cell you can walk on is reachable, on levels of every depth
  let bad = 0, worst = "";
  for (let k = 0; k < 200; k++){
    const L = G.generateLevel(new G.RNG(1000 + k), 1 + (k % 30)), seen = G.reachable(L);
    let missing = 0; for (let i = 0; i < L.tiles.length; i++) if ((G.passable(L.tiles[i]) || L.tiles[i] === T.DOOR) && !seen[i]) missing++;
    const downs = L.tiles.filter(t => t === T.DOWN).length;
    if (missing || !downs || L.rooms.length < 10){ bad++; worst = `seed ${1000 + k}: ${missing} cut off, ${downs} stairs down, ${L.rooms.length} rooms`; }
  }
  check("200 levels: every floor cell reachable, stairs down, at least 10 rooms", bad === 0, bad ? worst : "");
}

{ // field of view is symmetric: if A sees B, B sees A
  let pairs = 0, broken = 0;
  for (let k = 0; k < 15; k++){
    const rng = new G.RNG(50 + k), L = G.generateLevel(rng, 3), blocks = (x, y) => x < 0 || y < 0 || x >= MW || y >= MH || G.opaque(L.tiles[y * MW + x]);
    const floors = []; for (let i = 0; i < L.tiles.length; i++) if (G.passable(L.tiles[i])) floors.push(i);
    for (let n = 0; n < 40; n++){
      const a = rng.pick(floors), ax = a % MW, ay = Math.floor(a / MW), seenA = new Set();
      G.fov(ax, ay, 12, blocks, (x, y) => seenA.add(y * MW + x), MW, MH);
      for (const b of seenA){
        if (!G.passable(L.tiles[b]) || b === a) continue;
        let back = false; G.fov(b % MW, Math.floor(b / MW), 12, blocks, (x, y) => { if (y * MW + x === a) back = true; }, MW, MH);
        pairs++; if (!back) broken++;
      }
    }
  }
  check("field of view is symmetric between floor cells", broken === 0 && pairs > 1000, `${pairs} pairs, ${broken} one-way`);
}

{ // light stops at walls: a lamp in a closed room does not light the cell behind its wall
  const w = 15, h = 9, wall = (x, y) => x < 0 || y < 0 || x >= w || y >= h || x === 7;   // a wall down the middle
  const f = new Float32Array(3 * w * h);
  G.addLight(f, w, h, wall, { x: 4, y: 4, r: 6, i: 1, rgb: [1, 1, 1] });
  const at = (x, y) => G.lum(f, 3 * (y * w + x));
  check("light reaches the wall it faces but not the cell behind it", at(5, 4) > 0.3 && at(7, 4) > 0 && at(8, 4) === 0 && at(9, 4) === 0,
    `near ${at(5, 4).toFixed(2)} wall ${at(7, 4).toFixed(2)} behind ${at(8, 4)}`);
  check("light fades with distance", at(4, 4) > at(5, 4) && at(5, 4) > at(6, 4));
}

{ // the scheduler: speed +10 acts twice as often as speed 0, and -10 half as often
  const A = [{ speed: 0, energy: 0, n: 0 }, { speed: 10, energy: 0, n: 0 }, { speed: -10, energy: 0, n: 0 }];
  for (let k = 0; k < 7000; k++){ const a = G.nextActor(A); a.energy -= 100; a.n++; }
  const r1 = A[1].n / A[0].n, r2 = A[2].n / A[0].n;
  check("speed +10 acts twice as often, -10 half as often", Math.abs(r1 - 2) < 0.03 && Math.abs(r2 - 0.5) < 0.02, `${r1.toFixed(3)}, ${r2.toFixed(3)}`);
}

{ // the data tables are complete
  const dice = s => /^\d+d\d+$/.test(s);
  const badM = G.MONSTERS.filter(m => !m.id || !m.name || m.glyph.length !== 1 || !(m.depth >= (m.town ? 0 : 1)) || !dice(m.hp) || !m.blows.length || !m.blows.every(b => dice(b[0])) || !m.desc);
  const badI = G.ITEMS.filter(k => !k.id || !k.name || !G.CAT[k.cat] || k.glyph.length !== 1 || !(k.depth >= 1) || !(k.wt > 0) || !(k.cost >= 0)
    || (k.cat === "weapon" && !dice(k.dice)) || ((k.cat === "wand" || k.cat === "staff") && !dice(k.charges)) || (k.dice && !dice(k.dice)));
  check("every monster and item is complete", !badM.length && !badI.length, [...badM, ...badI].map(x => x.id).join(", "));
  const ids = [...G.MONSTERS, ...G.ITEMS].map(x => x.id);
  check("ids are unique", new Set(ids).size === ids.length);
}

{ // the same seed makes the same level
  const a = G.generateLevel(new G.RNG(7), 5), b = G.generateLevel(new G.RNG(7), 5);
  check("a seed always makes the same level", a.tiles.every((t, i) => t === b.tiles[i]));
}

{ // races and classes: every combination makes a sound character at level 1 and at level 40
  const rng = new G.RNG(3), bad = [];
  for (const R of G.RACES) for (const C of G.CLASSES){
    for (const lvl of [1, 40]){
      const p = { race: R.id, cls: C.id, lvl }; p.stats = G.finalStats(G.rollStats(rng), R, C);
      const sk = G.SKILLS.map(k => G.skillOf(p, k));
      if (sk.some(v => !Number.isFinite(v)) || G.firstHp(p) < 4 || (C.realm && G.maxMana(p) < 1) || (!C.realm && G.maxMana(p) !== 0) || !G.titleOf(p)) bad.push(R.id + "/" + C.id + "@" + lvl);
      if (G.STATS.some(k => p.stats[k] < 3 || p.stats[k] > 25)) bad.push(R.id + "/" + C.id + " stats");
    }
  }
  check("all 48 race and class pairs give valid skills, hit points, mana and titles", !bad.length, bad.slice(0, 5).join(", "));
  const p = { race: "human", cls: "sellsword", lvl: 1, stats: G.finalStats({ str: 10, int: 10, wis: 10, dex: 10, con: 10, cha: 10 }, G.RACE.human, G.CLASS.sellsword) };
  let rising = true; for (let l = 2; l <= 40; l++) if (G.expNeeded(p, l) <= G.expNeeded(p, l - 1)) rising = false;
  check("experience needed rises with every level", rising);
  const slow = { ...p, race: "cragborn", cls: "oathknight" };
  check("a race and class penalty means more experience per level", G.expNeeded(slow, 10) > G.expNeeded(p, 10));
  check("every class has 10 titles", G.CLASSES.every(C => C.titles.length === 10));
  const sw = G.skillOf({ ...p, cls: "sellsword" }, "fight"), ar = G.skillOf({ ...p, cls: "arcanist", stats: p.stats }, "fight");
  check("a Sellsword fights better than an Arcanist", sw > ar + 20, `${sw} vs ${ar}`);
  check("casters have a first spell, the others none", G.CLASSES.every(C => !!G.firstSpell(C) === !!C.realm));
}

{ // stat generation: rolls stay in range; the point budget is respected by the costs
  const rng = new G.RNG(9); let ok = true;
  for (let k = 0; k < 2000; k++){ const s = G.rollStats(rng); if (G.STATS.some(x => s[x] < 3 || s[x] > 18)) ok = false; }
  check("rolled stats are 3 to 18", ok);
  const all8 = Object.fromEntries(G.STATS.map(k => [k, 8])), max = Object.fromEntries(G.STATS.map(k => [k, 16]));
  check("point buy: all 8s cost nothing, all 16s are over budget", G.buySpent(all8) === 0 && G.buySpent(max) > G.BUY_POINTS);
  const names = new Set(); for (let k = 0; k < 50; k++) names.add(G.randomName(rng));
  check("random names vary", names.size > 30, names.size + " of 50");
}

{ // items: every kind of effect exists in the game, names are complete at every depth, flavours are distinct
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "game.js"), "utf8");
  const missing = G.ITEMS.filter(K => K.effect && !new RegExp("\\b" + K.effect + ": ").test(game)).map(K => K.id + ":" + K.effect);
  check("every item effect has a handler in game.js", !missing.length, missing.join(", "));
  const rng = new G.RNG(11);
  let bad = [], cursed = 0, egos = 0, arts = 0, total = 0;
  for (const depth of [1, 5, 10, 20, 35, 50]){
    const know = G.newKnowledge(rng);
    for (let k = 0; k < 10000; k++){
      const it = G.rollItem(depth, rng, know), K = G.ITEM[it.k]; total++;
      if (!K || !(it.n >= 1) || K.depth > depth) { bad.push(JSON.stringify(it)); continue; }
      for (const id of [false, true]){ const name = G.itemName({ ...it, id }, know); if (!name || /undefined|NaN/.test(name)) bad.push(name + " " + JSON.stringify(it)); }
      const P = G.itemPowers(it); if (![P.ac, P.hit, P.dam, P.speed].every(Number.isFinite)) bad.push("powers " + JSON.stringify(it));
      if (it.cursed) cursed++; if (it.ego) egos++; if (it.art) arts++;
    }
  }
  check("60,000 items across six depths: all valid, with names and numbers", !bad.length, bad.length ? bad.slice(0, 3).join(" | ") : `${cursed} cursed, ${egos} special, ${arts} artifacts`);
  check("each artifact is made at most once per game", arts <= G.ARTIFACTS.length * 6);
  const know = G.newKnowledge(new G.RNG(5)), cats = ["potion", "wand", "staff", "rod", "ring", "amulet", "mushroom", "scroll"];
  const clash = cats.filter(c => { const f = G.ITEMS.filter(K => K.cat === c).map(K => know.flav[K.id][0]); return new Set(f).size !== f.length; });
  check("no two kinds in a category share a flavour", !clash.length, clash.join(", "));
  const many = k => G.itemName({ k, n: 2, id: true }, know);
  const hc = c => G.haggleChance(G.SHOPS[0], c), greedy = G.haggleChance(G.SHOPS[5], 10);
  check("haggling: Charisma helps, greed hurts, always between 10% and 90%", hc(18) > hc(10) && hc(10) > hc(6) && greedy < hc(10) && hc(3) >= 0.1 && hc(25) <= 0.9 && G.HAGGLE === 0.1, `${hc(6)} ${hc(10)} ${hc(18)}; greedy ${greedy}`);
  check("plurals: names already plural stay so", /^2 Sandals /.test(many("sandals")) && /^2 Hymns of the Hearth/.test(many("hbook2")) && /^2 Cutlasses/.test(many("cutlass")), [many("sandals"), many("hbook2"), many("cutlass")].join(" | "));
  // what you know survives being written out and read back (as a save game will do)
  know.known.pspeed = true; know.tried.sident = true;
  const back = JSON.parse(JSON.stringify(know)), samples = ["pspeed", "sident", "wfire", "rstr"].map(k => ({ k, n: 2 }));
  check("knowledge and names survive a JSON round trip", samples.every(it => G.itemName(it, know) === G.itemName(it, back)), samples.map(it => G.itemName(it, back)).join("; "));
  check("an unknown potion shows its colour, a known one its name", !/Speed/.test(G.itemName({ k: "pfire", n: 1 }, know)) && /Speed/.test(G.itemName({ k: "pspeed", n: 1 }, know)));
  const sword = { k: "longsword", n: 1, tohit: 3, todam: 4, ego: "burning" };
  check("weapon numbers and specials show only once identified", !/\+3|Burning/.test(G.itemName(sword, know)) && /\(\+3,\+4\)/.test(G.itemName({ ...sword, id: true }, know)) && /Burning/.test(G.itemName({ ...sword, id: true }, know)));
}

{ // the town: shops, stairs and every bit of open ground can be reached
  let bad = "";
  for (let k = 0; k < 100; k++){
    const L = G.generateTown(new G.RNG(300 + k)), seen = new Uint8Array(L.tiles.length), start = L.spot(), stack = [start]; seen[start] = 1;
    while (stack.length){ const i = stack.pop(); for (const d of [1, -1, G.MW, -G.MW, G.MW + 1, G.MW - 1, -G.MW + 1, -G.MW - 1]){ const j = i + d; if (!seen[j] && G.passable(L.tiles[j])){ seen[j] = 1; stack.push(j); } } }
    const doors = L.shops.map(s => s.door), ground = L.rooms[0].cells;
    if (L.shops.length !== 6 || new Set(L.shops.map((s, i) => L.shopAt[s.door])).size !== 6) bad = "seed " + (300 + k) + ": shops";
    else if (!doors.every(d => seen[d])) bad = "seed " + (300 + k) + ": a shop cannot be reached";
    else if (!ground.every(i => seen[i])) bad = "seed " + (300 + k) + ": ground cut off";
    else if (!(L.home >= 0 && L.shopAt[L.home] === G.HOME && seen[L.home])) bad = "seed " + (300 + k) + ": no home, or it cannot be reached";
  }
  check("100 towns: six shops and a home, all reachable from the stairs, no ground cut off", !bad, bad);
}

{ // shops: goods are never cursed or worthless, keepers sell dear and buy cheap, Charisma helps
  const rng = new G.RNG(21), know = G.newKnowledge(rng), shops = G.newShops(rng, know);
  const bad = shops.flatMap((sh, i) => sh.stock.filter(it => it.cursed || G.itemValue(it) <= 0 || !it.id || !G.shopBuys(G.SHOPS[i], it) && G.SHOPS[i].buys.length && false));
  check("every shop opens with goods, none cursed or worthless", shops.every((sh, i) => sh.stock.length >= G.SHOPS[i].size[0]) && !bad.length, shops.map(s => s.stock.length).join(" "));
  const it = { k: "longsword", n: 1, tohit: 2, todam: 3, id: true }, S = G.SHOPS[2];
  check("a keeper sells for more than they pay", G.buyPrice(it, S, 10) > G.sellPrice(it, S, 10) * 2, G.buyPrice(it, S, 10) + " / " + G.sellPrice(it, S, 10));
  check("high Charisma gets better prices both ways", G.buyPrice(it, S, 20) < G.buyPrice(it, S, 6) && G.sellPrice(it, S, 20) > G.sellPrice(it, S, 6));
  check("cursed and empty things are worth nothing", G.itemValue({ k: "longsword", n: 1, cursed: true }) === 0 && G.itemValue({ k: "wfire", n: 1, charges: 0 }) === 0);
  check("a shop's staples are always in stock, and plain goods share one stack", G.SHOPS.every((S, i) => (S.always || []).every(k => shops[i].stock.some(o => o.k === k)))
    && shops.every(sh => { const plain = sh.stock.filter(o => !o.tohit && !o.todam && !o.toac && !o.ego && o.charges === undefined && !o.pval).map(o => o.k + "/" + o.fuel); return new Set(plain).size === plain.length; }));
  const later = G.restock(shops[0].stock.slice(), G.SHOPS[0], rng, know, 0.5);
  check("restocking keeps a shop full and changes some goods", later.length >= G.SHOPS[0].size[0] && later.some(x => !shops[0].stock.includes(x)));
}

{ // magic: two realms of 30 in four books; every spell can be cast by someone, and has an effect in the game
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "game.js"), "utf8"), has = fx => new RegExp("\\b" + fx + ": ").test(game);
  const realm = r => G.SPELLS.filter(S => S.realm === r);
  check("30 arcane spells and 30 holy prayers, in books 1 to 4", realm("arcane").length === 30 && realm("holy").length === 30 && G.SPELLS.every(S => S.book >= 1 && S.book <= 4));
  check("spell ids are unique", new Set(G.SPELLS.map(S => S.id)).size === G.SPELLS.length);
  const noFx = G.SPELLS.filter(S => !has(S.fx) || (S.also && !has(S.also))).map(S => S.id);
  check("every spell's effect exists in game.js", !noFx.length, noFx.join(", "));
  check("every book is an item of the right realm", G.SPELLS.every(S => G.ITEM[G.bookOf(S)] && G.ITEM[G.bookOf(S)].realm === S.realm));
  check("spells in a book are in level order, and a later book starts higher", ["arcane", "holy"].every(r => realm(r).every((S, i, a) => !i || S.lv >= a[i - 1].lv - 1 && S.book >= a[i - 1].book)));
  const full = G.CLASSES.filter(C => C.realm && !(C.pace > 1)), part = G.CLASSES.filter(C => C.pace > 1);
  check("full casters can learn their whole realm by level 40, from level 1", full.every(C => realm(C.realm).every(S => G.spellLevel(S, C) <= 40) && G.spellLevel(G.firstSpell(C), C) === 1));
  check("part-time casters start later and learn part of their realm", part.every(C => { const n = realm(C.realm).filter(S => G.spellLevel(S, C) <= 40).length; return G.spellLevel(G.firstSpell(C), C) > 1 && n >= 10 && n < 30; }),
    part.map(C => C.id + " " + realm(C.realm).filter(S => G.spellLevel(S, C) <= 40).length).join(", "));
  const p = { race: "human", cls: "arcanist", lvl: 1, stats: { str: 10, int: 18, wis: 10, dex: 10, con: 10, cha: 10 }, spells: [] };
  const f1 = G.spellFail(G.SPELL.spark, p), f20 = G.spellFail(G.SPELL.spark, { ...p, lvl: 20 });
  check("failure falls with level and stays between 5% and 95%", f1 > f20 && f20 >= 5 && f1 <= 95, f1 + "% at level 1, " + f20 + "% at 20");
  check("only spells whose book you carry can be studied", !G.learnable(p, new Set()).length && G.learnable(p, new Set(["abook1"])).some(S => S.id === "spark"));
}

{ // the bestiary (phase 7): enough kinds at every depth, every blow, spell and body plan known to the game
  const M = G.MONSTERS.filter(K => !K.town), dice = s => /^\d+d\d+$/.test(s);
  const EFFECTS = new Set(["poison", "confuse", "blind", "paralyze", "terrify", "fire", "cold", "elec", "acid", "dark", "light", "steal", "stealItem", "drainExp", "drainCharges", "eatFood", "eatLight",
    "drain:str", "drain:int", "drain:wis", "drain:dex", "drain:con", "drain:cha"]);
  const SPELLS = /^(blink|tport|teleTo|heal|haste|blind|confuse|scare|slow|paralyze|darkness|drainMana|arrow|(bolt|ball):(fire|cold|elec|acid|poison|dark|light|arcane)|breath:(fire|cold|elec|acid|poison|dark)|summon:(kin|undead|any))$/;
  const bad = [];
  for (const K of M){
    const shape = K.shape || G.PLAN[K.glyph];
    if (!G.SHAPES.includes(shape)) bad.push(K.id + ": body plan " + shape);
    for (const [d, , fx] of K.blows) if (!dice(d) || (fx && !EFFECTS.has(fx))) bad.push(K.id + ": blow " + d + " " + fx);
    if (K.blows.length > 4) bad.push(K.id + ": more than four blows");
    if (K.spells && (!(K.spells.freq >= 1) || !K.spells.list.every(S => SPELLS.test(S)))) bad.push(K.id + ": spells " + K.spells.list.join(","));
    if (K.spells && K.spells.list.includes("summon:kin") && !(G.FAMILIES[K.kin] || []).length) bad.push(K.id + ": no kin to summon");
    for (const e of K.res || []) if (!["fire", "cold", "elec", "acid", "poison", "dark", "light"].includes(e)) bad.push(K.id + ": resists " + e);
  }
  check("every monster's blows, spells, resistances and body plan are known to the game", !bad.length, bad.slice(0, 5).join("; "));
  check("about 280 kinds of monster in about 40 families", M.length >= 260 && Object.keys(G.FAMILIES).length >= 40, M.length + " kinds, " + Object.keys(G.FAMILIES).length + " families");
  const thin = []; for (let d = 1; d <= 50; d++){ const n = M.filter(K => !K.unique && K.depth <= d && K.depth > d - 6).length; if (n < 5) thin.push(d + ":" + n); }
  check("every depth to 2,500 ft has at least five kinds that belong there", !thin.length, thin.join(" "));
  const U = M.filter(K => K.unique), boss = M.filter(K => K.boss);
  check("about 25 named uniques and one final boss, deep down", U.length >= 25 && boss.length === 1 && boss[0].depth >= 50 && U.every(K => K.dropGood), U.length + " uniques");
  const names = new Set(M.map(K => K.name.toLowerCase()));
  check("every monster has its own name", names.size === M.length);
}

{ // phase 8: traps, rock and doors
  const game = fs.readFileSync(path.join(__dirname, "..", "src", "game.js"), "utf8");
  const noFx = G.TRAPS.filter(Tr => !new RegExp("\\b" + Tr.id + ": ").test(game)).map(Tr => Tr.id);
  check("about 15 kinds of trap, each with an effect in game.js", G.TRAPS.length >= 15 && !noFx.length, noFx.join(", "));
  const rock = Object.values(G.T).filter(t => G.rocky(t));
  check("every kind of rock has a hardness, and nothing you can dig is walkable", rock.every(t => G.HARDNESS[t] > 0 && !G.passable(t)));
  let bad = "", secret = 0, locked = 0, veins = 0, traps = 0;
  for (let k = 0; k < 100; k++){
    const d = 1 + (k % 40), L = G.generateLevel(new G.RNG(5000 + k), d);
    for (let i = 0; i < L.tiles.length; i++){
      const t = L.tiles[i];
      if (t === T.SECRET) secret++; if (L.lock[i]) locked++; if (t >= T.MAGMA && t <= T.QUARTZ_T) veins++;
      if (L.trap[i]){ traps++; if (t !== T.FLOOR || G.TRAPS[L.trap[i] - 1].depth > d) bad = "seed " + (5000 + k) + ": a trap off the floor or too deep"; }
      if (L.lock[i] && t !== T.DOOR && t !== T.SECRET) bad = "seed " + (5000 + k) + ": a lock on something that is not a closed door";
    }
  }
  check("100 levels: traps on floor and of their depth, locks only on closed doors", !bad, bad || `${secret} secret doors, ${locked} locks, ${veins} vein cells, ${traps} traps`);
}

{ // phase 9: save games
  const rng = new G.RNG(99), know = G.newKnowledge(rng), d = 20, L = G.generateLevel(rng, d);
  const player = { name: "Tess", race: "human", cls: "delver", lvl: 12, x: L.rooms[0].cells[0] % MW, y: Math.floor(L.rooms[0].cells[0] / MW), stats: { str: 14 }, base: { str: 14 }, t: { cut: 3 },
    know, inv: [G.rollItem(d, rng, know), G.rollItem(d, rng, know)], eq: { weapon: G.makeItem("longsword", d, rng, know) }, hot: Array(10).fill(null), slain: {}, bonus: { res: new Set(["fire"]) } };
  const mons = [player, ...G.MONSTERS.filter(K => !K.town).slice(0, 40).map((K, i) => ({ K, x: i + 5, y: 5, hp: 3, mhp: 9, energy: 50, sleep: i % 3, carry: i ? [] : [G.rollItem(d, rng, know)] }))];
  const mem = new Uint8Array(MW * MH).fill(1);
  const g = { player, depth: d, L, mem, mons, floor: [{ x: 3, y: 4, it: G.rollItem(d, rng, know), seen: true }], shops: G.newShops(rng, know), lastTown: 40, wasDay: true, turnNo: 900, log: ["Hello."], rng: rng.s, target: 3 };
  const a = G.encodeSave(g), back = G.decodeSave(a), b = G.encodeSave(back);
  check("save, load and save again gives the same file", a === b, Math.round(a.length / 1024) + " KB");
  check("a save of a full level stays under 200 KB", a.length < 200 * 1024);
  check("a loaded level has its map, rooms and monsters back", back.L.tiles.every((t, i) => t === L.tiles[i]) && back.L.rooms.length >= 10 && back.mons[0] === back.player && back.mons[5].K === mons[5].K);
  const town = G.generateTown(new G.RNG(5)), tg = { ...g, depth: 0, L: town, mons: [player] }, tb = G.decodeSave(G.encodeSave(tg));
  check("a save made in town loads with its shops and ground", tb.L.town && tb.L.shops.length === 6 && tb.L.rooms[0].cells.length > 500 && G.encodeSave(tb) === G.encodeSave(tg));
  const refused = str => { try { G.decodeSave(str); return ""; } catch (e){ return e.message; } };
  const bad = [a.slice(0, a.length >> 1), "", "null", "{\"v\":1}", a.replace(/"K":"[a-z]+"/, '"K":"nosuchbeast"'), a.replace(/"tiles":"Uint8Array:[^"]*"/, '"tiles":"Uint8Array:1*5"'),
    a.replace('"v":' + G.SAVE_VERSION, '"v":' + (G.SAVE_VERSION + 1)), a.replace('"v":' + G.SAVE_VERSION, '"v":0')].map(refused);
  check("damaged, foreign, newer and unreadably old saves are refused with a message", bad.every(m => m.length > 10), bad.join(" | "));
  // ponytail: no older save version exists yet; when SAVE_VERSION goes to 2, keep a version 1 save here and check it loads
}

{ // kept levels: a level you leave comes back as it was, stairs lead to stairs, and saves carry the kept levels
  const rng = new G.RNG(7), know = G.newKnowledge(rng), L = G.generateLevel(rng, 6), mem = new Uint8Array(MW * MH);
  for (let i = 0; i < 3000; i++) mem[i * 4] = 1;
  const mons = G.MONSTERS.filter(K => !K.town).slice(0, 12).map((K, i) => ({ K, x: i + 5, y: 5, hp: 3, mhp: 9, energy: 50, sleep: 0 }));
  const down = L.tiles.findIndex(t => t === T.DOWN), up = L.tiles.findIndex(t => t === T.UP);
  const kept = G.keepOf(L, mem, mons, [{ x: 3, y: 4, it: G.rollItem(6, rng, know), seen: true }], 1200, down), back = G.openKept(JSON.parse(JSON.stringify(kept)));
  check("a kept level comes back with its map, what you knew of it, its monsters and its floor", back.L.tiles.every((t, i) => t === L.tiles[i]) && back.mem.every((v, i) => v === mem[i])
    && back.mons.length === 12 && back.mons[3].K === mons[3].K && back.floor.length === 1 && back.L.rooms.length >= 10 && back.left === 1200, Math.round(JSON.stringify(kept).length / 1024) + " KB");
  check("going back up a kept level puts you on the stairs down you took", G.arriveAt(back.L, T.DOWN, down, rng) === down);
  check("going down puts you on stairs up; with no memory of a staircase, any one of the kind", back.L.tiles[G.arriveAt(back.L, T.UP, down, rng)] === T.UP && G.arriveAt(back.L, T.UP, -1, rng) >= 0 && up >= 0);
  const levels = {}; for (let d = 1; d <= G.KEEP_LEVELS + 5; d++) G.keepLevel(levels, d, { ...kept, left: d * 100 });
  check("only the " + G.KEEP_LEVELS + " most recently left levels are kept", Object.keys(levels).length === G.KEEP_LEVELS && !levels[1] && !levels[5] && levels[G.KEEP_LEVELS + 5]);
  const player = { name: "Kip", x: 5, y: 6, stats: {}, base: {}, t: {}, know, inv: [], eq: {}, hot: Array(10).fill(null), slain: {} };
  const g = { player, depth: 6, L, mem, mons: [player], floor: [], shops: G.newShops(rng, know), lastTown: 0, wasDay: true, turnNo: 1, log: [], rng: rng.s, target: -1, levels: { 3: kept, 4: kept } };
  const a = G.encodeSave(g), loaded = G.decodeSave(a), old = G.decodeSave(a.replace(/,"levels":\{.*\}\}$/, "}"));
  check("a save keeps its kept levels, and one from before them loads with none", Object.keys(loaded.levels).join() === "3,4" && G.openKept(loaded.levels[4]).L.tiles.every((t, i) => t === L.tiles[i]) && Object.keys(old.levels).length === 0,
    Math.round(a.length / 1024) + " KB with two kept");
}

{ // phase 11: the lore in the game
  const page = id => G.LORE_PAGES[id] && G.LORE_PAGES[id].title && G.LORE_PAGES[id].text.length > 40;
  const noU = G.MONSTERS.filter(K => (K.unique || K.boss) && !page("u-" + K.id)).map(K => K.id);
  check("every named monster and the boss has a Lore page", !noU.length, noU.join(", "));
  const noA = G.ARTIFACTS.filter(A => !page("a-" + A.id)).map(A => A.id);
  check("every artifact has a Lore page", !noA.length, noA.join(", "));
  const tomes = G.ITEMS.filter(K => K.cat === "tome"), noT = tomes.filter(K => !page("t-" + K.id.slice(1))).map(K => K.id);
  const orphan = Object.values(G.LORE_PAGES).filter(P => P.sec === "book" && !tomes.some(K => "t-" + K.id.slice(1) === P.id)).map(P => P.id);
  check("every lore book is an item with a page, and every book page has its item", tomes.length >= 10 && !noT.length && !orphan.length, [...noT, ...orphan].join(", "));
  let gaps = []; for (let d = 1; d <= 120; d++){ const R = G.ringOf(d); if (!R || !page("ring-" + R.id) || !R.feel.length) gaps.push(d); }
  check("every depth belongs to a ring with a page and level feelings", !gaps.length, gaps.slice(0, 5).join(" "));
  const fams = [...new Set(G.MONSTERS.filter(K => !K.town && !K.unique && !K.boss).map(K => K.fam))].filter(f => !G.FAMILY_LORE[f]);
  const egos = G.EGOS.filter(E => !G.EGO_LORE[E.id]).map(E => E.id), books = G.ITEMS.filter(K => K.cat === "book" && !G.BOOK_LORE[K.id]).map(K => K.id);
  check("every monster family, special kind and spell book has its line of lore", !fams.length && !egos.length && !books.length, [...fams, ...egos, ...books].join(", "));
  check("the starting pages exist", G.LORE_START.every(page));
  const art = n => n && fs.existsSync(path.join(__dirname, "../lore/art/web", n + ".jpg")), site = n => fs.existsSync(path.join(__dirname, "../lore", n + ".html"));
  const noArt = [...Object.values(G.LORE_PAGES).filter(P => !art(G.pageArt(P)) || !site(G.LORE_SITE[P.sec])).map(P => P.id),
    ...G.MONSTERS.filter(K => !K.town && !art(G.monsterArt(K))).map(K => K.id),
    ...G.ITEMS.filter(K => K.cat === "book" || K.cat === "tome").filter(K => !art(G.itemArt({ k: K.id }))).map(K => K.id),
    ...G.ARTIFACTS.filter(A => !art(G.itemArt({ k: A.base, art: A.id }))).map(A => A.id)];
  check("every Lore page, creature, book and artifact has a plate in the illustrated lore", !noArt.length, noArt.join(", "));
}

{ // phase 12: the tutorial reads properly for every calling and key set
  const bad = [];
  for (const C of G.CLASSES) for (const ks of ["modern", "original", "roguelike"]){
    const S1 = G.firstSpell(C), p = { cls: C.id, spells: S1 && G.spellLevel(S1, C) === 1 ? [S1.id] : [], hp: 10, mhp: 10 };
    for (const S of G.TUT_STEPS){ if (S.only && !S.only(p)) continue; const t = S.text(p, ks); if (!t || t.length < 30 || /undefined|null|NaN/.test(t)) bad.push(C.id + "/" + ks + "/" + S.id + ": " + t); }
  }
  check("every tutorial step has its text and keys for all six callings and three key sets", !bad.length, bad.slice(0, 3).join(" | "));
  const keys = Object.keys(G.TUT_KEYS.modern);
  check("every key set names every action the tutorial teaches", ["original", "roguelike"].every(ks => keys.every(k => G.TUT_KEYS[ks][k])));
}

{ // restoring a dead delver's soul costs gold: more with every level, and more every time
  const p1 = G.soulPrice(1), p10 = G.soulPrice(10), p40 = G.soulPrice(40), again = G.soulPrice(10, 1), third = G.soulPrice(10, 2);
  check("a restored soul costs more at higher levels and more each time", p1 > 0 && p1 < 250 && p10 > p1 && p40 > p10 && again === p10 * 2 && third === p10 * 3, `level 1: ${p1}, 10: ${p10}, 40: ${p40}; level 10 again: ${again}, a third time: ${third}`);
}

{ // the clock: a day is DAY_TURNS turns, the game starts at 06:00, and daylight matches the town's day and night
  const c = t => G.clockOf(t).text;
  check("the clock starts at day 1, 06:00, and a new day begins at midnight", c(0) === "Day 1 · 06:00" && c(G.DAY_TURNS / 2) === "Day 1 · 18:00" && c(G.DAY_TURNS * 0.75) === "Day 2 · 00:00" && c(G.DAY_TURNS) === "Day 2 · 06:00",
    [0, 0.5, 0.75, 1].map(k => c(G.DAY_TURNS * k)).join(", "));
  let clash = 0; for (let t = 0; t < 3 * G.DAY_TURNS; t += 37){ const day = (t % G.DAY_TURNS) / G.DAY_TURNS < 0.5, h = G.clockOf(t).h; if (day !== (h >= 6 && h < 18)) clash++; }
  check("the clock's daylight hours match the town's day and night", !clash, clash + " disagreements");
}

{ // phase 13: the rings of light
  const R = G.newRings(), keys = [0, 1, 9, 10, 29, 30, 49, 50, 51, 80].map(G.ringKey).join(" ");
  check("depths belong to their rings, the Pit to the Ring of Glass, all below to the Unlit Ring, and the town to the Ring of Stone", keys === "stone stone stone roots rest forges glass glass unlit unlit", keys);
  const g = G.relightRing(R, "stone"); const dark = { ...R, roots: 5 }, g2 = G.relightRing(dark, "roots");
  G.dimRing(R, "glass", G.TAKE_FLAME); G.dimRing(R, "rest", G.DIG_CRYSTAL);
  check("relighting adds 3 (half in a dark ring); a taken flame takes 2 and a dug crystal 1", g === 3 && R.stone === G.RING_START.stone + 3 && g2 === 1.5 && R.glass === G.RING_START.glass - 2 && R.rest === G.RING_START.rest - 1);
  const D = { ...G.RING_START, roots: 20 }; G.drainRings(D);
  const F = { ...G.RING_START }; for (let k = 0; k < 500; k++) G.drainRings(F);
  check("Morrowgloom's slow drain takes 1 from each ring and 2 from the dim ones, but never puts a ring out by itself", D.stone === G.RING_START.stone - 1 && D.roots === 18 && D.unlit === 0 && G.CAGE_RINGS.every(k => F[k] === 10) && !G.worldDark(F, true));
  const lose = f => { const r = { ...G.RING_START }; let left = G.START_LIGHT * f; for (const k of G.CAGE_RINGS){ const d = Math.min(r[k], left); r[k] -= d; left -= d; } return G.townShade(r); };
  check("the town goes dark at about 5% of the cage's light lost, and worse at 10%", lose(0) === 0 && lose(0.04) === 0 && lose(0.05) === 1 && lose(0.1) === 2, [0, 0.04, 0.05, 0.1].map(lose).join(" "));
  const S = G.RING_START;
  check("the world goes dark only with the Last Lamp lost, or the Ring of Glass dark with no Unlit Ring below",
    !G.worldDark(S, true) && G.worldDark(S, false) && G.worldDark({ ...S, glass: 0 }, true) && !G.worldDark({ ...S, glass: 0, unlit: 5 }, true));
  const full = Object.fromEntries(Object.keys(S).map(k => [k, 100]));
  check("the cage is finished only with every ring at full light and the Last Lamp burning", G.cageFinished(full, true) && !G.cageFinished(full, false) && !G.cageFinished({ ...full, unlit: 99 }, true));
  const fs0 = G.bossFactor(S), fsB = G.bossFactor(full), fsD = G.bossFactor(Object.fromEntries(Object.keys(S).map(k => [k, 0])));
  check("Morrowgloom is about as strong as before with the rings as they start, weaker bright, far stronger dark", Math.abs(fs0 - 1) < 0.05 && fsB < 0.7 && fsD > 1.9, [fs0, fsB, fsD].map(v => v.toFixed(2)).join(" / "));
  // levels: shrines burn as often as the ring is bright, never cut a way off, and the Unlit Ring's top holds the Last Lamp
  let bad = "", litB = 0, allB = 0, litD = 0, allD = 0;
  for (let k = 0; k < 60; k++){
    for (const light of [100, 0]){
      const L = G.generateLevel(new G.RNG(7000 + k), 1 + (k % 45), light), seen = G.reachable(L);
      for (let i = 0; i < L.tiles.length; i++){ const t = L.tiles[i]; if (G.isShrine(t)){ if (light) { allB++; if (t === T.SHRINE_LIT) litB++; } else { allD++; if (t === T.SHRINE_LIT) litD++; } }
        if ((G.passable(t) || t === T.DOOR) && !seen[i]) bad = "seed " + (7000 + k) + ": a shrine cut cells off"; }
    }
  }
  check("shrines all burn in a bright ring and none in a dark one, and never cut a way off", !bad && allB > 40 && litB === allB && allD > 40 && litD === 0, bad || `${allB} and ${allD} shrines`);
  const top = G.generateLevel(new G.RNG(51), 51, 0);
  check("the top of the Unlit Ring holds the Last Lamp", top.tiles.some(t => t === T.LASTLAMP));
  // saves: ring light survives a save and load, and an old (version 1) save gets the starting rings
  const L = G.generateLevel(new G.RNG(1), 3), p = { name: "Ash", inv: [], eq: {}, know: G.newKnowledge(new G.RNG(1)), stats: {}, t: {}, rings: { ...G.RING_START, stone: 91 }, lastLamp: true, flame: "stone" };
  const g0 = { player: p, depth: 3, L, mem: new Uint8Array(MW * MH), mons: [p], floor: [], shops: [], lastTown: 0, wasDay: true, turnNo: 1, log: [], rng: 1, target: -1 };
  const back = G.decodeSave(G.encodeSave(g0));
  const old = JSON.parse(G.encodeSave(g0)); old.v = 1; delete old.player.rings; delete old.player.lastLamp; const mig = G.decodeSave(JSON.stringify(old));
  check("ring light survives a save and load; a version 1 save is lifted with the starting rings and an empty home", back.player.rings.stone === 91 && back.player.flame === "stone" && mig.player.rings.glass === G.RING_START.glass && mig.player.lastLamp === true && Array.isArray(mig.player.home) && mig.v === G.SAVE_VERSION);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
