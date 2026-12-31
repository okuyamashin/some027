// 迷路の形と、左手を壁に触れたまま歩く道筋。画面に依存しない計算だけを置く。
export const N = 21, CELL = 2.4, HAND = .65;                 // N×Nマス。壁も通路も1マス。HAND: 体の中心から左の壁まで(m)
export const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];       // 北 東 南 西
export const open = (m, x, y) => x >= 0 && y >= 0 && x < N && y < N && m.grid[y * N + x] === 0;

function random(seed) { let a = seed * 2654435761 >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** どの2点も一本の道だけで結ばれた迷路。壁がすべてひと続きなので、左手を離さなければ必ずゴールに着く */
function dig(r) {
  const grid = new Uint8Array(N * N).fill(1), live = [[1 + 2 * (r() * (N >> 1) | 0), N - 2]]; grid[live[0][1] * N + live[0][0]] = 0;
  while (live.length) {
    const k = r() < .75 ? live.length - 1 : r() * live.length | 0, [x, y] = live[k];
    const to = DIR.filter(([a, b]) => { const u = x + 2 * a, v = y + 2 * b; return u > 0 && v > 0 && u < N - 1 && v < N - 1 && grid[v * N + u]; });
    if (!to.length) { live.splice(k, 1); continue; }
    const [a, b] = to[r() * to.length | 0]; grid[(y + b) * N + x + a] = 0; grid[(y + 2 * b) * N + x + 2 * a] = 0; live.push([x + 2 * a, y + 2 * b]);
  }
  return grid;
}

/** 左手の法則。左が空いていれば左へ、だめなら前へ、だめなら右を向く。corners は体が通る折れ線の角 */
function follow(m) {
  const L = CELL / 2 - HAND; let [x, y] = m.start, d = DIR.findIndex(([a, b]) => open(m, x + a, y + b)), cells = 0, dead = 0, right = 0;
  const at = (f, l) => { const [a, b] = DIR[d], [p, q] = DIR[(d + 3) % 4]; return [x * CELL + a * f + p * l, y * CELL + b * f + q * l]; };
  const pts = [[...at(-.3, L), 0]];
  for (let i = 0; i < N * N * 8; i++) {
    if (y === 0) { pts.push([...at(CELL / 2 - .25, L), 0]); return { pts, cells, dead }; }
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

/** 番号が同じなら同じ迷路。遠回りしすぎず、短すぎもしないものだけを使う（およそ5〜9分） */
export function makeMaze(id) {
  for (let k = 0; ; k++) {
    const r = random(id * 1009 + k * 7919 + 1), grid = dig(r), m = { id, grid }, ends = [];
    for (let x = 1; x < N; x += 2) if (DIR.filter(([a, b]) => open(m, x + a, N - 2 + b)).length === 1) ends.push(x);
    if (!ends.length) continue;
    m.start = [ends[r() * ends.length | 0], N - 2]; m.exit = [1 + 2 * (r() * (N >> 1) | 0), 0]; grid[m.exit[0]] = 0;
    const f = follow(m); if (!f || f.dead < 4) continue;
    const path = smooth(f.pts); if (path.time < 290 || path.time > 540) continue;
    return Object.assign(m, { path, cells: f.cells, dead: f.dead, tries: k + 1 });
  }
}
