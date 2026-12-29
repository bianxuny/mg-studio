// 乐高积木版预览：预载 assets/lego/ 帧序列，循环播放 + 暂停 / 拖动
const cv = document.getElementById('ours'), ctx = cv.getContext('2d');
const loading = n => {
  ctx.fillStyle = '#10121d'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#8fb6d8'; ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`加载帧序列… ${n}`, cv.width / 2, cv.height / 2);
};
loading('');
const meta = await fetch('./assets/lego/meta.json').then(r => r.json());
let done = 0;
const frames = await Promise.all(Array.from({ length: meta.count }, (_, i) => {
  const img = new Image(); img.src = `./assets/lego/f_${String(i).padStart(3, '0')}.webp`;
  return img.decode().then(() => { loading(`${++done} / ${meta.count}`); return img; });
}));
const DUR = meta.duration;
const playBtn = document.getElementById('play'), scrub = document.getElementById('scrub'), label = document.getElementById('time');
scrub.max = DUR;
let playing = true, cur = 0, last = performance.now();
playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? '暂停' : '播放'; last = performance.now(); };
scrub.oninput = () => { cur = Number(scrub.value); last = performance.now(); };
function tick(now) {
  // rAF 的时间戳可能早于 last（首帧），钳到 ≥ 0，避免负时间取到越界帧
  if (playing) { cur = (cur + Math.max(0, now - last) / 1000) % DUR; last = now; scrub.value = cur; }
  const idx = Math.min(meta.count - 1, Math.max(0, Math.floor(cur * meta.fps)));
  ctx.drawImage(frames[idx], 0, 0);
  label.textContent = `${cur.toFixed(2)} / ${DUR.toFixed(2)} s`;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
