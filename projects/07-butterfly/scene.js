// 蝴蝶落药丸 —— 画面层
// 药丸 = 01/06 同尺寸同位置；两只蝴蝶（一蓝一紫，花瓣）：花瓣沿弧线飘行，半路就地「幻化」成蝴蝶，绕药丸交错飞，交会时同时扇快，最后侧面落在药丸上；飞行轨迹画成渐隐丝带
import { ACTS } from './timeline.js';
import { rng, gauss, clamp, lerp, ss, inOut, TAU, DEG } from '../../core/math.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { loadPillSprite, drawPill } from '../../core/elements/pill.js';
import { drawPetal, petalTones, PETAL_BLUES } from '../../core/elements/petal.js';
import { project, CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));   // ⚠️ core 的 ss 不限制输入范围，超出 0–1 会爆炸；本文件一律用 sm
const PETAL_PURPLES = ['#BE95FF', '#A56EFF', '#8A3FFC', '#6929C4'].map(petalTones);

export const CONFIG = {
  pillScale: 0.95,          // 同 01 / 06
  wingspan: 0.4,            // 蝴蝶翼展 = 药丸长度 × 0.4（2/5）
  extra: 160,               // 每股花瓣里多出来、不变成蝴蝶、被留在身后淡出的花瓣数
  shed: 170,                // 每只蝴蝶飞行时从翅膀边缘飘落的花瓣数
  camEl: [68, 35.26],       // 蝴蝶的相机仰角：飞行（偏俯视，翅膀完全展开可读）→ 落地（与地面等距一致）
  bank: 0.55,               // 转弯时身体向内倾斜的上限
  flapHz: [1.0, 3.0, 0.5],  // 振翅频率：刚成形 → 飞行 → 停落
  morph: 0.9,               // 幻化的总时长（内圈先变、外圈后变）
  // 交会互动：两只靠得最近的瞬间，同时把翅膀扇快一下，并各抛出一小簇花瓣
  meet: { maxDist: 170, width: 0.32, hzBoost: 1.1, ampBoost: 0.3, burst: 36, minGap: 0.7 },
  // 轨迹可视化：每只蝴蝶身后一条渐隐的细丝带（len 秒长；width 由头到尾 px；alpha 头部不透明度）
  trail: { len: 2.4, width: [2.8, 0.5], alpha: 0.62 },
  // 路径：world 局部坐标 (x 屏幕向右, y 向上, z 朝向镜头)，单位 = 地面格子单位。
  // 花瓣沿向内收的弧线从屏幕外飘进来 → 幻化成蝶 → 并入绕药丸的轨道（一顺一逆，一前一后穿插）→ 收小落到药丸上沿
  flyR: 1.45,               // 轨道半径（屏幕上 × 药丸半长）
  flyH: 0.85,               // 轨道高度（× 药丸半长）
  omega: [0.3, 2.3],        // 角速度（rad/s）：刚飘进来时慢（让幻化发生在靠近入口的一侧）→ 绕药丸时快
  actors: [
    { hues: 'blue',   stream: PETAL_BLUES,   trail: '#4589FF', side: -1, face: 1,  dir: 1,  th0: 168, tStart: 0.3, tMorph: 1.6, tLand: 8.6, landX: -8.2, scale: 1.0,  seed: 77,  rMul: 1.0,  hOff: 3,  wMul: 1.0,  rPh: 0.8, yPh: 1.0 },
    { hues: 'purple', stream: PETAL_PURPLES, trail: '#A56EFF', side: 1,  face: -1, dir: -1, th0: 12,  tStart: 0.6, tMorph: 1.9, tLand: 9.2, landX: 9.2,  scale: 0.92, seed: 191, rMul: 0.84, hOff: -2, wMul: 0.93, rPh: 2.4, yPh: 3.3 },
  ],
};

const K15 = Math.sqrt(1.5), R2 = Math.SQRT1_2;
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LAGS = [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1.0, 1.25, 1.5, 1.8, 2.2, 2.6];     // 花瓣在曲线上「落后」身体的时间档

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const { iso, u } = createIso(W, H, { originX: 0.5, originY: 0.7 });
  const sprite = await loadPillSprite({ digits: false });
  const k = CONFIG.pillScale * u, C = iso(0, 36, 0);
  const half = (CAPSULE.Lc / 2 + CAPSULE.r) * k, PILL_LEN = 2 * half, A = ACTS;

  function makeActor(cfg, ai) {
    const B = loadButterfly({ seed: cfg.seed, spacing: 18, drifters: 90, hues: cfg.hues }), BF = bfPetals(B), list = BF.list, s = (PILL_LEN * CONFIG.wingspan) / B.span;
    const PETAL = 46 * s;                                                  // 蝴蝶上的花瓣长度（像素）
    const tgtOrder = list.map((_, i) => i).sort((a, b) => Math.hypot(list[a].a, list[a].f) - Math.hypot(list[b].a, list[b].f));   // 由身体向外
    const land = project({ t: cfg.landX, y: CAPSULE.r, z: 0, nt: 0, ny: 1, nz: 0 }, C, k);
    const Ly = (C[1] - (land.y + 0.6 * u)) / u, Rs = 72, Sy = 10;
    const EX = [R2, 0, -R2], EZ = [R2, 0, R2], faceV = [EX[0] * cfg.face, 0, EX[2] * cfg.face];
    const T0 = cfg.tStart, T1 = cfg.tLand, tf = cfg.tMorph + 0.9, K0 = T1 - 1.9;
    const Rw0 = (CONFIG.flyR * half) / (K15 * u), H0 = (CONFIG.flyH * half) / u, R0 = Rw0 * cfg.rMul;
    const toW = ([x, y, z]) => [EX[0] * x + EZ[0] * z, y, EX[2] * x + EZ[2] * z];
    const toScreen = ([x, y, z]) => iso(R2 * (x + z), 36 + y, R2 * (z - x));
    const klOf = t => clamp((t - K0) / 1.9);                                  // 落下进度

    // 角位置表（逐帧确定性）。dir = +1 顺时针、−1 逆时针
    const DT = 1 / 240, theta = [cfg.th0 * DEG];
    const omega = t => lerp(CONFIG.omega[0], CONFIG.omega[1], sm((t - 2.2) / 1.8)) * cfg.wMul * (1 - 0.35 * sm((t - K0) / 1.9));
    for (let t = 0; t < A.结束 + 0.2; t += DT) theta.push(theta[theta.length - 1] + cfg.dir * omega(t) * DT);
    const tab = (arr, t) => { const i = clamp(t / DT, 0, arr.length - 2), a = Math.floor(i); return lerp(arr[a], arr[a + 1], i - a); };

    // 路径：外圈弧线向内收 → 绕药丸（半径、高度、速度各自起伏，两只错开）→ 收小落点
    const pos = t => {
      const th = tab(theta, t), kl = klOf(t), en = 1 - sm((t - T0) / 3.4);
      const R = (R0 * (1 + 0.15 * Math.sin(cfg.dir * th + cfg.rPh)) + (Rs - R0) * Math.pow(en, 1.2)) * (1 - 0.55 * sm(kl));
      const orbitY = H0 + cfg.hOff + 5 * Math.sin(0.8 * th + cfg.yPh);
      return [R * Math.cos(th), lerp(lerp(orbitY, Sy, Math.pow(en, 1.3)), Ly, sm(kl)), R * Math.sin(th)];
    };
    const anchor = t => { const P0 = pos(t), kl = klOf(t), [sx, sy] = toScreen(P0), tl = sm((kl - 0.4) / 0.6);
      return { x: lerp(sx, land.x, tl), y: lerp(sy, land.y + 0.6 * u, tl), front: kl > 0.5 ? true : P0[2] > 0, z: P0[2] }; };

    // ── 花瓣流：沿着同一条曲线、落后不同时间，形成一条飘行的花瓣带；半路就地重排成蝴蝶 ──
    const R1 = rng(cfg.seed), NP = list.length + CONFIG.extra;
    const perm = Array.from({ length: NP }, () => R1()), permIdx = perm.map((v, i) => i).sort((a, b) => perm[a] - perm[b]);
    const pets = Array.from({ length: NP }, () => ({
      d: Math.pow(R1(), 0.85) * 1.25, ox: gauss(R1) * 46, oy: gauss(R1) * 36 - 6, ph: R1() * TAU, fl: 3 + R1() * 4, spin: (R1() - 0.5) * 6, flipF: 3 + R1() * 4,
      a: 0.65 + R1() * 0.35, len: PETAL * (1.3 + R1() * 0.8), arc: (R1() - 0.5) * 60, fade: R1(), tones: cfg.stream[Math.floor(R1() * cfg.stream.length)],
    }));
    const assign = new Array(NP).fill(-1), tm = new Array(NP).fill(0);
    permIdx.forEach((pi, n) => { if (n < list.length) { assign[pi] = tgtOrder[n]; tm[pi] = cfg.tMorph + Math.pow(n / list.length, 0.9) * CONFIG.morph + R1() * 0.1; } });

    // 第二步：知道交会时刻之后，才能算振翅（交会时扇快）、姿态、飘落花瓣
    function finalize(meet) {
      const M = CONFIG.meet, bump = t => meet.reduce((a, m) => a + Math.exp(-(((t - m) / M.width) ** 2)), 0);
      const phase = [0];
      const hz = t => (t < T1 - 1.6 ? lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], sm((t - tf) / 0.8)) : lerp(CONFIG.flapHz[1], CONFIG.flapHz[2], sm((t - (T1 - 1.6)) / 1.8))) * (1 + M.hzBoost * bump(t));
      for (let t = 0; t < A.结束 + 0.2; t += DT) phase.push(phase[phase.length - 1] + TAU * hz(t) * DT);
      const wingAlpha = t => {
        const mid = lerp(lerp(62, 38, sm((t - cfg.tMorph - 0.5) / 1.0)), 80, sm((t - (T1 - 1.4)) / 1.4));
        const amp = lerp(lerp(0, 34, sm((t - tf) / 0.9)), 5, sm((t - (T1 - 1.2)) / 1.4)) * (0.72 + 0.28 * Math.cos(t * 2.1 + ai) ** 2) * (1 + M.ampBoost * bump(t));   // 带滑翔，交会时幅度也大一些
        return clamp(mid + amp * Math.sin(tab(phase, t)), 2, 88) * DEG;
      };
      function pose(t) {
        const d = 0.08, kl = klOf(t), P0 = pos(t), Pa = pos(t + d), Pb = pos(t - d), turn = sm((kl - 0.4) / 0.6);
        const vel = toW([(Pa[0] - Pb[0]) / (2 * d), (Pa[1] - Pb[1]) / (2 * d), (Pa[2] - Pb[2]) / (2 * d)]);
        const acc = toW([(Pa[0] - 2 * P0[0] + Pb[0]) / (d * d), (Pa[1] - 2 * P0[1] + Pb[1]) / (d * d), (Pa[2] - 2 * P0[2] + Pb[2]) / (d * d)]);
        let fwd = norm(mix3(norm([vel[0] + faceV[0] * 0.8, vel[1], vel[2] + faceV[2] * 0.8]), faceV, turn));     // 朝着飞行方向，落地时转向落地朝向
        const fh = norm([fwd[0], 0, fwd[2]]), dh = acc[0] * fh[0] + acc[2] * fh[2];                              // 转弯：身体向弯道内侧倾斜
        let bv = [(acc[0] - fh[0] * dh) * 0.03, (acc[2] - fh[2] * dh) * 0.03], bl = Math.hypot(bv[0], bv[1]);
        if (bl > CONFIG.bank) bv = [bv[0] * CONFIG.bank / bl, bv[1] * CONFIG.bank / bl];
        let up = norm([bv[0] * (1 - turn), 1, bv[1] * (1 - turn)]); const dd = dot3(up, fwd); up = norm([up[0] - fwd[0] * dd, up[1] - fwd[1] * dd, up[2] - fwd[2] * dd]);
        return { ...anchor(t), fwd, up, right: cross(fwd, up), alpha: wingAlpha(t), el: lerp(CONFIG.camEl[0], CONFIG.camEl[1], turn) * DEG, tilt: 8 * DEG * turn,
          sc: cfg.scale * (1 + 0.07 * Math.sin(Math.PI * clamp((t - cfg.tMorph) / 1.3))) };         // 成形时轻轻一胀
      }
      const place = (item, P0, out) => {
        bfPlace(item, BF.rootF, { alpha: P0.alpha, right: P0.right, fwd: P0.fwd, up: P0.up, s: s * P0.sc, el: P0.el }, out);
        const ct = Math.cos(P0.tilt), st = Math.sin(P0.tilt), x = out.sx * ct - out.sy * st, y = out.sx * st + out.sy * ct;
        out.sx = x; out.sy = y; out.ang += P0.tilt; return out;
      };

      // ── 飞行时从翅膀边缘飘落的花瓣；交会时刻再多抛一簇（预先算好，逐帧确定性）──
      const edgeIdx = list.map((p, i) => i).filter(i => list[i].wing && (list[i].e < 0.45 || list[i].drift));
      const RS = rng(cfg.seed + 5), shed = [], tmp = {};
      const spawn = (ts, fast) => {
        const it = list[edgeIdx[Math.floor(RS() * edgeIdx.length)]], P0 = pose(ts); place(it, P0, tmp);
        const dn = Math.hypot(tmp.sx, tmp.sy) || 1, sp = (14 + RS() * 30) * (fast ? 1.8 : 1);
        shed.push({ ts, x0: P0.x + tmp.sx, y0: P0.y + tmp.sy, vx: (tmp.sx / dn) * sp + (RS() - 0.5) * 16, vy: (tmp.sy / dn) * sp * 0.7 + 6 + RS() * 10, life: 1.3 + RS() * 1.2,
          front: P0.front, tones: it.tone, size: PETAL * (0.75 + RS() * 0.35) * P0.sc, spin: (RS() - 0.5) * 6, ph: RS() * TAU, a: (fast ? 0.5 : 0.35) + RS() * 0.3 });
      };
      for (let j = 0; j < CONFIG.shed; j++) spawn(tf + RS() * (T1 + 0.3 - tf), false);
      for (const m of meet) for (let j = 0; j < M.burst; j++) spawn(m + (RS() - 0.5) * 0.45, true);

      const placed = {}, TR = CONFIG.trail;
      function collect(t, items, trails) {
        if (t < T0) return;
        const P0 = pose(t), anchors = LAGS.map(l => (l === 0 ? P0 : anchor(t - l)));
        const bucket = lag => { let b = 0, bd = 9; for (let i = 0; i < LAGS.length; i++) { const dd = Math.abs(LAGS[i] - lag); if (dd < bd) { bd = dd; b = i; } } return b; };
        for (let i = 0; i < NP; i++) {
          const p = pets[i], ti = assign[i];
          const kg = ti >= 0 ? inOut(clamp((t - tm[i]) / (CONFIG.morph * 0.9))) : 0;
          const tEx = t - cfg.tMorph, lagNow = ti >= 0 ? lerp(p.d, list[ti].lag, kg) : p.d + 1.4 * sm(tEx / 1.4);
          const An = anchors[bucket(lagNow)];
          let x = An.x + p.ox + Math.sin(t * p.fl + p.ph) * 5, y = An.y + p.oy + Math.cos(t * p.fl * 0.8 + p.ph) * 5;
          let size = p.len, alpha = p.a * sm((t - T0 - p.d) / 0.3), ang = p.spin * t + p.ph, flip = Math.cos(t * p.flipF + p.ph), front = An.front, tones = p.tones, key = -1e3;
          if (ti >= 0 && kg > 0) {
            const it = list[ti], q = place(it, P0, placed), tx = An.x + q.sx, ty = An.y + q.sy, dx = tx - x, dy = ty - y, dl = Math.hypot(dx, dy) || 1;
            const bow = Math.sin(Math.PI * kg) * p.arc;                                   // 路径略微弯曲，更像被风托着重新排列
            x = lerp(x, tx, kg) + (-dy / dl) * bow; y = lerp(y, ty, kg) + (dx / dl) * bow;
            size = lerp(size, PETAL * P0.sc * it.size, kg); alpha = lerp(alpha, it.alpha * sm((t - T0) / 0.3), kg); ang = lerp(ang, q.ang, kg); flip = lerp(flip, q.flip, kg);
            if (kg > 0.5) tones = it.tone; if (kg >= 1) key = P0.z * 1000 + q.depth;
          } else if (ti < 0) {                                                            // 多余的花瓣：被留在身后，慢慢淡出
            alpha *= 1 - sm((tEx - 0.2 - p.fade * 0.9) / 1.0); if (alpha <= 0.004) continue;
          }
          items.push({ x, y, size, ang, flip, tones, alpha, front, key });
        }
        for (const d of shed) {
          const age = t - d.ts; if (age <= 0 || age >= d.life) continue;
          const m = (1 - Math.exp(-age * 1.6)) / 1.6, a = d.a * Math.pow(1 - age / d.life, 1.2) * sm(age / 0.12);
          items.push({ x: d.x0 + d.vx * m + Math.sin(age * 3 + d.ph) * 3, y: d.y0 + d.vy * m + 9 * age * age, size: d.size, ang: d.spin * age + d.ph, flip: Math.cos(age * 4 + d.ph), tones: d.tones, alpha: a, front: d.front, key: -2e3 });
        }
        // 轨迹丝带：从蝴蝶当前位置往回取一串历史位置，头部实、尾部渐隐渐细；跟着前后位置分到药丸前 / 后层
        const tb = cfg.tMorph + 0.7, fade = sm((t - tb) / 0.4) * (1 - sm((t - (T1 - 0.2)) / 1.2));
        if (fade > 0.004) {
          const N = 56; let prev = null;
          for (let i = 0; i <= N; i++) {
            const tau = (TR.len * i) / N, tt = t - tau; if (tt < tb) break;
            const a = anchor(tt), cur = { x: a.x, y: a.y, front: a.front, f: i / N };
            if (prev) trails.push({ x0: prev.x, y0: prev.y, x1: cur.x, y1: cur.y, a: TR.alpha * Math.pow(1 - prev.f, 1.3) * fade, w: lerp(TR.width[0], TR.width[1], prev.f) * (u / 6.5), color: cfg.trail, front: cur.front });
            prev = cur;
          }
        }
      }
      return { collect };
    }
    return { pos, anchor, finalize };
  }
  const actors = CONFIG.actors.map(makeActor);

  // 交会时刻：两只在屏幕上靠得最近的局部极小点
  const meet = []; { const a = actors[0], b = actors[1], d = [], M = CONFIG.meet, t0 = 2.8, t1 = 6.8;
    for (let t = t0; t <= t1; t += 0.02) { const p = a.anchor(t), q = b.anchor(t); d.push([t, Math.hypot(p.x - q.x, p.y - q.y)]); }
    for (let i = 1; i < d.length - 1; i++) if (d[i][1] < d[i - 1][1] && d[i][1] <= d[i + 1][1] && d[i][1] < M.maxDist && (!meet.length || d[i][0] - meet[meet.length - 1] > M.minGap)) meet.push(d[i][0]); }
  console.log('[07] meetings', meet.map(m => m.toFixed(2)).join(', '));
  const live = actors.map(a => a.finalize(meet));

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });
    const items = [], trails = []; for (const a of live) a.collect(t, items, trails);
    const draw = front => {
      ctx.lineCap = 'round';
      for (const tr of trails) if (tr.front === front) {                       // 丝带：先一层宽而淡的柔边，再一层细而实的线
        ctx.strokeStyle = tr.color; ctx.beginPath(); ctx.moveTo(tr.x0, tr.y0); ctx.lineTo(tr.x1, tr.y1);
        ctx.globalAlpha = tr.a * 0.28; ctx.lineWidth = tr.w * 2.6; ctx.stroke();
        ctx.globalAlpha = tr.a; ctx.lineWidth = tr.w; ctx.stroke();
      }
      items.filter(it => it.front === front).sort((a, b) => a.key - b.key).forEach(it => drawPetal(ctx, it.x, it.y, it.size, it.ang, it.flip, it.tones, it.alpha));
    };
    draw(false); drawPill(ctx, sprite, C[0], C[1], k); draw(true);
    ctx.globalAlpha = 1;
  }
  return { render };
}
