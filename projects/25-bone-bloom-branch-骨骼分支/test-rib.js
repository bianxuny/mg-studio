// 胸廓网格检查 —— 拖拽旋转、滚轮缩放，能切线框看三角面本身
// 只做检查用，不参与正式画面。
import { loadGLB } from '../../core/mesh/glb.js';

const TONE = ['#FFFFFF', '#DEE8F2', '#B9C9DA'];
const WIRE = '#9AA6B2';

const asset = new URLSearchParams(location.search).get('asset') || 'ribcage';
const parts = await loadGLB(new URL(`./assets/${asset}.glb`, import.meta.url).href);

// ── 摊平成三个大数组，逐帧只做变换 ──
let nv = 0, nf = 0;
for (const p of parts) { nv += p.pos.length / 3; nf += p.idx.length / 3; }

const V = new Float32Array(nv * 3);
const FA = new Int32Array(nf * 3);
const PART = new Uint16Array(nf);
{
  let vo = 0, fo = 0;
  for (let pi = 0; pi < parts.length; pi++) {
    const { pos, idx } = parts[pi];
    V.set(pos, vo * 3);
    for (let k = 0; k < idx.length; k++) FA[fo * 3 + k] = idx[k] + vo;
    const n = idx.length / 3;
    for (let k = 0; k < n; k++) PART[fo + k] = pi;
    vo += pos.length / 3; fo += n;
  }
}

// 居中并按最大边归一
let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) {
  const v = V[i + k];
  if (v < mn[k]) mn[k] = v;
  if (v > mx[k]) mx[k] = v;
}
const mid = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
const extent = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
for (let i = 0; i < V.length; i += 3) {
  V[i] = (V[i] - mid[0]) / extent;
  V[i + 1] = (V[i + 1] - mid[1]) / extent;
  V[i + 2] = (V[i + 2] - mid[2]) / extent;
}

// ── 过滤 ──
let filter = 'all';
const isShown = (name) => {
  if (filter === 'all') return true;
  if (filter === 'ribs') return name.startsWith('rib-');
  if (filter === 'sternum') return name.startsWith('sternum-');
  if (filter === 'spine') return name.startsWith('vertebra-');
  if (filter === 'one') return name === 'rib-R05' || name === 'rib-L05';
  return true;
};
const shownPart = parts.map(p => isShown(p.name));

// ── 相机 ──
let yaw = 0.34, pitch = 0.14, zoom = 1.0;
let mode = 'solid', spin = true;

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const hud = document.getElementById('hud');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
resize();
window.addEventListener('resize', () => { resize(); dirty = true; });

// ── 逐帧缓冲 ──
const CX = new Float32Array(nv * 3), CY = new Float32Array(nv * 3), CZ = new Float32Array(nv * 3);
const SX = new Float32Array(nv), SY = new Float32Array(nv);
const fTone = new Uint8Array(nf), fDepth = new Float32Array(nf), fVis = new Uint8Array(nf);
let order = new Int32Array(nf);

let dirty = true, lastT = 0, fps = 0;

function render() {
  const t0 = performance.now();
  dirty = false;

  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const sc = Math.min(W, H) * 0.78 * zoom;
  const ox = W / 2, oy = H / 2;

  for (let i = 0; i < nv; i++) {
    const x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2];
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    CX[i * 3] = x1; CY[i * 3] = y2; CZ[i * 3] = z2;
    SX[i] = ox + x1 * sc;
    SY[i] = oy - y2 * sc;
  }

  let nvis = 0;
  const ord = [];
  for (let f = 0; f < nf; f++) {
    if (!shownPart[PART[f]]) { fVis[f] = 0; continue; }
    const a = FA[f * 3], b = FA[f * 3 + 1], c = FA[f * 3 + 2];
    const ax = CX[a * 3], ay = CY[a * 3], az = CZ[a * 3];
    const e1x = CX[b * 3] - ax, e1y = CY[b * 3] - ay, e1z = CZ[b * 3] - az;
    const e2x = CX[c * 3] - ax, e2y = CY[c * 3] - ay, e2z = CZ[c * 3] - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) { fVis[f] = 0; continue; }
    nz /= l;
    if (nz <= 0.02) { fVis[f] = 0; continue; }
    fVis[f] = 1;
    fTone[f] = nz > 0.84 ? 0 : nz > 0.45 ? 1 : 2;
    fDepth[f] = (CZ[a * 3] + CZ[b * 3] + CZ[c * 3]) / 3;
    ord.push(f);
    nvis++;
  }
  ord.sort((p, q) => fDepth[p] - fDepth[q]);

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  if (mode === 'wire' || mode === 'both') {
    const path = new Path2D();
    for (let i = 0; i < ord.length; i++) {
      const f = ord[i], a = FA[f * 3], b = FA[f * 3 + 1], c = FA[f * 3 + 2];
      path.moveTo(SX[a], SY[a]); path.lineTo(SX[b], SY[b]); path.lineTo(SX[c], SY[c]); path.closePath();
    }
    if (mode === 'both') {
      for (let i = 0; i < ord.length; i++) {
        const f = ord[i], a = FA[f * 3], b = FA[f * 3 + 1], c = FA[f * 3 + 2];
        ctx.beginPath();
        ctx.moveTo(SX[a], SY[a]); ctx.lineTo(SX[b], SY[b]); ctx.lineTo(SX[c], SY[c]);
        ctx.closePath();
        ctx.fillStyle = TONE[fTone[f]]; ctx.fill();
      }
    }
    ctx.strokeStyle = WIRE; ctx.lineWidth = 0.35; ctx.stroke(path);
  } else {
    for (let i = 0; i < ord.length; i++) {
      const f = ord[i], a = FA[f * 3], b = FA[f * 3 + 1], c = FA[f * 3 + 2];
      ctx.beginPath();
      ctx.moveTo(SX[a], SY[a]); ctx.lineTo(SX[b], SY[b]); ctx.lineTo(SX[c], SY[c]);
      ctx.closePath();
      ctx.fillStyle = TONE[fTone[f]]; ctx.fill();
      ctx.strokeStyle = TONE[fTone[f]]; ctx.lineWidth = 0.6; ctx.stroke();
    }
  }

  const dt = performance.now() - t0;
  const shownVerts = nv, shownFaces = nvis;
  hud.textContent = `${shownFaces.toLocaleString()} / ${nf.toLocaleString()} 面可见 · ${shownVerts.toLocaleString()} 顶点 · ${dt.toFixed(1)} ms`;
}

// ── 交互 ──
let dragging = false, px = 0, py = 0;
cv.addEventListener('pointerdown', e => {
  dragging = true; px = e.clientX; py = e.clientY;
  cv.classList.add('drag'); cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (!dragging) return;
  yaw += (e.clientX - px) * 0.008;
  pitch += (e.clientY - py) * 0.008;
  pitch = Math.max(-1.45, Math.min(1.45, pitch));
  px = e.clientX; py = e.clientY;
  dirty = true;
});
cv.addEventListener('pointerup', e => {
  dragging = false; cv.classList.remove('drag');
  try { cv.releasePointerCapture(e.pointerId); } catch {}
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  zoom = Math.max(0.3, Math.min(4, zoom * (e.deltaY > 0 ? 0.92 : 1.087)));
  dirty = true;
}, { passive: false });

for (const b of document.querySelectorAll('#ui button[data-m]')) {
  b.addEventListener('click', () => {
    mode = b.dataset.m;
    document.querySelectorAll('#ui button[data-m]').forEach(x => x.classList.toggle('on', x === b));
    dirty = true;
  });
}
for (const b of document.querySelectorAll('#ui button[data-f]')) {
  b.addEventListener('click', () => {
    filter = b.dataset.f;
    for (let pi = 0; pi < parts.length; pi++) shownPart[pi] = isShown(parts[pi].name);
    document.querySelectorAll('#ui button[data-f]').forEach(x => x.classList.toggle('on', x === b));
    dirty = true;
  });
}
const spinBox = document.getElementById('spin');
spinBox.addEventListener('change', () => { spin = spinBox.checked; dirty = true; });

// 线框模式太重，关掉自转
const wireHeavy = () => mode === 'wire' || mode === 'both';

function loop(t) {
  const dt = t - lastT; lastT = t;
  if (spin && !wireHeavy()) { yaw += 0.0028; dirty = true; }
  if (dirty || dragging) render();
  else if (dt > 0) fps = fps * 0.9 + (1000 / dt) * 0.1;
  requestAnimationFrame(loop);
}

render();
requestAnimationFrame(loop);
window.viewerReady = true;
console.log(`[rib] ${parts.length} parts · ${nv} verts · ${nf} tris`);
