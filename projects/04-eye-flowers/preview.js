import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { rng, TAU, gauss } from '../../core/math.js';
import { layoutGarden, drawFlower, GARDEN } from '../../core/elements/garden.js';
import { drawPetal, PETAL_BLUES } from '../../core/elements/petal.js';
import { loadEye, eyePos } from './eye.js';

const flowers = layoutGarden();
const eye = loadEye({ count: 2600 });
console.log('[preview] flowers', flowers.length, 'eye petals', eye.targets.length);

function stage(canvas) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
  return { ctx, W, H, iso, u };
}
function garden(ctx, iso, u, opts, a = 1) {
  const off = document.createElement('canvas'); off.width = ctx.canvas.width; off.height = ctx.canvas.height; const o = off.getContext('2d');
  for (const f of flowers) { const oa = f.band >= 0 ? GARDEN.outerAlpha[f.band] : 1; drawFlower(o, f, iso, u, { head: opts.head * oa, bud: opts.bud ?? 0, green: opts.green * oa }); }
  ctx.save(); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
}
// 画眼：scale = 每眼睛单位多少像素；(cx, cy) = 眼睛中心的屏幕位置
function drawEye(ctx, cx, cy, scale, lid, t = 0) {
  for (const p of eye.targets) {
    const [x, y, ang, am, sm] = eyePos(p, lid);
    drawPetal(ctx, cx + (x - eye.center[0]) * scale, cy + (y - eye.center[1]) * scale + Math.sin(t * 1.1 + p.ph) * 0.12 * scale, 0.9 * scale * p.size * sm * 1.3, ang, p.flip, p.tone, p.alpha * am);
  }
}
const EYE_W = 0.7;   // 眼睛宽度 = 画面宽 × 0.7

{ const { ctx, iso, u } = stage(document.getElementById('start')); garden(ctx, iso, u, { head: 1, green: 1 }); }
{
  const { ctx, W, H, iso, u } = stage(document.getElementById('mid'));
  garden(ctx, iso, u, { head: 0, bud: 1, green: 1 });
  const r = rng(21);
  for (let i = 0; i < 1900; i++) {
    const a = r() * TAU, rad = Math.pow(r(), 0.7);
    drawPetal(ctx, W * 0.5 + Math.cos(a) * rad * W * 0.46 + gauss(r) * 14, H * 0.34 + Math.sin(a) * rad * H * 0.2 + gauss(r) * 10, 2.4 * u * (0.7 + r() * 0.7), r() * TAU, Math.cos(r() * TAU), PETAL_BLUES[i % 4], 0.2 + r() * 0.75);
  }
}
{
  const { ctx, W, H, iso, u } = stage(document.getElementById('end'));
  garden(ctx, iso, u, { head: 0, bud: 1, green: 1 }, 0.28);
  const s = (W * EYE_W) / (eye.bbox[2] - eye.bbox[0]);
  drawEye(ctx, W * 0.5, H * 0.36, s, 1);
}
[['e1', 1], ['e2', 0.5], ['e3', 0]].forEach(([id, lid]) => {
  const c = document.getElementById(id), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  drawEye(ctx, c.width / 2, c.height * 0.52, (c.width * 0.86) / (eye.bbox[2] - eye.bbox[0]), lid);
});
window.previewReady = true;
