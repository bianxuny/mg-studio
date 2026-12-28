// ════════════════════════════════════════════════════════════════
//  画面层：只负责「画什么」，render(t) 只依赖 t 和 S → 可逐帧精确导出
//  规则：不用 Math.random / Date.now（用 rng(seed)）；每次绘制前重置 globalAlpha
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, rgba } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { createRay, placeRay, drawRay, halfSpan, bodyPoint, CONFIG } from './ray.js';
import { createSkeleton, drawBones } from './bones.js';

export { CONFIG };

// 字形：页面上加载了 IBM Plex Mono；没加载上就退回等宽
const HUD = '#33383E';
const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;

export async function createScene(canvas, S, F) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originY: 0.70 });
  const k = u;                      // 世界单位 → 屏幕像素（等距投影自带 1:1 缩放）

  const ray = createRay(CONFIG);
  // 骨骼直接映在主鱼身上（?nobones=1 关掉，?nofish=1 只看骨架）
  const Q = new URLSearchParams(location.search);
  // 外部页面（39 表盘光束）可在 createScene 前设 window.__MG_SCENE_OPTS 覆盖：nobones / nofish / ring / ringGain
  const OPT = (typeof window !== 'undefined' && window.__MG_SCENE_OPTS) || {};
  const NO_BONES = Q.has('nobones') || !!OPT.nobones;
  const skel = NO_BONES ? null : createSkeleton(ray);
  const NO_FISH = Q.has('nofish') || !!OPT.nofish;
  const RING = OPT.ring || HUD, RING_GAIN = OPT.ringGain ?? 1;

  // 两条伴游的粒子鱼：更小、更远，各有自己的阵发-滑翔节奏
  const rayB = createRay({ ...CONFIG, seed: 141, span: 15, len: 24, tail: 14 });
  const rayC = createRay({ ...CONFIG, seed: 205, span: 18, len: 29, tail: 17 });
  const r = rng(91);

  // ── 阵发-滑翔：真实鳐鱼不会匀速一直拍，而是拍几下、张开滑一段再拍
  //    beat 0 = 完全滑翔（翼面几乎放平），1 = 全力拍动
  const glideAt = t => {
    const beat = 0.5 + 0.35 * Math.sin(t * 0.52 + 0.6) + 0.15 * Math.sin(t * 1.17 + 2.3);
    return ss(clamp((beat - 0.22) / 0.60));
  };

  // ── 相位查表：拍动频率会变（滑翔时降到最低、刺击时加快），用积分保证任意 t 都能直接求值
  const DUR = ACTS.结束;
  const hzAt = t => CONFIG.hz * (0.70 + 0.50 * glideAt(t))
    * (1 + 0.55 * ss(clamp((t - 16.2) / 0.5)) * (1 - ss(clamp((t - 17.8) / 1.0))));
  const NPH = Math.ceil(DUR * 480);
  const PH = new Float64Array(NPH + 1);
  for (let i = 1; i <= NPH; i++) PH[i] = PH[i - 1] + hzAt((i - 0.5) * DUR / NPH) * TAU * (DUR / NPH);
  const phaseAt = t => {
    const x = clamp(t / DUR) * NPH, i = Math.floor(x), f = x - i;
    return lerp(PH[i], PH[Math.min(NPH, i + 1)], f);
  };

  // 遥测追踪点：贴在机身几个位置（参考图里的方框）
  const probes = [
    { t: 0.10, zeta: 0.00, dly: 0.00 },
    { t: 0.32, zeta: -0.82, dly: 0.09 },
    { t: 0.32, zeta: 0.82, dly: 0.17 },
    { t: 0.62, zeta: -0.46, dly: 0.25 },
    { t: 0.88, zeta: 0.10, dly: 0.33 },
  ];

  // ── 三条鱼各自的航迹：从画面外进场 → 在高处平游一段 → 按错开的节奏沿 +Z 下潜
  // ── 一条公共航迹，三条鱼错开时间、各走一条平行的车道：像一列鱼群，
  //    进场 → 高处平游 → 下潜 → 从画面底部游出去，全程互不交叉
  //    关键帧：[时间(沿航迹的秒), X, Z, 高度]
  const ROUTE = [
    [0.0, -144, -66, 66], [2.0, -71, -20, 64], [6.0, -25, 3, 61], [10.0, 14, 30, 56],
    [13.0, 43, 50, 42], [16.0, 73, 73, 30], [19.0, 92, 95, 27], [21.0, 120, 123, 26],
    [24.0, 181, 185, 25],
  ];

  // 关键帧之间用 Catmull-Rom 插值：速度连续，不会在拐点「一顿一顿」
  function crPos(kf, t) {
    const n = kf.length;
    if (t <= kf[0][0]) return { x: kf[0][1], z: kf[0][2], alt: kf[0][3] };
    if (t >= kf[n - 1][0]) { const l = kf[n - 1]; return { x: l[1], z: l[2], alt: l[3] }; }
    let i = 0;
    while (i < n - 2 && t > kf[i + 1][0]) i++;
    const p0 = kf[Math.max(0, i - 1)], p1 = kf[i], p2 = kf[i + 1], p3 = kf[Math.min(n - 1, i + 2)];
    const u = (t - p1[0]) / (p2[0] - p1[0]);
    const cr = (a0, b0, c0, d0) => 0.5 * ((2 * b0) + (-a0 + c0) * u
      + (2 * a0 - 5 * b0 + 4 * c0 - d0) * u * u + (-a0 + 3 * b0 - 3 * c0 + d0) * u * u * u);
    return { x: cr(p0[1], p1[1], p2[1], p3[1]), z: cr(p0[2], p1[2], p2[2], p3[2]), alt: cr(p0[3], p1[3], p2[3], p3[3]) };
  }

  // 从航迹推出朝向、俯仰、坡度、振幅：朝向取切线，俯仰取自高度变化率
  // opt: delay 出发延迟、lane 车道横向偏移、to/pf/po 拍动相位
  function poseOn(t, opt = {}) {
    const s = t - (opt.delay ?? 0);
    const route = OPT.route || ROUTE;       // 外部（39 表盘）可换一条自制航迹（比如结尾的 U 形回环）
    const pos = crPos(route, s);
    const ahead = crPos(route, s + 0.08);
    const far = crPos(route, s + 0.30);
    let tx = ahead.x - pos.x, tz = ahead.z - pos.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;

    // 沿法线方向平移一条车道：三条鱼各走各的平行线，不会交叉
    const lane = opt.lane ?? 0;
    const x0 = pos.x - tz * lane;
    const z0 = pos.z + tx * lane;

    const yaw = Math.atan2(tz, tx);
    const yaw2 = Math.atan2(far.z - pos.z, far.x - pos.x);
    const climb = (ahead.alt - pos.alt) / 0.08;
    const dy = ((yaw2 - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const g = glideAt(t + (opt.to ?? 0));
    // 滚轮转向：外部（39 表盘光束）通过 window.__MG_SCENE_OPTS.steer 传弧度 → 偏航 + 横向偏移 + 侧倾
    const st = OPT.steer || 0;
    const lat = st * 26;
    const dashD = opt.dash ? (S.dash ?? 0) * 10 : 0;

    return {
      x: x0 + Math.cos(yaw) * dashD - Math.sin(yaw) * lat,
      z: z0 + Math.sin(yaw) * dashD + Math.cos(yaw) * lat,
      alt: pos.alt,
      yaw: yaw + st,
      pitch: 0.02 + clamp(climb * 0.045, -0.20, 0.20),
      roll: clamp(-dy * 0.9, -0.42, 0.42) + Math.sin(phaseAt(t) * 0.55 + (opt.to ?? 0)) * 0.03 + st * 0.18,
      amp: (S.amp ?? 1) * (0.28 + 0.72 * g),
      curl: S.curl ?? 0,
      curlSide: -1,
      phase: phaseAt(t) * (opt.pf ?? 1) + (opt.po ?? 0),
      breathe: 1 + Math.sin(t * 0.72 + 0.5) * 0.008,
    };
  }

  const pose = t => poseOn(t, { dash: true });

  const probeWorld = (pr, p) => {
    const hw = ray.span * Math.max(0.02, 0.34 * Math.sin(Math.PI * clamp(pr.t)));
    return placeRay(ray, p, { t: pr.t, zeta: pr.zeta, z: pr.zeta * hw, d: pr.t * ray.L }, k, iso);
  };

  // 两条伴游鱼：同一条航迹，出发时间错开 1.6s，各走一条平行车道
  const MATES = [
    { ray: rayB, a: 0.52, opt: { delay: 1.6, lane: 17, to: 1.9, pf: 0.92, po: 0.7 } },
    { ray: rayC, a: 0.66, opt: { delay: 3.2, lane: -17, to: 3.4, pf: 1.15, po: 2.2 } },
  ];

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);

    const z = S.zoom;
    ctx.translate(W / 2, H * 0.56); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.56);

    const p = pose(t);

    // 外部（40 触控条光束）只要姿态、不要 26 自己的画面：把主鱼 / 伴游鱼的姿态和 ray 交给回调后直接返回
    if (OPT.onPose) {
      OPT.onPose({
        main: { ray, p },
        mates: MATES.map(m => ({ ray: m.ray, p: poseOn(t, m.opt), a: m.a })),
      }, t, S);
      if (OPT.poseOnly) return;
    }

    // 外部（39 表盘光束）可读主鱼头部在画面里的位置（含缩放）与世界航向：把罗盘 HUD 装在鱼头上
    if (OPT.onMain) {
      const zx = W / 2, zy = H * 0.56;
      const a = bodyPoint(p, k, iso, 15, 0, 0, CONFIG);
      const st = OPT.steer || 0;
      OPT.onMain({
        x: zx + (a[0] - zx) * z,
        y: zy + (a[1] - zy) * z,
        yaw: p.yaw, yaw0: p.yaw - st,     // 当前世界航向 / 未转向时的航向（弧度）
      });
    }

    drawIsoGrid(ctx, iso, u, { extent: 82, step: 7, alpha: 0.8 });

    // HUD 地面层：环、刻度、扫描扇形
    const hub = { x: 0, z: 0 };
    drawRing(ctx, hub, t, S);

    // 伴游鱼先画：更小更淡，压在环之上、主鱼之下
    for (const m of MATES) drawRay(ctx, m.ray, poseOn(t, m.opt), k, S, iso, m.a);

    if (!NO_FISH) drawRay(ctx, ray, p, k, S, iso);
    // 骨骼映在主鱼身上
    if (skel) drawBones(ctx, skel, p, k, iso, NO_FISH ? 0.95 : 0.80);

    // HUD 机载层：追踪框、引线、速度矢量、读数
    drawProbes(ctx, p, t, S);
    drawLabels(ctx, p, t, S);

    // 片尾整体淡出到白底
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1 - clamp(S.fade ?? 1);
    ctx.fillStyle = P.white;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }

  // ── 地面：同心环 + 刻度 + 雷达扫描
  function drawRing(ctx, hub, t, S) {
    const a0 = ss(clamp(S.enter * 1.4));
    if (a0 <= 0.001) return;
    const path = (rad) => {
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const th = (i / 96) * TAU;
        const [x, y] = iso(hub.x + Math.cos(th) * rad, 0, hub.z + Math.sin(th) * rad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.lineWidth = Math.max(0.6, 0.14 * u);
    ctx.strokeStyle = RING;

    // 外环
    ctx.globalAlpha = Math.min(1, 0.46 * RING_GAIN) * a0; path(36); ctx.stroke();
    // 内环
    ctx.globalAlpha = Math.min(1, 0.28 * RING_GAIN) * a0; path(21); ctx.stroke();
    // 虚线内圈
    ctx.globalAlpha = Math.min(1, 0.34 * RING_GAIN) * a0;
    ctx.setLineDash([2.2 * u, 4.4 * u]);
    path(28); ctx.stroke();
    ctx.setLineDash([]);

    // 刻度
    ctx.globalAlpha = Math.min(1, 0.52 * RING_GAIN) * a0;
    for (let i = 0; i < 36; i++) {
      const th = (i / 36) * TAU, long = i % 3 === 0;
      const r0 = 36, r1 = 36 - (long ? 3.4 : 1.9) * (i % 2 ? 0.6 : 1);
      const [x0, y0] = iso(hub.x + Math.cos(th) * r0, 0, hub.z + Math.sin(th) * r0);
      const [x1, y1] = iso(hub.x + Math.cos(th) * r1, 0, hub.z + Math.sin(th) * r1);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    // 扫描扇形：拖尾 + 前沿
    const sweep = t * 0.9;
    const trail = 16;
    for (let i = 0; i < trail; i++) {
      const th = sweep - i * 0.022;
      ctx.globalAlpha = Math.min(1, 0.40 * RING_GAIN) * a0 * Math.pow(1 - i / trail, 2);
      ctx.lineWidth = Math.max(0.5, 0.16 * u);
      const [x0, y0] = iso(hub.x, 0, hub.z);
      const [x1, y1] = iso(hub.x + Math.cos(th) * 36, 0, hub.z + Math.sin(th) * 36);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ── 追踪框 + 引线汇到 TARGET
  function drawProbes(ctx, p, t, S) {
    if (S.track <= 0.001) return;

    // 目标点落在机身正前方、地面上
    const [tx, ty] = iso(0, 0, 0);
    const tk = ss(clamp((S.track - 0.12) / 0.5));

    ctx.save();
    ctx.lineWidth = Math.max(0.5, 0.13 * u);
    ctx.strokeStyle = HUD;

    // TARGET 框
    if (tk > 0) {
      const s = 9 * u, arm = s * 0.55;
      ctx.globalAlpha = 0.90 * tk;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = tx + dx * s, py = ty + dy * s;
        ctx.beginPath();
        ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.55 * tk;
      ctx.beginPath();
      ctx.moveTo(tx - s * 0.34, ty); ctx.lineTo(tx + s * 0.34, ty);
      ctx.moveTo(tx, ty - s * 0.34); ctx.lineTo(tx, ty + s * 0.34);
      ctx.stroke();
    }

    // 机身追踪点
    for (let i = 0; i < probes.length; i++) {
      const pr = probes[i];
      const kk = ss(clamp((S.track - pr.dly) / 0.42));
      if (kk <= 0) continue;
      const [sx, sy] = probeWorld(pr, p);
      const g = 8.5 * u * (0.8 + 0.2 * kk);
      const arm = 3 * u * kk;

      ctx.globalAlpha = 0.26 * kk;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(lerp(sx, tx, 0.84), lerp(sy, ty, 0.84));
      ctx.stroke();

      ctx.globalAlpha = 0.78 * kk;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const px = sx + dx * g, py = sy + dy * g;
        ctx.beginPath();
        ctx.moveTo(px - dx * arm, py); ctx.lineTo(px, py); ctx.lineTo(px, py - dy * arm);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 读数：极小的等宽字，只在锁定之后出现
  function drawLabels(ctx, p, t, S) {
    if (S.track <= 0.001) return;
    const kk = ss(clamp((S.track - 0.1) / 0.55));
    const [sx, sy] = iso(p.x, p.alt, p.z);
    const fs = Math.max(10, 1.75 * u);
    ctx.save();
    ctx.fillStyle = HUD;
    ctx.font = MONO(fs);
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.88 * kk;
    ctx.fillText('RAJ-26', sx + 20 * u, sy - 26 * u);
    ctx.fillText(`X ${Math.round(sx * 10)}  Y ${Math.round(sy * 10)}`, sx + 20 * u, sy - 26 * u + fs * 1.5);

    ctx.globalAlpha = 0.72 * kk;
    ctx.fillText('TRACKING 05', 34 * u, H - 40 * u);
    ctx.fillText(`λ ${(CONFIG.k / TAU * 2).toFixed(2)}L   f ${hzAt(t).toFixed(2)}Hz`, 34 * u, H - 40 * u + fs * 1.6);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return { render };
}
