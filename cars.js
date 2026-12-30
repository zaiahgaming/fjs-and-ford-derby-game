// Car models. Geometry is built from flat panels so every crease and shut line can be inked,
// and every vertex can be pushed around when the car gets hit.
const TAU = Math.PI * 2;
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

const lerp2 = (a, b, t) => a + (b-a)*t, steps = (a, b, n) => Array.from({ length: n+1 }, (_, i) => a + (b-a)*i/n);
// a smooth curve through [x, y] points, flat beyond the ends
function curve(pts) { if (typeof pts === 'number') return () => pts; const p = [...pts].sort((a, b) => a[0]-b[0]), n = p.length, m = p.map((q, i) => { if (!i || i === n-1) return 0; const a = (q[1]-p[i-1][1])/(q[0]-p[i-1][0]), b = (p[i+1][1]-q[1])/(p[i+1][0]-q[0]); return a*b <= 0 ? 0 : 2*a*b/(a+b); }); if (n > 1) { m[0] = (p[1][1]-p[0][1])/(p[1][0]-p[0][0]); m[n-1] = (p[n-1][1]-p[n-2][1])/(p[n-1][0]-p[n-2][0]); }
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n-1][0]) return p[n-1][1]; let i = 0; while (x > p[i+1][0]) i++; const h = p[i+1][0]-p[i][0], t = (x-p[i][0])/h, u = t*t, v = u*t; return (2*v-3*u+1)*p[i][1] + (v-2*u+t)*h*m[i] + (3*u-2*v)*p[i+1][1] + (v-u)*h*m[i+1]; }; }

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
  // smooth surface from any function P(u, v). us and vs list where the grid lines fall, so shut lines
  // and window edges land exactly where they should. cell(i, j) can recolour a square or leave it out.
  sheet(us, vs, P, { col, kind = 0, part = this.part, cell = null, uv = null, out = 0 } = {}) {
    const E = 1e-3, V = [], N = []; let side = 0;
    for (const u of us) for (const v of vs) {
      const p = P(u, v), a = P(u+E, v), b = P(u-E, v), c = P(u, v+E), d = P(u, v-E), x = a[0]-b[0], y = a[1]-b[1], z = a[2]-b[2], X = c[0]-d[0], Y = c[1]-d[1], Z = c[2]-d[2];
      const n = [y*Z-z*Y, z*X-x*Z, x*Y-y*X], l = Math.hypot(...n); V.push(p); if (l < 1e-12) { N.push(null); continue; } n[0] /= l; n[1] /= l; n[2] /= l; N.push(n); side += n[0]*(p[0]-this.ctr[0]) + n[1]*(p[1]-this.ctr[1]) + n[2]*(p[2]-this.ctr[2]);
    }
    const s = out || (side < 0 ? -1 : 1), m = vs.length;
    N.forEach((n, i) => { if (!n) { const q = V[i].map((x, k) => x-this.ctr[k]), l = Math.hypot(...q)||1; N[i] = q.map(x => x/l*s); } });
    for (let i = 0; i < us.length-1; i++) for (let j = 0; j < m-1; j++) {
      let c = col, k = kind, pt = part; if (cell) { const o = cell(i, j); if (!o) continue; if (o.col) c = o.col; if (o.kind !== undefined) k = o.kind; if (o.part !== undefined) pt = o.part; }
      const A = i*m+j, B = A+m, C = B+1, D = A+1, g = this.ctr;
      for (const t of [[A,B,C],[A,C,D]]) {
        const [p, q, r] = t.map(x => V[x]), e = [q[0]-p[0],q[1]-p[1],q[2]-p[2]], f = [r[0]-p[0],r[1]-p[1],r[2]-p[2]], w = [e[1]*f[2]-e[2]*f[1], e[2]*f[0]-e[0]*f[2], e[0]*f[1]-e[1]*f[0]]; if (Math.hypot(...w) < 1e-9) continue;
        const n = N[t[0]], o = w[0]*n[0]+w[1]*n[1]+w[2]*n[2] >= 0 ? t : [t[0], t[2], t[1]], flip = s;
        const o2 = flip < 0 ? [o[0], o[2], o[1]] : o;
        for (const x of o2) { this.pos.push(...V[x]); const nn = N[x]; this.nor.push(nn[0]*s, nn[1]*s, nn[2]*s); this.col.push(...c); this.kp.push(k, pt); if (uv) this.uv.push(lerp2(uv[0], uv[2], (x/m|0)/(us.length-1)), lerp2(uv[1], uv[3], (x%m)/(m-1))); else this.uv.push(.004, .004); }
      }
    }
  }
  // a raised piece that follows a surface S(a, b): lamps, grilles, trim, handles, decals
  patch(S, q, lift, col, kind = 0, { nu = 3, nv = 2, uv = null, wall = col } = {}) {
    const E = 2e-3, off = (a, b, h) => { const p = S(a, b), x = S(a+E, b), X = S(a-E, b), y = S(a, b+E), Y = S(a, b-E), u = [x[0]-X[0],x[1]-X[1],x[2]-X[2]], v = [y[0]-Y[0],y[1]-Y[1],y[2]-Y[2]]; let n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; const l = Math.hypot(...n)||1, s = n[0]*(p[0]-this.ctr[0])+n[1]*(p[1]-this.ctr[1])+n[2]*(p[2]-this.ctr[2]) < 0 ? -1 : 1; return [p[0]+n[0]/l*s*h, p[1]+n[1]/l*s*h, p[2]+n[2]/l*s*h]; };
    const at = (u, v, h) => off((q[0][0]*(1-u)+q[1][0]*u)*(1-v)+(q[3][0]*(1-u)+q[2][0]*u)*v, (q[0][1]*(1-u)+q[1][1]*u)*(1-v)+(q[3][1]*(1-u)+q[2][1]*u)*v, h), U = steps(0, 1, nu), T = steps(0, 1, nv);
    this.sheet(U, T, (u, v) => at(u, v, lift), { col, kind, uv }); if (lift < .012) return;
    const keep = this.ctr, m = at(.5, .5, lift*.4); this.ctr = m; for (const e of [0, 1]) { this.sheet(U, [0, 1], (u, h) => at(u, e, h*lift), { col: wall, kind: kind === 3 ? 0 : kind }); this.sheet(T, [0, 1], (v, h) => at(e, v, h*lift), { col: wall, kind: kind === 3 ? 0 : kind }); } this.ctr = keep;
  }
  // a round one, slightly domed
  disc(S, a, b, r, lift, col, kind = 0, dome = .3, n = 14) {
    const E = 2e-3, d = (p, q) => Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2])/(2*E), ka = d(S(a+E,b), S(a-E,b))||1, kb = d(S(a,b+E), S(a,b-E))||1, p = S(a,b), x = S(a+E,b), y = S(a,b+E), u = x.map((v,i) => v-p[i]), v = y.map((q,i) => q-p[i]); let N = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; const l = Math.hypot(...N)||1, s = N[0]*(p[0]-this.ctr[0])+N[1]*(p[1]-this.ctr[1])+N[2]*(p[2]-this.ctr[2]) < 0 ? -1 : 1; N = N.map(q => q/l*s);
    const P = (t, k) => { const g = t*TAU, m = k > 1 ? 1 : k, z = S(a+Math.cos(g)*r*m/ka, b+Math.sin(g)*r*m/kb), h = k > 1 ? lift*(2-k) : lift*(1+dome*(1-m*m)); return z.map((q, i) => q+N[i]*h); };
    this.sheet(steps(0, 1, n), [.001, .6, 1], P, { col, kind }); this.sheet(steps(0, 1, n), [1, 2], (t, k) => P(t, Math.max(1.0001, k)), { col, kind: kind === 3 ? 0 : kind });
  }
  tube(p, q, r, col, kind = 0, n = 6) {
    const d = q.map((v, i) => v-p[i]), l = Math.hypot(...d)||1, w = d.map(v => v/l), a = Math.abs(w[1]) > .9 ? [1,0,0] : [0,1,0]; let u = [a[1]*w[2]-a[2]*w[1], a[2]*w[0]-a[0]*w[2], a[0]*w[1]-a[1]*w[0]]; const m = Math.hypot(...u); u = u.map(v => v/m); const v = [w[1]*u[2]-w[2]*u[1], w[2]*u[0]-w[0]*u[2], w[0]*u[1]-w[1]*u[0]];
    this.smooth((g, t) => { const c = Math.cos(g*TAU)*r, s = Math.sin(g*TAU)*r; return [0,1,2].map(i => p[i]+d[i]*t+u[i]*c+v[i]*s); }, g => { const c = Math.cos(g*TAU), s = Math.sin(g*TAU); return [0,1,2].map(i => u[i]*c+v[i]*s); }, n, 1, col, kind);
  }
  pipe(pts, r, col, kind = 0, n = 6) { for (let i = 0; i < pts.length-1; i++) this.tube(pts[i], pts[i+1], r, col, kind, n); }
  // profile [radius, height] turned around the x or y axis
  lathe(prof, col, kind = 0, n = 16, axis = 'y', o = [0,0,0], cell = null) {
    const K = prof.length-1, at = v => { const x = Math.max(0, Math.min(K-1e-6, v)), i = Math.floor(x), f = x-i; return [prof[i][0]+(prof[i+1][0]-prof[i][0])*f, prof[i][1]+(prof[i+1][1]-prof[i][1])*f]; }, keep = this.ctr; const ys = prof.map(p => p[1]); this.ctr = axis === 'y' ? [o[0], o[1]+(Math.min(...ys)+Math.max(...ys))/2, o[2]] : [o[0]+(Math.min(...ys)+Math.max(...ys))/2, o[1], o[2]];
    this.sheet(steps(0, 1, n), steps(0, K, K), (u, v) => { const [r, h] = at(v), c = Math.cos(u*TAU)*r, s = Math.sin(u*TAU)*r; return axis === 'y' ? [o[0]+c, o[1]+h, o[2]+s] : [o[0]+h, o[1]+s, o[2]+c]; }, { col, kind, cell }); this.ctr = keep;
  }
  next() { return this.part = this.n = (this.n || 0) + 1; }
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
  supra: { name: 'Supra', full: 'Toyota Supra', team: 'toyota', hl: 2.16, hw: .92, h: 1.24, mass: 1.45, acc: 17.4, vmax: 23, turn: 2.6, grip: 3.9, armor: .98,
    wr: .37, ww: .28, wx: .82, wz: [1.3, -1.3], stats: [48, 100, 84, 25], blurb: 'All engine and wing. The fastest thing on the island, if you can keep it straight.' },
  prius: { name: 'Prius', full: 'Toyota Prius', team: 'toyota', hl: 2.08, hw: .87, h: 1.48, mass: 1.45, acc: 16.2, vmax: 20.6, turn: 2.7, grip: 4.5, armor: 1.04,
    wr: .36, ww: .23, wx: .8, wz: [1.3, -1.28], stats: [48, 82, 88, 38], blurb: 'Quiet, light and grippy. Nobody ever hears it coming.' },
  tundra: { name: 'Tundra', full: 'Toyota Tundra', team: 'toyota', hl: 2.44, hw: 1.02, h: 1.92, mass: 2.25, acc: 14, vmax: 18.8, turn: 1.9, grip: 4.2, armor: 1.03,
    wr: .48, ww: .32, wx: .93, wz: [1.54, -1.46], lug: 1, stats: [92, 70, 38, 86], blurb: 'The biggest Toyota here. Made for towing, and for shoving F-150s.' },
  fj40: { name: 'FJ40', full: 'Toyota Land Cruiser 40', team: 'toyota', hl: 1.9, hw: .92, h: 1.94, mass: 1.75, acc: 13.9, vmax: 17.5, turn: 2.45, grip: 4.7, armor: 1.07,
    wr: .47, ww: .28, wx: .84, wz: [1.16, -1.14], lug: 1, stats: [66, 56, 74, 98], blurb: "The FJ's grandparent. Tiny, tough and still climbing mountains." },
  ae86: { name: 'Corolla 86', full: 'Toyota Corolla AE86', team: 'toyota', hl: 2.02, hw: .84, h: 1.34, mass: 1.3, acc: 17, vmax: 21.6, turn: 2.85, grip: 3.5, armor: .99,
    wr: .35, ww: .24, wx: .77, wz: [1.24, -1.2], stats: [38, 92, 98, 28], blurb: 'Feather light and always sideways. The king of the mountain road.' },
  mr2: { name: 'MR2', full: 'Toyota MR2', team: 'toyota', hl: 2.0, hw: .86, h: 1.22, mass: 1.35, acc: 17.6, vmax: 22.4, turn: 2.8, grip: 4.2, armor: .97,
    wr: .36, ww: .26, wx: .78, wz: [1.24, -1.18], stats: [40, 97, 95, 24], blurb: 'Two seats with the engine in the middle. Turns on a coin.' },
  focus: { name: 'Focus', full: 'Ford Focus', team: 'ford', hl: 2.04, hw: .87, h: 1.45, mass: 1.35, acc: 17, vmax: 22, turn: 2.75, grip: 4.1, armor: 1,
    wr: .36, ww: .24, wx: .8, wz: [1.26, -1.24], stats: [42, 95, 92, 35], blurb: 'Quick and nimble. Hit first, then get out of the way.' },
  f150: { name: 'F-150', full: 'Ford F-150', team: 'ford', hl: 2.42, hw: 1.01, h: 1.9, mass: 2.2, acc: 13.9, vmax: 18.6, turn: 1.9, grip: 4.3, armor: 1.02,
    wr: .47, ww: .31, wx: .93, wz: [1.54, -1.44], lug: 1, stats: [90, 68, 38, 80], blurb: 'Full-size truck, full-size hits. Give it room to turn.' },
  crownvic: { name: 'Crown Vic', full: 'Ford Crown Victoria', team: 'ford', hl: 2.38, hw: .95, h: 1.42, mass: 1.8, acc: 15.6, vmax: 21, turn: 2.15, grip: 3.9, armor: 1.05,
    wr: .37, ww: .25, wx: .87, wz: [1.46, -1.36], stats: [70, 88, 52, 35], blurb: 'The derby classic. Long steel at both ends and a big engine.' },
  mustang: { name: 'Mustang', full: 'Ford Mustang', team: 'ford', hl: 2.2, hw: .94, h: 1.32, mass: 1.6, acc: 17, vmax: 22.4, turn: 2.35, grip: 3.7, armor: 1.02,
    wr: .38, ww: .28, wx: .85, wz: [1.36, -1.24], stats: [57, 97, 68, 30], blurb: 'A loud old fastback that loves to go sideways.' },
  bronco: { name: 'Bronco', full: 'Ford Bronco', team: 'ford', hl: 2.08, hw: .99, h: 1.92, mass: 1.95, acc: 14, vmax: 17.9, turn: 2.2, grip: 4.5, armor: 1.03,
    wr: .48, ww: .32, wx: .9, wz: [1.28, -1.24], lug: 1, stats: [78, 62, 60, 94], blurb: 'Short, square and stubborn. The FJ finally has a rival.' },
  explorer: { name: 'Explorer', full: 'Ford Explorer', team: 'ford', hl: 2.2, hw: .95, h: 1.74, mass: 1.85, acc: 14.5, vmax: 19, turn: 2.2, grip: 4.4, armor: 1.04,
    wr: .42, ww: .28, wx: .86, wz: [1.38, -1.32], lug: 1, stats: [70, 72, 58, 72], blurb: 'A nineties family wagon with nothing left to lose.' },
  transit: { name: 'Transit', full: 'Ford Transit', team: 'ford', hl: 2.5, hw: 1.0, h: 2.36, mass: 2.35, acc: 13, vmax: 17.6, turn: 1.9, grip: 4.6, armor: 1.08,
    wr: .42, ww: .27, wx: .9, wz: [1.55, -1.5], stats: [96, 56, 36, 42], blurb: 'A delivery van. Today it delivers dents.' },
  modelt: { name: 'Model T', full: 'Ford Model T', team: 'ford', hl: 1.86, hw: .84, h: 2.06, mass: 1.35, acc: 14.4, vmax: 17.4, turn: 2.8, grip: 4.4, armor: 1.12,
    wr: .5, ww: .16, wx: .8, wz: [1.22, -1.16], stats: [42, 50, 94, 70], blurb: 'Over a hundred years old. Slow, tall and much harder to break than it looks.' },
  gt40: { name: 'GT40', full: 'Ford GT40', team: 'ford', hl: 2.08, hw: .93, h: 1.08, mass: 1.45, acc: 17.8, vmax: 23.4, turn: 2.5, grip: 4.1, armor: .96,
    wr: .38, ww: .31, wx: .83, wz: [1.26, -1.24], stats: [48, 100, 80, 20], blurb: 'Knee high and very fast. The one car that can outrun a Supra.' },
  maverick: { name: 'Maverick', full: 'Ford Maverick', team: 'ford', hl: 2.2, hw: .91, h: 1.7, mass: 1.65, acc: 15.8, vmax: 20, turn: 2.4, grip: 4.3, armor: 1.02,
    wr: .42, ww: .27, wx: .84, wz: [1.38, -1.32], lug: 1, stats: [58, 80, 70, 74], blurb: 'The little truck that does a bit of everything.' },
  hotrod: { name: "'32 Hot Rod", full: "Ford '32 Hot Rod", team: 'ford', hl: 1.94, hw: .88, h: 1.52, mass: 1.5, acc: 18.2, vmax: 21.8, turn: 2.3, grip: 3.6, armor: 1.03,
    wr: .42, ww: .32, wx: .8, wz: [1.3, -1.16], stats: [50, 94, 66, 32], blurb: 'A big engine with a little car around it. Nothing leaves the line faster.' }
};
const KINDS = Object.keys(SPECS), STAT_NAMES = ['Weight', 'Speed', 'Turning', 'Off-road'];

/* ---------- bodywork ----------
   Every car is a set of surfaces: its two sides, a face, a tail, a deck (bonnet, boot) and a glasshouse.
   A design gives the curves; lamps, grilles and trim are then laid onto those surfaces.
     z0, z1      front and rear corners          W     half-width along the car, seen from above
     sill, sh    bottom and top edge of the side tuck, tum   how far the side leans in at the sill and shoulder
     bowF, bowR  how much the face and tail bulge  rkF, rkR  their lean, by height
     lines       pillars from windscreen to tail, as [z at the belt, z at the roof]
     win         one window per gap: [front, rear, bottom, top] margins, or null for a solid panel
     slim        a narrow old body with its wheels out in the open */
const PAD = .06, DESIGNS = {
  fj: { z0: 1.94, z1: -1.95, W: [[1.94,.85],[1.84,.915],[1.5,.945],[-1.6,.945],[-1.86,.925],[-1.95,.88]], sill: .5, sh: [[1.94,1.08],[.84,1.18],[-1.95,1.18]], tuck: .05, tum: .05, bowF: .05, bowR: .03, crown: .035, bowW: .05,
    lines: [[.84,.56],[-.36,-.36],[-1.08,-1.06],[-1.95,-1.9]], ry: [1.8,1.85,1.85,1.81], wr: .81, win: [[.1,.05,.07,.12],[.05,.12,.07,.12],[.4,.24,.32,.24]], roof: WHT, clad: [.24, BLK], doors: [.8,-.34,-1.08], flare: [.085, .07, BLK], mirror: BLK, rim: 'steel',
    bar: { f: [.5,.72,.16,SIL], r: [.5,.7,.13,SIL] } },
  lc100: { z0: 2.0, z1: -2.04, W: [[2.0,.84],[1.9,.915],[1.6,.955],[-1.6,.955],[-1.92,.93],[-2.04,.88]], sill: .46, sh: [[2.0,1.06],[1.5,1.14],[.92,1.19],[-2.04,1.2]], tuck: .06, tum: .07, bowF: .07, bowR: .05, crown: .045, bowW: .07,
    lines: [[.92,.42],[-.2,-.22],[-1.02,-1.0],[-2.04,-1.9]], ry: [1.8,1.86,1.87,1.81], wr: .78, win: [[.12,.04,.05,.1],[.04,.06,.05,.1],[.06,.14,.06,.12]], clad: [.3, hex('#8f939c')], doors: [.9,-.2,-1.0], flare: [.05, .06, hex('#8f939c')], mirror: null, rim: 'five',
    bar: { f: [.48,.76,.13,SIL], r: [.48,.72,.12,SIL] } },
  sienna: { z0: 1.98, z1: -2.1, W: [[1.98,.7],[1.86,.82],[1.6,.9],[1.1,.935],[-1.6,.935],[-1.95,.9],[-2.1,.82]], sill: .3, sh: [[1.98,.8],[1.6,.92],[1.14,1.03],[-.9,1.08],[-2.1,1.1]], tuck: .07, tum: .09, bowF: .17, bowR: .07, rkF: [[.3,0],[.62,.01],[.8,-.06]], crown: .05, bowW: .13,
    lines: [[1.14,.16],[.02,.0],[-.98,-.95],[-2.1,-1.86]], ry: [1.6,1.67,1.68,1.62], wr: .72, win: [[.18,.03,.05,.1],[.03,.04,.05,.1],[.04,.12,.06,.12]], doors: [1.02,.02,-.98], flare: [.02, .04, null], mirror: null, rim: 'multi', black: 1,
    bar: { f: [.27,.6,.06,null], r: [.3,.62,.07,null] } },
  highlander: { z0: 1.9, z1: -1.98, W: [[1.9,.74],[1.78,.85],[1.5,.905],[.9,.925],[-1.5,.925],[-1.84,.895],[-1.98,.82]], sill: .38, sh: [[1.9,.93],[1.5,1.03],[.96,1.09],[-1,1.12],[-1.98,1.14]], tuck: .08, tum: .09, bowF: .13, bowR: .07, rkF: [[.4,0],[.8,.03],[.93,-.04]], crown: .055, bowW: .11,
    lines: [[.96,.26],[-.16,-.2],[-1.02,-1.0],[-1.98,-1.7]], ry: [1.6,1.66,1.65,1.57], wr: .71, win: [[.14,.03,.05,.1],[.03,.05,.05,.1],[.06,.3,.1,.14]], clad: [.2, BLK], doors: [.92,-.18,-1.0], flare: [.045, .055, BLK], mirror: null, rim: 'five', black: 1,
    bar: { f: [.36,.62,.07,null], r: [.4,.66,.08,null] } },
  tacoma: { z0: 2.06, z1: -2.14, W: [[2.06,.8],[1.95,.88],[1.7,.91],[-1.9,.915],[-2.14,.9]], sill: .5, sh: [[2.06,1.04],[1.5,1.12],[1.02,1.16],[-2.14,1.15]], tuck: .06, tum: .06, bowF: .08, bowR: .02, rkF: [[.5,0],[.9,.03],[1.04,0]], crown: .05, bowW: .08,
    lines: [[1.02,.5],[.12,.1],[-.72,-.66]], ry: [1.7,1.77,1.75], wr: .73, win: [[.13,.04,.05,.1],[.05,.12,.05,.1]], bed: 1, scoop: [1.5, .3], doors: [.96,.1,-.72], flare: [.09, .075, BLK], clad: [.16, BLK], mirror: BLK, rim: 'six',
    bar: { f: [.52,.76,.12,BLK], r: [.52,.68,.14,SIL] } },
  tundra: { z0: 2.22, z1: -2.28, W: [[2.22,.88],[2.1,.965],[1.9,.99],[-2.0,.99],[-2.28,.97]], sill: .52, sh: [[2.22,1.16],[1.6,1.23],[1.06,1.26],[-2.28,1.24]], tuck: .07, tum: .07, bowF: .1, bowR: .02, rkF: [[.5,0],[1.0,.04],[1.16,-.02]], crown: .07, bowW: .09,
    lines: [[1.06,.46],[.06,.04],[-.92,-.84]], ry: [1.8,1.88,1.86], wr: .78, win: [[.13,.04,.05,.1],[.05,.09,.05,.1]], bed: 1, doors: [1.0,.04,-.92], flare: [.07, .07, null], clad: [.14, BLK], mirror: SIL, rim: 'six', black: 1, bulge: .035,
    bar: { f: [.54,.78,.13,null], r: [.54,.74,.14,SIL] } },
  fj40: { z0: 1.72, z1: -1.72, W: [[1.72,.7],[1.62,.74],[.9,.78],[.7,.84],[-1.6,.86],[-1.72,.83]], sill: .56, sh: [[1.72,1.1],[.62,1.18],[-1.72,1.18]], tuck: .03, tum: .03, bowF: .015, bowR: .015, crown: .05, bowW: .02,
    lines: [[.62,.5],[-.34,-.34],[-1.72,-1.68]], ry: [1.79,1.83,1.81], wr: .76, win: [[.07,.05,.06,.12],[.08,.1,.08,.14]], roof: WHT, doors: [.6,-.34], flare: [.15, .04, null], mirror: SIL, rim: 'steel',
    bar: { f: [.52,.68,.15,WHT], r: [.52,.66,.1,WHT] } },
  ae86: { z0: 1.82, z1: -1.86, W: [[1.82,.74],[1.72,.79],[1.45,.82],[-1.5,.825],[-1.76,.8],[-1.86,.76]], sill: .27, sh: [[1.82,.7],[1.4,.8],[.82,.87],[-1.0,.91],[-1.86,.92]], tuck: .06, tum: .06, bowF: .05, bowR: .04, rkF: [[.3,0],[.5,.02],[.7,-.05]], crown: .035, bowW: .08,
    lines: [[.82,.2],[-.4,-.42],[-1.64,-.92]], ry: [1.25,1.31,1.27], wr: .6, win: [[.13,.04,.06,.11],[.07,.3,.1,.16]], trunk: 1, doors: [.74,-.48], flare: [.02, .035, null], clad: [.42, BLK], mirror: BLK, rim: 'multi', black: 1,
    bar: { f: [.27,.52,.09,BLK], r: [.3,.56,.09,BLK] } },
  mr2: { z0: 1.78, z1: -1.84, W: [[1.78,.64],[1.66,.76],[1.4,.82],[.9,.835],[0,.825],[-1.2,.85],[-1.66,.83],[-1.84,.76]], sill: .23, sh: [[1.78,.58],[1.4,.71],[.86,.82],[0,.88],[-1.1,.93],[-1.84,.9]], tuck: .07, tum: .09, bowF: .18, bowR: .06, rkF: [[.25,0],[.42,.03],[.58,-.05]], crown: .06, bowW: .15,
    lines: [[.9,.08],[-.36,-.36],[-.86,-.72]], ry: [1.12,1.2,1.17], wr: .56, win: [[.2,.04,.06,.12],[.12,.2,.12,.2]], trunk: 1, doors: [.84,-.42], flare: [.03, .045, null], mirror: null, rim: 'five', black: 1, spoiler: 1,
    bar: { f: [.2,.44,.06,null], r: [.27,.56,.07,null] } },
  focus: { z0: 1.8, z1: -1.88, W: [[1.8,.62],[1.68,.74],[1.45,.82],[1.0,.86],[-1.3,.86],[-1.7,.83],[-1.88,.74]], sill: .29, sh: [[1.8,.72],[1.4,.86],[1.0,.95],[-.9,1.02],[-1.88,1.04]], tuck: .08, tum: .09, bowF: .18, bowR: .08, rkF: [[.3,0],[.5,.03],[.72,-.06]], crown: .055, bowW: .12,
    lines: [[1.0,.14],[-.24,-.28],[-1.04,-.98],[-1.88,-1.5]], ry: [1.33,1.4,1.39,1.3], wr: .62, win: [[.16,.03,.05,.1],[.03,.06,.05,.1],[.1,.42,.12,.18]], doors: [.94,-.26,-1.02], flare: [.03, .04, null], mirror: null, rim: 'five', black: 1, spoiler: 1,
    bar: { f: [.25,.52,.06,null], r: [.3,.62,.07,null] } },
  f150: { z0: 2.2, z1: -2.26, W: [[2.2,.89],[2.1,.955],[1.9,.98],[-2.0,.985],[-2.26,.97]], sill: .5, sh: [[2.2,1.12],[1.6,1.19],[1.06,1.23],[-2.26,1.22]], tuck: .06, tum: .05, bowF: .06, bowR: .02, crown: .06, bowW: .08,
    lines: [[1.06,.54],[.14,.12],[-.74,-.68]], ry: [1.8,1.87,1.85], wr: .79, win: [[.12,.04,.05,.1],[.05,.11,.05,.1]], bed: 1, doors: [1.0,.12,-.74], flare: [.035, .06, null], mirror: BLK, rim: 'six',
    bar: { f: [.52,.8,.14,SIL], r: [.52,.72,.13,SIL] } },
  crownvic: { z0: 2.16, z1: -2.2, W: [[2.16,.78],[2.05,.86],[1.8,.905],[1.0,.925],[-1.5,.925],[-2.05,.885],[-2.2,.81]], sill: .29, sh: [[2.16,.78],[1.5,.865],[.96,.92],[-.9,.94],[-1.62,.92],[-2.2,.85]], tuck: .07, tum: .08, bowF: .1, bowR: .07, crown: .05, bowW: .13,
    lines: [[.96,.18],[-.12,-.16],[-.92,-.86],[-1.6,-1.06]], ry: [1.31,1.38,1.38,1.32], wr: .65, win: [[.14,.04,.05,.1],[.04,.06,.05,.1],null], trunk: 1, doors: [.9,-.14,-.96], flare: [.02, .035, null], mirror: null, rim: 'hub', belt: SIL,
    bar: { f: [.32,.58,.11,null], r: [.34,.6,.1,null] } },
  supra: { z0: 1.88, z1: -1.96, W: [[1.88,.62],[1.76,.77],[1.45,.87],[1.0,.89],[0,.865],[-1.2,.905],[-1.7,.875],[-1.96,.76]], sill: .23, sh: [[1.88,.6],[1.5,.74],[1.0,.83],[.6,.865],[-.4,.89],[-1.3,.95],[-1.96,.93]], tuck: .07, tum: .1, bowF: .22, bowR: .1, rkF: [[.25,0],[.45,.03],[.6,-.05]], crown: .075, bowW: .15,
    lines: [[.72,-.1],[-.62,-.6],[-1.66,-.78]], ry: [1.17,1.22,1.18], wr: .56, win: [[.24,.04,.06,.13],[.06,.5,.12,.22]], trunk: 1, doors: [.66,-.7], flare: [.035, .05, null], mirror: null, rim: 'five', black: 1, bulge: .03,
    bar: { f: [.2,.44,.06,null], r: [.26,.56,.07,null] } },
  prius: { z0: 1.8, z1: -1.92, W: [[1.8,.6],[1.68,.73],[1.45,.81],[1.0,.86],[-1.3,.86],[-1.7,.83],[-1.92,.75]], sill: .28, sh: [[1.8,.72],[1.45,.86],[1.12,.97],[.6,1.0],[-1,1.07],[-1.92,1.1]], tuck: .08, tum: .09, bowF: .19, bowR: .07, rkF: [[.3,0],[.55,.02],[.72,-.06]], crown: .06, bowW: .14,
    lines: [[1.14,.02],[-.12,-.16],[-1.02,-.92],[-1.92,-1.42]], ry: [1.35,1.46,1.42,1.3], wr: .6, win: [[.2,.03,.05,.1],[.03,.05,.05,.1],[.1,.4,.1,.16]], doors: [.98,-.16,-1.0], flare: [.02, .035, null], mirror: null, rim: 'multi', black: 1,
    bar: { f: [.24,.5,.06,null], r: [.3,.64,.07,null] } },
  mustang: { z0: 2.02, z1: -2.04, W: [[2.02,.78],[1.92,.85],[1.6,.885],[.6,.9],[-.4,.89],[-1.2,.93],[-1.8,.9],[-2.04,.82]], sill: .31, sh: [[2.02,.84],[1.5,.9],[.7,.94],[-.5,.94],[-1.15,1.0],[-1.7,.97],[-2.04,.9]], tuck: .09, tum: .07, bowF: .05, bowR: .03, rkF: [[.35,-.05],[.6,0],[.84,.07]], crown: .05, bowW: .12,
    lines: [[.68,.2],[-.44,-.48],[-1.62,-.72]], ry: [1.24,1.31,1.27], wr: .6, win: [[.12,.04,.06,.12],[.1,.52,.16,.24]], trunk: 1, doors: [.62,-.52], scoop: [1.36,.22], flare: [.025, .04, null], mirror: SIL, rim: 'five', belt: SIL,
    bar: { f: [.4,.55,.09,SIL], r: [.42,.57,.09,SIL] } },
  bronco: { z0: 1.88, z1: -1.9, W: [[1.88,.88],[1.8,.93],[1.5,.95],[-1.6,.95],[-1.82,.935],[-1.9,.9]], sill: .52, sh: [[1.88,1.12],[.8,1.17],[-1.9,1.17]], tuck: .05, tum: .035, bowF: .03, bowR: .02, crown: .03, bowW: .04,
    lines: [[.8,.6],[-.4,-.4],[-1.9,-1.86]], ry: [1.8,1.84,1.82], wr: .84, win: [[.08,.05,.06,.12],[.05,.08,.06,.12]], roof: BLK, clad: [.2, BLK], doors: [.76,-.42], flare: [.1, .085, BLK], mirror: BLK, rim: 'six', black: 1,
    bar: { f: [.5,.72,.17,BLK], r: [.5,.68,.13,BLK] } },
  explorer: { z0: 2.0, z1: -2.06, W: [[2.0,.8],[1.88,.88],[1.6,.92],[-1.6,.925],[-1.92,.9],[-2.06,.85]], sill: .42, sh: [[2.0,.98],[1.5,1.05],[.92,1.1],[-2.06,1.12]], tuck: .06, tum: .07, bowF: .07, bowR: .05, crown: .045, bowW: .08,
    lines: [[.92,.36],[-.18,-.2],[-1.02,-1.0],[-2.06,-1.88]], ry: [1.63,1.69,1.69,1.63], wr: .73, win: [[.12,.04,.05,.1],[.04,.06,.05,.1],[.06,.12,.06,.12]], clad: [.34, hex('#d8c49a')], doors: [.88,-.2,-1.0], flare: [.04, .05, hex('#d8c49a')], mirror: BLK, rim: 'five', black: 1,
    bar: { f: [.44,.72,.1,hex('#d8c49a')], r: [.44,.7,.1,hex('#d8c49a')] } },
  transit: { z0: 2.2, z1: -2.38, W: [[2.2,.76],[2.08,.87],[1.8,.945],[1.4,.965],[-2.1,.965],[-2.38,.94]], sill: .38, sh: [[2.2,.98],[1.8,1.12],[1.36,1.25],[.3,1.3],[-2.38,1.3]], tuck: .05, tum: .04, bowF: .13, bowR: .03, rkF: [[.4,0],[.7,.02],[.98,-.04]], crown: .06, bowW: .13,
    lines: [[1.42,.72],[.32,.3],[-1.0,-1.0],[-2.38,-2.33]], ry: [2.12,2.27,2.3,2.27], wr: .86, win: [[.17,.05,.05,.3],null,null], doors: [1.24,.28,-1.0], flare: [.02, .04, BLK], clad: [.16, BLK], mirror: BLK, rim: 'hub',
    seat: .74, bar: { f: [.36,.66,.1,BLK], r: [.4,.62,.11,BLK] } },
  modelt: { z0: 1.5, z1: -1.52, W: [[1.5,.4],[.8,.5],[.56,.64],[.3,.68],[-1.4,.68],[-1.52,.64]], sill: .66, sh: [[1.5,1.2],[.6,1.24],[-1.52,1.26]], tuck: .02, tum: .05, bowF: .01, bowR: .05, crown: .06, bowW: .01,
    lines: [[.5,.42],[-.38,-.38],[-1.52,-1.48]], ry: [1.92,1.98,1.94], wr: .64, win: [[.08,.06,.08,.12],[.12,.16,.12,.16]], roof: BLK, doors: [.46,-.38], flare: [.02, .02, BLK], mirror: SIL, rim: 'wood', seat: .0, slim: 1,
    bar: { f: [.5,.58,.05,BLK], r: [.52,.6,.05,BLK] } },
  gt40: { z0: 1.84, z1: -1.92, W: [[1.84,.6],[1.72,.75],[1.4,.88],[.9,.88],[0,.85],[-1.2,.9],[-1.7,.88],[-1.92,.8]], sill: .2, sh: [[1.84,.46],[1.5,.66],[1.26,.72],[.8,.68],[.3,.7],[-.7,.78],[-1.24,.8],[-1.92,.74]], tuck: .08, tum: .1, bowF: .2, bowR: .04, rkF: [[.2,0],[.34,.04],[.46,-.06]], crown: .05, bowW: .22,
    lines: [[.86,.16],[-.34,-.34],[-1.5,-.72]], ry: [1.0,1.06,1.03], wr: .5, win: [[.22,.05,.07,.12],[.14,.6,.2,.3]], trunk: 1, doors: [.72,-.4], flare: [.03, .05, null], mirror: null, rim: 'six', black: 1, bulge: .0,
    bar: { f: [.18,.33,.04,null], r: [.26,.46,.05,null] } },
  maverick: { z0: 1.98, z1: -2.06, W: [[1.98,.8],[1.86,.87],[1.6,.89],[-1.85,.89],[-2.06,.86]], sill: .44, sh: [[1.98,1.02],[1.5,1.08],[1.0,1.12],[-2.06,1.13]], tuck: .06, tum: .06, bowF: .09, bowR: .02, rkF: [[.4,0],[.85,.03],[1.02,-.02]], crown: .05, bowW: .1,
    lines: [[1.0,.36],[0,-.03],[-1.0,-.92]], ry: [1.58,1.65,1.63], wr: .7, win: [[.13,.04,.05,.1],[.04,.1,.05,.1]], bed: 1, doors: [.94,-.02,-.98], flare: [.05, .06, BLK], clad: [.2, BLK], mirror: BLK, rim: 'five', black: 1,
    bar: { f: [.46,.66,.09,BLK], r: [.46,.64,.1,BLK] } },
  hotrod: { z0: 1.5, z1: -1.7, W: [[1.5,.3],[.7,.46],[.4,.6],[0,.64],[-1.1,.64],[-1.5,.58],[-1.7,.46]], sill: .4, sh: [[1.5,.94],[.4,1.0],[-.9,1.02],[-1.4,.98],[-1.7,.84]], tuck: .04, tum: .07, bowF: .03, bowR: .1, crown: .06, bowW: .03,
    lines: [[.36,.2],[-.44,-.42],[-.98,-.86]], ry: [1.4,1.45,1.42], wr: .55, win: [[.1,.06,.1,.16],null], trunk: 1, doors: [.32,-.46], flare: [.0, .01, null], mirror: SIL, rim: 'five', belt: WHT, slim: 1,
    bar: { f: [.42,.5,.05,SIL], r: [.44,.54,.05,SIL] } }
};

function buildFrom(k, paint) {
  const D = DESIGNS[k], S = SPECS[k], c = hex(paint), dk = c.map(v => v*.86), b = new Builder(), out = {}, mid = S.h*.42, { z0, z1 } = D;
  const W = curve(D.W), sill = curve(D.sill), sh = curve(D.sh), rf = curve(D.rkF || 0), rr = curve(D.rkR || 0), wr = S.wr, RR = wr+PAD;
  b.ctr = [0, mid, 0];
  const X = (z, y) => { const a = sill(z), t = (y-a)/(sh(z)-a), lo = Math.max(0, (.34-t)/.34), hi = Math.max(0, (t-.62)/.38); return W(z) - D.tuck*lo**1.6 - D.tum*hi**1.8 - .012*Math.exp(-(((t-.5)/.1)**2)); };
  const L = s => (z, y) => [s*X(z, y), y, z], bow = u => 1-Math.abs(u)**2.4;
  const F = (u, y) => [u*X(z0, y), y, z0 + D.bowF*bow(u) + rf(y)*bow(u)], Q = (u, y) => [u*X(z1, y), y, z1 - D.bowR*bow(u) - rr(y)*bow(u)];
  const zc = D.lines[0][0], zr = D.lines[D.lines.length-1][0], ease = (a, q, x) => { x = Math.max(0, Math.min(1, (x-a)/(q-a))); return x*x*(3-2*x); };
  const T = (u, z) => [u*X(z, sh(z)), sh(z) + D.crown*bow(u)*ease(z0+D.bowF, z0-.35, z)*ease(z1-D.bowR, z1+.3, z), z];
  // sides: the lower edge climbs over the wheels, so the arches are real openings
  const low = z => { let y = sill(z); if (!D.slim) for (const w of S.wz) { const d = Math.abs(z-w); if (d < RR) y = Math.max(y, wr + Math.sqrt(RR*RR-d*d)); } return Math.min(y, sh(z)-.05); };
  const zs = [z0, z1, ...D.doors]; for (const w of S.wz) for (let i = 0; i <= 10; i++) zs.push(w + RR*Math.cos(i/10*Math.PI)); for (const z of steps(z0, z1, 24)) if (!zs.some(q => Math.abs(q-z) < .07)) zs.push(z); zs.sort((p, q) => q-p);
  const seg = z => { let i = 0; while (i < D.doors.length && z < D.doors[i]) i++; return i; }, cv = D.clad ? D.clad[0] : 0, vs = D.clad ? [0, cv, .4, .56, .7, .84, 1] : [0, .2, .4, .56, .7, .84, 1];
  for (const s of [-1, 1]) {
    b.sheet(zs, vs, (z, v) => { const a = low(z), y = a + (sh(z)-a)*v; return [s*X(z, y), y, z]; }, { cell: (i, j) => { const z = (zs[i]+zs[i+1])/2, cl = D.clad && j === 0; return { col: cl ? D.clad[1] : c, kind: cl ? 0 : 1, part: cl ? 2 : 4 + seg(z) + (s > 0 ? 0 : 5) }; } });
    // arch lips and the dark liner behind them
    if (!D.slim) for (const w of S.wz) { const [fo, fw, fc] = D.flare, a0 = Math.asin(Math.max(-.9, Math.min(.9, (sill(w)-wr)/RR))), A = steps(a0, Math.PI-a0, 14), at = (a, r, o) => { const z = w+Math.cos(a)*r, y = wr+Math.sin(a)*r; return [s*(X(Math.max(z1, Math.min(z0, z)), Math.max(sill(z), Math.min(sh(z), y)))+o), y, z]; }, keep = b.ctr; b.ctr = [0, wr, w];
      const pr = [[0, -.34], [0, fo], [fw*.7, fo], [fw, -.01]]; b.part = 20+(s > 0 ? 1 : 0); b.sheet(A, [0, 1, 2, 3], (a, v) => { const i = Math.max(0, Math.min(2, Math.floor(v))), f = v-i; return at(a, RR+pr[i][0]+(pr[i+1][0]-pr[i][0])*f, pr[i][1]+(pr[i+1][1]-pr[i][1])*f); }, { cell: (i, j) => j ? { col: fc || c, kind: fc ? 0 : 1, part: 22 } : { col: [.09,.08,.12], kind: 0, part: 23 }, out: s > 0 ? 1 : -1 }); b.ctr = keep; }
  }
  // chassis: the dark mass you see behind the wheels and under the sills
  b.part = 24; { const y0 = sill(0)-.05, y1 = Math.min(sh(0)*.8, sh(z0)-.2, sh(z1)-.12); b.box(0, (y0+y1)/2, (z0+z1)/2, 2*(W(0)-.36), y1-y0, z0-z1-.2, [.10,.09,.13]); }
  if (D.slim) for (const z of S.wz) { b.part = 29; b.tube([-S.wx, wr, z], [S.wx, wr, z], .045, DRK, 0, 8); for (const s of [-1, 1]) b.box(s*.24, (wr+sill(z))/2, z, .07, Math.abs(sill(z)-wr)+.12, .34, DRK); } // wheels stand outside a narrow body, on bare axles
  else b.box(0, sill(0)+.03, (S.wz[0]+S.wz[1])/2, 2*W(0)-.16, .08, S.wz[0]-S.wz[1]-RR*2, [.10,.09,.13]);
  // face and tail; what sits behind the bumpers is bare and dark
  const us = steps(-1, 1, 12); for (const [f, z, br] of [[F, z0, D.bar.f], [Q, z1, D.bar.r]]) { const a = sill(z), h = sh(z), y1 = Math.min(h-.1, br[1]-.03); b.part = z > 0 ? 25 : 27; b.sheet(us, [a, y1, (y1+h)/2, h], f, { cell: (i, j) => j ? { col: c, kind: 1 } : { col: DRK, kind: 0, part: z > 0 ? 26 : 28 } }); }
  // deck: wings beside the bonnet, then the boot or the load bed
  const hw = .84, zH = zc + D.bowW + .02, inH = (u, v) => { const zf = F(u, sh(z0))[2]; return T(u, zf + (zH-zf)*v); };
  for (const s of [-1, 1]) { b.part = 4 + (s > 0 ? 0 : 5); b.sheet([s*hw, s*.93, s], steps(0, 1, 6), (u, v) => { const zf = F(u, sh(z0))[2]; return T(u, zf + (zc-.02-zf)*v); }, { col: c, kind: 1, out: 0 }); }
  b.part = 3; b.ctr = [0, -4, 0]; b.sheet([-hw, 0, hw], [0, 1], (u, v) => { const p = inH(u, v); return [p[0], p[1]-.2, p[2]]; }, { col: [.13,.12,.17] }); b.sheet(steps(-.9, .9, 4), [0, 1], (u, v) => T(u, zc-.03 + (D.bowW+.1)*v).map((q, i) => i === 1 ? q-.012 : q), { col: BLK }); b.ctr = [0, mid, 0];
  if (D.trunk) { b.part = 34; b.sheet(steps(-1, 1, 12), steps(0, 1, 5), (u, v) => { const ze = Q(u, sh(z1))[2]; return T(u, zr+.05 + (ze-zr-.05)*v); }, { cell: i => ({ col: c, kind: 1, part: i === 0 || i === 11 ? 35 : 34 }) }); }
  if (D.bed) { const fl = S.wr*2-.16, iw = z => X(z, sh(z))-.12; b.ctr = [0, 9, (zr+z1)/2]; for (const s of [-1, 1]) { b.part = 34; b.sheet(steps(zr, z1, 6), [0, 1], (z, v) => [s*(iw(z)+.12*v), sh(z)+.012, z], { col: BLK }); b.ctr = [0, 1, (zr+z1)/2]; b.part = 35; b.sheet(steps(zr, z1, 6), [0, 1], (z, v) => [s*iw(z), fl+(sh(z)-fl)*v, z], { col: DRK, out: 0 }); b.ctr = [0, 9, 0]; b.part = 37; b.box(s*(iw(-1.4)-.1), fl+.12, S.wz[1], .26, .26, RR*1.7, DRK); }
    b.part = 36; b.sheet([-1, 1], [0, 1], (u, v) => [u*iw(zr), fl, zr+(z1-zr)*v], { col: BLK }); for (let i = -4; i <= 4; i++) { b.part = 38; b.box(i*.17, fl+.015, (zr+z1)/2, .06, .03, zr-z1-.1, DRK); } b.part = 39; b.box(0, (fl+sh(z1))/2, z1+.05, 2*iw(z1), sh(z1)-fl, .1, c, 1); b.box(0, sh(z1)+.005, z1+.03, 2*W(z1)-.12, .03, .13, BLK); b.ctr = [0, mid, 0]; }
  // glasshouse
  const n = D.lines.length-1, mix = (k, f) => { const i = Math.max(0, Math.min(n-1, Math.floor(k))), t = Math.max(0, Math.min(1, k-i)); return f(i)*(1-t) + f(i+1)*t; }, rw = k => D.wr - (k < .4 ? .015*(1-k/.4) : 0) - (k > n-.5 ? .03*(k-n+.5) : 0), hy = curve(D.ry.map((y, i) => [i, y]));
  const C = s => (k, t) => { const zb = mix(k, i => D.lines[i][0]), zt = mix(k, i => D.lines[i][1]), x0 = X(zb, sh(zb)); return [s*(x0 + (rw(k)-x0)*t + .035*Math.sin(Math.PI*t)), sh(zb) + (hy(k)-sh(zb))*t, zb + (zt-zb)*t]; };
  b.ctr = [0, (sh(0)+D.ry[1])/2, (zc+zr)/2]; const roof = D.roof || c, open = 0, pil = D.black ? BLK : c;
  for (const s of [-1, 1]) { const f = C(s); for (let i = 0; i < n; i++) { const w = D.win[i]; b.part = 5+i+(s > 0 ? 0 : 4); if (!w) { b.sheet(steps(i, i+1, 5), steps(0, 1, 4), f, { col: c, kind: 1 }); continue; }
      const ks = [i, i+w[0], i+w[0]+(1-w[0]-w[1])/2, i+1-w[1], i+1], ts = [0, w[2], .5, 1-w[3], 1], gl = 30+i+(s > 0 ? 0 : 4);
      b.sheet(ks, ts, f, { cell: (a, j) => a > 0 && a < 3 && j > 0 && j < 3 ? (i === open ? null : { col: GLS, kind: 2, part: gl }) : { col: a === 3 && i === 0 || a === 0 && i ? pil : c, kind: 1 } });
      if (i === open) { b.part = 43; for (const [q, r] of [[[ks[1],ts[1]],[ks[3],ts[1]]],[[ks[3],ts[1]],[ks[3],ts[3]]],[[ks[3],ts[3]],[ks[1],ts[3]]],[[ks[1],ts[3]],[ks[1],ts[1]]]]) b.tube(f(...q), f(...r), .018, BLK, 0, 4); } } }
  const scr = (k, bw) => (u, t) => { const p = C(1)(k, t); return [u*p[0], p[1]+.02*bow(u)*t, p[2] + bw*bow(u)*(1-.35*t)]; }, wsh = scr(0, D.bowW), wrr = scr(n, D.trunk || D.bed ? -.05 : -D.bowR);
  for (const [f, p, m] of [[wsh, 40, .055], [wrr, 41, D.trunk ? .07 : .1]]) b.sheet([-1, -1+m, -.5, 0, .5, 1-m, 1], [0, m, .5, 1-m, 1], f, { cell: (i, j) => i > 0 && i < 5 && j > 0 && j < 3 ? { col: GLS, kind: 2, part: p } : { col: D.black || p === 40 ? BLK : c, kind: 1, part: 42 } });
  const Rf = (u, k) => { const p = C(1)(k, 1), q = Math.min(1, k*1.6, (n-k)*1.6), e = 1-Math.abs(u)**3; return [u*p[0], p[1] + (.02 + .055*q*(2-q))*e, p[2] + (k < .001 ? D.bowW*.65*bow(u) : k > n-.001 ? wrr(u, 1)[2]-p[2] : 0)]; };
  b.part = 44; b.sheet(steps(-1, 1, 12), [0, .12, .4, .8, ...steps(1, n-.3, 4), n-.1, n], Rf, { col: roof, kind: 1 });
  b.ctr = [0, mid, 0]; b.n = 50;
  // trim that every car has, each in its own place
  const fp = (f, q, lift, col, kind, o) => { b.next(); b.patch(f, q, lift, col, kind, o); }, rect = (u0, u1, y0, y1) => [[u0,y0],[u1,y0],[u1,y1],[u0,y1]], both = f => { for (const s of [-1, 1]) f(s, L(s)); };
  both((s, l) => {
    D.doors.slice(1).forEach((z, i) => { const y = sh(z)-.13; fp(l, rect(z+.3, z+.1, y-.022, y+.022), .035, D.clad && k !== 'lc100' ? BLK : k === 'crownvic' || k === 'f150' ? SIL : dk, 1, { nu: 2, nv: 1 }); });
    const m = C(s)(.13, .1); b.next(); b.tube([m[0]-s*.03, m[1], m[2]], [m[0]+s*.12, m[1]+.05, m[2]+.02], .025, BLK); b.next(); b.sheet(steps(-1, 1, 6), [0, 1, 2, 3], (u, v) => { const e = v < 1 ? v : v > 2 ? 3-v : 1, w = .115*(1-.12*u*u); return [m[0]+s*(.19+u*w), m[1]+.09+(v-1.5)/1.5*.085, m[2]-.03+e*.075*(1-u*u*.55)]; }, { col: D.mirror || c, kind: 1 }); b.next(); b.box(m[0]+s*.19, m[1]+.09, m[2]-.035, .2, .14, .015, GLS, 2);
    fp(l, rect(zc-.05, D.trunk ? zr : D.bed ? zr : z1+.05, 0, 0).map(([z], i) => [z, sh(z)-(i > 1 ? .004 : .03)]), .014, D.belt || BLK, D.belt ? 1 : 0, { nu: 8, nv: 1 });
  });
  { const z = S.wz[1]-.06, y = sh(z)-.16; b.next(); b.disc(L(-1), z-RR-.02 > z1+.15 ? z-RR+.05 : z+.1, y, .075, .006, c, 1, 0); }
  for (const u of [-.42, .12]) { b.next(); const p = wsh(u, .04), q = wsh(u+.44, .22); b.tube([p[0],p[1]+.02,p[2]+.02], [q[0],q[1]+.03,q[2]+.03], .012, BLK, 0, 4); }
  b.next(); b.tube([-.45, sill(z1)+.02, z1+.4], [-.45, sill(z1)-.02, z1-.1], .045, SIL, 1, 8);
  { const p = C(1)(n-.25, 1); b.next(); b.tube([.3, p[1]+.05, p[2]], [.3, p[1]+.34, p[2]-.16], .009, BLK, 0, 4); }
  // cockpit: seats, wheel, cage and someone brave
  { const y = sh(0), zd = D.seat || Math.min(D.lines[1][0]+.42, .16), top = D.ry[1]-(S.h < 1.5 ? .12 : .07), xw = D.wr-(S.h < 1.5 ? .13 : .09), zh = D.lines[1][0]-.1; b.part = 100; b.box(0, y-.09, (zc+Math.max(zr, -1.7))/2, 2*W(0)-.24, .04, zc-Math.max(zr, -1.7)-.05, [.12,.11,.16]); b.part = 101; { const lean = (zc-D.lines[0][1])/(D.ry[0]-sh(zc)); b.box(0, y+.01, zc-.17-.13*lean-.14, 1.36, .13, .28, [.17,.15,.21]); }
    for (const x of [-.36, .36]) { b.part = 102; b.blob(x, y+.12, zd-.24, .2, Math.min(.3, top-y-.16), .09, hex('#4a3f58'), 0, 9, 7); b.part = 103; b.blob(x, Math.min(y+.4, top-.11), zd-.25, .11, .1, .06, hex('#4a3f58'), 0, 8, 6); }
    const he = hex(paint === '#fbf7ec' || paint === '#f6e7c1' ? '#e02b22' : '#fbf7ec'), hy0 = Math.min(y+.4, top-.2); b.part = 104; b.blob(.36, y+.07, zd, .2, .2, .14, hex('#2f6fc0'), 0, 10, 7); b.part = 105; b.blob(.36, hy0, zd+.03, .145, .155, .165, he, 1, 12, 9); b.part = 106; b.blob(.36, hy0+.015, zd+.075, .125, .062, .135, [.1,.09,.14], 2, 12, 6); b.part = 107; b.box(.36, hy0+.13, zd+.02, .05, .06, .3, c, 1);
    b.part = 108; const wx = .36, wy = y+.13, wz = zd+.42; for (let i = 0; i < 12; i++) { const P = j => { const a = j/12*TAU; return [wx+Math.cos(a)*.15, wy+Math.sin(a)*.13, wz-Math.sin(a)*.07]; }; b.tube(P(i), P(i+1), .017, BLK, 0, 4); } b.part = 109; for (const e of [-1, 1]) b.tube([wx+e*.17, y+.13, zd+.04], [wx+e*.14, wy+.05, wz-.02], .05, hex('#2f6fc0'), 0, 6);
    b.part = 110; const cg = hex('#ffd23f'); b.pipe([[-xw-.02,y-.05,zh],[-xw,top-.05,zh],[-xw+.08,top,zh],[xw-.08,top,zh],[xw,top-.05,zh],[xw+.02,y-.05,zh]], .026, cg, 1); b.tube([-xw, top-.06, zh], [xw, y, zh], .024, cg, 1); for (const s of [-1, 1]) { const f = C(s); const p = f(.1, .5), q = f(.1, .96); b.pipe([[s*(xw-.02),top-.02,zh],[q[0]-s*.1,q[1]-.09,q[2]-.13],[p[0]-s*.11,p[1]-.03,p[2]-.15]], .024, cg, 1); } }
  // numbers on the doors and roof
  { const zn = (D.doors[0]+D.doors[1])/2, q = (sh(zn)-low(zn))*.8, yn = low(zn)+(sh(zn)-low(zn))*.5; b.part = 70; for (const s of [-1, 1]) b.patch(L(s), [[zn+s*q*.62,yn-q/2],[zn-s*q*.62,yn-q/2],[zn-s*q*.62,yn+q/2],[zn+s*q*.62,yn+q/2]], .024, [1,1,1], 1, { nu: 5, nv: 4, uv: [.25,.25,1,1] });
    const kc = n > 2 ? 1.4 : 1, p = Rf(0, kc), r = Math.min(.44, D.wr*.62); b.part = 71; b.ctr = [0, 0, p[2]]; b.sheet(steps(-1, 1, 6), steps(-1, 1, 4), (u, v) => { const x = -u*r, z = p[2]+v*r, kk = Math.abs(x)/D.wr; let a = 0, e = n; for (let i = 0; i < 14; i++) { const m = (a+e)/2; Rf(0, m)[2] > z ? a = m : e = m; } return [x, Rf(kk, a)[1]+(D.rack ? .1 : .012), z]; }, { col: [1,1,1], kind: 1, uv: [.25,.25,1,1] }); b.ctr = [0, mid, 0]; }
  // bumpers wrap round the corners and can be torn off
  const bump = (f, z, [y0, y1, t, col], e) => { const B = new Builder(); B.ctr = [0, (y0+y1)/2, z-e*.5]; B.n = 60; const base = w => { const a = Math.abs(w), s = Math.sign(w)||1; if (a <= 1) return f(w, Math.max(sill(z), y1-.04)); const zz = z-e*(a-1)*1.1; return [s*X(zz, y1-.04), 0, zz]; }, P = (w, v) => { const p = base(w), a = base(w-.01), q = base(w+.01), dx = q[0]-a[0], dz = q[2]-a[2], l = Math.hypot(dx, dz)||1, h = t*Math.sqrt(Math.max(0, 1-Math.abs(2*v-1)**3.2)); return [p[0]-dz/l*h*e*-1*-1, y0+(y1-y0)*v, p[2]+Math.abs(dx/l)*h*e]; }; B.next(); const ws = [-1.38,-1.2,-1.06,-1,-.9,-.7,-.45,-.2,0,.2,.45,.7,.9,1,1.06,1.2,1.38], co = col || c; B.sheet(ws, [0,.08,.25,.5,.75,.92,1], P, { col: co, kind: 1 }); B.P = P; B.q = (u0, u1, v0, v1, lift, cl, kd = 0, o) => { B.next(); B.patch(P, rect(u0, u1, v0, v1), lift, cl, kd, o); }; return B; };
  const fb = bump(F, z0, D.bar.f, 1), rb = bump(Q, z1, D.bar.r, -1);
  // the bonnet comes off too
  const h = new Builder(); h.ctr = [0, 0, 1]; h.part = 50; const hx = [-hw,-.72,-.5,-.25,0,.25,.5,.72,hw]; h.sheet(hx, steps(0, 1, 7), (u, v) => { const p = inH(u, v), g = D.bulge === undefined ? .012 : D.bulge; p[1] += g*Math.exp(-(((Math.abs(u)-.5)/.1)**2))*Math.min(1, v*3) + .004; return p; }, { col: c, kind: 1 });
  h.sheet(hx, [0, 1], (u, v) => { const p = inH(u, 0); return [p[0], p[1]+.004-.06*v, p[2]+.006]; }, { col: c, kind: 1 }); for (const s of [-1, 1]) h.sheet(steps(0, 1, 5), [0, 1], (v, q) => { const p = inH(s*hw, v); return [p[0], p[1]+.004-.05*q, p[2]]; }, { col: dk, kind: 1 });
  if (D.scoop || k === 'fj') { const [z, w] = D.scoop || [1.42, .27], y = T(0, z)[1]; h.part = 51; h.sheet([-1,-.8,.8,1], [0,.12,.7,1], (u, v) => [u*w, y-.03 + .1*Math.min(1, (1-Math.abs(u))*5+.0)*Math.min(1, v*8)*(1-Math.max(0, v-.5)*1.6), z+.3-.62*v], { col: c, kind: 1 }); h.part = 52; h.box(0, y+.03, z+.285, w*1.6, .055, .03, BLK); }
  FACES[k]({ b, c, dk, fb, rb, h, F, Q, L, T, C, Rf, D, S, sh, X, rect, both, fp, n, zc, zr, wrr });
  plate(rb, rb.P, 0, .5); out.body = b.geo(); out.front = fb.geo(); out.rear = rb.geo(); if (b.spare) out.spare = b.spare.geo();
  const hp = [0, T(0, zH)[1]-.02, zH]; out.hood = h.geo(); out.hoodPivot = hp; const ze = (z0+zH)/2+.02; out.engine = engine(T(0, ze)[1]-.13, ze); return out;
}
const plate = (b, P, u, v) => { b.next(); b.patch(P, [[u-.17,v-.24],[u+.17,v-.24],[u+.17,v+.24],[u-.17,v+.24]], .014, WHT, 0, { nu: 2, nv: 1 }); b.next(); b.patch(P, [[u-.12,v-.08],[u+.12,v-.08],[u+.12,v+.1],[u-.12,v+.1]], .018, hex('#2c5fa8'), 0, { nu: 1, nv: 1 }); };

// what makes each one itself
const FACES = {
  fj({ b, c, fb, rb, h, F, Q, L, C, Rf, rect, both, fp, S, sh, X, D }) {
    fp(F, rect(-.98, .98, .74, 1.05), .03, SIL, 1, { nu: 8, nv: 1 }); fp(F, rect(-.93, .93, .78, 1.01), .045, BLK, 0, { nu: 8, nv: 1 });
    for (let i = -4; i <= 4; i++) fp(F, rect(i*.095-.03, i*.095+.03, .815, .975), .06, SIL, 1, { nu: 1, nv: 1 });
    both((s, l) => { b.next(); b.disc(F, s*.69, .895, .135, .06, SIL, 1, 0, 18); b.next(); b.disc(F, s*.69, .895, .108, .075, LMP, 3, .35, 18); fp(l, rect(1.9, 1.76, .8, 1.0), .02, AMB, 0, { nu: 1, nv: 1 }); fp(Q, rect(s*.98, s*.8, .82, 1.1), .03, RED, 0, { nu: 1, nv: 2 }); fp(Q, rect(s*.97, s*.81, .9, .97), .036, WHT, 0, { nu: 1, nv: 1 });
      b.next(); b.tube([s*.95,.46,1.0], [s*.95,.46,-.86], .055, DRK, 0, 8); for (const z of [.8, 0, -.7]) b.tube([s*.95,.46,z], [s*.7,.52,z], .035, DRK, 0, 5); });
    // snorkel, rack with a light bar and jerry cans, ladder, spare
    b.next(); const m = C(-1); b.pipe([[-(X(1.0,1.05)+.03),1.06,1.0],[m(.04,.1)[0]-.06,1.24,.86],[m(.06,1)[0]-.03,1.9,.54]], .038, BLK, 0, 8); b.next(); b.box(m(.06,1)[0]-.03, 1.97, .56, .14, .14, .16, BLK);
    b.next(); for (const s of [-1, 1]) { b.tube([s*.68,2.03,.3], [s*.68,2.03,-1.8], .026, BLK); for (const z of [.2,-.75,-1.7]) b.tube([s*.68,1.86,z], [s*.68,2.03,z], .02, BLK, 0, 4); } for (const z of [.3,-.1,-.5,-.9,-1.3,-1.8]) b.tube([-.68,2.03,z], [.68,2.03,z], .02, BLK, 0, 4);
    for (const x of [-.45,-.15,.15,.45]) { b.next(); b.lathe([[.001,0],[.075,0],[.085,.07]], BLK, 0, 10, 'y', [x,2.03,.33]); b.next(); b.disc((a, q) => [a, q, .37], x, 2.1, .075, .012, hex('#ffe9a0'), 3, .4, 10); } b.next(); b.box(-.36, 2.17, -1.35, .3, .26, .55, hex('#d2382c'), 1); b.next(); b.box(.3, 2.13, -1.3, .55, .18, .6, hex('#7f9440'));
    b.next(); b.pipe([[.62,.78,-2.0],[.62,1.8,-1.97]], .018, BLK, 0, 4); b.pipe([[.82,.78,-2.0],[.78,1.8,-1.97]], .018, BLK, 0, 4); for (const y of [.95,1.15,1.35,1.55]) b.tube([.62,y,-2.0], [.81,y,-2.0], .016, BLK, 0, 4);
    for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.72, .5, .08, .03, BLK, 0, 0, 12); fb.next(); fb.disc(fb.P, s*.72, .5, .062, .045, hex('#ffe9a0'), 3, .4, 12); fb.next(); fb.tube([s*.38,.5,2.14], [s*.38,.5,2.24], .03, RED, 1); } fb.next(); fb.pipe([[-.5,.72,2.12],[-.44,.94,2.17],[.44,.94,2.17],[.5,.72,2.12]], .032, BLK, 0, 7); fb.q(-.4, .4, .2, .8, .012, BLK);
    const sp = b.spare = new Builder(); tyre(sp, -.12, 1.1, -2.17, .43, .22); },
  lc100({ b, c, fb, rb, F, Q, L, rect, both, fp, C, Rf, sh }) {
    fp(F, rect(-.56, .56, .8, 1.03), .03, SIL, 1, { nu: 6, nv: 1 }); fp(F, rect(-.52, .52, .825, 1.005), .04, BLK, 0, { nu: 6, nv: 1 }); for (let i = 0; i < 3; i++) fp(F, rect(-.51, .51, .85+i*.055, .872+i*.055), .056, SIL, 1, { nu: 6, nv: 1 }); fp(F, rect(-.05, .05, .87, .96), .07, SIL, 1, { nu: 1, nv: 1 });
    both((s, l) => { fp(F, rect(s*.6, s*.97, .8, 1.03), .03, SIL, 1); fp(F, rect(s*.63, s*.94, .825, 1.005), .045, LMP, 3); b.next(); b.disc(F, s*.79, .915, .07, .055, SIL, 1, .3, 12); fp(l, rect(1.98, 1.76, .82, 1.02), .02, AMB, 3, { nu: 2, nv: 1 }); fp(Q, rect(s*.99, s*.74, .82, 1.14), .03, RED, 0); fp(Q, rect(s*.97, s*.76, .93, 1.0), .037, AMB, 0, { nu: 1, nv: 1 }); fp(l, rect(-1.86, -2.02, .82, 1.14), .02, RED, 0, { nu: 1, nv: 2 });
      b.next(); b.box(s*.98, .43, .02, .2, .05, 1.72, DRK); for (let i = 0; i < 7; i++) b.box(s*.98, .465, .02+(i-3)*.24, .15, .02, .05, SIL, 1); b.next(); b.tube([s*.68,1.93,.1], [s*.68,1.93,-1.7], .024, SIL, 1); for (const z of [.05,-.8,-1.65]) b.tube([s*.68,1.86,z], [s*.68,1.93,z], .02, SIL, 1, 4); });
    fp(Q, rect(-.45, .45, 1.02, 1.08), .035, SIL, 1, { nu: 4, nv: 1 }); fp(Q, rect(-.97, .97, .795, .802), .012, BLK, 0, { nu: 6, nv: 1 }); fb.q(-.55, .55, .12, .42, .012, BLK); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.78, .4, .075, .02, LMP, 3, .3, 10); } fb.q(-.95, .95, .82, .9, .012, BLK); rb.q(-.9, .9, .78, .95, .014, DRK); },
  sienna({ b, c, dk, fb, rb, F, Q, L, rect, both, fp, C, wrr }) {
    fp(F, rect(-.5, .5, .62, .74), .012, SIL, 1, { nu: 7, nv: 1 }); fp(F, rect(-.47, .47, .635, .725), .02, BLK, 0, { nu: 7, nv: 1 }); fp(F, rect(-.46, .46, .67, .69), .03, SIL, 1, { nu: 7, nv: 1 }); b.next(); b.disc(F, 0, .682, .055, .034, SIL, 1, .3, 12);
    both((s, l) => { fp(F, [[s*.55,.61],[s*.99,.62],[s*.99,.79],[s*.6,.76]], .018, BLK, 0, { nu: 5 }); fp(F, [[s*.6,.64],[s*.97,.645],[s*.97,.77],[s*.63,.74]], .028, LMP, 3, { nu: 5 }); fp(l, [[1.97,.63],[1.68,.7],[1.6,.83],[1.97,.78]], .02, LMP, 3, { nu: 3 }); fp(l, [[1.76,.68],[1.66,.71],[1.59,.83],[1.7,.81]], .026, AMB, 3, { nu: 1, nv: 1 });
      fp(Q, rect(s*.99, s*.76, .78, 1.08), .03, RED, 0, { nu: 2, nv: 3 }); fp(Q, rect(s*.98, s*.78, .85, .92), .036, WHT, 0, { nu: 1, nv: 1 }); fp(l, rect(-1.98, -2.09, .78, 1.08), .02, RED, 0, { nu: 1, nv: 2 }); fp(l, rect(-.98, -1.92, .925, .95), .012, BLK, 0, { nu: 6, nv: 1 }); fp(l, rect(1.02, -1.0, .46, .5), .02, dk, 1, { nu: 8, nv: 1 }); b.next(); b.tube([C(s)(.7,1)[0]*.93,1.73,-.15], [C(s)(2.5,1)[0]*.93,1.72,-1.65], .02, BLK); });
    fp(Q, rect(-.4, .4, .82, .87), .03, SIL, 1, { nu: 4, nv: 1 }); fb.q(-.62, .62, .14, .46, .012, BLK, 0, { nu: 7 }); fb.q(-.6, .6, .28, .32, .02, dk, 1, { nu: 7, nv: 1 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.84, .4, .06, .016, LMP, 3, .3, 10); } rb.q(-1.1, 1.1, .82, .92, .012, BLK, 0, { nu: 9, nv: 1 }); },
  highlander({ b, c, fb, rb, F, Q, L, rect, both, fp, C, sh }) {
    fp(F, [[-.46,.6],[.46,.6],[.64,.88],[-.64,.88]], .02, SIL, 1, { nu: 8 }); fp(F, [[-.42,.625],[.42,.625],[.585,.855],[-.585,.855]], .03, BLK, 0, { nu: 8 }); for (let i = 0; i < 4; i++) { const w = .45+i*.035, y = .66+i*.052; fp(F, rect(-w, w, y-.012, y+.012), .04, i === 2 ? SIL : DRK, 1, { nu: 7, nv: 1 }); } b.next(); b.disc(F, 0, .765, .075, .05, SIL, 1, .3, 14);
    both((s, l) => { fp(F, [[s*.68,.76],[s*.99,.79],[s*.99,.89],[s*.7,.865]], .02, BLK, 0, { nu: 4 }); fp(F, [[s*.71,.79],[s*.98,.815],[s*.98,.875],[s*.72,.85]], .03, LMP, 3, { nu: 4 }); fp(l, [[1.89,.8],[1.56,.88],[1.5,.95],[1.89,.89]], .02, LMP, 3, { nu: 3, nv: 1 }); fp(Q, [[s*.99,.86],[s*.52,.92],[s*.52,1.02],[s*.99,1.08]], .03, RED, 0, { nu: 4 }); fp(l, [[-1.68,.99],[-1.97,.86],[-1.97,1.08],[-1.72,1.06]], .02, RED, 0); fp(l, [[.86,.54],[-.96,.54],[-.96,.6],[.86,.6]], .022, SIL, 1, { nu: 7, nv: 1 }); b.next(); b.tube([C(s)(.7,1)[0]*.92,1.73,-.2], [C(s)(2.3,1)[0]*.92,1.69,-1.45], .022, SIL, 1); for (const k of [.7,2.3]) { const p = C(s)(k,1); b.tube([p[0]*.92,p[1]-.01,p[2]], [p[0]*.92,p[1]+.08,p[2]], .02, SIL, 1, 4); } });
    fp(Q, rect(-.5, .5, .94, .985), .026, SIL, 1, { nu: 5, nv: 1 }); fb.q(-.7, .7, .1, .4, .012, BLK, 0, { nu: 7 }); fb.q(-.5, .5, .02, .14, .02, SIL, 1, { nu: 6, nv: 1 }); for (const s of [-1, 1]) { fb.q(s*.8, s*1.0, .3, .62, .014, BLK, 0, { nu: 2 }); fb.next(); fb.disc(fb.P, s*.9, .46, .055, .02, LMP, 3, .3, 10); } rb.q(-1.2, 1.2, .02, .4, .014, BLK, 0, { nu: 10 }); rb.q(-.5, .5, .04, .2, .022, SIL, 1, { nu: 5, nv: 1 }); const p = C(1)(2.85,1); b.next(); b.box(0, p[1]+.035, p[2]-.06, 1.12, .035, .26, c, 1, 2); },
  tacoma({ b, c, fb, rb, F, Q, L, rect, both, fp, C, zr, sh, X }) {
    fp(F, [[-.4,.76],[.4,.76],[.56,.88],[-.56,.88]], .035, BLK, 0, { nu: 6, nv: 1 }); fp(F, [[-.56,.88],[.56,.88],[.48,1.0],[-.48,1.0]], .035, BLK, 0, { nu: 6, nv: 1 }); for (let i = 0; i < 4; i++) fp(F, rect(-.44, .44, .79+i*.05, .81+i*.05), .05, DRK, 1, { nu: 5, nv: 1 }); fp(F, rect(-.3, .3, .86, .91), .062, SIL, 1, { nu: 3, nv: 1 });
    both((s, l) => { fp(F, [[s*.58,.8],[s*.99,.83],[s*.99,1.02],[s*.6,.99]], .025, BLK, 0, { nu: 4 }); fp(F, [[s*.63,.85],[s*.98,.87],[s*.98,.98],[s*.64,.965]], .037, LMP, 3, { nu: 4 }); b.next(); b.disc(F, s*.78, .915, .05, .046, SIL, 1, .3, 10); fp(l, rect(2.04, 1.8, .86, 1.0), .022, AMB, 3, { nu: 2, nv: 1 }); fp(Q, rect(s*.99, s*.84, .78, 1.12), .03, RED, 0, { nu: 1, nv: 2 }); fp(Q, rect(s*.98, s*.85, .86, .93), .036, WHT, 0, { nu: 1, nv: 1 }); b.next(); b.tube([s*.93,.44,.95], [s*.93,.44,-.8], .05, BLK, 0, 8);
      b.next(); b.pipe([[s*.72,1.1,-.92],[s*.7,1.86,-.98],[s*.72,1.18,-1.75]], .042, BLK, 0, 8); });
    b.next(); b.tube([-.7,1.86,-.98], [.7,1.86,-.98], .042, BLK, 0, 8); for (const x of [-.48,-.16,.16,.48]) { b.next(); b.box(x, 1.98, -.96, .25, .16, .12, BLK); b.next(); b.box(x, 1.98, -.893, .2, .115, .02, hex('#ffb52e'), 3); } b.next(); b.ctr = [0,1.3,-1.55]; tyre(b, .1, 1.16, -1.56, .4, .24, 'flat');
    b.ctr = [0,.8,0]; fp(Q, rect(-.12, .12, 1.0, 1.06), .02, BLK, 0, { nu: 1, nv: 1 }); fp(Q, rect(-.78, .78, .74, 1.1), .012, c, 1, { nu: 3 }); fb.q(-.6, .6, .15, .6, .014, DRK, 0, { nu: 6 }); fb.q(-.5, .5, -.5, .1, .02, SIL, 1, { nu: 5, nv: 1 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.82, .5, .07, .025, hex('#ffb52e'), 3, .4, 10); } rb.q(-.35, .35, .7, .95, .016, BLK, 0, { nu: 3, nv: 1 }); },
  tundra({ b, c, fb, rb, h, F, Q, L, T, C, rect, both, fp, sh }) {
    // a tall chrome mouth with a body-colour nose above it
    fp(F, [[-.54,.8],[.54,.8],[.64,1.0],[-.64,1.0]], .035, SIL, 1, { nu: 7 }); fp(F, [[-.64,1.0],[.64,1.0],[.56,1.15],[-.56,1.15]], .035, SIL, 1, { nu: 7 }); fp(F, [[-.5,.83],[.5,.83],[.595,1.0],[-.595,1.0]], .046, BLK, 0, { nu: 7 }); fp(F, [[-.595,1.0],[.595,1.0],[.52,1.12],[-.52,1.12]], .046, BLK, 0, { nu: 7 });
    for (const y of [.88,.94,1.06]) fp(F, rect(-.52, .52, y-.012, y+.012), .06, SIL, 1, { nu: 6, nv: 1 }); fp(F, rect(-.56, .56, .985, 1.02), .066, SIL, 1, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, 1.0, .09, .078, SIL, 1, .3, 16); b.next(); b.disc(F, 0, 1.0, .055, .09, BLK, 0, .2, 12);
    both((s, l) => { fp(F, [[s*.68,.84],[s*.985,.86],[s*.985,1.14],[s*.62,1.14]], .025, BLK, 0, { nu: 3 }); fp(F, [[s*.72,1.01],[s*.97,1.01],[s*.97,1.115],[s*.67,1.115]], .038, LMP, 3, { nu: 3 }); fp(F, rect(s*.74, s*.97, .885, .975), .038, LMP, 3, { nu: 3 }); fp(l, rect(2.2, 1.96, .9, 1.12), .022, AMB, 3, { nu: 2, nv: 1 });
      fp(Q, rect(s*.99, s*.84, .8, 1.2), .03, RED, 0, { nu: 1, nv: 3 }); fp(Q, rect(s*.98, s*.85, .93, 1.02), .036, WHT, 0, { nu: 1, nv: 1 }); b.next(); b.tube([s*1.0,.42,1.0], [s*1.0,.42,-.86], .055, SIL, 1, 8); for (const z of [.8,-.05,-.75]) b.tube([s*1.0,.42,z], [s*.74,.5,z], .03, DRK, 0, 5); fp(l, rect(.98, -.88, .72, .76), .018, c, 1, { nu: 7, nv: 1 }); });
    // a pressed name panel on the tailgate, and two surfboards on their way to the beach
    fp(Q, rect(-.74, .74, .78, 1.18), .012, c, 1, { nu: 3 }); fp(Q, rect(-.52, .52, .88, .96), .02, BLK, 0, { nu: 3, nv: 1 }); fp(Q, rect(-.12, .12, 1.07, 1.13), .022, SIL, 1, { nu: 1, nv: 1 });
    [['#16b3a6', '#fdf6e6', .3], ['#ff5fa2', '#ffd23f', -.3]].forEach(([p, q, x], i) => { const P = (lift, w) => (t, u) => { const k = Math.sin(Math.PI*Math.min(1, Math.max(0, t)))**.55; return [x+u*.25*w*k, .96+lift+t*1.06+.05*(1-u*u)*(lift ? 1 : -.4), -2.16+t*1.14-lift]; }; for (const e of [0, .035]) { b.next(); b.sheet(steps(0, 1, 14), steps(-1, 1, 6), P(e, 1), { col: hex(p), kind: 1, out: 0 }); } b.next(); b.sheet(steps(.04, .96, 12), [-1, 0, 1], P(.046, .22), { col: hex(q), kind: 1, out: 0 }); });
    fb.q(-.62, .62, .1, .5, .014, BLK, 0, { nu: 6 }); for (const s of [-1, 1]) { fb.q(s*.72, s*.98, .16, .66, .014, BLK, 0, { nu: 2 }); fb.next(); fb.disc(fb.P, s*.85, .42, .065, .025, LMP, 3, .3, 10); fb.next(); fb.tube([s*.42,.5,2.33], [s*.42,.5,2.44], .034, RED, 1); } rb.q(-.4, .4, .72, .94, .016, BLK, 0, { nu: 3, nv: 1 }); },
  fj40({ b, c, fb, rb, h, F, Q, L, T, C, Rf, rect, both, fp, S, sh, n }) {
    // the white bezel: a wide oval with both lamps in it
    fp(F, rect(-.93, .93, .8, 1.06), .02, WHT, 1, { nu: 8 }); fp(F, rect(-.5, .5, .84, 1.02), .032, BLK, 0, { nu: 6 }); for (let i = 0; i < 4; i++) fp(F, rect(-.48, .48, .862+i*.04, .876+i*.04), .044, DRK, 1, { nu: 5, nv: 1 }); fp(F, rect(-.3, .3, .915, .95), .056, WHT, 1, { nu: 3, nv: 1 });
    both((s, l) => { b.next(); b.disc(F, s*.71, .93, .115, .04, SIL, 1, 0, 18); b.next(); b.disc(F, s*.71, .93, .094, .056, LMP, 3, .35, 18); b.next(); b.lathe([[.001,.09],[.05,.07],[.065,0]], AMB, 3, 10, 'y', [s*.83, 1.13, 1.42]); fp(Q, rect(s*.97, s*.83, .76, .98), .03, RED, 0, { nu: 1, nv: 2 }); fp(Q, rect(s*.96, s*.84, .84, .9), .036, WHT, 0, { nu: 1, nv: 1 });
      // a flat step along the sill, bonnet catches and wing mirrors on stalks
      b.next(); b.box(s*.88, .5, .02, .2, .05, 1.2, BLK); for (let i = 0; i < 5; i++) { b.next(); b.box(s*.88, .53, .02+(i-2)*.22, .15, .015, .05, SIL, 1); } h.next(); h.box(s*.6, T(.8, 1.3)[1]+.01, 1.3, .05, .06, .12, BLK); fp(C(s), [[1.86,.12],[1.97,.12],[1.97,.8],[1.86,.8]], .012, GLS, 2, { nu: 1, nv: 3 }); fp(l, rect(-.4, -1.62, 1.03, 1.06), .014, WHT, 1, { nu: 7, nv: 1 }); });
    // roof rack with a rolled tent, a shovel and a light bar
    b.next(); for (const s of [-1, 1]) { b.tube([s*.62,1.99,.3], [s*.62,1.99,-1.5], .024, BLK); for (const z of [.2,-.65,-1.4]) b.tube([s*.62,1.82,z], [s*.62,1.99,z], .02, BLK, 0, 4); } for (const z of [.3,-.3,-.9,-1.5]) b.tube([-.62,1.99,z], [.62,1.99,z], .02, BLK, 0, 4);
    b.next(); b.tube([-.5,2.12,-1.2], [.5,2.12,-1.2], .12, hex('#7f9440'), 0, 12); for (const x of [-.3,.3]) { b.next(); b.tube([x-.03,2.12,-1.2], [x+.03,2.12,-1.2], .128, hex('#7a5a3c'), 0, 12); } b.next(); b.tube([.44,2.03,.1], [.44,2.03,-.85], .018, hex('#c98a4b'), 0, 6); b.next(); b.box(.44, 2.04, .2, .17, .02, .22, SIL, 1);
    for (const x of [-.24, 0]) { b.next(); b.lathe([[.001,0],[.07,0],[.08,.06]], BLK, 0, 10, 'y', [x,1.99,.33]); b.next(); b.disc((a, q) => [a, q, .37], x, 2.06, .07, .012, hex('#ffe9a0'), 3, .4, 10); }
    // winch in the bumper, tow rings, a spare on the back door
    fb.next(); fb.tube([-.2,.72,1.86], [.2,.72,1.86], .075, SIL, 1, 12); for (const s of [-1, 1]) { fb.next(); fb.box(s*.25, .72, 1.86, .07, .18, .18, DRK, 1); fb.next(); fb.tube([s*.5,.6,1.84], [s*.5,.6,1.94], .032, RED, 1); } const sp = b.spare = new Builder(); tyre(sp, .12, 1.12, -1.9, .43, .2); },
  ae86({ b, c, fb, rb, h, F, Q, L, T, C, rect, both, fp, n, wrr, sh, X }) {
    fp(F, rect(-.98, .98, .57, .67), .012, BLK, 0, { nu: 9, nv: 1 }); fp(F, rect(-.42, .42, .6, .612), .022, SIL, 1, { nu: 5, nv: 1 }); b.next(); b.disc(F, 0, .64, .032, .024, RED, 1, .3, 10);
    both((s, l) => { fp(F, rect(s*.7, s*.97, .585, .655), .022, AMB, 3, { nu: 2, nv: 1 }); fp(l, rect(1.8, 1.62, .575, .645), .016, AMB, 3, { nu: 1, nv: 1 });
      // pop-up lamps, wide awake. They sit on the bonnet and leave with it
      const p = T(s*.66, 1.52); h.next(); h.box(p[0], p[1]+.055, 1.53, .3, .15, .2, c, 1); h.next(); h.box(p[0], p[1]+.06, 1.635, .26, .11, .02, BLK); h.next(); h.box(p[0], p[1]+.06, 1.65, .225, .08, .02, LMP, 3);
      fp(Q, rect(s*.98, s*.42, .64, .82), .016, BLK, 0, { nu: 4 }); fp(Q, rect(s*.96, s*.62, .66, .8), .026, RED, 0, { nu: 3 }); fp(Q, rect(s*.6, s*.45, .735, .8), .026, WHT, 0, { nu: 1, nv: 1 }); fp(Q, rect(s*.6, s*.45, .66, .725), .026, AMB, 0, { nu: 1, nv: 1 }); fp(l, rect(1.76, -1.8, .545, .565), .014, WHT, 0, { nu: 12, nv: 1 }); fp(C(s), [[1.76,.2],[1.86,.2],[1.86,.6],[1.8,.6]], .014, BLK, 0, { nu: 1, nv: 2 }); });
    // ducktail, a wiper on the hatch and one fat pipe
    b.next(); b.sheet(steps(-1, 1, 10), [0,1,2,3], (u, v) => { const e = v < 1 ? v : v > 2 ? 3-v : 1; return [u*.74, .955+.012*(1-u*u)+.075*e*(v > 1.5 ? 1 : .35), -1.62-(v/3)*.24]; }, { col: BLK, kind: 1 }); { const p = wrr(-.1, .08), q = wrr(.4, .34); b.next(); b.tube([p[0],p[1]+.02,p[2]-.03], [q[0],q[1]+.03,q[2]-.03], .012, BLK, 0, 4); }
    b.next(); b.lathe([[.001,0],[.055,0],[.062,.18],[.045,.18]], SIL, 1, 12, 'z', [.42,.27,-2.0]); fp(Q, rect(-.36, .36, .66, .8), .014, DRK, 0, { nu: 4 });
    fb.q(-.6, .6, .14, .42, .012, DRK, 0, { nu: 6 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.78, .52, .085, .02, SIL, 1, 0, 14); fb.next(); fb.disc(fb.P, s*.78, .52, .068, .034, hex('#ffd23f'), 3, .35, 14); } fb.q(-1.2, 1.2, .8, .88, .012, WHT, 0, { nu: 10, nv: 1 }); rb.q(-1.2, 1.2, .8, .88, .012, WHT, 0, { nu: 10, nv: 1 }); },
  mr2({ b, c, dk, fb, rb, h, F, Q, L, T, C, rect, both, fp, wrr }) {
    fp(F, rect(-.3, .3, .5, .52), .012, BLK, 0, { nu: 4, nv: 1 }); b.next(); b.disc(F, 0, .555, .042, .02, SIL, 1, .3, 12);
    both((s, l) => { fp(F, [[s*.56,.44],[s*.99,.45],[s*.99,.53],[s*.6,.52]], .016, BLK, 0, { nu: 4 }); fp(F, [[s*.6,.455],[s*.8,.46],[s*.8,.52],[s*.62,.51]], .026, LMP, 3, { nu: 2, nv: 1 }); fp(F, [[s*.82,.46],[s*.98,.465],[s*.98,.52],[s*.82,.518]], .026, AMB, 3, { nu: 2, nv: 1 }); fp(l, [[1.76,.45],[1.56,.47],[1.56,.55],[1.76,.53]], .016, AMB, 3, { nu: 2, nv: 1 });
      // closed pop-up lids, and the big scoops that feed the engine behind the seats
      h.next(); h.patch(T, rect(s*.44, s*.8, 1.62, 1.34), .02, dk, 1, { nu: 3, nv: 3 }); h.next(); h.patch(T, rect(s*.47, s*.77, 1.6, 1.36), .028, c, 1, { nu: 3, nv: 3 }); fp(l, [[-.5,.5],[-.78,.46],[-.78,.78],[-.6,.8]], .018, BLK, 0, { nu: 2, nv: 3 }); for (const y of [.56,.64,.72]) fp(l, rect(-.58, -.77, y-.01, y+.01), .03, c, 1, { nu: 1, nv: 1 });
      fp(Q, rect(s*.98, s*.5, .68, .84), .016, BLK, 0, { nu: 4 }); for (const u of [.6,.76]) { b.next(); b.disc(Q, s*u, .76, .058, .03, RED, 0, .3, 14); } b.next(); b.disc(Q, s*.9, .76, .05, .03, AMB, 0, .3, 12); fp(l, rect(.8, -.42, .29, .33), .018, dk, 1, { nu: 6, nv: 1 }); });
    // slats over the engine
    for (let i = 0; i < 6; i++) { b.next(); b.sheet([-1, 0, 1], [0, 1], (u, v) => { const z = -1.0-i*.085-.06*v, p = T(u*.62, z); return [p[0], p[1]+.012+.03*v, z]; }, { col: BLK, kind: 0, out: 0 }); }
    for (const s of [-1, 1]) { b.next(); b.box(s*.6, 1.02, -1.66, .05, .24, .13, c, 1); } b.next(); b.sheet(steps(-1, 1, 10), [0,1,2,3], (u, v) => { const e = v < 1 ? v : v > 2 ? 3-v : 1; return [u*.8, 1.14+.015*(1-u*u)+(v > 1.4 ? .045 : 0)*e, -1.68+(1.5-v)*.1]; }, { col: c, kind: 1 }); fp(Q, rect(-.44, .44, .7, .82), .014, DRK, 0, { nu: 5 });
    for (const x of [-.36,.36]) { b.next(); b.lathe([[.001,0],[.045,0],[.052,.16],[.036,.16]], SIL, 1, 12, 'z', [x,.27,-1.98]); }
    fb.next(); fb.patch(fb.P, [[-.42,.16],[.42,.16],[.36,.6],[-.36,.6]], .012, BLK, 0, { nu: 6 }); for (const s of [-1, 1]) { fb.next(); fb.patch(fb.P, [[s*.6,.2],[s*1.0,.22],[s*1.0,.56],[s*.66,.62]], .012, BLK, 0, { nu: 3 }); fb.next(); fb.disc(fb.P, s*.84, .4, .045, .022, LMP, 3, .3, 10); } rb.q(-.7, .7, .02, .28, .012, BLK, 0, { nu: 7 }); },
  focus({ b, c, dk, fb, rb, F, Q, L, rect, both, fp, C, Rf, n, wrr }) {
    fp(F, rect(-.42, .42, .575, .6), .012, BLK, 0, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, .655, .05, .022, SIL, 1, .3, 14);
    both((s, l) => { fp(F, [[s*.55,.55],[s*.99,.58],[s*.99,.72],[s*.72,.68]], .018, BLK, 0, { nu: 4 }); fp(F, [[s*.63,.575],[s*.98,.6],[s*.98,.7],[s*.76,.67]], .028, LMP, 3, { nu: 4 }); fp(l, [[1.79,.58],[1.5,.69],[1.3,.835],[1.79,.71]], .018, LMP, 3, { nu: 4 }); fp(l, [[1.55,.67],[1.44,.72],[1.3,.83],[1.48,.785]], .026, AMB, 3, { nu: 1, nv: 1 });
      const f = C(s); fp(f, [[n-.3,.04],[n-.01,.02],[n-.01,.86],[n-.16,.82]], .02, RED, 0, { nu: 2, nv: 5 }); fp((u, t) => wrr(u, t), [[s*.84,.04],[s*.995,.03],[s*.995,.86],[s*.88,.84]], .02, RED, 0, { nu: 1, nv: 5 }); fp((u, t) => wrr(u, t), [[s*.86,.34],[s*.99,.34],[s*.99,.5],[s*.87,.5]], .027, WHT, 0, { nu: 1, nv: 1 }); fp(l, rect(.86, -.98, .44, .47), .016, dk, 1, { nu: 7, nv: 1 }); });
    { const p = C(1)(n, 1); b.next(); b.sheet([-1,-.6,0,.6,1], [0,.25,.7,1,1.3], (u, v) => [u*.6, p[1]+.035+.03*Math.min(1,v)-(v > 1 ? (v-1)*.14 : 0), p[2]+.16-.42*Math.min(1,v)], { col: c, kind: 1 }); b.next(); b.box(0, p[1]+.02, p[2]-.2, .32, .02, .03, RED); }
    fp(Q, rect(-.3, .3, .9, .925), .02, SIL, 1, { nu: 4, nv: 1 }); b.next(); b.disc(Q, 0, .985, .045, .02, SIL, 1, .3, 12);
    fb.next(); fb.patch(fb.P, [[-.42,.14],[.42,.14],[.6,.86],[-.6,.86]], .012, SIL, 1, { nu: 7 }); fb.next(); fb.patch(fb.P, [[-.38,.18],[.38,.18],[.555,.82],[-.555,.82]], .018, BLK, 0, { nu: 7 }); for (const v of [.36,.52,.68]) fb.q(-.42-(v-.3)*.25, .42+(v-.3)*.25, v-.03, v+.03, .026, DRK, 1, { nu: 6, nv: 1 }); for (const s of [-1, 1]) { fb.next(); fb.patch(fb.P, [[s*.72,.2],[s*1.02,.22],[s*1.02,.7],[s*.8,.52]], .012, BLK, 0, { nu: 3 }); fb.next(); fb.disc(fb.P, s*.89, .38, .045, .02, LMP, 3, .3, 10); } rb.q(-.7, .7, .02, .32, .014, BLK, 0, { nu: 7 }); },
  f150({ b, c, fb, rb, F, Q, L, rect, both, fp, C, sh }) {
    fp(F, rect(-.6, .6, .8, 1.09), .035, SIL, 1, { nu: 7, nv: 1 }); fp(F, rect(-.555, .555, .83, 1.06), .045, BLK, 0, { nu: 7, nv: 1 }); for (let i = 0; i < 3; i++) fp(F, rect(-.555, .555, .855+i*.075, .89+i*.075), .062, SIL, 1, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, .945, .085, .072, hex('#24509a'), 1, .3, 16);
    both((s, l) => { fp(F, rect(s*.64, s*.985, .8, 1.09), .03, SIL, 1); fp(F, rect(s*.665, s*.965, .825, 1.065), .042, LMP, 3); fp(F, rect(s*.72, s*.91, .87, 1.02), .05, SIL, 1, { nu: 2 }); fp(F, rect(s*.75, s*.88, .895, .995), .058, LMP, 3, { nu: 2 }); fp(l, rect(2.18, 1.98, .84, 1.06), .022, AMB, 3, { nu: 2, nv: 1 }); fp(Q, rect(s*.99, s*.82, .78, 1.18), .03, RED, 0, { nu: 1, nv: 2 }); fp(Q, rect(s*.98, s*.83, .87, .95), .036, WHT, 0, { nu: 1, nv: 1 });
      b.next(); b.box(s*1.0, .43, .15, .2, .06, 1.7, DRK); b.next(); b.box(s*1.0, .465, .15, .14, .02, 1.6, SIL, 1); fp(l, rect(.95, -.7, .64, .68), .018, SIL, 1, { nu: 7, nv: 1 }); fp(l, rect(1.02, .8, 1.0, 1.06), .02, SIL, 1, { nu: 1, nv: 1 }); });
    fp(Q, rect(-.78, .78, .76, 1.16), .012, c, 1, { nu: 3 }); fp(Q, rect(-.6, .6, .96, 1.0), .02, SIL, 1, { nu: 3, nv: 1 }); fp(Q, rect(-.11, .11, 1.06, 1.12), .02, BLK, 0, { nu: 1, nv: 1 }); b.next(); b.box(0, 1.34, -.94, 1.5, .26, .36, SIL, 1); b.next(); b.box(0, 1.475, -.94, 1.52, .02, .38, WHT, 1); b.next(); b.box(0, 1.4, -1.13, .16, .06, .02, BLK);
    fb.q(-.62, .62, .12, .42, .014, BLK, 0, { nu: 6 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.8, .36, .07, .02, LMP, 3, .3, 10); fb.next(); fb.tube([s*.42,.5,2.3], [s*.42,.5,2.42], .035, RED, 1); } rb.q(-.4, .4, .72, .94, .016, BLK, 0, { nu: 3, nv: 1 }); },
  crownvic({ b, c, fb, rb, F, Q, L, T, rect, both, fp, C, zr }) {
    fp(F, rect(-.42, .42, .57, .74), .025, SIL, 1, { nu: 6, nv: 1 }); fp(F, rect(-.39, .39, .59, .72), .033, BLK, 0, { nu: 6, nv: 1 }); for (let i = -6; i <= 6; i++) fp(F, rect(i*.058-.01, i*.058+.01, .595, .715), .044, SIL, 1, { nu: 1, nv: 1 }); b.next(); b.disc(F, 0, .655, .05, .05, hex('#24509a'), 1, .3, 14);
    both((s, l) => { fp(F, rect(s*.46, s*.99, .58, .74), .02, SIL, 1, { nu: 4 }); fp(F, rect(s*.48, s*.985, .6, .72), .03, LMP, 3, { nu: 4 }); fp(l, rect(2.14, 1.84, .6, .72), .02, AMB, 3, { nu: 2, nv: 1 }); fp(Q, rect(s*.99, s*.42, .62, .8), .026, RED, 0, { nu: 4 }); fp(Q, rect(s*.58, s*.44, .64, .78), .033, WHT, 0, { nu: 1, nv: 1 }); fp(l, rect(-1.98, -2.18, .62, .8), .02, RED, 0, { nu: 1, nv: 1 }); fp(l, [[1.0,.5],[-1.0,.5],[-1.0,.545],[1.0,.545]], .018, BLK, 0, { nu: 7, nv: 1 }); });
    fp(Q, rect(-.4, .4, .62, .8), .014, SIL, 1, { nu: 4 }); b.next(); const p = C(1)(.1, .16); b.tube(p, [p[0]+.1,p[1]+.06,p[2]+.06], .02, SIL, 1); b.next(); b.lathe([[.001,-.07],[.05,-.06],[.085,.05]], SIL, 1, 12, 'y', [p[0]+.13,p[1]+.1,p[2]+.1]); b.next(); b.blob(p[0]+.13, p[1]+.15, p[2]+.1, .08, .02, .08, LMP, 3, 10, 5);
    b.next(); b.box(0, 1.475, -.34, .98, .07, .2, BLK); for (const s of [-1, 1]) { b.next(); b.box(s*.27, 1.55, -.34, .42, .1, .17, hex(s > 0 ? '#e02b22' : '#2c82e8'), 3); } b.next(); b.box(0, 1.55, -.34, .1, .1, .17, WHT, 3);
    fb.q(-.6, .6, .1, .38, .014, BLK, 0, { nu: 6 }); fb.q(-1.3, 1.3, .62, .72, .014, BLK, 0, { nu: 10, nv: 1 }); for (const s of [-1, 1]) { fb.next(); fb.box(s*.3, .56, 2.42, .09, .5, .08, BLK); fb.box(s*.3, .4, 2.36, .07, .07, .16, BLK); } fb.next(); fb.pipe([[-.62,.44,2.38],[-.5,.44,2.45],[.5,.44,2.45],[.62,.44,2.38]], .035, BLK, 0, 7); fb.tube([-.42,.72,2.45], [.42,.72,2.45], .035, BLK, 0, 7); rb.q(-1.3, 1.3, .62, .72, .014, BLK, 0, { nu: 10, nv: 1 }); },
  supra({ b, c, dk, fb, rb, F, Q, L, rect, both, fp, C, n }) {
    both((s, l) => { // three round lamps behind a smooth cover
      fp(F, [[s*.5,.47],[s*.99,.48],[s*.99,.6],[s*.56,.585]], .014, BLK, 0, { nu: 5 }); for (const [u, q] of [[.62,.04],[.78,.048],[.93,.036]]) { b.next(); b.disc(F, s*u, .532, q, .03, LMP, 3, .3, 12); } fp(l, [[1.86,.5],[1.55,.58],[1.4,.7],[1.86,.6]], .016, LMP, 3, { nu: 3 }); fp(l, [[1.5,.44],[1.4,.44],[1.4,.49],[1.5,.49]], .016, AMB, 3, { nu: 1, nv: 1 });
      for (const u of [.56,.72,.88]) { b.next(); b.disc(Q, s*u, .76, .062, .016, BLK, 0, 0, 14); b.next(); b.disc(Q, s*u, .76, .05, .028, u > .8 ? AMB : RED, 0, .3, 14); } fp(l, [[-.66,.52],[-.98,.5],[-.98,.68],[-.78,.72]], .016, BLK, 0, { nu: 2 }); fp(l, rect(.95, -.9, .26, .31), .018, dk, 1, { nu: 7, nv: 1 });
      b.next(); b.sheet([0,1,2,3], steps(0, 1, 4), (u, v) => { const e = u < 1 ? u : u > 2 ? 3-u : 1; return [s*(.7+e*.05), .93+v*.42, -1.62-.18*v+(u-1.5)*.09]; }, { col: c, kind: 1 }); });
    b.next(); b.sheet(steps(-1, 1, 10), [0,1,2,3], (u, v) => { const e = v < 1 ? v : v > 2 ? 3-v : 1; return [u*.8, 1.34+.05*(1-u*u)+(v > 1.4 ? .035 : -.01)*e, -1.8+(v-1.5)*.13]; }, { col: c, kind: 1 });
    fp(Q, rect(-.46, .46, .7, .82), .012, BLK, 0, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, .56, .04, .018, SIL, 1, .3, 12); b.next(); b.lathe([[.001,0],[.085,0],[.09,.2],[.075,.2],[.07,.04]], SIL, 1, 14, 'z', [-.5,.3,-2.12]);
    fb.next(); fb.patch(fb.P, [[-.4,.16],[.4,.16],[.5,.84],[-.5,.84]], .012, BLK, 0, { nu: 7 }); for (const s of [-1, 1]) { fb.next(); fb.patch(fb.P, [[s*.62,.2],[s*1.02,.22],[s*1.0,.7],[s*.66,.8]], .012, BLK, 0, { nu: 3 }); } for (const v of [.4,.62]) fb.q(-.44, .44, v-.03, v+.03, .02, DRK, 1, { nu: 6, nv: 1 }); rb.q(-.8, .8, .02, .26, .012, BLK, 0, { nu: 8 }); },
  prius({ b, c, dk, fb, rb, F, Q, L, rect, both, fp, C, Rf, n, wrr }) {
    fp(F, rect(-.36, .36, .6, .63), .012, BLK, 0, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, .655, .055, .024, hex('#2c6fc0'), 1, .3, 14); b.next(); b.disc(F, 0, .655, .035, .034, SIL, 1, .3, 12);
    both((s, l) => { fp(F, [[s*.6,.54],[s*.99,.56],[s*.99,.71],[s*.68,.68]], .016, SIL, 1, { nu: 4 }); fp(F, [[s*.65,.565],[s*.98,.58],[s*.98,.695],[s*.71,.665]], .026, LMP, 3, { nu: 4 }); fp(l, [[1.79,.56],[1.5,.68],[1.26,.86],[1.79,.7]], .016, LMP, 3, { nu: 4 }); fp(l, [[1.46,.7],[1.36,.75],[1.26,.85],[1.4,.8]], .024, AMB, 3, { nu: 1, nv: 1 });
      const f = C(s); fp(f, [[n-.24,.02],[n-.01,.0],[n-.01,.5],[n-.12,.5]], .018, RED, 0, { nu: 2, nv: 4 }); fp(Q, rect(s*.99, s*.76, .8, 1.08), .026, RED, 0, { nu: 2, nv: 3 }); fp(Q, rect(s*.97, s*.78, .9, .97), .034, WHT, 0, { nu: 1, nv: 1 }); fp(l, rect(.95, -.95, .4, .44), .016, dk, 1, { nu: 7, nv: 1 }); });
    // sun panels on the roof and a lip across the hatch
    fp(Rf, rect(-.62, .62, 1.9, 2.72), .01, hex('#1b2c52'), 1, { nu: 6, nv: 5 }); for (const u of [-.31, 0, .31]) fp(Rf, rect(u-.012, u+.012, 1.92, 2.7), .016, SIL, 0, { nu: 1, nv: 5 }); for (const k of [2.16, 2.44]) fp(Rf, rect(-.6, .6, k-.012, k+.012), .016, SIL, 0, { nu: 6, nv: 1 });
    fp((u, t) => wrr(u, t), rect(-.94, .94, .1, .2), .03, c, 1, { nu: 8, nv: 1 }); fp(Q, rect(-.34, .34, .84, .88), .022, SIL, 1, { nu: 4, nv: 1 }); b.next(); b.disc(Q, 0, .98, .045, .02, hex('#2c6fc0'), 1, .3, 12);
    fb.q(-.6, .6, .1, .5, .012, BLK, 0, { nu: 7 }); for (const v of [.24,.38]) fb.q(-.58, .58, v-.02, v+.02, .02, DRK, 1, { nu: 7, nv: 1 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.86, .36, .055, .018, LMP, 3, .3, 10); } rb.q(-.7, .7, .02, .3, .014, BLK, 0, { nu: 7 }); },
  mustang({ b, c, fb, rb, h, F, Q, L, T, C, Rf, rect, both, fp, n, zc, wrr }) {
    // the wide black mouth, a running horse of a badge and one round lamp each side
    fp(F, rect(-.72, .72, .56, .82), .012, SIL, 1, { nu: 8 }); fp(F, rect(-.69, .69, .58, .8), .02, BLK, 0, { nu: 8 }); fp(F, rect(-.6, .6, .68, .7), .032, SIL, 1, { nu: 7, nv: 1 }); fp(F, [[-.14,.66],[.12,.655],[.16,.735],[-.1,.72]], .045, SIL, 1, { nu: 3, nv: 1 }); for (const s of [-1, 1]) { b.next(); b.disc(F, s*.52, .69, .055, .045, LMP, 3, .3, 12); }
    both((s, l) => { b.next(); b.disc(F, s*.86, .69, .105, .03, SIL, 1, 0, 18); b.next(); b.disc(F, s*.86, .69, .085, .045, LMP, 3, .35, 18); fp(l, rect(1.98, 1.82, .6, .68), .018, AMB, 3, { nu: 1, nv: 1 }); for (const u of [.52,.66,.8]) fp(Q, rect(s*(u-.045), s*(u+.045), .66, .84), .026, RED, 0, { nu: 1, nv: 2 });
      fp(l, [[-.62,.72],[-1.0,.8],[-1.0,.88],[-.7,.88]], .022, BLK, 0, { nu: 2 }); fp(l, [[.62,.62],[-.6,.6],[-.6,.625],[.62,.645]], .018, SIL, 1, { nu: 6, nv: 1 }); fp(l, rect(.95, -.85, .34, .4), .018, WHT, 0, { nu: 7, nv: 1 }); fp(l, rect(.95, -.85, .42, .435), .018, WHT, 0, { nu: 7, nv: 1 }); const f = C(s); for (let i = 0; i < 4; i++) fp(f, [[1.56+i*.1,.2],[1.6+i*.1,.2],[1.6+i*.09,.66-i*.1],[1.56+i*.09,.7-i*.1]], .02, BLK, 0, { nu: 1, nv: 2 }); });
    // two stripes from nose to tail
    const WH = hex('#fbf7ec'); for (const s of [-1, 1]) { h.next(); h.patch(T, rect(s*.08, s*.27, 1.98, zc+.02), .02, WH, 1, { nu: 2, nv: 8 }); fp(Rf, rect(s*.1, s*.34, .06, n-.06), .008, WH, 1, { nu: 2, nv: 8 }); fp((u, z) => T(u, z), rect(s*.08, s*.27, -1.66, -1.98), .012, WH, 1, { nu: 2, nv: 3 }); }
    b.next(); b.disc(Q, 0, .75, .075, .024, SIL, 1, .2, 14); for (let i = 0; i < 5; i++) fp((u, t) => wrr(u, t), rect(-.8, .8, .14+i*.16, .2+i*.16), .035, BLK, 0, { nu: 5, nv: 1 }); for (const s of [-1, 1]) { b.next(); b.lathe([[.001,0],[.045,0],[.05,.16],[.035,.16]], SIL, 1, 10, 'z', [s*.55,.33,-2.16]); rb.next(); rb.tube([s*.4,.42,-2.14], [s*.4,.66,-2.15], .025, SIL, 1); fb.next(); fb.tube([s*.4,.42,2.15], [s*.4,.66,2.16], .025, SIL, 1); } },
  bronco({ b, c, fb, rb, h, F, Q, L, C, Rf, T, rect, both, fp, n }) {
    // one wide grille bar holding both round lamps
    fp(F, rect(-.98, .98, .78, 1.06), .02, BLK, 0, { nu: 9 }); fp(F, rect(-.62, .62, .885, .955), .035, WHT, 1, { nu: 6, nv: 1 }); for (let i = -5; i <= 5; i++) { fp(F, rect(i*.105-.012, i*.105+.012, .8, .87), .032, DRK, 1, { nu: 1, nv: 1 }); fp(F, rect(i*.105-.012, i*.105+.012, .97, 1.04), .032, DRK, 1, { nu: 1, nv: 1 }); }
    both((s, l) => { b.next(); b.disc(F, s*.78, .92, .125, .035, WHT, 1, 0, 20); b.next(); b.disc(F, s*.78, .92, .1, .05, LMP, 3, .35, 18); fp(F, rect(s*.68, s*.88, .908, .932), .085, WHT, 3, { nu: 1, nv: 1 }); fp(l, rect(1.86, 1.72, .84, 1.0), .018, AMB, 3, { nu: 1, nv: 1 }); fp(Q, rect(s*.98, s*.82, .8, 1.12), .026, RED, 0, { nu: 1, nv: 2 }); fp(Q, rect(s*.95, s*.85, .9, 1.0), .034, WHT, 0, { nu: 1, nv: 1 });
      b.next(); b.box(s*.98, .48, .02, .16, .07, 1.5, BLK); fp(l, [[.74,.78],[-1.86,.86],[-1.86,.93],[.74,.85]], .012, WHT, 1, { nu: 9, nv: 1 }); fp(l, [[.74,.72],[-1.86,.8],[-1.86,.83],[.74,.75]], .012, hex('#ff8424'), 1, { nu: 9, nv: 1 }); h.next(); h.box(s*.62, T(.7, 1.74)[1]+.05, 1.72, .05, .09, .16, BLK);
      b.next(); b.tube([s*.72,1.94,.4], [s*.72,1.94,-1.7], .028, BLK); for (const z of [.35,-.65,-1.65]) b.tube([s*.72,1.8,z], [s*.72,1.94,z], .022, BLK, 0, 4); });
    b.next(); b.box(0, 1.98, .56, 1.3, .1, .09, BLK); for (let i = -4; i <= 4; i++) { b.next(); b.box(i*.14, 1.98, .61, .1, .06, .02, hex('#ffe9a0'), 3); } b.next(); b.box(0, 2.0, -.9, 1.1, .1, .75, hex('#7a5a3c')); for (const z of [-.65,-1.15]) { b.next(); b.box(0, 2.06, z, 1.12, .02, .06, hex('#e02b22')); }
    fb.q(-.5, .5, .16, .5, .014, DRK, 0, { nu: 5 }); for (const s of [-1, 1]) { fb.next(); fb.box(s*.72, .62, 2.09, .16, .12, .05, hex('#ffe9a0'), 3); fb.next(); fb.tube([s*.4,.54,2.06], [s*.4,.54,2.18], .032, RED, 1); } fb.next(); fb.box(0, .74, 2.02, .8, .1, .1, BLK); const sp = b.spare = new Builder(); tyre(sp, .1, 1.12, -2.08, .44, .24); },
  explorer({ b, c, fb, rb, F, Q, L, rect, both, fp, C, sh }) {
    fp(F, rect(-.52, .52, .76, .93), .018, SIL, 1, { nu: 6 }); fp(F, rect(-.49, .49, .78, .91), .026, BLK, 0, { nu: 6 }); for (const y of [.815,.845,.875]) fp(F, rect(-.48, .48, y-.006, y+.006), .036, SIL, 1, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, .845, .07, .05, hex('#24509a'), 1, .3, 14);
    both((s, l) => { fp(F, rect(s*.56, s*.97, .77, .93), .02, SIL, 1); fp(F, rect(s*.585, s*.95, .785, .915), .03, LMP, 3); fp(l, rect(1.98, 1.78, .78, .92), .018, AMB, 3, { nu: 2, nv: 1 }); fp(Q, rect(s*.99, s*.8, .8, 1.08), .028, RED, 0, { nu: 1, nv: 2 }); fp(Q, rect(s*.97, s*.82, .88, .95), .035, WHT, 0, { nu: 1, nv: 1 }); fp(l, rect(-1.88, -2.04, .8, 1.08), .018, RED, 0, { nu: 1, nv: 2 }); fp(l, rect(1.7, -1.8, .665, .69), .016, SIL, 1, { nu: 12, nv: 1 });
      b.next(); b.tube([s*.62,1.78,.1], [s*.62,1.78,-1.75], .022, SIL, 1); for (const z of [.05,-.8,-1.7]) b.tube([s*.62,1.69,z], [s*.62,1.78,z], .02, SIL, 1, 4); b.next(); b.box(s*.95, .44, .02, .14, .05, 1.6, BLK); });
    // a kayak on the roof: this one was on its way to the lake
    for (const z of [-.35,-1.35]) { b.next(); b.tube([-.62,1.79,z], [.62,1.79,z], .022, SIL, 1); } b.next(); b.sheet(steps(0, 1, 12), steps(0, 1, 12), (t, a) => { const w = Math.sin(Math.PI*Math.min(1, Math.max(0, t)))**.6, q = a*TAU; return [.1+Math.cos(q)*.27*w, 1.9+Math.sin(q)*.14*w+.1*(2*t-1)**2, 1.05-t*3.0]; }, { col: hex('#ff8424'), kind: 1 }); b.next(); b.blob(.1, 2.01, -.4, .13, .05, .34, BLK, 0, 12, 6);
    fp(Q, rect(-.42, .42, .9, .94), .024, SIL, 1, { nu: 4, nv: 1 }); fb.q(-.5, .5, .1, .42, .012, BLK, 0, { nu: 6 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.76, .4, .06, .018, LMP, 3, .3, 10); } fb.q(-1.2, 1.2, .8, .9, .012, BLK, 0, { nu: 10, nv: 1 }); rb.q(-1.2, 1.2, .8, .92, .012, BLK, 0, { nu: 10, nv: 1 }); },
  transit({ b, c, fb, rb, F, Q, L, T, rect, both, fp, C, Rf, sh, n }) {
    fp(F, [[-.6,.72],[.6,.72],[.68,.9],[-.68,.9]], .016, BLK, 0, { nu: 7 }); for (const y of [.77,.82,.87]) fp(F, rect(-.6, .6, y-.01, y+.01), .028, SIL, 1, { nu: 6, nv: 1 }); b.next(); b.disc(F, 0, .82, .08, .04, hex('#24509a'), 1, .3, 14);
    both((s, l) => { fp(F, [[s*.68,.7],[s*.99,.72],[s*.99,.96],[s*.76,.94]], .018, BLK, 0, { nu: 3 }); fp(F, [[s*.72,.73],[s*.98,.745],[s*.98,.94],[s*.79,.92]], .028, LMP, 3, { nu: 3 }); fp(l, [[2.18,.74],[1.92,.84],[1.78,1.04],[2.18,.94]], .018, LMP, 3, { nu: 3 }); fp(l, rect(1.72, 1.6, .86, .92), .018, AMB, 3, { nu: 1, nv: 1 }); fp(Q, rect(s*.99, s*.86, .74, 1.24), .026, RED, 0, { nu: 1, nv: 3 }); fp(Q, rect(s*.98, s*.87, .9, 1.0), .034, AMB, 0, { nu: 1, nv: 1 });
      fp(l, rect(-.98, -2.3, 1.0, 1.03), .016, DRK, 0, { nu: 6, nv: 1 }); fp(l, rect(.26, -1.0, .52, .56), .016, BLK, 0, { nu: 6, nv: 1 });
      // big friendly parcel on the side
      const f = C(s), K = hex('#e0a860'); fp(f, [[1.32,.12],[2.62,.12],[2.62,.8],[1.32,.8]], .012, hex('#fbf7ec'), 1, { nu: 8, nv: 4 }); fp(f, [[1.6,.2],[2.3,.2],[2.3,.7],[1.6,.7]], .02, K, 0, { nu: 6, nv: 3 }); fp(f, [[1.89,.2],[2.01,.2],[2.01,.7],[1.89,.7]], .028, RED, 0, { nu: 1, nv: 3 }); fp(f, [[1.6,.42],[2.3,.42],[2.3,.5],[1.6,.5]], .028, RED, 0, { nu: 6, nv: 1 }); b.next(); b.blob(...f(1.88, .76), .05, .06, .1, RED, 0, 8, 5); b.next(); b.blob(...f(2.02, .76), .05, .06, .1, RED, 0, 8, 5); });
    fp(Q, rect(-.012, .012, .66, 1.28), .014, BLK, 0, { nu: 1, nv: 3 }); b.next(); b.box(.14, 1.0, -2.44, .06, .18, .04, BLK); fp(Rf, rect(-.5, .5, 1.5, 1.8), .02, WHT, 0, { nu: 4, nv: 2 });
    fb.q(-.62, .62, .1, .5, .014, DRK, 0, { nu: 6 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.86, .4, .065, .02, LMP, 3, .3, 10); } rb.q(-.6, .6, .55, .92, .014, DRK, 0, { nu: 5, nv: 1 }); },
  modelt({ b, c, fb, rb, h, F, Q, L, T, C, Rf, rect, both, fp, S, sh, n, zc }) {
    // brass radiator with a black core, a cap on top and a crank below
    const BR = hex('#e9b43c'); b.next(); b.box(0, .97, 1.53, .74, .66, .07, BR, 1); b.next(); b.box(0, .95, 1.572, .58, .5, .02, BLK); for (let i = -4; i <= 4; i++) { b.next(); b.box(i*.06, .95, 1.586, .012, .48, .01, DRK, 1); } b.next(); b.lathe([[.001,.1],[.045,.09],[.05,.03],[.07,0]], BR, 1, 10, 'y', [0,1.3,1.53]); b.next(); b.pipe([[0,.62,1.56],[0,.62,1.7],[.1,.62,1.7],[.1,.62,1.77]], .016, SIL, 1, 6);
    // the frame and its two long black boards
    b.next(); for (const s of [-1, 1]) b.box(s*.26, .58, 0, .08, .1, 3.1, BLK);
    both((s, l) => { b.next(); b.lathe([[.001,-.13],[.07,-.12],[.13,-.02],[.145,.05],[.13,.055]], BR, 1, 16, 'z', [s*.52,1.06,1.5]); b.next(); b.disc((a, q) => [a, q, 1.555], s*.52, 1.06, .115, .006, LMP, 3, .3, 16); b.next(); b.tube([s*.52,.93,1.48], [s*.44,.66,1.4], .022, BLK); b.next(); b.box(s*.76, 1.24, .5, .1, .15, .1, BR, 1); b.next(); b.box(s*.76, 1.24, .555, .07, .09, .02, LMP, 3); b.next(); b.lathe([[.06,0],[.02,.07]], BR, 1, 8, 'y', [s*.76,1.32,.5]);
      const wing = (z, a0, a1) => { const k = b.ctr; b.ctr = [s*.78, S.wr, z]; b.next(); b.sheet(steps(a0, a1, 12), [0,.12,.5,.88,1], (a, v) => { const r = .6+.035*Math.sin(Math.PI*v); return [s*(.62+.27*v), S.wr+Math.sin(a)*r, z+Math.cos(a)*r]; }, { col: BLK, kind: 1 }); b.ctr = k; }; wing(S.wz[0], .5, 2.75); wing(S.wz[1], .35, 2.7); b.next(); b.box(s*.76, .5, .03, .28, .045, 1.3, BLK, 1); for (let i = 0; i < 5; i++) { b.next(); b.box(s*.76, .528, (i-2)*.22, .2, .012, .04, BR, 1); }
      for (let i = 0; i < 5; i++) fp(l, rect(1.34-i*.13, 1.29-i*.13, .86, 1.08), .012, BLK, 0, { nu: 1, nv: 2 }); fp(l, rect(.44, -1.5, .98, 1.0), .014, BR, 1, { nu: 9, nv: 1 }); fp(Q, rect(s*.93, s*.72, .74, .88), .03, RED, 0, { nu: 1, nv: 1 }); });
    // bulb horn by the driver, a wicker hamper on the back
    { const p = C(1)(.1, .16); b.next(); b.lathe([[.02,-.12],[.03,0],[.1,.12]], BR, 1, 12, 'z', [p[0]+.12,p[1]+.02,p[2]+.1]); b.next(); b.blob(p[0]+.12, p[1]+.02, p[2]-.08, .06, .06, .07, BLK, 0, 10, 7); } b.next(); b.box(0, .98, -1.76, .84, .34, .26, hex('#c98a4b')); for (const x of [-.24,.24]) { b.next(); b.box(x, .98, -1.76, .06, .36, .275, hex('#7a4a28')); } b.next(); b.box(0, 1.16, -1.76, .88, .04, .3, hex('#e0a860'));
    fb.next(); fb.tube([-.78,.56,1.8], [.78,.56,1.8], .045, BR, 1, 10); for (const s of [-1, 1]) { fb.next(); fb.tube([s*.26,.56,1.8], [s*.26,.58,1.45], .03, BLK); fb.next(); fb.blob(s*.78, .56, 1.8, .06, .06, .06, BR, 1, 10, 7); rb.next(); rb.tube([s*.3,.56,-1.92], [s*.3,.58,-1.5], .03, BLK); } rb.next(); rb.tube([-.7,.56,-1.92], [.7,.56,-1.92], .045, BR, 1, 10); },
  gt40({ b, c, fb, rb, h, F, Q, L, T, C, Rf, rect, both, fp, n, zc, zr, wrr }) {
    const light = c[0]+c[1]+c[2] > 2.3, ST = hex(light ? '#24509a' : '#fbf7ec'), nose = 1.86;
    both((s, l) => { // long lamps under clear covers, running back up the wings
      fp(F, [[s*.52,.355],[s*.97,.36],[s*.97,.45],[s*.58,.44]], .014, BLK, 0, { nu: 4 }); for (const u of [.68,.86]) { b.next(); b.disc(F, s*u, .403, .036, .03, LMP, 3, .3, 12); } fp(l, [[1.8,.38],[1.5,.5],[1.42,.6],[1.8,.45]], .014, LMP, 3, { nu: 3 });
      // two nostrils on the nose, scoops on the hips, a row of cooling slots
      h.next(); h.patch(T, [[s*.18,1.5],[s*.6,1.42],[s*.56,1.16],[s*.2,1.2]], .014, BLK, 0, { nu: 3, nv: 3 }); fp(l, [[-.5,.4],[-.72,.36],[-.72,.62],[-.58,.66]], .018, BLK, 0, { nu: 2, nv: 2 }); fp((u, z) => T(u, z), [[s*.82,-.84],[s*.97,-.84],[s*.97,-1.02],[s*.86,-1.02]], .02, BLK, 0, { nu: 2, nv: 2 }); for (let i = 0; i < 3; i++) fp(l, rect(.72-i*.09, .67-i*.09, .5, .62), .014, BLK, 0, { nu: 1, nv: 1 });
      for (const u of [.62,.82]) { b.next(); b.disc(Q, s*u, .61, .058, .016, SIL, 1, 0, 14); b.next(); b.disc(Q, s*u, .61, .045, .028, RED, 0, .3, 14); } fp(l, rect(.7, -.7, .245, .3), .016, ST, 1, { nu: 6, nv: 1 });
      b.next(); b.lathe([[.001,0],[.05,0],[.058,.26],[.04,.26]], SIL, 1, 12, 'z', [s*.12,.5,-2.16]); });
    // one wide stripe, nose to tail
    h.next(); h.patch(T, rect(-.16, .16, nose, zc+.02), .016, ST, 1, { nu: 3, nv: 9 }); fp(Rf, rect(-.2, .2, .06, n-.04), .008, ST, 1, { nu: 3, nv: 8 }); fp((u, z) => T(u, z), rect(-.16, .16, zr-.02, -1.86), .012, ST, 1, { nu: 3, nv: 3 }); for (let i = 0; i < 5; i++) fp((u, t) => wrr(u, t), rect(-.7, .7, .12+i*.16, .19+i*.16), .03, BLK, 0, { nu: 5, nv: 1 });
    fp(Q, rect(-.5, .5, .52, .68), .012, BLK, 0, { nu: 5 }); b.next(); b.sheet(steps(-1, 1, 10), [0,1,2], (u, v) => [u*.76, .77+[0,.06,0][v]+.01*(1-u*u), -1.86-v*.05], { col: c, kind: 1 });
    fb.next(); fb.patch(fb.P, [[-.4,.2],[.4,.2],[.46,.95],[-.46,.95]], .012, BLK, 0, { nu: 7 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.74, .6, .05, .022, hex('#ffd23f'), 3, .35, 12); } rb.q(-.7, .7, .05, .4, .014, BLK, 0, { nu: 7 }); },
  maverick({ b, c, fb, rb, F, Q, L, rect, both, fp, C, zr, sh }) {
    fp(F, rect(-.98, .98, .74, .97), .016, BLK, 0, { nu: 10 }); fp(F, rect(-.6, .6, .835, .88), .034, SIL, 1, { nu: 7, nv: 1 }); for (const y of [.785,.925]) fp(F, rect(-.6, .6, y-.01, y+.01), .028, DRK, 1, { nu: 7, nv: 1 }); b.next(); b.disc(F, 0, .857, .075, .048, hex('#24509a'), 1, .3, 14);
    both((s, l) => { fp(F, rect(s*.64, s*.97, .915, .955), .032, LMP, 3, { nu: 4, nv: 1 }); fp(F, rect(s*.64, s*.71, .76, .915), .032, LMP, 3, { nu: 1, nv: 2 }); fp(F, rect(s*.64, s*.97, .76, .8), .032, LMP, 3, { nu: 4, nv: 1 }); fp(F, rect(s*.75, s*.95, .82, .895), .032, SIL, 1, { nu: 3, nv: 1 }); fp(l, rect(1.95, 1.76, .77, .94), .018, AMB, 3, { nu: 2, nv: 1 }); fp(Q, rect(s*.99, s*.83, .78, 1.09), .028, RED, 0, { nu: 1, nv: 3 }); fp(Q, rect(s*.98, s*.84, .88, .95), .034, WHT, 0, { nu: 1, nv: 1 });
      b.next(); b.tube([C(s)(.5,1)[0]*.92,1.7,.05], [C(s)(1.7,1)[0]*.92,1.69,-.72], .02, SIL, 1); for (const k of [.55,1.6]) { const p = C(s)(k,1); b.next(); b.tube([p[0]*.92,p[1]-.01,p[2]], [p[0]*.92,p[1]+.06,p[2]], .018, SIL, 1, 4); } fp(l, rect(.9, -.98, .6, .635), .018, c, 1, { nu: 7, nv: 1 }); });
    fp(Q, rect(-.7, .7, .76, 1.08), .012, c, 1, { nu: 3 }); fp(Q, rect(-.5, .5, .87, .95), .02, DRK, 0, { nu: 3, nv: 1 }); fp(Q, rect(-.1, .1, 1.0, 1.05), .02, BLK, 0, { nu: 1, nv: 1 });
    // a good year for pumpkins
    const PK = hex('#ff8a1e'), k = b.ctr; for (const [x, z, r] of [[-.4,-1.22,.24],[.12,-1.2,.27],[.5,-1.36,.19],[-.18,-1.62,.26],[.32,-1.72,.24],[-.52,-1.76,.18],[.02,-1.44,.2]]) { const y = 1.0+r*.35+(r === .2 ? .22 : 0); b.ctr = [x, y, z]; b.next(); b.sheet(steps(0, TAU, 20), steps(-1, 1, 7), (a, v) => { const q = Math.cos(v*Math.PI/2)**.75*r*(1-.1*Math.abs(Math.cos(a*4))); return [x+Math.cos(a)*q, y+Math.sin(v*Math.PI/2)*r*.78, z+Math.sin(a)*q]; }, { col: PK }); b.next(); b.tube([x, y+r*.7, z], [x+.03, y+r*1.12, z+.02], .024, hex('#4f8f34'), 0, 6); } b.ctr = k;
    fb.q(-.62, .62, .14, .55, .014, DRK, 0, { nu: 6 }); fb.q(-.44, .44, -.4, .1, .02, SIL, 1, { nu: 5, nv: 1 }); for (const s of [-1, 1]) { fb.next(); fb.disc(fb.P, s*.84, .5, .06, .022, LMP, 3, .3, 10); } rb.q(-.35, .35, .7, .94, .016, DRK, 0, { nu: 3, nv: 1 }); },
  hotrod({ b, c, fb, rb, h, F, Q, L, T, C, rect, both, fp, S, sh, X }) {
    // a tall chrome shell with thin upright bars
    b.next(); b.sheet(steps(-1, 1, 10), steps(0, 1, 6), (u, v) => [u*(.2+.12*v**.6), .44+v*.52, 1.545+.05*(1-u*u)], { col: SIL, kind: 1 }); b.next(); b.sheet(steps(-1, 1, 10), steps(0, 1, 6), (u, v) => [u*(.155+.11*v**.6), .48+v*.43, 1.562+.05*(1-u*u)], { col: BLK }); for (let i = -4; i <= 4; i++) { const u = i/5; b.next(); b.tube([u*.16,.49,1.572+.05*(1-u*u)], [u*.25,.9,1.572+.05*(1-u*u)], .009, SIL, 1, 5); }
    b.next(); for (const s of [-1, 1]) b.box(s*.27, .38, 0, .07, .1, 3.1, BLK); b.next(); b.tube([-.52,.76,1.46], [.52,.76,1.46], .022, SIL, 1);
    const Y = hex('#ffd23f'), O = hex('#ff7a1e'); both((s, l) => { b.next(); b.lathe([[.001,-.17],[.07,-.14],[.115,-.02],[.12,.04],[.105,.045]], SIL, 1, 16, 'z', [s*.52,.8,1.48]); b.next(); b.disc((a, q) => [a, q, 1.525], s*.52, .8, .1, .006, LMP, 3, .3, 16);
      // four pipes a side, sweeping back into one
      for (let i = 0; i < 4; i++) { const z = 1.2-i*.17, x = X(z, .7); b.next(); b.pipe([[s*(x-.03),.78,z],[s*(x+.1),.76,z-.02],[s*(x+.15),.6,z-.14],[s*.62,.42,z-.34]], .032, SIL, 1, 7); } b.next(); b.tube([s*.63,.38,.72], [s*.66,.36,-.62], .055, SIL, 1, 10); b.next(); b.tube([s*.66,.36,-.62], [s*.66,.36,-.66], .042, BLK, 0, 10);
      // painted flames licking back over the doors
      for (const [k, col, lift] of [[1, O, .014], [.62, Y, .02]]) for (const [y0, y1, z1, yt] of [[.8,.95,-.1,.9],[.66,.82,-.42,.72],[.52,.68,.02,.56]]) { const ym = (y0+y1)/2, hh = (y1-y0)/2*k; fp(l, [[.92,ym-hh],[.3,ym-hh*.9],[.3,ym+hh*.9],[.92,ym+hh]], lift, col, 1, { nu: 5, nv: 1 }); const ze = .3+(z1-.3)*(.4+.6*k); fp(l, [[.3,ym-hh*.9],[ze,yt-.006],[ze,yt+.006],[.3,ym+hh*.9]], lift, col, 1, { nu: 5, nv: 1 }); }
      b.next(); b.lathe([[.001,-.03],[.05,-.02],[.055,.02]], SIL, 1, 12, 'z', [s*.38,.66,-1.83]); b.next(); b.disc((a, q) => [a, q, -1.862], s*.38, .66, .045, .004, RED, 3, .2, 12); b.next(); b.tube([s*.38,.66,-1.8], [s*.34,.6,-1.62], .018, SIL, 1); });
    // the blower: a ribbed box, a belt and a scoop with three red flaps. It goes when the bonnet goes
    { const y = T(0, .95)[1]; h.next(); h.box(0, y+.03, .95, .34, .1, .5, SIL, 1); h.next(); h.box(0, y+.16, .95, .3, .17, .44, DRK, 1); for (let i = 0; i < 6; i++) { h.next(); h.box(0, y+.16, .77+i*.072, .325, .19, .022, SIL, 1); } h.next(); h.sheet([-1,-.8,.8,1], [0,1,2], (u, v) => [u*[.17,.2,.19][v], y+[.25,.38,.26][v]*(1-.12*(Math.abs(u) > .9)), .95+[-.22,.12,.24][v]], { col: SIL, kind: 1 }); for (let i = -1; i <= 1; i++) { h.next(); h.box(i*.11, y+.31, 1.18, .09, .09, .02, RED, 1); } h.next(); h.box(0, y+.09, 1.23, .1, .3, .03, BLK); for (const q of [.0,.2]) { h.next(); h.cyl(0, y+q, 1.24, .06, .06, 'z', SIL, 1, 12); } }
    fb.next(); fb.tube([-.62,.46,1.82], [.62,.46,1.82], .035, SIL, 1, 10); rb.next(); rb.tube([-.6,.46,-1.92], [.6,.46,-1.92], .035, SIL, 1, 10); for (const s of [-1, 1]) { fb.next(); fb.tube([s*.27,.46,1.82], [s*.27,.4,1.5], .026, SIL, 1); rb.next(); rb.tube([s*.27,.46,-1.92], [s*.27,.4,-1.5], .026, SIL, 1); } }
};

const carCache = new Map();
function buildCar(k, paint) { // sculpting takes a moment, so keep a clean copy of each car and colour
  const key = k + paint; let o = carCache.get(key); if (!o) { o = (TOWN[k] ? buildTruck : buildFrom)(k, paint); carCache.set(key, o); if (carCache.size > 40) { const old = carCache.keys().next().value; carCache.delete(old); } }
  const c = {}; for (const p in o) c[p] = o[p].isBufferGeometry ? o[p].clone() : [...o[p]]; return c;
}

// engine, seen once the hood has gone
function engine(y, z) { const b = new Builder(); b.part = 90; b.box(0, y-.05, z, .56, .24, .72, SIL, 1); for (const s of [-1, 1]) { b.part = 91; b.box(s*.19, y+.1, z, .19, .1, .66, RED, 1); b.part = 95; for (let i = 0; i < 4; i++) b.tube([s*.28, y+.04, z-.27+i*.18], [s*.42, y-.1, z-.27+i*.18], .03, hex('#a4502a'), 1); } b.part = 92; b.lathe([[.001,.0],[.15,.0],[.16,.02],[.16,.09],[.13,.11],[.001,.12]], DRK, 0, 14, 'y', [0, y+.12, z+.06]); b.part = 96; b.cyl(0, y-.02, z+.42, .14, .05, 'z', BLK, 0, 12); b.part = 97; for (let i = 0; i < 4; i++) { const a = i/4*TAU; b.box(Math.cos(a)*.1, y-.02+Math.sin(a)*.1, z+.46, .12, .05, .02, hex('#ffd23f')); } b.part = 93; b.box(.52, y, z-.22, .24, .2, .28, BLK); b.part = 98; b.box(.52, y+.11, z-.22, .2, .03, .06, RED); b.part = 94; b.blob(-.52, y, z+.2, .11, .12, .13, hex('#2c82e8'), 0, 9, 6); return b.geo(); }

/* ---------- wheels ---------- */
// a whole wheel standing or lying down, for spares
function tyre(b, x, y, z, r, w, flat) { const o = new Builder(); wheelInto(o, r, w, 'steel', 1); const g = o.pos; for (let i = 0; i < g.length; i += 3) { const p = [g[i], g[i+1], g[i+2]], n = [o.nor[i], o.nor[i+1], o.nor[i+2]], t = flat ? v => [v[1], v[0], -v[2]] : v => [v[2], v[1], -v[0]]; const a = t(p), m = t(n); b.pos.push(a[0]+x, a[1]+y, a[2]+z); b.nor.push(...m); } b.col.push(...o.col); b.kp.push(...o.kp); b.uv.push(...o.uv); }
function wheelInto(b, r, w, rim, lug) {
  const h = w/2, R0 = r*.63; b.ctr = [0,0,0]; b.part = 80;
  b.lathe([[R0,-h*.8],[r*.72,-h],[r*.88,-h*1.02],[r*.97,-h*.86],[r,-h*.6],[r,h*.6],[r*.97,h*.86],[r*.88,h*1.02],[r*.72,h],[R0,h*.8]], BLK, 0, 22, 'x');
  if (lug) for (let i = 0; i < 18; i++) { const a = i/18*TAU; for (const e of [-1, 1]) { b.part = 81+(i&1); const q = a+(e > 0 ? TAU/36 : 0), c = Math.cos(q), s = Math.sin(q), t = [-s, c], P = (u, v, x) => [x, s*v + c*u, c*v - s*u], k = r*.055, H = r*.05; b.ctr = [0, s*(r-.1), c*(r-.1)]; b.quad(P(-k,r+H,e*.02), P(k,r+H,e*.02), P(k,r+H,e*h*.8), P(-k,r+H,e*h*.8), DRK); b.quad(P(-k,r+H,e*h*.8), P(k,r+H,e*h*.8), P(k*1.2,r*.9,e*h*1.05), P(-k*1.2,r*.9,e*h*1.05), DRK); for (const g of [-k, k]) b.quad(P(g,r-.01,e*.02), P(g,r+H,e*.02), P(g,r+H,e*h*.8), P(g,r-.01,e*h*.8), BLK); } }
  for (const e of [-1, 1]) {
    const x = e*h, ring = (p, col, kind, n = 20) => b.lathe(p.map(([q, d]) => [q*r, x+e*d]), col, kind, n, 'x'); b.ctr = [e*-.2,0,0];
    b.part = 83; ring([[.655,-.03],[.66,.012],[.61,.014],[.585,-.03],[.57,-.09]], rim === 'steel' ? WHT : SIL, 1); b.part = 84; ring([[.585,-.1],[.001,-.1]], [.12,.11,.15], 0, 14); b.part = 85; ring([[.36,-.085],[.16,-.085]], hex('#8a8794'), 1, 14);
    const spoke = (a, r0, r1, w0, w1, d0, d1, col) => { const c = Math.cos(a), s = Math.sin(a), P = (q, t, d) => [x+e*d, s*q*r + c*t*r, c*q*r - s*t*r]; b.ctr = [e*-9,0,0]; b.quad(P(r0,-w0,d0), P(r0,w0,d0), P(r1,w1,d1), P(r1,-w1,d1), col, 1); for (const g of [-1, 1]) { b.ctr = P((r0+r1)/2, 0, -.05); b.quad(P(r0,g*w0,d0), P(r1,g*w1,d1), P(r1,g*w1,d1-.05), P(r0,g*w0,d0-.05), col.map(v => v*.7), 1); } };
    b.part = 86; const col = rim === 'steel' ? WHT : rim === 'wood' ? hex('#d79a55') : SIL;
    if (rim === 'steel') { ring([[.58,-.05],[.5,-.03],[.3,-.02],[.22,.0],[.001,.0]], WHT, 1); for (let i = 0; i < 8; i++) { const a = i/8*TAU; b.part = 87; b.ctr = [e*-9,0,0]; b.disc((u, v) => [x-e*.03, v, u], Math.cos(a)*r*.41, Math.sin(a)*r*.41, r*.062, .014, BLK, 0, 0, 7); } }
    else if (rim === 'hub') { ring([[.58,-.04],[.5,-.01],[.34,.012],[.2,.02],[.001,.03]], SIL, 1); for (let i = 0; i < 14; i++) { b.part = 87; spoke(i/14*TAU, .37, .53, .018, .03, .02, .004, BLK); } }
    else { const n = rim === 'five' ? 5 : rim === 'six' ? 6 : rim === 'wood' ? 12 : 10; for (let i = 0; i < n; i++) { const a = i/n*TAU; if (n === 5) { spoke(a-.13, .14, .6, .055, .05, -.01, .0, col); spoke(a+.13, .14, .6, .055, .05, -.01, .0, col); } else spoke(a, .12, .6, n === 6 ? .075 : .04, n === 6 ? .11 : .045, -.01, .002, col); } }
    b.part = 88; ring([[.17,-.03],[.16,.012],[.001,.016]], lug ? BLK : SIL, 1, 12); b.part = 89; b.ctr = [e*-9,0,0]; for (let i = 0; i < 5; i++) { const a = i/5*TAU+.3; b.disc((u, v) => [x+e*.002, v, u], Math.cos(a)*r*.21, Math.sin(a)*r*.21, r*.024, .012, DRK, 1, .2, 5); }
  }
}
function buildWheel(k) { const s = SPECS[k], b = new Builder(); wheelInto(b, s.wr, s.ww, DESIGNS[k].rim, s.lug); return b.geo(); }

/* ---------- town vehicles: driven by islanders, not by players ---------- */
const TOWN = {
  bus: { name: 'School bus', full: 'School bus', team: '', hl: 4.3, hw: 1.24, h: 3.05, mass: 5, acc: 9, vmax: 14, turn: 1.7, grip: 5, armor: 1.4, wr: .5, ww: .34, wx: 1.04, wz: [2.55, -2.5], stats: [100, 30, 20, 30], rim: 'hub' },
  icecream: { name: 'Ice cream truck', full: 'Ice cream truck', team: '', hl: 2.75, hw: 1.08, h: 2.6, mass: 2.6, acc: 10, vmax: 14, turn: 2, grip: 4.6, armor: 1.1, wr: .4, ww: .28, wx: .92, wz: [1.75, -1.55], stats: [70, 40, 40, 30], rim: 'hub' }
};
Object.assign(SPECS, TOWN); for (const k in TOWN) DESIGNS[k] = { rim: TOWN[k].rim }; const ALLK = Object.keys(SPECS);
function buildTruck(k, paint) {
  const S = SPECS[k], bus = k === 'bus', b = new Builder(), c = hex(bus ? '#ffc21c' : '#fff3e4'), trim = hex(bus ? '#1d1526' : '#ff7fb0'), out = {}, wr = S.wr, zc = bus ? 2.75 : 1.35, z1 = -S.hl+.12, z0 = S.hl-.12, y0 = wr*1.02, yt = S.h, yb = bus ? 1.72 : 1.45, hw = S.hw-.04;
  // rounded box from z0 to z1: used for the body and the nose
  const shell = (za, zb, w, ya, yh, r, col, cell) => { const P = (t, z) => { const a = t*TAU, C = Math.cos(a), s = Math.sin(a), e = v => Math.sign(v)*Math.abs(v)**r; return [e(C)*w, (ya+yh)/2+e(s)*(yh-ya)/2, z]; }; b.ctr = [0, (ya+yh)/2, (za+zb)/2]; b.sheet(steps(0, 1, 32), steps(za, zb, 6), P, { col, kind: 1, cell }); for (const z of [za, zb]) { b.ctr = [0, (ya+yh)/2, (za+zb)/2]; b.part += .3; b.sheet(steps(0, 1, 32), [.01, 1], (t, m) => { const p = P(t, z); return [p[0]*m, (ya+yh)/2+(p[1]-(ya+yh)/2)*m, z]; }, { col, kind: 1, out: 0 }); } };
  b.part = 1; shell(zc, z1, hw, y0, yt, .24, c); b.part = 3; shell(z0, zc-.1, hw*.9, y0, yb, .3, c); b.n = 6;
  b.next(); b.ctr = [0,.6,0]; b.box(0, y0-.06, 0, hw*1.7, .26, S.hl*1.9, [.10,.09,.13]);
  for (const s of [-1, 1]) { const side = (z, y) => [s*(hw+.004), y, z], bx = (z, y, w, h, col, kd = 0, d = .03) => { b.next(); b.ctr = [0, y, z]; b.box(s*(hw+d/2-.004), y, z, d, h, w, col, kd); };
    for (const w of S.wz) { b.next(); b.ctr = [0, wr, w]; const nose = w > zc; b.cyl(s*(nose ? hw*.9 : hw), wr+.02, w, wr+.13, .06, 'x', [.09,.08,.12], 0, 22); b.next(); for (let i = 0; i < 12; i++) { const a = i/12*Math.PI, q = (i+1)/12*Math.PI, R0 = wr+.17, x = s*((nose ? hw*.9 : hw)+.03); b.tube([x, wr+Math.sin(a)*R0, w+Math.cos(a)*R0], [x, wr+Math.sin(q)*R0, w+Math.cos(q)*R0], .05, trim, 0, 4); } }
    if (bus) { for (let i = 0; i < 6; i++) { bx(1.55-i*.92, 2.18, .76, .66, BLK); bx(1.55-i*.92, 2.18, .66, .56, GLS, 2, .045); bx(1.55-i*.92, 2.2, .66, .05, BLK, 0, .055); } for (const y of [1.0, 1.36, 1.68]) bx(-.75, y, 6.4, .06, BLK, 0, .045); if (s < 0) { bx(2.3, 1.62, .66, 1.9, BLK); bx(2.3, 1.7, .54, 1.66, GLS, 2, .05); } else { bx(2.3, 2.18, .6, .62, BLK); bx(2.3, 2.18, .5, .52, GLS, 2, .045); b.next(); b.box(hw+.09, 1.55, 1.95, .1, .5, .5, hex('#e02b22')); b.next(); b.box(hw+.09, 1.55, 1.95, .12, .1, .36, WHT); } bx(-.6, 1.18, 3.2, .2, BLK, 0, .04); }
    else { bx(.95, 1.78, .66, .66, BLK); bx(.95, 1.78, .56, .56, GLS, 2, .045); bx(-.6, 1.86, 1.9, .86, s < 0 ? DRK : hex('#8fd0d8')); bx(-.6, 1.38, 2.1, .08, SIL, 1, .34); for (let i = 0; i < 8; i++) { b.next(); b.ctr = [0,0,-.6]; const u = -1.6+i*.25; b.quad([s*(hw+.02),2.42,u], [s*(hw+.02),2.42,u+.25], [s*(hw+.6),2.16,u+.25], [s*(hw+.6),2.16,u], i%2 ? WHT : trim); } bx(-.2, .92, 4.3, .22, trim, 1, .04); bx(-.2, 1.12, 4.3, .07, hex('#8fd0d8'), 1, .04); [['#ff5fa2',-1.5],['#ffd23f',.3],['#16b3a6',-2.1]].forEach(([q, z]) => { b.next(); b.blob(s*(hw+.02), 1.68, z, .05, .13, .13, hex(q), 0, 8, 5); b.next(); b.ctr = [0,1.5,z]; b.tri([s*(hw+.05),1.62,z-.11], [s*(hw+.05),1.62,z+.11], [s*(hw+.05),1.36,z], hex('#e0a860'), 0); }); }
    b.next(); b.tube([s*hw*.92,1.9,zc-.1], [s*(hw+.22),2.0,zc+.25], .025, BLK, 0, 4); b.next(); b.box(s*(hw+.24), 1.95, zc+.25, .09, .36, .22, BLK); b.next(); b.box(s*hw*.66, 1.12, z0+.03, .3, .3, .08, SIL, 1); b.next(); b.blob(s*hw*.66, 1.12, z0+.05, .12, .12, .07, LMP, 3, 10, 6); b.next(); b.box(s*hw*.66, .86, z0+.03, .24, .1, .06, AMB, 3); b.next(); b.box(s*hw*.78, 1.25, z1-.02, .2, .3, .06, RED); b.next(); b.box(s*hw*.78, 1.0, z1-.02, .2, .12, .06, AMB); if (bus) { b.next(); b.box(s*.72, yt-.14, zc+.02, .24, .16, .1, RED, 3); b.next(); b.box(s*.72, yt-.14, z1-.02, .24, .16, .1, RED, 3); } }
  b.ctr = [0,1.2,0]; b.next(); b.box(0, (yb+yt)/2-.02, zc+.015, hw*1.72, yt-yb-.42, .04, BLK); b.next(); b.box(0, (yb+yt)/2-.02, zc+.035, hw*1.64, yt-yb-.5, .04, GLS, 2); b.next(); b.box(0, (yb+yt)/2-.02, zc+.05, .06, yt-yb-.5, .04, BLK); b.next(); b.box(0, 1.14, z0+.02, hw*.86, .44, .05, BLK); for (let i = 0; i < 3; i++) { b.next(); b.box(0, 1.0+i*.14, z0+.05, hw*.8, .05, .04, SIL, 1); }
  b.next(); b.box(0, (bus ? 2.2 : 1.9), z1-.02, .9, .6, .05, BLK); b.next(); b.box(0, (bus ? 2.2 : 1.9), z1-.04, .8, .5, .05, GLS, 2); b.next(); b.blob(.42, yb+.32, zc-.45, .14, .15, .15, hex('#e8b58a'), 0, 9, 6);
  if (bus) { b.next(); b.box(0, yt+.02, 1.2, .8, .1, .8, c, 1); b.next(); b.box(0, yt+.02, -2, .8, .1, .8, c, 1); }
  else { b.next(); b.lathe([[.16,2.55],[.5,3.45],[.54,3.5]], hex('#e0a860'), 0, 12, 'y', [0,0,-.7]); b.next(); b.lump(0, 3.68, -.7, .56, .42, .56, hex('#ff9ac0'), .1, 2, 12, 7); b.next(); b.lump(0, 4.08, -.7, .4, .34, .4, hex('#fdf6e6'), .1, 4, 11, 6); b.next(); b.blob(0, 4.44, -.7, .13, .13, .13, RED, 1, 9, 6); }
  const bar = (z, e) => { const B = new Builder(); B.ctr = [0,.6,z-e]; B.part = 1; B.box(0, .62, z+e*.04, hw*2+.04, .26, .16, bus ? BLK : SIL, 1); for (const s of [-1, 1]) B.box(s*(hw+.0), .62, z-e*.2, .1, .26, .5, bus ? BLK : SIL, 1); B.part = 2; B.box(0, .64, z+e*.13, .36, .16, .02, WHT); return B.geo(); };
  const h = new Builder(); h.ctr = [0,.5,z0-.5]; h.part = 1; h.sheet(steps(-1, 1, 8), steps(0, 1, 4), (u, v) => [u*hw*.76, yb+.035-.05*u*u-.06*(1-v)**3, z0-.05-(z0-zc-.05)*v], { col: c, kind: 1 }); out.body = b.geo(); out.front = bar(z0, 1); out.rear = bar(z1, -1); out.hood = h.geo(); out.hoodPivot = [0, yb+.02, zc+.05]; out.engine = engine(yb-.25, (z0+zc)/2-.1); return out;
}
