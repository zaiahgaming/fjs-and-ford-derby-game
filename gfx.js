// Shared helpers and the cel renderer: flat light bands, halftone shadows, inked outlines.
const WN = 470, CELL = 5, HALF = 1175; // the world's height map: cells a side, metres a cell, half the width
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { x = clamp((x-a)/(b-a), 0, 1); return x*x*(3-2*x); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;

let R;
try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) {}
if (!R || !R.capabilities.isWebGL2) { $('load').textContent = 'This game needs WebGL 2. Turn on hardware acceleration in your browser, or try another one.'; throw new Error('WebGL 2 is not available'); }
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SUN = new THREE.Vector3(-34, 58, 26), sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true;
sun.shadow.bias = -.0008; sun.shadow.normalBias = .035; scene.add(sun, sun.target);
let shSpan = 0;
function aimSun(x, y, z, span) {
  const g = span / 128; x = Math.round(x/g)*g; z = Math.round(z/g)*g; sun.target.position.set(x, y, z); sun.position.copy(SUN).multiplyScalar(span > 58 ? 1 : 1.5).add(sun.target.position); sun.target.updateMatrixWorld();
  if (span !== shSpan) { shSpan = span; Object.assign(sun.shadow.camera, { left: -span, right: span, top: span*.82, bottom: -span*.82, near: 5, far: 190 }); sun.shadow.camera.updateProjectionMatrix(); }
}

const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const v3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });
const U = { uTime: { value: 0 }, uHype: { value: 0 }, uPx: { value: 1 }, uFar: { value: 95 }, uShade: v3(), uMid: v3(), uHi: v3(), uHaze: v3(), uHz: v3(), uS0: v3(), uS1: v3(), uS2: v3(), uSunC: v3(), uStar: { value: 0 } };
// moods: shade, mid and light tints for every surface, sky from horizon up, haze [near, far, strength]
const THEMES = {
  day:    { uShade: [.55,.47,.74], uMid: [.83,.78,.90], uHi: [1.07,1.04,.98], uHaze: [.62,.86,.93], uS0: [.99,.93,.72], uS1: [.56,.87,.93], uS2: [.13,.62,.86], uSunC: [1,.97,.80], uStar: 0 },
  gold:   { uShade: [.52,.37,.62], uMid: [.92,.68,.68], uHi: [1.12,.97,.82], uHaze: [.98,.72,.52], uS0: [1,.80,.42], uS1: [.98,.56,.40], uS2: [.55,.34,.62], uSunC: [1,.92,.60], uStar: 0 },
  night:  { uShade: [.27,.24,.52], uMid: [.44,.42,.78], uHi: [.74,.74,1.06], uHaze: [.22,.20,.46], uS0: [.60,.28,.58], uS1: [.23,.18,.46], uS2: [.08,.08,.24], uSunC: [.96,.96,.90], uStar: 1 },
  frost:  { uShade: [.52,.60,.86], uMid: [.80,.86,.97], uHi: [1.03,1.04,1.06], uHaze: [.82,.92,.98], uS0: [.98,.90,.90], uS1: [.72,.88,.97], uS2: [.36,.64,.88], uSunC: [1,1,.94], uStar: 0 },
  dusk:   { uShade: [.44,.30,.58], uMid: [.84,.58,.68], uHi: [1.12,.88,.80], uHaze: [.86,.48,.50], uS0: [1,.68,.36], uS1: [.90,.38,.44], uS2: [.34,.20,.50], uSunC: [1,.86,.52], uStar: .4 }
};
function mood(a, b = a, t = 0) { const A = THEMES[a], B = THEMES[b]; for (const k in A) if (k === 'uStar') U[k].value = lerp(A[k], B[k], t); else U[k].value.set(...A[k].map((v, i) => lerp(v, B[k][i], t))); }
mood('day'); U.uHz.value.set(75, 330, .55);
const VS = `
attribute vec3 aCol; attribute vec2 aKP;
#ifdef PED
attribute float aWalk;
#endif
#if defined(PED) || defined(CROWD)
attribute vec3 aSkin, aHair, aLegs;
#endif
varying vec3 vN, vV, vCol, vW, vG; varying vec2 vKP, vUv2;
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
    if(position.y>.3 && abs(position.x)>.255) transformed.y += uHype*.5;
  #endif
  #ifdef SWAY
    vec3 ip = instanceMatrix[3].xyz; transformed.x += sin(uTime*1.4+ip.x*.3+ip.z*.2)*.035*max(position.y-1.,0.);
  #endif
  #ifdef PED
    // walking swings the arms and legs; 2 waves one arm; 3 throws both up
    float pw = min(aWalk, 1.) * (aWalk > 1.5 ? 0. : 1.), sw = sin(uTime*9.+float(gl_InstanceID)*1.7), sd = sign(position.x), arm = step(.24, abs(position.x))*step(position.y, 1.43)*step(.75, position.y);
    transformed.z += sw*sd*pw*(max(.85-position.y, 0.)*.6 - arm*(1.43-position.y)*.8);
    if(arm>.5 && (aWalk>2.5 || (aWalk>1.5 && position.x>0.))){ transformed.y = 2.8-position.y; transformed.x += sin(uTime*11.)*.14*(1.43-position.y)*2.; }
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
    vCol = aCol.r<0. ? instanceColor*(1.+aCol.g) : aCol;
  #endif
  #if defined(PED) || defined(CROWD)
    if(aCol.r<-3.5) vCol = aLegs; else if(aCol.r<-2.5) vCol = aHair; else if(aCol.r<-1.5) vCol = aSkin;
  #endif
  vW = (modelMatrix*w).xyz;
  #ifdef USE_INSTANCING
    vG = vW;
  #else
    vG = position; // the shine on a car's glass belongs to the car, or it would race across at speed
  #endif
  vN = transformedNormal; vV = mvPosition.xyz; vKP = aKP; vUv2 = uv;
}`;
const FS = `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
varying vec3 vN, vV, vCol, vW, vG; varying vec2 vKP, vUv2;
uniform sampler2D uMap; uniform float uId, uPx, uTime; uniform float uFar; uniform vec3 uShade, uMid, uHi, uHaze, uHz; uniform float uStar;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }
float band(float e, float x){ float f=fwidth(x)*.75+.0015; return smoothstep(e-f,e+f,x); }
void main(){
  #if defined(TERRAIN) || defined(WATER)
    vec4 tx = texture2D(uMap, (vW.xz/5.+${WN/2}.5)/${WN+1}.);
  #else
    vec4 tx = texture2D(uMap, vUv2); if(tx.a<.5) discard;
  #endif
  vec3 n = normalize(vN)*(gl_FrontFacing?1.:-1.), v = normalize(-vV), alb = vCol*tx.rgb;
  float k = vKP.x, dist = length(vV);
  #ifdef TERRAIN
    // crisp biome edges come from thresholding soft weights against noise
    float n1 = vn(vW.xz*.09), n2 = vn(vW.xz*.33), nn = (n1*.7+n2*.3-.5);
    vec3 wn = (vec4(n,0.)*viewMatrix).xyz;
    alb = mix(vec3(.45,.73,.29), vec3(.55,.80,.33), band(.52,n1)); alb = mix(alb, vec3(.38,.64,.27), band(.70,n2)*band(.45,n1));
    float sd = band(.5, tx.r+nn*.35); alb = mix(alb, mix(vec3(.96,.84,.56), vec3(.93,.72,.44), band(.55,n1)), sd);
    alb = mix(alb, mix(vec3(.80,.55,.34), vec3(.74,.48,.30), band(.5,n2)), band(.5, tx.b+nn*.25)*step(tx.g,.4));
    float sn = band(.5, tx.g+nn*.45); alb = mix(alb, mix(vec3(.96,.98,1.), vec3(.84,.92,.98), band(.56,n1)), sn);
    // the city stands on paving slabs
    float ct = band(.5, smoothstep(142.,122.,length(vW.xz-vec2(-205.,195.)))+nn*.12)*step(1.6,vW.y); vec2 sl = abs(fract(vW.xz/4.)-.5); alb = mix(alb, mix(vec3(.74,.71,.80), vec3(.64,.61,.72), max(step(.485,max(sl.x,sl.y))*step(dist,60.), band(.6,n2)*.6)), ct);
    // Timber Island: mossy floor under the redwoods. Cinder Island: ash, basalt and glowing cracks
    float tb = band(.5, smoothstep(262.,215.,length(vW.xz-vec2(-790.,20.)))+nn*.3)*(1.-sd); alb = mix(alb, mix(vec3(.28,.52,.27), vec3(.42,.40,.22), band(.56,n1)), tb);
    float vd = length(vW.xz-vec2(790.,60.)), ash = band(.5, smoothstep(215.,150.,vd)+nn*.35); alb = mix(alb, mix(vec3(.36,.30,.38), vec3(.27,.22,.31), band(.52,n1)), ash);
    float rk = band(.27, (1.-wn.y)+nn*.10); vec3 rc = mix(vec3(.62,.52,.55), vec3(.86,.50,.33), sd); rc = mix(rc, vec3(.31,.25,.35), ash); rc = mix(rc, rc*.86, step(.5, fract(vW.y*.22+n1*.5))); alb = mix(alb, rc, rk);
    float cr = abs(vn(vW.xz*.045+3.)-.5), hot = step(cr, .022*smoothstep(170.,70.,vd))*step(54.,vd)+step(vd,42.)*step(cr,.05); vec3 lava = mix(vec3(1.,.36,.08), vec3(1.,.74,.18), step(.5, fract(n1*3.+uTime*.12)));
  #endif
  #ifdef WATER
    float dep = (0.375 - tx.a)*32.; if(abs(vW.x)>${HALF-5}.||abs(vW.z)>${HALF-5}.) dep = 9.;
    vec2 wp = vW.xz*.16; float a1 = vn(wp+uTime*.22), a2 = vn(wp*1.7-uTime*.18+7.);
    float rp = abs(a1-a2); alb = mix(vec3(.10,.55,.74), vec3(.16,.66,.80), smoothstep(6.,2.,dep)); alb = mix(alb, vec3(.35,.82,.84), band(1.9+a1*.5, 3.6-dep)*step(dep,3.6));
    alb = mix(alb, alb*1.22+.04, step(rp,.035)*step(dist,190.));
    float ring = fract(dep*.75+uTime*.16+a1*.4); alb = mix(alb, vec3(.95,1.,.98), step(dep, .32+a1*.35) + step(dep,2.4)*step(.86,ring)*step(.4,a2));
  #endif
  vec3 L = directionalLights[0].direction;
  float nl = dot(n,L), sh = smoothstep(.42,.58,getShadowMask());
  // three flat tones; the step between shade and mid is printed as halftone dots
  vec2 g = mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/(uPx*4.6);
  float dots = length(fract(g)-.5);
  float lit = band(.02,nl)*sh, full = band(.46,nl)*sh;
  float tone = lit*(1.-full), r = clamp((.46-nl)/.44,0.,1.)*.56;
  float ink = tone*(1.-smoothstep(r-.09,r+.09,dots))*smoothstep(70.,30.,dist);
  vec3 shade = alb*uShade+vec3(.02,.0,.045), mid = alb*uMid, hi = min(alb*uHi,1.);
  vec3 c = mix(shade, mix(mid,hi,full), lit);
  c = mix(c, shade, ink*.62);
  vec3 h = normalize(L+v);
  if(k>.5 && k<1.5){
    float s = max(dot(n,h),0.);
    c = mix(c, vec3(1.), band(.982,s)*lit*.92);
    float rim = 1.-max(dot(n,v),0.);
    c = mix(c, c*1.25+.06, band(.72,rim)*lit*.6);
  } else if(k>1.5 && k<2.5){
    float d = vG.x*.55+vG.y*1.7+vG.z*.35+dot(n,v)*1.4;
    float st = fract(d*.9), gl = step(.50,st)*step(st,.70)+step(.76,st)*step(st,.81);
    c = mix(alb*mix(.72,1.05,lit), vec3(.72,.92,.98), gl*.75);
  } else if(k>4.5){
    // skin keeps its own colour: shade is simply darker, never purple, and light never bleaches it
    float sg = dot(uShade,vec3(.3333))*1.4; vec3 us = mix(uShade, vec3(sg*1.04,sg*.99,sg*.95), .9);
    c = alb*mix(us, min(uHi,vec3(1.02)), lit);
  } else if(k>3.5){
    // windows: glass by day, lamplight once the stars are out
    float d = vW.x*.55+vW.y*1.7+vW.z*.35, st = fract(d*.6), gl = step(.5,st)*step(st,.66)+step(.74,st)*step(st,.8);
    c = uStar>.3 ? alb : mix(vec3(.34,.62,.80)*mix(.72,1.05,lit), vec3(.76,.94,.98), gl*.7);
  } else if(k>2.5) c = alb;
  #ifdef TERRAIN
  c = mix(c, lava, hot);
  #endif
  #ifdef WATER
  c = lit>.5 ? hi : mix(shade,hi,.35);
  #endif
  c = mix(c, uHaze, smoothstep(uHz.x,uHz.y,dist)*uHz.z);
  o0 = vec4(c,1.);
  o1 = vec4(n.xy*.5+.5, min(fract(uId+vKP.y*.0837), .98), clamp(1.-dist/uFar,0.,1.));
  #if defined(PED) || defined(CROWD)
    // a small figure would be all outline, so past a few metres people get one line that fades away
    if(dist>10.) o1 = vec4(.5,.5,.992, 1.-smoothstep(9.,32.,dist));
  #endif
  #ifdef NOINK
    o1.z = 1.; // grass, petals and snowflakes are too small for an outline
  #endif
}`;
function toon(id, { map = white, side = THREE.DoubleSide, def = {} } = {}) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, lights: true, side, vertexShader: VS, fragmentShader: FS, defines: { ...def }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { uId: { value: id }, uMap: { value: null } }]) });
  m.shadowSide = THREE.BackSide; Object.assign(m.uniforms, U); m.uniforms.uMap.value = map; return m;
}
const SKY = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: U,
  vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; varying vec3 p; uniform float uPx,uStar,uTime; uniform vec3 uS0,uS1,uS2,uSunC;
  void main(){ vec3 d=normalize(p); float y=d.y;
    vec2 g=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/(uPx*7.); float r=length(fract(g)-.5);
    float b=y*7.; float s=floor(b), f=fract(b); s+=step(r, f*.72);
    vec3 c=mix(uS0,uS1,clamp(s/2.,0.,1.)); c=mix(c,uS2,clamp((s-2.)/4.,0.,1.));
    vec2 q2=vec2(atan(d.z,d.x)*26.,y*34.), ic=floor(q2); float h=fract(sin(dot(ic,vec2(12.9,78.2)))*43758.5); vec2 fc=fract(q2)-.5; fc=abs(fc);
    float st=step(fc.x*fc.y*90.+max(fc.x,fc.y)*1.2, .32*step(.86,h)); c=mix(c,vec3(1.,.98,.85),st*uStar*step(.05,y));
    vec3 L=normalize(vec3(-34.,58.,26.)); float q=dot(d,L); c=mix(c,uSunC,step(.985,q)); c=mix(c,vec3(1.),step(.992,q));
    o0=vec4(c,1.); o1=vec4(.5,.5,0.,0.); }`
}));
SKY.renderOrder = -1; SKY.frustumCulled = false; scene.add(SKY);

// final pass: ink every crease and silhouette, then speed lines
let RT; const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const post = new THREE.ShaderMaterial({
  uniforms: { a: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, lw: { value: 1 }, sp: { value: 0 }, t: { value: 0 }, hurt: { value: 0 } }, depthTest: false,
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D a,b; uniform vec2 px; uniform float lw,sp,t,hurt;
  float soft(vec4 p){ return step(.987,p.z)*step(p.z,.997); } // people seen from afar
  float df(vec4 p, vec4 q){ float a=soft(p), b=soft(q); if(a+b>.5 && max(p.z,q.z)<.997) return a+b>1.5 ? 0. : a>.5 ? p.w : q.w; return max(p.z,q.z)>.997 ? 0. : max(smoothstep(.22,.46,distance(p.xy,q.xy))*smoothstep(.45,.9,max(p.w,q.w)), smoothstep(.012,.03,abs(p.z-q.z))); }
  void main(){
    vec3 c=texture2D(a,u).rgb; vec4 m=texture2D(b,u); float e=0., near=m.w*(1.-soft(m));
    for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(0.,1.):i==2?vec2(-1.,0.):vec2(0.,-1.); vec4 n=texture2D(b,u+o*px*lw*2.); near=max(near,n.w*(1.-soft(n))); }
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
qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post)); post.uniforms.a.value = post.uniforms.b.value = null;
/* A view is one player's window. Split screen has two, side by side or stacked. */
/* Graphics levels. shadow: map size; reach: how far off things still cast one; span: how much ground the shadows cover;
   aa: edge smoothing; detail: how far you can see; cars: how far off cars are drawn; puffs: share of dust and sparks */
const LEVELS = {
  low:    { cars: 150, shadow: 1024, reach: 0,   span: 40, aa: 0, detail: .5,  puffs: .4 },
  medium: { cars: 230, shadow: 2048, reach: 60,  span: 46, aa: 2, detail: .75, puffs: .75 },
  high:   { cars: 330, shadow: 4096, reach: 80,  span: 46, aa: 4, detail: 1,   puffs: 1 },
  ultra:  { cars: 420, shadow: 4096, reach: 130, span: 58, aa: 4, detail: 1.5, puffs: 1 }
};
const GFX = ['auto', ...Object.keys(LEVELS)], RES = ['auto', 50, 75, 100, 125, 150];
let detail = 1, quality = 1, W = 1, H = 1, PR = 1, LV = LEVELS.high, gfxPick = 'auto', resPick = 'auto', autoLevel = coarse || R.capabilities.maxTextureSize < 8192 ? 'medium' : 'high'; const views = [];
function useLevel(name) {
  LV = LEVELS[name]; detail = LV.detail; const n = Math.min(LV.shadow, R.capabilities.maxTextureSize), s = sun.shadow;
  if (s.mapSize.x !== n) { s.mapSize.set(n, n); if (s.map) { s.map.dispose(); s.map = null; } }
  const type = name === 'low' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap; if (R.shadowMap.type !== type) { R.shadowMap.type = type; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
}
function setGfx(level, res) { gfxPick = level; resPick = res; quality = 1; useLevel(level === 'auto' ? autoLevel : level); resize(); }
// the game is running slowly: give up some sharpness first, then a graphics level, but only where the player left it on Auto
function easeOff() {
  if (resPick === 'auto' && quality > .5) { quality -= .17; if (gfxPick === 'auto') detail = Math.max(.5, detail-.12); }
  else if (gfxPick === 'auto' && autoLevel !== 'low') { autoLevel = autoLevel === 'high' ? 'medium' : 'low'; const d = detail; useLevel(autoLevel); detail = Math.min(d, detail); }
  else return false;
  resize(); return true;
}
function setViews(n) { while (views.length > n) views.pop(); while (views.length < n) views.push({ cam: new THREE.PerspectiveCamera(60, 1, .3, 1500), yaw: 0, snap: true, fov: 60, shake: 0, look: new THREE.Vector3(), mode: 0, p: null, sp: 0, hurt: 0, t: 0 }); resize(); }
function resize() {
  W = innerWidth || 1; H = innerHeight || 1; const n = views.length || 1, cols = n > 1 && W > H ? 2 : 1, rows = n > 1 && cols === 1 ? 2 : 1;
  const dpr = devicePixelRatio || 1; PR = resPick === 'auto' ? clamp(dpr, 1.25, 2) * quality * (n > 1 ? .85 : 1) : Math.min(dpr*resPick/100, 4, Math.sqrt(15e6/(W*H))); // 15 million dots is about as much as any card should be asked for
  R.setPixelRatio(PR); R.setSize(W, H, false);
  views.forEach((v, i) => { v.w = W/cols; v.h = H/rows; v.x = cols > 1 ? i*v.w : 0; v.y = rows > 1 ? i*v.h : 0; v.cam.aspect = v.w/v.h; v.cam.updateProjectionMatrix(); });
  const w = Math.max(2, Math.floor(W/cols*PR)), h = Math.max(2, Math.floor(H/rows*PR)); if (RT) RT.dispose();
  RT = new THREE.WebGLMultipleRenderTargets(w, h, 2, { samples: LV.aa });
  for (const x of RT.texture) { x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; }
  post.uniforms.a.value = RT.texture[0]; post.uniforms.b.value = RT.texture[1]; post.uniforms.px.value.set(1/w, 1/h); post.uniforms.lw.value = Math.max(.75, PR*.95); U.uPx.value = Math.max(.75, PR);
}
addEventListener('resize', resize);
const camNear = (x, y, z) => { let d = 1e9; for (const v of views) d = Math.min(d, Math.hypot(x-v.cam.position.x, y-v.cam.position.y, z-v.cam.position.z)); return d; };
const near = (x, z) => { let d = 1e9; for (const v of views) d = Math.min(d, Math.hypot(x-v.cam.position.x, z-v.cam.position.z)); return d; };
function draw(before) {
  R.autoClear = true;
  views.forEach((v, i) => {
    if (before) before(v, i); SKY.position.copy(v.cam.position); R.setRenderTarget(RT); R.render(scene, v.cam); R.setRenderTarget(null);
    const u = post.uniforms; u.sp.value = v.sp; u.hurt.value = v.hurt; u.t.value = U.uTime.value; R.autoClear = i === 0; R.setViewport(v.x, H-v.y-v.h, v.w, v.h); R.setScissor(v.x, H-v.y-v.h, v.w, v.h); R.setScissorTest(views.length > 1); R.render(qs, qc);
  });
  R.setScissorTest(false); R.setViewport(0, 0, W, H); R.autoClear = true;
}
const mesh = (b, m, parent, cast = false) => { const x = new THREE.Mesh(b.geo ? b.geo() : b, m); x.castShadow = cast; x.receiveShadow = true; x.frustumCulled = false; parent.add(x); return x; };
const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
const fill = (g, col, kind = 0) => { const n = g.attributes.position.count; g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n*3).map((_, i) => col[i%3]), 3)); g.setAttribute('aKP', new THREE.BufferAttribute(new Float32Array(n*2).map((_, i) => i%2 ? 0 : kind), 2)); return g; };
const free = o => { o.traverse(m => { if (m.geometry) { m.geometry.dispose(); const t = m.material.uniforms && m.material.uniforms.uMap; if (t && t.value && t.value !== white) t.value.dispose(); m.material.dispose(); } }); o.removeFromParent(); };

/* ---------- puffs, tyre marks ---------- */
const ball = (r, kind) => { const g = new THREE.SphereGeometry(1, 18, 12), n = g.attributes.position.count; g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n*3).map((_, i) => i%3 ? 0 : -1), 3)); g.setAttribute('aKP', new THREE.BufferAttribute(new Float32Array(n*2).map((_, i) => i%2 ? 0 : kind), 2)); return g; };
class Puffs {
  constructor(n, kind, id) { this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ t: 1, l: 1 })); this.m = new THREE.InstancedMesh(ball(1, kind), toon(id), n); this.c = new THREE.Color(); for (let i = 0; i < n; i++) this.m.setColorAt(i, this.c); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.receiveShadow = false; this.m.count = 0; this.M = new THREE.Matrix4(); scene.add(this.m); }
  add(x, y, z, vx, vy, vz, r, l, col, g = 0) { if (LV.puffs < 1 && Math.random() > LV.puffs) return; const i = this.i = (this.i + 1) % this.n; Object.assign(this.p[i], { x, y, z, vx, vy, vz, r, l, g, t: 0, f: g ? ground(x, z) : 0 }); this.p[i].col = col; }
  step(dt) { let live = 0; for (let i = 0; i < this.n; i++) { const p = this.p[i]; let s = 0; if (p.t < p.l) { p.t += dt; p.vy -= p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; if (!p.g) { p.vx *= .97; p.vz *= .97; } const k = clamp(p.t/p.l, 0, 1); s = p.r * (p.g ? 1-k : Math.min(1, k*5) * (1 + k*.7) * (k > .55 ? 1-(k-.55)/.45 : 1)) * (p.g ? 1 : clamp((camNear(p.x, p.y, p.z)-3)/8, 0, 1)); if (p.g && p.y < (p.f||0)+.05) { p.y = (p.f||0)+.05; p.vy *= -.35; } } if (s <= .001) continue; this.M.makeScale(s, s, s); this.M.setPosition(p.x, p.y, p.z); this.m.setMatrixAt(live, this.M); this.m.setColorAt(live++, this.c.setRGB(...p.col)); } this.m.count = live; this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = true; }
  clear() { for (const p of this.p) p.t = p.l; this.m.count = 0; }
}
const smoke = new Puffs(260, 0, .2), glow = new Puffs(150, 3, .6);
// tyre marks: a ring of flat strips
const SK = 900; let ski = 0; const skid = (() => { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2), n = 4; g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n*3).map((_, i) => [.60,.30,.17][i%3]), 3)); g.setAttribute('aKP', new THREE.BufferAttribute(new Float32Array(n*2), 2)); const m = new THREE.InstancedMesh(g, toon(0), SK); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; m.material.polygonOffsetUnits = -4; m.frustumCulled = false; m.receiveShadow = true; const z = new THREE.Matrix4().makeScale(0,0,0); for (let i = 0; i < SK; i++) m.setMatrixAt(i, z); scene.add(m); return m; })();
const sM = new THREE.Matrix4(), sQ = new THREE.Quaternion(), sP = new THREE.Vector3(), sS = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
const sN = new THREE.Vector3(), sQ2 = new THREE.Quaternion();
function mark(x0, z0, x1, z1, w) { const dx = x1-x0, dz = z1-z0, l = Math.hypot(dx, dz); if (l > 3) return; sM.compose(sP.set((x0+x1)/2, ground((x0+x1)/2, (z0+z1)/2)+(inWorld() ? .13 : .02), (z0+z1)/2), sQ.setFromAxisAngle(UPV, Math.atan2(dx, dz)).premultiply(sQ2.setFromUnitVectors(UPV, slopeN((x0+x1)/2, (z0+z1)/2, sN))), sS.set(w, 1, l+.12)); skid.setMatrixAt(ski = (ski+1) % SK, sM); skid.instanceMatrix.needsUpdate = true; }

