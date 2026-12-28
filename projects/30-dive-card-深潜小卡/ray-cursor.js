// ════════════════════════════════════════════════════════════════
//  Ray Cursor · 鳐形光标（方案 1 第 09 格）
//
//  一条点阵鳐鱼当鼠标指针：
//    · 鼻尖 = 指针热点，身体用「浮力弹簧」追指针（略微过冲再坐稳）
//    · 移动时朝速度方向转身，拍动加快；静止时轻轻摆动
//    · 尾尖持续洒下磷光小方点，1.5 s 内慢慢褪去
//    · 悬停在组件上：靠目标那一侧的翼卷起来（p.curl / curlSide）
//    · 点击：脉冲沿鳍条从鼻尖扫到尾根（S.pulse），落点荡出一圈回声，
//      并留下一团 2.6 s 的磷光余辉
//
//  纯 Canvas 2D 平涂；不用 Math.random / Date.now，状态全靠 update(dt) 推进，
//  同一串 dt 得到同一帧 → 可逐帧导出。
// ════════════════════════════════════════════════════════════════
import { clamp, TAU } from '../../core/math.js';
import { createRay, drawRay, CONFIG } from './ray.js';

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
const angleLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function createRayCursor(opts = {}) {
  const ku = opts.ku ?? 1.7;          // 世界单位 → 屏幕像素
  const ray = createRay(CONFIG);

  // 等距投影会把角度压扁：预生成 yaw → 屏幕朝向角 的查表
  const yawTable = [];
  for (let i = 0; i < 720; i++) {
    const y = -Math.PI + (i / 720) * TAU;
    const px = (Math.cos(y) - Math.sin(y)) * C30;
    const py = (Math.cos(y) + Math.sin(y)) * S30;
    yawTable.push({ y, phi: Math.atan2(py, px) });
  }
  function yawFor(phi) {
    let best = 0, err = Infinity;
    for (const e of yawTable) {
      const d = Math.abs(Math.atan2(Math.sin(e.phi - phi), Math.cos(e.phi - phi)));
      if (d < err) { err = d; best = e.y; }
    }
    return best;
  }
  // 机体局部坐标 ax（沿身轴，鼻尖 +L/2 → 尾尖 -(L/2+TL)）→ 屏幕偏移
  const localToScreen = (ax, yaw) => [
    ax * (Math.cos(yaw) - Math.sin(yaw)) * C30 * ku,
    ax * (Math.cos(yaw) + Math.sin(yaw)) * S30 * ku,
  ];

  let time = 0;
  let pointer = { x: 540, y: 675 };
  let nose = { x: 540, y: 675 };      // 鼻尖（= 指针热点）
  let vel = { x: 0, y: 0 };
  let heading = 1.15;                  // 屏幕朝向角（先朝右下）
  let yaw = yawFor(heading);
  let phase = 0;
  let curl = 0, curlSide = 1;
  let spN = 0;                         // 速度归一化 0..1（拍动幅度用）
  let pulse = -1;                      // -1 = 无脉冲；0..1 = 沿身轴扫过
  let rings = [];                      // 点击回声
  let after = [];                      // 磷光余辉
  let trail = [];                      // 尾迹
  let emitAcc = 0;
  let hover = null;
  let targets = [];

  function setPointer(x, y) { pointer.x = x; pointer.y = y; }
  function setTargets(list) { targets = list; }

  function press() {
    pulse = 0;
    rings.push({ x: pointer.x, y: pointer.y, age: 0 });
    after.push({ x: pointer.x, y: pointer.y, age: 0 });
    return hover;
  }

  function update(dt) {
    dt = Math.min(dt, 1 / 20);
    time += dt;

    // ── 浮力弹簧：朝指针追，略过冲
    const W = 15, Z = 0.68;
    vel.x += ((pointer.x - nose.x) * W * W - vel.x * 2 * Z * W) * dt;
    vel.y += ((pointer.y - nose.y) * W * W - vel.y * 2 * Z * W) * dt;
    nose.x += vel.x * dt;
    nose.y += vel.y * dt;
    const speed = Math.hypot(vel.x, vel.y);
    spN = clamp(speed / 600);

    // ── 朝向：移动时朝速度方向；静止时极慢地左右摆
    if (speed > 24) heading = angleLerp(heading, Math.atan2(vel.y, vel.x), 1 - Math.exp(-dt * 9));
    else heading += Math.sin(time * 0.7) * 0.25 * dt;
    yaw = yawFor(heading);

    // ── 拍动：游得越快拍得越猛
    phase += dt * TAU * (0.80 + 0.9 * spN);

    // ── 悬停：靠目标那一侧的翼卷起来
    hover = null;
    for (const tg of targets) {
      if (pointer.x >= tg.x && pointer.x <= tg.x + tg.w && pointer.y >= tg.y && pointer.y <= tg.y + tg.h) { hover = tg; break; }
    }
    if (hover) {
      const cx = hover.x + hover.w / 2, cy = hover.y + hover.h / 2;
      const zx = (-Math.sin(yaw) - Math.cos(yaw)) * C30;      // zeta > 0 那侧翼在屏幕上的方向
      const zy = (-Math.sin(yaw) + Math.cos(yaw)) * S30;
      curlSide = (cx - nose.x) * zx + (cy - nose.y) * zy > 0 ? 1 : -1;
    }
    curl += ((hover ? 0.85 : 0) - curl) * (1 - Math.exp(-dt * 10));

    // ── 点击脉冲 / 回声环 / 余辉
    if (pulse >= 0) { pulse += dt / 0.55; if (pulse > 1.12) pulse = -1; }
    for (const r of rings) r.age += dt;
    rings = rings.filter(r => r.age < 1.8);
    for (const a of after) a.age += dt;
    after = after.filter(a => a.age < 2.6);

    // ── 尾迹磷光：从尾尖持续洒下（确定性抖动，不用 Math.random）
    emitAcc += dt;
    const stepT = 0.035;
    while (emitAcc > stepT) {
      emitAcc -= stepT;
      const [tx, ty] = localToScreen(-(ray.L / 2 + ray.TL), yaw);
      const j1 = Math.sin(time * 12.9898) * 43758.5453, j2 = Math.sin(time * 78.233) * 12543.123;
      const f1 = j1 - Math.floor(j1), f2 = j2 - Math.floor(j2);
      trail.push({
        x: nose.x + tx + (f1 - 0.5) * 10,
        y: nose.y + ty + (f2 - 0.5) * 10,
        age: 0, life: 1.5, size: 2 + f1 * 2.2,
      });
    }
    for (const p of trail) p.age += dt;
    trail = trail.filter(p => p.age < p.life);
  }

  function draw(ctx) {
    // 1. 点击余辉（磷光衰减）
    for (const a of after) {
      const q = a.age / 2.6, r = 70 + q * 60;
      const g = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, r);
      g.addColorStop(0, `rgba(140,195,255,${0.42 * (1 - q) * (1 - q)})`);
      g.addColorStop(0.5, `rgba(96,158,255,${0.16 * (1 - q) * (1 - q)})`);
      g.addColorStop(1, 'rgba(96,158,255,0)');
      ctx.save(); ctx.fillStyle = g; ctx.fillRect(a.x - r, a.y - r, r * 2, r * 2); ctx.restore();
    }
    // 2. 点击回声环
    for (const r of rings) {
      const q = r.age / 1.6, rad = 8 + (1 - Math.pow(1 - clamp(q), 3)) * 96;
      ctx.save();
      ctx.strokeStyle = `rgba(150,200,255,${0.55 * Math.pow(1 - clamp(q), 1.6)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // 3. 尾迹磷光
    ctx.save();
    for (const p of trail) {
      const q = p.age / p.life;
      ctx.globalAlpha = 0.55 * (1 - q) * (1 - q);
      ctx.fillStyle = '#9CC6FF';
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();

    // 4. 鱼身
    const [nx, ny] = localToScreen(ray.L / 2, yaw);
    const cx = nose.x - nx, cy = nose.y - ny;      // 机体中心在屏幕上

    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 64);
    g.addColorStop(0, 'rgba(96,158,255,0.26)');
    g.addColorStop(1, 'rgba(96,158,255,0)');
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(cx - 64, cy - 64, 128, 128); ctx.restore();

    const iso = (X, Y, Z) => [
      cx + (X - Z) * C30 * ku,
      cy + ((X + Z) * S30 - Y) * ku,
      X + Z,
    ];
    const pose = {
      x: 0, z: 0, alt: 0,
      yaw,
      pitch: 0.08,
      roll: clamp(-vel.x * 0.0002 + vel.y * 0.00012, -0.14, 0.14),
      amp: 0.30 + 0.70 * spN,
      curl, curlSide,
      phase,
      breathe: 1,
    };
    ctx.save();
    drawRay(ctx, ray, pose, ku, { enter: 1, dotSize: 1, pulse: Math.max(0, pulse) }, iso);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    setPointer, setTargets, press, update, draw,
    get hover() { return hover; },
    get pulse() { return pulse; },
    get heading() { return heading; },
    get position() { return { x: nose.x, y: nose.y }; },
  };
}
