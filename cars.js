// Car models. Geometry is built from flat panels so every crease and shut line can be inked,
// and every vertex can be pushed around when the car gets hit.
const TAU = Math.PI * 2;
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

// kind: 0 matte, 1 paint, 2 glass, 3 glowing
class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.kp = []; this.uv = []; this.ctr = [0, .8, 0]; this.part = 1; }
  tri(a, b, c, col, kind, ua, ub, uc) {
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
    let n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const l = Math.hypot(...n); if (l < 1e-9) return;
    const m = [0, 1, 2].map(i => (a[i]+b[i]+c[i]) / 3 - this.ctr[i]);
    const s = n[0]*m[0] + n[1]*m[1] + n[2]*m[2] < 0 ? -1 : 1;
    n = n.map(x => x * s / l);
    const vs = s < 0 ? [[a, ua], [c, uc], [b, ub]] : [[a, ua], [b, ub], [c, uc]];
    for (const [p, t] of vs) {
      this.pos.push(p[0], p[1], p[2]); this.nor.push(...n); this.col.push(...col);
      this.kp.push(kind, this.part); this.uv.push(t ? t[0] : .004, t ? t[1] : .004);
    }
  }
  // quad a-b-c-d (a,b bottom edge; d,c top edge), split into a grid so it can crumple
  quad(a, b, c, d, col, kind = 0, sub = 1, uv = null, subV = sub) {
    const P = (u, v) => [0, 1, 2].map(i => (a[i]*(1-u)+b[i]*u)*(1-v) + (d[i]*(1-u)+c[i]*u)*v);
    const T = (u, v) => uv ? [uv[0] + (uv[2]-uv[0])*u, uv[1] + (uv[3]-uv[1])*v] : null;
    for (let i = 0; i < sub; i++) for (let j = 0; j < subV; j++) {
      const u0 = i/sub, u1 = (i+1)/sub, v0 = j/subV, v1 = (j+1)/subV;
      const p = [P(u0,v0), P(u1,v0), P(u1,v1), P(u0,v1)], t = [T(u0,v0), T(u1,v0), T(u1,v1), T(u0,v1)];
      this.tri(p[0], p[1], p[2], col, kind, t[0], t[1], t[2]);
      this.tri(p[0], p[2], p[3], col, kind, t[0], t[2], t[3]);
    }
  }
  // a framed window: ins = [left, right, bottom, top] as fractions
  pane(a, b, c, d, ins, frame, glass, part) {
    const P = (u, v) => [0, 1, 2].map(i => (a[i]*(1-u)+b[i]*u)*(1-v) + (d[i]*(1-u)+c[i]*u)*v);
    const [l, r, bo, t] = [ins[0], 1-ins[1], ins[2], 1-ins[3]], keep = this.part;
    const q = (u0, v0, u1, v1, col, k, s) => this.quad(P(u0,v0), P(u1,v0), P(u1,v1), P(u0,v1), col, k, s);
    if (l > 0) q(0, 0, l, 1, frame, 1, 1); if (r < 1) q(r, 0, 1, 1, frame, 1, 1);
    if (bo > 0) q(l, 0, r, bo, frame, 1, 1); if (t < 1) q(l, t, r, 1, frame, 1, 1);
    this.part = part; q(l, bo, r, t, glass, 2, 3); this.part = keep;
  }
  box(x, y, z, w, h, d, col, kind = 0, sub = 1) {
    const keep = this.ctr; this.ctr = [x, y, z];
    const X = [x-w/2, x+w/2], Y = [y-h/2, y+h/2], Z = [z-d/2, z+d/2], v = (i, j, k) => [X[i], Y[j], Z[k]];
    this.quad(v(0,0,0), v(1,0,0), v(1,1,0), v(0,1,0), col, kind, sub); this.quad(v(0,0,1), v(1,0,1), v(1,1,1), v(0,1,1), col, kind, sub);
    this.quad(v(0,0,0), v(0,0,1), v(0,1,1), v(0,1,0), col, kind, sub); this.quad(v(1,0,0), v(1,0,1), v(1,1,1), v(1,1,0), col, kind, sub);
    this.quad(v(0,0,0), v(1,0,0), v(1,0,1), v(0,0,1), col, kind, sub); this.quad(v(0,1,0), v(1,1,0), v(1,1,1), v(0,1,1), col, kind, sub);
    this.ctr = keep;
  }
  // cylinder along an axis: 'x' or 'z'
  cyl(x, y, z, r, len, axis, col, kind = 0, n = 14, r2 = r, cap = col) {
    const keep = this.ctr; this.ctr = [x, y, z];
    const p = (i, e, rr) => { const a = i / n * TAU, c = Math.cos(a) * rr, s = Math.sin(a) * rr, h = e * len / 2; return axis === 'x' ? [x+h, y+s, z+c] : [x+c, y+s, z+h]; };
    for (let i = 0; i < n; i++) {
      this.quad(p(i,-1,r), p(i+1,-1,r), p(i+1,1,r2), p(i,1,r2), col, kind);
      const o = e => axis === 'x' ? [x+e*len/2, y, z] : [x, y, z+e*len/2];
      this.tri(o(1), p(i,1,r2), p(i+1,1,r2), cap, kind); this.tri(o(-1), p(i,-1,r), p(i+1,-1,r), cap, kind);
    }
    this.ctr = keep;
  }
  // smooth shaded blob and cone, for trees, clouds, tyres and the like
  smooth(P, N, nu, nv, col, kind = 0) {
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = [[i, j], [i+1, j], [i+1, j+1], [i, j], [i+1, j+1], [i, j+1]];
      for (const [a, b] of q) { this.pos.push(...P(a/nu, b/nv)); this.nor.push(...N(a/nu, b/nv)); this.col.push(...col); this.kp.push(kind, this.part); this.uv.push(.004, .004); }
    }
  }
  blob(x, y, z, rx, ry, rz, col, kind = 0, nu = 10, nv = 7) {
    const d = (u, v) => { const a = u*TAU, b = v*Math.PI; return [Math.cos(a)*Math.sin(b), Math.cos(b), Math.sin(a)*Math.sin(b)]; };
    this.smooth((u, v) => { const k = d(u, v); return [x+k[0]*rx, y+k[1]*ry, z+k[2]*rz]; }, d, nu, nv, col, kind);
  }
  cone(x, y, z, r0, r1, h, col, kind = 0, n = 10) {
    this.smooth((u, v) => { const a = u*TAU, r = r0+(r1-r0)*v; return [x+Math.cos(a)*r, y+h*v, z+Math.sin(a)*r]; }, u => { const a = u*TAU, k = (r0-r1)/h, l = Math.hypot(1, k); return [Math.cos(a)/l, k/l, Math.sin(a)/l]; }, n, 1, col, kind);
    const keep = this.ctr; this.ctr = [x, y+h/2, z];
    for (let i = 0; i < n; i++) { const p = (j, r, yy) => [x+Math.cos(j/n*TAU)*r, yy, z+Math.sin(j/n*TAU)*r]; if (r1 > .01) this.tri([x,y+h,z], p(i,r1,y+h), p(i+1,r1,y+h), col, kind); this.tri([x,y,z], p(i,r0,y), p(i+1,r0,y), col, kind); }
    this.ctr = keep;
  }
  // body tub: stations front to back, each a half section from sill to centreline
  loft(st, color) {
    const m = p => [-p[0], p[1], p[2]];
    for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < st[i].length - 1; j++) {
      const a = st[i][j], b = st[i+1][j], c = st[i+1][j+1], d = st[i][j+1];
      const { col, kind = 1, part = 1 } = color(i, j); this.part = part;
      const s = Math.max(1, Math.round(Math.abs(a[2]-b[2]) / .24)), v = j === st[i].length - 2 ? 3 : 1;
      this.quad(a, b, c, d, col, kind, s, null, v);
      this.part = part + (j < st[i].length - 2 ? .5 : 0); this.quad(m(a), m(b), m(c), m(d), col, kind, s, null, v);
    }
    for (const e of [0, st.length - 1]) for (let j = 0; j < st[e].length - 1; j++) {
      const a = st[e][j], d = st[e][j+1], { col, kind = 1, part = 1 } = color(e ? 99 : -1, j); this.part = part;
      this.quad(a, m(a), m(d), d, col, kind, 6, null, 2);
    }
  }
  arch(side, x, y, z, r, w, out, col) {
    // wheel well and flare
    const keep = this.ctr, n = 12, X = side * x, O = side * (x + out);
    this.part = 20; this.ctr = [0, y, z];
    const pt = (i, rr, xx) => { const a = -.12 + i / n * (Math.PI + .24); return [xx, y + Math.sin(a) * rr, z + Math.cos(a) * rr]; };
    for (let i = 0; i < n; i++) this.tri([X*1.004, y, z], pt(i, r, X*1.004), pt(i+1, r, X*1.004), [.09,.08,.12], 0);
    this.part = 21;
    for (let i = 0; i < n; i++) {
      this.quad(pt(i, r, O), pt(i+1, r, O), pt(i+1, r+w, O), pt(i, r+w, O), col);
      this.quad(pt(i, r+w, side*(x-.03)), pt(i+1, r+w, side*(x-.03)), pt(i+1, r+w, O), pt(i, r+w, O), col);
    }
    this.ctr = keep;
  }
  geo() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3));
    g.setAttribute('aCol', f(this.col, 3)); g.setAttribute('aKP', f(this.kp, 2)); g.setAttribute('uv', f(this.uv, 2));
    return g;
  }
}

const BLK = hex('#23202b'), DRK = hex('#3a3644'), SIL = hex('#c9ced6'), GLS = hex('#31526b'), WHT = hex('#fbf7ec'), RED = hex('#e02b22'), LMP = hex('#fff6cf'), AMB = hex('#ff9a1f'), RUST = hex('#a4502a');

// hl/hw: half length and width; wz: axle positions; stats are only for the garage screen
const SPECS = {
  fj: { name: 'FJ', full: 'Toyota FJ', team: 'toyota', hl: 2.12, hw: .98, h: 1.95, mass: 2, acc: 13.5, vmax: 17.5, turn: 2.15, grip: 4.6, armor: 1.04,
    wr: .47, ww: .3, wx: .9, wz: [1.32, -1.28], lug: 1, stats: [80, 58, 55, 90], blurb: 'Heavy, tall and hard to shove. Happiest off the road.' },
  lc100: { name: '100 Series', full: 'Toyota 100 Series', team: 'toyota', hl: 2.2, hw: .98, h: 1.92, mass: 2.3, acc: 12.6, vmax: 17.8, turn: 1.95, grip: 4.7, armor: 1.06,
    wr: .46, ww: .3, wx: .9, wz: [1.36, -1.3], lug: 1, stats: [95, 60, 42, 85], blurb: 'The big Land Cruiser. A rolling wall that shrugs off side hits.' },
  sienna: { name: 'Sienna', full: 'Toyota Sienna', team: 'toyota', hl: 2.25, hw: .96, h: 1.74, mass: 1.85, acc: 14.4, vmax: 19.2, turn: 2.2, grip: 4.3, armor: 1.08,
    wr: .38, ww: .25, wx: .88, wz: [1.4, -1.36], stats: [70, 74, 58, 40], blurb: 'The school run gone wrong. Long, tough and quicker than it looks.' },
  highlander: { name: 'Highlander', full: 'Toyota Highlander', team: 'toyota', hl: 2.12, hw: .94, h: 1.72, mass: 1.75, acc: 14.8, vmax: 19.4, turn: 2.35, grip: 4.5, armor: 1.03,
    wr: .41, ww: .27, wx: .86, wz: [1.32, -1.26], stats: [66, 75, 66, 65], blurb: 'The all-rounder. No weak spots, no excuses.' },
  tacoma: { name: 'Tacoma', full: 'Toyota Tacoma', team: 'toyota', hl: 2.28, hw: .95, h: 1.82, mass: 1.8, acc: 15.4, vmax: 18.8, turn: 2.2, grip: 4.2, armor: 1,
    wr: .46, ww: .3, wx: .88, wz: [1.44, -1.36], lug: 1, stats: [68, 70, 58, 95], blurb: 'Light in the tail, so it slides. Brilliant on dirt and sand.' },
  focus: { name: 'Focus', full: 'Ford Focus', team: 'ford', hl: 2.04, hw: .87, h: 1.45, mass: 1.35, acc: 17, vmax: 22, turn: 2.75, grip: 4.1, armor: 1,
    wr: .36, ww: .24, wx: .8, wz: [1.26, -1.24], stats: [42, 95, 92, 35], blurb: 'Quick and nimble. Hit first, then get out of the way.' },
  f150: { name: 'F-150', full: 'Ford F-150', team: 'ford', hl: 2.42, hw: 1.01, h: 1.9, mass: 2.2, acc: 13.9, vmax: 18.6, turn: 1.9, grip: 4.3, armor: 1.02,
    wr: .47, ww: .31, wx: .93, wz: [1.54, -1.44], lug: 1, stats: [90, 68, 38, 80], blurb: 'Full-size truck, full-size hits. Give it room to turn.' },
  crownvic: { name: 'Crown Vic', full: 'Ford Crown Victoria', team: 'ford', hl: 2.38, hw: .95, h: 1.42, mass: 1.8, acc: 15.6, vmax: 21, turn: 2.15, grip: 3.9, armor: 1.05,
    wr: .37, ww: .25, wx: .87, wz: [1.46, -1.36], stats: [70, 88, 52, 35], blurb: 'The derby classic. Long steel at both ends and a big engine.' }
};
const KINDS = Object.keys(SPECS), STAT_NAMES = ['Weight', 'Speed', 'Turning', 'Off-road'];

/* The other cars share one builder. Each design lists body stations front to back
   [z, sill half-width, shoulder half-width, sill y, shoulder y, deck y], the cabin's belt and roof lines,
   and small functions for the face, tail and trim. */
const lampBox = (b, s, x, y, z, w, h, col = LMP) => { b.part = 11; b.box(s*x, y, z, w, h, .07, col, col === LMP ? 3 : 0); };
function bars(b, y, z, w, h, n, back = BLK, bar = SIL) { b.part = 8; b.box(0, y, z, w+.1, h+.08, .06, bar, 1, 2); b.part = 9; b.box(0, y, z+.02, w, h, .06, back, 0, 2); for (let i = 0; i < n; i++) { b.part = 16+(i&1); b.box(0, y - h/2 + (i+.5)*h/n, z+.045, w*.98, h/n*.42, .03, bar, 1); } }
function rack(b, y, z, w, len, bar) { b.part = 41; for (const s of [-1, 1]) b.box(s*w, y+.05, z, .06, .07, len, BLK); if (bar) { b.part = 42; for (const k of [-.36, -.12, .12, .36]) b.box(0, y+.05, z+k*len, w*2, .04, .07, BLK); } }
const DESIGNS = {
  lc100: { clad: '#8f939c', cowl: 2,
    st: [[2.08,.86,.84,.5,.98,1.02],[1.93,.94,.91,.46,1.03,1.09],[.92,.955,.93,.44,1.08,1.18],[-.2,.955,.93,.44,1.1,1.19],[-1.02,.955,.93,.44,1.1,1.19],[-1.96,.945,.92,.48,1.1,1.19],[-2.1,.9,.88,.56,1.06,1.15]],
    cab: { w: .9, wr: .76, belt: [[.92,1.18],[-.2,1.19],[-1.02,1.19],[-2.03,1.19]], roof: [[.44,1.8],[-.24,1.85],[-1.0,1.85],[-1.88,1.8]], ins: [[.12,.05,.05,.1],[.05,.06,.05,.1],[.08,.16,.06,.12]] },
    hood: [[2.0,.8,1.1],[1.4,.84,1.18],[.96,.84,1.23]], front: [1.84,.25,.2,.56,2.14,SIL], rear: [1.84,.24,.18,.58,-2.16,SIL],
    trim(b) { bars(b, .92, 2.06, .92, .22, 3); for (const s of [-1, 1]) { lampBox(b, s, .69, .92, 2.05, .32, .2); b.part = 12; b.box(s*.9, .92, 1.98, .09, .19, .16, AMB); b.part = 13; b.box(s*.8, .92, -2.1, .16, .34, .06, RED); b.part = 15; b.box(s*1.0, .42, .02, .14, .07, 1.7, DRK, 0, 2); } b.part = 18; b.box(0, .98, -2.12, .9, .07, .04, SIL, 1); rack(b, 1.87, -.75, .66, 1.9, 0); } },
  sienna: { clad: null, cowl: 3,
    st: [[2.14,.66,.62,.36,.7,.74],[1.98,.84,.8,.3,.78,.84],[1.5,.92,.87,.28,.88,.97],[1.12,.94,.89,.27,.93,1.04],[.08,.94,.9,.27,.98,1.06],[-.95,.94,.9,.27,1.0,1.08],[-2.02,.92,.88,.32,1.02,1.1],[-2.16,.86,.82,.4,.98,1.05]],
    cab: { w: .87, wr: .7, belt: [[1.12,1.04],[.08,1.06],[-.95,1.08],[-2.08,1.1]], roof: [[.28,1.62],[-.02,1.68],[-.95,1.69],[-1.86,1.62]], ins: [[.2,.05,.05,.1],[.05,.05,.05,.1],[.05,.14,.06,.12]] },
    hood: [[2.02,.66,.87],[1.56,.78,1.0],[1.14,.8,1.08]], front: [1.5,.24,.2,.42,2.12,'paint'], rear: [1.7,.26,.18,.48,-2.2,'paint'],
    trim(b, c) { bars(b, .66, 2.13, .72, .12, 2); for (const s of [-1, 1]) { b.part = 11; b.box(s*.61, .75, 2.07, .36, .13, .2, LMP, 3); b.part = 12; b.box(s*.82, .77, 1.95, .1, .12, .24, AMB, 3); b.part = 13; b.box(s*.83, 1.0, -2.13, .16, .3, .1, RED); b.part = 19; b.box(s*.935, .96, -1.45, .03, .05, .95, BLK); b.part = 18; b.box(s*.95, .68, .0, .02, .04, 1.9, c, 1, 2); } rack(b, 1.7, -.8, .6, 1.7, 0); } },
  highlander: { clad: '#3a3644', cowl: 2, flare: 1,
    st: [[2.02,.74,.72,.42,.88,.93],[1.86,.88,.85,.38,.94,1.0],[.95,.92,.88,.36,1.0,1.09],[-.2,.92,.89,.36,1.02,1.1],[-1.0,.92,.89,.36,1.04,1.12],[-1.86,.9,.87,.4,1.05,1.13],[-2.03,.84,.8,.5,1.0,1.08]],
    cab: { w: .855, wr: .69, belt: [[.95,1.09],[-.2,1.1],[-1.0,1.12],[-1.96,1.13]], roof: [[.3,1.6],[-.28,1.66],[-1.0,1.65],[-1.68,1.58]], ins: [[.15,.05,.05,.1],[.05,.06,.05,.1],[.08,.3,.1,.14]] },
    hood: [[1.94,.74,1.02],[1.4,.8,1.11],[.98,.8,1.15]], front: [1.6,.2,.2,.48,2.04,'paint'], rear: [1.6,.24,.18,.54,-2.08,'paint'],
    trim(b) { b.part = 8; b.quad([-.5,.6,2.06], [.5,.6,2.06], [.62,.9,2.04], [-.62,.9,2.04], SIL, 1, 2); b.part = 9; b.quad([-.43,.63,2.075], [.43,.63,2.075], [.54,.87,2.055], [-.54,.87,2.055], BLK, 0, 2); b.part = 16; b.box(0, .77, 2.08, .96, .05, .03, SIL, 1); for (const s of [-1, 1]) { b.part = 11; b.box(s*.73, .87, 1.97, .24, .11, .2, LMP, 3); b.part = 13; b.box(s*.7, .95, -2.0, .36, .15, .14, RED); } rack(b, 1.67, -.75, .6, 1.5, 0); } },
  tacoma: { clad: '#23202b', cowl: 2, flare: 1, bed: 5, floor: .74,
    st: [[2.16,.8,.78,.54,.96,1.0],[2.0,.89,.86,.5,1.0,1.07],[1.0,.915,.89,.47,1.06,1.16],[.14,.915,.89,.47,1.07,1.16],[-.72,.915,.89,.47,1.07,1.16],[-.75,.915,.9,.47,1.07,1.13],[-2.12,.91,.89,.52,1.07,1.13],[-2.2,.88,.86,.56,1.05,1.12]],
    cab: { w: .86, wr: .71, belt: [[1.0,1.16],[.14,1.16],[-.72,1.16]], roof: [[.52,1.7],[.1,1.76],[-.6,1.74]], ins: [[.13,.06,.05,.1],[.06,.12,.05,.1]] },
    hood: [[2.08,.74,1.08],[1.5,.8,1.17],[1.04,.8,1.21]], front: [1.76,.22,.2,.58,2.2,BLK], rear: [1.76,.2,.16,.58,-2.26,SIL], scoop: [1.2, 1.5],
    trim(b) { bars(b, .88, 2.14, .74, .22, 2, BLK, DRK); for (const s of [-1, 1]) { lampBox(b, s, .62, .9, 2.19, .3, .2); b.part = 12; b.box(s*.84, .9, 2.02, .08, .18, .16, AMB); b.part = 13; b.box(s*.8, .9, -2.2, .12, .32, .06, RED); b.part = 43; b.box(s*.68, 1.4, -.98, .08, .76, .08, BLK); b.box(s*.68, 1.36, -1.3, .07, .07, .62, BLK); } b.part = 44; b.box(0, 1.78, -.98, 1.44, .08, .08, BLK); for (const x of [-.42,-.14,.14,.42]) { b.part = 45; b.box(x, 1.88, -.97, .19, .14, .1, AMB, 3); } } },
  f150: { clad: null, cowl: 2, bed: 5, floor: .78,
    st: [[2.3,.88,.86,.54,1.04,1.08],[2.14,.96,.94,.5,1.08,1.14],[1.04,.985,.96,.47,1.13,1.22],[.16,.985,.96,.47,1.14,1.23],[-.74,.985,.96,.47,1.14,1.23],[-.77,.985,.97,.47,1.14,1.2],[-2.24,.98,.96,.52,1.14,1.2],[-2.32,.95,.93,.56,1.12,1.18]],
    cab: { w: .93, wr: .77, belt: [[1.04,1.22],[.16,1.23],[-.74,1.23]], roof: [[.54,1.8],[.12,1.86],[-.64,1.84]], ins: [[.12,.05,.05,.1],[.05,.11,.05,.1]] },
    hood: [[2.22,.82,1.15],[1.6,.88,1.24],[1.08,.88,1.28]], front: [1.94,.24,.2,.58,2.35,SIL], rear: [1.9,.22,.16,.58,-2.38,SIL],
    trim(b) { bars(b, .9, 2.29, .96, .3, 3, BLK, SIL); for (const s of [-1, 1]) { b.part = 11; b.box(s*.73, .9, 2.27, .3, .3, .07, LMP, 3); b.part = 12; b.box(s*.73, .9, 2.3, .16, .12, .06, BLK); b.part = 13; b.box(s*.87, .96, -2.32, .12, .34, .06, RED); b.part = 15; b.box(s*1.02, .42, .15, .13, .06, 1.6, DRK, 0, 2); } b.part = 18; b.box(0, .92, -2.34, 1.1, .06, .03, SIL, 1); } },
  crownvic: { clad: null, cowl: 2,
    st: [[2.28,.8,.76,.34,.66,.7],[2.12,.89,.85,.3,.72,.78],[.95,.925,.88,.28,.8,.9],[-.1,.925,.88,.28,.82,.92],[-.92,.925,.88,.28,.82,.92],[-1.56,.92,.87,.29,.82,.91],[-2.2,.89,.85,.34,.78,.86],[-2.32,.84,.78,.4,.74,.8]],
    cab: { w: .84, wr: .64, belt: [[.95,.9],[-.1,.92],[-.92,.92],[-1.6,.91]], roof: [[.2,1.32],[-.14,1.37],[-.8,1.37],[-1.08,1.33]], ins: [[.12,.05,.04,.1],[.05,.06,.04,.1],[.5,.4,.3,.3]] },
    hood: [[2.18,.74,.8],[1.55,.8,.91],[1.0,.8,.97]], front: [1.7,.2,.2,.42,2.3,SIL], rear: [1.7,.22,.18,.46,-2.36,SIL],
    trim(b) { bars(b, .6, 2.27, .7, .13, 2); for (const s of [-1, 1]) { lampBox(b, s, .6, .6, 2.26, .36, .15); b.part = 12; b.box(s*.82, .6, 2.18, .08, .14, .16, AMB); b.part = 13; b.box(s*.58, .66, -2.32, .5, .16, .06, RED); b.part = 46; b.box(s*.3, .56, 2.46, .09, .44, .07, BLK); } b.part = 47; b.box(0, .5, 2.47, 1.0, .09, .07, BLK); b.box(0, .7, 2.47, .8, .07, .07, BLK); b.part = 48; b.cyl(.86, 1.02, .72, .08, .1, 'z', LMP, 3, 10); } }
};
function buildFrom(k, paint) {
  const d = DESIGNS[k], S = SPECS[k], c = hex(paint), b = new Builder(), out = {}, m = p => [-p[0], p[1], p[2]], id = p => p, mid = S.h*.42;
  const st = d.st.map(([z, wb, ws, yb, ys, yt], i) => { const bed = d.bed !== undefined && i >= d.bed && i < d.st.length - 1; return [[wb-.05, yb, z], [wb, yb+(ys-yb)*.4, z], [ws, ys, z], [ws-.1, yt, z], ...(bed ? [[ws-.12, d.floor, z], [0, d.floor, z]] : [[ws-.4, yt+.015, z], [0, yt+.03, z]])]; });
  b.ctr = [0, mid, 0];
  b.loft(st, (i, j) => { const bay = j > 2 && i >= 0 && i < d.cowl, bed = d.bed !== undefined && j > 2 && i >= d.bed && i < 90; if (j === 0 && d.clad) return { col: hex(d.clad), kind: 0, part: 2 }; return { col: bay ? DRK : bed ? BLK : c, kind: bay || bed ? 0 : 1, part: bay ? 3 : bed ? 7 : j > 2 || i < 0 || i > 90 ? 4 : i >= d.cowl ? 4 + (i - d.cowl) % 3 : 4 }; });
  for (const s of [-1, 1]) { for (const z of S.wz) b.arch(s, d.st[2][1]+.003, S.wr+.02, z, S.wr+.07, d.flare ? .1 : .05, d.flare ? .06 : .035, d.flare ? BLK : c); b.part = 14; b.box(s*(d.cab.w+.17), d.cab.belt[0][1]+.09, d.cab.belt[0][0]-.24, .2, .16, .12, k === 'crownvic' || k === 'sienna' ? c : BLK, 1); }
  // cabin
  const { w, wr, belt, roof, ins } = d.cab, n = belt.length, lo = i => [w - (i === n-1 ? .02 : 0), belt[i][1], belt[i][0]], hi = i => [wr - (i === n-1 ? .02 : 0), roof[i][1], roof[i][0]];
  b.ctr = [0, (belt[0][1]+roof[1][1])/2, (belt[0][0]+belt[n-1][0])/2]; b.part = 5;
  b.pane(m(lo(0)), lo(0), hi(0), m(hi(0)), [.06,.06,.04,.07], c, GLS, 30); b.pane(m(lo(n-1)), lo(n-1), hi(n-1), m(hi(n-1)), [.12,.12,.12,.12], c, GLS, 31);
  for (const f of [id, m]) for (let i = 0; i < n-1; i++) { b.part = 5 + i % 3; b.pane(f(lo(i)), f(lo(i+1)), f(hi(i+1)), f(hi(i)), ins[i], c, GLS, 32+i); }
  b.part = 40; for (let i = 0; i < n-1; i++) for (const s of [-1, 1]) { const p = hi(i), q = hi(i+1), e = (i ? .05 : .025), g = i === n-2 ? .025 : .05; b.quad([s*p[0],p[1],p[2]], [s*q[0],q[1],q[2]], [0,q[1]+g,q[2]], [0,p[1]+e,p[2]], c, 1, 3); }
  b.ctr = [0, mid, 0]; d.trim(b, c); const mr = Math.min(n-2, 1), ry = Math.max(roof[mr][1], roof[mr+1][1]) + .065;
  numbers(b, d.st[3][1]+.004, (d.st[3][3]+d.st[3][4])/2+.04, (S.wz[0]+S.wz[1])/2, (d.st[3][4]-d.st[3][3])*.78, ry, (roof[mr][0]+roof[mr+1][0])/2, .4);
  out.body = b.geo();
  const h = new Builder(), hs = d.hood; h.ctr = [0, hs[0][2]-.5, hs[1][0]]; h.part = 50;
  for (let i = 0; i < 2; i++) { const [z0,w0,y0] = hs[i], [z1,w1,y1] = hs[i+1]; for (const s of [-1, 1]) { h.quad([0,y0+.02,z0], [s*w0,y0,z0], [s*w1,y1,z1], [0,y1+.02,z1], c, 1, 3); h.quad([s*(w0+.03),y0-.1,z0], [s*(w1+.03),y1-.1,z1], [s*w1,y1,z1], [s*w0,y0,z0], c, 1, 2, null, 1); } }
  { const [z0,w0,y0] = hs[0]; h.quad([-w0,y0-.12,z0+.05], [w0,y0-.12,z0+.05], [w0,y0,z0], [-w0,y0,z0], c, 1, 3, null, 1); }
  if (d.scoop) { h.part = 51; h.box(0, d.scoop[0], d.scoop[1], .5, .08, .44, c, 1); h.part = 52; h.box(0, d.scoop[0], d.scoop[1]+.225, .42, .045, .03, BLK); }
  out.hood = h.geo(); out.hoodPivot = [0, hs[2][2]-.02, hs[2][0]]; out.engine = engine(hs[1][2]-.03, hs[1][0]-.02);
  for (const [nm, e] of [['front', 1], ['rear', -1]]) { const [bw, bh, bd, by, bz, col] = d[nm], q = col === 'paint' ? c : col, p = new Builder(); p.part = e > 0 ? 60 : 63; p.box(0, by, bz, bw, bh, bd, q, 1, 3); p.part = 61; for (const s of [-1, 1]) p.box(s*(bw/2-.02), by, bz-e*.16, .16, bh*.96, .34, q, 1); p.part = 62; p.box(0, by-.01, bz+e*(bd/2+.01), bw*(e > 0 ? .5 : .26), bh*.5, .03, e > 0 ? BLK : WHT); out[nm] = p.geo(); }
  return out;
}
const buildCar = (k, paint) => k === 'fj' ? buildFJ(paint) : k === 'focus' ? buildFocus(paint) : buildFrom(k, paint);

function buildFJ(paint) {
  const c = hex(paint), b = new Builder(), out = {};
  const S = (z, wb, ws, yb, ys, yt) => [[wb-.05, yb, z], [wb, yb+.16, z], [ws, ys, z], [ws-.12, yt, z], [0, yt+.03, z]];
  b.ctr = [0, .85, 0];
  b.loft([S(2.02,.86,.86,.58,.96,1.06), S(1.86,.93,.92,.52,1.02,1.12), S(.86,.95,.94,.48,1.08,1.18), S(-.3,.95,.94,.48,1.1,1.18), S(-1.1,.95,.94,.48,1.1,1.18), S(-1.95,.94,.93,.55,1.1,1.18), S(-2.04,.9,.9,.6,1.08,1.16)],
    (i, j) => ({ col: j === 0 ? BLK : j === 3 && i < 2 && i >= 0 ? DRK : c, kind: j === 0 ? 0 : 1, part: j === 0 ? 2 : j === 3 && i < 2 && i >= 0 ? 3 : 4 + (i === 2 ? 1 : i === 3 ? 2 : 0) }));
  // face: silver surround, black grille band, round lamps
  b.part = 8; b.box(0, .9, 2.04, 1.66, .34, .07, SIL, 1, 2);
  b.part = 9; b.box(0, .9, 2.065, 1.56, .25, .07, BLK, 0, 2);
  for (const s of [-1, 1]) {
    b.part = 10; b.cyl(s*.6, .9, 2.1, .135, .1, 'z', SIL, 1, 14);
    b.part = 11; b.cyl(s*.6, .9, 2.125, .105, .1, 'z', LMP, 3, 14);
    b.part = 12; b.box(s*.88, .93, 1.96, .1, .2, .16, AMB, 0);
    b.part = 13; b.box(s*.84, .93, -2.04, .14, .36, .06, RED, 0);
    b.part = 14; b.box(s*1.05, 1.3, .62, .2, .2, .13, BLK, 0);
    for (const z of SPECS.fj.wz) b.arch(s, .955, .5, z, .54, .1, .06, BLK);
    b.part = 15; b.box(s*.97, .44, 0, .12, .09, 1.45, DRK, 0, 2);
  }
  for (let i = -3; i <= 3; i++) { b.part = 16 + (i & 1); b.box(i*.12, .9, 2.105, .075, .16, .03, SIL, 0); }
  // cabin: upright screen, thick rear pillars
  b.part = 5; b.ctr = [0, 1.4, -.6];
  const lo = z => [.89, 1.18, z], hi = z => [.77, 1.8, z], m = p => [-p[0], p[1], p[2]];
  b.pane(m(lo(.82)), lo(.82), hi(.52), m(hi(.52)), [.07,.07,.06,.08], c, GLS, 30);
  b.pane(m([.89,1.18,-2]), [.89,1.18,-2], [.77,1.8,-1.92], m([.77,1.8,-1.92]), [.14,.14,.12,.12], c, GLS, 31);
  for (const f of [p => p, m]) {
    b.part = 6; b.pane(f(lo(.82)), f(lo(-.42)), f(hi(-.42)), f(hi(.52)), [.13,.07,.05,.1], c, GLS, 32);
    b.part = 7; b.pane(f(lo(-.42)), f(lo(-1.12)), f(hi(-1.06)), f(hi(-.42)), [.07,.12,.05,.1], c, GLS, 33);
    b.part = 5; b.pane(f(lo(-1.12)), f(lo(-2)), f(hi(-1.92)), f(hi(-1.06)), [.42,.2,.3,.22], c, GLS, 34);
  }
  // white lid and rack
  b.part = 40; b.ctr = [0, 1.6, -.7];
  const R = [[.56,.8],[.4,.86],[-1.8,.86],[-1.98,.8]];
  for (let i = 0; i < 3; i++) {
    const [z0,w0] = R[i], [z1,w1] = R[i+1];
    b.quad([-w0+.08,1.92,z0-.04], [w0-.08,1.92,z0-.04], [w1-.08,1.92,z1+.04], [-w1+.08,1.92,z1+.04], WHT, 1, i === 1 ? 6 : 2);
    for (const s of [-1, 1]) { b.quad([s*w0,1.79,z0], [s*w1,1.79,z1], [s*(w1-.08),1.92,z1+.04], [s*(w0-.08),1.92,z0-.04], WHT, 1, i === 1 ? 5 : 1, null, 1); }
  }
  b.quad([-.8,1.79,.56], [.8,1.79,.56], [.72,1.92,.52], [-.72,1.92,.52], WHT, 1, 3, null, 1);
  b.quad([-.8,1.79,-1.98], [.8,1.79,-1.98], [.72,1.92,-1.94], [-.72,1.92,-1.94], WHT, 1, 3, null, 1);
  b.part = 41; for (const s of [-1, 1]) b.box(s*.66, 2.02, -.8, .06, .07, 1.7, BLK);
  b.part = 42; for (const z of [-1.5,-1.03,-.56,-.1]) b.box(0, 2.0, z, 1.32, .05, .07, BLK);
  numbers(b, .955, .82, -.12, .52, 1.935, -.7);
  out.body = b.geo();
  const h = new Builder(); h.ctr = [0, .6, 1.4]; h.part = 50;
  h.quad([-.76,1.125,1.98], [.76,1.125,1.98], [.8,1.215,.9], [-.8,1.215,.9], c, 1, 5);
  h.quad([-.76,1.06,2.0], [.76,1.06,2.0], [.76,1.125,1.98], [-.76,1.125,1.98], c, 1, 3, null, 1);
  for (const s of [-1, 1]) h.quad([s*.78,1.08,1.98], [s*.83,1.17,.9], [s*.8,1.215,.9], [s*.76,1.125,1.98], c, 1, 3, null, 1);
  h.part = 51; h.box(0, 1.2, 1.42, .5, .07, .46, c, 1); h.part = 52; h.box(0, 1.2, 1.655, .42, .04, .03, BLK);
  out.hood = h.geo(); out.hoodPivot = [0, 1.17, .9]; out.engine = engine(1.16, 1.42);
  const f = new Builder(); f.part = 60; f.box(0, .58, 2.12, 1.86, .24, .2, SIL, 1, 3); f.part = 61; f.box(0, .56, 2.2, 1.0, .13, .08, BLK, 0, 2);
  f.part = 62; for (const s of [-1, 1]) f.box(s*.86, .6, 2.05, .26, .3, .3, BLK); out.front = f.geo();
  const r = new Builder(); r.part = 63; r.box(0, .6, -2.12, 1.86, .22, .18, SIL, 1, 3); r.part = 64; for (const s of [-1, 1]) r.box(s*.86, .62, -2.06, .26, .28, .26, BLK); out.rear = r.geo();
  const sp = new Builder(); sp.part = 65; sp.cyl(-.12, 1.12, -2.2, .43, .22, 'z', BLK, 0, 18); sp.part = 66; sp.cyl(-.12, 1.12, -2.3, .26, .07, 'z', WHT, 1, 14); sp.part = 67; sp.cyl(-.12, 1.12, -2.34, .09, .05, 'z', DRK, 0, 8); out.spare = sp.geo();
  return out;
}

function buildFocus(paint) {
  const c = hex(paint), b = new Builder(), out = {};
  const S = (z, wb, ws, yb, ym, ys, yt) => [[wb-.05, yb, z], [wb, ym, z], [ws, ys, z], [ws-.12, yt, z], [0, yt+.04, z]];
  b.ctr = [0, .65, 0];
  b.loft([S(2,.62,.58,.34,.5,.62,.66), S(1.84,.78,.72,.28,.5,.7,.77), S(1.3,.85,.8,.26,.52,.8,.9), S(.82,.86,.82,.25,.52,.86,.98), S(-.28,.86,.83,.25,.52,.9,.99), S(-1.0,.86,.83,.25,.52,.92,1.0), S(-1.72,.84,.8,.28,.54,.95,1.02), S(-1.98,.76,.72,.36,.56,.92,.98)],
    (i, j) => { const bay = j === 3 && i < 3 && i >= 0; return { col: bay ? DRK : c, kind: bay ? 0 : 1, part: bay ? 3 : 4 + (i === 3 ? 1 : i === 4 ? 2 : 0) }; });
  // face: oval grille, swept wedge lamps
  b.ctr = [0, .5, 0];
  b.part = 9; const E = (a, k) => [Math.cos(a)*.36*k, .555 + Math.sin(a)*.085*k, 2.02 + (k < 1.1 ? .02 : 0)];
  for (let i = 0; i < 18; i++) { const a = i/18*TAU, a2 = (i+1)/18*TAU; b.part = 8; b.tri([0,.555,2.015], E(a,1.18), E(a2,1.18), SIL, 1); b.part = 9; b.tri([0,.555,2.04], E(a,1), E(a2,1), BLK, 0); }
  for (const s of [-1, 1]) {
    b.part = 11; b.quad([s*.44,.6,2.02], [s*.66,.6,1.975], [s*.77,.76,1.8], [s*.5,.7,1.985], LMP, 3, 2);
    b.part = 12; b.quad([s*.66,.6,1.975], [s*.78,.62,1.85], [s*.8,.76,1.72], [s*.77,.76,1.8], AMB, 0, 1);
    b.part = 14; b.box(s*.95, .98, .62, .18, .13, .11, c, 1);
    for (const z of SPECS.focus.wz) b.arch(s, .862, .37, z, .42, .05, .035, c);
    b.part = 15; b.box(s*.86, .28, 0, .06, .09, 1.6, BLK, 0, 2);
    b.part = 17; b.box(s*.875, .56, -.05, .03, .06, 1.62, BLK, 0, 3);
  }
  // cabin: fast screen, arched roof, tall lamps up the rear pillars
  b.part = 5; b.ctr = [0, 1.1, -.4];
  const m = p => [-p[0], p[1], p[2]], w = [.79, .99], t = [.6, 1.4];
  const L = [[w[0],.98,.98], [w[0],.99,-.28], [w[0],1.0,-1.02], [w[0]-.03,1.02,-1.86]], H = [[t[0],1.36,.16], [t[0],1.41,-.34], [t[0],1.4,-.98], [t[0]-.02,1.32,-1.52]];
  b.pane(m(L[0]), L[0], H[0], m(H[0]), [.05,.05,.03,.06], c, GLS, 30);
  b.pane(m(L[3]), L[3], H[3], m(H[3]), [.18,.18,.22,.12], c, GLS, 31);
  for (const f of [p => p, m]) {
    b.part = 6; b.pane(f(L[0]), f(L[1]), f(H[1]), f(H[0]), [.1,.05,.04,.1], c, GLS, 32);
    b.part = 7; b.pane(f(L[1]), f(L[2]), f(H[2]), f(H[1]), [.05,.06,.04,.1], c, GLS, 33);
    b.part = 5; b.pane(f(L[2]), f(L[3]), f(H[3]), f(H[2]), [.08,.42,.1,.16], c, GLS, 34);
    b.part = 13; const g = p => f([p[0]+.012, p[1], p[2]-.03]);
    b.quad(g([.76,.86,-1.94]), g([.8,.86,-1.72]), g([.62,1.3,-1.42]), g([.6,1.3,-1.54]), RED, 0, 2);
    b.quad(g([.76,.86,-1.94]), f([.54,.88,-1.99]), f([.5,1.27,-1.61]), g([.6,1.3,-1.54]), RED, 0, 2);
  }
  b.part = 40; const rf = [[.16,1.36,.03],[-.34,1.41,.05],[-.98,1.4,.05],[-1.52,1.32,.03]];
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const [z0,y0,k0] = rf[i], [z1,y1,k1] = rf[i+1]; b.quad([s*t[0],y0,z0], [s*t[0],y1,z1], [0,y1+k1,z1], [0,y0+k0,z0], c, 1, 3); }
  b.part = 41; b.box(0, 1.4, -1.6, 1.02, .05, .24, c, 1, 2);
  numbers(b, .868, .7, -.1, .44, 1.475, -.62, .42);
  out.body = b.geo();
  const h = new Builder(); h.ctr = [0, .4, 1.3]; h.part = 50;
  const hs = [[1.9,.6,.79],[1.3,.7,.965],[.92,.74,1.03]];
  for (let i = 0; i < 2; i++) { const [z0,w0,y0] = hs[i], [z1,w1,y1] = hs[i+1]; for (const s of [-1, 1]) { h.quad([0,y0+.02,z0], [s*w0,y0,z0], [s*w1,y1,z1], [0,y1+.02,z1], c, 1, 3); h.quad([s*(w0+.03),y0-.08,z0], [s*(w1+.03),y1-.08,z1], [s*w1,y1,z1], [s*w0,y0,z0], c, 1, 2, null, 1); } }
  h.quad([-.6,.7,1.96], [.6,.7,1.96], [.6,.79,1.9], [-.6,.79,1.9], c, 1, 3, null, 1);
  out.hood = h.geo(); out.hoodPivot = [0, 1.0, .92]; out.engine = engine(.92, 1.36);
  const f = new Builder(); f.part = 60; f.box(0, .39, 2.0, 1.36, .19, .2, c, 1, 3); f.part = 61; for (const s of [-1, 1]) f.box(s*.7, .39, 1.86, .26, .19, .34, c, 1); f.part = 62; f.box(0, .36, 2.1, .7, .09, .03, BLK, 0, 2); out.front = f.geo();
  const r = new Builder(); r.part = 63; r.box(0, .46, -2.0, 1.5, .24, .18, c, 1, 3); r.part = 64; r.box(0, .5, -2.095, .5, .12, .02, WHT); out.rear = r.geo();
  return out;
}

// engine, seen once the hood has gone
function engine(y, z) { const b = new Builder(); b.part = 90; b.box(0, y, z, .62, .22, .7, SIL, 1); b.part = 91; for (const s of [-1, 1]) b.box(s*.17, y+.14, z, .2, .1, .62, RED, 1); b.part = 92; b.cyl(0, y+.17, z+.05, .12, .3, 'z', DRK, 0, 9); b.part = 93; b.box(.5, y+.02, z-.2, .22, .2, .28, BLK); b.part = 94; b.box(-.5, y, z+.2, .2, .16, .24, hex('#2c82e8')); return b.geo(); }

// door and roof numbers use the car's own little texture sheet
function numbers(b, x, y, z, r, roofY, roofZ, rr = .5) {
  const keep = b.ctr; b.part = 70; b.ctr = [0, y - .4, z];
  const u = [.25, .25, 1, 1];
  b.quad([x+.012,y-r/2,z+r*.62], [x+.012,y-r/2,z-r*.62], [x+.008,y+r/2,z-r*.62], [x+.008,y+r/2,z+r*.62], [1,1,1], 1, 3, u);
  b.quad([-x-.012,y-r/2,z-r*.62], [-x-.012,y-r/2,z+r*.62], [-x-.008,y+r/2,z+r*.62], [-x-.008,y+r/2,z-r*.62], [1,1,1], 1, 3, u);
  b.part = 71; b.quad([rr,roofY,roofZ-rr], [-rr,roofY,roofZ-rr], [-rr,roofY,roofZ+rr], [rr,roofY,roofZ+rr], [1,1,1], 1, 3, u);
  b.ctr = keep;
}

function buildWheel(k) {
  const s = SPECS[k], b = new Builder(), r = s.wr, w = s.ww; b.ctr = [0,0,0];
  b.part = 80; b.cyl(0, 0, 0, r, w, 'x', BLK, 0, 18);
  if (s.lug) for (let i = 0; i < 12; i++) { const a = i/12*TAU; b.part = 81; b.box(0, Math.sin(a)*r, Math.cos(a)*r, w*1.02, .07, .07, BLK); }
  for (const e of [-1, 1]) {
    b.part = 82; b.cyl(e*w*.5, 0, 0, r*.64, .04, 'x', SIL, 1, 16);
    b.part = 83; for (let i = 0; i < 5; i++) { const a = i/5*TAU; b.cyl(e*(w*.5+.015), Math.sin(a)*r*.38, Math.cos(a)*r*.38, r*.13, .03, 'x', BLK, 0, 7); }
    b.part = 84; b.cyl(e*(w*.5+.02), 0, 0, r*.14, .04, 'x', s.lug ? BLK : SIL, 0, 8);
  }
  return b.geo();
}
