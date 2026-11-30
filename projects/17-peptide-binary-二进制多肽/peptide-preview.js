// 二进制多肽 · 静态确认页：4 种材质 + 3 种状态 + 实际画幅
import { buildModel, linkBonds, fit, drawPeptide, place } from './peptide.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { drawGlyph } from '../../core/sprites.js';
import { PALETTE as P } from '../../core/palette.js';

const model = linkBonds(buildModel());
const YAW = 0.42, TILT = 0.30;
const MAT = 'edge';                 // 默认材质（可在 A–D 里换）

function blank(cv) {
  const ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, cv.width, cv.height);
  return ctx;
}

function shot(cv, st, hFrac = 0.80) {
  const ctx = blank(cv);
  const pose = fit(model, { cx: cv.width / 2, cy: cv.height * 0.52, targetH: cv.height * hFrac, yaw: YAW, tilt: TILT });
  if (st.digitalBond) {
    drawDigitalBonds(ctx, place(model, pose), pose.scale * 0.10);
    drawPeptide(ctx, model, pose, { ...st, bond: 0 });
  } else {
    drawPeptide(ctx, model, pose, st);
  }
}

function drawDigitalBonds(ctx, placed, size) {
  const pos = new Map(placed.map(p => [p.a, p]));
  for (const b of model.bonds) {
    const A = pos.get(b.a), B = pos.get(b.b);
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    const n = Math.max(2, Math.round(L / (size * 2.6)));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      drawGlyph(ctx, (i % 2 ? '0' : '1'), P.gray, A.x + dx * k, A.y + dy * k, size * 0.9, 0.75);
    }
  }
  ctx.globalAlpha = 1;
}

// ① 四种材质
['term', 'edge', 'split', 'dot'].forEach((mat, i) => {
  shot(document.getElementById('m' + i), { solid: 1, glyph: 0, mat }, 0.86);
});

// ② 三种状态
shot(document.getElementById('v0'), { solid: 1, glyph: 0, mat: MAT }, 0.86);
shot(document.getElementById('v1'), { solid: 1, glyph: 0.55, mat: MAT }, 0.86);
shot(document.getElementById('v2'), { solid: 0, glyph: 1, grow: 1.02, digitalBond: true }, 0.86);

// ③ 实际画幅
{
  const cv = document.getElementById('scene'), ctx = blank(cv);
  const W = cv.width, H = cv.height;
  const { iso, u } = createIso(W, H, { originY: 0.80 });
  drawIsoGrid(ctx, iso, u);

  const pose = fit(model, { cx: W / 2, cy: H * 0.44, targetH: H * 0.55, yaw: YAW, tilt: TILT });
  ctx.save();
  const g = ctx.createRadialGradient(W / 2, H * 0.80, 0, W / 2, H * 0.80, W * 0.16);
  g.addColorStop(0, 'rgba(54,64,77,0.11)'); g.addColorStop(1, 'rgba(54,64,77,0)');
  ctx.fillStyle = g;
  ctx.translate(W / 2, H * 0.80); ctx.scale(1, 0.26); ctx.translate(-W / 2, -H * 0.80);
  ctx.beginPath(); ctx.arc(W / 2, H * 0.80, W * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawPeptide(ctx, model, pose, { solid: 1, glyph: 0, mat: MAT });
}
