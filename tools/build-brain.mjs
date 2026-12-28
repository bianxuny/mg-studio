// 离线生成脑模型 —— 输出 assets/brain.glb
//
// 椭球 + 多组互相缠绕的正弦场雕刻出回沟，再加一道纵裂把左右半球分开。
// 和 25 的肋骨一样：几何离线算好写成 glb，运行时只加载和烘焙。
// 用法：node tools/build-brain.mjs
import fs from 'node:fs';
import path from 'node:path';
import { writeGLB } from './lib/glb-write.mjs';

const TAU = Math.PI * 2;
const out = (...a) => console.log(...a);

// 半径（世界单位）。前后比左右长，上下略扁
const RX = 16.5, RY = 14.0, RZ = 19.5;
const LON = 160;     // 经度分段
const LAT = 72;      // 纬度分段

// 脑沟：以「前后」为主轴的扭曲等值带。
// 真实脑沟大体横向走（左右贯通），所以主项的相位挂在 nz（前后）上，
// 再用 nx / ny 去扰动相位，沟才会蜿蜒而不是一圈圈同心环。
function groove(nx, ny, nz) {
  const band = (v, w) => Math.max(0, 1 - Math.abs(v) * w);
  const f1 = Math.sin(13.0 * nz + 3.2 * Math.sin(4.6 * nx + 1.0) + 2.4 * Math.sin(6.1 * ny - 0.7));
  const f2 = Math.sin(9.5 * nx + 3.8 * Math.sin(5.2 * nz + 1.4) + 2.0 * Math.sin(4.7 * ny + 0.3));
  const f3 = Math.sin(17.0 * nz - 6.5 * nx + 3.0 * Math.sin(7.1 * ny + 1.1));
  return Math.min(1,
    band(f1, 3.4) * 0.85 +
    band(f2, 4.2) * 0.50 +
    band(f3, 5.0) * 0.30);
}

function surf(th, ph) {
  const st = Math.sin(th), ct = Math.cos(th);
  const nx = st * Math.cos(ph), ny = ct, nz = st * Math.sin(ph);
  const g = groove(nx, ny, nz);

  // 纵裂：左右半球之间的一道窄缝，只在上半球
  const fis = Math.max(0, 1 - Math.abs(nx) * 9.0) * Math.max(0, ny + 0.15);
  const k = (1 - 0.090 * g) * (1 - 0.130 * Math.min(1, fis));

  let x = RX * nx * k;
  let y = RY * ny * k;
  let z = RZ * nz * k;

  if (y < 0) y *= 0.74;                 // 底面压平，像坐在颅底
  z *= 1 + 0.06 * Math.cos(ph);         // 后端略宽
  x *= 1 - 0.10 * Math.max(0, nz);      // 额极收窄
  return [x, y, z];
}

const pos = [];
const idx = [];
const ring = [];
for (let j = 0; j <= LAT; j++) {
  const th = (j / LAT) * Math.PI;
  const row = [];
  for (let i = 0; i <= LON; i++) {
    const ph = (i / LON) * TAU;
    row.push(pos.length / 3);
    const p = surf(th, ph);
    pos.push(p[0], p[1], p[2]);
  }
  ring.push(row);
}
for (let j = 0; j < LAT; j++) {
  for (let i = 0; i < LON; i++) {
    const a = ring[j][i], b = ring[j][i + 1], c = ring[j + 1][i], d = ring[j + 1][i + 1];
    idx.push(a, c, b, b, c, d);
  }
}

// 面绕向统一朝外
{
  let cx = 0, cy = 0, cz = 0, n = pos.length / 3;
  for (let i = 0; i < pos.length; i += 3) { cx += pos[i]; cy += pos[i + 1]; cz += pos[i + 2]; }
  cx /= n; cy /= n; cz /= n;
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (pos[a] + pos[b] + pos[c]) / 3 - cx;
    const my = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3 - cy;
    const mz = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 - cz;
    if (nx * mx + ny * my + nz * mz < 0) { const t = idx[f + 1]; idx[f + 1] = idx[f + 2]; idx[f + 2] = t; }
  }
}

const parts = [{
  name: 'brain',
  pos: new Float32Array(pos),
  idx: new Uint32Array(idx),
}];

const dir = path.resolve('projects/27-cancer-bloom-癌症/assets');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'brain.glb'), Buffer.from(writeGLB(parts, {
  generator: 'MG Studio · build-brain.mjs',
})));

out(`[brain] ${(pos.length / 3) | 0} verts · ${(idx.length / 3) | 0} tris`);
out(`[brain] -> ${path.join(dir, 'brain.glb')}`);
