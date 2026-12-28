// 肺 —— 装进胸廓里的两叶器官
//
// 做法和肋骨一致：按高度取横向截面、截面之间 loft 成三角面；截面尺寸跟着胸廓的
// 内轮廓走（`buildHull` 给出每个高度的半宽与前后范围），留一圈余量，所以肺是
// "贴着肋骨长在腔里"，不会穿出骨头。
// 只做 Canvas 2D 平涂：落笔仍是按面朝向分三档 + 描边，只是换成暖色系，和骨头分开。
import { lerp, TAU } from '../../core/math.js';
import { fromBody } from '../../core/elements/boneframe.js';
import { buildHull } from '../../core/elements/vine.js';

export const LUNG = {
  gap: 2.4,        // 两肺之间的纵隔半宽（体坐标）
  margin: 1.0,     // 离肋骨内壁的余量
  topPad: 3.0,     // 肺尖比胸廓顶端低多少（世界单位）
  bottom: 0.42,    // 肺底落在胸廓高度的哪个比例（0 = 底，1 = 顶）
  sides: 26,       // 纵向切几段
  ring: 12,        // 每圈切几个点
  asym: 0.94,      // 一侧比另一侧小一点（轻微不对称，避免太对称）
};

export function lungMesh(ribGroups) {
  const hull = buildHull(ribGroups);

  let yBot = Infinity, yTop = -Infinity;
  for (const g of ribGroups) for (const t of g.tris) for (const p of t) {
    if (p[1] < yBot) yBot = p[1];
    if (p[1] > yTop) yTop = p[1];
  }
  const top = yTop - LUNG.topPad;
  const bot = yBot + (yTop - yBot) * LUNG.bottom;

  const groups = [];
  for (const side of [-1, 1]) {
    const kSide = side > 0 ? 1 : LUNG.asym;
    const rings = [];
    for (let k = 0; k <= LUNG.sides; k++) {
      const tt = k / LUNG.sides;
      const y = lerp(top, bot, tt);
      // 上尖下宽：肺尖收成一小团，肺底最饱满
      // 平滑过渡：顶端收圆、底端也收圆，不会变成一个尖锥
      const kk = (0.12 + 0.88 * (tt * tt * (3 - 2 * tt))) * kSide;
      const uIn = LUNG.gap;
      const uOut = Math.max(uIn + 0.55, hull.U(y) * kk * 0.96 - LUNG.margin);
      const vc = hull.VC(y);
      const vHalf = Math.max(0.55, (hull.VD(y) - LUNG.margin) * kk);
      const cu = side * (uOut + uIn) / 2, hu = (uOut - uIn) / 2;
      const pts = [];
      for (let j = 0; j < LUNG.ring; j++) {
        const a = (j / LUNG.ring) * TAU;
        pts.push(fromBody(cu + Math.cos(a) * hu, y, vc + Math.sin(a) * vHalf));
      }
      rings.push(pts);
    }
    groups.push({ name: 'lung', side, tris: loft(rings) });
  }

  return groups;
}

function loft(rings) {
  const tris = [], n = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      tris.push([A[j], A[j2], B[j2]], [A[j], B[j2], B[j]]);
    }
  }
  // 上下封口
  const f = rings[0], l = rings[rings.length - 1];
  for (let j = 1; j < n - 1; j++) {
    tris.push([f[0], f[j + 1], f[j]]);
    tris.push([l[0], l[j], l[j + 1]]);
  }
  return tris;
}
