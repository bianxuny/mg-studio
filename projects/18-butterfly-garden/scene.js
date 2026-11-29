// 蝶舞花园 —— 画面层（静帧版：只摆花园与蝴蝶，确认构图与比例）
// 花园完全复用 core/elements/garden.js（与 02 同一套布局、密度、花尺寸）；
// 蝴蝶复用 09 的 butterfly.js，尺寸公式相同（翼展 = 药丸长 × 0.4，scale = 1.0）。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { GARDEN, layoutGarden, drawFlower } from '../../core/elements/garden.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,          // 与 06–13 同一个尺寸公式
  el: 35.26,              // 与等距地面一致的相机仰角（花园场景）
  wing: { mid: 30, amp: 28 },
  down: 0.6,
  butterfly: { X: -4, Z: -4, Y: 34 },  // 蝴蝶悬停的世界坐标：花海的上沿（画面里在花丛上缘，白底上看得清）
  halo: 0.55,             // 蝴蝶身下的白光晕（蓝蝶压在蓝花上，需要一点分离）
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const A = ACTS;

  // ── 花园：与 02 同一套数据 ──
  const flowers = layoutGarden();
  const inner = flowers.filter(f => f.band < 0);
  const ring = [0, 1, 2].map(b => ({ far: flowers.filter(f => f.band === b && f.X + f.Z < 0), near: flowers.filter(f => f.band === b && f.X + f.Z >= 0) }));
  console.log('[garden] inner', inner.length, 'ring', flowers.length - inner.length);

  const off = document.createElement('canvas'); off.width = W; off.height = H;
  const octx = off.getContext('2d');
  const band = (list, a, t) => {
    if (!list.length) return;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
    for (const fl of list) drawFlower(octx, fl, iso, u, { sway: 0.6 * Math.sin(t * 1.3 + fl.ph) });
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
  };

  // ── 蝴蝶 ──
  const k = CONFIG.pillScale * u, PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const B = loadButterfly({ seed: 17, spacing: 18, drifters: 90, hues: 'blue', mirror: true }), F = bfPetals(B);
  const sc = (PILL_LEN * CONFIG.wingspan) / B.span, PETAL = 46 * sc;
  const el = CONFIG.el * DEG, BP = CONFIG.butterfly;
  const [bx, by] = iso(BP.X, BP.Y, BP.Z);
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const wingA = t => clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(t * TAU * 2.0), 2, 82) * DEG;

  function drawButterfly(t) {
    // 淡白光晕：让蓝蝶从蓝花里分离出来（2D 平涂，不做光照）
    const R = PILL_LEN * 1.05, g = ctx.createRadialGradient(bx, by, 0, bx, by, R);
    g.addColorStop(0, `rgba(255,255,255,${CONFIG.halo})`); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, R, 0, TAU); ctx.fill();
    const items = F.list.map(it => { const q = bfPlace(it, F.rootF, { alpha: wingA(t), right: RIGHT, fwd: FWD, up: UP, s: sc, el }, {});
      return { it, q }; }).sort((p, q) => p.q.depth - q.q.depth);
    for (const { it, q } of items) drawPetal(ctx, bx + q.sx, by + q.sy, PETAL * it.size, q.ang, q.flip, it.tone, it.alpha);
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    ring.forEach((b, i) => band(b.far, GARDEN.outerAlpha[i], t));
    for (const fl of inner) drawFlower(ctx, fl, iso, u, { sway: 0.6 * Math.sin(t * 1.3 + fl.ph) });
    ring.forEach((b, i) => band(b.near, GARDEN.outerAlpha[i], t));

    drawButterfly(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render };
}
