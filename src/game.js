// Torchlight Dungeons: a turn-based dungeon crawl after Moria. The rules run on the 198 x 66 map in gen.js; you
// see what your light (or a lit room, a glowing monster, a flying spell) shows you, and warm bodies within your
// infravision. Characters come from chars.js. render.js draws the map and ui.js the interface; this file only
// keeps the rules and the keys. See TORCHLIGHT_PLAN.md for the phases.
const FIRE_RGB = [1.0, 0.55, 0.22], TORCH_RGB = [1.0, 0.62, 0.3], ROOM_RGB = [0.42, 0.42, 0.47];
const DIRS = { 1: [-1, 1], 2: [0, 1], 3: [1, 1], 4: [-1, 0], 6: [1, 0], 7: [-1, -1], 8: [0, -1], 9: [1, -1] };
let state = "title", stateT = 0;
let rng = new RNG(Date.now() & 0xffffffff), L = null, depth = 1, player = null, mons = [], floor = [];
let roomLight = new Float32Array(3 * MW * MH), lightNow = new Float32Array(3 * MW * MH), lightTurn = new Float32Array(3 * MW * MH);
let seenAt = new Uint32Array(MW * MH), inFov = new Uint32Array(MW * MH), mem = new Uint8Array(MW * MH), turnNo = 1;
let msgs = [], log = [], killer = "", tomb = null, target = null;
let shots = [], flashes = [], later = [];   // visual only: flying bolts and darts, impact flashes, and effects that wait for them
const idx = (x, y) => y * MW + x;
const blocks = (x, y) => x < 0 || y < 0 || x >= MW || y >= MH || opaque(L.tiles[y * MW + x]);
const visible = i => seenAt[i] === turnNo;
const monAt = (x, y) => mons.find(m => m.x === x && m.y === y);
const itemsAt = (x, y) => floor.filter(f => f.x === x && f.y === y);
const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const race = () => RACE[player.race], cls = () => CLASS[player.cls];
function say(s){ msgs.push(s); log.push(s); if (log.length > 200) log.shift(); refreshUI(); }
// You see a monster if light shows it, or if it is warm-blooded, in your line of sight and within your infravision.
const seeInvis = () => player.t.seeInv > 0 || !!(player.bonus && player.bonus.seeInv);
const hiddenMimic = m => m.K.mimic && !m.revealed;   // it looks like an item until it moves or you touch it
const byHeat = m => !m.K.cold && !m.K.invis && infra() > 0 && inFov[idx(m.x, m.y)] === turnNo > 0 && inFov[idx(m.x, m.y)] === turnNo && dist(m.x, m.y, player.x, player.y) <= infra() && !visible(idx(m.x, m.y));
const seesMon = m => !hiddenMimic(m) && ((visible(idx(m.x, m.y)) && (!m.K.invis || seeInvis())) || byHeat(m));
const sensed = m => seesMon(m) || m.det === turnNo;   // seen, or found by detection this turn
const monName = K => K.unique ? K.name : "the " + K.name, aName = K => K.unique ? K.name : (/^[aeiou]/i.test(K.name) ? "an " : "a ") + K.name;
// Hallucinating, you see each monster as some other kind, and a different one every turn.
const looksLike = m => m.K && player.t && player.t.halluc > 0 ? MONSTERS[(m.x * 31 + m.y * 17 + turnNo) % MONSTERS.length] : m.K;
const theName = m => seesMon(m) ? monName(looksLike(m)) : "it";

/* ---------- saved preferences and high scores ---------- */
const store = prefs("torchlightDungeons.v1.", "Torchlight Dungeons"), scores = scoreTable(store);   // src/lib.js
// Sound (phase 10): effects and two music loops made by audio/torch-sfx.py. Nothing plays before the first key.
const audio = createAudio({ label: "Torchlight Dungeons", store, sounds: TORCH_SFX, music: TORCH_MUSIC, volume: 0.7, musicGain: 0.35, minGap: 0.06 });
const sfx = name => audio.play(name);
const CRY = { rodent: "growl", canine: "growl", bear: "growl", feline: "growl", lizard: "growl", hybrid: "growl", insect: "chitter", spider: "chitter", beetle: "chitter",
  scorpion: "chitter", centipede: "chitter", skeleton: "moan", ghoul: "moan", mummy: "moan", vampire: "moan", lich: "moan", ghost: "moan", bat: "screech", bird: "screech",
  dragon: "roar", drake: "roar", hydra: "roar", giant: "roar", fiend: "roar", golem: "roar", elemental: "roar", goblin: "grunt", person: "grunt", scalekin: "grunt" };
const cryOf = K => CRY[K.shape || PLAN[K.glyph]] || "squelch";   // the rest (jellies, moulds, worms, eyes, wisps...) squelch
let keySet = store.get("keymap", "modern");
// Options in the menu (phase 10); the looks are classes on the page, so the styles in head.html do the work.
const OPTIONS = { autopickup: "Pick up what you walk over", cbsafe: "Status colours for colour blindness", bigtext: "Larger text", calm: "Reduce motion (no shaking or hit pauses)", haggle: "Haggle over prices in shops", more: "-more- when a turn has more messages than fit" };
const opt = k => store.get(k) === "1";
function setOpt(k, on){ store.set(k, on ? "1" : "0"); document.body.classList.toggle(k, on); }
for (const k of Object.keys(OPTIONS)) document.body.classList.toggle(k, opt(k));
let DETAIL = Math.max(1, Math.min(3, +store.get("detail", 1) || 1));   // the Detail setting in the menu: smaller sprites, more map   // modern (arrows + A S D W), original (Moria letters) or roguelike

/* ---------- items: names, carrying, and what worn things add ---------- */
const nameOf = (it, n) => itemName(it, player.know, n);
const cap = s => s[0].toUpperCase() + s.slice(1);
const sameItem = (a, b) => a.k === b.k && (["potion", "scroll", "food", "mushroom", "flask", "book", "tome"].includes(ITEM[a.k].cat) || a.fuel === b.fuel && a.charges === undefined && b.charges === undefined && a.timeout === undefined && b.timeout === undefined
  && !!a.id === !!b.id && a.sense === b.sense && (a.tohit || 0) === (b.tohit || 0) && (a.todam || 0) === (b.todam || 0) && (a.toac || 0) === (b.toac || 0)
  && a.ego === b.ego && !a.art && !b.art && a.pval === b.pval && !!a.cursed === !!b.cursed);
function carry(it){
  const same = player.inv.find(o => sameItem(o, it));
  if (same){ same.n += it.n; return same; }
  if (player.inv.length >= 22) return null;
  player.inv.push(it); return it;
}
const plainItem = (k, n = 1) => { const it = { k, n, id: true }; if (ITEM[k].cat === "light" && ITEM[k].fuel) it.fuel = ITEM[k].fuel; if (ITEM[k].charges) it.charges = rng.dice(ITEM[k].charges); return it; };
const loot = d => rollItem(d, rng, player.know);
const weapon = () => player.eq.weapon;
const weaponDice = () => weapon() ? ITEM[weapon().k].dice : "1d2";
const armour = () => player.bonus.ac + statMod(player.stats.dex) + Math.floor(player.lvl / 5);
const totalWeight = () => player.inv.reduce((s, it) => s + itemWeight(it), 0) + SLOTS.reduce((s, k) => s + (player.eq[k] ? itemWeight(player.eq[k]) : 0), 0);
const capacity = () => 70 + player.stats.str * 6;
// Everything worn items and timed effects add, worked out again whenever something changes.
function recalc(){
  const p = player, b = { hit: 0, dam: 0, ac: 0, speed: 0, stealth: 0, search: 0, infra: 0, regen: 0, light: 0, res: new Set(), stats: {} };
  for (const s of SLOTS){
    const it = p.eq[s]; if (!it) continue;
    const P = itemPowers(it);
    if (s !== "weapon" && s !== "bow"){ b.hit += P.hit; b.dam += P.dam; }   // a weapon's or bow's own numbers count only for its own attacks
    b.ac += P.ac; b.speed += P.speed;
    for (const f of ["stealth", "search", "infra", "regen", "light"]) b[f] += P[f] || 0;
    for (const [k, v] of Object.entries(P.stats)) b.stats[k] = (b.stats[k] || 0) + v;
    for (const r of P.res) b.res.add(r);
    for (const f of ["freeAct", "slowDigest", "teleportCurse", "seeInv"]) if (P[f]) b[f] = true;
  }
  const t = p.t;
  if (t.fast) b.speed += 10;
  if (t.slow) b.speed -= 10;
  if (t.bless){ b.hit += 10; b.ac += 5; }
  if (t.hero) b.hit += 12;
  if (t.berserk){ b.hit += 12; b.ac -= 10; }
  if (t.stun) b.hit -= 15;
  if (t.resFire) b.res.add("fire");
  if (t.resCold) b.res.add("cold");
  if (t.infra) b.infra += 3;
  if (RACE[p.race].fireRes) b.res.add("fire");
  p.stats = {}; for (const k of STATS) p.stats[k] = clampStat(p.base[k] + (b.stats[k] || 0));
  const over = totalWeight() - capacity();
  b.burden = over > 0 ? Math.ceil(over / 10) : 0;   // every 10 lb over what you can carry slows you a step
  p.speed = b.speed - b.burden; p.bonus = b;
}
function lightRadius(){
  const it = player.eq.light; if (!it || (it.fuel !== undefined && it.fuel <= 0)) return 0;
  const A = it.art ? ARTIFACT[it.art] : null;
  const R = ((A && A.radius) || ITEM[it.k].radius) + ((player.cls && cls().lightBonus) || 0) + ((player.bonus && player.bonus.light) || 0);
  return it.fuel === undefined ? R : it.fuel < 100 ? 1 : it.fuel < 500 ? R - 1 : R;
}
const infra = () => player.t.blind ? 0 : race().infra + player.bonus.infra;

/* ---------- levels ---------- */
// Dungeon levels are kept when you leave them (levels, by depth; see keepOf in save.js), so stairs stay where you found
// them. Stairs lead to stairs: going down you arrive on a way back up, going up on a way back down, on a kept level the
// very stairs you left it by. Falling (a trapdoor, a deep descent, recall) lands you anywhere.
let levels = {};
function newLevel(d, stairs = false, fresh = false){
  const from = depth; fxIris(!fresh);
  if (from > 0 && L && !L.town) keepLevel(levels, from, keepOf(L, mem, mons.filter(m => m !== player), floor, player.turns, idx(player.x, player.y)));
  depth = d; player.maxDepth = Math.max(player.maxDepth, d);
  let back = null;
  if (d > 0 && levels[d]){ try { back = openKept(levels[d]); } catch (e){ back = null; } delete levels[d]; }   // a damaged one is made anew
  L = back ? back.L : d === 0 ? generateTown(rng) : generateLevel(rng, d, player.rings[ringKey(d)]);
  if (back) mem.set(back.mem); else mem.fill(0);
  mons = back ? [player, ...back.mons] : [player]; floor = back ? back.floor : []; pendingLevel = null; parts = []; floats = []; shots = []; flashes = []; later = []; target = null;
  let at = stairs && d > 0 ? arriveAt(L, d > from ? T.UP : T.DOWN, back ? back.at : -1, rng) : -1;
  if (at < 0){ const f = back ? freeSpot(0) : -1; at = back ? (f >= 0 ? f : back.at) : L.spot(); }
  player.x = at % MW; player.y = Math.floor(at / MW); audio.music(d ? "depths" : "town");
  const inWay = monAt(player.x, player.y); if (inWay && inWay !== player) sendAway(inWay);
  if (back){   // back where you were: the level as you left it, and a few newcomers the longer you were away
    relight();
    const light = player.rings[ringKey(d)], darkRing = light <= 0;
    for (let k = 0, n = Math.min(8, Math.floor((player.turns - back.left) / 300)); k < n; k++) spawnMonster(false, pickMonster(darkRing && rng.chance(0.3) ? d + 10 : d));
    updateSight(); digging = null;
    say("You are back at " + feet(d) + " ft.");
    saveGame();
    return;
  }
  if (d === 0){
    // back from the dungeon: the shops have sold some things and bought in others
    if (from > 0 && player.turns - lastTown > 500) shops.forEach((sh, i) => { sh.stock = restock(sh.stock, SHOPS[i], rng, player.know, 0.5); });
    lastTown = player.turns; wasDay = isDay(); lightTown(); if (from > 0) tutNote("returned");
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) mem[idx(x, y)] = 1;   // you know your own town
    const shade = townShade(player.rings), dark = !wasDay && shade > 0;   // when the cage fails, the town's nights go black
    for (let k = 0, n = dark ? 2 : 5 + rng.int(4) + (wasDay ? 0 : 3); k < n; k++) spawnMonster(false);
    if (dark) for (let k = 0, n = 1 + rng.int(shade); k < n; k++) spawnMonster(false, MON.shade, freeSpot(10));
    updateSight();
    say(from > 0 ? "You climb out into the town of Lanternhollow." : "You stand in Lanternhollow, the town above the dungeon's mouth. The shops are numbered 1 to 6.");
    say(wasDay ? "It is daytime." : dark ? "It is night, and the lamps of Lanternhollow will not light. Shades walk the streets, and doors stay barred." : "It is night; the lamplighters have done their round.");
    if (wasDay && shade) say(shade > 1 ? "The town is afraid: two shops stand empty, and the rest bar their shutters at dusk." : "People say the lamps fail at night now, and say it quietly.");
    saveGame();
    return;
  }
  relight();
  const light = player.rings[ringKey(d)], darkRing = light <= 0;   // a dark ring lets the ring below reach up through it
  for (let k = 0, n = 14 + Math.min(d, 30) + rng.int(8); k < n; k++) spawnMonster(false, pickMonster(darkRing && rng.chance(0.3) ? d + 10 : d));
  gatherDark(d, light);
  const boss = MON.morrowgloom;   // the Lantern-Eater waits at 2,500 ft, and sometimes deeper
  if (d >= boss.depth && !uniqueGone(boss) && (d === boss.depth || rng.chance(0.3))){
    spawnMonster(false, boss, freeSpot(25));
    const b = mons.find(m => m.K === boss); if (b){ b.hp = b.mhp = Math.max(1, Math.round(b.hp * bossFactor(player.rings))); }   // weaker under bright rings, far stronger in a dark Deep
  }
  for (let k = 0, n = 8 + rng.int(6); k < n; k++) dropAt(freeSpot(0), rng.chance(0.35) ? { k: "gold", n: rng.range(8, 25) * d } : loot(d));
  updateSight(); digging = null;
  if (d === 1) tutFirstRoom();
  say(d === 1 && from === 0 ? "You enter the dungeon at 50 ft. Your torch hisses in the damp, and the town's noise is gone." : "You are now at " + feet(d) + " ft.");
  levelFeeling(d);
  saveGame();
}
// Light from lit rooms is fixed for the level (spells change L.lit as they go); the town's comes from the sky.
function relight(){
  if (depth === 0) return lightTown();
  roomLight.fill(0);
  for (let i = 0; i < MW * MH; i++) if (L.lit[i]){ roomLight[3 * i] = ROOM_RGB[0]; roomLight[3 * i + 1] = ROOM_RGB[1]; roomLight[3 * i + 2] = ROOM_RGB[2]; }
  for (let i = 0; i < MW * MH; i++){   // burning shrines and the Last Lamp shine on their own
    const t = L.tiles[i];
    if (t === T.SHRINE_LIT) addLight(roomLight, MW, MH, blocks, { x: i % MW, y: Math.floor(i / MW), r: 5, i: 0.85, rgb: SHRINE_RGB });
    if (t === T.LASTLAMP) addLight(roomLight, MW, MH, blocks, { x: i % MW, y: Math.floor(i / MW), r: 14, i: 1.4, rgb: LASTLAMP_RGB });
  }
}
/* ---------- the rings of light (phase 13; the rules are in rings.js) ---------- */
// Walk into a shrine to relight it (oil, a prayer of light, or a flame you carry) or to take its flame; carry a flame
// home to the Eternal Lamp, or sell it. Dark-loving monsters gather by the shrines and snuff the burning ones.
const SHRINE_RGB = [1.0, 0.72, 0.38], LASTLAMP_RGB = [0.75, 0.92, 1.2];
const ringHere = () => ringKey(depth);
const darkLover = K => K.fam === "shade" || K.blows.some(b => b[2] === "eatLight") || !!(K.spells && K.spells.list.includes("darkness"));
const shrineRoom = i => { const id = L.room[i]; return id >= 0 ? [...L.room.keys()].filter(j => L.room[j] === id) : []; };
function setShrine(i, lit){ L.tiles[i] = lit ? T.SHRINE_LIT : T.SHRINE; if (lit) lightCells(shrineRoom(i)); else for (const j of shrineRoom(i)) L.lit[j] = 0; relight(); }
// After any change to a ring's light: the world may go dark, or the cage be finished.
function ringChanged(msg){
  if (msg) say(msg);
  if (worldDark(player.rings, player.lastLamp)) return worldGoesDark();
  if (!player.cage && cageFinished(player.rings, player.lastLamp)){ player.cage = true; sfx("levelup");
    say("Every ring of the Lampway burns at full light, the Unlit Ring too. Caedra's cage is finished at last, and Morrowgloom is held for good. You have won!"); }
}
const ringWord = k => cap(ringName(k)) + " (" + Math.round(player.rings[k]) + ")";
function lightShrine(i, how){
  setShrine(i, true); const k = ringHere(); relightRing(player.rings, k);
  player.relit = (player.relit || 0) + 1; tutNote("relit"); sfx("light"); gainExp(2 + depth);
  flashes.push({ x: i % MW, y: Math.floor(i / MW), t: 0.6, t0: 0.6, rgb: SHRINE_RGB }); fxShrine(i % MW, Math.floor(i / MW));
  ringChanged("The shrine lamp catches " + how + ". " + ringWord(k) + " grows brighter.");
}
function snuffShrine(i, msg){ setShrine(i, false); dimRing(player.rings, ringHere(), RELIGHT); ringChanged(msg); }
function takeFlame(i){
  setShrine(i, false); const k = ringHere(); dimRing(player.rings, k, TAKE_FLAME); player.flame = k;
  ringChanged("You lift the shrine's flame into your " + ITEM[player.eq.light.k].name.toLowerCase() + ". The lamp goes dark, and " + ringWord(k) + " dims.");
}
// The Last Lamp taken: Morrowgloom breaks loose.
function takeLastLamp(){ player.lastLamp = false; ringChanged(); }
function worldGoesDark(){
  if (state !== "play") return;
  killer = "the dark, when Morrowgloom broke loose"; player.ending = "dark"; msgs = [];
  say("Far below, the last light holding the cage goes out. Morrowgloom rises, and every light in the world goes with it, hearth and lamp and star.");
  sfx("death"); audio.music(null); bury();
}
// On a new level, the dark gathers by its shrines: more the dimmer the ring.
function gatherDark(d, light){
  const shrines = []; for (let i = 0; i < MW * MH; i++) if (isShrine(L.tiles[i])) shrines.push(i);
  const pool = MONSTERS.filter(K => !K.town && !K.unique && !K.boss && darkLover(K) && K.depth <= d + 2);
  for (let k = 0, n = Math.round((100 - light) / 20); k < n && pool.length && shrines.length; k++){
    const s = rng.pick(shrines);
    for (let tries = 0; tries < 20; tries++){ const x = s % MW + rng.range(-3, 3), y = Math.floor(s / MW) + rng.range(-3, 3);
      if (passable(L.tiles[idx(x, y)]) && !monAt(x, y) && dist(x, y, player.x, player.y) > 6){ spawnMonster(false, rng.pick(pool), idx(x, y)); break; } }
  }
}
// Retiring, in town: the game ends without a death. With a fortune, or many flames sold, it is the Rich ending.
function retire(){
  const p = player; p.ending = p.gold >= 50000 || (p.flamesSold || 0) >= 5 ? "rich" : "retired";
  killer = p.ending === "rich" ? "nothing: retired rich, while the world grew darker" : "nothing: retired from delving";
  msgs = []; say(p.ending === "rich" ? "You leave Lanternhollow with a fortune in carried light. Behind you, the town's lamps burn a little lower, and no one waves." : "You hang up your lantern on a nail by the door, and leave the Deep to others.");
  sfx("shop"); audio.music(null); bury();
}
const depthName = d => d ? feet(d) + " ft" : "the town";

/* ---------- the town: day and night ---------- */
// A day lasts DAY turns: daylight for the first half. By day the sun crosses from east to west and the buildings
// cast shadows away from it; at night there is faint moonlight, and the lamp posts and shop doorways glow.
const DAY = DAY_TURNS, MOON_RGB = [0.035, 0.045, 0.08], LAMP_RGB = [1.0, 0.7, 0.35];
let shops = null, lastTown = 0, wasDay = true;
const dayPhase = () => (player.turns % DAY) / DAY, isDay = () => dayPhase() < 0.5;
function lightTown(){
  roomLight.fill(0);
  const ph = dayPhase();
  if (ph < 0.5){
    const a = ph / 0.5 * Math.PI, high = Math.sin(a), k = 0.3 + 0.7 * high;   // brightest at noon, warmer at dawn and dusk
    const rgb = [0.95 * k, (0.7 + 0.22 * high) * k, (0.5 + 0.35 * high) * k], sx = Math.cos(a) * 2, sy = 0.6;   // towards the sun (to the south)
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++){
      const i = idx(x, y);
      let f = 1;
      if (!opaque(L.tiles[i])) for (let s = 1; s <= 4; s++){   // in a building's shadow?
        const tx = Math.round(x + sx * s), ty = Math.round(y + sy * s);
        if (tx >= 0 && ty >= 0 && tx < L.w && ty < L.h && L.tiles[idx(tx, ty)] === T.WALL){ f = 0.45; break; }
      }
      roomLight[3 * i] = rgb[0] * f; roomLight[3 * i + 1] = rgb[1] * f; roomLight[3 * i + 2] = rgb[2] * f;
    }
    return;
  }
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++){ const i = idx(x, y); roomLight[3 * i] = MOON_RGB[0]; roomLight[3 * i + 1] = MOON_RGB[1]; roomLight[3 * i + 2] = MOON_RGB[2]; }
  if (townShade(player.rings)) return;   // when the cage fails, the lamps will not light (the campfire burns on, lower)
  for (const i of L.lamps) addLight(roomLight, MW, MH, blocks, { x: i % MW, y: Math.floor(i / MW), r: 6, i: 0.9, rgb: LAMP_RGB });
  L.shops.forEach((sh, k) => addLight(roomLight, MW, MH, blocks, { x: sh.door % MW, y: Math.floor(sh.door / MW), r: 4, i: 0.8, rgb: SHOPS[k].rgb.map(v => v * 0.7) }));
}
function freeSpot(minDist){
  for (let tries = 0; tries < 400; tries++){
    const r = rng.pick(L.rooms), i = rng.pick(r.cells), x = i % MW, y = Math.floor(i / MW);
    if ((L.tiles[i] === T.FLOOR || L.tiles[i] === T.GROUND) && !monAt(x, y) && dist(x, y, player.x, player.y) >= minDist && !(minDist && visible(i))) return i;
  }
  return -1;
}
function dropAt(i, it){ if (i >= 0) floor.push({ x: i % MW, y: Math.floor(i / MW), it }); }
function pickMonster(d){
  const deep = rng.chance(0.1) ? 3 : 0;   // now and then, something from deeper down
  const pool = d === 0 ? MONSTERS.filter(m => m.town) : MONSTERS.filter(m => !m.town && !m.boss && m.depth <= d + deep && !(m.unique && uniqueGone(m)));
  return rng.weighted(pool, m => 1 / m.rarity * (m.depth >= d - 4 ? 1.5 : 0.6) * (m.unique ? 0.5 : 1));
}
// A unique lives once a game: not again once slain, nor twice on one level, nor while it waits on a level you left.
const uniqueGone = K => (player.slain && player.slain[K.id]) || mons.some(m => m.K === K) || Object.values(levels).some(v => v.mons.some(m => m.K === K.id));
function newMon(K, x, y, sleep){
  const hp = rng.dice(K.hp);
  const m = { K, x, y, hp, mhp: hp, energy: rng.int(100), speed: K.speed, sleep, seen: false };
  mons.push(m); return m;
}
function spawnMonster(awake, K = pickMonster(depth), at = freeSpot(10)){
  if (at < 0) return;
  const n = K.pack ? rng.range(K.pack[0], K.pack[1]) : 1;
  let x = at % MW, y = Math.floor(at / MW);
  for (let k = 0; k < n; k++){
    // a pack gathers around the first one
    let px = x, py = y;
    for (let t = 0; t < 12 && (k > 0) && (monAt(px, py) || !passable(L.tiles[idx(px, py)])); t++){ px = x + rng.range(-2, 2); py = y + rng.range(-2, 2); }
    if (monAt(px, py) || !passable(L.tiles[idx(px, py)])) continue;
    newMon(K, px, py, awake || K.pack ? 0 : rng.range(0, 30));
  }
}

/* ---------- sight and light ---------- */
// The lights the renderer casts itself at a finer grain, each with the figure it moves with (m), if any: the town's
// campfire at night (wide and warm, lower when the cage fails), the hero's torch, glowing monsters, and while drawing
// (t > 0) spell bolts and flashes. t: the time the flames flicker at (0: still, for the turn's sight).
function castLights(t){
  const out = [];
  if (depth === 0 && L.fire >= 0 && !isDay()){
    const f = t ? 0.08 * Math.sin(t * 0.013) + 0.06 * Math.sin(t * 0.037 + 2) + 0.04 * Math.sin(t * 0.09) : 0, low = townShade(player.rings) ? 0.7 : 1;
    out.push({ x: L.fire % MW, y: Math.floor(L.fire / MW), r: (10 + f * 6) * low, i: 1.25 * (1 + f) * low, rgb: FIRE_RGB });
  }
  const R = lightRadius();
  if (R > 0){
    const f = t ? 0.06 * Math.sin(t * 0.011) + 0.04 * Math.sin(t * 0.029 + 1.3) + 0.03 * Math.sin(t * 0.071) : 0;   // the flame flickers
    out.push({ x: player.x, y: player.y, r: R + f * 4, i: 1.3 * (1 + f), rgb: TORCH_RGB, m: player });
  }
  for (const m of mons) if (m.K && m.K.glow) out.push({ x: m.x, y: m.y, r: m.K.glow.r, i: 1.0, rgb: m.K.glow.rgb, m });
  if (!t) return out;   // bolts and flashes only light what is drawn; they do not change what the turn saw
  for (const s of shots) if (s.light){   // at its cell for what walls it sees, drawn (at) where the bolt is drawn, between cells
    const f = Math.min(s.path.length - 1, s.t * s.speed), i = Math.floor(f), c = s.path[i], n = s.path[Math.min(s.path.length - 1, i + 1)], u = f - i;
    out.push({ x: c[0], y: c[1], at: { x: c[0] + (n[0] - c[0]) * u, y: c[1] + (n[1] - c[1]) * u }, r: 2.5, i: 1.2, rgb: s.light }); }
  for (const f of flashes) out.push({ x: f.x, y: f.y, r: 3.5, i: 1.6 * f.t / f.t0, rgb: f.rgb });
  return out;
}
// cast false: without the lights above, which the renderer draws itself
function computeLight(field, t, cast = true){
  field.set(roomLight);
  if (cast) for (const s of castLights(t)) addLight(field, MW, MH, blocks, s);
}
// After each turn: what the player can see is what is in their line of sight AND has light on it.
function updateSight(){
  turnNo++;
  computeLight(lightTurn, 0);
  const blind = player.t && player.t.blind > 0;
  fov(player.x, player.y, 45, blocks, (x, y) => {
    const i = idx(x, y); inFov[i] = turnNo;
    if (!blind && lum(lightTurn, 3 * i) > 0.03){ seenAt[i] = turnNo; mem[i] = 1; }
  }, MW, MH);
  for (const f of floor) if (visible(idx(f.x, f.y))) f.seen = true;   // items you have seen stay on the map
}
/* ---------- the player's actions: each returns true when it took a turn ---------- */
function tryMove(dx, dy){
  if (player.t.confused && rng.chance(0.4)){ [dx, dy] = DIRS[rng.pick([1, 2, 3, 4, 6, 7, 8, 9])]; say("You are confused."); }
  const x = player.x + dx, y = player.y + dy, i = idx(x, y), t = L.tiles[i], m = monAt(x, y);
  if (m === player) return false;   // no direction
  if (m) return attack(m);
  if (workAt(x, y)) return work(x, y);
  if (t === T.DOOR){ L.tiles[i] = T.OPEN; say("You open the door."); sfx("door"); return true; }
  if (isShrine(t) || t === T.LASTLAMP){ shrineDialog(i); return false; }
  if (!passable(t)){ say(t <= T.WALL || t >= T.RUBBLE ? "There is a wall in the way." : "Something is in the way."); return false; }
  player.x = x; player.y = y; sfx("step");
  if (L.trap[i]){ springTrap(i); if (state !== "play" || player.x !== x || player.y !== y || pendingLevel !== null) return true; }
  for (const f of itemsAt(x, y)) if (f.it.k === "gold"){ player.gold += f.it.n; say("You find " + f.it.n + " gold pieces."); sfx("gold"); fxGold(x, y, f.it.n); floor.splice(floor.indexOf(f), 1); }
  const here = itemsAt(x, y);
  if (here.length && opt("autopickup")) pickUp();   // with the option on, picking up comes free with the step
  else if (here.length === 1) say("You see " + nameOf(here[0].it) + ".");
  else if (here.length > 1) say("You see several items here.");
  if (t === T.SHOP) openShop(L.shopAt[i]);
  if (t === T.DOWN) say("There is a staircase down here.");
  if (t === T.UP) say("There is a staircase up here.");
  return true;
}
// A weapon that slays a sort of monster, or is branded with an element the monster does not resist, doubles its dice.
function multiplier(P, K){
  if (P.slay && K[P.slay]) return 2;
  if (P.brand && !(K.res || []).includes(P.brand)) return 2;
  return 1;
}
function attack(m){
  if (hiddenMimic(m)){ m.revealed = true; msgs = []; say("It was " + aName(m.K) + "!"); return true; }
  if (player.t.afraid){ say("You are too afraid to attack " + theName(m) + "!"); return false; }
  const K = m.K, name = theName(m), weak = player.food < 1000 ? -10 : 0, w = weapon(), P = w ? itemPowers(w) : { hit: 0, dam: 0 };
  target = m; fxLunge(player, m, 1 + Math.min(3, (w ? ITEM[w.k].wt || 0 : 0) / 60));   // a heavier weapon pulls back further
  if (rng.int(100) < hitChance(skillOf(player, "fight") + 3 * (P.hit + player.bonus.hit), K.ac, weak)){
    const mult = w ? multiplier(P, K) : 1, ambush = cls().ambush && m.sleep > 0;
    let dmg = Math.max(1, rng.dice(weaponDice()) * mult + P.dam + player.bonus.dam + statMod(player.stats.str));
    if (ambush) dmg *= 2;   // a Delver strikes a sleeping monster twice as hard
    if (player.t.confHit){ player.t.confHit = 0; say("Your hands stop glowing."); if (!resists(m)) m.conf = 10 + rng.int(10); }
    const verb = ambush ? "You ambush " : mult > 1 && P.brand ? { fire: "You burn ", cold: "You freeze ", elec: "You shock " }[P.brand] : mult > 1 ? "You smite " : "You hit ";
    damage(m, dmg, verb + name + ".", STRIKE);   // seen as the lunge connects
    return true;
  }
  say("You miss " + name + "."); sfx("miss"); fxFloat(m.x, m.y, "miss", [0.7, 0.7, 0.8]);
  return true;
}
function damage(m, dmg, msg, delay = 0){   // returns true if it died
  m.hp -= dmg; m.sleep = 0;
  // a blow lands: a graze holds the screen a moment, a heavy blow or a kill longer, and a big one shakes it
  const { x, y } = m, dead = m.hp <= 0, heavy = dead || dmg >= m.mhp * 0.5, seen = visible(idx(x, y));
  const show = () => { fxHit(m); fxFloat(x, y, String(dmg), [1, 0.85, 0.4], heavy); if (seen) fxImpact(dead ? 0.18 : heavy ? 0.12 : 0.04, dead && m.K.size ? 3 : heavy ? 1 : 0); };
  if (delay) later.push({ t: delay, fn: show }); else show();
  if (m.hp <= 0){ kill(m, theName(m), delay); return true; }
  say(msg);
  if (m.K.flee && m.hp < m.mhp * 0.3) m.afraid = 10;
  return false;
}
function kill(m, name, delay = 0){
  say("You have slain " + name + "."); sfx("kill"); tutNote("killed");
  mons.splice(mons.indexOf(m), 1); player.kills++; player.slain[m.K.id] = (player.slain[m.K.id] || 0) + 1; lore(m.K).kills++; saveLore();
  if (target === m) target = null;
  gainExp(m.K.exp * m.K.depth / player.lvl);
  if (m.K.boss){ player.won = true; say("The darkness shudders and comes apart. Morrowgloom is no more, and the lights it swallowed go home, and the deep grows a little lighter."); say("You have won! The dungeon goes on below, if you wish to keep delving."); }
  remains(m, delay);
}
// What a dead monster leaves: its drops, what it carried, and a burst of bits.
function remains(m, delay = 0){
  const at = idx(m.x, m.y), K = m.K;
  if (K.drop && rng.chance(K.drop)) dropAt(at, rng.chance(0.6) ? { k: "gold", n: rng.range(5, 20) * Math.max(1, depth) } : loot(depth));
  for (let k = 0; k < (K.dropGood || 0); k++) dropAt(at, goodLoot(depth + 5));
  for (const it of m.carry || []) dropAt(at, it);
  if (m.gold) dropAt(at, { k: "gold", n: m.gold });
  const { x, y } = m;
  later.push({ t: delay, fn: () => burst(x, y, m.K.rgb, K.size ? 16 : 7) });
}
// Something worth carrying home: the better of a few rolls (weapons and armour are good or better).
function goodLoot(d){ let best = null; for (let k = 0; k < 3; k++){ const it = loot(d); if (!best || ITEM[it.k].cost * (it.ego || it.art ? 3 : 1) > ITEM[best.k].cost * (best.ego || best.art ? 3 : 1)) best = it; } return best; }
function gainExp(e){
  player.exp += e;
  while (player.exp >= expNeeded(player, player.lvl + 1) && player.lvl < 40){
    const before = titleOf(player);
    player.lvl++; const up = levelHp(player, rng); player.mhp += up; player.hp += up;
    player.mmana = maxMana(player);
    sfx("levelup"); fxLevelUp(player); say("Welcome to level " + player.lvl + "." + (titleOf(player) !== before ? " You are now a " + titleOf(player) + "." : ""));
    const n = player.spells && learnable(player, books()).length;
    if (n) say("You can learn " + n + " new " + realmWord() + (n > 1 ? "s" : "") + ". Press S to study.");
  }
}
// A feeling about a weapon's or armour's quality, before it is identified.
function sense(it, chance){
  const K = ITEM[it.k];
  if (it.id || it.sense || !(K.dice || K.ac !== undefined || K.mult) || K.cat === "dart" || rng.int(100) >= chance) return;
  const sum = (it.tohit || 0) + (it.todam || 0) + (it.toac || 0);
  it.sense = it.cursed || sum < 0 ? "cursed" : it.art || it.ego ? "special" : sum > 0 ? "magical" : "average";
}
function pickUp(){
  const here = itemsAt(player.x, player.y);
  if (!here.length){ say("There is nothing here to pick up."); return false; }
  for (const f of here){
    sense(f.it, skillOf(player, "notice"));
    const got = carry(f.it);
    if (!got){ say("You cannot carry any more."); break; }
    floor.splice(floor.indexOf(f), 1);
    say("You have " + nameOf(got) + " (" + String.fromCharCode(97 + player.inv.indexOf(got)) + ").");
    if (got.art) unlockLore("a-" + got.art);
    tutNote("picked");
  }
  recalc();
  if (player.bonus.burden) say("You are carrying too much and slow down.");
  return true;
}
function takeStairs(down){
  const t = L.tiles[idx(player.x, player.y)];
  if (t !== (down ? T.DOWN : T.UP)){ headFor(down ? T.DOWN : T.UP); return false; }
  say(down ? "You descend the stairs." : "You climb the stairs."); sfx("stairs");
  newLevel(depth + (down ? 1 : -1), true);
  return "level";
}
// Away from stairs, the stairs keys (and the Stairs button) walk you to the nearest staircase of that kind you know of
// on this level. stairsPath: the way to it, or null.
function stairsPath(t){
  let best = null;
  for (let i = 0; i < MW * MH; i++) if (mem[i] && L.tiles[i] === t){ const p = pathTo(i % MW, Math.floor(i / MW)); if (p && (!best || p.length < best.length)) best = p; }
  return best;
}
function headFor(t){
  const way = t === T.DOWN ? "down" : "up", best = stairsPath(t);
  msgs = [];
  if (!best) return say("You know of no staircase " + way + " on this level" + (mem.some((v, i) => v && L.tiles[i] === t) ? " that you can reach." : "."));
  say("You head for the staircase " + way + ".");
  walk = { path: best, t: 0, seen: new Set(mons.filter(m => m.K && seesMon(m))) };
}
/* ---------- digging, locked doors, searching and traps (phase 8) ---------- */
// Walking into rubble, a vein, a locked or stuck door or a trap you know of works at it, turn after turn (work);
// T digs into plain rock too. Each of these is one turn here; repeatWork keeps at it until it is done or you are
// disturbed.
const RUBBLE_RGB = [0.55, 0.5, 0.45];
const digPower = () => player.stats.str + Math.max(0, ...[player.eq.weapon, ...player.inv].filter(Boolean).map(it => ITEM[it.k].dig || 0));
const trapAt = i => L.trap[i] ? TRAPS[L.trap[i] - 1] : null;
const aTrap = Tr => (/^[aeiou]/.test(Tr.name) ? "an " : "a ") + Tr.name;
let digging = null;   // the cell being dug, and how far along
// Is there work to do at (x, y): something to dig (granite only when asked), a lock, or a known trap?
function workAt(x, y, granite){
  const i = idx(x, y), t = L.tiles[i];
  if (monAt(x, y) || depth === 0) return false;
  return (rocky(t) && (t !== T.WALL || granite)) || (t === T.DOOR && L.lock[i] !== 0) || (!!L.trap[i] && !!L.trapSeen[i]) || (t === T.SECRET && granite);
}
function work(x, y){
  const i = idx(x, y), t = L.tiles[i];
  if (t === T.DOOR) return L.lock[i] > 0 ? pickLock(i) : bashDoor(i);
  if (L.trap[i] && L.trapSeen[i]) return disarm(i);
  if (t === T.SECRET){ foundDoor(i); return true; }   // digging at it shows it for what it is
  if (!rocky(t)){ say("There is nothing to dig there."); return false; }
  if (!digging || digging.i !== i){ digging = { i, done: 0 }; say(t === T.RUBBLE ? "You start clearing the rubble." : "You start digging."); }
  const P = digPower(); digging.done += rng.range(P >> 1, Math.ceil(P * 1.5)); sfx("dig");
  if (digging.done < HARDNESS[t]) return true;
  digging = null; L.tiles[i] = T.FLOOR; burst(x, y, RUBBLE_RGB, 10); sfx("rubble");
  say(t === T.RUBBLE ? "You have cleared the rubble." : "You have dug through the rock.");
  if (t === T.MAGMA_T || t === T.QUARTZ_T){ dropAt(i, { k: "gold", n: rng.range(10, 30) * depth * (t === T.QUARTZ_T ? 2 : 1) }); floor[floor.length - 1].seen = true; say("You have found something!");
    if (rng.chance(0.25)){ dropAt(i, plainItem("crystal")); floor[floor.length - 1].seen = true; const k = ringHere(); dimRing(player.rings, k, DIG_CRYSTAL);
      ringChanged("A glow crystal glitters in the broken rock: old lamplight, gone hard in the stone. " + ringWord(k) + " is a little dimmer for it."); } }
  else if (t === T.RUBBLE && rng.chance(0.08)){ dropAt(i, loot(depth)); floor[floor.length - 1].seen = true; say("You have found something in the rubble!"); }
  return true;
}
function repeatWork(x, y, granite){
  disturbed = false;
  for (let n = 0; n < 200 && state === "play" && !disturbed && workAt(x, y, granite) && dist(x, y, player.x, player.y) === 1; n++){
    if (n && mons.some(m => m.K && seesMon(m) && !m.K.still)) break;
    if (!act(() => work(x, y))) break;
  }
}
// T: dig in a direction, through anything but the town and the dungeon's edge.
function tunnelKey(){
  if (depth === 0){ msgs = []; say("The townsfolk would not thank you for digging up their cobbles."); return; }
  aimText = "Dig. Arrows: a direction · Esc: cancel"; refreshUI();
  aiming = (tx, ty) => { const x = player.x + Math.sign(tx - player.x), y = player.y + Math.sign(ty - player.y);
    if (workAt(x, y, true) && !L.trap[idx(x, y)]) repeatWork(x, y, true); else say("There is nothing to dig there."); return false; };
}
// Closing doors, and jamming them with iron spikes (X; c in the classic keys). A stuck door's lock is -1; each spike
// takes it one lower, so bashing it (you) or forcing it (monsters) gets harder.
const spikesIn = i => Math.max(0, -L.lock[i] - 1);
const closable = (x, y) => { const t = L.tiles[idx(x, y)]; return t === T.OPEN || (t === T.DOOR && player.inv.some(it => ITEM[it.k].cat === "spike")); };
function closeKey(){
  msgs = [];
  const near = [1, 2, 3, 4, 6, 7, 8, 9].map(k => [player.x + DIRS[k][0], player.y + DIRS[k][1]]).filter(([x, y]) => closable(x, y));
  if (!near.length) return say("There is no door next to you to close" + (player.inv.some(it => ITEM[it.k].cat === "spike") ? " or spike." : "."));
  if (near.length === 1) return act(() => closeAt(...near[0]));
  aimText = "Close or spike which door? Arrows: a direction · Esc: cancel"; refreshUI();
  aiming = (tx, ty) => closeAt(player.x + Math.sign(tx - player.x), player.y + Math.sign(ty - player.y));
}
function closeAt(x, y){
  const i = idx(x, y), t = L.tiles[i];
  if (t === T.OPEN){
    if (monAt(x, y) || itemsAt(x, y).length){ say("Something is in the doorway."); return false; }
    L.tiles[i] = T.DOOR; L.lock[i] = 0; say("You close the door."); sfx("door"); return true;
  }
  const spike = t === T.DOOR && player.inv.find(it => ITEM[it.k].cat === "spike");
  if (!spike){ say("There is no door there to close."); return false; }
  if (spikesIn(i) >= 5){ say("The door can take no more spikes."); return false; }
  takeOne(spike); L.lock[i] = Math.min(0, L.lock[i]) - 1; sfx("bash");
  say(spikesIn(i) ? "You drive another spike into the door." : "You jam the door shut with a spike."); return true;
}
// Doing the last command again (N or Enter; Enter in the roguelike keys; the Again tool): whatever key or button last
// took a turn, pressed once more, so it works things out afresh (another blow, the next potion, the next spike).
let again = null;
function doAgain(){ if (again) return again(); msgs = []; say("There is nothing to do again."); }
function pickLock(i){
  if (rng.int(100) < Math.max(5, Math.min(95, skillOf(player, "disarm") + 10 - L.lock[i] * 5))){ L.lock[i] = 0; L.tiles[i] = T.OPEN; say("You have picked the lock."); sfx("unlock"); gainExp(1); }
  else say("You failed to pick the lock.");
  return true;
}
function bashDoor(i){
  sfx("bash");
  if (rng.int(100) < Math.max(5, Math.min(90, 20 + statMod(player.stats.str) * 6 + player.lvl - 10 * spikesIn(i)))){ L.lock[i] = 0; L.tiles[i] = T.OPEN; say("The door crashes open!"); burst(i % MW, Math.floor(i / MW), WOOD, 5); }
  else say("The door is stuck fast.");
  return true;
}
function foundDoor(i){ L.tiles[i] = T.DOOR; mem[i] = 1; say("You have found a secret door."); sfx("found"); disturbed = true; }
// Looks for hidden doors and traps next to you, each found with the given chance (a percentage).
function search(chance){
  if (player.t.blind || player.t.confused || player.t.halluc) chance /= 2;
  for (const k of [1, 2, 3, 4, 6, 7, 8, 9]){
    const [dx, dy] = DIRS[k], i = idx(player.x + dx, player.y + dy);
    if (L.tiles[i] === T.SECRET && rng.int(100) < chance) foundDoor(i);
    if (L.trap[i] && !L.trapSeen[i] && rng.int(100) < chance){ L.trapSeen[i] = 1; mem[i] = 1; say("You have found " + aTrap(trapAt(i)) + "."); sfx("found"); disturbed = true; }
  }
  return true;
}
const waitAndSearch = () => search(skillOf(player, "search"));
function disarm(i){
  const Tr = trapAt(i);
  if (rng.int(100) < Math.max(5, Math.min(95, skillOf(player, "disarm") + 10 - Tr.depth * 2))){ L.trap[i] = 0; say("You have disarmed the " + Tr.name + "."); gainExp(Tr.depth); return true; }
  if (rng.chance(0.25)){ say("You set off the " + Tr.name + "!"); springTrap(i); return true; }
  say("You failed to disarm the " + Tr.name + ".");
  return true;
}
// A dart can be dodged; armour helps.
const dart = (what, fn) => { if (rng.int(100) < Math.min(60, 10 + armour())){ say("A small dart barely misses you."); return; } say("A small dart hits you!"); hurt(rng.dice("1d4"), what); if (state === "play") fn(); };
const drainTrap = k => () => { if (saves() || player.base[k] <= 3) return say("You feel a numbness that passes."); player.base[k]--; recalc(); say(k === "str" ? "You feel weaker." : "You feel clumsier."); };
const TRAP_FX = {
  pit: () => { say("You fall into a pit!"); hurt(rng.dice("2d6"), "a pit"); },
  spiked: () => { say("You fall into a spiked pit!"); hurt(rng.dice("2d8"), "a spiked pit"); if (state === "play" && rng.chance(0.5)){ say("You are impaled!"); addTimer("cut", 5 + rng.int(10)); } },
  trapdoor: () => { say("You fall through a trapdoor!"); hurt(rng.dice("2d8"), "a trapdoor"); pendingLevel = depth + 1; },
  needle: () => { say("A small needle pricks you!"); hurt(rng.dice("1d4"), "a poison needle"); if (state === "play" && !player.bonus.res.has("poison")) setTimer("poison", 10 + rng.int(20)); },
  sleepgas: () => { say("A white mist surrounds you!"); FX.sleep(); },
  dazegas: () => { say("A swirl of coloured gas surrounds you!"); setTimer("confused", 10 + rng.int(15)); },
  alarm: () => { say("A shrill bell rings out!"); for (const m of mons) if (m.K) m.sleep = 0; },
  slowdart: () => dart("a dart", () => setTimer("slow", 15 + rng.int(20))),
  weakdart: () => dart("a dart", drainTrap("str")), clumsydart: () => dart("a dart", drainTrap("dex")),
  flash: () => { say("There is a blinding flash!"); flashes.push({ x: player.x, y: player.y, t: 0.5, t0: 0.5, rgb: ELEM_RGB.light }); if (!player.bonus.res.has("light")) setTimer("blind", 10 + rng.int(20)); },
  telerune: () => { say("The rune flares, and the world lurches!"); teleportPlayer(60); },
  rockfall: () => { say("Rocks fall from the ceiling!"); burst(player.x, player.y, RUBBLE_RGB, 14); shove(player.x, player.y, 3); fxImpact(0, 4); hurt(rng.dice("2d6"), "falling rocks");
    if (state === "play"){ addTimer("stun", 5 + rng.int(10)); knockOut(); } L.trap[idx(player.x, player.y)] = 0; },
  firerune: () => { say("Flames erupt around you!"); flashes.push({ x: player.x, y: player.y, t: 0.5, t0: 0.5, rgb: ELEM_RGB.fire }); elemHurt({ K: { depth } }, rng.dice("4d6"), "fire", "a fire rune"); },
  acidspray: () => { say("You are sprayed with acid!"); elemHurt({ K: { depth } }, rng.dice("4d6"), "acid", "an acid sprayer"); },
  summonrune: () => { say("Shapes rise out of the rune!"); summonNear(MONSTERS.filter(K => !K.town && !K.unique && !K.boss && K.depth <= depth + 2), 2 + rng.int(3)); L.trap[idx(player.x, player.y)] = 0; }
};
function springTrap(i){ sfx("trap"); L.trapSeen[i] = 1; mem[i] = 1; disturbed = true; TRAP_FX[trapAt(i).id](); }
// The Lore tab (phase 11): a page opens when you reach a ring, meet a unique, find an artifact or read a lore book.
function unlockLore(id){
  const P = LORE_PAGES[id]; if (!P || player.lore[id]) return;
  player.lore[id] = player.turns || 1; say("A new page in your Lore: " + P.title.replace(/ \(.*\)$/, "") + (keySet === "modern" ? " (K)." : "."));
}
// On arrival: where you are, and a feeling for how dangerous the level's monsters are for its depth.
function levelFeeling(d){
  const R = ringOf(d); say(rng.pick(R.feel)); unlockLore("ring-" + R.id);
  const danger = mons.reduce((s, m) => s + (m.K ? Math.max(0, m.K.depth - d) + (m.K.unique ? 8 : 0) + (m.K.boss ? 30 : 0) : 0), 0);
  say(danger > 40 ? "Your torch gutters as if afraid. Something terrible waits here." : danger > 20 ? "The air is thick with menace." : danger > 10 ? "The back of your neck prickles. This place is wrong."
    : danger > 4 ? "Something stirs in the dark." : "All is still here, and quiet, and you do not trust it.");
}
function takeOne(it){ if (--it.n <= 0) player.inv.splice(player.inv.indexOf(it), 1); }
// Using an item teaches you its kind when you could tell what it did; otherwise it is marked {tried}.
function learn(it, noticed){
  const K = ITEM[it.k];
  if (!K.flavoured) return;
  if (!noticed){ player.know.tried[K.id] = true; return; }
  if (player.know.known[K.id]) return;
  player.know.known[K.id] = true;
  say("You learn that it is " + nameOf({ k: it.k, n: 1 }) + ".");
  gainExp((K.depth + (player.lvl >> 1)) / player.lvl);
}
function useItem(it, how, quick){
  const K = ITEM[it.k];
  if (how === "eat" || how === "quaff" || how === "read") sfx({ eat: "eat", quaff: "drink", read: "read" }[how]);
  if (how === "eat"){
    player.food = Math.min(15000, player.food + (K.food || 0)); takeOne(it);
    if (K.effect) learn(it, FX[K.effect]({ K, it })); else say("That tastes good, or good enough, this far down.");
    return true;
  }
  if (how === "quaff"){ takeOne(it); learn(it, FX[K.effect]({ K, it })); return true; }
  if (how === "read"){
    if (player.t.blind){ say("You can't see to read!"); return false; }
    if (player.t.confused){ say("You are too confused to read."); return false; }
    if (K.cat === "tome"){ const id = "t-" + K.id.slice(1); say("You read: " + K.name + "."); if (player.lore[id]) say("You have read it before."); unlockLore(id); return true; }
    takeOne(it); learn(it, FX[K.effect]({ K, it })); return true;
  }
  if (how === "fuel"){
    const lt = player.eq.light;
    if (!lt || !ITEM[lt.k].maxFuel || lt.fuel === undefined){ say("You need a lantern to pour the oil into."); return false; }
    lt.fuel = Math.min(ITEM[lt.k].maxFuel, lt.fuel + K.fuel); say("You fill your lantern."); takeOne(it); return true;
  }
  if (how === "wield") return wear(it);
  if (how === "use") return useDevice(it, quick);
  if (how === "drop"){
    floor.push({ x: player.x, y: player.y, it: { ...it }, seen: true }); player.inv.splice(player.inv.indexOf(it), 1);
    say("You drop " + nameOf(it) + "."); recalc(); return true;
  }
  return false;
}
function wear(it){
  const K = ITEM[it.k];
  if (!K.slot){ say("You cannot wear that."); return false; }
  let slot = K.slot;
  if (slot === "ring") slot = !player.eq.ring1 ? "ring1" : !player.eq.ring2 ? "ring2" : "ring1";
  const old = player.eq[slot];
  if (old && old.cursed){ say("You cannot remove " + nameOf(old) + ": it is cursed!"); if (!old.id) old.sense = "cursed"; return false; }
  const one = { ...it, n: 1 }; takeOne(it);
  player.eq[slot] = one;
  if (old && !carry(old)) floor.push({ x: player.x, y: player.y, it: old, seen: true });
  const verb = slot === "weapon" ? "You are wielding " : slot === "bow" ? "You are shooting with " : slot === "light" ? "Your light source is " : "You are wearing ";
  // a ring or amulet whose effect you can feel at once (a stat, speed, armour, aim) shows what it is
  if ((K.cat === "ring" || K.cat === "amulet") && (K.pstat || K.pspeed || K.pac || K.phit || K.pdam || K.pinfra)){ one.id = true; learn(one, true); }
  say(verb + nameOf(one) + ".");
  if (one.cursed){ say("Oops! It feels deathly cold."); if (!one.id) one.sense = "cursed"; }
  recalc();
  return true;
}
function takeOff(slot){
  const it = player.eq[slot]; if (!it) return false;
  if (it.cursed){ say("You cannot remove " + nameOf(it) + ": it is cursed!"); if (!it.id) it.sense = "cursed"; return false; }
  if (player.inv.length >= 22){ say("You have no room in your pack."); return false; }
  player.eq[slot] = null; carry(it); say("You take off " + nameOf(it) + "."); recalc(); return true;
}
function useDevice(it, quick){
  const K = ITEM[it.k], verb = { wand: "Aim", staff: "Use", rod: "Zap" }[K.cat];
  if (K.cat === "rod" && it.timeout > 0){ say("The rod is still charging."); return false; }
  if (K.cat !== "rod" && it.charges <= 0){ say("It has no charges left."); return true; }
  const fail = Math.max(5, Math.min(75, 35 + K.depth - skillOf(player, "device") * 0.5));
  const go = (tx, ty) => {
    if (rng.int(100) < fail){ say("You failed to use it properly."); return true; }
    if (K.cat === "rod") it.timeout = K.recharge; else it.charges--;
    learn(it, FX[K.effect]({ K, it, tx, ty }));
    return true;
  };
  if (K.aim){ aim(verb + " " + nameOf({ ...it, n: 1 }) + ".", go, quick); return false; }
  return go();
}

/* ---------- effects: what potions, scrolls, mushrooms, wands, staffs and rods do ---------- */
// Each returns true when the player can tell what happened, which teaches them the item's kind.
const ELEM_RGB = { dark: [0.45, 0.25, 0.7], fire: [1.0, 0.45, 0.15], cold: [0.5, 0.75, 1.0], elec: [0.8, 0.8, 1.2], acid: [0.5, 1.0, 0.3], poison: [0.5, 0.9, 0.3], arcane: [0.8, 0.6, 1.0], drain: [0.6, 0.25, 0.8], light: [1.0, 1.0, 0.75] };
const TIMERS = { fast: ["You feel yourself moving faster!", "You feel yourself slow down."], hero: ["You feel like a hero!", "The heroism wears off."],
  berserk: ["You feel a terrible rage!", "You feel less violent."], bless: ["You feel righteous!", "The prayer has expired."],
  resFire: ["You feel safe from heat.", "You feel less safe from heat."], resCold: ["You feel safe from cold.", "You feel less safe from cold."],
  infra: ["Your eyes begin to tingle.", "Your eyes stop tingling."], protEvil: ["You feel safe from evil!", "You no longer feel safe from evil."], poison: ["You are poisoned!", "You are no longer poisoned."],
  confused: ["You are confused!", "You feel less confused now."], blind: ["You are blind!", "You can see again."], asleep: ["You fall asleep.", "You wake up."],
  afraid: ["You are terrified!", "You feel bolder now."], paralyzed: ["You are paralysed!", "You can move again."], slow: ["You feel yourself moving slower!", "You feel yourself speed up."],
  seeInv: ["Your eyes feel very sharp.", "Your eyes feel less sharp."], cut: ["You have been cut.", "Your wound has closed."], stun: ["You reel from the blow.", "Your head clears."],
  halluc: ["The walls start to breathe and the shadows grin at you.", "The world settles back into its proper shapes."] };
function setTimer(k, n){ const was = player.t[k] > 0; player.t[k] = Math.max(player.t[k] || 0, n); if (!was) say(TIMERS[k][0]); recalc(); return true; }
function addTimer(k, n){ const was = player.t[k] > 0; player.t[k] = (player.t[k] || 0) + n; if (!was) say(TIMERS[k][0]); recalc(); }   // wounds and stuns add up
function clearTimer(k){ if (!(player.t[k] > 0)) return false; player.t[k] = 0; say(TIMERS[k][1]); recalc(); return true; }
const resists = m => rng.int(100) < 10 + 3 * m.K.depth;   // monsters save against sleep, slowing, confusion and fear
function hurtMon(m, dmg, elem, msg, delay){
  if (elem === "drain" && m.K.undead){ say(cap(theName(m)) + " is unaffected."); return false; }
  if (elem && (m.K.res || []).includes(elem)){ dmg = Math.ceil(dmg / 3); msg += " It resists a lot."; if (seesMon(m)) learnRes(m.K, elem); }
  if (elem === "light" && m.K.undead){ dmg *= 2; msg += " It burns!"; }   // holy light is twice as hard on the undead
  return damage(m, dmg, msg, delay);
}
function missile(path, elem, speed = 40){   // the visible flight of a bolt, and its flash where it stops
  if (!path.length) return 0;
  const rgb = ELEM_RGB[elem] || ELEM_RGB.arcane, end = path[path.length - 1], delay = path.length / speed;
  sfx(TORCH_SFX[elem] ? elem : elem ? "dark" : "arcane");   // life-draining sounds dark
  shots.push({ path, t: 0, speed, glyph: elem === "elec" ? "~" : "*", rgb: rgb.map(v => v * 1.8), light: rgb, elem });
  later.push({ t: delay, fn: () => { flashes.push({ x: end[0], y: end[1], t: 0.35, t0: 0.35, rgb }); fxSpell(end[0], end[1], elem); if (elem === "elec") fxArc(path); } });
  return delay;
}
function lineToWall(tx, ty, range){ const out = []; for (const c of line(player.x, player.y, tx, ty, range)){ if (blocks(c[0], c[1])) return { path: out, wall: c }; out.push(c); } return { path: out, wall: null }; }
function mapAround(r){
  for (let y = Math.max(1, player.y - r); y < Math.min(MH - 1, player.y + r); y++) for (let x = Math.max(1, player.x - r); x < Math.min(MW - 1, player.x + r); x++){
    const i = idx(x, y), t = L.tiles[i];
    if (!opaque(t) || t === T.DOOR) mem[i] = 1;
    else for (const d of [1, -1, MW, -MW, MW + 1, MW - 1, -MW + 1, -MW - 1]) if (!opaque(L.tiles[i + d])){ mem[i] = 1; break; }
  }
}
function teleportPlayer(range){
  for (let tries = 0; tries < 800; tries++){
    const x = player.x + rng.range(-range, range), y = player.y + rng.range(-range, range);
    if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || !passable(L.tiles[idx(x, y)]) || monAt(x, y) || dist(x, y, player.x, player.y) < range / 3) continue;
    player.x = x; player.y = y; return true;
  }
  return false;
}
function summonNear(pool, n){
  let made = 0;
  for (let k = 0; k < n && pool.length; k++){
    const K = rng.pick(pool);
    for (let tries = 0; tries < 20; tries++){
      const x = player.x + rng.range(-3, 3), y = player.y + rng.range(-3, 3);
      if (!passable(L.tiles[idx(x, y)]) || monAt(x, y)) continue;
      newMon(K, x, y, 0).energy = 0; made++; break;
    }
  }
  return made;
}
function lightCells(cells){ for (const i of cells){ L.lit[i] = 1; roomLight[3 * i] = ROOM_RGB[0]; roomLight[3 * i + 1] = ROOM_RGB[1]; roomLight[3 * i + 2] = ROOM_RGB[2]; } }
function roomCells(){   // the room you stand in (with its walls), or the cells around you in a corridor
  const id = L.room[idx(player.x, player.y)], out = [];
  if (id >= 0) for (let i = 0; i < MW * MH; i++) if (L.room[i] === id) out.push(i);
  for (let y = player.y - 2; y <= player.y + 2; y++) for (let x = player.x - 2; x <= player.x + 2; x++) out.push(idx(x, y));
  return out;
}
function statusBolt(c, what){   // a bolt that puts a monster to sleep, slows, confuses or scares it
  const { path, m } = flight(c.tx, c.ty, 18), delay = missile(path, "arcane");
  if (!m) return false;
  if (resists(m)){ say(cap(theName(m)) + " is unaffected."); return true; }
  if (what === "sleep"){ m.sleep = 500; say(cap(theName(m)) + " falls asleep."); }
  if (what === "slow"){ m.slow = 20; say(cap(theName(m)) + " starts moving slower."); }
  if (what === "confuse"){ m.conf = 10 + rng.int(10); say(cap(theName(m)) + " looks confused."); }
  if (what === "scare"){ m.afraid = 20; say(cap(theName(m)) + " flees in terror!"); }
  return true;
}
function allInView(what){
  let n = 0;
  for (const m of mons) if (m.K && seesMon(m) && !resists(m)){ n++; if (what === "sleep") m.sleep = 500; else m.slow = 20; }
  if (n) say(what === "sleep" ? "The monsters around you fall asleep." : "The monsters around you slow down.");
  return n > 0;
}
const FX = {
  heal: c => { player.hp = Math.min(player.mhp, player.hp + rng.dice(c.K.dice) + (c.power || 0)); clearTimer("cut"); say(player.hp >= player.mhp ? "You feel very good." : "You feel better."); return true; },
  healFull: () => { player.hp = player.mhp; for (const k of ["poison", "confused", "blind", "cut", "stun", "halluc"]) clearTimer(k); say("You feel wonderful!"); return true; },
  mana: c => { player.mana = Math.min(player.mmana, player.mana + c.K.amount); say("Your mind feels clearer."); return true; },
  fast: () => setTimer("fast", 20 + rng.int(25)), hero: () => { clearTimer("afraid"); return setTimer("hero", 25 + rng.int(25)); },
  seeInvis: () => setTimer("seeInv", 50 + rng.int(50)),
  berserk: () => { clearTimer("afraid"); player.hp = Math.min(player.mhp, player.hp + Math.ceil(player.mhp * 0.3)); return setTimer("berserk", 25 + rng.int(25)); },
  resFire: () => setTimer("resFire", 20 + rng.int(20)), resCold: () => setTimer("resCold", 20 + rng.int(20)), infra: () => setTimer("infra", 100 + rng.int(100)),
  cure: () => { let any = false; for (const k of ["poison", "confused", "blind", "stun", "halluc"]) any = clearTimer(k) || any; if (!any) say("You feel healthy."); return true; },
  halluc: () => setTimer("halluc", 50 + rng.int(100)),
  curePoison: () => clearTimer("poison"),
  sleep: () => { if (player.bonus.freeAct){ say("You feel drowsy for a moment, but it passes."); return true; } return setTimer("asleep", 4 + rng.int(4)); },
  poison: () => setTimer("poison", 10 + rng.int(10)), confuse: () => setTimer("confused", 10 + rng.int(10)), blind: () => setTimer("blind", 30 + rng.int(30)),
  salt: () => { say("The potion makes you vomit!"); player.food = Math.min(player.food, 1500); clearTimer("poison"); return true; },
  gainStat: c => { const k = c.K.stat; if (player.base[k] >= 25){ say("You feel no different."); return true; } player.base[k]++; recalc();
    say("You feel " + { str: "stronger", int: "smarter", wis: "wiser", dex: "more nimble", con: "healthier", cha: "more charming" }[k] + "!"); return true; },
  enlight: () => { mapAround(250); for (const f of floor) f.seen = true; say("You suddenly know the whole level."); return true; },
  exp: () => { gainExp(Math.max(10, expNeeded(player, player.lvl + 1) - player.exp)); say("You feel more experienced."); return true; },
  clairvoyance: () => { mapAround(60); FX.detectObj(); say("Images of the level flood your mind."); return true; },
  identify: () => {
    const unknown = [...player.inv, ...SLOTS.map(s => player.eq[s]).filter(Boolean)].filter(it => !it.id || !kindKnown(ITEM[it.k], player.know));
    if (!unknown.length){ say("You have nothing to identify."); return true; }
    say("This is a scroll of Identify.");
    chooseItem("IDENTIFY WHICH?", it => unknown.includes(it), it => { it.id = true; delete it.sense; player.know.known[it.k] = true; say("It is " + nameOf(it) + "."); });
    return true;
  },
  removeCurse: () => { let any = false; for (const s of SLOTS){ const it = player.eq[s]; if (it && it.cursed && !it.art){ it.cursed = false; if (it.sense === "cursed") delete it.sense; any = true; } }
    say(any ? "You feel as if someone is watching over you." : "You feel no different."); return any; },
  lightArea: () => { lightCells(roomCells()); flashes.push({ x: player.x, y: player.y, t: 0.5, t0: 0.5, rgb: ELEM_RGB.light }); say("You are surrounded by light."); return true; },
  darkness: () => { for (const i of roomCells()){ L.lit[i] = 0; roomLight[3 * i] = roomLight[3 * i + 1] = roomLight[3 * i + 2] = 0; } say("Darkness surrounds you."); setTimer("blind", 3 + rng.int(5)); return true; },
  map: () => { mapAround(30); say("You sense the dungeon around you."); return true; },
  detectObj: () => { let n = 0; for (const f of floor) if (dist(f.x, f.y, player.x, player.y) <= 30){ f.seen = true; n++; } say(n ? "You sense the presence of objects!" : "You sense no objects."); return n > 0; },
  detectMon: () => { let n = 0; for (const m of mons) if (m.K && dist(m.x, m.y, player.x, player.y) <= 30){ m.det = turnNo + 1; n++; } say(n ? "You sense the presence of monsters!" : "You sense no monsters."); return n > 0; },
  detection: () => { FX.detectMon(); FX.detectObj(); return true; },
  phase: () => teleportPlayer(10), teleport: () => teleportPlayer(60),
  teleLevel: () => { const up = depth >= 1 && rng.chance(0.5); say(up ? "You rise up through the ceiling." : "You sink through the floor."); pendingLevel = depth + (up ? -1 : 1); return true; },
  deepDescent: () => { say("The floor opens beneath you!"); pendingLevel = depth + 2; return true; },
  recall: () => {
    if (player.recall > 0){ player.recall = 0; say("A tension leaves the air around you."); return true; }
    if (depth === 0 && player.maxDepth < 1){ say("The air stirs, but there is nowhere for it to take you yet."); return true; }
    player.recall = Math.max(5, 15 + rng.int(20) - (player.offerings || 0)); say("The air about you becomes charged..."); return true;
  },
  enchHit: () => enchant(weapon(), "tohit"), enchDam: () => enchant(weapon(), "todam"),
  enchAc: () => { const worn = ["body", "shield", "cloak", "head", "hands", "feet"].map(s => player.eq[s]).filter(Boolean); return enchant(worn.length ? rng.pick(worn) : null, "toac"); },
  bless: () => setTimer("bless", 12 + rng.int(12)), chant: () => setTimer("bless", 24 + rng.int(24)),
  findTraps: () => { let n = 0;
    for (let y = player.y - 15; y <= player.y + 15; y++) for (let x = player.x - 25; x <= player.x + 25; x++){ if (x < 0 || y < 0 || x >= MW || y >= MH) continue; const i = idx(x, y);
      if (L.trap[i] && !L.trapSeen[i]){ L.trapSeen[i] = 1; mem[i] = 1; n++; } if (L.tiles[i] === T.SECRET){ L.tiles[i] = T.DOOR; mem[i] = 1; n++; } }
    say(n ? "You sense hidden doors and traps around you." : "You sense no hidden doors or traps."); return n > 0; },
  satisfy: () => { player.food = Math.max(player.food, 10000); say("You feel full."); return true; },
  monConf: () => { player.t.confHit = 1; say("Your hands begin to glow."); return true; },
  slumber: () => { let n = 0; for (const m of mons) if (m.K && dist(m.x, m.y, player.x, player.y) <= 1 && !resists(m)){ m.sleep = 500; n++; } if (n) say("The monsters next to you fall asleep."); return n > 0; },
  aggravate: () => { for (const m of mons) if (m.K) m.sleep = 0; say("There is a high-pitched humming noise."); return true; },
  curseArmour: () => { const worn = ["body", "shield", "cloak", "head", "hands", "feet"].filter(s => player.eq[s] && !player.eq[s].art); if (!worn.length) return false;
    const it = player.eq[rng.pick(worn)]; it.cursed = true; it.toac = -(1 + rng.int(5)); delete it.ego; say("Your " + ITEM[it.k].name.toLowerCase() + " glows black!"); recalc(); return true; },
  summonUndead: () => summonNear(MONSTERS.filter(K => K.undead && K.depth <= depth + 5), 1 + rng.int(3)) > 0 && (say("Cold, dead things appear around you!"), true),
  summon: () => summonNear(MONSTERS.filter(K => K.depth <= depth + 2), 2 + rng.int(3)) > 0 && (say("Monsters appear around you!"), true),
  bolt: c => { const { path, m } = flight(c.tx, c.ty, 18), delay = missile(path, c.K.elem); if (m) hurtMon(m, rng.dice(c.K.dice) + ((c.power || 0) >> 1), c.K.elem, "The bolt hits " + theName(m) + ".", delay); return true; },
  beam: c => { const { path } = lineToWall(c.tx, c.ty, 18), delay = missile(path, c.K.elem, 60);
    for (const [x, y] of path){ const m = monAt(x, y); if (m) hurtMon(m, rng.dice(c.K.dice) + ((c.power || 0) >> 1), c.K.elem, "The lightning strikes " + theName(m) + ".", delay); } return true; },
  ball: c => {
    const { path } = flight(c.tx, c.ty, 18), end = path.length ? path[path.length - 1] : [player.x, player.y], delay = missile(path, c.K.elem), rgb = ELEM_RGB[c.K.elem];
    later.push({ t: delay, fn: () => { flashes.push({ x: end[0], y: end[1], t: 0.6, t0: 0.6, rgb: rgb.map(v => v * 1.6) }); fxSpell(end[0], end[1], c.K.elem, true);
      shove(end[0], end[1], 6); fxImpact(0.06, 3); } });
    for (const m of [...mons]) if (m.K && dist(m.x, m.y, end[0], end[1]) <= c.K.r) hurtMon(m, Math.floor((c.K.dmg + (c.power || 0)) / (1 + dist(m.x, m.y, end[0], end[1]))), c.K.elem, "The blast engulfs " + theName(m) + ".", delay);
    return true;
  },
  sleepMon: c => statusBolt(c, "sleep"), slowMon: c => statusBolt(c, "slow"), confMon: c => statusBolt(c, "confuse"), scareMon: c => statusBolt(c, "scare"),
  sleepAll: () => allInView("sleep"), slowAll: () => allInView("slow"),
  beamLight: c => { const { path } = lineToWall(c.tx, c.ty, 25); lightCells(path.map(([x, y]) => idx(x, y))); missile(path, "light", 80); say("A line of light appears."); return true; },
  stoneMud: c => {
    const { path, wall } = lineToWall(c.tx, c.ty, 25); missile(path, "acid", 60);
    if (!wall) return false;
    const i = idx(wall[0], wall[1]);
    if (!rocky(L.tiles[i])){ say("The wall resists."); return true; }
    const was = L.tiles[i]; L.tiles[i] = T.FLOOR; say("The wall turns into mud!");
    if (was === T.MAGMA_T || was === T.QUARTZ_T){ dropAt(i, { k: "gold", n: rng.range(10, 30) * depth * (was === T.QUARTZ_T ? 2 : 1) }); say("You have found something!"); }
    later.push({ t: path.length / 60, fn: () => burst(wall[0], wall[1], [0.55, 0.5, 0.45], 9) });
    return true;
  }
};
// Moves a monster to a far, empty spot on the level.
function sendAway(m){
  for (let tries = 0; tries < 200; tries++){
    const i = rng.pick(rng.pick(L.rooms).cells), x = i % MW, y = Math.floor(i / MW);
    if (passable(L.tiles[i]) && !monAt(x, y) && dist(x, y, player.x, player.y) > 20){ m.x = x; m.y = y; m.sleep = 0; return true; }
  }
  return false;
}
// Walls fall and floors heave within r cells: the stone breaks into rubble that tumbles (physics), then settles.
function shake(r, wipe){
  sfx("rubble");
  let fallen = 0;
  for (let y = player.y - r; y <= player.y + r; y++) for (let x = player.x - r; x <= player.x + r; x++){
    if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || Math.hypot(x - player.x, (y - player.y) * 1.6) > r || (x === player.x && y === player.y)) continue;
    const i = idx(x, y), t = L.tiles[i];
    if (t === T.EDGE || t === T.DOWN || t === T.UP || t === T.SHOP) continue;
    const m = monAt(x, y);
    if (wipe){   // Unravel: everything in reach is torn apart
      if (m && m.K) mons.splice(mons.indexOf(m), 1);
      floor = floor.filter(f => f.x !== x || f.y !== y);
      L.tiles[i] = rng.chance(0.5) ? T.WALL : T.FLOOR; L.lit[i] = 0; roomLight[3 * i] = roomLight[3 * i + 1] = roomLight[3 * i + 2] = 0; mem[i] = 0;
    } else {
      if (!rng.chance(0.3) || m || itemsAt(x, y).length) continue;
      if (t === T.DOOR || t === T.OPEN || t === T.SECRET) continue;
      L.tiles[i] = opaque(t) ? T.FLOOR : rng.chance(0.6) ? T.RUBBLE : T.WALL;
    }
    if (inFov[i] === turnNo && fallen++ < 30) later.push({ t: rng.next() * 0.3, fn: () => burst(x, y, [0.55, 0.5, 0.45], 3) });
  }
  shove(player.x, player.y, r * 2);
}
Object.assign(FX, {
  recharge: () => {
    chooseItem("RECHARGE WHICH?", it => ITEM[it.k].cat === "wand" || ITEM[it.k].cat === "staff", it => {
      if (rng.chance(it.charges > 8 ? 0.35 : 0.08)){ takeOne(it); say("There is a bright flash. It has exploded!"); burst(player.x, player.y, [1.2, 0.9, 0.5], 8); }
      else { it.charges += rng.range(2, 4 + Math.floor(player.lvl / 5)); say("It glows for a moment."); }
    }, "You have nothing to recharge.");
    return true;
  },
  teleOther: c => { const { path, m } = flight(c.tx, c.ty, 18); missile(path, "arcane"); if (!m) return false; if (sendAway(m)) say(cap(theName(m)) + " disappears!"); return true; },
  wardElements: () => { setTimer("resFire", 20 + rng.int(20)); setTimer("resCold", 20 + rng.int(20)); return true; },
  detectEvil: () => { let n = 0; for (const m of mons) if (m.K && m.K.evil && dist(m.x, m.y, player.x, player.y) <= 30){ m.det = turnNo + 1; n++; } say(n ? "You sense the presence of evil!" : "You sense no evil."); return true; },
  refuel: () => {
    const lt = player.eq.light;
    if (!lt){ say("You have no light to tend."); return true; }
    if (lt.fuel === undefined){ say("Your light needs no tending."); return true; }
    const K = ITEM[lt.k]; lt.fuel = K.maxFuel ? Math.min(K.maxFuel, lt.fuel + 7500) : K.fuel;
    flashes.push({ x: player.x, y: player.y, t: 0.5, t0: 0.5, rgb: TORCH_RGB }); say("Your light burns bright and fresh again."); return true;
  },
  dispel: c => { let n = 0; flashes.push({ x: player.x, y: player.y, t: 0.5, t0: 0.5, rgb: ELEM_RGB.light });
    for (const m of [...mons]) if (m.K && seesMon(m) && (!c.K.flag || m.K[c.K.flag])){ n++; hurtMon(m, rng.dice(c.K.dice), null, cap(theName(m)) + " shudders."); }
    if (!n) say("Nothing in sight answers to it."); return true; },
  protEvil: () => setTimer("protEvil", 25 + player.lvl * 2),
  banish: () => { let n = 0; for (const m of mons) if (m.K && m.K.evil && seesMon(m) && sendAway(m)) n++; say(n ? "The evil around you is swept away!" : "There is no evil in sight."); return true; },
  avatar: () => { FX.healFull(); setTimer("fast", 20 + rng.int(20)); setTimer("hero", 30); setTimer("bless", 30); setTimer("resFire", 30); setTimer("resCold", 30); say("The unbroken flame burns within you!"); return true; },
  earthquake: () => { shake(8, false); fxImpact(0.08, 6); say("The ground shakes, and the walls come down!"); return true; },
  destruction: () => { shake(12, true); fxImpact(0.12, 8); say("There is a searing blast of light, and the dungeon tears apart!"); setTimer("blind", 5 + rng.int(5)); return true; }
});
function enchant(it, field){
  if (!it){ say("You have nothing to enchant."); return true; }
  const v = it[field] || 0, chance = v < 0 ? 100 : Math.max(10, 100 - v * 12);
  if (rng.int(100) < chance && !it.art){
    it[field] = v + 1; if (it.cursed && rng.chance(0.5)){ it.cursed = false; if (it.sense === "cursed") delete it.sense; }
    say("Your " + ITEM[it.k].name.toLowerCase() + " glows faintly."); recalc();
  } else say("The enchantment fails.");
  return true;
}

/* ---------- aiming: bolts and thrown things fly along a line until they hit a wall or a monster ---------- */
let aiming = null;   // while set, the next direction (or "nearest") fires it
function line(x0, y0, x1, y1, range){
  const out = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
  let err = dx + dy, x = x0, y = y0;
  while (out.length < range){
    if (x === x1 && y === y1) break;
    const e2 = 2 * err; if (e2 >= dy){ err += dy; x += sx; } if (e2 <= dx){ err += dx; y += sy; }
    out.push([x, y]);
  }
  return out;
}
function flight(tx, ty, range){   // the cells a missile passes, and the monster it reaches first
  const path = [];
  for (const [x, y] of line(player.x, player.y, tx, ty, range)){
    if (blocks(x, y)) break;
    path.push([x, y]);
    const m = monAt(x, y); if (m) return { path, m };
  }
  return { path, m: null };
}
function nearestTarget(){
  let best = null;
  for (const m of mons) if (m.K && seesMon(m) && (!best || dist(m.x, m.y, player.x, player.y) < dist(best.x, best.y, player.x, player.y))) best = m;
  return best;
}
// Aiming: at the target when there is one and the command allows it (quick), otherwise the next direction, the
// target (Enter) or another target (Tab).
let aimText = "";
const liveTarget = () => target && mons.includes(target) && seesMon(target) ? target : null;
function aim(prompt, fn, quick){
  const tg = liveTarget() || (quick ? nearestTarget() : null);
  if (quick && tg){ target = tg; act(() => fn(tg.x, tg.y)); return; }
  aiming = fn; aimText = prompt + " Arrows: a direction" + (liveTarget() || nearestTarget() ? " · Enter: the target · Tab: another" : "") + " · Click or tap: a place · Esc or tap here: cancel"; refreshUI();
}
function aimAt(dx, dy){ const f = aiming; aiming = null; act(() => f(player.x + dx * 20, player.y + dy * 20)); }
function aimTarget(){
  if (!aiming) return;
  const m = liveTarget() || nearestTarget(); if (!m){ aiming = null; msgs = []; say("There is nothing in sight to aim at."); return; }
  target = m; const f = aiming; aiming = null; act(() => f(m.x, m.y));
}
function throwItem(it, quick){
  const K = ITEM[it.k];
  aim("Throw " + nameOf(it, 1) + ".", (tx, ty) => {
    const { path, m } = flight(tx, ty, 10), one = { ...it, n: 1 }, rgb = itemRgb(one, player.know);
    takeOne(it); recalc();
    if (!path.length){ dropAt(idx(player.x, player.y), one); say("It drops at your feet."); return true; }
    shots.push({ path, t: 0, speed: 35, item: one });
    const delay = path.length / 35, end = path[path.length - 1];
    let lands = K.cat !== "potion";
    if (m){
      if (rng.int(100) < hitChance(skillOf(player, "shoot"), m.K.ac, -2 * path.length + (K.throw ? 10 : 0))){
        const dmg = Math.max(1, rng.dice(K.dice || "1d1") + (one.todam || 0) + (K.throw ? Math.max(0, statMod(player.stats.dex)) : 0));
        damage(m, dmg, "The " + K.name.toLowerCase() + " hits " + theName(m) + ".", delay);
        if (K.throw && rng.chance(0.25)) lands = false;   // darts sometimes break
      } else say("The " + K.name.toLowerCase() + " misses " + theName(m) + ".");
    }
    if (K.cat === "potion"){ say("The potion shatters."); later.push({ t: delay, fn: () => burst(end[0], end[1], rgb, 8) }); }   // glass skitters across the floor
    if (lands) dropAt(idx(end[0], end[1]), one);
    return true;
  }, quick);
}
function fireAmmo(it, quick){
  const bow = player.eq.bow, K = ITEM[it.k], B = ITEM[bow.k];
  aim("Fire " + nameOf(it, 1) + ".", (tx, ty) => {
    const { path, m } = flight(tx, ty, 10 + B.mult * 5), one = { ...it, n: 1 }, BP = itemPowers(bow);
    takeOne(it); recalc();
    if (!path.length){ dropAt(idx(player.x, player.y), one); return true; }
    shots.push({ path, t: 0, speed: 55, item: one });
    const delay = path.length / 55, end = path[path.length - 1];
    let lands = true;
    if (m){
      if (rng.int(100) < hitChance(skillOf(player, "shoot") + 3 * (BP.hit + (one.tohit || 0) + player.bonus.hit), m.K.ac, -path.length)){
        damage(m, Math.max(1, (rng.dice(K.dice) + (one.todam || 0) + BP.dam) * B.mult), "The " + K.name.toLowerCase() + " hits " + theName(m) + ".", delay);
        if (rng.chance(0.35)) lands = false;
      } else { say("The " + K.name.toLowerCase() + " misses " + theName(m) + "."); if (rng.chance(0.1)) lands = false; }
    }
    if (lands) dropAt(idx(end[0], end[1]), one);
    return true;
  }, quick);
}
function fire(){
  const bow = player.eq.bow;
  if (!bow){ say("You have nothing to fire with."); return; }
  const ammo = ITEM[bow.k].ammo;
  chooseItem("FIRE WHICH?", it => ITEM[it.k].ammo === ammo && ITEM[it.k].cat === "ammo", fireAmmo, "You have nothing to fire from your " + ITEM[bow.k].name.toLowerCase() + ".");
}
const books = () => new Set(player.inv.filter(it => ITEM[it.k].cat === "book").map(it => it.k));
const realmWord = () => cls().realm === "holy" ? "prayer" : "spell";
function castSpell(S, quick){
  const holy = S.realm === "holy";
  if (!books().has(bookOf(S))){ say("You need the " + ITEM[bookOf(S)].name + " to " + (holy ? "pray " : "cast ") + S.name + "."); return false; }
  if (player.mana < S.mana){ say("You do not have enough mana to " + (holy ? "pray " : "cast ") + S.name + "."); return false; }
  if (player.t.blind || player.t.confused){ say(player.t.blind ? "You cannot see to read your book!" : "You are too confused."); return false; }
  const go = (tx, ty) => {
    player.mana -= S.mana;
    if (rng.int(100) < spellFail(S, player) + (player.t.stun ? 25 : 0)){ say(holy ? "You lose your concentration." : "You failed to get the spell off!"); sfx("fizzle"); return true; }
    // a spell grows with its caster: power is added to bolts, beams, balls and healing (items stay as they are)
    tutNote("cast");
    if (!S.aim) sfx(S.elem || (holy ? "light" : "arcane"));   // aimed ones sound as they fly
    FX[S.fx]({ K: S, tx, ty, power: player.lvl });
    if (S.also) FX[S.also]({ K: S, tx, ty, power: player.lvl });
    if (!player.cast.includes(S.id)){ player.cast.push(S.id); gainExp(spellLevel(S, cls()) * 2); }   // the first casting teaches you something
    return true;
  };
  if (S.aim) aim((holy ? "Pray " : "Cast ") + S.name + ".", go, quick);
  else act(() => go());
  return false;
}
// Studying: an arcane caster chooses the spell (S, or from a list); a holy one is granted a prayer, as in Moria.
function study(S){
  const C = cls();
  msgs = [];
  if (!C.realm){ say("You cannot learn magic."); return; }
  const can = learnable(player, books());
  if (!can.length){ say("You have nothing new to " + (C.realm === "holy" ? "pray for" : "learn") + " right now."); return; }
  const learn = S => { player.spells.push(S.id); if (!player.ready) player.ready = S.id; say((C.realm === "holy" ? "You have been granted the prayer of " : "You have learned the spell of ") + S.name + ": " + S.desc + "."); };
  if (C.realm === "holy") return learn(rng.pick(can));
  if (S && can.includes(S)) return learn(S);
  studyDialog(can);
}

/* ---------- a turn: the player acts, then everyone faster or as fast acts until it is the player's turn again ---------- */
function act(fn){
  if (state !== "play") return false;
  msgs = []; moreAt = null; refreshUI();
  const r = fn();
  if (!r) return false;
  if (r === "level") return true;
  const go = () => { if (pendingLevel === null || state !== "play") return false; const d = Math.max(0, pendingLevel); pendingLevel = null; newLevel(d); return true; };
  if (go()) return true;
  endTurn();
  while ((player.t.asleep > 0 || player.t.paralyzed > 0) && state === "play") endTurn();   // asleep or paralysed: the monsters keep moving
  go();   // Word of Recall takes effect at the end of a turn
  if (opt("more") && msgs.length > LOG_LINES){ moreAt = 0; walk = null; disturbed = true; }   // and stop running, resting or digging
  return true;
}
// "-more-" (an option): when a turn says more than the log shows, it shows them a page at a time, and any key, tap or
// click turns the page; nothing else happens until the last page.
const LOG_LINES = 6;
let moreAt = null;
function nextMore(){ moreAt += LOG_LINES - 1; if (msgs.length - moreAt <= LOG_LINES) moreAt = null; refreshUI(); }
function endTurn(){
  player.energy -= 100; player.turns++;
  everyTurn();
  for (let guard = 0; guard < 500 && state === "play"; guard++){
    const a = nextActor(mons);
    if (a === player) break;
    monsterTurn(a); a.energy -= 100;
  }
  if (state !== "play") return;
  if (rng.int(300) === 0) spawnMonster(true);   // the dungeon is never quite empty
  if (player.turns % 200 === 0) saveGame();
  updateSight();
  for (const m of mons) if (m.K){ const v = seesMon(m); if (v && !m.seen){ if (!m.K.town) disturbed = true; lore(m.K).seen++; if (depth) sfx(cryOf(m.K)); if (m.K.unique) unlockLore("u-" + m.K.id); } m.seen = v; }
}
let disturbed = false, pendingLevel = null;
function everyTurn(){
  // food and light burn away, and wounds and mana slowly come back
  if (!player.bonus.slowDigest || player.turns % 2) player.food--;
  if (player.food === 2000) say("You are getting hungry.");
  if (player.food === 1000) say("You are getting weak from hunger.");
  if (player.food === 500) say("You feel faint from hunger.");
  if (player.food === 0) say("You are starving!");
  if (player.food < 500 && !(player.t.paralyzed > 0) && rng.int(15) === 0){ player.t.paralyzed = 1 + rng.int(4); say("You faint from the lack of food."); disturbed = true; }
  if (player.food < 0 && player.food % 10 === 0) hurt(1, "starvation");
  if (player.flame && lightRadius() === 0){ player.flame = null; say("The flame you carried has gone out with your light, and will not come again."); }
  if (player.turns % DRAIN_EVERY === 0 && player.rings){   // Morrowgloom's hunger: slow, but it never stops
    const before = townShade(player.rings); drainRings(player.rings); ringChanged();
    if (state === "play" && townShade(player.rings) > before) say(depth ? "You feel the dark lean a little closer, far above as well as here." : "The lamps of Lanternhollow gutter, and some go out, and stay out.");
  }
  if (depth > 0) search(skillOf(player, "notice") / 4);   // now and then you notice something without looking
  if (player.t.poison > 0) hurt(1, "poison");
  if (player.t.cut > 0 && state === "play") hurt(player.t.cut > 20 ? 2 : 1, "bleeding");
  if (player.recall > 0 && --player.recall === 0){
    pendingLevel = depth > 0 ? 0 : Math.max(1, player.maxDepth);
    say(depth > 0 ? "You feel yourself yanked upwards!" : "You feel yourself yanked downwards!");
  }
  if (depth === 0 && player.turns % 25 === 0){   // the sun moves; night falls; morning comes
    lightTown();
    if (isDay() !== wasDay){ wasDay = isDay(); say(wasDay ? "The sun comes up grey over Lanternhollow's roofs." : "Night falls, and the lamplighters go round."); }
  }
  for (const k of Object.keys(TIMERS)) if (player.t[k] > 0 && --player.t[k] === 0){ say(TIMERS[k][1]); recalc(); }
  for (const it of player.inv) if (it.timeout > 0) it.timeout--;   // rods recharge
  if (player.bonus.teleportCurse && rng.int(80) === 0 && teleportPlayer(40)){ say("You feel yourself yanked sideways!");
    for (const s of ["ring1", "ring2"]) if (player.eq[s] && ITEM[player.eq[s].k].teleportCurse) learn(player.eq[s], true); }
  if (player.turns % 100 === 0) for (const it of [...player.inv, ...SLOTS.map(s => player.eq[s]).filter(Boolean)]) sense(it, skillOf(player, "notice") / 3);
  const lt = player.eq.light;
  if (lt && lt.fuel > 0){
    lt.fuel--;
    if (lt.fuel === 500) say("Your light is growing faint.");
    if (lt.fuel === 0) say("Your light has gone out!");
  }
  const k = resting ? 2 : 1;
  if (player.food > 1000 && player.hp < player.mhp){
    player.regen += (0.03 + player.mhp * 0.004) * k * (race().regen || 1) * (player.bonus.regen ? 2 : 1);
    while (player.regen >= 1 && player.hp < player.mhp){ player.hp++; player.regen--; }
  }
  if (player.mana < player.mmana){
    player.mregen += (0.02 + player.mmana * 0.008) * k;
    while (player.mregen >= 1 && player.mana < player.mmana){ player.mana++; player.mregen--; }
  }
}
const STRIKE = 0.07;   // when a lunge (render.js) connects, for the hit to show then
function hurt(n, by, delay = 0){
  player.hp -= n; disturbed = true;
  const share = n / Math.max(1, player.mhp), { x, y } = player, show = () => { fxHit(player); fxFloat(x, y, "-" + n, [1, 0.35, 0.3], share >= 0.2); fxImpact(share >= 0.25 ? 0.12 : 0.05, share >= 0.2 ? 3 : 0); };
  if (delay) later.push({ t: delay, fn: show }); else show();
  if (player.hp <= 0){ killer = by; die(); }
}
// Death. A delver with enough gold may have their soul called back to the Eternal Lamp (restoreSoul), and their save
// stays until they choose; it is marked "soul waiting" (slotKey + ".dying", holding the killer), so loading it brings
// the same choice back instead of undoing the death. Without the gold, or on letting go, they are buried and the save
// goes (bury).
const dyingKey = n => slotKey(n) + ".dying";
function die(){
  aiming = null; sfx("death"); audio.music(null);
  const price = soulPrice(player.lvl, player.revivals || 0);
  say("You die.");
  if (slot && player.gold >= price){ store.set(dyingKey(slot), killer); state = "dying"; stateT = 0; refreshUI(); soulDialog(price); return; }
  if (slot) say("The Lamp would have called your soul back for " + price + " gold.");
  bury();
}
function restoreSoul(price){
  const p = player;
  p.gold -= price; p.revivals = (p.revivals || 0) + 1; store.del(dyingKey(slot));
  p.hp = p.mhp; p.mana = p.mmana; p.t = {}; p.food = Math.max(p.food, 3000); p.recall = 0; killer = "";
  state = "play"; stateT = 0; recalc(); newLevel(0, false, true);
  const door = L.shops[3].door;   // you wake at the temple, beside the Eternal Lamp
  for (const d of [MW, -MW, 1, -1, MW + 1, MW - 1]){ const i = door + d; if (L.tiles[i] === T.GROUND && !monAt(i % MW, Math.floor(i / MW))){ p.x = i % MW; p.y = Math.floor(i / MW); break; } }
  updateSight(); snapView(); msgs = []; sfx("light");
  say("You wake on the cold stone of the temple floor, beside the Eternal Lamp.");
  say("Sister Ilvane: \"Not yet, delver. The Lamp held on to you, and it cost you " + price + " gold. It costs more every time, and so do I.\"");
  saveGame();
}
function bury(){
  state = "dead"; stateT = 0; refreshUI();
  if (lastFoe && killer === aName(lastFoe)) lore(lastFoe).deaths++;
  saveLore();
  if (slot){ store.del(slotKey(slot)); store.del(dyingKey(slot)); }
  slot = 0;   // the save goes, and the character dump goes to the hall of fame
  const p = player, entry = { score: Math.floor(p.exp) + 100 * p.maxDepth + (p.won ? 10000 : 0) + (p.cage ? 20000 : 0) + (p.ending === "rich" ? Math.floor(p.gold / 10) : 0), ending: p.ending || "", name: p.name, race: race().name, cls: cls().name, lvl: p.lvl, depth: feet(p.maxDepth), killer: killer + (p.won ? " (a winner)" : ""), days: clockOf(p.turns).day, dump: characterDump() };
  tomb = { ...entry, best: scores.add(entry).rank === 0, at: depthName(depth) };
}
/* ---------- monsters fighting each other ---------- */
// A confused monster strikes whatever it stumbles into, a breath burns every monster in its cone, and a monster hurt
// by another turns on it for a while (grudges) when it is close. Uniques and Morrowgloom are never brought below 1
// hit point by their own kind, and what a monster kills gives you no experience.
const grudges = new WeakMap();   // monster => { foe, left }; not saved: a grudge is forgotten when the game is reloaded
function monsterStrike(m, o){
  const name = seesMon(m) ? cap(theName(m)) : "Something", them = seesMon(o) ? theName(o) : "something";
  fxLunge(m, o);
  for (const [dice, verb] of m.K.blows){
    if (!mons.includes(o) || !mons.includes(m)) return;
    if (rng.int(100) >= blowChance(m.K.depth, o.K.ac)){ if (seesMon(m)) say(name + " misses " + them + "."); continue; }
    monHurtsMon(m, o, rng.dice(dice), name + " " + verb + " " + them + ".");
  }
}
function monHurtsMon(m, o, dmg, msg){
  if (o.K.unique || o.K.boss) dmg = Math.min(dmg, o.hp - 1);
  if (dmg <= 0) return;
  o.hp -= dmg; o.sleep = 0; grudges.set(o, { foe: m, left: 20 });
  const seen = seesMon(o);
  if (seen){ fxHit(o); fxFloat(o.x, o.y, String(dmg), [0.8, 0.8, 0.85]); }
  if (o.hp > 0){ if (seen || seesMon(m)) say(msg); return; }
  if (seen || seesMon(m)) say(msg + " " + cap(seen ? theName(o) : "something") + " dies.");
  mons.splice(mons.indexOf(o), 1); if (target === o) target = null;
  remains(o);
}
const foeOf = m => { const g = grudges.get(m); if (!g || !mons.includes(g.foe) || --g.left < 0 || dist(m.x, m.y, g.foe.x, g.foe.y) > 8){ grudges.delete(m); return null; } return g.foe; };
function monsterTurn(m){
  const K = m.K, d = dist(m.x, m.y, player.x, player.y);
  if (K.regen && m.hp < m.mhp && player.turns % 3 === 0) m.hp = Math.min(m.mhp, m.hp + Math.max(1, Math.round(m.mhp / 60)));
  if (m.sleep > 0){   // noise nearby wakes it; a stealthy character makes less of it
    const st = skillOf(player, "stealth");
    if (d < 16 - st) m.sleep -= rng.range(0, Math.max(1, 6 - st));
    return;
  }
  if (darkLover(K) && depth > 0 && rng.int(8) === 0) for (const k of [1, 2, 3, 4, 6, 7, 8, 9]){   // it puts out a burning shrine beside it
    const [dx, dy] = DIRS[k], j = idx(m.x + dx, m.y + dy);
    if (L.tiles[j] === T.SHRINE_LIT){ snuffShrine(j, seesMon(m) ? cap(theName(m)) + " snuffs out the shrine lamp!" : inFov[j] === turnNo ? "A shrine lamp goes out." : null); return; }
  }
  m.speed = K.speed - (m.slow > 0 ? 10 : 0) + (m.haste > 0 ? 10 : 0);
  if (m.slow > 0) m.slow--;
  if (m.haste > 0) m.haste--;
  if (K.breed && depth > 0 && rng.chance(K.breed * 0.3)) breed(m);
  const seesYou = inFov[idx(m.x, m.y)] === turnNo && d < 20;   // sight is symmetric: if you could see it, it can see you
  if (K.spells && seesYou && !m.conf && rng.int(K.spells.freq) === 0 && monsterCast(m)) return;
  const foe = foeOf(m);
  if (foe && dist(m.x, m.y, foe.x, foe.y) <= 1 && !m.afraid) return monsterStrike(m, foe);
  if (K.still){ if (d <= 1) monsterAttack(m); return; }
  if (m.conf > 0){ m.conf--; const [dx, dy] = DIRS[rng.pick([1, 2, 3, 4, 6, 7, 8, 9])]; return step(m, m.x + dx, m.y + dy); }
  if (d <= 1 && !m.afraid) return monsterAttack(m);
  let tx = foe ? foe.x : player.x, ty = foe ? foe.y : player.y, away = false;
  if (m.afraid){ m.afraid--; away = true; }
  if (!foe && ((K.erratic && rng.chance(K.erratic)) || (!seesYou && d > 6))){   // wander
    const [dx, dy] = DIRS[rng.pick([1, 2, 3, 4, 6, 7, 8, 9])]; tx = m.x + dx; ty = m.y + dy;
    return step(m, tx, ty);
  }
  // step to the neighbour that gets closest to (or furthest from) the player
  let best = null, bestD = away ? -1 : 1e9;
  for (const k of [1, 2, 3, 4, 6, 7, 8, 9]){
    const [dx, dy] = DIRS[k], x = m.x + dx, y = m.y + dy, t = L.tiles[idx(x, y)];
    if (!(passable(t) || t === T.DOOR || (rocky(t) && (K.passWall || K.killWall))) || (monAt(x, y) && !(x === player.x && y === player.y))) continue;
    const nd = Math.hypot(x - tx, y - ty);
    if (away ? nd > bestD : nd < bestD){ bestD = nd; best = [x, y]; }
  }
  if (best) step(m, best[0], best[1]);
}
function step(m, x, y){
  const i = idx(x, y), t = L.tiles[i], K = m.K;
  if (x === player.x && y === player.y) return m.afraid ? null : monsterAttack(m);
  if (t === T.DOOR){   // a locked or stuck door holds it up for a while
    if (L.lock[i] && rng.int(4 + 4 * spikesIn(i))){ return; }   // each spike holds it up longer
    L.lock[i] = 0; L.tiles[i] = T.OPEN; if (visible(i)){ say("A door opens."); sfx("door"); } return;
  }
  const o = monAt(x, y);
  if (o){ if (m.conf > 0 && o !== m) monsterStrike(m, o); return; }   // a confused monster lashes out at whatever it bumps
  if (rocky(t) && K.killWall && depth > 0){   // it tunnels: the rock breaks into rubble behind it
    L.tiles[i] = T.FLOOR;
    if (inFov[i] === turnNo){ burst(x, y, RUBBLE_RGB, 6); if (seesMon(m)) say(cap(monName(looksLike(m))) + " tunnels through the rock."); else say("You hear grinding rock."); }
  } else if (!passable(t) && !(rocky(t) && K.passWall)) return;
  m.x = x; m.y = y;
  if (hiddenMimic(m)) m.revealed = true;
}
// Breeders fill a level if you let them; a cap keeps it to a swarm, not a flood.
function breed(m){
  if (mons.filter(o => o.K && o.K.breed).length >= 40) return;
  const [dx, dy] = DIRS[rng.pick([1, 2, 3, 4, 6, 7, 8, 9])], x = m.x + dx, y = m.y + dy;
  if (!passable(L.tiles[idx(x, y)]) || monAt(x, y)) return;
  newMon(m.K, x, y, 0);
  if (visible(idx(x, y))) say(cap(monName(m.K)) + " multiplies.");
}
const saves = () => rng.int(100) < skillOf(player, "save");
// The element damage a monster deals, after your resistances; some elements do more than hurt.
function elemHurt(m, dmg, elem, by){
  if (elem && player.bonus.res.has(elem)){ dmg = Math.ceil(dmg / 3); say("You resist the " + { fire: "heat", cold: "cold", elec: "shock", acid: "acid", poison: "poison", dark: "darkness", light: "light" }[elem] + "."); }
  if (dmg > 0) hurt(dmg, by);
  if (state !== "play") return;
  if (elem === "poison" && !player.bonus.res.has("poison")) setTimer("poison", 4 + rng.int(4 + Math.floor(m.K.depth / 3)));
  if ((elem === "dark" || elem === "light") && !player.bonus.res.has(elem) && !saves()) setTimer("blind", 3 + rng.int(4));
}
const ELEMS = new Set(["fire", "cold", "elec", "acid", "poison", "dark", "light"]);
function monsterAttack(m){
  const K = m.K, name = seesMon(m) ? cap(monName(looksLike(m))) : "It", L_ = lore(K), by = aName(K);
  if (hiddenMimic(m)){ m.revealed = true; say("The " + { gold: "pile of gold", potion: "potion", scroll: "scroll" }[K.mimic] + " was " + aName(K) + "!"); }
  fxLunge(m, player); if (!liveTarget() && seesMon(m)) target = m;
  lastFoe = K;
  K.blows.forEach(([dice, verb, effect], bi) => {
    if (state !== "play" || !mons.includes(m)) return;
    if (seesMon(m)) L_.blows[bi] = (L_.blows[bi] || 0) + 1;
    if (player.t.protEvil && K.evil && rng.int(100) < 50 + player.lvl - K.depth){ say(name + " is repelled."); return; }
    if (rng.int(100) >= blowChance(K.depth, armour())){ say(name + " misses you."); return; }
    if (effect === "steal") return stealGold(m, name, verb);
    if (effect === "stealItem") return stealItem(m, name, verb);
    let dmg = rng.dice(dice);
    say(name + " " + verb + (dmg || effect ? " you." : ".")); if (dmg) sfx("hurt");
    if (ELEMS.has(effect)) return elemHurt(m, dmg, effect, by);
    if (dmg) hurt(dmg, by, STRIKE);
    if (state === "play" && dmg) blowCrit(verb, dmg);
    if (state === "play" && effect) blowEffect(m, effect, name);
  });
}
// A blow that is big next to your health can leave a bleeding wound or leave you reeling, by how it lands.
function blowCrit(verb, dmg){
  if (dmg < 3 || rng.int(100) >= Math.min(40, dmg * 100 / player.mhp)) return;
  if (/claw|cut|slash|gore|pierce|bite|rake|stab|lash|sting/.test(verb)) addTimer("cut", Math.ceil(dmg / 2));
  else if (/hit|crush|slam|bash|butt|punch|kick|slap|pound|smash|batter|club/.test(verb)){ addTimer("stun", 2 + (dmg >> 1)); knockOut(); }
}
function knockOut(){ if (player.t.stun > 40 && !(player.t.paralyzed > 0)){ player.t.paralyzed = 2 + rng.int(3); say("You are knocked senseless!"); } }
function blowEffect(m, effect, name){
  const K = m.K, p = player;
  if (effect === "confuse"){ if (!saves()) setTimer("confused", 3 + rng.int(4)); }
  else if (effect === "blind"){ if (!saves()) setTimer("blind", 4 + rng.int(6)); }
  else if (effect === "terrify"){ if (saves() || p.t.hero || p.t.berserk) say("You stand your ground!"); else setTimer("afraid", 6 + rng.int(8)); }
  else if (effect === "paralyze"){ if (p.bonus.freeAct) say("You are unaffected!"); else if (saves()) say("You resist the effects!"); else setTimer("paralyzed", 2 + rng.int(3)); }
  else if (effect === "drainExp"){ if (p.exp > 0 && !saves()){ say("You feel your life draining away!"); loseExp(Math.max(5, Math.round(K.depth * 4 + p.exp * 0.02))); } }
  else if (effect.startsWith("drain:")){ const k = effect.slice(6); if (!saves() && p.base[k] > 3){ p.base[k]--; recalc();
    say("You feel " + { str: "weaker", int: "duller", wis: "more foolish", dex: "clumsier", con: "sickly", cha: "uglier" }[k] + "."); } }
  else if (effect === "drainCharges"){ const wands = p.inv.filter(it => (ITEM[it.k].cat === "wand" || ITEM[it.k].cat === "staff") && it.charges > 0);
    if (wands.length){ const it = rng.pick(wands); m.hp = Math.min(m.mhp, m.hp + it.charges * Math.max(1, K.depth >> 1)); it.charges = 0; say("Energy drains from your pack!"); } }
  else if (effect === "eatFood"){ const f = p.inv.find(it => ITEM[it.k].cat === "food"); if (f){ takeOne(f); say("It eats some of your food!"); } }
  else if (effect === "eatLight"){ const lt = p.eq.light; if (lt && lt.fuel > 0){ lt.fuel = Math.max(0, lt.fuel - (200 + K.depth * 15)); say(lt.fuel ? "Your light dims!" : "Your light goes out!"); } }
}
function stealGold(m, name, verb){   // a thief takes some gold, then slips away
  if (!player.gold){ say(name + " fumbles at your empty purse."); return; }
  if (rng.int(100) < 15 + statMod(player.stats.dex) * 4 + player.lvl){ say("You quickly protect your purse!"); return; }
  const n = Math.max(1, Math.floor(player.gold * (0.1 + rng.next() * 0.15)));
  player.gold -= n; say(name + " " + verb + " you. Your purse feels " + n + " gold lighter!");
  if (depth === 0){ if (seesMon(m)) say(cap(monName(m.K)) + " vanishes into the crowd."); mons.splice(mons.indexOf(m), 1); return; }
  m.gold = (m.gold || 0) + n; if (sendAway(m) && seesMon(m)) say(name + " vanishes!");
}
function stealItem(m, name, verb){
  const can = player.inv.filter(it => !ITEM[it.k].cat.startsWith("book") || rng.chance(0.3));
  if (!can.length || rng.int(100) < 15 + statMod(player.stats.dex) * 4 + player.lvl){ say(name + " " + verb + " you, but you grab hold of your pack."); return; }
  const it = rng.pick(can), one = { ...it, n: ITEM[it.k].cat === "ammo" ? it.n : 1 };
  if (one.n >= it.n) player.inv.splice(player.inv.indexOf(it), 1); else it.n -= one.n;
  (m.carry = m.carry || []).push(one); recalc();
  say(name + " " + verb + " you. Your " + nameOf(one) + (one.n > 1 ? " were" : " was") + " stolen!");
  if (sendAway(m)) say(name + " vanishes!");
}
// Losing experience can cost levels, and the hit points and mana that came with them.
function loseExp(n){
  const p = player; p.exp = Math.max(0, p.exp - n);
  while (p.lvl > 1 && p.exp < expNeeded(p, p.lvl)){
    p.lvl--; p.mhp = Math.max(1, p.mhp - Math.ceil(hitDie(p) / 2) - 1); p.hp = Math.min(p.hp, p.mhp); p.mmana = maxMana(p); p.mana = Math.min(p.mana, p.mmana);
    say("You feel less experienced: you are now level " + p.lvl + ".");
  }
}

/* ---------- monster spells and breath ---------- */
// What it casts is picked from its list; anything aimed travels as a visible bolt, ball or cone of coloured light.
function monsterCast(m){
  const K = m.K, S = rng.pick(K.spells.list), [kind, arg] = S.split(":"), seen = seesMon(m), name = seen ? cap(monName(K)) : "Something", by = aName(K);
  if (seen) learnSpell(K, S);
  const path = () => { const out = []; for (const c of line(m.x, m.y, player.x, player.y, 40)){ if (blocks(c[0], c[1])) break; out.push(c); if (c[0] === player.x && c[1] === player.y) break; } return out; };
  const clear = () => { const pa = path(); return pa.length && pa[pa.length - 1][0] === player.x && pa[pa.length - 1][1] === player.y; };
  const resisted = () => { if (saves()){ say("You resist the effects!"); return true; } return false; };
  lastFoe = K;
  switch (kind){
    case "blink": case "tport": { const ox = m.x, oy = m.y; if (!teleMon(m, kind === "blink" ? 6 : 40)) return false; if (seen) say(name + (kind === "blink" ? " blinks away." : " vanishes.")); burst(ox, oy, ELEM_RGB.arcane, 3); return true; }
    case "teleTo": { if (dist(m.x, m.y, player.x, player.y) <= 1) return false; for (const k of [1, 2, 3, 4, 6, 7, 8, 9]){ const [dx, dy] = DIRS[k], x = m.x + dx, y = m.y + dy;
        if (passable(L.tiles[idx(x, y)]) && !monAt(x, y)){ say(name + " commands you to return."); player.x = x; player.y = y; updateSight(); return true; } } return false; }
    case "heal": if (m.hp >= m.mhp * 0.6) return false; m.hp = Math.min(m.mhp, m.hp + Math.ceil(m.mhp / 3)); if (seen) say(name + " looks healthier."); return true;
    case "haste": if (m.haste > 0) return false; m.haste = 15; if (seen) say(name + " starts moving faster."); return true;
    case "blind": say(name + " casts a spell, burning your eyes!"); if (!resisted()) setTimer("blind", 4 + rng.int(4)); return true;
    case "confuse": say(name + " creates a mesmerising illusion."); if (!resisted()) setTimer("confused", 4 + rng.int(4)); return true;
    case "scare": say(name + " casts a fearful illusion."); if (player.t.hero || player.t.berserk || resisted()) return true; setTimer("afraid", 6 + rng.int(6)); return true;
    case "slow": say(name + " drains your power to move."); if (!resisted()) setTimer("slow", 4 + rng.int(4)); return true;
    case "paralyze": say(name + " gazes deep into your eyes!"); if (player.bonus.freeAct) say("You are unaffected!"); else if (!resisted()) setTimer("paralyzed", 2 + rng.int(3)); return true;
    case "darkness": { say(name + " gestures, and the light fails."); for (const i of roomCells()){ L.lit[i] = 0; roomLight[3 * i] = roomLight[3 * i + 1] = roomLight[3 * i + 2] = 0; }
      flashes.push({ x: player.x, y: player.y, t: 0.3, t0: 0.3, rgb: [0.05, 0.03, 0.1] }); return true; }
    case "drainMana": { if (!player.mana) return false; const n = Math.min(player.mana, 2 + (K.depth >> 2)); player.mana -= n; m.hp = Math.min(m.mhp, m.hp + n * 4); say(name + " draws psychic energy from you."); return true; }
    case "summon": { if (mons.length > 90) return false;   // enough is enough
      const pool = (arg === "kin" ? FAMILIES[K.kin] || [] : arg === "undead" ? MONSTERS.filter(o => o.undead) : MONSTERS.filter(o => !o.town)).filter(o => !o.unique && o.depth <= K.depth + 3 && o.depth >= Math.min(K.depth - 15, 1));
      const n = summonNear(pool.length ? pool : [K], 1 + rng.int(2));
      if (n) say(name + (arg === "undead" ? " calls up the dead!" : " calls for help!")); return n > 0; }
    case "arrow": case "bolt": case "ball": { if (!clear()) return false;
      const elem = kind === "arrow" ? null : arg, pa = path(), dmg = kind === "arrow" ? Math.ceil(rng.dice(boltDice(K.depth)) * 0.6) : kind === "ball" ? Math.ceil(rng.dice(boltDice(K.depth)) * 1.4) : rng.dice(boltDice(K.depth));
      const delay = elem ? missile(pa, elem, 35) : (shots.push({ path: pa, t: 0, speed: 45, item: { k: "arrow", n: 1 } }), pa.length / 45);
      say(kind === "arrow" ? name + " fires a missile." : name + " casts " + (kind === "ball" ? "a ball of " : "a bolt of ") + { fire: "fire", cold: "frost", elec: "lightning", acid: "acid", poison: "poison", dark: "darkness", light: "light", arcane: "force" }[elem] + ".");
      if (kind === "ball") later.push({ t: delay, fn: () => { flashes.push({ x: player.x, y: player.y, t: 0.5, t0: 0.5, rgb: ELEM_RGB[elem].map(v => v * 1.6) }); fxSpell(player.x, player.y, elem, true); shove(player.x, player.y, 4); fxImpact(0.06, 3); } });
      elemHurt(m, dmg, elem === "arcane" ? null : elem, by); return true; }
    case "breath": { if (!clear()) return false;
      // a cone of coloured light: five rays fanning out toward you, then the blast where you stand
      const caught = new Set(), ang = Math.atan2(player.y - m.y, player.x - m.x), R = Math.max(4, dist(m.x, m.y, player.x, player.y) + 1);
      for (const da of [-0.35, -0.17, 0, 0.17, 0.35]){ const tx = Math.round(m.x + Math.cos(ang + da) * R), ty = Math.round(m.y + Math.sin(ang + da) * R), ray = [];
        for (const c of line(m.x, m.y, tx, ty, R)){ if (blocks(c[0], c[1])) break; ray.push(c); } if (ray.length) missile(ray, arg, 30);
        for (const [x, y] of ray){ const o = monAt(x, y); if (o && o !== m && o !== player) caught.add(o); } }
      say(name + " breathes " + { fire: "fire", cold: "frost", elec: "lightning", acid: "acid", poison: "gas", dark: "darkness" }[arg] + ".");
      for (const o of caught){ const res = (o.K.res || []).includes(arg); monHurtsMon(m, o, Math.ceil(breathDmg(m.hp, K.depth) / (res ? 6 : 2)), cap(seesMon(o) ? theName(o) : "something") + " is caught in the blast" + (res ? ", and resists." : ".")); }
      elemHurt(m, breathDmg(m.hp, K.depth), arg, by); return true; }
  }
  return false;
}
function teleMon(m, r){
  for (let tries = 0; tries < 100; tries++){
    const x = m.x + rng.range(-r, r), y = m.y + rng.range(-r, r);
    if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || !passable(L.tiles[idx(x, y)]) || monAt(x, y)) continue;
    m.x = x; m.y = y; return true;
  }
  return false;
}

/* ---------- monster recall: what you have learned about each kind, kept across characters ---------- */
const LORE = store.getJSON("lore", {});
let lastFoe = null;
const lore = K => LORE[K.id] || (LORE[K.id] = { seen: 0, kills: 0, deaths: 0, blows: [], spells: [], res: [] });
const learnSpell = (K, S) => { const l = lore(K); if (!l.spells.includes(S)) l.spells.push(S); };
const learnRes = (K, e) => { const l = lore(K); if (!l.res.includes(e)) l.res.push(e); };
const saveLore = () => store.setJSON("lore", LORE);

/* ---------- longer actions: running and resting stop when something happens ---------- */
let resting = false;
function run(dx, dy){
  if (state !== "play") return;
  disturbed = false;
  const open = (x, y) => passable(L.tiles[idx(x, y)]) && !monAt(x, y) && !(L.trap[idx(x, y)] && L.trapSeen[idx(x, y)]);
  for (let n = 0; n < 200 && state === "play" && !disturbed; n++){
    if (mons.some(m => m.K && seesMon(m) && !m.K.still)) break;
    if (!open(player.x + dx, player.y + dy)){
      // in a corridor, follow a single bend
      if (dx && dy) break;
      const turns = (dx ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]]).filter(([a, b]) => open(player.x + a, player.y + b));
      if (turns.length !== 1) break;
      [dx, dy] = turns[0];
    }
    if (!act(() => tryMove(dx, dy))) break;
    const t = L.tiles[idx(player.x, player.y)];
    if (t === T.DOWN || t === T.UP || itemsAt(player.x, player.y).length) break;
    let doors = 0; for (const k of [1, 2, 3, 4, 6, 7, 8, 9]){ const [a, b] = DIRS[k], u = L.tiles[idx(player.x + a, player.y + b)]; if (u === T.DOOR || u === T.OPEN) doors++; }
    if (doors) break;
  }
}
function rest(){
  if (state !== "play") return;
  msgs = [];
  if (depth > 0){ say("You cannot rest down here: the dark will not let you sleep. Climb back to Lanternhollow to rest."); return; }   // resting is for the town only
  if (player.hp >= player.mhp && player.mana >= player.mmana){ say("You are already fully rested."); return; }
  disturbed = false; resting = true;
  for (let n = 0; n < 1000 && state === "play" && !disturbed && (player.hp < player.mhp || player.mana < player.mmana); n++){
    if (mons.some(m => m.K && !m.K.town && seesMon(m))){ say("You cannot rest with monsters nearby."); break; }
    act(waitAndSearch);
  }
  resting = false;
}
/* ---------- the four smart keys (A S D W) and their helpers ---------- */
function attackKey(){   // A: swing at the target if it is next to you; otherwise shoot or throw at it
  let m = liveTarget(); if (!m) m = target = nearestTarget();
  if (!m){ msgs = []; say("There is nothing in sight to attack."); return; }
  if (dist(m.x, m.y, player.x, player.y) <= 1) return act(() => attack(m));
  const bow = player.eq.bow, ammo = bow && player.inv.find(it => ITEM[it.k].cat === "ammo" && ITEM[it.k].ammo === ITEM[bow.k].ammo);
  if (ammo) return fireAmmo(ammo, true);
  const dart = player.inv.find(it => ITEM[it.k].cat === "dart");
  if (dart) return throwItem(dart, true);
  msgs = []; say(cap(theName(m)) + " is out of reach. Walk closer, or carry a launcher and ammunition, or darts.");
}
const knownSpells = () => SPELLS.filter(S => (player.spells || []).includes(S.id));
function readySpell(){ const k = knownSpells(); if (!k.length) return null; if (!k.some(S => S.id === player.ready)) player.ready = k[0].id; return SPELL[player.ready]; }
function spellKey(){   // S: cast the readied spell
  const S = readySpell();
  if (!S){ msgs = []; say(cls().realm ? "You have not learned any " + realmWord() + "s yet. Open the Book (B) to study." : "You know no spells or prayers."); return; }
  castSpell(S, true);
}
function nextSpell(d){ tutNote("readied"); const k = knownSpells(); if (!k.length) return spellKey(); const S = readySpell(), n = k[(k.indexOf(S) + d + k.length) % k.length]; player.ready = n.id; msgs = []; say("Ready: " + n.name + " (" + n.mana + " mana)."); }
// D: the healing potion that best fits your wounds, so a scratch does not use up the strongest one
function bestPotion(){
  const miss = player.mhp - player.hp, list = player.inv.filter(it => { const K = ITEM[it.k]; return K.cat === "potion" && kindKnown(K, player.know) && (K.effect === "heal" || K.effect === "healFull"); })
    .map(it => ({ it, v: ITEM[it.k].effect === "healFull" ? 1e4 : avgDice(ITEM[it.k].dice) })).sort((a, b) => a.v - b.v);
  return list.length ? (list.find(o => o.v >= miss * 0.7) || list[list.length - 1]).it : null;
}
function drinkKey(){
  msgs = [];
  if (player.hp >= player.mhp){ say("You are not hurt."); return; }
  const it = bestPotion(); if (it) return act(() => useItem(it, "quaff"));
  const S = knownSpells().filter(S => S.fx === "heal" && player.mana >= S.mana).pop();
  if (S) return castSpell(S, true);
  say("You have no healing potions you know of.");
}
function grabKey(){   // W: whatever there is to do here; nothing to do takes no turn
  const i = idx(player.x, player.y), t = L.tiles[i];
  if (itemsAt(player.x, player.y).length) return act(pickUp);
  if (t === T.DOWN || t === T.UP) return act(() => takeStairs(t === T.DOWN));
  if (t === T.SHOP) return openShop(L.shopAt[i]);
  msgs = []; say("There is nothing here.");
}
function eatKey(){
  const food = player.inv.filter(it => ITEM[it.k].cat === "food").sort((a, b) => ITEM[a.k].cost - ITEM[b.k].cost)[0];
  if (!food){ msgs = []; say("You have nothing to eat."); return; }
  act(() => useItem(food, "eat"));
}
function fuelKey(){   // F: oil for a lantern, or a fresh torch for a burnt-down one
  const lt = player.eq.light; msgs = [];
  if (!lt) { const t = player.inv.filter(it => ITEM[it.k].cat === "light").sort((a, b) => (b.fuel || 0) - (a.fuel || 0))[0]; if (t) return act(() => wear(t)); say("You have no light."); return; }
  if (lt.fuel === undefined){ say("Your light needs no fuel."); return; }
  if (ITEM[lt.k].maxFuel){ const oil = player.inv.find(it => ITEM[it.k].cat === "flask"); if (oil) return act(() => useItem(oil, "fuel")); say("You have no oil for your lantern."); return; }
  const fresh = player.inv.filter(it => it.k === lt.k && it.fuel > lt.fuel).sort((a, b) => b.fuel - a.fuel)[0];
  if (fresh) return act(() => wear(fresh));
  say("You have no fresher " + ITEM[lt.k].name.toLowerCase() + ".");
}
function cycleTarget(d){
  const list = mons.filter(m => m.K && seesMon(m)).sort((a, b) => dist(a.x, a.y, player.x, player.y) - dist(b.x, b.y, player.x, player.y));
  msgs = [];
  if (!list.length){ target = null; say("There are no monsters in sight."); return; }
  const i = list.indexOf(liveTarget());
  target = list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length];
  say("Target: " + looksLike(target).name + (target.sleep > 0 ? " (asleep)" : "") + ".");
}
function useHot(k){   // 1 to 0: a hotbar slot holds a kind of item, or a spell
  const e = player.hot[k]; msgs = [];
  if (!e){ say("Hotbar slot " + ((k + 1) % 10) + " is empty: put things there from the Pack or Book tabs."); return; }
  if (e.spell) return castSpell(SPELL[e.spell], true);
  const it = player.inv.find(o => o.k === e.k);
  if (!it){ say("You have no " + ITEM[e.k].name.toLowerCase() + " left."); return; }
  const how = verbsFor(it)[0][0];
  if (how === "throw") return throwItem(it, true);
  if (how === "fire") return fireAmmo(it, true);
  act(() => useItem(it, how, true));
}
function look(){
  const seen = mons.filter(m => m.K && seesMon(m)), tg = liveTarget();
  msgs = [];
  if (!seen.length) say("You see no monsters.");
  for (const m of tg ? [tg] : seen.slice(0, 4)) say("You see " + aName(looksLike(m)) + (byHeat(m) ? " (by its body heat)" : "") + (m.sleep > 0 ? " (asleep)" : "") + ", " + healthWord(m) + ". " + looksLike(m).desc);
}

/* ---------- a new character: race, class, stats and name ---------- */
let cr = null;
function startCreate(){
  rng = new RNG((Date.now() ^ (Math.random() * 1e9)) >>> 0);
  cr = { step: 0, at: 0, race: 0, cls: 0, mode: "roll", base: rollStats(rng), buy: Object.fromEntries(STATS.map(k => [k, 8])), name: randomName(rng) };
  state = "create"; aiming = null; refreshUI();
}
const crBase = () => cr.mode === "roll" ? cr.base : cr.buy;
const crPreview = () => { const p = { race: RACES[cr.race].id, cls: CLASSES[cr.cls].id, lvl: 1 }; p.stats = finalStats(crBase(), RACE[p.race], CLASS[p.cls]); return p; };
function crRows(){
  const next = () => { cr.step++; cr.at = cr.step === 1 ? cr.cls : 0; };
  if (cr.step === 0) return RACES.map((R, i) => ({ label: R.name, select: () => { cr.race = i; next(); } }));
  if (cr.step === 1) return CLASSES.map((C, i) => ({ label: C.name, select: () => { cr.cls = i; next(); } }));
  if (cr.step === 2){
    if (cr.mode === "roll") return [{ label: "Keep these", select: next }, { label: "Roll again", select: () => { cr.base = rollStats(rng); } }, { label: "Buy with points", select: () => { cr.mode = "buy"; cr.at = 0; } }];
    return [...STATS.map(k => ({ label: STAT_NAMES[k], adjust: d => {
      const v = cr.buy[k] + d; if (v < 8 || v > 16) return;
      const was = cr.buy[k]; cr.buy[k] = v; if (buySpent(cr.buy) > BUY_POINTS) cr.buy[k] = was;
    } })), { label: "Keep these", select: next }, { label: "Roll instead", select: () => { cr.mode = "roll"; cr.at = 0; } }];
  }
  return [{ label: "Begin the adventure", select: begin }, { label: "Another name", select: () => { cr.name = randomName(rng); } }];
}
function crBack(){ if (cr.step === 0) return toTitle(); cr.step--; cr.at = cr.step === 0 ? cr.race : cr.step === 1 ? cr.cls : 0; }
function crKey(d){ const rows = crRows(); if (d === "up") cr.at = (cr.at + rows.length - 1) % rows.length; else if (d === "down") cr.at = (cr.at + 1) % rows.length;
  else if (rows[cr.at].adjust) rows[cr.at].adjust(d === "left" ? -1 : 1); }
function crChoose(){ const r = crRows()[cr.at]; if (r.select) r.select(); else if (r.adjust) r.adjust(1); }
function begin(){
  const p = crPreview(), C = CLASS[p.cls];
  const weapon = { sellsword: "shortsword", arcanist: "dagger", lampwarden: "mace", delver: "dagger", wayfinder: "shortsword", oathknight: "mace" }[p.cls];
  player = { ...p, base: { ...p.stats }, name: cr.name, x: 0, y: 0, exp: 0, energy: 100, speed: 0, food: 5000, gold: rng.range(250, 450), regen: 0, mregen: 0,
    inv: [], eq: Object.fromEntries(SLOTS.map(s => [s, null])), t: {}, know: newKnowledge(rng), maxDepth: 0, kills: 0, turns: 0, recall: 0 };
  Object.assign(player.eq, { weapon: plainItem(weapon), body: plainItem("jerkin"), light: plainItem("torch") });
  for (const [k, n] of [["torch", 2], ["ration", 4], ["heal", 2], ...(C.realm ? [[C.realm === "holy" ? "hbook1" : "abook1", 1]] : []), ...(C.kit || [])]){ carry(plainItem(k, n)); player.know.known[k] = true; }
  player.spells = []; player.cast = [];
  for (const S of learnable(player, books())) player.spells.push(S.id);   // a caster starts knowing their first spells
  if (C.bow) player.eq.bow = plainItem(C.bow);
  recalc();
  player.mhp = player.hp = firstHp(player); player.mmana = player.mana = maxMana(player);
  player.rings = newRings(); player.lastLamp = true; player.flame = null; player.offerings = 0; player.flamesSold = 0; player.home = [];
  player.hot = Array(10).fill(null); player.slain = {}; player.ready = null; player.lore = Object.fromEntries(LORE_START.map(id => [id, 1]));
  log = []; msgs = []; killer = ""; tomb = null; cr = null; again = null;
  state = "play"; stateT = 0;
  shops = newShops(rng, player.know); lastTown = 0; depth = 0; levels = {}; slot = newSlot; store.del(dyingKey(slot));
  newLevel(0, false, true);
  tutBegin();   // a new player's first game teaches itself (tutorial.js)
}
/* ---------- the title scene: the first level's biggest room, dimly lit, behind the title ---------- */
function titleScene(){
  rng = new RNG(4242); player = { x: 0, y: 0, eq: { light: { k: "torch", fuel: 4000 } }, lvl: 1 }; depth = 1; L = generateLevel(rng, 1); mons = []; floor = []; roomLight.fill(0);
  const r = L.rooms.reduce((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? b : a); player.x = r.cx; player.y = r.cy; snapView();
  for (let i = 0; i < MW * MH; i++) if (L.room[i] === r.id){ roomLight[3 * i] = ROOM_RGB[0] * 0.6; roomLight[3 * i + 1] = ROOM_RGB[1] * 0.6; roomLight[3 * i + 2] = ROOM_RGB[2] * 0.6; }
}

/* ---------- saving: three slots, one character each (save.js packs and checks the file) ---------- */
let slot = 0, newSlot = 1, saveFailed = false;   // slot: where this character is saved (1 to 3); 0 while there is none
const slotKey = n => "slot" + n;
function saveGame(){
  if (state !== "play" || !slot) return;
  const ok = store.set(slotKey(slot), encodeSave({ player, depth, L, mem, mons, floor, shops, lastTown, wasDay, turnNo, log, rng: rng.s, target: mons.indexOf(target), levels }));
  if (!ok && !saveFailed) say("Your game could not be saved: the browser's storage is full or blocked. Export it from the menu to keep it.");
  saveFailed = !ok;
}
// What a slot holds, for the slot list: a line about the character, "" when empty, or why it cannot be loaded.
function slotInfo(n){
  const s = store.get(slotKey(n)); if (!s) return "";
  try { const g = decodeSave(s), p = g.player; return p.name + ", level " + p.lvl + " " + RACE[p.race].name + " " + CLASS[p.cls].name + ", " + (store.get(dyingKey(n)) !== null ? "dead: soul waiting" : depthName(g.depth)); }
  catch (e){ return "unreadable: " + e.message; }
}
function loadGame(n){
  let g; try { g = decodeSave(store.get(slotKey(n))); } catch (e){ return noteDialog("Slot " + n, e.message); }
  ({ player, depth, L, mem, mons, floor, shops, lastTown, wasDay, turnNo, log, levels } = g);
  rng = new RNG(g.rng); target = mons[g.target] || null; slot = n; again = null;
  player.lore = player.lore || Object.fromEntries(LORE_START.map(id => [id, 1]));   // saves from before phase 11 have no Lore pages yet
  msgs = []; killer = ""; tomb = null; cr = null; aiming = null; pendingLevel = null; digging = null; parts = []; floats = []; shots = []; flashes = []; later = [];
  seenAt.fill(0); inFov.fill(0); audio.music(depth ? "depths" : "town");
  state = "play"; stateT = 0; recalc(); relight(); updateSight(); snapView();
  const dying = store.get(dyingKey(n));
  if (dying !== null){   // only reachable by leaving the page while the choice was open
    const twist = "Nice try adventurer! 🙂 Your soul is still waiting by the Eternal Lamp.";
    killer = dying; state = "dying"; msgs = []; say(twist); soulDialog(soulPrice(player.lvl, player.revivals || 0), twist); return;
  }
  say("Welcome back, " + player.name + ". You are " + (depth ? "at " : "in ") + depthName(depth) + ".");
}
function download(name, text){
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: name.endsWith(".txt") ? "text/plain" : "application/json" }));
  a.download = name.replace(/[^\w.-]+/g, "_"); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportSave(){ saveGame(); const s = store.get(slotKey(slot)); if (s) download(player.name + "-torchlight.json", s); else noteDialog("Export", "There is no saved game to export."); }
// A save from a file goes into the first empty slot, once it has been checked.
function importSave(){
  const input = document.createElement("input"); input.type = "file"; input.accept = ".json,application/json";
  input.onchange = async () => {
    const text = await input.files[0].text();
    try { decodeSave(text); } catch (e){ return noteDialog("Import", e.message); }
    const n = [1, 2, 3].find(k => !store.get(slotKey(k)));
    if (!n) return noteDialog("Import", "All three slots are taken. Erase a character first.");
    if (!store.set(slotKey(n), text)) return noteDialog("Import", "The browser's storage is full or blocked, so the save could not be kept.");
    slotDialog();
  };
  input.click();
}
// A plain-text record of the character, like Moria's.
function characterDump(){
  const p = player, spells = knownSpells().map(S => S.name);
  return ["Torchlight Dungeons: character dump", "",
    p.name + " the " + race().name + " " + cls().name + " (" + titleOf(p) + ")",
    "Level " + p.lvl + ", " + Math.floor(p.exp) + " experience. Health " + Math.max(0, p.hp) + "/" + p.mhp + (p.mmana ? ", mana " + p.mana + "/" + p.mmana : "") + ". Gold " + p.gold + ".",
    "Now " + (depth ? "at " : "in ") + depthName(depth) + "; deepest " + feet(p.maxDepth) + " ft. " + clockOf(p.turns).text + " (" + p.turns + " turns), " + p.kills + " kills." + (p.won ? " Slew Morrowgloom." : ""),
    ...(killer ? ["Killed by " + killer + "."] : []), "",
    "Stats: " + STATS.map(k => STAT_NAMES[k] + " " + p.stats[k]).join(", "),
    "Skills: " + SKILLS.map(k => SKILL_NAMES[k] + " " + skillOf(p, k)).join(", "), "",
    "Equipment:", ...SLOTS.filter(s => p.eq[s]).map(s => "  " + SLOT_NAMES[s] + ": " + nameOf(p.eq[s])), "",
    "Pack:", ...p.inv.map((it, i) => "  " + String.fromCharCode(97 + i) + ") " + nameOf(it)), "",
    ...(spells.length ? [(cls().realm === "holy" ? "Prayers: " : "Spells: ") + spells.join(", "), ""] : []),
    "Last messages:", ...log.slice(-20).map(s => "  " + s), ""].join("\n");
}

/* ---------- shops: buying, and selling, which tells you what a thing was (the screens are in ui.js) ---------- */
const shopName = it => itemName(it, { ...player.know, known: SHOP_KNOWS.known });
// What a shop asks: the temple asks less the more flames you have given the Eternal Lamp.
const shopPrice = (i, it) => Math.max(1, Math.round(buyPrice(it, SHOPS[i], player.stats.cha) * (i === 3 ? 1 - Math.min(0.3, 0.03 * (player.offerings || 0)) : 1)));
function buy(i, it, off = 0){
  const S = SHOPS[i], price = Math.max(1, Math.round(shopPrice(i, it) * (1 - off)));
  msgs = [];
  if (player.gold < price) return say(S.keeper + ": \"Come back when your purse matches your eye.\"");
  const one = { ...it, n: 1 }, got = carry(one);
  if (!got) return say("You have no room in your pack.");
  player.gold -= price; player.know.known[it.k] = true; tutNote("bought");
  if (--it.n <= 0) shops[i].stock.splice(shops[i].stock.indexOf(it), 1);
  say("You buy " + nameOf(one) + " for " + price + " gold."); recalc();
}
function sell(i, it, more = 0){
  const S = SHOPS[i];
  msgs = [];
  if (!shopBuys(S, it)) return say(S.keeper + ": \"I don't deal in those. Try someone less particular.\"");
  const knew = it.id && kindKnown(ITEM[it.k], player.know);
  it.id = true; delete it.sense; player.know.known[it.k] = true;   // the keeper looks it over and tells you
  if (!knew) say("The keeper looks it over: it is " + nameOf(it, 1) + ".");
  const price = Math.floor(sellPrice(it, S, player.stats.cha) * (1 + more));
  if (price <= 0) return say(S.keeper + ": \"That's worth nothing to me, and less to you.\"");
  const one = { ...it, n: 1 }; takeOne(it); player.gold += price;
  const same = shops[i].stock.find(o => sameItem(o, one)); if (same) same.n++; else shops[i].stock.push(one);
  say("You sell " + nameOf(one) + " for " + price + " gold."); recalc();
}
const VERB_FILTER = { eat: it => ITEM[it.k].cat === "food" || ITEM[it.k].cat === "mushroom", quaff: it => ITEM[it.k].cat === "potion", read: it => ITEM[it.k].cat === "scroll" || ITEM[it.k].cat === "tome",
  fuel: it => ITEM[it.k].cat === "flask", wield: it => !!ITEM[it.k].slot && player.inv.includes(it), drop: it => player.inv.includes(it),
  wand: it => ITEM[it.k].cat === "wand", staff: it => ITEM[it.k].cat === "staff", rod: it => ITEM[it.k].cat === "rod", throw: it => player.inv.includes(it), inspect: () => true };
function useWhich(verb){   // the item lists behind single keys: q drink, r read, a aim and so on
  const how = verb === "wand" || verb === "staff" || verb === "rod" ? "use" : verb;
  chooseItem({ eat: "EAT", quaff: "DRINK", read: "READ", fuel: "FILL LANTERN WITH", wield: "WEAR OR WIELD", drop: "DROP", wand: "AIM", staff: "USE", rod: "ZAP", throw: "THROW", inspect: "INSPECT" }[verb] + " WHICH?",
    VERB_FILTER[verb], it => verb === "throw" ? throwItem(it) : verb === "inspect" ? itemDialog(it) : act(() => useItem(it, how)),
    { wand: "You have no wands.", staff: "You have no staffs.", rod: "You have no rods.", read: "You have no scrolls.", quaff: "You have no potions.", eat: "You have nothing to eat." }[verb]);
}
function verbsFor(it){
  const K = ITEM[it.k], v = [];
  if (K.cat === "food" || K.cat === "mushroom") v.push(["eat", "Eat"]);
  if (K.cat === "potion") v.push(["quaff", "Drink"]);
  if (K.cat === "scroll" || K.cat === "tome") v.push(["read", "Read"]);
  if (K.cat === "flask") v.push(["fuel", "Fill lantern"]);
  if (K.cat === "wand" || K.cat === "staff" || K.cat === "rod") v.push(["use", { wand: "Aim", staff: "Use", rod: "Zap" }[K.cat]]);
  if (K.cat === "ammo" && player.eq.bow && ITEM[player.eq.bow.k].ammo === K.ammo) v.push(["fire", "Fire"]);
  if (K.slot) v.push(["wield", K.slot === "weapon" ? "Wield" : K.slot === "light" ? "Use as light" : "Wear"]);
  v.push(["throw", "Throw"], ["inspect", "Inspect"], ["drop", "Drop"]);
  return v;
}
const EFFECT_TEXT = { heal: "heals wounds", healFull: "heals you completely", mana: "restores mana", fast: "makes you faster for a while", hero: "makes you heroic",
  berserk: "puts you in a fighting rage", resFire: "protects you from heat", resCold: "protects you from cold", infra: "lets you see heat further",
  seeInvis: "lets you see invisible things for a while", cure: "cures poison, confusion and blindness", curePoison: "cures poison", sleep: "puts you to sleep", poison: "poisons you", confuse: "confuses you", blind: "blinds you",
  salt: "makes you sick", gainStat: "raises a stat for good", enlight: "shows you the whole level", exp: "gives experience", clairvoyance: "shows you the level and its objects",
  identify: "identifies an item", removeCurse: "removes curses from your equipment", lightArea: "lights up the area", darkness: "darkens the area and blinds you",
  map: "maps the area around you", detectObj: "shows objects nearby", detectMon: "shows monsters nearby", detection: "shows monsters and objects nearby",
  recall: "takes you to the town, or back down to your deepest level", phase: "teleports you a short way", teleport: "teleports you far away", teleLevel: "takes you up or down a level", deepDescent: "drops you two levels",
  enchHit: "makes your weapon more accurate", enchDam: "makes your weapon hit harder", enchAc: "strengthens a piece of armour", bless: "blesses you", chant: "blesses you for longer",
  satisfy: "fills your stomach", monConf: "makes your next hit confuse", slumber: "puts monsters next to you to sleep", aggravate: "wakes every monster",
  curseArmour: "curses your armour", summonUndead: "calls the undead", summon: "calls monsters", bolt: "fires a bolt", beam: "fires a beam that goes through monsters",
  ball: "fires an exploding ball", sleepMon: "puts a monster to sleep", slowMon: "slows a monster", confMon: "confuses a monster", scareMon: "frightens a monster",
  sleepAll: "puts the monsters you see to sleep", slowAll: "slows the monsters you see", beamLight: "lights a line through the dark", stoneMud: "turns a wall to mud" };
/* ---------- input: the keyboard (the mouse and touch follow it) ---------- */
// Modern keys: the arrows move (two together go diagonally) and the left hand's A S D W do the common things.
// Classic keys: Moria's letters, with the original or the roguelike movement keys.
const ORIGINAL = { Home: 7, PageUp: 9, End: 1, PageDown: 3, 1: 1, 2: 2, 3: 3, 4: 4, 6: 6, 7: 7, 8: 8, 9: 9 };
const ROGUE = { h: 4, j: 2, k: 8, l: 6, y: 7, u: 9, b: 1, n: 3 };
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function dirFor(e){   // the keys that move at once: the numpad, Home/End/PgUp/PgDn, and the classic sets' letters
  const code = /^Numpad([1-9])$/.exec(e.code);
  if (code && code[1] !== "5") return +code[1];
  if (e.key in { Home: 1, PageUp: 1, End: 1, PageDown: 1 }) return ORIGINAL[e.key];
  if (keySet === "roguelike") return ROGUE[e.key.toLowerCase()] || 0;
  if (keySet === "original" && /^[1-9]$/.test(e.key) && e.key !== "5") return +e.key;
  return 0;
}
// Arrows wait ~60 ms for a second arrow, so pressing two together moves diagonally; a held key repeats at once.
const held = new Set(); let chord = null;
addEventListener("keyup", e => held.delete(e.key));
addEventListener("blur", () => held.clear());
function arrow(e){
  held.add(e.key);
  if (e.repeat){ let dx = 0, dy = 0; for (const k of held) if (ARROWS[k]){ dx += ARROWS[k][0]; dy += ARROWS[k][1]; } return goDir(Math.sign(dx), Math.sign(dy), e.shiftKey); }
  if (chord){ chord.keys.add(e.key); return; }
  chord = { keys: new Set([e.key]), shift: e.shiftKey };
  setTimeout(() => { const c = chord; chord = null; let dx = 0, dy = 0; for (const k of c.keys){ dx += ARROWS[k][0]; dy += ARROWS[k][1]; } goDir(Math.sign(dx), Math.sign(dy), c.shift); }, 60);
}
function goDir(dx, dy, shift){
  if ((!dx && !dy) || state !== "play" || dlg) return;
  if (aiming) return aimAt(dx, dy);
  if (shift) return run(dx, dy);
  const x = player.x + dx, y = player.y + dy;
  if (!player.t.confused && workAt(x, y) && !L.trap[idx(x, y)]) return repeatWork(x, y);   // dig or work the lock until done; a trap gets one try per step
  act(() => tryMove(dx, dy));
}
const cancelAim = () => { aiming = null; msgs = []; say("Never mind."); };
addEventListener("pointerdown", () => audio.unlock());
function onKey(e){
  audio.unlock(); walk = null; poke = true;   // browsers allow sound only after the player does something
  if (e.metaKey || (e.ctrlKey && e.key !== "p") || e.altKey) return;
  const k = e.key;
  if (dlg){ e.preventDefault(); return dialogKey(e); }
  if (state === "create") return createKey(e);
  if (state === "title" || state === "dead"){
    if (k === "Escape"){ e.preventDefault(); return menuDialog(); }
    if (k === "Enter" || k === " "){ e.preventDefault(); if (state === "title") slotDialog(); else if (stateT > 1) toTitle(); }
    if (state === "dead" && k.toLowerCase() === "d"){ e.preventDefault(); download(tomb.name + ".txt", tomb.dump); }
    return;
  }
  if (moreAt !== null){ e.preventDefault(); return nextMore(); }
  if (panelFocus && panelKey(e)){ e.preventDefault(); return; }
  if (ARROWS[k]){ e.preventDefault(); return arrow(e); }
  const d = dirFor(e);
  if (d){ e.preventDefault(); return goDir(...DIRS[d], e.shiftKey || (keySet === "roguelike" && /^[HJKLYUBN]$/.test(k))); }
  if (aiming){
    e.preventDefault();
    if (k === "Enter" || k === " " || k === "'" || k === "t" || k === "*" || (keySet === "modern" && (k === "a" || k === "s"))) return aimTarget();
    if (k === "Tab"){ cycleTarget(e.shiftKey ? -1 : 1); return aim(aimText.split(" Arrows")[0], aiming); }
    if (k === "Escape") return cancelAim();
    return;
  }
  if (k === "Escape"){ e.preventDefault(); return panelFocus ? (panelFocus = false, refreshUI()) : menuDialog(); }
  if (k === "Tab"){ e.preventDefault(); return cycleTarget(e.shiftKey ? -1 : 1); }
  if (e.ctrlKey){ e.preventDefault(); return openTab("journal"); }   // Ctrl+P: the messages
  if (k === "Enter" || (k.toLowerCase() === "n" && keySet !== "roguelike")){ e.preventDefault(); return doAgain(); }
  const t0 = player.turns, ev = { key: k, code: e.code, shiftKey: e.shiftKey, repeat: false, preventDefault(){} };
  commandKey(e, k);
  if (player.turns !== t0) again = () => onKey(ev);
}
function commandKey(e, k){
  const done = () => e.preventDefault();
  if (keySet === "modern"){
    const lk = k.toLowerCase(), digit = /^Digit([0-9])$/.exec(e.code);
    if (digit){ done(); return useHot((+digit[1] + 9) % 10); }
    const keys = { a: attackKey, s: spellKey, d: drinkKey, w: grabKey, e: eatKey, r: rest, f: fuelKey, l: look, p: togglePanel, x: closeKey,
      i: () => openTab("pack"), c: () => openTab("char"), b: () => openTab("book"), j: () => openTab("journal"), k: () => openTab("lore"), m: () => openTab("map"), "?": helpDialog };
    if (lk === "q"){ done(); return nextSpell(e.shiftKey ? -1 : 1); }
    if (k === " "){ done(); return act(waitAndSearch); }
    if (lk === "t"){ done(); return tunnelKey(); }
    if (keys[lk]){ done(); return keys[lk](); }
    if (k === ">" || k === "<"){ done(); return act(() => takeStairs(k === ">")); }
    return;
  }
  const ro = keySet === "roguelike";
  if (k === "g" || k === ",") act(pickUp);
  else if (k === ">") act(() => takeStairs(true));
  else if (k === "<") act(() => takeStairs(false));
  else if (k === "i") openTab("pack");
  else if (k === "e" || k === (ro ? "T" : "t")) openTab("char");
  else if (k === "E") useWhich("eat");
  else if (k === "q") useWhich("quaff");
  else if (k === "r") useWhich("read");
  else if (k === "w") useWhich("wield");
  else if (k === "F") useWhich("fuel");
  else if (k === "d") useWhich("drop");
  else if (k === "v") useWhich("throw");
  else if (k === "a") useWhich("wand");
  else if (k === (ro ? "Z" : "u")) useWhich("staff");
  else if (k === "z") useWhich("rod");
  else if (k === "f") fire();
  else if (k === "I") useWhich("inspect");
  else if (k === "m" || k === "p") castDialog();
  else if (k === "S") study();
  else if (k === "R") rest();
  else if (k === "." || k === "s" || (!ro && (k === "5" || e.code === "Numpad5"))) act(waitAndSearch);
  else if (k === (ro ? "#" : "T")) tunnelKey();
  else if (k === (ro ? "x" : "l")) look();
  else if (k === "C") openTab("char");
  else if (k === "c" || (!ro && k === "j")) closeKey();
  else if (k === "?") helpDialog();
  else return;
  e.preventDefault();
}
function createKey(e){
  const k = e.key;
  if (k === "Escape"){ e.preventDefault(); crBack(); return refreshUI(); }
  if (k === "Enter" || (k === " " && cr.step !== 3)){ e.preventDefault(); crChoose(); return refreshUI(); }
  if (cr.step === 3){   // typing the name
    if (k === "Backspace"){ e.preventDefault(); cr.name = cr.name.slice(0, -1); return refreshUI(); }
    if (/^[A-Za-z'-]$/.test(k)){ e.preventDefault(); if (cr.name.length < 14) cr.name = cr.name ? cr.name + k : k.toUpperCase(); return refreshUI(); }
  }
  const d = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[k];
  if (d){ e.preventDefault(); crKey(d); refreshUI(); }
}
addEventListener("keydown", onKey);
function toTitle(){ audio.music(null); state = "title"; cr = null; aiming = null; target = null; parts = []; titleScene(); refreshUI(); }
addEventListener("pagehide", saveGame);   // leaving or closing the page
addEventListener("visibilitychange", () => { if (document.hidden) saveGame(); });   // switching tabs (a phone may never come back)

/* ---------- input: the mouse and touch (phase 15) ---------- */
// A click or tap on the map does the obvious thing there (tapCell); a right-click or a long press looks (lookAt).
// Walking to a far cell follows the shortest path through what you know, a step at a time (walk, stepped in tick),
// and stops when a new monster comes into view, something hurts you, or you reach an item on the way.
let walk = null;   // { path: [[x, y], ...], t: time to the next step, seen: the monsters in view when it began }
function pathTo(tx, ty){   // to (tx, ty) through remembered open cells (and doors); the goal itself may be a wall to bump
  const start = idx(player.x, player.y), goal = idx(tx, ty), prev = new Int32Array(MW * MH).fill(-1), q = [start];
  const open = i => mem[i] && (passable(L.tiles[i]) || L.tiles[i] === T.DOOR) && !(L.trap[i] && L.trapSeen[i]);
  prev[start] = start;
  for (let h = 0; h < q.length && prev[goal] < 0; h++){ const i = q[h];
    for (const k of [2, 4, 6, 8, 1, 3, 7, 9]){ const x = i % MW + DIRS[k][0], y = Math.floor(i / MW) + DIRS[k][1], j = idx(x, y);
      if (x < 0 || y < 0 || x >= MW || y >= MH || prev[j] >= 0 || (j !== goal && !open(j))) continue; prev[j] = i; q.push(j); } }
  if (prev[goal] < 0) return null;
  const out = []; for (let i = goal; i !== start; i = prev[i]) out.unshift([i % MW, Math.floor(i / MW)]);
  return out;
}
const canShoot = () => { const bow = player.eq.bow; return !!(bow && player.inv.some(it => ITEM[it.k].cat === "ammo" && ITEM[it.k].ammo === ITEM[bow.k].ammo)) || player.inv.some(it => ITEM[it.k].cat === "dart"); };
function walkTo(x, y){
  const path = pathTo(x, y); msgs = [];
  if (!path){ say("You know no way there."); return refreshUI(); }
  walk = { path, t: 0, seen: new Set(mons.filter(m => m.K && seesMon(m))) };
}
function walkStep(dt){
  if ((walk.t -= dt) > 0) return;
  walk.t = 0.075;
  if (state !== "play" || dlg || aiming) return void (walk = null);
  let [x, y] = walk.path[0];
  if (x === player.x && y === player.y){ walk.path.shift(); if (!walk.path.length) return void (walk = null); [x, y] = walk.path[0]; }
  const dx = x - player.x, dy = y - player.y, hp = player.hp, w = walk;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return void (walk = null);   // pushed off the path
  disturbed = false; goDir(dx, dy, false);
  if (walk !== w) return;
  if (disturbed || player.hp < hp || mons.some(m => m.K && seesMon(m) && !m.K.still && !w.seen.has(m)) || (w.path.length > 1 && player.x === x && player.y === y && itemsAt(x, y).length)) walk = null;
}
function tapCell(x, y){
  walk = null;
  if (state !== "play" || dlg) return;
  const m = monAt(x, y), foe = m && m !== player && m.K && seesMon(m) ? m : null;
  if (aiming){ if (foe) target = foe; const f = aiming; aiming = null; return act(() => f(x, y)); }   // aim at the place tapped
  if (x === player.x && y === player.y){ const t = L.tiles[idx(x, y)]; return itemsAt(x, y).length || t === T.DOWN || t === T.UP ? grabKey() : act(waitAndSearch); }
  if (foe && !hiddenMimic(foe)){ target = foe; if (dist(x, y, player.x, player.y) > 1 && canShoot()) return attackKey(); }
  if (dist(x, y, player.x, player.y) <= 1) return goDir(x - player.x, y - player.y, false);   // one step: walking into it works it
  walkTo(x, y);
}
const FEATURES = { [T.DOWN]: "a staircase down", [T.UP]: "a staircase up", [T.DOOR]: "a closed door", [T.OPEN]: "an open door", [T.RUBBLE]: "rubble",
  [T.SHRINE]: "a cold shrine lamp", [T.SHRINE_LIT]: "a burning shrine lamp", [T.LASTLAMP]: "the Last Lamp", [T.FIRE]: "the town's great campfire", [T.LAMP]: "a street lamp" };
function lookAt(x, y){
  walk = null;
  if (state !== "play" || dlg) return;
  const i = idx(x, y), m = monAt(x, y), t = L.tiles[i]; msgs = [];
  if (m === player) say("That is you, " + player.name + ".");
  else if (m && m.K && seesMon(m)) say(hiddenMimic(m) ? "You see " + { gold: "a pile of gold", potion: "a potion", scroll: "a scroll" }[m.K.mimic] + "."
    : "You see " + aName(looksLike(m)) + (m.sleep > 0 ? " (asleep)" : "") + ", " + healthWord(m) + ". " + looksLike(m).desc);
  if (!mem[i]){ if (!msgs.length) say("You know nothing of that place."); return refreshUI(); }
  for (const f of itemsAt(x, y).slice(0, 3)) if (f.seen || visible(i)) say("You see " + nameOf(f.it) + ".");
  if (t === T.SHOP) say(L.shopAt[i] === HOME ? "Your home." : "The " + SHOPS[L.shopAt[i]].name + ".");
  else if (FEATURES[t]) say(cap(FEATURES[t]) + ".");
  else if (L.trap[i] && L.trapSeen[i]) say("A " + TRAPS[L.trap[i] - 1].name.toLowerCase() + ".");
  else if (!msgs.length) say(opaque(t) ? "Rock." : "Bare floor.");
  refreshUI();
}

/* ---------- the loop ---------- */
let idleT = 0;
function tick(dt, t){
  if (!busy() && state !== "title"){ idleT += dt; if (idleT < 1 / 10) return; dt = idleT; }   // nothing moving: 10 frames a second
  idleT = 0;
  const wasT = stateT, real = dt; stateT += dt;
  dt = freeze(dt);   // a hit-stop holds everything on screen still
  if (state === "dead" && wasT < 1 && stateT >= 1) refreshUI();
  for (const s of shots) s.t += dt;
  shots = shots.filter(s => s.t * s.speed < s.path.length + 1);
  for (const f of flashes) f.t -= dt;
  flashes = flashes.filter(f => f.t > 0);
  if (walk) walkStep(real);
  for (const l of later) if ((l.t -= dt) <= 0) l.fn();
  later = later.filter(l => l.t > 0);
  drawWorld(t, dt, real);
  drawUI(real);
}
