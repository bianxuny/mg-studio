// 冻干瓶 —— 画面层（v1：静态设计稿）
// 玻璃用「剪影填充 + 一条外轮廓」表现（平涂，不描面）；粉饼 / 胶塞 / 铝盖 / 蓝盖都是车削实体，
// 按面朝向分三档色，背面剔除。全部走 Canvas 2D，无光照、无渐变。
import { ACTS } from './timeline.js';
import { clamp, lerp, ss, TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { VIAL, vialMeshes } from './vial.js';

export const CONFIG = {
  line: '#8FA8C2',        // 玻璃轮廓（冷灰蓝）
  glassTint: '#DCE9F7',   // 玻璃底色
  seed: 20,
};

// 三档色（每件物体一组：亮 / 中 / 暗），沿用系列的蓝
const C = {
  powder: ['#FCFAF5', '#F3EEE3', '#E3DBCB'],
  powderLine: '#D3CABA',
  stopper: ['#4C525A', '#3A4048', '#2B3037'],
  stopperLine: '#1D2126',
  crimp: ['#D8DDE3', '#B7BFC8', '#8F99A4'],
  crimpLine: '#5C6570',
  cap: ['#5B9BFF', '#2F7BFF', '#0B4FD6'],
  capLine: '#08339B',
};

const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const LIGHT = norm([-0.52, 0.78, 0.36]);   // 光从左上前（屏幕左上）
const CAMD = norm([1, 1, 1]);              // 等距镜头方向

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.655 });
  const M = vialMeshes();
  const G = iso(0, 0, 0);

  // ── 把每件物体的三角面投影 + 定色（静态，一次算好）──
  function prep(g) {
    const front = [], back = [];
    for (const [A, B, Cc] of g.tris) {
      let n = norm(crs(sub(B, A), sub(Cc, A)));
      const c = [(A[0] + B[0] + Cc[0]) / 3, (A[1] + B[1] + Cc[1]) / 3, (A[2] + B[2] + Cc[2]) / 3];
      // 朝外：远离 Y 轴；轴上（顶/底面中心）按朝上判
      const rl = Math.hypot(c[0], c[2]);
      const outward = rl > 1e-6 ? n[0] * c[0] + n[2] * c[2] > 0 : n[1] > 0;
      if (!outward) n = [-n[0], -n[1], -n[2]];
      const k = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
      const tone = k > 0.62 ? 0 : k > 0.16 ? 1 : 2;
      const nz = n[0] * CAMD[0] + n[1] * CAMD[1] + n[2] * CAMD[2];
      const f = { p: [iso(A[0], A[1], A[2]), iso(B[0], B[1], B[2]), iso(Cc[0], Cc[1], Cc[2])], tone };
      if (g.cull && nz <= 0.02) continue;
      (nz > 0 ? front : back).push(f);
    }
    return { front, back };
  }
  const powder = prep(M.powder), stopper = prep(M.stopper), crimp = prep(M.crimp), cap = prep(M.cap);

  // ── 玻璃剪影：车削体的剪影落在 X+Z=0 的两条母线上，屏幕上就是轮廓本身 ──
  const SILK = Math.SQRT2 * Math.cos(Math.PI / 6) * u;      // 半径 → 屏幕半宽
  const sil = M.glass.profile.map(([r, y]) => ({ w: r * VIAL.sc * SILK, y: G[1] - y * VIAL.sc * u }));

  function glassPath() {
    ctx.beginPath();
    ctx.moveTo(G[0] - sil[0].w, sil[0].y);
    for (const p of sil) ctx.lineTo(G[0] - p.w, p.y);
    for (let i = sil.length - 1; i >= 0; i--) ctx.lineTo(G[0] + sil[i].w, sil[i].y);
    ctx.closePath();
  }

  // 三角面路径（按需向外膨胀，用来产生描边）
  function triPath(p, e) {
    const mx = (p[0][0] + p[1][0] + p[2][0]) / 3, my = (p[0][1] + p[1][1] + p[2][1]) / 3;
    for (let i = 0; i < 3; i++) {
      const dx = p[i][0] - mx, dy = p[i][1] - my, l = Math.hypot(dx, dy) || 1;
      const x = p[i][0] + (dx / l) * e, y = p[i][1] + (dy / l) * e;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
  }

  function fillFaces(faces, colors, line, { expand = 1.1, alpha = 1 } = {}) {
    if (!faces.length) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const f of faces) triPath(f.p, expand);
    ctx.fillStyle = line; ctx.fill();
    for (const f of faces) {
      ctx.beginPath(); triPath(f.p, 0);
      ctx.fillStyle = colors[f.tone]; ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  // ── 高光：瓶身上一条竖直的窄光，加肩部一道细线 ──
  function drawHighlights() {
    const yTop = G[1] - VIAL.bodyTop * VIAL.sc * u, yBot = G[1] - 3.0 * VIAL.sc * u;
    const halfW = VIAL.bodyR * VIAL.sc * SILK;
    const lens = (xc, hw, a) => {
      const y0 = lerp(yTop, yBot, 0.12), y1 = lerp(yTop, yBot, 0.92);
      ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = P.white;
      ctx.beginPath();
      ctx.moveTo(xc, y0);
      ctx.bezierCurveTo(xc + hw, y0 + (y1 - y0) * 0.18, xc + hw, y0 + (y1 - y0) * 0.82, xc, y1);
      ctx.bezierCurveTo(xc - hw, y0 + (y1 - y0) * 0.82, xc - hw, y0 + (y1 - y0) * 0.18, xc, y0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    lens(G[0] - halfW * 0.52, halfW * 0.16, 0.55);
    lens(G[0] + halfW * 0.56, halfW * 0.09, 0.26);
    // 瓶底一圈厚玻璃的亮边
    const ry = VIAL.bodyR * VIAL.sc * 0.707 * u, rx = halfW;
    ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = P.white; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(G[0], G[1] - 1.6 * VIAL.sc * u, rx, ry, 0, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    // 1 玻璃（远壁 + 内部底色）：剪影里分三条竖向色带，给圆柱一点体积（仍是纯色块）
    const halfW = VIAL.bodyR * VIAL.sc * SILK;
    glassPath(); ctx.fillStyle = CONFIG.glassTint; ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
    ctx.save(); glassPath(); ctx.clip();
    ctx.globalAlpha = 0.07; ctx.fillStyle = '#8FA8C4'; ctx.fillRect(G[0] + halfW * 0.34, 0, halfW, H);
    ctx.globalAlpha = 0.10; ctx.fillStyle = '#8FA8C4'; ctx.fillRect(G[0] + halfW * 0.62, 0, halfW, H);
    ctx.globalAlpha = 0.22; ctx.fillStyle = P.white; ctx.fillRect(G[0] - halfW * 0.66, 0, halfW * 0.34, H);
    ctx.restore(); ctx.globalAlpha = 1;

    // 2 粉饼 → 胶塞（都在瓶内）
    fillFaces(powder.front, C.powder, C.powderLine, { expand: 1.2 });
    fillFaces(stopper.front, C.stopper, C.stopperLine, { expand: 1.0 });

    // 3 近壁：再压一层很浅的玻璃色，粉饼就"在玻璃后面"
    glassPath(); ctx.fillStyle = CONFIG.glassTint; ctx.globalAlpha = 0.16; ctx.fill(); ctx.globalAlpha = 1;

    // 4 玻璃轮廓
    glassPath();
    ctx.strokeStyle = CONFIG.line; ctx.lineWidth = 1.7; ctx.globalAlpha = 0.8; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.globalAlpha = 1;

    // 5 铝盖 → 蓝盖
    fillFaces(crimp.front, C.crimp, C.crimpLine, { expand: 1.1 });
    fillFaces(cap.front, C.cap, C.capLine, { expand: 1.15 });

    // 6 高光
    drawHighlights();

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
