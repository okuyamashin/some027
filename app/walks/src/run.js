// 草原を走る。リラックス用の散歩とは別の、操作できる1人称の試作。
// 猫科の走り: 背骨と肩が衝撃を吸収し、頭はほとんど上下しない。地面の細かい凹凸は拾わず、丘のうねりだけに乗る。
import * as THREE from 'three';
import { P } from './place.js';
import { makeTerrain, makeSky, height, pathX, shared, sunDir, sample, rng } from './world.js';
import { makeGrass, makeMotes } from './flora.js';
import { Sound } from './audio.js';

document.title = P.name;
document.body.innerHTML = `<canvas id="c"></canvas><div id="kmh" hidden></div>
<div id="menu">
  <h1>${P.name}</h1>
  <p>ライオンの目の高さで、草原を駆けます。リラックス用ではありません。<br>前を向いていると速くなり、上や下を向くと遅くなります。時速10kmまでは歩き、そこから走ります。<br>向きは、スマホなら本体を動かし、パソコンなら画面をなぞるか矢印キーで変えます。左右を向くと曲がります。軽くタップすると戻ります。<br>ハコスコでは道なりに進みます。酔いやすいので、気分が悪くなったらすぐやめてください。</p>
  <fieldset><legend>音</legend>
    <label><input type="radio" name="sound" value="0" checked> なし</label>
    <label><input type="radio" name="sound" value="1"> あり</label>
  </fieldset>
  <div><button data-mode="normal">画面で走る</button><button data-mode="stereo">ハコスコで走る</button></div>
  <nav><a href="../">草の海へ戻る</a></nav>
</div>`;

const EYE = .88, $ = s => document.querySelector(s), canvas = $('#c'), menu = $('#menu'), kmh = $('#kmh');
const coarse = matchMedia('(pointer: coarse)').matches, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio, coarse ? 1.5 : 2);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = P.exposure;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .03, 2500), stereo = new THREE.StereoCamera(), rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const terrain = makeTerrain(), grass = makeGrass(); scene.add(makeSky(), terrain, ...grass, makeMotes());
const sun = new THREE.DirectionalLight(...P.light); sun.position.copy(sunDir).multiplyScalar(100); scene.add(sun, new THREE.HemisphereLight(...P.hemi));
if (coarse) grass.forEach(g => { g.geometry.instanceCount = g.userData.full * .55 | 0; });

// heading: 進む向き(0 = -z、左が正)。steered: 一度でも曲がったら道なりをやめる
const S = { mode: 'title', t: 0, x: pathX(P.z0), z: P.z0, y: null, v: 1.2, gait: 0, tilt: 0, heading: 0, turn: 0, phase: 0, yaw: 0, pitch: 0, slope: 0, key: 0, steered: false };
const keys = {}, Zax = new THREE.Vector3(0, 0, 1), FIX = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), E = new THREE.Euler(), Q = new THREE.Quaternion();
let orient = null, yaw0 = null, pitch0 = 0, settle = 0;
// 速さ: 向いている上下の角度で決まる。前(±FRONT)なら加速、少し外れたら保ち、KEEP を超えると離れるほど強く減速
const SLOW = 1.2, TOP = 50 / 3.6, RUN = 10 / 3.6, FRONT = 12 * Math.PI / 180, KEEP = 20 * Math.PI / 180;
export const push = a => { a = Math.abs(a); return a <= FRONT ? 3 : a <= KEEP ? 0 : -Math.min(7, 1.5 + (a - KEEP) * 16); };
function headFromPhone() {
  const r = THREE.MathUtils.degToRad; E.set(r(orient.beta), r(orient.alpha), -r(orient.gamma), 'YXZ');
  camera.quaternion.setFromEuler(E).multiply(FIX).multiply(Q.setFromAxisAngle(Zax, -r(screen.orientation?.angle || 0)));
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), now = Math.atan2(-d.x, -d.z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  if (yaw0 === null) { yaw0 = now; settle = S.t + (S.mode === 'stereo' ? 10 : 1); } else if (S.t < settle && Math.hypot(d.x, d.z) > .3) yaw0 += wrap(now - yaw0) * .05;
  // 手に持つときは少し下向きが自然なので、始めたときの傾きを「前」とみなす。ハコスコは水平が前
  const p = Math.asin(clamp(d.y, -1, 1)); if (S.mode === 'stereo') pitch0 = 0; else if (S.t < settle) pitch0 = clamp(p, -.8, .5); S.tilt = p - pitch0;
  camera.quaternion.premultiply(Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw0)); return S.t < settle ? 0 : wrap(now - yaw0);
}
addEventListener('deviceorientation', e => { if (e.alpha !== null) orient = e; });

// 1完歩(後ろ足2つ→前足2つ→宙に浮く)の周期。速いほど歩幅が伸び、回転はあまり上がらない
export const strideHz = (v, g) => (1 - g) * (.55 + .26 * v) + g * (1.55 + .075 * v);
const FEET = [[.02, -1, false], [.12, 1, false], [.46, -1, true], [.57, 1, true]], WALK = [[.09, -1, false], [.31, -1, true], [.59, 1, false], [.81, 1, true]];

let sound = null, soundOn = false, rush = null;
function startSound() {
  if (!soundOn) return;
  try {
    if (!sound) {
      sound = new Sound(); const c = sound.ctx;
      rush = [-1, 1].map((side, i) => {   // 耳もとの風切り音と、体が草を分ける音
        const r = rng(71 + i), n = Math.floor((7.3 + i) * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let k = 0; k < n; k++) d[k] = r() * 2 - 1;
        const s = c.createBufferSource(), pan = c.createStereoPanner(); s.buffer = b; s.loop = true; s.start(); pan.pan.value = side * .8; pan.connect(sound.master);
        const ch = (type, f, q, type2, f2) => { const a = c.createBiquadFilter(), e = c.createBiquadFilter(), g = c.createGain(); a.type = type; a.frequency.value = f; a.Q.value = q; e.type = type2; e.frequency.value = f2; g.gain.value = 0; s.connect(a).connect(e).connect(g).connect(pan); return { a, g }; };
        return { side, ear: ch('lowpass', 420, .4, 'highpass', 90), swish: ch('bandpass', 2600, .5, 'lowpass', 5200) };
      });
    }
    sound.on();
  } catch { sound = null; }
}
function hear(p0, p1) {
  if (!sound || !soundOn || S.mode === 'title') return;
  const now = sound.ctx.currentTime, k = clamp(S.v / 20, 0, 1), rx = Math.cos(S.heading), rz = -Math.sin(S.heading);
  sound.breeze(S.x, S.z, rx, rz, S.t);
  for (const [p, side, front] of S.v < RUN ? WALK : FEET) if (Math.floor(p1 - p) > Math.floor(p0 - p)) { sound.paw(side, front); if (S.v > 6) sound.paw(side, front); }   // 走ると強く踏む
  for (const w of rush) {
    const g = sample(2, (S.x + rx * w.side) / 3.1, (S.z + rz * w.side) / 3.1), dens = clamp(.6 + sample(1, S.x / 41, S.z / 41), 0, 1);
    w.ear.g.gain.setTargetAtTime(.34 * k * k * (1 + .25 * g), now, .12); w.ear.a.frequency.setTargetAtTime(260 + 620 * k, now, .2);
    w.swish.g.gain.setTargetAtTime(.075 * Math.pow(k, 1.3) * dens * clamp(.7 + 1.3 * g, .1, 2), now, .035);
  }
}
document.addEventListener('visibilitychange', () => { if (sound) document.hidden ? sound.ctx.suspend() : S.mode !== 'title' && sound.ctx.resume(); });

const pick = (n, f) => document.querySelectorAll(`[name=${n}]`).forEach(i => i.addEventListener('change', () => f(+i.value)));
$('[name=sound][value="0"]').checked = true;
pick('sound', v => { soundOn = v === 1; });
const stop = () => { S.mode = 'title'; S.v = 1.2; sound?.off(); menu.classList.remove('off'); kmh.hidden = true; document.exitFullscreen?.().catch(() => {}); };
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, m: 0 }; });
addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); S.yaw = clamp(S.yaw - dx * .004, -1.3, 1.3); S.pitch = clamp(S.pitch - dy * .003, -.6, .7); });
addEventListener('pointerup', () => { if (drag && drag.m < 6 && S.mode !== 'title') stop(); drag = null; });
addEventListener('keydown', e => { if (e.key.startsWith('Arrow') && S.mode !== 'title') { keys[e.key] = true; e.preventDefault(); } if (e.key === 'Escape' && S.mode !== 'title') stop(); });
addEventListener('keyup', e => { delete keys[e.key]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', async () => {
  startSound(); if (coarse && window.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission().catch(() => {});
  yaw0 = null; if (b.dataset.mode === 'stereo') S.steered = false;
  if (b.dataset.mode === 'stereo' && coarse) { await document.documentElement.requestFullscreen?.().catch(() => {}); await screen.orientation?.lock?.('landscape').catch(() => {}); }
  navigator.wakeLock?.request('screen').catch(() => {}); S.yaw = S.pitch = S.key = 0; S.v = SLOW; S.mode = b.dataset.mode; menu.classList.add('off'); kmh.hidden = S.mode === 'stereo';
}));
function resize() { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); } addEventListener('resize', resize); resize();

function step(dt) {
  S.t += dt; shared.uTime.value = S.t; const run = S.mode !== 'title'; let gaze = 0;
  if (orient && coarse && run) gaze = headFromPhone(); else { const u = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0); S.key += (u * .62 - S.key) * (1 - Math.exp(-dt * 6)); S.tilt = S.pitch + S.key; settle = 0; }
  S.v = run ? clamp(S.v + (S.t < settle ? 0 : push(S.tilt)) * dt, SLOW, TOP) : SLOW;   // 装着して向きが決まるまでは歩いて待つ
  S.gait += ((S.v >= RUN ? 1 : 0) - S.gait) * (1 - Math.exp(-dt * 5)); const k = S.gait * (.4 + .6 * clamp((S.v - RUN) / (TOP - RUN), 0, 1));
  // 曲がる: キー・なぞり・スマホの向き。速いほど大回りになる
  let turn = 0; const lim = 1.5 / (1 + S.v * .035);
  if (run && S.mode === 'normal') {
    if (keys.ArrowLeft || keys.ArrowRight) { turn = ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * lim; S.steered = true; }
    else if (Math.abs(S.yaw) > .004) { turn = clamp(S.yaw * 2.2, -lim, lim); S.steered = true; }
    else if (Math.abs(gaze) > .14) { turn = clamp((gaze - Math.sign(gaze) * .14) * 1.4, -lim, lim); S.steered = true; }
  }
  if (!S.steered) { const a = 10 + S.v * 1.2, h = Math.atan2(-(pathX(S.z - a) - S.x), a), d = Math.atan2(Math.sin(h - S.heading), Math.cos(h - S.heading)); turn = clamp(d * 1.6, -.5, .5); }
  S.turn += (turn - S.turn) * (1 - Math.exp(-dt * 6)); S.heading += S.turn * dt; if (S.steered && !keys.ArrowLeft && !keys.ArrowRight) { const y = S.yaw; S.yaw -= S.turn * dt; if (y * S.yaw <= 0) S.yaw = 0; }
  const fx = -Math.sin(S.heading), fz = -Math.cos(S.heading), p0 = S.phase; S.phase += strideHz(S.v, S.gait) * dt; const w = S.phase * Math.PI * 2;
  const d = S.v * (1 + .05 * k * Math.sin(w - .8)) * dt; S.x += fx * d; S.z += fz * d;
  // 目の高さ: 前後数mの地面をならし、さらに肩で吸収する
  let g = 0, W = 0, up = 0; const far = 1 + S.v * .32; for (let i = -4; i <= 6; i++) { const q = i / 6 * far, m = 1.1 - Math.abs(i) / 7; const hq = height(S.x + fx * q, S.z + fz * q); g += hq * m; W += m; if (i === -4) up -= hq; if (i === 6) up += hq; } g /= W;
  S.slope += (Math.atan2(up, far * 10 / 6) - S.slope) * (1 - Math.exp(-dt * 2.2));   // 視線は坂に沿う
  S.y = S.y === null ? g : S.y + (g - S.y) * (1 - Math.exp(-dt * 7)); const floor = height(S.x, S.z) + .55 - EYE; if (S.y < floor) S.y = floor;
  rig.position.set(S.x, S.y + EYE - .10 * k, S.z); rig.rotation.y = S.heading;
  camera.position.set(Math.sin(w * .5) * .010 * k + Math.sin(w - .6) * .03 * (1 - k), (Math.sin(w) * .020 + Math.sin(w * 2 + .6) * .004) * k + Math.sin(w * 2) * .012 * (1 - k), Math.sin(w - 1) * .035 * k);
  if (!(orient && coarse && run)) camera.quaternion.setFromEuler(E.set(S.tilt + S.slope * .75 - .015 * k + Math.sin(w - .5) * .0045 * k, S.yaw * .55, S.mode === 'normal' ? S.turn * .075 * k : 0, 'YXZ'));
  scene.updateMatrixWorld(); camera.getWorldPosition(shared.uCam.value); terrain.position.set(shared.uCam.value.x, 0, shared.uCam.value.z); terrain.updateMatrixWorld();
  if (!kmh.hidden) { const n = (S.v < RUN ? '歩き ' : '走り ') + Math.floor(S.v * 3.6 + .01) + ' km/h'; if (kmh.textContent !== n) kmh.textContent = n; }
  hear(p0, S.phase);
}
function draw() {
  const w = innerWidth, h = innerHeight, k = clamp((S.v - 3) / 17, 0, 1); camera.fov = S.mode === 'stereo' ? 84 : (w < h ? 74 : 62) + 13 * k; camera.aspect = w / h; camera.updateProjectionMatrix();
  if (S.mode !== 'stereo') { renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); return renderer.render(scene, camera); }
  stereo.aspect = .5; stereo.eyeSep = .064; camera.focus = 1000; stereo.update(camera); renderer.setScissorTest(true);
  [stereo.cameraL, stereo.cameraR].forEach((c, i) => { renderer.setViewport(i * w / 2, 0, w / 2, h); renderer.setScissor(i * w / 2, 0, w / 2, h); renderer.render(scene, c); });
}
let last = 0, slow = 0, n = 0;
renderer.setAnimationLoop(now => {
  const raw = now - last; last = now; if (raw < 200) { slow += raw; if (++n === 60) { if (slow / 60 > 24 && dpr > .75) { dpr = Math.max(.75, dpr * .85); resize(); } slow = n = 0; } }
  step(Math.min(raw / 1000, .05)); draw();
});
window.app = { S, keys, step, draw, renderer, camera, get sound() { return sound; } };
