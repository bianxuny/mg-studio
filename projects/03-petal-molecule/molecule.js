// 分子目标形状：用户 Figma 分子 SVG（assets/molecule.json）
//  · 化学键（细长四边形）→ 由花瓣铺满：沿键方向排布，鱼鳞般重叠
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

  // 花瓣数按面积分配，挑互相不太挤的点
  const total = bonds.reduce((a, b) => a + b.area, 0);
  const targets = [];
  for (const b of bonds) {
    const n = Math.max(2, Math.round((count * b.area) / total));
    const pool = b.pts.slice().sort(() => r() - 0.5), picked = [];
    const minD = 0.55;
    for (const p of pool) {
      if (picked.length >= n) break;
      if (picked.every(q => (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 > minD * minD)) picked.push(p);
    }
    for (const [px, py] of picked) {
      targets.push({
        x: px, y: py,
        // 花瓣沿键方向（再转 90°：花瓣「朝上」是 -y）+ 交错的鱼鳞倾角
        angle: b.ang + Math.PI / 2 + (r() < 0.5 ? 1 : -1) * (0.35 + r() * 0.25) + gauss(r) * 0.08,
        color: b.fill === CARBON ? null : b.fill,   // null = 用花瓣蓝
        bond: b,
      });
    }
  }
  const labels = items.filter(i => i.label);
  // 分子中心（用于屏幕定位）
  const all = targets.concat(labels.map(l => ({ x: 0, y: 0 })).slice(0, 0));
  const xs = targets.map(t => t.x), ys = targets.map(t => t.y);
  const center = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  return { targets, labels, center, viewBox: [vw, vh] };
}
