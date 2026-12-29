// ノウサギと、猛禽の足。どちらも計算だけで形を作る。
import * as THREE from 'three';
import { shared, noiseTex, rng } from './world.js';

const len3 = Math.hypot;
function capsule(p, a, b, ra, rb) { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1))); return len3(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h); }
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25; };
/** 距離の式から、なめらかな1枚の面を作る（surface nets） */
function skin(sdf, lo, hi, s) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / s) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), D = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(D.length).fill(-1), P = [], I = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) D[at(i, j, k)] = sdf([lo[0] + i * s, lo[1] + j * s, lo[2] + k * s]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = e >> 1 & 1, o = [[0, u, v], [u, 0, v], [u, v, 0]][ax], q = o.slice(); q[ax] = 1; const a = D[at(i + o[0], j + o[1], k + o[2])], b = D[at(i + q[0], j + q[1], k + q[2])]; if (a < 0 !== b < 0) { const t = a / (a - b); x += o[0] + (q[0] - o[0]) * t; y += o[1] + (q[1] - o[1]) * t; z += o[2] + (q[2] - o[2]) * t; c++; } }
    if (c) { id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / c) * s, lo[1] + (j + y / c) * s, lo[2] + (k + z / c) * s); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const a = D[at(i, j, k)] < 0; for (const [d, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { if (a === D[at(i + d[0], j + d[1], k + d[2])] < 0) continue; const g = (p, q) => id[at(i - u[0] * p - v[0] * q, j - u[1] * p - v[1] * q, k - u[2] * p - v[2] * q)], A = g(0, 0), B = g(1, 0), C = g(1, 1), E = g(0, 1); if (Math.min(A, B, C, E) < 0) continue; a ? I.push(A, B, C, A, C, E) : I.push(A, C, B, A, E, C); } }
  const N = new Float32Array(P.length), h = s * .7; for (let q = 0; q < P.length; q += 3) { const p = [P[q], P[q + 1], P[q + 2]], g = [0, 1, 2].map(a => { const u = p.slice(), v = p.slice(); u[a] += h; v[a] -= h; return sdf(u) - sdf(v); }), l = len3(...g) || 1; N.set(g.map(v => v / l), q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}
const body = p0 => {   // 前が +x。左右対称なので z は絶対値で見る
  const p = [p0[0], p0[1], Math.abs(p0[2])]; let d = capsule(p, [-.145, .172, 0], [-.02, .182, 0], .066, .058);   // 腰から胴
  d = smin(d, capsule(p, [-.01, .172, 0], [.085, .165, 0], .060, .058), .05);   // 胸
  d = smin(d, capsule(p, [-.150, .168, .036], [-.088, .112, .050], .056, .040), .028);   // 腿の筋肉
  d = smin(d, capsule(p, [.050, .205, .024], [.092, .130, .040], .033, .027), .026);   // 肩甲骨
  d = smin(d, capsule(p, [.09, .182, 0], [.168, .232, 0], .046, .034), .045); d = smin(d, capsule(p, [.186, .246, 0], [.216, .243, 0], .038, .034), .022);   // 首と頭
  d = smin(d, capsule(p, [.205, .232, .018], [.225, .228, .014], .020, .017), .018); d = smin(d, capsule(p, [.228, .238, 0], [.276, .224, 0], .027, .017), .025);   // 頬と鼻先
  return smin(d, capsule(p, [-.206, .190, 0], [-.250, .222, 0], .017, .015), .014);   // 尾
};
const furU = { uNoise: { value: noiseTex }, uSun: shared.uSun, uBend: { value: 0 }, uStretch: { value: 1 } };
/** 毛: 同じ形を外へ少しずつずらして重ね、升目ごとに1本ずつ、先の細い毛を立てる */
const COLOR = {
  body: `float lo=smoothstep(.205,.135,vO.y), be=smoothstep(.128,.098,vO.y+n*.012)*smoothstep(.20,.13,vO.x);
    c=mix(vec3(.30,.205,.115),vec3(.44,.265,.125),lo); c=mix(c,vec3(.33,.27,.20),smoothstep(-.06,-.17,vO.x)*(1.-lo)*.7);
    c=mix(c,vec3(.46,.24,.10),smoothstep(.07,.11,vO.x)*smoothstep(.19,.15,vO.x)*.75); c=mix(c,vec3(.78,.72,.62),be); tick=(1.-be)*(1.-lo*.6);
    float ta=smoothstep(-.210,-.222,vO.x)*smoothstep(.175,.190,vO.y); float bl=smoothstep(.013,.008,abs(vO.z))*smoothstep(-.1,.35,vN0.y); c=mix(c,mix(vec3(.86,.83,.77),vec3(.035,.028,.024),bl),ta); tick*=1.-ta;
    float ey=length(vec3(vO.x-.212,vO.y-.256,abs(vO.z)-.036)); c=mix(c,vec3(.66,.52,.34),smoothstep(.026,.016,ey)*.8);`,
  leg: 'c=mix(vec3(.43,.27,.135),vec3(.60,.46,.30),smoothstep(-.03,-.12,vO.y)); tick=.35;',
  ear: 'c=mix(vec3(.36,.245,.14),vec3(.035,.028,.024),smoothstep(.108,.128,vO.y)); float inn=smoothstep(.25,.6,vN0.x)*smoothstep(.13,.02,vO.y); c=mix(c,vec3(.58,.36,.27),inn*.8); tick=.5*(1.-inn);',
};
function fur(geo, kind, shells = 22, long = .017, cell = .0017) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  // 遠いときは枚数を減らすので、少ない枚数でも根もとから毛先まで散るように並べる
  const order = [...Array(shells).keys()].sort((a, b) => (a % 4 ? 1 : 0) - (b % 4 ? 1 : 0) || a - b); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(order.map(i => i / (shells - 1))), 1)); g.instanceCount = shells;
  const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, furU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying float vS; varying vec3 vO,vN0; uniform float uBend,uStretch;').replace('#include <begin_vertex>', `vS=aS; vO=position; vN0=normal; vec3 lie=${kind === 'body' ? 'vec3(-1.05,-.30,0.)' : 'vec3(-.2,-.9,0.)'}; lie-=normal*dot(lie,normal); vec3 transformed=position+(normal*(1.-.35*aS)+lie*aS)*aS*${long.toFixed(4)}; ${kind === 'body' ? 'float bx=transformed.x; transformed.x*=uStretch; transformed.y+=uBend*(.05-bx*bx*2.6);' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vS; varying vec3 vO,vN0; uniform sampler2D uNoise; uniform vec3 uSun;
      vec4 h4(vec2 p){ vec4 q=fract(vec4(p.xyx,p.y)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }`).replace('#include <color_fragment>', `
      vec3 w=abs(vN0); vec2 st=w.y>=max(w.x,w.z)?vO.xz:w.z>=w.x?vO.xy+7.:vO.zy+13.; st+=(texture2D(uNoise,st*3.).ba)*.010; vec2 q=st*vec2(${kind === 'body' ? '.36' : '.6'},1.)/${cell.toFixed(5)}; float px=max(length(dFdx(q)),length(dFdy(q))), far=smoothstep(.55,1.5,px);
      vec4 r=h4(floor(q)+500.); float tuft=texture2D(uNoise,vO.xz*vec2(2.2,7.)+vO.y*3.).a; float tall=clamp(.50+.5*r.x+tuft*.35,.3,1.);
      float d=length(fract(q)-.5-(r.yz-.5)*.5); if(vS>.001){ if(far<.5){ if(vS>tall||d>.62*(1.-vS/tall)+.10) discard; } else if(vS>.62+tuft*.6) discard; }
      float n=texture2D(uNoise,vO.xz*1.7+vO.y).b, tick=0.; vec3 c; ${COLOR[kind]}
      c*=.92+n*.22+tuft*.18; vec3 fine=c*(.72+.56*r.w); fine=mix(fine,vec3(.045,.032,.022),smoothstep(.62,.85,r.w+tuft*.55)*smoothstep(.40,.85,vS/tall)*tick*.70); fine=mix(fine,fine*1.35,step(r.w,.35)*smoothstep(.6,1.,vS));
      c=mix(fine,c*mix(1.,.80,tick),far); diffuseColor.rgb=c*mix(.30,1.18,pow(vS,.75))*mix(1.,1.22,far);
      diffuseColor.rgb*=.72+.28*smoothstep(-.7,.4,vN0.y);`);
  }; m.customProgramCacheKey = () => 'fur' + kind;
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.userData.shells = shells; return o;
}
export class Hare {
  constructor() {
    this.g = new THREE.Group(); this.b = new THREE.Group(); this.g.add(this.b); this.b.add(fur(skin(body, [-.30, .04, -.13], [.32, .31, .13], .0075), 'body'));
    const ear = new THREE.SphereGeometry(1, 16, 26), ep = ear.attributes.position; for (let i = 0; i < ep.count; i++) { const y = (ep.getY(i) + 1) / 2, w = .35 + 1.05 * Math.sin(Math.PI * Math.pow(y, .72)) * (1 - .25 * y), z = ep.getZ(i); ep.setXYZ(i, ep.getX(i) * .0055 * w - .010 * (1 - z * z) * Math.sin(Math.PI * y), y * .152, z * .0195 * w); } ear.computeVertexNormals();   // 前へ浅くくぼむ
    const eye = new THREE.SphereGeometry(.0118, 16, 12), em = new THREE.MeshStandardMaterial({ color: 0x1a0d05, roughness: .08 });
    this.furs = [this.b.children[0]]; this.ears = [-1, 1].map(s => { const e = fur(ear, 'ear', 7, .0035, .0013); e.position.set(.176, .268, s * .017); this.b.add(e); const y = new THREE.Mesh(eye, em); y.position.set(.213, .256, s * .0345); this.b.add(y); return e; });
    const chain = (pts, r) => skin(p => { let d = 9; for (let i = 0; i < pts.length - 1; i++) d = smin(d, capsule(p, pts[i], pts[i + 1], r[i], r[i + 1]), .012); return d; }, [-.12, -.17, -.045], [.12, .045, .045], .0075);
    const hind = chain([[0, 0, 0], [.035, -.055, 0], [-.045, -.095, 0], [.055, -.118, 0]], [.036, .024, .013, .012]), fore = chain([[0, 0, 0], [-.012, -.055, 0], [.004, -.105, 0], [.022, -.112, 0]], [.024, .015, .0095, .010]);
    this.legs = [[hind, -.12, .115, .068, 1], [hind, -.12, .115, -.068, 1], [fore, .085, .115, .036, 0], [fore, .085, .115, -.036, 0]].map(([q, x, y, z, h]) => { const l = fur(q, 'leg', 9, .0065, .0015); l.position.set(x, y, z); this.b.add(l); return { l, h, z }; });
  }
  /** 近いほど毛を密に重ねる */
  detail(d) { for (const o of [...this.furs, ...this.ears, ...this.legs.map(q => q.l)]) o.geometry.instanceCount = d < 5 ? o.userData.shells : Math.ceil(o.userData.shells / 4); }
  /** ph: 跳躍の周期(0-1)、run: 0=じっと草を食む 1=全力 */
  pose(ph, run, t) {
    const w = ph * 6.2832, c = Math.cos(w), s = Math.sin(w), r = run;
    furU.uStretch.value = 1 + .16 * c * r; furU.uBend.value = -.55 * c * r; this.b.position.y = r * (.045 + .115 * Math.pow(Math.abs(Math.cos(w)), .8)) - (1 - r) * .012; this.b.rotation.z = r * .20 * s + (1 - r) * (-.10 + .05 * Math.sin(t * 1.7));
    this.legs.forEach(({ l, h, z }, i) => { const o = (i & 1) * .28 * r, q = Math.cos(w - o); l.rotation.z = h ? r * (-.10 - 1.25 * q) + (1 - r) * .15 : r * (.10 + 1.15 * q); l.scale.y = 1 + r * .28 * Math.abs(q); });
    this.ears.forEach((e, i) => { const tw = Math.sin(t * 2.3 + i * 2) > .93 ? .3 : 0; e.rotation.set((i ? 1 : -1) * (.20 + .06 * r), (i ? -1 : 1) * .3, .25 + r * .42 + tw * (1 - r) + r * .10 * s); });
  }
}

/** 猛禽の両足。画面の下から前へ突き出し、閉じる */
export class Talons {
  constructor() {
    this.g = new THREE.Group(); const y = new THREE.MeshStandardMaterial({ color: 0xc9962a, roughness: .62 }), k = new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: .28 }), r = rng(5);
    y.onBeforeCompile = s => { s.uniforms.uNoise = { value: noiseTex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform sampler2D uNoise;').replace('#include <color_fragment>', `vec2 sq=vec2(atan(vO.x,vO.z)*2.2,vO.y*150.); float rw=floor(sq.y); sq.x+=mod(rw,2.)*.5; vec2 sf=abs(fract(sq)-.5); float ed=smoothstep(.5,.36,max(sf.x,sf.y)); float sn=texture2D(uNoise,vO.xy*5.+vO.z).b, sr=fract(sin(dot(floor(sq),vec2(12.9,78.2)))*43758.5);
      diffuseColor.rgb=mix(vec3(.13,.075,.02),mix(vec3(.50,.33,.085),vec3(.66,.47,.16),sr),ed*.75+.25)*(.80+.45*sn);`); };
    const feather = new THREE.MeshLambertMaterial({ color: 0x7a5c40, emissive: 0x1c130b, side: THREE.DoubleSide });
    const claw = new THREE.BufferGeometry(), P = [], I = []; for (let i = 0; i <= 8; i++) { const t = i / 8, a = t * 1.5, R = .030, q = .0068 * (1 - t) + .0004; for (let j = 0; j < 8; j++) { const b = j / 8 * 6.283, c = Math.cos(b) * q; P.push(Math.sin(b) * q * .8, Math.sin(a) * (R + c), -(R - Math.cos(a) * (R + c)) * 1); if (i < 8) { const m = i * 8 + j, n = i * 8 + (j + 1) % 8; I.push(m, n, m + 8, n, n + 8, m + 8); } } } claw.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); claw.setIndex(I); claw.computeVertexNormals(); k.side = THREE.DoubleSide;
    this.feet = [-1, 1].map(side => {
      const f = new THREE.Group(); this.g.add(f); const leg = new THREE.Group(); f.add(leg); const shin = new THREE.Mesh(new THREE.CylinderGeometry(.0115, .0150, .27, 12, 1), y); shin.position.y = .135; leg.add(shin);
      for (let i = 0; i < 60; i++) { const q = new THREE.Mesh(this.fg ??= (() => { const z = new THREE.PlaneGeometry(.018, .10, 2, 4), p = z.attributes.position; for (let j = 0; j < p.count; j++) { const v = p.getY(j) / .10 + .5; p.setX(j, p.getX(j) * Math.sqrt(Math.min(1, v * 2.2 + .05))); p.setZ(j, -Math.abs(p.getX(j)) * .5); } z.computeVertexNormals(); return z; })(), feather), a = r() * 6.283, h = .27 + r() * .20, R = .016 + (h - .25) * .17; q.position.set(Math.cos(a) * R, h, Math.sin(a) * R); q.rotation.set(0, Math.PI / 2 - a, 0); q.rotateX(-.10); leg.add(q); }
      const pad = new THREE.Mesh(new THREE.SphereGeometry(.0185, 14, 12), y); pad.scale.set(1, .8, 1.1); f.add(pad);
      const toes = [[.55, .046, 1], [0, .056, 1], [-.55, .042, 1], [Math.PI, .034, 1.15]].map(([a, L, fat]) => {
        const root = new THREE.Group(); root.rotation.y = a; f.add(root); const J = []; let at = root;
        for (let i = 0; i < 3; i++) { const j = new THREE.Group(); if (i) j.position.y = L * .62; else j.rotation.x = -Math.PI / 2; at.add(j); const s = new THREE.Mesh(new THREE.CapsuleGeometry((.0108 - i * .0016) * fat, L * .62, 5, 10), y); s.position.y = L * .31; j.add(s); J.push(j); at = j; }
        const c = new THREE.Mesh(claw, k); c.position.y = L * .62; c.scale.setScalar(fat * 1.25); const cg = new THREE.Group(); cg.position.y = 0; cg.add(c); at.add(cg); return J;
      }); return { f, leg, toes, side };
    }); this.g.visible = false;
  }
  /** out: 0=体の下 1=突き出しきる、grip: 0=開く 1=掴む */
  /** back: 掴む背中の左右2点（カメラから見た位置） */
  pose(out, grip, back) {
    this.g.visible = out > .01; const e = 1 - Math.pow(1 - out, 2.2);
    for (const { f, leg, toes, side } of this.feet) {
      const hold = back ? grip : 0;
      f.scale.setScalar(1.25); f.position.set(side * (.13 - .035 * e - .040 * grip), -.62 + .40 * e + .15 * grip, -.10 - .40 * e - .06 * grip); const tilt = -.5 + 1.25 * e - .95 * grip; f.rotation.set(tilt, side * -.12, side * .12 * (1 - grip)); leg.rotation.set(2.15 - .30 * hold - tilt, 0, side * -.22); if (hold) f.position.lerp(back[side < 0 ? 0 : 1], hold);
      toes.forEach((J, i) => J.forEach((j, n) => { const open = i === 3 ? [.35, -.1, -.1] : [.28, -.12, -.10], shut = [-.35, -1.0, -.95]; j.rotation.x = (n ? 0 : -Math.PI / 2) + open[n] * (1 - grip) + shut[n] * grip; }));
    }
  }
}
