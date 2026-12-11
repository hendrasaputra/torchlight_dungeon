/* ---------- Torchlight Dungeons: drawing the map (phase 6) ---------- */
// Tiles and figures from sprites.js, then the light field multiplied over them: what you see now is lit by your
// torch and the rooms, what you remember is dim and cold, and the unknown is black. Movement, lunges, hit flashes,
// damage numbers and debris are only for show: the rules in game.js have already decided everything.
const cv = document.getElementById("cv"), ctx = cv.getContext("2d", { alpha: false }), stage = document.getElementById("stage");
let Z = 3, DPR = 1, VWpx = 0, VHpx = 0;   // Z: device pixels per sprite pixel; the view in device pixels
const view = { x: 0, y: 0 };               // the camera: the map pixel at the view's top-left
const lightTex = newCanvas(1, 1), lightG = lightTex.getContext("2d");
const anim = new WeakMap();                // per figure: where it is drawn, and its lunge and flash
let parts = [], floats = [], hoverCell = null, lit = () => false;

function renderLayout(){
  const r = stage.getBoundingClientRect(); if (!r.width) return;
  DPR = Math.min(window.devicePixelRatio || 1, 4);   // the screen's own pixels: one canvas pixel to each, so nothing is stretched or blurred
  // the Detail setting: larger or smaller sprites; whole device pixels keep the edges crisp. One pixel size for all of
  // it: sprites, light, shadows, particles and grass are all drawn with SR pixels to a unit, 2 (32-pixel cells) with
  // Z kept even, or 1 on a screen too small for that. So every pixel lands on whole device pixels, and all are one size
  const css = { 1: r.width > 1300 ? 2.5 : 2, 2: 1.5, 3: 1 }[DETAIL] || 2, want = css * DPR, Z0 = Math.max(1, Math.round(want));
  SR = Z0 >= 2 ? 2 : 1; Z = SR === 2 ? Math.max(2, 2 * Math.round(want / 2)) : Z0;
  VWpx = Math.round(r.width * DPR); VHpx = Math.round(r.height * DPR);
  cv.width = VWpx; cv.height = VHpx; cv.style.width = r.width + "px"; cv.style.height = r.height + "px";
  if (player) snapView();
}
const viewCells = () => [VWpx / (Z * TS), VHpx / (Z * TS)];
function cameraTarget(){
  const [vw, vh] = viewCells(), w = L ? L.w : MW, h = L ? L.h : MH, a = posOf(player);
  const fit = (p, v, n) => n <= v ? (n - v) / 2 : Math.max(0, Math.min(n - v, p + 0.5 - v / 2));
  // the hotbar floats over the bottom of the map: let the camera scroll that far past the last row
  const bar = $("bar"), cvr = $("cv").getBoundingClientRect(), under = bar ? Math.max(0, cvr.bottom - bar.getBoundingClientRect().top) * DPR / (Z * TS) : 0;
  return { x: fit(a.x, vw, w) * TS, y: fit(a.y, vh, h + under) * TS };
}
function snapView(){ const c = cameraTarget(); view.x = c.x; view.y = c.y; }
function posOf(o){
  let a = anim.get(o);
  if (!a){ a = { x: o.x, y: o.y, lunge: null, flash: 0, face: 1 }; anim.set(o, a); }
  return a;
}
function stepAnim(o, dt){
  const a = posOf(o), dx = o.x - a.x, dy = o.y - a.y, d = Math.hypot(dx, dy);
  if (d > 2.5){ a.x = o.x; a.y = o.y; }   // teleports and new levels jump
  else if (d > 0){ const s = Math.min(1, dt * 12 / d); a.x += dx * s; a.y += dy * s; }
  if (a.lunge && (a.lunge.t -= dt) <= 0) a.lunge = null;
  if (a.flash > 0) a.flash -= dt;
  return a;
}

/* ---------- phase 14: the feel of a blow, and richer effects ---------- */
// The ways of making a blow land are learned from pixelfx (github.com/patch-gg/pixelfx, MIT); the code is our own.
// Hit-stop: everything on screen holds still for a moment when a blow lands (hold). Shake: the view jolts by whole
// pixels and settles (quake). Both are off with Reduce motion. Particles come in kinds, take their colours step by step
// from a ramp (dark to bright, never blended), fade by dropping pixels in a fixed 4 x 4 pattern, and the bright ones glow.
let hold = 0, quake = 0, quakeAmp = 0, iris = 1, rings = [], arcs = [], bats = [], waits = [];
const LUNGE = 0.16;
const calm = () => opt("calm");
// a blow lands: hold everything for stop seconds and shake by amp pixels, after delay (when the strike connects)
function fxImpact(stop, amp = 0, delay = 0){
  if (calm()) return;
  if (delay > 0) return void waits.push({ t: delay, stop, amp });
  hold = Math.max(hold, stop);
  if (amp){ quakeAmp = Math.max(quake > 0 ? quakeAmp : 0, amp); quake = 0.25; }
}
// the time that moves things on screen: none during a hit-stop
function freeze(dt){
  for (const w of waits) if ((w.t -= dt) <= 0) fxImpact(w.stop, w.amp);
  waits = waits.filter(w => w.t > 0);
  if (hold > 0){ hold -= dt; return 0; }
  return dt;
}
// called from the rules: purely visual. A lunge is three beats: a pull back (further with a heavier weapon), a snap
// forward that overshoots, and a settle.
function fxLunge(a, b, back = 1.5){ const A = posOf(a); A.lunge = { dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y), t: LUNGE, back }; }
function lungeAt(l){ const u = 1 - l.t / LUNGE; return u < 0.3 ? -l.back * u / 0.3 : u < 0.55 ? -l.back + (6 + l.back) * (u - 0.3) / 0.25 : 6 * (1 - (u - 0.55) / 0.45); }
function fxHit(m){ posOf(m).flash = 0.14; }
function fxFloat(x, y, text, rgb, big = false){ floats.push({ x, y, text, rgb, t: 0, big }); }
// The ramps, dark to bright, one per element and for smoke, dust and gold.
const RAMPS = {
  fire: [[0.3, 0.06, 0.08], [0.6, 0.13, 0.08], [0.88, 0.3, 0.1], [1, 0.55, 0.16], [1, 0.8, 0.36], [1, 0.96, 0.78]],
  cold: [[0.1, 0.16, 0.38], [0.18, 0.36, 0.68], [0.34, 0.6, 0.92], [0.6, 0.82, 1], [0.86, 0.95, 1], [1, 1, 1]],
  elec: [[0.16, 0.16, 0.46], [0.3, 0.36, 0.86], [0.5, 0.66, 1], [0.76, 0.88, 1], [0.95, 0.98, 1], [1, 1, 1]],
  acid: [[0.12, 0.22, 0.06], [0.25, 0.46, 0.1], [0.46, 0.72, 0.16], [0.66, 0.9, 0.26], [0.86, 1, 0.52]],
  poison: [[0.12, 0.18, 0.1], [0.22, 0.36, 0.15], [0.38, 0.56, 0.2], [0.56, 0.76, 0.3], [0.76, 0.92, 0.5]],
  light: [[0.42, 0.3, 0.1], [0.72, 0.56, 0.2], [0.96, 0.8, 0.36], [1, 0.93, 0.6], [1, 1, 0.88], [1, 1, 1]],
  arcane: [[0.2, 0.1, 0.36], [0.4, 0.2, 0.66], [0.6, 0.36, 0.9], [0.8, 0.62, 1], [0.95, 0.86, 1]],
  dark: [[0.06, 0.03, 0.09], [0.13, 0.07, 0.21], [0.23, 0.12, 0.36], [0.36, 0.2, 0.56], [0.52, 0.33, 0.76]],
  smoke: [[0.1, 0.09, 0.12], [0.18, 0.17, 0.2], [0.28, 0.27, 0.3], [0.4, 0.38, 0.42], [0.55, 0.53, 0.56]],
  dust: [[0.2, 0.16, 0.12], [0.34, 0.28, 0.2], [0.5, 0.42, 0.31], [0.64, 0.56, 0.44]],
  gold: [[0.46, 0.28, 0.05], [0.76, 0.5, 0.1], [0.96, 0.76, 0.22], [1, 0.9, 0.52], [1, 1, 0.86]],
  water: [[0.12, 0.2, 0.3], [0.24, 0.38, 0.52], [0.45, 0.62, 0.76], [0.75, 0.88, 0.95]]
};
RAMPS.drain = RAMPS.dark;
const rampStep = (R, k) => R[Math.max(0, Math.min(R.length - 1, Math.floor(k * R.length)))];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const shows = (X, Y, a) => a >= 1 || a > BAYER[((Y & 3) << 2) | (X & 3)];   // ordered dither: is this pixel drawn at alpha a?
// one particle: kind bit (debris that tumbles), spark (a streak stretched by its speed), ember (rises, wanders, cools),
// smoke (rises, swells, thins), flake (drifts), twinkle (a small cross), drip (falls and splashes)
function part(kind, x, y, o = {}){
  const p = { kind, x, y, z: 0.3, vx: 0, vy: 0, vz: 0, life: 1, s: 1, ramp: null, rgb: null, ...o }; p.life0 = p.life; parts.push(p); return p;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function burst(x, y, rgb, n){   // bits that tumble from a kill, sparks from a hit, glass from a potion
  for (let k = 0; k < n; k++){
    const a = Math.random() * 6.283, sp = 2 + Math.random() * 5;
    part("bit", x + 0.5, y + 0.6, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 3 + Math.random() * 6, rgb, life: 1.4 + Math.random() * 0.8, s: Math.random() < 0.3 ? 2 : 1 });
  }
}
function sparks(x, y, R, n, speed = 7){ for (let k = 0; k < n; k++){ const a = Math.random() * 6.283, sp = rnd(0.4, 1) * speed; part("spark", x, y, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rnd(2, 6), ramp: R, life: rnd(0.25, 0.55) }); } }
function embers(x, y, n, R = RAMPS.fire){ for (let k = 0; k < n; k++) part("ember", x + rnd(-0.3, 0.3), y + rnd(-0.2, 0.2), { z: rnd(0.3, 1), vx: rnd(-0.4, 0.4), vy: rnd(-0.3, 0.1), vz: rnd(1.2, 2.4), ramp: R, life: rnd(0.8, 1.6) }); }
function smoke(x, y, n, R = RAMPS.smoke){ for (let k = 0; k < n; k++) part("smoke", x + rnd(-0.3, 0.3), y + rnd(-0.2, 0.2), { z: rnd(0.4, 1), vx: rnd(-0.2, 0.2), vz: rnd(0.6, 1.1), ramp: R, life: rnd(0.9, 1.6), s: 2 }); }
function twinkles(x, y, n, R, spread = 0.7){ for (let k = 0; k < n; k++) part("twinkle", x + rnd(-spread, spread), y + rnd(-spread, spread), { z: rnd(0.3, 2.5), vz: rnd(0, 0.8), ramp: R, life: rnd(0.5, 1.1) }); }
function flakes(x, y, n, R = RAMPS.cold){ for (let k = 0; k < n; k++){ const a = Math.random() * 6.283, sp = rnd(1, 4); part("flake", x, y, { z: rnd(0.5, 2), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rnd(-0.3, 0.6), ramp: R, life: rnd(0.7, 1.3), s: Math.random() < 0.3 ? 2 : 1 }); } }
// a ring of light that spreads from a cell: a ball's blast, a shrine catching, a level gained
function fxRing(x, y, R, size = 2.5, d = 0.45){ rings.push({ x: x + 0.5, y: y + 0.5, R, size, t: 0, d }); }
// a jagged arc of lightning along a path, re-drawn each frame for its short life, so it flickers
function fxArc(path){ if (path.length) arcs.push({ path, t: 0.14 }); }
// what each element leaves where it lands; big for a ball
function fxSpell(x, y, elem, big = false){
  const R = RAMPS[elem] || RAMPS.arcane, cx = x + 0.5, cy = y + 0.5, n = big ? 2 : 1;
  if (elem === "fire"){ sparks(cx, cy, R, 6 * n); embers(cx, cy, 5 * n); smoke(cx, cy, 2 * n); }
  else if (elem === "cold"){ flakes(cx, cy, 10 * n); sparks(cx, cy, R, 3 * n, 5); }
  else if (elem === "elec"){ sparks(cx, cy, R, 10 * n, 10); twinkles(cx, cy, 3 * n, R); }
  else if (elem === "acid" || elem === "poison"){ burst(x, y, rampStep(R, 0.6), 4 * n); smoke(cx, cy, 2 * n, R); }
  else if (elem === "light"){ twinkles(cx, cy, 8 * n, R, 0.9); sparks(cx, cy, R, 4 * n, 5); }
  else { twinkles(cx, cy, 6 * n, R); smoke(cx, cy, 2 * n, RAMPS.dark); }
  if (big || elem === "cold" || elem === "light") fxRing(x, y, R, big ? 3 : 1.2, big ? 0.5 : 0.3);
}
// moments: a level gained, gold picked up, a shrine catching, a new level opening around you
function fxLevelUp(m){ const a = posOf(m); fxRing(a.x, a.y, RAMPS.gold, 2.5, 0.6); twinkles(a.x + 0.5, a.y + 0.5, 24, RAMPS.gold, 0.6); for (const p of parts.slice(-24)) p.vz = rnd(2, 4); }
function fxGold(x, y, n){ twinkles(x + 0.5, y + 0.5, 6, RAMPS.gold, 0.4); fxFloat(x, y, "+" + n, [1, 0.85, 0.35]); }
function fxShrine(x, y){ fxRing(x, y, RAMPS.fire, 4, 0.8); embers(x + 0.5, y + 0.3, 10); twinkles(x + 0.5, y + 0.5, 8, RAMPS.light, 1.2); }
// The iris closes on the level you leave (a picture of its last frame, iris -1 to 0), then opens on the new one (0 to 1).
// close is false for a game that starts or a soul called back: there is no level to leave.
let irisOld = null, irisAt = [0, 0], heroAt = [0, 0];
function fxIris(close = true){
  if (calm()) return;
  iris = 0;
  if (!close || !VWpx) return;
  if (!irisOld || irisOld.width !== VWpx || irisOld.height !== VHpx) irisOld = newCanvas(VWpx, VHpx);
  irisOld.getContext("2d").drawImage(cv, 0, 0); irisAt = heroAt; iris = -1;
}
// Is anything moving on screen? While nothing is, the game draws only a few frames a second (tick), which spares
// a phone's battery: a turn-based game is mostly still. Ambient particles (dust, embers) do not count.
let poke = false;   // something outside the game wants a frame now: the mouse moved, a key was pressed
function busy(){
  if (poke || uiDirty || walk || press || hold > 0 || quake > 0 || iris < 1 || floats.length || rings.length || arcs.length || bats.length || shots.length || flashes.length || later.length || waits.length || parts.some(p => !p.amb)) return true;
  for (const m of mons){ const a = anim.get(m); if (a && (a.lunge || a.flash > 0 || a.x !== m.x || a.y !== m.y)) return true; }
  const c = cameraTarget(); return Math.abs(c.x - view.x) > 0.05 || Math.abs(c.y - view.y) > 0.05;
}
// While a new level opens (behind the iris), draw its monsters' pictures a few at a time, so none is drawn mid-play.
function warmSprites(){
  let n = 6;
  for (const m of mons) if (m.K && m !== player) for (let f = 0; f < 4; f++){ const K = looksLike(m); if (!SPRITES.has(SR + "|" + K.id + "|" + f)){ creatureImage(K, f); if (--n <= 0) return; } }
}
function shove(x, y, r){   // a blast pushes the debris lying around it
  for (const p of parts){ const dx = p.x - x - 0.5, dy = p.y - y - 0.5, d = Math.hypot(dx, dy) || 0.1; if (d > r) continue;
    const k = (1 - d / r) * 14; p.vx += dx / d * k; p.vy += dy / d * k; p.vz += k * 0.6; }
}
function stepParts(dt){
  for (const p of parts){
    const k = p.kind;
    if (k === "ember"){ p.vx += Math.sin(p.life * 9 + p.y * 3) * dt * 2; p.vx *= 1 - dt * 2; }
    if (k === "smoke"){ p.vx *= 1 - dt; p.vz *= 1 - dt * 0.5; p.s = 2 + (1 - p.life / p.life0) * 2; if (depth === 0) p.vx += (0.4 + gust(p.x * TS, p.y * TS) * 0.6) * dt; }
    if (k === "flake" || k === "spark"){ p.vx *= 1 - dt * (k === "flake" ? 3 : 1.5); p.vy *= 1 - dt * (k === "flake" ? 3 : 1.5); }
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (blocks(Math.floor(nx), Math.floor(p.y))) p.vx *= -0.5; else p.x = nx;   // walls stop them
    if (blocks(Math.floor(p.x), Math.floor(ny))) p.vy *= -0.5; else p.y = ny;
    p.vz -= (k === "bit" || k === "drip" ? 30 : k === "spark" ? 22 : k === "flake" ? 1.5 : 0) * dt; p.z += p.vz * dt;
    if (p.z < 0){ p.z = 0;
      if (k === "drip"){ p.life = 0; for (let j = 0; j < 3; j++) part("bit", p.x, p.y, { vx: rnd(-1.5, 1.5), vy: rnd(-1, 1), vz: rnd(1.5, 3), rgb: rampStep(RAMPS.water, 0.8), life: 0.4 }); }
      p.vz = -p.vz * 0.4; p.vx *= 0.6; p.vy *= 0.6; if (Math.abs(p.vz) < 0.8) p.vz = 0; }
    p.life -= dt;
  }
  parts = parts.filter(p => p.life > 0);
  for (const f of floats) f.t += dt;
  floats = floats.filter(f => f.t < 0.9);
  for (const r of rings) r.t += dt;
  rings = rings.filter(r => r.t < r.d);
  for (const a of arcs) a.t -= dt;
  arcs = arcs.filter(a => a.t > 0);
  for (const b of bats){ b.x += b.vx * dt; b.y += Math.sin(b.x * 2) * dt * 0.6; b.t -= dt; }
  bats = bats.filter(b => b.t > 0);
}
// Particles in map pixels: solid pixels, faded by dither, then glow added on top for the bright kinds.
function drawParts(){
  const G = SR;   // on the sprites' own pixel grid
  ctx.save(); ctx.scale(1 / G, 1 / G);
  const glow = [], P = TS * G;
  for (const p of parts){
    const age = 1 - p.life / p.life0, X = Math.round(p.x * P), Y = Math.round(p.y * P - p.z * 3 * G), k = p.kind;
    if (k === "bit"){ const a = p.life < 0.4 ? p.life * 2.5 : 1;
      if (shows(X, Y, a)){ ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(Math.round(p.x * P), Math.round(p.y * P), p.s, 1); ctx.fillStyle = hex(p.rgb); ctx.fillRect(X, Y, p.s, p.s); } continue; }
    if (k === "spark"){ const col = hex(rampStep(p.ramp, 1 - age * 0.6)), tail = hex(rampStep(p.ramp, 0.45 - age * 0.3)), n = Math.min(4, Math.round(Math.hypot(p.vx, p.vy) * 0.35)) || 1;
      for (let j = n; j >= 0; j--){ const x = Math.round(X - p.vx * j * 0.012 * P), y = Math.round(Y - (p.vy * 0.012 * P - p.vz * 0.012 * 3) * j); if (!shows(x, y, 1 - age * 0.5)) continue; ctx.fillStyle = j ? tail : col; ctx.fillRect(x, y, 1, 1); }
      glow.push(X, Y, rampStep(p.ramp, 0.8)); continue; }
    if (k === "ember"){ if (!shows(X, Y, 1.2 - age)) continue; ctx.fillStyle = hex(rampStep(p.ramp, 1 - age)); ctx.fillRect(X, Y, 1, 1); if (age < 0.6) glow.push(X, Y, rampStep(p.ramp, 0.7)); continue; }
    if (k === "smoke"){ const r = Math.round(p.s), col = hex(rampStep(p.ramp, 0.75 - age * 0.5)), a = 0.7 * (1 - age);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && shows(X + i, Y + j, a)){ ctx.fillStyle = col; ctx.fillRect(X + i, Y + j, 1, 1); } continue; }
    if (k === "flake" || k === "twinkle" || k === "mote"){ const a = k === "mote" ? 0.5 * Math.sin(age * Math.PI) : 1.3 - age;
      if (!shows(X, Y, a)) continue; const col = hex(rampStep(p.ramp, k === "twinkle" ? 1 - age * 0.5 : 0.85 - age * 0.3)); ctx.fillStyle = col; ctx.fillRect(X, Y, 1, 1);
      if ((k === "twinkle" && Math.sin(age * 20 + p.x * 9) > 0.3) || (k === "flake" && p.s > 1)){ ctx.fillRect(X - 1, Y, 1, 1); ctx.fillRect(X + 1, Y, 1, 1); ctx.fillRect(X, Y - 1, 1, 1); ctx.fillRect(X, Y + 1, 1, 1); }
      if (k === "twinkle") glow.push(X, Y, rampStep(p.ramp, 0.7)); continue; }
    if (k === "drip"){ ctx.fillStyle = hex(rampStep(RAMPS.water, 0.9)); ctx.fillRect(X, Y, 1, 2); }
  }
  for (const r of rings){ const u = r.t / r.d, rad = (0.4 + u * r.size) * P, col = hex(rampStep(r.R, 1 - u * 0.7)), cx = r.x * P, cy = r.y * P, n = Math.ceil(rad * 4);
    ctx.fillStyle = col;
    for (let j = 0; j < n; j++){ const a = j / n * 6.283, X = Math.round(cx + Math.cos(a) * rad), Y = Math.round(cy + Math.sin(a) * rad * 0.7); if (shows(X, Y, 1 - u)) ctx.fillRect(X, Y, 1, 1); }
    glow.push(cx, cy, rampStep(r.R, 0.6)); }
  for (const a of arcs){ const pts = a.path.map(([x, y], j) => [(x + 0.5) * P + (j && j < a.path.length - 1 ? rnd(-3, 3) * G : 0), (y + 0.5) * P + (j && j < a.path.length - 1 ? rnd(-3, 3) * G : 0)]);
    ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = hex(RAMPS.elec[3]); ctx.lineWidth = 1; ctx.beginPath(); pts.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.globalCompositeOperation = "source-over"; }
  for (const b of bats){ const X = Math.round(b.x * P), Y = Math.round(b.y * P), up = Math.floor(b.t * 10) & 1;
    if (!lit(idx(Math.floor(b.x), Math.floor(b.y)))) continue;
    const u = G; ctx.fillStyle = "#1a1420"; ctx.fillRect(X - u, Y, 3 * u, 2 * u); ctx.fillRect(X - 3 * u, Y - (up ? u : -u), 2 * u, u); ctx.fillRect(X + 2 * u, Y - (up ? u : -u), 2 * u, u); ctx.fillStyle = "#e33"; ctx.fillRect(X, Y, 1, 1); }
  ctx.globalCompositeOperation = "lighter";   // the glow: a soft halo added over what is drawn
  for (let j = 0; j < glow.length; j += 3){ ctx.fillStyle = hex(glow[j + 2], 0.28); ctx.fillRect(glow[j] - 1, glow[j + 1] - 1, 3, 3); }
  ctx.globalCompositeOperation = "source-over"; ctx.restore();
}
// Life in the dungeon, only for show: embers from burning shrines and the Last Lamp, drips from the walls, dust in lit
// rooms, and now and then a bat across the dark. warm: burning cells in view.
function ambient(dt, x0, y0, x1, y1, warm){
  const n = parts.length;
  ambientSpawn(dt, x0, y0, x1, y1, warm);
  for (let i = n; i < parts.length; i++) parts[i].amb = true;
}
function ambientSpawn(dt, x0, y0, x1, y1, warm){
  if (depth === 0 && L.fire >= 0 && !isDay() && Math.random() < dt * 8) embers(L.fire % MW + 0.5, Math.floor(L.fire / MW) + 0.4, 1);   // embers rise from the campfire at night
  if (depth === 0 && L.fire >= 0 && Math.random() < dt * 3) smoke(L.fire % MW + 0.5, Math.floor(L.fire / MW) + 0.2, 1);   // and smoke, day and night, which the wind carries
  for (const i of warm) if (visible(i) && Math.random() < dt * 3) embers(i % MW + 0.5, Math.floor(i / MW) + 0.2, 1, L.tiles[i] === T.LASTLAMP ? RAMPS.cold : RAMPS.fire);
  if (depth === 0) return;
  const cell = () => idx(x0 + Math.floor(Math.random() * (x1 - x0 + 1)), y0 + Math.floor(Math.random() * (y1 - y0 + 1)));
  if (Math.random() < dt * 0.8){ const i = cell(), y = Math.floor(i / MW);   // a drip, from a wall onto the floor below it
    if (y > 0 && visible(i) && passable(L.tiles[i]) && opaque(L.tiles[i - MW])) part("drip", i % MW + rnd(0.2, 0.8), y + 0.1, { z: 4, life: 3 }); }
  if (Math.random() < dt * 4){ const i = cell(); if (visible(i) && passable(L.tiles[i]) && lum(roomLight, 3 * i) > 0.3)   // dust in a lit room
    part("mote", i % MW + Math.random(), Math.floor(i / MW) + Math.random(), { z: rnd(0.5, 3), vx: rnd(-0.15, 0.15), vy: rnd(-0.1, 0.1), vz: rnd(-0.05, 0.1), ramp: RAMPS.dust, life: rnd(2, 4) }); }
  if (Math.random() < dt / 40 && !bats.length){ const left = Math.random() < 0.5;   // a bat crosses the view
    bats.push({ x: left ? x0 : x1 + 1, y: rnd(y0 + 1, y1 - 1), vx: (left ? 1 : -1) * rnd(5, 8), t: (x1 - x0 + 2) / 5 }); }
}

// Wind in the town (the ways of it are learned from pixel-plays, github.com/amirmushichge/pixel-plays, MIT; the code is
// ours): it moves in steps, 8 a second, so the sway looks drawn rather than simulated; a gust is two waves whose phase runs
// across the map, so gusts roll over the grass instead of every blade moving at once; and every offset is a whole pixel.
// Reduce motion stills it.
let windT = 0;
const gust = (x, y) => { const ph = x * 0.11 + y * 0.19; return Math.sin(windT * 0.8 + ph) + 0.5 * Math.sin(windT * 2.1 + ph * 2.3); };
const BLADES = [1.3, 1.8].map(k => hex(TOWN.grass, k));
function townWind(x0, y0, x1, y1, shown){
  const blades = BLADES.map(() => new Path2D()), lamps = !isDay() && !townShade(player.rings);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const i = idx(x, y); if (!shown(i)) continue;
    if (L.tiles[i] === T.LAMP && lamps){   // a lamp's flame leans with the wind and flickers
      const g = gust(x * TS + 8, y * TS), X = x * TS, Y = y * TS; ctx.fillStyle = hash(Math.floor(windT * 8), i) < 0.3 ? "#ffe08a" : "#fff4c8";
      ctx.fillRect(X + 7, Y + 2, 2, 2); ctx.fillRect(X + (g > 0.4 ? 8 : 7), Y + 1, 1, 1); }
    if (L.tiles[i] !== T.GROUND || Math.abs(y - L.street) <= 1) continue;
    for (let k = 0; k < 4; k++){   // four tufts a cell, taller ones swaying further at the tip
      const bx = x * TS + 1 + Math.floor(hash(x, y, 60 + k) * 14), by = y * TS + 6 + Math.floor(hash(x, y, 70 + k) * 10), h = 3 + Math.floor(hash(x, y, 80 + k) * 4), g = gust(bx, by);
      for (let j = 1; j <= h * SR; j++) blades[j > (h - 1) * SR || g > 1.1 ? 1 : 0].rect(bx + Math.round(g * 0.95 * j / 3) / SR, by - j / SR, 1 / SR, 1 / SR);   // in whole pixels
    } }
  blades.forEach((b, j) => { ctx.fillStyle = BLADES[j]; ctx.fill(b); });
}
// Clouds cross the town by day: value noise in two sizes, drifting with the wind; in shadow where it is thick.
const vnoise = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy, s = u * u * (3 - 2 * u), r = v * v * (3 - 2 * v);
  const a = hash(ix, iy, 90), b = hash(ix + 1, iy, 90), c = hash(ix, iy + 1, 90), d = hash(ix + 1, iy + 1, 90); return a + (b - a) * s + (c - a) * r + (a - b - c + d) * s * r; };
const cloudAt = (x, y) => { const n = 0.65 * vnoise((x - windT * 0.6) / 7, (y - windT * 0.2) / 5) + 0.35 * vnoise((x - windT * 0.9) / 3, y / 2.5); return Math.max(0, Math.min(1, (n - 0.52) / 0.12)); };

/* ---------- one frame ---------- */
function drawWorld(t, dt, real = dt){
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, VWpx, VHpx);
  if (!L) return;
  const title = state === "title" || state === "create";
  const lt = Math.ceil(t / 80) * 80;   // flames flicker in steps, about 12 a second, so band edges jump rather than crawl
  computeLight(lightNow, lt); computeLight(lightBase, lt, false); castNow = castLights(lt);
  windT = calm() ? 0 : Math.floor(t / 125) / 8;
  for (const m of mons) stepAnim(m, dt);
  stepParts(dt); poke = false;
  const c = cameraTarget(), k = 1 - Math.exp(-dt * 10);
  view.x += (c.x - view.x) * k; view.y += (c.y - view.y) * k;
  if (Math.hypot(c.x - view.x, c.y - view.y) > TS * 12) snapView();
  let vx = Math.round(view.x * SR) / SR, vy = Math.round(view.y * SR) / SR;   // eased as it likes, drawn at whole pixels: no shimmer
  if (quake > 0){ quake -= real; const a = quakeAmp * Math.max(0, quake) / 0.25; vx += Math.round((Math.random() * 2 - 1) * a); vy += Math.round((Math.random() * 2 - 1) * a); }   // the shake, in whole pixels
  ctx.setTransform(Z, 0, 0, Z, -vx * Z, -vy * Z); ctx.imageSmoothingEnabled = false;
  const [vw, vh] = viewCells(), x0 = Math.max(0, Math.floor(vx / TS)), y0 = Math.max(0, Math.floor(vy / TS)), x1 = Math.min(MW - 1, x0 + Math.ceil(vw) + 1), y1 = Math.min(MH - 1, y0 + Math.ceil(vh) + 1);
  // Drawn in its light: what you see now, and any remembered place lit by a light that does not need you there (a lit
  // room, a burning shrine, the Last Lamp, the town's lamps): it stays lit on screen after you walk away. Only drawing:
  // monsters there still need you to see them.
  lit = i => title ? lum(lightNow, 3 * i) > 0.02 : visible(i) || ((inFov[i] === turnNo || depth === 0) && lum(lightNow, 3 * i) > 0.03) || (mem[i] && lum(roomLight, 3 * i) > 0.03);
  const shown = i => title ? lit(i) : mem[i];
  const warm = [];   // burning cells in view, for their embers
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const i = idx(x, y); if (!shown(i)) continue;
    ctx.drawImage(tileImage(L, x, y, depth), x * TS, y * TS, TS, TS); if (L.tiles[i] === T.SHRINE_LIT || L.tiles[i] === T.LASTLAMP) warm.push(i); }
  if (depth === 0) townWind(x0, y0, x1, y1, shown);
  if (title) return lightOverlay(x0, y0, x1, y1, lit, title);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const i = idx(x, y); if (L.trapSeen[i] && L.trap[i] && mem[i]) ctx.drawImage(trapImage(TRAPS[L.trap[i] - 1]), x * TS, y * TS, TS, TS); }
  ambient(dt, x0, y0, x1, y1, warm);
  const bob = n => Math.round(Math.sin(t / 260 + n) * 0.6);
  for (const f of floor){ const i = idx(f.x, f.y); if (!visible(i) && !f.seen) continue;
    ctx.drawImage(floorIcon(f.it), f.x * TS + 2, f.y * TS + 2 + (visible(i) ? bob(f.x) : 0), 12, 12); }
  // figures, back to front; the lit ones go under the light so the torch shades them
  const after = [], figs = mons.filter(m => m === player ? state === "play" || state === "dead" : m.K && sensed(m)).sort((a, b) => posOf(a).y - posOf(b).y);
  for (const m of figs){
    if (m !== player && !seesMon(m)){ after.push(m); continue; }
    if (m !== player && byHeat(m)){ after.push(m); continue; }
    figure(m, t);
  }
  lightOverlay(x0, y0, x1, y1, lit, false);
  for (const m of after) figure(m, t, byHeat(m) ? "heat" : "ghost");
  for (const s of shots) shotDraw(s);
  drawParts();
  ctx.globalCompositeOperation = "lighter";   // rims towards the light, and eyes and carried lights glowing in the dark
  for (const m of figs) if (m === player || (seesMon(m) && !byHeat(m))) rim(m);
  for (const m of figs){ if (m !== player && (!seesMon(m) || byHeat(m) || m.sleep > 0)) continue; const d = posOf(m).drawn; if (!d || !d.img.glows) continue;
    for (const [u, v, col] of d.img.glows){ const x = d.flip ? d.X + d.W - u * d.W / TS : d.X + u * d.W / TS, y = d.Y + v * d.W / TS;
      ctx.fillStyle = col; ctx.globalAlpha = 0.45; ctx.fillRect(x - 0.5, y - 0.5, 1, 1); ctx.globalAlpha = 0.16; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); } }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  ctx.setTransform(1, 0, 0, 1, 0, 0);   // labels in device pixels, so text stays sharp
  const scr = (x, y) => [(x * TS - vx) * Z, (y * TS - vy) * Z];
  for (const m of figs) if (m !== player && seesMon(m)){
    const a = posOf(m), [sx, sy] = scr(a.x, a.y);
    if (m.hp < m.mhp){ ctx.fillStyle = "#000c"; ctx.fillRect(sx + 2 * Z, sy - 2 * Z, 12 * Z, 2 * Z); ctx.fillStyle = m.hp < m.mhp * 0.3 ? "#e8402a" : "#d8a030"; ctx.fillRect(sx + 2 * Z, sy - 2 * Z, Math.max(Z, 12 * Z * m.hp / m.mhp), 2 * Z); }
    if (m.sleep > 0) label(sx + 13 * Z, sy - Z * (2 + Math.sin(t / 400) * 1.5), "z", "#9cf", 0.7);
  }
  if (target && sensed(target)){ const a = posOf(target), [sx, sy] = scr(a.x, a.y), q = Z * (1 + Math.sin(t / 150) * 0.6), L4 = 4 * Z, w = TS * Z;
    ctx.fillStyle = "#f0c040";
    for (const [cx, cy, ex, ey] of [[sx - q, sy - q, 1, 1], [sx + w + q, sy - q, -1, 1], [sx - q, sy + w + q, 1, -1], [sx + w + q, sy + w + q, -1, -1]]){
      ctx.fillRect(Math.min(cx, cx + ex * L4), cy - (ey < 0 ? Z : 0), L4, Z); ctx.fillRect(cx - (ex < 0 ? Z : 0), Math.min(cy, cy + ey * L4), Z, L4); } }
  if (depth === 0) L.shops.forEach((sh, k) => { const x = sh.door % MW, y = Math.floor(sh.door / MW); if (!mem[sh.door]) return; const [sx, sy] = scr(x, y + (y < L.street ? -1 : 1.1)); label(sx + 8 * Z, sy + 10 * Z, (k + 1) + " " + SHOPS[k].name, "#f6e7c4", 0.62, true); });
  if (depth === 0 && L.home >= 0 && mem[L.home]){ const [sx, sy] = scr(L.home % MW, Math.floor(L.home / MW) + 1.1); label(sx + 8 * Z, sy + 10 * Z, "Home", "#f6e7c4", 0.62, true); }
  for (const f of floats){ const [sx, sy] = scr(f.x, f.y - f.t * 0.9); ctx.globalAlpha = Math.min(1, (0.9 - f.t) * 3); label(sx + 8 * Z, sy - 2 * Z, f.text, hex(f.rgb), f.big ? (f.t < 0.12 ? 1.9 - f.t / 0.12 * 0.6 : 1.3) * 0.95 : 0.95, true); ctx.globalAlpha = 1; }
  const goal = tutGoal();   // the tutorial's goal: a pulsing ring on it, or an arrow at the edge pointing to it
  if (goal !== null){
    const w = TS * Z, [gx, gy] = scr(goal % MW, Math.floor(goal / MW)), cx = gx + w / 2, cy = gy + w / 2, pulse = 0.5 + 0.5 * Math.sin(t / 180);
    ctx.strokeStyle = `rgba(240,192,64,${0.55 + pulse * 0.45})`; ctx.fillStyle = "#f0c040"; ctx.lineWidth = Math.max(2, Z * 1.2);
    if (cx > 0 && cy > 0 && cx < VWpx && cy < VHpx){ ctx.beginPath(); ctx.arc(cx, cy, w * (0.75 + pulse * 0.25), 0, 7); ctx.stroke(); }
    else {
      const mx = VWpx / 2, my = VHpx / 2, a = Math.atan2(cy - my, cx - mx), m = 34 * Z / 2;
      const k = Math.min((mx - m) / Math.abs(Math.cos(a) || 1e-6), (my - m) / Math.abs(Math.sin(a) || 1e-6)), ax = mx + Math.cos(a) * k, ay = my + Math.sin(a) * k, s = 7 * Z * (0.9 + pulse * 0.2);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.7); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(-s * 0.7, s * 0.7); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = Z; ctx.stroke(); ctx.restore();
    }
  }
  if (aiming){ const [sx, sy] = scr(posOf(player).x, posOf(player).y); ctx.strokeStyle = "#f0c04088"; ctx.lineWidth = Z; ctx.setLineDash([2 * Z, 2 * Z]); ctx.strokeRect(sx - 2 * Z, sy - 2 * Z, 20 * Z, 20 * Z); ctx.setLineDash([]); }
  if (hoverCell && state === "play" && !dlg){ const [hx, hy] = scr(...hoverCell), w = TS * Z;   // the cell under the mouse
    ctx.strokeStyle = aiming ? "#f0c040dd" : "#ffffff50"; ctx.lineWidth = Math.max(1, Z / 2); ctx.strokeRect(hx + 0.5, hy + 0.5, w - 1, w - 1); }
  heroAt = scr(posOf(player).x + 0.5, posOf(player).y + 0.5);
  if (iris < 0){   // the old level closes around where you stood (the new one is drawn behind it, unseen)
    warmSprites(); iris = Math.min(0, iris + real / 0.25);
    ctx.drawImage(irisOld, 0, 0); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.rect(0, 0, VWpx, VHpx); ctx.arc(irisAt[0], irisAt[1], 10 * Z + Math.hypot(VWpx, VHpx) * iris * iris, 0, 7); ctx.fill("evenodd"); }
  else if (iris < 1){   // a new level opens around you
    warmSprites(); iris = Math.min(1, iris + real / 0.5); const [px, py] = heroAt;
    ctx.fillStyle = "#000"; ctx.beginPath(); ctx.rect(0, 0, VWpx, VHpx); ctx.arc(px, py, 10 * Z + Math.hypot(VWpx, VHpx) * iris * iris, 0, 7); ctx.fill("evenodd"); }
}
// Text on the map in the same pixels as everything else: written once at SR pixels a unit, each pixel wholly there or
// not, with a one-pixel black outline, then drawn up unsmoothed onto whole pixels
const LABELS = new Map();
function labelImage(s, col, px){
  const key = px + col + s; let c = LABELS.get(key); if (c) return c;
  if (LABELS.size > 300) LABELS.clear();   // ponytail: floats make new ones all game; dropping the lot now and then is enough
  const font = "bold " + px + "px ui-monospace, Menlo, monospace", m = newCanvas(1, 1).getContext("2d"); m.font = font;
  const W = Math.ceil(m.measureText(s).width) + 2, H = Math.ceil(px * 1.3) + 2; c = newCanvas(W, H); c.base = Math.ceil(px * 1.05) + 1;
  const g = c.getContext("2d"); g.font = font; g.fillStyle = col; g.fillText(s, 1, c.base);
  const im = g.getImageData(0, 0, W, H), d = im.data, on = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) on[i] = d[4 * i + 3] >= 128;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x, o = 4 * i;
    if (on[i]){ d[o + 3] = 255; continue; }
    let edge = false; for (let j = -1; j <= 1 && !edge; j++) for (let k = -1; k <= 1; k++){ const X = x + k, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H && on[Y * W + X]){ edge = true; break; } }
    d[o] = d[o + 1] = d[o + 2] = 0; d[o + 3] = edge ? 255 : 0; }
  g.putImageData(im, 0, 0); LABELS.set(key, c); return c;
}
function label(x, y, s, col, size = 0.8, centre = false){
  const img = labelImage(s, col, Math.round(TS * size * 0.5 * SR)), q = Z / SR, snap = v => Math.round(v / q) * q;
  ctx.drawImage(img, snap(x - (centre ? img.width * q / 2 : q)), snap(y - img.base * q), img.width * q, img.height * q);
}
const MIMICS = new Map();
const mimicImage = K => memo(MIMICS, SR + K.mimic, () => icon({ cat: K.mimic }, K.mimic === "potion" ? [0.5, 0.75, 1] : [1, 0.8, 0.3]));
function figure(m, t, how){
  const a = posOf(m), K = m.K, S = (K && K.size) || 1, f = m.sleep > 0 ? 0 : Math.floor(t / 125 + (m === player ? 0 : m.x * 7 + m.y * 3)) & 3;   // idle frames at 8 a second
  const img = m === player ? heroImage(f) : K.mimic && !m.revealed ? mimicImage(K) : creatureImage(looksLike(m), f);
  let ox = 0, oy = Math.round(Math.sin(t / 260 + (m === player ? 0 : m.x * 3)) * 0.6);
  if (a.lunge){ const k = lungeAt(a.lunge); ox = a.lunge.dx * k; oy += a.lunge.dy * k; }
  const px = Math.round(a.x * TS + ox), py = Math.round(a.y * TS + oy), W = Math.round(TS * S), X = px - (W - TS) / 2, Y = py - (W - TS);   // big ones grow upward from their feet
  if (m === player){ if (m.x !== a.lastX){ if (m.x !== a.lastX && a.lastX !== undefined) a.face = m.x < a.lastX ? -1 : 1; a.lastX = m.x; } }
  const flip = m === player ? a.face < 0 : m.x > player.x;
  if (!how) shadow(px + 8, py + 14.5, S, Math.round(a.x), Math.round(a.y));
  const pic = how === "heat" ? heatImage(img) : a.flash > 0 ? flashImage(img) : img;
  ctx.globalAlpha = how === "ghost" ? 0.45 : K && K.invis && m !== player ? 0.7 : 1;
  if (flip){ ctx.save(); ctx.translate(X + W, Y); ctx.scale(-1, 1); ctx.drawImage(pic, 0, 0, W, W); ctx.restore(); } else ctx.drawImage(pic, X, Y, W, W);
  a.drawn = { X, Y, W, flip, img };
  ctx.globalAlpha = 1;
}
// Where the light on cell (x, y) comes from, found from how it falls off across the cell: [dx, dy] towards it (a unit
// vector), k how one-sided it is (0 when lit evenly all round, as the hero is by their own torch, to 1), and how bright.
function lightDir(x, y){
  const l = j => j < 0 || j >= MW * MH ? 0 : lum(lightNow, 3 * j), i = idx(x, y), here = l(i) + 0.05;
  const gx = x > 0 && x < MW - 1 ? l(i + 1) - l(i - 1) : 0, gy = y > 0 && y < MH - 1 ? l(i + MW) - l(i - MW) : 0, g = Math.hypot(gx, gy);
  return g > 1e-4 ? [gx / g, gy / g, Math.min(1, g / here * 2.5), here] : [0, 0, 0, here];
}
// A figure's shadow in whole pixels: a dark contact patch under the feet, and a lighter cast shadow pushed away from the
// light (so the hero, who carries the torch, stands on theirs). Edges are dithered, and it never falls on a wall.
function shadow(cx, cy, S, x, y){
  const [dx, dy, k] = lightDir(x, y);
  const sx = cx - dx * k * 6, sy = cy - dy * k * 3, rx = 5.5 * S, ry = 2 * S, q = 1 / SR;   // in whole pixels, SR to a unit
  const dark = new Path2D(), soft = new Path2D();
  for (let Y = Math.floor((Math.min(cy, sy) - ry) * SR); Y <= Math.ceil((Math.max(cy, sy) + ry) * SR); Y++) for (let X = Math.floor((Math.min(cx, sx) - rx) * SR); X <= Math.ceil((Math.max(cx, sx) + rx) * SR); X++){
    const u = (X + 0.5) * q, v = (Y + 0.5) * q;
    if (!passable(L.tiles[idx(Math.max(0, Math.min(MW - 1, Math.floor(u / TS))), Math.max(0, Math.min(MH - 1, Math.floor(v / TS))))])) continue;
    const t = (BAYER[((Y & 3) << 2) | (X & 3)] - 0.5) * 0.4;
    if (((u - cx) / (4.5 * S)) ** 2 + ((v - cy) / (1.5 * S)) ** 2 + t < 1) dark.rect(X * q, Y * q, q, q);
    else if (((u - sx) / rx) ** 2 + ((v - sy) / ry) ** 2 + t < 1) soft.rect(X * q, Y * q, q, q);
  }
  ctx.fillStyle = "rgba(4,2,10,.35)"; ctx.fill(soft); ctx.fillStyle = "rgba(4,2,10,.6)"; ctx.fill(dark);
}
// Rim light: the band of a figure's pixels just inside its outline, on the side facing the light, catches it warm. The
// bands for the four sides are found once per picture (right, left, down, up); the frame adds the ones facing the light.
const RIMS = new WeakMap();
const rimsOf = img => { let r = RIMS.get(img); if (r) return r;
  const W = img.width, H = img.height, a = img.getContext("2d").getImageData(0, 0, W, H).data, w = Math.max(1, Math.round(W / 32));
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && a[4 * (y * W + x) + 3] > 128;
  r = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => { const c = newCanvas(W, H), g = c.getContext("2d"), m = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (solid(x, y) && solid(x + dx * w, y + dy * w) && !solid(x + dx * 2 * w, y + dy * 2 * w)){
      const o = 4 * (y * W + x); m.data[o] = 255; m.data[o + 1] = 196; m.data[o + 2] = 120; m.data[o + 3] = 255; }
    g.putImageData(m, 0, 0); return c; });
  RIMS.set(img, r); return r; };
function rim(m){
  const d = posOf(m).drawn; if (!d) return;
  const [dx, dy, k, here] = lightDir(m.x, m.y), s = 0.85 * k * Math.min(1, here); if (s < 0.05) return;
  const R = rimsOf(d.img), wx = d.flip ? -dx : dx;   // a mirrored picture's right side faces left
  ctx.save(); if (d.flip){ ctx.translate(d.X + d.W, d.Y); ctx.scale(-1, 1); } else ctx.translate(d.X, d.Y);
  [wx, -wx, dy, -dy].forEach((v, j) => { if (v > 0.15){ ctx.globalAlpha = s * v; ctx.drawImage(R[j], 0, 0, d.W, d.W); } });
  ctx.restore(); ctx.globalAlpha = 1;
}
const FLASH = new Map();
const flashImage = img => memo(FLASH, img, () => { const c = newCanvas(img.width, img.height), g = c.getContext("2d"); g.drawImage(img, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); return c; });
let heroKey = "", heroPics = [];
function heroImage(f = 0){   // the paper doll, redrawn when what you wear changes; f: its idle frame
  const look = dollLook(player), key = SR + JSON.stringify(look);
  if (key !== heroKey){ heroKey = key; heroPics = []; }
  return heroPics[f] || (heroPics[f] = f ? idle(heroImage(0), false, f) : doll(look));
}
const dollLook = p => ({ race: p.race, eq: Object.fromEntries(["weapon", "shield", "body", "head", "hands", "feet", "cloak", "light"].filter(s => p.eq[s]).map(s => [s, p.eq[s].k])) });
const ICONS = new Map();
const itemIcon = (it, S = SR) => it.k === "gold" ? memo(ICONS, S + "gold", () => icon({ cat: "gold" }, [1, 0.8, 0.3], S)) : memo(ICONS, S + it.k + "|" + (it.art || ""), () => icon(ITEM[it.k], itemRgb(it, player.know), S));
// On the floor and in flight an item is three quarters of a cell: drawn at that size by the pen, not shrunk, so its
// pixels are the same size as every other sprite's (12 units at SR pixels each)
const floorIcon = it => itemIcon(it, SR * 0.75);
function shotDraw(s){
  const f = Math.min(s.path.length - 1, s.t * s.speed), i = Math.floor(f), c = s.path[i], n = s.path[Math.min(s.path.length - 1, i + 1)], u = f - i;
  const x = Math.round((c[0] + (n[0] - c[0]) * u + 0.5) * TS * SR) / SR, y = Math.round((c[1] + (n[1] - c[1]) * u + 0.5) * TS * SR) / SR;   // at whole pixels as it flies
  if (s.item){ ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(Math.floor(s.t * 9) * Math.PI / 2); ctx.drawImage(floorIcon(s.item), -6, -6, 12, 12); ctx.restore(); return; }   // it tumbles in quarter turns, so no pixel is resampled
  if (s.elem && !hold && Math.random() < 0.7){ const R = RAMPS[s.elem] || RAMPS.arcane, px = x / TS, py = y / TS;   // a trail in the element's kind
    if (s.elem === "fire") embers(px, py, 1); else if (s.elem === "cold") flakes(px, py, 1); else if (s.elem === "elec") sparks(px, py, R, 1, 4); else twinkles(px, py, 1, R, 0.2); }
  ctx.globalCompositeOperation = "lighter";
  for (let k = 0; k < 4; k++){ const b = Math.max(0, f - k * 0.5), j = Math.floor(b), cc = s.path[j];
    ctx.fillStyle = hex(s.rgb, 0.6 - k * 0.13); const r = 3 - k * 0.5; ctx.fillRect((cc[0] + 0.5) * TS - r, (cc[1] + 0.5) * TS - r, r * 2, r * 2); }
  ctx.fillStyle = "#fff"; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  ctx.globalCompositeOperation = "source-over";
}
// The light: a value per cell, blended between cell centres at one texel per sprite pixel (SR to a unit), then cut
// into bands of brightness with a 4 x 4 dither between them (the ways of banded, dithered light are learned from
// pixel-plays, github.com/amirmushichge/pixel-plays, MIT; the code is ours). Multiplied over the tiles unsmoothed,
// so the light keeps the same hard pixels as the art, with a little warm bloom on top.
const LIGHT_BANDS = 20;   // steps of brightness, spaced on a square-root curve so the dark end gets more of them
const BAND_AT = Float32Array.from({ length: 256 }, (_, m) => Math.sqrt(m / 255) * LIGHT_BANDS), BAND_LUM = Float32Array.from({ length: LIGHT_BANDS + 2 }, (_, q) => Math.min(255, (q / LIGHT_BANDS) ** 2 * 255));
let lightVals = new Float32Array(0), lightImg = null, lightCols = new Int32Array(0), lightFx = new Float32Array(0), lightCell = new Uint8Array(0);
const lightBase = new Float32Array(3 * MW * MH);   // the light without the cast ones (castLights)
let castNow = [], lightU = new Float32Array(0), lightUF = new Uint8Array(0);
const wallSeen = new Uint32Array(MW * MH); let wallMark = 0;
// The torch, the campfire and glowing monsters are drawn by shadow casting at one unit, finer than the cells: rays from
// the flame to the corners of every wall near it (and a ring of others) find where each is stopped, and the polygon they
// make is the lit shape. Its edges are where the shadows truly fall, so a pillar casts a sharp wedge and light does not
// seep round corners.
const lightMask = newCanvas(1, 1), lightMG = lightMask.getContext("2d", { willReadFrequently: true });
function rayTo(ox, oy, dx, dy, R){   // how far a ray from (ox, oy) in cells gets before a wall, up to R (grid stepping)
  let x = Math.floor(ox), y = Math.floor(oy); const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ax = Math.abs(1 / dx), ay = Math.abs(1 / dy);
  let tx = (dx > 0 ? x + 1 - ox : ox - x) * ax, ty = (dy > 0 ? y + 1 - oy : oy - y) * ay;
  for (;;){ const t = Math.min(tx, ty); if (t >= R) return R; if (tx < ty){ x += sx; tx += ax; } else { y += sy; ty += ay; } if (blocks(x, y)) return t; }
}
function lightShape(ox, oy, R){   // a mask n x n units, from cell (x0, y0): which units a flame at (ox, oy) reaches
  const k = Math.ceil(R) + 1, x0 = Math.floor(ox) - k, y0 = Math.floor(oy) - k, n = (2 * k + 1) * TS, A = [];
  for (let j = 0; j < 64; j++) A.push((j + 0.5) / 64 * 2 * Math.PI - Math.PI);
  for (let y = y0; y < y0 + 2 * k + 1; y++) for (let x = x0; x < x0 + 2 * k + 1; x++) if (blocks(x, y))
    for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]){ const a = Math.atan2(cy - oy, cx - ox); A.push(a - 1e-4, a + 1e-4); }
  A.sort((a, b) => a - b);
  if (lightMask.width !== n){ lightMask.width = lightMask.height = n; } else lightMG.clearRect(0, 0, n, n);
  lightMG.beginPath();
  for (const a of A){ const dx = Math.cos(a), dy = Math.sin(a), t = rayTo(ox, oy, dx, dy, R); lightMG.lineTo((ox + dx * t - x0) * TS, (oy + dy * t - y0) * TS); }
  lightMG.fillStyle = "#fff"; lightMG.fill();
  return { x0, y0, n, a: lightMG.getImageData(0, 0, n, n).data };
}
function lightOverlay(x0, y0, x1, y1, lit, title){
  const w = x1 - x0 + 3, h = y1 - y0 + 3, P = TS * SR, W = w * P, H = h * P;
  if (lightVals.length < 3 * w * h){ lightVals = new Float32Array(3 * w * h); lightCell = new Uint8Array(w * h); }
  const c = lightVals.fill(0), cell = lightCell.fill(0), clouds = depth === 0 && isDay();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const mx = x0 + x - 1, my = y0 + y - 1, o = 3 * (y * w + x);
    if (mx < 0 || my < 0 || mx >= MW || my >= MH) continue;
    const i = idx(mx, my), j = 3 * i, base = title ? lightNow : lightBase;
    if (lit(i)){ c[o] = Math.min(255, base[j] * 220 + 22); c[o + 1] = Math.min(255, base[j + 1] * 220 + 20); c[o + 2] = Math.min(255, base[j + 2] * 220 + 26);
      // where cast lights may add theirs: open floor by their masks (3: floor no other light reaches, so its shadowed
      // part is drawn as remembered); 2: a wall, whole, by each light that sees it
      cell[y * w + x] = !blocks(mx, my) ? (lum(lightBase, j) > 0.03 ? 1 : 3) : 2;
      if (clouds){ const f = 1 - 0.3 * cloudAt(mx, my); c[o] *= f; c[o + 1] *= f; c[o + 2] *= f * 1.05; } }
    else if (!title && mem[i]){ c[o] = 30; c[o + 1] = 34; c[o + 2] = 58; }   // remembered: dim and cold
  }
  if (lightTex.width !== W || lightTex.height !== H){ lightTex.width = W; lightTex.height = H; lightImg = null; }
  if (!lightImg){ lightImg = lightG.createImageData(W, H); lightImg.u32 = new Uint32Array(lightImg.data.buffer); }
  const d = lightImg.u32, U = w * TS, V = h * TS;   // blended once a unit, dithered at each of its SR x SR pixels
  if (lightUF.length < U * V){ lightU = new Float32Array(3 * U * V); lightUF = new Uint8Array(U * V); }
  const B = lightU, F = lightUF.fill(0, 0, U * V);   // each unit's light, and 1: in a cast light's reach, 2: lit by one
  if (lightFx.length !== U){ lightCols = new Int32Array(2 * U); lightFx = new Float32Array(U); }
  for (let X = 0; X < U; X++){ const u = Math.max(0, Math.min(w - 1, (X + 0.5) / TS - 0.5)), xa = Math.floor(u); lightCols[2 * X] = 3 * xa; lightCols[2 * X + 1] = 3 * Math.min(w - 1, xa + 1); lightFx[X] = u - xa; }
  for (let Yu = 0; Yu < V; Yu++){
    const v = Math.max(0, Math.min(h - 1, (Yu + 0.5) / TS - 0.5)), ya = Math.floor(v), ra = 3 * ya * w, rb = 3 * Math.min(h - 1, ya + 1) * w, fy = v - ya;
    for (let Xu = 0; Xu < U; Xu++){
      const fx = lightFx[Xu], a = ra + lightCols[2 * Xu], b = ra + lightCols[2 * Xu + 1], e = rb + lightCols[2 * Xu], f = rb + lightCols[2 * Xu + 1], o = 3 * (Yu * U + Xu);
      B[o] = (c[a] * (1 - fx) + c[b] * fx) * (1 - fy) + (c[e] * (1 - fx) + c[f] * fx) * fy;
      B[o + 1] = (c[a + 1] * (1 - fx) + c[b + 1] * fx) * (1 - fy) + (c[e + 1] * (1 - fx) + c[f + 1] * fx) * fy;
      B[o + 2] = (c[a + 2] * (1 - fx) + c[b + 2] * fx) * (1 - fy) + (c[e + 2] * (1 - fx) + c[f + 2] * fx) * fy;
    }
  }
  if (!title) for (const s of castNow){   // each cast light over the units it reaches; it moves with its figure or bolt
    const p = s.m ? posOf(s.m) : s.at || s, ox = p.x + 0.5, oy = p.y + 0.5, RR = s.r + 1, R2 = RR * RR;
    const ux0 = Math.max(0, Math.floor((ox - RR - x0 + 1) * TS)), ux1 = Math.min(U, Math.ceil((ox + RR - x0 + 1) * TS));
    const uy0 = Math.max(0, Math.floor((oy - RR - y0 + 1) * TS)), uy1 = Math.min(V, Math.ceil((oy + RR - y0 + 1) * TS));
    if (ux0 >= ux1 || uy0 >= uy1) continue;
    const M = lightShape(ox, oy, RR), t0 = s.rgb[0] * s.i * 220, t1 = s.rgb[1] * s.i * 220, t2 = s.rgb[2] * s.i * 220, mark = ++wallMark;
    fov(s.x, s.y, Math.ceil(s.r), blocks, (x, y) => { wallSeen[idx(x, y)] = mark; }, MW, MH);   // the walls it lights, whole
    for (let Yu = uy0; Yu < uy1; Yu++) for (let Xu = ux0; Xu < ux1; Xu++){
      const ux = (Xu + 0.5) / TS + x0 - 1, uy = (Yu + 0.5) / TS + y0 - 1, d2 = (ux - ox) ** 2 + (uy - oy) ** 2; if (d2 >= R2) continue;
      const q = Yu * U + Xu, k = cell[(Yu >> 4) * w + (Xu >> 4)]; F[q] |= 1; if (!k) continue;   // TS is 16
      if (k === 2){ if (wallSeen[idx(x0 - 1 + (Xu >> 4), y0 - 1 + (Yu >> 4))] !== mark) continue; }
      else { const mx = Math.floor((ux - M.x0) * TS), my = Math.floor((uy - M.y0) * TS); if (mx < 0 || my < 0 || mx >= M.n || my >= M.n || M.a[4 * (my * M.n + mx) + 3] < 128) continue; }
      const z = 1 - Math.sqrt(d2) / RR, v = z * Math.sqrt(z), o = 3 * q; B[o] += t0 * v; B[o + 1] += t1 * v; B[o + 2] += t2 * v; F[q] |= 2;
    }
  }
  for (let Yu = 0; Yu < V; Yu++) for (let Xu = 0; Xu < U; Xu++){
    const q = Yu * U + Xu, o = 3 * q;
    let r = B[o], g = B[o + 1], bl = B[o + 2];
    if (F[q] === 1 && cell[(Yu >> 4) * w + (Xu >> 4)] === 3){ r = 30; g = 34; bl = 58; }   // in shadow, where no other light reaches: the remembered tone
    const m = Math.max(r, g, bl), sq = BAND_AT[Math.min(255, m | 0)], im = m > 0 ? 1 / m : 0;
    for (let sy = 0; sy < SR; sy++){ const Y = Yu * SR + sy, row = Y * W, by = (Y & 3) << 2;
      for (let sx = 0; sx < SR; sx++){ const X = Xu * SR + sx, k = BAND_LUM[Math.floor(sq + BAYER[by | (X & 3)])] * im;   // the same hue, its brightness snapped to a band
        d[row + X] = 0xff000000 | (bl * k) << 16 | (g * k) << 8 | (r * k); } }
  }
  lightG.putImageData(lightImg, 0, 0);
  const X = (x0 - 1) * TS, Y = (y0 - 1) * TS;
  ctx.globalCompositeOperation = "multiply"; ctx.drawImage(lightTex, X, Y, w * TS, h * TS);
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.16; ctx.drawImage(lightTex, X, Y, w * TS, h * TS);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
// The minimap and the Map tab: s screen pixels per cell, of what you remember.
function drawMinimap(c, s, focus){
  const w = L.w, h = L.h, g = c.getContext("2d"), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const i = idx(x, y), o = 4 * (y * w + x); if (!mem[i]) continue;
    const t = L.tiles[i], v = visible(i);
    const col = t === T.DOWN || t === T.UP ? [240, 240, 240] : t === T.SHOP ? [240, 200, 90] : t === T.DOOR || t === T.OPEN ? [170, 110, 50] : L.trap[i] && L.trapSeen[i] ? [220, 90, 200] : t === T.SHRINE_LIT || t === T.LASTLAMP || t === T.FIRE ? [255, 200, 90] : t === T.SHRINE ? [120, 120, 150] : t === T.MAGMA_T || t === T.QUARTZ_T ? [200, 170, 60] : opaque(t) ? [96, 92, 110] : v ? [70, 66, 58] : [40, 40, 52];
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
  }
  for (const f of floor) if (f.seen || visible(idx(f.x, f.y))){ const o = 4 * (f.y * w + f.x); d[o] = 90; d[o + 1] = 170; d[o + 2] = 255; d[o + 3] = 255; }
  for (const m of mons) if (m.K && sensed(m)){ const o = 4 * (m.y * w + m.x); d[o] = 255; d[o + 1] = 70; d[o + 2] = 60; d[o + 3] = 255; }
  const goal = tutGoal(), gx = goal % MW, gy = Math.floor(goal / MW);   // the tutorial's goal blinks
  if (goal !== null && gx < w && gy < h && (performance.now() / 250 | 0) % 2){ const o = 4 * (gy * w + gx); d[o] = 255; d[o + 1] = 220; d[o + 2] = 60; d[o + 3] = 255; }
  const tmp = memo(ICONS, "mini" + w + "x" + h, () => newCanvas(w, h)); tmp.getContext("2d").putImageData(img, 0, 0);
  const cw = c.width, ch = c.height;
  // a small minimap follows you; the Map tab shows the whole level
  const ox = focus ? Math.max(0, Math.min(w * s - cw, player.x * s - cw / 2)) : (w * s - cw) / 2, oy = focus ? Math.max(0, Math.min(h * s - ch, player.y * s - ch / 2)) : (h * s - ch) / 2;
  g.fillStyle = "#07060b"; g.fillRect(0, 0, cw, ch); g.imageSmoothingEnabled = false;
  g.drawImage(tmp, -ox, -oy, w * s, h * s);
  // stairs you know of, as arrows big enough to find at a glance: pale blue up, gold down
  const r = Math.max(3.5, s * 1.7); g.lineWidth = Math.max(1, r / 3); g.strokeStyle = "#07060b";
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const i = idx(x, y), t = L.tiles[i]; if (!mem[i] || (t !== T.UP && t !== T.DOWN)) continue;
    const cx = (x + 0.5) * s - ox, cy = (y + 0.5) * s - oy, k = t === T.UP ? -1 : 1;
    g.beginPath(); g.moveTo(cx, cy + k * r); g.lineTo(cx - r, cy - k * r * 0.75); g.lineTo(cx + r, cy - k * r * 0.75); g.closePath();
    g.fillStyle = t === T.UP ? "#9fd8ff" : "#f0c040"; g.stroke(); g.fill(); }
  g.fillStyle = (performance.now() / 300 | 0) % 2 ? "#ffe060" : "#fff"; g.fillRect(player.x * s - ox - 1, player.y * s - oy - 1, s + 2, s + 2);
  c.view = { ox, oy, s };   // for mapCell: which cell a click on this map is
}
// The cell under a click or tap on a map canvas; stairs within about 12 screen pixels catch it, as they are small to hit.
function mapCell(c, e){
  const v = c.view, b = c.getBoundingClientRect(); if (!v || !L) return null;
  const x = Math.floor(((e.clientX - b.left) * c.width / b.width + v.ox) / v.s), y = Math.floor(((e.clientY - b.top) * c.height / b.height + v.oy) / v.s);
  let best = null, bd = 12 * c.width / b.width / v.s + 1;
  for (let j = Math.floor(y - bd); j <= y + bd; j++) for (let i = Math.floor(x - bd); i <= x + bd; i++){ if (i < 0 || j < 0 || i >= L.w || j >= L.h) continue;
    const t = L.tiles[idx(i, j)], d = Math.hypot(i - x, j - y); if (mem[idx(i, j)] && (t === T.UP || t === T.DOWN) && d <= bd && (!best || d < best[2])) best = [i, j, d]; }
  return best ? [best[0], best[1]] : x >= 0 && y >= 0 && x < L.w && y < L.h ? [x, y] : null;
}
