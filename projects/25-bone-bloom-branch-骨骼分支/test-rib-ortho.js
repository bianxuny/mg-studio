// 胸廓三视图 —— 用来核对解剖结构，不参与正式画面
// 前视 / 右侧视 / 俯视 / 等距，四个面板并排；只做平涂分档 + 描边，和正式渲染同一套规则。
import { loadGLB } from '../../core/mesh/glb.js';

const TONE = ['#FFFFFF', '#EDF1F5', '#D3DCE5'];
const OUTLINE = '#4A4F55';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');

/**
 * @param parts   glTF parts
 * @param o.right 屏幕右方向的单位向量
 * @param o.up    屏幕上方向的单位向量
 * @param o.eye   从物体指向相机的单位向量（用来剔背）
 */
function drawView(parts, { right, up, eye, cx, cy, scale, label }) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(cx - 360, cy - 275, 720, 550);

  const faces = [];
  for (const part of parts) {
    const { pos, idx } = part;
    const nv = pos.length / 3;
    let gx = 0, gy = 0, gz = 0;
    for (let i = 0; i < pos.length; i += 3) { gx += pos[i]; gy += pos[i + 1]; gz += pos[i + 2]; }
    gx /= nv; gy /= nv; gz /= nv;

    const S = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      S[i * 3] = cx + scale * dot(p, right);
      S[i * 3 + 1] = cy - scale * dot(p, up);
      S[i * 3 + 2] = dot(p, eye);
    }

    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f], b = idx[f + 1], c = idx[f + 2];
      const A = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]];
      const B = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]];
      const C = [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]];
      let n = crs(sub(B, A), sub(C, A));
      if (Math.hypot(n[0], n[1], n[2]) < 1e-12) continue;
      n = norm(n);
      const cc = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      if (dot(n, sub(cc, [gx, gy, gz])) < 0) n = [-n[0], -n[1], -n[2]];
      if (dot(n, eye) <= 0.02) continue;
      faces.push({
        p: [[S[a * 3], S[a * 3 + 1]], [S[b * 3], S[b * 3 + 1]], [S[c * 3], S[c * 3 + 1]]],
        z: (S[a * 3 + 2] + S[b * 3 + 2] + S[c * 3 + 2]) / 3,
        t: n[1] > 0.70 ? 0 : n[1] > 0.10 ? 1 : 2,
      });
    }
  }
  faces.sort((u, v) => u.z - v.z);

  // 描边：整块外扩
  ctx.lineJoin = 'round'; ctx.beginPath();
  for (const { p } of faces) {
    const mx = (p[0][0] + p[1][0] + p[2][0]) / 3, my = (p[0][1] + p[1][1] + p[2][1]) / 3;
    for (let i = 0; i < 3; i++) {
      const dx = p[i][0] - mx, dy = p[i][1] - my, l = Math.hypot(dx, dy) || 1;
      const x = p[i][0] + (dx / l) * 0.9, y = p[i][1] + (dy / l) * 0.9;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
  }
  ctx.fillStyle = OUTLINE; ctx.fill();

  for (const { p, t } of faces) {
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.lineTo(p[2][0], p[2][1]);
    ctx.closePath();
    ctx.fillStyle = TONE[t]; ctx.fill();
  }

  ctx.fillStyle = '#666'; ctx.font = '13px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 500);
  ctx.restore();
}

const parts = await loadGLB(new URL('./assets/ribcage.glb', import.meta.url).href);

// 模型范围
let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) {
  for (let k = 0; k < 3; k++) {
    const v = p.pos[i + k];
    if (v < mn[k]) mn[k] = v;
    if (v > mx[k]) mx[k] = v;
  }
}
const mid = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
const size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
console.log('[rib] bounds', size.map(v => v.toFixed(1)).join(' × '), 'AP/transverse',
  (size[2] / size[0]).toFixed(2), 'H/transverse', (size[1] / size[0]).toFixed(2));

const SC = 7.2;
const iso = [0.5773502692, 0.5773502692, 0.5773502692];

// 面板中心
const P = [[380, 300], [1120, 300], [380, 860], [1120, 860]];

// 把模型中心移到原点再投
for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) {
  p.pos[i] -= mid[0]; p.pos[i + 1] -= mid[1]; p.pos[i + 2] -= mid[2];
}

drawView(parts, { right: [1, 0, 0], up: [0, 1, 0], eye: [0, 0, 1], cx: P[0][0], cy: P[0][1], scale: SC, label: '前面观（从 +v 看）' });
drawView(parts, { right: [0, 0, 1], up: [0, 1, 0], eye: [1, 0, 0], cx: P[1][0], cy: P[1][1], scale: SC, label: '右侧面观（从 +u 看）' });
drawView(parts, { right: [1, 0, 0], up: [0, 0, -1], eye: [0, 1, 0], cx: P[2][0], cy: P[2][1], scale: SC, label: '上面观（从 +y 看）' });
drawView(parts, { right: [0.7071, 0, -0.7071], up: [-0.4082, 0.8165, -0.4082], eye: iso, cx: P[3][0], cy: P[3][1], scale: SC * 0.92, label: '等距（正式画面用的角度）' });

window.ribViewsReady = true;
