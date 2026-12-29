// The islanders: drivers who keep to their lane, brake, queue and honk, and people on foot.
// People always leap clear. Nothing in this file, or anywhere else, can hit one.
const TALK = {
  bump: ['My bumper!','Oh, biscuits!','Hey, careful!','Mind the paint!','That was new!','Goodness me!','Not again!','Crikey!','My poor doors!','Easy there!','Bonk yourself!','Wasn\'t me!'],
  wait: ['After you!','Beep beep!','Shall we go?','Any day now!','Excuse me!','Green means go!','Tick tock!'],
  leap: ['Whoa!','Yikes!','Eek!','Wheee!','Missed me!','Zoinks!','Slow down!','Nice try!','Boing!'],
  hello: ['Hi!','Go go go!','Nice ride!','Woohoo!','Hello!','Love the color!','Good luck!'], bus: ['School\'s out!','Beep, says the bus!','Good thing it\'s empty!'], icecream: ['My sprinkles!','Save the cones!','Extra scoop?']
};
const bubbles = Array.from({ length: 5 }, () => { const e = document.createElement('div'); e.className = 'bub'; $('fx').append(e); return { e, t: 9, o: null }; });
function speak(o, text, h = 2.3) { if (state !== 'play' || o.quiet > now) return; o.quiet = now+2.6; const b = bubbles.find(q => q.o === o) || bubbles.reduce((a, q) => q.t > a.t ? q : a); if (b.t < .7 && b.o !== o) return; Object.assign(b, { o, t: 0, h }); b.e.textContent = text; }
function bubbleStep(dt) { for (const b of bubbles) { b.t += dt; const v = views[0], o = b.o, p = b.t < 1.9 && state === 'play' && here === 'world' && views.length < 2 && o && !o.gone && near(o.x, o.z) < 60 && proj(v, o.x, (o.y||0)+b.h, o.z); if (!p || p[0] < 30 || p[0] > W-30) { b.e.style.visibility = 'hidden'; continue; } b.e.style.visibility = 'visible'; b.e.style.transform = `translate(${p[0]}px,${Math.max(70, p[1])}px) translate(-50%,-100%) scale(${b.t < .12 ? .5+b.t*4.5 : 1})`; } }

/* ---------- drivers ---------- */
let lanes = null; const NPC = { cars: 14, near: 75, far: 260 };
const laneOf = (r, back) => { lanes = lanes || roads.map(rd => [rd, false, true].slice(1).map(b => { const p = b ? [...rd].reverse() : [...rd]; p.closed = rd.closed; p.way = b ? -1 : 1; return p; })); return lanes[r][back ? 1 : 0]; };
const watchers = () => [...locals, ...cars.filter(c => c.remote && !c.npc)], seenBy = (x, z) => watchers().reduce((d, c) => Math.min(d, Math.hypot(c.x-x, c.z-z)), 1e9);
function newSpot(o, near0) { // a stretch of road out of sight, but not too far away
  for (let k = 0; k < 110; k++) { const r = Math.random()*roads.length|0, back = Math.random() < .5, P = laneOf(r, back), i = 6+(Math.random()*(P.length-12)|0), p = P[i], d = seenBy(p.x, p.z); if (d < near0 || d > NPC.far-30 || cars.some(c => c !== o && Math.hypot(c.x-p.x, c.z-p.z) < 16) || o && o.s.hl > 3 && (r > 3 && r < 6 || r > 8 && r < 12)) continue; const w = P.way; return { path: P, i, x: p.x-p.tz*2.9*w, z: p.z+p.tx*2.9*w, yaw: Math.atan2(p.tx*w, p.tz*w), r }; } return null;
}
function addDriver(i, near0) {
  const k = i === 0 ? 'bus' : i === 1 ? 'icecream' : KINDS[(i*3+1) % KINDS.length], s = newSpot({ s: SPECS[k] }, near0); if (!s) return; const c = mk(k, (i*5+3) % 12, String(10+i*6), s.x, s.z, s.yaw);
  c.npc = true; c.owner = 'T'+i; c.ai = { traffic: true, path: s.path, i: s.i, loop: s.path.closed, way: s.path.way, side: 2.9, stuck: 0, wait: 0, stun: 0, h: 0, over: 0, v: 9.5+(i*37%10)*.42, honk: 0 }; c.vx = Math.sin(s.yaw)*8; c.vz = Math.cos(s.yaw)*8;
}
function moveDriver(c) { const s = newSpot(c, 95); if (!s) return; if (c.dents || c.zone.front+c.zone.rear+c.zone.left+c.zone.right > 0) { // back from the garage, good as new
    const n = new Car(c.kind, c.paint, c.num, s.x, s.z, s.yaw); Object.assign(n, { pi: c.pi, npc: true, owner: c.owner, ai: c.ai }); cars[cars.indexOf(c)] = n; c.free(); c = n; } Object.assign(c, { x: s.x, z: s.z, yaw: s.yaw, y: ground(s.x, s.z), vy: 0, w: 0, wet: 0, vx: Math.sin(s.yaw)*8, vz: Math.cos(s.yaw)*8 }); c.gy = c.y; Object.assign(c.ai, { path: s.path, i: s.i, loop: s.path.closed, way: s.path.way, stuck: 0, wait: 0, stun: 0, over: 0 }); }
function traffic(dt) { // called once a frame; online the host does this for a room, and in the open world everyone gets their own
  if (race || state !== 'play' || Net.on && !Net.host && !Net.world) return; const T1 = cars.filter(c => c.npc), n = Net.on ? 7 : coarse ? 10 : NPC.cars;
  if (T1.length < n) { for (let i = 0; i < n; i++) if (!T1.some(c => c.owner === 'T'+i)) { addDriver(i, now < 1 ? 30 : 95); if (now > 1) break; } }
  for (const c of T1) if (seenBy(c.x, c.z) > NPC.far) moveDriver(c);
}
function driveNPC(c, dt) {
  const a = c.ai, [fx, fz] = c.f; let P = a.path, n = P.length, b = 0; c.wantBoost = false; c.hand = false;
  while (b < 14 && (a.loop || a.i < n-1)) { const p = P[a.i % n], q = P[(a.i+1) % n]; if ((c.x-q.x)*(q.x-p.x)+(c.z-q.z)*(q.z-p.z) > 0 || Math.hypot(p.x-c.x, p.z-c.z) < 5) { a.i++; b++; } else break; }
  // at the end of a road, turn on to whichever road it meets
  if (!a.loop && a.i >= n-5) { const e = P[n-1]; let g = null, d = 1e9; for (const rd of roads) if (rd !== roads[e.r]) for (const p of rd) { const q = (p.x-e.x)**2+(p.z-e.z)**2; if (q < d) { d = q; g = p; } } if (g && d < 400) { const L = roads[g.r].length, open = !roads[g.r].closed, back = open && g.i > L-9 ? true : open && g.i < 9 ? false : Math.random() < .5; P = a.path = laneOf(g.r, back); n = P.length; a.loop = P.closed; a.way = P.way; a.i = (back ? L-1-g.i : g.i) + 3; if (!a.loop) a.i = Math.min(a.i, n-2); a.turn = 1.6; } else { P = a.path = laneOf(e.r, a.way > 0); a.way = P.way; a.i = 3; } }
  const at = i => P[a.loop ? i % n : Math.min(n-1, i)], sp = Math.abs(c.vf||0), g = at(a.i+2+Math.round(sp*.22)), far = at(a.i+10+Math.round(sp*.5)); if (a.turn > 0) a.turn -= dt;
  if (a.over > 0) a.over -= dt; const lane = a.over > 0 ? -2.9 : 2.9; a.side += clamp(lane-a.side, -4*dt, 4*dt); const gx = g.x-g.tz*a.side*a.way, gz = g.z+g.tx*a.side*a.way, e = wrap(Math.atan2(gx-c.x, gz-c.z)-c.yaw), bend = Math.abs(wrap(Math.atan2(far.tx*a.way, far.tz*a.way)-c.yaw)); c.steer = clamp(e*2.6, -1, 1);
  let want = a.v*(g.walk ? .78 : 1)*(1-clamp(bend-.2, 0, .8)*.6); if (Math.abs(e) > .5) want = Math.min(want, 5.5); let by = null;
  for (const o of cars) { if (o === c) continue; const dx = o.x-c.x, dz = o.z-c.z; if (dx*dx+dz*dz > 900 || Math.abs(o.y-c.y) > 3) continue; const l = dx*fx+dz*fz, q = Math.abs(dx*fz-dz*fx), al = Math.abs(fx*o.f[0]+fz*o.f[1]), wide = c.s.hw+o.s.hw*al+o.s.hl*(1-al)*.8+.25; if (l < 1 || q > wide) continue; const gap = l-c.s.hl-(o.s.hl*al+o.s.hw*(1-al)), ov = o.vx*fx+o.vz*fz; if (gap > 4+sp*1.5) continue; const v = Math.max(0, ov)+(gap-2.2)*1.1; if (v < want) { want = Math.max(0, v); by = o; } }
  for (const p of peds) if (p.cross) { const dx = p.x-c.x, dz = p.z-c.z, l = dx*fx+dz*fz; if (l > 0 && l < c.s.hl+4+sp*1.3 && Math.abs(dx*fz-dz*fx) < 4) { want = Math.min(want, Math.max(0, (l-c.s.hl-3)*.9)); by = by || p; } }
  if (a.stun > 0) { a.stun -= dt; want = 0; by = null; }
  if (want < .6) { c.thr = c.vf > .8 ? -1 : 0; if (c.vf < 1.5) c.hand = true; } else c.thr = sp > want+.6 ? (sp > want+3 ? -.8 : 0) : clamp((want-sp)*.35+.15, .15, .75);
  if (by && sp < 1.4) { a.wait += dt; if (a.wait > 2.4 && now > a.honk) { a.honk = now+rnd(3, 6); if (near(c.x, c.z) < 45) { sfx.horn(near(c.x, c.z), c.s.hl > 3 ? .7 : 1.15); speak(c, pick(TALK.wait), c.s.h+.9); } } if (a.wait > 5 && by.s && !cars.some(o => o !== c && o !== by && Math.hypot(o.x-c.x-fx*12, o.z-c.z-fz*12) < 13)) { a.over = 3.4; a.wait = 0; a.push = 2.2; } } else a.wait = Math.max(0, a.wait-dt*2);
  if (a.push > 0) { a.push -= dt; c.thr = .5; c.hand = false; c.steer = clamp(e*2.6, -1, 1); }
  if (sp < 1 && want > 2) { a.stuck += dt; if (a.stuck > 1.2 && a.stuck < 2.6) { c.thr = -.8; c.steer = -c.steer; } if (a.stuck > 3.4) a.stuck = 0, a.tries = (a.tries||0)+1; if (a.tries > 2 && seenBy(c.x, c.z) > 45) { a.tries = 0; moveDriver(c); } } else if (sp > 3) { a.stuck = 0; a.tries = 0; }
  if (c.hits+(c.lastT||0) !== a.h) { const first = a.h === 0; a.h = c.hits+(c.lastT||0); if (now-c.lastT < .5 && !first) { a.stun = rnd(.7, 1.4); if (isLocal(c.lastBy)) { speak(c, pick(TALK[c.kind] && Math.random() < .6 ? TALK[c.kind] : TALK.bump), c.s.h+.9); if (Math.random() < .5) sfx.horn(near(c.x, c.z), 1.2); } } }
}

/* ---------- people ---------- */
const peds = []; let pedM = null;
const okWalk = (p, e) => p.walk && !p.deck && otherRoad(p, e*8.3) > 9.6;
function makePeds() {
  if (pedM) return; const r = seeded(77), tops = ['#e63428','#ffd23f','#16b3a6','#ff8424','#2c82e8','#ff5fa2','#8a56d6','#8fcf4a','#fdf6e6'].map(hex), add = o => { const i = peds.length; peds.push(Object.assign(o, { c: tops[r()*9|0], s: .92+r()*.2+(i%7 === 3 ? -.28 : 0), yaw: r()*7, y: 0, vy: 0, dx: 0, dz: 0, leap: 0, calm: 0, wave: 0, sp: 1.1+r()*.7, quiet: 0 })); o.y = ground(o.x, o.z); o.hx = o.x; o.hz = o.z; };
  // strollers on the pavements
  const spots = []; for (const rd of roads) rd.forEach((p, i) => { for (const e of [-1, 1]) if (okWalk(p, e)) spots.push([rd, i, e]); }); for (let k = 0; k < 92 && spots.length; k++) { const [rd, i, e] = spots[r()*spots.length|0], p = rd[i]; add({ rd, i, off: e*8.3, e, dir: r() < .5 ? -1 : 1, x: p.x-p.tz*8.3*e, z: p.z+p.tx*8.3*e }); }
  // and people enjoying the sights
  const group = (x, z, n, R0) => { for (let k = 0; k < n*5 && n > 0; k++) { const a = r()*TAU, d = 2+r()*R0, X = x+Math.cos(a)*d, Z = z+Math.sin(a)*d; if (hAt(X, Z) < 1 || roadDist(X, Z) < 8 || plan.some(o => o.k !== 'camp' && Math.hypot(o.x-X, o.z-Z) < o.hw+o.hd*.6)) continue; let hit = false; around(statics, X, Z, o => { if (!o.smash && Math.hypot(o.x-X, o.z-Z) < o.r+.6) hit = true; }); if (hit) continue; add({ x: X, z: Z }); n--; } };
  group(104, 330, 6, 13); group(150, 334, 7, 22); group(66, 338, 5, 16); group(-20, -350, 5, 26); group(-8, 100, 4, 8); if (world.camp) group(world.camp.x, world.camp.z, 5, 4); isleFolk(group); for (const o of plan) if (o.k === 'lodge' || o.k === 'barn' || o.k === 'diner' || o.k === 'church') group(o.x+Math.sin(o.ry)*(o.hd+5), o.z+Math.cos(o.ry)*(o.hd+5), 3, 4);
  populace(peds.length, r).forEach((q, i) => Object.assign(peds[i], q));
  pedM = [0, 1, 2, 3, 4, 5, 6, 7].map(v => { const g = KIT.person(v).geo(), n = peds.filter(p => p.v === v).length || 1, w = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aWalk', w); lookOf(g, n); const m = new THREE.InstancedMesh(g, toon(.33+v*.05, { def: { PED: 1 } }), n); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); m.userData.w = w; world.add(m); return m; });
  // cows amble and scoot out of the way too
  world.cowM = new THREE.InstancedMesh(geoOf('cow'), toon(.35), Math.max(1, world.cows.length)); world.cowM.frustumCulled = false; world.cowM.castShadow = true; world.add(world.cowM); for (const c of world.cows) Object.assign(c, { cow: true, hx: c.x, hz: c.z, y: hAt(c.x, c.z), yaw: c.ry, vy: 0, dx: 0, dz: 0, leap: 0, calm: 0, wave: 0, sp: .5, quiet: 0, s: 1 });
}
function pedStep(p, dt, close) {
  const g = ground(p.x, p.z, p.y+.5); let walk = 0;
  // dodge: anything fast and heading this way sends them jumping sideways
  for (const c of close) { const dx = p.x-c.x, dz = p.z-c.z, R0 = c.s.hl+3+c.speed*.5; if (dx*dx+dz*dz > R0*R0 || Math.abs(c.y-p.y) > 4) continue; const v = c.speed||1, ux = v > 2 ? c.vx/v : c.f[0], uz = v > 2 ? c.vz/v : c.f[1], l = dx*ux+dz*uz, q = dx*uz-dz*ux, s = q >= 0 ? 1 : -1, wd = c.s.hw+1.0+(p.cow ? .7 : 0);
    if (p.leap <= 0 && c.speed > 3 && l > -c.s.hl && Math.abs(q) < wd+.5) { p.leap = .8; p.vy = p.cow ? 3.6 : 5.2; const k = p.cow ? 7 : 6.2+c.speed*.12; p.dx = uz*s*k; p.dz = -ux*s*k; p.calm = p.cow ? 1 : 2.4; p.yaw = Math.atan2(-dx, -dz); if (isLocal(c)) { if (p.cow) goalAdd('moo'); if (Math.random() < .75) speak(p, p.cow ? 'Moo!' : pick(TALK.leap)); } } }
  if (p.leap > 0) { p.leap -= dt; p.x += p.dx*dt; p.z += p.dz*dt; p.vy -= 13*dt; p.y = Math.max(g, p.y+p.vy*dt); return 3; }
  p.y = lerp(p.y, g, 1-Math.exp(-14*dt)); if (p.calm > 0) { p.calm -= dt; return p.cow ? 0 : p.calm > 1.2 ? 2 : 0; }
  let tx = p.hx, tz = p.hz, look = null;
  if (p.rd) { const n = p.rd.length, at = i => p.rd[p.rd.closed ? (i+n*4) % n : clamp(i, 0, n-1)], k = Math.floor(p.i), a = at(k), b = at(k+1), f = p.i-k, x = lerp(a.x, b.x, f), z = lerp(a.z, b.z, f); tx = x-a.tz*p.off; tz = z+a.tx*p.off; const gap = Math.hypot(tx-p.x, tz-p.z);
    if (p.cross) { const s = p.cross; p.off += s*p.sp*1.15*dt; look = Math.atan2(-a.tz*s, a.tx*s); walk = 1; if (p.off*s > 8.3) { p.off = s*8.3; p.e = s; p.cross = 0; } }
    else if (gap < 1.5) { p.i += p.dir*p.sp*dt/3.03; walk = 1; look = Math.atan2(a.tx*p.dir, a.tz*p.dir); const nx = at(Math.floor(p.i)+p.dir); if (!okWalk(nx, p.e) || !p.rd.closed && (p.i < 2 || p.i > n-3)) { p.dir *= -1; p.i += p.dir*.3; } else if (a.zebra && p.last !== k) { p.last = k; if (Math.random() < .45 && okWalk(a, -p.e) && !cars.some(c => c.speed > 1.5 && Math.hypot(c.x-a.x, c.z-a.z) < 32)) p.cross = -p.e; } } }
  const dx = tx-p.x, dz = tz-p.z, d = Math.hypot(dx, dz); if (d > .06) { const m = Math.min(d, (p.rd ? p.sp*2.2 : p.sp*1.4)*dt); p.x += dx/d*m; p.z += dz/d*m; if (d > .5) { walk = 1; look = Math.atan2(dx, dz); } }
  else if (!p.rd && !p.cow) { const c = close[0]; if (c && Math.hypot(c.x-p.x, c.z-p.z) < 22) { look = Math.atan2(c.x-p.x, c.z-p.z); if (p.wave <= 0 && Math.random() < dt*.5) { p.wave = 2; if (isLocal(c) && Math.random() < .4) speak(p, pick(TALK.hello)); } } }
  if (look !== null) p.yaw += wrap(look-p.yaw)*(1-Math.exp(-7*dt)); if (p.wave > 0) { p.wave -= dt; return 2; } return walk;
}
// whatever happens, nobody is ever inside a car's outline: checked again after the cars have moved
function keepClear() {
  if (!pedM) return; for (const list of [peds, world.cows]) for (const p of list) for (let k = 0, again = true; again && k < 6; k++) { again = false; for (const c of cars) { const dx = p.x-c.x, dz = p.z-c.z; if (dx*dx+dz*dz > 40) continue; const [fx, fz] = c.f, m0 = p.cow ? .9 : .45, L = dx*fx+dz*fz, Q = dx*fz-dz*fx, m = c.s.hw+m0-Math.abs(Q); if (Math.abs(L) >= c.s.hl+m0 || m <= 0) continue; const s = Q >= 0 ? 1 : -1; p.x += fz*s*(m+.02); p.z -= fx*s*(m+.02); if (p.calm <= 0) p.calm = 1; again = true; } }
}
const hello = c => { for (const p of peds) if (Math.hypot(p.x-c.x, p.z-c.z) < 18 && p.calm <= 0) { p.wave = 2; p.yaw = Math.atan2(c.x-p.x, c.z-p.z); goalAdd('hello'); if (Math.random() < .5) speak(p, pick(TALK.hello)); } };
const pM = new THREE.Matrix4(), pC = new THREE.Color();
function people(dt) {
  if (!pedM) return; const ct = pedM.map(() => 0), eyes = views.map(v => v.cam.position), R0 = coarse ? 90 : 130;
  const draw1 = (p, m, i) => { pM.compose(sP.set(p.x, p.y, p.z), sQ.setFromAxisAngle(UPV, p.yaw), sS.set(p.s, p.s, p.s)); m.setMatrixAt(i, pM); };
  for (const p of peds) { const d = Math.min(...eyes.map(e => Math.hypot(e.x-p.x, e.z-p.z))); if (d > 240) continue; const close = d < 90 ? cars.filter(c => Math.abs(c.x-p.x) < 24 && Math.abs(c.z-p.z) < 24) : [], w = pedStep(p, dt, close); if (d > R0) continue; const m = pedM[p.v], i = ct[p.v]++; draw1(p, m, i); m.setColorAt(i, pC.setRGB(...p.c)); setLook(m.geometry, i, p); m.userData.w.setX(i, w); }
  pedM.forEach((m, v) => { m.count = ct[v]; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.userData.w.needsUpdate = true; for (const k of ['aSkin', 'aHair', 'aLegs']) m.geometry.attributes[k].needsUpdate = true; });
  let n = 0; for (const p of world.cows) { const d = Math.min(...eyes.map(e => Math.hypot(e.x-p.x, e.z-p.z))); if (d > 220) continue; pedStep(p, dt, d < 90 ? cars.filter(c => Math.abs(c.x-p.x) < 24 && Math.abs(c.z-p.z) < 24) : []); draw1(p, world.cowM, n++); } world.cowM.count = n; world.cowM.instanceMatrix.needsUpdate = true;
  bubbleStep(dt);
}
