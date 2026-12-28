// 体坐标框架：u 横向（+ = 画面右）、v 前方（+ = 朝镜头）、y 向上
// 胸廓（19）和肋骨圣诞树（24）共用同一套朝向与尺度。
const PHI = 62 * Math.PI / 180;                       // 身体朝向：正面朝镜头偏左
const SC = 1.22;                                      // 整体尺度
export const F_DIR = [Math.cos(PHI), Math.sin(PHI)];   // 前 → 世界 (X,Z)
export const L_DIR = [Math.sin(PHI), -Math.cos(PHI)];  // u → 世界 (X,Z)

export const P3 = (u, y, v) => [
  F_DIR[0] * v * SC + L_DIR[0] * u * SC,
  y * SC,
  F_DIR[1] * v * SC + L_DIR[1] * u * SC,
];
export const toUV = (X, Z) => [
  (L_DIR[0] * X + L_DIR[1] * Z) / SC,
  (F_DIR[0] * X + F_DIR[1] * Z) / SC,
];
export const fromBody = (u, yW, v) => P3(u, yW / SC, v);
export const BODY_SC = SC;
export { SC as SCALE };
