// Crumple derby: arena, cel renderer, physics, rivals, HUD.
(() => {
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PAINTS = [['Sun yellow', '#ffc917'], ['Brick red', '#e5392b'], ['Voodoo blue', '#2c82e8'], ['Army green', '#7f9440'], ['Hot pink', '#ff5fa2'], ['Tangerine', '#ff8424'], ['Teal', '#16b3a6'], ['Primer grey', '#a7abb8'], ['Grape', '#8a56d6'], ['Mint', '#8fe0b0'], ['Cream', '#f6e7c1'], ['Oxblood', '#8e2436']];

/* ---------- saved choices ---------- */
const KEY = 'crumple-derby', opt = { car: 'fj', paint: 0, num: '07', mode: 'all', rivals: 7, mute: false, best: null };
try { Object.assign(opt, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
if (!SPECS[opt.car]) opt.car = 'fj'; if (!PAINTS[opt.paint]) opt.paint = 0; if (![5, 7, 11].includes(opt.rivals)) opt.rivals = 7; opt.num = String(opt.num).replace(/\D/g, '').slice(0, 2) || '07';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch (e) {} };

/* ---------- renderer ---------- */
let R;
try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) {}
if (!R || !R.capabilities.isWebGL2) { $('load').textContent = 'This game needs WebGL 2. Turn on hardware acceleration in your browser, or try another one.'; return; }
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.info.autoReset = true;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .3, 700);
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.position.set(-34, 58, 26); sun.castShadow = true; { const n = matchMedia('(pointer: coarse)').matches || R.capabilities.maxTextureSize < 8192 ? 2048 : 4096; sun.shadow.mapSize.set(n, n); };
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 48, bottom: -48, near: 5, far: 150 });
sun.shadow.bias = -.0008; sun.shadow.normalBias = .035; scene.add(sun, sun.target);

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const U = { uTime: { value: 0 }, uHype: { value: 0 }, uPx: { value: 1 } };
const VS = `
attribute vec3 aCol; attribute vec2 aKP;
varying vec3 vN, vV, vCol, vW; varying vec2 vKP, vUv2;
uniform float uTime, uHype;
#include <common>
#include <shadowmap_pars_vertex>
void main(){
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #ifdef CROWD
    float ph = fract(sin(instanceMatrix[3].x*12.9+instanceMatrix[3].z*78.2)*43758.5);
    float hop = abs(sin(uTime*(4.+ph*3.)+ph*6.28));
    transformed.y += hop*(.04+uHype*.55);
    if(position.y>.5 && abs(position.x)>.2) transformed.y += uHype*.5;
  #endif
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vec4 w = vec4(transformed,1.);
  vCol = aCol;
  #ifdef USE_INSTANCING
    w = instanceMatrix*w;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol = aCol.r<0. ? instanceColor : aCol*(aCol.g>1.5?vec3(1.):vec3(1.));
  #endif
  vW = (modelMatrix*w).xyz; vN = transformedNormal; vV = mvPosition.xyz; vKP = aKP; vUv2 = uv;
}`;
const FS = `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
varying vec3 vN, vV, vCol, vW; varying vec2 vKP, vUv2;
uniform sampler2D uMap; uniform float uId, uPx;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
float band(float e, float x){ float f=fwidth(x)*.75+.0015; return smoothstep(e-f,e+f,x); }
void main(){
  vec4 tx = texture2D(uMap, vUv2); if(tx.a<.5) discard;
  vec3 n = normalize(vN)*(gl_FrontFacing?1.:-1.), v = normalize(-vV), alb = vCol*tx.rgb;
  float k = vKP.x, dist = length(vV);
  vec3 L = directionalLights[0].direction;
  float nl = dot(n,L), sh = smoothstep(.42,.58,getShadowMask());
  // three flat tones; the step between shade and mid is printed as halftone dots
  vec2 g = mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/(uPx*4.6);
  float dots = length(fract(g)-.5);
  float lit = band(.02,nl)*sh, full = band(.46,nl)*sh;
  float tone = lit*(1.-full), r = clamp((.46-nl)/.44,0.,1.)*.56;
  float ink = tone*(1.-smoothstep(r-.09,r+.09,dots))*smoothstep(70.,30.,dist);
  vec3 shade = alb*vec3(.55,.47,.74)+vec3(.02,.0,.045), mid = alb*vec3(.83,.78,.90), hi = min(alb*vec3(1.07,1.04,.98),1.);
  vec3 c = mix(shade, mix(mid,hi,full), lit);
  c = mix(c, shade, ink*.62);
  vec3 h = normalize(L+v);
  if(k>.5 && k<1.5){
    float s = max(dot(n,h),0.);
    c = mix(c, vec3(1.), band(.982,s)*lit*.92);
    float rim = 1.-max(dot(n,v),0.);
    c = mix(c, c*1.25+.06, band(.72,rim)*lit*.6);
  } else if(k>1.5 && k<2.5){
    float d = vW.x*.55+vW.y*1.7+vW.z*.35+dot(n,v)*1.4;
    float st = fract(d*.9), gl = step(.50,st)*step(st,.70)+step(.76,st)*step(st,.81);
    c = mix(alb*mix(.72,1.05,lit), vec3(.72,.92,.98), gl*.75);
  } else if(k>2.5) c = alb;
  c = mix(c, vec3(.62,.86,.93), smoothstep(75.,330.,dist)*.55);
  o0 = vec4(c,1.);
  o1 = vec4(n.xy*.5+.5, fract(uId+vKP.y*.0837), clamp(1.-dist/95.,0.,1.));
}`;
const ALL = [];
function toon(id, { map = white, crowd = false, side = THREE.DoubleSide } = {}) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, lights: true, side, vertexShader: VS, fragmentShader: FS, defines: crowd ? { CROWD: 1 } : {},
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uId: { value: id }, uMap: { value: null } }])
  });
  m.shadowSide = THREE.BackSide; Object.assign(m.uniforms, U); m.uniforms.uMap.value = map; ALL.push(m); return m;
}
const SKY = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; varying vec3 p; uniform float uPx;
  void main(){ vec3 d=normalize(p); float y=d.y;
    vec2 g=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/(uPx*7.); float r=length(fract(g)-.5);
    float b=y*7.; float s=floor(b), f=fract(b); s+=step(r, f*.72);
    vec3 c=mix(vec3(.99,.93,.72),vec3(.56,.87,.93),clamp(s/2.,0.,1.)); c=mix(c,vec3(.13,.62,.86),clamp((s-2.)/4.,0.,1.));
    vec3 L=normalize(vec3(-34.,58.,26.)); float q=dot(d,L); c=mix(c,vec3(1.,.97,.80),step(.985,q)); c=mix(c,vec3(1.),step(.992,q));
    o0=vec4(c,1.); o1=vec4(.5,.5,0.,0.); }`
}));
SKY.renderOrder = -1; SKY.frustumCulled = false; scene.add(SKY);

// final pass: ink every crease and silhouette, then speed lines
let RT; const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const post = new THREE.ShaderMaterial({
  uniforms: { a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, lw: { value: 1 }, sp: { value: 0 }, t: { value: 0 }, hurt: { value: 0 } }, depthTest: false,
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D a,b; uniform vec2 px; uniform float lw,sp,t,hurt;
  float df(vec4 p, vec4 q){ return max(smoothstep(.22,.46,distance(p.xy,q.xy))*smoothstep(.45,.9,max(p.w,q.w)), smoothstep(.012,.03,abs(p.z-q.z))); }
  void main(){
    vec3 c=texture2D(a,u).rgb; vec4 m=texture2D(b,u); float e=0., near=m.w;
    for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(0.,1.):i==2?vec2(-1.,0.):vec2(0.,-1.); near=max(near,texture2D(b,u+o*px*lw*2.).w); }
    float w=lw*mix(.55,1.75,near*near);
    for(int i=0;i<8;i++){ float g=float(i)*.7854; vec2 o=vec2(cos(g),sin(g))*px*w; e+=df(m,texture2D(b,u+o)); }
    e=smoothstep(.6,2.2,e)*smoothstep(.0,.35,near);
    c=mix(c,vec3(.10,.07,.15),e);
    vec2 q=u-.5; q.x*=px.y/px.x; float an=atan(q.y,q.x)*22., l=length(q);
    float id=floor(an), rn=fract(sin(id*91.7+floor(t*18.)*37.)*4375.5), ln=step(abs(fract(an)-.5),.5*smoothstep(.30+rn*.35,1.1,l))*step(.45,rn);
    c=mix(c,vec3(1.),ln*sp);
    c=mix(c,vec3(.89,.15,.12),hurt*smoothstep(.35,.95,l)*step(length(fract(u/px/(lw*9.))-.5),l*.55));
    gl_FragColor=vec4(c,1.); }`
});
qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
let quality = 1, W = 1, H = 1;
function resize() {
  W = innerWidth || 1; H = innerHeight || 1;
  const pr = clamp(devicePixelRatio || 1, 1.25, 2) * quality; R.setPixelRatio(pr); R.setSize(W, H, false);
  const w = Math.max(2, Math.floor(W * pr)), h = Math.max(2, Math.floor(H * pr)); if (RT) RT.dispose();
  RT = new THREE.WebGLMultipleRenderTargets(w, h, 2, { samples: 4 });
  for (const x of RT.texture) { x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; }
  post.uniforms.a.value = RT.texture[0]; post.uniforms.b.value = RT.texture[1]; post.uniforms.px.value.set(1/w, 1/h); post.uniforms.lw.value = pr * .95; U.uPx.value = pr;
  cam.aspect = W / H; cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- arena ---------- */
const HX = 44, HZ = 31, RAD = 22;
const sdf = (x, z) => { const qx = Math.abs(x) - (HX - RAD), qz = Math.abs(z) - (HZ - RAD); return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RAD; };
const sdn = (x, z) => { const e = .01, a = sdf(x+e, z) - sdf(x-e, z), b = sdf(x, z+e) - sdf(x, z-e), l = Math.hypot(a, b) || 1; return [a/l, b/l]; };
const MUD = [[-13, 5, 7], [-7, 8, 5], [16, -8, 6.5], [21, -4, 4.5]];
const inMud = (x, z) => MUD.some(m => (x-m[0])**2 + (z-m[1])**2 < (m[2]-.6)**2);
// points round the rim, usable at any offset
const RIM = []; {
  const cx = HX - RAD, cz = HZ - RAD, seg = (x0, z0, x1, z1, nx, nz, n) => { for (let i = 0; i < n; i++) RIM.push([lerp(x0, x1, i/n), lerp(z0, z1, i/n), nx, nz]); };
  const arc = (x, z, a) => { for (let i = 0; i < 14; i++) { const t = a + i/14 * Math.PI/2; RIM.push([x, z, Math.cos(t), Math.sin(t)]); } };
  arc(cx, cz, 0); seg(cx, cz, -cx, cz, 0, 1, 15); arc(-cx, cz, Math.PI/2); seg(-cx, cz, -cx, -cz, -1, 0, 6);
  arc(-cx, -cz, Math.PI); seg(-cx, -cz, cx, -cz, 0, -1, 15); arc(cx, -cz, Math.PI*1.5); seg(cx, -cz, cx, cz, 1, 0, 6);
}
const rim = (i, o) => { const p = RIM[(i + RIM.length) % RIM.length]; return [p[0] + p[2]*(RAD+o), p[1] + p[3]*(RAD+o), p[2], p[3]]; };
const mesh = (b, m, cast = false) => { const x = new THREE.Mesh(b.geo ? b.geo() : b, m); x.castShadow = cast; x.receiveShadow = true; x.frustumCulled = false; scene.add(x); return x; };
const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
{
  // dirt
  const g = tex(2048, 1536, (c, w, h) => {
    const X = x => (x/110+.5)*w, Z = z => (z/82.5+.5)*h, s = w/110; let sd = 7; const r = () => (sd = (sd*16807) % 2147483647) / 2147483647;
    c.fillStyle = '#e08a4a'; c.fillRect(0, 0, w, h);
    c.lineCap = 'round';
    for (const [k, col, lw] of [[.86, '#d47a3c', 3.4], [.62, '#e99a58', 4.6], [.4, '#d47a3c', 2.6]]) { c.strokeStyle = col; c.lineWidth = lw*s; c.beginPath(); c.roundRect(X(-HX*k), Z(-HZ*k), 2*HX*k*s, 2*HZ*k*s, RAD*k*s); c.stroke(); }
    for (let i = 0; i < 90; i++) { c.strokeStyle = i % 3 ? '#c86c33' : '#f0aa69'; c.lineWidth = (.12 + r()*.22)*s; const x = X((r()-.5)*84), y = Z((r()-.5)*58), a = r()*7, l = (2+r()*7)*s; c.beginPath(); c.arc(x, y, l, a, a+.3+r()*.9); c.stroke(); }
    for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? '#b85d2a' : '#f4b87c'; c.beginPath(); c.ellipse(X((r()-.5)*88), Z((r()-.5)*62), (.08+r()*.2)*s, (.06+r()*.1)*s, r()*3, 0, 7); c.fill(); }
    for (const [pad, col] of [[1.1, '#c0642e'], [0, '#7b3f22'], [-1.6, '#8d4b2a']]) { c.fillStyle = col; for (const [x, z, q] of MUD) { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i/40*TAU, k = q + pad + Math.sin(a*5+x)*.45 + Math.sin(a*9+z)*.25; c.lineTo(X(x+Math.cos(a)*k), Z(z+Math.sin(a)*k)); } c.fill(); } }
    c.strokeStyle = '#d9925f'; c.lineWidth = .16*s; for (const [x, z, q] of MUD) for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(X(x-q*.2), Z(z-q*.2), q*(.25+i*.2)*s, 3.5+i*.3, 4.5+i*.2); c.stroke(); }
    c.strokeStyle = '#fbf3df'; c.lineWidth = .45*s; c.setLineDash([2.2*s, 1.4*s]); c.beginPath(); c.arc(X(0), Z(0), 5.4*s, 0, 7); c.stroke();
  });
  const pg = new THREE.PlaneGeometry(110, 82.5).rotateX(-Math.PI/2), n = pg.attributes.position.count;
  pg.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n*3).fill(1), 3)); pg.setAttribute('aKP', new THREE.BufferAttribute(new Float32Array(n*2), 2));
  mesh(pg, toon(0, { map: g }));
  // concrete barriers, tyre stacks, stands
  const b = new Builder(), rw = [hex('#e63428'), hex('#fdf6e6')];
  for (let i = 0; i < RIM.length; i++) {
    const p = rim(i, .1), q = rim(i+1, .1), p2 = rim(i, .5), q2 = rim(i+1, .5), y = .95; b.ctr = [(p[0]+q[0])/2*1.02, .3, (p[1]+q[1])/2*1.02]; b.part = 1 + i % 2;
    const c = rw[i % 2];
    b.quad([p[0],0,p[1]], [q[0],0,q[1]], [q[0],y,q[1]], [p[0],y,p[1]], c); b.quad([p[0],y,p[1]], [q[0],y,q[1]], [q2[0],y,q2[1]], [p2[0],y,p2[1]], c);
    b.quad([p2[0],0,p2[1]], [q2[0],0,q2[1]], [q2[0],y,q2[1]], [p2[0],y,p2[1]], c);
  }
  mesh(b, toon(.11), true);
  const st = new Builder(), tones = [hex('#1d8fb0'), hex('#27a5c4')];
  for (let i = 0; i < RIM.length; i++) {
    const A = o => rim(i, o), B = o => rim(i+1, o); st.ctr = [0, 40, 0];
    { const a = A(6), c = B(6); st.part = 1; st.quad([a[0],0,a[1]], [c[0],0,c[1]], [c[0],2.2,c[1]], [a[0],2.2,a[1]], hex(i % 4 < 2 ? '#fdf6e6' : '#ffd23f')); }
    for (let k = 0; k < 8; k++) { const o = 6+k*1.5, y = 2.2+k*.95, a = A(o), c = B(o), a2 = A(o+1.5), c2 = B(o+1.5); st.part = 2 + k % 2;
      st.quad([a[0],y,a[1]], [c[0],y,c[1]], [c2[0],y,c2[1]], [a2[0],y,a2[1]], tones[k%2]);
      st.quad([a2[0],y,a2[1]], [c2[0],y,c2[1]], [c2[0],y+.95,c2[1]], [a2[0],y+.95,a2[1]], tones[(k+1)%2]); }
    // bunting on the back rail
    const a = A(18), c = B(18), y = 11.4, n = 4; st.ctr = [0, 5, 0];
    for (let k = 0; k < n; k++) { const m = t => [lerp(a[0],c[0],t), y - Math.sin(t*Math.PI)*.8, lerp(a[1],c[1],t)], u = m(k/n+.03), w = m((k+1)/n-.03); st.part = 5+k; st.tri(u, w, [(u[0]+w[0])/2, (u[1]+w[1])/2-1.1, (u[2]+w[2])/2], hex(['#e63428','#ffd23f','#fdf6e6','#16b3a6'][(k+i)%4]), 0); }
    if (i % 2 === 0) { st.part = 9; st.box(a[0], 10, a[1], .16, 3.2, .16, DRK); }
  }
  mesh(st, toon(.3));
  // crowd
  const cb = new Builder(); cb.part = 1; cb.box(0, .42, 0, .5, .62, .34, [-1,0,0]); cb.part = 2; for (const s of [-1, 1]) cb.box(s*.33, .55, .02, .13, .46, .16, [-1,0,0]);
  const hd = new THREE.IcosahedronGeometry(.21, 1); { const p = hd.attributes.position, skin = hex('#ffffff'); cb.part = 3; cb.ctr = [0,.95,0]; for (let i = 0; i < p.count; i += 3) { const v = [0,1,2].map(k => [p.getX(i+k), p.getY(i+k)+.95, p.getZ(i+k)]); cb.tri(...v, i % 5 ? hex('#d99a6c') : hex('#c98657'), 0); } }
  const n2 = 1050, cr = new THREE.InstancedMesh(cb.geo(), toon(.55, { crowd: true }), n2), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0,1,0);
  const shirts = ['#e63428','#ffd23f','#fdf6e6','#16b3a6','#ff8424','#2c82e8','#ff5fa2','#5a3d8a','#f6e7c1'];
  for (let i = 0; i < n2; i++) { const k = i % 8, t = Math.random()*RIM.length, a = rim(t|0, 6.75+k*1.5), c = rim((t|0)+1, 6.75+k*1.5), f = t%1, x = lerp(a[0],c[0],f), z = lerp(a[1],c[1],f), s = rnd(1, 1.3);
    M.compose(new THREE.Vector3(x, 2.2+k*.95, z), Q.setFromAxisAngle(UP, Math.atan2(-a[2], -a[3]) + rnd(-.3,.3)), new THREE.Vector3(s, s, s)); cr.setMatrixAt(i, M); cr.setColorAt(i, new THREE.Color(...hex(pick(shirts)))); }
  cr.frustumCulled = false; cr.receiveShadow = false; scene.add(cr);
  // signs over the ends, light towers, hills, clouds
  const sign = (txt, sub, bg, fg) => tex(1024, 300, (c, w, h) => { c.fillStyle = bg; c.fillRect(0,0,w,h); c.fillStyle = fg; for (let i = 0; i < 26; i++) for (const y of [18, h-18]) { c.beginPath(); c.arc(22+i*39.2, y, 8, 0, 7); c.fill(); } c.textAlign = 'center'; c.font = '150px Knewave, Impact, sans-serif'; c.fillText(txt, w/2, 178, w-90); c.font = '700 50px "Barlow Semi Condensed", sans-serif'; c.fillText(sub, w/2, 246, w-90); });
  const board = (x, z, ry, t, id) => { const s = new Builder(); s.ctr = [0, 0, -5]; s.part = 1; s.quad([-13,-3.8,.3],[13,-3.8,.3],[13,3.8,.3],[-13,3.8,.3], [1,1,1], 0, 1, [0,0,1,1]); const o = mesh(s, toon(id, { map: t })); const f = new Builder(); f.ctr=[0,0,0]; f.box(0,0,-.1,27,8.6,.6,hex('#e63428')); f.box(-9,-9,-.4,.7,12,.7,DRK); f.box(9,-9,-.4,.7,12,.7,DRK); const q = mesh(f, toon(id+.05)); for (const y of [o, q]) { y.position.set(x, 17, z); y.rotation.y = ry; } };
  const signs = () => { board(HX+20, 0, -Math.PI/2, sign('Crumple derby', 'Dent County fairgrounds', '#ffd23f', '#2a1a33'), .7); board(-HX-20, 0, Math.PI/2, sign('FJ vs Focus', 'Last one rolling wins', '#fdf6e6', '#c3241c'), .8); };
  (document.fonts ? Promise.race([Promise.all([document.fonts.load('60px Knewave'), document.fonts.load('700 40px "Barlow Semi Condensed"')]), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve()).then(signs, signs);
  const tw = new Builder(); for (const sx of [-1,1]) for (const sz of [-1,1]) { const x = sx*48, z = sz*42; tw.part = 1; tw.box(x, 12, z, .8, 24, .8, SIL); tw.part = 2; tw.box(x, 25, z, 6.4, 3.4, .8, DRK); for (let i = 0; i < 6; i++) { tw.part = 3; tw.box(x-2+(i%3)*2, 24.2+(i/3|0)*1.6, z-sz*.45, 1.4, 1.1, .3, hex('#fffbe0'), 3); } }
  mesh(tw, toon(.9));
  const hb = new Builder(); for (let i = 0; i < 22; i++) { const a = i/22*TAU, d = 190+hash(i,1,2)*70, w = 34+hash(i,3,1)*30, h = 20+hash(i,2,9)*34, x = Math.cos(a)*d, z = Math.sin(a)*d, col = hex(i % 3 ? '#e2875a' : '#cf6f52'); hb.ctr = [x,0,z]; hb.part = i;
    const n = 9, P = (j, r, y) => { const t = j/n*TAU, q = r*(1+.25*hash(i, j%n, 4)); return [x+Math.cos(t)*q, y, z+Math.sin(t)*q]; };
    for (let j = 0; j < n; j++) { hb.quad(P(j,w,-4), P(j+1,w,-4), P(j+1,w*.68,h*.55), P(j,w*.68,h*.55), col); hb.quad(P(j,w*.68,h*.55), P(j+1,w*.68,h*.55), P(j+1,w*.52,h), P(j,w*.52,h), hex('#f0a873')); hb.tri([x,h+1,z], P(j,w*.52,h), P(j+1,w*.52,h), hex('#f7c08c'), 0); } }
  mesh(hb, toon(.02)).receiveShadow = false;
  const plain = new Builder(); plain.ctr = [0,-9,0]; plain.quad([-500,-.3,-500],[500,-.3,-500],[500,-.3,500],[-500,-.3,500], hex('#efb377')); mesh(plain, toon(0)).receiveShadow = false;
}
// smooth ball used for clouds, smoke, dust and fire
const ball = (r, kind) => { const g = new THREE.SphereGeometry(1, 18, 12), n = g.attributes.position.count; g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n*3).map((_, i) => i%3 ? 0 : -1), 3)); g.setAttribute('aKP', new THREE.BufferAttribute(new Float32Array(n*2).map((_, i) => i%2 ? 0 : kind), 2)); return g; };
{
  const n = 70, m = new THREE.InstancedMesh(ball(1, 0), toon(.45), n), M = new THREE.Matrix4(); let i = 0;
  while (i < n) { const a = rnd(TAU), d = rnd(230, 330), y = rnd(75, 150), k = 4 + (Math.random()*4|0); for (let j = 0; j < k && i < n; j++, i++) { const s = rnd(9, 17), o = (j-k/2)*11; M.makeScale(s*1.35, s*.62, s); M.setPosition(Math.cos(a)*d - Math.sin(a)*o, y + rnd(-2, 4), Math.sin(a)*d + Math.cos(a)*o); m.setMatrixAt(i, M); m.setColorAt(i, new THREE.Color(1, 1, 1)); } }
  m.frustumCulled = false; m.receiveShadow = false; scene.add(m);
}

/* ---------- puffs and debris ---------- */
class Puffs {
  constructor(n, kind, id) { this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ t: 1, l: 1 })); this.m = new THREE.InstancedMesh(ball(1, kind), toon(id), n); this.c = new THREE.Color(); for (let i = 0; i < n; i++) this.m.setColorAt(i, this.c); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.receiveShadow = false; this.M = new THREE.Matrix4(); scene.add(this.m); }
  add(x, y, z, vx, vy, vz, r, l, col, g = 0) { const i = this.i = (this.i + 1) % this.n; Object.assign(this.p[i], { x, y, z, vx, vy, vz, r, l, g, t: 0 }); this.m.setColorAt(i, this.c.setRGB(...col)); this.m.instanceColor.needsUpdate = true; }
  step(dt) { for (let i = 0; i < this.n; i++) { const p = this.p[i]; let s = 0; if (p.t < p.l) { p.t += dt; p.vy -= p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; if (!p.g) { p.vx *= .97; p.vz *= .97; } const k = clamp(p.t/p.l, 0, 1); s = p.r * (p.g ? 1-k : Math.min(1, k*5) * (1 + k*.7) * (k > .55 ? 1-(k-.55)/.45 : 1)) * (p.g ? 1 : clamp((Math.hypot(p.x-cam.position.x, p.y-cam.position.y, p.z-cam.position.z)-3)/8, 0, 1)); if (p.g && p.y < .05) { p.y = .05; p.vy *= -.35; } } this.M.makeScale(s, s, s); this.M.setPosition(p.x||0, p.y||-9, p.z||0); this.m.setMatrixAt(i, this.M); } this.m.instanceMatrix.needsUpdate = true; }
  clear() { for (const p of this.p) p.t = p.l; }
}
const smoke = new Puffs(260, 0, .2), glow = new Puffs(150, 3, .6);
// tyre marks: a ring of flat strips
const SK = 900; let ski = 0; const skid = (() => { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2), n = 4; g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n*3).map((_, i) => [.60,.30,.17][i%3]), 3)); g.setAttribute('aKP', new THREE.BufferAttribute(new Float32Array(n*2), 2)); const m = new THREE.InstancedMesh(g, toon(0), SK); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -4; m.frustumCulled = false; m.receiveShadow = true; const z = new THREE.Matrix4().makeScale(0,0,0); for (let i = 0; i < SK; i++) m.setMatrixAt(i, z); scene.add(m); return m; })();
const sM = new THREE.Matrix4(), sQ = new THREE.Quaternion(), sP = new THREE.Vector3(), sS = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
function mark(x0, z0, x1, z1, w) { const dx = x1-x0, dz = z1-z0, l = Math.hypot(dx, dz); if (l > 3) return; sM.compose(sP.set((x0+x1)/2, .02, (z0+z1)/2), sQ.setFromAxisAngle(UPV, Math.atan2(dx, dz)), sS.set(w, 1, l+.12)); skid.setMatrixAt(ski = (ski+1) % SK, sM); skid.instanceMatrix.needsUpdate = true; }

const debris = [];
function fling(m, car, power) {
  if (!m || m.userData.gone) return; m.userData.gone = true; m.updateWorldMatrix(true, false); scene.attach(m);
  const f = rnd(TAU); debris.push({ m, vx: car.vx*.6 + Math.sin(f)*power, vy: rnd(4, 7), vz: car.vz*.6 + Math.cos(f)*power, rx: rnd(-7, 7), ry: rnd(-7, 7), t: 0 });
}

/* ---------- cars ---------- */
let cars = [], player = null, nextId = 0;
const wheels = {}; for (const k in SPECS) { const w = wheels[k] = new THREE.InstancedMesh(buildWheel(k), toon(k === 'fj' ? .37 : .39), 52); w.castShadow = true; w.receiveShadow = true; w.frustumCulled = false; scene.add(w); }
function numTex(num, paint) {
  return tex(256, 256, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); c.clearRect(62, 0, 194, 194); c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(160, 96, 92, 0, 7); c.fill(); c.fillStyle = '#1d1526'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '124px Knewave, Impact, sans-serif'; c.fillText(num, 158, 100, 160); });
}
class Car {
  constructor(kind, paint, num, x, z, yaw) {
    const s = SPECS[kind], id = (nextId++ * .3819) % 1;
    Object.assign(this, { kind, s, paint, num, x, z, yaw, vx: 0, vz: 0, w: 0, hp: 100, zone: { front: 0, rear: 0, left: 0, right: 0 }, boost: .4, boosting: false, thr: 0, steer: 0, hand: false, dead: false, kos: 0, hits: 0, dealt: 0, lastBy: null, lastT: -9, idle: 0, y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, spin: 0, sa: 0, ai: null, sm: 0, prev: null, out: 0, cool: new Map() });
    this.I = s.mass * ((s.hl*2)**2 + (s.hw*2)**2) / 12;
    this.g = new THREE.Group(); this.b = new THREE.Group(); this.g.add(this.b); scene.add(this.g);
    this.tex = numTex(num, paint); this.mat = toon(id, { map: this.tex }); const P = (kind === 'fj' ? buildFJ : buildFocus)(paint); this.parts = {};
    for (const k of ['body', 'hood', 'front', 'rear', 'spare', 'engine']) if (P[k]) { const m = this.parts[k] = new THREE.Mesh(P[k], this.mat); m.castShadow = m.receiveShadow = true; if (k === 'hood') { P[k].translate(...P.hoodPivot.map(v => -v)); m.position.set(...P.hoodPivot); } m.userData.rest = m.position.clone(); this.b.add(m); }
    this.parts.engine.visible = false; this.rest = this.parts.body.geometry.attributes.position.array.slice(); this.sync(0);
  }
  free() { this.parts && Object.values(this.parts).forEach(m => { m.geometry.dispose(); m.removeFromParent(); }); this.g.removeFromParent(); this.mat.dispose(); this.tex.dispose(); const i = ALL.indexOf(this.mat); if (i >= 0) ALL.splice(i, 1); }
  get f() { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  drive(dt) {
    const s = this.s, [fx, fz] = this.f, rx = fz, rz = -fx; let vf = this.vx*fx + this.vz*fz, vl = this.vx*rx + this.vz*rz;
    const mud = inMud(this.x, this.z); this.mud = mud;
    if (this.dead) { const k = Math.exp(-2.6*dt); vf *= k; vl *= k; this.w *= Math.exp(-3*dt); }
    else {
      const power = 1 - .4*clamp(this.zone.front/70, 0, 1), bo = this.boosting = this.wantBoost && this.boost > .01 && this.thr > 0; if (bo) this.boost = Math.max(0, this.boost - .42*dt);
      const top = s.vmax * (bo ? 1.35 : 1) * (.8 + .2*power) * (mud ? .72 : 1) * (this.thr < 0 ? .68 : 1);
      if (this.thr) { const want = this.thr * top, a = s.acc * power * (bo ? 1.9 : 1) * (Math.sign(vf) !== Math.sign(this.thr) && Math.abs(vf) > 1 ? 1.7 : 1) * (1 - .55*clamp(Math.abs(vf)/top, 0, 1)); vf += clamp(want - vf, -a*dt, a*dt); }
      else vf *= Math.exp(-.9*dt);
      if (this.hand) vf *= Math.exp(-1.1*dt);
      const grip = s.grip * (this.hand ? .22 : 1) * (mud ? .4 : 1); vl *= Math.exp(-grip*dt);
      const bent = (this.zone.left - this.zone.right) / 700;
      const tw = (clamp(this.steer + (Math.abs(vf) > 3 ? bent : 0), -1, 1)) * s.turn * clamp(vf/6.5, -1, 1) * (this.hand ? 1.4 : 1) * (1 - .25*clamp(Math.abs(vf)/s.vmax, 0, 1));
      this.w += (tw - this.w) * (1 - Math.exp(-6.5*dt));
      this.vr += (this.w * vf * .02 * (this.kind === 'fj' ? 1.6 : 1)) * dt * 30; this.vp -= this.thr * dt * (bo ? 4 : 2);
    }
    this.vx = fx*vf + rx*vl; this.vz = fz*vf + rz*vl; this.vf = vf; this.vl = vl;
    this.x += this.vx*dt; this.z += this.vz*dt; this.yaw += this.w*dt;
  }
  sync(dt) {
    // springy body, purely for looks
    if (dt) {
      this.vy -= 24*dt; this.y += this.vy*dt; if (this.y < 0) { this.y = 0; this.vy = this.vy < -2.5 ? -this.vy*.3 : 0; }
      this.vp += (-this.pitch*130 - this.vp*9)*dt; this.pitch = clamp(this.pitch + this.vp*dt, -.4, .4); this.vr += (-this.roll*120 - this.vr*8)*dt; this.roll = clamp(this.roll + this.vr*dt, -.45, .45);
      this.spin += (this.vf||0)/this.s.wr*dt; this.sa += ((this.dead ? .5 : this.steer*.5) - this.sa)*Math.min(1, dt*12);
      if (this.dead) this.out = Math.min(1, this.out + dt*2);
    }
    this.g.position.set(this.x, this.y, this.z); this.g.rotation.y = this.yaw; this.b.position.y = -.1*this.out; this.b.rotation.set(this.pitch, 0, this.roll + (this.dead ? .05 : 0)); this.g.updateMatrixWorld(true);
  }
  dent(lx, lz, dx, dz, amt) {
    const g = this.parts.body.geometry, p = g.attributes.position.array, c = g.attributes.aCol.array, n = g.attributes.normal.array, kp = g.attributes.aKP.array, o = this.rest, rad = 1.05 + amt*.8, cy = this.kind === 'fj' ? .85 : .65;
    for (let i = 0; i < p.length; i += 3) {
      const d = Math.hypot(p[i]-lx, (p[i+1]-cy)*.65, p[i+2]-lz); if (d > rad) continue;
      const X = o[i], Y = o[i+1], Z = o[i+2], k = 1 - d/rad, h = hash(Math.round(X*50), Math.round(Y*50), Math.round(Z*50)), a = amt*k*(.45+.95*h);
      const q = [p[i]+dx*a, p[i+1] + (h-.5)*amt*k*.55, p[i+2]+dz*a], r = Math.hypot(q[0]-X, q[1]-Y, q[2]-Z), m = r > .5 ? .5/r : 1;
      p[i] = X+(q[0]-X)*m; p[i+1] = Y+(q[1]-Y)*m; p[i+2] = Z+(q[2]-Z)*m;
      const v = i/3*2; if (kp[v] === 1 && h > .5) { const e = k*amt*1.5; for (let j = 0; j < 3; j++) c[i+j] = lerp(c[i+j], [.55,.42,.40][j], clamp(e*.7, 0, .5)); }
      if (kp[v] === 3 && amt > .22) { kp[v] = 0; c[i] = c[i+1] = c[i+2] = .3; }
    }
    if (this.hp < 45 && !this.smashed) { this.smashed = true; for (let v = 0, i = 0; v < kp.length; v += 2, i += 3) if (kp[v] === 2) { kp[v] = 0; c[i] = .13; c[i+1] = .11; c[i+2] = .18; } for (let i = 0; i < 10; i++) glow.add(this.x, 1.4, this.z, rnd(-5,5), rnd(2,6), rnd(-5,5), .1, .8, [.75,.95,1], 16); }
    for (let i = 0; i < p.length; i += 9) {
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
const wM = new THREE.Matrix4(), wL = new THREE.Matrix4(), wE = new THREE.Euler();
function drawWheels() {
  const n = { fj: 0, focus: 0 };
  for (const c of cars) for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) { const s = c.s; wL.makeRotationFromEuler(wE.set(c.spin, i ? 0 : c.sa, c.dead && i !== (sx > 0 ? 1 : 0) ? sx*.28 : 0, 'YXZ')); wL.setPosition(sx*s.wx, s.wr - c.y*.35, s.wz[i]); wM.multiplyMatrices(c.g.matrixWorld, wL); wheels[c.kind].setMatrixAt(n[c.kind]++, wM); }
  for (const k in wheels) { wheels[k].count = n[k]; wheels[k].instanceMatrix.needsUpdate = true; }
}

/* ---------- collisions ---------- */
function zoneOf(c, px, pz) { const [fx, fz] = c.f, dx = px-c.x, dz = pz-c.z, l = (dx*fx+dz*fz)/c.s.hl, r = (dx*fz-dz*fx)/c.s.hw; return Math.abs(l) > Math.abs(r)*.92 ? (l > 0 ? 'front' : 'rear') : r > 0 ? 'left' : 'right'; }
const ZM = { front: 1, rear: .5, left: 1.3, right: 1.3 };
function corners(c) { const [fx, fz] = c.f, L = c.s.hl, Q = c.s.hw; return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([a, b]) => [c.x + fx*L*a + fz*Q*b, c.z + fz*L*a - fx*Q*b]); }
const inside = (c, p) => { const [fx, fz] = c.f, dx = p[0]-c.x, dz = p[1]-c.z; return Math.abs(dx*fx+dz*fz) <= c.s.hl+.02 && Math.abs(dx*fz-dz*fx) <= c.s.hw+.02; };
function crash(A, B) {
  const dx = B.x-A.x, dz = B.z-A.z; if (dx*dx+dz*dz > 24) return;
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
  const imp = -vn; if (imp < 2.4 || state === 'menu') return; if ((A.cool.get(B)||0) > now) return; A.cool.set(B, now+.28); B.cool.set(A, now+.28);
  const base = (imp-2.4)*.78, mt = A.s.mass+B.s.mass, hurt = (c, o, own, oth, sx, sz) => {
    const z = zoneOf(c, px, pz), agg = own > oth*1.25 ? .62 : own*1.25 < oth ? 1.2 : .95; let d = base*ZM[z]*agg*Math.pow(2*o.s.mass/mt, .3)/c.s.armor; if (c === player) d *= .8;
    const [fx, fz] = c.f, lx = (px-c.x)*fz - (pz-c.z)*fx, lz = (px-c.x)*fx + (pz-c.z)*fz; c.zone[z] = Math.min(100, c.zone[z] + d*1.7);
    c.vr += (sx*fz - sz*fx)*imp*-.16; c.vp += (sx*fx+sz*fz)*imp*.12; if (imp > 7) c.vy += Math.min(4.2, imp*.2);
    const was = c.dead; if (!was) { c.hp -= d; c.lastBy = o; c.lastT = now; if (!o.dead) { o.dealt += Math.min(d, c.hp+d); o.hits++; } c.idle = 0; if (!c.dead && !o.dead) c.boost = Math.min(1, c.boost + imp*.014); }
    c.dent(lx, lz, sx*fz - sz*fx, sx*fx + sz*fz, clamp(imp*.026, .06, .42)); c.wear(); if (!was && c.hp <= 0) wreck(c, o.dead ? null : o); return d; };
  const da = hurt(A, B, aVn, bVn, -nx, -nz), db = hurt(B, A, bVn, aVn, nx, nz); boom(px, pz, imp, A, B);
}
function walls(c) {
  for (const p of corners(c)) {
    const d = sdf(p[0], p[1]); if (d <= 0) continue; const [nx, nz] = sdn(p[0], p[1]); c.x -= nx*d; c.z -= nz*d;
    const r = [p[0]-c.x, p[1]-c.z], vx = c.vx + c.w*r[1], vz = c.vz - c.w*r[0], vn = vx*nx+vz*nz; if (vn <= 0) continue; const k = r[1]*nx - r[0]*nz, j = 1.35*vn/(1/c.s.mass + k*k/c.I);
    c.vx -= nx*j/c.s.mass; c.vz -= nz*j/c.s.mass; c.w = clamp(c.w - k*j/c.I*.7, -4, 4);
    if (vn > 6 && state !== 'menu' && (c.cool.get('w')||0) < now) { c.cool.set('w', now+.5); const [fx, fz] = c.f, z = zoneOf(c, p[0], p[1]); if (!c.dead) { const dm = (vn-6)*.55*(c === player ? .8 : 1); c.hp = Math.max(1, c.hp-dm); c.zone[z] = Math.min(100, c.zone[z]+dm*2); } c.dent(r[0]*fz-r[1]*fx, r[0]*fx+r[1]*fz, -(nx*fz-nz*fx), -(nx*fx+nz*fz), .12); c.wear(); near(p[0], p[1]) < 45 && sfx.crash(vn*.5, near(p[0], p[1])); for (let i = 0; i < 5; i++) glow.add(p[0], .6, p[1], rnd(-4,4)-nx*3, rnd(2,5), rnd(-4,4)-nz*3, .09, .5, [1,.85,.3], 15); if (c === player) shake = Math.max(shake, vn*.02); }
  }
}
const near = (x, z) => player ? Math.hypot(x-cam.position.x, z-cam.position.z) : 60;
function boom(x, z, imp, A, B) {
  const mine = A === player || B === player, d = near(x, z); hype = Math.min(1, hype + imp*.035); sfx.crash(imp, d);
  for (let i = 0, n = Math.min(18, imp*1.2|0); i < n; i++) glow.add(x, rnd(.4, 1), z, rnd(-8, 8), rnd(2, 8), rnd(-8, 8), rnd(.06, .15), rnd(.3, .8), pick([[1,.9,.35],[1,.6,.15],[1,1,.9]]), 17);
  for (let i = 0, n = Math.min(8, imp*.5|0); i < n; i++) smoke.add(x+rnd(-1,1), .4, z+rnd(-1,1), rnd(-3,3), rnd(.5,2), rnd(-3,3), rnd(.25,.55), rnd(.4,.8), [.95,.74,.52]);
  if (mine) { shake = Math.max(shake, imp*.045); if (imp > 9) stop = .055; if (navigator.vibrate && touch) try { navigator.vibrate(Math.min(80, imp*5)); } catch (e) {} }
  if (imp > 6 && (mine || (imp > 11 && d < 34))) pow(x, 1.9, z, imp > 17 ? pick(['Kerrunch!', 'Whammo!', 'Demolished!']) : imp > 11 ? pick(['Crunch!', 'Wham!', 'Smash!']) : pick(['Bonk!', 'Clang!', 'Thud!']), imp, mine);
}
function wreck(c, by) {
  if (!cars.some(o => o !== c && !o.dead)) { c.hp = 1; return; } // the last car standing always wins
  c.dead = true; c.hp = 0; c.thr = 0; c.boosting = false; c.vy += 4.5; c.place = cars.filter(o => !o.dead).length + 1; hype = 1; c.wear();
  for (let i = 0; i < 16; i++) { glow.add(c.x+rnd(-1,1), 1, c.z+rnd(-1,1), rnd(-3,3), rnd(2,6), rnd(-3,3), rnd(.5,1.1), rnd(.4,.8), pick([[1,.55,.1],[1,.82,.2],[.95,.25,.1]])); smoke.add(c.x, 1.4, c.z, rnd(-3,3), rnd(3,6), rnd(-3,3), rnd(.5,.95), rnd(1,1.8), [.24,.2,.29]); }
  sfx.boom(near(c.x, c.z)); const nm = o => o === player ? 'you' : `#${o.num} ${o.s.name}`;
  if (by && by !== c) { by.kos++; by.boost = Math.min(1, by.boost+.35); }
  if (by === player) { slow = calm ? 0 : .7; pow(c.x, 2.6, c.z, 'Wrecked!', 22, true); say(`You wrecked ${nm(c)}`, true); } else if (c === player) say(by ? `Wrecked by ${nm(by)}` : 'Your engine gave out', true); else say(by ? `${nm(by)} wrecked ${nm(c)}` : `${nm(c)} gave out`);
}

/* ---------- rivals ---------- */
const foe = (a, b) => a !== b && !b.dead && (opt.mode === 'all' || a.kind !== b.kind);
function think(c, dt) {
  const a = c.ai; a.t -= dt; a.back -= dt; const onMe = player && !player.dead ? cars.filter(o => o !== c && !o.dead && o.ai && o.ai.tgt === player).length : 0;
  if (!a.tgt || a.tgt.dead || a.t < 0) { a.t = rnd(2.5, 5); let bs = -1e9; a.tgt = null; const [fx, fz] = c.f; for (const o of cars) if (foe(c, o)) { const dx = o.x-c.x, dz = o.z-c.z, d = Math.hypot(dx, dz), al = (dx*fx+dz*fz)/(d||1), s = -d*.6 + al*7 + (100-o.hp)*.08 + rnd(9) + (o === player ? 3 - Math.max(0, onMe-1)*9 : 0) + (o === a.last ? -5 : 0); if (s > bs) { bs = s; a.tgt = o; } } a.rev = Math.random() < (c.zone.front > 45 ? .6 : .16); a.nerve = rnd(.82, 1); }
  c.hand = false; c.wantBoost = false; const T = a.tgt; if (!T) { c.thr = 0; c.steer = 0; return; }
  if (c.speed < 1.3 && now > 1) a.stuck += dt; else a.stuck = Math.max(0, a.stuck - dt*2);
  if (a.stuck > .65) { a.stuck = 0; a.back = rnd(.8, 1.5); a.bs = pick([-1, 1]); a.bd = a.dir === 1 ? -1 : 1; }
  if (a.back > 0) { c.thr = a.bd; c.steer = a.bs*.8; return; }
  const dir = a.dir = a.rev ? -1 : 1, d = Math.hypot(T.x-c.x, T.z-c.z), lead = clamp(d/16, 0, 1.1); let gx = T.x + T.vx*lead*.8, gz = T.z + T.vz*lead*.8; const s = sdf(gx, gz); if (s > -2) { const n = sdn(gx, gz); gx -= n[0]*(s+2); gz -= n[1]*(s+2); }
  const e = wrap(Math.atan2(gx-c.x, gz-c.z) - c.yaw - (dir < 0 ? Math.PI : 0)); c.steer = clamp(e*2.2, -1, 1)*dir; c.thr = dir*a.nerve; c.hand = Math.abs(e) > 1.3 && c.speed > 8 && d > 7;
  if (Math.abs(e) > 1.9 && d < 9) c.thr = dir*.45; c.wantBoost = dir > 0 && Math.abs(e) < .16 && d > 6 && d < 24 && c.boost > .3;
  const lx = c.x + c.vx*.7, lz = c.z + c.vz*.7; if (sdf(lx, lz) > -1.2 && c.speed > 7) { const n = sdn(lx, lz); if (c.vx*n[0]+c.vz*n[1] > 5) c.thr *= -.6; }
}
function afterHit(c) { const a = c.ai; if (a && c.hits !== a.h) { a.h = c.hits; a.last = a.tgt; if (Math.random() < .75) { a.back = rnd(.55, 1.2); a.bd = -(a.dir||1); a.bs = rnd(-1, 1); a.t = Math.min(a.t, rnd(.6, 1.8)); } } }

/* ---------- sound ---------- */
const sfx = (() => {
  let A, out, eng, nz, crowd; const init = () => { if (A) { A.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { A = new C(); } catch (e) { return; }
    out = A.createGain(); out.gain.value = opt.mute ? 0 : .55; const cp = A.createDynamicsCompressor(); out.connect(cp); cp.connect(A.destination);
    nz = A.createBuffer(1, A.sampleRate*1.5, A.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1;
    const g = A.createGain(), lp = A.createBiquadFilter(); g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 500; const o = ['sawtooth', 'square', 'sawtooth'].map((t, i) => { const x = A.createOscillator(); x.type = t; const q = A.createGain(); q.gain.value = [.5,.25,.35][i]; x.connect(q); q.connect(lp); x.start(); return x; }); lp.connect(g); g.connect(out); eng = { o, g, lp };
    const s = A.createBufferSource(), bp = A.createBiquadFilter(), cg = A.createGain(); s.buffer = nz; s.loop = true; s.playbackRate.value = .7; bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = .6; cg.gain.value = 0; s.connect(bp); bp.connect(cg); cg.connect(out); s.start(); crowd = { cg, bp }; };
  const burst = (v, f, q, len, type = 'bandpass', rate = 1) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(), t = A.currentTime; s.buffer = nz; s.playbackRate.value = rate; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(60, f*.3), t+len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+len); s.connect(b); b.connect(g); g.connect(out); s.start(t, rnd(.8), len+.05); };
  const tone = (type, f0, f1, v, len, at = 0) => { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime+at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t+len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t+len); o.connect(g); g.connect(out); o.start(t); o.stop(t+len+.02); }; let last = 0;
  return { init, crash(i, d) { if (!A) return; const t = A.currentTime; if (t-last < .03) return; last = t; const v = clamp(i/16, .1, 1) * clamp(1.15-d/60, .08, 1); burst(v*.9, 2600, .7, .16+i*.012); burst(v*.7, 700, .5, .3, 'lowpass'); tone('sine', 120, 38, v*.9, .22); tone('square', rnd(300, 520), rnd(140, 210), v*.09, .12); if (i > 9) for (let k = 0; k < 4; k++) tone('triangle', rnd(1500, 3800), rnd(900, 1500), v*.07, .09, .05+k*.06); },
    boom(d) { if (!A) return; const v = clamp(1.2-d/70, .2, 1); burst(v, 900, .4, 1.1, 'lowpass', .5); tone('sine', 95, 26, v, .8); }, beep(f, l = .18) { if (A) tone('square', f, f, .16, l); }, horn() { if (A) { tone('sawtooth', 392, 388, .16, .4); tone('sawtooth', 494, 490, .16, .4); } },
    tick(c, on) { if (!A) return; const t = A.currentTime, live = on && c && !c.dead, sp = live ? Math.abs(c.vf||0) : 0, gear = (sp % 6.5)/6.5, f = c && c.kind === 'fj' ? 38 : 52, hz = f*(1 + gear*.9 + sp*.035 + (live && c.boosting ? .5 : 0)); eng.o[0].frequency.setTargetAtTime(hz, t, .05); eng.o[1].frequency.setTargetAtTime(hz/2, t, .05); eng.o[2].frequency.setTargetAtTime(hz*1.51, t, .05); eng.lp.frequency.setTargetAtTime(300+sp*55+(live && c.thr ? 350 : 0), t, .08); eng.g.gain.setTargetAtTime(live ? .13+Math.abs(c.thr)*.07 : 0, t, .1); crowd.cg.gain.setTargetAtTime(on ? .03+hype*.2 : .012, t, .25); crowd.bp.frequency.setTargetAtTime(750+hype*600, t, .3); },
    mute(m) { if (out) out.gain.value = m ? 0 : .55; }, hush() { if (A) { eng.g.gain.setTargetAtTime(0, A.currentTime, .05); crowd.cg.gain.setTargetAtTime(0, A.currentTime, .1); } } };
})();

/* ---------- input ---------- */
const keys = {}, stick = { x: 0, y: 0, on: false }, btn = {}; let touch = matchMedia('(pointer: coarse)').matches;
const setTouch = v => { touch = v; document.body.classList.toggle('touch', v); }; setTouch(touch);
const DRIVE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (state === 'play' || state === 'count') { if (DRIVE.includes(e.code)) e.preventDefault(); if (!e.repeat) { if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyH') sfx.horn(); if (e.code === 'KeyC') camMode = (camMode+1) % 3; if (e.code === 'KeyM') mute(); } } else if (paused && (e.code === 'KeyP' || e.code === 'Escape')) pause(); keys[e.code] = true; });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in btn) btn[k] = false; stick.x = stick.y = 0; if (state === 'play' && !paused) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !paused) pause(); });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) setTouch(true); }, true);
{ const z = $('stick'), k = z.firstElementChild; let id = null; const mv = e => { const r = z.getBoundingClientRect(), R0 = r.width/2; let x = (e.clientX-r.left-R0)/(R0*.75), y = (e.clientY-r.top-R0)/(R0*.75); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; k.style.transform = `translate(${x*R0*.6}px,${y*R0*.6}px)`; };
  z.addEventListener('pointerdown', e => { id = e.pointerId; try { z.setPointerCapture(id); } catch (x) {} mv(e); e.preventDefault(); }); z.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); const up = e => { if (e.pointerId === id) { id = null; stick.x = stick.y = 0; k.style.transform = ''; } }; z.addEventListener('pointerup', up); z.addEventListener('pointercancel', up);
  for (const b of document.querySelectorAll('#pads button')) { const s = v => e => { btn[b.dataset.k] = v; e.preventDefault(); }; b.addEventListener('pointerdown', s(true)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, s(false)); } }
addEventListener('contextmenu', e => { if (state === 'play') e.preventDefault(); });
let padPause = false;
function control(c) {
  const K = (...a) => a.some(k => keys[k]); let t = (K('KeyW', 'ArrowUp') ? 1 : 0) - (K('KeyS', 'ArrowDown') ? 1 : 0), s = (K('KeyA', 'ArrowLeft') ? 1 : 0) - (K('KeyD', 'ArrowRight') ? 1 : 0), h = K('Space') || btn.hand, b = K('ShiftLeft', 'ShiftRight') || btn.boost;
  if (stick.x || stick.y) { s = -clamp(stick.x*1.25, -1, 1); t = stick.y < .3 ? (Math.hypot(stick.x, stick.y) > .2 ? 1 : 0) : -1; } if (btn.rev) t = -1; if (b && !t) t = 1;
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (g) { const x = Math.abs(g.axes[0]) > .15 ? g.axes[0] : 0, B = i => g.buttons[i] ? g.buttons[i].value : 0; if (x) s = -x; if (B(7) > .1) t = B(7); if (B(6) > .1) t = -B(6); h = h || B(1) > .5; b = b || B(0) > .5; const p = B(9) > .5; if (p && !padPause) pause(); padPause = p; }
  c.steer += clamp(s-c.steer, -.09, .09); c.thr = t; c.hand = !!h; c.wantBoost = !!b;
}

/* ---------- comic words, feed, HUD ---------- */
const words = Array.from({ length: 6 }, () => { const e = document.createElement('div'); e.className = 'pow'; e.innerHTML = '<svg viewBox="-110 -80 220 160" aria-hidden="true"><path/><path/></svg><b></b>'; $('fx').append(e); return { e, t: 9 }; }); let wi = 0;
const star = (k, r0) => { let s = ''; for (let i = 0; i < 26; i++) { const a = i/26*TAU, r = (i%2 ? .66 : 1)*(1+(Math.sin(i*7.3+r0)*.13)); s += `${i ? 'L' : 'M'}${(Math.cos(a)*100*r*k).toFixed(0)} ${(Math.sin(a)*70*r*k).toFixed(0)}`; } return s+'Z'; };
function pow(x, y, z, t, i, mine) { const w = words[wi = (wi+1) % words.length]; Object.assign(w, { x, y, z, t: 0, s: clamp(.55+i*.032, .6, 1.25)*(mine ? 1 : .62)*(W < 600 ? .72 : 1), r: rnd(-14, 14) }); const p = w.e.querySelectorAll('path'), r = rnd(9); p[0].setAttribute('d', star(1, r)); p[1].setAttribute('d', star(.78, r+1)); w.e.lastChild.textContent = t; w.e.className = 'pow k' + (Math.random()*3|0); }
const pv = new THREE.Vector3(), proj = (x, y, z) => { pv.set(x, y, z).project(cam); return pv.z < 1 ? [(pv.x+1)/2*W, (1-pv.y)/2*H] : null; };
function say(t, big) { const e = document.createElement('p'); e.textContent = t; if (big) e.className = 'me'; $('feed').prepend(e); while ($('feed').children.length > 3) $('feed').lastChild.remove(); setTimeout(() => e.remove(), 4200); }
const tags = Array.from({ length: 12 }, () => { const e = document.createElement('div'); e.className = 'tag'; e.innerHTML = '<span></span><i><u></u></i>'; $('fx').append(e); return e; });
const mm = $('map'), mc = mm.getContext('2d'); let hudT = 0;
const wearCol = v => v > 70 ? '#e02b22' : v > 40 ? '#ff8424' : v > 15 ? '#ffd23f' : '#fdf6e6';
function hud(dt) {
  const show = state === 'play' || state === 'count';
  for (const w of words) { w.t += dt; const p = w.t < .85 && proj(w.x, w.y, w.z); if (!p) { w.e.style.visibility = 'hidden'; continue; } const k = w.t < .1 ? .4 + w.t*8 : w.t < .18 ? 1.2-(w.t-.1)*2.5 : 1, o = w.t > .65 ? 1-(w.t-.65)*5 : 1; w.e.style.visibility = 'visible'; w.e.style.opacity = o; w.e.style.transform = `translate(${clamp(p[0], 90, W-90)}px,${clamp(p[1], 90, H-60) - w.t*26}px) translate(-50%,-50%) rotate(${w.r}deg) scale(${w.s*k})`; }
  tags.forEach((e, i) => { const c = cars[i], d = c && near(c.x, c.z), p = show && c && c !== player && !c.dead && d < 48 && proj(c.x, c.s.h+.75, c.z); if (!p || p[0] < 0 || p[0] > W) { e.style.visibility = 'hidden'; return; } e.style.visibility = 'visible'; e.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%) scale(${clamp(16/d, .55, 1)})`; const h = Math.ceil(c.hp); if (e._h !== h || e._c !== c) { e._h = h; e._c = c; e.firstChild.textContent = c.num; e.firstChild.style.background = c.paint; e.lastChild.firstChild.style.width = h+'%'; e.classList.toggle('ally', opt.mode === 'team' && c.kind === opt.car); } });
  if ((hudT -= dt) > 0 || !player) return; hudT = .08;
  const p = player, z = p.zone; for (const k in z) $('z-'+k).style.fill = wearCol(z[k]); $('hp').textContent = Math.ceil(Math.max(0, p.hp)) + '%'; $('hpb').style.width = Math.max(0, p.hp)+'%'; $('hpb').style.background = p.hp < 25 ? '#e02b22' : p.hp < 50 ? '#ff8424' : '#16b3a6'; $('bob').style.width = p.boost*100+'%';
  const live = cars.filter(c => !c.dead); $('left').textContent = opt.mode === 'team' ? `${live.filter(c => c.kind === 'fj').length} FJ, ${live.filter(c => c.kind === 'focus').length} Focus` : `${live.length} left`; $('clock').textContent = `${Math.floor(Math.max(0,now)/60)}:${String(Math.floor(Math.max(0,now)%60)).padStart(2, '0')}`; $('warn').hidden = !(state === 'play' && !p.dead && p.idle > 14);
  const w = mm.width, h = mm.height, S = w/(HX*2+6), X = v => w/2 - v*S, Z = v => h/2 - v*S; mc.clearRect(0, 0, w, h); mc.lineWidth = 5; mc.strokeStyle = '#1d1526'; mc.fillStyle = '#e08a4a'; mc.beginPath(); mc.roundRect(X(HX), Z(HZ), HX*2*S, HZ*2*S, RAD*S); mc.fill(); mc.stroke(); mc.fillStyle = '#8d4b2a'; for (const m of MUD) { mc.beginPath(); mc.arc(X(m[0]), Z(m[1]), m[2]*S, 0, 7); mc.fill(); }
  for (const c of [...cars].sort((a, b) => (a === p) - (b === p) || b.dead - a.dead)) { mc.save(); mc.translate(X(c.x), Z(c.z)); mc.rotate(-c.yaw); const q = c === p ? 1.5 : 1, a = c.s.hw*S*2.1*q, b = c.s.hl*S*1.7*q; mc.fillStyle = c.dead ? '#5a4650' : c.paint; mc.lineWidth = c === p ? 5 : 3; mc.strokeStyle = c === p ? '#fff' : '#1d1526'; mc.beginPath(); if (c === p) { mc.moveTo(0, -b*1.3); mc.lineTo(a, b); mc.lineTo(-a, b); mc.closePath(); mc.stroke(); mc.strokeStyle = '#1d1526'; mc.lineWidth = 2; } else mc.rect(-a/2, -b/2, a, b); mc.stroke(); mc.fill(); mc.restore(); }
}

/* ---------- match flow ---------- */
let state = 'menu', paused = false, now = 0, hype = 0, shake = 0, stop = 0, slow = 0, count = 0, camMode = 0, over = false, resT = 0, menuT = 0;
const show = s => { state = s; document.body.dataset.s = s; };
function clear() { cars.forEach(c => c.free()); debris.forEach(d => { d.m.geometry.dispose(); d.m.removeFromParent(); }); cars = []; debris.length = 0; player = null; nextId = 0; smoke.clear(); glow.clear(); const z = new THREE.Matrix4().makeScale(0,0,0); for (let i = 0; i < SK; i++) skid.setMatrixAt(i, z); skid.instanceMatrix.needsUpdate = true; $('feed').textContent = ''; }
function garage() {
  clear(); paused = false; $('pause').hidden = true; show('menu'); const other = opt.car === 'fj' ? 'focus' : 'fj', p2 = opt.paint === 2 ? 0 : 2;
  const mk = (k, p, n, x, z, y) => { const c = new Car(k, p, n, x, z, y); cars.push(c); return c; };
  player = mk(opt.car, PAINTS[opt.paint][1], opt.num, 0, 0, .55); mk(other, PAINTS[p2][1], '88', 5.2, -5.4, -.5); mk('focus', PAINTS[4][1], '31', -6.4, -9, 1.1); mk('fj', PAINTS[6][1], '54', 1.2, -12, .1); mk('focus', PAINTS[5][1], '19', 10.5, -11, -.9); ui();
}
function start() {
  sfx.init(); clear(); $('result').hidden = true; $('pause').hidden = true; paused = false; over = false; now = 0; hype = .4; slow = stop = 0; const n = opt.rivals+1, team = opt.mode === 'team', kinds = [opt.car]; const other = opt.car === 'fj' ? 'focus' : 'fj';
  for (let i = 1; i < n; i++) kinds.push(team ? (i % 2 ? other : opt.car) : (i % 2 ? other : opt.car));
  const cols = PAINTS.map(p => p[1]).filter((_, i) => i !== opt.paint).sort(() => Math.random()-.5), nums = new Set([opt.num]); const cnt = { fj: 0, focus: 0 }, half = n/2;
  kinds.forEach((k, i) => { let x, z, yaw; if (team) { const j = cnt[k]++, sd = k === opt.car ? -1 : 1; z = (j-(half-1)/2)*(half > 4 ? 6 : 8); x = sd*25; yaw = Math.atan2(-sd, 0); } else { const a = i/n*TAU + Math.PI; x = Math.sin(a)*31; z = Math.cos(a)*21; yaw = Math.atan2(-x, -z); }
    let num = opt.num; if (i) { do num = String(2+Math.random()*97|0).padStart(2, '0'); while (nums.has(num)); nums.add(num); } const c = new Car(k, i ? cols[(i-1) % cols.length] : PAINTS[opt.paint][1], num, x, z, yaw); if (i) c.ai = { t: 0, back: 0, stuck: 0, dir: 1, bd: -1, bs: 0, h: 0, nerve: 1 }; else player = c; cars.push(c); });
  count = 3.2; $('count').textContent = '3'; camYaw = player.yaw; snap = true; show('count'); if (document.activeElement) document.activeElement.blur(); try { window.focus(); } catch (e) {}
}
function finish() {
  const live = cars.filter(c => !c.dead), team = opt.mode === 'team', kinds = new Set(live.map(c => c.kind)); const done = team ? kinds.size < 2 : live.length < 2;
  if (!done && !player.dead) return; if (done && over) return; if (player.dead && !done && resT > 0) { return; }
  const won = team ? done && live.length && live[0].kind === opt.car : live[0] === player && !player.dead; const n = cars.length, pl = player.dead ? player.place : 1, ord = x => x + (x%100 > 10 && x%100 < 14 ? 'th' : ['th','st','nd','rd'][x%10] || 'th');
  if (done) over = true; const nm = opt.car === 'fj' ? 'FJs' : 'Focuses', on = opt.car === 'fj' ? 'Focuses' : 'FJs';
  $('r-t').textContent = won ? (team ? `${nm} win!` : 'Last one rolling!') : team ? (done ? `${on} win` : 'Wrecked!') : done && !player.dead ? 'Match over' : 'Wrecked!';
  $('r-s').textContent = team ? (done ? (won ? `Your side has ${live.length} still running.` : 'Your whole side is scrap.') : `Your side still has ${live.filter(c => c.kind === opt.car).length} in it.`) : won ? `You outlasted all ${n-1} rivals.` : `You finished ${ord(pl)} of ${n}.`;
  if (!resT) { $('r-n').innerHTML = [[player.kos, 'wrecked'], [player.hits, 'hits'], [Math.round(player.dealt), 'damage dealt'], [$('clock').textContent, 'on the clock']].map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join(''); if (won && !team || player.kos) { const b = opt.best || 0; if (player.kos > b) { opt.best = player.kos; save(); } } resT = 1.6; }
  $('r-b').textContent = opt.best ? `Most cars you've wrecked in one match: ${opt.best}` : ''; if (done) hype = 1;
}
function pause() { if (state !== 'play' && !paused) return; paused = !paused; $('pause').hidden = !paused; if (paused) { sfx.hush(); $('resume').focus(); } else document.activeElement.blur(); }
function mute() { opt.mute = !opt.mute; sfx.mute(opt.mute); save(); ui(); }

/* ---------- menu ---------- */
function ui() {
  const s = SPECS[opt.car]; for (const b of document.querySelectorAll('[data-car]')) b.setAttribute('aria-pressed', b.dataset.car === opt.car); for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === opt.mode); for (const b of document.querySelectorAll('[data-riv]')) b.setAttribute('aria-pressed', +b.dataset.riv === opt.rivals);
  $('blurb').textContent = s.blurb; $('stats').innerHTML = Object.entries(s.stats).map(([k, v]) => `<li><span>${k}</span><i><u style="width:${v}%"></u></i></li>`).join(''); $('paints').innerHTML = PAINTS.map((p, i) => `<button type="button" data-p="${i}" aria-label="${p[0]}" title="${p[0]}" aria-pressed="${i === opt.paint}" style="--c:${p[1]}"></button>`).join(''); $('num').value = opt.num; for (const b of document.querySelectorAll('.mute')) { b.textContent = opt.mute ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', !opt.mute); }
}
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.car) { opt.car = d.car; save(); garage(); } else if (d.p) { opt.paint = +d.p; save(); garage(); const q = document.querySelector(`[data-p="${d.p}"]`); if (q) q.focus(); } else if (d.mode) { opt.mode = d.mode; save(); ui(); } else if (d.riv) { opt.rivals = +d.riv; save(); ui(); } else if (b.classList.contains('mute')) { sfx.init(); mute(); } else if (d.go) start(); else if (d.garage) { $('result').hidden = true; sfx.hush(); garage(); } else if (b.id === 'resume' || b.id === 'pbtn') pause(); else if (b.id === 'cbtn') camMode = (camMode+1) % 3; });
$('num').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); e.target.value = v; if (v) { opt.num = v; save(); const t = player.tex; player.tex = numTex(v); player.mat.uniforms.uMap.value = player.tex; t.dispose(); } }); $('num').addEventListener('blur', e => { e.target.value = opt.num; });

/* ---------- camera ---------- */
let camYaw = 0, snap = true, fov = 60; const cp = new THREE.Vector3(), ct = new THREE.Vector3();
function camera(dt) {
  const p = player; if (!p) return; const tall = W/H < .8;
  if (state === 'menu') { const wide = W >= 860; menuT += dt; const a = .15 + (calm ? 0 : Math.sin(menuT*.25)*.35), d = wide ? 7.6 : tall ? 9.6 : 8.4; cam.position.set(Math.sin(a)*d, 2.5, Math.cos(a)*d); cam.lookAt(.2, .95, 0); fov = 46; cam.fov = fov; if (wide) cam.setViewOffset(W, H, -W*.2, -H*.03, W, H); else cam.setViewOffset(W, H, 0, H*.27, W, H); cam.updateProjectionMatrix(); snap = true; return; }
  if (cam.view && cam.view.enabled) cam.clearViewOffset();
  if (state === 'end' || p.dead) { menuT += dt; const live = cars.filter(c => !c.dead), f = live.length ? live.reduce((s, c) => [s[0]+c.x/live.length, s[1]+c.z/live.length], [0, 0]) : [p.x, p.z], k = clamp(menuT*.2, 0, 1), fx = lerp(p.x, f[0]*.6, k), fz = lerp(p.z, f[1]*.6, k), a = menuT*.12; cp.set(fx+Math.sin(a)*19, 12, fz+Math.cos(a)*19); ct.set(fx, .5, fz); cam.position.lerp(cp, 1-Math.exp(-1.6*dt)); cam._l = (cam._l || ct.clone()).lerp(ct, 1-Math.exp(-3*dt)); cam.lookAt(cam._l); return; }
  menuT = 0; const back = keys.KeyR || btn.look, D = [8.2, 12, 5.8][camMode], Hh = [4.1, 8.5, 2.7][camMode]*(p.kind === 'fj' ? 1.08 : 1); const rev = p.vf < -4 ? 1.18 : 1;
  camYaw += wrap(p.yaw-camYaw)*(snap ? 1 : 1-Math.exp(-(5.2)*dt)); const y = camYaw + (back ? Math.PI : 0), d = D*(tall ? 1.2 : 1)*rev; cp.set(p.x-Math.sin(y)*d, Hh*(tall ? 1.2 : 1), p.z-Math.cos(y)*d); const s = sdf(cp.x, cp.z); if (s > 3) { const n = sdn(cp.x, cp.z); cp.x -= n[0]*(s-3); cp.z -= n[1]*(s-3); cp.y += (s-3)*.55; }
  ct.set(p.x+Math.sin(y)*3.4, 1.15, p.z+Math.cos(y)*3.4); const k = snap || back !== cam._b ? 1 : 1-Math.exp(-11*dt); cam._b = back; cam.position.lerp(cp, k); cam._l = snap || k === 1 ? ct.clone() : cam._l.lerp(ct, 1-Math.exp(-16*dt)); snap = false;
  shake = Math.max(0, shake-dt*2.1); const q = calm ? 0 : Math.min(shake, .8)*.42; if (q) cam.position.add(pv.set(rnd(-q, q), rnd(-q, q), rnd(-q, q))); cam.position.y = Math.max(1, cam.position.y); cam.lookAt(cam._l);
  fov = lerp(fov, (tall ? 74 : 60) + (p.boosting ? 13 : 0) + clamp(p.speed/22, 0, 1)*5, 1-Math.exp(-6*dt)); cam.fov = fov; cam.updateProjectionMatrix();
}

/* ---------- loop ---------- */
const STEP = 1/90; let acc = 0, last = 0, slowF = 0, frames = 0;
function step(dt) {
  if (state === 'play' || state === 'end') now += dt;
  for (const c of cars) { if (state === 'play' || state === 'end') { if (!c.dead) { if (c === player) control(c); else think(c, dt); c.idle += dt; if (c.idle > 20 && state === 'play') { c.hp -= 3.5*dt; if (c.hp <= 0) wreck(c, null); } } } else { c.thr = 0; c.steer = 0; } c.drive(dt); }
  for (let i = 0; i < cars.length; i++) for (let j = i+1; j < cars.length; j++) crash(cars[i], cars[j]);
  for (const c of cars) { walls(c); afterHit(c); }
}
function trails(dt) {
  for (const c of cars) {
    const [fx, fz] = c.f, sl = Math.abs(c.vl||0), on = !c.dead && (sl > 2.6 || c.hand && c.speed > 4 || c.boosting); const w = [-1, 1].map(s => [c.x - fx*1.25 + fz*s*c.s.wx, c.z - fz*1.25 - fx*s*c.s.wx]); if (on && c.prev) w.forEach((p, i) => mark(c.prev[i][0], c.prev[i][1], p[0], p[1], c.s.ww)); c.prev = on ? w : null;
    c.sm -= dt; if (c.sm > 0) continue; c.sm = .05; if (!c.dead && c.speed > 5 && (on || Math.random() < .22)) { const p = pick(w); smoke.add(p[0], .25, p[1], c.vx*.15+rnd(-1,1), rnd(.4,1.4), c.vz*.15+rnd(-1,1), rnd(.25,.5)*(on ? 1.35 : 1), rnd(.4,.8), c.mud ? [.50,.27,.16] : [.96,.72,.48]); }
    if (c.boosting) for (const s of [-1, 1]) glow.add(c.x-fx*c.s.hl+fz*s*.4, .45, c.z-fz*c.s.hl-fx*s*.4, c.vx*.5-fx*5, rnd(.2,1), c.vz*.5-fz*5, rnd(.22,.34), .22, pick([[1,.85,.25],[1,.5,.1],[.5,.9,1]]));
    const e = c.s.hl*.68; if (c.hp < 50 && Math.random() < (c.dead ? .5 : c.hp < 22 ? .6 : .28)) { const v = c.hp < 22 ? [.27,.23,.32] : [.86,.86,.9]; smoke.add(c.x+fx*e+rnd(-.3,.3), c.s.h*.66, c.z+fz*e+rnd(-.3,.3), c.vx*.35+rnd(-.4,.4), rnd(2,3.4), c.vz*.35+rnd(-.4,.4), rnd(.22,.44), rnd(.8,1.4), v); if (c.hp < 14 && now-(c.dieT||now) < 25) glow.add(c.x+fx*e+rnd(-.4,.4), c.s.h*.6, c.z+fz*e+rnd(-.4,.4), c.vx*.5, rnd(1,2.6), c.vz*.5, rnd(.18,.36), rnd(.25,.45), pick([[1,.55,.1],[1,.82,.2]])); }
  }
}
function flyParts(dt) { for (const d of debris) { if (d.t > 6) continue; const m = d.m; d.t += dt; d.vy -= 20*dt; m.position.x += d.vx*dt; m.position.y += d.vy*dt; m.position.z += d.vz*dt; m.rotation.x += d.rx*dt; m.rotation.y += d.ry*dt; const pivot = m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere); pv.copy(pivot.center).applyMatrix4(m.matrixWorld); if (pv.y < .3 && d.vy < 0) { m.position.y += .3-pv.y; d.vy *= -.35; d.vx *= .6; d.vz *= .6; d.rx *= .45; d.ry *= .5; if (Math.abs(d.vy) < 1) { d.vy = 0; d.rx = 0; } } const s = sdf(pv.x, pv.z); if (s > -.5) { const n = sdn(pv.x, pv.z), v = d.vx*n[0]+d.vz*n[1]; if (v > 0) { d.vx -= n[0]*v*1.5; d.vz -= n[1]*v*1.5; } } } }
function render() { drawWheels(); SKY.position.copy(cam.position); R.setRenderTarget(RT); R.render(scene, cam); R.setRenderTarget(null); R.render(qs, qc); }
function tick(raw) {
  let dt = paused ? 0 : raw; if (stop > 0) { stop -= raw; dt *= .08; } if (slow > 0) { slow -= raw; dt *= .35; }
  if (state === 'count' && dt) { const a = Math.ceil(count); count -= raw; const b = Math.ceil(count); if (a !== b && b > 0 && b < 4) sfx.beep(330); $('count').textContent = b > 0 ? Math.min(b, 3) : "Wreck 'em!"; if (count <= 0) { sfx.beep(660, .5); show('play'); hype = 1; setTimeout(() => { $('count').textContent = ''; }, 900); } }
  acc += dt; let n = 0; while (acc >= STEP && n < 9) { step(STEP); acc -= STEP; n++; } if (n === 9) acc = 0;
  U.uTime.value += calm ? 0 : dt; hype = Math.max(state === 'menu' ? .1 : .06, hype-dt*.35); U.uHype.value = calm ? 0 : hype;
  if (dt) { for (const c of cars) c.sync(dt); trails(dt); smoke.step(dt); glow.step(dt); flyParts(dt); }
  camera(paused ? 0 : raw); post.uniforms.t.value += calm ? 0 : raw; post.uniforms.sp.value = lerp(post.uniforms.sp.value, state === 'play' && player.boosting && !calm ? .75 : 0, .15); post.uniforms.hurt.value = state === 'play' && player && !player.dead && player.hp < 25 ? .55 : 0;
  hud(raw); if (!paused) sfx.tick(player, state === 'play' || state === 'end' || state === 'count');
  if (state === 'play' && !paused) { finish(); if (resT > 0) { resT -= raw; if (resT <= 0) { resT = 0; show('end'); $('result').hidden = false; $('again').focus({ preventScroll: true }); } } } else if (state === 'end' && !over) { const k = resT; resT = 1; if (cars.filter(c => !c.dead).length && (opt.mode === 'team' ? new Set(cars.filter(c => !c.dead).map(c => c.kind)).size < 2 : cars.filter(c => !c.dead).length < 2)) finish(); resT = k; if (opt.mode === 'team' && !over) $('r-s').textContent = `Your side still has ${cars.filter(c => !c.dead && c.kind === opt.car).length} in it.`; }
}
function loop(t) {
  requestAnimationFrame(loop); const raw = Math.min(.1, (t-last)/1000 || .016); last = t; tick(raw); render();
  if (!document.hidden && ++frames > 40) { slowF = lerp(slowF, raw, .04); if (slowF > .027 && quality > .5) { quality -= .17; slowF = .012; frames = 0; resize(); } }
}
window.derby = { get cars() { return cars; }, get player() { return player; }, get state() { return state; }, opt, keys, start, garage, tick, render, info: () => R.info.render, THREE, scene };
garage(); $('load').remove(); document.body.classList.add('ready'); requestAnimationFrame(loop);
if (document.fonts) Promise.all([document.fonts.load('60px Knewave')]).then(() => { if (state === 'menu') garage(); }, () => {});
})();
