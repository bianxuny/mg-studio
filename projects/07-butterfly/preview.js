import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { DEG } from '../../core/math.js';
import { loadPillSprite, drawPill } from '../../core/elements/pill.js';
import { project } from '../../core/elements/capsule-surface.js';
import { loadButterfly, drawButterfly } from './butterfly.js';

const B = loadButterfly({ count: 900 });
const sprite = await loadPillSprite({ digits: false });
console.log('[preview] petals', B.wings.reduce((a, w) => a + w.length, 0), 'span', B.span.toFixed(0));

// ① 放大三态
[0, 40, 72].forEach((deg, i) => {
  const c = document.getElementById(`b${i}`), ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  const s = (c.width * 0.82) / B.span;
  drawButterfly(ctx, B, { x: c.width / 2, y: c.height * 0.5 + (B.bodyBottom - B.hinge[1]) * s, s, phi: deg * DEG });
});

// ② 实际场景（与 06 完全一致的药丸位置 / 尺寸）
const W = 1080, H = 1244, { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
const C = iso(0, 36, 0), k = 0.95 * u;
const PILL_LEN = 36.74 * k;                                // 药丸长度（像素）
const S = (PILL_LEN * 0.6) / B.span;                       // 翼展 = 药丸长 × 3/5
const top = project({ t: 4.5, y: 6.3, z: 0, nt: 0, ny: 1, nz: 0 }, C, k);   // 药丸上沿一点（右偏中间，避开接缝）
const along = 8 * DEG;                                    // 药丸轴线倾角 → 蝴蝶随表面倾斜

function scene(id, fn) {
  const c = document.getElementById(id), ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
  drawPill(ctx, sprite, C[0], C[1], k); fn(ctx);
  return c;
}
const land = (phi, lift = 0) => ctx => drawButterfly(ctx, B, { x: top.x, y: top.y - lift, s: S, rot: along, phi: phi * DEG });
scene('s1', ctx => drawButterfly(ctx, B, { x: C[0] + PILL_LEN * 0.55, y: C[1] - PILL_LEN * 0.62, s: S, rot: 14 * DEG, phi: 28 * DEG }));
const s2 = scene('s2', land(0));
const s3 = scene('s3', land(42));
// 局部放大
const zoom = (id, src, cx, cy, z) => { const c = document.getElementById(id), x = c.getContext('2d'), sw = c.width / z; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, cx - sw / 2, cy - sw / 2, sw, sw, 0, 0, c.width, c.height); };
zoom('z1', s2, top.x - 10, top.y - 40, 3.2);
zoom('z2', s3, top.x - 10, top.y - 40, 3.2);
zoom('z3', s2, C[0], C[1] - 25, 2.3);
window.previewReady = true;
