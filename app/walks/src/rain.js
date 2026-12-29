// 雨。強さ(rainAt)と水たまりの場所(puddle)を1つの式で決め、映像と音の両方で使う。雷は入れない。
import * as THREE from 'three';
import { v3 } from './place.js';
import { sample, shared, terrainGLSL, airGLSL, pathX, rng } from './world.js';

/** 雨の強さ 0.55〜1。数十秒かけて強まったり弱まったりする */
export const rainAt = t => Math.min(1, Math.max(.55, .80 + .42 * sample(0, t / 260, .37)));
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** 水たまりの濃さ 0〜1（world.js の PUDDLE と同じ式） */
export function puddle(x, z) { const d = Math.abs(x - pathX(z)); return ss(.21, .33, sample(1, x / 9.7, z / 9.7) * .5 + sample(2, x / 2.9, z / 2.9) * .24 + .20 * Math.exp(-d * d / .5)); }

function streaks(n, B, H, seed, half, maxA) {
  const r = rng(seed), g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => r()), 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
    vertexShader: `${terrainGLSL} uniform vec3 uCam; uniform float uTime,uRain; attribute vec4 aP; varying float vA; varying vec2 vU;
    void main(){ vec3 B=vec3(${B.toFixed(1)},${H.toFixed(1)},${B.toFixed(1)}); vec3 v=vec3(1.1,-7.2-1.8*aP.w,.45);
      vec3 p=uCam+vec3(0.,${(H * .22).toFixed(2)},0.)+mod(aP.xyz*B+v*uTime-uCam,B)-B*.5;
      vec3 V=p-uCam; float d=length(V); vec3 dir=normalize(v); float w=max(${half.toFixed(5)},d*.00095);
      vec3 sd=normalize(cross(dir,V/d)); vec3 q=p+dir*position.y*length(v)*.034+sd*position.x*w;
      vA=${maxA.toFixed(2)}*${half.toFixed(5)}/w*smoothstep(.55,1.3,d)*smoothstep(${(B * .5).toFixed(1)},${(B * .33).toFixed(1)},d)*step(fract(aP.w*13.7),uRain)*(.5+.5*aP.w);
      if(p.y<terrainH(p.xz)+.02) vA=0.; vU=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `${airGLSL} varying float vA; varying vec2 vU;
    void main(){ float a=vA*(1.-vU.x*vU.x)*smoothstep(0.,.3,vU.y)*smoothstep(1.,.8,vU.y); gl_FragColor=vec4(uHor*1.25+.06,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; return o;
}
function splashes(n, B) {   // 地面で跳ねる細かいしぶき
  const r = rng(77), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).map(() => r()), 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: `${terrainGLSL} uniform vec3 uCam; uniform float uTime,uRain; varying float vA;
    void main(){ float k=uTime/.30+position.x*9.; float ph=fract(k),cy=mod(floor(k),997.); vec2 h=fract(sin(vec2(cy*12.98+position.y*781.2,cy*39.34+position.z*633.7))*43758.54);
      float B=${B.toFixed(1)}; vec2 q=h*B; q+=B*floor((uCam.xz-q)/B+.5); float id=floor(position.z*6.); vec2 sp=vec2(cos(id*1.05+h.x*6.),sin(id*1.05+h.x*6.))*.045*ph;
      vec3 p=vec3(q.x+sp.x,terrainH(q)+.008+(.02+.05*position.y)*4.*ph*(1.-ph),q.y+sp.y); vec4 e=viewMatrix*vec4(p,1.);
      vA=.55*(1.-ph*.7)*step(fract(position.y*7.3),uRain)*smoothstep(B*.5,B*.3,length(p-uCam))*smoothstep(.35,.8,-e.z); gl_Position=projectionMatrix*e; gl_PointSize=clamp(4.2/max(-e.z,.1),1.,5.); }`,
    fragmentShader: `${airGLSL} varying float vA; void main(){ float a=vA*smoothstep(.5,.15,length(gl_PointCoord-.5)); gl_FragColor=vec4(uHor*1.2+.05,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; return o;
}
const phone = matchMedia('(pointer: coarse)').matches ? .6 : 1;
export function makeRain() { return [streaks(6500 * phone | 0, 13, 8, 41, .0012, 1.3), streaks(9000 * phone | 0, 40, 15, 42, .0055, .75), splashes(1500, 9)]; }

// ---- 雨音。一粒ずつ波形に置いていき、継ぎ目のない輪にする ----
const VOICES = {
  // 草に当たる軽い音 / 土に吸われる音 / 水たまりの「ぽつ」 / 顔のすぐそばの粒
  grass: { sec: 6.7, rate: 620, f: [1500, 5200], dec: [.0012, .0045], amp: .16, noise: .85 },
  soil: { sec: 11.9, rate: 190, f: [220, 850], dec: [.004, .013], amp: .20, noise: .75 },
  plip: { sec: 17.3, rate: 7.5, f: [620, 2300], dec: [.014, .045], amp: .22, noise: 0 },
  drip: { sec: 23.3, rate: 1.3, f: [480, 1700], dec: [.016, .050], amp: .30, noise: 0 },
  leafdrop: { sec: 19.1, rate: 2.6, f: [420, 1500], dec: [.004, .012], amp: .34, noise: .75 },
  close: { sec: 19.7, rate: 3.2, f: [900, 2600], dec: [.004, .011], amp: .30, noise: .6 },
};
export function rainLoop(rate, name, seed) {
  const V = VOICES[name], r = rng(seed), n = Math.floor(V.sec * rate), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < V.sec * V.rate; k++) {
    const at = Math.floor(r() * n), f = V.f[0] * Math.pow(V.f[1] / V.f[0], r()), dec = V.dec[0] + (V.dec[1] - V.dec[0]) * r() ** 2;
    const a = V.amp * (.12 + .88 * r() ** 4), pan = r() * Math.PI / 2, l = Math.cos(pan) * a, q = Math.sin(pan) * a, len = Math.floor(dec * 5 * rate), c = 1 - Math.exp(-6.283 * f / rate), up = name === 'plip' || name === 'drip' ? 9 + r() * 16 : 0;
    let y = 0, y2 = 0, ph = r() * 6.28;
    for (let i = 0; i < len; i++) {
      const t = i / rate, w = r() * 2 - 1; y += (w - y) * c; y2 += (y - y2) * c * .35;
      ph += 6.283 * f * (1 + up * t) / rate;
      const s = ((y - y2) * 2.2 * V.noise + Math.sin(ph) * (1 - V.noise)) * Math.min(1, t / (V.noise ? .0004 : .002)) * Math.exp(-t / dec), j = (at + i) % n;
      L[j] += s * l; R[j] += s * q;
    }
  }
  return [L, R];
}
export class RainSound {
  constructor(c, out) {
    this.c = c; this.g = {};
    const gain = () => { const g = c.createGain(); g.gain.value = 0; g.connect(out); return g; };
    ['grass', 'soil', 'plip', 'close'].forEach((k, i) => { const d = rainLoop(c.sampleRate, k, 300 + i * 11), b = c.createBuffer(2, d[0].length, c.sampleRate); d.forEach((x, j) => b.copyToChannel(x, j)); const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(); s.connect(this.g[k] = gain()); });
    // 遠くの雨は粒が溶けた、低めのやわらかい響き
    const r = rng(9), n = Math.floor(8.3 * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let a = 0, e = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = .985 * a + w * .10; e += (w - e) * .16; d[i] = a * .55 + e * .30; } for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[n - 2000 + i] * (1 - k); } }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), h = c.createBiquadFilter(); s.buffer = b; s.loop = true; s.loopEnd = (n - 2000) / c.sampleRate; f.type = 'lowpass'; f.frequency.value = 1500; h.type = 'highpass'; h.frequency.value = 280; s.start(); s.connect(f).connect(h).connect(this.g.far = gain());
  }
  set(level, wet) {
    const now = this.c.currentTime, k = (level - .55) / .45, G = { far: .055 + .05 * k, grass: 1.5 + 1.3 * k, soil: .85 + .5 * k, plip: (.2 + 1.1 * wet) * (.7 + .4 * k), close: 1.0 + .5 * k };
    for (const n in G) this.g[n].gain.setTargetAtTime(G[n], now, .6);
    this.level = G;
  }
}
