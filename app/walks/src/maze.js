// 石の迷路。左手を壁に触れたまま、スタートからゴールまで自動で歩く。操作は見回すことだけ。
import * as THREE from 'three';
import { makeMaze } from './mazepath.js';
import { Dungeon } from './stone.js';
import { StepSound } from './mazesound.js';

document.body.innerHTML = `<canvas id="c"></canvas><div id="white"></div>
<div id="menu">
  <h1>石の迷路</h1>
  <p id="text"></p>
  <fieldset><legend>音</legend>
    <label><input type="radio" name="sound" value="0" checked> なし</label>
    <label><input type="radio" name="sound" value="1"> あり</label>
  </fieldset>
  <div><button id="go">歩く</button></div>
  <nav><a href="../">草の海へ戻る</a></nav>
</div>`;
const INTRO = '左手を壁に触れたまま、スタートからゴールまで、ひとりでに歩いていきます。<br>操作はいりません。まわりを見るときは、スマホなら本体を動かし、パソコンなら画面をなぞります。軽くタップすると止まります。';
const $ = s => document.querySelector(s), canvas = $('#c'), menu = $('#menu'), text = $('#text'), white = $('#white'), go = $('#go');
const coarse = matchMedia('(pointer: coarse)').matches, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), EYE = 1.58, STRIDE = .66;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio, coarse ? 1.25 : 1.5);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, .04, 120); scene.background = new THREE.Color(0);
const dungeon = new Dungeon(renderer, coarse); scene.add(dungeon.group);

const S = { mode: 'title', t: 0, i: 0, v: 0, walked: 0, clock: 0, phase: 0, yaw: 0, pitch: 0, steps: 0, white: 0, heading: 0, sway: 0 };
let maze, id = Math.max(1, Math.floor(+new URLSearchParams(location.search).get('n')) || 1 + Math.floor(Math.random() * 9999));
function enter(n) { id = n; maze = makeMaze(n); dungeon.setMaze(maze); Object.assign(S, { i: 0, v: 0, walked: 0, clock: 0, phase: 0, steps: 0, white: 0, yaw: 0, pitch: 0 }); }
enter(id); text.innerHTML = INTRO;

let orient = null, yaw0 = null, sound = null, soundOn = false, drag = null;
const E = new THREE.Euler(), Q = new THREE.Quaternion(), Zax = new THREE.Vector3(0, 0, 1), FIX = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), UP = THREE.Object3D.DEFAULT_UP, V = new THREE.Vector3();
addEventListener('deviceorientation', e => { if (e.alpha !== null) orient = e; });
function headFromPhone() {
  const r = THREE.MathUtils.degToRad; E.set(r(orient.beta), r(orient.alpha), -r(orient.gamma), 'YXZ');
  camera.quaternion.setFromEuler(E).multiply(FIX).multiply(Q.setFromAxisAngle(Zax, -r(screen.orientation?.angle || 0)));
  V.set(0, 0, -1).applyQuaternion(camera.quaternion); if (yaw0 === null) yaw0 = Math.atan2(-V.x, -V.z);
  camera.quaternion.premultiply(Q.setFromAxisAngle(UP, S.heading - yaw0));
}
document.querySelectorAll('[name=sound]').forEach(i => i.addEventListener('change', () => { soundOn = i.value === '1'; })); $('[name=sound][value="0"]').checked = true;
function rest() { S.mode = 'title'; sound?.off(); text.innerHTML = '止まっています。続きから歩けます。'; go.textContent = '続きを歩く'; menu.classList.remove('off', 'goal'); document.exitFullscreen?.().catch(() => {}); }
function arrive() {
  S.mode = 'goal'; sound?.off(); const s = Math.round(S.clock); text.innerHTML = `ゴールに着きました。${Math.floor(s / 60)}分${String(s % 60).padStart(2, '0')}秒、${S.steps}歩でした。<br>次は、別の迷路になります。`;
  go.textContent = '別の迷路を歩く'; menu.classList.add('goal'); menu.classList.remove('off');
}
go.addEventListener('click', async () => {
  if (soundOn) { try { sound ??= new StepSound(); sound.on(); } catch { sound = null; } }
  if (coarse && window.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission().catch(() => {});
  if (S.mode === 'goal') enter(id % 9999 + 1);
  yaw0 = null; S.yaw = S.pitch = 0; navigator.wakeLock?.request('screen').catch(() => {}); S.mode = 'walk'; menu.classList.add('off');
});
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, m: 0 }; });
addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); S.yaw = clamp(S.yaw + dx * .004, -2.6, 2.6); S.pitch = clamp(S.pitch + dy * .003, -1, 1); });
addEventListener('pointerup', () => { if (drag && drag.m < 6 && S.mode === 'walk') rest(); drag = null; }); addEventListener('pointercancel', () => { drag = null; });
addEventListener('keydown', e => { if (e.key === 'Escape' && S.mode === 'walk') rest(); });
document.addEventListener('visibilitychange', () => { if (sound) document.hidden ? sound.ctx.suspend() : S.mode === 'walk' && sound.ctx.resume(); });
function resize() { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); } addEventListener('resize', resize); resize();

function step(dt) {
  S.t += dt; const p = maze.path, walk = S.mode === 'walk', at = clamp(S.i, 0, p.n - 1.001), k = at | 0, f = at - k, mix = a => a[k] + (a[k + 1] - a[k]) * f;
  const left = (p.n - 1 - S.i) * p.ds; S.v += ((walk ? mix(p.v) : 0) - S.v) * (1 - Math.exp(-dt * 3));
  if (walk) { S.clock += dt; const d = S.v * dt; S.i += d / p.ds; S.walked += d; const a = S.phase; S.phase += d / STRIDE * (1 + .35 * (1 - S.v / 1.05)); if (Math.floor(S.phase) > Math.floor(a)) { S.steps++; if (soundOn) sound?.step(S.steps % 2 ? -1 : 1, clamp(S.v, .4, 1.1)); } }
  S.white += ((walk || S.mode === 'goal' ? clamp(1 - left / 1.7, 0, 1) : 0) - S.white) * (1 - Math.exp(-dt * 4)); white.style.opacity = S.white.toFixed(3); if (walk && left < .04) arrive();
  // 歩きの揺れ: 一歩ごとに少し沈み、体重の乗った足のほうへわずかに寄る
  S.heading = mix(p.yaw); const g = clamp(S.v / 1.05, 0, 1), w = S.phase * Math.PI, rx = Math.cos(S.heading), rz = -Math.sin(S.heading), sway = Math.sin(w) * .014 * g;
  camera.position.set(mix(p.X) + rx * sway, EYE - .014 * g * Math.abs(Math.cos(w)) + Math.sin(S.t * 1.3) * .002, mix(p.Y) + rz * sway);
  if (!drag) { const e = Math.exp(-dt * .9); if (walk) { S.yaw *= e; S.pitch *= e; } }     // 見回したあとは、ゆっくり前へ戻る
  if (orient && coarse && walk) headFromPhone(); else camera.quaternion.setFromEuler(E.set(S.pitch - .045 + Math.sin(w * 2) * .0018 * g, S.heading + S.yaw, Math.sin(w) * .0022 * g, 'YXZ'));
  // 松明は右手。体の向きについてくるので、顔だけ動かしても灯りは動かない
  const fx = -Math.sin(S.heading), fz = -Math.cos(S.heading), u = dungeon.u, n = Math.sin(S.t * 9.1) * .4 + Math.sin(S.t * 14.7 + 1.3) * .3 + Math.sin(S.t * 23.3 + .4) * .2 + Math.sin(S.t * 3.1) * .5;
  u.uTorch.value.set(camera.position.x + rx * .34 + fx * .42 + n * .006, 1.62 + Math.cos(w) * .012 * g + n * .008, camera.position.z + rz * .34 + fz * .42);
  u.uFlame.value = 4.9 * (1 + n * .035); u.uTime.value = S.t; u.uEye.value.copy(camera.position);
}
function draw() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 76 : 64; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  V.set(0, 0, -1).applyQuaternion(camera.quaternion); const up = Math.abs(V.y) > .75, half = up ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) / Math.max(.3, Math.hypot(V.x, V.z)) + .12);
  dungeon.update(camera.position.x, camera.position.z, Math.atan2(-V.x, -V.z), half); renderer.render(scene, camera);
}
let last = 0, slow = 0, n = 0;
renderer.setAnimationLoop(now => {
  const raw = now - last; last = now; if (raw < 200) { slow += raw; if (++n === 60) { if (slow / 60 > 24 && dpr > .6) { dpr = Math.max(.6, dpr * .85); resize(); } slow = n = 0; } }
  step(Math.min(raw / 1000, .05)); draw();
});
window.app = { S, step, draw, renderer, camera, dungeon, enter, get maze() { return maze; }, get sound() { return sound; }, get dpr() { return dpr; } };
