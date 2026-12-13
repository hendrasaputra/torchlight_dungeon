/* ---------- Torchlight Dungeons: the bestiary (phase 7) ---------- */
// Original content, written for this game: no names, numbers or descriptions come from Moria, Umoria or Tolkien.
// About 40 families, each in tiers by depth. A family sets the body plan, flags, attacks and how tough it is for its
// depth; each kind's hit dice, armour, damage and experience come from its depth by the formulas below, unless the
// entry gives its own (the first fifteen kinds keep their phase 1 numbers).
//
// Blow effects (the third part of a blow): poison, confuse, blind, paralyze, terrify, fire, cold, elec, acid, dark,
//   steal (gold), stealItem, drainExp, drain:<stat>, drainCharges, eatFood, eatLight.
// Spells { freq: one turn in freq when it can see you, list }: blink, tport, teleTo, heal, haste, blind, confuse,
//   scare, slow, paralyze, darkness, drainMana, arrow, bolt:<elem>, ball:<elem>, breath:<elem> (a cone), summon:kin,
//   summon:undead, summon:any.
// Other flags: breed (multiplies), invis, passWall, killWall (tunnels), mimic (the item category it poses as),
//   unique, boss, size (drawn larger), regen, kit (what a humanoid wears), shape (body plan in sprites.js).
const monHp = (d, k = 1) => { const avg = (4 + d * 3.2 + d * d * 0.05) * k; return Math.max(1, Math.round(avg / 4.5)) + "d8"; };
const monAc = (d, k = 1) => Math.round((2 + d * 1.25) * k);
const monExp = (d, k = 1) => Math.max(1, Math.round((0.5 + d * 0.4 + d * d * 0.55) * k));
function monBlow(d, k, n, die){   // dice for one of n blows, so the total per turn grows with depth
  const per = (1.6 + d * 0.5 + d * d * 0.004) * k / n, s = die || (per < 3 ? 4 : per < 6 ? 6 : per < 12 ? 8 : 10);
  return Math.max(1, Math.round(per * 2 / (s + 1))) + "d" + s;
}
// Combat numbers shared by the game and the balance check (tests/balance.js).
const hitChance = (skill, ac, extra = 0) => Math.max(5, Math.min(95, skill + 20 - ac * 0.8 + extra));   // the player's blows and shots
const blowChance = (depth, ac) => Math.max(15, Math.min(95, 60 + 2 * depth - ac));                      // a monster's blow lands
const boltDice = d => (1 + Math.floor(d / 4)) + "d8";                                                    // monster bolts; arrows 0.6x, balls 1.4x
const breathDmg = (hp, d) => Math.max(1, Math.min(Math.floor(hp / 5), 15 + Math.floor(d * 1.5)));                      // breath: a share of its health, capped by depth
const FAMILIES = {};
function family(fam, glyph, base, list){
  FAMILIES[fam] = [];
  for (const [id, name, depth, rgb, desc, o = {}] of list){
    const B = { ...base, ...o }, d = depth, blows = B.blowSet || base.blows;
    const K = { id, name, glyph, rgb, depth, desc, fam, rarity: B.r || 1, speed: B.speed || 0, shape: B.shape };
    for (const f of ["animal", "undead", "evil", "cold", "res", "pack", "erratic", "still", "flee", "glow", "drop", "dropGood", "breed", "invis", "passWall", "killWall",
      "mimic", "unique", "boss", "size", "regen", "kit", "spells"]) if (B[f] !== undefined) K[f] = B[f];
    K.hp = o.hp || monHp(d, B.hpK || 1);
    K.ac = o.ac !== undefined ? o.ac : monAc(d, B.acK || 1);
    K.exp = o.exp !== undefined ? o.exp : monExp(d, (B.expK || 1) * (B.unique ? 2.5 : 1));
    K.blows = o.blows || blows.map(b => { const [verb, fx] = Array.isArray(b) ? b : [b]; return fx ? [monBlow(d, B.dmgK || 1, blows.length, B.die), verb, fx] : [monBlow(d, B.dmgK || 1, blows.length, B.die), verb]; });
    MONSTERS.push(K); FAMILIES[fam].push(K);
  }
}
const C3 = (r, g, b) => [r, g, b];

// ---- small beasts
family("rodent", "r", { shape: "rodent", animal: true, hpK: 0.7, acK: 0.6, dmgK: 0.8, blows: ["bites"], erratic: 0.25 }, [
  ["rat", "cave rat", 1, C3(0.75, 0.55, 0.4), "A mangy rat with yellow teeth, and bolder the further it is from a lamp.", { hp: "2d3", ac: 2, exp: 1, blows: [["1d3", "bites"]], erratic: 0.3 }],
  ["gutterrat", "gutter rat", 2, C3(0.55, 0.5, 0.45), "One today, twenty by morning, and the miners call that a quiet week.", { breed: 0.1, r: 2 }],
  ["vole", "tunnel vole", 3, C3(0.6, 0.45, 0.3), "A blind, burrowing thing that is mostly front teeth and the rest appetite.", { killWall: true, r: 2 }],
  ["bristlerat", "bristle rat", 6, C3(0.8, 0.75, 0.6), "Its back is a mat of quills as sharp as a sailmaker's needles.", { blowSet: ["bites", "pricks"] }],
  ["plaguerat", "plague rat", 10, C3(0.6, 0.65, 0.35), "Patchy fur and weeping eyes, and a bite that festers long after the rat is gone.", { blowSet: [["bites", "poison"]], breed: 0.07, r: 2 }],
  ["molerat", "giant mole-rat", 15, C3(0.85, 0.65, 0.6), "Pink, wrinkled and pony-sized, it chews through rock and spoils every map.", { killWall: true, hpK: 1.2, blowSet: ["bites", "claws"] }]
]);
family("bat", "b", { shape: "bat", animal: true, speed: 10, erratic: 0.5, hpK: 0.5, acK: 0.8, dmgK: 0.7, blows: ["bites"] }, [
  ["cavebat", "cave bat", 2, C3(0.5, 0.42, 0.38), "It flits at your light and away and back, as if it cannot make up its mind.", { pack: [2, 4] }],
  ["screecher", "screech bat", 6, C3(0.65, 0.55, 0.5), "A shriek like tearing tin comes before it, and your wits ring after.", { blowSet: [["bites", "confuse"]] }],
  ["bloodbat", "blood bat", 13, C3(0.7, 0.2, 0.25), "A sleek red bat that drinks from whatever it bites, and takes more than blood.", { blowSet: [["bites", "drainExp"]], r: 2 }],
  ["stormbat", "storm bat", 22, C3(0.55, 0.65, 1.0), "Its wings crackle as it passes, and the air smells of rain long after.", { blowSet: [["bites", "elec"]], glow: { r: 2, rgb: [0.4, 0.5, 1.0] } }],
  ["duskwing", "duskwing", 32, C3(0.3, 0.25, 0.4), "A bat as wide as a door, dark against the dark, and known by its wind.", { hpK: 1.4, blowSet: ["bites", ["claws", "blind"]], invis: true, r: 3 }]
]);
family("insect", "I", { shape: "insect", animal: true, cold: true, erratic: 0.5, speed: 10, hpK: 0.5, dmgK: 0.6, blows: ["stings"] }, [
  ["moth", "glimmer moth", 1, C3(0.75, 1.0, 0.55), "Its wings shed a pale green light; it circles your torch as if to borrow it.", { hp: "1d4", ac: 3, exp: 2, r: 2, blows: [["1d2", "brushes"]], erratic: 0.6, glow: { r: 3, rgb: [0.45, 0.8, 0.35] } }],
  ["gnats", "gnat cloud", 1, C3(0.6, 0.6, 0.5), "A buzzing smudge on the air that finds your eyes before you find it.", { breed: 0.12, blowSet: [["bites", "blind"]], hpK: 0.3 }],
  ["lanternfly", "lantern fly", 5, C3(1.0, 0.85, 0.4), "A fat fly whose tail glows like a coal, and bites as hot.", { glow: { r: 2, rgb: [1.0, 0.75, 0.3] }, blowSet: [["bites", "fire"]] }],
  ["midges", "blood midges", 9, C3(0.8, 0.3, 0.3), "Tiny red flies by the hundred, and every one of them hungry at once.", { breed: 0.08, blowSet: ["bites"], r: 2 }],
  ["wickmoth", "wick moth", 14, C3(0.7, 0.65, 0.55), "Grey wings that smother any flame; delvers swear one will drink a torch dry.", { blowSet: [["smothers", "eatLight"]] }],
  ["locusts", "locust swarm", 14, C3(0.6, 0.6, 0.35), "A chittering cloud that strips whatever it lands on, your supper first.", { breed: 0.06, blowSet: [["bites", "eatFood"]], hpK: 0.4 }],
  ["thunderwasp", "thunder wasp", 24, C3(0.95, 0.9, 0.4), "A wasp as long as your arm, humming like a storm coming up the valley.", { blowSet: [["stings", "elec"], ["stings", "poison"]], pack: [2, 4] }]
]);
family("spider", "S", { shape: "spider", animal: true, cold: true, speed: 10, hpK: 0.7, dmgK: 0.9, blows: [["bites", "poison"]] }, [
  ["spider", "cave spider", 4, C3(0.6, 0.55, 0.7), "Quick black spiders that pour out of the cracks in swarms, and never just a few.", { hp: "1d6", ac: 4, exp: 2, r: 2, blows: [["1d4", "bites"]], pack: [3, 5] }],
  ["wolfspider", "wolf spider", 8, C3(0.55, 0.45, 0.3), "Webs are for the patient. This one runs you down.", { speed: 20, blowSet: ["bites", "bites"] }],
  ["weaver", "web weaver", 12, C3(0.8, 0.8, 0.85), "Pale and patient, with silk that holds like pitch on a hull.", { blowSet: [["bites", "paralyze"]], spells: { freq: 6, list: ["slow"] } }],
  ["phasespider", "phase spider", 20, C3(0.6, 0.5, 1.0), "It steps out of the world, and back in again at your elbow.", { spells: { freq: 3, list: ["blink", "teleTo"] } }],
  ["gloomspider", "gloom spider", 30, C3(0.3, 0.28, 0.35), "The web you see, and the bites you feel, and the spider you see not at all.", { invis: true, pack: [1, 3], hpK: 0.5, r: 2 }],
  ["broodmother", "brood mother", 40, C3(0.45, 0.3, 0.5), "Bloated and enormous, with young that crawl from her back and come on like a tide.", { size: 1.4, hpK: 2, blowSet: [["bites", "poison"], ["bites", "poison"], "stings"], spells: { freq: 4, list: ["summon:kin"] }, r: 3 }]
]);
family("beetle", "K", { shape: "beetle", animal: true, cold: true, acK: 1.4, dmgK: 0.9, blows: ["bites"] }, [
  ["ants", "tunnel ants", 2, C3(0.6, 0.35, 0.25), "A marching column of red ants, each the size of a thumb and twice as stubborn.", { shape: "beetle", pack: [4, 7], hpK: 0.4 }],
  ["beetle", "ember beetle", 4, C3(1.0, 0.45, 0.2), "Its shell glows like a coal from the fire in its belly; miners have lit their pipes from worse.", { res: ["fire"], hp: "5d6", ac: 12, exp: 10, r: 2, blows: [["2d4", "burns", "fire"]], glow: { r: 2, rgb: [1.0, 0.35, 0.1] } }],
  ["fireants", "fire ants", 8, C3(1.0, 0.4, 0.25), "Tiny and bright red, and they bite like sparks from the forge.", { pack: [3, 6], hpK: 0.4, dmgK: 0.45, res: ["fire"], blowSet: [["bites", "fire"]] }],
  ["acidbeetle", "acid beetle", 9, C3(0.6, 0.85, 0.3), "It spits something that smokes where it lands and eats into the stone.", { res: ["acid"], blowSet: [["spits", "acid"]], spells: { freq: 6, list: ["bolt:acid"] } }],
  ["centipede", "iron centipede", 13, C3(0.55, 0.55, 0.6), "Plated like a knight in his harness, and a hundred legs long.", { shape: "centipede", blowSet: ["bites", "stings"], speed: 10 }],
  ["borebeetle", "bore beetle", 18, C3(0.6, 0.45, 0.35), "Jaws like mattocks. To this beetle a wall is only air that takes a little longer.", { killWall: true, hpK: 1.3 }],
  ["lampbeetle", "lamp beetle", 26, C3(1.0, 0.95, 0.6), "A slow beetle that blazes like a lantern, fat on the glow crystal it eats.", { glow: { r: 5, rgb: [1.0, 0.9, 0.6] }, spells: { freq: 5, list: ["blind"] }, speed: -5 }],
  ["stagking", "stag king", 36, C3(0.5, 0.35, 0.25), "Its horns could lift a loaded cart, and they lift you easily enough.", { size: 1.3, hpK: 1.6, blowSet: ["gores", "gores", "bites"] }]
]);
family("worm", "w", { shape: "worm", animal: true, cold: true, speed: -10, hpK: 0.9, dmgK: 0.7, blows: ["bites"] }, [
  ["slug", "mire slug", 1, C3(0.45, 0.75, 0.35), "A fat slug that leaves a glistening trail across the stone, in no hurry at all.", { hp: "3d4", ac: 1, exp: 1, blows: [["1d2", "slimes"]] }],
  ["grubs", "grub mass", 2, C3(0.9, 0.85, 0.7), "A writhing heap of pale grubs that grows the longer you stand and stare.", { breed: 0.12, hpK: 0.4, r: 2 }],
  ["rotworm", "rot worm", 5, C3(0.55, 0.45, 0.3), "Brown and soft and full of sickness, like a pear left too long in the cellar.", { breed: 0.08, blowSet: [["bites", "poison"]] }],
  ["frostworm", "frost worm", 12, C3(0.75, 0.9, 1.0), "Rime gathers on the stone where it has passed, as on a field at dawn.", { res: ["cold"], blowSet: [["bites", "cold"]], breed: 0.05 }],
  ["rockborer", "rock borer", 17, C3(0.55, 0.5, 0.45), "A grey worm that eats stone, and has cut more tunnels than the masons ever did.", { killWall: true, speed: 0, hpK: 1.4 }],
  ["thunderworm", "thunderworm", 34, C3(0.6, 0.55, 0.8), "The ground hums under your boots, and then it bursts through.", { size: 1.5, killWall: true, speed: 0, hpK: 2.2, blowSet: [["crushes", "elec"], "bites"], r: 3 }]
]);
family("mould", "m", { shape: "mould", still: true, cold: true, res: ["poison"], hpK: 1.2, dmgK: 1.1, expK: 0.8, blows: ["stings"] }, [
  ["mold", "weeping mold", 2, C3(0.55, 0.8, 0.7), "A damp grey-green growth that weeps when touched, and stings you for the trouble.", { hp: "6d6", ac: 1, exp: 4, r: 2, blows: [["1d6", "stings"]] }],
  ["puffball", "puffball", 4, C3(0.85, 0.8, 0.6), "It bursts in a cloud of spores that sets the head spinning.", { blowSet: [["releases spores at", "confuse"]] }],
  ["embermould", "ember mould", 8, C3(1.0, 0.5, 0.25), "Orange and warm, it smoulders on and on and never burns away.", { res: ["fire", "poison"], blowSet: [["burns", "fire"]], glow: { r: 2, rgb: [1.0, 0.45, 0.15] } }],
  ["frostmould", "frost mould", 12, C3(0.7, 0.85, 1.0), "A white, frozen crust that cracks and crackles as it reaches for you.", { res: ["cold", "poison"], blowSet: [["freezes", "cold"]] }],
  ["memorymoss", "memory moss", 18, C3(0.6, 0.5, 0.8), "Violet moss on the old carvings, that steals what it touches from your mind.", { blowSet: [["touches", "drainExp"]], spells: { freq: 5, list: ["confuse"] } }],
  ["gildmould", "gilded mould", 28, C3(1.0, 0.85, 0.35), "A crust of gold leaf that is, to the sorrow of many a delver, alive.", { blowSet: [["stings", "acid"], ["stings", "acid"]], drop: 1, r: 2 }],
  ["deathcap", "deathcap colony", 40, C3(0.85, 0.85, 0.75), "Pale caps grown in a ring, and the air about them tastes of the grave.", { blowSet: [["releases spores at", "poison"], ["releases spores at", "paralyze"]], hpK: 1.6 }]
]);
family("jelly", "j", { shape: "jelly", still: true, cold: true, hpK: 1.8, acK: 0.4, dmgK: 0.9, expK: 1.1, blows: ["touches"] }, [
  ["ooze", "cave ooze", 3, C3(0.55, 0.6, 0.45), "A sluggish puddle, once let loose to eat refuse, that creeps toward warmth.", { still: false, speed: -10 }],
  ["acidjelly", "acid jelly", 7, C3(0.65, 0.9, 0.35), "A wobbling yellow-green cube that eats through boots, and whatever is in them.", { res: ["acid"], blowSet: [["touches", "acid"]] }],
  ["whitejelly", "white jelly", 12, C3(0.95, 0.95, 0.95), "A great pale mound like a heap of lard; to touch it numbs the skin.", { res: ["poison"], blowSet: [["touches", "poison"]], hpK: 2.6 }],
  ["glassooze", "glass ooze", 18, C3(0.75, 0.9, 1.0), "So clear that you see it only when it already has you.", { invis: true, still: false, speed: -5, blowSet: [["engulfs", "acid"]] }],
  ["ochreslime", "ochre slime", 25, C3(0.85, 0.6, 0.25), "It dissolves whatever you carry that it can reach, and it can reach a good deal.", { still: false, speed: -5, blowSet: [["engulfs", "stealItem"]] }],
  ["rainbowjelly", "rainbow jelly", 34, C3(0.9, 0.5, 0.9), "Colours swim inside it like oil on water, and staring is a mistake.", { blowSet: [["touches", "confuse"], ["touches", "drainCharges"]], spells: { freq: 4, list: ["blind", "drainMana"] }, glow: { r: 3, rgb: [0.8, 0.4, 0.9] } }]
]);
family("snake", "J", { shape: "snake", animal: true, acK: 1.2, hpK: 0.9, blows: ["bites"] }, [
  ["grasssnake", "grass snake", 1, C3(0.45, 0.75, 0.35), "Harmless, mostly, though it takes being trodden on as badly as anyone.", { speed: -5 }],
  ["pitadder", "pit adder", 4, C3(0.6, 0.5, 0.35), "A short, fat viper coiled in the dust, and the same colour as the dust.", { blowSet: [["bites", "poison"]] }],
  ["python", "rock python", 9, C3(0.55, 0.5, 0.4), "Thick as a man, and as patient as the stone it lies on.", { blowSet: ["bites", "crushes"], hpK: 1.4, speed: -5 }],
  ["cobra", "spitting cobra", 14, C3(0.3, 0.3, 0.3), "Its hood flares wide, and its venom finds your eyes from across the room.", { blowSet: [["bites", "poison"]], spells: { freq: 4, list: ["blind"] } }],
  ["copperserpent", "copper serpent", 22, C3(0.85, 0.5, 0.3), "Scales of bright metal, like a new-struck penny, that spark when it strikes.", { res: ["elec"], blowSet: [["bites", "elec"], "crushes"] }],
  ["kingviper", "king viper", 32, C3(0.4, 0.6, 0.3), "It wears a crown of horns, and its venom stops the heart.", { blowSet: [["bites", "poison"], ["bites", "poison"]], speed: 10, r: 2 }]
]);

// ---- hunters
family("canine", "C", { shape: "canine", animal: true, speed: 10, pack: [2, 4], hpK: 0.5, dmgK: 0.5, blows: ["bites"] }, [
  ["jackal", "tunnel jackal", 2, C3(0.8, 0.65, 0.4), "Lean scavengers that hunt in yapping packs and quarrel over every bone.", { speed: 0, hp: "2d5", ac: 3, exp: 2, blows: [["1d3", "bites"]], pack: [3, 5] }],
  ["wolf", "grey wolf", 6, C3(0.7, 0.7, 0.75), "A hungry wolf down from the hills, one of many, its eyes catching your light.", { hp: "5d6", ac: 10, exp: 15, blows: [["1d6", "bites"], ["1d4", "bites"]], pack: [2, 3] }],
  ["ashhound", "ash hound", 12, C3(0.85, 0.4, 0.25), "Smoke curls from its jaws before the flames do. The deep giants bred it for the hunt.", { res: ["fire"], spells: { freq: 8, list: ["breath:fire"] } }],
  ["frosthound", "frost hound", 16, C3(0.75, 0.85, 1.0), "Its breath frosts the walls as white as a winter window.", { res: ["cold"], spells: { freq: 8, list: ["breath:cold"] } }],
  ["stormhound", "storm hound", 22, C3(0.6, 0.65, 1.0), "It runs on thunder, and when it barks, it barks lightning.", { res: ["elec"], spells: { freq: 8, list: ["breath:elec"] } }],
  ["shadowhound", "shadow hound", 30, C3(0.3, 0.25, 0.4), "A shape of dark with a wet red mouth, and nothing else to it that you can see.", { res: ["dark"], invis: true, spells: { freq: 8, list: ["breath:dark"] } }],
  ["cindermastiff", "cinder mastiff", 42, C3(1.0, 0.55, 0.2), "Huge, black and burning, it guards something deep below and will not say what.", { size: 1.3, hpK: 1.1, dmgK: 0.6, res: ["fire"], blowSet: [["bites", "fire"], ["bites", "fire"]], spells: { freq: 6, list: ["breath:fire"] } }]
]);
family("feline", "f", { shape: "feline", animal: true, speed: 10, hpK: 0.8, dmgK: 1.0, blows: ["claws", "bites"] }, [
  ["lynx", "cave lynx", 5, C3(0.75, 0.6, 0.4), "Tufted ears, and a pounce you never hear coming."],
  ["prowler", "spotted prowler", 10, C3(0.85, 0.7, 0.35), "It stalks you along the edge of your light, and waits for the light to fail."],
  ["duskpanther", "dusk panther", 18, C3(0.2, 0.2, 0.25), "Black on black, and only its eyes give it away, when it lets them.", { invis: true, r: 2 }],
  ["sabrecat", "sabre cat", 26, C3(0.8, 0.65, 0.45), "Two teeth as long as daggers and as sharp, and no sheath for either.", { blowSet: ["claws", "claws", "bites"], hpK: 1.2 }],
  ["stormtiger", "storm tiger", 36, C3(0.6, 0.7, 1.0), "Striped with lightning, it crosses a room as quick as a thunderclap.", { speed: 20, res: ["elec"], blowSet: [["claws", "elec"], ["claws", "elec"], "bites"] }]
]);
family("beast", "q", { shape: "bear", animal: true, hpK: 1.3, dmgK: 1.0, blows: ["claws", "bites"] }, [
  ["badger", "rock badger", 3, C3(0.55, 0.55, 0.55), "Short and broad and very, very angry, as badgers have always been.", { shape: "rodent" }],
  ["boar", "tusked boar", 5, C3(0.55, 0.4, 0.3), "Bristling and low, it charges anything that moves, and some things that do not.", { blowSet: ["gores"] }],
  ["bear", "cave bear", 7, C3(0.65, 0.45, 0.3), "It rears up on its hind legs and fills the corridor from wall to wall.", { hp: "10d8", ac: 16, exp: 25, r: 2, blows: [["1d8", "claws"], ["1d8", "claws"], ["1d10", "bites"]] }],
  ["icebear", "ice bear", 16, C3(0.92, 0.95, 1.0), "White fur, black lips, and an embrace as warm as a glacier.", { res: ["cold"], blowSet: ["claws", ["bites", "cold"]] }],
  ["direboar", "dire boar", 24, C3(0.4, 0.3, 0.25), "A boar the size of an ox, with tusks curved like scythes at harvest.", { blowSet: ["gores", "gores"], hpK: 1.6 }],
  ["woollyhulk", "woolly hulk", 34, C3(0.6, 0.45, 0.3), "A shaggy mountain of a beast; the floor shakes at every step it takes.", { size: 1.5, hpK: 2.2, speed: -5, blowSet: ["tramples", "gores", "gores"] }]
]);
family("bird", "B", { shape: "bird", animal: true, speed: 10, erratic: 0.3, hpK: 0.6, dmgK: 0.8, blows: ["pecks", "claws"] }, [
  ["cavecrow", "cave crow", 2, C3(0.3, 0.3, 0.35), "A black bird that steals bright things, your coin among them.", { blowSet: [["pecks", "steal"]] }],
  ["rook", "deep rook", 6, C3(0.4, 0.4, 0.5), "It caws your name, or something near enough to make you turn.", { pack: [2, 4] }],
  ["stormowl", "storm owl", 12, C3(0.7, 0.75, 1.0), "Its wings spark as it swoops, and it makes no other sound.", { blowSet: [["claws", "elec"]], erratic: 0 }],
  ["firekestrel", "fire kestrel", 20, C3(1.0, 0.55, 0.25), "A bird of embers that stoops on you like a falling star.", { res: ["fire"], blowSet: [["claws", "fire"]], spells: { freq: 6, list: ["bolt:fire"] }, glow: { r: 2, rgb: [1.0, 0.5, 0.2] } }],
  ["rocchick", "roc chick", 30, C3(0.85, 0.7, 0.45), "Only a fledgling. Of its mother, the less said and the less met, the better.", { size: 1.5, hpK: 1.8, blowSet: ["pecks", "claws", "claws"], erratic: 0 }]
]);

// ---- goblin-kin, kobolds and people of the deep
family("kobold", "k", { shape: "goblin", evil: true, drop: 0.3, hpK: 0.9, blows: ["hits"], kit: { weapon: "spear" } }, [
  ["koboldscrapper", "kobold scrapper", 2, C3(0.75, 0.55, 0.35), "A yapping little reptile-man with a sharpened stick and great faith in it."],
  ["koboldtrapper", "kobold trapper", 4, C3(0.6, 0.6, 0.4), "Rope, grease and bad intentions; it laid half the traps you stepped over.", { spells: { freq: 6, list: ["arrow"] } }],
  ["largekobold", "large kobold", 6, C3(0.8, 0.45, 0.3), "Large for a kobold, which is saying very little, though it says it loudly.", { hpK: 1.3, kit: { weapon: "mace", body: "leather" } }],
  ["koboldchief", "kobold chieftain", 10, C3(0.9, 0.7, 0.3), "It wears a pot for a crown and a crown for a belt, and stole both.", { hpK: 1.5, drop: 0.8, kit: { weapon: "broadsword", body: "studded", head: "ironhelm" } }]
]);
family("goblin", "g", { shape: "goblin", evil: true, drop: 0.5, flee: true, blows: ["hits"], kit: { weapon: "dagger", body: "leather" } }, [
  ["goblin", "pit goblin", 3, C3(0.55, 0.85, 0.45), "A wiry goblin in rags, a rusty blade in one hand and someone's purse in the other.", { hp: "3d6", ac: 6, exp: 4, blows: [["1d6", "hits"]] }],
  ["goblinarcher", "goblin archer", 5, C3(0.5, 0.7, 0.4), "It hides behind its friends and shoots past them, mostly.", { pack: [2, 4], spells: { freq: 3, list: ["arrow"] }, kit: { weapon: "dagger", body: "leather" } }],
  ["brute", "goblin brute", 6, C3(0.9, 0.6, 0.35), "A hulking goblin who carries a door for a shield, and the hinges with it.", { flee: false, hp: "8d8", ac: 14, exp: 18, blows: [["1d10", "smashes"]], drop: 0.6, kit: { weapon: "maul", shield: "tower" } }],
  ["goblinshaman", "goblin shaman", 8, C3(0.6, 0.9, 0.7), "Bones knotted in its hair, and sparks at its fingertips.", { spells: { freq: 3, list: ["blink", "bolt:elec", "heal"] }, kit: { weapon: "staffw" } }],
  ["goblinwarband", "goblin raider", 11, C3(0.45, 0.65, 0.35), "One of a war-band down from the hills, painted and screaming.", { pack: [3, 5], hpK: 0.6, dmgK: 0.7, flee: false, kit: { weapon: "handaxe", body: "studded", shield: "buckler" } }],
  ["goblinchief", "goblin warchief", 16, C3(0.7, 0.75, 0.3), "Scarred and mean, and hung about with other people's jewellery.", { flee: false, hpK: 1.6, drop: 1, kit: { weapon: "battleaxe", body: "chainmail", head: "steelhelm" }, spells: { freq: 5, list: ["summon:kin"] } }]
]);
family("brigand", "p", { shape: "person", evil: true, drop: 0.6, blows: ["hits"], kit: { weapon: "shortsword", body: "leather" } }, [
  ["cutthroat", "cutthroat", 3, C3(0.55, 0.45, 0.4), "A knife in either hand, and nothing left to lose."],
  ["brigand", "brigand", 5, C3(0.6, 0.5, 0.35), "Hired muscle in a dented helm, robbing the living since the dead ran dry.", { kit: { weapon: "mace", body: "studded", head: "cap" }, pack: [2, 3] }],
  ["mercenary", "deep mercenary", 9, C3(0.6, 0.6, 0.65), "It fights for whoever paid it last, and fights well for the money.", { kit: { weapon: "longsword", body: "chainmail", shield: "roundshield" }, blowSet: ["hits", "hits"] }],
  ["brigandcaptain", "brigand captain", 13, C3(0.75, 0.3, 0.3), "Gold teeth and a red sash, and a long blade to keep them both.", { hpK: 1.4, drop: 1, kit: { weapon: "sabre", body: "scale", head: "ironhelm" }, blowSet: ["hits", "hits"], spells: { freq: 6, list: ["summon:kin"] } }],
  ["bladedancer", "blade dancer", 20, C3(0.85, 0.6, 0.75), "Two curved swords and a smile, and the third cut you never see.", { speed: 10, kit: { weapon: "cutlass", body: "leather" }, blowSet: ["cuts", "cuts", "cuts"] }],
  ["deathblade", "deathblade", 32, C3(0.35, 0.3, 0.35), "A killer in black who chose where to strike before you came round the corner.", { invis: false, kit: { weapon: "bastard", body: "fullplate", head: "greathelm" }, blowSet: ["hits", ["hits", "poison"], "hits"], hpK: 1.3 }]
]);
family("thief", "p", { shape: "person", evil: true, speed: 10, drop: 0.8, hpK: 0.8, dmgK: 0.6, blows: [["touches", "steal"]], kit: { weapon: "dagger", body: "leather" } }, [
  ["pickpocket", "pickpocket", 2, C3(0.5, 0.55, 0.6), "All smiles and quick hands, and gone by the second smile."],
  ["sneakthief", "sneak thief", 7, C3(0.4, 0.45, 0.4), "Gone before you have worked out what is missing.", { blowSet: [["touches", "stealItem"]] }],
  ["masterthief", "master thief", 16, C3(0.3, 0.3, 0.35), "Not even the shadows notice this one pass, and they notice most things.", { invis: true, blowSet: [["touches", "stealItem"], ["touches", "steal"]], spells: { freq: 5, list: ["blink"] } }]
]);
family("mage", "p", { shape: "person", evil: true, drop: 0.7, hpK: 0.6, dmgK: 0.5, blows: ["hits"], kit: { weapon: "staffw", body: "robe" } }, [
  ["apprentice", "runaway apprentice", 2, C3(0.5, 0.5, 0.85), "Half a spell book, a whole bad temper, and no leave from the Collegium.", { spells: { freq: 3, list: ["blink", "bolt:arcane"] } }],
  ["hedgewizard", "hedge wizard", 5, C3(0.45, 0.6, 0.4), "A mossy beard and a pocket full of tricks, most of them unkind.", { spells: { freq: 3, list: ["confuse", "blink", "bolt:cold"] } }],
  ["illusionist", "illusionist", 10, C3(0.75, 0.5, 0.85), "Its smile is the one true thing about it, and you cannot be sure even of that.", { spells: { freq: 3, list: ["blind", "confuse", "darkness", "blink"] } }],
  ["pyromancer", "pyromancer", 16, C3(1.0, 0.45, 0.2), "Scorched sleeves, and a laugh like green wood crackling on the fire.", { res: ["fire"], spells: { freq: 3, list: ["bolt:fire", "ball:fire", "blink"] } }],
  ["tempestmage", "tempest mage", 24, C3(0.55, 0.65, 1.0), "The air goes heavy and strange about it, as before a storm breaks.", { res: ["elec"], spells: { freq: 3, list: ["bolt:elec", "ball:elec", "tport", "slow"] } }],
  ["voidsorcerer", "void sorcerer", 38, C3(0.4, 0.3, 0.6), "It speaks words that leave holes in the air; it studied the dark to learn them.", { res: ["dark"], hpK: 1.2, spells: { freq: 2, list: ["ball:dark", "bolt:cold", "teleTo", "paralyze", "summon:any"] } }]
]);
family("priest", "p", { shape: "person", evil: true, drop: 0.7, hpK: 0.8, dmgK: 0.7, blows: ["hits"], kit: { weapon: "mace", body: "robe" } }, [
  ["fallenacolyte", "fallen acolyte", 4, C3(0.6, 0.55, 0.45), "Once it trimmed the lamps; now it serves the dark that eats them.", { spells: { freq: 4, list: ["scare", "heal"] } }],
  ["gravepriest", "grave priest", 9, C3(0.5, 0.5, 0.45), "It smells of incense and old earth, like a funeral that never ended.", { spells: { freq: 3, list: ["summon:undead", "blind", "heal"] } }],
  ["plaguecleric", "plague cleric", 15, C3(0.55, 0.65, 0.35), "Its blessings bring boils, and it gives them freely.", { blowSet: [["hits", "poison"]], spells: { freq: 3, list: ["ball:poison", "slow", "heal"] } }],
  ["shadowbishop", "shadow bishop", 25, C3(0.35, 0.3, 0.45), "Robes the colour of night, and a crook of black iron.", { res: ["dark"], spells: { freq: 3, list: ["bolt:dark", "summon:undead", "darkness", "paralyze"] } }],
  ["necromancer", "high necromancer", 35, C3(0.45, 0.35, 0.5), "The dead rise to bow as it goes by, and stay risen after.", { res: ["cold", "dark"], hpK: 1.3, spells: { freq: 2, list: ["summon:undead", "ball:dark", "bolt:cold", "drainMana", "teleTo"] } }]
]);

// ---- big folk
family("ogre", "O", { shape: "giant", evil: true, drop: 0.5, hpK: 1.5, dmgK: 1.2, blows: ["hits", "hits"], kit: { weapon: "club" } }, [
  ["ogre", "ogre", 12, C3(0.75, 0.6, 0.45), "Twice your height, three times your appetite, and not fussy about the meat."],
  ["caveogre", "cave ogre", 15, C3(0.6, 0.55, 0.5), "Grey from long years out of the sun, and twice as mean for it.", { pack: [1, 2], hpK: 1.2 }],
  ["ogremage", "ogre mage", 20, C3(0.45, 0.55, 0.85), "A blue-skinned ogre who learned to read, to the sorrow of everyone since.", { spells: { freq: 3, list: ["bolt:cold", "blink", "darkness", "heal"] } }],
  ["ogrechief", "ogre chieftain", 26, C3(0.85, 0.5, 0.35), "It wears a whole bear for a cloak, head and all.", { hpK: 2, drop: 1, kit: { weapon: "greatmaul" }, spells: { freq: 5, list: ["summon:kin"] } }]
]);
family("troll", "T", { shape: "giant", evil: true, regen: true, drop: 0.5, hpK: 1.6, dmgK: 1.1, blows: ["hits", "hits", "bites"], kit: { weapon: "club" } }, [
  ["troll", "stone troll", 10, C3(0.6, 0.6, 0.6), "Hide like weathered rock and a stalactite for a club; miners say it grew from rubble.", { hp: "16d10", ac: 24, exp: 70, r: 2, blows: [["1d10", "hits"], ["1d10", "hits"], ["2d6", "bites"]] }],
  ["mosstroll", "moss troll", 14, C3(0.45, 0.65, 0.35), "Green and damp and very hard to kill; what you cut off it grows back."],
  ["icetroll", "ice troll", 20, C3(0.8, 0.9, 1.0), "Its blood runs cold enough to crack the stone it spills on.", { res: ["cold"], blowSet: ["hits", ["hits", "cold"], "bites"] }],
  ["cavetroll", "cave troll", 24, C3(0.5, 0.45, 0.4), "Broad as a doorway, with a hide as tough as old boot leather.", { hpK: 1.3 }],
  ["oldtroll", "old troll", 32, C3(0.4, 0.4, 0.35), "Lichen grows on it, and it was here before the first stone of the dungeon was cut.", { size: 1.3, hpK: 2.2, kit: { weapon: "greatmaul" } }]
]);
family("giant", "P", { shape: "giant", evil: true, drop: 0.8, hpK: 2, dmgK: 1.3, size: 1.5, blows: ["hits", "hits"], kit: { weapon: "greatmaul" } }, [
  ["hillgiant", "hill giant", 18, C3(0.75, 0.6, 0.45), "It throws boulders the way a child skims pebbles, and with more glee.", { spells: { freq: 5, list: ["arrow"] } }],
  ["frostgiant", "frost giant", 26, C3(0.75, 0.85, 1.0), "Its beard is icicles, and its axe is older than any king.", { res: ["cold"], blowSet: [["hits", "cold"], ["hits", "cold"]], kit: { weapon: "greataxe" } }],
  ["firegiant", "fire giant", 32, C3(1.0, 0.5, 0.3), "Skin like slag cooling on the forge floor, and a sword of red iron.", { res: ["fire"], blowSet: [["hits", "fire"], ["hits", "fire"]], kit: { weapon: "twohander" }, glow: { r: 2, rgb: [1.0, 0.4, 0.15] } }],
  ["stormgiant", "storm giant", 42, C3(0.6, 0.65, 1.0), "Thunder follows it from room to room like a dog at heel.", { res: ["elec"], blowSet: [["hits", "elec"], ["hits", "elec"]], spells: { freq: 4, list: ["bolt:elec", "ball:elec", "teleTo"] } }],
  ["titan", "deep titan", 55, C3(0.9, 0.85, 0.7), "The dungeon, some say, was built around its bed. Nobody has asked it.", { size: 1.8, hpK: 2.3, blowSet: ["hits", "hits", "hits"], spells: { freq: 4, list: ["summon:any", "heal", "teleTo"] }, r: 3 }]
]);

// ---- the dead
family("skeleton", "s", { shape: "skeleton", undead: true, evil: true, cold: true, res: ["cold", "poison"], hpK: 1.0, blows: ["hits"] }, [
  ["skeleton", "bone rattler", 4, C3(0.95, 0.95, 0.85), "Old bones held together by spite, clicking at every step like a loom.", { hp: "4d6", ac: 9, exp: 8, blows: [["1d6", "claws"]] }],
  ["bonearcher", "bone archer", 9, C3(0.85, 0.82, 0.7), "It nocks arrows fletched and tipped with finger bones.", { spells: { freq: 3, list: ["arrow"] } }],
  ["skelknight", "skeleton knight", 16, C3(0.75, 0.75, 0.8), "Rusted plate still hangs on it, every buckle fastened tight, still on watch.", { acK: 1.5, blowSet: ["hits", "hits"] }],
  ["giantskeleton", "giant skeleton", 22, C3(0.9, 0.88, 0.8), "A ribcage you could walk through without stooping.", { size: 1.5, hpK: 1.6, blowSet: ["hits", "hits"] }],
  ["bonecolossus", "bone colossus", 34, C3(0.95, 0.9, 0.8), "A hundred skeletons fused into one, a charnel house that walks.", { size: 1.7, hpK: 1.8, speed: -5, blowSet: ["crushes", "crushes", "hits"], r: 3 }]
]);
family("zombie", "z", { shape: "ghoul", undead: true, evil: true, cold: true, res: ["cold", "poison"], speed: -5, hpK: 1.5, blows: ["claws", "claws"] }, [
  ["shambler", "shambler", 3, C3(0.55, 0.6, 0.45), "It was someone once, with a name and a trade; now it is slow and hungry.", { speed: -10 }],
  ["ghoul", "crypt ghoul", 9, C3(0.6, 0.75, 0.55), "A grey, stooped eater of the dead, that smells you long before it sees you.", { speed: 0, hp: "12d8", ac: 18, exp: 40, r: 2, drop: 0.4, blows: [["1d8", "claws"], ["1d8", "claws"]] }],
  ["rothulk", "rot hulk", 12, C3(0.5, 0.55, 0.35), "Swollen and stitched, and it smells of the grave it climbed out of.", { hpK: 2.2, blowSet: [["crushes", "poison"]] }],
  ["ghast", "ghast", 18, C3(0.7, 0.7, 0.6), "Its touch locks your limbs as stiff as a frozen rope.", { speed: 0, blowSet: [["claws", "paralyze"], "bites"] }],
  ["plaguewalker", "plague walker", 26, C3(0.5, 0.65, 0.3), "Flies follow it in a buzzing cloud, and sickness follows the flies.", { blowSet: [["claws", "poison"], ["claws", "drain:con"]], spells: { freq: 5, list: ["ball:poison"] } }]
]);
family("ghost", "G", { shape: "ghost", undead: true, evil: true, cold: true, invis: true, passWall: true, res: ["cold", "poison"], hpK: 0.8, dmgK: 0.8, erratic: 0.3, blows: ["touches"] }, [
  ["poltergeist", "poltergeist", 4, C3(0.85, 0.85, 0.95), "Things move by themselves, as in any alehouse tale, and then they hit you.", { speed: 20, erratic: 0.6, invis: false }],
  ["moaner", "moaning spirit", 8, C3(0.7, 0.8, 0.9), "A cold breath on your neck, and a long, low wail.", { blowSet: [["wails at", "terrify"]], spells: { freq: 5, list: ["scare", "tport"] } }],
  ["banshee", "keening woman", 16, C3(0.9, 0.85, 0.95), "Her cry is every loss you have ever known, sung back to you.", { speed: 10, blowSet: [["touches", "drainExp"]], spells: { freq: 4, list: ["scare"] } }],
  ["spectre", "spectre", 26, C3(0.6, 0.7, 0.85), "Its hands pass into you, and come out with some of you.", { blowSet: [["touches", "drain:str"], ["touches", "drainExp"]], spells: { freq: 4, list: ["blind", "scare", "bolt:dark"] } }],
  ["dread", "dread", 36, C3(0.35, 0.35, 0.45), "A shape of cold hatred, wrapped in dark worn thin as an old shroud.", { speed: 10, blowSet: [["touches", "blind"], ["touches", "drainExp"]], spells: { freq: 3, list: ["bolt:dark", "darkness", "blind", "slow"] } }],
  ["griefwraith", "grief wraith", 46, C3(0.5, 0.45, 0.65), "It wears the faces of all it ever took, and remembers every one.", { speed: 10, hpK: 1.4, blowSet: [["touches", "drainExp"], ["touches", "drain:wis"], ["touches", "terrify"]], spells: { freq: 3, list: ["ball:dark", "paralyze", "summon:undead"] } }]
]);
family("mummy", "M", { shape: "mummy", undead: true, evil: true, cold: true, res: ["poison"], speed: -5, hpK: 1.8, drop: 0.8, blows: ["hits", "hits"] }, [
  ["wrappeddead", "wrapped dead", 14, C3(0.85, 0.8, 0.6), "Linen and resin, and something inside still keeping watch."],
  ["tombpriest", "mummified priest", 24, C3(0.8, 0.7, 0.5), "It mutters the old rites still, though the lamps it tended are cold.", { spells: { freq: 4, list: ["scare", "summon:undead", "blind"] } }],
  ["tombking", "tomb king", 34, C3(1.0, 0.85, 0.4), "A crown of beaten gold above a face of dust, and a king's pride under both.", { size: 1.2, hpK: 2.4, dropGood: 2, spells: { freq: 4, list: ["summon:undead", "paralyze", "bolt:dark"] } }]
]);
family("vampire", "V", { shape: "vampire", undead: true, evil: true, cold: true, res: ["cold", "poison"], regen: true, drop: 0.9, hpK: 1.4, blows: ["hits", ["bites", "drainExp"]] }, [
  ["bloodthrall", "blood thrall", 20, C3(0.75, 0.6, 0.6), "Pale and eager, and not yet wholly dead."],
  ["vampire", "vampire", 30, C3(0.7, 0.25, 0.3), "Courtly manners, a bow from another age, and a cold and hungry mouth.", { spells: { freq: 3, list: ["scare", "teleTo", "darkness", "heal"] } }],
  ["vampirelord", "vampire lord", 42, C3(0.55, 0.15, 0.25), "It remembers when this dungeon was a palace, and keeps court hours still.", { size: 1.2, hpK: 1.8, speed: 10, dropGood: 2, spells: { freq: 3, list: ["bolt:dark", "paralyze", "summon:kin", "heal"] } }]
]);
family("lich", "L", { shape: "lich", undead: true, evil: true, cold: true, res: ["cold", "poison", "elec"], hpK: 1.3, dmgK: 0.7, drop: 1, dropGood: 1, blows: [["touches", "drainExp"], ["touches", "paralyze"]] }, [
  ["lich", "lich", 38, C3(0.75, 0.7, 0.55), "A sorcerer who would not die, and so was never let rest.", { spells: { freq: 2, list: ["ball:cold", "bolt:dark", "blink", "paralyze", "drainMana", "summon:undead"] } }],
  ["elderlich", "elder lich", 50, C3(0.6, 0.55, 0.75), "Its jewelled skull holds a thousand years of spite, and it keeps the jewels polished.", { size: 1.2, hpK: 1.8, spells: { freq: 2, list: ["ball:dark", "ball:fire", "teleTo", "paralyze", "summon:undead", "heal"] } }]
]);

// ---- spirits, vortices and things that eat light
family("elemental", "E", { shape: "elemental", cold: true, res: ["poison"], hpK: 1.3, blows: ["hits", "hits"] }, [
  ["earthspirit", "earth spirit", 15, C3(0.6, 0.5, 0.35), "To this spirit every wall is a door.", { passWall: true, speed: -5, acK: 1.4 }],
  ["flamespirit", "flame spirit", 18, C3(1.0, 0.55, 0.2), "A dancing column of fire with a face in it, like a hearth late at night.", { res: ["fire", "poison"], blowSet: [["burns", "fire"], ["burns", "fire"]], glow: { r: 4, rgb: [1.0, 0.5, 0.15] }, speed: 10 }],
  ["airspirit", "air spirit", 20, C3(0.85, 0.9, 1.0), "A gust of wind that has made up its mind to stay and hurt you.", { invis: true, speed: 20, erratic: 0.4 }],
  ["waterspirit", "water spirit", 22, C3(0.4, 0.6, 1.0), "Cold water in the shape of a drowning man, still reaching for the bank.", { res: ["cold", "poison", "acid"], blowSet: [["engulfs", "cold"], "hits"] }],
  ["magmaspirit", "magma spirit", 32, C3(1.0, 0.4, 0.15), "It oozes through the walls and leaves them glowing like a smith's iron.", { res: ["fire", "poison"], passWall: true, blowSet: [["burns", "fire"], ["burns", "fire"]], glow: { r: 3, rgb: [1.0, 0.35, 0.1] }, spells: { freq: 5, list: ["bolt:fire"] } }],
  ["stormspirit", "storm spirit", 40, C3(0.7, 0.75, 1.0), "Lightning that has learned to walk, and likes it.", { res: ["elec", "poison"], speed: 10, blowSet: [["shocks", "elec"], ["shocks", "elec"]], glow: { r: 4, rgb: [0.5, 0.6, 1.0] }, spells: { freq: 3, list: ["bolt:elec", "ball:elec"] } }]
]);
family("vortex", "v", { shape: "vortex", cold: true, erratic: 0.6, speed: 10, hpK: 0.7, res: ["poison"], blows: ["engulfs"] }, [
  ["dustdevil", "dust devil", 8, C3(0.75, 0.65, 0.5), "A whirl of grit and dust that scours your eyes raw.", { blowSet: [["engulfs", "blind"]] }],
  ["firevortex", "fire vortex", 18, C3(1.0, 0.5, 0.2), "A spinning furnace, and no smith to tend it.", { res: ["fire", "poison"], blowSet: [["engulfs", "fire"]], spells: { freq: 6, list: ["breath:fire"] }, glow: { r: 3, rgb: [1.0, 0.45, 0.15] } }],
  ["coldvortex", "cold vortex", 20, C3(0.75, 0.9, 1.0), "Snow whirls up out of nowhere, far from any sky.", { res: ["cold", "poison"], blowSet: [["engulfs", "cold"]], spells: { freq: 6, list: ["breath:cold"] } }],
  ["energyvortex", "energy vortex", 24, C3(0.65, 0.65, 1.0), "Blue sparks crackling in a tight spiral, like a blade at the grindstone.", { res: ["elec", "poison"], blowSet: [["engulfs", "elec"]], spells: { freq: 6, list: ["breath:elec"] }, glow: { r: 3, rgb: [0.5, 0.55, 1.0] } }],
  ["voidvortex", "void vortex", 40, C3(0.3, 0.2, 0.45), "A hole in the world, turning slowly, as the Breath of the Founding turned.", { res: ["dark", "poison"], blowSet: [["engulfs", "dark"], ["engulfs", "drainCharges"]], spells: { freq: 5, list: ["breath:dark", "teleTo"] } }]
]);
family("shade", "Y", { shape: "ghost", evil: true, cold: true, res: ["dark"], invis: true, hpK: 0.9, blows: [["touches", "eatLight"]] }, [
  ["shade", "shade", 10, C3(0.3, 0.3, 0.38), "Where it stands your torch burns low, as if the flame were afraid.", { spells: { freq: 5, list: ["darkness"] } }],
  ["lanterneater", "lantern-eater", 20, C3(0.25, 0.22, 0.3), "It gulps at your flame as a drowning man gulps at air.", { blowSet: [["touches", "eatLight"], ["bites", "dark"]], spells: { freq: 4, list: ["darkness", "blind"] } }],
  ["umbralstalker", "umbral stalker", 30, C3(0.2, 0.18, 0.25), "The dark behind you moves when you move, and stops when you stop.", { speed: 10, passWall: true, blowSet: [["claws", "dark"], ["claws", "eatLight"]] }],
  ["darkheart", "heart of darkness", 44, C3(0.15, 0.1, 0.2), "A pulse in the black, slow and patient as the tide.", { still: true, hpK: 2.5, blowSet: [["touches", "drainExp"]], spells: { freq: 2, list: ["ball:dark", "darkness", "summon:kin", "teleTo"] } }]
]);
family("eye", "e", { shape: "eye", still: true, cold: true, hpK: 0.9, acK: 0.6, expK: 1.2, blows: [["gazes at", "paralyze"]] }, [
  ["watcherorb", "watcher orb", 3, C3(0.85, 0.85, 0.7), "A floating eye, and meeting its gaze is a mistake few make twice.", {}],
  ["bloodeye", "blood eye", 8, C3(0.9, 0.3, 0.3), "Red and weeping, it stares, and as it stares it drains you.", { blowSet: [["gazes at", "drainExp"]] }],
  ["stormeye", "storm eye", 16, C3(0.65, 0.7, 1.0), "Lightning flickers behind its lid like a storm behind the hills.", { blowSet: [["gazes at", "elec"]], spells: { freq: 3, list: ["bolt:elec"] } }],
  ["dreadgazer", "dread gazer", 28, C3(0.65, 0.4, 0.75), "A great eye ringed with smaller ones, and every one of them looking at you.", { hpK: 1.6, spells: { freq: 2, list: ["paralyze", "bolt:cold", "bolt:fire", "drainMana", "scare"] } }],
  ["eyeofdeep", "eye of the deep", 42, C3(0.4, 0.75, 0.85), "Something vast looks up through it from far below.", { size: 1.5, hpK: 2.2, spells: { freq: 2, list: ["ball:dark", "teleTo", "paralyze", "summon:any"] } }]
]);
family("mimic", "$", { shape: "mimic", still: true, cold: true, hpK: 1.4, acK: 1.3, expK: 1.4, blows: ["bites", "bites"] }, [
  ["chestmimic", "chest mimic", 8, C3(0.7, 0.5, 0.3), "That chest has teeth, and opinions about who opens it.", { mimic: "gold", drop: 1 }],
  ["potionmimic", "potion mimic", 14, C3(0.6, 0.8, 1.0), "A bottle that would rather drink you.", { mimic: "potion", blowSet: [["bites", "poison"]], spells: { freq: 4, list: ["confuse", "blind", "bolt:cold"] } }],
  ["scrollmimic", "scroll mimic", 18, C3(0.95, 0.9, 0.8), "Reading it would be its notion of a joke, and the joke is on the reader.", { mimic: "scroll", spells: { freq: 3, list: ["confuse", "scare", "bolt:fire", "summon:any"] } }],
  ["gildmimic", "gilded mimic", 28, C3(1.0, 0.85, 0.3), "A heap of gold that has waited a long time for someone like you.", { mimic: "gold", hpK: 2, dropGood: 2, spells: { freq: 3, list: ["ball:acid", "paralyze"] } }]
]);
family("plant", ",", { shape: "plant", still: true, cold: true, hpK: 1.2, dmgK: 1.1, blows: ["lashes"] }, [
  ["creeper", "creeper vine", 3, C3(0.4, 0.65, 0.3), "Vines that move whenever you look away, and never while you watch."],
  ["sporepod", "spore pod", 6, C3(0.75, 0.6, 0.85), "It swells as you come near, and bursts when you come nearer.", { blowSet: [["releases spores at", "confuse"]], spells: { freq: 5, list: ["ball:poison"] } }],
  ["strangler", "strangler vine", 10, C3(0.3, 0.5, 0.25), "It wraps your arms and squeezes, slow as a wet rope drying tight.", { blowSet: ["lashes", "crushes"] }],
  ["bloodroot", "bloodroot", 18, C3(0.75, 0.2, 0.25), "Red tendrils that drink wherever they pierce, and grow back wherever cut.", { blowSet: [["pierces", "drain:con"]], regen: true }],
  ["thornwood", "ancient thornwood", 30, C3(0.45, 0.4, 0.3), "A tree that grew in the dark without the sun, out of spite and bones.", { size: 1.5, hpK: 2.4, blowSet: ["lashes", "lashes", ["pierces", "poison"]] }]
]);
family("arachnid", "x", { shape: "scorpion", animal: true, cold: true, acK: 1.3, blows: ["pinches", ["stings", "poison"]] }, [
  ["cavecrab", "cave crab", 3, C3(0.75, 0.45, 0.35), "Click, click, click, pinch.", { blowSet: ["pinches"] }],
  ["scorpion", "giant scorpion", 9, C3(0.6, 0.45, 0.25), "The tail curls up over its back, and waits."],
  ["lavacrab", "lava crab", 16, C3(1.0, 0.45, 0.2), "Its shell is cooling rock, and the fire shows red through the cracks.", { res: ["fire"], blowSet: [["pinches", "fire"], ["pinches", "fire"]], glow: { r: 2, rgb: [1.0, 0.4, 0.1] } }],
  ["shadowscorpion", "shadow scorpion", 24, C3(0.3, 0.28, 0.35), "Black and quick, and all but invisible by torchlight.", { invis: true, speed: 10 }]
]);

// ---- reptiles, hybrids, horrors
family("reptile", "R", { shape: "lizard", animal: true, hpK: 1.1, blows: ["bites"] }, [
  ["cavelizard", "cave lizard", 2, C3(0.55, 0.6, 0.4), "A pale lizard that licks the damp from the walls and has never seen the sun."],
  ["salamander", "salamander", 6, C3(1.0, 0.5, 0.25), "A little lizard that burns hot to the touch, like a pan left on the coals.", { res: ["fire"], blowSet: [["bites", "fire"]], glow: { r: 2, rgb: [1.0, 0.45, 0.15] } }],
  ["crocodile", "deep crocodile", 10, C3(0.4, 0.5, 0.35), "It lies very still in the black pools, which are never as empty as they look.", { hpK: 1.6, blowSet: ["bites", "crushes"], speed: -5 }],
  ["basilisk", "basilisk", 20, C3(0.5, 0.6, 0.3), "Do not look into its yellow eyes, or you will stand there a long while.", { blowSet: [["gazes at", "paralyze"], "bites"], spells: { freq: 4, list: ["paralyze"] } }],
  ["hydra2", "two-headed hydra", 16, C3(0.5, 0.65, 0.4), "Two heads, forever arguing over which of them bites first.", { shape: "hydra", blowSet: ["bites", "bites"], hpK: 1.6 }],
  ["hydra5", "five-headed hydra", 28, C3(0.45, 0.6, 0.45), "Five heads, and one more for every century it lives, or so the alehouses say.", { shape: "hydra", size: 1.3, regen: true, blowSet: ["bites", "bites", ["bites", "poison"]], hpK: 2, spells: { freq: 5, list: ["breath:poison"] } }],
  ["hydra7", "seven-headed hydra", 40, C3(0.75, 0.4, 0.3), "Seven heads and seven tempers, and one fire between them.", { shape: "hydra", size: 1.5, regen: true, res: ["fire"], blowSet: [["bites", "fire"], ["bites", "fire"], "bites"], hpK: 2.4, spells: { freq: 4, list: ["breath:fire", "scare"] } }]
]);
family("hybrid", "H", { shape: "hybrid", hpK: 1.2, blows: ["hits", "gores"] }, [
  ["harpy", "harpy", 6, C3(0.7, 0.55, 0.45), "A woman's face, a vulture's body, and the manners of neither.", { shape: "bird", speed: 10, erratic: 0.3, blowSet: ["claws", ["claws", "steal"]] }],
  ["goatman", "goat-man", 8, C3(0.6, 0.5, 0.35), "Horned and hooved, it plays a shin-bone pipe whose tune turns your head about.", { evil: true, spells: { freq: 6, list: ["confuse"] } }],
  ["bullman", "bull-man", 20, C3(0.55, 0.35, 0.25), "It lowers its horns and paws the ground, and then it comes.", { evil: true, size: 1.3, hpK: 1.8, blowSet: ["gores", "gores", "hits"] }],
  ["manticore", "manticore", 30, C3(0.85, 0.5, 0.3), "A lion's body and a man's grin, and a tail full of spikes it is glad to share.", { evil: true, size: 1.3, spells: { freq: 3, list: ["arrow"] }, blowSet: ["claws", "claws", ["stings", "poison"]] }],
  ["chimera", "chimera", 36, C3(0.9, 0.6, 0.35), "Three heads, none of them friendly, and one of them on fire.", { evil: true, size: 1.4, hpK: 1.8, res: ["fire"], spells: { freq: 4, list: ["breath:fire"] }, blowSet: ["bites", ["bites", "fire"], "gores"] }]
]);
family("horror", "h", { shape: "horror", evil: true, hpK: 1.3, blows: [["grasps", "confuse"], "bites"] }, [
  ["palecrawler", "pale crawler", 12, C3(0.85, 0.82, 0.8), "Too many joints, and every one of them bends the wrong way.", { speed: 10 }],
  ["mindleech", "mind leech", 18, C3(0.7, 0.5, 0.65), "A soft grey thing that fastens behind your ear and drinks your thoughts.", { blowSet: [["fastens on", "drain:int"]], spells: { freq: 4, list: ["confuse", "drainMana"] } }],
  ["tentaclehorror", "tentacled horror", 24, C3(0.45, 0.55, 0.5), "A knot of grasping arms about a hard, hooked beak.", { blowSet: [["grasps", "paralyze"], ["grasps", "confuse"], "bites"] }],
  ["mawbeast", "maw beast", 32, C3(0.6, 0.3, 0.35), "Mostly mouth. The rest is teeth.", { size: 1.4, hpK: 2, blowSet: ["bites", "bites", "bites"] }],
  ["thingbelow", "thing from below", 45, C3(0.35, 0.45, 0.4), "Your eyes cannot agree on its shape, and you wish they would stop trying.", { size: 1.6, hpK: 2.6, passWall: true, blowSet: [["grasps", "drainExp"], ["grasps", "drain:wis"], "bites"], spells: { freq: 3, list: ["paralyze", "teleTo", "ball:dark", "summon:any"] } }]
]);
family("golem", "W", { shape: "golem", cold: true, res: ["poison"], speed: -5, hpK: 2, acK: 1.6, expK: 0.8, blows: ["hits", "hits"] }, [
  ["claygolem", "clay golem", 10, C3(0.7, 0.55, 0.4), "Shaped by hand and told to stand guard forever, and never told to stop."],
  ["fleshgolem", "flesh golem", 14, C3(0.85, 0.65, 0.6), "Stitched together from many, and angry on behalf of every one.", { speed: 0 }],
  ["stonegolem", "stone golem", 20, C3(0.6, 0.6, 0.6), "A statue of grey granite that has got down off its plinth.", { acK: 2, size: 1.2 }],
  ["irongolem", "iron golem", 30, C3(0.55, 0.6, 0.7), "Its hinges groan as it turns its iron head; no one has oiled it in an age.", { size: 1.3, res: ["poison", "fire", "cold"], spells: { freq: 6, list: ["slow"] } }],
  ["crystalgolem", "crystal golem", 40, C3(0.7, 0.9, 1.0), "Grown with the Ring of Glass, it throws your torchlight back as knives.", { size: 1.3, res: ["poison", "elec", "fire", "cold"], spells: { freq: 4, list: ["blind", "bolt:light"] }, glow: { r: 3, rgb: [0.6, 0.8, 1.0] } }]
]);
family("fiend", "u", { shape: "fiend", evil: true, res: ["fire"], hpK: 1.2, blows: ["claws", ["bites", "fire"]] }, [
  ["imp", "imp", 12, C3(0.9, 0.35, 0.25), "A cackling red thing the size of a cat, with a tail like a carter's whip.", { speed: 10, invis: true, spells: { freq: 3, list: ["blink", "bolt:fire"] } }],
  ["emberimp", "ember imp", 16, C3(1.0, 0.55, 0.25), "It leaves scorched footprints behind it, and worse jokes.", { speed: 10, spells: { freq: 3, list: ["ball:fire", "tport"] }, glow: { r: 2, rgb: [1.0, 0.45, 0.15] } }],
  ["gloomfiend", "gloom fiend", 22, C3(0.4, 0.3, 0.5), "Bat wings, and a voice like a fireplace gone cold.", { res: ["fire", "dark"], spells: { freq: 3, list: ["darkness", "bolt:dark", "scare"] } }],
  ["hornedfiend", "horned fiend", 30, C3(0.7, 0.2, 0.2), "Horns like a ram's, and a halberd of black iron.", { size: 1.3, hpK: 1.8, blowSet: ["gores", "hits", ["bites", "fire"]], spells: { freq: 4, list: ["ball:fire", "summon:kin"] } }],
  ["flayer", "flayer fiend", 38, C3(0.8, 0.45, 0.5), "It wears its victims, and it has an eye on your coat.", { speed: 10, hpK: 1.6, blowSet: ["claws", "claws", ["bites", "drain:con"]], spells: { freq: 3, list: ["paralyze", "teleTo", "bolt:fire"] } }],
  ["nightduke", "night duke", 48, C3(0.45, 0.25, 0.55), "A noble of the pit, crowned with flame, who plays for worlds.", { size: 1.5, hpK: 2.4, res: ["fire", "dark", "poison"], dropGood: 2, spells: { freq: 2, list: ["ball:fire", "ball:dark", "summon:kin", "teleTo", "heal"] } }]
]);
family("drake", "d", { shape: "drake", evil: true, drop: 0.8, hpK: 1.4, blows: ["claws", "bites"] }, [
  ["greenwyrmling", "green wyrmling", 10, C3(0.4, 0.75, 0.35), "A dragon no bigger than a dog, and already as greedy as a moneylender.", { res: ["poison"], spells: { freq: 6, list: ["breath:poison"] } }],
  ["bluewyrmling", "blue wyrmling", 11, C3(0.45, 0.55, 1.0), "Small and quick, and crackling like a fire of pine.", { res: ["elec"], spells: { freq: 6, list: ["breath:elec"] } }],
  ["whitewyrmling", "white wyrmling", 12, C3(0.92, 0.95, 1.0), "Its scales are cold enough to burn the hand that touches them.", { res: ["cold"], spells: { freq: 6, list: ["breath:cold"] } }],
  ["redwyrmling", "red wyrmling", 13, C3(1.0, 0.35, 0.25), "It hisses smoke and sits on a heap of copper coins as if they were gold.", { res: ["fire"], spells: { freq: 6, list: ["breath:fire"] } }],
  ["venomdrake", "venom drake", 24, C3(0.45, 0.7, 0.3), "Green fumes drip from its teeth and pool on the stone.", { res: ["poison"], size: 1.2, spells: { freq: 5, list: ["breath:poison", "scare"] } }],
  ["firedrake", "fire drake", 26, C3(1.0, 0.45, 0.25), "A young dragon with an old temper.", { res: ["fire"], size: 1.2, spells: { freq: 5, list: ["breath:fire", "scare"] } }],
  ["frostdrake", "frost drake", 27, C3(0.8, 0.9, 1.0), "Icicles hang from its jaws like a winter eave.", { res: ["cold"], size: 1.2, spells: { freq: 5, list: ["breath:cold", "scare"] } }],
  ["stormdrake", "storm drake", 28, C3(0.55, 0.6, 1.0), "It rides on a wind of its own making.", { res: ["elec"], size: 1.2, speed: 10, spells: { freq: 5, list: ["breath:elec", "scare"] } }]
]);
family("dragon", "D", { shape: "dragon", evil: true, drop: 1, dropGood: 2, size: 1.8, hpK: 2.0, dmgK: 0.95, r: 3, blows: ["claws", "claws", "bites"] }, [
  ["emberdragon", "ember dragon", 40, C3(1.0, 0.4, 0.2), "Its hoard glows red from the heat of its sleeping.", { res: ["fire"], glow: { r: 3, rgb: [1.0, 0.4, 0.15] }, spells: { freq: 4, list: ["breath:fire", "scare", "slow"] } }],
  ["rimedragon", "rime dragon", 42, C3(0.85, 0.92, 1.0), "Snow falls from the roof of its lair, though no sky was ever above it.", { res: ["cold"], spells: { freq: 4, list: ["breath:cold", "scare", "slow"] } }],
  ["thunderdragon", "thunder dragon", 44, C3(0.55, 0.6, 1.0), "Every beat of its wings is a thunderclap in the stone.", { res: ["elec"], spells: { freq: 4, list: ["breath:elec", "scare", "teleTo"] } }],
  ["plaguedragon", "plague dragon", 46, C3(0.45, 0.65, 0.3), "Its breath rots stone, and what it does to flesh is quicker.", { res: ["poison", "acid"], spells: { freq: 4, list: ["breath:poison", "breath:acid", "scare"] } }],
  ["prismdragon", "prism dragon", 55, C3(0.9, 0.85, 1.0), "Its scales split your torchlight into every colour there is, and keep some back.", { res: ["fire", "cold", "elec", "acid", "poison"], hpK: 2.3, glow: { r: 4, rgb: [0.9, 0.85, 1.0] }, spells: { freq: 3, list: ["breath:fire", "breath:cold", "breath:elec", "breath:acid", "paralyze", "heal"] } }]
]);

family("wisp", "*", { shape: "wisp", cold: true, erratic: 0.5, speed: 10, res: ["poison"], hpK: 0.8, blows: [["shocks", "elec"]] }, [
  ["wisp", "marsh wisp", 8, C3(0.6, 0.8, 1.2), "A drifting ball of cold blue light, a spark gone astray, crackling as it nears.", { res: ["elec", "poison"], r: 3, hp: "6d6", ac: 20, exp: 30, blows: [["2d6", "shocks"]], glow: { r: 4, rgb: [0.35, 0.55, 1.0] } }],
  ["willolantern", "will-o'-lantern", 14, C3(1.0, 0.8, 0.45), "A warm light that bobs ahead of you, always one room further on.", { blowSet: [["burns", "fire"]], glow: { r: 4, rgb: [1.0, 0.7, 0.3] }, spells: { freq: 4, list: ["blink", "confuse"] } }],
  ["ghostlight", "ghost light", 22, C3(0.85, 0.95, 0.9), "A pale glow that makes your eyes water, and then makes them fail.", { invis: false, blowSet: [["touches", "blind"]], glow: { r: 5, rgb: [0.7, 0.9, 0.8] }, spells: { freq: 4, list: ["blind", "tport"] } }],
  ["starwisp", "star wisp", 34, C3(1.0, 1.0, 0.8), "A splinter of starlight, lost a very long way down; Keepers grieve to kill one.", { blowSet: [["burns", "light"], ["shocks", "elec"]], glow: { r: 6, rgb: [1.0, 1.0, 0.8] }, spells: { freq: 3, list: ["bolt:light", "blink"] } }]
]);
family("deadhound", "C", { shape: "canine", undead: true, evil: true, cold: true, res: ["cold", "poison"], speed: 10, pack: [2, 4], hpK: 0.5, dmgK: 0.55, blows: ["bites", "bites"] }, [
  ["bonehound", "bone hound", 14, C3(0.9, 0.88, 0.8), "Rattling ribs and a jaw that never tires, still hunting for a dead master."],
  ["gravehound", "grave hound", 24, C3(0.5, 0.55, 0.45), "It digs where the dead are buried, and finds them.", { blowSet: [["bites", "drainExp"], "bites"] }],
  ["deathhound", "death hound", 36, C3(0.3, 0.25, 0.35), "A black dog with no eyes, which knows all the same where you are.", { invis: true, spells: { freq: 6, list: ["breath:dark"] } }]
]);
family("were", "p", { shape: "person", evil: true, regen: true, hpK: 1.2, blows: ["claws", "bites"] }, [
  ["wererat", "wererat", 8, C3(0.6, 0.5, 0.4), "A sly man with a twitching nose, and a long bald tail he no longer hides.", { shape: "rodent", spells: { freq: 6, list: ["summon:kin"] } }],
  ["werewolf", "werewolf", 18, C3(0.6, 0.55, 0.5), "At dusk it was a man, and it came down here to hide what it becomes.", { shape: "canine", speed: 10, blowSet: ["claws", "claws", "bites"] }],
  ["werebear", "werebear", 26, C3(0.55, 0.4, 0.3), "Huge and brown, and in a terrible mood about the whole business.", { shape: "bear", hpK: 1.8, blowSet: ["claws", "claws", "bites"] }]
]);
family("scalekin", "l", { shape: "scalekin", evil: true, drop: 0.5, blows: ["hits", "bites"], kit: { weapon: "spear", shield: "buckler" } }, [
  ["scalewarrior", "scalekin warrior", 7, C3(0.45, 0.65, 0.4), "A lizard-man of the underground river, with a bone spear and a crest of feathers.", { pack: [2, 4] }],
  ["scaleshaman", "scalekin shaman", 11, C3(0.55, 0.5, 0.75), "It hisses words older than the Lampway, and the torches gutter.", { spells: { freq: 3, list: ["bolt:poison", "heal", "darkness"] }, kit: { weapon: "staffw" } }],
  ["scalechampion", "scalekin champion", 17, C3(0.4, 0.55, 0.35), "Plated in turtle shell, and proud of every scar beneath it.", { hpK: 1.5, kit: { weapon: "trident", shield: "roundshield" }, blowSet: ["hits", "hits", "bites"] }],
  ["scaletyrant", "scalekin tyrant", 27, C3(0.7, 0.45, 0.3), "Old, vast and crowned; it ate the last tyrant, and the court approved.", { size: 1.3, hpK: 2, drop: 1, kit: { weapon: "glaive" }, spells: { freq: 4, list: ["summon:kin", "scare"] } }]
]);
family("sporefolk", "F", { shape: "mushroom", cold: true, res: ["poison"], speed: -5, hpK: 1.1, blows: [["slaps", "confuse"]] }, [
  ["sporeling", "sporeling", 4, C3(0.85, 0.7, 0.55), "A waddling mushroom child that sneezes spores and never says sorry.", { pack: [2, 5] }],
  ["mycoshambler", "myco shambler", 9, C3(0.7, 0.55, 0.75), "A walking toadstool as tall as you are, humming to itself, out of tune.", { blowSet: [["slaps", "poison"], ["slaps", "confuse"]] }],
  ["puffcapelder", "puffcap elder", 15, C3(0.9, 0.4, 0.35), "Red-capped and white-spotted, it rules the damp rooms and dreams for the colony.", { hpK: 1.6, spells: { freq: 3, list: ["ball:poison", "confuse", "summon:kin"] } }]
]);
family("gargoyle", "N", { shape: "fiend", evil: true, cold: true, res: ["poison"], acK: 1.6, hpK: 1.2, blows: ["claws", "claws", "bites"] }, [
  ["gargoyle", "gargoyle", 18, C3(0.55, 0.55, 0.55), "Carved for a roof, it found the cellar more to its taste.", { erratic: 0.2 }],
  ["gargoylelord", "gargoyle lord", 30, C3(0.45, 0.45, 0.5), "It sits so still that you walk right past it, which is what it wants.", { size: 1.3, hpK: 1.6, spells: { freq: 5, list: ["summon:kin", "scare"] } }]
]);
// ---- the named: one of each in a game, at set depths, and they carry something good
family("unique", "@", { unique: true, drop: 1, dropGood: 2, hpK: 2.4, dmgK: 1.15, r: 2, blows: ["hits", "hits"] }, [
  ["whiskers", "Old Whiskers, King of Rats", 3, C3(0.8, 0.7, 0.55), "A rat as big as a dog, with a thimble for a crown; Marla Tunnick sewed with it once.", { shape: "rodent", glyph: "r", animal: true, blowSet: ["bites", ["bites", "poison"]], spells: { freq: 3, list: ["summon:kin"] }, dropGood: 1 }],
  ["fenwick", "Fenwick Gutterking", 5, C3(0.9, 0.7, 0.3), "Self-crowned king of the kobolds, who all owe him money; overthrown eleven times, mostly by himself.", { shape: "goblin", evil: true, kit: { weapon: "morningstar", body: "studded", head: "circlet" }, spells: { freq: 4, list: ["summon:kin", "arrow"] } }],
  ["snag", "Snag the Quick", 6, C3(0.55, 0.85, 0.5), "A goblin who has robbed three kings and all their cooks; the cooks took it worse.", { shape: "goblin", evil: true, speed: 10, kit: { weapon: "dagger", body: "leather" }, blowSet: [["touches", "stealItem"], ["touches", "steal"]], spells: { freq: 4, list: ["blink"] } }],
  ["oldtusk", "Old Tusk", 7, C3(0.5, 0.35, 0.25), "A boar with one eye, a hide of scars, and no fear in him at all.", { shape: "bear", animal: true, blowSet: ["gores", "gores"], speed: 10 }],
  ["bristle", "Mother Bristle", 9, C3(0.55, 0.45, 0.6), "A spider as wide as a cart, ringed by her children, every one of them hungry.", { shape: "spider", animal: true, size: 1.4, blowSet: [["bites", "poison"], ["bites", "paralyze"]], spells: { freq: 3, list: ["summon:kin", "slow"] } }],
  ["varn", "Varn the Flayer", 10, C3(0.7, 0.3, 0.3), "A brigand chief who collects ears, and keeps them on a string.", { shape: "person", evil: true, kit: { weapon: "sabre", body: "chainmail", head: "ironhelm" }, blowSet: ["cuts", "cuts", ["cuts", "terrify"]], spells: { freq: 5, list: ["summon:any"] } }],
  ["lanternthief", "the Lantern Thief", 11, C3(0.3, 0.28, 0.35), "A shadow in a stolen coat, and over its shoulder a sack full of snuffed lights.", { shape: "ghost", invis: true, evil: true, blowSet: [["touches", "eatLight"], ["touches", "stealItem"]], spells: { freq: 3, list: ["darkness", "blink"] } }],
  ["corvane", "Corvane, Crow of the Deep", 12, C3(0.25, 0.25, 0.32), "A crow as tall as a man, that speaks to you in your mother's voice.", { shape: "bird", animal: true, speed: 20, blowSet: [["pecks", "blind"], ["claws", "steal"]], spells: { freq: 3, list: ["summon:kin", "scare"] } }],
  ["vesper", "Sister Vesper", 13, C3(0.55, 0.45, 0.55), "Once she kept the lamps of a temple, and in one night she put them all out.", { shape: "person", evil: true, kit: { weapon: "mace", body: "robe" }, spells: { freq: 2, list: ["darkness", "summon:undead", "bolt:dark", "heal"] } }],
  ["kettlemaw", "Kettlemaw", 15, C3(0.8, 0.6, 0.4), "An ogre cook who wants you for the pot, and has views on the seasoning.", { shape: "giant", evil: true, kit: { weapon: "greatmaul" }, blowSet: ["hits", "hits", "bites"] }],
  ["hollowjack", "Hollow Jack", 17, C3(0.95, 0.65, 0.25), "A scarecrow with a candle burning where its heart should be, and it is lonely.", { shape: "ghost", undead: true, evil: true, passWall: true, glow: { r: 3, rgb: [1.0, 0.6, 0.2] }, blowSet: [["touches", "terrify"], ["burns", "fire"]], spells: { freq: 3, list: ["scare", "bolt:fire", "tport"] } }],
  ["grimsby", "Grimsby Coldhand", 19, C3(0.6, 0.6, 0.75), "A necromancer whose servants are all former apprentices; he still takes pupils.", { shape: "person", evil: true, kit: { weapon: "staffw", body: "robe" }, spells: { freq: 2, list: ["summon:undead", "bolt:cold", "paralyze", "blink"] } }],
  ["brakka", "Brakka Stoneteeth", 21, C3(0.55, 0.55, 0.5), "A troll so old that her teeth have turned to granite.", { shape: "giant", evil: true, regen: true, size: 1.3, kit: { weapon: "club" }, blowSet: ["hits", "hits", "bites"] }],
  ["ysolde", "Ysolde of the Ashes", 23, C3(1.0, 0.5, 0.3), "She burned her own tower down to be free of it, and found nowhere left but down.", { shape: "person", evil: true, res: ["fire"], kit: { weapon: "staffw", body: "robe" }, glow: { r: 3, rgb: [1.0, 0.45, 0.15] }, spells: { freq: 2, list: ["ball:fire", "bolt:fire", "blink", "scare"] } }],
  ["maulwyrm", "the Maul-Wyrm", 25, C3(0.55, 0.45, 0.4), "A worm the width of a corridor, that makes the corridors.", { shape: "worm", animal: true, killWall: true, size: 1.6, speed: -5, blowSet: ["crushes", "bites"] }],
  ["greywidow", "the Grey Widow", 27, C3(0.7, 0.7, 0.75), "Silk hangs from her like a bride's veil, grey with long waiting.", { shape: "spider", animal: true, size: 1.4, invis: true, blowSet: [["bites", "poison"], ["bites", "paralyze"]], spells: { freq: 3, list: ["summon:kin", "slow", "teleTo"] } }],
  ["thessaly", "Thessaly Glass", 29, C3(0.8, 0.9, 1.0), "A mimic that took the shape of a mirror, and then of you.", { shape: "mimic", mimic: "potion", still: true, spells: { freq: 2, list: ["blind", "confuse", "ball:cold", "teleTo"] } }],
  ["ironjaw", "Ironjaw", 31, C3(0.5, 0.55, 0.65), "A golem built to guard a vault that no longer exists, and it guards it still.", { shape: "golem", res: ["poison", "fire", "cold"], size: 1.4, acK: 1.8, speed: -5, blowSet: ["hits", "hits", "crushes"] }],
  ["palebride", "the Pale Bride", 33, C3(0.95, 0.9, 0.9), "In her wedding white still, and still waiting, and still hungry.", { shape: "vampire", undead: true, evil: true, regen: true, blowSet: ["hits", ["bites", "drainExp"]], spells: { freq: 2, list: ["paralyze", "teleTo", "summon:undead", "heal"] } }],
  ["drownedking", "the Drowned King", 35, C3(0.4, 0.6, 0.65), "Weed in his crown and water in his lungs, and a patience that will not end.", { shape: "mummy", undead: true, evil: true, res: ["cold", "poison"], size: 1.2, blowSet: [["hits", "cold"], ["hits", "paralyze"]], spells: { freq: 3, list: ["summon:undead", "ball:cold", "slow"] } }],
  ["rimeheart", "Rimeheart", 37, C3(0.75, 0.9, 1.0), "A frost giant who froze his own heart so that it would stop hurting.", { shape: "giant", evil: true, res: ["cold"], size: 1.6, kit: { weapon: "greataxe" }, blowSet: [["hits", "cold"], ["hits", "cold"], "hits"], spells: { freq: 3, list: ["ball:cold", "breath:cold"] } }],
  ["manymouthed", "the Many-Mouthed", 39, C3(0.6, 0.35, 0.4), "Every mouth whispers a different lie, and all of them at once.", { shape: "horror", evil: true, size: 1.5, blowSet: ["bites", ["bites", "confuse"], ["bites", "drainExp"]], spells: { freq: 2, list: ["confuse", "scare", "summon:any", "ball:dark"] } }],
  ["skarth", "Skarth the Unsleeping", 42, C3(0.7, 0.65, 0.5), "A lich who has not closed his eyes in nine hundred years, for fear of what waits.", { shape: "lich", undead: true, evil: true, res: ["cold", "poison", "elec"], blowSet: [["touches", "drainExp"], ["touches", "paralyze"]], spells: { freq: 2, list: ["ball:cold", "ball:dark", "paralyze", "summon:undead", "teleTo", "heal"] } }],
  ["emberqueen", "the Ember Queen", 45, C3(1.0, 0.35, 0.15), "An old red dragon, oldest of living things, who remembers the first fire.", { shape: "dragon", evil: true, res: ["fire"], size: 2, glow: { r: 4, rgb: [1.0, 0.4, 0.15] }, blowSet: ["claws", "claws", ["bites", "fire"]], spells: { freq: 3, list: ["breath:fire", "scare", "summon:kin"] } }],
  ["ashvane", "Duke Ashvane", 48, C3(0.6, 0.25, 0.4), "A fiend who wagered his kingdom at dice and won yours.", { shape: "fiend", evil: true, res: ["fire", "dark", "poison"], size: 1.6, blowSet: ["hits", ["bites", "fire"], ["claws", "drain:str"]], spells: { freq: 2, list: ["ball:fire", "ball:dark", "summon:kin", "teleTo", "paralyze"] } }]
]);
// The end of the road: deep below lives what eats the light. Killing it wins the game (the dungeon goes on).
family("boss", "&", { unique: true, boss: true, drop: 1, dropGood: 4, hpK: 3.2, dmgK: 1.0, acK: 1.3, r: 1 }, [
  ["morrowgloom", "Morrowgloom, the Lantern-Eater", 50, C3(0.25, 0.2, 0.35), "A darkness older than the stars; your torch shines back at you from a thousand of its eyes.",
    { shape: "horror", evil: true, size: 2.2, speed: 10, res: ["dark", "poison", "cold", "fire"], blowSet: [["engulfs", "eatLight"], ["bites", "dark"], ["grasps", "drainExp"], ["bites", "drain:con"]],
      spells: { freq: 2, list: ["breath:dark", "darkness", "summon:kin", "teleTo", "paralyze", "heal"] } }]
]);
// a unique's kin are its family's kinds near its depth; "summon:kin" for the boss calls shades
FAMILIES.unique = []; FAMILIES.boss = [];
const MON = Object.fromEntries(MONSTERS.map(K => [K.id, K]));
const KIN = { whiskers: "rodent", fenwick: "kobold", snag: "goblin", oldtusk: "beast", bristle: "spider", varn: "brigand", lanternthief: "shade", corvane: "bird", vesper: "priest",
  kettlemaw: "ogre", hollowjack: "ghost", grimsby: "skeleton", brakka: "troll", ysolde: "mage", maulwyrm: "worm", greywidow: "spider", thessaly: "mimic", ironjaw: "golem", palebride: "vampire",
  drownedking: "zombie", rimeheart: "giant", manymouthed: "horror", skarth: "skeleton", emberqueen: "drake", ashvane: "fiend", morrowgloom: "shade" };
for (const K of MONSTERS) if (KIN[K.id]) K.kin = KIN[K.id]; else if (K.fam && !K.town) K.kin = K.fam;
