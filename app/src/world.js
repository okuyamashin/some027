// 地形と空気。高さは「繰り返せるノイズ画像」から作り、CPU と GPU で同じ値になる。
import * as THREE from 'three';

const N = 512;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export { rng };
export function hash(x, y, s = 0) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; }

function tileNoise(seed, base, octaves) {
  const out = new Float32Array(N * N);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const p = base << o, r = rng(seed + o * 97), gx = [], gy = [];
    for (let i = 0; i < p * p; i++) { const a = r() * Math.PI * 2; gx.push(Math.cos(a)); gy.push(Math.sin(a)); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N * p, v = y / N * p, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j;
      const g = (a, b) => { const k = ((j + b) % p) * p + (i + a) % p; return gx[k] * (fx - a) + gy[k] * (fy - b); };
      const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
      const a = g(0, 0) + (g(1, 0) - g(0, 0)) * sx, b = g(0, 1) + (g(1, 1) - g(0, 1)) * sx;
      out[y * N + x] += (a + (b - a) * sy) * amp * 1.5;
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total * 0.62;
  return out;
}
const ch = [tileNoise(11, 4, 3), tileNoise(23, 4, 4), tileNoise(37, 4, 6), tileNoise(53, 8, 6)];
const half = new Uint16Array(N * N * 4);
for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) half[i * 4 + c] = THREE.DataUtils.toHalfFloat(ch[c][i]);
export const noiseTex = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;

export function sample(c, u, v) {
  let x = u * N - 0.5, y = v * N - 0.5; const i = Math.floor(x), j = Math.floor(y); x -= i; y -= j;
  const m = N - 1, d = ch[c], a = (j & m) * N, b = ((j + 1) & m) * N, i0 = i & m, i1 = (i + 1) & m;
  return (d[a + i0] * (1 - x) + d[a + i1] * x) * (1 - y) + (d[b + i0] * (1 - x) + d[b + i1] * x) * y;
}
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const pathX = z => 7 * Math.sin(z * 0.019) + 3 * Math.sin(z * 0.047 + 1);
export function height(x, z) {
  const d = Math.abs(x - pathX(z));
  return sample(0, x / 390, z / 390) * 4.2 + sample(1, x / 97, z / 97) * 1.0
    + sample(2, x / 19, z / 19) * 0.30 * (0.4 + 0.6 * ss(0.3, 3, d))
    + ss(90, 520, d) * (sample(1, x / 1500, z / 1500) * 0.7 + 0.55) * 62
    - 0.07 * Math.exp(-d * d / 0.16);
}
export const terrainGLSL = /* glsl */`
uniform sampler2D uNoise;
float pathX(float z){ return 7.*sin(z*.019)+3.*sin(z*.047+1.); }
float terrainH(vec2 p){
  float d=abs(p.x-pathX(p.y));
  return textureLod(uNoise,p/390.,0.).r*4.2+textureLod(uNoise,p/97.,0.).g*1.0
   +textureLod(uNoise,p/19.,0.).b*.30*(.4+.6*smoothstep(.3,3.,d))
   +smoothstep(90.,520.,d)*(textureLod(uNoise,p/1500.,0.).g*.7+.55)*62.
   -.07*exp(-d*d/.16);
}`;

// ---- 光と空気 ----
export const sunDir = new THREE.Vector3(-0.42, 0.21, -1).normalize();
export const shared = {
  uNoise: { value: noiseTex }, uSun: { value: sunDir }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() },
  uZen: { value: new THREE.Color(0.13, 0.22, 0.42) }, uHor: { value: new THREE.Color(0.80, 0.56, 0.38) },
  uGlow: { value: new THREE.Color(2.1, 1.05, 0.40) }, uFogD: { value: 0.0036 },
};
export const airGLSL = /* glsl */`
uniform vec3 uSun,uZen,uHor,uGlow; uniform float uFogD;
vec3 skyCol(vec3 d){
  float y=max(d.y,0.), s=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*3.6));
  c=mix(c,uGlow,pow(s,5.)*exp(-y*4.)*.62);
  return c+uGlow*(pow(s,40.)*.35+pow(s,400.)*.7);
}
vec3 air(vec3 col,vec3 viewPos,mat4 vm){
  float fd=length(viewPos); vec3 wd=(vec4(viewPos/fd,0.)*vm).xyz;
  float f=1.-exp(-pow(fd*uFogD,1.15));
  return mix(col,skyCol(normalize(vec3(wd.x,.03,wd.z)))*.92,f);
}`;

/** 標準マテリアルに、共通の空気遠近と独自の処理を差し込む */
export function patch(mat, o = {}) {
  mat.fog = false;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, o.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAir;uniform float uTime;uniform vec3 uCam;${o.terrain ? terrainGLSL : ''}\n${o.vPars || ''}`)
      .replace('#include <fog_vertex>', 'vAir=mvPosition.xyz;');
    if (o.vNormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', o.vNormal);
    if (o.vPos) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', o.vPos);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAir;uniform vec3 uCam;${airGLSL}\n${o.fNoise ? 'uniform sampler2D uNoise;' : ''}\n${o.fPars || ''}`)
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb=air(gl_FragColor.rgb,vAir,viewMatrix);\n#include <tonemapping_fragment>')
      .replace('#include <fog_fragment>', '');
    if (o.fColor) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.fColor);
    if (o.fNormal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
  };
  mat.customProgramCacheKey = () => o.key || 'air';
  return mat;
}

export function makeTerrain() {
  const A = 220, R = 170, pos = [], idx = [];
  for (let r = 0; r <= R; r++) { const t = r / R, rad = 0.02 + 5 * t + 1150 * Math.pow(t, 5); for (let a = 0; a < A; a++) { const th = a / A * Math.PI * 2; pos.push(Math.cos(th) * rad, 0, Math.sin(th) * rad); } }
  for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const b = (a + 1) % A, i = r * A + a, j = r * A + b; idx.push(i, j, i + A, j, j + A, i + A); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setIndex(idx);
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
    key: 'terrain', terrain: true, fNoise: true,
    vPars: 'varying vec3 vW;',
    vNormal: `vec2 wp=position.xz+modelMatrix[3].xz; float rr=length(position.xz); float e=max(.12,rr*.02);
      float h0=terrainH(wp); vec3 objectNormal=normalize(vec3(h0-terrainH(wp+vec2(e,0.)),e,h0-terrainH(wp+vec2(0.,e))));`,
    vPos: 'vec3 transformed=vec3(position.x,h0,position.z); vW=vec3(wp.x,h0,wp.y);',
    fPars: 'varying vec3 vW; float pathX(float z){return 7.*sin(z*.019)+3.*sin(z*.047+1.);}',
    fColor: `
      vec4 n1=texture2D(uNoise,vW.xz/41.), n2=texture2D(uNoise,vW.xz/6.3), n3=texture2D(uNoise,vW.zx/1.27);
      float dist=length(vAir), dp=abs(vW.x-pathX(vW.z)+n2.g*.18);
      vec3 soil=mix(vec3(.20,.105,.055),vec3(.40,.25,.145),clamp(.5+n2.b*.55+n3.a*.45,0.,1.));
      soil*=.82+.35*n3.b; soil=mix(soil,vec3(.46,.33,.21),smoothstep(.35,.75,n3.a)*.45);
      vec3 straw=mix(vec3(.30,.205,.085),vec3(.47,.34,.15),clamp(.5+n1.b*.6+n2.a*.35,0.,1.));
      straw=mix(straw,vec3(.17,.18,.07),smoothstep(.1,.7,n1.a)*.55);
      float cover=smoothstep(-.35,.25,n1.g+n2.b*.4)*.45; cover=mix(cover,.93,smoothstep(16.,75.,dist));
      cover*=smoothstep(.12,.6,dp); cover=max(cover,.28*smoothstep(-.2,.5,n3.b+n2.a));
      vec4 n4=texture2D(uNoise,vW.xz/.31), n5=texture2D(uNoise,vW.zx/.11);
      float near=1.-smoothstep(2.,9.,dist);
      soil*=1.+near*(n4.b*.45+n5.a*.40); soil=mix(soil,vec3(.50,.40,.29),near*smoothstep(.45,.62,n5.b+n4.a*.25)*.6);
      vec4 gb=texture2D(uNoise,vW.xz/11.); vec4 ga=texture2D(uNoise,vW.xz/41.);
      float under=smoothstep(-.85,.0,ga.g+gb.b*.6)*smoothstep(.05,.45,dp)*(1.-smoothstep(12.,60.,dist));
      diffuseColor.rgb=mix(soil*1.15,straw,cover)*mix(1.,.40,under);`,
    fNormal: `{ float k=1.-smoothstep(3.,28.,length(vAir)); if(k>0.){ vec2 q=vW.xz; float a=.012;
      #define DH(p) (texture2D(uNoise,(p)/1.27).b*.0085+texture2D(uNoise,(p)/.37).a*.0035)
      float c0=DH(q); vec3 dn=vec3(c0-DH(q+vec2(a,0.)),0.,c0-DH(q+vec2(0.,a)))/a;
      normal=normalize(normal+(viewMatrix*vec4(dn,0.)).xyz*k); } normal=normalize(normal+(viewMatrix*vec4(uSun,0.)).xyz*.30); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: shared,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform float uTime; ${airGLSL}
    void main(){ vec3 d=normalize(vD); vec3 c=skyCol(d);
      float s=max(dot(d,uSun),0.);
      if(d.y>.015){ vec2 p=d.xz/(d.y+.10); vec2 w=vec2(uTime*.0012,0.);
        float n=texture2D(uNoise,p*vec2(.045,.10)+w).b+.45*texture2D(uNoise,p*vec2(.14,.33)+w*1.7).a;
        float n2=texture2D(uNoise,(p+uSun.xz*.35)*vec2(.045,.10)+w).b;
        float k=smoothstep(.12,.85,n)*smoothstep(.015,.14,d.y)*.72;
        vec3 lit=mix(vec3(.62,.42,.40),vec3(1.5,.86,.5),clamp(.45+(n-n2)*.9+s*s*.4,0.,1.));
        lit+=uGlow*pow(s,10.)*.5; c=mix(c,lit*.8,k); }
      float disc=smoothstep(.99965,.99990,dot(d,uSun)); c+=vec3(14.,8.,3.2)*disc;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}
