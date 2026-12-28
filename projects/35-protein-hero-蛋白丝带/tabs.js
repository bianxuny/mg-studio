// 三态 Display 交互：ASCII / Sketch / Ribbon —— 同时钟循环动画，切 tab 不断姿态
const MODES = [
  { id: 'ascii', label: 'ASCII' },
  { id: 'sketch', label: 'SKETCH' },
  { id: 'ribbon', label: 'RIBBON' },
];

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const chip = document.getElementById('layerChip');
const buttons = [...document.querySelectorAll('.tabs button')];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadMode(id) {
  const meta = await (await fetch(new URL(`./assets/modes/${id}/meta.json`, import.meta.url))).json();
  const frames = await Promise.all(
    Array.from({ length: meta.count }, (_, i) =>
      loadImage(new URL(`./assets/modes/${id}/f_${String(i).padStart(3, '0')}.webp`, import.meta.url).href)),
  );
  return { meta, frames };
}

const packs = {};
let mode = 'sketch';
let playing = true;
let cur = 0;
let last = performance.now();
let DUR = 10;

function drawFrame(pack, t) {
  if (!pack) return;
  const i = Math.min(Math.floor(t * pack.meta.fps + 1e-6), pack.meta.count - 1);
  const img = pack.frames[i];
  const W = canvas.width, H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0E1118';
  ctx.fillRect(0, 0, W, H);
  if (!img) return;

  const iw = img.width, ih = img.height;
  const scale = Math.max(W / iw, H / ih) * 1.05;
  const dw = iw * scale, dh = ih * scale;
  const dx = (W - dw) * 0.58;
  const dy = (H - dh) * 0.42;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, dw, dh);

  const g = ctx.createLinearGradient(0, 0, W * 0.42, 0);
  g.addColorStop(0, 'rgba(14,17,24,0.92)');
  g.addColorStop(0.55, 'rgba(14,17,24,0.35)');
  g.addColorStop(1, 'rgba(14,17,24,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W * 0.5, H);
}

function setMode(next) {
  if (!packs[next]) return; // 尚未加载完
  mode = next;
  for (const btn of buttons) {
    const ready = !!packs[btn.dataset.mode];
    btn.disabled = !ready;
    btn.setAttribute('aria-selected', btn.dataset.mode === mode ? 'true' : 'false');
  }
  const meta = MODES.find((m) => m.id === mode);
  chip.textContent = `■  LAYER  ${meta.label}`;
  drawFrame(packs[mode], cur);
}

function tick(now) {
  if (playing && packs[mode]) {
    cur = (cur + (now - last) / 1000) % DUR;
    last = now;
    drawFrame(packs[mode], cur);
  } else {
    last = now;
  }
  requestAnimationFrame(tick);
}

for (const btn of buttons) {
  btn.disabled = true;
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
}

chip.textContent = '■  LOADING…';
requestAnimationFrame(tick);

// 先加载 Sketch 开播，再后台补 ASCII / Ribbon
packs.sketch = await loadMode('sketch');
DUR = packs.sketch.meta.duration;
setMode('sketch');

await Promise.all(
  MODES.filter((m) => m.id !== 'sketch').map(async (m) => {
    packs[m.id] = await loadMode(m.id);
    const btn = buttons.find((b) => b.dataset.mode === m.id);
    if (btn) btn.disabled = false;
  }),
);
