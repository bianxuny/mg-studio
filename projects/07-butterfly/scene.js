// 蝴蝶落药丸 —— 画面层
// 药丸 = 01/06 同尺寸同位置；花瓣吹入 + 回旋同 06 的做法；蝴蝶 = 花瓣（hudie.svg 翅膀 + 细身体），3D 飞行，侧面落在药丸上
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, inOut, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawGlow } from '../../core/sprites.js';
import { loadPillSprite, drawPill } from '../../core/elements/pill.js';
import { drawPetal, PETAL_BLUES } from '../../core/elements/petal.js';
import { project, CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));   // ⚠️ core 的 ss 不限制输入范围，超出 0–1 会爆炸；本文件一律用 sm

export const CONFIG = {
  pillScale: 0.95,        // 同 01 / 06
  wingspan: 0.4,          // 蝴蝶翼展 = 药丸长度 × 0.4（2/5）
  extraPetals: 220,       // 回旋里多出来、凝聚时淡出的花瓣数
  orbit: [1.25, 3.6], orbitFlat: 0.36, orbitLayer: 1.0, petalGrow: 1.9,   // 回旋（同 06）
  flyR: 1.45,             // 飞行轨道半径（屏幕上 × 药丸半长）
  flyH: 0.85,             // 飞行高度（× 药丸半长）
  omega: 2.3,             // 飞行角速度（rad/s，顺时针）
  bank: 0.5,              // 转弯时身体向内倾斜的程度
  camEl: [55, 35.26],     // 蝴蝶的相机仰角：飞行（偏俯视，翅膀好读）→ 落地（与地面等距一致）
  landX: 4.5,             // 落点：药丸上沿，沿轴位置（Figma 单位，右偏、避开接缝）
  flapHz: [0.8, 3.0, 0.5],// 振翅频率：成形 → 飞行 → 停落
  shed: 320,              // 飞行时从翅膀边缘飘落的花瓣数
};

const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const sprite = await loadPillSprite({ digits: false });
  const k = CONFIG.pillScale * u, C = iso(0, 36, 0);
  const half = (CAPSULE.Lc / 2 + CAPSULE.r) * k, PILL_LEN = 2 * half, A = ACTS;

  // ── 蝴蝶 ──
  const B = loadButterfly(), BF = bfPetals(B), list = BF.list, s = (PILL_LEN * CONFIG.wingspan) / B.span;
  console.log('[07] butterfly petals', list.length, 'wing', B.wings.map(w => w.length));
  const PETAL = 46 * s;                                                         // 蝴蝶上的花瓣长度（像素）
  const land = project({ t: CONFIG.landX, y: CAPSULE.r, z: 0, nt: 0, ny: 1, nz: 0 }, C, k);
  const LFWD = [Math.SQRT1_2, 0, -Math.SQRT1_2];                                // 落地朝向：屏幕右（世界 +X −Z）

  // 时间表：振翅相位 / 飞行角（逐帧确定性）
  const DT = 1 / 240, phase = [0], theta = [-95 * DEG];
  const hz = t => (t < A.飞舞 ? lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], sm((t - 5.9) / 0.9)) : t < A.落下 ? CONFIG.flapHz[1] : lerp(CONFIG.flapHz[1], CONFIG.flapHz[2], sm((t - A.落下 - 0.2) / 1.8)));
  const om = t => (t < A.飞舞 ? 0 : CONFIG.omega * (1 - 0.35 * sm((t - A.落下) / 1.8)));
  for (let t = 0; t < A.结束 + 0.2; t += DT) { phase.push(phase[phase.length - 1] + TAU * hz(t) * DT); theta.push(theta[theta.length - 1] + om(t) * DT); }
  const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };
  const kLand = t => clamp((t - A.落下) / (A.停落 - A.落下));

  const Rw0 = (CONFIG.flyR * half) / (Math.sqrt(1.5) * u), H0 = (CONFIG.flyH * half) / u;   // 世界半径 / 高度（世界单位 = u 像素）
  const undul = th => 7 * Math.sin(0.9 * th + 2) + 3 * Math.sin(2.3 * th);
  // 路径 + 姿态
  function path(t) {
    const th = tab(theta, t), kl = kLand(t), turn = sm((t - A.落下 - 0.5) / 1.5), toLand = sm((kl - 0.15) / 0.85), fly = t >= A.飞舞 ? 1 : 0;
    const R = Rw0 * (1 + 0.2 * Math.sin(th + 0.7)) * (1 - 0.55 * sm(kl));
    const Yh = (H0 + undul(th)) * (1 - sm(kl)) + fly * 0.7 * Math.sin(tab(phase, t) * 2) * (1 - turn);
    const X = R * Math.cos(th), Z = R * Math.sin(th), Y = 36 + Yh;
    const [sx, sy] = iso(X, Y, Z);
    // 朝向：沿飞行方向（水平切线 + 高度起伏的俯仰），转弯时身体向内倾斜；落地时转向屏幕右
    const dYdth = (undul(th + 0.05) - undul(th - 0.05)) / 0.1, pitch = clamp(dYdth / Rw0, -0.5, 0.5) * 0.6;
    let fwd = norm([-Math.sin(th), pitch, Math.cos(th)]);
    const inside = [-Math.cos(th), 0, -Math.sin(th)], bankF = CONFIG.bank * fly * (1 - turn);
    let up = norm([inside[0] * bankF, 1, inside[2] * bankF]);
    fwd = norm(mix3(fwd, LFWD, turn)); up = norm(mix3(up, [0, 1, 0], turn));
    up = norm([up[0] - fwd[0] * (up[0] * fwd[0] + up[1] * fwd[1] + up[2] * fwd[2]), up[1] - fwd[1] * (up[0] * fwd[0] + up[1] * fwd[1] + up[2] * fwd[2]), up[2] - fwd[2] * (up[0] * fwd[0] + up[1] * fwd[1] + up[2] * fwd[2])]);
    const right = cross(fwd, up);
    return {
      x: lerp(sx, land.x, toLand), y: lerp(sy, land.y + 0.6 * u, toLand), fwd, up, right,
      el: lerp(CONFIG.camEl[0], CONFIG.camEl[1], turn) * DEG, tilt: 8 * DEG * turn, sc: lerp(1 + 0.1 * Math.sin(th + Math.PI / 4), 1, turn),
      front: kl > 0.5 ? true : Math.cos(th) + Math.sin(th) >= 0,
    };
  }
  function alphaAt(t) {   // 翅膀抬起角：成形半开 → 展开 → 振翅（带滑翔）→ 落下时竖起
    const mid = lerp(lerp(60, 38, sm((t - 5.8) / 1.0)), 80, sm((t - A.落下 - 0.6) / 1.6));
    const glide = 0.72 + 0.28 * Math.cos(t * 2.1) ** 2;
    const amp = lerp(lerp(0, 34, sm((t - 6.0) / 0.9)), 5, sm((t - A.落下 - 0.4) / 1.8)) * glide;
    return clamp(mid + amp * Math.sin(tab(phase, t)), 2, 88) * DEG;
  }
  const posePose = t => ({ ...path(t), alpha: alphaAt(t) });
  const place = (item, P0, out) => {
    bfPlace(item, BF.rootF, { alpha: P0.alpha, right: P0.right, fwd: P0.fwd, up: P0.up, s: s * P0.sc, el: P0.el }, out);
    const ct = Math.cos(P0.tilt), st = Math.sin(P0.tilt), x = out.sx * ct - out.sy * st, y = out.sx * st + out.sy * ct;
    out.sx = x; out.sy = y; out.ang += P0.tilt; return out;
  };

  // ── 回旋花瓣：从左侧吹进来 → 汇入绕药丸的顺时针回旋（同 06）──
  const R1 = rng(77), [r0, r1] = CONFIG.orbit, NP = list.length + CONFIG.extraPetals;
  const sw = Array.from({ length: NP }, () => {
    const rf = r0 + Math.pow(R1(), 1.5) * (r1 - r0);
    return {
      ts: A.乱花 + Math.pow(R1(), 0.9) * 2.2, rf, ang0: R1() * TAU, w: 1.15 / Math.sqrt(rf / r0), roll: (R1() - 0.5) * 0.4,
      lay: (R1() - 0.5) * 2 * CONFIG.orbitLayer * half, layF: 0.5 + R1() * 0.7,
      sx: -0.05 * W - R1() * 0.15 * W, sy: lerp(0.2, 0.62, R1()) * H, vx: (0.35 + R1() * 0.3) * W, vy: (R1() - 0.5) * 0.12 * H,
      spin: (R1() - 0.5) * 7, flipF: 3 + R1() * 4, ph: R1() * TAU, a: 0.65 + R1() * 0.35, wob: (R1() - 0.5) * 1.2,
      len: PETAL * (1.3 + R1() * 0.8), tones: PETAL_BLUES[Math.floor(R1() * PETAL_BLUES.length)],
    };
  });
  function swirl(p, t) {
    const e = t - p.ts; if (e <= 0) return null;
    const go = 1 - Math.exp(-e * 1.4), fx = p.sx + p.vx * go, fy = p.sy + p.vy * go + Math.sin(e * 4 + p.ph) * 8 * u;
    const grow = 1 + 0.12 * sm((t - A.漫天) / 3), th = p.ang0 + p.w * (t - A.乱花) * 0.8, Rr = p.rf * half * grow;
    let ox = Rr * Math.cos(th), oy = Rr * CONFIG.orbitFlat * Math.sin(th) + p.lay * Math.cos(e * p.layF + p.ph);
    const cr = Math.cos(p.roll), sr = Math.sin(p.roll); [ox, oy] = [ox * cr - oy * sr, ox * sr + oy * cr];
    const kb = sm(e / 2.0), depth = Math.sin(th);
    const tang = Math.atan2(Rr * CONFIG.orbitFlat * Math.cos(th), -Rr * Math.sin(th)) + p.roll + Math.PI / 2;
    return {
      x: lerp(fx, C[0] + ox, kb), y: lerp(fy, C[1] + oy, kb), front: kb < 0.5 ? true : depth > 0,
      alpha: p.a * sm(e / 0.3) * lerp(1, 0.55 + 0.45 * (depth + 1) / 2, kb),
      size: p.len * lerp(1, CONFIG.petalGrow * 0.55 * (0.75 + 0.25 * (depth + 1) / 2), kb), ang: lerp(p.spin * e + p.ph, tang + p.wob + 0.4 * Math.sin(e * 2 + p.ph), kb),
      flip: Math.cos(e * p.flipF + p.ph),
    };
  }

  // ── 旋涡汇入：离蝴蝶近的花瓣先到、落在离身体近的位置 → 蝴蝶由身体向外「长」出来 ──
  const F0 = path(A.凝聚), Fx = F0.x, Fy = F0.y;
  const dist0 = sw.map(p => { const st = swirl(p, A.凝聚); return st ? Math.hypot(st.x - Fx, st.y - Fy) : 1e9; });
  const order = sw.map((_, i) => i).sort((a, b) => dist0[a] - dist0[b]);
  const rOf = p => Math.hypot(p.a, p.f);                                        // 目标离身体中心的距离
  const tgtOrder = list.map((_, i) => i).sort((a, b) => rOf(list[a]) - rOf(list[b]));
  const assign = new Array(NP).fill(-1), rankN = new Array(NP);
  order.forEach((si, rank) => { if (rank < list.length) assign[si] = tgtOrder[rank]; rankN[si] = rank / NP; });
  const RR = rng(131), g0 = sw.map((_, i) => A.凝聚 + Math.pow(rankN[i], 0.9) * 1.0 + RR() * 0.15), GD = 1.0;

  // ── 飞行中从翅膀边缘飘落的花瓣（预先算好落点，逐帧确定性）──
  const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
  const RS = rng(303), shed = [], tmp = {};
  for (let j = 0; j < CONFIG.shed; j++) {
    const ts = A.成形 + 0.6 + RS() * (A.停落 + 0.2 - (A.成形 + 0.6)), it = list[edgeIdx[Math.floor(RS() * edgeIdx.length)]], P0 = posePose(ts);
    place(it, P0, tmp);
    const d = Math.hypot(tmp.sx, tmp.sy) || 1, sp = 14 + RS() * 30;
    shed.push({ ts, x0: P0.x + tmp.sx, y0: P0.y + tmp.sy, vx: (tmp.sx / d) * sp + (RS() - 0.5) * 16, vy: (tmp.sy / d) * sp * 0.7 + 6 + RS() * 10, life: 1.3 + RS() * 1.2,
      front: P0.front, tones: it.tone, size: PETAL * (0.75 + RS() * 0.35) * P0.sc, spin: (RS() - 0.5) * 6, ph: RS() * TAU, a: 0.35 + RS() * 0.3 });
  }

  const placed = {}, LAGS = [0, 0.05, 0.1, 0.17, 0.26, 0.36];
  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

    const P0 = posePose(t), anchors = LAGS.map(l => (l === 0 ? P0 : path(t - l)));
    const items = [];
    for (let i = 0; i < NP; i++) {
      const p = sw[i], st = swirl(p, t); if (!st) continue;
      let { x, y, front, alpha, size, ang, flip } = st, key = -1e3;
      if (t >= g0[i]) {
        const kg = inOut(clamp((t - g0[i]) / GD)), ti = assign[i];
        // 极坐标插值：绕着蝴蝶中心一边打转一边收紧（旋涡）
        const dx0 = st.x - P0.x, dy0 = st.y - P0.y, r0p = Math.hypot(dx0, dy0), a0 = Math.atan2(dy0, dx0);
        if (ti >= 0) {
          const it = list[ti], lb = LAGS.reduce((b, l, bi) => (Math.abs(l - it.lag) < Math.abs(LAGS[b] - it.lag) ? bi : b), 0), An = anchors[lb];
          const q = place(it, P0, placed), tx = An.x + q.sx, ty = An.y + q.sy;
          const dx1 = tx - P0.x, dy1 = ty - P0.y, r1p = Math.hypot(dx1, dy1), a1 = Math.atan2(dy1, dx1);
          const da = (((a1 - a0) % TAU) + TAU) % TAU + (r0p > 0.4 * half ? TAU : 0);
          const kr = Math.pow(kg, 0.85), rr = lerp(r0p, r1p, kr), aa = a0 + da * kg;
          x = P0.x + rr * Math.cos(aa); y = P0.y + rr * Math.sin(aa);
          size = lerp(size, PETAL * P0.sc * it.size, kg); alpha = lerp(alpha, it.alpha, kg); ang = lerp(ang, q.ang, kg); flip = lerp(flip, q.flip, kg);
          front = kg < 0.5 ? front : P0.front; if (kg >= 1) key = q.depth;
          items.push({ x, y, size, ang, flip, tones: kg > 0.5 ? it.tone : p.tones, alpha, front, key });
          continue;
        }
        // 多余的花瓣：也绕着蝴蝶打转、收紧、淡出
        const rr = lerp(r0p, 0, kg), aa = a0 + TAU * 0.7 * kg;
        x = P0.x + rr * Math.cos(aa); y = P0.y + rr * Math.sin(aa); alpha *= 1 - sm(kg * 1.1); size *= 1 - 0.5 * kg;
        if (alpha <= 0.004) continue;
      }
      items.push({ x, y, size, ang, flip, tones: p.tones, alpha, front, key });
    }
    // 飞行时从翅膀边缘飘落的花瓣（尾迹）
    for (const d of shed) {
      const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
      const m = (1 - Math.exp(-age * 1.6)) / 1.6, a = d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.12);
      items.push({ x: d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, y: d.y0 + d.vy * m + 9 * age * age, size: d.size, ang: d.spin * age + d.ph, flip: Math.cos(age * 4 + d.ph), tones: d.tones, alpha: a, front: d.front, key: -2e3 });
    }
    // 成形点的柔光（旋涡汇入时亮起、成形后消退）
    const gl = 0.2 * sm((t - A.凝聚) / 1.0) * (1 - sm((t - A.成形 - 0.2) / 0.9));
    const draw = front => items.filter(it => it.front === front).sort((a, b) => a.key - b.key).forEach(it => drawPetal(ctx, it.x, it.y, it.size, it.ang, it.flip, it.tones, it.alpha));
    draw(false); drawPill(ctx, sprite, C[0], C[1], k);
    if (gl > 0.004) drawGlow(ctx, '#78A9FF', P0.x, P0.y, 34 * u, 34 * u, gl);
    draw(true);
    ctx.globalAlpha = 1;
  }
  return { render };
}
