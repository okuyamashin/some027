// 音は、石の床を踏む足音と、それが通路に響いて返ってくる音だけ。
function noise(seed) { let a = seed; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; }; }

/** 革靴の一歩。かかとが石に当たり、足裏が下り、つま先が砂をわずかに擦って離れる */
export function stepSample(rate, seed) {
  const r = noise(seed), n = rate * .55 | 0, out = new Float32Array(n), R = () => r() * .5 + .5, toe = .085 + R() * .03, off = .30 + R() * .05, f = 92 + R() * 22, f2 = 410 + R() * 160, k1 = 1 - Math.exp(-2 * Math.PI * 1500 / rate), k2 = 1 - Math.exp(-2 * Math.PI * 330 / rate); let a = 0, b = 0, grit = 0;
  const hit = (t, d) => t < 0 ? 0 : Math.min(1, t / .0015) * Math.exp(-t / d);
  for (let i = 0; i < n; i++) {
    const t = i / rate, w = r(); a += (w - a) * k1; b += (a - b) * k2; const band = a - b; if (R() < 330 / rate) grit = .3 + R() * .7; grit *= Math.exp(-1 / (rate * .0025));
    out[i] = (Math.sin(6.2832 * f * t) * hit(t, .035) * .34 + Math.sin(6.2832 * f2 * t) * hit(t, .011) * .10 + band * hit(t, .014) * 1.0 + band * hit(t - toe, .024) * .42 + Math.sin(6.2832 * f * 1.3 * (t - toe)) * hit(t - toe, .022) * .10
      + band * grit * (Math.exp(-(((t - toe) / .06) ** 2)) * .32 + Math.exp(-(((t - off) / .05) ** 2)) * .26)) * Math.min(1, (n - i) / (rate * .06));
  }
  return out;
}
/** 狭い石の通路の響き。近い壁からの早い返りと、奥へ逃げながらこもっていく尾 */
export function corridor(rate, seed) {
  const r = noise(seed), n = rate * 2.2 | 0, out = new Float32Array(n); let a = 0;
  for (let i = 0; i < n; i++) { const t = i / rate, k = 1 - Math.exp(-2 * Math.PI * (500 + 3600 * Math.exp(-t / .28)) / rate); a += (r() - a) * k; out[i] = a * Math.min(1, t / .02) * Math.exp(-t / .42) * .5; }
  for (const [t, g] of [[.0066, .5], [.0118, .42], [.0163, .36], [.0241, .28], [.0372, .22], [.0515, .17]]) out[(t * (1 + r() * .06)) * rate | 0] += g;
  return out;
}
export class StepSound {
  constructor(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
    this.ctx = ctx; const c = ctx, buf = (...ch) => { const b = c.createBuffer(ch.length, ch[0].length, c.sampleRate); ch.forEach((d, i) => b.copyToChannel(d, i)); return b; };
    this.master = c.createGain(); this.master.gain.value = 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; this.master.connect(lim).connect(c.destination);
    this.room = c.createConvolver(); this.room.normalize = false; this.room.buffer = buf(corridor(c.sampleRate, 5), corridor(c.sampleRate, 6)); const wet = c.createGain(); wet.gain.value = .036; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; this.room.connect(hp).connect(wet).connect(this.master);
    this.bufs = Array.from({ length: 10 }, (_, i) => buf(stepSample(c.sampleRate, 40 + i * 17))); this.last = -1;
  }
  on() { this.ctx.resume(); this.fade(1, .3); }
  off() { this.fade(0, .5); }
  fade(v, tc) { const g = this.master.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tc); }
  step(side, v, at = this.ctx.currentTime) {
    let k; do k = Math.random() * this.bufs.length | 0; while (k === this.last); this.last = k;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.bufs[k]; s.playbackRate.value = .95 + Math.random() * .09; f.type = 'lowpass'; f.frequency.value = 2300 + 1500 * v; g.gain.value = (.24 + .22 * v) * (.88 + Math.random() * .22); p.pan.value = side * .16;
    s.connect(f).connect(g); g.connect(p).connect(this.master); g.connect(this.room); s.start(at);
  }
}
