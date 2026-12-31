// 迷路の形と、左手を壁に触れたまま歩く道筋。画面に依存しない計算だけを置く。
export const N = 21, CELL = 2.4, HAND = .65;                 // N×Nマス。壁も通路も1マス。HAND: 体の中心から左の壁まで(m)
export const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];       // 北 東 南 西
export const UP = 3, DOWN = 7, RISE = .6;                    // 入口の階段と出口の階段の長さ(マス)、階段の傾き(8段で1マス、1段18cm)
/** 通れるマスか。迷路の外は、入口の階段(南)と出口の階段(北)だけが続いている */
export const open = (m, x, y) => y >= N ? x === m.start?.[0] && y < N + UP : y < 0 ? x === m.exit?.[0] && y >= -DOWN : x >= 0 && x < N && m.grid[y * N + x] === 0;
/** 床の高さ(m)。入口へは降りてきて、出口からはさらに降りていく */
export const lift = z => Math.max(0, z - (N - .5) * CELL) * RISE + Math.min(0, z + CELL / 2) * RISE;
export const inRoom = (m, x, y) => x >= m.room.x && x < m.room.x + m.room.w && y >= m.room.y && y < m.room.y + m.room.h;

function random(seed) { let a = seed * 2654435761 >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** どの2点も一本の道だけで結ばれた迷路。壁がすべてひと続きなので、左手を離さなければ必ずゴールに着く */
function dig(r, room) {
  const grid = new Uint8Array(N * N).fill(1); for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) grid[(room.y + y) * N + room.x + x] = 0;
  const live = [[1 + 2 * (r() * (N >> 1) | 0), N - 2]]; grid[live[0][1] * N + live[0][0]] = 0;
  while (live.length) {
    const k = r() < .75 ? live.length - 1 : r() * live.length | 0, [x, y] = live[k];
    const to = DIR.filter(([a, b]) => { const u = x + 2 * a, v = y + 2 * b; return u > 0 && v > 0 && u < N - 1 && v < N - 1 && grid[v * N + u]; });
    if (!to.length) { live.splice(k, 1); continue; }
    const [a, b] = to[r() * to.length | 0]; grid[(y + b) * N + x + a] = 0; grid[(y + 2 * b) * N + x + 2 * a] = 0; live.push([x + 2 * a, y + 2 * b]);
  }
  for (let y = 1; y < N; y += 2) for (let x = 1; x < N; x += 2) if (grid[y * N + x]) return null;   // 部屋が迷路を分断した
  return grid;
}

/** 左手の法則。左が空いていれば左へ、だめなら前へ、だめなら右を向く。corners は体が通る折れ線の角 */
function follow(m) {
  const L = CELL / 2 - HAND; let x = m.start[0], y = N + 1, d = 0, cells = 0, dead = 0, right = 0;
  const at = (f, l) => { const [a, b] = DIR[d], [p, q] = DIR[(d + 3) % 4]; return [x * CELL + a * f + p * l, y * CELL + b * f + q * l]; };
  const pts = [[...at(-.3, L), 0]];
  for (let i = 0; i < N * N * 8; i++) {
    if (y === -4) { pts.push([...at(0, L), 0]); return { pts, cells, dead }; }
    const l = (d + 3) % 4;
    if (i && open(m, x + DIR[l][0], y + DIR[l][1])) { pts.push([...at(-L, L), HAND]); d = l; right = 0; }
    else if (!open(m, x + DIR[d][0], y + DIR[d][1])) { pts.push([...at(L, L), L]); d = (d + 1) % 4; if (++right === 2) dead++; continue; }
    x += DIR[d][0]; y += DIR[d][1]; cells++; right = 0;
  }
  return null;
}

/** 角を丸めて等間隔の点にし、顔の向きと歩く速さを添える */
const DS = .03, PACE = 1.05, SPIN = .95;                       // 歩幅の細かさ(m)、ふつうの歩き(m/s)、向きを変える速さの上限(rad/s)
function smooth(pts) {
  const line = [], put = (x, y) => line.push([x, y]); put(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y, r] = pts[i], unit = q => { const a = q[0] - x, b = q[1] - y, l = Math.hypot(a, b); return [a / l, b / l]; }, u = unit(pts[i - 1]), v = unit(pts[i + 1]);
    for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI / 2, p = r * (1 - Math.sin(a)), q = r * (1 - Math.cos(a)); put(x + u[0] * p + v[0] * q, y + u[1] * p + v[1] * q); }
  }
  put(pts.at(-1)[0], pts.at(-1)[1]);
  const X = [], Y = []; let rest = 0;
  for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay, l = Math.hypot(dx, dy); let s = rest; for (; s < l; s += DS) { X.push(ax + dx * s / l); Y.push(ay + dy * s / l); } rest = s - l; }
  const n = X.length, blur = (a, w) => { const S = new Float64Array(n + 1); for (let i = 0; i < n; i++) S[i + 1] = S[i] + a[i]; return Float64Array.from(a, (_, i) => { const p = Math.max(0, i - w), q = Math.min(n, i + w + 1); return (S[q] - S[p]) / (q - p); }); };
  let yaw = new Float64Array(n), prev = 0; const look = Math.round(.75 / DS);
  for (let i = 0; i < n; i++) { const j = Math.min(n - 1, i + look), k = j === i ? i - 1 : i, a = j === i ? prev : Math.atan2(-(X[j] - X[k]), -(Y[j] - Y[k])); yaw[i] = i ? prev + Math.atan2(Math.sin(a - prev), Math.cos(a - prev)) : a; prev = yaw[i]; }
  yaw = blur(blur(yaw, 9), 9);
  let v = Float64Array.from(yaw, (_, i) => Math.min(PACE, SPIN / (Math.abs(yaw[Math.min(n - 1, i + 1)] - yaw[Math.max(0, i - 1)]) / (2 * DS) + 1e-6))); v = blur(blur(v, 10), 10);
  let time = 0; for (const q of v) time += DS / q;
  return { X, Y, yaw, v, n, ds: DS, length: n * DS, time };
}

/** 迷わないための目印。苔・レンガ・木組み・岩壁を、通る場所の中から互いにいちばん離れたところへ1か所ずつ置く */
export const KIND = { stone: 0, brick: 1, wood: 2, rock: 3, marble: 4 };
function dress(m) {
  const r = random(m.id * 31 + 5), { X, Y, n } = m.path, kind = new Uint8Array(N * N), moss = new Float32Array(N * N), far = new Map(), cells = new Set();
  const keep = new Set(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inRoom(m, x, y) || m.doors.some(d => d.x === x && d.y === y)) keep.add(y * N + x);   // 部屋と扉には目印を置かない
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inRoom(m, x, y)) kind[y * N + x] = KIND.marble;
  const walk = (at, reach, f) => { const seen = new Map([[at, 0]]), q = [at]; for (const c of q) { const k = seen.get(c); f(c, k); if (k < reach) for (const [a, b] of DIR) { const x = c % N + a, y = (c / N | 0) + b, e = y * N + x; if (y >= 0 && y < N && open(m, x, y) && !keep.has(e) && !seen.has(e)) { seen.set(e, k + 1); q.push(e); } } } };
  for (let i = 0; i < n; i += 20) { const y = Math.round(Y[i] / CELL), e = y * N + Math.round(X[i] / CELL); if (y > 0 && y < N - 1 && !keep.has(e)) cells.add(e); }
  const near = at => walk(at, 1e9, (c, k) => far.set(c, Math.min(far.get(c) ?? 1e9, k))); near(m.start[1] * N + m.start[0]); m.marks = [];
  for (const name of ['moss', 'brick', 'wood', 'rock'].map(k => [r(), k]).sort((a, b) => a[0] - b[0]).map(a => a[1])) {
    const at = [...cells].reduce((a, c) => far.get(c) > far.get(a) ? c : a), R = 8 + (r() * 2 | 0); near(at); m.marks.push([name, at]);
    if (name === 'moss') walk(at, R + 1, (c, k) => { moss[c] = Math.min(1, 1.6 * (1 - k / (R + 1))); }); else walk(at, R, c => { if (!kind[c]) kind[c] = KIND[name]; });
  }
  const cover = Float32Array.from(moss, (v, i) => { if (!m.grid[i]) return v; const x = i % N, y = i / N | 0; return Math.max(0, ...DIR.filter(([a, b]) => open(m, x + a, y + b)).map(([a, b]) => moss[(y + b) * N + x + a])); });
  return { kind, moss: cover };
}

/** 階段と扉の手前では、ゆっくり歩く。扉は手前2.4mから開きはじめ、0.8mまで来たときには開ききる */
export const DOOR = [2.4, .8];
function pace(m) {
  const { X, Y, v, n, ds } = m.path, slow = Float64Array.from(v, (q, i) => Math.abs(lift(Y[i])) > .01 ? Math.min(q, .64) : q);
  for (const d of m.doors) { d.at = 0; while (Math.round(X[d.at] / CELL) !== d.x || Math.round(Y[d.at] / CELL) !== d.y) d.at++; for (let i = d.at - DOOR[0] / ds | 0; i < d.at - DOOR[1] / ds; i++) if (i >= 0) slow[i] = Math.min(slow[i], .46); }
  let t = 0; for (let i = 0; i < n; i++) { let a = 0, k = 0; for (let j = Math.max(0, i - 12); j <= Math.min(n - 1, i + 12); j++) { a += slow[j]; k++; } v[i] = a / k; t += ds / v[i]; } m.path.time = t;
}

/** 番号が同じなら同じ迷路。遠回りしすぎず、短すぎもしないものだけを使う（およそ5〜9分） */
export function makeMaze(id) {
  for (let k = 0; ; k++) {
    const r = random(id * 1009 + k * 7919 + 1), room = { x: 1 + 2 * (r() * ((N >> 1) - 1) | 0), y: 1, w: 3, h: 3 }, grid = dig(r, room); if (!grid) continue;
    const m = { id, grid, room, start: [1 + 2 * (r() * (N >> 1) | 0), N - 2], exit: [room.x + 1, 0] }; grid[(N - 1) * N + m.start[0]] = 0; grid[m.exit[0]] = 0;
    // 部屋の扉は、迷路側に1つと、出口の階段側に1つ。ここを通らないとゴールできない
    const way = []; for (let q = 0; q < 3; q++) way.push([room.x + q, 4, 0], [room.x - 1, 1 + q, 1], [room.x + 3, 1 + q, 3]);
    const can = way.filter(([x, y, d]) => x > 0 && x < N - 1 && open(m, x - DIR[d][0], y - DIR[d][1])); if (!can.length) continue;
    const [x, y, d] = can[r() * can.length | 0]; grid[y * N + x] = 0; m.doors = [{ x, y, d }, { x: m.exit[0], y: 0, d: 0 }];
    const f = follow(m); if (!f || f.dead < 4) continue;
    const path = m.path = smooth(f.pts); pace(m); if (path.time < 320 || path.time > 570) continue;
    Object.assign(m, { path, cells: f.cells, dead: f.dead, tries: k + 1 }); return Object.assign(m, dress(m));
  }
}
