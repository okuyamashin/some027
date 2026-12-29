// 歩く場所ごとの設定。ページの <html data-place="..."> で選ぶ。
export const PLACES = {
  hunt: {   // 猛禽の狩り（hunt.html）。散歩のメニューには出さない
    name: '猛禽の狩り', hidden: true, hunt: true, text: '',
    sun: [-0.70, 0.62, -0.45], light: [0xfff0d8, 4.4], hemi: [0xa9c6ee, 0x8a7348, 1.5], exposure: .84,
    zen: [.085, .22, .56], hor: [.60, .69, .78], glow: [1.3, 1.1, .8], fog: .00062, cloud: .5, cloudA: [.68, .70, .76], cloudB: [1.3, 1.25, 1.18], disc: [14, 13, 11], z0: 0,
    grass: { amount: .9, dens: .05, tall: .30, a: [.26, .24, .09], b: [.55, .47, .23], g: [.16, .21, .07], green: .08, litter: false }, mote: [0, 0, 0, 0], step: 'dirt', wind: .8,
  },
  run: {   // 散歩ではなく走る試作（run.html）。散歩のメニューには出さない
    name: '草原を走る', hidden: true, run: true, text: '',
    sun: [-0.62, 0.40, -1], light: [0xffdcaa, 4.7], hemi: [0xa9c3e6, 0x8a6a40, 1.5], exposure: .86,
    zen: [.10, .235, .54], hor: [.70, .66, .56], glow: [1.5, 1.0, .52], fog: .0026, cloud: .55, cloudA: [.66, .64, .66], cloudB: [1.35, 1.15, .95], disc: [14, 11, 7], z0: -60,
    grass: { amount: 1, dens: .10, tall: .74, a: [.34, .27, .12], b: [.66, .55, .30], g: [.21, .25, .10], green: 0, litter: false }, mote: [1, .85, .55, .4], step: 'dirt', wind: .8,
  },
  dune: {
    name: '砂丘', text: '風紋の残る砂の上を運ばれていきます。',
    sun: [-0.75, 0.30, -1], light: [0xffc48a, 4.4], hemi: [0xa9bcdc, 0xb07a4a, 1.5], exposure: .86,
    zen: [.10, .22, .50], hor: [.78, .60, .44], glow: [1.9, 1.05, .45], fog: .0022, cloud: .35, cloudA: [.70, .58, .55], cloudB: [1.3, .95, .70], disc: [14, 9, 4.5], z0: -40,
    grass: { amount: .12, dens: -1.32, tall: .62, a: [.42, .33, .16], b: [.66, .56, .32], g: [.27, .29, .13], green: -.1, litter: false }, mote: [1, .8, .5, .15], step: 'sand', wind: 1.15,
  },
  water: {
    name: '水辺', text: '浅い水の中を、空を映しながら運ばれていきます。',
    sun: [-0.30, 0.13, -1], light: [0xffa76a, 3.9], hemi: [0xa8add6, 0x5f4a44, 1.5], exposure: .95,
    zen: [.15, .20, .44], hor: [.86, .52, .42], glow: [2.2, .95, .42], fog: .0046, cloud: .85, cloudA: [.55, .36, .44], cloudB: [1.6, .80, .55], disc: [15, 7, 2.6], z0: -20, water: true,
    grass: { amount: .85, dens: .12, tall: .92, a: [.22, .22, .08], b: [.52, .46, .20], g: [.11, .18, .05], green: .30, litter: false }, mote: [1, .7, .45, .30], step: 'water', wind: .8,
  },
  beach: {
    name: '浜辺', text: '左に海、右に砂漠。波打ち際を運ばれていきます。',
    sun: [-0.85, 0.24, -0.80], light: [0xffc793, 3.7], hemi: [0xa9b9d8, 0x9a7a5c, 1.45], exposure: .86,
    zen: [.10, .21, .44], hor: [.66, .55, .47], glow: [1.35, .74, .34], fog: .0017, cloud: .55, cloudA: [.60, .50, .52], cloudB: [1.45, .98, .72], disc: [14, 9, 4], z0: -30, sea: true,
    grass: { amount: .75, dens: -.05, tall: .66, a: [.34, .30, .13], b: [.62, .54, .30], g: [.20, .25, .10], green: .12, litter: false }, mote: [1, .85, .6, .12], step: 'wet', wind: .55,
  },
  wood: {
    name: '朝の木立', text: '霧の残る木立の下を運ばれていきます。',
    sun: [-0.55, 0.42, -1], light: [0xffdfae, 4.6], hemi: [0xb9cbd6, 0x5a5636, 1.45], exposure: .95,
    zen: [.40, .52, .62], hor: [.80, .80, .70], glow: [1.7, 1.35, .80], fog: .0125, cloud: .25, cloudA: [.8, .8, .8], cloudB: [1.1, 1.05, .95], disc: [7, 6, 4], z0: -30, trees: true,
    grass: { amount: .8, dens: .05, tall: .50, a: [.17, .165, .06], b: [.35, .31, .14], g: [.075, .115, .035], green: .30, litter: true }, mote: [1, .92, .65, .34], step: 'leaf', wind: .75,
  },
  jungle: {
    name: '密林', text: '大きな葉をかき分けて、光の落ちる密林を運ばれていきます。',
    sun: [-0.42, 0.86, -0.62], light: [0xfff0c4, 7.0], hemi: [0xa9c9a0, 0x3c4222, 1.6], exposure: 1.0,
    zen: [.74, .86, .74], hor: [.30, .40, .27], glow: [.42, .44, .20], fog: .026, cloud: 0, cloudA: [.8, .8, .8], cloudB: [1, 1, 1], disc: [6, 6, 4], z0: -40, jungle: true,
    grass: { amount: .30, dens: -.35, tall: .30, a: [.05, .08, .02], b: [.13, .19, .05], g: [.05, .11, .02], green: .5, litter: true }, mote: [.9, 1, .6, .55], step: 'damp', wind: .55,
  },
  rain: {
    name: '雨のサバンナ', text: '雨季のはじめの雨の中を運ばれていきます。雷は鳴りません。',
    sun: [-0.45, 0.35, -1], light: [0xd6dde2, .95], hemi: [0xb9c6d0, 0x4c4238, 1.75], exposure: .98,
    zen: [.150, .178, .205], hor: [.47, .52, .54], glow: [.50, .52, .49], fog: .0085, cloud: .85, cloudA: [.13, .155, .18], cloudB: [.42, .46, .48], disc: [0, 0, 0], z0: -120, rain: true,
    grass: { amount: .95, dens: -.05, tall: .66, a: [.16, .15, .055], b: [.36, .32, .15], g: [.085, .145, .040], green: .22, litter: false }, mote: [0, 0, 0, 0], step: 'mud', wind: .5,
  },
  snow: {
    name: '雪の岩山', text: '岩山にはさまれた、雪の谷を運ばれていきます。',
    sun: [-0.50, 0.30, -1], light: [0xffe9cf, 2.9], hemi: [0xa9c0e4, 0xc2cee0, 1.55], exposure: .92,
    zen: [.060, .165, .44], hor: [.58, .70, .84], glow: [1.35, 1.12, .85], fog: .0016, cloud: .45, cloudA: [.62, .70, .82], cloudB: [1.15, 1.10, 1.02], disc: [13, 12, 10], z0: -60, rocks: true,
    grass: { amount: 0, dens: 0, tall: .5, a: [.3, .3, .3], b: [.5, .5, .5], g: [.2, .2, .2], green: 0, litter: false }, mote: [.9, .96, 1, .55], step: 'snow', wind: 1.2,
  },
  night: {
    name: '星の草原', text: '月明かりと星空の下を運ばれていきます。',
    sun: [-0.62, 0.50, -1], light: [0xa9c2ff, 1.05], hemi: [0x5a76b8, 0x1c2030, .62], exposure: 1.0,
    zen: [.006, .012, .040], hor: [.030, .048, .100], glow: [.10, .14, .24], fog: .0042, cloud: .30, cloudA: [.02, .028, .055], cloudB: [.11, .14, .22], disc: [5, 5.2, 5.4], z0: -300, stars: true,
    grass: { amount: 1, dens: 0, tall: .74, a: [.30, .25, .15], b: [.58, .53, .38], g: [.17, .21, .10], green: 0, litter: true }, mote: [.75, .95, .55, .55], step: 'dirt', wind: .7,
  },
};
export const ID = document.documentElement.dataset.place;
export const P = PLACES[ID];
export const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join()})`;
