// Goals: things to do all over the island. Progress is kept in opt.goals, one entry per goal.
// n: how many it takes. at: the nearest place to go for it, shown as a star on the map. tag: the short name on screen.
const nearest = (L, x, z) => { let b = null, d = 1e9; for (const [X, Z] of L) { const q = (X-x)**2+(Z-z)**2; if (q < d) { d = q; b = [X, Z]; } } return b; }, TIRE = [-22, 132];
const SIGHTS = () => [...PLACES.map(p => [p[0], p[1], p[2]]), ...VENUES.map(v => [VNAME[v.a], ...v.gate])];
const VNAME = { bowl: 'Dent County', ice: 'Frostbite Peak', scrap: 'Rustbucket Desert', pier: 'Splashdown Beach', neon: 'Midnight City' };
let peakAt = null; const peak = () => { if (!peakAt) { let b = -1e9; for (let x = -400; x <= 400; x += CELL) for (let z = -400; z <= 400; z += CELL) { const h = hAt(x, z); if (h > b) { b = h; peakAt = [x, z, h]; } } } return peakAt; };
const GOALS = [
  { id: 'sights', name: 'See the sights', text: 'Visit all 11 places on Dent Island', tag: 'Places', n: 11, at: (x, z) => nearest(SIGHTS().filter(s => !has('sights', s[0])).map(s => [s[1], s[2]]), x, z) },
  { id: 'ramps', name: 'Ramp champ', text: 'Jump off 12 ramps', tag: 'Ramps', n: 12, at: (x, z) => nearest(RAMPS.filter((r, i) => !has('ramps', i)).map(r => [r.x-Math.sin(r.y)*12, r.z-Math.cos(r.y)*12]), x, z) },
  { id: 'air', name: 'Hang time', text: 'Stay in the air for 1.5 seconds', tag: 'Hang time', n: 1 },
  { id: 'tire', name: 'Round the giant tire', text: 'Drive a full lap around the giant tire', tag: 'Giant tire', n: 100, pc: 1, at: () => TIRE },
  { id: 'peak', name: 'Top of the world', text: 'Reach the summit of the frozen mountain', tag: 'Summit', n: 1, at: () => peak() },
  { id: 'nuts10', name: 'Nut hunter', text: 'Find 10 golden lug nuts', tag: 'Nuts', n: 10, val: () => opt.nuts.length, at: (x, z) => nutAt(x, z) },
  { id: 'nuts50', name: 'Half a hundred', text: 'Find 50 golden lug nuts', tag: 'Nuts', n: 50, val: () => opt.nuts.length, at: (x, z) => nutAt(x, z) },
  { id: 'smash', name: 'Tidy up', text: 'Knock over 60 cones, crates and signs', tag: 'Smashed', n: 60 },
  { id: 'slide', name: 'Sideways', text: 'Hold one slide for 3 seconds', tag: 'Slide', n: 1 },
  { id: 'fast', name: 'Flat out', text: 'Reach 90 mph', tag: 'Top mph', n: 90 },
  { id: 'miles', name: 'Road trip', text: 'Drive 15 miles', tag: 'Miles', n: 15 },
  { id: 'hello', name: 'Good neighbor', text: 'Honk hello to 30 people', tag: 'Hellos', n: 30, at: (x, z) => nearest(peds.map(p => [p.x, p.z]), x, z) },
  { id: 'snow', name: 'Snow bowling', text: 'Bowl over 10 snowmen on the frozen mountain', tag: 'Snowmen', n: 10, at: (x, z) => nearest(world.smash.filter(o => o.k === 'snowman' && !o.gone).map(o => [o.x, o.z]), x, z) },
  { id: 'moo', name: 'Moo-ving traffic', text: 'Make cows scoot 5 times', tag: 'Moos', n: 5, at: (x, z) => nearest(world.cows.map(p => [p.x, p.z]), x, z) },
  { id: 'cones', name: 'Two scoops', text: 'Follow the ice cream truck for 12 seconds', tag: 'Follow', n: 12, at: () => { const t = cars.find(c => c.kind === 'icecream'); return t ? [t.x, t.z] : null; } },
  { id: 'dip', name: 'Car wash', text: 'Splash into the sea or the river', tag: 'Splash', n: 1 },
  { id: 'garage', name: 'Test driver', text: 'Drive 7 different cars out in the world', tag: 'Cars', n: 7 },
  { id: 'races', name: 'Race ace', text: 'Win 4 races', tag: 'Races', n: 4, val: () => RACES.filter(r => opt.won['race-'+r.id]).length, at: (x, z) => nearest(RACES.filter(r => !opt.won['race-'+r.id]).map(r => r.at), x, z) },
  { id: 'derby', name: 'First trophy', text: 'Win a derby', tag: 'Derby', n: 1, val: () => ARENAS.filter(a => opt.won[a.id]).length, at: (x, z) => nearest(VENUES.map(v => v.gate), x, z) },
  { id: 'arenas', name: 'Grand champion', text: 'Win in all 5 arenas', tag: 'Arenas', n: 5, val: () => ARENAS.filter(a => opt.won[a.id]).length, at: (x, z) => nearest(VENUES.filter(v => !opt.won[v.a]).map(v => v.gate), x, z) },
  { id: 'friend', name: 'Better together', text: 'Finish a race with a friend, online or split screen', tag: 'Friend race', n: 1, at: (x, z) => nearest(RACES.map(r => r.at), x, z) },
  { id: 'isles', name: 'Island hopper', text: 'Drive to all 3 outer islands', tag: 'Islands', n: 3, at: (x, z) => nearest(ISLES.filter(I => !has('isles', I.id)).map(I => { const p = near2(roads[isleRoad(I)], x, z); return [p.x, p.z]; }), x, z) },
  { id: 'bridges', name: 'Bridge to bridge', text: 'Drive over all 5 sea bridges', tag: 'Bridges', n: 5, at: (x, z) => nearest(Object.keys(BRIDGES).filter(b => !has('bridges', +b)).map(b => { const p = middle(b); return [p.x, p.z]; }), x, z) },
  { id: 'spots', name: 'Postcards', text: 'Visit all 9 places on the outer islands', tag: 'Postcards', n: 9, at: (x, z) => nearest(SPOTS.filter(s => !has('spots', s[0])).map(s => [s[1], s[2]]), x, z) },
  { id: 'rim', name: 'Round the rim', text: 'Drive a full lap of the volcano\'s crater', tag: 'Crater lap', n: 100, pc: 1, at: () => [CINDER.x+CINDER.rim, CINDER.z] },
  { id: 'tree', name: 'Straight through', text: 'Drive through the middle of the Tunnel Tree', tag: 'Tunnel Tree', n: 1, at: () => TIMBER.tree },
  { id: 'mega', name: 'Rocket leap', text: 'Fly off the giant ramp on Rocket Island', tag: 'Giant ramp', n: 1, at: () => [MEGA.x-40, MEGA.z] },
  { id: 'liftoff', name: 'Lift-off', text: 'Be near the launch pad when the rocket goes up', tag: 'Lift-off', n: 1, at: () => [LAUNCH.x, LAUNCH.z] },
  { id: 'ramps19', name: 'Ramp legend', text: `Jump off all ${RAMPS.length} ramps`, tag: 'Ramps', n: RAMPS.length, val: () => (opt.goals.ramps||[]).length, at: (x, z) => GOALS[1].at(x, z) },
  { id: 'races8', name: 'Fastest in the islands', text: 'Win all 8 races', tag: 'Races', n: 8, val: () => RACES.filter(r => opt.won['race-'+r.id]).length, at: (x, z) => GOALS.find(g => g.id === 'races').at(x, z) },
  { id: 'nuts100', name: 'Every last nut', text: 'Find all 100 golden lug nuts', tag: 'Nuts', n: 100, val: () => opt.nuts.length, at: (x, z) => nutAt(x, z) } ];
const GOAL_PAINT = [[13, 5, 'Electric lime'], [14, 12, 'Midnight'], [15, 20, 'Diamond'], [16, 30, 'Molten lava']];
function goalsLoad() { // whatever was saved, keep only what makes sense
  const g = opt.goals && typeof opt.goals === 'object' ? opt.goals : {}; opt.goals = {}; for (const { id } of GOALS) { const v = g[id]; if (typeof v === 'number' && isFinite(v) && v >= 0) opt.goals[id] = v; else if (Array.isArray(v)) opt.goals[id] = [...new Set(v.filter(q => typeof q === 'string' || typeof q === 'number'))].slice(0, 20); }
  opt.done = Array.isArray(opt.done) ? opt.done.filter(d => GOALS.some(q => q.id === d)) : []; if (!GOALS.some(q => q.id === opt.goal)) opt.goal = ''; }
const nutAt = (x, z) => nearest(world.nuts.filter(n => !opt.nuts.includes(n.id)).map(n => [n.x, n.z]), x, z);
const has = (id, k) => Array.isArray(opt.goals[id]) && opt.goals[id].includes(k);
const goalVal = g => { const v = g.val ? g.val() : opt.goals[g.id]; return Math.min(g.n, Array.isArray(v) ? v.length : v || 0); }, goalDone = g => opt.done.includes(g.id);
const goalNow = () => { const g = GOALS.find(q => q.id === opt.goal); return g && !goalDone(g) ? g : GOALS.find(q => !goalDone(q)); }, paintOpen = i => i < 12 || (i === 12 ? opt.nuts.length >= 25 : opt.done.length >= (GOAL_PAINT.find(p => p[0] === i) || [0, 99])[1]);
let goalSave = 0;
function goalSet(id, v) { opt.goals[id] = Math.max(opt.goals[id]||0, v); }
function goalAdd(id, v = 1) { opt.goals[id] = (opt.goals[id]||0)+v; }
function goalTick(id, k) { const L = Array.isArray(opt.goals[id]) ? opt.goals[id] : opt.goals[id] = []; if (!L.includes(k)) { L.push(k); return true; } return false; }
const goalText = g => g.pc ? Math.round(goalVal(g))+'%' : g.n === 1 ? '' : `${Math.floor(goalVal(g))} of ${g.n}`;
function goalCheck() { // announce anything that has just been finished
  for (const g of GOALS) if (!goalDone(g) && goalVal(g) >= g.n) { opt.done.push(g.id); save(); if (state === 'menu') continue; const k = opt.done.length, p = GOAL_PAINT.find(q => q[1] === k); say(`Goal done: ${g.name}`, true); if (p) say(`${p[2]} paint is now in the garage`, true); if (k === GOALS.length) say('Every goal done! You are the legend of the islands', true); sfx.ding(5); hype = 1;
    for (const c of locals) { c.boost = 1; for (let i = 0; i < 26; i++) glow.add(c.x+rnd(-3,3), c.y+rnd(2,5), c.z+rnd(-3,3), rnd(-4,4), rnd(2,7), rnd(-4,4), rnd(.1,.2), rnd(.9,1.8), hex(pick(PEOPLE)), 8); } }
}
function goalStep(dt) { // once a frame on the island, for each car driven on this screen
  if (state !== 'play') return;
  for (const c of locals) {
    const q = c.gl || (c.gl = { slide: 0, slip: 0, tire: 0, a: null, rim: 0, ra: null, big: -9, drive: 0, ramp: -1, rt: 0 }), v = c.speed;
    goalSet('fast', Math.floor(v*2.237)); if (c.gr || c.wet) goalAdd('miles', v*dt/1609); if (c.air >= 1.5) goalSet('air', 1); if (c.wet > 0) goalSet('dip', 1);
    if (!c.gr && !c.wet) { if (q.ramp >= 0 && now-q.rt < .5 && c.air > .2) { if (goalTick('ramps', q.ramp) && opt.goals.ramps.length < RAMPS.length) say(`Ramp ${opt.goals.ramps.length} of ${RAMPS.length}`); q.ramp = -1; } } else if (v > 5) RAMPS.forEach((r, i) => { if ((c.x-r.x)**2+(c.z-r.z)**2 < (r.mega ? 700 : 36) && rampH(c.x, c.z) > .5) { q.ramp = i; q.rt = now; } });
    if (c.gr && v > 7 && Math.abs(c.vl||0) > 2.6) { q.slide += dt; q.slip = 0; } else if ((q.slip += dt) > .3) q.slide = 0; if (q.slide >= 3) goalSet('slide', 1);
    { const dx = c.x-TIRE[0], dz = c.z-TIRE[1], d = Math.hypot(dx, dz), a = Math.atan2(dx, dz); if (d > 45) { q.tire = 0; q.a = null; } else { if (q.a !== null) q.tire += wrap(a-q.a); q.a = a; goalSet('tire', Math.min(100, Math.abs(q.tire)/TAU*100)); } }
    { const p = peak(); if (Math.hypot(c.x-p[0], c.z-p[1]) < 16 && c.y > p[2]-7) goalSet('peak', 1); }
    // the outer islands
    if (q.ramp === RAMPS.length-1) q.big = now; if (c.air > 1 && now-q.big < 4) goalSet('mega', 1);
    { const I = isleAt(c.x, c.z); if (I && c.gr && c.road < 12 && goalTick('isles', I.id)) say(`Welcome to ${I.name}!`, true); if (world.lift1 && Math.hypot(c.x-LAUNCH.x, c.z-LAUNCH.z) < 220) goalSet('liftoff', 1); }
    for (const b in BRIDGES) { const p = middle(b); if ((c.x-p.x)**2+(c.z-p.z)**2 < 100 && goalTick('bridges', +b) && !race) say(`${BRIDGES[b]}: ${opt.goals.bridges.length} of 5 bridges`); }
    { const dx = c.x-CINDER.x, dz = c.z-CINDER.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz); if (d > 60 || d < 34) { q.rim = 0; q.ra = null; } else { if (q.ra !== null) q.rim += wrap(a-q.ra); q.ra = a; goalSet('rim', Math.min(100, Math.abs(q.rim)/TAU*100)); } }
    if (TIMBER.tree && Math.hypot(c.x-TIMBER.tree[0], c.z-TIMBER.tree[1]) < 4) goalSet('tree', 1);
    if ((q.drive += v*dt) > 120) goalTick('garage', c.kind);
    if (!race) { for (const [n, x, z] of SIGHTS()) if ((c.x-x)**2+(c.z-z)**2 < 42*42 && goalTick('sights', n) && !goalDone(GOALS[0])) say(`${n}: ${opt.goals.sights.length} of 11 places`); for (const [n, x, z] of SPOTS) if ((c.x-x)**2+(c.z-z)**2 < 42*42 && goalTick('spots', n)) say(`${n}: ${opt.goals.spots.length} of 9 postcards`); const t = cars.find(o => o.kind === 'icecream' && Math.hypot(o.x-c.x, o.z-c.z) < 24); if (t && v > 2) goalAdd('cones', dt); }
  }
  goalCheck(); if ((goalSave += dt) > 5) { goalSave = 0; save(); }
}
const feet = d => d < 400 ? `${Math.max(10, Math.round(d*.328)*10)} ft` : `${(d/1609).toFixed(1)} mi`;
function goalLine(p) { const g = goalNow(); if (!g) return 'Legend of the islands'; const a = g.at && g.at(p.x, p.z), t = goalText(g).replace(' of ', '/'); return [t ? `${g.tag} ${t}` : g.tag, a && feet(Math.hypot(a[0]-p.x, a[1]-p.z))].filter(Boolean).join(', '); }
const goalAt = p => { const g = goalNow(); return g && g.at ? g.at(p.x, p.z) : null; };
function starAt(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i*Math.PI/5, q = i%2 ? r*.46 : r; g.lineTo(x+Math.sin(a)*q, y-Math.cos(a)*q); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = r*.5; g.strokeStyle = '#1d1526'; g.stroke(); g.fillStyle = '#fff'; g.fill(); }
/* the goals sheet */
let goalsOpen = false;
function showGoals(on) {
  if (on === goalsOpen || on && (here !== 'world' || state !== 'play' || race)) return; goalsOpen = on; $('goals').hidden = !on; if (!on) { if (document.activeElement) document.activeElement.blur(); return; } letGo(); sfx.hush(); drawGoals(); $('goalx').focus();
}
function drawGoals() {
  const t = goalNow(), next = GOAL_PAINT.find(p => opt.done.length < p[1]); $('g-n').textContent = `${opt.done.length} of ${GOALS.length} done.` + (next ? ` ${next[1]-opt.done.length} more for ${next[2]} paint.` : ' You are the legend of the islands.');
  $('g-list').innerHTML = [...GOALS].sort((a, b) => goalDone(a)-goalDone(b)).map(g => { const d = goalDone(g), s = goalText(g); return `<li><button type="button" data-goal="${g.id}" aria-pressed="${g === t}"${d ? ' disabled' : ''}><b>${g.name}</b><span>${d ? 'Done' : g === t ? 'Showing' : s}</span><em>${g.text}</em>${d || g.n === 1 ? '' : `<i><u style="width:${goalVal(g)/g.n*100}%"></u></i>`}</button></li>`; }).join('');
}
