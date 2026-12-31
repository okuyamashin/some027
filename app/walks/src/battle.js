// 戦いの決まり。画面に依存しない計算だけを置く。resolve() は、起きたことを1行ずつの文にして返す。
export const newParty = () => [
  { name: 'アルド', cls: '戦士', lv: 1, max: 20, hp: 20, ac: 5, hit: 4, dmg: [2, 9], way: 'slash', verb: 'に 切りつけた', mp: 0, maxMp: 0, grow: 7 },
  { name: 'ミラ', cls: '盗賊', lv: 1, max: 15, hp: 15, ac: 7, hit: 3, dmg: [2, 6], way: 'quick', verb: 'を すばやく 切りさいた', mp: 0, maxMp: 0, grow: 5 },
  { name: 'セト', cls: '僧侶', lv: 1, max: 14, hp: 14, ac: 7, hit: 1, dmg: [1, 6], way: 'blunt', verb: 'に 槌を 打ちつけた', mp: 4, maxMp: 4, grow: 5, spell: 'heal' },
  { name: 'ノア', cls: '魔術師', lv: 1, max: 10, hp: 10, ac: 9, hit: 0, dmg: [1, 4], way: 'staff', verb: 'に 杖で 打ちかかった', mp: 4, maxMp: 4, grow: 3, spell: 'fire' },
];
export const SPELL = { heal: 'いやし', fire: '炎' };
export const FOES = {
  spider: { name: '大ぐも', seen: '脚の多いもの', n: [2, 4], hp: [5, 10], ac: 6, hit: 3, dmg: [1, 5], exp: 5, verb: 'かみついた', second: ['web', .30], parry: '脚で はらいのけられた。' },
  bones: { name: '骸骨の剣士', seen: '人の形をしたもの', n: [2, 4], hp: [7, 13], ac: 5, hit: 4, dmg: [1, 7], exp: 7, verb: '切りかかった', second: ['bash', .30], parry: '盾と 剣で 受けとめられた。' },
  monk: { name: '黒衣の者', seen: '黒い影', n: [1, 3], hp: [10, 17], ac: 4, hit: 5, dmg: [2, 8], exp: 11, verb: '短剣で突いた', second: ['flame', .35], parry: '短剣で そらされた。' },
  guard: { name: '番人の鎧', seen: '動かない鎧', n: [1, 1], hp: [66, 80], ac: 2, hit: 9, dmg: [5, 13], exp: 60, verb: '大剣を振りおろした', second: ['sweep', .38], parry: '大剣に はじかれた。', boss: true },
};
const roll = (r, [a, b]) => a + Math.floor(r() * (b - a + 1)), pick = (r, a) => a[Math.floor(r() * a.length)];
export const alive = a => a.filter(u => u.hp > 0);
export function meet(kind, floor, r = Math.random) { const f = FOES[kind], n = Math.min(5, roll(r, f.n) + (f.boss ? 0 : Math.floor((floor - 1) / 3))); return { kind, ...f, foes: Array.from({ length: n }, () => ({ hp: Math.round(roll(r, f.hp) * (1 + .20 * (floor - 1))) })), dmg: f.dmg.map(d => Math.round(d * (1 + .16 * (floor - 1)))), hit: f.hit + (floor - 1) * .7, exp: Math.round(f.exp * (1 + .22 * (floor - 1))) }; }
/** orders[i]: 'fight' | 'guard' | 'spell' | 'run'。返り値 [{ t: 文, way: 味方の攻めかた, miss: 防がれた, fatal: それで倒れる, crit: 急所, kill: 倒した, hurt: [味方の番号], atk: 敵の動き 'a' | 'b', tele: 番人がかまえた }]、end は 'win' | 'lose' | 'run' | null */
export function resolve(party, B, orders, r = Math.random) {
  const log = [], say = (t, o = {}) => log.push({ t, hp: party.map(u => u.hp), mp: party.map(u => u.mp), left: alive(B.foes).length, ...o });
  if (orders.includes('run')) { if (!B.boss && r() < .72) { say('一行は 逃げだした。'); return { log, end: 'run' }; } say(B.boss ? '番人は 道をふさいでいる。' : '逃げ道を ふさがれた！'); }
  const act = [...party.map((u, i) => ({ u, i, v: r() * 10 + u.lv * .3 + (u.cls === '盗賊' ? 5 : 0) })), ...B.foes.map(f => ({ f, v: r() * 10 }))].sort((a, b) => b.v - a.v);
  const second = B.second, moved = new Set(), fell = (u, i) => { if (!u.hp) { u.skip = 0; say(`${u.name}は たおれた。`, { hurt: [i] }); } };
  for (const a of act) {
    if (!alive(B.foes).length || !alive(party).length) break;
    if (a.u) {
      const u = a.u, o = orders[a.i]; moved.add(u); if (u.hp <= 0 || o === 'guard') continue;
      if (u.skip) { if (u.skip === 'web') say(`${u.name}は 糸を ふりほどいている。`); u.skip = 0; continue; }   // 動けないのは1回だけ
      if (o === 'run' || !o) continue;
      if (o === 'spell' && u.mp > 0) {
        u.mp--;
        if (u.spell === 'heal') { const w = alive(party).reduce((p, q) => q.hp / q.max < p.hp / p.max ? q : p), v = Math.min(w.max - w.hp, roll(r, [5, 10]) + u.lv); w.hp += v; say(`${u.name}は いやしを となえた。\n${w.name}の 傷が ${v} ふさがった。`); }
        else { const T = alive(B.foes).slice(0, 3); let k = 0; for (const f of T) { f.hp -= roll(r, [3, 8]) + u.lv; if (f.hp <= 0) k++; } say(`${u.name}は 炎を となえた。\n${B.name}たちを 炎が つつむ。`.replace('たち', T.length > 1 ? 'たち' : ''), { way: 'fire' }); if (k) say(k > 1 ? `${k}体が 燃えつきた。` : `${B.name}は 燃えつきた。`, { kill: 1 }); }
        continue;
      }
      const f = pick(r, alive(B.foes)); if (r() * 20 < 7 + u.hit + u.lv * .7 + B.ac * .6) { const crit = u.cls === '盗賊' && r() < .15, d = roll(r, u.dmg) * (crit ? 2 : 1) + Math.floor(u.lv / 2); f.hp -= d; say(`${u.name}は ${B.name}${u.verb}。\n${crit ? '急所だ！ ' : ''}${d}の ダメージ。`, { way: u.way, crit, fatal: f.hp <= 0 }); if (f.hp <= 0) say(`${B.name}は くずれ落ちた。`, { kill: 1 }); } else say(`${u.name}は ${B.name}${u.verb}。\n${B.parry}`, { way: u.way, miss: 1 });
    } else {
      if (a.f.hp <= 0) continue; const T = alive(party), u = r() < .7 ? pick(r, T.slice(0, 2)) : pick(r, T), i = party.indexOf(u), g = orders[i] === 'guard';   // 前の2人が狙われやすい
      const use = B.charged || r() < second[1] ? second[0] : '', at = { hurt: [i], atk: 'b' };
      if (use === 'sweep') {
        if (!B.charged) { B.charged = true; say(`${B.name}は 大剣を 低く かまえた。\n力を ためている…`, { tele: 1 }); continue; }
        B.charged = false; const hits = T.map(v => { const k = party.indexOf(v), d = Math.max(1, Math.round(roll(r, B.dmg) * (orders[k] === 'guard' ? .25 : 1.25))); v.hp = Math.max(0, v.hp - d); return [v, k, d]; });
        say(`${B.name}は 大剣を 横に なぎはらった。\n${hits.map(([v, , d]) => `${v.name}に ${d}`).join('、')}の ダメージ。`, { hurt: hits.map(h => h[1]), atk: 'b' }); hits.forEach(([v, k]) => fell(v, k)); continue;
      }
      if (use === 'flame') { const v = pick(r, T), k = party.indexOf(v), d = Math.max(1, Math.round(roll(r, B.dmg) * (orders[k] === 'guard' ? .5 : 1))); v.hp = Math.max(0, v.hp - d); say(`${B.name}は 青い炎を となえた。\n${v.name}を つつむ。 ${d}の ダメージ。`, { hurt: [k], atk: 'b' }); fell(v, k); continue; }
      if (use === 'web' && !u.skip) { const ok = r() < (g ? .3 : .75); if (ok) u.skip = 'web'; say(`${B.name}は ${u.name}に 糸を はいた。\n${ok ? '体に からみついて 動けない！' : g ? 'しっかり ふせいだ。' : 'とっさに かわした。'}`, ok ? at : { atk: 'b' }); continue; }
      const bash = use === 'bash', verb = bash ? '盾で ぶつかった' : B.verb;
      if (r() * 20 < 5 + B.hit + u.ac * .6 - (g ? 4 : 0)) {
        let d = roll(r, B.dmg); if (g || bash) d = Math.max(1, d >> 1); u.hp = Math.max(0, u.hp - d); const reel = bash && u.hp > 0 && !g && !moved.has(u) && !u.skip; if (reel) u.skip = 'reel';
        say(`${B.name}は ${u.name}に ${verb}。\n${d}の ダメージ。${reel ? '\nよろめいて 動けない！' : ''}`, { hurt: [i], atk: bash ? 'b' : 'a' }); fell(u, i);
      } else say(`${B.name}は ${u.name}に ${verb}。\n${g ? 'しっかり 受けとめた。' : 'あたらない。'}`, { atk: bash ? 'b' : 'a' });
    }
  }
  return { log, end: !alive(party).length ? 'lose' : !alive(B.foes).length ? 'win' : null };
}
export const need = lv => 28 * lv * lv;
/** 経験を分け、上がった人の文を返す */
export function reward(party, exp) { const out = []; for (const u of alive(party)) { u.exp = (u.exp || 0) + exp; while (u.exp >= need(u.lv)) { u.exp -= need(u.lv); u.lv++; u.max += u.grow; u.hp = Math.min(u.max, u.hp + u.grow); if (u.maxMp) { u.maxMp++; u.mp++; } if (u.lv % 2 === 0) u.ac--; out.push(`${u.name}は レベル${u.lv}に なった。`); } } return out; }
/** 階段で休む。倒れた人も起きあがる */
export const rest = party => party.forEach(u => { u.hp = u.max; u.mp = u.maxMp; });
/** 1歩ごとの出会い。前の戦いからしばらくは出ない */
export const KINDS = ['spider', 'spider', 'bones', 'bones', 'monk'];
export const encounter = (since, r = Math.random) => since > 9 && r() < .055;
