// 音は2つだけ。土を踏む肉球の足音と、草原を渡る風。
import { rng, sample } from './world.js';
import { P } from './place.js';

// 足もとの違い: 重さ・肉球・粒・粒の長さ・水
const STEP = { dirt: [.22, 7.5, .55, 1, 0], sand: [.13, 6.0, 1.0, 1.7, 0], leaf: [.18, 6.0, 1.5, 1.2, 0], snow: [.10, 4.5, 1.7, 2.0, 0], water: [.10, 4.0, .55, 1.6, 1] }[P.step];

/** 肉球の一歩を波形で作る。柔らかく触れ、重さが沈み、離れぎわに土がわずかに鳴る */
export function pawSample(rate, seed) {
  const r = rng(seed), n = Math.floor(rate * .42), out = new Float32Array(n);
  const f0 = 88 + r() * 16, soft = 210 + r() * 90, k1 = 1 - Math.exp(-2 * Math.PI * soft / rate), k2 = 1 - Math.exp(-2 * Math.PI * 2100 / rate), k3 = 1 - Math.exp(-2 * Math.PI * 600 / rate);
  let a = 0, a2 = 0, b = 0, c = 0, ph = 0, grain = 0;
  const roll = .085 + r() * .04;
  const drops = Array.from({ length: 6 }, () => [.03 + r() * .22, 380 + r() * 620, .012 + r() * .02, .05 + r() * .09]);   // 水のしずく
  for (let i = 0; i < n; i++) {
    const t = i / rate, w = r() * 2 - 1;
    const press = Math.min(1, t / .022), att = press * press * (3 - 2 * press);
    ph += 2 * Math.PI * (52 + (f0 - 52) * Math.exp(-t / .05)) / rate;
    const thud = Math.sin(ph) * att * Math.exp(-t / .060) * STEP[0];               // 体の重さ
    a += (w - a) * k1; a2 += (a - a2) * k1;
    const pad = a2 * att * Math.exp(-t / .052) * STEP[1];                           // 肉球が沈む柔らかい音
    b += (w - b) * k2; c += (b - c) * k3;
    if (r() < 260 / rate) grain = .4 + r() * .6; grain *= Math.exp(-1 / (rate * .0035));
    const e = Math.exp(-(((t - roll) / (.055 * STEP[3])) ** 2));
    const dirt = (b - c) * (.25 + grain) * e * STEP[2];                             // 乾いた土の粒
    let drip = 0; if (STEP[4]) for (const q of drops) { const u = t - q[0]; if (u > 0) drip += Math.sin(6.283 * (q[1] * u + q[1] * 5 * u * u)) * Math.min(1, u / .003) * Math.exp(-u / q[2]) * q[3]; }
    out[i] = (thud + pad + dirt + drip) * Math.min(1, (n - i) / (rate * .05));
  }
  return out;
}

export class Sound {
  constructor(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
    this.ctx = ctx; const c = ctx;
    this.master = c.createGain(); this.master.gain.value = 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8;
    this.master.connect(lim).connect(c.destination);
    this.paws = Array.from({ length: 12 }, (_, i) => { const d = pawSample(c.sampleRate, 100 + i * 31), b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); return b; });
    this.last = -1;
    // 風: 左右それぞれ「低い空気の流れ」と「草のこすれ」
    this.wind = [-1, 1].map((side, i) => {
      const loop = (sec, seed, grains) => {
        const r = rng(seed), n = Math.floor(sec * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let g = 0;
        for (let k = 0; k < n; k++) { const w = r() * 2 - 1; if (grains) { if (r() < 90 / c.sampleRate) g += r() * .7; g *= Math.exp(-1 / (c.sampleRate * .02)); d[k] = w * (.35 + Math.min(1.2, g)); } else d[k] = w; }
        const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s;
      };
      const flt = (type, f, q = .5) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
      const pan = c.createStereoPanner(); pan.pan.value = side * .75; pan.connect(this.master);
      const air = c.createGain(), grass = c.createGain(), lp = flt('lowpass', 260); air.gain.value = grass.gain.value = 0;
      loop(11.3 + i * 2.1, 7 + i, false).connect(lp).connect(flt('lowpass', 520)).connect(flt('highpass', 70)).connect(air).connect(pan);
      loop(13.7 + i * 1.9, 17 + i, true).connect(flt('highpass', 1300)).connect(flt('lowpass', 4200)).connect(grass).connect(pan);
      return { side, air, grass, lp };
    });
  }
  on() { this.ctx.resume(); this.fade(1, 1.6); }
  off() { this.fade(0, .4); }
  fade(v, tc) { const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); }
  /** side: 左足 -1 / 右足 +1（顔の向きを反映した値）、front: 前足か */
  paw(side, front, at = this.ctx.currentTime) {
    let k; do k = Math.floor(Math.random() * this.paws.length); while (k === this.last); this.last = k;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(), f = c.createBiquadFilter();
    s.buffer = this.paws[k]; s.playbackRate.value = (front ? .94 : 1.04) + Math.random() * .08;
    f.type = 'lowpass'; f.frequency.value = front ? 3200 : 1300;                // 後ろ足は遠くてこもる
    g.gain.value = (front ? .38 : .18) * (.82 + Math.random() * .3); p.pan.value = Math.max(-1, Math.min(1, side)) * .4;
    s.connect(f).connect(g).connect(p).connect(this.master); s.start(at);
  }
  /** 映像の草を揺らしているのと同じ風を、顔の左右の少し先で読む */
  breeze(x, z, rx, rz, time) {
    const now = this.ctx.currentTime;
    for (const w of this.wind) {
      const n = sample(0, (x + rx * 4 * w.side) / 60 - time * .045, (z + rz * 4 * w.side) / 60 - time * .02), g = Math.max(0, Math.min(1, .45 + n * .75));
      w.level = g;
      w.air.gain.setTargetAtTime(P.wind * (.18 + .42 * g * g), now, .5); w.grass.gain.setTargetAtTime(P.wind * (P.step === 'sand' || P.step === 'snow' ? .3 : 1) * (.012 + .075 * g * g), now, .35); w.lp.frequency.setTargetAtTime(190 + 260 * g, now, .6);
    }
  }
}
