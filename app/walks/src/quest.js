// 迷宮探索。石の迷路を1マスずつ歩き、敵に出会ったら文字で戦う。敵は廊下に立たせず、暗がりに浮かぶ1枚の絵として見せる。
import * as THREE from 'three';
import { makeMaze, open, inRoom, lift, N, CELL, DIR, KIND } from './mazepath.js';
import { Dungeon } from './stone.js';
import { start, summon, release, prefer, pictures, ready, ATTACK, SIZE } from './monsters.js';
import { newParty, meet, resolve, reward, rest, encounter, alive, KINDS, SPELL } from './battle.js';

const $ = s => document.querySelector(s), canvas = $('#c'), mon = $('#mon'), mapc = $('#map'), text = $('#text'), cmd = $('#cmd'), view = $('#view'), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), wait = ms => new Promise(r => setTimeout(r, ms * G.pace));
const query = new URLSearchParams(location.search), G = { party: newParty(), floor: 1, id: Math.max(1, Math.floor(+query.get('n')) || 1 + Math.floor(Math.random() * 9999)), x: 0, y: 0, d: 0, since: 0, steps: 0, busy: true, mode: 'walk', seen: new Set(), gate: [0, 0], boss: false, pace: 1, B: null, orders: [] };

// ---- 描画 ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, .04, 120), dungeon = new Dungeon(renderer, true); scene.background = new THREE.Color(0); scene.add(dungeon.group);
function resize() { const W = Math.max(16, view.clientWidth - 8), H = Math.max(16, view.clientHeight - 8); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W / H < .9 ? 78 : 64; camera.updateProjectionMatrix(); if (maze && !G.B) draw(performance.now()); }

let maze; const cam = { x: 0, z: 0, h: 0, bob: 0 }, yawOf = d => -d * Math.PI / 2;
function draw(now) {
  const t = now / 1000, fx = -Math.sin(cam.h), fz = -Math.cos(cam.h), rx = Math.cos(cam.h), rz = -Math.sin(cam.h), n = Math.sin(t * 9.1) * .4 + Math.sin(t * 14.7 + 1.3) * .3 + Math.sin(t * 3.1) * .5, u = dungeon.u, y0 = lift(cam.z);
  camera.position.set(cam.x - fx * .55, y0 + 1.5 + cam.bob, cam.z - fz * .55); camera.rotation.set(-.06, cam.h, 0, 'YXZ'); u.uTorch.value.set(cam.x + rx * .34 + fx * .1, y0 + 1.6 + n * .006, cam.z + rz * .34 + fz * .1); u.uFlame.value = 6.2 * (1 + n * .04); u.uTime.value = t; u.uEye.value.copy(camera.position);
  G.gate.forEach((a, k) => dungeon.swing(k, a * a * (3 - 2 * a))); const [p, q] = maze.doors; dungeon.shadow(Math.hypot(p.x * CELL - cam.x, p.y * CELL - cam.z) < Math.hypot(q.x * CELL - cam.x, q.y * CELL - cam.z) ? 0 : 1);
  camera.updateMatrixWorld(); dungeon.update(camera.position.x, camera.position.z, cam.h, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + .15);
  renderer.render(scene, camera);
}
let anim = null, lastDraw = 0;
renderer.setAnimationLoop(now => { if (!maze) return; if (G.mode === 'fight') return foe(now); if (!anim && now - lastDraw < 30) return; lastDraw = now; if (anim) anim(now); draw(now); });   // 立ちどまっている間は、松明のゆらぎだけをゆっくり描く
const tween = (ms, f) => new Promise(done => { ms *= G.pace; const t0 = performance.now(); anim = now => { const a = ms ? clamp((now - t0) / ms) : 1; f(a); if (a >= 1) { anim = null; done(); } }; if (document.hidden || !ms) { f(1); anim = null; done(); } });

// ---- 枠と文字 ----
const NORTH = ['北', '東', '南', '西'];
function top() { if (G.mode === 'fight') { $('#where').textContent = `1) ${G.B.name}`; $('#right').textContent = `(${alive(G.B.foes).length})`; } else { $('#where').textContent = `地下${G.floor}階`; $('#right').textContent = `${NORTH[G.d]}を 向いている`; } }
function table(on = -1, hurt = [], hp, mp) { $('#party tbody').innerHTML = G.party.map((u, i) => { const h = hp ? hp[i] : u.hp, m = mp ? mp[i] : u.mp, st = h <= 0 ? 'たおれた' : G.mode === 'fight' && G.orders[i] ? { fight: 'たたかう', guard: 'みをまもる', spell: SPELL[u.spell], run: 'にげる', stuck: 'うごけない' }[G.orders[i]] : h <= u.max * .35 ? 'きずが ふかい' : 'げんき'; return `<tr class="${i === on ? 'on ' : ''}${h <= 0 ? 'dead' : h <= u.max * .35 ? 'low' : ''}${hurt?.includes(i) ? ' hurt' : ''}"><td>${u.name}</td><td>${u.cls}</td><td class="r">${u.lv}</td><td class="r">${h}/${u.max}</td><td class="r">${u.maxMp ? m : '−'}</td><td>${st}</td></tr>`; }).join(''); }
const say = s => { text.textContent = s; };
let cur = 0;   // カーソルのある選択肢
const point = i => { cur = i; [...cmd.children].forEach((b, k) => b.classList.toggle('sel', k === i)); };
function buttons(list, cls = '') { cmd.className = cls; cmd.replaceChildren(...list.map(([label, f, key, off], i) => { const b = document.createElement('button'); b.textContent = label; b.tabIndex = -1; b.disabled = !!off; if (key) b.dataset.key = key; b.addEventListener('click', () => f && f()); if (cls !== 'walk') b.addEventListener('pointerenter', () => { if (!b.disabled) point(i); }); return b; })); point(cls === 'walk' ? -1 : list.findIndex(q => !q[3])); }
const ask = (list, cls = 'list') => new Promise(r => buttons(list.map(([l, v, k, off]) => [l, () => { buttons([]); r(v); }, k, off]), cls));
const next = (label = 'つぎへ') => ask([[label, 1, 'Enter']]);
function pad() { buttons([['左を向く', () => turn(-1), 'ArrowLeft'], ['すすむ', () => go(), 'ArrowUp'], ['右を向く', () => turn(1), 'ArrowRight'], ['うしろを向く', () => turn(2), 'ArrowDown'], ['地図', () => showMap(), 'Enter']], 'walk'); }
const KEYS = { w: 'ArrowUp', a: 'ArrowLeft', d: 'ArrowRight', s: 'ArrowDown', ' ': 'Enter' };
/** 2列に並んだ選択肢の中で、カーソルを動かす。選べないものは飛ばす */
function move(k) { const B = [...cmd.children], ok = i => B[i] && !B[i].disabled, side = cur ^ 1; if (k === 'ArrowLeft' || k === 'ArrowRight') { if ((k === 'ArrowRight') === !(cur & 1) && ok(side)) point(side); return; } const s = k === 'ArrowDown' ? 2 : -2; for (let i = cur + s; i >= 0 && i < B.length + 1; i += s) { if (ok(i)) return point(i); if (ok(i ^ 1)) return point(i ^ 1); } }
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.key] || e.key, B = [...cmd.children], arrow = k.startsWith('Arrow'); if (!arrow && k !== 'Enter' && !B.some(b => b.dataset.key === k)) return; e.preventDefault(); document.body.classList.add('keys');
  if (k === 'Enter' && e.repeat) return;   // 押しっぱなしで決まってしまわないように
  if (cmd.className !== 'walk') { if (arrow) return move(k); if (k === 'Enter') { const b = B[cur]; if (b && !b.disabled) b.click(); return; } }
  B.find(b => b.dataset.key === k && !b.disabled)?.click();
});
if (matchMedia('(hover:hover)').matches) document.body.classList.add('keys');   // タッチだけの機種では、キーの案内を出さない

// ---- 歩く ----
async function turn(q) { if (G.busy || G.mode !== 'walk') return; G.busy = true; const a = cam.h, b = a - q * Math.PI / 2; G.d = (G.d + q + 4) % 4; top(); await tween(q === 2 ? 340 : 220, t => { cam.h = a + (b - a) * t * (2 - t); }); cam.h = yawOf(G.d); G.busy = false; }
async function go() {
  if (G.busy || G.mode !== 'walk') return; const [dx, dy] = DIR[G.d], x = G.x + dx, y = G.y + dy; G.busy = true;
  if (y === N) { G.busy = false; if (G.floor > 1) return say('上への階段だ。\n今は 下を めざそう。'); return say('地上の 光が さしている。\nまだ 帰るわけには いかない。'); }
  if (!open(maze, x, y)) { say('どん。\n壁に ぶつかった。'); const ox = cam.x, oz = cam.z; await tween(160, t => { const k = Math.sin(t * Math.PI) * .16; cam.x = ox + dx * k; cam.z = oz + dy * k; }); G.busy = false; return; }
  const k = maze.doors.findIndex(q => q.x === x && q.y === y); if (k >= 0 && G.gate[k] < 1) { if (k === 0) { rest(G.party); table(); say('扉の前で 息をととのえた。\nみな 元気を とりもどした。'); await wait(1100); } say('重い扉を おしあけた。'); await tween(620, t => { G.gate[k] = t; }); }
  if (y < 0) return down();
  const ax = cam.x, az = cam.z; await tween(240, t => { cam.x = ax + dx * CELL * t; cam.z = az + dy * CELL * t; cam.bob = -Math.sin(t * Math.PI) * .05; }); cam.bob = 0; G.x = x; G.y = y; cam.x = x * CELL; cam.z = y * CELL; G.steps++; G.since++; mark(); note();
  if (inRoom(maze, x, y) && !G.boss) { say('大理石の 広間だ。\n扉の前で 鎧が 動いた！'); await wait(700); await fight('guard'); if (G.mode === 'walk') G.boss = true; }
  else if (!inRoom(maze, x, y) && y < N - 1 && y > 0 && encounter(G.since)) await fight(G.next);
  else if (y === N - 1 && G.party.some(u => u.hp < u.max || u.mp < u.maxMp)) { rest(G.party); table(); say('階段に 腰をおろして 休んだ。\nみな 元気を とりもどした。'); }
  G.busy = false;
}
const PLACE = { [KIND.brick]: '赤い レンガの 通路だ。', [KIND.wood]: '木で 組まれた 通路だ。', [KIND.rock]: 'あらい 岩壁が つづく。' }; let was = '';
function note() { const c = G.y * N + G.x, p = inRoom(maze, G.x, G.y) ? '' : maze.moss[c] > .35 ? '壁を 苔が おおっている。' : PLACE[maze.kind[c]] || ''; say(p && p !== was ? p : ''); was = p; }
const mark = () => G.seen.add(G.y * N + G.x);
async function down() { say('階段を 降りていく…'); const az = cam.z; view.style.transition = 'opacity .9s'; view.style.opacity = 0; await tween(1000, t => { cam.z = az - t * CELL * 1.6; }); G.floor++; G.id = G.id % 9999 + 1; rest(G.party); enter(); view.style.opacity = 1; say(`地下${G.floor}階に 着いた。\n階段の下で 休み、元気を とりもどした。`); G.busy = false; }
function enter() { maze = makeMaze(G.id); dungeon.setMaze(maze); dungeon.u.uDayOn.value = G.floor === 1 ? 1 : 0; Object.assign(G, { x: maze.start[0], y: N - 1, d: 0, seen: new Set(), gate: [0, 0], boss: false, since: 0, mode: 'walk' }); cam.x = G.x * CELL; cam.z = G.y * CELL; cam.h = 0; was = ''; mark(); top(); table(); pad(); }

// ---- 地図: 歩いたマスと、そこから見えた壁だけ ----
async function showMap() {
  if (G.busy || G.mode !== 'walk') return; G.busy = true; const g = mapc.getContext('2d'), S = 11, o = Math.round((240 - N * S) / 2); g.setTransform(3, 0, 0, 3, 0, 0); g.strokeStyle = '#1c0d05'; g.lineCap = 'round'; g.clearRect(0, 0, 240, 240);
  for (const c of G.seen) { const x = c % N, y = c / N | 0, X = o + x * S, Y = o + y * S; g.fillStyle = '#5a2f0e26'; g.fillRect(X, Y, S, S); DIR.forEach(([a, b]) => { if (open(maze, x + a, y + b)) return; const w = k => Math.sin(x * 12.9 + y * 78.2 + (a + b * 2) * 37 + k * 5.1) * .55; const [x0, y0, x1, y1] = b ? [X, b < 0 ? Y : Y + S, X + S, b < 0 ? Y : Y + S] : [a < 0 ? X : X + S, Y, a < 0 ? X : X + S, Y + S]; g.lineWidth = 1.5 + w(9) * .5; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + w(1), (y0 + y1) / 2 + w(2), x1, y1); g.stroke(); }); }
  g.fillStyle = '#8a1206'; g.save(); g.translate(o + G.x * S + S / 2, o + G.y * S + S / 2); g.rotate(G.d * Math.PI / 2); g.beginPath(); g.moveTo(0, -4); g.lineTo(3.2, 3.2); g.lineTo(0, 1.6); g.lineTo(-3.2, 3.2); g.fill(); g.restore();
  canvas.style.visibility = 'hidden'; mapc.style.visibility = 'visible'; say('歩いたところを 書きとめてある。'); await next('とじる'); mapc.style.visibility = 'hidden'; canvas.style.visibility = ''; say(''); pad(); G.busy = false;
}

// ---- 戦う ----
const mg = mon.getContext('2d');
/** 敵の絵を、闇から浮かばせる・光らせる・闇に沈める */
function light(v, ms = 0, blur = 0) { mon.style.transition = ms ? `filter ${ms * G.pace}ms ease-in-out` : 'none'; mon.style.filter = v === 1 && !blur ? 'none' : `brightness(${v}) blur(${blur}px)`; void mon.offsetWidth; }
// 待っている間の動き: [左右のゆれ, 息で伸びる高さ, 1往復の秒数]。絵を横の帯に分け、上ほど大きくずらす
const IDLE = { bones: [5, 3, 2.6], spider: [3, 7, 1.9], monk: [7, 6, 4.6], guard: [1.5, 2, 5.2] }, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let act = null, calm = 0, lastFoe = 0, hold = false;
// ---- 後ろに控える敵 ----
// 前の1体の後ろに、暗い影として立たせる。[中心の横位置, 上端, 大きさ, 濃さ] 近い順
const SLOT = { bones: [[.13, .13, .70, 1], [.90, .11, .66, .9], [.32, .04, .46, .62], [.71, .05, .44, .55]], spider: [[.15, .37, .58, 1], [.87, .40, .54, .95], [.09, .06, .38, .75], [.93, .10, .36, .7]], monk: [[.12, .13, .70, 1], [.89, .11, .66, .9], [.29, .04, .46, .62], [.72, .05, .44, .55]] };
let pack = [], coming = null, hush = 1, lastPack = 0; const shades = {};
// 影は別の板に集め、窓の左右の端を闇に溶かしてから重ねる
const LAYER = document.createElement('canvas'), lctx = LAYER.getContext('2d'); LAYER.width = LAYER.height = 512; const EDGE = lctx.createLinearGradient(0, 0, 512, 0); [[0, '#000'], [.15, '#fff'], [.85, '#fff'], [1, '#000']].forEach(v => EDGE.addColorStop(...v));
/** 影の絵。暗く沈め、足もとと左右を闇に溶かす */
function shade(kind, img) {
  if (shades[kind]) return shades[kind]; const n = 432, c = shades[kind] = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n; g.drawImage(img, 0, 0, n, n); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#5e585f'; g.fillRect(0, 0, n, n);
  for (const [x, y, stops] of [[0, n, [[.52, '#fff'], [.97, '#000']]], [n, 0, [[0, '#000'], [.14, '#fff'], [.86, '#fff'], [1, '#000']]]]) { const q = g.createLinearGradient(0, 0, x, y); stops.forEach(v => q.addColorStop(...v)); g.fillStyle = q; g.fillRect(0, 0, n, n); } return c;
}
/** 影を n 体にする。減るときは遠いものから消える */
function muster(n, fresh) { if (fresh) { pack = []; coming = null; } const P = pack.filter(g => !g.gone).sort((p, q) => p.s - q.s); while (P.length > Math.max(0, n)) P.pop().gone = true; if (fresh) for (let i = 0; i < n; i++) pack.push({ s: i, at: [...SLOT[G.B.kind][i]], a: 0, ph: 1.7 + i * 2.3 }); }
function crowd(now, img, fire = 0) {
  const kind = G.B.kind, dt = Math.min(.1, (now - lastPack) / 1000), e = 1 - Math.exp(-dt * 5); lastPack = now; pack = pack.filter(g => !g.gone || g.a > .02); if (!pack.length && !coming) return; hush += ((act && /[ab]/.test(act.move) ? .3 : 1) - hush) * e * 1.6; const S = shade(kind, img), L = LAYER, lg = lctx, Q = L.width; lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.fillStyle = '#000'; lg.fillRect(0, 0, Q, Q);
  for (const g of pack) { const T = g.gone ? g.at : SLOT[kind][g.s]; g.at = g.at.map((v, k) => v + (T[k] - v) * e); g.a += ((g.gone ? 0 : 1) - g.a) * e; const [x, y, z, l] = g.at, s = still ? 0 : now / 1000, dx = Math.sin(s * .7 + g.ph) * .008, dy = Math.sin(s * 1.5 + g.ph) * .004, box = [(x - z / 2 + dx) * Q, (y + dy) * Q, z * Q, z * Q]; lg.globalCompositeOperation = 'lighten'; lg.globalAlpha = g.a * l * hush; lg.drawImage(S, ...box); }
  lg.globalCompositeOperation = 'multiply'; lg.globalAlpha = 1; lg.fillStyle = EDGE; lg.fillRect(0, 0, Q, Q); mg.save(); mg.globalCompositeOperation = 'lighten'; mg.globalAlpha = 1; mg.drawImage(L, 0, 0, SIZE, SIZE); if (fire > 0) { mg.globalCompositeOperation = 'lighter'; mg.globalAlpha = fire * .55; mg.drawImage(L, 0, 0, SIZE, SIZE); } mg.restore();
}
/** 影の先頭が、闇から前へ出てくる途中を描く */
function step(now, img) {
  const u = Math.min(1, (now - coming.t0) / (720 * Math.max(G.pace, .4))), k = u * u * (3 - 2 * u), [x, y, z, l] = coming.at.map((v, i) => v + ([.5, 0, 1, 1][i] - v) * k), box = [(x - z / 2) * SIZE, (y - Math.sin(u * Math.PI * 2.5) * .010 * (1 - u)) * SIZE, z * SIZE, z * SIZE];
  mg.globalAlpha = 1; mg.fillStyle = '#000'; mg.fillRect(0, 0, SIZE, SIZE); if (u < .6) { mg.globalAlpha = 1 - u / .6; mg.drawImage(coming.rest, 0, 0, SIZE, SIZE); } mg.save(); mg.globalCompositeOperation = 'lighten'; mg.globalAlpha = l * (1 - k); mg.drawImage(shade(G.B.kind, img), ...box); mg.globalAlpha = k * k; mg.drawImage(img, ...box); mg.restore(); crowd(now, img);
  if (u === 1) { coming = null; calm = now; }
}
/** 敵の窓を1コマ描く。攻撃の途中ならその姿、そうでなければ息づかいと松明のゆらぎ */
function foe(now) {
  if (!G.B) return; const kind = G.B.kind, b = pictures(kind); if (!b.still) return; if (coming) return step(now, b.still);
  if (act) {
    const A = ATTACK[kind][act.move], F = b[act.move], t = act.from + (now - act.t0) / Math.max(G.pace, .4); if (t >= act.until && act.done) { act.done(); act.done = null; }
    if (act.keep || t < (act.stop || A.end)) { let i = A.at.length - 1; while (i > 0 && A.at[i] > t) i--; mg.globalAlpha = 1; mg.drawImage(F[i], 0, 0, SIZE, SIZE); if (A.blend && F[i + 1]) { mg.globalAlpha = Math.min(1, (t - A.at[i]) / (A.at[i + 1] - A.at[i])); mg.drawImage(F[i + 1], 0, 0, SIZE, SIZE); mg.globalAlpha = 1; } crowd(now, b.still, act.move === 'd' ? Math.sin(Math.PI * Math.min(1, Math.max(0, (t - A.hit) / (A.end - A.hit)))) : 0); effect(now); if (kind === 'spider' && act.move === 'b') web((t - A.hit + 70) / 1000); return; }
    act = null; calm = now;
  }
  if (now - lastFoe < 30 && !fx) return; lastFoe = now; const [sway, rise, sec] = IDLE[kind], k = still ? 0 : Math.min(1, (now - calm) / 900), t = (now - calm) / 1000 * Math.PI * 2 / sec, x = Math.sin(t * .5) * sway * k, y = (1 - Math.cos(t)) / 2 * rise * k, n = 48, h = SIZE / n, S = ATTACK[kind].b, base = hold && ready(kind, 'b') ? b.b[S.at.indexOf(S.stance)] : b.still, q = base.height / n;
  mg.globalAlpha = 1; mg.fillStyle = '#000'; mg.fillRect(0, 0, SIZE, SIZE); for (let i = n - 1; i >= 0; i--) { const u = 1 - (i + .5) / n, w = u * u * (3 - 2 * u); mg.drawImage(base, 0, i * q, base.width, q, x * w, i * h - y * w, SIZE, h + 1.5); }
  crowd(now, b.still); const s = now / 1000; mg.fillStyle = '#000'; mg.globalAlpha = still ? 0 : .06 + .035 * Math.sin(s * 9.1) + .025 * Math.sin(s * 14.7 + 1.3); mg.fillRect(0, 0, SIZE, SIZE); mg.globalAlpha = 1; effect(now);
}
/** 攻撃の動きを始め、当たる瞬間に返る。絵がまだ描けていなければ、前へ出るだけにする */
function strike(move) { const A = ATTACK[G.B.kind][move], from = hold ? A.stance : 0; hold = false; return play(move, { from, until: A.hit }); }
/** 番人が低くかまえ、次の攻撃までそのまま待つ */
async function brace() { const A = ATTACK[G.B.kind].b; await play('b', { from: 0, until: A.stance, stop: A.stance }); hold = true; }
function play(move, o) { if (!G.pace) return Promise.resolve(); if (!ready(G.B.kind, move)) { mon.animate([{ transform: 'none' }, { transform: 'scale(1.22)', offset: .55 }, { transform: 'none' }], { duration: 520 * G.pace, easing: 'ease-in' }); return wait(290); } return new Promise(done => { act?.done?.(); coming = null; act = { move, t0: performance.now(), done, ...o }; }); }
// ---- 味方の攻撃 ----
// [敵の絵のゆれ x, y, 傾き, ゆれる時間, 火花の数]。戦士は重く押しこみ、盗賊は軽く速く、僧侶は上から打ちすえる
const WAY = { slash: [-16, 6, -1.6, 300, 26], quick: [7, -2, .7, 170, 12], blunt: [2, 20, .4, 340, 16], staff: [8, 5, .8, 220, 7], fire: [0, 0, 0, 0, 0] }, SPOT = { bones: [.52, .50], spider: [.44, .38], monk: [.54, .56], guard: [.50, .42] };
let fx = null;
/** 味方の一撃を敵に見せる。当たった(受けとめられた)瞬間に返る */
async function strikeFoe(l) {
  const kind = G.B.kind, W = WAY[l.way]; if (l.way === 'fire') { if (!ready(kind, 'd')) { light(2.2); await wait(80); light(1, 400); return wait(200); } await play('d', { from: 0, until: ATTACK[kind].d.hit }); shake(5); return; }
  const guard = !l.fatal && !hold && ready(kind, 'c'), lead = guard ? ATTACK[kind].c.hit : 150, p = Math.max(G.pace, .4); fx = { way: l.way, t0: performance.now() + (lead - 70) * p, p, at: SPOT[kind].map(v => v * SIZE), crit: l.crit, guard: guard || hold, bits: Array.from({ length: W[4] * (guard || hold ? 1 : .35) | 0 }, () => { const a = -Math.PI / 2 + (Math.random() - .5) * 3.6, v = 260 + Math.random() * 620; return [Math.cos(a) * v, Math.sin(a) * v, .22 + Math.random() * .3, 1.5 + Math.random() * 2.5]; }) };
  await (guard ? play('c', { from: 0, until: lead }) : wait(lead)); if (l.crit) { light(2.4); requestAnimationFrame(() => light(1, 320)); }
  const k = (l.miss ? .55 : 1) * (l.crit ? 1.8 : 1); if (!still) mon.animate([{ transform: 'none' }, { transform: `translate(${W[0] * k}px,${W[1] * k}px) rotate(${W[2] * k}deg)`, offset: .22 }, { transform: 'none' }], { duration: W[3] * p, easing: 'ease-out' });
}
/** 倒れる。まだ残っていれば、後ろの影の1体が前へ出てくる */
async function topple(left) {
  const kind = G.B.kind, b = pictures(kind); if (!G.pace) return; const fall = ready(kind, 'e'); muster(left); if (fall) { hold = false; await play('e', { from: 0, until: ATTACK[kind].e.hit, keep: true }); }
  if (left) { act = fx = null; const g = pack.filter(g => !g.gone).sort((p, q) => p.s - q.s)[0]; pack = pack.filter(q => q !== g); pack.forEach(q => { if (q.s === g.s + 2) q.s = g.s; }); coming = { at: g.at, t0: performance.now(), rest: fall ? b.e.at(-1) : b.still }; await wait(620); } else if (fall) { light(0, 260); await wait(280); } else { light(0, 600, 8); await wait(560); }
}
/** 太刀筋・衝撃・火花を、敵の絵の手前に描く */
function effect(now) {
  if (!fx) return; const s = (now - fx.t0) / fx.p / 1000, [x, y] = fx.at; if (s < 0) return; if (s > .62) { fx = null; return; }
  mg.save(); mg.globalCompositeOperation = 'lighter'; mg.translate(x, y);
  const blade = (ang, len, wide, bow, t, life) => { if (t < 0 || t > life) return; const head = Math.min(1, t / .075), tail = Math.max(0, (t - .035) / (life - .035)), fade = 1 - Math.pow(t / life, 2); mg.save(); mg.rotate(ang); const at = u => [(u - .5) * len, -Math.sin(u * Math.PI) * bow], n = 26; for (const [m, col, al] of [[2.6, '#4d6ea8', .22], [1, '#cfe0ff', .75], [.38, '#ffffff', 1]]) { mg.globalAlpha = al * fade; mg.fillStyle = col; mg.beginPath(); for (let i = 0; i <= n; i++) { const u = tail + (head - tail) * i / n, w = Math.sin(Math.PI * i / n) * wide * m * (.35 + .65 * u), [a, b] = at(u); mg.lineTo(a, b - w); } for (let i = n; i >= 0; i--) { const u = tail + (head - tail) * i / n, w = Math.sin(Math.PI * i / n) * wide * m * (.35 + .65 * u) * .35, [a, b] = at(u); mg.lineTo(a, b + w); } mg.fill(); } mg.restore(); };
  const ring = (R, col, t, life) => { if (t < 0 || t > life) return; const k = t / life, q = R * (.25 + .75 * (1 - Math.pow(1 - k, 3))), g = mg.createRadialGradient(0, 0, q * .35, 0, 0, q); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.72, col); g.addColorStop(1, 'rgba(0,0,0,0)'); mg.globalAlpha = Math.pow(1 - k, 1.6) * .55; mg.fillStyle = g; mg.fillRect(-q, -q, q * 2, q * 2); }, glow = (R, col, a) => { const g = mg.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); mg.globalAlpha = a; mg.fillStyle = g; mg.fillRect(-R, -R, R * 2, R * 2); };
  if (fx.way === 'slash') blade(2.45, SIZE * (fx.crit ? 1.15 : .98), 15, 95, s, .30);
  if (fx.way === 'quick') { blade(.42, SIZE * .62, 6.5, 34, s, .17); blade(Math.PI - .55, SIZE * .62, 6.5, 30, s - .095, .17); if (fx.crit) blade(1.45, SIZE * .95, 9, 20, s - .17, .24); }
  const c = s - .07; if (fx.way === 'blunt') { ring(SIZE * .36, '#c79a62', c, .40); } if (fx.way === 'staff') ring(SIZE * .17, '#a98c62', c, .26);
  if (c > 0) { const f = Math.max(0, 1 - c / .15); if (f) glow(SIZE * (fx.way === 'blunt' ? .24 : fx.way === 'slash' ? .17 : .10), fx.guard ? '#ffe2a8' : '#fff0dc', f * (fx.guard ? .95 : .6)); mg.lineCap = 'round'; for (const [vx, vy, life, w] of fx.bits) { if (c > life) continue; const k = 1 - c / life, X = vx * c, Y = vy * c + 900 * c * c, dt = .022; mg.globalAlpha = k; mg.strokeStyle = k > .6 ? '#fff3cf' : '#ff9c3a'; mg.lineWidth = w * (.5 + k * .5); mg.beginPath(); mg.moveTo(X, Y); mg.lineTo(X - vx * dt, Y - (vy + 1800 * c) * dt); mg.stroke(); } }
  mg.restore(); mg.globalAlpha = 1;
}
// くもの糸: 口もとから広がる巣。形は毎回つくり直す
let net = null;
function weave() {
  const R = Math.random, n = 15, O = [SIZE * .36, SIZE * .43], ray = Array.from({ length: n }, (_, i) => (i + (R() - .5) * .55) / n * Math.PI * 2), far = ray.map(() => 1.15 + R() * .5), at = (i, d) => [Math.cos(ray[i % n]) * d * SIZE * far[i % n], Math.sin(ray[i % n]) * d * SIZE * far[i % n]], L = [];
  ray.forEach((_, i) => { const a = at(i, .015), b = at(i, 1), k = (R() - .5) * 60; L.push([a, [(a[0] + b[0]) / 2 + k, (a[1] + b[1]) / 2 - k], b, 2.2 + R() * 1.6]); });
  for (let d = .06, g = .045; d < .95; d += g, g *= 1.17) for (let i = 0; i < n; i++) { if (R() < .13) continue; const a = at(i, d * (1 + (R() - .5) * .07)), b = at(i + 1, d * (1 + (R() - .5) * .07)); L.push([a, [(a[0] + b[0]) * .5 * .86, (a[1] + b[1]) * .5 * .86], b, .9 + R() * 1.1]); }
  for (let i = 0; i < 9; i++) { const a = at(i * 2, .2 + R() * .3), b = at(i * 2 + 3 + (R() * 3 | 0), .3 + R() * .5); L.push([a, [(a[0] + b[0]) / 2 + (R() - .5) * 120, (a[1] + b[1]) / 2 + 40 + R() * 90], b, .7 + R() * .8]); }
  return { O, L };
}
function web(s) {
  if (s <= 0) { net = null; return; } net ||= weave(); const g = 1 - Math.pow(1 - Math.min(1, s / .16), 3), fade = Math.min(1, Math.max(0, (1.02 - s) / .35)), sag = Math.max(0, s - .16) * 26; if (!fade) return;
  mg.save(); mg.translate(...net.O); mg.scale(g, g); mg.lineCap = 'round'; for (const [glow, a] of [[1, .10], [0, .82]]) for (const [p, c, q, w] of net.L) { mg.globalAlpha = a * fade * Math.min(1, .45 + w * .22); mg.strokeStyle = glow ? '#cfd6e0' : '#efe9dc'; mg.lineWidth = (glow ? w * 4.5 : w) / Math.max(.35, g); mg.beginPath(); mg.moveTo(p[0], p[1] + sag * Math.hypot(...p) / SIZE); mg.quadraticCurveTo(c[0], c[1] + sag * 1.6 * Math.hypot(...c) / SIZE + 4, q[0], q[1] + sag * Math.hypot(...q) / SIZE); mg.stroke(); } mg.restore(); mg.globalAlpha = 1;
}
function shake(px) { if (still || !G.pace) return; view.animate([0, 1, -.8, .5, -.3, 0].map((v, i) => ({ transform: `translate(${v * px * (i & 1 ? 1 : .6)}px,${Math.abs(v) * px * .8}px)` })), { duration: 260 }); }
const choose = () => { G.next = KINDS[Math.floor(Math.random() * KINDS.length)]; prefer(G.next); };
async function fight(kind) {
  const B = G.B = meet(kind, G.floor), P = G.party; G.mode = 'fight'; G.orders = []; P.forEach(u => { u.skip = 0; }); buttons([]); $('#where').textContent = `1) ${B.seen}`; $('#right').textContent = `(${B.foes.length})`; say('なにかが いる！'); light(0, 0, 6); act = fx = null; hold = false; hush = 1; muster(SLOT[kind] ? B.foes.length - 1 : 0, true); calm = performance.now(); mg.clearRect(0, 0, SIZE, SIZE); mon.style.visibility = 'visible'; await Promise.all([summon(kind), wait(450)]); light(1, 900); await wait(1000); top(); say(`${B.name}が ${B.foes.length > 1 ? B.foes.length + '体 ' : ''}あらわれた。`); await wait(700);
  for (let end = null; !end;) {
    const can = u => u.hp > 0 && !u.skip; G.orders = P.map(u => u.hp > 0 && u.skip ? 'stuck' : null); if (!P.some(can)) { table(); say('だれも 動けない！'); await wait(700); }
    for (let i = 0; i < P.length; i++) {
      const u = P[i]; if (!can(u)) continue; table(i); say(`${B.charged ? `${B.name}は 力を ためている。\n` : ''}${u.name}は どうする？`); const first = P.findIndex(can) === i;
      const c = await ask([['たたかう', 'fight', '1'], ['みをまもる', 'guard', '2'], ...(u.spell ? [[`${SPELL[u.spell]}（${u.mp}）`, 'spell', '3', !u.mp]] : []), first ? ['にげる', 'run', '4'] : ['もどる', 'back', '4']]);
      if (c === 'back') { let j = i - 1; while (!can(P[j])) j--; G.orders[j] = null; i = j - 1; continue; } G.orders[i] = c; if (c === 'run') break;
    }
    const R = resolve(P, B, G.orders); buttons([['はやく', () => { G.pace = .25; }, 'Enter']], 'list'); table(-1, [], R.log[0]?.hp, R.log[0]?.mp);
    for (const l of R.log) { if (l.atk && G.pace) { say(l.t.split('\n')[0]); await strike(l.atk); if (l.hurt) shake(ATTACK[B.kind][l.atk].shake); } else if (l.way && G.pace) { say(l.t.split('\n')[0]); await strikeFoe(l); } else if (l.tele) { say(l.t.split('\n')[0]); await brace(); } say(l.t); $('#right').textContent = `(${l.left})`; table(-1, l.hurt, l.hp, l.mp); if (l.kill) await topple(l.left); if (!G.pace) muster(l.left - 1); await wait(l.fatal ? 480 : l.t.length > 42 ? 1300 : 850); if (l.hurt !== undefined) table(-1, [], l.hp, l.mp); }
    G.pace = window.app?.fast ? 0 : 1; end = R.end; if (end === 'win') { const e = B.exp * B.foes.length, up = reward(P, e); G.orders = []; table(); say([`${e}の 経験を えた。`, ...up].join('\n')); await next(); } else if (end) { G.orders = []; table(); await next(); if (end === 'lose') { say('一行は 力つきた…\n\n松明の火が 消えた。'); await next('はじめから'); G.party = newParty(); G.floor = 1; G.id = G.id % 9999 + 1; } }
    if (end) { mon.style.visibility = 'hidden'; G.mode = 'walk'; G.B = null; release(); choose(); G.since = 0; if (end === 'lose') { enter(); say('ふたたび 迷宮の 入口に 立った。'); } else { top(); pad(); say(B.boss && end === 'win' ? '鎧は 動かなくなった。\n奥の扉の先に 階段が ある。' : ''); } }
  }
}
addEventListener('resize', resize); new ResizeObserver(resize).observe(view); resize(); enter(); say('古い迷宮の 入口だ。\n奥の広間の 先に、下への階段が あるという。'); G.busy = false;
choose(); start(renderer, () => !!anim).catch(e => console.error(e));   // 歩いている間に、敵の絵を少しずつ描いておく
window.app = { G, go, turn, fight, draw, cam, resize, enter, fast: false, get maze() { return maze; } };
