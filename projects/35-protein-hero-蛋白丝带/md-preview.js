// 方案 B 动态预览：实时 Canvas 2D 渲染 + 与现有 hero 帧序列同步对照
import { createMDHero } from './md-hero.js';
import { createScene, CONFIG } from './scene.js';
import { createState } from './timeline.js';

const q = new URLSearchParams(location.search);
const hero = await createMDHero();
const ctx = document.getElementById('md').getContext('2d');
const ours = await createScene(document.getElementById('ours'), createState(), {});
const DUR = hero.LOOP;

const $ = id => document.getElementById(id);
const playBtn = $('play'), scrub = $('scrub'), label = $('time');
const opts = { modeGain: 1, water: true, spin: false, hud: { groove: true, peptide: true, hot: true, chains: true } };
document.querySelectorAll('input.hud').forEach(el => { el.onchange = () => { opts.hud[el.dataset.k] = el.checked; }; });
window.__hudInfo = hero.hudInfo;
$('gain').oninput = e => { opts.modeGain = Number(e.target.value); $('gainV').textContent = `×${opts.modeGain.toFixed(1)}`; };
$('water').onchange = e => { opts.water = e.target.checked; };
$('spin').onchange = e => { opts.spin = e.target.checked; };
scrub.max = DUR;

let playing = !q.has('t'), cur = Number(q.get('t') || 0), last = performance.now();
playBtn.textContent = playing ? '暂停' : '播放';
playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? '暂停' : '播放'; last = performance.now(); };
scrub.oninput = () => { cur = Number(scrub.value); last = performance.now(); };

function frame(t) {
  hero.render(ctx, t, opts);
  ours.render(Math.min(t, CONFIG.count / CONFIG.fps - 1e-3));
}
window.__frame = t => { frame(t); return document.getElementById('md').toDataURL('image/png'); };

function tick(now) {
  if (playing) { cur = (cur + (now - last) / 1000) % DUR; scrub.value = cur; }
  last = now;
  frame(cur);
  label.textContent = `${cur.toFixed(2)} / ${DUR.toFixed(2)} s`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
window.__ready = true;
