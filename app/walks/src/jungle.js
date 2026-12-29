// 密林。巨木・大きな葉・シダ・つる・樹冠・光の筋。葉は体が近づくと押しのけられる。
import * as THREE from 'three';
import { patch, rng, hash, height, pathX, shared, sample, terrainGLSL, airGLSL } from './world.js';
import { rainLoop } from './rain.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** 頂点をためて1つの形にする。aL = (葉の左右 -1..1, 葉の根もと→先 0..1, 明るさ, しなりやすさ) */
class Shape {
  constructor() { this.p = []; this.l = []; this.i = []; }
  v(p, u, t, s, f) { this.p.push(p.x, p.y, p.z); this.l.push(u, t, s, f); return this.p.length / 3 - 1; }
  tube(pts, rad, n, s = .5, flex = 0) {
    let prev = -1;
    pts.forEach((c, k) => {
      const d = (pts[k + 1] || c).clone().sub(pts[k - 1] || c).normalize(), a = V(0, 0, 0).crossVectors(d, Math.abs(d.y) > .9 ? V(1, 0, 0) : UP).normalize(), b = V(0, 0, 0).crossVectors(a, d); const o = this.p.length / 3;
      for (let j = 0; j < n; j++) { const w = j / n * 6.283, r = typeof rad === 'function' ? rad(k / (pts.length - 1), w, c) : rad; this.v(c.clone().addScaledVector(a, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r), 0, k / (pts.length - 1), s, flex * k / pts.length); }
      if (prev >= 0) for (let j = 0; j < n; j++) { const q = (j + 1) % n; this.i.push(prev + j, prev + q, o + j, prev + q, o + q, o + j); } prev = o;
    });
  }
  /** 根もとから弧を描いて伸びる線 */
  arc(b, az, el, len, droop, n) { const out = [b.clone()], c = b.clone(); for (let k = 0; k < n; k++) { c.add(V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(len / n)); el -= droop / n; out.push(c.clone()); } out.el = el; return out; }
  blade(b, az, el, len, wid, droop, prof, n, fold, s, f0) {
    const sp = this.arc(b, az, el, len, droop, n), side = V(-Math.sin(az), 0, Math.cos(az)); let prev = -1;
    sp.forEach((c, k) => { const t = k / n, w = wid * prof(t), o = this.p.length / 3; const U = n < 6 ? [-1, 0, 1] : [-1, -.5, 0, .5, 1], m = U.length - 1; for (const u of U) { const q = c.clone().addScaledVector(side, u * w); q.y += (Math.abs(u) * fold - u * u * fold * .9) * w; this.v(q, u, t, s, f0 + t * .6); } if (prev >= 0) for (let j = 0; j < m; j++) this.i.push(prev + j, o + j, prev + j + 1, prev + j + 1, o + j, o + j + 1); prev = o; });
  }
  frond(b, az, el, len, wid, droop, n, thick, s, r) {   // 羽のような葉
    const sp = this.arc(b, az, el, len, droop, n), side = V(-Math.sin(az), 0, Math.cos(az)); this.tube(sp.filter((_, k) => k % (n < 14 ? 5 : 3) === 0 || k === n), t => .009 * len * (1 - t * .8), 3, s * .6, .7);
    for (let k = 2; k < n; k++) { const t = k / n, L = wid * Math.pow(hump(Math.pow(t, .62)), .8), d = sp[k + 1].clone().sub(sp[k]).normalize(), h = len / n * thick;
      for (const m of [-1, 1]) { const q = side.clone().multiplyScalar(m).addScaledVector(d, .45 + t * .5).normalize(), a = sp[k], tip = a.clone().addScaledVector(q, L); tip.y -= L * (.22 + r() * .16); const mid = a.clone().lerp(tip, .45); mid.y += L * .05; const i0 = this.v(a, 0, t, s * .8, t * .7), i1 = this.v(mid.clone().addScaledVector(d, h), .6, t, s, t * .8), i2 = this.v(mid.clone().addScaledVector(d, -h), .6, t, s, t * .8), i3 = this.v(tip, 1, t, s * 1.15, t); this.i.push(i0, i1, i2, i1, i3, i2); } }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(this.l, 4)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
const hump = x => Math.max(.004, Math.sin(Math.PI * Math.min(1, x))), heart = t => Math.pow(hump(Math.pow(.02 + t * .98, .52)), .85), paddle = t => Math.pow(hump(.03 + t * .97), .55) * (1 - t * .25);
// lo = 遠くに置く粗い形
function taro(seed, lo) { const g = new Shape(), r = rng(seed); for (let k = 0; k < 9; k++) { const a = k * 2.4 + r() * .5, h = .55 + r() * .75, lean = 1.25 - k * .055 - r() * .2, st = g.arc(V(0, 0, 0), a, lean, h, .35, lo ? 2 : 5); g.tube(st, t => .013 - t * .006, lo ? 3 : 4, .45, .4); g.blade(st[st.length - 1], a, -.15 - r() * .4, .42 + r() * .28, .17 + r() * .11, .9 + r() * .5, heart, lo ? 4 : 8, .35, .45 + r() * .55, .4); } return g.geo(); }
function banana(seed, lo) { const g = new Shape(), r = rng(seed); g.tube([V(0, -.1, 0), V(.02, .5, 0), V(0, 1.1, .02)], t => .085 - t * .035, lo ? 5 : 8, .5); for (let k = 0; k < 8; k++) { const a = k * 2.4 + r() * .5; g.blade(V(0, .95 + r() * .2, 0), a, 1.25 - k * .07, 1.35 + r() * .6, .17 + r() * .06, 1.5 + r() * .8, paddle, lo ? 5 : 11, .45, .4 + r() * .6, .1); } return g.geo(); }
function fern(seed, lo) { const g = new Shape(), r = rng(seed); for (let k = 0; k < (lo ? 9 : 13); k++) g.frond(V(0, .03, 0), k * 2.4 + r() * .4, 1.25 - k * .045, .75 + r() * .35, .17, 1.6 + r() * .7, lo ? 9 : 22, .62, .45 + r() * .5, r); return g.geo(); }
function palm(seed, lo) { const g = new Shape(), r = rng(seed); g.tube([V(0, -.2, 0), V(.05, .6, 0), V(.02, 1.3, .04)], t => .07 - t * .015, lo ? 5 : 7, .4); for (let k = 0; k < 12; k++) g.frond(V(.02, 1.25, .04), k * 2.4 + r() * .4, 1.3 - k * .075, 2.0 + r() * .6, .46, 1.7 + r() * .6, lo ? 13 : 26, .30, .4 + r() * .5, r); return g.geo(); }
function trunk(seed, lo) {   // 板のように張り出した根
  const g = new Shape(), r = rng(seed), n = 5 + (r() * 2 | 0), ph = r() * 6, pts = []; for (let k = 0; k <= (lo ? 7 : 16); k++) { const y = -.6 + 24.6 * Math.pow(k / (lo ? 7 : 16), 1.9); pts.push(V(Math.sin(y * .19 + ph) * .10 * y * .22, y, Math.cos(y * .15 + ph) * .08 * y * .22)); }
  g.tube(pts, (t, w, c) => { const y = Math.max(0, c.y), b = Math.pow(Math.max(0, Math.cos(w * n * .5 + ph + Math.sin(w * 2 + ph) * .5)), 6); return .5 * (1 - .4 * c.y / 24) * (1 + b * 2.6 * Math.exp(-y / .95) + .07 * Math.sin(w * 3 + y)); }, lo ? 12 : 34, .6); return g.geo();
}
function liana(seed, kind) {
  const g = new Shape(), r = rng(seed); if (kind === 0) for (let s = 0; s < 3; s++) { const x0 = -3 - r() * 2, x1 = 3 + r() * 2, y0 = 9 + r() * 4, y1 = 9 + r() * 4, low = 2.7 + r() * 2.5, z = r() * 2 - 1, P = []; for (let k = 0; k <= 22; k++) { const t = k / 22, q = 1 - Math.pow(Math.abs(t * 2 - 1), 2.2); P.push(V(x0 + (x1 - x0) * t, (y0 + (y1 - y0) * t) * (1 - q) + low * q + Math.sin(t * 19 + s) * .06, z + Math.sin(t * 9 + s * 2) * .22)); } g.tube(P, .018 + r() * .025, 5, .5); }
  else for (let s = 0; s < 4; s++) { const x = (r() - .5) * .9, z = (r() - .5) * .9, end = s ? .9 + r() * 2.5 : -.2, P = [], a = r() * 6; for (let k = 0; k <= 20; k++) { const y = 14 + (end - 14) * k / 20; P.push(V(x + Math.sin(y * 1.3 + a) * .10 + Math.sin(y * .4 + a) * .15, y, z + Math.cos(y * 1.1 + a) * .10)); } g.tube(P, .010 + r() * .020, 5, .5); }
  return g.geo();
}
function clump(seed, n) {   // 枝先の葉のかたまり
  const g = new Shape(), r = rng(seed), uv = [];
  for (let k = 0; k < n; k++) { const a = r() * 6.283, q = Math.sqrt(r()), y = (r() - .5) * .8 * (1.1 - q), c = V(Math.cos(a) * q, y, Math.sin(a) * q), nrm = V((r() - .5) * 1.5, .7 + r() * .5, (r() - .5) * 1.5).normalize(), u = V(r() - .5, r() * .4 - .2, r() - .5).cross(nrm).normalize(), w = V(0, 0, 0).crossVectors(nrm, u), s = .26 + r() * .16, o = g.p.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.v(c.clone().addScaledVector(u, x * s).addScaledVector(w, z * s), 0, 1, .45 + y * .7 + r() * .35, .25); uv.push(x * .5 + .5, z * .5 + .5); } g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const e = g.geo(); e.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return e;
}
function broadTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(12);
  for (let k = 0; k < 44; k++) { const a = r() * 6.283, q = Math.sqrt(r()) * 88, v = 120 + r() * 135 | 0; g.save(); g.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); g.rotate(r() * 6.283); const L = 22 + r() * 14, W = L * .40; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * .2, -W * 1.5, L, 0); g.quadraticCurveTo(-L * .2, W * 1.5, -L, 0); g.fill(); g.strokeStyle = `rgba(255,255,255,.35)`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L * .8, 0); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export class Jungle {
  constructor(scene) {
    this.last = null; this.sets = [];
    // R: この距離までに小さくなって消える。push: 体に押しのけられる
    const pos = (R, push) => `vec3 transformed=vec3(position); vL=aL; vO=position; vec3 o=instanceMatrix[3].xyz; vH=fract(sin(dot(o.xz,vec2(12.98,78.23)))*43758.54); float od=length(o.xz-uCam.xz); transformed*=smoothstep(${R.toFixed(1)},${(R * .8).toFixed(1)},od);
      { mat3 im=mat3(instanceMatrix); float s2=dot(im[0],im[0]); vec3 w=im*transformed+o; float sw=sin(uTime*.9+o.x+w.y)*.6+sin(uTime*1.9+o.z*1.7+w.x*2.)*.4; vec3 mv=vec3(sw,sin(uTime*1.3+o.x*3.)*.5,sw*.6)*.035*aL.w;
        ${push ? 'vec3 dc=w-uCam; float r=length(dc*vec3(1.,.7,1.)); mv+=normalize(dc*vec3(1.,.25,1.)+vec3(1e-4,0.,0.))*.95*exp(-r*r*1.7)*smoothstep(0.,.25,aL.w+aL.y*.3);' : ''}
        transformed+=(mv*im)/s2; }`;
    const vary = 'varying vec4 vL; varying vec3 vO; varying float vH;', attr = 'attribute vec4 aL; uniform vec3 uSun; varying float vB;' + vary;
    const oneSide = m => { const b = m.onBeforeCompile; m.onBeforeCompile = s => { b(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); if(dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)<0.) normal=-normal; vec3 nonPerturbedNormal=normal;'); }; return m; };
    const back = 'vec3 wq=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vB=.35+.65*pow(max(dot(normalize(wq-uCam),uSun),0.),2.);';
    const leaf = (key, c1, c2, R, vein) => oneSide(patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: vein ? .58 : .7 }), { key, vPars: attr, vPos: pos(R, true) + back, fPars: 'varying float vB;' + vary,
      fColor: `float k=vL.z*(.75+.5*vH); vec3 lc=mix(${c1},${c2},clamp(k,0.,1.)); lc=mix(lc,lc*vec3(1.35,1.1,.6),step(.86,vH)*.8);
        ${vein ? 'float au=abs(vL.x), ln=abs(fract(vL.y*8.-au*1.6)-.5)*2.; lc*=.86+.22*ln; lc=mix(lc,lc*1.7+vec3(.02,.03,.01),smoothstep(.07,.02,au)*.7); lc=mix(lc,vec3(.30,.22,.07),smoothstep(.80,1.,au+vL.y*.12)*step(.7,fract(vH*7.+vL.z*9.))*.4);' : 'lc*=.75+.35*vL.x;'}
        diffuseColor.rgb=lc*mix(.45,1.,smoothstep(0.,.55,vO.y));`,
      // 光が葉を透ける。日陰でも空の明るさをにぶく映す
      fEnd: `{ float lit=clamp(dot(reflectedLight.directDiffuse,vec3(.4))*3.,0.,1.); gl_FragColor.rgb+=lc*vec3(1.5,1.7,.45)*vB*(.10+lit*.9); }` }));
    const taroM = leaf('taro', 'vec3(.018,.050,.014)', 'vec3(.085,.185,.045)', 26, true), banM = leaf('ban', 'vec3(.030,.070,.016)', 'vec3(.15,.25,.055)', 34, true), fernM = leaf('fern', 'vec3(.022,.055,.014)', 'vec3(.12,.21,.05)', 26, false), palmM = leaf('palm', 'vec3(.018,.045,.015)', 'vec3(.085,.16,.045)', 38, false);
    const bark = R => patch(new THREE.MeshStandardMaterial({ roughness: .95 }), { key: 'bark' + R, fNoise: true, vPars: 'varying vec3 vNo;' + attr, vPos: pos(R, false) + 'vB=0.; vNo=normal;', fPars: 'varying vec3 vNo;' + vary,
      fColor: `float an=atan(vO.x,vO.z); vec4 b1=texture2D(uNoise,vec2(an*.32+vH,vO.y*.07)), b2=texture2D(uNoise,vec2(an*.95,vO.y*.30+vH)); float bk=clamp(.5+b1.a*.6+b2.b*.5,0.,1.); vec3 bc=mix(vec3(.040,.034,.026),vec3(.20,.17,.13),bk); float ms=smoothstep(.05,.55,b2.g+b1.b*.6+vNo.y*.8+vNo.z*.25-smoothstep(2.,9.,vO.y)*.35); diffuseColor.rgb=mix(bc,mix(vec3(.030,.055,.012),vec3(.10,.15,.030),bk),ms*.85);` });
    const tex = broadTex(), clm = (R, dark) => oneSide(patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: tex, alphaTest: .42 }), { key: 'clump' + R, vPars: attr, vPos: pos(R, false) + back, fPars: 'varying float vB;' + vary, fColor: `diffuseColor.rgb*=mix(vec3(.022,.050,.014),vec3(.12,.20,.045),clamp(vL.z*(.7+.6*vH),0.,1.))*${dark};`, fEnd: 'gl_FragColor.rgb+=diffuseColor.rgb*vec3(1.6,1.8,.4)*vB*(.10+clamp(reflectedLight.directDiffuse.g*4.,0.,1.));' }));
    const add = (g, m, max, sh) => { const q = new THREE.InstancedMesh(g, m, max); q.count = 0; q.frustumCulled = false; q.castShadow = sh; q.receiveShadow = true; scene.add(q); const s = { q, max, n: 0 }; this.sets.push(s); return s; };
    const bigBark = bark(64), vineBark = bark(40); this.lod = new Map();
    const two = (mk, seed, m, max, sh) => { const s = add(mk(seed), m, 90, sh); this.lod.set(s, add(mk(seed, true), m, max, sh)); return s; };
    this.trunk = [3, 8].map(s => two(trunk, s, bigBark, 130, true)); this.liana = [0, 1].map(k => add(liana(5 + k, k), vineBark, 60, false));
    this.taro = [1, 2].map(s => two(taro, s, taroM, 260, false)); this.ban = [two(banana, 4, banM, 80, true)]; this.fern = [6, 7].map(s => two(fern, s, fernM, 230, false)); this.palm = [two(palm, 9, palmM, 90, true)];
    this.canopy = [add(clump(21, 46), clm(48, '1.'), 420, true)]; this.wall = [add(clump(22, 60), clm(66, '.8'), 620, false)];
    scene.add(makeShafts());
  }
  put(s, x, y, z, sx, sy, ry, tilt = 0) { const lo = this.lod.get(s); if (lo && (x - this.cx) ** 2 + (z - this.cz) ** 2 > (this.trunk.includes(s) ? 196 : 72)) s = lo; if (s.n >= s.max) return; s.q.setMatrixAt(s.n++, this.M.compose(this.A.set(x, y, z), this.Q.setFromEuler(this.E.set(tilt, ry, 0, 'YXZ')), this.B.set(sx, sy, sx))); }
  update(cam) {
    const k = Math.round(cam.z / 4); if (k === this.last) return; this.last = k; this.cx = cam.x; this.cz = cam.z - 2; this.M ??= new THREE.Matrix4(); this.A ??= V(0, 0, 0); this.B ??= V(0, 0, 0); this.Q ??= new THREE.Quaternion(); this.E ??= new THREE.Euler();
    this.sets.forEach(s => s.n = 0);
    const cells = (size, rad, seed, f) => { const cx = Math.floor(cam.x / size), cz = Math.floor((cam.z - 2) / size), n = Math.ceil(rad / size); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = cx + i, b = cz + j, h = q => hash(a, b, seed + q), x = (a + .1 + h(1) * .8) * size, z = (b + .1 + h(2) * .8) * size, d = Math.hypot(x - cam.x, z - cam.z); if (d < rad) f(x, z, h, d, Math.abs(x - pathX(z))); } };
    cells(5.4, 64, 10, (x, z, h, d, dp) => { const s = h(3) > .72 ? 1 + h(5) * .9 : .28 + h(5) * .45; if (h(4) > .86 || dp < 1.0 + s * 1.15) return; const y = height(x, z); this.put(this.trunk[h(6) * 2 | 0], x, y, z, s, .85 + h(5) * .3, h(7) * 6.28); if (d < 24 && h(8) > .35) for (let q = 0; q < 3; q++) { const a = h(20 + q) * 6.28, R = .5 * s; this.put(this[q ? 'fern' : 'taro'][q & 1], x + Math.cos(a) * R, y + 1.2 + h(30 + q) * 4, z + Math.sin(a) * R, .5 + h(40 + q) * .35, .5, a); } });
    cells(1.45, 26, 40, (x, z, h, d, dp) => { const w = sample(1, x / 23, z / 23), s = .55 + h(5) * .75; if (h(3) > .74 || dp < .42 + s * .55) return; const y = height(x, z) - .02; if (h(4) + w * .7 > .52) this.put(this.taro[h(6) * 2 | 0], x, y, z, s, s * (.8 + h(8) * .4), h(7) * 6.28); else this.put(this.fern[h(6) * 2 | 0], x, y, z, s * 1.15, s * 1.15, h(7) * 6.28); });
    cells(1.05, 15, 50, (x, z, h, d, dp) => { const s = .34 + h(5) * .34; if (h(3) > .62 || dp < .36 + s * .55 || dp > 3.6) return; const y = height(x, z) - .02, f = h(4) > .42; this.put(this[f ? 'fern' : 'taro'][h(6) * 2 | 0], x, y, z, f ? s * 1.3 : s, f ? s * 1.2 : s * .8, h(7) * 6.28); });
    cells(4.6, 34, 60, (x, z, h, d, dp) => { if (h(3) > .55 || dp < 1.5) return; this.put(this.ban[0], x, height(x, z) - .05, z, .9 + h(5) * .7, .9 + h(5) * .9, h(7) * 6.28); });
    cells(4.9, 38, 70, (x, z, h, d, dp) => { if (h(3) > .55 || dp < 1.7) return; this.put(this.palm[0], x, height(x, z), z, .8 + h(5) * .6, .7 + h(5) * 1.1, h(7) * 6.28); });
    cells(6.5, 40, 80, (x, z, h, d, dp) => { const A = h(3) > .5; if (h(4) > .75 || (!A && dp < 1.3)) return; this.put(this.liana[A ? 0 : 1], x, height(x, z), z, 1, 1, h(7) * 6.28); });
    cells(4.2, 48, 90, (x, z, h) => { if (h(3) > .80 + sample(0, x / 40, z / 40) * .35) return; const s = 2.6 + h(5) * 1.7; this.put(this.canopy[0], x, 8.5 + h(6) * 7, z, s, s * .9, h(7) * 6.28, (h(8) - .5) * .5); });
    cells(4.4, 66, 100, (x, z, h, d, dp) => { if (dp < 4.2 || h(3) > .82) return; const s = 1.7 + h(5) * 1.7; this.put(this.wall[0], x, height(x, z) + 1.6 + h(6) * h(6) * 8, z, s, s * 1.1, h(7) * 6.28, (h(8) - .5) * .8); });
    this.sets.forEach(s => { s.q.count = s.n; s.q.instanceMatrix.needsUpdate = true; });
  }
}
/** 樹冠のすき間から落ちる光の筋。場所は世界に固定 */
function makeShafts() {
  const n = 46, g = new THREE.InstancedBufferGeometry(), r = rng(3), a = new Float32Array(n * 4).map(() => r());
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: `${terrainGLSL} uniform vec3 uCam,uSun; uniform float uTime; attribute vec4 aR; varying vec2 vU; varying float vA,vR; varying vec3 vP;
    void main(){ float B=30.; vec2 q=aR.xy*B; q+=B*floor((uCam.xz-q)/B+.5); vec3 b=vec3(q.x,terrainH(q)-.1,q.y); float L=13.+4.*aR.z; vec3 ax=uSun; vec3 c=b+ax*L*position.y; vec3 sd=normalize(cross(ax,b+ax*2.-uCam));
      vP=c+sd*position.x*(.22+.75*aR.w*aR.w)*(1.-.35*position.y); vU=position.xy; vR=aR.z; float d=length(b.xz-uCam.xz);
      vA=smoothstep(1.2,3.6,d)*smoothstep(15.,10.,d)*(.65+.35*sin(uTime*(.15+.2*aR.w)+aR.x*30.)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; ${airGLSL} varying vec2 vU; varying float vA,vR; varying vec3 vP;
    void main(){ float e=1.-vU.x*vU.x; float st=.65+.6*texture2D(uNoise,vec2(vU.x*.10+vR*7.,uTime*.004+vR)).b; float du=.75+.5*texture2D(uNoise,vP.xy*.12+vec2(uTime*.010,vP.z*.1)).g;
      float a=vA*e*e*st*du*smoothstep(0.,.10,vU.y)*smoothstep(1.,.55,vU.y); gl_FragColor=vec4(vec3(.95,.90,.55)*a*.16,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}
/** 葉から落ちる雫と、木々に囲まれた響き */
export class JungleSound {
  constructor(c, master) {
    const r = rng(4), n = Math.floor(.9 * c.sampleRate), ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; y += ((r() * 2 - 1) - y) * (.10 + .5 * Math.exp(-t / .12)); d[i] = y * Math.exp(-t / .20) * Math.min(1, t / .012); } }
    const cv = c.createConvolver(), wet = c.createGain(), hp = c.createBiquadFilter(), out = c.createGain(); cv.buffer = ir; wet.gain.value = .30; hp.type = 'highpass'; hp.frequency.value = 180; this.room = c.createGain(); this.room.connect(hp).connect(cv).connect(wet).connect(master); out.connect(master); out.connect(this.room);
    for (const [k, seed, v] of [['drip', 611, .9], ['leafdrop', 623, 1.0]]) { const d = rainLoop(c.sampleRate, k, seed), b = c.createBuffer(2, d[0].length, c.sampleRate); d.forEach((x, j) => b.copyToChannel(x, j)); const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = v; s.start(); s.connect(g).connect(out); }
  }
}
