// Crumple derby: cars, crashes, rivals, races, menus and the main loop.
const PAINTS = [['Sun yellow', '#ffc917'], ['Brick red', '#e5392b'], ['Voodoo blue', '#2c82e8'], ['Army green', '#7f9440'], ['Hot pink', '#ff5fa2'], ['Tangerine', '#ff8424'], ['Teal', '#16b3a6'], ['Primer gray', '#a7abb8'], ['Grape', '#8a56d6'], ['Mint', '#8fe0b0'], ['Cream', '#f6e7c1'], ['Oxblood', '#8e2436'], ['Solid gold', '#e8b31a'], ['Electric lime', '#b9f02e'], ['Midnight', '#2f2a6e'], ['Diamond', '#c4f3ff'], ['Molten lava', '#ff5a1a']]; // the last five are prizes

/* ---------- saved choices ---------- */
const KEY = 'crumple-derby', opt = { car: 'fj', paint: 0, num: '07', car2: 'crownvic', paint2: 2, mode: 'all', rivals: 7, arena: 'bowl', who: 'solo', alone: false, name: '', mute: false, music: true, best: null, nuts: [], won: {}, times: {}, goals: {}, done: [], goal: '', pad: 'stick', gfx: 'auto', res: 'auto' };
try { Object.assign(opt, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
{ const ok = (k, t, d) => { if (!t(opt[k])) opt[k] = d; }; ok('car', v => SPECS[v], 'fj'); ok('car2', v => SPECS[v], 'crownvic'); ok('paint', v => PAINTS[v], 0); ok('paint2', v => PAINTS[v], 2); ok('rivals', v => [5,7,11].includes(v), 7); ok('arena', v => ARENAS.some(a => a.id === v), 'bowl'); ok('nuts', Array.isArray, []); ok('pad', v => v === 'stick' || v === 'pedals', 'stick'); ok('gfx', v => GFX.includes(v), 'auto'); ok('res', v => RES.includes(v), 'auto'); ok('won', v => v && typeof v === 'object', {}); ok('times', v => v && typeof v === 'object', {}); ok('who', v => v === 'solo' || v === 'split', 'solo'); opt.num = String(opt.num).replace(/\D/g, '').slice(0, 2) || '07'; opt.name = String(opt.name).slice(0, 14); opt.alone = opt.alone === true; }
setGfx(opt.gfx, opt.res); goalsLoad(); if (!paintOpen(opt.paint)) opt.paint = 0; if (!paintOpen(opt.paint2)) opt.paint2 = 2;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch (e) {} };

/* ---------- match state ---------- */
let cars = [], locals = [], player = null, nextId = 0, state = 'menu', paused = false, now = 0, hype = 0, stop = 0, slow = 0, count = 0, over = false, resT = 0, match = null, race = null, dayT = 0, wiping = false;
const debris = [], flying = [];
const isLocal = c => locals.includes(c);

function fling(m, car, power) {
  if (!m || m.userData.gone) return; m.userData.gone = true; m.updateWorldMatrix(true, false); scene.attach(m);
  const f = rnd(TAU); debris.push({ m, vx: car.vx*.6 + Math.sin(f)*power, vy: rnd(4, 7) + Math.max(0, car.vy*.4), vz: car.vz*.6 + Math.cos(f)*power, rx: rnd(-7, 7), ry: rnd(-7, 7), t: 0 });
}


/* ---------- cars ---------- */
const myName = () => opt.name.trim() && nameOk(opt.name) ? opt.name.trim() : 'Player';
const wheels = {}; for (const k of ALLK) { const w = wheels[k] = new THREE.InstancedMesh(buildWheel(k), toon(.31+ALLK.indexOf(k)*.02), 80); w.castShadow = true; w.receiveShadow = true; w.frustumCulled = false; scene.add(w); }

function numTex(num, paint) {
  return tex(256, 256, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); c.clearRect(62, 0, 194, 194); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(160, 96, 92, 0, 7); c.fill(); c.fillStyle = '#1d1526'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '124px Knewave, Impact, sans-serif'; c.fillText(num, 158, 100, 160); });
}

class Car {
  constructor(kind, paint, num, x, z, yaw) {
    const s = SPECS[kind], id = (nextId++ * .3819) % 1;
    Object.assign(this, { kind, s, paint, num, x, z, yaw, remote: false, net: null, name: '', team: s.team, gy: ground(x, z), gr: true, air: 0, n: new THREE.Vector3(0, 1, 0), road: 0, wet: 0, vx: 0, vz: 0, w: 0, hp: 100, zone: { front: 0, rear: 0, left: 0, right: 0 }, boost: .4, boosting: false, thr: 0, steer: 0, hand: false, dead: false, kos: 0, hits: 0, dealt: 0, lastBy: null, lastT: -9, idle: 0, y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, spin: 0, sa: 0, ai: null, sm: 0, prev: null, out: 0, cool: new Map() });
    this.I = s.mass * ((s.hl*2)**2 + (s.hw*2)**2) / 12;
    this.g = new THREE.Group(); this.b = new THREE.Group(); this.g.add(this.b); scene.add(this.g);
    this.tex = numTex(num, paint); this.mat = toon(id, { map: this.tex }); const P = buildCar(kind, paint); this.parts = {};
    for (const k of ['body', 'hood', 'front', 'rear', 'spare', 'engine']) if (P[k]) { const m = this.parts[k] = new THREE.Mesh(P[k], this.mat); m.castShadow = m.receiveShadow = true; if (k === 'hood') { P[k].translate(...P.hoodPivot.map(v => -v)); m.position.set(...P.hoodPivot); } m.userData.rest = m.position.clone(); this.b.add(m); }
    this.parts.engine.visible = false; this.y = this.gy; this.g.rotation.order = 'YXZ'; this.rest = this.parts.body.geometry.attributes.position.array.slice(); this.sync(0);
  }
  free() { this.parts && Object.values(this.parts).forEach(m => { m.geometry.dispose(); m.removeFromParent(); }); this.g.removeFromParent(); this.mat.dispose(); this.tex.dispose(); }
  get f() { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  drive(dt) {
    const s = this.s, W = here === 'world', [fx, fz] = this.f, rx = fz, rz = -fx; let vf = this.vx*fx + this.vz*fz, vl = this.vx*rx + this.vz*rz;
    const pat = !W && inPatch(this.x, this.z), off = W ? clamp((this.road-6)/3, 0, 1) : 0, rough = s.stats[3]/100, snow = W && this.y > 24 && cold(this.x, this.z) > .4; this.mud = pat && !A.snow;
    const G = W ? 1 - off*(.42 - .3*rough) - (snow ? .3*off : 0) : A.grip*(pat ? A.slick : 1), pace = W ? 1.72 - off*(.62 - .42*rough) : pat ? A.slow : 1;
    if (this.dead) { const k = Math.exp(-2.6*Math.min(1, G)*dt); vf *= k; vl *= k; this.w *= Math.exp(-3*dt); }
    else if (!this.gr && this.y - this.gy > .4) { this.air += dt; this.w += (this.steer*1.1 - this.w)*dt*1.5; }
    else {
      const worn = W ? 1 : 1 - .4*clamp(this.zone.front/70, 0, 1), bo = this.boosting = this.wantBoost && this.boost > .01 && this.thr > 0; if (bo) this.boost = Math.max(0, this.boost - (W ? .26 : .42)*dt); else if (W) this.boost = Math.min(1, this.boost + (.05 + (Math.abs(vl) > 4 ? .16 : 0))*dt);
      const top = s.vmax * pace * (this.pace||1) * (bo ? 1.32 : 1) * (.8 + .2*worn) * (this.thr < 0 ? .62 : 1), bite = Math.min(1, .45 + G*.6);
      if (this.thr) { const want = this.thr * top, a = s.acc * (W ? 1.12 : 1) * worn * bite * (bo ? 1.9 : 1) * (Math.sign(vf) !== Math.sign(this.thr) && Math.abs(vf) > 1 ? 1.8 : 1) * (1 - .55*clamp(Math.abs(vf)/top, 0, 1)); vf += clamp(want - vf, -a*dt, a*dt); }
      else vf *= Math.exp(-(W ? .45 : .9)*Math.min(1, G+.2)*dt);
      if (this.hand) vf *= Math.exp(-(W ? .55 : 1.1)*dt);
      vl *= Math.exp(-s.grip * (this.hand ? (W ? .3 : .22) : 1) * G * dt);
      const bent = W ? 0 : (this.zone.left - this.zone.right) / 700, sp = Math.abs(vf);
      const tw = clamp(this.steer + (sp > 3 ? bent : 0), -1, 1) * s.turn * clamp(vf/6.5, -1, 1) * (this.hand ? 1.4 : 1) * (1 - (W ? .5 : .25)*clamp(sp/(s.vmax*(W ? 1.7 : 1)), 0, 1));
      this.w += (tw - this.w) * (1 - Math.exp(-6.5*Math.sqrt(Math.min(1, G))*dt));
      this.vr += (this.w * vf * .02 * (s.h > 1.6 ? 1.5 : 1)) * (W ? .6 : 1) * dt * 30; this.vp -= this.thr * dt * (bo ? 4 : 2);
      if (W) { vf -= (this.n.x*-fx + this.n.z*-fz)*7*dt; }
    }
    this.vx = fx*vf + rx*vl; this.vz = fz*vf + rz*vl; this.vf = vf; this.vl = vl;
    this.x += this.vx*dt; this.z += this.vz*dt; this.yaw += this.w*dt;
  }
  // a car owned by someone else's browser: glide toward what it last told us
  follow(dt) {
    const n = this.net; if (!n) return; const k = 1 - Math.exp(-9*dt), age = Math.min(.25, (performance.now()-n.t)/1000), tx = n.x + n.vx*age, tz = n.z + n.vz*age;
    if (Math.hypot(tx-this.x, tz-this.z) > 9) { this.x = tx; this.z = tz; this.yaw = n.yaw; this.y = n.y; }
    this.vx = lerp(this.vx, n.vx, k); this.vz = lerp(this.vz, n.vz, k); this.w = lerp(this.w, n.w, k); this.x += this.vx*dt + (tx-this.x)*k*.8; this.z += this.vz*dt + (tz-this.z)*k*.8; this.yaw += this.w*dt + wrap(n.yaw-this.yaw)*k*.8;
    const [fx, fz] = this.f; this.vf = this.vx*fx+this.vz*fz; this.vl = this.vx*fz-this.vz*fx; this.steer = n.steer; this.boosting = n.boosting;
  }
  // hills, jumps and landings. Driving into something very steep throws the car high in the air. That is on purpose: players love it, so keep it
  fallAndLand(dt) {
    const g = ground(this.x, this.z, this.y), d = g - this.gy; let up = Math.abs(d) > .8 ? 0 : clamp(d/dt, -30, 30); this.gy = g; this.vy -= 23*dt; this.y += this.vy*dt;
    if (this.y <= g) { const hit = this.vy - up; if (!this.gr && hit < -6) { this.vp += rnd(-.6, .6); this.landed = -hit; } this.y = g; this.vy = hit < -4 ? up - hit*.2 : Math.max(up, this.vy); this.gr = true; }
    else this.gr = this.y - g < .14;
  }
  sync(dt) {
    if (dt) {
      this.vp += (-this.pitch*130 - this.vp*9)*dt; this.pitch = clamp(this.pitch + this.vp*dt, -.4, .4); this.vr += (-this.roll*120 - this.vr*8)*dt; this.roll = clamp(this.roll + this.vr*dt, -.45, .45);
      this.spin += (this.vf||0)/this.s.wr*dt; this.sa += ((this.dead ? .5 : this.steer*.5) - this.sa)*Math.min(1, dt*12); if (this.dead) this.out = Math.min(1, this.out + dt*2);
      if (this.landed) { const l = this.landed; this.landed = 0; if (near(this.x, this.z) < 50) { for (let i = 0; i < 8; i++) smoke.add(this.x+rnd(-1.4,1.4), this.y+.3, this.z+rnd(-1.6,1.6), rnd(-4,4), rnd(.5,2), rnd(-4,4), rnd(.3,.6), .7, [.96,.80,.58]); sfx.crash(l*.45, near(this.x, this.z)); } if (isLocal(this)) { views[locals.indexOf(this)].shake = Math.min(.7, l*.04); if (here === 'world' && this.air > .75) { this.boost = Math.min(1, this.boost+.25); pow(this.x, this.y+2.4, this.z, this.air > 1.5 ? 'Huge air!' : 'Nice air!', 14, true, this); } } }
      if (this.gr) this.air = 0;
      if (here === 'world') { if (this.gr) { slopeN(this.x, this.z, sN); this.n.lerp(sN, 1-Math.exp(-10*dt)).normalize(); } } else this.n.set(0, 1, 0);
    }
    this.g.position.set(this.x, this.y, this.z); this.g.quaternion.setFromUnitVectors(UPV, this.n).multiply(sQ.setFromAxisAngle(UPV, this.yaw)); this.b.position.y = -.1*this.out; this.b.rotation.set(this.pitch, 0, this.roll + (this.dead ? .05 : 0)); this.g.updateMatrixWorld(true);
  }
  dent(lx, lz, dx, dz, amt) {
    const g = this.parts.body.geometry, p = g.attributes.position.array, c = g.attributes.aCol.array, n = g.attributes.normal.array, kp = g.attributes.aKP.array, o = this.rest, rad = 1.05 + amt*.8, cy = this.s.h*.44;
    const hit = new Uint8Array(p.length/9); for (let i = 0; i < p.length; i += 3) {
      if (kp[i/3*2+1] >= 100) continue; const d = Math.hypot(p[i]-lx, (p[i+1]-cy)*.65, p[i+2]-lz); if (d > rad) continue;
      const X = o[i], Y = o[i+1], Z = o[i+2], k = 1 - d/rad, h = .5 + .25*Math.sin(X*13.1+Z*7.3+Y*3) + .25*Math.sin(Z*17.7-Y*11.9+X*5), a = amt*k*(.45+.95*h);
      const q = [p[i]+dx*a, p[i+1] + (h-.5)*amt*k*.55, p[i+2]+dz*a], r = Math.hypot(q[0]-X, q[1]-Y, q[2]-Z), m = r > .5 ? .5/r : 1;
      p[i] = X+(q[0]-X)*m; p[i+1] = Y+(q[1]-Y)*m; p[i+2] = Z+(q[2]-Z)*m; hit[i/9|0] = 1;
      const v = i/3*2; if (kp[v] === 1 && h > .5) { const e = k*amt*1.5; for (let j = 0; j < 3; j++) c[i+j] = lerp(c[i+j], [.55,.42,.40][j], clamp(e*.7, 0, .5)); }
      if (kp[v] === 3 && amt > .22) { kp[v] = 0; c[i] = c[i+1] = c[i+2] = .3; }
    }
    if (this.hp < 45 && !this.smashed) { this.smashed = true; for (let v = 0, i = 0; v < kp.length; v += 2, i += 3) if (kp[v] === 2) { kp[v] = 0; c[i] = .13; c[i+1] = .11; c[i+2] = .18; } for (let i = 0; i < 10; i++) glow.add(this.x, 1.4, this.z, rnd(-5,5), rnd(2,6), rnd(-5,5), .1, .8, [.75,.95,1], 16); }
    for (let i = 0; i < p.length; i += 9) { if (!hit[i/9]) continue;
      const ax = p[i+3]-p[i], ay = p[i+4]-p[i+1], az = p[i+5]-p[i+2], bx = p[i+6]-p[i], by = p[i+7]-p[i+1], bz = p[i+8]-p[i+2]; const x = ay*bz-az*by, y = az*bx-ax*bz, z = ax*by-ay*bx, l = Math.hypot(x, y, z) || 1;
      for (let j = 0; j < 9; j += 3) { n[i+j] = x/l; n[i+j+1] = y/l; n[i+j+2] = z/l; }
    }
    for (const a of ['position', 'normal', 'aCol', 'aKP']) g.attributes[a].needsUpdate = true;
  }
  wear() {
    const z = this.zone, P = this.parts, loose = (m, d, ax, sag) => { if (m && !m.userData.gone) { m.rotation[ax] = sag; m.position.copy(m.userData.rest).add(d); } }, V = (x, y, k) => new THREE.Vector3(x, y, k);
    if (z.front > 46) fling(P.front, this, 5); else loose(P.front, V(0, z.front > 20 ? -.08 : 0, -z.front*.006), 'z', z.front > 20 ? .14 : 0);
    if (z.rear > 40) fling(P.rear, this, 5); else loose(P.rear, V(0, z.rear > 16 ? -.08 : 0, z.rear*.006), 'z', z.rear > 16 ? -.15 : 0);
    if (z.rear > 28) fling(P.spare, this, 4);
    if (z.front > 66 || this.dead) { fling(P.hood, this, 3); P.engine.visible = true; } else if (P.hood && !P.hood.userData.gone) { P.hood.rotation.x = z.front > 28 ? -.22 - (z.front-28)*.011 : 0; P.hood.rotation.z = z.front > 28 ? .06 : 0; }
  }
}

// cars a street away get one simple wheel shape for all, and cast no shadow
const farW = (() => { const b = new Builder(); b.part = 80; b.lathe([[.62,-.42],[.9,-.5],[1,-.3],[1,.3],[.9,.5],[.62,.42]], BLK, 0, 12, 'x'); for (const e of [-1, 1]) { b.part = 84; b.lathe([[.62,e*.38],[.2,e*.4],[.001,e*.4]], SIL, 1, 12, 'x'); } const m = new THREE.InstancedMesh(b.geo(), toon(.31), 160); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; })();
const wM = new THREE.Matrix4(), wL = new THREE.Matrix4(), wE = new THREE.Euler();
function drawWheels() {
  const n = {}; let nf = 0; for (const k in wheels) n[k] = 0;
  for (const c of cars) { const d = here === 'world' ? near(c.x, c.z) : 0, far = d > 48; if (c.far !== far) { c.far = far; for (const k in c.parts) if (c.parts[k].parent === c.b) c.parts[k].castShadow = !far; } c.b.visible = d < LV.cars; if (d < LV.cars) for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const s = c.s; wL.makeRotationFromEuler(wE.set(c.spin, i ? 0 : c.sa, c.dead && i !== (sx > 0 ? 1 : 0) ? sx*.28 : 0, 'YXZ')); wL.setPosition(sx*s.wx, s.wr - clamp(c.y-c.gy, 0, .5)*.4, s.wz[i]); wM.multiplyMatrices(c.g.matrixWorld, wL); if (far) { wM.scale(sS.set(s.ww, s.wr, s.wr)); farW.setMatrixAt(nf++, wM); } else wheels[c.kind].setMatrixAt(n[c.kind]++, wM); } }
  farW.count = nf; farW.visible = nf > 0; farW.instanceMatrix.needsUpdate = true; for (const k in wheels) { wheels[k].visible = n[k] > 0; wheels[k].count = n[k]; wheels[k].instanceMatrix.needsUpdate = true; }
}


/* ---------- collisions ---------- */
function zoneOf(c, px, pz) { const [fx, fz] = c.f, dx = px-c.x, dz = pz-c.z, l = (dx*fx+dz*fz)/c.s.hl, r = (dx*fz-dz*fx)/c.s.hw; return Math.abs(l) > Math.abs(r)*.92 ? (l > 0 ? 'front' : 'rear') : r > 0 ? 'left' : 'right'; }
const ZM = { front: 1, rear: .5, left: 1.3, right: 1.3 };
function corners(c) { const [fx, fz] = c.f, L = c.s.hl, Q = c.s.hw; return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([a, b]) => [c.x + fx*L*a + fz*Q*b, c.z + fz*L*a - fx*Q*b]); }
const inside = (c, p) => { const [fx, fz] = c.f, dx = p[0]-c.x, dz = p[1]-c.z; return Math.abs(dx*fx+dz*fz) <= c.s.hl+.02 && Math.abs(dx*fz-dz*fx) <= c.s.hw+.02; };
function crash(A, B) {
  const dx = B.x-A.x, dz = B.z-A.z; if (dx*dx+dz*dz > (A.s.hl+B.s.hl+1)**2 || Math.abs(A.y-B.y) > 1.6) return;
  const ax = [A.f, [A.f[1], -A.f[0]], B.f, [B.f[1], -B.f[0]]]; let best = 1e9, nx = 0, nz = 0;
  for (const [x, z] of ax) { const ext = c => { const [fx, fz] = c.f; return Math.abs(fx*x+fz*z)*c.s.hl + Math.abs(fz*x-fx*z)*c.s.hw; }, d = dx*x+dz*z, o = ext(A)+ext(B)-Math.abs(d); if (o <= 0) return; if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = x*s; nz = z*s; } }
  const pts = [...corners(A).filter(p => inside(B, p)), ...corners(B).filter(p => inside(A, p))]; let px = A.x+dx/2, pz = A.z+dz/2; if (pts.length) { px = pts.reduce((s, p) => s+p[0], 0)/pts.length; pz = pts.reduce((s, p) => s+p[1], 0)/pts.length; }
  const ma = 1/(A.s.mass*(A.dead ? 1.25 : 1)), mb = 1/(B.s.mass*(B.dead ? 1.25 : 1)), t = Math.max(best-.01, 0)*.7/(ma+mb); A.x -= nx*t*ma; A.z -= nz*t*ma; B.x += nx*t*mb; B.z += nz*t*mb;
  const ra = [px-A.x, pz-A.z], rb = [px-B.x, pz-B.z], va = [A.vx + A.w*ra[1], A.vz - A.w*ra[0]], vb = [B.vx + B.w*rb[1], B.vz - B.w*rb[0]], rv = [vb[0]-va[0], vb[1]-va[1]], vn = rv[0]*nx + rv[1]*nz;
  if (vn >= 0) return;
  const aVn = va[0]*nx+va[1]*nz, bVn = -(vb[0]*nx+vb[1]*nz), cr = (r, x, z) => r[1]*x - r[0]*z;
  const K = ma + mb + cr(ra, nx, nz)**2/A.I + cr(rb, nx, nz)**2/B.I, j = -(1.28)*vn/K;
  let tx = rv[0]-vn*nx, tz = rv[1]-vn*nz; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; const jt = -Math.min(tl/K, j*.28);
  const ix = nx*j + tx*jt, iz = nz*j + tz*jt;
  A.vx -= ix*ma; A.vz -= iz*ma; A.w -= cr(ra, ix, iz)/A.I*.85; B.vx += ix*mb; B.vz += iz*mb; B.w += cr(rb, ix, iz)/B.I*.85; A.w = clamp(A.w, -5, 5); B.w = clamp(B.w, -5, 5);
  const imp = -vn; if (imp < 2.4 || state === 'menu' || state === 'count') return; if ((A.cool.get(B)||0) > now) return; A.cool.set(B, now+.28); B.cool.set(A, now+.28);
  const base = (imp-2.4)*.78*(A.hurt||1), mt = A.s.mass+B.s.mass, hurt = (c, o, own, oth, sx, sz) => {
    const z = zoneOf(c, px, pz), agg = own > oth*1.25 ? .62 : own*1.25 < oth ? 1.2 : .95; let d = base*ZM[z]*agg*Math.pow(2*o.s.mass/mt, .3)/c.s.armor; if (isLocal(c)) d *= .8; if (here === 'world') d *= .35; if (c.remote) d = Math.min(d, 6);
    const [fx, fz] = c.f, lx = (px-c.x)*fz - (pz-c.z)*fx, lz = (px-c.x)*fx + (pz-c.z)*fz; if (!c.remote) c.zone[z] = Math.min(100, c.zone[z] + d*1.7);
    c.vr += (sx*fz - sz*fx)*imp*-.16; c.vp += (sx*fx+sz*fz)*imp*.12; if (imp > 7) { c.vy = Math.max(c.vy, 0) + Math.min(4.2, imp*.2); }
    const was = c.dead; if (!was) { if (!c.remote && here !== 'world') c.hp -= d; c.lastBy = o; c.lastT = now; if (!o.dead) { o.dealt += Math.min(d, c.hp+d); o.hits++; } c.idle = 0; if (!c.dead && !o.dead) c.boost = Math.min(1, c.boost + imp*.014); }
    c.dent(lx, lz, sx*fz - sz*fx, sx*fx + sz*fz, clamp(imp*.026, .06, .42)); c.wear(); if (!was && !c.remote && c.hp <= 0) wreck(c, o.dead ? null : o); return d; };
  const da = hurt(A, B, aVn, bVn, -nx, -nz), db = hurt(B, A, bVn, aVn, nx, nz); boom(px, pz, imp, A, B);
}
// a car corner or flank against something that never moves; (nx, nz) points into it
function bump(c, px, pz, nx, nz, d, hard = 1) {
  c.x -= nx*d; c.z -= nz*d; const r = [px-c.x, pz-c.z], vx = c.vx + c.w*r[1], vz = c.vz - c.w*r[0], vn = vx*nx+vz*nz; if (vn <= 0) return; const k = r[1]*nx - r[0]*nz, j = 1.35*vn/(1/c.s.mass + k*k/c.I);
  c.vx -= nx*j/c.s.mass; c.vz -= nz*j/c.s.mass; c.w = clamp(c.w - k*j/c.I*.7, -4, 4); c.idleHit = now;
  if (vn > 6 && !c.remote && state !== 'menu' && (c.cool.get('w')||0) < now) { c.cool.set('w', now+.5); const [fx, fz] = c.f, z = zoneOf(c, px, pz), W = here === 'world'; if (!c.dead) { const dm = (vn-6)*.55*hard*(isLocal(c) ? .8 : 1)*(W ? .25 : 1); if (!W) c.hp = Math.max(1, c.hp-dm); c.zone[z] = Math.min(100, c.zone[z]+dm*2); }
    c.dent(r[0]*fz-r[1]*fx, r[0]*fx+r[1]*fz, -(nx*fz-nz*fx), -(nx*fx+nz*fz), W ? .16 : .12); c.wear(); const n = near(px, pz); if (n < 45) sfx.crash(vn*.5, n); for (let i = 0; i < 5; i++) glow.add(px, c.y+.6, pz, rnd(-4,4)-nx*3, rnd(2,5), rnd(-4,4)-nz*3, .09, .5, [1,.85,.3], 15); if (isLocal(c)) { views[locals.indexOf(c)].shake = Math.max(views[locals.indexOf(c)].shake, Math.min(.7, vn*.02)); if (W && vn > 14) pow(px, c.y+1.8, pz, pick(['Bonk!', 'Crunch!', 'Oof!']), vn, true, c); } }
}
function post1(c, x, z, r, hard) { // round obstacle
  const [fx, fz] = c.f, dx = x-c.x, dz = z-c.z; let l = dx*fx+dz*fz, s = dx*fz-dz*fx; const L = c.s.hl, Q = c.s.hw; if (Math.abs(l) > L+r || Math.abs(s) > Q+r) return false; const cl = clamp(l, -L, L), cs = clamp(s, -Q, Q); let ex = l-cl, ez = s-cs, d = Math.hypot(ex, ez); if (d >= r) return false; if (d < .001) { ex = Math.sign(l)||1; ez = 0; d = 1; }
  const nx = (fx*ex+fz*ez)/d, nz = (fz*ex-fx*ez)/d, px = c.x+fx*cl+fz*cs, pz = c.z+fz*cl-fx*cs; bump(c, px, pz, nx, nz, Math.min(r-(d === 1 && !l ? 0 : Math.hypot(l-cl, s-cs)), 1.2), hard); return true;
}
function box1(c, o) { // a building: push out through its nearest face
  let D = 0, P = null, N = null; const L = (x, z) => [(x-o.x)*o.c-(z-o.z)*o.s, (x-o.x)*o.s+(z-o.z)*o.c], [fx, fz] = c.f, { hl, hw } = c.s; if (Math.hypot(c.x-o.x, c.z-o.z) > Math.hypot(o.hw, o.hd)+hl+hw) return;
  for (const [a, b] of [[1,1],[1,-1],[-1,1],[-1,-1],[0,1],[0,-1],[1,0],[-1,0]]) { const x = c.x+fx*hl*a+fz*hw*b, z = c.z+fz*hl*a-fx*hw*b, [u, v] = L(x, z), du = o.hw-Math.abs(u), dv = o.hd-Math.abs(v); if (du <= 0 || dv <= 0) continue; const [cu, cv] = L(c.x, c.z), out = Math.abs(cu)-o.hw > Math.abs(cv)-o.hd, d = out ? du : dv; if (d > D) { D = d; P = [x, z]; const s = Math.sign(out ? cu : cv)||1; N = out ? [-o.c*s, o.s*s] : [-o.s*s, -o.c*s]; } }
  if (P) bump(c, P[0], P[1], N[0], N[1], Math.min(D, 1.5), 1); for (const [a, b] of [[1,1],[1,-1],[-1,1],[-1,-1]]) { const u = a*(o.hw-.3), v = b*(o.hd-.3); post1(c, o.x+u*o.c+v*o.s, o.z-u*o.s+v*o.c, .3, 1); }
}
function walls(c) {
  if (here === 'world') { around(statics, c.x, c.z, o => { if (o.smash) { const s = o.smash; if (!s.gone && c.speed > 2 && Math.hypot(s.x-c.x, s.z-c.z) < c.s.hl+.5) { const [fx, fz] = c.f, dx = s.x-c.x, dz = s.z-c.z; if (Math.abs(dx*fz-dz*fx) < c.s.hw+o.r && Math.abs(dx*fx+dz*fz) < c.s.hl+o.r && c.y - s.y < 1.4) smash(s, c); } } else if (o.box) { if (c.y < o.h) box1(c, o); } else if (c.y < o.h) post1(c, o.x, o.z, o.r, 1); }); return; }
  if (c.y < -1) return; for (const [x, z, r] of A.circ) post1(c, x, z, r, 1);
  for (const p of corners(c)) { const d = sdf(p[0], p[1]); if (d <= 0) continue; const [nx, nz] = sdn(p[0], p[1]); if (A.open && Math.abs(nx) > .7) continue; bump(c, p[0], p[1], nx, nz, d); }
}
function smash(s, c) {
  if (s.k === 'snowman') return topple(s, c);
  s.gone = true; s.home = s.home || { x: s.x, y: s.y, z: s.z, ry: s.ry }; s.t = 0; s.vx = c.vx*1.15+rnd(-3,3); s.vz = c.vz*1.15+rnd(-3,3); s.vy = rnd(5, 9); s.wx = rnd(-9, 9); s.wz = rnd(-9, 9); s.rx = s.rz = 0; flying.push(s); const n = near(s.x, s.z); if (n < 60) sfx.crash(5, n);
  for (let i = 0; i < 5; i++) glow.add(s.x, s.y+.8, s.z, rnd(-5,5)+c.vx*.4, rnd(2,6), rnd(-5,5)+c.vz*.4, .12, .7, pick([[1,.8,.4],[.9,.6,.3],[1,1,.9]]), 14); if (isLocal(c)) { c.boost = Math.min(1, c.boost+.06); c.smashed2 = (c.smashed2||0)+1; if (here === 'world') goalAdd('smash'); }
}
function flySmash(dt) {
  for (let i = flying.length; i--;) { const s = flying[i]; s.t += dt; if (s.hide && s.t < 28) continue; if (s.t < 3.5) { s.vy -= 20*dt; s.x += s.vx*dt; s.y += s.vy*dt; s.z += s.vz*dt; s.rx += s.wx*dt; s.rz += s.wz*dt; const g = ground(s.x, s.z)+.3; if (s.y < g) { s.y = g; s.vy *= -.4; s.vx *= .6; s.vz *= .6; s.wx *= .5; s.wz *= .5; } setSmash(s); }
    else if (s.t > 28 && near(s.home.x, s.home.z) > 40) { Object.assign(s, s.home, { rx: 0, rz: 0, gone: false, hide: false }); setSmash(s); flying.splice(i, 1); } }
}
/* A snowman comes apart: three snowballs that bounce, roll downhill (growing as they go) and burst if they are hit hard,
   and a hat, nose, scarf and arms that tumble after them */
const bits = [], BITS = { ball: 150, hat: 24, nose: 24, scarf: 24, arm: 48 }; let bitM = null;
function makeBits() {
  const G = { ball: b => b.blob(0, 0, 0, 1, 1, 1, WHT, 0, 11, 7), hat: b => b.lathe([[.38,-.16],[.38,-.12],[.22,-.12],[.22,.22],[.01,.22]], BLK, 0, 12), nose: b => b.tube([0,.02,-.18], [0,-.02,.18], .05, hex('#ff8424'), 0, 6), scarf: b => b.lathe([[.28,-.065],[.31,0],[.28,.065]], hex('#e63428'), 0, 10), arm: b => b.tube([-.27,-.17,0], [.27,.17,0], .03, hex('#7a4a28'), 0, 4) }; bitM = {};
  Object.keys(G).forEach((k, i) => { const b = new Builder(); b.part = 1; G[k](b); const m = bitM[k] = new THREE.InstancedMesh(b.geo(), toon(.22+i*.13), BITS[k]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); });
}
function bit(k, x, y, z, vx, vy, vz, r, life, s = 1) { if (bits.filter(b => b.k === k).length >= BITS[k]) { const i = bits.findIndex(b => b.k === k); bits.splice(i, 1); } const b = { k, x, y, z, vx, vy, vz, r, s, life, t: 0, w: new THREE.Vector3(rnd(-6, 6), rnd(-4, 4), rnd(-6, 6)), q: new THREE.Quaternion(), cool: 0 }; bits.push(b); return b; }
function snowBurst(b, p = 5) { // a snowball goes to pieces
  const n = Math.round((b.r > .4 ? 12 : 8)*LV.puffs)+2; for (let i = 0; i < n; i++) { const a = rnd(TAU), h = rnd(-.2, 1), e = rnd(.35, 1)*b.r; bit('ball', b.x+Math.cos(a)*e, b.y+h*b.r*.7, b.z+Math.sin(a)*e, b.vx*.75+Math.cos(a)*rnd(p*.6), Math.max(0, b.vy)*.5+rnd(1.5, 3+p*.45), b.vz*.75+Math.sin(a)*rnd(p*.6), rnd(.07, .2)*(b.r > .4 ? 1.15 : 1), rnd(1.6, 3.4)).chunk = true; }
  for (let i = 0; i < 9; i++) smoke.add(b.x+rnd(-.4, .4), b.y+rnd(-.2, .5), b.z+rnd(-.4, .4), b.vx*.4+rnd(-3, 3), rnd(.5, 3), b.vz*.4+rnd(-3, 3), rnd(.25, .6), rnd(.5, 1), [.97,.99,1]);
  sfx.poof(p+3, near(b.x, b.z)); b.t = 1e9;
}
function topple(s, c) {
  if (!bitM) makeBits(); s.gone = s.hide = true; s.home = s.home || { x: s.x, y: s.y, z: s.z, ry: s.ry }; s.t = 0; flying.push(s); setSmash(s); const v = c.speed, C = Math.cos(s.ry), S = Math.sin(s.ry), at = (u, w) => [s.x+u*C+w*S, s.z-u*S+w*C], up = 1.5+v*.16;
  // the car takes the bottom away; the higher a ball sits, the more it is left behind to drop or go over the bonnet
  const B = [[.45, .5, 1.12, .3], [1.12, .37, .7, .75], [1.62, .265, .42, 1.15]].map(([y, r, k, u]) => bit('ball', s.x, s.y+y, s.z, c.vx*k+rnd(-1, 1), up*u, c.vz*k+rnd(-1, 1), r, rnd(9, 13)));
  const put = (k, u, y, w, f, h, r, sp) => { const [x, z] = at(u, w), b = bit(k, x, s.y+y, z, c.vx*f+rnd(-2, 2), h+rnd(1.5), c.vz*f+rnd(-2, 2), r, rnd(9, 12)); b.q.setFromAxisAngle(UPV, s.ry); b.w.set(rnd(-sp, sp), rnd(-sp, sp), rnd(-sp, sp)); return b; };
  put('hat', 0, 1.98, 0, .3, 5+v*.22, .16, 9); put('nose', 0, 1.6, .42, .55, 3+v*.12, .06, 14); put('scarf', 0, 1.38, 0, .5, 3+v*.14, .08, 7); for (const e of [-1, 1]) put('arm', e*.58, 1.37, .05, .6, 2.5+v*.12, .06, 11);
  if (v > 13) snowBurst(B[0], Math.min(12, v*.45)); if (v > 21) snowBurst(B[1], Math.min(12, v*.4)); const n = near(s.x, s.z); sfx.poof(4+v*.4, n);
  for (let i = 0; i < 10; i++) smoke.add(s.x+rnd(-.5, .5), s.y+rnd(.2, 1.6), s.z+rnd(-.5, .5), c.vx*.35+rnd(-2, 2), rnd(.5, 2.5), c.vz*.35+rnd(-2, 2), rnd(.25, .55), rnd(.5, 1), [.97,.99,1]);
  if (isLocal(c)) { c.boost = Math.min(1, c.boost+.12); goalAdd('smash'); goalAdd('snow'); pow(s.x, s.y+2.3, s.z, pick(['Poof!', 'Flump!', 'Splat!', 'Brrr!']), 8+v*.4, true, c); views[locals.indexOf(c)].shake = Math.max(views[locals.indexOf(c)].shake, .16); }
}
const bN = new THREE.Vector3(), bQ = new THREE.Quaternion(), bA = new THREE.Vector3();
function flySnow(dt) {
  if (!bitM) return; const n = Math.max(1, Math.ceil(dt*70)), h = dt/n; for (let i = 0; i < n; i++) for (const b of [...bits]) bitStep(b, h);
  const N = {}; for (const k in bitM) N[k] = 0; for (let i = bits.length; i--;) { const b = bits[i]; if (b.t > b.life) { bits.splice(i, 1); continue; } const k = (b.k === 'ball' ? b.r : 1)*clamp((b.life-b.t)/.8, 0, 1); bitM[b.k].setMatrixAt(N[b.k]++, sM.compose(sP.set(b.x, b.y, b.z), b.q, sS.setScalar(Math.max(k, .001)))); }
  for (const k in bitM) { bitM[k].count = N[k]; bitM[k].visible = N[k] > 0; bitM[k].instanceMatrix.needsUpdate = true; }
}
function bitStep(b, h) {
  if ((b.t += h) > b.life) return; const round = b.k === 'ball', big = round && !b.chunk; b.vy -= (b.k === 'hat' && b.vy < 0 ? 11 : 20)*h; b.x += b.vx*h; b.y += b.vy*h; b.z += b.vz*h; b.cool -= h;
  // the ground: bounce off the slope, then roll along it
  const g = ground(b.x, b.z, b.y); if (b.y < g+b.r) { slopeN(b.x, b.z, bN); b.y = g+b.r; const vn = b.vx*bN.x+b.vy*bN.y+b.vz*bN.z; if (vn < 0) { if (big && vn < -10.5) return snowBurst(b, -vn*.5); const e = vn < -1.2 ? (round ? .34 : .28) : 0; b.vx -= bN.x*vn*(1+e); b.vy -= bN.y*vn*(1+e); b.vz -= bN.z*vn*(1+e); }
    const f = Math.exp(-(big ? .35 : round ? 1.6 : 3.2)*h); b.vx *= f; b.vz *= f; if (round) { bA.set(bN.y*b.vz-bN.z*b.vy, bN.z*b.vx-bN.x*b.vz, bN.x*b.vy-bN.y*b.vx).multiplyScalar(1/b.r); b.w.lerp(bA, 1-Math.exp(-14*h)); } else b.w.multiplyScalar(Math.exp(-5*h));
    if (big && b.y > 24 && b.r < .85 && cold(b.x, b.z) > .4) b.r += Math.hypot(b.vx, b.vz)*h*.012; }
  const w = b.w.length(); if (w > .01) b.q.premultiply(bQ.setFromAxisAngle(bA.copy(b.w).multiplyScalar(1/w), w*h));
  // cars: shoved along by the sides, or tumbling over the bonnet and roof
  for (const c of cars) { const dx = b.x-c.x, dz = b.z-c.z, R = c.s.hl+b.r; if (dx*dx+dz*dz > R*R+1 || b.y > c.y+c.s.h+b.r+.2 || b.y < c.y-1) continue; const [fx, fz] = c.f, l = dx*fx+dz*fz, s = dx*fz-dz*fx, cl = clamp(l, -c.s.hl, c.s.hl), cs = clamp(s, -c.s.hw, c.s.hw), top = c.y+(l > c.s.hl*.35 ? c.s.h*.6 : c.s.h);
    if (cl === l && cs === s && b.y > top-.3) { if (b.y < top+b.r) { b.y = top+b.r; const rv = b.vy-c.vy; if (rv < 0) b.vy = c.vy-rv*.35; b.vx += (c.vx*.7-b.vx)*Math.min(1, 4*h); b.vz += (c.vz*.7-b.vz)*Math.min(1, 4*h); } continue; }
    if (b.y > top) continue; let el = l-cl, es = s-cs, d = Math.hypot(el, es); if (d >= b.r) continue; let push = b.r-d; if (d < .001) { const pl = c.s.hl-Math.abs(l), ps = c.s.hw-Math.abs(s); if (pl < ps) { el = Math.sign(l)||1; es = 0; push = pl+b.r; } else { es = Math.sign(s)||1; el = 0; push = ps+b.r; } d = 1; }
    const nx = (fx*el+fz*es)/d, nz = (fz*el-fx*es)/d; b.x += nx*push; b.z += nz*push; const vn = (b.vx-c.vx)*nx+(b.vz-c.vz)*nz; if (vn >= 0) continue; if (big && vn < -9 && b.t > .25) return snowBurst(b, -vn*.5); b.vx -= nx*vn*1.25; b.vz -= nz*vn*1.25; if (vn < -3) { b.vy += Math.min(4, -vn*.22); if (big && b.cool < 0) { b.cool = .3; sfx.poof(-vn*.5, near(b.x, b.z)); } } }
}
function boom(x, z, imp, A1, B) {
  const me = isLocal(A1) ? A1 : isLocal(B) ? B : null, mine = !!me, d = near(x, z), y = Math.max(A1.y, B.y); hype = Math.min(1, hype + imp*.035); sfx.crash(imp, d); if (d > 90) return;
  for (let i = 0, n = Math.min(18, imp*1.2|0); i < n; i++) glow.add(x, y+rnd(.4, 1), z, rnd(-8, 8), rnd(2, 8), rnd(-8, 8), rnd(.06, .15), rnd(.3, .8), pick([[1,.9,.35],[1,.6,.15],[1,1,.9]]), 17);
  for (let i = 0, n = Math.min(8, imp*.5|0); i < n; i++) smoke.add(x+rnd(-1,1), y+.4, z+rnd(-1,1), rnd(-3,3), rnd(.5,2), rnd(-3,3), rnd(.25,.55), rnd(.4,.8), dustCol());
  if (mine) { for (const c of [A1, B]) if (isLocal(c)) { const v = views[locals.indexOf(c)]; v.shake = Math.max(v.shake, Math.min(.8, imp*.045)); } if (imp > 9 && !Net.on) stop = .055; if (navigator.vibrate && touch) try { navigator.vibrate(Math.min(80, imp*5)); } catch (e) {} }
  if (imp > 6 && (mine || (imp > 11 && d < 34))) pow(x, y+1.9, z, imp > 17 ? pick(['Kerrunch!', 'Whammo!', 'Demolished!']) : imp > 11 ? pick(['Crunch!', 'Wham!', 'Smash!']) : pick(['Bonk!', 'Clang!', 'Thud!']), imp, mine, me);
}
const dustCol = () => here === 'world' ? [.96,.84,.62] : A.snow ? [.96,.98,1] : A.glow ? [.62,.60,.80] : [.95,.74,.52];
function wreck(c, by) {
  if (!c.remote && !cars.some(o => o !== c && !o.dead)) { c.hp = 1; if (c.sunk) { c.sunk = false; c.x = c.z = 0; c.y = 1; c.vx = c.vz = 0; } return; } // the last car standing always wins
  c.dead = true; c.killer = by ? cars.indexOf(by) : -1; c.hp = 0; c.thr = 0; c.boosting = false; if (!c.sunk) c.vy = 4.5; c.place = cars.filter(o => !o.dead).length + 1; hype = 1; c.wear();
  for (let i = 0; i < 16; i++) { glow.add(c.x+rnd(-1,1), 1, c.z+rnd(-1,1), rnd(-3,3), rnd(2,6), rnd(-3,3), rnd(.5,1.1), rnd(.4,.8), pick([[1,.55,.1],[1,.82,.2],[.95,.25,.1]])); smoke.add(c.x, 1.4, c.z, rnd(-3,3), rnd(3,6), rnd(-3,3), rnd(.5,.95), rnd(1,1.8), [.24,.2,.29]); }
  sfx.boom(near(c.x, c.z)); const nm = o => o === player && locals.length < 2 ? 'you' : isLocal(o) ? `Player ${locals.indexOf(o)+1}` : o.name || `#${o.num} ${o.s.name}`;
  if (by && by !== c) { by.kos++; by.boost = Math.min(1, by.boost+.35); }
  if (isLocal(by) && by !== c) { slow = calm || Net.on ? 0 : .7; pow(c.x, 2.6, c.z, c.sunk ? 'Splash!' : 'Wrecked!', 22, true, by); say(locals.length > 1 ? `${nm(by)} wrecked ${nm(c)}` : `You wrecked ${nm(c)}`, true); } else if (c === player && locals.length < 2) say(by ? `Wrecked by ${nm(by)}` : 'Your engine gave out', true); else say(by ? `${nm(by)} wrecked ${nm(c)}` : `${nm(c)} gave out`);
}


/* ---------- rivals ---------- */
const foe = (a, b) => a !== b && !b.dead && (!match || match.mode === 'all' || a.team !== b.team);
function think(c, dt) {
  const a = c.ai; a.t -= dt; a.back -= dt; const onMe = p => cars.filter(o => o !== c && !o.dead && o.ai && o.ai.tgt === p).length;
  if (!a.tgt || a.tgt.dead || a.t < 0) { a.t = rnd(2.5, 5); let bs = -1e9; a.tgt = null; const [fx, fz] = c.f; for (const o of cars) if (foe(c, o)) { const dx = o.x-c.x, dz = o.z-c.z, d = Math.hypot(dx, dz), al = (dx*fx+dz*fz)/(d||1), s = -d*.6 + al*7 + (100-o.hp)*.08 + rnd(9) + (isLocal(o) || o.remote ? 3 - Math.max(0, onMe(o)-1)*9 : 0) + (o === a.last ? -5 : 0); if (s > bs) { bs = s; a.tgt = o; } } a.rev = Math.random() < (c.zone.front > 45 ? .6 : .16); a.nerve = rnd(.82, 1); }
  c.hand = false; c.wantBoost = false; const T = a.tgt; if (!T) { c.thr = 0; c.steer = 0; return; }
  if (c.speed < 1.3 && now > 1) a.stuck += dt; else a.stuck = Math.max(0, a.stuck - dt*2);
  if (a.stuck > .65) { a.stuck = 0; a.back = rnd(.8, 1.5); a.bs = pick([-1, 1]); a.bd = a.dir === 1 ? -1 : 1; }
  if (a.back > 0) { c.thr = a.bd; c.steer = a.bs*.8; return; }
  const dir = a.dir = a.rev ? -1 : 1, d = Math.hypot(T.x-c.x, T.z-c.z), lead = clamp(d/16, 0, 1.1); let gx = T.x + T.vx*lead*.8, gz = T.z + T.vz*lead*.8; const rimGap = A.open ? 5.5 : 2, s = sdf(gx, gz); if (s > -rimGap) { const n = sdn(gx, gz); gx -= n[0]*(s+rimGap); gz -= n[1]*(s+rimGap); }
  const e = wrap(Math.atan2(gx-c.x, gz-c.z) - c.yaw - (dir < 0 ? Math.PI : 0)); c.steer = clamp(e*2.2, -1, 1)*dir; c.thr = dir*a.nerve; c.hand = Math.abs(e) > 1.3 && c.speed > 8 && d > 7;
  if (Math.abs(e) > 1.9 && d < 9) c.thr = dir*.45; c.wantBoost = dir > 0 && Math.abs(e) < .16 && d > 6 && d < 24 && c.boost > .3;
  const [fx, fz] = c.f; for (const [x, z, r] of A.circ) { const dx = x-c.x, dz = z-c.z, l = (dx*fx+dz*fz)*dir, q = dx*fz-dz*fx; if (l > 0 && l < 11 && l < d && Math.abs(q) < r+1.5) c.steer = (q > 0 ? -1 : 1)*dir; }
  const T2 = A.open ? 1.05 : A.grip < .5 ? 1.3 : .7, lx = c.x + c.vx*T2, lz = c.z + c.vz*T2; if (sdf(lx, lz) > (A.open ? -2.2 : -1.2) && c.speed > (A.open ? 3 : 7)) { const n = sdn(lx, lz); if (c.vx*n[0]+c.vz*n[1] > (A.open ? 2 : 5) && !(A.open && Math.abs(n[0]) < .7)) { c.thr = c.vx*fx+c.vz*fz > 0 ? -1 : 1; c.wantBoost = false; } }
}
function afterHit(c) { const a = c.ai; if (a && c.hits !== a.h) { a.h = c.hits; a.last = a.tgt; if (Math.random() < .75) { a.back = rnd(.55, 1.2); a.bd = -(a.dir||1); a.bs = rnd(-1, 1); a.t = Math.min(a.t, rnd(.6, 1.8)); } } }

// racers follow a list of road points
function follow(c, dt) {
  const a = c.ai, P = a.path, n = P.length; let b = 0; while (b < 12 && (a.loop || a.i < n-1)) { const p = P[a.i % n], q = P[(a.i+1) % n]; if ((c.x-q.x)*(q.x-p.x)+(c.z-q.z)*(q.z-p.z) > 0 || Math.hypot(p.x-c.x, p.z-c.z) < 7) { a.i++; b++; } else break; }
  const look = 3 + Math.round(c.speed*.28), g = P[a.loop ? (a.i+look) % n : Math.min(n-1, a.i+look)], far = P[a.loop ? (a.i+look*2+4) % n : Math.min(n-1, a.i+look*2+4)], s = a.side;
  const gx = g.x - g.tz*s*a.way, gz = g.z + g.tx*s*a.way, e = wrap(Math.atan2(gx-c.x, gz-c.z)-c.yaw), bend = Math.abs(wrap(Math.atan2(far.x-g.x, far.z-g.z)-Math.atan2(g.x-c.x, g.z-c.z)));
  c.steer = clamp(e*2.4, -1, 1); const cap = c.s.vmax*1.75*(1-clamp(bend-.25, 0, 1)*.55); c.thr = c.speed > cap ? -.3 : 1; c.hand = false; c.wantBoost = bend < .2 && c.boost > .5;
  // no headway for a while, for whatever reason: back on the road
  if (a.i !== a.li || !a.lt || c.fin || a.i > n-4) { a.li = a.i; a.lt = now; } else if (now-a.lt > 7) a.stuck = 9;
  if ((c.speed < 2 || a.stuck > 8) && !c.fin && a.i < n-4) { a.stuck += dt; if (a.stuck > 1 && a.stuck < 2.4) { c.thr = -1; c.steer = -c.steer; } if (a.stuck > 4) { const p = P[a.i % n]; Object.assign(c, { x: p.x, z: p.z, y: ground(p.x, p.z)+.5, yaw: Math.atan2(p.tx*a.way, p.tz*a.way), vx: 0, vz: 0, vy: 0, w: 0 }); a.stuck = 0; a.lt = now; } } else a.stuck = Math.max(0, a.stuck-dt*2);
}

/* ---------- sound ---------- */
const sfx = (() => {
  let A, out, eng, nz, crowd, mus, nextT = 0, stepN = 0; const init = () => { if (A) { A.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { A = new C(); } catch (e) { return; }
    out = A.createGain(); out.gain.value = opt.mute ? 0 : .55; const cp = A.createDynamicsCompressor(); out.connect(cp); cp.connect(A.destination);
    nz = A.createBuffer(1, A.sampleRate*1.5, A.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1;
    const g = A.createGain(), lp = A.createBiquadFilter(); g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 500; const o = ['sawtooth', 'square', 'sawtooth'].map((t, i) => { const x = A.createOscillator(); x.type = t; const q = A.createGain(); q.gain.value = [.5,.25,.35][i]; x.connect(q); q.connect(lp); x.start(); return x; }); lp.connect(g); g.connect(out); eng = { o, g, lp };
    const s = A.createBufferSource(), bp = A.createBiquadFilter(), cg = A.createGain(); s.buffer = nz; s.loop = true; s.playbackRate.value = .7; bp.type = 'bandpass'; bp.frequency.value = 900; mus = A.createGain(); mus.gain.value = opt.music ? .5 : 0; mus.connect(out); nextT = A.currentTime+.1; bp.Q.value = .6; cg.gain.value = 0; s.connect(bp); bp.connect(cg); cg.connect(out); s.start(); crowd = { cg, bp }; };
  const burst = (v, f, q, len, type = 'bandpass', rate = 1) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(), t = A.currentTime; s.buffer = nz; s.playbackRate.value = rate; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(60, f*.3), t+len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+len); s.connect(b); b.connect(g); g.connect(out); s.start(t, rnd(.8), len+.05); };
  const tone = (type, f0, f1, v, len, at = 0) => { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime+at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t+len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+len); o.connect(g); g.connect(out); o.start(t); o.stop(t+len+.02); }; let last = 0;
  return { init, poof(i, d) { if (!A) return; const v = clamp(i/14, .15, 1) * clamp(1.15-d/60, .08, 1); burst(v*.8, 1500, .4, .28, 'lowpass', .8); burst(v*.35, 4200, .5, .14); tone('sine', 150, 50, v*.5, .16); }, crash(i, d) { if (!A) return; const t = A.currentTime; if (t-last < .03) return; last = t; const v = clamp(i/16, .1, 1) * clamp(1.15-d/60, .08, 1); burst(v*.9, 2600, .7, .16+i*.012); burst(v*.7, 700, .5, .3, 'lowpass'); tone('sine', 120, 38, v*.9, .22); tone('square', rnd(300, 520), rnd(140, 210), v*.09, .12); if (i > 9) for (let k = 0; k < 4; k++) tone('triangle', rnd(1500, 3800), rnd(900, 1500), v*.07, .09, .05+k*.06); },
    boom(d) { if (!A) return; const v = clamp(1.2-d/70, .2, 1); burst(v, 900, .4, 1.1, 'lowpass', .5); tone('sine', 95, 26, v, .8); }, beep(f, l = .18) { if (A) tone('square', f, f, .16, l); }, horn(d = 0, k = 1) { if (A) { const v = .16*clamp(1.1-d/50, .1, 1); tone('sawtooth', 392*k, 388*k, v, .4); tone('sawtooth', 494*k, 490*k, v, .4); } },
    tick(c, on) { if (!A) return; const t = A.currentTime, live = on && c && !c.dead, sp = live ? Math.abs(c.vf||0) : 0, step = here === 'world' ? 9 : 6.5, gear = (sp % step)/step, f = c ? 62 - c.s.mass*12 : 45, hz = f*(1 + gear*.9 + sp*(here === 'world' ? .02 : .035) + (live && c.boosting ? .5 : 0)); eng.o[0].frequency.setTargetAtTime(hz, t, .05); eng.o[1].frequency.setTargetAtTime(hz/2, t, .05); eng.o[2].frequency.setTargetAtTime(hz*1.51, t, .05); eng.lp.frequency.setTargetAtTime(300+Math.min(sp, 22)*55+(live && c.thr ? 350 : 0), t, .08); eng.g.gain.setTargetAtTime(live ? .13+Math.abs(c.thr)*.07 : 0, t, .1); crowd.cg.gain.setTargetAtTime(on ? (here === 'world' ? .022 : .03+hype*.2) : .012, t, .25); crowd.bp.frequency.setTargetAtTime(750+hype*600, t, .3); },
    ding(k = 0) { if (A) for (const [i, f] of [[0, 784], [1, 988], [2, 1319]]) tone('triangle', f*(1+k*.12), f*(1+k*.12), .22, .22, i*.07); },
    // a small two-bar groove, written a beat ahead of time; busier in a derby, laid back on the island
    music() { if (!A || !opt.music || opt.mute || A.state !== 'running') return; if (nextT < A.currentTime-.5) nextT = A.currentTime+.05; const wild = state === 'play' && (here !== 'world' || race), len = 60/(wild ? 148 : 104)/4; while (nextT < A.currentTime+.18) { const s = stepN % 32, t = nextT, q = s % 16, root = [55, 55, 73.4, 65.4][(stepN >> 5) % 4]; const nt = (type, f, v, l) => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+l); o.connect(g); g.connect(mus); o.start(t); o.stop(t+l+.02); }, hit = (v, f, l) => { const x = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); x.buffer = nz; b.type = 'highpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+l); x.connect(b); b.connect(g); g.connect(mus); x.start(t, (s*.037)%1, l+.02); };
        if (wild ? q % 4 === 0 : q === 0 || q === 10) { const o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t+.13); g.gain.setValueAtTime(.4, t); g.gain.exponentialRampToValueAtTime(.001, t+.16); o.connect(g); g.connect(mus); o.start(t); o.stop(t+.18); } if (q === 4 || q === 12) hit(.16, 1500, .12); if (q % 2 === 0) hit(.05, 7000, .04);
        const B = wild ? [1,0,1,1,0,1,0,1,1,0,1,1,0,1.5,0,1.33] : [1,0,0,1,0,0,1.5,0,1,0,0,1.33,0,0,1.5,0]; if (B[q]) nt('square', root*B[q], .10, len*1.6); const M = [4,0,0,5,0,0,6,0,0,5,0,4,0,0,3,0,4,0,0,5,0,0,8,0,0,6,0,5,0,0,0,0][s]; if (M && (wild || (stepN >> 6) % 2)) nt('triangle', root*[1,1.125,1.2,1.5,2,2.25,2.4,2.67,3][M]*2, .09, len*2.4); stepN++; nextT += len; } },
    tune(on) { if (mus) mus.gain.value = on ? .5 : 0; },
    mute(m) { if (out) out.gain.value = m ? 0 : .55; }, hush() { if (A) { eng.g.gain.setTargetAtTime(0, A.currentTime, .05); crowd.cg.gain.setTargetAtTime(0, A.currentTime, .1); } } };
})();

/* ---------- input ---------- */
const keys = {}, stick = { x: 0, y: 0, on: false, back: false }, btn = {}; let touch = coarse;
const setTouch = v => { touch = v; document.body.classList.toggle('touch', v); }; setTouch(touch);
const DRIVE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Enter'];
const typing = e => e.target.tagName === 'INPUT', frozen = () => (paused || mapOpen || goalsOpen) && !Net.on;
addEventListener('keydown', e => {
  if (typing(e)) return; const live = state === 'play' || state === 'count';
  if (live && !paused && !mapOpen && !goalsOpen) { if (DRIVE.includes(e.code) && !(e.code === 'Enter' && e.target.tagName === 'BUTTON')) e.preventDefault(); if (!e.repeat) { if (e.code === 'KeyP' || e.code === 'Escape') pause(); else if (e.code === 'KeyH') honk(); else if (e.code === 'KeyC') camNext(0); else if (e.code === 'KeyN') mute(); else if (e.code === 'KeyE') act(); else if (e.code === 'KeyT') towAll(); else if (e.code === 'KeyM') bigMap(); else if (e.code === 'KeyG') showGoals(true); } }
  else if (e.code === 'KeyP' || e.code === 'Escape' || (mapOpen && e.code === 'KeyM') || (goalsOpen && e.code === 'KeyG')) { if (goalsOpen) showGoals(false); else if (mapOpen) bigMap(); else if (paused) pause(); } keys[e.code] = true;
});
addEventListener('keyup', e => { keys[e.code] = false; });
const letGo = () => { for (const k in keys) keys[k] = false; stick.end(); btn.clear(); };
let beeps = 0; const honk = () => { sfx.horn(); beeps++; if (inWorld()) hello(player); };
addEventListener('blur', () => { letGo(); if (state === 'play' && !paused && !Net.on && !mapOpen) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); sfx.hush(); if (state === 'play' && !paused && !Net.on && !mapOpen) pause(); } });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) setTouch(true); }, true);
// the stick appears under the thumb, anywhere on the left side, and follows it if it slides away
const buzz = n => { if (navigator.vibrate) try { navigator.vibrate(n); } catch (e) {} };
{ const zone = $('zone'), z = $('stick'), k = z.firstElementChild, R0 = 54; let id = null, cx = 0, cy = 0;
  const put1 = () => { z.style.left = cx+'px'; z.style.top = cy+'px'; z.style.right = z.style.bottom = 'auto'; }, mv = e => { let x = e.clientX-cx, y = e.clientY-cy; const l = Math.hypot(x, y), far = R0*1.35; if (l > far) { cx += x*(1-far/l); cy += y*(1-far/l); put1(); x *= far/l; y *= far/l; } const m = Math.min(1, R0/(Math.hypot(x, y)||1)); stick.x = x*m/R0; stick.y = y*m/R0; k.style.transform = `translate(${x*m}px,${y*m}px)`; };
  const end = () => { id = null; stick.x = stick.y = 0; stick.on = stick.back = false; k.style.transform = ''; z.classList.remove('on'); z.style.cssText = ''; };
  zone.addEventListener('pointerdown', e => { if (id !== null || document.body.classList.contains('pedals')) return; id = e.pointerId; try { zone.setPointerCapture(id); } catch (x) {} const r = z.getBoundingClientRect(), h = r.width/2, on = Math.hypot(e.clientX-r.left-h, e.clientY-r.top-h) < h; if (on) { cx = r.left+h; cy = r.top+h; } else { cx = clamp(e.clientX, h+6, innerWidth-h); cy = clamp(e.clientY, h+6, innerHeight-h-6); } z.classList.add('on'); put1(); stick.on = true; mv(e); e.preventDefault(); });
  zone.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); for (const n of ['pointerup', 'pointercancel']) zone.addEventListener(n, e => { if (e.pointerId === id) end(); }); stick.end = end;
  // buttons: a thumb can roll from one to the next without lifting, and near misses count
  const held = new Map(), all = [...document.querySelectorAll('#pads button,#arrows button')], show1 = () => { for (const b of all) { const on = [...held.values()].includes(b); btn[b.dataset.k] = on; b.classList.toggle('on', on); } };
  const at = (e, box) => { let q = null, d = 26; for (const b of all) { if (b.parentElement !== box || !b.offsetWidth) continue; const r = b.getBoundingClientRect(), c = Math.hypot(e.clientX-r.left-r.width/2, e.clientY-r.top-r.height/2)-r.width/2; if (c < d) { d = c; q = b; } } return q; };
  for (const box of [$('pads'), $('arrows')]) { const go1 = (e, first) => { const b = at(e, box), was = held.get(e.pointerId); if (!first && (b === was || !b || b.dataset.k === 'horn')) return; if (b) held.set(e.pointerId, b); show1(); if (b) { buzz(8); if (b.dataset.k === 'horn') honk(); } };
    box.addEventListener('pointerdown', e => { e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) {} go1(e, true); }); box.addEventListener('pointermove', e => { if (held.has(e.pointerId)) go1(e); }); for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, e => { held.delete(e.pointerId); show1(); }); }
  btn.clear = () => { held.clear(); show1(); }; }
for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, e => { if (touch && state !== 'menu') e.preventDefault(); }, { passive: false });
$('full').hidden = !document.fullscreenEnabled; $('n-ip').hidden = Net.relayed(); if (Net.byCloud()) $('n-ip').textContent = ' Messages go through our server. If it is busy, players\' devices connect directly and can see each other\'s IP address.';
addEventListener('contextmenu', e => { if (state === 'play' || touch && e.target.tagName !== 'INPUT') e.preventDefault(); });
const padWas = {};
function control(c) {
  const i = locals.indexOf(c), two = locals.length > 1, K = (...a) => a.some(k => keys[k]), wasd = !two || i === 0, arr = !two || i === 1;
  let t = ((wasd && K('KeyW')) || (arr && K('ArrowUp')) ? 1 : 0) - ((wasd && K('KeyS')) || (arr && K('ArrowDown')) ? 1 : 0), s = ((wasd && K('KeyA')) || (arr && K('ArrowLeft')) ? 1 : 0) - ((wasd && K('KeyD')) || (arr && K('ArrowRight')) ? 1 : 0), h = (wasd && K('Space')) || (two && i === 1 && K('Enter')) || (i === 0 && btn.hand), b = (wasd && K('ShiftLeft')) || (arr && K('ShiftRight')) || (i === 0 && btn.boost);
  // stick: a small dead spot in the middle, fine control near it and full lock at the edge. Only a clear pull down reverses, so a low thumb in a corner doesn't
  if (i === 0 && stick.on) { const a = clamp((Math.abs(stick.x)-.1)/.78, 0, 1); s = -Math.sign(stick.x)*Math.pow(a, 1.4); stick.back = stick.y > (stick.back ? .35 : .6) && stick.y > Math.abs(stick.x)*(stick.back ? .6 : 1.1); t = stick.back ? -1 : Math.hypot(stick.x, stick.y) > .16 ? 1 : 0; }
  if (i === 0) { if (btn.left || btn.right) s = (btn.left ? 1 : 0)-(btn.right ? 1 : 0); if (btn.gas) t = 1; if (btn.rev) t = -1; } if (b && !t) t = 1;
  const gs = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [], g = two ? (gs.length > 1 ? gs[i] : i === 1 ? gs[0] : null) : gs[0];
  if (g) { const x = Math.abs(g.axes[0]) > .15 ? g.axes[0] : 0, B = n => g.buttons[n] ? g.buttons[n].value : 0, once = (n, f) => { const k = i+':'+n, d = B(n) > .5; if (d && !padWas[k]) f(); padWas[k] = d; }; if (x) s = -x; if (B(7) > .1) t = B(7); if (B(6) > .1) t = -B(6); h = h || B(1) > .5; b = b || B(0) > .5; once(9, pause); once(2, act); once(3, () => camNext(i)); }
  c.steer += clamp(s-c.steer, -.09, .09); c.thr = t; c.hand = !!h; c.wantBoost = !!b;
}
const camNext = i => { const v = views[i]; if (v) v.mode = (v.mode+1) % 3; };

/* ---------- comic words, feed, HUD ---------- */
const words = Array.from({ length: 6 }, () => { const e = document.createElement('div'); e.className = 'pow'; e.innerHTML = '<svg viewBox="-110 -80 220 160" aria-hidden="true"><path/><path/></svg><b></b>'; $('fx').append(e); return { e, t: 9 }; }); let wi = 0;
const star = (k, r0) => { let s = ''; for (let i = 0; i < 26; i++) { const a = i/26*TAU, r = (i%2 ? .66 : 1)*(1+(Math.sin(i*7.3+r0)*.13)); s += `${i ? 'L' : 'M'}${(Math.cos(a)*100*r*k).toFixed(0)} ${(Math.sin(a)*70*r*k).toFixed(0)}`; } return s+'Z'; };
function pow(x, y, z, t, i, mine, who) { const w = words[wi = (wi+1) % words.length], li = who ? locals.indexOf(who) : -1; let v = li >= 0 ? views[li] : views[0]; if (li < 0 && views[1] && views[1].cam.position.distanceTo(sP.set(x, y, z)) < v.cam.position.distanceTo(sP)) v = views[1]; Object.assign(w, { x, y, z, v, t: 0, s: clamp(.55+i*.032, .6, 1.25)*(mine ? 1 : .62)*(v.w < 600 ? .72 : 1), r: rnd(-14, 14) }); const p = w.e.querySelectorAll('path'), r = rnd(9); p[0].setAttribute('d', star(1, r)); p[1].setAttribute('d', star(.78, r+1)); w.e.lastChild.textContent = t; w.e.className = 'pow k' + (Math.random()*3|0); }
const pv = new THREE.Vector3(), proj = (v, x, y, z) => { pv.set(x, y, z).project(v.cam); return pv.z < 1 ? [v.x+(pv.x+1)/2*v.w, v.y+(1-pv.y)/2*v.h] : null; };
function say(t, big) { const e = document.createElement('p'); e.textContent = t; if (big) e.className = 'me'; $('feed').prepend(e); while ($('feed').children.length > 3) $('feed').lastChild.remove(); setTimeout(() => e.remove(), 4200); }
const tags = Array.from({ length: 16 }, () => { const e = document.createElement('div'); e.className = 'tag'; e.innerHTML = '<span></span><i><u></u></i>'; $('fx').append(e); return e; });
for (const i of [0, 1]) $('cond'+i).innerHTML = `<svg viewBox="0 0 60 104" stroke="#1d1526" stroke-width="4" stroke-linejoin="round" aria-hidden="true"><path data-z="front" d="M10 32V16Q12 3 30 3t20 13v16L42 38H18z"/><path data-z="left" d="M10 32l8 6v32l-8 6z"/><path data-z="right" d="M50 32l-8 6v32l8 6z"/><path data-z="rear" d="M10 76l8-6h24l8 6v14q0 11-10 11H20q-10 0-10-11z"/><path d="M18 38h24v32H18z" fill="#31526b"/></svg><div><b></b><i class="hp"><u></u></i><span>Boost</span><i class="bo"><u></u></i></div>`;
const conds = [0, 1].map(i => { const e = $('cond'+i); return { e, z: Object.fromEntries([...e.querySelectorAll('[data-z]')].map(p => [p.dataset.z, p])), hp: e.querySelector('b'), hb: e.querySelector('.hp'), bo: e.querySelector('.bo u') }; });
const mm = $('map'), mc = mm.getContext('2d'); let hudT = 0;
const wearCol = v => v > 70 ? '#e02b22' : v > 40 ? '#ff8424' : v > 15 ? '#ffd23f' : '#fdf6e6', clock = t => `${Math.floor(Math.max(0,t)/60)}:${String(Math.floor(Math.max(0,t)%60)).padStart(2, '0')}`, ord = x => x + (x%100 > 10 && x%100 < 14 ? 'th' : ['th','st','nd','rd'][x%10] || 'th');
function hud(dt) {
  const live = state === 'play' || state === 'count', W0 = here === 'world';
  for (const w of words) { w.t += dt; const p = w.t < .85 && state === 'play' && proj(w.v, w.x, w.y, w.z); if (!p) { w.e.style.visibility = 'hidden'; continue; } const k = w.t < .1 ? .4 + w.t*8 : w.t < .18 ? 1.2-(w.t-.1)*2.5 : 1, o = w.t > .65 ? 1-(w.t-.65)*5 : 1, v = w.v; w.e.style.visibility = 'visible'; w.e.style.opacity = o; w.e.style.transform = `translate(${clamp(p[0], v.x+90, v.x+v.w-90)}px,${clamp(p[1], v.y+90, v.y+v.h-60) - w.t*26}px) translate(-50%,-50%) rotate(${w.r}deg) scale(${w.s*k})`; }
  tags.forEach((e, i) => { const c = cars[i], d = c && near(c.x, c.z), p = live && views.length < 2 && c && !isLocal(c) && !c.dead && !c.npc && d < (c.name ? 130 : 48) && proj(views[0], c.x, c.y+c.s.h+.75, c.z); if (!p || p[0] < 0 || p[0] > W) { e.style.visibility = 'hidden'; return; } e.style.visibility = 'visible'; e.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%) scale(${clamp(16/d, .55, 1)})`; const h = Math.ceil(c.hp); if (e._h !== h || e._c !== c || e._w !== W0) { e._h = h; e._c = c; e._w = W0; e.firstChild.textContent = c.name || c.num; e.firstChild.style.background = c.paint; e.lastChild.style.display = W0 ? 'none' : ''; e.lastChild.firstChild.style.width = h+'%'; e.classList.toggle('ally', !!match && match.mode === 'team' && player && c.team === player.team); } });
  if ((hudT -= dt) > 0 || !player || !live) return; hudT = .08;
  locals.forEach((p, i) => { const q = conds[i]; for (const k in p.zone) q.z[k].style.fill = wearCol(p.zone[k]); q.hp.textContent = W0 ? Math.round(p.speed*2.24) + ' mph' : Math.ceil(Math.max(0, p.hp)) + '%'; q.hb.hidden = W0; q.hb.firstChild.style.width = Math.max(0, p.hp)+'%'; q.hb.firstChild.style.background = p.hp < 25 ? '#e02b22' : p.hp < 50 ? '#ff8424' : '#16b3a6'; q.bo.style.width = p.boost*100+'%'; }); if (touch) $('pads').style.setProperty('--b', Math.round(player.boost*100)+'%');
  const L = cars.filter(c => !c.dead); let top = '', sub = '';
  if (race) { const r = rank(player); top = locals.length > 1 ? locals.map(p => ord(rank(p))).join(' and ') : `${ord(r)} of ${cars.length}`; sub = `${clock(now)}, gate ${Math.min(race.cps.length, (player.cp||0)+1)} of ${race.cps.length}`; }
  else if (W0) { top = whereAmI(player); sub = goalLine(player); }
  else { top = match && match.mode === 'team' ? `${L.filter(c => c.team === 'toyota').length} Toyota, ${L.filter(c => c.team === 'ford').length} Ford` : `${L.length} left`; sub = clock(now); }
  $('left').textContent = top; $('clock').textContent = sub; const lost = race && race.lost > .7 && locals.length < 2; $('warn').textContent = lost ? 'Turn around! The next gate is behind you.' : 'Hit somebody! Your engine is overheating.'; $('warn').hidden = !(state === 'play' && (lost || !W0 && locals.some(p => !p.dead && p.idle > 14))); mini(player);
}
const PLACES = [['Maple Farm',205,185,62],['Dent Town',66,150,74],['Rivet Harbour',-20,-355,70],['Frostbite Lodge',-90,-205,42],['Red Rock Canyon',255,-190,90],['Splash Bridge',-88,298,42]], whereAmI = p => { const I = isleAt(p.x, p.z); let b = I ? I.name : Math.hypot(p.x, p.z) > 440 ? BRIDGES[near2(roads.slice(12).map(r => near2(r, p.x, p.z)), p.x, p.z).r] || 'Open sea' : 'Dent Island', d = 95; for (const [n, x, z, r] of [...PLACES, ...SPOTS]) if (Math.hypot(p.x-x, p.z-z) < r) b = n; for (const v of VENUES) { const q = Math.hypot(p.x-v.x, p.z-v.z); if (q < d) { d = q; b = VNAME[v.a]; } } return b; };
const dot = (g, x, y, r, col, ring) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = ring || '#1d1526'; g.stroke(); };
function mini(p) {
  const w = mm.width, h = mm.height; mc.clearRect(0, 0, w, h); mc.save(); let X, Z, S;
  if (here === 'world') { S = race ? .62 : .8; X = x => w/2 - (x-p.x)*S; Z = z => h/2 - (z-p.z)*S; mc.beginPath(); mc.roundRect(3, 3, w-6, h-6, 34); mc.fillStyle = '#3aa8d0'; mc.fill(); mc.save(); mc.clip(); mc.drawImage(world.map, X(HALF), Z(HALF), 2*HALF*S, 2*HALF*S); const C = (x, z, r, col) => dot(mc, clamp(X(x), 14, w-14), clamp(Z(z), 14, h-14), r, col, '#fff'); if (race) { mc.beginPath(); race.path.forEach((q, i) => { if (i % 4 === 0) mc.lineTo(X(q.x), Z(q.z)); }); mc.lineJoin = 'round'; mc.lineWidth = 13; mc.strokeStyle = '#1d1526'; mc.stroke(); mc.lineWidth = 8; mc.strokeStyle = '#ffd23f'; mc.stroke(); race.cps.forEach((c, i) => { const q = race.path[c]; dot(mc, X(q.x), Z(q.z), 6, i < p.cp ? '#5fc24a' : '#fdf6e6'); }); const n = race.cps[p.cp||0]; if (n !== undefined) { const q = race.path[n]; C(q.x, q.z, 11, '#e02b22'); } } else { for (const v of VENUES) C(v.gate[0], v.gate[1], 10, v.col); for (const r of RACES) C(r.at[0], r.at[1], 7, r.col); const s = goalAt(p); if (s) starAt(mc, clamp(X(s[0]), 20, w-20), clamp(Z(s[1]), 20, h-20), 15); } mc.restore(); mc.beginPath(); mc.roundRect(3, 3, w-6, h-6, 34); mc.lineWidth = 6; mc.strokeStyle = '#1d1526'; mc.stroke(); }
  else { S = Math.min(w/(A.hx*2+6), h/(A.hz*2+4)); X = x => w/2 - x*S; Z = z => h/2 - z*S; mc.lineWidth = 5; mc.strokeStyle = '#1d1526'; mc.fillStyle = A.floor[0]; mc.beginPath(); mc.roundRect(X(A.hx), Z(A.hz), A.hx*2*S, A.hz*2*S, A.rad*S); mc.fill(); mc.stroke(); mc.fillStyle = A.pc[1]||'#000'; for (const m of A.patch) { mc.beginPath(); mc.arc(X(m[0]), Z(m[1]), m[2]*S, 0, 7); mc.fill(); } mc.fillStyle = '#1d1526'; for (const m of A.circ) { mc.beginPath(); mc.arc(X(m[0]), Z(m[1]), m[2]*S, 0, 7); mc.fill(); } }
  const s2 = here === 'world' ? 2.6 : S; for (const c of [...cars].sort((a, b) => isLocal(a) - isLocal(b) || b.dead - a.dead)) { if (c.sunk) continue; const x = X(c.x), y = Z(c.z), me = isLocal(c); if (x < 8 || y < 8 || x > w-8 || y > h-8 || c.npc) continue; mc.save(); mc.translate(x, y); mc.rotate(-c.yaw); const q = me ? 1.5 : 1, a = c.s.hw*s2*2.1*q, b = c.s.hl*s2*1.7*q; mc.fillStyle = c.dead ? '#5a4650' : c.paint; mc.lineWidth = me ? 5 : 3; mc.strokeStyle = me ? '#fff' : '#1d1526'; mc.beginPath(); if (me) { mc.moveTo(0, -b*1.3); mc.lineTo(a, b); mc.lineTo(-a, b); mc.closePath(); mc.stroke(); mc.strokeStyle = '#1d1526'; mc.lineWidth = 2; } else mc.rect(-a/2, -b/2, a, b); mc.stroke(); mc.fill(); mc.restore(); }
  mc.restore();
}
let mapOpen = false;
function bigMap() {
  if (here !== 'world' || !world || (race || goalsOpen) && !mapOpen) return; mapOpen = !mapOpen; $('atlas').hidden = !mapOpen; if (!mapOpen) { if (document.activeElement) document.activeElement.blur(); return; } letGo(); sfx.hush();
  const I = isleAt(player.x, player.z); drawAtlas(I ? ISLES.indexOf(I)+1 : Math.hypot(player.x, player.z) < 440 ? 0 : -1); $('mapx').focus();
}
// the map shows one island at a time, or the whole sea when at is -1. Pins on an island are places to travel to
let atlasAt = 0;
function drawAtlas(at) {
  atlasAt = at; const V = at < 0 ? { x: 0, z: -40, w: 2350 } : at ? { x: ISLES[at-1].x, z: ISLES[at-1].z, w: 660 } : { x: 0, z: 0, w: 960 }, c = $('chart'), g = c.getContext('2d'), k = c.width/V.w, q = world.map.width/(2*HALF), X = x => (V.x+V.w/2-x)*k, Z = z => (V.z+V.w/2-z)*k, inV = (x, z) => Math.abs(x-V.x) < V.w/2 && Math.abs(z-V.z) < V.w/2;
  g.fillStyle = '#3aa8d0'; g.fillRect(0, 0, c.width, c.height); g.drawImage(world.map, X(HALF), Z(HALF), world.map.width/q*k, world.map.width/q*k); if (at >= 0) for (const n of world.nuts) if (!opt.nuts.includes(n.id) && inV(n.x, n.z)) dot(g, X(n.x), Z(n.z), 6, '#ffc917'); for (const p of cars) if (!(p.ai && p.ai.traffic) && inV(p.x, p.z)) { g.save(); g.translate(X(p.x), Z(p.z)); g.rotate(-p.yaw); g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 9); g.lineTo(-9, 9); g.closePath(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = p.paint; g.fill(); g.restore(); }
  { const s = goalAt(player); if (s) starAt(g, clamp(X(s[0]), 26, c.width-26), clamp(Z(s[1]), 26, c.height-26), 20); } $('mapw').hidden = at < 0; $('atlas-p').textContent = at < 0 ? 'Pick an island to look closer. The star is your goal.' : 'Pick a place to travel there. Yellow dots are golden nuts, and the star is your goal.';
  const pals = Net.on ? cars.filter(c => c.remote && c.name && inV(c.x, c.z)).map(c => ({ x: c.x, z: c.z, n: c.name, c: '#16b3a6', k: 'p'+c.owner })) : [], pins = [...pals, ...(at < 0 ? [['Dent Island',0,40,'#e63428'], ...ISLES.map((I, i) => [I.name, I.x, I.z, ['#4fa838','#ff6a3c','#8fb6e0'][i]])].map(([n, x, z, c], i) => ({ x, z, n, c, k: 'i'+i })) : [...VENUES.map((v, i) => ({ x: v.gate[0], z: v.gate[1], n: ARENAS.find(a => a.id === v.a).name + (opt.won[v.a] ? ', won' : ''), c: v.col, k: 'v'+i })), ...RACES.map((r, i) => ({ x: r.at[0], z: r.at[1], n: r.name, c: r.col, k: 'r'+i })), ...SPOTS.map((s, i) => ({ x: s[1], z: s[2], n: s[0], c: '#fdf6e6', k: 's'+i }))].filter(p => inV(p.x, p.z)))];
  $('pins').innerHTML = pins.map(p => `<button type="button" data-fly="${esc(p.k)}"${p.k[0] === 'p' ? ' class="pal"' : ''} style="left:${clamp(X(p.x)/c.width*100, 9, 91)}%;top:${clamp(Z(p.z)/c.height*100, 3, 97)}%;--c:${p.c}">${esc(p.n)}</button>`).join(''); const seen = []; for (const b of $('pins').children) { let k = 0, r; for (; k < 26; k++) { r = b.getBoundingClientRect(); const o = seen.find(q => r.left < q.right+5 && r.right > q.left-5 && r.top < q.bottom+5 && r.bottom > q.top-5); if (!o) break; b.style.marginTop = (parseFloat(b.style.marginTop)||0) + o.bottom-r.top+6 + 'px'; } seen.push(r); }
}

/* ---------- places and flow ---------- */
const show = s => { state = s; document.body.dataset.s = s; document.body.dataset.h = here; };
function go(f) { if (wiping) return; wiping = true; const w = $('wipe'); w.className = 'in'; setTimeout(() => { try { f(); } finally { requestAnimationFrame(() => requestAnimationFrame(() => { w.className = 'out'; wiping = false; })); } }, calm ? 60 : 380); }
function clear() {
  cars.forEach(c => c.free()); debris.forEach(d => { d.m.geometry.dispose(); d.m.removeFromParent(); }); cars = []; locals = []; debris.length = 0; player = null; nextId = 0; race = null; bits.length = 0; flySnow(0); smoke.clear(); glow.clear(); for (const w of words) w.t = 9;
  const z = new THREE.Matrix4().makeScale(0,0,0); for (let i = 0; i < SK; i++) skid.setMatrixAt(i, z); skid.instanceMatrix.needsUpdate = true; $('feed').textContent = ''; for (const s of ['result', 'pause', 'atlas', 'goals']) $(s).hidden = true; paused = mapOpen = goalsOpen = over = false; document.body.classList.remove('racing'); resT = slow = stop = 0; now = 0; $('act').hidden = true; gateG.visible = false; letGo();
}
function toArena(id) { here = 'arena'; if (!arenaGroup || A.id !== id) setArena(id); arenaGroup.visible = true; if (world) world.visible = false; mood(A.theme); U.uHz.value.set(75, 330, .55); U.uFar.value = 95; skidTint(A.skid); }
function toWorld() { buildWorld(); here = 'world'; world.visible = true; if (arenaGroup) arenaGroup.visible = false; U.uHz.value.set(170, 950, .72); U.uFar.value = 165; skidTint([.33,.27,.40]); }
const mk = (k, p, n, x, z, y) => { const c = new Car(k, PAINTS[p][1], n, x, z, y); c.pi = p; cars.push(c); return c; };
const mine = i => i ? { k: opt.car2, p: opt.paint2, u: '88' } : { k: opt.car, p: opt.paint, u: opt.num }, split = () => opt.who === 'split' && !Net.on;
function addLocals(at) { const n = split() ? 2 : 1; setViews(n); for (let i = 0; i < n; i++) { const m = mine(i), c = mk(m.k, m.p, m.u, ...at(i)); locals.push(c); views[i].p = c; views[i].snap = true; views[i].yaw = c.yaw; views[i].shake = 0; } player = locals[0]; $('cond1').hidden = n < 2; document.body.classList.toggle('split', n > 1); }
let who2 = 0;
function garage() {
  clear(); match = null; toArena(opt.arena); setViews(1); show('menu'); const m = mine(who2); player = mk(m.k, m.p, m.u, 0, 0, .55); locals = [player]; views[0].p = player; $('cond1').hidden = true; document.body.classList.remove('split');
  const rest = KINDS.filter(k => k !== m.k), cols = [2, 4, 6, 5, 0, 1].filter(p => p !== m.p); [[5.2,-5.4,-.5],[-6.4,-9,1.1],[1.2,-12,.1],[10.5,-11,-.9]].forEach((q, i) => { if (!A.circ.some(o => Math.hypot(o[0]-q[0], o[1]-q[1]) < o[2]+2.5) && sdf(q[0], q[1]) < -2) mk(rest[(i*2+m.k.length) % rest.length], cols[i], ['88','31','54','19'][i], ...q); }); if (A.circ.some(o => Math.hypot(o[0], o[1]) < o[2]+3)) { for (const c of cars) { c.z += 11; c.x += A.id === 'scrap' ? 6 : 0; c.sync(0); } } ui();
}
/* the island */
function enterWorld(at) {
  sfx.init(); const net = Net.on; clear(); match = null; toWorld(); const p0 = roads[2].reduce((b, p) => Math.hypot(p.x+14, p.z-114) < Math.hypot(b.x+14, b.z-114) ? p : b), s = at || { x: p0.x, z: p0.z, yaw: Math.atan2(p0.tx, p0.tz) };
  addLocals(i => { const o = (i*4.4 - (split() ? 2.2 : 0)) + (net || wantNet() ? Math.random()*14-7 : 0); return [s.x + Math.cos(s.yaw)*o, s.z - Math.sin(s.yaw)*o, s.yaw]; }); for (const c of locals) { c.hp = 100; c.boost = 1; }
  makePeds(); for (const p of peds) Object.assign(p, { quiet: 0, leap: 0, calm: 0 });
  show('play'); hype = .1; if (opt.seen !== 2) { if (!opt.seen) say('Drive into a striped ring for a derby or a race', true); opt.seen = 2; save(); say('Three more islands lie across the bridges', true); } if (document.activeElement) document.activeElement.blur();
}
function tow(c) { const i = locals.indexOf(c); if (i < 0) return; let b = null, d = 1e9; for (const r of roads) for (const p of r) { const q = (p.x-c.x)**2+(p.z-c.z)**2; if (q < d) { d = q; b = p; } } if (race && c.cp) b = race.path[race.cps[c.cp-1]]; const yaw = race ? Math.atan2(b.tx*race.way, b.tz*race.way) : Math.abs(wrap(Math.atan2(b.tx, b.tz)-c.yaw)) < Math.PI/2 ? Math.atan2(b.tx, b.tz) : Math.atan2(-b.tx, -b.tz);
  const n = new Car(c.kind, c.paint, c.num, b.x, b.z, yaw); n.pi = c.pi; n.cp = c.cp; n.fin = c.fin; n.finP = c.finP; n.gl = c.gl; n.owner = c.owner; n.boost = c.boost; n.y += 1.2; n.gr = false; n.name = c.name; cars[cars.indexOf(c)] = n; locals[i] = n; views[i].p = n; views[i].snap = true; if (!i) player = n; c.free(); }
const towAll = () => { if (here !== 'world' || state !== 'play') return; tow(locals[0]); say('Towed back to the road, dents fixed'); };
// the ring the first player (or either, in split screen) is sitting in
let spot = null;
function findSpot() { spot = null; if (here !== 'world' || state !== 'play' || race) return; for (const c of locals) { VENUES.forEach((v, i) => { if (Math.hypot(c.x-v.gate[0], c.z-v.gate[1]) < 7.5) spot = { v, i }; }); RACES.forEach((r, i) => { if (Math.hypot(c.x-r.at[0], c.z-r.at[1]) < 7.5) spot = { r, i }; }); }
  const b = $('act'), o = invite(), label = (key, off, t, s) => { b.disabled = !!off; if (b._s === key+t+s) return; b._s = key+t+s; b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = t; b.lastChild.textContent = s; }, press = touch ? 'Tap' : 'Press E', title = q => q.rc >= 0 ? RACES[q.rc].name : ARENAS.find(a => a.id === q.arena).name;
  b.hidden = !(spot || call || o) || mapOpen || goalsOpen || paused; if (b.hidden) return;
  if (call) { const k = crew().length; label('c', 0, title(call), `Open to everyone, starts in ${Math.max(1, Math.ceil(call.t))}. ${k ? `${k} joined. ` : ''}${press} to start now`); }
  else if (o) label('i', joined === o.g.id, title(o.g), joined === o.g.id ? `You're in! Starts in ${o.g.t}` : `${o.n} is starting ${o.g.rc >= 0 ? 'a race' : 'a derby'} in ${o.g.t}. ${press} to join`);
  else { const cn = Net.world ? crew().length : 0, a = spot.v && ARENAS.find(q => q.id === spot.v.a), no = !canStart(); label('s', no, a ? a.name : spot.r.name, no ? `The host starts ${spot.r ? 'races' : 'derbies'}` : (a ? a.sub + '. ' : (opt.times[spot.r.id] ? `Your best: ${lap(opt.times[spot.r.id])}. ` : spot.r.sub + '. ')) + `${press} to enter` + (cn ? ` with ${cn} other ${cn > 1 ? 'drivers' : 'driver'}` : '')); } }
function act() {
  if (state !== 'play' || here !== 'world' || race || $('act').disabled) return; if (call) return launch();
  const o = invite(); if (o) { joined = o.g.id; joinT = 4; sfx.ding(2); say('You\'re in! Keep driving until it starts', true); return; }
  if (spot) callUp(spot.v ? { arena: spot.v.a, rc: -1 } : { arena: '', rc: RACES.indexOf(spot.r) }, 'world');
}
/* sign-up: in the open world an event waits a few seconds, and drivers anywhere on the islands can join it with one press */
let call = null, callId = 0, joined = 0, joinT = 0;
const CALL = 10, invite = () => { if (!Net.on || !Net.world || call || state !== 'play' || here !== 'world' || race) return null; let b = null; for (const [id, p] of Net.peers) if (p.s.g && p.s.g.id !== lastMatch && (!b || p.s.g.id === joined || b.g.id !== joined && p.s.g.id < b.g.id)) b = { id, n: p.s.n, g: p.s.g }; return b; };
function callUp(o, back) {
  if (!canStart() || wiping) return; if (call) return launch(); callId = 1+(Math.random()*9e8|0); joined = 0; const with1 = new Set(crew().map(q => q[0])), free = Net.on && Net.world ? [...Net.peers].filter(([id, p]) => p.s.w === 'w' && !with1.has(id)).length : 0;
  call = { ...o, id: callId, back, from: state, t: CALL }; if (!free) launch(); else if (state === 'play') say(`Asking ${free} other ${free > 1 ? 'drivers' : 'driver'} to join`);
}
function launch() { const c = call; if (!c || wiping) return; call = null; if (c.rc < 0) hostMatch(c.arena, c.back, c.id); else { const m = raceRoster(c.id); go(() => startRace(RACES[c.rc], m)); } }
function callStep(dt) {
  if (call && (state !== call.from || state === 'play' && (here !== 'world' || race))) call = null; if (call && (call.t -= dt) <= 0) launch();
  // hold on to a sign-up for a moment after the call ends, while the event itself loads
  if (joined) { if (state !== 'play' || here !== 'world' || race) joined = 0; else if ([...Net.peers.values()].some(p => p.s.g && p.s.g.id === joined)) joinT = 4; else if ((joinT -= dt) <= 0) { joined = 0; say('That one was called off'); } }
  const t = call ? `Starts in ${Math.max(1, Math.ceil(call.t))}, ${crew().length} joined. Start now` : ''; if (state === 'menu' && $('quick')._t !== t) { $('quick')._t = t; ui(); } if (state === 'end' && $('again')._t !== t) { $('again')._t = t; $('again').textContent = t || 'Go again'; }
}
const lap = t => `${Math.floor(t/60)}:${(t%60).toFixed(1).padStart(4, '0')}`;

/* derbies: the roster is plain data, so every browser in a room builds the same line-up */
let lastMatch = 0;
function hostMatch(arena, back, id = 1+(Math.random()*9e8|0)) {
  if (!canStart()) return; const r = [], used = new Set(), add = (o, m) => { let u = m.u; while (used.has(u)) u = String(2+Math.random()*97|0).padStart(2, '0'); used.add(u); r.push({ o, k: m.k, p: m.p, u }); };
  if (Net.on) { add(Net.me, mine(0)); for (const [id, p] of crew()) add(id, { k: p.s.k, p: p.s.p, u: p.s.u }); } else { add('L0', mine(0)); if (split()) add('L1', mine(1)); }
  const n = Math.max(opt.rivals+1, r.length + (r.length % 2)), team = opt.mode === 'team', cols = PAINTS.map((_, i) => i).slice(0, 12).filter(i => !r.some(q => q.p === i)).sort(() => Math.random()-.5); let ci = 0; const deck = { toyota: [], ford: [], all: [] }, deal = t => { const d = deck[t]; if (!d.length) d.push(...KINDS.filter(k => t === 'all' || SPECS[k].team === t).sort(() => Math.random()-.5)); return d.pop(); };
  while (r.length < n) { const T = r.filter(q => SPECS[q.k].team === 'toyota').length, F = r.length-T, t = team ? (T <= F ? 'toyota' : 'ford') : 'all'; add('', { k: deal(t), p: cols[ci++ % cols.length], u: String(2+Math.random()*97|0).padStart(2, '0') }); }
  const m = { id, lead: Net.me, arena, mode: opt.mode, r }; go(() => startMatch(m, back));
}
// who runs an event: in a private room the host, in the open world whoever started it. They drive the rivals and everybody else watches theirs
const canStart = () => !Net.on || Net.host || !!Net.world, ev = () => match || race, leads = m => !Net.on || m.lead === Net.me, inEv = (id, e = ev()) => { const p = Net.peers.get(id); return !!(e && p && p.s.i === e.id && p.s.w === 'd'); }, listed = (id, e = ev()) => !!e && (e.r.map ? e.r : e.m.r).some(q => q.o === id), canAgain = () => canStart() && (!Net.world || leads(ev()) || !inEv(ev().lead));
// who comes along: everyone in a private room, and in the open world whoever signed up, is next to you or was in the event you just finished
const crew = () => [...Net.peers].filter(([id, p]) => !Net.world || p.s.w === 'w' && !!callId && p.s.j === callId || (ev() ? inEv(id) : state === 'play' && here === 'world' && p.s.w === 'w' && Math.hypot(p.s.c[0]-player.x, p.s.c[1]-player.z) < 15)).sort((a, b) => a[0] < b[0] ? -1 : 1);
function startMatch(m, back) {
  sfx.init(); clear(); mineNow(m); match = { ...m, back: back || 'world' }; lastMatch = m.id; toArena(m.arena); hype = .4; const n = m.r.length, team = m.mode === 'team', cnt = { toyota: 0, ford: 0 }, tot = { toyota: 0, ford: 0 }; m.r.forEach(q => tot[SPECS[q.k].team]++); const L = [];
  m.r.forEach((q, i) => { let x, z, yaw; const t = SPECS[q.k].team; if (team) { const j = cnt[t]++, sd = t === 'toyota' ? -1 : 1, h = tot[t]; z = (j-(h-1)/2)*Math.min(8, A.hz*1.35/Math.max(1, h-1)); x = sd*A.hx*.66; if (sdf(x, z) > -4) x = sd*A.hx*.5; yaw = Math.atan2(-sd, 0); } else { let a = i/n*TAU + Math.PI; for (let g = 0; g < 30; g++) { x = Math.sin(a)*A.hx*.72; z = Math.cos(a)*A.hz*.7; if (!A.circ.some(o => Math.hypot(o[0]-x, o[1]-z) < o[2]+3.1) && !cars.some(o => Math.hypot(o.x-x, o.z-z) < 4.6)) break; a += .11; } yaw = Math.atan2(-x, -z); }
    const c = mk(q.k, q.p, q.u, x, z, yaw); c.owner = q.o; const me = Net.on ? q.o === Net.me : q.o[0] === 'L'; if (me) L.push(c); else if (q.o) { c.remote = true; const p = Net.peers.get(q.o); c.name = p ? p.s.n : 'Player'; } else if (!leads(match)) c.remote = true; if (!q.o) c.ai = { t: 0, back: 0, stuck: 0, dir: 1, bd: -1, bs: 0, h: 0, nerve: 1 }; });
  setViews(Math.max(1, L.length)); locals = L; player = L[0] || cars[0]; views.forEach((v, i) => { v.p = L[i] || player; v.snap = true; v.yaw = v.p.yaw; v.shake = 0; }); $('cond1').hidden = L.length < 2; document.body.classList.toggle('split', L.length > 1); count = 3.2; $('count').textContent = '3'; show('count'); if (document.activeElement) document.activeElement.blur(); try { window.focus(); } catch (e) {}
}
/* races */
// every gate stands on the track for the whole race: green once you are through it, orange with an arrow when it is next, yellow after that, checkered at the finish
const gateG = new THREE.Group(), gateKit = {}; {
  const make = (pole, ball0, c1, c2, n) => { const b = new Builder(); for (const s of [-1, 1]) { b.part = 1; b.cone(s*8.5, 0, 0, .7, .6, 8, hex(pole), 3, n); b.part = 2; b.blob(s*8.5, 8.4, 0, 1, 1, 1, hex(ball0), 3, n, 5); } for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const alt = (i+(c2 === '#1d1526' ? j : 0))%2; b.part = 3+(i+j)%2; b.box(-7.8+i*1.42, 6.4+j*1.1, 0, 1.42, 1.1, .4, hex(alt ? c1 : c2), 3); } return b.geo(); };
  for (const [k, ...q] of [['pass', '#3f9a4a', '#8fe06a', '#5fc24a', '#4fae3e', 7], ['later', '#e0a02a', '#fdf6e6', '#ffd23f', '#f5c02a', 7], ['next', '#e63428', '#ffd23f', '#ff6a2a', '#fdf6e6', 10], ['end', '#e63428', '#ffd23f', '#fdf6e6', '#1d1526', 10]]) { const m = gateKit[k] = new THREE.InstancedMesh(make(...q), toon(.52), 60); m.frustumCulled = false; m.receiveShadow = false; for (let i = 0; i < 60; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); gateG.add(m); }
  const b = new Builder(); b.part = 1; b.cone(0, 0, 0, .1, 1.7, 2.2, hex('#ff6a2a'), 3, 4); b.part = 2; b.box(0, 3, 0, 1, 1.6, 1, hex('#ffd23f'), 3); gateKit.arrow = mesh(b, toon(.53), gateG); scene.add(gateG); gateG.visible = false; }
// the line-up is plain data here too. Rivals start at the front and people at the back
function raceRoster(id = 1+(Math.random()*9e8|0)) {
  const r = [], used = new Set(), num = u => { while (used.has(u)) u = String(2+Math.random()*97|0).padStart(2, '0'); used.add(u); return u; }, add = (o, m) => r.push({ o, k: m.k, p: m.p, u: num(m.u) });
  if (Net.on) { add(Net.me, mine(0)); for (const [id, p] of crew()) add(id, { k: p.s.k, p: p.s.p, u: p.s.u }); r.sort(() => Math.random()-.5); } else { add('L0', mine(0)); if (split()) add('L1', mine(1)); }
  const grid = KINDS.slice().sort(() => Math.random()-.5), ai = []; for (let j = 0; r.length+ai.length < 6; j++) ai.push({ o: '', k: grid[j], p: (opt.paint+1+j*2) % 12, u: num(String(11+j*17)) }); return { id, lead: Net.me, r: [...ai, ...r] };
}
function startRace(r, m = raceRoster()) {
  sfx.init(); clear(); mineNow(m); match = null; lastMatch = m.id; toWorld(); document.body.classList.add('racing'); const P = racePath(r), cps = []; for (let i = 46; i < P.length-18; i += 40) cps.push(i); cps.push(P.length-2); const spotAt = j => { const p = P[Math.max(1, 16-(j>>1)*3)], s = (j%2 ? 1 : -1)*2.6; return [p.x-p.tz*s, p.z+p.tx*s, Math.atan2(p.tx, p.tz)]; };
  const L = m.r.map((q, j) => [q, j]), me = L.filter(([q]) => Net.on ? q.o === Net.me : q.o[0] === 'L'); if (Net.on) { for (const [q, j] of L) { const c = mk(q.k, q.p, q.u, ...spotAt(j)); c.owner = q.o; if (q.o === Net.me) locals = [c]; else { c.remote = !!q.o || !leads(m); if (q.o) { const p = Net.peers.get(q.o); c.name = p ? p.s.n : 'Player'; } } } player = locals[0] || cars[0]; setViews(1); Object.assign(views[0], { p: player, snap: true, yaw: player.yaw, shake: 0 }); $('cond1').hidden = true; document.body.classList.remove('split'); }
  else { addLocals(i => spotAt(me[i][1])); for (const [q, j] of L) if (!q.o) { const c = mk(q.k, q.p, q.u, ...spotAt(j)); c.owner = ''; } }
  cars.forEach((c, j) => { if (c.owner === '') { c.ai = { path: P, i: 18, loop: false, way: 1, side: (j%2 ? 1 : -1)*rnd(.8, 2.6), stuck: 0, h: 0 }; c.pace = rnd(.9, 1.01); } });
  for (const c of cars) { c.cp = 0; c.boost = .6; } race = { r, m, id: m.id, lead: m.lead, path: P, cps, way: 1, lost: 0 }; hype = .5; count = 3.2; $('count').textContent = '3'; show('count'); if (document.activeElement) document.activeElement.blur();
}
const gM = new THREE.Matrix4(), gQ = new THREE.Quaternion();
function gatesFor(p) { // in split screen each half shows its own driver's next gate
  gateG.visible = !!race; if (!race || !p) return; const n = race.cps.length, k = Math.min(p.cp||0, n), key = race.id+':'+k; { const q = race.path[race.cps[Math.min(k, n-1)]]; gateKit.arrow.visible = k < n; gateKit.arrow.position.set(q.x, ground2(q.x, q.z)+10.4+Math.sin(U.uTime.value*4)*.5, q.z); gateKit.arrow.rotation.y = U.uTime.value*2; }
  if (gateG.userData.key === key) return; gateG.userData.key = key; const ct = { pass: 0, later: 0, next: 0, end: 0 }, seen = [];
  // nearest in race order first, so that on a second lap old gates don't stand on top of new ones
  for (const i of race.cps.map((_, i) => i).sort((a, b) => (a < k)-(b < k) || Math.abs(a-k)-Math.abs(b-k))) { const q = race.path[race.cps[i]]; if (i !== n-1 && seen.some(o => Math.hypot(o.x-q.x, o.z-q.z) < 30)) continue; seen.push(q); const t = i < k ? 'pass' : i === n-1 ? 'end' : i === k ? 'next' : 'later'; gM.compose(sP.set(q.x, ground2(q.x, q.z), q.z), gQ.setFromAxisAngle(UPV, Math.atan2(q.tx, q.tz)), sS.set(1, 1, 1)); gateKit[t].setMatrixAt(ct[t]++, gM); }
  for (const t in ct) { gateKit[t].count = ct[t]; gateKit[t].instanceMatrix.needsUpdate = true; }
}
const prog = c => c.fin ? 1e6-c.fin : c.cp*1000 - (race.cps[c.cp] === undefined ? 0 : Math.hypot(c.x-race.path[race.cps[c.cp]].x, c.z-race.path[race.cps[c.cp]].z)), rank = c => 1 + cars.filter(o => o !== c && prog(o) > prog(c)).length;
function raceStep(dt) {
  const lead = Math.max(...cars.filter(c => !c.ai).map(prog)); for (const c of cars) { if (c.remote) continue; const k = race.cps[c.cp]; if (k === undefined) continue; const p = race.path[k]; if (c.ai ? c.ai.i >= k && (c.ai.i > k+14 || Math.hypot(c.x-p.x, c.z-p.z) < 40) || Math.hypot(c.x-p.x, c.z-p.z) < 17 : Math.hypot(c.x-p.x, c.z-p.z) < 12.5) { c.cp++; if (isLocal(c)) { sfx.ding(c.cp % 4); c.boost = Math.min(1, c.boost+.12); if (touch) buzz(18); for (const s of [-8.5, 8.5]) for (let i = 0; i < 9; i++) glow.add(p.x-p.tz*s, ground2(p.x, p.z)+rnd(5, 9), p.z+p.tx*s, rnd(-4, 4), rnd(1, 7), rnd(-4, 4), rnd(.12, .24), rnd(.5, 1), pick([[.56,.9,.4],[1,.85,.25],[1,1,.95]]), 12); } if (c.cp === race.cps.length) { c.fin = now; if (isLocal(c)) { hype = 1; pow(c.x, c.y+2.6, c.z, 'Finish!', 20, true, c); c.finP = rank(c); } } } if (c.ai) c.pace = clamp(lerp(c.pace, 1 + clamp((lead-prog(c))/2600, -.13, .10), .002), .84, 1.08); }
  { const p = player, k = race.cps[p.cp], g = k !== undefined && race.path[k], q = g && race.path[Math.max(0, k-1)], away = g && p.speed > 6 && p.vx*(g.x-p.x)+p.vz*(g.z-p.z) < -.35*p.speed*Math.hypot(g.x-p.x, g.z-p.z); let on = false; if (away) { let b = null, d = 1e9; for (let i = Math.max(0, k-46); i <= k; i++) { const o = race.path[i], e = (o.x-p.x)**2+(o.z-p.z)**2; if (e < d) { d = e; b = o; } } on = p.vx*b.tx+p.vz*b.tz < 0; } race.lost = on ? race.lost+dt : 0; }
  if (state === 'end' && race.shown !== cars.filter(c => c.fin).length) { race.shown = cars.filter(c => c.fin).length; raceTitle(); standings(); }
  if (!resT && state !== 'end' && locals.every(c => c.fin)) { const p = locals[0], best = Math.min(...locals.map(c => c.fin)), old = opt.times[race.r.id]; resT = 1.6; over = true; raceTitle(); $('r-s').textContent = `${race.r.name} in ${lap(best)}.`; standings(); if (!old || best < old) { opt.times[race.r.id] = best; $('r-b').textContent = old ? `New best! The old one was ${lap(old)}.` : 'First time on the board.'; } else $('r-b').textContent = `Your best is ${lap(old)}.`; if (rank(p) === 1 || locals.length > 1 && locals.some(c => rank(c) === 1)) race.first = 1; if (locals.length > 1 || cars.some(c => c.remote && c.owner)) goalSet('friend', 1); save(); }
}
// online, somebody's better time can arrive a moment later, so the title and the win are settled once the results are up
function raceTitle() { const p = locals[0], k = rank(p), best = Math.min(...locals.map(c => c.fin)); $('r-t').textContent = locals.length > 1 ? `Player ${locals.findIndex(c => c.fin === best)+1} wins!` : k === 1 ? 'You won!' : `${ord(k)} place`; if (state === 'end' && race.first && (locals.length > 1 || k === 1) && !opt.won['race-'+race.r.id]) { opt.won['race-'+race.r.id] = 1; save(); } }
const standings = () => { const L = [...cars].sort((a, b) => prog(b)-prog(a)); $('r-n').className = 'list'; $('r-n').innerHTML = L.map((c, i) => `<li${isLocal(c) ? ' class="me"' : ''}><b>${i+1}</b><s style="background:${c.paint}">${esc(c.num)}</s><span>${isLocal(c) ? (locals.length > 1 ? `Player ${locals.indexOf(c)+1}` : 'You') + ', ' : c.name ? esc(c.name) + ', ' : ''}${c.s.name}</span><span>${c.fin ? lap(c.fin) : 'still racing'}</span></li>`).join(''); };
function result(done) { $('r-n').className = '';
  const L = cars.filter(c => !c.dead), team = match.mode === 'team', n = cars.length, two = locals.length > 1, side = player.team, won = team ? done && L.length && L[0].team === side : done && L.length === 1 && isLocal(L[0]) && !L[0].remote, T = { toyota: 'Toyotas', ford: 'Fords' }; if (done) over = true;
  $('r-t').textContent = team ? (done && L.length ? `${T[L[0].team]} win!` : 'Wrecked!') : won ? (two ? `Player ${locals.indexOf(L[0])+1} wins!` : 'Last one rolling!') : done && L[0] && L[0].name ? `${L[0].name} wins!` : done && !L.length ? 'Everyone is wrecked!' : 'Wrecked!';
  $('r-s').textContent = team ? (done ? (won ? `Your side has ${L.length} still running.` : 'Your whole side is scrap.') : `Your side still has ${L.filter(c => c.team === side).length} in it.`) : won ? (two ? `Player ${2-locals.indexOf(L[0])} finished ${ord(locals.find(c => c !== L[0]).place)}.` : `You outlasted all ${n-1} rivals.`) : two ? `Player 1 finished ${ord(locals[0].place||1)}, player 2 ${ord(locals[1].place||1)}.` : `You finished ${ord(player.place||1)} of ${n}.`;
  if (!resT && state !== 'end') { const s = (k) => locals.reduce((a, c) => a+c[k], 0); $('r-n').innerHTML = [[s('kos'), 'wrecked'], [s('hits'), 'hits'], [Math.round(s('dealt')), 'damage dealt'], [clock(now), 'on the clock']].map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join(''); const b = opt.best || 0; if (player.kos > b) opt.best = player.kos; resT = 1.6; }
  if (won) { opt.won[A.id] = 1; hype = 1; for (let i = 0; i < 40; i++) glow.add(player.x+rnd(-6,6), rnd(6,11), player.z+rnd(-6,6), rnd(-3,3), rnd(0,5), rnd(-3,3), rnd(.12,.25), rnd(1.2,2.4), hex(pick(PEOPLE)), 5); } save(); const all = ARENAS.filter(a => opt.won[a.id]).length; $('r-b').textContent = won ? `${all} of ${ARENAS.length} arenas won` : opt.best ? `Most cars you've wrecked in one match: ${opt.best}` : ''; $('again').hidden = !canAgain(); $('waithost').hidden = canAgain();
}
function checkEnd() { const L = cars.filter(c => !c.dead), done = match.mode === 'team' ? new Set(L.map(c => c.team)).size < 2 : L.length < 2; if (state === 'play' && !resT && (done || locals.every(c => c.dead))) result(done); else if (!over && done && (state === 'end' || resT)) result(true); else if (state === 'end' && !over && match.mode === 'team') $('r-s').textContent = `Your side still has ${L.filter(c => c.team === player.team).length} in it.`; }
function leaveMatch() { sfx.hush(); if (race) { const r = race.r; go(() => enterWorld({ x: r.at[0], z: r.at[1], yaw: 0 })); } else if (match && match.back === 'world') { const v = VENUES.find(q => q.a === A.id); go(() => enterWorld({ x: v.gate[0], z: v.gate[1], yaw: Math.atan2(v.gate[0]-v.x, v.gate[1]-v.z) })); } else go(garage); }
function pause() { if (state !== 'play' && !paused) return; paused = !paused; $('pause').hidden = !paused; $('p-out').textContent = here === 'world' && !race ? 'Back to garage' : match && match.back === 'menu' ? 'Quit to garage' : 'Quit to the island'; $('p-tow').hidden = here !== 'world'; if (paused) { letGo(); sfx.hush(); $('resume').focus(); } else if (document.activeElement) document.activeElement.blur(); }
function mute() { opt.mute = !opt.mute; sfx.mute(opt.mute); save(); ui(); }

/* ---------- online ---------- */
const r2 = v => Math.round(v*100)/100, pack = c => [r2(c.x), r2(c.z), r2(wrap(c.yaw)), r2(c.vx), r2(c.vz), r2(c.w), r2(c.y), c.dead ? 0 : Math.max(1, Math.ceil(c.hp)), r2(c.steer), c.dead ? (c.killer === undefined ? -1 : c.killer) : -1, c.boosting ? 1 : 0, ...['front','rear','left','right'].map(k => Math.round(c.zone[k])), ...(race ? [c.cp, r2(c.fin||0)] : [])];
function takeNet(c, a, q) { if (c.netQ === q) return; c.netQ = q; c.net = { x: a[0], z: a[1], yaw: a[2], vx: a[3], vz: a[4], w: a[5], y: a[6], steer: a[8], boosting: a[10] > 0, t: performance.now() }; const z = { front: a[11], rear: a[12], left: a[13], right: a[14] }; if (Object.keys(z).some(k => Math.abs(z[k]-c.zone[k]) > 1)) { Object.assign(c.zone, z); c.wear(); } if (race) { const n = race.cps.length, f = c.fin; c.cp = clamp(a[15]|0, 0, n); if (a[16] > 0 && c.cp === n) { c.fin = a[16]; if (!f && !c.ai && c.owner) say(`${c.name} finished in ${lap(c.fin)}`); } } if (here === 'world') return; if (a[7] <= 0) { if (!c.dead) { if (a[6] < -2) c.sunk = true; const by = cars[a[9]]; wreck(c, by && by !== c ? by : null); } } else if (!c.dead) c.hp = a[7]; }
function online(dt) {
  if (!Net.on) { if (netT > 0 && wantNet() && state !== 'menu' && (netT -= dt) <= 0) goOnline(); return; } heir(dt); meet(dt); callStep(dt); const e = ev(), m = mine(0), H = e ? !leads(e) && Net.peers.get(e.lead) : !Net.host && Net.peers.get(Net.hostId); Net.set({ b: beeps, n: myName(), k: m.k, p: m.p, u: m.u, w: state === 'menu' ? 'm' : here === 'world' && !race ? 'w' : 'd', i: match ? match.id : race ? race.id : 0, j: joined || undefined, g: call ? { id: call.id, arena: call.arena, rc: call.rc, t: Math.max(0, Math.ceil(call.t)) } : undefined, c: player && state !== 'menu' ? pack(player) : undefined });
  { const run = e && leads(e); Net.set({ m: !run ? undefined : match ? { id: match.id, arena: match.arena, mode: match.mode, r: match.r, ph: state === 'count' ? 0 : 1 } : race ? { id: race.id, rc: RACES.indexOf(race.r), r: race.m.r, ph: state === 'count' ? 0 : 1 } : undefined, a: run ? cars.filter(c => c.ai).map(pack) : undefined, t: Net.host && !Net.world && here === 'world' && !race && state === 'play' ? cars.filter(c => c.npc).map(c => [ALLK.indexOf(c.kind), c.pi, +c.num, ...pack(c).slice(0, 7), r2(c.steer)]) : undefined }); }
  // somebody started an event with me in it. In the open world I have to have signed up, or be right next to them, or have just finished an event with them
  if (Net.world) { if (!wiping && (state === 'play' && !e && here === 'world' || state === 'end')) for (const [id, p] of Net.peers) { const d = p.s.m; if (!d || d.ph !== 0 || d.id === lastMatch || !d.r.some(q => q.o === Net.me) || !(d.rc >= 0 || d.arena)) continue; const c = e ? null : cars.find(o => o.owner === id); if (d.id !== joined && (e ? !listed(id) : !c || Math.hypot(c.x-player.x, c.z-player.z) > 45)) continue; lastMatch = d.id; call = null; d.lead = id; go(() => d.rc >= 0 ? startRace(RACES[d.rc], d) : startMatch(d, 'world')); return; } }
  else if (!Net.host && Net.peers.get(Net.hostId) && Net.peers.get(Net.hostId).s.m && Net.peers.get(Net.hostId).s.m.id !== lastMatch && Net.peers.get(Net.hostId).s.m.ph === 0 && !wiping) { const d = Net.peers.get(Net.hostId).s.m; lastMatch = d.id; d.lead = Net.hostId; if (d.rc >= 0 && !d.r.some(q => q.o === Net.me)) return; go(() => d.rc >= 0 ? startRace(RACES[d.rc], d) : startMatch(d, 'world')); return; }
  if (state === 'menu' || wiping) return;
  if (here === 'world' && !race) { const seen = new Set(); for (const [id, p] of Net.peers) { if (p.s.w !== 'w') continue; seen.add(id); let c = cars.find(o => o.owner === id); if (c && (c.kind !== p.s.k || c.pi !== p.s.p || c.num !== p.s.u)) { cars.splice(cars.indexOf(c), 1); c.free(); c = null; } if (!c) { c = mk(p.s.k, p.s.p, p.s.u, p.s.c[0], p.s.c[1], p.s.c[2]); c.owner = id; c.remote = true; c.y = p.s.c[6]; } c.name = p.s.n; if (p.s.b !== c.beeps) { if (c.beeps !== undefined && near(c.x, c.z) < 60) { speak(c, 'Beep beep!', c.s.h+1.2); sfx.horn(); } c.beeps = p.s.b; } takeNet(c, p.s.c, p.s.q); } if (H && H.s.t) for (const q of H.s.t) { seen.add(q.o); let c = cars.find(o => o.owner === q.o); if (c && (c.kind !== q.k || c.pi !== q.p)) { cars.splice(cars.indexOf(c), 1); c.free(); c = null; } if (!c) { c = mk(q.k, q.p, q.u, q.c[0], q.c[1], q.c[2]); c.owner = q.o; c.remote = c.npc = true; c.y = q.c[6]; } takeNet(c, q.c, H.s.q); } for (const c of cars.filter(o => o.remote && !seen.has(o.owner))) { cars.splice(cars.indexOf(c), 1); c.free(); } }
  else if (race) raceNet(dt, H);
  else if (match) { let j = 0; for (const c of cars) { if (c.owner === '') { const a = H && H.s.a && H.s.i === match.id && H.s.a[j]; j++; if (a) takeNet(c, a, H.s.q); } else if (c.remote) { const p = Net.peers.get(c.owner); if (p && p.s.i === match.id && p.s.w === 'd') { c.lost = 0; takeNet(c, p.s.c, p.s.q); } else if (!c.dead && state !== 'count') { c.lost = (c.lost||0)+dt; if (c.lost > 4) { c.remote = false; wreck(c, null); say(`${c.name} left the derby`); } } } } }
}
// if whoever runs the rivals drives off, the next player still in the event takes over, in line-up order, so everybody agrees who it is
function heir(dt) {
  const e = ev(); if (!e || leads(e) || state === 'count' || inEv(e.lead)) { if (e) e.gone = 0; return; } if ((e.gone = (e.gone||0)+dt) < 1.6) return; e.gone = 0;
  const n = (e.r.map ? e.r : e.m.r).find(q => q.o && q.o !== e.lead && (q.o === Net.me || inEv(q.o))); if (!n) return; e.lead = n.o; if (n.o !== Net.me) return;
  for (const c of cars) if (c.owner === '' && c.remote) { c.remote = false; if (race) { let d = 1e9; race.path.forEach((p, i) => { const q = (p.x-c.x)**2+(p.z-c.z)**2; if (q < d) { d = q; c.ai.i = i; } }); } }
}
// say who comes and goes in the open world
const met = new Map(); let metT = 0;
function meet(dt) {
  if (!Net.world || state !== 'play' || (metT -= dt) > 0) return; metT = 1; const first = met.n !== Net.me; if (first) { met.clear(); met.n = Net.me; }
  for (const [id, p] of Net.peers) if (!met.has(id)) { met.set(id, p.s.n); if (!first) say(`${p.s.n} is here`); } for (const [id, n] of met) if (!Net.peers.has(id)) { met.delete(id); say(`${n} left`); }
  if (first) say(met.size ? `${Net.code}: ${met.size} other ${met.size > 1 ? 'drivers' : 'driver'} here. Find them on the map` : `${Net.code}: you are the first one here`, true); if (first && Net.blocked && Net.blocked !== Net.world) say(`Your network could not reach World ${Net.blocked}, so you are in a different one`);
}
// the same for a race
function raceNet(dt, H) {
  let j = 0; const run = H && H.s.i === race.id && H.s.a;
  for (const c of [...cars]) {
    if (c.owner === '') { if (!c.remote) continue; const a = run && H.s.a[j++]; if (a) takeNet(c, a, H.s.q); }
    else if (c.remote) { const p = Net.peers.get(c.owner); if (p && p.s.i === race.id && p.s.w === 'd') { c.lost = 0; takeNet(c, p.s.c, p.s.q); } else if (!c.fin && state !== 'count' && (c.lost = (c.lost||0)+dt) > 4) { say(`${c.name} left the race`); race.shown = -1; cars.splice(cars.indexOf(c), 1); c.free(); } }
  }
}
let netMsg = '';
async function joinNet(host) { sfx.init(); const b = $('n-code').value; netT = 0; netMsg = host ? 'Making a room…' : 'Joining…'; ui(); try { Net.lost = m => { netMsg = m; if (state !== 'menu') go(garage); else ui(); }; await Net.open(host, b); netMsg = ''; } catch (e) { netMsg = e && e.message || 'Something went wrong. Try again.'; } ui(); }
Net.change = () => { if (state === 'menu') ui(); }; Net.note = m => { if (state === 'play') say(m); };
// everything is online unless you ask for offline: the first drive or derby finds a world, and play never waits long for it
const wantNet = () => !opt.alone && opt.who !== 'split'; let going = null, netT = 0;
function goOnline() {
  if (Net.on || !wantNet()) return Promise.resolve(); if (going) return going; if (!netMsg) netMsg = 'Looking for other drivers…'; const retry = netT !== 0; netT = 0; Net.lost = m => { netMsg = m; if (state !== 'menu') go(garage); else ui(); };
  going = Net.openWorld().then(() => { if (Net.on && Net.world) { netMsg = ''; adopt(); } }, e => { if (!wantNet() || Net.on) return; netMsg = e && e.message || 'Something went wrong. Try again.'; netT = 20; if (!retry && state !== 'menu') say('Could not get online. Still trying while you play'); }).finally(() => { going = null; if (state === 'menu') ui(); });
  if (state === 'menu') ui(); return going;
}
// an event that began while we were still connecting: put my online id on my own car
function mineNow(m) { if (Net.on) for (const q of m.r) if (q.o === 'L0') { q.o = Net.me; m.lead = Net.me; } }
function adopt() { const e = ev(); if (!e) return; const m = race ? race.m : match; if (!m.r.some(q => q.o === 'L0')) return; mineNow(m); e.lead = Net.me; if (player) player.owner = Net.me; }
let finding = false;
async function quick() { if (call) return launch(); if (finding) return; sfx.init(); if (!Net.on && wantNet()) { finding = true; ui(); await Promise.race([goOnline(), new Promise(r => setTimeout(r, 6000))]); finding = false; ui(); } if (state === 'menu') callUp({ arena: opt.arena, rc: -1 }, 'menu'); }

/* ---------- menu ---------- */
// what the graphics settings come to on this screen
const GNAME = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }, resName = r => r === 'auto' ? 'Auto' : r+'%';
function gfxNote() { const n = $('gfxnote'); if (!n.offsetParent) return; const c = $('view'), t = `Drawing ${c.width} × ${c.height} dots, about ${Math.round(1/Math.max(fpsF, .002))} frames a second.`; if (n.textContent !== t) n.textContent = t; }
function pickGfx(level, res) { opt.gfx = level; opt.res = res; save(); setGfx(level, res); frames = 0; ui(); gfxNote(); }

let tab = 'car', side = '';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function ui() {
  document.body.classList.toggle('pedals', opt.pad === 'pedals'); for (const b of document.querySelectorAll('[data-pad]')) b.setAttribute('aria-pressed', b.dataset.pad === opt.pad); $('padhelp').textContent = opt.pad === 'pedals' ? 'Arrows steer on the left. Gas, brake and boost are on the right.' : 'Touch the left side and push where you want to go. Pull straight down to reverse.';
  const two = opt.who === 'split', m = mine(two ? who2 : who2 = 0), s = SPECS[m.k], press = (q, f) => { for (const b of document.querySelectorAll(q)) b.setAttribute('aria-pressed', !!f(b.dataset)); };
  press('[data-tab]', d => d.tab === tab); for (const e of document.querySelectorAll('[data-pane]')) e.hidden = e.dataset.pane !== tab; $('for').hidden = !two; press('[data-for]', d => +d.for === who2);
  const team = side || s.team; press('[data-team]', d => d.team === team); $('cars').innerHTML = KINDS.filter(k => SPECS[k].team === team).map(k => { const i = KINDS.indexOf(k); return `<button type="button" data-car="${k}" aria-label="${SPECS[k].full}" aria-pressed="${k === m.k}"><span class="pic" style="background-position:${-80*(i%7)}px ${-44*(i/7|0)}px"></span>${SPECS[k].name}</button>`; }).join('') + '<button type="button" data-car="any"><span class="dice" aria-hidden="true">?</span>Surprise me</button>'; $('blurb').textContent = s.blurb; $('stats').innerHTML = STAT_NAMES.map((k, i) => `<li><span>${k}</span><i><u style="width:${s.stats[i]}%"></u></i></li>`).join('');
  $('paints').innerHTML = PAINTS.map((p, i) => !paintOpen(i) ? '' : `<button type="button" data-p="${i}" aria-label="${p[0]}" title="${p[0]}" aria-pressed="${i === m.p}" style="--c:${p[1]}"></button>`).join(''); if (document.activeElement !== $('num')) $('num').value = opt.num; $('numrow').hidden = who2 > 0;
  $('arenas').innerHTML = ARENAS.map(a => `<button type="button" data-arena="${a.id}" aria-pressed="${a.id === opt.arena}"><b>${a.name}</b><span>${a.tag}${opt.won[a.id] ? ', won' : ''}</span></button>`).join(''); press('[data-mode]', d => d.mode === opt.mode); press('[data-riv]', d => +d.riv === opt.rivals); press('[data-who]', d => d.who === (Net.on || wantNet() ? 'online' : opt.who));
  $('netbox').hidden = !(wantNet() || Net.on); $('n-in').hidden = Net.on; $('n-on').hidden = !Net.on; $('n-msg').textContent = netMsg; if (document.activeElement !== $('n-name')) $('n-name').value = opt.name; $('splitkeys').hidden = !(two && !Net.on);
  if (Net.on) { $('n-show').textContent = Net.code; $('n-list').innerHTML = [[myName(), SPECS[opt.car].name, 'you'], ...[...Net.peers].map(([id, p]) => [p.s.n, SPECS[p.s.k].name, id === Net.hostId && !Net.world ? 'host' : ''])].map(([a, b, c]) => `<li><b>${esc(a)}</b> ${b}${c ? `, ${c}` : ''}</li>`).join(''); $('n-copy').hidden = !!Net.world; $('n-help').textContent = Net.world ? 'Everyone in the open world shares these islands. Anybody can start a derby or a race, and everybody else gets asked to join.' : (Net.inClaude() ? 'Friends need access to this page: share it from its menu, then give them the code. ' : 'Send friends this page and the code. ') + (Net.host ? 'You start the derbies and races; everyone here gets pulled in.' : 'The host starts the derbies and races. Meet up on the island until then.'); }
  $('quick').disabled = !canStart(); $('quick').textContent = !canStart() ? 'Host starts derbies' : finding ? 'Finding drivers…' : call ? $('quick')._t || 'Starting…' : 'Quick derby'; $('netline').textContent = Net.on ? (Net.world ? `Online in ${Net.code} with ${Net.peers.size} other ${Net.peers.size === 1 ? 'driver' : 'drivers'}.` : `In private room ${Net.code}.`) : wantNet() ? `Plays online, so you may meet people you don't know${Net.relayed() ? '' : Net.byCloud() ? ', and if our server is busy, players can see each other\'s IP address' : ', and players can see each other\'s IP address'}. Kids, ask a grown-up first. Offline is under Players.` : 'Playing offline. Go online under Players.'; press('[data-gfx]', d => d.gfx === opt.gfx); press('[data-res]', d => d.res === String(opt.res)); $('p-gfx').textContent = `Graphics: ${GNAME[opt.gfx]}`; $('p-res').textContent = `Resolution: ${resName(opt.res)}`; for (const b of document.querySelectorAll('.mute')) { b.textContent = opt.mute ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', !opt.mute); } for (const b of document.querySelectorAll('.music')) { b.textContent = opt.music ? 'Music on' : 'Music off'; b.setAttribute('aria-pressed', opt.music); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, again = q => { const n = document.querySelector(q); if (n) n.focus({ preventScroll: true }); };
  if (d.tab) { tab = d.tab; ui(); $('panes').scrollTop = 0; } else if (d.for) { who2 = +d.for; side = ''; garage(); } else if (d.team) { side = d.team; ui(); } else if (d.car) { const f = who2 ? 'car2' : 'car', any = d.car === 'any'; opt[f] = any ? pick(KINDS.filter(k => k !== opt[f])) : d.car; if (any) { side = ''; opt[who2 ? 'paint2' : 'paint'] = Math.random()*12|0; } save(); garage(); player.y += calm ? 0 : .8; player.gr = false; again(`[data-car="${d.car}"]`); } else if (d.p) { opt[who2 ? 'paint2' : 'paint'] = +d.p; save(); garage(); again(`[data-p="${d.p}"]`); }
  else if (d.arena) { opt.arena = d.arena; save(); garage(); again(`[data-arena="${d.arena}"]`); } else if (d.mode) { opt.mode = d.mode; save(); ui(); } else if (d.riv) { opt.rivals = +d.riv; save(); ui(); }
  else if (d.who) { opt.alone = d.who === 'solo'; opt.who = d.who === 'split' ? 'split' : 'solo'; if (d.who !== 'online') { Net.leave(); netMsg = ''; netT = 0; } call = null; who2 = 0; save(); garage(); } else if (b.id === 'n-make') joinNet(true); else if (b.id === 'n-join') joinNet(false); else if (b.id === 'n-leave') { call = null; Net.leave(); ui(); } else if (b.id === 'n-copy') { const t = Net.code; navigator.clipboard && navigator.clipboard.writeText(t).then(() => { b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy code'; }, 1500); }, () => {}); }
  else if (b.classList.contains('mute')) { sfx.init(); mute(); } else if (b.classList.contains('music')) { sfx.init(); opt.music = !opt.music; sfx.tune(opt.music); save(); ui(); }
  else if (b.id === 'explore') { sfx.init(); goOnline(); go(() => enterWorld()); } else if (b.id === 'quick') quick(); else if (b.id === 'again') { callUp(race ? { arena: '', rc: RACES.indexOf(race.r) } : { arena: match.arena, rc: -1 }, race ? 'world' : match.back); } else if (b.id === 'back') leaveMatch();
  else if (b.id === 'resume' || b.id === 'pbtn') pause(); else if (b.id === 'p-tow') { pause(); towAll(); } else if (b.id === 'p-out') { if (here === 'world' && !race) go(garage); else leaveMatch(); } else if (b.id === 'cbtn') camNext(0); else if (b.id === 'act') act(); else if (b.id === 'mbtn' || b.id === 'mapx') bigMap(); else if (b.id === 'gbtn') showGoals(true); else if (b.id === 'goalx') showGoals(false); else if (d.goal) { opt.goal = d.goal; save(); drawGoals(); again(`[data-goal="${d.goal}"]`); }
  else if (d.gfx) pickGfx(d.gfx, opt.res); else if (d.res) pickGfx(opt.gfx, d.res === 'auto' ? 'auto' : +d.res); else if (b.id === 'p-gfx') pickGfx(GFX[(GFX.indexOf(opt.gfx)+1) % GFX.length], opt.res); else if (b.id === 'p-res') pickGfx(opt.gfx, RES[(RES.indexOf(opt.res)+1) % RES.length]);
  else if (d.pad) { opt.pad = d.pad; save(); letGo(); ui(); } else if (b.id === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (screen.orientation && screen.orientation.lock) return screen.orientation.lock('landscape'); }).catch(() => {}); }
  else if (b.id === 'mapw') { drawAtlas(-1); again('#pins button'); }
  else if (d.fly) { const t = d.fly[0], n = +d.fly.slice(1); if (t === 'i') { drawAtlas(n); $('mapw').focus(); return; } if (t === 'p') { const c = cars.find(o => o.owner === d.fly.slice(1)); bigMap(); if (c) go(() => { const p = near2(roads.flat(), c.x, c.z); enterWorld({ x: p.x, z: p.z, yaw: Math.atan2(c.x-p.x, c.z-p.z) }); }); return; } const v = t === 'v' ? VENUES[n].gate : t === 'r' ? RACES[n].at : null, o = t === 'v' ? VENUES[n] : null; bigMap(); go(() => { if (v) return enterWorld({ x: v[0], z: v[1], yaw: o ? Math.atan2(o.x-v[0], o.z-v[1]) : 0 }); const s = SPOTS[n], p = near2(roads.flat(), s[1], s[2]), q = Math.atan2(p.tx, p.tz); enterWorld({ x: p.x, z: p.z, yaw: q }); }); }
});
$('num').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); e.target.value = v; if (v && player) { opt.num = v; save(); const t = player.tex; player.tex = numTex(v, player.paint); player.mat.uniforms.uMap.value = player.tex; t.dispose(); } }); $('num').addEventListener('blur', e => { e.target.value = opt.num; });
const nameMsg = () => { const ok = nameOk(opt.name); $('n-name').setAttribute('aria-invalid', !ok); $('n-bad').textContent = ok ? '' : 'Please pick a different name. Until then you show up as Player.'; }; $('n-name').addEventListener('input', e => { opt.name = e.target.value.slice(0, 14); nameMsg(); save(); }); nameMsg(); $('n-code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); }); $('n-code').addEventListener('keydown', e => { if (e.key === 'Enter') joinNet(false); });

/* ---------- camera ---------- */
const cp = new THREE.Vector3(), ct = new THREE.Vector3();
function camera(v, dt) {
  const p = v.p, cam = v.cam, tall = v.w/v.h < .8; if (!p) return; v.t += dt; v.sp = lerp(v.sp, state === 'play' && p.boosting && !calm ? .75 : 0, .15); v.hurt = state === 'play' && here !== 'world' && !p.dead && p.hp < 25 ? .55 : 0;
  if (state === 'menu') { const wide = W >= 860 || W > H*1.3, a = .15 + (calm ? 0 : Math.sin(v.t*.25)*.35), d = (wide ? 7.8 : tall ? 9.8 : 8.6) + Math.max(0, p.s.h-1.95)*2.4; cam.position.set(p.x+Math.sin(a)*d, 2.5, p.z+Math.cos(a)*d); cam.lookAt(p.x+.2, .95, p.z); cam.fov = 46; if (wide) cam.setViewOffset(W, H, -W*.2, -H*.03, W, H); else cam.setViewOffset(W, H, 0, H*.27, W, H); cam.updateProjectionMatrix(); v.snap = true; return; }
  if (cam.view && cam.view.enabled) cam.clearViewOffset();
  if ((state === 'end' && !race) || p.dead) { v.dt2 = (v.dt2||0)+dt; const L = cars.filter(c => !c.dead), f = L.length ? L.reduce((s, c) => [s[0]+c.x/L.length, s[1]+c.z/L.length], [0, 0]) : [p.x, p.z], k = clamp(v.dt2*.2, 0, 1), fx = lerp(p.x, f[0]*.6, k), fz = lerp(p.z, f[1]*.6, k), a = v.dt2*.12; cp.set(fx+Math.sin(a)*19, 12, fz+Math.cos(a)*19); ct.set(fx, .5, fz); cam.position.lerp(cp, 1-Math.exp(-1.6*dt)); v.look.lerp(ct, 1-Math.exp(-3*dt)); cam.lookAt(v.look); return; }
  v.dt2 = 0; const W0 = here === 'world', back = v === views[0] && (keys.KeyR || btn.look), sp = clamp(p.speed/34, 0, 1), D = [8.2, 12, 5.8][v.mode]*(W0 ? .9+sp*.06 : 1), Hh = [4.1, 8.5, 2.7][v.mode]*(p.s.h > 1.6 ? 1.06 : 1)*(W0 ? .86 : 1), rev = p.vf < -4 ? 1.18 : 1;
  v.yaw += wrap(p.yaw-v.yaw)*(v.snap ? 1 : 1-Math.exp(-5.2*dt)); const y = v.yaw + (back ? Math.PI : 0), d = D*(tall ? 1.2 : 1)*rev; cp.set(p.x-Math.sin(y)*d, p.y+Hh*(tall ? 1.2 : 1), p.z-Math.cos(y)*d);
  if (W0) cp.y = Math.max(cp.y, Math.max(hAt(cp.x, cp.z), hAt((cp.x+p.x)/2, (cp.z+p.z)/2))+1.5, 1.2); else { const s = sdf(cp.x, cp.z); if (s > 3 && !A.open) { const n = sdn(cp.x, cp.z); cp.x -= n[0]*(s-3); cp.z -= n[1]*(s-3); cp.y += (s-3)*.55; } }
  if (W0) { let q = 1; const dx = cp.x-p.x, dz = cp.z-p.z, dd = dx*dx+dz*dz, see = o => { if (o.smash || o.r < .9 || o.h < p.y+1.5) return; const ox = o.x-p.x, oz = o.z-p.z, t = (ox*dx+oz*dz)/dd; if (t < 0) return; const r = o.r+.7, off = Math.abs(ox*dz-oz*dx)/Math.sqrt(dd); if (off < r) q = Math.min(q, Math.max(.24, t - Math.sqrt(r*r-off*off)/Math.sqrt(dd))); }; around(statics, p.x, p.z, see); around(statics, cp.x, cp.z, see); v.near = lerp(v.near === undefined ? 1 : v.near, q, q < (v.near||1) ? 1-Math.exp(-14*dt) : 1-Math.exp(-3*dt)); if (v.near < .99) { cp.x = p.x+dx*v.near; cp.z = p.z+dz*v.near; cp.y += (1-v.near)*1.6; } }
  ct.set(p.x+Math.sin(y)*(W0 ? 5 : 3.4), p.y+1.15+(W0 ? .35 : 0), p.z+Math.cos(y)*(W0 ? 5 : 3.4)); const snap = v.snap || back !== v.back; v.back = back; if (snap) { cam.position.copy(cp); v.look.copy(ct); } else { const kx = 1-Math.exp(-(W0 ? 14 : 11)*dt), ky = 1-Math.exp(-7*dt); cam.position.set(lerp(cam.position.x, cp.x, kx), lerp(cam.position.y, cp.y, ky), lerp(cam.position.z, cp.z, kx)); v.look.lerp(ct, 1-Math.exp(-16*dt)); } v.snap = false;
  v.shake = Math.max(0, v.shake-dt*2.1); const q = calm ? 0 : Math.min(v.shake, .8)*.42; if (q) cam.position.add(pv.set(rnd(-q, q), rnd(-q, q), rnd(-q, q))); cam.position.y = Math.max(1, cam.position.y); cam.lookAt(v.look);
  v.fov = lerp(v.fov, (tall ? 74 : 60) + (p.boosting ? (W0 ? 10 : 13) : 0) + clamp(p.speed/(W0 ? 34 : 22), 0, 1)*(W0 ? 7 : 5), 1-Math.exp(-6*dt)); cam.fov = v.fov; cam.updateProjectionMatrix();
}

/* ---------- loop ---------- */
const STEP = 1/90; let last = 0, slowF = 0, frames = 0, flakes = null;
function step(dt) {
  const run = state === 'play' || state === 'end', W0 = here === 'world'; if (run) now += dt;
  for (const c of cars) {
    if (c.remote) { c.follow(dt); c.gy = ground(c.x, c.z, c.y); if (c.net) { c.vy = 0; c.y = c.sunk ? c.y-8*dt : lerp(c.y, c.net.y, .2); c.gr = c.y-c.gy < .3; } continue; }
    if (run && !c.dead) { if (isLocal(c)) { if (c.fin || (race && state === 'end')) { c.thr = c.speed > 4 ? -.4 : 0; c.steer *= .95; c.wantBoost = false; } else control(c); } else if (c.npc) driveNPC(c, dt); else if (c.ai.path) follow(c, dt); else think(c, dt); if (match) { c.idle += dt; if (c.idle > 20 && state === 'play') { c.hp -= 3.5*dt; if (c.hp <= 0) wreck(c, null); } } } else { c.thr = 0; if (!c.dead) c.steer = 0; }
    c.drive(dt); c.fallAndLand(dt);
    if (!W0 && A.open && c.y < -3.6 && !c.sunk) { c.sunk = true; splash(c); if (!c.dead) wreck(c, c.lastBy && !c.lastBy.dead && now-c.lastT < 6 ? c.lastBy : null); } if (c.sunk) { c.vx *= .98; c.vz *= .98; if (c.y < -14) { c.y = -14; c.vy = 0; c.g.visible = false; } }
    if (W0 && (c.gy < -1.1 && c.y < -.4 || inLava(c.x, c.z, c.y))) { if (!c.wet) splash(c); c.wet += dt; c.vx *= .96; c.vz *= .96; if (c.wet > .8) { if (isLocal(c)) { c.due = 1; } else { const p = c.ai.path[c.ai.i % c.ai.path.length]; Object.assign(c, { x: p.x, z: p.z, y: p.y+1, wet: 0, vx: 0, vz: 0 }); } } } else c.wet = 0;
  }
  for (let i = 0; i < cars.length; i++) for (let j = i+1; j < cars.length; j++) if (!(cars[i].remote && cars[j].remote)) crash(cars[i], cars[j]);
  for (const c of cars) if (!c.remote) { walls(c); if (c.ai && !c.ai.path && !c.npc) afterHit(c); }
}
function splash(c) { const hot = here === 'world' && c.y > 9; for (let i = 0; i < 22; i++) smoke.add(c.x+rnd(-1.5,1.5), hot ? c.y+1 : here === 'world' ? .2 : -4.6, c.z+rnd(-1.5,1.5), rnd(-5,5), rnd(5,13), rnd(-5,5), rnd(.4,1), rnd(.7,1.2), pick(hot ? [[1,.8,.25],[1,.45,.1]] : [[.92,1,1],[.55,.88,.95]]), 16); sfx.crash(12, near(c.x, c.z)); if (here === 'world' && isLocal(c)) pow(c.x, hot ? c.y+2.5 : 2.5, c.z, hot ? 'Too hot!' : 'Splash!', 14, true, c); }
function trails(dt) {
  for (const c of cars) {
    if (c.sunk || near(c.x, c.z) > 110) { c.prev = null; continue; } const [fx, fz] = c.f, sl = Math.abs(c.vl||0), W0 = here === 'world', air = !c.gr, on = !air && !c.dead && (sl > 2.6 || c.hand && c.speed > 4 || c.boosting && !W0); const w = [-1, 1].map(s => [c.x - fx*1.25 + fz*s*c.s.wx, c.z - fz*1.25 - fx*s*c.s.wx]); if (on && c.prev) w.forEach((p, i) => mark(c.prev[i][0], c.prev[i][1], p[0], p[1], c.s.ww)); c.prev = on ? w : null;
    c.sm -= dt; if (c.sm > 0) continue; c.sm = .05; const dirt = !W0 || c.road > 6; if (!c.dead && !air && c.speed > 5 && (on || Math.random() < (dirt ? .3 : 0))) { const p = pick(w), snow = W0 && c.y > 24 && cold(c.x, c.z) > .4; smoke.add(p[0], c.y+.25, p[1], c.vx*.15+rnd(-1,1), rnd(.4,1.4), c.vz*.15+rnd(-1,1), rnd(.25,.5)*(on ? 1.35 : 1), rnd(.4,.8), c.mud ? [.50,.27,.16] : snow ? [.95,.98,1] : W0 && !dirt ? [.93,.92,.95] : dustCol()); }
    if (c.boosting) for (const s of [-1, 1]) glow.add(c.x-fx*c.s.hl+fz*s*.4, c.y+.45, c.z-fz*c.s.hl-fx*s*.4, c.vx*.5-fx*5, rnd(.2,1), c.vz*.5-fz*5, rnd(.22,.34), .22, pick([[1,.85,.25],[1,.5,.1],[.5,.9,1]]));
    const e = c.s.hl*.68; if (!W0 && c.hp < 50 && Math.random() < (c.dead ? .5 : c.hp < 22 ? .6 : .28)) { const v = c.hp < 22 ? [.27,.23,.32] : [.86,.86,.9]; smoke.add(c.x+fx*e+rnd(-.3,.3), c.y+c.s.h*.66, c.z+fz*e+rnd(-.3,.3), c.vx*.35+rnd(-.4,.4), rnd(2,3.4), c.vz*.35+rnd(-.4,.4), rnd(.22,.44), rnd(.8,1.4), v); if (c.hp < 14 && now-(c.dieT||now) < 25) glow.add(c.x+fx*e+rnd(-.4,.4), c.y+c.s.h*.6, c.z+fz*e+rnd(-.4,.4), c.vx*.5, rnd(1,2.6), c.vz*.5, rnd(.18,.36), rnd(.25,.45), pick([[1,.55,.1],[1,.82,.2]])); }
  }
}
function flyParts(dt) { for (const d of debris) { if (d.t > 6) continue; const m = d.m; d.t += dt; d.vy -= 20*dt; m.position.x += d.vx*dt; m.position.y += d.vy*dt; m.position.z += d.vz*dt; m.rotation.x += d.rx*dt; m.rotation.y += d.ry*dt; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); m.updateMatrixWorld(); pv.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld); const g = ground(pv.x, pv.z)+.3; if (pv.y < g && d.vy < 0) { m.position.y += g-pv.y; d.vy *= -.35; d.vx *= .6; d.vz *= .6; d.rx *= .45; d.ry *= .5; if (Math.abs(d.vy) < 1) { d.vy = 0; d.rx = 0; } } if (here !== 'world' && !A.open) { const s = sdf(pv.x, pv.z); if (s > -.5) { const n = sdn(pv.x, pv.z), v = d.vx*n[0]+d.vz*n[1]; if (v > 0) { d.vx -= n[0]*v*1.5; d.vz -= n[1]*v*1.5; } } } } }
// gentle snowfall around the camera, on the lake and up the mountain
const snowM = (() => { const n = 260, m = new THREE.InstancedMesh(ball(1, 3), toon(.99, { def: { NOINK: 1 } }), n); m.frustumCulled = false; m.receiveShadow = false; for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(1,1,1)); m.visible = false; scene.add(m); const p = Array.from({ length: n }, () => [rnd(-26, 26), rnd(0, 18), rnd(-26, 26), rnd(.05, .12)]), M = new THREE.Matrix4(); return { m, step(v, t) { const c = v.cam.position; p.forEach((q, i) => { const w = (a, s) => ((a % s) + s) % s; const x = c.x-26+w(q[0]+Math.sin(t+i)*.6-c.x, 52), y = c.y-9+w(q[1]-t*2.4-c.y, 18), z = c.z-26+w(q[2]-c.z, 52); M.makeScale(q[3], q[3], q[3]); M.setPosition(x, y, z); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; } }; })();
const nM = new THREE.Matrix4(), nE = new THREE.Euler(), nQ = new THREE.Quaternion();
function island(dt) {
  dayT += dt; goalStep(dt); const seq = ['day','day','gold','dusk','night','night','day'], u = (dayT/75) % 6, k = u|0; mood(seq[k], seq[k+1], smooth(.55, 1, u-k));
  traffic(dt); people(dt); for (const c of cars) c.road = roadDist(c.x, c.z); flySmash(dt); flySnow(dt); const t = U.uTime.value; let nc = 0; world.nuts.forEach((n, i) => { if (opt.nuts.includes(n.id) || views.every(v => Math.abs(v.cam.position.x-n.x) > 330 || Math.abs(v.cam.position.z-n.z) > 330)) return; nM.compose(sP.set(n.x, n.y+Math.sin(t*2+i)*.18, n.z), nQ.setFromEuler(nE.set(0, t*1.8+i, 0)), sS.set(1, 1, 1)); world.nutM.setMatrixAt(nc++, nM); if (state === 'play') for (const c of locals) if (Math.hypot(c.x-n.x, c.z-n.z) < 3.2 && Math.abs(c.y+.8-n.y) < 3) { opt.nuts.push(n.id); save(); sfx.ding(3); c.boost = 1; const q = opt.nuts.length; say(q === 25 ? 'That\'s 25! Solid gold paint is now in the garage' : q === world.nuts.length ? 'Every golden nut found! You know these islands' : `Golden lug nut ${q} of ${world.nuts.length}`, true); for (let j = 0; j < 14; j++) glow.add(n.x, n.y, n.z, rnd(-5,5), rnd(1,7), rnd(-5,5), .14, .8, [1,.85,.25], 12); break; } }); world.nutM.count = nc; world.nutM.instanceMatrix.needsUpdate = true;
  for (const g of ringG) { g.visible = !race; g.userData.arrow.visible = !locals.some(c => Math.hypot(c.x-g.position.x, c.z-g.position.z) < 15); g.userData.arrow.rotation.y = t*1.4; g.userData.arrow.position.y = 5.4+Math.sin(t*2.4)*.5; } if (race && dt && (state === 'play' || state === 'end')) raceStep(dt);
  if (locals.some(c => c.due)) for (const c of [...locals]) if (c.due) tow(c); findSpot();
}
function render() { drawWheels(); const W0 = here === 'world'; draw((v, i) => { gatesFor(v.p); if (W0) { cullWorld(v.cam); const p = v.p; aimSun(p.x+Math.sin(v.yaw)*16, p.y, p.z+Math.cos(v.yaw)*16, LV.span); } else { aimSun(0, 0, 0, 62); } const snow = W0 ? v.cam.position.y > 26 && cold(v.cam.position.x, v.cam.position.z) > .35 : A.snow && state !== 'menu'; snowM.m.visible = !!snow; if (snow) snowM.step(v, U.uTime.value); }); }
function tick(raw) {
  let dt = frozen() ? 0 : raw; if (stop > 0) { stop -= raw; dt *= .08; } if (slow > 0) { slow -= raw; dt *= .35; } online(raw);
  if (state === 'count' && dt && !wiping) { const a = Math.ceil(count); count -= raw; const b = Math.ceil(count); if (a !== b && b > 0 && b < 4) sfx.beep(330); $('count').textContent = b > 0 ? Math.min(b, 3) : race ? 'Go!' : "Wreck 'em!"; if (count <= 0) { sfx.beep(660, .5); show('play'); hype = 1; setTimeout(() => { $('count').textContent = ''; }, 900); } }
  if (here === 'world' && dt && player) { island(dt); alive(U.uTime.value, dt); }
  // split each frame into equal steps with nothing left over, so cars never jitter against the camera
  if (dt > 0) { const n = Math.min(9, Math.ceil(dt/STEP-.001)); for (let i = 0; i < n; i++) step(dt/n); } if (here === 'world' && dt) keepClear();
  U.uTime.value += calm ? 0 : dt; hype = Math.max(state === 'menu' ? .1 : .06, hype-dt*.35); U.uHype.value = calm ? 0 : hype; if (!calm) for (const s of spinners) s.rotation.z += s.userData.spin*dt;
  if (dt) { for (const c of cars) c.sync(dt); trails(dt); smoke.step(dt); glow.step(dt); flyParts(dt); }
  for (const v of views) camera(v, frozen() ? 0 : raw); hud(raw); if (!frozen()) { sfx.tick(player, state !== 'menu'); sfx.music(); }
  if (match && (state === 'play' || state === 'end') && dt) checkEnd();
  if (state === 'play' && resT > 0 && !paused) { resT -= raw; if (resT <= 0) { resT = 0; show('end'); $('result').hidden = false; $('again').hidden = !canAgain(); $('waithost').hidden = canAgain(); $('waithost').textContent = Net.world ? 'Whoever started this can start another one.' : 'The host can start another one.'; $('back').textContent = race || match.back === 'world' ? 'Back to the island' : 'Back to garage'; ($('again').hidden ? $('back') : $('again')).focus({ preventScroll: true }); } }
}
let noteT = 0, fpsF = 0;
function loop(t) {
  requestAnimationFrame(loop); const raw = Math.min(.1, (t-last)/1000 || .016); last = t; fpsF = fpsF ? lerp(fpsF, raw, .08) : raw; tick(raw); render();
  if (!document.hidden && !wiping && ++frames > 40) { slowF = lerp(slowF, raw, .04); if (slowF > .027 && easeOff()) { slowF = .012; frames = 0; } if ((noteT -= raw) < 0) { noteT = .5; gfxNote(); } }
}
window.derby = { get cars() { return cars; }, get locals() { return locals; }, get player() { return player; }, get state() { return state; }, get here() { return here; }, get race() { return race; }, get match() { return match; }, get world() { return world; }, views, opt, keys, garage, enterWorld, startRace, startMatch, hostMatch, tick, render, tow };
garage(); $('load').remove(); document.body.classList.add('ready'); requestAnimationFrame(loop);
if (document.fonts) document.fonts.load('60px Knewave').then(() => { if (state === 'menu') garage(); }, () => {});
