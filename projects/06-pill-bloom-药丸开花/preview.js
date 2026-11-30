import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { rng, lerp } from '../../core/math.js';
import { loadPillSprite, drawPill } from '../../core/elements/pill.js';
import { sampleCapsule, project, drawTulipAlong } from '../../core/elements/capsule-surface.js';

const sprite = await loadPillSprite();
const W = 1080, H = 1244;
const PILL_W = 0.7;                     // 药丸宽 = 画面宽 × 0.7
const k = (W * PILL_W) / 36.5;          // 每 Figma 单位像素（药丸外接宽 36.5）
const C = [W / 2, H * 0.45];            // 药丸中心

const VARIANTS = {
  b1: { minD: 1.55, size: 0.125, density: n => { let d = lerp(0.1, 1, Math.pow(1 - Math.abs(n.nz), 0.9)); if (n.ny < -0.35) d *= 0.65; return d; } },
  b2: { minD: 1.65, size: 0.125, density: () => 1 },
  b3: { minD: 3.2, size: 0.155, density: () => 1 },
};

function flowersFor(v, seed = 5) {
  const r = rng(seed + 100);
  return sampleCapsule({ minD: v.minD, density: v.density, seed }).map(p => {
    const q = r();
    return { ...p, o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1, s: 0.72 + r() * 0.28, bend: Math.round((r() - 0.5) * 6) / 5,
      stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)], tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0 };
  });
}

function scene(ctx, v) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
  const fl = flowersFor(v).sort((a, b) => a.z - b.z);              // 后 → 前
  const draw = (c, f) => { const s = project(f, C, k); drawTulipAlong(c, f, s.x, s.y, s.ang, s.f, v.size * k * f.s); };
  // 背面的花：先画到离屏层，整体略淡（远淡近实），再被药丸挡住根部
  const off = document.createElement('canvas'); off.width = W; off.height = H; const o = off.getContext('2d');
  for (const f of fl) if (f.z < 0) draw(o, f);
  ctx.globalAlpha = 0.72; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1;
  drawPill(ctx, sprite, C[0], C[1], k);
  for (const f of fl) if (f.z >= 0) draw(ctx, f);
  return fl.length;
}

const counts = {};
for (const id of ['b1', 'b2', 'b3']) counts[id] = scene(document.getElementById(id).getContext('2d'), VARIANTS[id]);
console.log('[preview] flowers', JSON.stringify(counts), 'k', k.toFixed(1));

// 局部放大（B1）
const full = document.createElement('canvas'); full.width = W; full.height = H; scene(full.getContext('2d'), VARIANTS.b1);
const zoom = (id, cx, cy, z) => {
  const c = document.getElementById(id), x = c.getContext('2d'), sw = c.width / z, sh = c.height / z;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high'; x.drawImage(full, cx - sw / 2, cy - sh / 2, sw, sh, 0, 0, c.width, c.height);
};
zoom('z1', C[0] - 40, C[1] - 6.3 * k - 20, 2.2);   // 上沿
zoom('z2', C[0] + 17 * k, C[1] + 2.5 * k, 2.2);    // 右端
zoom('z3', C[0] - 6 * k, C[1] + 1 * k, 2.2);       // 正面
window.previewReady = true;
