import { P, ID, PLACES } from './place.js';
document.title = P.name;
document.body.innerHTML = `<canvas id="c"></canvas>
<div id="menu">
  <h1>${P.name}</h1>
  <p>${P.text}<br>画面をタップするとここに戻ります。ハコスコは横向きで、始めてから10秒ほどで正面が決まります。</p>
  <fieldset><legend>揺れ</legend>
    <label><input type="radio" name="sway" value="0"> なし</label>
    <label><input type="radio" name="sway" value="0.5"> ひかえめ</label>
    <label><input type="radio" name="sway" value="1" checked> ふつう</label>
  </fieldset>
  <fieldset><legend>音</legend>
    <label><input type="radio" name="sound" value="0" checked> なし</label>
    <label><input type="radio" name="sound" value="1"> あり</label>
  </fieldset>
  <div><button data-mode="normal">画面で見る</button><button data-mode="stereo">ハコスコで見る</button><button data-mode="xr" hidden>VRゴーグルで見る</button></div>
  <nav aria-label="ほかの場所"><a href="../">草の海</a>${Object.entries(PLACES).filter(([, p]) => !p.hidden).map(([k, p]) => `<a href="${k}.html"${k === ID ? ' aria-current="page"' : ''}>${p.name}</a>`).join('')}</nav>
</div>`;
