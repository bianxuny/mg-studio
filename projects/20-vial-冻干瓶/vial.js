// 冻干瓶 —— 几何：绕 Y 轴车削的实体（玻璃瓶身 → 肩 → 瓶口 + 胶塞 + 铝盖 + 蓝色掀盖），
// 瓶内是一块白色冻干粉饼。3D 只用来算位置和法线；落笔仍是 Canvas 2D 平涂：
// 按面朝向分两三档色 + 一条深色描边，无光照、无渐变。
// 世界坐标与 core/iso.js 一致：X 向右后、Z 向左后、Y 向上。

const TAU = Math.PI * 2;
const SC = 1.32;                       // 世界缩放（总高 ≈ 60 单位，在 1080×1244 画幅里占约一半高）

// ── 轮廓（设计单位：r 为半径、y 为离地高度）──
export const VIAL = {
  bodyR: 9.4, bodyTop: 29.0,
  neckR: 4.9, neckTop: 40.2,
  crimpR: 6.2, crimpTop: 41.5,
  capR: 7.35, capTop: 45.6,
  powderTop: 16.5,
  height: 45.62,
  sc: SC,
};

// 玻璃：底 → 瓶身 → 短肩 → 瓶口（瓶口不收口，被胶塞/铝盖遮住）
const GLASS = [
  [0, 0.02], [5.4, 0.02], [7.6, 0.24], [8.7, 0.9], [9.25, 1.95], [9.4, 3.2],
  [9.4, 29.0], [9.2, 30.8], [8.55, 32.4], [7.6, 33.9], [6.45, 35.2], [5.45, 36.4],
  [5.02, 37.5], [4.9, 38.5], [4.9, 40.2],
];

// 冻干粉饼：贴着内壁，顶面微拱（约占瓶身一半）
const POWDER = [
  [0, 0.55], [7.9, 0.55], [8.35, 1.5], [8.55, 15.6], [8.3, 16.3], [5.6, 16.5], [0, 16.55],
];

// 胶塞：塞进瓶口，上沿露出一圈压在瓶口上
const STOPPER = [
  [0, 37.0], [4.55, 37.0], [4.85, 37.9], [4.85, 39.8], [5.35, 40.3], [5.55, 40.9], [0, 40.95],
];

// 铝盖：包住瓶口与胶塞的一圈金属
const CRIMP = [
  [5.02, 37.6], [5.8, 38.0], [6.15, 38.5], [6.2, 41.1], [6.05, 41.45], [5.6, 41.5], [5.05, 41.25], [5.02, 37.6],
];

// 蓝色掀盖：坐在铝盖上
const CAP = [
  [6.6, 41.45], [7.3, 41.8], [7.35, 44.4], [7.28, 45.0], [6.9, 45.45], [5.6, 45.6], [0, 45.62],
];

// 车削：把 (r, y) 轮廓绕 Y 轴转一圈，生成三角面
function revolve(profile, seg = 56) {
  const rings = profile.map(([r, y]) => {
    const ring = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      ring.push([Math.cos(a) * r * SC, y * SC, Math.sin(a) * r * SC]);
    }
    return ring;
  });
  const tris = [];
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    const ra = profile[k][0], rb = profile[k + 1][0];
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      if (ra < 1e-6 && rb < 1e-6) continue;                 // 两端都在轴上，无面
      if (ra < 1e-6) tris.push([B[i], B[j], A[i]]);         // 底面扇
      else if (rb < 1e-6) tris.push([A[i], A[j], B[i]]);    // 顶面扇
      else tris.push([A[i], A[j], B[j]], [A[i], B[j], B[i]]);
    }
  }
  return tris;
}

export function vialMeshes() {
  return {
    glass: { tris: revolve(GLASS), cull: false, profile: GLASS },
    powder: { tris: revolve(POWDER), cull: true },
    stopper: { tris: revolve(STOPPER), cull: true },
    crimp: { tris: revolve(CRIMP), cull: true },
    cap: { tris: revolve(CAP), cull: true },
  };
}

// 侧面轮廓线（屏幕上就是轮廓本身）：对车削体，剪影发生在 X+Z = 0 的两条母线上，
// 屏幕 x = ±r·√2·cos30·SC，屏幕 y = −y·SC（只用相对量）。
export const SIL = (profile) => profile.map(([r, y]) => [r * Math.SQRT2 * Math.cos(Math.PI / 6) * SC, y * SC]);
