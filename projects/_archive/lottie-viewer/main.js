import lottie from 'lottie-web';

// Lottie 原始导出（Figma → .lottie 解包）：public/lottie/animation.json + images/
// 二次编辑：在 editAnimation() 里改 JSON，或直接改 public/lottie/animation.json
const container = document.getElementById('anim');
const scrub = document.getElementById('scrub');
const timeEl = document.getElementById('time');
const btnPlay = document.getElementById('btn-play');
const loading = document.getElementById('loading');

const params = new URLSearchParams(location.search);

// Figma 导出时把胶囊「玻璃体」「端部体积光」栅格化成了 1x 小 PNG（如 19×13），放大会糊。
// 这里换成从 Figma 原始 SVG 裁出的同尺寸矢量版（scripts/cut-capsule-svgs.py 生成）。
// 地址加 ?png 可切回原 PNG 对比。
const VECTOR_ASSETS = ['asset_3', 'asset_4', 'asset_6', 'asset_7', 'asset_10', 'asset_11', 'asset_12', 'asset_13'];

function editAnimation(data) {
  if (!params.has('png')) {
    for (const a of data.assets) {
      if (VECTOR_ASSETS.includes(a.id)) a.p = `${a.id}.svg`;
    }
  }
  // 在这里继续做二次编辑（颜色、时长、图层显隐等），返回修改后的 data
  return data;
}

const res = await fetch('./lottie/animation.json');
const data = editAnimation(await res.json());

const anim = lottie.loadAnimation({
  container,
  renderer: 'svg',
  loop: true,
  autoplay: true,
  animationData: data,
  assetsPath: new URL('./lottie/images/', location.href).pathname,
  rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
});
window.anim = anim; // 方便在控制台调试

anim.addEventListener('DOMLoaded', () => {
  loading.remove();
  scrub.max = String(Math.floor(anim.totalFrames) - 1);
  // ?f=帧号：停在指定帧（便于截图对比）
  if (params.has('f')) { anim.goToAndStop(Number(params.get('f')), true); btnPlay.textContent = '播放'; updateUI(); }
});

const fr = data.fr;
function updateUI() {
  const f = anim.currentFrame;
  scrub.value = String(Math.floor(f));
  timeEl.textContent = `${(f / fr).toFixed(2)}s · f${Math.floor(f)}`;
}
anim.addEventListener('enterFrame', updateUI);

function setPaused(p) {
  if (p) anim.pause(); else anim.play();
  btnPlay.textContent = p ? '播放' : '暂停';
}
btnPlay.onclick = () => setPaused(!anim.isPaused);
scrub.oninput = () => { anim.goToAndStop(Number(scrub.value), true); btnPlay.textContent = '播放'; updateUI(); };
document.getElementById('btn-prev').onclick = () => { anim.goToAndStop(Math.max(0, Math.floor(anim.currentFrame) - 1), true); btnPlay.textContent = '播放'; updateUI(); };
document.getElementById('btn-next').onclick = () => { anim.goToAndStop(Math.min(anim.totalFrames - 1, Math.floor(anim.currentFrame) + 1), true); btnPlay.textContent = '播放'; updateUI(); };
document.getElementById('speed').onchange = e => anim.setSpeed(Number(e.target.value));
document.addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); setPaused(!anim.isPaused); } });
