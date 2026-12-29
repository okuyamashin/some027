// 草・木・茂み・岩
import * as THREE from 'three';
import { P, ID, v3 } from './place.js';
import { PUDDLE, patch, rng, hash, height, pathX, shared, sample } from './world.js';

function bladeGeo(segs, blades) {
  const p = [], idx = [];
  for (let b = 0; b < blades; b++) { const o = p.length / 3; for (let i = 0; i <= segs; i++) { const t = i / segs; p.push(-1, t, b, 1, t, b); if (i < segs) { const k = o + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(idx); return g;
}
function grassLayer({ size, count, segs, blades, width, tall, clumps, seed, fadeIn = 0, litter = false }) {
  const g = bladeGeo(segs, blades), r = rng(seed), off = new Float32Array(count * 4), rnd = new Float32Array(count * 4), C = [];
  for (let i = 0; i < clumps; i++) C.push([r() * size, r() * size, 0.05 + r() * 0.13, 0.65 + r() * 0.6]);
  for (let i = 0; i < count; i++) {
    let x = r() * size, z = r() * size, a = r() * 6.283, s = 0.55 + r() * 0.35;
    if (clumps && r() < 0.78) { const c = C[Math.floor(r() * clumps)], q = Math.sqrt(r()) * c[2]; x = c[0] + Math.cos(a) * q; z = c[1] + Math.sin(a) * q; s = c[3] * (0.7 + r() * 0.45); }
    off.set([x, z, a + (r() - .5) * 1.2, s], i * 4); rnd.set([r(), r(), r(), r()], i * 4);
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4));
  g.instanceCount = count;
  const F = P.hunt ? 'uFoc' : 'uCam';   // 草を集める中心
  const wet = P.rain, bead = wet && size === 11;   // bead: 手前の草先につく雫
  const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
    key: 'grass' + size + litter, terrain: true,
    vPars: `attribute vec4 aOff,aRnd; varying vec3 vC; uniform vec3 uSun;${wet ? 'uniform float uRain;' + PUDDLE : ''}${P.hunt ? 'uniform vec3 uFoc,uHare; uniform float uPx,uGrow;' : ''}${bead ? 'varying vec4 vB;' : ''}`,
    vNormal: `
      const float S=${size.toFixed(1)};
      vec2 q=aOff.xy+S*floor((${F}.xz-aOff.xy)/S+.5);
      float bi=position.z, t=position.y; vec2 toCam=q-uCam.xz; float dist=length(q-${F}.xz);
      float br=fract(aRnd.y*7.3+bi*.618); float ang=aOff.z+bi*2.39; 
      if(bi>0.) q+=vec2(cos(ang),sin(ang))*${(width * 6).toFixed(3)}*bi;
      vec4 na=textureLod(uNoise,q/41.,0.), nb=textureLod(uNoise,q/11.,0.);
      float dp=${P.hunt ? '9.' : 'abs(q.x-pathX(q.y)+nb.g*.15)'};
      float dens=${litter ? '1.' : 'smoothstep(-.85,-.10,na.g+nb.b*.6+aRnd.x*.5-.1+' + P.grass.dens.toFixed(2) + ')'};
      float gh=terrainH(q); ${P.water ? 'dens*=smoothstep(-.05,.10,gh+aRnd.y*.06);' : wet ? 'dens*=1.-smoothstep(.0,.4,puddle(q));' : P.sea ? 'dens*=smoothstep(11.5,19.,q.x-pathX(q.y)+nb.g*4.);' : ''}
      float hh=${tall.toFixed(2)}*aOff.w*(.75+.5*br)*(.82+.45*na.b)*mix(.35,1.,dens)*step(.06,dens);
      ${litter ? 'hh*=.22+.9*smoothstep(.0,.40,dp);' : 'hh*=smoothstep(.02,.34,dp-aRnd.z*.14)*mix(.62,1.,smoothstep(.25,1.1,dp))*(1.+.42*smoothstep(.05,.7,nb.g+na.r*.6));'}
      hh*=1.-smoothstep(S*.36,S*.5,dist); hh*=smoothstep(${fadeIn.toFixed(1)}*.6,${fadeIn.toFixed(1)}+.01,dist);
      ${P.hunt ? 'hh*=uGrow*mix(.30,1.,smoothstep(.25,1.3,length(q-uHare.xz)));' : ''}${P.run ? 'hh*=mix(.42,1.,smoothstep(.5,2.6,dist));   // 走る体が草を分ける' : ''}
      vec2 dir=vec2(cos(ang),sin(ang));
      float gust=textureLod(uNoise,q/60.-vec2(uTime*.045,uTime*.02),0.).r;
      float wind=(.10+.16*gust)+.035*sin(uTime*(2.1+br)+aRnd.w*6.28+q.x*.7)*(1.+gust);
      vec2 lean=dir*(${litter ? '.5+1.1*br' : '.10+.62*br*br'})+vec2(.85,.35)*wind;${wet ? 'float hk=uTime*(.22+.25*aRnd.z)+aRnd.w*7.+br*3., hf=fract(hk); lean+=dir*(.10+.10*br+.22*exp(-hf*14.)*cos(hf*75.)*uRain);' : ''}
      vec2 bend=lean*t*t*hh; float yy=${litter ? 'hh*(.55*t-.42*t*t)+.012' : 'hh*t*(1.-.34*min(dot(lean,lean),1.6)*t)'};
      vec2 side=vec2(-dir.y,dir.x); vec2 face=normalize(vec2(-toCam.y,toCam.x)+1e-4); side=normalize(mix(side,face*sign(dot(side,face)+1e-4),.55));
      float seedy=step(.80,aRnd.x); float prof=mix(1.-t*t*.92, .30+.85*smoothstep(.70,.82,t)*(1.-smoothstep(.88,1.,t)), seedy);
      float w=${width.toFixed(4)}*(.7+.6*br)*prof*(1.+dist*${(0.9 / size).toFixed(4)});${P.hunt ? 'w=max(w,uPx*length(vec3(q.x,gh,q.y)-uCam)*.55);' : ''}
      ${bead ? `float gb=(1.-seedy)*step(.45,fract(aRnd.w*17.3))*(1.-smoothstep(3.2,4.6,dist)); float gs=gb*smoothstep(0.,.55,hf)*step(hf,.985); if(gs>0.) w=mix(w,.0030,step(.75,t));
      vB=vec4(position.x,(t-.90)*hh/.0030,gs,t);` : ''}
      vec3 gp=vec3(q.x+bend.x+side.x*position.x*w, 0., q.y+bend.y+side.y*position.x*w);
      gp.y=gh+yy-.02; if(hh<.02) gp=vec3(q.x,-50.,q.y);
      vec3 V=normalize(gp-uCam); float back=pow(max(dot(V,uSun),0.),3.);
      vec3 col=mix(${v3(P.grass.a)},${v3(P.grass.b)},br); col=mix(col,${v3(P.grass.g)},smoothstep(-.35,.35,${P.grass.green.toFixed(2)}+na.a+nb.a*.4+aRnd.y*.7-.35)*.9); col=mix(col,vec3(.33,.30,.24),step(.9,fract(aRnd.w*5.1))*.7);
      col=mix(col,vec3(.42,.22,.10),smoothstep(.55,.95,aRnd.w+nb.r*.35)*${ID === 'wood' || ID === 'water' ? '.25' : '.65'}); col=mix(col,vec3(.70,.50,.30),seedy*smoothstep(.6,.8,t));
      float ao=${litter ? '.8' : 'mix(.13,1.,smoothstep(0.,.8,t))'}; ao=mix(ao,mix(.55,1.,t),smoothstep(10.,60.,dist));
      vC=col*ao*(1.+back*2.4*t*(.4+br))*${litter ? '.5' : '1.'};
      vec3 objectNormal=normalize(vec3(uSun.x*.55+dir.x*.30,.62,uSun.z*.55+dir.y*.30));`,
    vPos: 'vec3 transformed=gp;',
    fPars: 'varying vec3 vC;' + (bead ? 'varying vec4 vB;' : ''), fColor: 'diffuseColor.rgb=vC;',
    fEnd: bead ? `if(vB.z>0.&&vB.w>.8){ float l=length(vB.xy)/(.45+.55*vB.z); if(l<1.){ float up=vB.y/(.45+.55*vB.z); gl_FragColor.rgb=mix(uHor*1.15,uZen*.45,smoothstep(-.55,.75,up))+vec3(.5)*smoothstep(.34,.12,length(vB.xy-vec2(-.3,.38))); } else if(abs(vB.x)>.42||vB.w>.93) discard; }` : '',
  });
  // 草は裏表とも同じ明るさにする（薄く光を通すため）
  const base = m.onBeforeCompile; m.onBeforeCompile = s => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.full = count; return mesh;
}
export function makeGrass() {
  const k = P.grass.tall, n = P.grass.amount;
  if (!n) return [];
  return [
    P.grass.litter && grassLayer({ size: 8, count: 34000, segs: 3, blades: 3, width: 0.0018, tall: 0.15, clumps: 0, seed: 9, litter: true }),
    grassLayer({ size: 11, count: 72000 * n | 0, segs: 5, blades: 1, width: 0.0021, tall: k, clumps: 1500, seed: 1 }),
    grassLayer({ size: 42, count: 60000 * n | 0, segs: 3, blades: 3, width: 0.0036, tall: k * 1.02, clumps: 9000, seed: 2, fadeIn: 3.5 }),
    !P.jungle && grassLayer({ size: 180, count: 45000 * n | 0, segs: 2, blades: 5, width: 0.010, tall: k * .97, clumps: 0, seed: 3, fadeIn: 13 }),
  ].filter(Boolean);
}

// ---- 葉の絵（小さな葉が並ぶ小枝） ----
export function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(7);
  for (let k = 0; k < 46; k++) {   // 短い小枝をばらまき、羽のように細かい葉を並べる
    const q = Math.sqrt(r()) * 92, w = r() * 6.283; let x = 128 + Math.cos(w) * q, y = 128 + Math.sin(w) * q, a = r() * 6.283; const L = 16 + r() * 26;
    for (let i = 0; i < L; i += 3) {
      a += (r() - .5) * .16; x += Math.cos(a) * 3; y += Math.sin(a) * 3; const v = 140 + r() * 115 | 0; g.fillStyle = `rgb(${v},${v},${v})`;
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + Math.cos(a + s * 1.3) * 4.2, y + Math.sin(a + s * 1.3) * 4.2, 4.0, 1.5, a + s * 1.1, 0, 7); g.fill(); }
    }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export function treeGeo(seed, low, bush) {
  const r = rng(seed), P = [], Nn = [], K = [], idx = [], tips = [];
  const up = new THREE.Vector3(0, 1, 0), top = bush ? 1.7 : 5.6 + r() * 1.8;
  const ring = (c, d, rad, n, dark) => { const s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > .95 ? new THREE.Vector3(1, 0, 0) : up).normalize(), t = new THREE.Vector3().crossVectors(s, d); const o = P.length / 3; for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Math.cos(a), y = Math.sin(a), nx = s.x * x + t.x * y, ny = s.y * x + t.y * y, nz = s.z * x + t.z * y, q = rad * (1 + .14 * Math.sin(a * 3 + c.y * 2)); P.push(c.x + nx * q, c.y + ny * q, c.z + nz * q); Nn.push(nx, ny, nz); K.push(dark); } return o; };
  const branch = (c, d, len, rad, depth) => {
    const seg = depth < 2 ? 5 : 3, n = low ? 4 : depth < 2 ? 8 : 4; let prev = -1; c = c.clone(); d = d.clone();
    for (let i = 0; i <= seg; i++) {
      const o = ring(c, d, Math.max(.008, rad * (1 - .42 * i / seg) * (depth === 0 && i === 0 ? 1.55 : 1)), n, .8 + r() * .3);
      if (prev >= 0) for (let k = 0; k < n; k++) { const a = prev + k, b = prev + (k + 1) % n; idx.push(a, o + k, b, b, o + k, o + (k + 1) % n); } prev = o;
      if (i < seg) { d.x += (r() - .5) * .34; d.z += (r() - .5) * .34; const room = (top - c.y) / top; d.y += room > .28 ? .10 : -.32 * d.y; d.normalize(); c.addScaledVector(d, len / seg); }
    }
    const max = bush ? 2 : 4; if (depth >= max) { tips.push(c); return; } if (depth >= max - 1) tips.push(c.clone());
    const kids = depth === 0 ? 3 + (r() * 2 | 0) : 2 + (r() * 2 | 0), a0 = r() * 6.283;
    for (let k = 0; k < kids; k++) { const a = a0 + k / kids * 6.283 + (r() - .5) * .7, sp = depth === 0 ? .62 : .85; const nd = new THREE.Vector3(d.x * .55 + Math.cos(a) * sp, Math.max(.08, d.y * (depth < 2 ? .85 : .35)), d.z * .55 + Math.sin(a) * sp).normalize(); branch(c, nd, len * (depth === 0 ? .92 : .72) * (.8 + r() * .4), rad * .56, depth + 1); }
  };
  if (bush) for (let i = 0; i < 5; i++) { const a = i * 1.257 + r(); branch(new THREE.Vector3(Math.cos(a) * .12, -.1, Math.sin(a) * .12), new THREE.Vector3(Math.cos(a) * .7, .8, Math.sin(a) * .7).normalize(), .65, .035, 0); }
  else branch(new THREE.Vector3(0, -.3, 0), new THREE.Vector3((r() - .5) * .35, 1, (r() - .5) * .35).normalize(), 2.1 + r() * .6, .19 + r() * .07, 0);
  const wood = new THREE.BufferGeometry(); wood.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wood.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); wood.setAttribute('aShade', new THREE.Float32BufferAttribute(K, 1)); wood.setIndex(idx);
  const lp = [], ln = [], lu = [], ls = [], li = [], per = low ? 7 : bush ? 9 : 26, size = (bush ? .34 : .50) * (low ? 1.9 : 1);
  let cx = 0, cz = 0; tips.forEach(t => { cx += t.x / tips.length; cz += t.z / tips.length; });
  for (const t of tips) for (let k = 0; k < per; k++) {
    const sp = bush ? .34 : .85, c = new THREE.Vector3(t.x + (r() + r() - 1) * sp, t.y + (r() - .3) * (bush ? .4 : .42), t.z + (r() + r() - 1) * sp);
    const n = new THREE.Vector3((r() - .5) * 1.5, bush ? r() : .75, (r() - .5) * 1.5).normalize(), u = new THREE.Vector3(r() - .5, r() * .3 - .15, r() - .5).cross(n).normalize(), v = new THREE.Vector3().crossVectors(n, u), s = size * (.7 + r() * .6), o = lp.length / 3;
    const nn = new THREE.Vector3((c.x - cx) * .16, bush ? c.y * .6 : .55 + (c.y - top) * .5, (c.z - cz) * .16).normalize(), sh = .55 + .45 * r() * 1.0 + (c.y - t.y) * .5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { lp.push(c.x + (u.x * a + v.x * b) * s * .5, c.y + (u.y * a + v.y * b) * s * .5, c.z + (u.z * a + v.z * b) * s * .5); ln.push(nn.x, nn.y, nn.z); lu.push(a * .5 + .5, b * .5 + .5); ls.push(sh); }
    li.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3)); leaf.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2)); leaf.setAttribute('aShade', new THREE.Float32BufferAttribute(ls, 1)); leaf.setIndex(li);
  return [wood, leaf];
}
function rockGeo(seed, mound) {
  const g0 = new THREE.IcosahedronGeometry(1, 14), r = rng(seed), s1 = r() * 9, p = g0.attributes.position, planes = [];
  for (let i = 0; i < 9; i++) planes.push([new THREE.Vector3(r() - .5, r() - .35, r() - .5).normalize(), .62 + r() * .28]);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const u = v.clone(); let d = 1;
    if (!mound) for (const [n, k] of planes) { const q = u.dot(n); if (q > k) d = Math.min(d, k / q); }
    const nz = sample(2, u.x * .23 + s1 + u.y * .11, u.z * .23 + u.y * .17) * .10 + sample(3, u.x * .5 + u.y * .3, u.z * .5 + s1 - u.y * .4) * .055;
    v.copy(u).multiplyScalar(d + nz); if (mound) { const y = Math.max(0, v.y); v.y *= 1.9; const k = 1 - .62 * Math.min(1, y); v.x *= k * .75; v.z *= k * .75; v.x += Math.sin(y * 5 + s1) * .06; }
    else v.y *= .68; p.setXYZ(i, v.x, v.y, v.z);
  }
  // 頂点をまとめてから法線を作り、なめらかな面と割れ目を両立する
  const map = new Map(), pos = [], ix = []; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(q => q.toFixed(4)).join(); if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } ix.push(map.get(k)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

export class Flora {
  constructor(scene) {
    this.snow = ID === 'snow'; const tex = this.snow ? null : leafTexture(); this.sets = []; this.last = null; this.scene = scene;
    const sway = k => `vec3 transformed=vec3(position); { vec3 o=vec3(instanceMatrix[3]); float s=sin(uTime*1.1+o.x+position.x*.6)*.6+sin(uTime*2.3+position.z*1.3+o.z)*.4; transformed.xz+=s*${k}*max(0.,position.y-1.); }`;
    const wood = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { key: 'wood', fNoise: true, vPars: 'attribute float aShade; varying float vS; varying vec3 vO;', vPos: sway('.004') + 'vS=aShade; vO=position;', fPars: 'varying float vS; varying vec3 vO;', fColor: 'float bk=texture2D(uNoise,vec2(atan(vO.x,vO.z)*.35,vO.y*.16)).a+texture2D(uNoise,vO.xy*vec2(1.7,.4)).b*.6; diffuseColor.rgb=mix(vec3(.075,.055,.042),vec3(.25,.19,.145),clamp(.5+bk*.7,0.,1.))*vS;' });
    const mkLeaf = (key, c1, c2) => {
      const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: tex, alphaTest: .40 }), { key, vPars: 'attribute float aShade; varying float vS; varying float vB; uniform vec3 uSun;', vPos: sway('.010') + 'vS=aShade; vec3 wq=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vB=pow(max(dot(normalize(wq-uCam),uSun),0.),4.);', fPars: 'varying float vS,vB;', fColor: `diffuseColor.rgb*=mix(${c1},${c2},clamp(vS,0.,1.))*(.6+.6*vS); diffuseColor.rgb+=vec3(.42,.34,.06)*vB*vS*.8;` });
      const b = m.onBeforeCompile; m.onBeforeCompile = s => { b(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); }; return m;
    };
    const leaf = mkLeaf('leaf', 'vec3(.055,.075,.022)', 'vec3(.23,.25,.075)'), bleaf = mkLeaf('bleaf', 'vec3(.07,.075,.03)', 'vec3(.30,.27,.11)');
    const rock = patch(new THREE.MeshStandardMaterial({ roughness: .95 }), { key: 'rock', fNoise: true, vPars: 'varying vec3 vO,vNo;', vPos: 'vec3 transformed=vec3(position); vO=(instanceMatrix*vec4(position,0.)).xyz; vNo=normal;', fPars: 'varying vec3 vO,vNo;', fColor: 'vec4 a=texture2D(uNoise,vO.xz*.21+vO.y*.13), b=texture2D(uNoise,vO.xy*.9+vO.z*.4); float k=.5+a.b*.5+b.a*.35; diffuseColor.rgb=mix(vec3(.13,.09,.07),vec3(.42,.32,.245),clamp(k,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.34,.25),smoothstep(.2,.6,b.b)*step(.3,vNo.y)*.5);' + (ID === 'snow' ? 'diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.55,.56,.62),vec3(.80,.84,.90),smoothstep(.42,.62,vNo.y+b.b*.22+a.b*.12));' : '') });
    const mound = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { key: 'mound', fNoise: true, vPars: 'varying vec3 vO;', vPos: 'vec3 transformed=vec3(position); vO=(instanceMatrix*vec4(position,0.)).xyz;', fPars: 'varying vec3 vO;', fColor: 'float k=.5+texture2D(uNoise,vO.xy*.5+vO.z*.3).b*.5+texture2D(uNoise,vO.zy*1.7).a*.35; diffuseColor.rgb=mix(vec3(.17,.075,.035),vec3(.42,.235,.13),clamp(k,0.,1.));' });
    const add = (geos, mats, max, shadow) => { const ms = geos.map((g, i) => { const m = new THREE.InstancedMesh(g, mats[i], max); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; }); return { ms, max, n: 0 }; };
    this.rock = [5, 6, 8].map(s => add([rockGeo(s)], [rock], this.snow ? 34 : 60, true));
    this.near = this.far = this.bush = this.mound = []; if (this.snow) return;
    this.near = [101, 207, 319].map(s => add(treeGeo(s, false), [wood, leaf], 46, true));
    this.far = [101, 207, 319].map(s => add(treeGeo(s, true), [wood, leaf], 160, false));
    this.bush = [41, 77].map(s => add(treeGeo(s, false, true), [wood, bleaf], 70, true));
    this.mound = [3, 4].map(s => add([rockGeo(s, true)], [mound], 20, true));
  }
  put(set, x, z, s, ry, sink = 0) { if (set.n >= set.max) return; const M = new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - sink, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)); set.ms.forEach(m => m.setMatrixAt(set.n, M)); set.n++; }
  update(cam) {
    const k = Math.round(cam.z / 6); if (k === this.last) return; this.last = k;
    const all = [...this.near, ...this.far, ...this.bush, ...this.rock, ...this.mound]; all.forEach(s => s.n = 0);
    const cells = (size, rad, seed, f) => { const cx = Math.floor(cam.x / size), cz = Math.floor(cam.z / size), n = Math.ceil(rad / size); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = cx + i, b = cz + j, h = q => hash(a, b, seed + q), x = (a + .1 + h(1) * .8) * size, z = (b + .1 + h(2) * .8) * size; f(x, z, h, Math.hypot(x - cam.x, z - cam.z), Math.abs(x - pathX(z))); } };
    if (this.snow) cells(11, 95, 30, (x, z, h, d, dp) => {
      if (h(3) > .42 || d > 95) return; const s = .22 + Math.pow(h(5), 2.5) * 2.0; if (dp < s + 1.7) return;
      const v = h(4) * 3 | 0; this.put(this.rock[v], x, z, s, h(6) * 6.28, s * .30); if (h(7) > .45) this.put(this.rock[(v + 1) % 3], x + s * 1.15, z + s * .6, s * .45, h(8) * 6.28, s * .16);
    }); else {
    cells(8.5, 125, 10, (x, z, h, d, dp) => { const g = sample(0, x / 110, z / 110); if (h(3) > .60 + g * .5 || dp < 2.4 || d > 125) return; const v = h(4) * 3 | 0; this.put(d < 38 ? this.near[v] : this.far[v], x, z, .62 + h(5) * .62, h(6) * 6.28); });
    cells(10, 80, 20, (x, z, h, d, dp) => { if (h(3) > .20 + sample(1, x / 120, z / 120) * .3 || dp < 2.6 || d > 80) return; this.put(this.bush[h(4) * 2 | 0], x, z, .55 + h(5) * .8, h(6) * 6.28); });
    cells(14, 120, 30, (x, z, h, d, dp) => { if (h(3) > .24 || dp < 1.9) return; const s = .16 + Math.pow(h(5), 4) * 1.5; if (dp < s + 1.6) return; const v = h(4) * 3 | 0; this.put(this.rock[v], x, z, s, h(6) * 6.28, s * .16); if (h(7) > .5) this.put(this.rock[(v + 1) % 3], x + s * 1.2, z + s * .5, s * .5, h(8) * 6.28, s * .08); });
    cells(34, 140, 40, (x, z, h, d, dp) => { if (h(3) > .22 || dp < 4) return; this.put(this.mound[h(4) * 2 | 0], x, z, .55 + h(5) * .7, h(6) * 6.28, .15); });
    }
    all.forEach(s => s.ms.forEach(m => { m.count = s.n; m.instanceMatrix.needsUpdate = true; }));
  }
}

export function makeMotes() {
  const n = 260, r = rng(5), p = new Float32Array(n * 3).map((_, i) => r() * (i % 3 === 1 ? 3 : 14)), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared,
    vertexShader: `uniform vec3 uCam,uSun; uniform float uTime; varying float vA; void main(){ vec3 p=position+vec3(sin(uTime*.3+position.y*9.),sin(uTime*.23+position.x*5.)*.4,cos(uTime*.27+position.x*7.))*.35+vec3(uTime*.12,0.,0.); p.xz+=14.*floor((uCam.xz-p.xz)/14.+.5); p.y+=uCam.y-1.; vec3 d=p-uCam; float l=length(d); vA=${P.jungle ? '.55*step(.35,fract(position.x*7.3))' : 'pow(max(dot(d/l,uSun),0.),5.)'}*smoothstep(7.,3.,l)*smoothstep(.5,1.4,l); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(9./-q.z,1.,4.); }`,
    fragmentShader: `varying float vA; void main(){ float a=smoothstep(.5,.0,length(gl_PointCoord-.5)); gl_FragColor=vec4(${v3(P.mote.slice(0, 3))}*a*vA*${P.mote[3].toFixed(2)},1.); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}
