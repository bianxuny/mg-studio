// 药物发现 → 成药 · 静态稿：只用 01 的 Figma 药丸原件，用「整列」和「循环」表达，地面同 01
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPill } from '../../core/elements/pill.js';

// 世界坐标换算：D = X−Z（屏幕横向），S = X+Z（屏幕纵向，越大越靠近镜头）
const DS = (D, S) => [(S + D) / 2, (S - D) / 2];

// 阶段布局（从远到近 = 从上到下）：海量筛选整列 → 迭代循环 → 逐步淘汰的整列 → 成药
export const STAGES = {
  array1: { cols: 13, rows: 7, dD: 13, dS: 10, S0: -165 },      // 91 颗：海量化合物
  loop:   { n: 22, rD: 46, rS: 17, Sc: -72 },                   // 22 颗：设计 → 合成 → 测试 → 分析 的循环（∞）
  array2: { cols: 9, rows: 4, dD: 13, dS: 10, S0: -38 },        // 36 颗：初筛后
  array3: { cols: 5, rows: 2, dD: 13, dS: 10, S0: 12 },         // 10 颗：临床阶段
  final:  { S: 62, k: 0.7 },                                    // 1 颗：成药
  k: 0.24,                                                      // 列阵里每颗药丸相对 Figma 原尺寸的比例
};

export function pillList() {
  const L = [];
  const arr = ({ cols, rows, dD, dS, S0 }, stage) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) L.push({ stage, D: (c - (cols - 1) / 2) * dD, S: S0 + r * dS, k: STAGES.k, Y: 3, rot: 0 });
  };
  arr(STAGES.array1, 1);
  { const { n, rD, rS, Sc } = STAGES.loop;
    for (let i = 0; i < n; i++) {
      const s = (i / n) * Math.PI * 2, D = rD * Math.cos(s), S = Sc + rS * Math.sin(2 * s);
      L.push({ stage: 2, D, S, k: STAGES.k, Y: 3, tan: [-rD * Math.sin(s), 2 * rS * Math.cos(2 * s)] });   // 切线（用于让药丸顺着环排）
    } }
  arr(STAGES.array2, 3);
  arr(STAGES.array3, 4);
  L.push({ stage: 5, D: 0, S: STAGES.final.S, k: STAGES.final.k, Y: 9, rot: 0 });
  return L.sort((a, b) => a.S - b.S);   // 远 → 近，保证遮挡
}

// view：缩放 z，围绕屏幕点 (fx, fy)
export function render(ctx, W, H, sprite, { z = 1, fx = W / 2, fy = H / 2 } = {}) {
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.translate(fx, fy); ctx.scale(z, z); ctx.translate(-fx, -fy);
  drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
  for (const p of pillList()) {
    const [X, Z] = DS(p.D, p.S), [x, y] = iso(X, p.Y, Z);
    let rot = p.rot || 0;
    if (p.tan) { const [dD, dS] = p.tan; rot = Math.atan2(0.5 * dS * u, 0.866 * dD * u) + (8 * Math.PI) / 180; if (Math.cos(rot) < 0) rot += Math.PI; }   // 沿环切线；不倒置
    drawPill(ctx, sprite, x, y, p.k * u, rot);   // p.k：药丸相对 Figma 原尺寸的比例（01 里是 0.95）
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
