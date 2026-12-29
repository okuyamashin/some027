// 地形と空気。高さは「繰り返せるノイズ画像」から作り、CPU と GPU で同じ値になる。
import * as THREE from 'three';
import { P, ID, v3 } from './place.js';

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
// 高さの式。JS と GLSL で同じものを書く
const H = {
  plain: [
    (x, z, d) => sample(0, x / 390, z / 390) * 4.2 + sample(1, x / 97, z / 97) + sample(2, x / 19, z / 19) * .30 * (.4 + .6 * ss(.3, 3, d)) + ss(90, 520, d) * (sample(1, x / 1500, z / 1500) * .7 + .55) * 62 - .07 * Math.exp(-d * d / .16),
    'textureLod(uNoise,p/390.,0.).r*4.2+textureLod(uNoise,p/97.,0.).g+textureLod(uNoise,p/19.,0.).b*.30*(.4+.6*smoothstep(.3,3.,d))+smoothstep(90.,520.,d)*(textureLod(uNoise,p/1500.,0.).g*.7+.55)*62.-.07*exp(-d*d/.16)'],
  wood: [
    (x, z, d) => sample(0, x / 390, z / 390) * 3 + sample(1, x / 97, z / 97) * .9 + sample(2, x / 19, z / 19) * .34 * (.4 + .6 * ss(.3, 3, d)) - .07 * Math.exp(-d * d / .16),
    'textureLod(uNoise,p/390.,0.).r*3.+textureLod(uNoise,p/97.,0.).g*.9+textureLod(uNoise,p/19.,0.).b*.34*(.4+.6*smoothstep(.3,3.,d))-.07*exp(-d*d/.16)'],
  // 砂丘: 尾根のとがった大きな波。通り道は谷すじになる
  dune: [
    (x, z, d) => { const n = sample(0, x / 620, z / 460), m = sample(1, x / 300 + n * .1, z / 210), a = (1 - Math.abs(n)), b = (1 - Math.abs(m)); return a * a * a * 26 * (.10 + .90 * ss(6, 90, d)) + b * b * 5.5 * (.22 + .78 * ss(3, 40, d)) + sample(0, x / 90, z / 90) * .5; },
    '(pow(1.-abs(textureLod(uNoise,vec2(p.x/620.,p.y/460.),0.).r),3.)*26.*(.10+.90*smoothstep(6.,90.,d))+pow(1.-abs(textureLod(uNoise,vec2(p.x/300.+textureLod(uNoise,vec2(p.x/620.,p.y/460.),0.).r*.1,p.y/210.),0.).g),2.)*5.5*(.22+.78*smoothstep(3.,40.,d))+textureLod(uNoise,p/90.,0.).r*.5)'],
  // 水辺: 水面は高さ 0。道すじはくるぶしほどの浅瀬
  water: [
    (x, z, d) => { const l = sample(1, x / 150, z / 150) * .62 + sample(2, x / 23, z / 23) * .20 + .03, k = ss(.5, 3.2, d); return (-.085 + sample(2, x / 19, z / 19) * .07) * (1 - k) + l * k + ss(130, 560, d) * (sample(1, x / 1500, z / 1500) * .7 + .5) * 48; },
    'mix(-.085+textureLod(uNoise,p/19.,0.).b*.07,textureLod(uNoise,p/150.,0.).g*.62+textureLod(uNoise,p/23.,0.).b*.20+.03,smoothstep(.5,3.2,d))+smoothstep(130.,560.,d)*(textureLod(uNoise,p/1500.,0.).g*.7+.5)*48.'],
  // 浜辺: 海側(-x)はなだらかに沈み、陸側(+x)は乾いた砂、草の砂丘、砂漠の大砂丘へ続く
  beach: [
    (x, z) => { const u = x - pathX(z), n = 1 - Math.abs(sample(0, x / 620, z / 460)); return Math.max(.30 + .055 * u, -4) * (u < 0 ? 1 : 0) + (u >= 0 ? .30 + .055 * Math.min(u, 16) : 0) + ss(1, 8, u) * sample(2, x / 19, z / 19) * .10 + ss(13, 30, u) * (1.0 + sample(2, x / 38, z / 38) * 1.5) + ss(60, 260, u) * n * n * n * 34; },
    '((p.x-pathX(p.y)<0.?max(.30+.055*(p.x-pathX(p.y)),-4.):.30+.055*min(p.x-pathX(p.y),16.))+smoothstep(1.,8.,p.x-pathX(p.y))*textureLod(uNoise,p/19.,0.).b*.10+smoothstep(13.,30.,p.x-pathX(p.y))*(1.+textureLod(uNoise,p/38.,0.).b*1.5)+smoothstep(60.,260.,p.x-pathX(p.y))*pow(1.-abs(textureLod(uNoise,vec2(p.x/620.,p.y/460.),0.).r),3.)*34.)'],
  // 密林: 道の両脇が木の根と腐葉土で盛り上がる
  jungle: [
    (x, z, d) => sample(0, x / 390, z / 390) * 3 + sample(1, x / 47, z / 47) * .5 * ss(.5, 6, d) + sample(2, x / 19, z / 19) * .30 * (.3 + .7 * ss(.3, 3, d)) + .22 * ss(.35, 2.2, d) - .05 * Math.exp(-d * d / .16),
    'textureLod(uNoise,p/390.,0.).r*3.+textureLod(uNoise,p/47.,0.).g*.5*smoothstep(.5,6.,d)+textureLod(uNoise,p/19.,0.).b*.30*(.3+.7*smoothstep(.3,3.,d))+.22*smoothstep(.35,2.2,d)-.05*exp(-d*d/.16)'],
  // 猛禽の狩り: 草原の平らな盆地。脇に岩山、遠くに山脈
  hunt: [
    (x, z) => { const R = (c, s) => 1 - Math.abs(sample(c, x / s, z / s)), h = Math.exp(-((x + 230) ** 2 + (z - 95) ** 2) / 26000), a = R(0, 2900), b = R(1, 1100), e = R(1, 240), f = R(2, 95); return sample(0, x / 390, z / 390) * 5 + sample(1, x / 97, z / 97) * .9 + sample(2, x / 19, z / 19) * .12 + h * (70 + e * e * 52 + f * f * 9) + ss(650, 2600, Math.hypot(x, z)) * (a * a * 430 + b * b * 90 - 90); },
    '(textureLod(uNoise,p/390.,0.).r*5.+textureLod(uNoise,p/97.,0.).g*.9+textureLod(uNoise,p/19.,0.).b*.12+exp(-((p.x+230.)*(p.x+230.)+(p.y-95.)*(p.y-95.))/26000.)*(70.+pow(1.-abs(textureLod(uNoise,p/240.,3.2).g),2.)*52.+pow(1.-abs(textureLod(uNoise,p/95.,3.5).b),2.)*9.)+smoothstep(650.,2600.,length(p))*(pow(1.-abs(textureLod(uNoise,p/2900.,4.).r),2.)*430.+pow(1.-abs(textureLod(uNoise,p/1100.,4.5).g),2.)*90.-90.))'],
  // 雨: 水が平らにたまるよう、起伏をゆるくする
  rain: [
    (x, z, d) => sample(0, x / 390, z / 390) * 3.4 + sample(1, x / 97, z / 97) * .30 + sample(2, x / 19, z / 19) * .035 + ss(90, 520, d) * (sample(1, x / 1500, z / 1500) * .7 + .55) * 46,
    'textureLod(uNoise,p/390.,0.).r*3.4+textureLod(uNoise,p/97.,0.).g*.30+textureLod(uNoise,p/19.,0.).b*.035+smoothstep(90.,520.,d)*(textureLod(uNoise,p/1500.,0.).g*.7+.55)*46.'],
  // 雪の岩山: 道の両側に、とがった尾根が立ち上がる
  snow: [
    (x, z, d) => { const m1 = 1 - Math.hypot(sample(0, x / 900, z / 900), .10), m2 = 1 - Math.hypot(sample(1, x / 420, z / 420), .10), m3 = 1 - Math.hypot(sample(2, x / 230, z / 230), .10); return sample(0, x / 390, z / 390) * 3 + sample(1, x / 97, z / 97) * .8 + sample(2, x / 19, z / 19) * .14 * ss(.2, 3, d) + ss(7, 185, d) * (m1 * m1 * 66 + m1 * m2 * m2 * m2 * 62 + m3 * m3 * 20 - 14) + ss(22, 90, d) * sample(2, x / 60, z / 60) * 6 - .07 * Math.exp(-d * d / .16); },
    '(textureLod(uNoise,p/390.,0.).r*3.+textureLod(uNoise,p/97.,0.).g*.8+textureLod(uNoise,p/19.,0.).b*.14*smoothstep(.2,3.,d)+smoothstep(7.,185.,d)*(pow(1.-length(vec2(textureLod(uNoise,p/900.,0.).r,.10)),2.)*66.+(1.-length(vec2(textureLod(uNoise,p/900.,0.).r,.10)))*pow(1.-length(vec2(textureLod(uNoise,p/420.,0.).g,.10)),3.)*62.+pow(1.-length(vec2(textureLod(uNoise,p/230.,0.).b,.10)),2.)*20.-14.)+smoothstep(22.,90.,d)*textureLod(uNoise,p/60.,0.).b*6.-.07*exp(-d*d/.16))'],
}[ID === 'night' || ID === 'run' ? 'plain' : ID];
export function height(x, z) { return H[0](x, z, Math.abs(x - pathX(z))); }
export const terrainGLSL = /* glsl */`
uniform sampler2D uNoise;
float pathX(float z){ return 7.*sin(z*.019)+3.*sin(z*.047+1.); }
float terrainH(vec2 p){ float d=abs(p.x-pathX(p.y)); return ${H[1]}; }`;

/** 水たまりの場所（rain.js の puddle と同じ式） */
export const PUDDLE = 'float puddle(vec2 p){ float d=p.x-pathX(p.y); return smoothstep(.21,.33,textureLod(uNoise,p/9.7,0.).g*.5+textureLod(uNoise,p/2.9,0.).b*.24+.20*exp(-d*d/.5)); }';
// ---- 光と空気 ----
export const sunDir = new THREE.Vector3(...P.sun).normalize();
export const shared = {
  uNoise: { value: noiseTex }, uSun: { value: sunDir }, uTime: { value: 0 }, uRain: { value: .8 }, uFoc: { value: new THREE.Vector3() }, uPx: { value: .001 }, uHare: { value: new THREE.Vector3() }, uGrow: { value: 1 }, uCam: { value: new THREE.Vector3() },
  uZen: { value: new THREE.Color(...P.zen) }, uHor: { value: new THREE.Color(...P.hor) },
  uGlow: { value: new THREE.Color(...P.glow) }, uFogD: { value: P.fog },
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
  return mix(col,skyCol(normalize(vec3(wd.x,.03,wd.z)))*${P.rain ? '.80' : '.92'},f);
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
      .replace('#include <tonemapping_fragment>', (o.fEnd || '') + 'gl_FragColor.rgb=air(gl_FragColor.rgb,vAir,viewMatrix);\n#include <tonemapping_fragment>')
      .replace('#include <fog_fragment>', '');
    if (o.fColor) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.fColor);
    if (o.fNormal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
  };
  mat.customProgramCacheKey = () => o.key || 'air';
  return mat;
}

const GROUND = {
  dune: `{ float s1=n1.b*.5+n2.a*.25; soil=mix(vec3(.52,.30,.150),vec3(.70,.45,.250),clamp(.5+s1,0.,1.)); soil*=1.+near*(n5.a*.10+n5.b*.08); cover=0.; under=0.; }`,
  water: `{ float wet=1.-smoothstep(.0,.16,vW.y); soil=mix(soil,vec3(.13,.095,.065)*(1.+n2.b*.5+n3.a*.3),.55+.35*wet); cover*=smoothstep(.02,.14,vW.y); under*=smoothstep(.0,.1,vW.y); }`,
  beach: `float su=pathX(vW.z)-vW.x; float wet=smoothstep(-2.4,1.2,su+n2.g*.9+n1.b*.6);
    soil=mix(vec3(.47,.365,.255),vec3(.62,.50,.36),clamp(.5+n1.b*.45+n2.a*.25,0.,1.))*(1.+near*(n5.a*.05+n5.b*.04+texture2D(uNoise,vW.xz/.31).b*.09+texture2D(uNoise,vW.zx/.13).a*.09));
    float wr=exp(-pow((su+5.2+n2.b*1.1)/.55,2.)); soil=mix(soil,vec3(.10,.075,.05),smoothstep(.30,.62,n4.b+n5.a*.5+wr*.35-.12)*wr*.85);
    soil*=mix(1.,.46,wet); cover*=smoothstep(12.,24.,-su); under*=smoothstep(12.,20.,-su);`,
  wood: `{ float lf=smoothstep(.10,.5,n4.a+n5.b*.8); soil=mix(soil*vec3(.62,.60,.55),mix(vec3(.30,.18,.08),vec3(.42,.30,.13),clamp(.5+n5.a,0.,1.)),near*lf*.75); }`,
  night: '', run: '',
  hunt: `{ vec4 g1=texture2D(uNoise,vW.xz/260.), g2=texture2D(uNoise,vW.xz/900.+.3), g3=texture2D(uNoise,vW.xz/67.); float sl=normalize(vNw).y;
    vec3 gr=mix(vec3(.17,.19,.060),vec3(.46,.37,.165),clamp(.55+g1.b*.55+g2.g*.6+g3.a*.30+n2.b*.12,0.,1.)); gr=mix(gr,vec3(.33,.20,.105),smoothstep(.22,.55,g1.a+g3.b*.5)*.65);
    gr=mix(gr,vec3(.075,.11,.030),smoothstep(.10,.0,abs(g2.r+g1.r*.12+n1.b*.02))*.5); gr*=1.-.30*smoothstep(.15,.6,n1.a+n2.a*.5);
    float rk=smoothstep(.93,.74,sl+n1.b*.10+g3.a*.06); vec4 rn=texture2D(uNoise,vec2(vW.x+vW.z*.7,vW.y*2.2)/60.), rm=texture2D(uNoise,vec2(vW.x-vW.z,vW.y*2.)/13.); vec3 rc=mix(vec3(.11,.095,.085),vec3(.40,.35,.29),clamp(.5+(rn.b*.6+rm.a*.45)*(1.-smoothstep(300.,1500.,dist)),0.,1.));
    straw=gr; cover=mix(max(cover,.45),.95,smoothstep(20.,90.,dist))*(1.-rk); under*=.6*(1.-rk); soil=mix(soil,rc,rk);
    float cs=1.-.42*smoothstep(-.02,.30,texture2D(uNoise,vW.xz/2300.+uTime*.0012).g+texture2D(uNoise,vW.xz/700.).a*.25); soil*=cs; straw*=cs; }`,
  jungle: `{ float lf=smoothstep(.02,.45,n4.a+n5.b*.8); soil*=vec3(.36,.38,.36); vec3 lt=mix(vec3(.10,.050,.020),vec3(.30,.19,.075),clamp(.5+n5.a*.9+n4.g*.4,0.,1.)); soil=mix(soil,lt,near*lf*.8+(1.-near)*.35); float ms=smoothstep(.05,.5,n2.a+n3.b*.6)*smoothstep(.35,.9,dp); soil=mix(soil,mix(vec3(.025,.050,.012),vec3(.09,.14,.03),clamp(.5+n4.b*.8,0.,1.)),ms*.8); cover=min(cover,.35)*smoothstep(.3,1.,dp); under*=.6; }`,
  // 雨: 土は水を吸って黒ずみ、低いところに水がたまる
  rain: `float pd=puddle(vW.xz), rim=smoothstep(0.,.5,pd); soil*=mix(vec3(.50,.46,.44),vec3(.33,.31,.31),rim); cover*=1.-rim; under*=1.-rim;`,
  snow: `vec2 rq=vec2(vW.x*.8+vW.z*.6,vW.y*1.1+vW.z*.35); vec4 k1=texture2D(uNoise,rq/47.), k2=texture2D(uNoise,rq/11.);
    float rk=smoothstep(.86,.70,normalize(vNw).y+n1.b*.13+k2.b*.10)*smoothstep(6.,26.,abs(vW.x-pathX(vW.z)));
    soil=mix(vec3(.62,.68,.78),vec3(.78,.81,.86),clamp(.5+n2.b*.5+n3.a*.25,0.,1.))*(1.+near*n5.b*.05);
    vec3 rockc=mix(vec3(.050,.048,.052),vec3(.235,.215,.20),clamp(.45+k1.b*.6+k2.a*.55,0.,1.)); soil=mix(soil,rockc,rk); cover=0.; under=0.;`,
}[ID];
// 風紋: 風に直角な細かい波。遠くでは消える
const RIPPLE = `{ vec2 q=vW.xz; float w=texture2D(uNoise,q/9.).b*5.+texture2D(uNoise,q/2.3).b*1.1; float ph=dot(q,vec2(.45,.9))*52.+w*3.2; float k2=(1.-smoothstep(5.,34.,length(vAir)))*(1.-smoothstep(.7,2.0,fwidth(ph))); float am=.62+.38*texture2D(uNoise,q/17.).g;
  vec3 dn=vec3(.45,0.,.9)*(cos(ph)+.35*cos(ph*2.+.8))*.15*am*k2; vec2 gq=q/.09; dn+=vec3(texture2D(uNoise,gq).b,0.,texture2D(uNoise,gq.yx).a)*.10*(1.-smoothstep(1.,5.,length(vAir)));
  normal=normalize(normal+(viewMatrix*vec4(dn,0.)).xyz); }`;

// 雪面: 風で削れたゆるい波と、岩肌のごつごつ
const SNOW = `{ float ds=length(vAir); vec2 q=vW.xz; float a=.05;
  #define SH(p) (texture2D(uNoise,(p)*vec2(1.,2.2)/7.).b*.040+texture2D(uNoise,(p)/1.4).a*.0050)
  float s0=SH(q); vec3 dn=vec3(s0-SH(q+vec2(a,0.)),0.,s0-SH(q+vec2(0.,a)))/a*(1.-smoothstep(8.,60.,ds))*(1.-rk);
  vec2 gq=q/.12; dn+=vec3(texture2D(uNoise,gq).b,0.,texture2D(uNoise,gq.yx).a)*.09*(1.-smoothstep(1.,6.,ds));
  float b=.5+ds*.004; 
  #define RH(p) (texture2D(uNoise,(p)/47.).b*5.+texture2D(uNoise,(p)/11.).a*1.3)
  float r0=RH(rq); float rx=(r0-RH(rq+vec2(b,0.)))/b, ry=(r0-RH(rq+vec2(0.,b)))/b; dn+=vec3(rx*.8,ry,rx*.6)*rk*.9;
  normal=normalize(normal+(viewMatrix*vec4(dn,0.)).xyz+(viewMatrix*vec4(uSun,0.)).xyz*.24*(1.-rk)); }`;

export function makeTerrain() {
  const A = P.hunt ? 440 : 220, R = P.hunt ? 380 : 170, pos = [], idx = [];
  for (let r = 0; r <= R; r++) { const t = r / R, rad = 0.02 + 5 * t + (P.hunt ? 6200 * Math.pow(t, 6.5) : 1150 * Math.pow(t, 5)); for (let a = 0; a < A; a++) { const th = a / A * Math.PI * 2; pos.push(Math.cos(th) * rad, 0, Math.sin(th) * rad); } }
  for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const b = (a + 1) % A, i = r * A + a, j = r * A + b; idx.push(i, j, i + A, j, j + A, i + A); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  g.setIndex(idx);
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
    key: 'terrain', terrain: true, fNoise: ID !== 'rain' && ID !== 'hunt',
    // 濡れた砂は空を映す
    fEnd: ID === 'beach' ? `{ vec3 vd=normalize((vec4(vAir,0.)*viewMatrix).xyz); vec3 wn=normalize(mix(vec3(0.,1.,0.),(vec4(normal,0.)*viewMatrix).xyz,.10)); vec3 rr=reflect(vd,wn); rr.y=abs(rr.y)+.01;
      float fz=.05+.95*pow(1.-max(dot(-vd,wn),0.),4.); float gl=wet*smoothstep(.2,3.4,su+n2.g*.8); vec3 rs=skyCol(normalize(rr)); gl_FragColor.rgb=mix(gl_FragColor.rgb,rs,fz*gl*.85); }\n` : ID === 'rain' ? `{ vec3 vd=normalize((vec4(vAir,0.)*viewMatrix).xyz); float ds=length(vAir), kd=1.-smoothstep(5.,16.,ds); vec2 q=vW.xz;
      vec3 gn=normalize((vec4(normal,0.)*viewMatrix).xyz); vec3 r1=reflect(vd,normalize(mix(vec3(0.,1.,0.),gn,.55))); r1.y=abs(r1.y)+.02;   // 濡れた土のにぶい照り
      gl_FragColor.rgb+=skyCol(normalize(r1))*(.03+.55*pow(1.-max(dot(-vd,gn),0.),4.))*(1.-cover)*(1.-under)*.6*(.5+.8*smoothstep(-.3,.4,n3.b));
      if(pd>.35){ vec2 rp=(kd>0.?ripples(q,uTime)*kd:vec2(0.))+(texture2D(uNoise,q/.9+uTime*.35).ba+texture2D(uNoise,q/.37-uTime*.5).ab)*.010*(.4+kd);
      vec3 wn=normalize(vec3(rp.x,1.,rp.y)), rr=reflect(vd,wn); rr.y=abs(rr.y)+.01; rr=normalize(rr);
      float hit=0.; for(int i=1;i<=4;i++){ float tt=float(i*i)*.16; vec2 p=q+rr.xz*tt; hit=max(hit,smoothstep(-.10,.16,.40*(.6+.7*texture2D(uNoise,p/.8).a)*(1.-puddle(p))*smoothstep(.1,.5,abs(p.x-pathX(p.y)))-rr.y*tt)); }
      vec3 rs=mix(skyCol(rr),${v3(P.grass.a)}*.75,hit*.8); float fz=.13+.87*pow(1.-max(dot(-vd,wn),0.),3.);
      vec3 pc=mix(gl_FragColor.rgb*.75+vec3(.012,.009,.006),rs,fz); gl_FragColor.rgb=mix(gl_FragColor.rgb,pc,smoothstep(.35,.60,pd)); } }\n` : '',
    vPars: 'varying vec3 vW,vNw;',
    vNormal: `vec2 wp=position.xz+modelMatrix[3].xz; float rr=length(position.xz); float e=max(.12,rr*.02);
      float h0=terrainH(wp); vec3 objectNormal=normalize(vec3(h0-terrainH(wp+vec2(e,0.)),e,h0-terrainH(wp+vec2(0.,e)))); vNw=objectNormal;`,
    vPos: 'vec3 transformed=vec3(position.x,h0,position.z); vW=vec3(wp.x,h0,wp.y);',
    fPars: 'varying vec3 vW,vNw; float pathX(float z){return 7.*sin(z*.019)+3.*sin(z*.047+1.);}' + (ID === 'rain' ? `uniform sampler2D uNoise; uniform float uTime,uRain; ${PUDDLE}
    // 水たまりの波紋: 升目ごとに、時刻をずらして輪が広がる
    vec2 ripples(vec2 q,float t){ vec2 o=vec2(0.); for(int L=0;L<4;L++){ float fl=float(L); vec2 p=q*(L==0?3.1:L==1?4.7:L==2?6.1:7.9)+fl*17.3; vec2 ce=floor(p);
      float h=fract(sin(dot(ce,vec2(12.98,78.23))+fl)*43758.54), k=t*(1.1+.5*h)+h*31., ph=fract(k), cy=mod(floor(k),331.); vec2 hh=fract(sin(vec2(dot(ce,vec2(39.3,11.1))+cy*7.7,dot(ce,vec2(73.1,52.2))+cy*3.1))*43758.54);
      vec2 d=p-ce-.5-(hh-.5)*.30; float l=length(d)+1e-4, x=l-ph*.34; o+=d/l*sin(x*70.)*exp(-x*x*420.)*(1.-ph)*(1.-ph)*step(fract(hh.x*9.1),uRain)*smoothstep(0.,.06,ph)*.85; } return o; }` : ID === 'hunt' ? 'uniform sampler2D uNoise; uniform float uTime;' : ''),
    fColor: `
      vec4 n1=texture2D(uNoise,vW.xz/41.), n2=texture2D(uNoise,vW.xz/6.3), n3=texture2D(uNoise,vW.zx/1.27);
      float dist=length(vAir), dp=abs(vW.x-pathX(vW.z)+n2.g*.18);
      vec3 soil=mix(vec3(.20,.105,.055),vec3(.40,.25,.145),clamp(.5+n2.b*.55+n3.a*.45,0.,1.));
      soil*=.82+.35*n3.b; soil=mix(soil,vec3(.46,.33,.21),smoothstep(.35,.75,n3.a)*.45);
      vec3 straw=mix(${v3(P.grass.a)}*.8,${v3(P.grass.b)}*.72,clamp(.5+n1.b*.6+n2.a*.35,0.,1.));
      straw=mix(straw,${v3(P.grass.g)},smoothstep(.1,.7,n1.a+${P.grass.green.toFixed(2)})*.6);
      float cover=smoothstep(-.35,.25,n1.g+n2.b*.4)*.45; cover=mix(cover,.93,smoothstep(16.,75.,dist));
      cover*=smoothstep(.12,.6,dp); cover=max(cover,.28*smoothstep(-.2,.5,n3.b+n2.a));
      vec4 n4=texture2D(uNoise,vW.xz/.31), n5=texture2D(uNoise,vW.zx/.11);
      float near=1.-smoothstep(2.,9.,dist);
      soil*=1.+near*(n4.b*.45+n5.a*.40); soil=mix(soil,vec3(.50,.40,.29),near*smoothstep(.45,.62,n5.b+n4.a*.25)*.6);
      vec4 gb=texture2D(uNoise,vW.xz/11.); vec4 ga=texture2D(uNoise,vW.xz/41.);
      float under=smoothstep(-.85,.0,ga.g+gb.b*.6)*smoothstep(.05,.45,dp)*(1.-smoothstep(12.,60.,dist));
      ${GROUND}
      diffuseColor.rgb=mix(soil*1.15,straw,cover)*mix(1.,.40,under);`,
    fNormal: `{ float k=1.-smoothstep(3.,28.,length(vAir)); if(k>0. && ${ID === 'dune' || ID === 'snow' ? 'false' : 'true'}){ vec2 q=vW.xz; float a=.012;
      #define DH(p) (texture2D(uNoise,(p)/1.27).b*.0085+texture2D(uNoise,(p)/.37).a*.0035)
      float c0=DH(q); vec3 dn=vec3(c0-DH(q+vec2(a,0.)),0.,c0-DH(q+vec2(0.,a)))/a;
      normal=normalize(normal+(viewMatrix*vec4(dn,0.)).xyz*k); } ${ID === 'dune' ? RIPPLE : ID === 'snow' ? SNOW : 'normal=normalize(normal+(viewMatrix*vec4(uSun,0.)).xyz*.30);'} }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}

const STARS = `{ float up=smoothstep(.0,.35,d.y); vec3 st=vec3(0.);
  vec3 mwN=normalize(vec3(.72,.25,.55)); float band=exp(-pow(dot(d,mwN)/.20,2.)); vec2 mq=vec2(dot(d,normalize(vec3(-.6,.1,.75))),d.y)*.55;
  float dust=texture2D(uNoise,mq).b+.6*texture2D(uNoise,mq*2.7).a;
  for(int L=0;L<2;L++){ float sc=L==0?70.:170.; vec3 q=d*sc, ce=floor(q); vec3 h=fract(sin(vec3(dot(ce,vec3(12.98,78.23,37.71)),dot(ce,vec3(39.34,11.13,83.15)),dot(ce,vec3(73.15,52.23,9.15))))*43758.54);
    vec3 sp=normalize(ce+.2+.6*h)*sc; float r=length(q-sp); float th=L==0?.955:.86-.40*band; float on=step(th,h.x); float mag=pow(h.y,L==0?5.:4.)*(L==0?2.6:.42)+(L==0?.16:.035);
    float tw=1.+.25*sin(uTime*(1.+h.z*2.)+h.x*40.); st+=mix(vec3(.75,.85,1.15),vec3(1.15,.95,.75),h.z)*on*mag*tw*smoothstep(L==0?.17:.30,0.,r); }
  st+=vec3(.075,.080,.115)*band*clamp(.65+dust*.9,0.,1.6); c+=st*up*(1.-.85*smoothstep(.965,1.,s)); }`;

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: shared,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform float uTime; ${airGLSL}
    void main(){ vec3 d=normalize(vD); vec3 c=skyCol(d);
      float s=max(dot(d,uSun),0.);
      ${P.stars ? STARS : ''}
      ${P.rain ? 'float an=atan(d.x,d.z)/3.14159; c*=1.-.16*smoothstep(-.1,.45,textureLod(uNoise,vec2(an*1.+d.y*.22+uTime*.0004,.3+d.y*.05),0.).g)*smoothstep(.42,.03,d.y);   // 遠くの雨脚' : ''}
      if(d.y>.015){ vec2 p=d.xz/(d.y+.10); vec2 w=vec2(uTime*.0012,0.);
        float n=texture2D(uNoise,p*vec2(.045,.10)+w).b+.45*texture2D(uNoise,p*vec2(.14,.33)+w*1.7).a;
        float n2=texture2D(uNoise,(p+uSun.xz*.35)*vec2(.045,.10)+w).b;
        float k=${P.cloud.toFixed(2)}/.72*smoothstep(.12,.85,n)*smoothstep(.015,.14,d.y)*.72;
        vec3 lit=mix(${v3(P.cloudA)},${v3(P.cloudB)},clamp(.45+(n-n2)*.9+s*s*.4,0.,1.));
        lit+=uGlow*pow(s,10.)*.5; c=mix(c,lit*.8,k); }
      float disc=smoothstep(${ID === 'night' ? '.99983,.99988' : '.99965,.99990'},dot(d,uSun)); c+=${v3(P.disc)}*disc;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

/** 浅い水面。空と岸の草を映し、浅いところは底が透ける */
export function makeWater() {
  const g = new THREE.CircleGeometry(700, 96); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: 'varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vP; uniform vec3 uCam; uniform float uTime; ${terrainGLSL} ${airGLSL}
    void main(){
      float bed=terrainH(vP.xz), dep=-bed; if(dep<-.004) discard;
      vec3 V=vP-uCam; float dist=length(V); V/=dist; vec2 q=vP.xz; float t=uTime;
      #define R(p) (texture2D(uNoise,(p)/5.3+vec2(t*.008,t*.011)).g+.30*texture2D(uNoise,(p)/2.3-vec2(t*.016,t*.010)).g)
      float e=.06, r0=R(q); vec2 dn=vec2(r0-R(q+vec2(e,0.)),r0-R(q+vec2(0.,e)))/e; float calm=1./(1.+dist*.05);
      float d0=length(q-uCam.xz-vec2(0.,.45)); float ring=sin(d0*17.-t*7.5)*exp(-d0*.75)*.055; dn+=normalize(q-uCam.xz+1e-3)*ring;
      vec3 n=normalize(vec3(dn.x*.050*calm,1.,dn.y*.050*calm)); vec3 r=reflect(V,n); r.y=abs(r.y)+.002;
      vec3 sky=skyCol(r); float s=max(dot(r,uSun),0.); 
      vec2 cp=r.xz/(r.y+.10); float cn=texture2D(uNoise,cp*vec2(.045,.10)+vec2(t*.0012,0.)).b+.45*texture2D(uNoise,cp*vec2(.14,.33)+vec2(t*.002,0.)).a;
      sky=mix(sky,mix(${v3(P.cloudA)},${v3(P.cloudB)},clamp(.45+s*s*.6,0.,1.))*.8,smoothstep(.12,.85,cn)*smoothstep(.015,.14,r.y)*.6);
      float hit=0.; for(int i=1;i<=6;i++){ float tt=float(i*i)*.55; vec2 p=q+r.xz*tt; float h=terrainH(p); float gr=smoothstep(.02,.12,h)*.62*(.75+.5*texture2D(uNoise,p/.9).a); hit=max(hit,smoothstep(-.30,.30,h+gr-r.y*tt)*smoothstep(.0,.06,h)); }
      sky=mix(sky,mix(${v3(P.grass.a)},${v3(P.grass.b)},.35)*.55+uGlow*pow(s,8.)*.05,hit*.72);
      sky+=vec3(16.,7.5,3.)*smoothstep(.9990,.9998,dot(r,uSun))*(1.-hit);
      float fr=.10+.90*pow(1.-max(dot(-V,n),0.),3.); float body=1.-exp(-max(dep,0.)*9.);
      vec3 mud=vec3(.055,.055,.045)*(uHor*.9+.2); float a=clamp(fr+body*.55*(1.-fr),0.,1.); vec3 c=(sky*fr+mud*body*.55*(1.-fr))/max(a,1e-3);
      a*=smoothstep(-.004,.014,dep);
      gl_FragColor=vec4(air(c,(viewMatrix*vec4(vP,1.)).xyz,viewMatrix),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
}
