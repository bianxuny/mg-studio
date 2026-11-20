// 分子目标形状：用户 Figma 分子 SVG（assets/molecule.json）
//  · 化学键（细长四边形）→ 由小而密的花瓣组成：沿键方向，带离散与不透明度层次（浮动感）
//  · 元素符号（Br / F / N / O / + / −）→ 保留原稿矢量，成形后淡入
//  碳骨架原色 #343A3F → 换成花瓣蓝；杂原子键保留 IBM 色（F 青 / Br 紫 / N 蓝 / O 红）
import MOL from './assets/molecule.json';
import { rng, gauss } from '../../core/math.js';

const CARBON = '#343A3F';

export function loadMolecule({ count = 700, seed = 3 } = {}) {
  const [, , vw, vh] = MOL.viewBox;
  const items = MOL.paths.map(([d, fill]) => ({ d, fill, path: new Path2D(d) }));
  // 分类：元素符号 = 含曲线，或较长路径且不是碳骨架色
  for (const it of items) it.label = /C/.test(it.d) || (it.d.length > 120 && it.fill !== CARBON);

  // 在 SVG 坐标里采样每根键的内部点（isPointInPath）
  const c = document.createElement('canvas'); c.width = 4; c.height = 4; const x = c.getContext('2d');
  const r = rng(seed);
  const bonds = items.filter(i => !i.label).map(it => {
    // 正确解析 M/L/H/V（H、V 只有一个数），求包围盒
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0;
    for (const [, cmd, args] of it.d.matchAll(/([MLHVZ])([^MLHVZ]*)/g)) {
      const n = (args.match(/-?\d*\.?\d+/g) || []).map(Number);
      if (cmd === 'H') cx = n[n.length - 1]; else if (cmd === 'V') cy = n[n.length - 1];
      else if (cmd !== 'Z') { cx = n[n.length - 2]; cy = n[n.length - 1]; } else continue;
      x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
    }
    const pts = [];
    for (let k = 0; k < 4000 && pts.length < 400; k++) {
      const px = x0 + r() * (x1 - x0), py = y0 + r() * (y1 - y0);
      if (x.isPointInPath(it.path, px, py)) pts.push([px, py]);
    }
    // 主轴方向（协方差）= 键的方向；面积 ∝ 点数比例
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const [px, py] of pts) { sxx += (px - mx) ** 2; syy += (py - my) ** 2; sxy += (px - mx) * (py - my); }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const area = ((x1 - x0) * (y1 - y0)) * (pts.length / 4000 > 0 ? 1 : 0);
    return { ...it, pts, ang, cx: mx, cy: my, area: Math.max(1, pts.length) };
  });

  // 花瓣数按面积分配：小而密；一部分沿键附近离散漂开（越远越淡越小），营造浮动、不那么「具体」的感觉
  const total = bonds.reduce((a, b) => a + b.area, 0);
  const targets = [];
  for (const b of bonds) {
    const n = Math.max(3, Math.round((count * b.area) / total));
    const nx = -Math.sin(b.ang), ny = Math.cos(b.ang);           // 键的法线方向
    for (let i = 0; i < n; i++) {
      const [px, py] = b.pts[Math.floor(r() * b.pts.length)];
      // 离散：70% 贴着键（小抖动），25% 稍微漂开，5% 远一点的游离花瓣
      const v = r(), spread = v < 0.7 ? 0.35 : v < 0.95 ? 1.4 : 3.2;
      const off = gauss(r) * spread, along = gauss(r) * spread * 0.5;
      const dist = Math.abs(off) / 3.2;
      targets.push({
        bx: px, by: py,   // 键上的落点（收紧时向这里靠）
        x: px + nx * off + Math.cos(b.ang) * along, y: py + ny * off + Math.sin(b.ang) * along,
        angle: b.ang + Math.PI / 2 + (r() < 0.5 ? 1 : -1) * (0.3 + r() * 0.4) + gauss(r) * 0.25,
        color: b.fill === CARBON ? null : b.fill,   // null = 用花瓣蓝
        // 不透明度层次：贴键的实、漂开的虚；再叠一层随机前后景
        alpha: Math.max(0.12, (v < 0.7 ? 0.55 + r() * 0.45 : v < 0.95 ? 0.3 + r() * 0.35 : 0.12 + r() * 0.2) * (1 - 0.3 * dist)),
        size: (v < 0.7 ? 0.8 + r() * 0.4 : 0.55 + r() * 0.4),
        flip: 0.35 + r() * 0.65, ph: r() * Math.PI * 2, z: r(),
        bond: b,
      });
    }
  }
  targets.sort((a, b) => a.alpha - b.alpha);   // 淡的先画（在后面），实的后画（在前面）
  const labels = items.filter(i => i.label);
  // 分子包围盒（含元素符号）→ 用于和花园宽度对齐
  const xs = targets.map(t => t.x), ys = targets.map(t => t.y);
  const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { targets, labels, bbox, center: [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2], viewBox: [vw, vh] };
}
