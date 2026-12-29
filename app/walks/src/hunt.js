// 猛禽の狩り。操作のない1本: 旋回 → 発見 → 急降下 → 追跡 → 捕獲（ときどき逃げられる）。普通の画面専用。
import * as THREE from 'three';
import { P } from './place.js';
import { makeTerrain, makeSky, height, shared, sunDir, sample, rng, patch } from './world.js';
import { makeGrass, treeGeo, leafTexture } from './flora.js';
import { pawSample } from './audio.js';
import { Hare, Talons } from './hare.js';

document.title = P.name;
document.body.innerHTML = `<canvas id="c"></canvas><div id="vig"></div><div id="black"></div>
<div id="menu"><h1>${P.name}</h1>
  <p id="msg">山の上を舞う猛禽の目で見る、1分ほどの狩りです。操作はありません。</p>
  <p>画面が速く動きます。酔いやすい方は、離れて見てください。血は出ません。軽くタップするとやめます。</p>
  <fieldset><legend>音</legend>
    <label><input type="radio" name="sound" value="0" checked> なし</label>
    <label><input type="radio" name="sound" value="1"> あり</label>
  </fieldset>
  <div><button id="go">見る</button></div>
  <nav><a href="../">草の海へ戻る</a></nav>
</div>`;
const $ = s => document.querySelector(s), canvas = $('#c'), menu = $('#menu'), vig = $('#vig'), black = $('#black'), msg = $('#msg'), coarse = matchMedia('(pointer: coarse)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); let dpr = Math.min(devicePixelRatio, coarse ? 1.5 : 2);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = P.exposure;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .03, 7000); scene.add(camera);
const terrain = makeTerrain(), grass = makeGrass(); scene.add(makeSky(), terrain, ...grass); if (coarse) grass.forEach(g => { g.geometry.instanceCount = g.userData.full * .55 | 0; });
const sun = new THREE.DirectionalLight(...P.light); sun.position.copy(sunDir).multiplyScalar(100); scene.add(sun, new THREE.HemisphereLight(...P.hemi));
const hare = new Hare(), talons = new Talons(); scene.add(hare.g); camera.add(talons.g);

// ウサギの影。跳ぶほど薄く、日の反対へずれる
const hshade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float k; void main(){ float d=length(u); gl_FragColor=vec4(.035,.022,.012,k*(1.-smoothstep(.25,1.,d))); }' })); scene.add(hshade);

const MEADOW = V(40, 0, -190), CENTER = V(-190, 0, 50), RING = 75, OMEGA = 13 / RING, T_SPOT = 24, T_DIVE = 31.5;
// 上空から見た木。根もとに落ち影を添える
(function trees() {
  const wood = patch(new THREE.MeshLambertMaterial({ color: 0x3b2c20 }), { key: 'hwood' }), leaf = patch(new THREE.MeshLambertMaterial({ map: leafTexture(), alphaTest: .18, side: THREE.DoubleSide }), { key: 'hleaf', vPars: 'attribute float aShade; varying float vS;', vPos: 'vec3 transformed=position; vS=aShade;', fPars: 'varying float vS;', fColor: 'diffuseColor.rgb*=mix(vec3(.08,.10,.03),vec3(.27,.30,.10),clamp(vS,0.,1.));' });
  const r = rng(77), list = []; while (list.length < 620) { const a = r() * 6.283, d = 60 + Math.sqrt(r()) * 1100, x = MEADOW.x + Math.cos(a) * d, z = MEADOW.z + Math.sin(a) * d; if (d < 185 || Math.hypot(x, z) > 760 || Math.hypot(x + 230, z - 95) < 240 || sample(1, x / 420, z / 420) + r() * .7 < .30) continue; list.push([x, z, .7 + r() * .8, r() * 6.28]); }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), flat = new THREE.CircleGeometry(1, 20); flat.rotateX(-Math.PI / 2);
  const sh = new THREE.InstancedMesh(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60, vertexShader: 'varying vec2 u; void main(){ u=position.xz; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor=vec4(.03,.03,.02,.5*smoothstep(1.,.45,length(u))); }' }), list.length); sh.frustumCulled = false; scene.add(sh);
  for (const [k, seed] of [101, 207].entries()) { const L = list.filter((_, i) => i % 2 === k); treeGeo(seed, true).forEach((g, i) => { const m = new THREE.InstancedMesh(g, i ? leaf : wood, L.length); L.forEach(([x, z, s, a], j) => m.setMatrixAt(j, M.compose(V(x, height(x, z) - .1, z), q.setFromAxisAngle(V(0, 1, 0), a), V(s, s, s)))); m.frustumCulled = false; scene.add(m); }); }
  list.forEach(([x, z, s], j) => { const ox = x - sunDir.x / sunDir.y * 4 * s, oz = z - sunDir.z / sunDir.y * 4 * s, e = 2, n = V(height(ox - e, oz) - height(ox + e, oz), 2 * e, height(ox, oz - e) - height(ox, oz + e)).normalize(); sh.setMatrixAt(j, M.compose(V(ox, height(ox, oz) + .25, oz), q.setFromUnitVectors(V(0, 1, 0), n), V(3.5 * s, 1, 3.5 * s))); });
})();

// ---- 進行 ----
let S = null, plays = 0, playing = false;
function reset(seed = Math.random() * 1e9 | 0, escape) {
  const r = rng(seed); if (escape === undefined) escape = plays > 0 && r() < .25;   // 最初の1回は必ず捕まえる
  const a = r() * 6.283, d = r() * 22;
  S = { r, escape, t: 0, clock: 0, state: 'soar', st: 0, p: V(), v: V(), q: new THREE.Quaternion(), roll: 0, fov: 60, turn: 0, hd0: 0, h0: 0, vh: 13, speed: 13, foc: V(), flap: 0, out: 0, grip: 0, done: false, log: [],
    hare: { x: MEADOW.x + Math.cos(a) * d, z: MEADOW.z + Math.sin(a) * d, h: r() * 6.283, want: 0, v: 0, ph: 0, run: 0, hop: 0, next: 1 + r(), y: 0 } };
  S.hare.want = S.hare.h; soar(0); S.q.copy(look(S.p, gazeSoar(0), 0)); black.style.opacity = 0; talons.pose(0, 0);
}
const M4 = new THREE.Matrix4(), Zax = V(0, 0, 1), Qr = new THREE.Quaternion();
function look(from, to, roll) { return new THREE.Quaternion().setFromRotationMatrix(M4.lookAt(from, to, THREE.Object3D.DEFAULT_UP)).multiply(Qr.setFromAxisAngle(Zax, roll)); }
function soar(t) { const th = -2.377 + OMEGA * (t - T_DIVE), y = 206 + 5 * Math.sin(t * .21) + Math.sin(t * .83) * .5; S.p.set(CENTER.x + RING * Math.cos(th), y, CENTER.z + RING * Math.sin(th)); S.v.set(-Math.sin(th), 0, Math.cos(th)).multiplyScalar(13); }
function gazeSoar(t) { const f = Math.atan2(S.v.x, S.v.z), a = f + .55 * Math.sin(t * .27 + .4) + .25 * Math.sin(t * .11), e = -.34 + .13 * Math.sin(t * .19 + 1); return V(S.p.x + Math.sin(a) * Math.cos(e) * 100, S.p.y + Math.sin(e) * 100, S.p.z + Math.cos(a) * Math.cos(e) * 100); }
const go = s => { S.log.push([s, +S.t.toFixed(1)]); S.state = s; S.st = 0; };
const hdir = h => V(Math.cos(h), 0, -Math.sin(h)), harePos = (up = .2) => V(S.hare.x, S.hare.y + up, S.hare.z);

function stepHare(dt) {
  const H = S.hare, r = S.r; H.next -= dt;
  if (H.run < .5 && !H.flee) {   // 草を食み、ときどき1〜2歩はねる
    if (H.next < 0) { H.next = 1.1 + r() * 1.8; H.hop = .42; H.want = H.h + (r() - .5) * 1.6; }
    H.hop = Math.max(0, H.hop - dt); H.v = H.hop > 0 ? 1.5 : 0; H.h += wrap(H.want - H.h) * (1 - Math.exp(-dt * 6)); const k = H.hop > 0 ? .55 * Math.sin((1 - H.hop / .42) * Math.PI) : 0; H.ph = H.hop > 0 ? (1 - H.hop / .42 + .75) % 1 : .25; hare.pose(H.ph, k, S.clock);
  } else {
    H.run = Math.min(1, H.run + dt * 3.2); H.v += ((S.state === 'strike' ? 12 : 13.5) - H.v) * (1 - Math.exp(-dt * 2.6)); const gap = Math.hypot(H.x - S.p.x, H.z - S.p.z);
    if (H.next < 0 || (gap < 4.2 && H.next < .45 && S.state === 'chase' && S.st < 6.4)) {   // 追いつかれそうになると鋭く切り返す
      const away = Math.atan2(-(H.z - S.p.z), H.x - S.p.x), home = Math.atan2(-(MEADOW.z - H.z), MEADOW.x - H.x), far = ss(70, 130, Math.hypot(H.x - MEADOW.x, H.z - MEADOW.z)); H.side = -(H.side || (r() < .5 ? 1 : -1)); const a = (gap < 9 ? .95 : .5) * (.8 + r() * .5) * H.side; H.want = away + a + wrap(home - away - a) * far * .8; H.next = .75 + r() * .7; H.jink = 1;
    }
    if (S.state !== 'strike' || S.escape) H.h += clamp(wrap(H.want - H.h), -6.5 * dt, 6.5 * dt); H.ph = (H.ph + dt * (1.3 + H.v * .125)) % 1; hare.pose(H.ph, H.run, S.clock);
  }
  const d = hdir(H.h); H.x += d.x * H.v * dt; H.z += d.z * H.v * dt; H.y = height(H.x, H.z); hare.g.position.set(H.x, H.y, H.z); hare.g.scale.setScalar(1.15); hare.g.rotation.y = H.h; const e = .22, sl = Math.atan2(height(H.x + d.x * e, H.z + d.z * e) - height(H.x - d.x * e, H.z - d.z * e), 2 * e); hare.g.rotation.z = sl; hare.g.rotation.order = 'YXZ';
  const up = hare.b.position.y + .12, sx = H.x - sunDir.x / sunDir.y * up, sz = H.z - sunDir.z / sunDir.y * up; hshade.position.set(sx, height(sx, sz) + .012, sz); hshade.rotation.set(0, H.h, sl, 'YXZ'); hshade.scale.set(.74, 1, .36); hshade.material.uniforms.k.value = .72 - Math.min(.3, Math.max(0, hare.b.position.y) * 1.8); hshade.visible = hare.g.position.distanceTo(S.p) < 60; hare.detail(hare.g.position.distanceTo(S.p));
}
function step(real) {
  const slow = S.state === 'strike' ? mix(1, .38, ss(.05, .5, S.st)) : 1, dt = real * slow; S.clock += dt; S.t += real; S.st += dt; shared.uTime.value = S.clock + 40; stepHare(dt);
  const H = S.hare, hp = harePos(), hd = Math.hypot(H.x - S.p.x, H.z - S.p.z), px = S.p.clone(); let gaze = null, follow = 8, fov = 60, rollW = 0;
  if (S.state === 'soar') { soar(S.t); gaze = gazeSoar(S.t); follow = 1.6; rollW = -.20; if (S.t > T_SPOT) go('spot'); }
  else if (S.state === 'spot') {   // 頭だけが獲物に固定され、体は回り続ける
    soar(S.t); gaze = hp; follow = mix(1.2, 14, ss(0, 2.2, S.st)); { const z = ss(1.3, 3.9, S.st) * (1 - ss(6.2, 7.5, S.st)); fov = 60 * Math.pow(.95 / 60, z); } if (S.t > T_DIVE) { S.hd0 = hd; S.h0 = S.p.y - height(S.p.x, S.p.z) * 0 - H.y; go('dive'); }
  } else if (S.state === 'dive') {   // 翼をたたんで落ち、地面すれすれで起こす
    gaze = hp; follow = 14; fov = mix(60, 72, ss(0, 3, S.st)); S.vh += 7.5 * dt * ss(0, 1.5, S.st); S.vh = Math.min(S.vh, 14 + Math.max(0, hd - 12) * .40); steer(dt, H.x, H.z, 1.3);
    const u = clamp((hd - 26) / (S.hd0 - 26)), base = Math.max(H.y, height(S.p.x, S.p.z)), y = H.y + 3 + (S.h0 - 3) * Math.pow(u, 1.75); S.vy = mix(S.vy ?? 0, (y - S.p.y) * 3.2, 1 - Math.exp(-dt * mix(1.2, 7, ss(0, 2, S.st)))); S.p.y = Math.max(S.p.y + S.vy * dt, base + 1.5);
    if (hd < 92 && !H.flee) { H.flee = true; H.next = 0; } if (hd < 26) go('chase');
  } else if (S.state === 'chase') {   // 切り返すウサギを、羽ばたきながら追う
    const s = S.st, G = s < 3.2 ? mix(20, 3.2, ss(0, 3.2, s)) : s < 5.4 ? mix(3.2, 8.5, ss(3.3, 4.6, s)) : mix(8.5, 2.0, ss(5.4, 8.0, s)); S.vh += clamp((H.v + (hd - G) * 1.9) - S.vh, -26 * dt, 17 * dt); S.vh = clamp(S.vh, 7, 40); const lead = hdir(H.h).multiplyScalar(Math.min(2.5, hd * .15)); steer(dt, H.x + lead.x, H.z + lead.z, mix(1.7, 2.9, ss(5.5, 7.5, s)));
    S.flap += dt * 3.6; const y = Math.max(H.y, height(S.p.x + S.v.x * .25, S.p.z + S.v.z * .25)) + mix(3.0, 1.25, ss(5, 8, s)) + .05 * Math.sin(S.flap * 6.283); S.vy = mix(S.vy ?? 0, (y - S.p.y) * 5, 1 - Math.exp(-dt * 9)); S.p.y = Math.max(S.p.y + S.vy * dt, height(S.p.x, S.p.z) + .7);
    gaze = hp.add(hdir(H.h).multiplyScalar(1.5)); gaze.y += .25; follow = 11; fov = mix(58, 74, ss(6, 8, s)); if (s > 7.6 && hd < 3.4 || s > 14) { S.off = S.p.clone().sub(harePos(0)); if (!S.escape) H.want = H.h; H.next = 9; go('strike'); }
  } else if (S.state === 'strike') {   // 翼を広げて急減速し、両足を前へ
    const u = clamp(S.st / .72), e = u * u * (3 - 2 * u), d = hdir(H.h), end = d.clone().multiplyScalar(-.44).setY(.70); if (S.escape && u > .72 && !S.miss) { S.miss = true; H.want = H.h + (S.r() < .5 ? 1 : -1) * 1.7; H.next = .8; S.v.copy(d).multiplyScalar(12); S.free = S.p.clone(); }
    if (S.miss) { S.free.addScaledVector(S.v, dt); S.v.multiplyScalar(1 - dt * .8); S.free.y = Math.max(S.free.y, height(S.free.x, S.free.z) + .75); S.p.copy(S.free); } else { S.off.x = mix(S.off.x, end.x, 1 - Math.exp(-dt * mix(1, 16, e))); S.off.y = mix(S.off.y, end.y, 1 - Math.exp(-dt * mix(2, 16, e))); S.off.z = mix(S.off.z, end.z, 1 - Math.exp(-dt * mix(1, 16, e))); S.p.copy(harePos(0)).add(S.off); }
    S.out = ss(.05, .72, u); S.grip = ss(.70, .84, S.st); gaze = S.miss ? S.p.clone().addScaledVector(S.v, .12).add(V(0, -.35, 0)) : harePos(.17).add(d.clone().multiplyScalar(.30)); follow = 13; fov = 76;
    if (!S.miss && S.st > .80 && !S.hit) { S.hit = true; sound?.hit(); black.style.transition = 'opacity .10s'; black.style.opacity = 1; } if (S.hit && S.st > 1.6) end_(true); if (S.miss && S.st > 1.15) go('climb');
  } else if (S.state === 'climb') {   // 逃げられた。空へ戻る
    S.vh = Math.hypot(S.v.x, S.v.z); S.v.multiplyScalar(1 + dt * .12); S.vy = mix(S.vy || 0, 5.5, 1 - Math.exp(-dt * 1.1)); S.p.addScaledVector(V(S.v.x, 0, S.v.z), dt); S.p.y = Math.max(S.p.y + S.vy * dt, height(S.p.x, S.p.z) + .8); S.flap += dt * 2.8; S.p.y += Math.sin(S.flap * 6.283) * .003; S.out = 1 - ss(0, .9, S.st); S.grip = 1; const a = ss(1.2, 4, S.st), hh = harePos(); gaze = hh.lerp(S.p.clone().addScaledVector(V(S.v.x, 0, S.v.z).normalize(), 60).add(V(0, 10, 0)), a); follow = 3; fov = mix(76, 60, ss(0, 3, S.st));
    if (S.st > 5) { black.style.transition = 'opacity 1.6s'; black.style.opacity = 1; } if (S.st > 7) end_(false);
  }
  S.speed = S.p.distanceTo(px) / Math.max(dt, 1e-4); if (S.state !== 'spot' || S.st < 1.3) S.fov += (fov - S.fov) * (1 - Math.exp(-real * 5)); else S.fov = fov;
  if (S.state === 'dive' || S.state === 'chase') rollW = clamp(-S.turn * (S.state === 'dive' ? .35 : .20), -.5, .5); S.roll += (rollW * (S.state === 'spot' ? 0 : 1) - S.roll) * (1 - Math.exp(-dt * 3.5));
  S.q.slerp(look(S.p, gaze, 0), 1 - Math.exp(-dt * follow)); camera.position.copy(S.p); camera.quaternion.copy(S.q).multiply(Qr.setFromAxisAngle(Zax, S.roll));
  const shake = S.state === 'dive' ? ss(30, 60, S.speed) * .0035 : S.state === 'chase' ? .003 : 0; if (shake) camera.quaternion.multiply(Qr.setFromEuler(new THREE.Euler(shake * Math.sin(S.clock * 41), shake * Math.sin(S.clock * 33 + 1), 0)));
  let back = null; if (S.state === 'strike' && !S.miss) { scene.updateMatrixWorld(); back = [-1, 1].map(s => camera.worldToLocal(hare.b.localToWorld(V(-.03, .262, s * .062)))); }
  talons.pose(S.out, S.grip, back);
  // 草と地形の細かさは「見ている場所」に集める
  const near = S.state === 'climb' ? 0 : clamp((hd - 14) / 40); S.foc.set(mix(S.p.x, H.x, S.state === 'soar' ? 0 : near), 0, mix(S.p.z, H.z, S.state === 'soar' ? 0 : near)); if (S.state === 'spot' || S.state === 'soar' && S.t > T_SPOT - 1) S.foc.set(H.x, 0, H.z);
  shared.uHare.value.set(H.x, 0, H.z); const grow = shared.uGrow.value = Math.max(1 - ss(30, 85, S.p.y - height(S.p.x, S.p.z)), ss(12, 5, S.fov)); grass.forEach((g, i) => { g.visible = grow > .01 && (i > 0 || S.p.y - H.y < 40); });
  shared.uCam.value.copy(S.p); shared.uFoc.value.copy(S.foc); terrain.position.copy(S.foc); terrain.updateMatrixWorld(); const alt = S.p.y - height(S.p.x, S.p.z); camera.near = clamp(alt * .04, .03, 4); vig.style.opacity = S.state === 'spot' ? ss(1.4, 3.4, S.st) * (1 - ss(6.2, 7.4, S.st)) : S.state === 'dive' ? .35 * ss(1, 4, S.st) * ss(25, 80, hd) : 0;
  if (playing) sound?.update(hd);
}
function steer(dt, x, z, max) { const cur = Math.atan2(S.v.x, S.v.z), want = Math.atan2(x - S.p.x, z - S.p.z), t = clamp(wrap(want - cur) * 5, -max, max); S.turn += (t - S.turn) * (1 - Math.exp(-dt * 7)); const a = cur + S.turn * dt; S.v.set(Math.sin(a) * S.vh, 0, Math.cos(a) * S.vh); S.p.x += S.v.x * dt; S.p.z += S.v.z * dt; }

// ---- 音 ----
class HuntSound {
  constructor() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = c.createGain(); this.master.gain.value = 0; const l = c.createDynamicsCompressor(); l.threshold.value = -10; l.ratio.value = 8; this.master.connect(l).connect(c.destination);
    this.w = [-1, 1].map((side, i) => { const r = rng(91 + i), n = Math.floor((8.3 + i * 1.7) * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let k = 0; k < n; k++) d[k] = r() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(); const pan = c.createStereoPanner(); pan.pan.value = side * .8; pan.connect(this.master); const ch = (...F) => { let x = s; const fs = F.map(([t, f, q]) => { const y = c.createBiquadFilter(); y.type = t; y.frequency.value = f; y.Q.value = q || .5; x.connect(y); x = y; return y; }), g = c.createGain(); g.gain.value = 0; x.connect(g).connect(pan); return { f: fs[0].frequency, g: g.gain }; }; return { side, low: ch(['lowpass', 300], ['highpass', 60]), hiss: ch(['bandpass', 1400, .6], ['lowpass', 5000]), wing: ch(['lowpass', 500], ['highpass', 110]) }; });
    const mk = (a, k) => Array.from({ length: 5 }, (_, i) => { const d = pawSample(c.sampleRate, a + i * 13, k), b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); return b; }); this.feet = mk(900, 'dirt'); this.last = 0;
  }
  on() { this.ctx.resume(); const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1, t, .8); }
  off(tc = .3) { const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, tc); }
  shot(b, gain, rate, pan = 0, cut = 3000) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), f = c.createBiquadFilter(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; p.pan.value = clamp(pan, -1, 1); f.type = 'lowpass'; f.frequency.value = cut; s.connect(f).connect(g).connect(p).connect(this.master); s.start(); }
  update(hd) {
    const now = this.ctx.currentTime, k = clamp(S.speed / 60), focus = S.state === 'spot' ? ss(.6, 2.5, S.st) * (1 - ss(6.2, 7.3, S.st)) : 0, hush = 1 - .72 * focus, chase = S.state === 'chase' || S.state === 'climb', beat = chase ? Math.max(0, Math.sin(S.flap * 6.283)) ** 2 : 0, flare = S.state === 'strike' ? ss(0, .25, S.st) * (1 - ss(.45, .8, S.st)) : 0;
    for (const w of this.w) { const g = 1 + .45 * sample(0, S.clock * .11 + w.side * .2, .3); w.low.g.setTargetAtTime((.13 + .55 * k * k) * g * hush, now, .12); w.low.f.setTargetAtTime(230 + 800 * k, now, .15); w.hiss.g.setTargetAtTime((.004 + .17 * k * k) * g * hush, now, .1); w.hiss.f.setTargetAtTime(900 + 2300 * k, now, .15); w.wing.g.setTargetAtTime(.55 * beat + .9 * flare, now, .03); }
    const H = S.hare; if (H.run > .5 && hd < 34) { const k2 = Math.floor(H.ph * 2 + .3); if (k2 !== this.last) { this.last = k2; const rel = V(H.x - S.p.x, 0, H.z - S.p.z).applyQuaternion(camera.quaternion.clone().invert()).normalize(); this.shot(this.feet[Math.random() * 5 | 0], .42 * ss(34, 3, hd), 1.5 + Math.random() * .2, rel.x, 2600); } }
  }
  hit() { this.shot(this.feet[0], 1.5, .62, 0, 900); this.shot(this.feet[1], .9, .9, 0, 2400); const t = this.ctx.currentTime, g = this.master.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t + .16, .05); }
}
let sound = null, soundOn = false; $('[name=sound][value="0"]').checked = true;
document.querySelectorAll('[name=sound]').forEach(i => i.addEventListener('change', () => { soundOn = i.value === '1'; }));
document.addEventListener('visibilitychange', () => { if (sound) document.hidden ? sound.ctx.suspend() : playing && sound.ctx.resume(); });

function start(seed, escape) { reset(seed, escape); playing = true; menu.classList.add('off'); if (soundOn) try { sound ??= new HuntSound(); sound.on(); } catch { sound = null; } else if (sound) { sound.off(); sound = null; } navigator.wakeLock?.request('screen').catch(() => {}); }
function end_(caught) { if (S.done) return; S.done = true; S.result = caught; plays++; playing = false; sound?.off(); msg.textContent = caught ? '捕まえました。次は、逃げられるかもしれません。' : '逃げられました。猛禽の狩りは、失敗のほうが多いそうです。'; $('#go').textContent = 'もう一度見る'; menu.classList.remove('off'); }
$('#go').addEventListener('click', () => { black.style.transition = 'none'; start(); });
canvas.addEventListener('click', stop); black.addEventListener('click', stop);
function stop() { if (!playing) return; playing = false; sound?.off(); black.style.transition = 'none'; reset(); menu.classList.remove('off'); }

function resize() { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); } addEventListener('resize', resize); resize();
function draw() { camera.aspect = innerWidth / innerHeight; camera.fov = S.fov * (camera.aspect < 1 && S.fov > 20 ? 1.12 : 1); camera.updateProjectionMatrix(); shared.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (innerHeight * dpr); renderer.render(scene, camera); }
reset(7, false); let last = 0, slowN = 0, n = 0;
renderer.setAnimationLoop(now => { const raw = now - last; last = now; if (raw < 200) { slowN += raw; if (++n === 60) { if (slowN / 60 > 24 && dpr > .75) { dpr = Math.max(.75, dpr * .85); resize(); } slowN = n = 0; } } if (S.done) return; if (!playing && S.t > T_SPOT - 2) reset(); step(Math.min(raw / 1000, .05)); draw(); });
window.app = { get S() { return S; }, start, step, draw, renderer, camera, get sound() { return sound; } };
