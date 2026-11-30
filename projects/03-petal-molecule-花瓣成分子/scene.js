// 花瓣成分子 —— 画面层
// 花园 = 02 同款（garden.js）；花瓣 = petal.js；分子 = 用户 SVG 采样（molecule.js），浮动、离散、分层不透明度、无元素符号
import { ACTS, WIND } from './timeline.js';
import { rng, clamp, lerp, ss, inOut, TAU } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { layoutGarden, drawFlower, shape, GARDEN } from '../../core/elements/garden.js';
import { drawPetal, petalTones, PETAL_BLUES } from '../../core/elements/petal.js';
import { loadMolecule } from './molecule.js';

export const CONFIG = {
  petals: 2000,       // 组成分子的花瓣数
  molWidth: 0.68,     // 分子宽度 = 茎叶区宽度 × 0.68
  molLift: 8,         // 分子底部高出茎叶顶端（设计单位）
  gardenDim: 0.28,    // 成形后花园的不透明度
  glow: 0.55,         // 分子背后光晕强度
  swirl: [0.36, 0.12],// 回旋椭圆半径（画面宽 / 高的比例）
};

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const flowers = layoutGarden();
  const mol = loadMolecule({ count: CONFIG.petals });

  // ── 分子定位：茎叶区宽 68%，悬在茎叶上方（放不下时整体下沉，顶部留 5%）──
  const L = GARDEN.inner, [xl] = iso(-L, 0, L), [xr] = iso(L, 0, -L), [, yTop] = iso(-L, 0, -L);
  const stemTop = yTop - 12 * u, [x0, y0, x1, y1] = mol.bbox;
  const s = ((xr - xl) * CONFIG.molWidth) / (x1 - x0), left = (xl + xr) / 2 - ((x1 - x0) * s) / 2;
  let bottom = stemTop - CONFIG.molLift * u;
  if (bottom - (y1 - y0) * s < H * 0.05) bottom = H * 0.05 + (y1 - y0) * s;
  const toS = (x, y) => [left + (x - x0) * s, bottom - (y1 - y) * s];
  const [Cx, Cy] = toS(...mol.center);

  // ── 风：每朵花的到达时刻（对 GSAP wind 采样器二分），花瓣在弯腰最低点脱离 ──
  const xs = flowers.map(f => iso(f.X, 0, f.Z)[0]), xMin = Math.min(...xs), xMax = Math.max(...xs), wr = rng(57);
  flowers.forEach((f, i) => {
    const target = (xs[i] - xMin) / (xMax - xMin);
    let a = ACTS.起风, b = ACTS.起风 + 1.2;
    for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (F.wind(m) < target) a = m; else b = m; }
    f.tw = (a + b) / 2 + (wr() - 0.5) * 0.08;
    f.wk = (0.8 + wr() * 0.4) * (f.ring ? 0.8 : 1);
    f.detach = f.tw + 0.2 + wr() * 0.06;
  });

  // ── 花瓣：从花头出发 → 随风飞 → 顺时针回旋 → 顺时针依次收拢到分子键上 ──
  const R = rng(77);
  const byDetach = flowers.slice().sort((a, b) => a.detach - b.detach);
  const tg = mol.targets.slice().sort((a, b) => a.x - b.x);        // 左边的花 → 分子左边，回旋后再打散
  const [RX, RY] = [W * CONFIG.swirl[0], H * CONFIG.swirl[1]];
  const petals = tg.map((t, i) => {
    const f = byDetach[Math.min(byDetach.length - 1, Math.floor((i / tg.length) * byDetach.length))];
    const sh = shape(f.o, f.bend, f.stem, f.tone), k = GARDEN.flowerScale * u * f.s, [fx, fy] = iso(f.X, 0, f.Z);
    const hx = fx - sh.ground[0] * k + (R() - 0.5) * 3 * k, hy = fy + (-5 - sh.ground[1]) * k + (R() - 0.5) * 4 * k;
    const [tx, ty] = toS(t.x, t.y), [bx, by] = toS(t.bx, t.by);
    const rf = 0.3 + Math.pow(R(), 0.6) * 0.85;
    const phi = Math.atan2(t.y - mol.center[1], t.x - mol.center[0]);
    const order = (((phi - Math.PI) % TAU) + TAU) % TAU / TAU;     // 从左侧开始顺时针
    return {
      t, f, hx, hy, tx, ty, bx, by, rf, phi,
      // 回旋相位在整圈上散开（否则所有花瓣挤成一团）；上下再错开一层厚度 → 漫天
      ang0: Math.atan2((hy - Cy) / RY, (hx - Cx) / RX) + (R() - 0.5) * TAU * 0.85, w: 1.35 / Math.sqrt(rf),
      lay: (R() - 0.5) * H * 0.16, layF: 0.6 + R() * 0.8,
      vx: (0.22 + R() * 0.2) * W, vy: (0.1 + R() * 0.12) * H,
      spin: (R() - 0.5) * 8, flipF: 3 + R() * 4, ph: R() * TAU, a: 0.65 + R() * 0.3,
      g0: ACTS.凝聚 + order * 1.0 + R() * 0.25, gd: 1.3,
      blue: PETAL_BLUES[Math.floor(t.z * PETAL_BLUES.length)], tone: t.color ? petalTones(t.color) : null,
    };
  });

  // 外圈半透明 + 成形后整体变淡：先画到离屏层，再整体降不透明度（避免交叠处透出深色）
  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  function garden(t) {
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
    for (const f of flowers) {
      const ew = t - f.tw;
      const gust = ew > 0 ? WIND.lean * f.wk * Math.exp(-ew * WIND.damp) * Math.sin(ew * WIND.spring) : 0;
      const head = 1 - ss(clamp((t - f.detach) / 0.18)), oa = f.band >= 0 ? GARDEN.outerAlpha[f.band] : 1;
      drawFlower(octx, f, iso, u, { head: head * oa, bud: 1 - head, green: oa, sway: 0.6 * Math.sin(t * 1.3 + f.ph) + gust });
    }
    ctx.save(); ctx.globalAlpha = lerp(1, CONFIG.gardenDim, S.dim); ctx.drawImage(off, 0, 0); ctx.restore(); ctx.globalAlpha = 1;
  }

  function glow() {
    if (S.glow <= 0.004) return;
    const g = ctx.createRadialGradient(Cx, Cy, 0, Cx, Cy, W * 0.55);
    g.addColorStop(0, `rgba(208,226,255,${CONFIG.glow * S.glow})`); g.addColorStop(0.55, `rgba(237,245,255,${0.5 * CONFIG.glow * S.glow})`); g.addColorStop(1, 'rgba(237,245,255,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function petalsLayer(t) {
    const br = 1 + 0.035 * S.breath, tight = 0.45 * S.tight;
    const env = Math.sin(Math.PI * S.shimmer), wave = Math.PI + S.shimmer * TAU;
    for (const p of petals) {
      const e = t - p.f.detach; if (e <= 0) continue;
      // 随风飞
      const ax = p.hx + p.vx * e, ay = p.hy - p.vy * e + 0.04 * H * e * e + Math.sin(e * 6 + p.ph) * 6 * u;
      // 回旋（屏幕 y 向下，角度增大 = 顺时针）
      const th = p.ang0 + p.w * e;
      const sx = Cx + RX * p.rf * Math.cos(th), sy = Cy + RY * p.rf * Math.sin(th) + p.lay * Math.cos(e * p.layF + p.ph);
      const kb = ss(clamp(e / 1.8));
      const fx = lerp(ax, sx, kb), fy = lerp(ay, sy, kb);
      // 收拢：从回旋位置螺旋落到键上（收紧时更贴近键）
      const kg = inOut(clamp((t - p.g0) / p.gd));
      let tx = lerp(p.tx, p.bx, tight), ty = lerp(p.ty, p.by, tight);
      tx = Cx + (tx - Cx) * br; ty = Cy + (ty - Cy) * br;
      const bob = (Math.sin(t * 1.1 + p.ph) * 0.22 * s + Math.sin(t * 0.8) * 1.2 * u) * kg;
      const x = tx + (fx - tx) * (1 - kg), y = ty + (fy - ty) * (1 - kg) + bob;
      // 姿态：飞行中翻滚，到位后贴合键方向
      const ang = lerp(p.t.angle + Math.PI * 0.5 + p.spin * e, p.t.angle, kg);
      const flip = lerp(Math.cos(e * p.flipF + p.ph), p.t.flip, kg);
      const depth = 0.55 + 0.45 * (Math.sin(th) + 1) / 2;                 // 回旋后半圈（远处）更淡
      let alpha = lerp(p.a * lerp(1, depth, kb), p.t.alpha, kg) * ss(clamp(e / 0.12));
      let size = 0.75 * s * p.t.size * lerp(1.9, 1.1, kg);   // 飞行时大一些，看得清翻滚
      if (env > 0) {   // 聚焦：一道光沿分子顺时针走一圈
        let d = (p.phi - wave) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
        const b = Math.exp(-((d / 0.45) ** 2)) * env;
        alpha = Math.min(1, alpha + 0.55 * b); size *= 1 + 0.3 * b;
      }
      if (p.tone) {     // 杂原子键：靠近时由花瓣蓝渐变成 IBM 色
        const kc = ss(clamp((kg - 0.4) / 0.6));
        if (kc < 1) drawPetal(ctx, x, y, size, ang, flip, p.blue, alpha * (1 - kc));
        if (kc > 0) drawPetal(ctx, x, y, size, ang, flip, p.tone, alpha * kc);
      } else drawPetal(ctx, x, y, size, ang, flip, p.blue, alpha);
    }
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    garden(t);
    glow();
    petalsLayer(t);
    ctx.globalAlpha = 1;
  }
  return { render };
}
