// ════════════════════════════════════════════════════════════════
//  M5StickS3 · 透明外壳版（小红书参考风格：透明硬件 + 做旧四层 + 金属帽）
//  官方尺寸 48 × 24 × 15 mm → 场景单位 2.4 × 4.8 × 1.5（1 单位 = 10 mm）
//  正面：1.14" 屏（135×240 → 1.42×2.52，黑玻璃面板）+ 屏下蓝色药丸 KEY1
//  顶部：HAT2 2×8 排母 + IR 发射/接收 + 扬声器孔
//  左侧：KEY2；右侧近底：金属滚花电源键（+ 绿色指示灯）
//  底部：USB-C + 麦克风孔；背面：250mAh 电池 + 磁吸圆片
//  内部：PCB + 屏蔽罩 + 芯片 + 电池 + 扬声器
//  做旧四层：污渍（粗糙度）/ 指纹 / 划痕 / 灰尘
// ════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js';
import { rng } from '../../core/math.js';

export const DIM = { w: 2.4, h: 4.8, d: 1.5 };

function canvasTex(canvas, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function buildStickS3(screenTex) {
  const root = new THREE.Group();
  const W = DIM.w, H = DIM.h, D = DIM.d;
  const FZ = D / 2;
  const r = rng(2026);

  const add = (mesh) => { root.add(mesh); return mesh; };
  const box = (w, h, d, mat, x = 0, y = 0, z = 0, rad = 0.02, seg = 2) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(rad, w / 2, h / 2, d / 2)), mat);
    m.position.set(x, y, z); return m;
  };
  const label = (canvas, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTex(canvas), transparent: true, depthWrite: false }));
    m.position.set(x, y, z); add(m); return m;
  };

  // ── 贴图
  const texPcb = canvasTex(TX.pcbTexture(1024));
  const texBrushed = canvasTex(TX.brushedTexture(512), { srgb: false });
  const texBattery = canvasTex(TX.batteryTexture(['Li-Po 250mAh', '3.7V  0.925Wh']));
  const texGrime = canvasTex(TX.grimeRoughness(512), { srgb: false });
  const texKnurl = canvasTex(TX.knurlTexture(), { srgb: false });

  // ── 材质
  const matShell = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.2, transmission: 1.0, thickness: 0.42, ior: 1.49,
    attenuationColor: new THREE.Color(0xd6ecff), attenuationDistance: 3.0,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.0, roughnessMap: texGrime,
  });
  const matFrost = new THREE.MeshPhysicalMaterial({
    color: 0xf4faff, metalness: 0, roughness: 0.32, transmission: 0.95, thickness: 0.24, ior: 1.49,
    attenuationColor: new THREE.Color(0xdcecff), attenuationDistance: 2.5, clearcoat: 0.5, envMapIntensity: 0.9,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0x04060a, metalness: 0, roughness: 0.055, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25,
  });
  const matPcb = new THREE.MeshStandardMaterial({ map: texPcb, roughness: 0.5, metalness: 0.25 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0xd0d5dc, metalness: 1, roughness: 0.34, roughnessMap: texBrushed, envMapIntensity: 1.15 });
  const matMetalDark = new THREE.MeshStandardMaterial({ color: 0x8b929b, metalness: 1, roughness: 0.42, roughnessMap: texBrushed });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.3, envMapIntensity: 1.2 });
  const matChip = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.44, metalness: 0.12 });
  const matCap = new THREE.MeshStandardMaterial({ color: 0xb79a6b, roughness: 0.62, metalness: 0.05 });
  const matBlack = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.52, metalness: 0.1 });
  const matBlueKey = new THREE.MeshPhysicalMaterial({ color: 0x1c64e8, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.0 });
  const matBattery = new THREE.MeshStandardMaterial({ map: texBattery, roughness: 0.36, metalness: 0.5, envMapIntensity: 0.9 });
  const matSpeaker = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.7, metalness: 0.35 });

  // ════════════════ 1 · 透明外壳 ════════════════
  add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 8, 0.55), matShell));

  // 前后两圈磨砂倒角（亚克力切边）
  for (const [z, d] of [[FZ - 0.1, 0.1], [-FZ + 0.09, 0.09]]) {
    const outer = roundedRectShape(W - 0.03, H - 0.03, 0.555);
    outer.holes.push(roundedRectShape(W - 0.24, H - 0.24, 0.44));
    const g = new THREE.ExtrudeGeometry(outer, { depth: d, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.028, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -d / 2);
    const rim = new THREE.Mesh(g, matFrost); rim.position.z = z; add(rim);
  }

  // ════════════════ 2 · 内部：PCB + 器件 ════════════════
  add(box(2.06, 4.42, 0.07, matPcb, 0, 0, 0.12, 0.06, 2));
  const PZ = 0.155;
  const onPcb = (w, h, d, mat, x, y, rad = 0.015) => add(box(w, h, d, mat, x, y, PZ + d / 2, rad, 2));

  // 主屏蔽罩：ESP32-S3-PICO-1
  onPcb(0.86, 0.72, 0.12, matMetal, -0.44, -1.62, 0.03);
  label(TX.shieldLabel(['ESP32-S3', 'PICO-1 N8R8']), 0.78, 0.64, -0.44, -1.62, PZ + 0.123);
  // 芯片们（底部可见区）
  onPcb(0.34, 0.34, 0.06, matChip, 0.4, -1.2, 0.02);        // M5PM1
  onPcb(0.3, 0.3, 0.06, matChip, 0.8, -1.2, 0.02);          // ES8311
  onPcb(0.24, 0.24, 0.06, matChip, 0.82, -1.62, 0.02);      // BMI270
  onPcb(0.28, 0.28, 0.06, matChip, 0.42, -1.94, 0.02);      // AW8737
  onPcb(0.3, 0.16, 0.09, matMetal, 0.0, -1.14, 0.04);       // 晶振
  for (const [x, y] of [[0.62, -2.0], [-0.92, -1.02], [0.92, -2.02]]) onPcb(0.22, 0.22, 0.13, matBlack, x, y, 0.04);
  // 天线蛇形（顶部边缘）
  for (let i = 0; i < 5; i++) onPcb(0.26, 0.04, 0.02, matGold, -0.72 + i * 0.34, 2.1, 0.01);

  // 阻容散件（底部可见区 + 两侧边）
  const capMats = [matCap, matChip, matMetalDark];
  const scatter = (x, y) => {
    const big = r() < 0.45, w = big ? 0.11 : 0.07, h = big ? 0.08 : 0.045;
    onPcb(w, h, 0.03 + r() * 0.025, capMats[Math.floor(r() * 3)], x, y, 0.01);
  };
  for (let i = 0; i < 48; i++) scatter(-0.95 + r() * 1.9, -0.82 - r() * 1.36);
  for (let i = 0; i < 12; i++) scatter(0.94 + r() * 0.08, -0.7 + r() * 1.2);
  for (let i = 0; i < 12; i++) scatter(-1.02 + r() * 0.08, -0.7 + r() * 1.2);
  // 状态灯
  add(box(0.08, 0.05, 0.03, new THREE.MeshStandardMaterial({ color: 0x0a2a12, emissive: 0x22e07a, emissiveIntensity: 1.6 }), -0.94, -0.94, PZ + 0.02, 0.01));

  // 电池（后半层）
  add(box(1.8, 2.6, 0.42, matBattery, 0, -0.4, -0.3, 0.12, 3));
  // 扬声器
  {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 36), matSpeaker);
    sp.rotation.x = Math.PI / 2; sp.position.set(0.42, 1.25, -0.25); add(sp);
  }
  // 磁吸圆片（背面）
  {
    const mg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 36), matMetalDark);
    mg.rotation.x = Math.PI / 2; mg.position.set(0, 0.72, -0.66); add(mg);
    const mgIn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 36), matChip);
    mgIn.rotation.x = Math.PI / 2; mgIn.position.set(0, 0.72, -0.665); add(mgIn);
  }
  // 四角螺丝
  for (const [sx, sy] of [[-0.86, 2.0], [0.86, 2.0], [-0.86, -2.0], [0.86, -2.0]]) {
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 20), matMetalDark);
    sc.rotation.x = Math.PI / 2; sc.position.set(sx, sy, 0.2); add(sc);
  }

  // ════════════════ 3 · 屏幕总成 ════════════════
  const SCY = 0.72, SCW = 1.42, SCH = 2.52;
  add(box(1.72, 2.82, 0.06, matGlass, 0, SCY, FZ - 0.015, 0.16, 4));
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SCW, SCH),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
  );
  screenMesh.position.set(0, SCY, FZ + 0.019); add(screenMesh);
  // 屏幕发光晕
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(SCW + 0.2, SCH + 0.2),
    new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.12, depthWrite: false }),
  );
  halo.position.set(0, SCY, FZ + 0.0175); add(halo);

  // ════════════════ 4 · 按键与接口 ════════════════
  // 屏下 KEY1（蓝色药丸）
  add(box(0.98, 0.28, 0.16, matBlueKey, 0, -1.46, FZ - 0.02, 0.14, 4));
  // 顶部：HAT2 2×8 排母
  add(box(1.3, 0.1, 0.46, matBlack, -0.02, H / 2 - 0.055, -0.08, 0.04, 2));
  for (let rr = 0; rr < 2; rr++) for (let c = 0; c < 8; c++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10), matGold);
    p.position.set(-0.56 + c * 0.155, H / 2, -0.19 + rr * 0.22); add(p);
  }
  // 顶部 IR 发射 / 接收 + 扬声器孔
  for (const [x, z, rad] of [[0.56, 0.12, 0.05], [0.72, 0.12, 0.05], [0.38, 0.12, 0.028], [0.26, 0.12, 0.028]]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.02, 16), matBlack);
    d.position.set(x, H / 2 - 0.005, z); add(d);
  }
  // 左侧 KEY2
  add(box(0.12, 0.5, 0.26, matBlack, -W / 2 + 0.05, 0.92, 0.12, 0.06, 3));
  // 右侧金属滚花电源键
  {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.175, 0.2, 48),
      new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.3, bumpMap: texKnurl, bumpScale: 0.5, roughnessMap: texBrushed }));
    cap.rotation.z = Math.PI / 2; cap.position.set(W / 2 - 0.02, -1.68, 0.14); add(cap);
    const chamfer = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 12, 40), matMetalDark);
    chamfer.rotation.y = Math.PI / 2; chamfer.position.set(W / 2 - 0.115, -1.68, 0.14); add(chamfer);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), new THREE.MeshStandardMaterial({ color: 0x052a12, emissive: 0x22e07a, emissiveIntensity: 2.2 }));
    led.position.set(W / 2 - 0.02, -1.28, 0.42); add(led);
  }
  // 底部 USB-C + 麦克风孔
  add(box(0.86, 0.08, 0.3, matMetal, 0.06, -H / 2 + 0.04, 0.14, 0.16, 3));
  add(box(0.72, 0.05, 0.18, matBlack, 0.06, -H / 2 + 0.045, 0.14, 0.08, 2));
  {
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 16), matBlack);
    mic.position.set(-0.72, -H / 2 + 0.02, 0.14); add(mic);
  }

  // ════════════════ 5 · 做旧四层（贴在正面最外层） ════════════════
  const decal = (canvas, opacity, blending, z, w = 2.34, h = 4.74) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: canvasTex(canvas), transparent: true, opacity, depthWrite: false, blending }));
    m.position.set(0, 0, z); add(m); return m;
  };
  decal(TX.fingerprintTexture(512, 55), 0.24, THREE.AdditiveBlending, FZ + 0.021);
  decal(TX.scratchTexture(512, 123), 0.34, THREE.AdditiveBlending, FZ + 0.022);
  decal(TX.dustTexture(512, 777), 0.55, THREE.NormalBlending, FZ + 0.023);

  return { root, screenMesh };
}
