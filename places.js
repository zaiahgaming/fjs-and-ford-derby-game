// Places: the five derby arenas.
const PEOPLE = ['#e63428','#ffd23f','#fdf6e6','#16b3a6','#ff8424','#2c82e8','#ff5fa2','#5a3d8a','#f6e7c1'];
const signTex = (txt, sub, bg, fg) => tex(1024, 300, (c, w, h) => { c.fillStyle = bg; c.fillRect(0,0,w,h); c.fillStyle = fg; for (let i = 0; i < 26; i++) for (const y of [18, h-18]) { c.beginPath(); c.arc(22+i*39.2, y, 8, 0, 7); c.fill(); } c.textAlign = 'center'; c.font = '150px Knewave, Impact, sans-serif'; c.fillText(txt, w/2, 178, w-90); c.font = '700 50px "Barlow Semi Condensed", sans-serif'; c.fillText(sub, w/2, 246, w-90); });

/* ---------- arenas ----------
   hx, hz, rad: rounded-rectangle floor. patch: areas [x, z, r] that change grip and drag.
   open: the short ends have no wall, so cars can be shoved off. blocks: solid obstacles [x, z, r, kind]. */
const ARENAS = [
  { id: 'bowl', name: 'Dent County Bowl', sub: 'Dirt, mud and a loud crowd', hx: 44, hz: 31, rad: 22, theme: 'day', grip: 1, tag: 'Classic dirt', slick: .4, slow: .72,
    patch: [[-13,5,7],[-7,8,5],[16,-8,6.5],[21,-4,4.5]], blocks: [], floor: ['#e08a4a','#d47a3c','#e99a58','#c86c33','#f0aa69','#b85d2a','#f4b87c'], pc: ['#c0642e','#7b3f22','#8d4b2a','#d9925f'], wall: ['#e63428','#fdf6e6'], stand: ['#1d8fb0','#27a5c4'], skirt: ['#fdf6e6','#ffd23f'], skid: [.60,.30,.17], out: '#efb377', hills: ['#e2875a','#cf6f52','#f0a873','#f7c08c'], board: ['#ffd23f','#2a1a33'] },
  { id: 'ice', name: 'Frostbite Lake', sub: 'Derby on ice. Good luck stopping', hx: 40, hz: 38, rad: 34, theme: 'frost', grip: .34, hurt: 1.45, tag: 'Very slippery', slick: 2.6, slow: .86, snow: true,
    patch: [[0,0,9],[-24,14,5],[22,-18,6]], blocks: [], floor: ['#a9dcf2','#97d0ec','#bfe8f8','#7fbfe2','#e4f7ff','#86c5e6','#ffffff'], pc: ['#e6f4fc','#f7fcff','#ffffff','#cfe6f4'], wall: ['#ffffff','#d5e9f6'], stand: ['#a4633a','#b87548'], skirt: ['#ffffff','#cfe4f2'], skid: [.93,.98,1], out: '#eef6fc', hills: ['#8fb4d6','#7ea3cb','#eef6fc','#ffffff'], board: ['#2c82e8','#ffffff'] },
  { id: 'scrap', name: 'Rustbucket Yard', sub: 'Containers, wrecks, no way out', hx: 38, hz: 30, rad: 8, theme: 'dusk', grip: .95, tag: 'Tight, with cover', slick: .5, slow: .8,
    patch: [[-22,-16,5],[24,14,5.5]], blocks: [[-15,8,0,'boxX'],[15,-8,0,'boxX'],[0,0,3.1,'tyres'],[-16,-10,2.2,'cubes'],[17,11,2.2,'cubes'],[0,-20,0,'boxZ'],[0,20,0,'boxZ']], floor: ['#b98a72','#a97a64','#c79a80','#8f6452','#d3aa8e','#7d5545','#dcb79a'], pc: ['#6b4a52','#4a3444','#574050','#a07a86'], wall: ['#ffb400','#2a2230'], stand: null, skirt: null, skid: [.36,.24,.24], out: '#a97a64', hills: ['#a65e5c','#8d4b58','#c98068','#e0a07a'], board: ['#ff8424','#2a1a33'] },
  { id: 'pier', name: 'Splashdown Pier', sub: 'No walls at the ends. Shove them in', hx: 42, hz: 24, rad: 3, theme: 'day', grip: .92, tag: 'Knock them into the sea', slick: .6, slow: .95, open: true, sea: true, planks: true,
    patch: [], blocks: [[0,0,1.9,'tyres'],[-20,0,1.5,'tyres'],[20,0,1.5,'tyres']], floor: ['#d9a066','#c98d54','#e3b27c','#b0773f','#efc692','#a06a37','#f3d2a4'], pc: ['#e63428'], wall: ['#fdf6e6','#2c82e8'], stand: ['#e63428','#f04a3c'], skirt: ['#fdf6e6','#ffd23f'], skid: [.42,.26,.16], out: null, hills: ['#7ea86a','#6b955f','#a9c77e','#c4d992'], board: ['#16b3a6','#ffffff'] },
  { id: 'neon', name: 'Midnight Motorplex', sub: 'Concrete, floodlights, big speed', hx: 50, hz: 34, rad: 30, theme: 'night', grip: 1.12, tag: 'Fast, at night', slick: .5, slow: 1, glow: true,
    patch: [], blocks: [[-17,0,3.4,'pillar'],[17,0,3.4,'pillar']], floor: ['#7a76a0','#6c6892','#8a86b0','#5b577f','#9a96c0','#4e4a70','#b4b0d6'], pc: ['#46426a'], wall: ['#ff4fa0','#fdf6e6'], stand: ['#4a3a86','#5a489c'], skirt: ['#2a2150','#3a2d6c'], skid: [.17,.15,.27], out: '#4e4a70', hills: ['#3a3468','#322c5c','#4a4380','#5a5294'], board: ['#ff4fa0','#ffffff'] }
];
let A = ARENAS[0], arenaGroup = null, RIM = [];
const sdf = (x, z) => { const qx = Math.abs(x) - (A.hx - A.rad), qz = Math.abs(z) - (A.hz - A.rad); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - A.rad; };
const sdn = (x, z) => { const e = .01, a = sdf(x+e, z) - sdf(x-e, z), b = sdf(x, z+e) - sdf(x, z-e), l = Math.hypot(a, b) || 1; return [a/l, b/l]; };
const inPatch = (x, z) => A.patch.some(m => (x-m[0])**2 + (z-m[1])**2 < (m[2]-.6)**2);
function makeRim(a) {
  RIM = []; const cx = a.hx-a.rad, cz = a.hz-a.rad, seg = (x0, z0, x1, z1, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(x1-x0, z1-z0)/2.9)); for (let i = 0; i < n; i++) RIM.push([lerp(x0, x1, i/n), lerp(z0, z1, i/n), nx, nz]); };
  const k = Math.max(3, Math.round(a.rad*.64)), arc = (x, z, s) => { for (let i = 0; i < k; i++) { const t = s + i/k * Math.PI/2; RIM.push([x, z, Math.cos(t), Math.sin(t)]); } };
  arc(cx, cz, 0); seg(cx, cz, -cx, cz, 0, 1); arc(-cx, cz, Math.PI/2); seg(-cx, cz, -cx, -cz, -1, 0); arc(-cx, -cz, Math.PI); seg(-cx, -cz, cx, -cz, 0, -1); arc(cx, -cz, Math.PI*1.5); seg(cx, -cz, cx, cz, 1, 0);
}
const rim = (i, o) => { const p = RIM[(i + RIM.length) % RIM.length]; return [p[0] + p[2]*(A.rad+o), p[1] + p[3]*(A.rad+o), p[2], p[3]]; };
function paintFloor(a) {
  return tex(2048, 1536, (c, w, h) => {
    const X = x => (x/120+.5)*w, Z = z => (z/90+.5)*h, s = w/120, r = seeded(7), f = a.floor; c.fillStyle = f[0]; c.fillRect(0, 0, w, h); c.lineCap = 'round';
    if (a.planks) { for (let i = 0; i < 60; i++) { c.fillStyle = f[i % 3]; c.fillRect(X(-60+i*2), 0, 2*s, h); c.fillStyle = f[3]; c.fillRect(X(-60+i*2), 0, .14*s, h); for (let k = 0; k < 7; k++) c.fillRect(X(-60+i*2), Z(-45+((k*13+i*5) % 90)), 2*s, .14*s); } }
    else for (const [k, col, lw] of [[.86, f[1], 3.4], [.62, f[2], 4.6], [.4, f[1], 2.6]]) { c.strokeStyle = col; c.lineWidth = lw*s; c.beginPath(); c.roundRect(X(-a.hx*k), Z(-a.hz*k), 2*a.hx*k*s, 2*a.hz*k*s, a.rad*k*s); c.stroke(); }
    for (let i = 0; i < (a.planks ? 24 : 90); i++) { c.strokeStyle = f[i % 3 ? 3 : 4]; c.lineWidth = (.12 + r()*.22)*s; const x = X((r()-.5)*a.hx*1.9), y = Z((r()-.5)*a.hz*1.9), q = r()*7, l = (2+r()*7)*s; c.beginPath(); c.arc(x, y, l, q, q+.3+r()*.9); c.stroke(); }
    if (!a.planks) for (let i = 0; i < 260; i++) { c.fillStyle = f[i % 2 ? 5 : 6]; c.beginPath(); c.ellipse(X((r()-.5)*100), Z((r()-.5)*76), (.08+r()*.2)*s, (.06+r()*.1)*s, r()*3, 0, 7); c.fill(); }
    if (a.patch.length) for (const [pad, col] of [[1.1, a.pc[0]], [0, a.pc[1]], [-1.6, a.pc[2]]]) { c.fillStyle = col; for (const [x, z, q] of a.patch) { c.beginPath(); for (let i = 0; i <= 40; i++) { const t = i/40*TAU, k = q + pad + Math.sin(t*5+x)*.45 + Math.sin(t*9+z)*.25; c.lineTo(X(x+Math.cos(t)*k), Z(z+Math.sin(t)*k)); } c.fill(); } }
    if (a.snow) { c.strokeStyle = '#6fb0d6'; c.lineWidth = .1*s; for (let i = 0; i < 26; i++) { let x = (r()-.5)*70, z = (r()-.5)*66, t = r()*7; c.beginPath(); c.moveTo(X(x), Z(z)); for (let k = 0; k < 6; k++) { t += (r()-.5)*1.6; x += Math.cos(t)*2; z += Math.sin(t)*2; c.lineTo(X(x), Z(z)); } c.stroke(); } }
    if (a.open) { for (const e of [-1, 1]) for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? '#ffd23f' : '#1d1526'; c.save(); c.translate(X(e*(a.hx-1.2)), Z(-a.hz+i*2)); c.fillRect(-1.2*s, 0, 2.4*s, 2*s); c.restore(); } }
    if (a.glow) { c.strokeStyle = '#ffd23f'; c.lineWidth = .5*s; c.beginPath(); for (let i = 0; i <= 80; i++) { const t = i/80*TAU; c.lineTo(X(Math.sin(t)*32), Z(Math.sin(t*2)*15)); } c.stroke(); c.strokeStyle = '#ff4fa0'; c.lineWidth = .35*s; c.beginPath(); c.roundRect(X(-a.hx+3), Z(-a.hz+3), (a.hx-3)*2*s, (a.hz-3)*2*s, (a.rad-3)*s); c.stroke(); }
    c.strokeStyle = '#fbf3df'; c.lineWidth = .45*s; c.setLineDash([2.2*s, 1.4*s]); c.beginPath(); c.arc(X(0), Z(0), 5.4*s, 0, 7); c.stroke();
  });
}
/* ---------- who lives here ----------
   A cross-section of the United States. Shares: 2020 Census. Skin: the lightness and colour ranges (CIELAB
   L*, a*, b*) read with a skin colour meter from US volunteers, by the group each person said they
   belong to (Identity and Data Sciences Laboratory, skin tone talk, EAB 2023: mdtf.org). Every colour is
   then brightened by the same amount, as a camera's exposure would. We found no ranges for Native,
   Pacific Islander or multiracial volunteers, so theirs are estimates from where the four groups overlap. */
const GROUPS = [
  { n: 'White', share: 57.8, L: [48,65], a: [6,26], b: [6,21], hair: ['#5a3a24','#7a4e2c','#3a2618','#c9953f','#e0b45a','#a34a22','#b9b4b8'], v: [0,1,1,2,2,3,6,7,7] },
  { n: 'Hispanic', share: 18.7, L: [36,63], a: [7,21], b: [7,24], hair: ['#21160f','#2e1c12','#3a2618','#5a3a24','#8f8a90'], v: [0,1,1,2,2,3,4,6,7] },
  { n: 'Black', share: 12.1, L: [24,60], a: [6,21], b: [6,27], hair: ['#17100d','#1d1410','#2a1a12','#17100d','#8f8a90'], v: [0,1,4,4,4,5,5,6] },
  { n: 'Asian', share: 6, L: [41,63], a: [8,21], b: [8,25], hair: ['#14101a','#1b141a','#2a1c18','#8f8a90'], v: [0,1,1,2,2,6,7,7] },
  { n: 'Multiracial', share: 4.1, L: [36,63], a: [8,21], b: [8,21], hair: ['#21160f','#3a2618','#5a3a24'], v: [0,1,2,4,5,6,7] },
  { n: 'Native', share: 1.3, L: [41,60], a: [8,21], b: [8,21], hair: ['#17100d','#21160f'], v: [0,1,2,2,5] } ];
function labRGB(L, a, b, gain = 2) {
  const y = (L+16)/116, f = t => t > 6/29 ? t*t*t : (t-4/29)*108/841, X = .9505*f(y+a/500), Y = f(y), Z = 1.089*f(y-b/200);
  return [3.2406*X-1.5372*Y-.4986*Z, -.9689*X+1.8758*Y+.0415*Z, .0557*X-.2040*Y+1.0570*Z].map(v => { v = clamp(v*gain, 0, 1); return v < .0031308 ? v*12.92 : 1.055*v**(1/2.4)-.055; });
}
function populace(n, r) { // n people in Census proportions, shuffled
  const tot = GROUPS.reduce((s, g) => s+g.share, 0), some = q => q[r()*q.length|0], out = []; let c = 0;
  for (const g of GROUPS) { c += g.share/tot*n; while (out.length < Math.round(c)) { const m = () => (r()+r())/2, at = (q, t) => q[0]+(q[1]-q[0])*t; out.push({ g: g.n, skin: labRGB(at(g.L, m()), at(g.a, m()), at(g.b, m())), hair: hex(some(g.hair)), legs: hex(some(['#3a4f86','#4a3f58','#8a5a34','#2f6f6a','#c9b48a','#5b6170'])), v: some(g.v) }); } }
  for (let i = out.length; i-- > 1;) { const j = r()*(i+1)|0; [out[i], out[j]] = [out[j], out[i]]; } return out;
}
function lookOf(g, n) { for (const k of ['aSkin', 'aHair', 'aLegs']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n*3), 3)); }
function setLook(g, i, p) { g.attributes.aSkin.setXYZ(i, ...p.skin); g.attributes.aHair.setXYZ(i, ...p.hair); g.attributes.aLegs.setXYZ(i, ...p.legs); }
function crowdAt(spots, parent) {
  const cb = new Builder(); cb.part = 1; cb.box(0, .42, 0, .5, .62, .34, [-1,0,0]); cb.part = 2; for (const s of [-1, 1]) { cb.box(s*.33, .66, .02, .14, .2, .17, [-1,0,0]); cb.box(s*.33, .43, .02, .12, .28, .15, [-2,0,0], 5); } cb.part = 3; cb.blob(0, .96, 0, .23, .24, .22, [-2,0,0], 5, 8, 6); cb.part = 4; cb.blob(0, 1.06, -.06, .25, .19, .22, [-3,0,0], 0, 8, 5);
  const geo = cb.geo(), who = populace(spots.length, Math.random); lookOf(geo, spots.length); who.forEach((p, i) => setLook(geo, i, p));
  const m = new THREE.InstancedMesh(geo, toon(.55, { def: { CROWD: 1 } }), spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  spots.forEach(([x, y, z, ry], i) => { const s = rnd(1, 1.3); M.compose(sP.set(x, y, z), Q.setFromAxisAngle(UPV, ry), sS.set(s, s, s)); m.setMatrixAt(i, M); m.setColorAt(i, new THREE.Color(...hex(pick(PEOPLE)))); });
  m.frustumCulled = false; m.receiveShadow = false; parent.add(m);
}
const tyreStack = (b, x, z, r, n) => { for (let i = 0; i < n; i++) { b.part = 1+i%3; b.cone(x, i*.62, z, r*(1-.04*(i%2)), r*(1-.04*(i%2)), .56, i % 3 === 1 ? hex('#fdf6e6') : i % 3 === 2 ? hex('#e63428') : BLK, 0, 18); } };
function container(b, x, z, alongX, y, col) { const w = alongX ? 9 : 3, d = alongX ? 3 : 9; b.part = (x*7+y*3+z & 7)+1; b.box(x, y+1.5, z, w, 3, d, col); b.part += .5; for (let i = -3; i <= 3; i++) b.box(alongX ? x+i*1.25 : x, y+1.5, alongX ? z : z+i*1.25, alongX ? .3 : w+.12, 2.7, alongX ? d+.12 : .3, col.map(v => v*.86)); }
const CONT = ['#c8452f','#2f7fb8','#e0a02a','#4f9a6a','#d9d2c4','#8a56a6'];
function setArena(id) {
  A = ARENAS.find(a => a.id === id) || ARENAS[0]; if (arenaGroup) free(arenaGroup); makeRim(A); const a = A, G = arenaGroup = new THREE.Group(); scene.add(G);
  mesh(fill(new THREE.PlaneGeometry(...(a.open ? [a.hx*2, a.hz*2] : [120, 90])).rotateX(-Math.PI/2), [1,1,1]), toon(0, { map: paintFloor(a) }), G); const fl = G.children[0].geometry; if (a.open) { const uv = fl.attributes.uv, p = fl.attributes.position; for (let i = 0; i < 4; i++) uv.setXY(i, p.getX(i)/120+.5, .5-p.getZ(i)/90); }
  a.circ = []; const gap = (nx) => a.open && Math.abs(nx) > .7;
  // barriers
  const b = new Builder(), rw = a.wall.map(hex);
  for (let i = 0; i < RIM.length; i++) { const p = rim(i, .1), q = rim(i+1, .1), p2 = rim(i, .6), q2 = rim(i+1, .6), y = a.snow ? 1.25+hash(i,1,1)*.5 : .95; if (gap(p[2]) || gap(q[2])) continue; b.ctr = [(p[0]+q[0])/2*1.02, .3, (p[1]+q[1])/2*1.02]; b.part = 1 + i % 2; const c = rw[i % 2], k = a.glow && i % 2 === 0 ? 3 : 0;
    b.quad([p[0],0,p[1]], [q[0],0,q[1]], [q[0],y,q[1]], [p[0],y,p[1]], c, k); b.quad([p[0],y,p[1]], [q[0],y,q[1]], [q2[0],y,q2[1]], [p2[0],y,p2[1]], c, k); b.quad([p2[0],0,p2[1]], [q2[0],0,q2[1]], [q2[0],y,q2[1]], [p2[0],y,p2[1]], c, k); }
  mesh(b, toon(.11), G, true);
  // stands, bunting and crowd
  const spots = [], side = nz => !a.open || Math.abs(nz) > .9;
  if (a.stand) {
    const st = new Builder(), tones = a.stand.map(hex);
    for (let i = 0; i < RIM.length; i++) { const Pp = o => rim(i, o), B = o => rim(i+1, o); if (!side(Pp(0)[3]) || !side(B(0)[3])) continue; st.ctr = [0, 40, 0];
      { const p = Pp(6), c = B(6); st.part = 1; st.quad([p[0],-3,p[1]], [c[0],-3,c[1]], [c[0],2.2,c[1]], [p[0],2.2,p[1]], hex(a.skirt[i % 4 < 2 ? 0 : 1])); if (a.glow) { st.part = 20; const g = Pp(5.95), h = B(5.95); st.quad([g[0],1.9,g[1]], [h[0],1.9,h[1]], [h[0],2.25,h[1]], [g[0],2.25,g[1]], hex('#5ff0ff'), 3); } }
      for (let k = 0; k < 8; k++) { const o = 6+k*1.5, y = 2.2+k*.95, p = Pp(o), c = B(o), p2 = Pp(o+1.5), c2 = B(o+1.5); st.part = 2 + k % 2; st.quad([p[0],y,p[1]], [c[0],y,c[1]], [c2[0],y,c2[1]], [p2[0],y,p2[1]], tones[k%2]); st.quad([p2[0],y,p2[1]], [c2[0],y,c2[1]], [c2[0],y+.95,c2[1]], [p2[0],y+.95,p2[1]], tones[(k+1)%2]); const n = 1+(Math.random()*1.9|0); for (let j = 0; j < n; j++) { const f = Math.random(), s1 = Pp(o+.75), s2 = B(o+.75); spots.push([lerp(s1[0],s2[0],f), y, lerp(s1[1],s2[1],f), Math.atan2(-p[2], -p[3])+rnd(-.3,.3)]); } }
      const p = Pp(18), c = B(18), y = 11.4, n = 4; st.ctr = [0, 5, 0]; for (let k = 0; k < n; k++) { const m = t => [lerp(p[0],c[0],t), y - Math.sin(t*Math.PI)*.8, lerp(p[1],c[1],t)], u = m(k/n+.03), w = m((k+1)/n-.03); st.part = 5+k; st.tri(u, w, [(u[0]+w[0])/2, (u[1]+w[1])/2-1.1, (u[2]+w[2])/2], hex(['#e63428','#ffd23f','#fdf6e6','#16b3a6'][(k+i)%4]), a.glow ? 3 : 0); } if (i % 2 === 0) { st.part = 9; st.box(p[0], 10, p[1], .16, 3.2, .16, DRK); } }
    mesh(st, toon(.3), G);
  } else { // scrapyard: a wall of containers with people on top
    const c = new Builder(), r = seeded(5); for (let i = 0; i < RIM.length; i += 3) { const p = rim(i, 6), al = Math.abs(p[3]) > .7, n = 1 + (r()*3|0); for (let k = 0; k < n; k++) container(c, p[0], p[1], al, k*3, hex(CONT[r()*6|0])); for (let j = 0; j < 9; j++) spots.push([p[0]+(al ? rnd(-4,4) : rnd(-1,1)), n*3, p[1]+(al ? rnd(-1,1) : rnd(-4,4)), Math.atan2(-p[2], -p[3])+rnd(-.4,.4)]); } mesh(c, toon(.3), G);
  }
  crowdAt(spots, G);
  // obstacles
  const o = new Builder(); for (const [x, z, r, k] of a.blocks) {
    if (k === 'tyres') { tyreStack(o, x, z, r, r > 2.5 ? 6 : 3); a.circ.push([x, z, r]); }
    else if (k === 'pillar') { o.part = 1; o.cone(x, 0, z, r, r*.92, 1.1, hex('#fdf6e6'), 0, 24); o.part = 2; o.cone(x, 1.1, z, r*.94, r*.94, .3, hex('#ff4fa0'), 3, 24); o.part = 3; o.cone(x, 1.4, z, .5, .4, 11, DRK, 0, 10); for (let i = 0; i < 4; i++) { const t = i/4*TAU+.4; o.part = 4; o.box(x+Math.cos(t)*1.3, 12.4, z+Math.sin(t)*1.3, 1.5, 1.2, 1.5, hex('#fff6cf'), 3); } a.circ.push([x, z, r]); }
    else if (k === 'cubes') { for (let i = 0; i < 5; i++) { o.part = 1+i; o.box(x+(i%2-.5)*2, .75+(i>>2)*1.5, z+((i>>1)%2-.5)*2, 1.9, 1.5, 1.9, hex(PAINTS[(i*3+x|0)&7][1]).map(v => v*.8)); } a.circ.push([x, z, r]); }
    else { const al = k === 'boxX'; container(o, x, z, al, 0, hex(CONT[(x+z+90)%6|0])); for (const e of [-3.2, -1, 1, 3.2]) a.circ.push([al ? x+e : x, al ? z : z+e, 1.55]); } }
  if (a.blocks.length) mesh(o, toon(.75), G, true);
  // boards, towers, hills
  const boards = () => { if (arenaGroup !== G) return; for (const e of [-1, 1]) { const t = signTex(e > 0 ? 'Crumple derby' : 'Toyota vs Ford', e > 0 ? a.name : 'Last one rolling wins', e > 0 ? a.board[0] : '#fdf6e6', e > 0 ? a.board[1] : '#c3241c'), s = new Builder(); s.ctr = [0,0,-5]; s.part = 1; s.quad([-13,-3.8,.3],[13,-3.8,.3],[13,3.8,.3],[-13,3.8,.3], [1,1,1], a.glow ? 3 : 0, 1, [0,0,1,1]); const f = new Builder(); f.box(0,0,-.1,27,8.6,.6,hex(a.glow ? '#2a2150' : '#e63428')); for (const q of [-9, 9]) f.box(q,-10,-.4,.7,14,.7,DRK); for (const y of [mesh(s, toon(.7+e*.05, { map: t }), G), mesh(f, toon(.8+e*.05), G)]) { y.position.set(e*(a.hx+(a.open ? 34 : 21)), 17, 0); y.rotation.y = -e*Math.PI/2; } } };
  (document.fonts ? Promise.race([document.fonts.load('60px Knewave'), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve()).then(boards, boards);
  const tw = new Builder(); for (const sx of [-1,1]) for (const sz of [-1,1]) { const x = sx*(a.hx+5), z = sz*(a.hz+12); tw.part = 1; tw.box(x, 10, z, .8, 28, .8, SIL); tw.part = 2; tw.box(x, 25, z, 6.4, 3.4, .8, DRK); for (let i = 0; i < 6; i++) { tw.part = 3; tw.box(x-2+(i%3)*2, 24.2+(i/3|0)*1.6, z-sz*.45, 1.4, 1.1, .3, hex('#fffbe0'), 3); } } mesh(tw, toon(.9), G);
  const hb = new Builder(), hc = a.hills.map(hex); for (let i = 0; i < 22; i++) { const t = i/22*TAU, d = 190+hash(i,1,2)*70, w = 34+hash(i,3,1)*30, h = (a.snow ? 40 : 20)+hash(i,2,9)*(a.snow ? 50 : 34), x = Math.cos(t)*d, z = Math.sin(t)*d; if (a.sea && Math.abs(z) < 150 && i % 3) continue; hb.ctr = [x,0,z]; hb.part = i;
    if (a.id === 'neon') { for (let k = 0; k < 3; k++) { const hh = h*(1+hash(i,k,5)*1.2), bx = x+(k-1)*18, wx = 13; hb.part = i*3+k; hb.box(bx, hh/2, z, wx, hh, wx, hc[k]); hb.part += .5; for (let y = 5; y < hh-4; y += 6) if (hash(i,k,y) > .35) for (const sg of [-1,1]) { hb.box(bx, y, z+sg*wx/2, wx*.7*hash(i,y,k), 2, .5, hex(['#ffd23f','#5ff0ff','#ff4fa0'][(i+k)%3]), 3); hb.box(bx+sg*wx/2, y, z, .5, 2, wx*.7*hash(k,y,i), hex(['#ffd23f','#5ff0ff','#ff4fa0'][(i+k)%3]), 3); } } continue; }
    const n = 9, top = a.snow ? .08 : .52, P = (j, r, y) => { const q0 = j/n*TAU, q = r*(1+.25*hash(i, j%n, 4)); return [x+Math.cos(q0)*q, y, z+Math.sin(q0)*q]; }; for (let j = 0; j < n; j++) { hb.quad(P(j,w,-4), P(j+1,w,-4), P(j+1,w*.68,h*.45), P(j,w*.68,h*.45), hc[i%3 ? 0 : 1]); hb.quad(P(j,w*.68,h*.45), P(j+1,w*.68,h*.45), P(j+1,w*top,h), P(j,w*top,h), hc[2]); hb.tri([x,h+1,z], P(j,w*top,h), P(j+1,w*top,h), hc[3], 0); } }
  mesh(hb, toon(.02), G).receiveShadow = false;
  if (a.sea) { const w = mesh(fill(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI/2), [1,1,1]), toon(.95, { def: { WATER: 1 } }), G); w.position.y = -5; const p = new Builder(); for (let x = -a.hx+2; x < a.hx; x += 8) for (let z = -a.hz+2; z < a.hz; z += 11) { p.part = 1; p.box(x, -4, z, 1, 7.4, 1, hex('#8a5a34')); } p.part = 2; p.box(0, -.45, 0, a.hx*2, .8, a.hz*2, hex('#a06a37')); p.box(0,0,0,.01,.01,.01,BLK); mesh(p, toon(.2), G).position.y = -.06; ferris(G, -70, -2, -60, 1.3); }
  else mesh(Builder0plain(a.out), toon(0), G).receiveShadow = false;
  clouds(G, a.theme); skidTint(a.skid);
  return a;
}
function Builder0plain(col) { const p = new Builder(); p.ctr = [0,-9,0]; p.quad([-500,-.3,-500],[500,-.3,-500],[500,-.3,500],[-500,-.3,500], hex(col)); return p; }
function skidTint(c) { const g = skid.geometry.attributes.aCol; for (let i = 0; i < 4; i++) g.setXYZ(i, ...c); g.needsUpdate = true; }
function clouds(G, theme, d0 = 230, d1 = 330) { const n = 70, m = new THREE.InstancedMesh(ball(1, 0), toon(.45), n), M = new THREE.Matrix4(), col = theme === 'night' ? [.5,.46,.85] : [1,1,1]; let i = 0; while (i < n) { const a = rnd(TAU), d = rnd(d0, d1), y = rnd(75, 150)*d1/330, k = 4 + (Math.random()*4|0); for (let j = 0; j < k && i < n; j++, i++) { const s = rnd(9, 17)*d1/330, o = (j-k/2)*11*d1/330; M.makeScale(s*1.35, s*.62, s); M.setPosition(Math.cos(a)*d - Math.sin(a)*o, y + rnd(-2, 4), Math.sin(a)*d + Math.cos(a)*o); m.setMatrixAt(i, M); m.setColorAt(i, new THREE.Color(...col)); } } m.frustumCulled = false; m.receiveShadow = false; G.add(m); return m; }
const spinners = [];
function ferris(G, x, y, z, s = 1) { const g = new THREE.Group(), w = new THREE.Group(), b = new Builder(), r = 15, n = 12; b.ctr = [0,0,0]; for (let i = 0; i < 40; i++) for (const e of [-1, 1]) { const a = i/40*TAU, a2 = (i+1)/40*TAU; b.part = 1; b.quad([Math.cos(a)*r,Math.sin(a)*r,e*1.4],[Math.cos(a2)*r,Math.sin(a2)*r,e*1.4],[Math.cos(a2)*(r-.7),Math.sin(a2)*(r-.7),e*1.4],[Math.cos(a)*(r-.7),Math.sin(a)*(r-.7),e*1.4], hex('#fdf6e6')); }
  for (let i = 0; i < n; i++) { const a = i/n*TAU, c = Math.cos(a), q = Math.sin(a); b.part = 2; b.quad([-q*.2,c*.2,0],[q*.2,-c*.2,0],[c*r+q*.2,q*r-c*.2,0],[c*r-q*.2,q*r+c*.2,0], hex('#e63428')); b.part = 3+i; b.blob(c*r, q*r, 0, 1.5, 1.5, 1.4, hex(PAINTS[i%8][1]), 1, 9, 7); } b.part = 30; b.cyl(0,0,0,1.4,3.4,'z',hex('#ffd23f'));
  w.position.y = 18; mesh(b, toon(.66), w); g.add(w); const l = new Builder(); for (const e of [-1, 1]) for (const k of [-1, 1]) { l.part = 1; l.ctr = [k*4,9,e*2.6]; l.quad([k*8-.5,0,e*3],[k*8+.5,0,e*3],[.5,18,e*2.4],[-.5,18,e*2.4], hex('#2c82e8')); l.quad([k*8,0,e*3-.5],[k*8,0,e*3+.5],[0,18,e*2.4+.4],[0,18,e*2.4-.4], hex('#2c82e8')); } mesh(l, toon(.68), g); g.position.set(x, y, z); g.scale.setScalar(s); G.add(g); w.userData.spin = .12; spinners.push(w); return g; }
