// 动态预览：蛋白质动画（帧序列循环播放 + 暂停 / 拖动）
import { createScene, CONFIG } from './scene.js';
import { createState } from './timeline.js';

const cv = document.getElementById('ours');
const scene = await createScene(cv, createState(), {});
const DUR = CONFIG.count / CONFIG.fps;

const playBtn = document.getElementById('play');
const scrub = document.getElementById('scrub');
const label = document.getElementById('time');
scrub.max = DUR;

let playing = true;
let cur = 0;              // 当前片内时间（秒）
let last = performance.now();

playBtn.onclick = () => {
  playing = !playing;
  playBtn.textContent = playing ? '暂停' : '播放';
  last = performance.now();
};
scrub.oninput = () => { cur = Number(scrub.value); last = performance.now(); };

function tick(now) {
  if (playing) {
    cur = (cur + (now - last) / 1000) % DUR;
    last = now;
    scrub.value = cur;
  }
  scene.render(cur);
  label.textContent = `${cur.toFixed(2)} / ${DUR.toFixed(2)} s`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
