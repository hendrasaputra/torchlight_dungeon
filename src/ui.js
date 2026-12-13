/* ---------- Torchlight Dungeons: the interface, in HTML over the map (phase 6) ---------- */
// The HUD (status, minimap, target, messages, action bar and hotbar), the side panel's tabs (Character, Pack,
// Book, Journal, Map), dialogs (items, shops, menus) and the title, creation and tombstone screens. Keyboard only:
// the mouse just points (tooltips) and clicks in the panel and dialogs. Drawn lazily: refreshUI() marks it stale and
// the next frame redraws it.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const URLS = new WeakMap();
const pic = (c, cls = "") => `<img class="px ${cls}" src="${URLS.get(c) || (URLS.set(c, c.toDataURL()), URLS.get(c))}" alt="">`;
const itemPic = (it, cls) => pic(itemIcon(it), cls);
const sgn = v => (v > 0 ? "+" : "") + v;
let uiDirty = true, panelOn = store.get("panel") !== "0", tab = "char", panelFocus = false, psel = 0, dlg = null, tipFor = null;
const refreshUI = () => { uiDirty = true; };

/* ---------- items: quality colours and the item card ---------- */
// The colour frame shows what you know of an item: red cursed, blue magical, purple special, gold artifact,
// grey a kind you have not identified, white plain.
function quality(it){
  if (it.k === "gold") return "plain";
  const K = ITEM[it.k], sum = (it.tohit || 0) + (it.todam || 0) + (it.toac || 0);
  if (it.art && (it.id || it.sense)) return "art";
  if (it.cursed && (it.id || it.sense === "cursed")) return "cursed";
  if (it.sense === "special" || (it.id && it.ego)) return "ego";
  if (it.sense === "magical" || (it.id && (sum > 0 || it.pval > 0))) return "magic";
  if (K.flavoured && !kindKnown(K, player.know)) return "unknown";
  return "plain";
}
const avgDice = s => { if (!s) return 0; const [n, d] = s.split("d").map(Number); return n * (d + 1) / 2; };
function itemNumbers(it){   // what you can see of it: base numbers always, bonuses once identified
  const K = ITEM[it.k], o = {};
  if (K.dice && K.cat !== "ammo") o.dmg = avgDice(K.dice);
  if (K.ac !== undefined) o.ac = K.ac + (it.id && it.toac || 0);
  if (it.id && (K.dice || K.mult)){ o.hit = it.tohit || 0; o.dam = it.todam || 0; }
  return o;
}
const slotFor = K => K.slot === "ring" ? (player.eq.ring1 ? "ring1" : "ring1") : K.slot;
function card(it, compare = true){
  const K = ITEM[it.k], q = quality(it), A = it.art ? ARTIFACT[it.art] : null, P = itemPowers(it), known = kindKnown(K, player.know);
  const rows = [], n = itemNumbers(it), worn = compare && K.slot ? player.eq[slotFor(K)] : null, w = worn && worn !== it ? itemNumbers(worn) : null;
  const cmp = (k, v, fmt = x => x) => { let d = ""; if (w && w[k] !== undefined && v !== w[k]){ const g = v > w[k]; d = ` <i class="${g ? "up" : "down"}">${g ? "▲" : "▼"} ${fmt(Math.abs(v - w[k]))}</i>`; } return d; };
  if (K.dice && K.cat !== "ammo") rows.push(["Damage", K.dice + (K.cat === "dart" ? " thrown" : "") + cmp("dmg", n.dmg, x => x.toFixed(1))]);
  if (K.dice && K.cat === "ammo") rows.push(["Damage", K.dice + " × launcher"]);
  if (K.mult) rows.push(["Multiplier", "×" + K.mult]);
  if (n.hit !== undefined && (n.hit || n.dam)) rows.push(["To hit / damage", sign(n.hit) + " / " + sign(n.dam) + cmp("hit", n.hit) ]);
  if (n.ac !== undefined) rows.push(["Armour", n.ac + cmp("ac", n.ac)]);
  if (K.radius) rows.push(["Light radius", (A && A.radius) || K.radius]);
  if (it.fuel !== undefined) rows.push(["Fuel", it.fuel + " turns"]);
  if (it.charges !== undefined && it.id) rows.push(["Charges", it.charges]);
  if (K.food) rows.push(["Nourishment", K.food >= 3000 ? "a meal" : K.food >= 1500 ? "a snack" : "a bite"]);
  rows.push(["Weight", (Math.round(itemWeight(it) * 10) / 10) + " lb"]);
  const lines = [];
  if (K.effect) lines.push(known ? "It " + EFFECT_TEXT[K.effect] + "." : "You do not know what it does" + (player.know.tried[K.id] ? " (tried)." : "."));
  if (it.id || A){
    if (P.brand) lines.push("It " + { fire: "burns", cold: "freezes", elec: "shocks" }[P.brand] + " your foes.");
    if (P.slay) lines.push("Deadly against " + { animal: "animals", undead: "the undead", evil: "evil" }[P.slay] + ".");
    if (P.res.length) lines.push("Protects you from " + [...new Set(P.res)].join(", ") + ".");
    for (const [k, v] of Object.entries(P.stats)) lines.push(sign(v) + " " + STAT_NAMES[k] + ".");
    if (P.speed) lines.push(sign(P.speed) + " speed.");
    if (P.stealth) lines.push("+" + P.stealth + " stealth.");
    if (P.freeAct) lines.push("Keeps you from being put to sleep or paralysed.");
    if (P.seeInv) lines.push("Lets you see invisible things.");
    if (P.regen) lines.push("Speeds your healing.");
    if (P.slowDigest) lines.push("You need less food.");
    if (it.cursed) lines.push("It is cursed.");
  } else if ((K.dice || K.ac !== undefined || K.mult) && K.cat !== "dart") lines.push(it.sense ? "You feel it is " + it.sense + "." : "Its quality is unknown.");
  if (K.cat === "book") lines.push("Holds " + SPELLS.filter(S => bookOf(S) === K.id).map(S => S.name).join(", ") + ".");
  if (A) lines.push(A.desc, LORE_PAGES["a-" + it.art].text.split(/(?<=\.) /)[0]);   // where it comes from, the first line of its Lore page
  else if (it.ego && it.id && EGO_LORE[it.ego]) lines.push(EGO_LORE[it.ego]);
  if (BOOK_LORE[K.id]) lines.push(BOOK_LORE[K.id]);
  if (K.cat === "tome") lines.push("A book of lore, not magic. Reading it adds a page to your Lore." + (player.lore["t-" + K.id.slice(1)] ? " You have read it." : ""));
  if (K.desc) lines.push(K.desc);
  const kind = K.slot ? SLOT_NAMES[slotFor(K)] : { potion: "Potion", scroll: "Scroll", food: "Food", mushroom: "Mushroom", wand: "Wand", staff: "Staff", rod: "Rod", ammo: "Ammunition", dart: "Thrown", flask: "Oil", book: "Spell book", tome: "Lore book" }[K.cat] || "";
  const art = itemArt(it);
  return `<div class="card q-${q}">${art ? `<img class="plate" src="lore/art/web/${art}.jpg" alt="" loading="lazy" onerror="this.remove()">` : ""}<div class="ct">${itemPic(it, "big")}<div><b>${esc(cap(nameOf(it)))}</b><small>${kind}${worn && worn !== it ? " · compared with what you wear" : ""}</small></div></div>
    ${rows.map(([a, b]) => `<p><span>${a}</span><span>${b}</span></p>`).join("")}${lines.length ? "<hr>" + lines.map(s => `<div class="ln">${esc(s)}</div>`).join("") : ""}</div>`;
}
function spellCard(S){
  const C = cls(), lv = spellLevel(S, C), knows = player.spells.includes(S.id);
  return `<div class="card"><div class="ct">${pic(spellPic(S), "big")}<div><b>${esc(S.name)}</b><small>${S.realm === "holy" ? "Prayer" : "Spell"} · ${esc(ITEM[bookOf(S)].name)}</small></div></div>
    <p><span>Level</span><span>${lv}</span></p><p><span>Mana</span><span>${S.mana}</span></p><p><span>Failure</span><span>${spellFail(S, player)}%</span></p>
    <hr><div class="ln">${esc(cap(S.desc))}.</div>${knows ? "" : `<div class="ln dim">${player.lvl >= lv ? "You can study it" + (books().has(bookOf(S)) ? "." : " once you carry its book.") : "Learned at level " + lv + "."}</div>`}</div>`;
}
const SPELL_PICS = new Map();
const spellPic = S => memo(SPELL_PICS, SR + S.id, () => spellIcon(S, ELEM_RGB[S.elem] || (S.realm === "holy" ? [1, 0.88, 0.5] : [0.75, 0.6, 1])));
function showTip(html, el){
  const t = $("tip"); t.innerHTML = html; t.hidden = false;
  const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
  let x = r.left - w - 10; if (x < 8) x = r.right + 10; if (x + w > innerWidth - 8) x = Math.max(8, innerWidth - w - 8);
  t.style.left = x + "px"; t.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top - 10)) + "px";
}
const hideTip = () => { $("tip").hidden = true; tipFor = null; };
// Tooltips for everything drawn with data-r: each holds a function that returns its card.
function bindTips(root, cards){
  root.querySelectorAll("[data-r]").forEach(el => { const f = cards[+el.dataset.r]; el.onmouseenter = () => { tipFor = el; showTip(f(), el); }; el.onmouseleave = hideTip; });
}

/* ---------- monster recall: what you have learned about a kind, in words ---------- */
const andList = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const ELEM_WORD = { fire: "fire", cold: "frost", elec: "lightning", acid: "acid", poison: "poison", dark: "darkness", light: "light", arcane: "force" };
const BLOW_WORD = { poison: "poisons", confuse: "confuses", blind: "blinds", paralyze: "paralyses", terrify: "terrifies", fire: "burns", cold: "freezes", elec: "shocks", acid: "corrodes",
  dark: "darkens", light: "dazzles", steal: "steals gold", stealItem: "steals items", drainExp: "drains experience", drainCharges: "drains wands", eatFood: "eats food", eatLight: "eats light" };
function spellWord(S){ const [k, a] = S.split(":");
  return { blink: "blink", tport: "teleport away", teleTo: "pull you to it", heal: "heal itself", haste: "haste itself", blind: "blind you", confuse: "confuse you", scare: "terrify you", slow: "slow you",
    paralyze: "paralyse you", darkness: "make darkness", drainMana: "drain your mana", arrow: "fire missiles", bolt: ELEM_WORD[a] + " bolts", ball: ELEM_WORD[a] + " balls", breath: "breathe " + ELEM_WORD[a],
    summon: "summon " + ({ kin: "its kin", undead: "the undead", any: "monsters" })[a] }[k]; }
function recall(K){
  const l = LORE[K.id] || { seen: 0, kills: 0, deaths: 0, blows: [], spells: [], res: [] }, out = [];
  out.push(K.town ? "Lives in the town." : "Found from " + feet(K.depth) + " ft" + (K.unique ? "; there is only one." : "."));
  if (l.seen){ const story = K.unique ? LORE_PAGES["u-" + K.id] && LORE_PAGES["u-" + K.id].text : FAMILY_LORE[K.fam]; if (story) out.push(story); }
  if (l.seen >= 2){
    const sp = K.speed; out.push(sp >= 20 ? "Very fast." : sp >= 10 ? "Fast." : sp <= -10 ? "Slow." : sp < 0 ? "A little slow." : "Normal speed.");
    const f = [K.pack && "hunts in packs", K.breed && "multiplies", K.invis && "is invisible", K.passWall && "passes through walls", K.killWall && "tunnels through rock", K.still && "never moves",
      K.erratic && "moves erratically", K.regen && "heals quickly", K.glow && "gives off light", K.cold && "has no body heat", K.mimic && "poses as treasure"].filter(Boolean);
    if (f.length) out.push(cap(andList(f)) + ".");
  }
  const bl = K.blows.map(([dice, verb, fx], i) => l.blows[i] ? verb + (l.blows[i] >= 4 ? " " + dice : "") + (fx ? " (" + (BLOW_WORD[fx] || "drains " + STAT_NAMES[fx.slice(6)].toLowerCase()) + ")" : "") : null).filter(Boolean);
  if (bl.length) out.push("Attacks: " + andList(bl) + ".");
  if (l.spells.length) out.push("Can " + andList(l.spells.map(spellWord)) + ".");
  if (l.res.length) out.push("Resists " + andList(l.res.map(e => ELEM_WORD[e])) + ".");
  if (l.kills) out.push("Slain " + l.kills + (l.kills > 1 ? " times" : " time") + (l.kills >= 3 ? "; about " + Math.round(avgDice(K.hp)) + " hit points" : "") + (player && player.lvl ? "; worth " + Math.round(K.exp * K.depth / player.lvl) + " exp to you now." : "."));
  if (l.deaths) out.push("It has killed " + l.deaths + " of your characters.");
  return out;
}

/* ---------- the HUD ---------- */
// Sister Ilvane's next step (phase 12), or the one key hint that matters now; keys in [brackets] become key caps.
function tutHtml(){
  const S = tutStep(), caps = s => esc(s).replace(/\[([^\]]+)\]/g, "<kbd>$1</kbd>");
  if (S) return `<div class="next"><b>Sister Ilvane</b>${caps(S.text(player, keySet))}</div>`;
  const h = hintText(); return h ? `<div class="hint">${caps(h)}</div>` : "";
}
const healthWord = m => m.hp >= m.mhp ? "unhurt" : m.hp > m.mhp * 0.6 ? "wounded" : m.hp > m.mhp * 0.25 ? "badly wounded" : "almost dead";
function bar(label, v, max, cls){ return `<div class="meter ${cls}"><span>${label}<b>${v} / ${max}</b></span><i><s style="width:${Math.max(0, Math.min(100, 100 * v / max))}%"></s></i></div>`; }
function drawHud(){
  const p = player, lt = p.eq.light;
  const food = p.food < 0 ? "Starving" : p.food < 500 ? "Fainting" : p.food < 1000 ? "Weak" : p.food < 2000 ? "Hungry" : "";
  const T0 = p.t, chips = [[T0.fast, "Fast", "good"], [T0.hero, "Hero", "good"], [T0.berserk, "Berserk", "good"], [T0.bless, "Blessed", "good"], [T0.protEvil, "Warded", "good"],
    [T0.resFire, "Res. heat", "good"], [T0.resCold, "Res. cold", "good"], [T0.seeInv, "True sight", "good"], [T0.poison, "Poisoned", "bad"], [T0.confused, "Confused", "bad"], [T0.blind, "Blind", "bad"], [T0.asleep, "Asleep", "bad"],
    [T0.afraid, "Afraid", "bad"], [T0.paralyzed, "Paralysed", "bad"], [T0.slow, "Slowed", "bad"],
    [p.flame, p.flame && "Carrying a flame", "good"], [depth > 0 && p.rings, depth > 0 && p.rings && "Ring light " + Math.round(p.rings[ringKey(depth)]), depth > 0 && p.rings && p.rings[ringKey(depth)] >= 50 ? "good" : "bad"],
    [T0.cut, "Bleeding", "bad"], [T0.stun, "Stunned", "bad"], [T0.halluc, "Seeing things", "bad"], [p.food >= 10000, "Full", "good"],
    [p.bonus.burden, "Burdened", "bad"], [food, food, "bad"], [p.recall, "Recall", "good"]].filter(c => c[0]);
  const xpNext = expNeeded(p, p.lvl + 1), xpPrev = p.lvl > 1 ? expNeeded(p, p.lvl) : 0;
  $("status").innerHTML = `<div class="who">${pic(heroImage(), "face")}<div><b>${esc(p.name)}</b><small>Level ${p.lvl} ${esc(titleOf(p))}</small></div></div>
    ${bar("Health", Math.max(0, p.hp), p.mhp, p.hp < p.mhp * 0.3 ? "hp low" : "hp")}${p.mmana ? bar("Mana", p.mana, p.mmana, "mp") : ""}
    <div class="meter xp"><i><s style="width:${100 * (p.exp - xpPrev) / (xpNext - xpPrev)}%"></s></i></div>
    <div class="facts clock"><span>${clockOf(p.turns).text}</span><span>${clockOf(p.turns).part}</span></div>
    <div class="facts"><span>${depth ? feet(depth) + " ft" : "Town · " + (isDay() ? "day" : "night")}</span><span class="${!lt || lt.fuel < 500 ? "bad" : ""}">${lt ? (lt.fuel !== undefined ? "🔥 " + lt.fuel : "🔥 steady") : "No light"}</span><span class="gold">● ${p.gold}</span></div>
    <div class="chips">${chips.map(([v, s, c]) => `<em class="${c}">${s}${typeof v === "number" && s !== "Burdened" ? " " + v : ""}</em>`).join("")}</div>
    ${tutHtml()}`;
  tutCheck();
  // the target
  const tg = target && mons.includes(target) && sensed(target) ? target : null;
  $("target").hidden = !tg;
  if (tg) $("target").innerHTML = `<div class="ct">${pic(creatureImage(looksLike(tg)), "big")}<div><b>${esc(cap(looksLike(tg).name))}</b><small>${healthWord(tg)}${tg.sleep > 0 ? ", asleep" : ""}${tg.afraid ? ", afraid" : ""} · ${dist(tg.x, tg.y, player.x, player.y)} away</small></div></div>
    <div class="meter hp"><i><s style="width:${100 * Math.max(0, tg.hp) / tg.mhp}%"></s></i></div><div class="ln">${esc(looksLike(tg).desc)}</div>${recall(looksLike(tg)).slice(1, 4).map(s => `<div class="ln dim">${esc(s)}</div>`).join("")}`;
  // messages: this turn's bright, older ones fading
  const fresh = msgs.length, last = log.slice(-LOG_LINES);
  if (moreAt !== null) $("log").innerHTML = msgs.slice(moreAt, moreAt + LOG_LINES - 1).map(s => `<div class="new">${esc(s)}</div>`).join("") + `<div class="more">-more-</div>`;
  else $("log").innerHTML = last.map((s, k) => `<div class="${k >= last.length - fresh ? "new" : ""}" style="opacity:${k >= last.length - fresh ? 1 : 0.35 + 0.1 * k}">${esc(s)}</div>`).join("");
  drawBar();
  $("prompt").hidden = !aiming; if (aiming) $("prompt").textContent = aimText;
}
// The action bar: the four smart keys and Stairs, then the hotbar 1 to 0.
function drawBar(){
  const cards = [], r = f => (cards.push(f), cards.length - 1), p = player;
  const S = readySpell(), pot = bestPotion(), here = itemsAt(p.x, p.y), t = L.tiles[idx(p.x, p.y)];
  const grab = here.length ? itemPic(here[0].it) : t === T.DOWN || t === T.UP ? `<span class="glyph">${t === T.DOWN ? "▼" : "▲"}</span>` : t === T.SHOP ? `<span class="glyph">⌂</span>` : `<span class="glyph dim">✋</span>`;
  const slot = (key, inner, label, ref, cls = "") => `<div class="slot ${cls}" data-key="${key}" ${ref !== undefined ? `data-r="${ref}"` : ""}><span class="k">${esc(key)}</span>${inner}${label ? `<span class="n">${label}</span>` : ""}</div>`;
  const onStairs = t === T.DOWN || t === T.UP, knowStairs = onStairs || mem.some((v, i) => v && (L.tiles[i] === T.DOWN || L.tiles[i] === T.UP));
  let h = `<div class="acts">`;
  h += slot("A", p.eq.weapon ? itemPic(p.eq.weapon) : `<span class="glyph">✊</span>`, "Attack", p.eq.weapon ? r(() => card(p.eq.weapon, false)) : undefined);
  h += S ? slot("S", pic(spellPic(S)), S.mana + " mp", r(() => spellCard(S)), p.mana < S.mana ? "off" : "") : slot("S", `<span class="glyph dim">✦</span>`, cls().realm ? "Spell" : "", undefined, "off");
  h += slot("D", pot ? itemPic(pot) : `<span class="glyph dim">♥</span>`, pot ? "×" + pot.n : "Drink", pot ? r(() => card(pot)) : undefined, pot ? "" : "off");
  h += slot("W", grab, "Grab", here.length ? r(() => card(here[0].it)) : undefined);
  h += slot("<>", `<span class="glyph${knowStairs ? "" : " dim"}">${onStairs ? (t === T.DOWN ? "▼" : "▲") : "⇅"}</span>`, "Stairs", undefined, knowStairs ? "" : "off") + `</div><div class="hot">`;
  for (let k = 0; k < 10; k++){
    const e = p.hot[k], key = String((k + 1) % 10);
    if (!e){ h += slot(key, "", ""); continue; }
    if (e.spell){ const Sp = SPELL[e.spell]; h += slot(key, pic(spellPic(Sp)), Sp.mana + " mp", r(() => spellCard(Sp)), p.mana < Sp.mana ? "off" : ""); continue; }
    const it = p.inv.find(o => o.k === e.k), n = p.inv.filter(o => o.k === e.k).reduce((s, o) => s + o.n, 0);
    h += slot(key, itemPic(it || { k: e.k, n: 1 }), n ? (n > 1 ? "×" + n : "") : "0", it ? r(() => card(it)) : undefined, it ? "" : "off");
  }
  $("bar").innerHTML = h + "</div>";
  bindTips($("bar"), cards);
  $("bar").querySelectorAll("[data-key]").forEach(el => el.onclick = () => pressSlot(el.dataset.key));
  // the tools: what has no other way in by mouse or touch (each names its key)
  const tool = (key, glyph, label) => `<div class="tool" data-key="${key}" title="${label} (${key === " " ? "Space" : key})">${glyph}<small>${label}</small></div>`;
  $("tools").innerHTML = tool("Esc", "☰", "Menu") + tool("P", "▤", "Panel") + (knownSpells().length > 1 ? tool("Q", "✦", "Next spell") : "") + tool(" ", "⌛", "Wait") + (depth === 0 ? tool("R", "☾", "Rest") : "")
    + ([1, 2, 3, 4, 6, 7, 8, 9].some(d => closable(player.x + DIRS[d][0], player.y + DIRS[d][1])) ? tool("X", "▯", "Close") : "") + (again ? tool("N", "↻", "Again") : "") + tool("L", "◉", "Look");
  $("tools").querySelectorAll("[data-key]").forEach(el => el.onclick = () => pressSlot(el.dataset.key));
}
// A click or tap on the action bar or the tools: the same as its key.
function pressSlot(k){
  walk = null; if (state !== "play" || dlg) return;
  if (moreAt !== null) return nextMore();
  const t0 = player.turns;
  if (/^[0-9]$/.test(k)) useHot((+k + 9) % 10);
  else ({ A: attackKey, S: spellKey, D: drinkKey, W: grabKey, "<>": stairsButton, Q: () => nextSpell(1), " ": () => act(waitAndSearch), R: rest, L: look, P: togglePanel, Esc: menuDialog, X: closeKey, N: doAgain })[k]();
  if (player.turns !== t0 && k !== "N") again = () => pressSlot(k);
  refreshUI();
}
// The Stairs button (the < and > keys' way in by mouse or touch): on a staircase, take it; elsewhere walk to the nearest
// one you know of, asking up or down when you know of both.
function stairsButton(){
  const t = L.tiles[idx(player.x, player.y)];
  if (t === T.DOWN || t === T.UP) return act(() => takeStairs(t === T.DOWN));
  const ways = [[T.DOWN, "▼ Stairs down"], [T.UP, "▲ Stairs up"]].map(([k, label]) => ({ k, label, p: stairsPath(k) })).filter(w => w.p);
  if (ways.length < 2) return headFor(ways.length ? ways[0].k : [T.DOWN, T.UP].find(k => mem.some((v, i) => v && L.tiles[i] === k)) || T.DOWN);
  openDialog({ title: "Which stairs?", side: false, cols: [ways.map(w => ({ label: w.label, right: w.p.length + " steps", select: () => { closeDialog(); headFor(w.k); refreshUI(); } }))] });
}

/* ---------- the side panel ---------- */
const TABS = [["char", "Character", "C"], ["pack", "Pack", "I"], ["book", "Book", "B"], ["journal", "Journal", "J"], ["lore", "Lore", "K"], ["map", "Map", "M"]];
// a plate from the illustrated lore, linking to its page there; it removes itself if the picture cannot load
const plate = (art, page) => art ? `<a class="plate" href="lore/${page}.html" target="_blank" rel="noopener" title="Open the illustrated lore"><img src="lore/art/web/${art}.jpg" alt="" loading="lazy" onerror="this.parentNode.remove()"></a>` : "";
const loreDialog = P => openDialog({ title: P.title, head: plate(pageArt(P), LORE_SITE[P.sec]) + `<p class="lore">${esc(P.text)}</p>`, cols: [[{ label: "Close", select: () => { closeDialog(); } }]], side: false, onBack: closeDialog });
const beastDialog = K => openDialog({ title: cap(K.name), head: plate(monsterArt(K), "08-bestiary") + `<p class="lore">${esc([K.desc, ...recall(K)].join(" "))}</p>`, cols: [[{ label: "Close", select: () => { closeDialog(); } }]], side: false, onBack: closeDialog });
let panelSel = [], jpick = false;   // jpick: the journal has a creature picked (its arrows scroll until then)   // what the arrow keys move through on this tab: { el index, open() }
function drawPanel(){
  const A = $("panel"); A.hidden = !panelOn; if (!panelOn) return;
  $("tabs").innerHTML = TABS.map(([id, name, k]) => `<b class="${id === tab ? "on" : ""}" data-tab="${id}">${name}<small>${k}</small></b>`).join("") + `<b class="shut" title="Close the panel (P)">×<small>P</small></b>`;
  $("tabs").querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; psel = 0; refreshUI(); });
  $("tabs").querySelector(".shut").onclick = togglePanel;   // shown on a phone, where the panel covers the map
  const cards = [], r = f => (cards.push(f), cards.length - 1), sel = [], p = player, body = $("tab");
  const selectable = (open, cardFn) => { sel.push({ open, cardFn }); return `data-s="${sel.length - 1}"`; };
  const slotEl = (it, label, open, extra = "") => it ? `<div class="slot q-${quality(it)}" data-r="${r(() => card(it, extra !== "worn"))}" ${selectable(open, () => card(it, extra !== "worn"))}>${itemPic(it)}${it.n > 1 ? `<span class="n">${it.n}</span>` : ""}</div>`
    : `<div class="slot empty" ${selectable(open, null)}><span class="lab">${label}</span></div>`;
  let h = "";
  if (tab === "char"){
    const R = race(), C = cls(), b = p.bonus, xpNext = expNeeded(p, p.lvl + 1);
    const eq = s => slotEl(p.eq[s], SLOT_NAMES[s], p.eq[s] ? () => itemDialog(p.eq[s], s) : () => wearDialog(s), "worn");
    h += `<div class="who"><div class="lv"><b>${p.lvl}</b>Level</div><div><div class="name">${esc(p.name)}</div><div class="sub">${R.name} ${C.name} · ${esc(titleOf(p))}</div></div></div>
      ${bar("Experience", Math.floor(p.exp), xpNext, "xp")}${bar("Health", Math.max(0, p.hp), p.mhp, "hp")}${p.mmana ? bar("Mana", p.mana, p.mmana, "mp") : ""}
      <div class="doll"><div class="col">${["head", "neck", "body", "cloak"].map(eq).join("")}</div><div class="dmid">${pic(doll(dollLook(p), 64), "hero")}</div><div class="col">${["light", "shield", "hands", "feet"].map(eq).join("")}</div></div>
      <div class="row4">${["weapon", "bow", "ring1", "ring2"].map(eq).join("")}</div>
      <h3>Attributes</h3><div class="stats">${STATS.map(k => `<span>${STAT_NAMES[k]}<b>${p.stats[k]}${p.stats[k] !== p.base[k] ? `<i class="${p.stats[k] > p.base[k] ? "up" : "down"}">${sign(p.stats[k] - p.base[k])}</i>` : ""}</b></span>`).join("")}</div>
      <h3>Combat</h3><div class="stats"><span>Armour<b>${armour()}</b></span><span>Speed<b>${sign(p.speed)}</b></span><span>Weapon<b>${weaponDice()}</b></span><span>To hit / dam<b>${sign(b.hit)} / ${sign(b.dam)}</b></span>
        <span>Infravision<b>${infra() ? infra() * 10 + " ft" : "none"}</b></span><span>Light<b>${lightRadius()}</b></span></div>
      ${b.res.size ? `<div class="ln">Resists ${[...b.res].join(", ")}.</div>` : ""}
      <h3>Skills</h3><div class="stats">${SKILLS.map(k => { const v = skillOf(p, k) + (k === "stealth" ? b.stealth : k === "search" ? b.search : 0); return `<span>${SKILL_NAMES[k]}<b>${k === "stealth" ? stealthWord(v) : skillWord(v)}</b></span>`; }).join("")}</div>
      <h3>The rings of light</h3>${[...CAGE_RINGS, "unlit"].map(k => bar(cap(ringName(k)).replace(/^The /, ""), Math.round(p.rings[k]), 100, p.rings[k] >= 50 ? "ring" : "hp low")).join("")}
      <div class="ln">${p.lastLamp ? "The Last Lamp burns." : "The Last Lamp is gone."} ${p.cage ? "The cage is finished." : ""} ${["", "Lanternhollow's lamps fail at night.", "Lanternhollow is afraid: two shops empty, the rest shut at dusk."][townShade(p.rings)]}${p.offerings ? " Flames given to the Eternal Lamp: " + p.offerings + "." : ""}${p.flamesSold ? " Flames sold: " + p.flamesSold + "." : ""}</div>
      <div class="ln dim">Deepest ${feet(p.maxDepth)} ft · ${p.kills} kills · ${clockOf(p.turns).text} (${p.turns} turns) · exp penalty +${R.xp + C.xp}%</div>`;
  } else if (tab === "pack"){
    const wt = totalWeight(), capW = capacity();
    h += `<div class="meter ${wt > capW ? "hp low" : "wt"}"><span>Pack ${p.inv.length} / 22<b>${Math.round(wt)} / ${capW} lb</b></span><i><s style="width:${Math.min(100, 100 * wt / capW)}%"></s></i></div><div class="grid">`;
    for (let k = 0; k < 22; k++){ const it = p.inv[k]; h += slotEl(it, "", it ? () => itemDialog(it) : () => {}); }
    h += `</div><div class="ln dim">Gold ${p.gold}. <span class="keys">Enter</span><span class="taps">Tap</span> on an item to use, wear, drop or put it on the hotbar.</div>`;
  } else if (tab === "book"){
    const C = cls();
    if (!C.realm) h += `<div class="ln">A ${C.name} knows no magic.</div>`;
    else {
      const have = books(), ready = readySpell();
      h += `<div class="ln dim">Mana ${p.mana} / ${p.mmana}. Enter readies a ${realmWord()} for S, or studies one you can learn.</div>`;
      for (let b = 1; b <= 4; b++){
        const bk = (C.realm === "holy" ? "hbook" : "abook") + b, list = SPELLS.filter(S => S.realm === C.realm && bookOf(S) === bk && spellLevel(S, C) <= 50);
        if (!list.length) continue;
        h += `<h3>${esc(ITEM[bk].name)}${have.has(bk) ? "" : " <small>(not carried)</small>"}</h3>`;
        for (const S of list){
          const knows = p.spells.includes(S.id), can = !knows && learnable(p, have).includes(S);
          h += `<div class="spell ${knows ? "" : "off"} ${ready === S ? "ready" : ""}" data-r="${r(() => spellCard(S))}" ${selectable(() => spellDialog(S), () => spellCard(S))}>${pic(spellPic(S))}<span>${esc(S.name)}${can ? " <em>study</em>" : ""}</span><small>${knows ? S.mana + " mp · " + spellFail(S, p) + "%" : "level " + spellLevel(S, C)}</small></div>`;
        }
      }
    }
  } else if (tab === "journal"){
    h += `<h3>Messages</h3><div class="msgs">${log.slice(-80).reverse().map(s => `<div>${esc(s)}</div>`).join("")}</div>`;
    const met = MONSTERS.filter(K => LORE[K.id] && LORE[K.id].seen).sort((a, b) => a.depth - b.depth);
    h += `<h3>Creatures you know (${met.length} of ${MONSTERS.length})</h3>${met.length ? `<div class="ln dim">Click one, or pick it with ← → and Enter, to see its plate from the lore.</div>` : ""}${met.map(K => `<div class="beast" ${selectable(() => beastDialog(K), null)}>${pic(creatureImage(K))}<div><b class="${K.unique ? "gold" : ""}">${esc(cap(K.name))}</b><div class="ln">${esc(K.desc)}</div>${recall(K).map(s => `<div class="ln dim">${esc(s)}</div>`).join("")}</div></div>`).join("")}`;
    const known = ITEMS.filter(K => K.flavoured && p.know.known[K.id]);
    h += `<h3>Kinds you have identified (${known.length})</h3><div class="ln">${known.map(K => esc(K.name)).join(", ") || "None yet."}</div>`;
  } else if (tab === "lore"){
    const pages = Object.values(LORE_PAGES), have = pages.filter(P => p.lore[P.id]);
    h += `<div class="ln dim">${have.length} of ${pages.length} pages. They open as you reach new rings, meet the named, find artifacts and read the books you find below.</div><div class="ln"><a class="lorelink" href="lore/" target="_blank" rel="noopener">The whole lore, with its illustrations ›</a></div>`;
    for (const [sec, title] of Object.entries(LORE_SECTIONS)){
      const all = pages.filter(P => P.sec === sec), got = all.filter(P => p.lore[P.id]);
      h += `<h3>${title} <small>${got.length} / ${all.length}</small></h3>`;
      for (const P of got) h += `<div class="spell page" ${selectable(() => loreDialog(P), null)}><span>${esc(P.title)}</span><small>read</small></div>`;
      if (got.length < all.length) h += `<div class="ln dim">${all.length - got.length} still to find.</div>`;
    }
  } else if (tab === "map"){
    h += `<canvas id="bigmap"></canvas><div class="ln dim">${depth ? feet(depth) + " ft" : "Lanternhollow"}. <b style="color:#9fd8ff">▲</b> stairs up, <b style="color:#f0c040">▼</b> stairs down; blue: items; red: monsters you sense.</div>`;
    h += `<div class="ln dim"><span class="keys">Click</span><span class="taps">Tap</span> a place you know to walk there. <span class="keys">&lt; and &gt; walk to the nearest stairs.</span></div>`;
  }
  body.innerHTML = h; bindTips(body, cards);
  panelSel = sel; psel = Math.min(psel, Math.max(0, sel.length - 1));
  body.querySelectorAll("[data-s]").forEach(el => el.onclick = () => { psel = +el.dataset.s; sel[psel].open(); });
  if (panelFocus && sel.length && (tab !== "journal" || jpick)){ const el = body.querySelector(`[data-s="${psel}"]`); if (el){ el.classList.add("sel"); el.scrollIntoView({ block: "nearest" }); if (sel[psel].cardFn) showTip(sel[psel].cardFn(), el); else hideTip(); } }
  A.classList.toggle("focus", panelFocus);
  if (tab === "map") drawBigMap();
}
function drawBigMap(){ const c = $("bigmap"); if (!c || !L) return; const w = $("tab").clientWidth - 4, s = Math.max(1, Math.floor(w / L.w)); c.width = L.w * s; c.height = L.h * s; drawMinimap(c, s, false); c.onclick = mapWalk; }
// A click or tap on a map walks you to that place, if you know a way there.
function mapWalk(e){ const at = mapCell(e.currentTarget, e); if (!at || state !== "play" || dlg) return; if (!mem[idx(at[0], at[1])]) return; walkTo(at[0], at[1]); refreshUI(); }
function openTab(id){
  tutNote(id);
  if (!panelOn){ panelOn = true; store.set("panel", "1"); }
  if (panelFocus && tab === id){ panelFocus = false; hideTip(); }
  else { if (tab !== id) psel = 0, jpick = false; tab = id; panelFocus = id !== "map"; }
  refreshUI();
}
function togglePanel(){ panelOn = !panelOn; panelFocus = false; store.set("panel", panelOn ? "1" : "0"); hideTip(); refreshUI(); }
function panelKey(e){
  const k = e.key, cols = tab === "pack" ? 6 : tab === "char" ? 1 : 1, n = panelSel.length;
  if (k === "Escape"){ panelFocus = false; hideTip(); refreshUI(); return true; }
  if (tab === "journal" && (k === "ArrowUp" || k === "ArrowDown")){ $("tab").scrollBy(0, k === "ArrowUp" ? -60 : 60); return true; }
  if (!n) return false;
  if (tab === "journal" && !jpick){ if (k !== "ArrowLeft" && k !== "ArrowRight") return false; jpick = true; refreshUI(); return true; }   // ← → start picking a creature
  const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[k];
  if (mv){ psel = Math.max(0, Math.min(n - 1, psel + mv)); refreshUI(); return true; }
  if (k === "Enter" || k === " "){ panelSel[psel].open(); return true; }
  return false;
}

/* ---------- dialogs ---------- */
// d: { title, note, cols: [[row]], c, at, onBack, side }. A row: { label, icon, right, item, spell, select, adjust, off }.
function openDialog(d){ d.c = d.c || 0; d.at = d.at || d.cols.map(() => 0); d.at = d.at.map((a, i) => Math.min(a, Math.max(0, d.cols[i].length - 1))); dlg = d; hideTip(); drawDialog(); }
function closeDialog(){ dlg = null; $("dlg").hidden = true; hideTip(); refreshUI(); }
function drawDialog(){
  const d = dlg, el = $("dlg"); if (!d){ el.hidden = true; return; }
  el.hidden = false;
  const sel = d.cols[d.c][d.at[d.c]];
  el.innerHTML = `<div class="box ${d.wide ? "wide" : ""}"><h2>${esc(d.title)}${d.noEsc ? "" : `<b class="x" title="Back (Esc)">×</b>`}</h2>${d.head || ""}<div class="cols">${d.cols.map((rows, ci) => `<div class="list">${d.heads ? `<h3>${esc(d.heads[ci])}</h3>` : ""}${rows.map((r, ri) =>
    `<div class="row ${ci === d.c && ri === d.at[ci] ? "sel" : ""} ${r.off ? "off" : ""} ${r.item ? "q-" + quality(r.item) : ""}" data-c="${ci}" data-i="${ri}">${r.item ? itemPic(r.item) : r.spell ? pic(spellPic(r.spell)) : r.icon || ""}<span>${r.html || esc(r.label)}</span>${r.right !== undefined ? `<small>${esc(r.right)}</small>` : ""}</div>`).join("") || `<div class="row off"><span>${esc(d.empty || "Nothing.")}</span></div>`}</div>`).join("")}
    ${d.side !== false ? `<div class="side">${sel && sel.item ? card(sel.item) : sel && sel.spell ? spellCard(sel.spell) : d.sideHtml || ""}</div>` : ""}</div>
    <div class="note">${esc(d.note || "")}${d.note ? " · " : ""}<span class="keys">↑↓ choose${d.cols.length > 1 ? " · ←→ switch" : ""} · Enter select${d.noEsc ? "" : " · Esc back"}</span><span class="taps">Tap to choose${d.noEsc ? "" : " · × or outside to go back"}</span></div></div>`;
  const back = el.querySelector(".x"); if (back) back.onclick = () => dialogKey({ key: "Escape" });   // the close button: Esc
  el.querySelectorAll(".row[data-i]").forEach(r => r.onclick = () => { d.c = +r.dataset.c; d.at[d.c] = +r.dataset.i; const row = d.cols[d.c][d.at[d.c]]; if (row && row.select && !row.off) row.select(); else drawDialog(); });
  const s = el.querySelector(".row.sel"); if (s) s.scrollIntoView({ block: "nearest" });
}
function dialogKey(e){
  const d = dlg, rows = d.cols[d.c], k = e.key;
  if (k === "Escape"){ d.onBack ? d.onBack() : closeDialog(); return; }
  if (k === "ArrowUp" || k === "ArrowDown"){ if (rows.length) d.at[d.c] = (d.at[d.c] + (k === "ArrowUp" ? rows.length - 1 : 1)) % rows.length; return drawDialog(); }
  if (k === "ArrowLeft" || k === "ArrowRight"){
    const row = rows[d.at[d.c]];
    if (row && row.adjust){ row.adjust(k === "ArrowLeft" ? -1 : 1); return dlg === d && drawDialog(); }
    if (d.cols.length > 1){ d.c = (d.c + 1) % d.cols.length; return drawDialog(); }
    return;
  }
  if (k === "Enter" || k === " "){ const row = rows[d.at[d.c]]; if (row && row.select && !row.off) row.select(); }
}
function chooseItem(title, filter, fn, none = "You have nothing suitable."){
  const rows = player.inv.filter(it => filter(it)).map(it => ({ item: it, label: cap(nameOf(it)), select: () => { closeDialog(); fn(it); } }));
  for (const sl of SLOTS){ const it = player.eq[sl]; if (it && filter(it)) rows.push({ item: it, label: cap(nameOf(it)), right: SLOT_NAMES[sl], select: () => { closeDialog(); fn(it); } }); }
  if (!rows.length){ msgs = []; say(none); refreshUI(); return; }
  openDialog({ title, cols: [rows] });
}
const VERB_LABEL = { eat: "Eat", quaff: "Drink", read: "Read", fuel: "Fill lantern", use: "Use", fire: "Fire", wield: "Wear", throw: "Throw", drop: "Drop" };
function itemDialog(it, slot){
  const K = ITEM[it.k], rows = [], go = fn => () => { closeDialog(); fn(); };
  if (slot) rows.push({ label: "Take off", select: go(() => act(() => takeOff(slot))) });
  else for (const [how, label] of verbsFor(it)){
    if (how === "inspect") continue;
    rows.push({ label, select: go(() => how === "throw" ? throwItem(it) : how === "fire" ? fireAmmo(it) : act(() => useItem(it, how))) });
  }
  const hk = player.hot.findIndex(e => e && e.k === it.k), usable = ["potion", "scroll", "food", "mushroom", "wand", "staff", "rod", "flask", "dart", "ammo"].includes(K.cat);
  if (usable && hk < 0 && !slot){ const free = player.hot.indexOf(null); if (free >= 0) rows.push({ label: "Put on hotbar (" + ((free + 1) % 10) + ")", select: () => { player.hot[free] = { k: it.k }; closeDialog(); } }); }
  if (hk >= 0) rows.push({ label: "Take off the hotbar", select: () => { player.hot[hk] = null; closeDialog(); } });
  rows.push({ label: "Back", select: closeDialog });
  openDialog({ title: cap(nameOf(it)), cols: [rows], sideHtml: card(it, !slot) });
}
function wearDialog(slot){   // an empty equipment slot: what in the pack could go there?
  const fits = it => { const s = ITEM[it.k].slot; return s && (s === slot || (s === "ring" && slot.startsWith("ring"))); };
  chooseItem("Wear on " + SLOT_NAMES[slot].toLowerCase(), it => player.inv.includes(it) && fits(it), it => act(() => wear(it)), "You have nothing to wear there.");
}
function spellDialog(S){
  const knows = player.spells.includes(S.id), can = !knows && learnable(player, books()).includes(S), rows = [];
  if (can) rows.push({ label: cls().realm === "holy" ? "Pray to be granted a prayer" : "Study this spell", select: () => { closeDialog(); study(S); } });
  if (knows){
    rows.push({ label: "Cast now", select: () => { closeDialog(); castSpell(S, true); } });
    rows.push({ label: "Ready it for S", select: () => { player.ready = S.id; closeDialog(); } });
    const hk = player.hot.findIndex(e => e && e.spell === S.id), free = player.hot.indexOf(null);
    if (hk >= 0) rows.push({ label: "Take off the hotbar", select: () => { player.hot[hk] = null; closeDialog(); } });
    else if (free >= 0) rows.push({ label: "Put on hotbar (" + ((free + 1) % 10) + ")", select: () => { player.hot[free] = { spell: S.id }; closeDialog(); } });
  }
  rows.push({ label: "Back", select: closeDialog });
  openDialog({ title: S.name, cols: [rows], sideHtml: spellCard(S) });
}
function castDialog(){   // Classic keys: m / p
  tutNote("readied");
  const known = SPELLS.filter(S => player.spells.includes(S.id));
  if (!known.length){ msgs = []; say("You have not learned any " + realmWord() + "s yet."); return refreshUI(); }
  openDialog({ title: (cls().realm === "holy" ? "Pray" : "Cast") + " · mana " + player.mana + "/" + player.mmana, cols: [known.map(S => ({ spell: S, label: S.name, right: S.mana + " mp " + spellFail(S, player) + "%", select: () => { closeDialog(); castSpell(S, false); } }))] });
}
function studyDialog(can){ openDialog({ title: "Study which spell?", cols: [can.map(S => ({ spell: S, label: S.name, right: "level " + spellLevel(S, cls()), select: () => { closeDialog(); study(S); } }))] }); }

/* ---------- shops ---------- */
let shopNow = -1, haggleNo = false;   // haggleNo: this keeper has turned you down once this visit
// Phase 13: as the cage fails, two keepers leave and the rest shutter at dusk; a flame you carry can go to the
// Eternal Lamp (the Temple) or be sold to the Lantern Guild (through the General Store).
const DARK_HELLO = ["Have you seen the nights? Black as a coal sack.", "We close early these days. You understand.", "The lamps fail a little sooner every night.", "Do something about the dark, would you? You're paid to."];
function openShop(i){
  if (i === HOME) return homeDialog(0, [0, 0]);
  const S = SHOPS[i], shade = townShade(player.rings); msgs = [];
  if (shade >= 2 && (i === 1 || i === 5)){ say("The " + S.name + " stands empty and dark: " + S.keeper + " has packed up and left Lanternhollow."); return; }
  if (shade >= 2 && !isDay()){ say("The shutters of the " + S.name + " are down. No one unbars a door after dark now."); return; }
  sfx("shop");
  const open = () => { say("You enter the " + S.name + ". " + S.keeper + ": \"" + rng.pick(shade ? DARK_HELLO : S.hello) + "\""); shopNow = i; haggleNo = false; shopDialog(i, 0, [0, 0]); };
  const k = player.flame;
  if (!k || (i !== 3 && i !== 0)) return open();
  const done = msg => { player.flame = null; closeDialog(); msgs = []; say(msg); open(); };
  openDialog({ title: i === 3 ? "The Eternal Lamp" : "The Lantern Guild's counter", side: false, onBack: () => { closeDialog(); open(); },
    head: `<p class="lore">${i === 3 ? "Sister Ilvane sees the flame in your light and holds out her hands, as she has done for every delver who ever came back. Given to the Eternal Lamp, it makes the temple stronger: Word of Recall comes faster, and her healing costs less."
      : "Odda leans over the counter. \"The Lantern Guild pays well for a shrine's flame, dear, and never asks where it came from. Nobody likes the answer.\""} It is a flame of ${esc(ringName(k))}.</p>`,
    cols: [[i === 3 ? { label: "Give the flame to the Eternal Lamp", select: () => { player.offerings = (player.offerings || 0) + 1; sfx("light"); done("The flame joins the Eternal Lamp, and the old fire stands a little taller."); } }
      : { label: "Sell the flame", right: flamePrice(k) + " gold", select: () => { player.gold += flamePrice(k); player.flamesSold = (player.flamesSold || 0) + 1; sfx("gold"); done("The Lantern Guild pays you " + flamePrice(k) + " gold for the flame."); } },
      { label: "Keep it", select: () => { closeDialog(); open(); } }]] });
}
// Walking into a shrine: relight it, or take its flame. Walking into the Last Lamp: leave it, or end the world.
function shrineDialog(i){
  const t = L.tiles[i], p = player;
  if (t === T.LASTLAMP){
    const sure = () => openDialog({ title: "Take the Last Lamp?", side: false, onBack: closeDialog, head: `<p class="lore">Take it, and Morrowgloom breaks loose, and every light in the world goes out, hearth and star alike. There is no coming back from this.</p>`,
      cols: [[{ label: "No, leave it burning", select: closeDialog }, { label: "Yes, take it", select: () => { closeDialog(); act(() => { takeLastLamp(); return true; }); } }]] });
    return openDialog({ title: "The Last Lamp", side: false, onBack: closeDialog,
      head: `<p class="lore">A great crystal, taller than you, blazing alone in the raw rock. The last Keepers lit it ere they left, and while it burns, Morrowgloom cannot leave the Pit. ${p.cage ? "Around it, the shrines of the Unlit Ring burn again, as Caedra meant them to." : "Relight the cold shrines of the Unlit Ring around it, and the cage will be finished at last."}</p>`,
      cols: [[{ label: "Leave it burning", select: closeDialog }, { label: "Take the Last Lamp", right: "frees Morrowgloom", select: sure }]] });
  }
  const k = ringHere(), lit = t === T.SHRINE_LIT, rows = [];
  if (lit){
    const can = !!p.eq.light && lightRadius() > 0 && !p.flame;
    rows.push({ label: "Take its flame into your light", right: "dims the ring", off: !can, select: () => { closeDialog(); act(() => { takeFlame(i); return true; }); } });
  } else {
    const oil = p.inv.find(it => ITEM[it.k].cat === "flask"), S = knownSpells().find(S => (S.fx === "refuel" || S.fx === "lightArea") && p.mana >= S.mana);
    rows.push({ label: "Pour in a flask of oil", off: !oil, select: () => { closeDialog(); act(() => { takeOne(oil); lightShrine(i, "from your oil"); return true; }); } });
    rows.push({ label: S ? (S.realm === "holy" ? "Pray " : "Cast ") + S.name : "Pray or cast a light", right: S ? S.mana + " mana" : "Tend the Flame, Sacred Light, Kindle", off: !S,
      select: () => { closeDialog(); act(() => { p.mana -= S.mana; lightShrine(i, "at your word"); return true; }); } });
    rows.push({ label: "Light it from the flame you carry", off: !p.flame, select: () => { closeDialog(); act(() => { p.flame = null; lightShrine(i, "from the flame you carried"); return true; }); } });
  }
  rows.push({ label: "Leave it", select: closeDialog });
  openDialog({ title: lit ? "A burning shrine" : "A cold shrine", side: false, onBack: closeDialog, cols: [rows],
    head: `<p class="lore">${lit ? "Its flame has burned here longer than anyone remembers, and the dark of this ring lies still beneath it." : "Its bowl is cold, and soot-black, and dry. Every shrine lit holds the dark a little further down."} ${esc(cap(ringName(k)))} burns at ${Math.round(p.rings[k])} of 100.</p>` });
}
function shopDialog(i, c, at){
  const S = SHOPS[i], stock = shops[i].stock, cha = player.stats.cha;
  const buyRows = stock.map(it => ({ item: it, html: esc(cap(shopName(it))), right: shopPrice(i, it) + " g", off: shopPrice(i, it) > player.gold, select: () => haggle(i, it, true, 0) }));
  const sellRows = player.inv.map(it => ({ item: it, label: cap(nameOf(it)), right: !shopBuys(S, it) ? "–" : it.id && kindKnown(ITEM[it.k], player.know) ? sellPrice(it, S, cha) + " g" : "? g", select: () => haggle(i, it, false, 1) }));
  openDialog({ title: S.name + " · " + S.keeper, wide: true, heads: ["Buy", "Sell"], cols: [buyRows, sellRows], c, at, empty: "Nothing here.",
    head: `<div class="shopline"><span class="gold">● ${player.gold} gold</span><span>${esc(msgs.slice(-1)[0] || "")}</span></div>`, note: "Prices are for one · selling tells you what a thing is" });
}

// Your home: what you leave here stays, whole stacks at a time, for as long as the character lives.
function homeDialog(c, at){
  const p = player, back = c2 => homeDialog(c2, dlg.at);
  const keep = it => { msgs = []; const same = p.home.find(o => sameItem(o, it));
    if (!same && p.home.length >= HOME_SIZE) say("There is no more room at home."); else { p.inv.splice(p.inv.indexOf(it), 1); if (same) same.n += it.n; else p.home.push(it); say("You leave " + nameOf(it) + " at home."); recalc(); } back(0); };
  const take = it => { msgs = []; const n = it.n; if (!carry(it)) say("You have no room in your pack."); else { p.home.splice(p.home.indexOf(it), 1); say("You take " + nameOf({ ...it, n }) + "."); recalc(); } back(1); };
  openDialog({ title: "Your home", wide: true, heads: ["Leave here", "Take"], c, at, empty: "Nothing.",
    cols: [p.inv.map(it => ({ item: it, label: cap(nameOf(it)), select: () => keep(it) })), p.home.map(it => ({ item: it, label: cap(nameOf(it)), select: () => take(it) }))],
    head: `<div class="shopline"><span>${esc(msgs.slice(-1)[0] || "A small house off the street, yours while you live. " + p.home.length + " of " + HOME_SIZE + " shelves used.")}</span></div>`, note: "Whole stacks move at once" });
}
// With the haggling option on (and a keeper still willing), buying or selling first asks: the price as it stands, or a try.
function haggle(i, it, buying, c){
  const at = dlg.at, S = SHOPS[i], done = f => { buying ? buy(i, it, f) : sell(i, it, f); shopDialog(i, c, at); };
  const known = buying || (it.id && kindKnown(ITEM[it.k], player.know));
  if (!opt("haggle") || haggleNo || !known || (buying ? shopPrice(i, it) > player.gold : !shopBuys(S, it) || sellPrice(it, S, player.stats.cha) <= 0)) return done(0);
  const ask = buying ? shopPrice(i, it) : sellPrice(it, S, player.stats.cha), offer = buying ? Math.max(1, Math.round(ask * (1 - HAGGLE))) : Math.floor(ask * (1 + HAGGLE));
  if (offer === ask) return done(0);   // too cheap to haggle over
  const tryIt = () => {
    if (rng.chance(haggleChance(S, player.stats.cha))){ msgs = []; say(S.keeper + ": \"Fine. " + offer + " it is, and you've robbed me.\""); return done(HAGGLE); }
    haggleNo = true; msgs = []; say(S.keeper + ": \"" + ask + ", and not a copper " + (buying ? "less" : "more") + ".\""); shopDialog(i, c, at);
  };
  openDialog({ title: (buying ? "Buy " : "Sell ") + shopName({ ...it, n: 1 }), side: false, onBack: () => shopDialog(i, c, at),
    head: `<p class="lore">${esc(S.keeper)} ${buying ? "asks" : "offers"} ${ask} gold. Haggle, and you may get ${offer}, or a keeper who will not haggle again this visit.</p>`,
    cols: [[{ label: (buying ? "Pay " : "Take ") + ask + " gold", select: () => done(0) }, { label: "Haggle for " + offer + " gold", right: Math.round(100 * haggleChance(S, player.stats.cha)) + "%", select: tryIt },
      { label: "Never mind", select: () => shopDialog(i, c, at) }]] });
}

/* ---------- the menu and help ---------- */
const KEYSETS = { modern: "Modern (arrows + A S D W)", original: "Classic (Moria letters)", roguelike: "Roguelike (hjkl)" };
function menuDialog(){
  const rows = [
    { label: "Resume", select: closeDialog },
    { label: "Characters", right: "continue or start", select: slotDialog },
    { label: "Keys", right: KEYSETS[keySet] + "  ‹ ›", adjust: d => { const ks = Object.keys(KEYSETS); keySet = ks[(ks.indexOf(keySet) + ks.length + d) % ks.length]; store.set("keymap", keySet); menuDialog(); }, select: () => rows[2].adjust(1) },
    { label: "Side panel", right: (panelOn ? "Shown" : "Hidden") + " (P)", select: () => { togglePanel(); menuDialog(); } },
    { label: "Help", select: helpDialog },
    { label: "Detail", right: ["", "Standard", "Fine", "Finest"][DETAIL] + "  ‹ ›", adjust: d => { DETAIL = (DETAIL + d + 2) % 3 + 1; store.set("detail", DETAIL); renderLayout(); menuDialog(); }, select: () => rows[5].adjust(1) },
    { label: "Sound", right: (audio.muted ? "Off" : "On") + "  ‹ ›", adjust: () => { audio.toggleMute(); menuDialog(); }, select: () => { audio.toggleMute(); menuDialog(); } },
    { label: "Music", right: (audio.musicOn ? "On" : "Off") + "  ‹ ›", adjust: () => { audio.toggleMusic(); menuDialog(); }, select: () => { audio.toggleMusic(); menuDialog(); } },
    ...Object.entries(OPTIONS).map(([k, label]) => ({ label, right: (opt(k) ? "On" : "Off") + "  ‹ ›", adjust: () => { setOpt(k, !opt(k)); renderLayout(); menuDialog(); }, select: () => { setOpt(k, !opt(k)); renderLayout(); menuDialog(); } })),
    { label: "Guidance for new delvers", right: (guidanceOn() ? "On" : "Off") + "  ‹ ›", adjust: () => { setGuidance(!guidanceOn()); menuDialog(); }, select: () => { setGuidance(!guidanceOn()); menuDialog(); } },
    { label: "Hall of fame", select: fameDialog },
    { label: "The illustrated lore", right: "opens in a new tab", select: () => window.open("lore/", "_blank", "noopener") },
    ...(state === "play" && depth === 0 ? [{ label: "Retire from delving", right: "ends this game", select: () => openDialog({ title: "Retire from delving?", side: false, onBack: menuDialog,
      head: `<p class="lore">You leave Lanternhollow for good, alive. ${player.gold >= 50000 || (player.flamesSold || 0) >= 5 ? "With your fortune, the alehouses will call it a rich retirement, and envy you." : "The Deep will go on without you, as it went on before."}</p>`,
      cols: [[{ label: "No, keep delving", select: menuDialog }, { label: "Yes, retire", select: () => { closeDialog(); retire(); } }]] }) }] : []),
    ...(state === "play" ? [{ label: "Export this character to a file", select: () => { closeDialog(); exportSave(); } }, { label: "Character dump", right: "a text file", select: () => { closeDialog(); download(player.name + ".txt", characterDump()); } },
      { label: "Save and quit", select: () => { saveGame(); closeDialog(); toTitle(); } }] : [])
  ];
  openDialog({ title: state === "play" ? "Paused" : "Menu", cols: [rows], side: false, note: state === "play" ? "Your game saves itself as you play" : "", at: dlg && dlg.title.match(/Paused|Menu/) ? dlg.at : [0] });
}
// The three save slots: continue a character, or start one in an empty slot.
function slotDialog(){
  saveGame();
  const info = [1, 2, 3].map(slotInfo);
  const rows = info.map((s, k) => ({ label: "Slot " + (k + 1) + ": " + (s || "empty"), right: !s ? "New character" : k + 1 === slot && state === "play" ? "Playing" : /^unreadable/.test(s) ? "" : "Continue",
    off: /^unreadable/.test(s), select: () => { closeDialog(); if (!s){ newSlot = k + 1; startCreate(); } else if (!(k + 1 === slot && state === "play")) loadGame(k + 1); } }));
  rows.push({ label: "Import a character from a file", select: () => { closeDialog(); importSave(); } });
  if (info.some(Boolean)) rows.push({ label: "Erase a character", select: eraseDialog });
  openDialog({ title: "Characters", cols: [rows], side: false, onBack: closeDialog, note: "Each slot holds one character; death erases it" });
}
function eraseDialog(){
  const rows = [1, 2, 3].map(n => [n, slotInfo(n)]).filter(([, s]) => s).map(([n, s]) => ({ label: "Slot " + n + ": " + s, select: () => openDialog({ title: "Erase slot " + n + " for good?", side: false, onBack: slotDialog,
    cols: [[{ label: "No, keep it", select: slotDialog }, { label: "Yes, erase it", select: () => { store.del(slotKey(n)); store.del(dyingKey(n)); if (n === slot && state === "play"){ slot = 0; closeDialog(); toTitle(); } else slotDialog(); } }]] }) }));
  openDialog({ title: "Erase which character?", cols: [rows], side: false, onBack: slotDialog });
}
// On death, with gold enough: pay to have your soul called back, or let go. There is no Esc: you must choose.
function soulDialog(price, twist){
  const p = player, where = depth ? "at " + depthName(depth) : "in the town";
  openDialog({ title: "Your soul slips away", side: false, onBack: () => {}, noEsc: true,
    head: (twist ? `<p class="lore gold">${esc(twist)}</p>` : "") + `<p class="lore">Killed by ${esc(killer)} ${where}. Your spark of the First Fire rises towards the stars, but the Eternal Lamp in Lanternhollow still holds a thread of it, and Sister Ilvane has not let go. She can call you back to the temple for <b class="gold">${price} gold</b>. You have ${p.gold}. Each time it costs more.</p>`,
    cols: [[{ label: "Restore my soul", right: price + " gold", off: p.gold < price, select: () => { closeDialog(); restoreSoul(price); } }, { label: "Let go", right: "the hall of fame", select: () => { closeDialog(); bury(); } }]],
    note: "Your save waits on your answer: letting go erases it" });
}
function noteDialog(title, text){ openDialog({ title, head: `<p>${esc(text)}</p>`, cols: [[{ label: "OK", select: closeDialog }]], side: false }); }
function fameDialog(){
  const rows = scores.list.map(s => ({ label: s.score + "  " + (s.name || "") + ", level " + s.lvl + " " + (s.cls || ""), right: s.dump ? "dump" : "", off: !s.dump, select: () => download((s.name || "character") + ".txt", s.dump) }));
  openDialog({ title: "Hall of fame", cols: [rows.length ? rows : [{ label: "No one yet.", off: true }]], side: false, onBack: menuDialog, note: "Choose one to save its character dump" });
}
function helpDialog(){
  const modern = [["Arrow keys", "move; into a monster attacks, into a door opens"], ["Two arrows", "move diagonally (or numpad, Home, End, PgUp, PgDn)"], ["Shift + arrow", "run"],
    ["A", "attack the target: melee, or fire / throw if it is further"], ["S", "cast the readied spell"], ["D", "drink the best-fitting healing potion"], ["W", "grab: pick up, stairs, shop"], ["<  >", "take the stairs; elsewhere walk to the nearest ones you know (the Stairs button)"],
    ["Q / Shift+Q", "ready the next / previous spell"], ["E", "eat"], ["R", "rest (in town only)"], ["F", "refill your lantern, or a fresh torch"], ["Tab / Shift+Tab", "next / previous target"],
    ["Space", "wait a turn and search"], ["X", "close a door next to you, or jam a closed one with an iron spike"], ["N or Enter", "do the last command again"], ["T", "dig in a direction (walking into rubble or a vein digs it)"], ["1 to 0", "use a hotbar slot"], ["I C B J K M", "Pack, Character, Book, Journal, Lore, Map"], ["P", "show or hide the panel"], ["L", "look"], ["Esc", "close, or the menu"]];
  const ro = keySet === "roguelike";
  const classic = [[ro ? "hjklyubn" : "Arrows / numpad", "move (Shift runs)"], ["g or ,", "pick up"], ["i  e", "pack, equipment"], ["w  " + (ro ? "T" : "t") + "  d", "wear, take off, drop"],
    ["E  q  r", "eat, drink, read"], ["a  " + (ro ? "Z" : "u") + "  z", "aim a wand, use a staff, zap a rod"], ["F", "fill lantern"], ["f  v  I", "fire, throw, inspect"], ["m or p  S", "cast or pray, study"],
    [">  <", "take the stairs; elsewhere walk to the nearest ones you know"], ["R  " + (ro ? ". s" : ". 5 s"), "rest (in town only), wait and search"], [ro ? "#" : "T", "dig in a direction"], [(ro ? "x" : "l") + "  C", "look, character"], [ro ? "c" : "c  j", "close a door, or jam a closed one with an iron spike"], [ro ? "Enter" : "n or Enter", "repeat the last command"], ["Tab", "next target"], ["Esc", "menu"]];
  const guide = [["Mouse and touch", "Click or tap a place to walk there, a monster to fight it (or shoot it, from afar), yourself to pick up or take the stairs. Right-click or a long press looks. The bar's slots and the tools on the right are buttons; while aiming, tap where to aim."], ["The aim", "Go down. Morrowgloom the Lantern-Eater waits at 2,500 ft; the dungeon goes on below it."], ["Light", "Your torch burns down. F lights a fresh one or fills a lantern with oil. In the dark you see very little."],
    ["Food", "Eat (E) when you are hungry. Go too long and you grow weak, then faint, then starve."], ["Unknown things", "Potions and scrolls look different every game. Try them, read Identify, or sell one: the keeper tells you what it was."],
    ["The town", "Walk into a numbered door to shop. A scroll of Word of Recall takes you between the town and your deepest level."],
    ["Magic", "Casters need their book in the pack. When you can learn more, open the Book (B) to study."],
    ["Hidden things", "Space waits and searches for secret doors and traps. Walk into a known trap to disarm it, and into a locked door to pick it."],
    ["Digging", "Walk into rubble or a vein of magma or quartz to dig it; T digs plain rock. A shovel or pick in your pack helps."],
    ["The rings of light", "The dungeon is a cage of light, ring under ring. Walk into a cold shrine to relight it (oil, a prayer of light, or a carried flame): its ring grows brighter, and the Deep with it. You may take a burning shrine's flame home instead, to the Eternal Lamp or to sell, but its ring dims. The Character tab shows every ring."],
    ["Resting", "R rests until you are healed, but only in Lanternhollow: the dark will not let you sleep below. Down there, drink (D) or pray, or climb home."],
    ["Death", "The game saves as you play. If you die with enough gold, Sister Ilvane can call your soul back to the temple; the price rises with your level and every time. Otherwise death is for good, and the hall of fame keeps your story."],
    ["Guidance", "Sister Ilvane walks a new delver through a first trip, and short key hints show what to press. The menu turns both on or off."]];
  const world = [["The Gloam and the First Fire", "Before the world there was only the dark. A first fire burned it back, and every light since is a spark of that fire."],
    ["Morrowgloom", "The last of that dark, caught under the world at 2,500 ft. Thought it has none, only hunger, and what it hungers for is light."],
    ["The Lampway", "The dungeon is a cage of light, built downward ring under ring of lamp-shrines to keep Morrowgloom down. And it is failing."],
    ["The rings", "Stone, Roots, Rest, Forges and Glass, then the Pit, and below it the Unlit Ring, which the Keepers never finished."],
    ["Lanternhollow", "The town over the dungeon's mouth. Since the Guttering its torches all lean towards the Hollow Gate, and no one will say why aloud."],
    ["Why you are here", "The Keepers have called for anyone who can carry a light and a blade, and you came. The Lore tab (K) gathers what you learn."]];
  openDialog({ title: "Help · " + KEYSETS[keySet], heads: ["Keys", "How to play", "The world"], cols: [(keySet === "modern" ? modern : classic).map(([a, b]) => ({ html: `<kbd>${esc(a)}</kbd> ${esc(b)}` })),
    guide.map(([a, b]) => ({ html: `<b class="gold">${esc(a)}</b><br><span class="dim">${esc(b)}</span>` })), world.map(([a, b]) => ({ html: `<b class="gold">${esc(a)}</b><br><span class="dim">${esc(b)}</span>` }))],
    side: false, wide: true, onBack: closeDialog, note: "Change the key set in the menu" });
}

/* ---------- title, a new character, and the tombstone ---------- */
function drawScreen(){
  const el = $("screen");
  if (state === "play" || state === "dying" || (state === "dead" && stateT < 1)){ el.hidden = true; return; }
  el.hidden = false;
  if (state === "title"){
    el.innerHTML = `<div class="titlecard"><h1>Torchlight<span>Dungeons</span></h1><p class="dim">A dungeon crawl after Moria</p>
      <p class="blink"><span class="keys">Press Enter</span><span class="taps">Tap</span> to play</p><a class="lorelink" href="lore/" target="_blank" rel="noopener">Read the illustrated lore of Torchlight ›</a><p class="dim">Your game saves itself as you play. <span class="keys">Esc</span><span class="taps">The ☰ button</span> opens the menu.</p>
      ${scores.list.length ? `<h3>Hall of fame</h3>${scores.list.map((s, k) => `<div class="fame ${k ? "" : "best"}"><b>${s.score}</b> ${esc(s.name || "")} the ${esc(s.race || "")} ${esc(s.cls || "Fighter")}, level ${s.lvl}, ${s.depth} ft, ${esc(s.killer)}</div>`).join("")}` : ""}</div>`;
  } else if (state === "create") drawCreate();
  else if (state === "dead"){
    const T0 = tomb;
    const head = { dark: "The world went dark", rich: "Rich and retired", retired: "Retired" }[T0.ending] || "R.I.P.";
    el.innerHTML = `<div class="titlecard tomb"><h1 class="rip">${head}</h1><b>${esc(T0.name)}</b><div>the ${esc(T0.race)} ${esc(T0.cls)}, level ${T0.lvl}</div><div>${/^nothing/.test(T0.killer) ? esc(T0.killer.replace(/^nothing: /, "")) : "killed by " + esc(T0.killer)}</div><div>${T0.at === "the town" ? "in the town" : "at " + T0.at}${T0.days ? ", on day " + T0.days + " of the delve" : ""}</div>
      <h3>Score ${T0.score}${T0.best ? " · best!" : ""}</h3><p class="blink"><span class="keys">Press Enter</span><span class="taps">Tap</span> for the title</p><p class="dim keys">D saves a character dump</p></div>`;
  }
}
function drawCreate(){
  const steps = ["People", "Calling", "Strengths", "Name"], rows = crRows(), p = crPreview(), R = RACE[p.race], C = CLASS[p.cls];
  const kit = { sellsword: "shortsword", arcanist: "dagger", lampwarden: "mace", delver: "dagger", wayfinder: "shortsword", oathknight: "mace" }[p.cls];
  const show = cr.step === 0 ? RACES[cr.at] : cr.step === 1 ? CLASSES[cr.at] : null;
  const look = { race: cr.step === 0 ? RACES[cr.at].id : p.race, eq: { weapon: cr.step >= 1 ? { sellsword: "shortsword", arcanist: "dagger", lampwarden: "mace", delver: "dagger", wayfinder: "shortsword", oathknight: "mace" }[cr.step === 1 ? CLASSES[cr.at].id : p.cls] : kit, body: "jerkin", light: "torch" } };
  const mods = o => STATS.filter(k => o[k]).map(k => STAT_NAMES[k] + " " + sign(o[k])).join(", ") || "no changes";
  let info = "";
  if (cr.step === 0){ const H = show; info = `<h2>${H.name}</h2><p>${esc(H.desc)}</p><p class="dim">Stats: ${mods(H.stats)}<br>Infravision: ${H.infra ? H.infra * 10 + " ft" : "none"} · hit die ${H.hd} · experience +${H.xp}%</p>`; }
  else if (cr.step === 1){ const K = show, fs = firstSpell(K); info = `<h2>${K.name}</h2><p>${esc(K.desc)}</p><p class="dim">Stats: ${mods(K.stats)}<br>Hit die ${K.hd} · experience +${K.xp}%<br>${fs ? (K.realm === "holy" ? "Holy prayers" : "Arcane spells") + (spellLevel(fs, K) > 1 ? " from level " + spellLevel(fs, K) : "") + ", starting with " + fs.name + "." : "No magic."}<br>Titles: ${K.titles.slice(0, 3).join(", ")} …</p>`; }
  else info = `<h2>${esc(cr.name)}</h2><p class="dim">${R.name} ${C.name}</p><div class="stats">${STATS.map(k => `<span>${STAT_NAMES[k]}<b>${p.stats[k]} <i class="dim">(${sign(statMod(p.stats[k]))})</i></b></span>`).join("")}</div>
    <p>Hit points ${firstHp(p)}${C.realm ? " · mana " + maxMana(p) : ""}</p><div class="stats">${SKILLS.map(k => { const v = skillOf(p, k); return `<span>${SKILL_NAMES[k]}<b>${k === "stealth" ? stealthWord(v) : skillWord(v)}</b></span>`; }).join("")}</div>
    ${cr.step === 2 && cr.mode === "buy" ? `<p class="gold">Points left: ${BUY_POINTS - buySpent(cr.buy)} of ${BUY_POINTS}</p>` : ""}${cr.step === 3 ? `<p class="dim"><span class="keys">Type</span><span class="taps">Tap the name</span> to change it.</p>` : ""}`;
  $("screen").innerHTML = `<div class="create"><div class="steps">${steps.map((s, i) => `<b class="${i === cr.step ? "on" : i < cr.step ? "done" : ""}" data-step="${i}">${i + 1} ${s}</b>`).join("")}</div>
    <div class="cbody"><div class="list">${rows.map((r, i) => `<div class="row ${i === cr.at ? "sel" : ""}" data-i="${i}"><span>${esc(r.label)}</span>${cr.step === 2 && cr.mode === "buy" && i < 6 ? `<small><b class="adj" data-adj="-1">‹</b> ${cr.buy[STATS[i]]} <b class="adj" data-adj="1">›</b></small>` : ""}</div>`).join("")}
      ${cr.step === 3 ? `<div class="namebox" title="Change the name">${esc(cr.name)}<span class="caret">▌</span></div>` : ""}</div>
    <div class="preview">${pic(doll(look, 64), "hero")}</div><div class="cinfo">${info}</div></div>
    <div class="note"><b class="back">‹ Back</b> <span class="keys">↑↓ choose · Enter select · ${cr.step === 2 && cr.mode === "buy" ? "←→ change · " : ""}Esc back</span><span class="taps">Tap to choose${cr.step === 2 && cr.mode === "buy" ? " · ‹ › change" : ""}</span></div></div>`;
  const sc = $("screen");
  sc.querySelectorAll(".row[data-i]").forEach(r => r.onclick = e => {   // a tap on ‹ or › changes a bought stat; elsewhere it chooses
    cr.at = +r.dataset.i; const adj = e.target.dataset.adj, row = crRows()[cr.at];
    if (adj && row.adjust) row.adjust(+adj); else crChoose(); refreshUI();
  });
  sc.querySelector(".back").onclick = () => { crBack(); refreshUI(); };
  sc.querySelectorAll(".steps b.done").forEach(b => b.onclick = () => { while (state === "create" && cr.step > +b.dataset.step) crBack(); refreshUI(); });
  const nb = sc.querySelector(".namebox");   // a touch screen has no keys to type with: ask for the name instead
  if (nb) nb.onclick = () => { const n = (prompt("Name your character", cr.name) || "").replace(/[^A-Za-z'-]/g, "").slice(0, 14); if (n) cr.name = n[0].toUpperCase() + n.slice(1); refreshUI(); };
}

/* ---------- each frame ---------- */
let miniT = 0;
function drawUI(dt){
  miniT -= dt;
  if (uiDirty){
    uiDirty = false;
    drawScreen();
    const playing = player && player.hot && (state === "play" || state === "dying" || state === "dead");
    $("ov").hidden = !playing;
    if (playing){ drawHud(); drawPanel(); } else $("panel").hidden = true;
    if (dlg) drawDialog();
    if (tipFor && !document.body.contains(tipFor)) hideTip();
  }
  if (miniT <= 0 && L && player && player.hot && state !== "title"){ miniT = 0.2; drawMinimap($("mini"), 3, true); $("mini").onclick = mapWalk; if (tab === "map" && panelOn) drawBigMap(); }
}

// The mouse and touch on the map (phase 15): a tap or click does what makes sense there (tapCell), a long press or a
// right-click looks (lookAt), and a mouse outlines the cell under it. The title and the tombstone take a tap.
let press = null;
cv.addEventListener("pointerdown", e => {
  audio.unlock(); if (e.button) return;
  const c = cellAt(e); if (!c) return;
  press = { c, x: e.clientX, y: e.clientY, timer: setTimeout(() => { if (press){ lookAt(...press.c); press = null; } }, 450) };
});
cv.addEventListener("pointermove", e => {
  const was = hoverCell; hoverCell = e.pointerType === "mouse" ? cellAt(e) : null; if (String(was) !== String(hoverCell)) poke = true;
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12){ clearTimeout(press.timer); press = null; }   // a drag, not a tap
});
cv.addEventListener("pointerup", () => { if (!press) return; clearTimeout(press.timer); const c = press.c; press = null; if (moreAt !== null && state === "play") return nextMore(); tapCell(...c); refreshUI(); });
cv.addEventListener("pointerleave", () => { hoverCell = null; if (press){ clearTimeout(press.timer); press = null; } });
cv.addEventListener("contextmenu", e => { e.preventDefault(); const c = cellAt(e); if (c) lookAt(...c); });
$("prompt").addEventListener("click", () => { if (aiming){ cancelAim(); refreshUI(); } });   // tapping the aiming prompt cancels it
$("screen").addEventListener("click", e => { if (e.target.closest(".row, a")) return; if (state === "title") slotDialog(); else if (state === "dead" && stateT > 1) toTitle(); });
$("dlg").addEventListener("click", e => { if (e.target === $("dlg") && dlg && !dlg.noEsc) dialogKey({ key: "Escape" }); });   // a click outside the box: back
function cellAt(e){   // the map cell under a pointer
  const r = cv.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) * DPR / Z + view.x) / TS), y = Math.floor(((e.clientY - r.top) * DPR / Z + view.y) / TS);
  return L && x >= 0 && y >= 0 && x < MW && y < MH ? [x, y] : null;
}

if (/[?&]sheet\b/.test(location.search)) spriteSheet();   // the sprite sheet, for reviewing the art
else { renderLayout(); titleScene();
  onResize(stage, renderLayout);
  startLoop(tick); }
