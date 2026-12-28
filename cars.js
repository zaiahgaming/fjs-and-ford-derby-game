// Car models: geometry is built from flat panels so every crease and shut line can be inked,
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

const SPECS = {
  fj: { name: 'FJ', full: 'Toyota FJ', hl: 2.12, hw: .98, h: 1.95, mass: 2, acc: 13.5, vmax: 17.5, turn: 2.15, grip: 4.6, armor: 1.04,
    wr: .47, ww: .3, wx: .9, wz: [1.32, -1.28], stats: { Weight: 95, Speed: 60, Turning: 55 }, blurb: 'Heavy, tall and hard to shove. Takes a while to wind up.' },
  focus: { name: 'Focus', full: 'Ford Focus', hl: 2.04, hw: .87, h: 1.45, mass: 1.35, acc: 17, vmax: 22, turn: 2.75, grip: 4.1, armor: 1.0,
    wr: .36, ww: .24, wx: .8, wz: [1.26, -1.24], stats: { Weight: 55, Speed: 95, Turning: 90 }, blurb: 'Quick and nimble. Hit first, then get out of the way.' }
};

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
  if (k === 'fj') for (let i = 0; i < 12; i++) { const a = i/12*TAU; b.part = 81; b.box(0, Math.sin(a)*r, Math.cos(a)*r, w*1.02, .07, .07, BLK); }
  for (const e of [-1, 1]) {
    b.part = 82; b.cyl(e*w*.5, 0, 0, r*.64, .04, 'x', SIL, 1, 16);
    b.part = 83; for (let i = 0; i < 5; i++) { const a = i/5*TAU; b.cyl(e*(w*.5+.015), Math.sin(a)*r*.38, Math.cos(a)*r*.38, r*.13, .03, 'x', BLK, 0, 7); }
    b.part = 84; b.cyl(e*(w*.5+.02), 0, 0, r*.14, .04, 'x', k === 'fj' ? BLK : SIL, 0, 8);
  }
  return b.geo();
}
