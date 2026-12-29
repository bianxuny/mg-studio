// ════════════════════════════════════════════════════════════════
//  35 · 分子动力学方向 —— 三个画面方案的静帧（同一套物理、同一机位）
//    A 会呼吸的凹槽   three.js 分子表面 + 肽段当光源（需破例：光照/泛光）
//    B 平涂原子云     Canvas 2D：每个重原子一枚纯色圆片 + 周围水分子
//    C 活跃度热图     Canvas 2D：字符场，颜色 = 实验 B 因子（稳定→活跃）
//  ?view=yaw,pitch,roll,flip 可调机位；页面就绪后 window.__ready = true
// ════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadMD, makeCamera, project, LOOP } from './md-physics.js';

const W = 1064, H = 766;
const BG = [16, 18, 29];                 // #10121d
const CYAN = [13, 162, 231], BLUE = [12, 78, 203], ICE = [200, 246, 255], AMBER = [255, 168, 64];
const VDW = { C: 1.7, N: 1.55, O: 1.52, S: 1.8 };

const q = new URLSearchParams(location.search);
const [YAW, PITCH, ROLL, FLIP] = (q.get('view') || '0.5,0.85,0,1').split(',').map(Number);
const SCALE = Number(q.get('s') || 8.2);

const md = await loadMD();
const cam0 = makeCamera(md, { yaw: YAW, pitch: PITCH, roll: ROLL, flip: !!FLIP });
// 旋转扩散：相机姿态随时间做小幅随机漂移（整数圈正弦 → 可循环）
const camAt = (t, amp = 1) => makeCamera(md, {
  yaw: YAW + amp * (0.10 * Math.sin(2 * Math.PI * t / LOOP + 0.4) + 0.04 * Math.sin(6 * Math.PI * t / LOOP + 2.1)),
  pitch: PITCH + amp * 0.05 * Math.sin(4 * Math.PI * t / LOOP + 1.3),
  roll: ROLL + amp * 0.035 * Math.sin(2 * Math.PI * t / LOOP + 3.0), flip: !!FLIP,
});

// 画面中心：把分子投影包围盒居中
function centerOf(cam, xyz) {
  const p = project(cam, xyz, { cx: 0, cy: 0, s: SCALE });
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < p.X.length; i++) { x0 = Math.min(x0, p.X[i]); x1 = Math.max(x1, p.X[i]); y0 = Math.min(y0, p.Y[i]); y1 = Math.max(y1, p.Y[i]); }
  return [W / 2 - (x0 + x1) / 2, H / 2 - (y0 + y1) / 2 + 6];
}
const [CX, CY] = centerOf(cam0, md.xyz0);

const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const hi = c => mix(c, [255, 255, 255], 0.45);   // petalTones：原色 + 混 45% 白
const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// ───────────────────────── B 平涂原子云 ─────────────────────────
const CHAIN_B = [CYAN, BLUE, AMBER];          // HLA / β2M / 肽
const waters = (() => {
  // 水分子：在分子外 3–14 Å 的壳层里随机撒，避开原子
  let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [], ext = md.raw.extent;
  const grid = new Map(), key = (x, y, z) => `${Math.floor(x / 4)},${Math.floor(y / 4)},${Math.floor(z / 4)}`;
  for (let i = 0; i < md.nA; i++) { const k = key(md.xyz0[i * 3], md.xyz0[i * 3 + 1], md.xyz0[i * 3 + 2]); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const near = (x, y, z, R) => {
    let best = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const L = grid.get(`${Math.floor(x / 4) + a},${Math.floor(y / 4) + b},${Math.floor(z / 4) + c}`); if (!L) continue;
      for (const i of L) best = Math.min(best, Math.hypot(md.xyz0[i * 3] - x, md.xyz0[i * 3 + 1] - y, md.xyz0[i * 3 + 2] - z));
    }
    return best;
  };
  let tries = 0;
  while (out.length < 170 && tries++ < 60000) {
    const x = (r() * 2 - 1) * (ext[0] + 22), y = (r() * 2 - 1) * (ext[1] + 22), z = (r() * 2 - 1) * (ext[2] + 22);
    const d = near(x, y, z);
    if (d < 3.2) continue;
    // 只留贴着蛋白的第一、二水化层，再加少量远处的
    if (d > 6.5 && r() > 0.04) continue;
    out.push({ x, y, z, a: r() * 6.28, b: r() * 6.28, ph: [r() * 6.28, r() * 6.28, r() * 6.28], c: 9 + Math.floor(r() * 9) });
  }
  return out;
})();

function drawB(ctx, t, { modeGain = 1, cam = camAt(t), scale = 1, w = W, h = H } = {}) {
  const xyz = md.pose(t, { modeGain });
  const p = project(cam, xyz, { cx: CX * scale + (w - W * scale) / 2, cy: CY * scale + (h - H * scale) / 2, s: SCALE * scale });
  ctx.fillStyle = rgb(BG); ctx.fillRect(0, 0, w, h);
  let z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < md.nA; i++) { z0 = Math.min(z0, p.Z[i]); z1 = Math.max(z1, p.Z[i]); }
  const items = [];
  for (let i = 0; i < md.nA; i++) items.push({ z: p.Z[i], i });
  // 水分子（O + 2H，布朗抖动）
  const wt = 2 * Math.PI * t / LOOP;
  waters.forEach((m, k) => {
    const o = [m.x + 1.6 * Math.sin(m.c * wt + m.ph[0]), m.y + 1.6 * Math.sin((m.c + 2) * wt + m.ph[1]), m.z + 1.6 * Math.sin((m.c + 3) * wt + m.ph[2])];
    const a = m.a + 0.8 * Math.sin((m.c + 5) * wt), bb = m.b;
    const h1 = [o[0] + 0.96 * Math.cos(a), o[1] + 0.96 * Math.sin(a) * Math.cos(bb), o[2] + 0.96 * Math.sin(a) * Math.sin(bb)];
    const a2 = a + 1.82;
    const h2 = [o[0] + 0.96 * Math.cos(a2), o[1] + 0.96 * Math.sin(a2) * Math.cos(bb), o[2] + 0.96 * Math.sin(a2) * Math.sin(bb)];
    const pp = project(cam, Float32Array.from([...o, ...h1, ...h2]), { cx: CX * scale + (w - W * scale) / 2, cy: CY * scale + (h - H * scale) / 2, s: SCALE * scale });
    items.push({ z: pp.Z[0], water: pp });
  });
  items.sort((a, b) => a.z - b.z);
  for (const it of items) {
    const depth = Math.min(1, Math.max(0, (z1 - it.z) / (z1 - z0)));   // 0 近 … 1 远
    if (it.water) {
      const pp = it.water;
      // 水分子画小（≈ 0.55 倍范德华）、半透明冰白：交代「在水里」，压在蛋白上也只是一粒浅色水珠
      ctx.globalAlpha = 0.42 - 0.24 * depth;
      ctx.fillStyle = rgb(ICE);
      for (const j of [1, 2]) { ctx.beginPath(); ctx.arc(pp.X[j], pp.Y[j], 1.1 * SCALE * scale * pp.P[j] * 0.45, 0, 7); ctx.fill(); }
      ctx.beginPath(); ctx.arc(pp.X[0], pp.Y[0], 1.52 * SCALE * scale * pp.P[0] * 0.55, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    const i = it.i, ch = md.atomChain(i);
    const base = CHAIN_B[ch];
    const c = md.bb[i] ? base : hi(base);
    ctx.fillStyle = rgb(mix(c, BG, 0.62 * depth));
    ctx.beginPath(); ctx.arc(p.X[i], p.Y[i], (VDW[md.el[i]] || 1.7) * SCALE * scale * p.P[i] * 0.92, 0, 7); ctx.fill();
  }
}

// ───────────────────────── C 活跃度热图（字符场）─────────────────────────
// 冷 → 热：深蓝（稳定核心）→ 青 → 冰白 → 琥珀 → 橙红（最活跃的 loop / 末端）
const RAMP = [[12, 78, 203], [13, 162, 231], [200, 246, 255], [255, 184, 77], [255, 92, 56]];
const ramp = u => { u = Math.min(0.9999, Math.max(0, u)) * (RAMP.length - 1); const i = Math.floor(u); return mix(RAMP[i], RAMP[i + 1], u - i); };

function drawC(ctx, t, { modeGain = 1, cam = camAt(t), scale = 1, w = W, h = H } = {}) {
  const xyz = md.pose(t, { modeGain });
  const p = project(cam, xyz, { cx: CX * scale + (w - W * scale) / 2, cy: CY * scale + (h - H * scale) / 2, s: SCALE * scale });
  ctx.fillStyle = rgb(BG); ctx.fillRect(0, 0, w, h);
  const cw = 8 * scale, chh = 12 * scale;
  const gw = Math.ceil(w / cw), gh = Math.ceil(h / chh);
  const zb = new Float32Array(gw * gh).fill(-1e9), who = new Int32Array(gw * gh).fill(-1);
  let z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < md.nA; i++) { z0 = Math.min(z0, p.Z[i]); z1 = Math.max(z1, p.Z[i]); }
  for (let i = 0; i < md.nA; i++) {
    const R = (VDW[md.el[i]] || 1.7) * SCALE * scale * p.P[i] * 0.95;
    const gx0 = Math.floor((p.X[i] - R) / cw), gx1 = Math.floor((p.X[i] + R) / cw);
    const gy0 = Math.floor((p.Y[i] - R) / chh), gy1 = Math.floor((p.Y[i] + R) / chh);
    for (let gy = Math.max(0, gy0); gy <= Math.min(gh - 1, gy1); gy++) for (let gx = Math.max(0, gx0); gx <= Math.min(gw - 1, gx1); gx++) {
      const dx = (gx + 0.5) * cw - p.X[i], dy = (gy + 0.5) * chh - p.Y[i];
      if (dx * dx + dy * dy > R * R) continue;
      const z = p.Z[i] + Math.sqrt(Math.max(0, R * R - dx * dx - dy * dy)) / (SCALE * scale);
      const k = gy * gw + gx;
      if (z > zb[k]) { zb[k] = z; who[k] = i; }
    }
  }
  ctx.font = `600 ${Math.round(11.5 * scale)}px "JetBrains Mono", "SF Mono", Menlo, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // 字形 = 体积（越靠近镜头越「重」）；颜色 = 活跃度；Cα 所在格写残基字母
  const GLY = '.:-=+*#%@';
  const caCell = new Set();
  // 深度按「可见表面」的分位数归一，避免近处全挤在 @
  const zs = []; for (let k = 0; k < zb.length; k++) if (who[k] >= 0) zs.push(zb[k]);
  zs.sort((a, b) => a - b);
  const zLo = zs[Math.floor(zs.length * 0.03)], zHi = zs[Math.floor(zs.length * 0.97)];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const i = who[gy * gw + gx]; if (i < 0) continue;
    const r = md.res[i], u = md.mobility[r];
    const depth = Math.min(1, Math.max(0, (zHi - zb[gy * gw + gx]) / (zHi - zLo)));
    const col = ramp(u);
    let ch;
    if (md.raw.atoms.ca[i] && !caCell.has(r)) { caCell.add(r); ch = md.aa[r]; }
    else ch = GLY[Math.min(GLY.length - 1, Math.floor((1 - depth) * (GLY.length - 0.01)))];
    ctx.fillStyle = rgb(mix(col, BG, 0.05 + 0.6 * depth));
    ctx.fillText(ch, (gx + 0.5) * cw, (gy + 0.5) * chh);
  }
}

// ───────────────────────── A 会呼吸的凹槽（three.js）─────────────────────────
const COL_A = [[0.96, 0.92, 0.93], [0.70, 0.61, 0.90], [0.42, 0.32, 0.82], [0.88, 0.33, 0.24]]; // 疏水 / 极性 / 正电 / 负电
const RES = 168, HALF = 52;   // 104 Å 立方体，0.62 Å/格

const rA = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
rA.setPixelRatio(1); rA.setSize(W, H, false);
rA.outputColorSpace = THREE.SRGBColorSpace;
rA.toneMapping = THREE.ACESFilmicToneMapping; rA.toneMappingExposure = 1.45;
const scene = new THREE.Scene(); scene.background = new THREE.Color(`rgb(${BG})`);
const matBody = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color(0.7, 0.6, 1.0), sheenRoughness: 0.6 });
const matPep = new THREE.MeshStandardMaterial({ color: 0xfff1dc, emissive: 0xff9440, emissiveIntensity: 1.1, roughness: 0.6 });
const mcBody = new MarchingCubes(RES, matBody, false, true, 900000);
const mcPep = new MarchingCubes(RES, matPep, false, false, 120000);
for (const m of [mcBody, mcPep]) { m.isolation = 1; m.scale.setScalar(HALF); scene.add(m); }
scene.add(new THREE.HemisphereLight(0x8a78d8, 0x10121d, 0.55));
const key = new THREE.DirectionalLight(0xfff4f0, 0.55); scene.add(key);
const rim = new THREE.DirectionalLight(0x9aa8ff, 1.4); scene.add(rim);
const glow = new THREE.PointLight(0xff9a50, 900, 0, 2); scene.add(glow);
const glow2 = new THREE.PointLight(0xffe3c4, 300, 0, 2); scene.add(glow2);
const camA = new THREE.PerspectiveCamera(30, W / H, 10, 600);
const composer = new EffectComposer(rA);
composer.addPass(new RenderPass(scene, camA));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.38, 0.35, 0.88));
composer.addPass(new OutputPass());

function fillField(mc, xyz, pick, colorOf) {
  mc.reset();
  const N = RES, f = mc.field, pal = mc.palette, wsum = new Float32Array(N * N * N);
  const vox = (2 * HALF) / N;
  for (let i = 0; i < md.nA; i++) {
    if (!pick(i)) continue;
    const r = (VDW[md.el[i]] || 1.7) * 1.05, R = r * 2.1;
    const x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2];
    const gx = (x + HALF) / vox, gy = (y + HALF) / vox, gz = (z + HALF) / vox, gr = R / vox;
    const c = colorOf && colorOf(i);
    for (let k = Math.max(1, Math.floor(gz - gr)); k <= Math.min(N - 2, Math.ceil(gz + gr)); k++)
      for (let j = Math.max(1, Math.floor(gy - gr)); j <= Math.min(N - 2, Math.ceil(gy + gr)); j++)
        for (let l = Math.max(1, Math.floor(gx - gr)); l <= Math.min(N - 2, Math.ceil(gx + gr)); l++) {
          const dx = l * vox - HALF - x, dy = j * vox - HALF - y, dz = k * vox - HALF - z;
          const d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R) continue;
          const v = Math.exp(-1.15 * (d2 / (r * r) - 1));
          const q = k * N * N + j * N + l;
          f[q] += v;
          if (c) { pal[q * 3] += c[0] * v; pal[q * 3 + 1] += c[1] * v; pal[q * 3 + 2] += c[2] * v; wsum[q] += v; }
        }
  }
  if (colorOf) for (let q = 0; q < wsum.length; q++) if (wsum[q] > 0) { pal[q * 3] /= wsum[q]; pal[q * 3 + 1] /= wsum[q]; pal[q * 3 + 2] /= wsum[q]; }
  mc.update();
}

function drawA(ctx, t, { modeGain = 1, cam = camAt(t), scale = 1, w = W, h = H } = {}) {
  const xyz = md.pose(t, { modeGain });
  fillField(mcBody, xyz, i => md.atomChain(i) !== 2, i => COL_A[md.cls[md.res[i]]]);
  fillField(mcPep, xyz, i => md.atomChain(i) === 2, null);
  // 相机与 2D 方案完全同一机位：屏幕中心偏移换算成相机平移
  const v = (a) => new THREE.Vector3(...a);
  const pos = v(cam.B).multiplyScalar(cam.dist);
  const offX = (CX - W / 2) / SCALE, offY = -(CY - H / 2) / SCALE;
  const shift = v(cam.H).multiplyScalar(-offX).add(v(cam.U).multiplyScalar(-offY));
  camA.position.copy(pos.clone().add(shift)); camA.up.copy(v(cam.U)); camA.lookAt(shift);
  camA.fov = 2 * Math.atan(H / 2 / (SCALE * cam.dist)) * 180 / Math.PI; camA.updateProjectionMatrix();
  key.position.copy(v(cam.B).multiplyScalar(1).add(v(cam.U).multiplyScalar(0.6)).add(v(cam.H).multiplyScalar(-0.5)));
  rim.position.copy(v(cam.B).multiplyScalar(-1).add(v(cam.U).multiplyScalar(0.8)));
  // 光源：肽段中心，沿开口方向略抬出凹槽
  const pc = [0, 0, 0]; let n = 0;
  for (let i = 0; i < md.nA; i++) if (md.atomChain(i) === 2) { pc[0] += xyz[i * 3]; pc[1] += xyz[i * 3 + 1]; pc[2] += xyz[i * 3 + 2]; n++; }
  const gd = md.grooveDir;
  glow.position.set(pc[0] / n + gd[0] * 5, pc[1] / n + gd[1] * 5, pc[2] / n + gd[2] * 5);
  glow2.position.set(pc[0] / n - gd[0] * 3, pc[1] / n - gd[1] * 3, pc[2] / n - gd[2] * 3);
  composer.render();
  ctx.drawImage(rA.domElement, 0, 0, W, H, (w - W * scale) / 2, (h - H * scale) / 2, W * scale, H * scale);
}

// ───────────────────────── 输出 ─────────────────────────
const T_MAIN = 2.6;
const out = {};
const page = document.getElementById('page');
const SCHEMES = [
  ['A', '会呼吸的凹槽', drawA, '分子表面（按理化性质着色）＋ 肽段当凹槽里的光源；表面随热涨落鼓动，凹槽张合时光跟着明暗。需破例用光照 / 泛光（走 35 的路线 B 离线烘焙）。'],
  ['B', '平涂原子云', drawB, '每个重原子一枚纯色圆片（主链原色 / 侧链混 45% 白），远淡近实；外圈是第一、二水化层的水分子，做布朗运动。完全守住系列的 Canvas 2D 平涂。'],
  ['C', '活跃度热图', drawC, '延续 hero 的 ASCII 字符语言：主链写残基字母、侧链写标点；颜色 = 实验 B 因子（深蓝稳定核心 → 橙红最活跃的 loop / 末端），动得越多的地方越「热」。'],
];
const THUMB_T = [0, 1.25, 2.5, 3.75];
for (const [id, name, fn, desc] of SCHEMES) {
  const c = cv(W, H); fn(c.getContext('2d'), T_MAIN); out[id] = c;
  // 运动小图：同一方案 4 个时刻，模态振幅 ×4 便于肉眼看出差别
  const tw = 266, th = Math.round(tw * H / W);
  const strip = cv(tw * 4, th);
  const sx = strip.getContext('2d');
  THUMB_T.forEach((t, k) => {
    const big = cv(W, H); fn(big.getContext('2d'), t, { modeGain: 4 });
    sx.drawImage(big, k * tw, 0, tw, th);
  });
  out[id + 'strip'] = strip;
  const sec = document.createElement('section');
  sec.innerHTML = `<h2>${id} · ${name}</h2><p>${desc}</p>`;
  c.id = 'md' + id; strip.id = 'md' + id + 'strip';
  sec.append(c, Object.assign(document.createElement('div'), { className: 'cap', textContent: `↑ t = ${T_MAIN}s 真实振幅　　↓ t = ${THUMB_T.join(' / ')} s，集体模态振幅 ×4（只为看清「呼吸」）` }), strip);
  page.append(sec);
}
window.__md = out;
window.__ready = true;
