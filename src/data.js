/* ---------- Torchlight Dungeons: game data (phase 1); the dungeon's monsters are in bestiary.js (phase 7) ---------- */
// Original content, written for this game: no names, numbers or descriptions are taken from Moria or Umoria.
// Depth is in levels (one level is 50 ft; 0 is the town). Speed: 0 normal, +10 twice as fast, -10 half as fast.
// Monster flags: erratic (share of random moves), pack [min, max], still (never moves), flee (runs when hurt),
// glow { r, rgb } (gives off light), drop (chance to carry gold or an item), cold (no body heat: infravision
// cannot see it), animal / undead / evil (for weapons that slay them), res (elements it shrugs off).
const MONSTERS = [
  // the townsfolk of Lanternhollow, on the surface (town: true); "steal" takes some gold and runs off with it
  { id: "peddler", town: true, name: "wandering peddler", glyph: "p", rgb: [0.8, 0.7, 0.5], depth: 0, rarity: 1, speed: 0, hp: "1d4", ac: 1, exp: 0,
    blows: [["0d0", "tries to sell you a bent spoon"]], erratic: 0.7, desc: "A cheerful pedlar bent under a pack of trinkets, not one of them any use." },
  { id: "mutt", town: true, name: "stray mutt", glyph: "C", rgb: [0.7, 0.55, 0.4], depth: 0, rarity: 1, speed: 10, hp: "1d3", ac: 2, exp: 0, animal: true,
    blows: [["1d1", "nips"]], erratic: 0.6, desc: "A scruffy dog of no fixed address, who follows anyone likely to drop a crust." },
  { id: "reveller", town: true, name: "tipsy reveller", glyph: "p", rgb: [0.9, 0.5, 0.6], depth: 0, rarity: 1, speed: 0, hp: "1d6", ac: 1, exp: 0,
    blows: [["0d0", "sings at you"]], erratic: 0.8, desc: "Someone who has been celebrating since yesterday, and has forgotten what." },
  { id: "cutpurse", town: true, name: "cutpurse", glyph: "p", rgb: [0.55, 0.6, 0.75], depth: 0, rarity: 2, speed: 10, hp: "2d4", ac: 4, exp: 1,
    blows: [["0d0", "touches", "steal"]], desc: "A hood pulled low, fingers quicker than honest work needs, and an eye on your purse." },
  { id: "brawler", town: true, name: "dockside brawler", glyph: "p", rgb: [0.85, 0.6, 0.35], depth: 0, rarity: 2, speed: 0, hp: "3d6", ac: 3, exp: 1, evil: true,
    blows: [["1d4", "punches"]], desc: "Up from the docks and spoiling for a fight, and not fussy about with whom." }
];
// Traps (phase 8): hidden in the floor until searched for or noticed. depth: the shallowest level it is laid on;
// rgb: its colour once found. What each does is in game.js (TRAP_FX).
const TRAPS = [
  ["pit", "pit", 1, [0.45, 0.4, 0.35]], ["needle", "poison needle", 1, [0.5, 0.9, 0.3]], ["trapdoor", "trapdoor", 2, [0.6, 0.45, 0.3]],
  ["sleepgas", "sleeping gas vent", 2, [0.6, 0.6, 0.9]], ["alarm", "alarm plate", 3, [0.9, 0.85, 0.5]], ["slowdart", "slowing dart", 3, [0.5, 0.6, 0.8]],
  ["spiked", "spiked pit", 4, [0.7, 0.7, 0.75]], ["dazegas", "dazing gas vent", 4, [0.85, 0.5, 0.85]], ["flash", "blinding flash", 5, [1.0, 1.0, 0.75]],
  ["telerune", "wandering rune", 6, [0.8, 0.6, 1.0]], ["weakdart", "weakening dart", 6, [0.75, 0.4, 0.4]], ["rockfall", "loose ceiling", 7, [0.55, 0.5, 0.45]],
  ["clumsydart", "numbing dart", 8, [0.4, 0.7, 0.7]], ["firerune", "fire rune", 8, [1.0, 0.45, 0.15]], ["acidspray", "acid sprayer", 10, [0.5, 1.0, 0.3]],
  ["summonrune", "summoning rune", 12, [0.9, 0.3, 0.6]]
].map(([id, name, depth, rgb]) => ({ id, name, depth, rgb }));

// Experience needed for each character level, and the depth in feet shown to the player.
const expFor = lvl => Math.round(8 * Math.pow(lvl - 1, 2.1));
const feet = depth => depth * 50;
