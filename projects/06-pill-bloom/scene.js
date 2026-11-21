// 药丸开花 —— 画面层
// 药丸 = 01 的 Figma 原件（同尺寸同位置）；郁金香沿表皮法线生长（B1 轮廓茂密）；花瓣脱落后绕药丸回旋
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, backOut, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { loadPillSprite, drawPill } from '../../core/elements/pill.js';
import { drawPetal, petalTones, PETAL_BLUES } from '../../core/elements/petal.js';
import { tulipShapes } from '../../core/elements/tulip.js';
import { CAPSULE, sampleCapsule, project } from '../../core/elements/capsule-surface.js';

export const CONFIG = {
  pillScale: 0.95,        // 同 01（每设计单位 0.95 个 Figma 单位）
  minD: 1.75,             // 花之间的最小间距（Figma 单位）
  flowerSize: 0.15,       // 花相对药丸的大小
  backAlpha: 0.72,        // 背面的花整体不透明度（远淡近实）
  petalsPer: 12,          // 每朵花脱落的花瓣数
  orbit: [1.25, 3.6],     // 回旋半径范围（× 药丸半长）；越靠里越密
  orbitFlat: 0.36,        // 回旋椭圆的扁度（等距视角）
  orbitLayer: 1.0,        // 回旋上下起伏（× 药丸半长）
  petalGrow: 2.1,         // 花瓣飞起后放大倍数（越靠近镜头越大，看得清翻滚）
  leafBits: 3,            // 每朵花的茎叶消散时碎出的绿色小叶片数
};
// B1：轮廓边缘密、正对镜头的一面疏、底面再减 35%
const density = n => { let d = lerp(0.1, 1, Math.pow(1 - Math.abs(n.nz), 0.9)); if (n.ny < -0.35) d *= 0.65; return d; };

const cache = new Map();
function shape(o, bend, stem, tone) {
  const key = `${o}|${bend}|${stem}|${tone}`;
  if (!cache.has(key)) {
    const T = tulipShapes(o, { bend, stem, tone }), groups = {};
    for (const p of T.parts) (groups[p.layer] ||= []).push({ ...p, path: new Path2D(p.d) });
    cache.set(key, { ...T, groups });
  }
  return cache.get(key);
}

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const sprite = await loadPillSprite({ digits: false });   // 06：药丸里不要 0/1
  const k = CONFIG.pillScale * u;                       // 每 Figma 单位像素（同 01）
  const C = iso(0, 36, 0);                              // 01 的药丸位置
  const half = (CAPSULE.Lc / 2 + CAPSULE.r) * k;        // 药丸半长（像素）

  // ── 花：表皮撒点（B1）+ 生长 / 脱落时刻（都从左到右）──
  const r = rng(105);
  const span = CAPSULE.Lc + 2 * CAPSULE.r;
  const flowers = sampleCapsule({ minD: CONFIG.minD, density, seed: 5 }).map(p => {
    const q = r(), ax = (p.t + span / 2) / span;
    return { ...p, ax, o: q < 0.15 ? 0 : q < 0.45 ? 0.5 : 1, s: 0.72 + r() * 0.28, bend: Math.round((r() - 0.5) * 6) / 5,
      stem: [0.8, 0.9, 1.0][Math.floor(r() * 3)], tone: r() < 0.2 ? 1 : r() < 0.25 ? -1 : 0, ph: r() * TAU,
      tg: ACTS.生长 + 2.2 * ax + r() * 0.35, td: ACTS.脱落 + 1.1 * ax + r() * 0.2 };
  }).sort((a, b) => a.z - b.z);
  // 每朵花在屏幕上的固定姿态
  for (const f of flowers) {
    const s = project(f, C, k), sh = shape(1, f.bend, f.stem, f.tone);
    Object.assign(f, { sx: s.x, sy: s.y, rot: s.ang + Math.PI / 2, kt: CONFIG.flowerSize * k * f.s, fy: lerp(0.42, 1, s.f), gx: sh.ground[0], gy: sh.ground[1], L: sh.L });
    // 花头中心（局部 (0, -5)）→ 屏幕，用于花瓣出发点
    const dx = f.kt * (0 - f.gx), dy = f.kt * f.fy * (-5 - f.gy), c = Math.cos(f.rot), sn = Math.sin(f.rot);
    f.hx = f.sx + c * dx - sn * dy; f.hy = f.sy + sn * dx + c * dy;
    f.nx = Math.cos(s.ang); f.ny = Math.sin(s.ang);
  }
  const rv = rng(211);   // 消散时刻（单独的随机序列，不影响花的布局）
  for (const f of flowers) f.tv = ACTS.消散 + 1.3 * f.ax + rv() * 0.25;
  console.log('[pill-bloom] flowers', flowers.length);

  // ── 花瓣：每朵花 petalsPer 片，脱落 → 顺着法线飞出 → 汇入绕药丸的回旋 ──
  const R2 = rng(77), [r0, r1] = CONFIG.orbit;
  const petals = [];
  const GREENS = [petalTones('#00CE70'), petalTones('#00B260')];
  for (const f of flowers) for (let j = 0; j < CONFIG.petalsPer + CONFIG.leafBits; j++) {
    const rf = r0 + Math.pow(R2(), 1.5) * (r1 - r0), leaf = j >= CONFIG.petalsPer;
    petals.push({
      f, leaf, td: leaf ? f.tv + (j - CONFIG.petalsPer) * 0.06 : f.td + j * 0.025, rf,
      sx: leaf ? (f.sx + f.hx) / 2 : f.hx, sy: leaf ? (f.sy + f.hy) / 2 : f.hy,   // 花瓣从花头出发，叶片从茎中段出发
      ang0: Math.atan2((f.hy - C[1]) / CONFIG.orbitFlat, f.hx - C[0]) + (R2() - 0.5) * TAU * 0.8,
      w: 1.15 / Math.sqrt(rf / r0), roll: (R2() - 0.5) * 0.4,
      lay: (R2() - 0.5) * 2 * CONFIG.orbitLayer * half, layF: 0.5 + R2() * 0.7,
      v: (0.5 + R2()) * half * 0.6, spread: (R2() - 0.5) * 1.2,
      spin: (R2() - 0.5) * 7, flipF: 3 + R2() * 4, ph: R2() * TAU, a: 0.65 + R2() * 0.35,
      len: f.kt * (5.6 + R2() * 2.6) * (leaf ? 0.7 : 1), wob: (R2() - 0.5) * 1.2, tones: leaf ? GREENS[j % 2] : PETAL_BLUES[Math.floor(R2() * PETAL_BLUES.length)],
    });
  }
  function petalState(p, t) {
    const e = t - p.td; if (e <= 0) return null;
    const f = p.f, ca = Math.cos(p.spread), sa = Math.sin(p.spread);
    const dx = f.nx * ca - f.ny * sa, dy = f.nx * sa + f.ny * ca;            // 顺着法线、略微散开
    const go = 1 - Math.exp(-e * 1.8);
    const fx = p.sx + dx * p.v * go, fy = p.sy + dy * p.v * go - 6 * e * e;  // 先飞出，再被风托起
    const grow = 1 + 0.12 * ss(clamp((t - ACTS.飞舞) / 4));                  // 回旋越转越开
    const th = p.ang0 + p.w * e, R = p.rf * half * grow;
    let ox = R * Math.cos(th), oy = R * CONFIG.orbitFlat * Math.sin(th) + p.lay * Math.cos(e * p.layF + p.ph);
    const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
    [ox, oy] = [ox * cr - oy * sr, ox * sr + oy * cr];
    const kb = ss(clamp(e / 1.7));
    const x = lerp(fx, C[0] + ox, kb), y = lerp(fy, C[1] + oy, kb);
    const depth = Math.sin(th);
    const front = kb < 0.5 ? f.z >= 0 : depth > 0;
    const alpha = p.a * ss(clamp(e / (p.leaf ? 0.4 : 0.12))) * lerp(1, 0.55 + 0.45 * (depth + 1) / 2, kb) * (p.leaf ? 0.85 : 1);
    // 回旋中花瓣顺着轨道方向（切线）飘，带一点摆动；飞出时自由翻滚
    const tang = Math.atan2(R * CONFIG.orbitFlat * Math.cos(th), -R * Math.sin(th)) + p.roll + Math.PI / 2;
    const ang = lerp(p.spin * e + p.ph, tang + p.wob + 0.4 * Math.sin(e * 2 + p.ph), kb);
    return { x, y, front, alpha, size: p.len * lerp(1, CONFIG.petalGrow * (0.75 + 0.25 * (depth + 1) / 2), kb), ang, flip: Math.cos(e * p.flipF + p.ph) };
  }

  // ── 画一朵：生长（茎沿法线长出 → 叶 → 花苞 → 微开）· 脱落后只剩茎叶 · 回旋开始后茎叶消散 ──
  function tulip(c, f, t) {
    const e = t - f.tg; if (e <= 0) return;
    const oNow = Math.round(lerp(0, f.o, ss(clamp((e - 0.55) / 0.45))) * 20) / 20;
    const sh = shape(oNow, f.bend, f.stem, f.tone), L = f.L;
    const headA = 1 - ss(clamp((t - f.td) / 0.15));
    const gv = ss(clamp((t - f.tv) / 0.9)), greenA = 1 - gv;                 // 消散：变淡、收短、沿法线飘离
    if (greenA <= 0.004 && headA <= 0.004) return;
    const ed = t - f.td, kick = ed > 0 ? 7 * Math.exp(-ed * 3) * Math.sin(ed * 9) : 0;      // 花瓣离开时茎轻轻弹一下
    const sway = 1.2 * Math.sin(t * 1.4 + f.ph) * clamp(e - 0.9) + kick;
    const drift = 9 * f.kt * gv;
    c.save(); c.translate(f.sx + f.nx * drift, f.sy + f.ny * drift); c.rotate(f.rot + sway * DEG); c.scale(f.kt * (1 - 0.25 * gv), f.kt * f.fy * (1 - 0.55 * gv)); c.translate(-f.gx, -f.gy);
    const fill = (g, a = 1) => { for (const p of sh.groups[g] || []) {
      if (p.stroke) { c.globalAlpha = a * (p.opacity ?? 1); c.strokeStyle = p.stroke; c.lineWidth = p.width; c.lineCap = 'round'; c.stroke(p.path); }
      else { c.globalAlpha = a; c.fillStyle = p.fill; c.fill(p.path); } } };
    const scaled = (g, k2, ox, oy) => { if (k2 <= 0.01) return; c.save(); c.translate(ox, oy); c.scale(k2, k2); c.translate(-ox, -oy); fill(g, greenA); c.restore(); };
    const stemK = ss(clamp(e / 0.42));
    scaled('leafL', backOut(clamp((e - 0.2) / 0.36)), ...sh.leafL);
    c.save(); c.beginPath(); c.rect(-12, L * (1 - stemK) - 0.2, 24, L * stemK + 1); c.clip(); fill('stem', greenA); c.restore();
    scaled('leafR', backOut(clamp((e - 0.3) / 0.36)), ...sh.leafR);
    const headK = backOut(clamp((e - 0.36) / 0.36));
    if (headK > 0.01 && headA > 0.004) {
      c.save(); c.translate(0, L * (1 - stemK)); c.scale(headK, headK);
      for (const g of ['inner', 'back', 'sideL', 'sideR', 'front']) fill(g, headA);
      c.restore();
    }
    c.restore(); c.globalAlpha = 1;
  }

  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  function petalsLayer(t, front) {
    for (const p of petals) {
      const s = petalState(p, t); if (!s || s.front !== front) continue;
      drawPetal(ctx, s.x, s.y, s.size, s.ang, s.flip, p.tones, s.alpha);
    }
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    // 背面的花（被药丸挡住根部）
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H);
    for (const f of flowers) if (f.z < 0) tulip(octx, f, t);
    ctx.globalAlpha = CONFIG.backAlpha; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1;
    petalsLayer(t, false);
    drawPill(ctx, sprite, C[0], C[1], k);
    for (const f of flowers) if (f.z >= 0) tulip(ctx, f, t);
    petalsLayer(t, true);
    ctx.globalAlpha = 1;
  }
  return { render };
}
