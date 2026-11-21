// 蝴蝶落药丸 —— 画面层
// 药丸 = 01/06 同尺寸同位置；花瓣回旋同 06 的做法；蝴蝶 = 花瓣（hudie.svg 翅膀 + 细身体），3D 姿态，侧面落在药丸上
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, inOut, TAU, DEG } from '../../core/math.js';
const sm = x => ss(clamp(x));   // ⚠️ core 的 ss 不限制输入范围，超出 0–1 会爆炸；本文件一律用 sm
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { loadPillSprite, drawPill } from '../../core/elements/pill.js';
import { drawPetal, PETAL_BLUES } from '../../core/elements/petal.js';
import { project, CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

export const CONFIG = {
  pillScale: 0.95,        // 同 01 / 06
  wingspan: 0.6,          // 蝴蝶翼展 = 药丸长度 × 0.6
  extraPetals: 260,       // 回旋里多出来、凝聚时淡出的花瓣数
  orbit: [1.25, 3.6],     // 回旋半径范围（× 药丸半长）
  orbitFlat: 0.36,        // 回旋椭圆的扁度（等距视角）
  orbitLayer: 1.0,        // 回旋上下起伏（× 药丸半长）
  petalGrow: 1.9,         // 回旋中花瓣的大小（蝴蝶上的花瓣长 = 40 SVG 单位）
  flyR: 1.5,              // 蝴蝶飞行轨道半径（× 药丸半长）
  flyLift: 0.85,          // 飞行时高出药丸的高度（× 药丸半长）
  omega: 2.0,             // 飞行角速度（rad/s，顺时针）
  landX: 4.5,             // 落点：药丸上沿，沿轴位置（Figma 单位，右偏、避开接缝）
  flapHz: [0.8, 3.6, 0.5],// 振翅频率：成形 → 飞行 → 停落
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const sprite = await loadPillSprite({ digits: false });
  const k = CONFIG.pillScale * u, C = iso(0, 36, 0);
  const half = (CAPSULE.Lc / 2 + CAPSULE.r) * k, PILL_LEN = 2 * half;
  const A = ACTS;

  // ── 蝴蝶 ──
  const B = loadButterfly({ count: 900 }), BF = bfPetals(B), list = BF.list, s = (PILL_LEN * CONFIG.wingspan) / B.span;
  const PETAL = 40 * s;                                                   // 蝴蝶上的花瓣长度（像素）
  const land = project({ t: CONFIG.landX, y: CAPSULE.r, z: 0, nt: 0, ny: 1, nz: 0 }, C, k);

  // 振翅相位表（逐帧确定性）：f(t) 随阶段变化，相位 = ∫2πf dt
  const DT = 1 / 240, phase = [0];
  const hz = t => (t < A.飞舞 ? lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], sm((t - 5.8) / 1.0))
    : t < A.落下 ? CONFIG.flapHz[1] : lerp(CONFIG.flapHz[1], CONFIG.flapHz[2], sm((t - A.落下 - 0.2) / 1.8)));
  for (let t = 0; t < A.结束 + 0.1; t += DT) phase.push(phase[phase.length - 1] + TAU * hz(t) * DT);
  const phaseAt = t => { const i = clamp(t / DT, 0, phase.length - 2), a = Math.floor(i); return lerp(phase[a], phase[a + 1], i - a); };

  // 蝴蝶姿态 / 位置
  const th0 = -0.9;                                                       // 起飞角：药丸右后上方
  const thetaAt = t => th0 + CONFIG.omega * Math.max(0, t - A.飞舞) * (1 - 0.35 * sm((t - A.落下) / 1.8));
  const kLand = t => clamp((t - A.落下) / (A.停落 - A.落下));
  function bfPose(t) {
    const th = thetaAt(t), kl = kLand(t), turn = sm(clamp((t - A.落下 - 0.5) / 1.5));
    const R = CONFIG.flyR * half * (1 - 0.55 * sm(kl)), Ry = R * CONFIG.orbitFlat, lift = CONFIG.flyLift * half * (1 - sm(kl));
    const bob = Math.sin(t * 2.2) * 0.05 * half * (1 - turn);
    let x = C[0] + R * Math.cos(th), y = C[1] - lift + Ry * Math.sin(th) + bob;
    const toLand = sm(clamp((kl - 0.15) / 0.85));
    x = lerp(x, land.x, toLand); y = lerp(y, land.y + 0.6 * u, toLand);   // 身体压低一点，贴住药丸上沿
    // 翅膀抬起角：成形时合拢 → 打开 → 振翅 → 落下时竖起
    const mid = lerp(lerp(60, 38, sm((t - 5.6) / 1.2)), 80, sm((t - A.落下 - 0.6) / 1.6));   // 成形时半开（俯视也读得出蝴蝶），再展开
    const amp = lerp(lerp(0, 34, sm((t - 5.8) / 1.0)), 5, sm((t - A.落下 - 0.4) / 1.8));
    const alpha = clamp(mid + amp * Math.sin(phaseAt(t)), 2, 88) * DEG;
    const bank = lerp(0.38 * -Math.sin(th), 8 * DEG, turn);                // 飞行中顺着转弯倾斜；落下后顺着药丸 8° 倾斜
    const sc = lerp(1 + 0.12 * Math.sin(th), 1, turn);
    const front = kl > 0.5 ? true : Math.sin(th) >= 0;
    return { x, y, alpha, psi: -90 * DEG * turn, el: lerp(70, 24, turn) * DEG, bank, sc, front };
  }

  // ── 回旋花瓣：从左侧吹进来 → 汇入绕药丸的顺时针回旋（同 06）──
  const R1 = rng(77), [r0, r1] = CONFIG.orbit, NP = list.length + CONFIG.extraPetals;
  const sw = Array.from({ length: NP }, () => {
    const rf = r0 + Math.pow(R1(), 1.5) * (r1 - r0);
    return {
      ts: A.乱花 + Math.pow(R1(), 0.9) * 2.2, rf, ang0: R1() * TAU, w: 1.15 / Math.sqrt(rf / r0), roll: (R1() - 0.5) * 0.4,
      lay: (R1() - 0.5) * 2 * CONFIG.orbitLayer * half, layF: 0.5 + R1() * 0.7,
      sx: -0.05 * W - R1() * 0.15 * W, sy: lerp(0.2, 0.62, R1()) * H, vx: (0.35 + R1() * 0.3) * W, vy: (R1() - 0.5) * 0.12 * H,
      spin: (R1() - 0.5) * 7, flipF: 3 + R1() * 4, ph: R1() * TAU, a: 0.65 + R1() * 0.35, wob: (R1() - 0.5) * 1.2,
      len: PETAL * (0.95 + R1() * 0.5), tones: PETAL_BLUES[Math.floor(R1() * PETAL_BLUES.length)],
    };
  });
  function swirl(p, t) {
    const e = t - p.ts; if (e <= 0) return null;
    const go = 1 - Math.exp(-e * 1.4), fx = p.sx + p.vx * go, fy = p.sy + p.vy * go + Math.sin(e * 4 + p.ph) * 8 * u;
    const grow = 1 + 0.12 * sm(clamp((t - A.漫天) / 3)), th = p.ang0 + p.w * (t - A.乱花) * 0.8, Rr = p.rf * half * grow;
    let ox = Rr * Math.cos(th), oy = Rr * CONFIG.orbitFlat * Math.sin(th) + p.lay * Math.cos(e * p.layF + p.ph);
    const cr = Math.cos(p.roll), sr = Math.sin(p.roll); [ox, oy] = [ox * cr - oy * sr, ox * sr + oy * cr];
    const kb = sm(clamp(e / 2.0)), depth = Math.sin(th);
    const tang = Math.atan2(Rr * CONFIG.orbitFlat * Math.cos(th), -Rr * Math.sin(th)) + p.roll + Math.PI / 2;
    return {
      x: lerp(fx, C[0] + ox, kb), y: lerp(fy, C[1] + oy, kb), front: kb < 0.5 ? true : depth > 0, th,
      alpha: p.a * sm(clamp(e / 0.3)) * lerp(1, 0.55 + 0.45 * (depth + 1) / 2, kb),
      size: p.len * lerp(1, CONFIG.petalGrow * 0.8 * (0.75 + 0.25 * (depth + 1) / 2), kb), ang: lerp(p.spin * e + p.ph, tang + p.wob + 0.4 * Math.sin(e * 2 + p.ph), kb),
      flip: Math.cos(e * p.flipF + p.ph),
    };
  }

  // ── 凝聚的对应关系：按回旋位置的角度排序 ←→ 按蝴蝶（俯视）的角度排序，顺时针依次收拢 ──
  const gA = swAngles(A.凝聚), order = sw.map((_, i) => i).sort((a, b) => gA[a] - gA[b]);
  function swAngles(t) { return sw.map(p => { const st = swirl(p, t); return st ? (((Math.atan2(st.y - C[1], st.x - C[0])) % TAU) + TAU) % TAU : 0; }); }
  const tgtOrder = list.map((p, i) => i).sort((a, b) => ang3(list[a]) - ang3(list[b]));
  function ang3(p) { return (((Math.atan2(-p.f, p.side * p.a)) % TAU) + TAU) % TAU; }
  const assign = new Array(NP).fill(-1);
  order.forEach((si, rank) => { if (rank < list.length) assign[si] = tgtOrder[rank]; });
  const rankOf = new Array(NP); order.forEach((si, rank) => (rankOf[si] = rank / NP));
  const RR = rng(131), g0 = sw.map((_, i) => A.凝聚 + rankOf[i] * 1.3 + RR() * 0.25), GD = 1.2;

  const placed = {};
  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    const pose = bfPose(t), cb = Math.cos(pose.bank), sb = Math.sin(pose.bank);
    const formed = t >= A.凝聚;
    const items = [];
    for (let i = 0; i < NP; i++) {
      const p = sw[i], st = swirl(p, t); if (!st) continue;
      let { x, y, front, alpha, size, ang, flip } = st, sortKey = -1e3;
      if (formed && t >= g0[i]) {
        const kg = inOut(clamp((t - g0[i]) / GD)), ti = assign[i];
        if (ti >= 0) {
          const q = bfPlace(list[ti], BF.rootF, { alpha: pose.alpha, psi: pose.psi, el: pose.el, s: s * pose.sc }, placed);
          const bx = pose.x + q.sx * cb - q.sy * sb, by = pose.y + q.sx * sb + q.sy * cb;
          x = lerp(x, bx, kg); y = lerp(y, by, kg); size = lerp(size, PETAL * pose.sc * list[ti].size, kg); alpha = lerp(alpha, list[ti].alpha, kg);
          ang = lerp(ang, q.ang + pose.bank, kg); flip = lerp(flip, q.flip, kg);
          front = kg < 0.5 ? front : pose.front; if (kg >= 1) sortKey = q.depth;
          items.push({ x, y, size, ang, flip, tones: kg > 0.5 ? list[ti].tone : p.tones, alpha, front, key: sortKey });
          continue;
        }
        // 多余的花瓣：飞向蝴蝶中心的同时淡出
        x = lerp(x, pose.x, kg * 0.8); y = lerp(y, pose.y, kg * 0.8); alpha *= 1 - sm(kg * 1.15); size *= 1 - 0.4 * kg;
        if (alpha <= 0.004) continue;
      }
      items.push({ x, y, size, ang, flip, tones: p.tones, alpha, front, key: sortKey });
    }
    // 绘制：背面层 → 药丸 → 前面层；蝴蝶上的花瓣按深度排序
    const draw = front => items.filter(it => it.front === front).sort((a, b) => a.key - b.key).forEach(it => drawPetal(ctx, it.x, it.y, it.size, it.ang, it.flip, it.tones, it.alpha));
    draw(false); drawPill(ctx, sprite, C[0], C[1], k); draw(true);
    ctx.globalAlpha = 1;
  }
  return { render };
}
