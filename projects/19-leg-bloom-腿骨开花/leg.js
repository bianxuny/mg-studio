// 腿骨 —— 几何：2D（SVG 原件整平）与 3D（车削体 + 真法线）
// 3D 部分只用来算位置/法线；落笔仍是 2D 平涂（白填充 + 一条中性深灰描边，无光照）。
// 世界坐标：X 向右后、Z 向左后、Y 向上；等距投影用 core/iso.js 的 iso()。
import LEG from './assets/leg.json';

const sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

// ── SVG：骨骼路径（去掉最底下的深色胶片）与它的比例 ──
export const SVG_LEG = {
  viewBox: LEG.viewBox,
  film: LEG.film,
  bones: LEG.bones,
  height: 95.3,         // 骨高（SVG 单位，实测：bbox 32.2 → 127.5）
  base: [78.0, 127.5],  // 脚底中点（SVG 单位）
  tilt: -4.4,           // 原稿里骨骼的倾角（度）：顶端偏右 4.4°，整平时转回来
};

// ── 3D：把腿骨当作两条车削体（胫骨 + 腓骨），轴线竖直 ──
// H = 骨高（世界单位）；r(t) 是半径剖面，t = 0 在踝部、1 在膝部
export const LEG3D = {
  H: 62,
  tibia: {
    dx: 1.6, dz: 0.15,                     // 相对中轴的水平偏移（等距下 dx 让骨偏右）
    // 半径剖面：膝部膨大（t≈0.96 处略收，读作两个髁），骨干收细，踝部微鼓
    r: t => 3.2
      + 4.6 * Math.exp(-(((t - 0.945) / 0.085) ** 2))     // 膝盖
      + 0.55 * Math.exp(-(((t - 0.06) / 0.06) ** 2))      // 踝
      - 0.35 * sm((t - 0.25) / 0.2) * (1 - sm((t - 0.7) / 0.2)),  // 骨干略细
    t0: 0, t1: 1,
  },
  fibula: {
    dx: 6.0, dz: -0.5,
    r: t => 1.6 + 0.55 * Math.exp(-(((t - 0.95) / 0.07) ** 2)) + 0.3 * Math.exp(-(((t - 0.08) / 0.06) ** 2)),
    t0: 0.02, t1: 0.93,                    // 腓骨比胫骨短，两端都不顶到
  },
  bow: 0.9,      // 轴线轻微外弓（世界单位）
};

// 车削体上的一点：t∈[0,1]，θ 方位角
export function lathePoint(bone, t, th) {
  const y = LEG3D.H * t;
  const bend = LEG3D.bow * Math.sin(Math.PI * t) * 0.35;
  const X = bone.dx + Math.cos(th) * bone.r(t) + bend;
  const Z = bone.dz + Math.sin(th) * bone.r(t);
  return [X, y, Z];
}
export function latheNormal(bone, t, th) {
  const d = 0.001, r0 = bone.r(t - d), r1 = bone.r(t + d);
  const dr = (r1 - r0) / (2 * d * LEG3D.H);           // dr/dy
  return [Math.cos(th), -dr, Math.sin(th)];
}

// 在两条骨上撒点（按表面积加权 + 最小间距），返回 {bone, t, th}
export function sampleLeg({ minD = 2.2, seed = 7 } = {}) {
  const rnd = (() => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const pts = [];
  const bones = [['tibia', LEG3D.tibia], ['fibula', LEG3D.fibula]];
  const near = (X, Y, Z) => pts.some(p => (p.X - X) ** 2 + (p.Y - Y) ** 2 + (p.Z - Z) ** 2 < minD * minD);
  for (const [name, bone] of bones) {
    const n = name === 'tibia' ? 240 : 90;
    for (let i = 0; i < n * 26 && pts.filter(p => p.bone === name).length < n; i++) {
      const t = lerp(bone.t0, bone.t1, rnd());
      const th = rnd() * Math.PI * 2;
      const r = bone.r(t);
      if (rnd() > r / 6) continue;                     // 按半径加权（粗的地方点多）
      const [X, Y, Z] = lathePoint(bone, t, th);
      if (near(X, Y, Z)) continue;
      const nb = latheNormal(bone, t, th);
      pts.push({ bone: name, t, th, X, Y, Z, nx: nb[0], ny: nb[1], nz: nb[2] });
    }
  }
  return pts;
}
