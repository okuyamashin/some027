import * as THREE from 'three';
import { P } from './place.js';
import './menu.js';
import { makeTerrain, makeSky, makeWater, height, pathX, shared, sunDir } from './world.js';
import { makeGrass, makeMotes, Flora } from './flora.js';
import { Sound } from './audio.js';
import { makeSea, edgeAt } from './sea.js';
import { Jungle } from './jungle.js';
import { makeRain, rainAt, puddle } from './rain.js';

const EYE = 0.60, SPEED = 1.05, STRIDE = 1.25;           // 目の高さ(m)、歩く速さ(m/s)、1歩幅の周期(秒)
const canvas = document.getElementById('c'), menu = document.getElementById('menu');
const coarse = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio, coarse ? 1.5 : 2);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = P.exposure; renderer.xr.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.03, 2500), stereo = new THREE.StereoCamera();
const rig = new THREE.Group(), swing = new THREE.Group(); rig.add(swing); swing.add(camera); scene.add(rig);
const terrain = makeTerrain(), grass = makeGrass(), water = P.water ? makeWater() : null, flora = P.jungle ? new Jungle(scene) : P.trees || P.rocks ? new Flora(scene) : null;
if (water) scene.add(water);
if (P.sea) scene.add(makeSea());
scene.add(makeSky(), terrain, ...grass, ...(P.rain ? makeRain() : [makeMotes()]));
const sun = new THREE.DirectionalLight(...P.light); sun.position.copy(sunDir).multiplyScalar(100); scene.add(sun, new THREE.HemisphereLight(...P.hemi));
if (flora) {   // 木漏れ日
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; sun.castShadow = true;
  const c = sun.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 160; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .05; sun.shadow.bias = -.0006; scene.add(sun.target);
}
if (coarse) grass.forEach(g => { g.geometry.instanceCount = g.userData.full * 0.55 | 0; });

let mode = 'title', z = P.z0, t = 0, sway = 1, yaw = 0, pitch = 0, orient = null, yaw0 = null, settle = 0;
const Z = new THREE.Vector3(0, 0, 1), FIX = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), E = new THREE.Euler(), Q = new THREE.Quaternion();
function headFromPhone() {   // スマホの傾きをそのまま頭の向きにする（首のかしげも含む）
  const r = THREE.MathUtils.degToRad;
  E.set(r(orient.beta), r(orient.alpha), -r(orient.gamma), 'YXZ');
  camera.quaternion.setFromEuler(E).multiply(FIX).multiply(Q.setFromAxisAngle(Z, -r(screen.orientation?.angle || 0)));
  // 始めてから数秒は、向いているほうをゆっくり正面に合わせ直す（ハコスコに入れて構える時間）
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), now = Math.atan2(-d.x, -d.z);
  if (yaw0 === null) { yaw0 = now; settle = t + (mode === 'stereo' ? 10 : 1); }
  else if (t < settle && Math.hypot(d.x, d.z) > .3) yaw0 += Math.atan2(Math.sin(now - yaw0), Math.cos(now - yaw0)) * .05;
  camera.quaternion.premultiply(Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw0));
}
addEventListener('deviceorientation', e => { if (e.alpha !== null) orient = e; });
// 1周期に4回の足音（左後→左前→右後→右前）。前足が着いた直後に体が最も沈む
const FEET = [[.09, -1, false], [.31, -1, true], [.59, 1, false], [.81, 1, true]];
let sound = null, soundOn = false, right = new THREE.Vector3();
document.querySelector('[name=sound][value="0"]').checked = true;   // 再読み込みしても必ず「なし」から
function startSound() { if (!soundOn) return; try { sound ??= new Sound(); sound.on(); } catch { sound = null; } }
function hear(t0, t1) {
  if (!sound || !soundOn || mode === 'title') return;
  right.set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(Q));
  const c = shared.uCam.value, face = Math.cos(rig.rotation.y) * right.x - Math.sin(rig.rotation.y) * right.z;
  sound.breeze(c.x, c.z, right.x, right.z, t1);
  for (const [p, side, front] of FEET) if (Math.floor(t1 / STRIDE - p) > Math.floor(t0 / STRIDE - p)) sound.paw(side * face, front, P.sea ? edgeAt(c.z, t1) < .15 : P.rain && puddle(c.x, c.z) > .5);
  if (P.rain) sound.rain.set(rainAt(t1), Math.max(puddle(c.x, c.z), puddle(pathX(c.z - 1.2), c.z - 1.2)));
  if (P.sea) sound.surf(c.z, t1, -right.x);
}
document.addEventListener('visibilitychange', () => { if (sound) document.hidden ? sound.ctx.suspend() : mode !== 'title' && sound.ctx.resume(); });
document.querySelectorAll('[name=sound]').forEach(i => i.addEventListener('change', () => { soundOn = i.value === '1'; if (soundOn) try { sound ??= new Sound(); sound.ctx.resume(); } catch { sound = null; } }));
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, m: 0 }; });
addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); yaw += dx * .004; pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * .004)); });
addEventListener('pointerup', () => { if (drag && drag.m < 6 && mode !== 'title') { mode = 'title'; sound?.off(); menu.classList.remove('off'); document.exitFullscreen?.().catch(() => {}); } drag = null; });
document.querySelectorAll('[name=sway]').forEach(i => i.addEventListener('change', () => { sway = +i.value; }));
navigator.xr?.isSessionSupported('immersive-vr').then(ok => { document.querySelector('[data-mode=xr]').hidden = !ok; }).catch(() => {});
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', async () => {
  startSound();   // 「あり」を選んだときだけ鳴る
  if (coarse && DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission().catch(() => {});
  yaw0 = null;
  if (b.dataset.mode === 'xr') { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local'] }); renderer.xr.setReferenceSpaceType('local'); await renderer.xr.setSession(s); s.addEventListener('end', () => { mode = 'title'; sound?.off(); menu.classList.remove('off'); }); }
  if (b.dataset.mode === 'stereo' && coarse) { await document.documentElement.requestFullscreen?.().catch(() => {}); await screen.orientation?.lock?.('landscape').catch(() => {}); }
  navigator.wakeLock?.request('screen').catch(() => {});
  mode = b.dataset.mode; menu.classList.add('off');
}));

function resize() { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); }
addEventListener('resize', resize); resize();

function step(dt) {
  t += dt; z -= SPEED * dt; shared.uTime.value = t; if (P.rain) shared.uRain.value = rainAt(t);
  const x = pathX(z), p = t / STRIDE * Math.PI * 2;
  let g = 0; for (let i = -3; i <= 3; i++) g += height(pathX(z + i * .3), z + i * .3) / 7;
  rig.position.set(x, g + EYE, z);
  rig.rotation.y = Math.atan2(pathX(z + 3) - pathX(z - 3), 6);
  // 足が着くたびに沈み、少し遅れて左右に振れる。地平線は傾けない
  swing.position.set(Math.sin(p - .6) * .045 * sway, (Math.sin(p * 2) * .016 + Math.sin(p * 4 + .8) * .003) * sway, Math.sin(p * 2 - .9) * .014 * sway);
  if (!renderer.xr.isPresenting) { if (orient && coarse && mode !== 'title') headFromPhone(); else camera.quaternion.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')); }
  scene.updateMatrixWorld(); camera.getWorldPosition(shared.uCam.value);
  terrain.position.set(shared.uCam.value.x, 0, shared.uCam.value.z); terrain.updateMatrixWorld();
  const c = shared.uCam.value;
  if (water) water.position.set(c.x, 0, c.z);
  if (flora) { flora.update(c); const s = 34 / 1024, a = Math.round(c.x / s) * s, b = Math.round((c.z - 12) / s) * s; sun.target.position.set(a, c.y, b); sun.position.copy(sunDir).multiplyScalar(80).add(sun.target.position); }
  hear(t - dt, t);
}
function draw() {
  const w = innerWidth, h = innerHeight;
  if (renderer.xr.isPresenting) return renderer.render(scene, camera);
  camera.fov = mode === 'stereo' ? 84 : w < h ? 74 : 62; camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.shadowMap.autoUpdate = true;
  if (mode !== 'stereo') { renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); return renderer.render(scene, camera); }
  stereo.aspect = .5; stereo.eyeSep = .064; camera.focus = 1000; stereo.update(camera); renderer.setScissorTest(true);
  [stereo.cameraL, stereo.cameraR].forEach((c, i) => { renderer.setViewport(i * w / 2, 0, w / 2, h); renderer.setScissor(i * w / 2, 0, w / 2, h); renderer.render(scene, c); renderer.shadowMap.autoUpdate = false; });   // 影は両目で1回だけ作る
}
let last = 0, slow = 0, n = 0;
renderer.setAnimationLoop(now => {
  const raw = now - last; last = now;
  if (raw < 200) { slow += raw; if (++n === 60) { if (slow / 60 > 24 && dpr > .75 && !renderer.xr.isPresenting) { dpr = Math.max(.75, dpr * .85); resize(); } slow = n = 0; } }   // 重い端末では解像度を下げる
  step(Math.min(raw / 1000, .05)); draw();
});
window.app = { get sound() { return sound; }, step, draw, renderer, grass, get dpr() { return dpr; }, look(y, p) { yaw = y; pitch = p; }, go(v) { z = v; } };
