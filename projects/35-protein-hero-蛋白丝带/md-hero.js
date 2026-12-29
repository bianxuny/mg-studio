// ════════════════════════════════════════════════════════════════
//  35 · 分子动力学方向 · 方案 B「平涂原子云」—— hero 原姿态 + 原蓝色渐变
//
//  和 hero（bake.js）严格同一套几何：
//    · 同一份坐标：PDB 7OW6 的 A/B/C 链，和 hero-target-backbone / hero-binder 网格同一坐标系
//    · 同一个对齐：binder 质心 − target 质心 → (1, .18, .15)，再按两网格并集包围盒居中
//    · 同一台相机：PerspectiveCamera(35°, 635/400, zoom 1.5)，距离 = 1.05·半径 / sin(半视角)
//    · 同一个落位：635×400 CSS @dpr2 = 1270×800，摆在 1064×766 画面的 (-140, -16)
//    · 同一套渐变：target #33c3ff→#c8f6ff→#effbff · binder(肽) #005bee→#33c3ff→#c8f6ff，
//      按静止姿态下的 y + .35x 归一后两段 smoothstep（bake.js applyGradient）
//  画法：每个重原子一枚纯色圆片，远处往底色混（= 改 alpha），不打光。
//  运动：md-physics.js 的三层物理；整体姿态从 hero 的匀速自转改成可循环的「旋转扩散」慢漂。
// ════════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { loadMD, LOOP } from './md-physics.js';

export const W = 1064, H = 766;
const BG = '#10121d';
const BG_RGB = [16, 18, 29];
const VDW = { C: 1.7, N: 1.55, O: 1.52, S: 1.8 };
const ICE = [200, 246, 255];

function readBin(buf) {
  const [v] = new Uint32Array(buf, 0, 2);
  return new Float32Array(buf, 8, 3 * v);
}
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

function gradient(vals, stops) {
  let mn = Infinity, mx = -Infinity;
  for (const v of vals) { if (v < mn) mn = v; if (v > mx) mx = v; }
  const cs = stops.map(hex);
  return vals.map(v => {
    const u = Math.min(Math.max((v - mn) / Math.max(mx - mn, 1e-3), 0), 1);
    const k = u < 0.5 ? 0 : 1;
    let h = 2 * u - k; h = h <= 0 ? 0 : h >= 1 ? 1 : h * h * (3 - 2 * h);
    return cs[k].map((c, i) => c + (cs[k + 1][i] - c) * h);
  });
}

export async function createMDHero({ base = '.' } = {}) {
  const md = await loadMD(`${base}/assets/md/md-data.json`);
  const [binBuf, tgtBuf] = await Promise.all([
    fetch(`${base}/source/hero-binder.bin`).then(r => r.arrayBuffer()),
    fetch(`${base}/source/hero-target-backbone.bin`).then(r => r.arrayBuffer()),
  ]);
  const binder = readBin(binBuf), target = readBin(tgtBuf);

  // —— 复刻 bake.js 的对齐
  const bbox = (arr) => { const b = new THREE.Box3(); const v = new THREE.Vector3(); for (let i = 0; i < arr.length; i += 3) b.expandByPoint(v.set(arr[i], arr[i + 1], arr[i + 2])); return b; };
  const uc = bbox(target).getCenter(new THREE.Vector3());
  const d = bbox(binder).getCenter(new THREE.Vector3()).sub(uc).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(d, new THREE.Vector3(1, .18, .15).normalize());
  const box = new THREE.Box3(), tmp = new THREE.Vector3();
  for (const arr of [binder, target]) for (let i = 0; i < arr.length; i += 3) box.expandByPoint(tmp.set(arr[i], arr[i + 1], arr[i + 2]).applyQuaternion(q));
  const c = box.getCenter(new THREE.Vector3());
  let r2 = 0;
  for (const arr of [binder, target]) for (let i = 0; i < arr.length; i += 3) r2 = Math.max(r2, tmp.set(arr[i], arr[i + 1], arr[i + 2]).applyQuaternion(q).sub(c).lengthSq());
  const radius = Math.sqrt(r2);

  // PCA 坐标 → PDB → hero 静止姿态：一个 3×3 + 平移
  const V = md.raw.pca, pc = md.raw.pdbCenter;
  const toRest = new THREE.Matrix4().makeRotationFromQuaternion(q)
    .multiply(new THREE.Matrix4().set(V[0][0], V[0][1], V[0][2], 0, V[1][0], V[1][1], V[1][2], 0, V[2][0], V[2][1], V[2][2], 0, 0, 0, 0, 1));
  const restOff = new THREE.Vector3(...pc).applyQuaternion(q).sub(c);
  const e = toRest.elements;
  const rest = (src, out) => {
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i], y = src[i + 1], z = src[i + 2];
      out[i] = e[0] * x + e[4] * y + e[8] * z + restOff.x;
      out[i + 1] = e[1] * x + e[5] * y + e[9] * z + restOff.y;
      out[i + 2] = e[2] * x + e[6] * y + e[10] * z + restOff.z;
    }
    return out;
  };

  // —— 颜色：静止姿态下按 y + .35x 两组各自归一（与 bake.js 同）
  const rest0 = rest(md.xyz0, new Float32Array(md.xyz0.length));
  const isPep = i => md.atomChain(i) === 2;
  const tIdx = [], bIdx = [];
  for (let i = 0; i < md.nA; i++) (isPep(i) ? bIdx : tIdx).push(i);
  const g = i => rest0[i * 3 + 1] + 0.35 * rest0[i * 3];
  const color = new Array(md.nA);
  gradient(tIdx.map(g), [0x33c3ff, 0xc8f6ff, 0xeffbff]).forEach((col, k) => { color[tIdx[k]] = col; });
  gradient(bIdx.map(g), [0x005bee, 0x33c3ff, 0xc8f6ff]).forEach((col, k) => { color[bIdx[k]] = col; });

  // —— 相机（与 bake.js 同）
  const CW = 635, CH = 400, PR = 2, OX = -140, OY = -16;
  const camera = new THREE.PerspectiveCamera(35, CW / CH, 0.1, 500);
  camera.zoom = 1.5; camera.position.set(0, 0, 96);
  const halfFov = camera.getEffectiveFOV() * Math.PI / 360;
  const rr = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
  const dist = 1.05 * radius / Math.sin(rr);
  camera.position.setLength(dist); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const focal = (CH * PR / 2) / Math.tan(halfFov);   // device px / 单位深度

  // —— 水分子：hero 静止姿态下，第一、二水化层
  const waters = (() => {
    let s = 99; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const cell = 4, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (let i = 0; i < md.nA; i++) { const k = key(rest0[i * 3], rest0[i * 3 + 1], rest0[i * 3 + 2]); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    const near = (x, y, z) => {
      let best = 1e9; const gx = Math.floor(x / cell), gy = Math.floor(y / cell), gz = Math.floor(z / cell);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let cc = -2; cc <= 2; cc++) {
        const L = grid.get(`${gx + a},${gy + b},${gz + cc}`); if (!L) continue;
        for (const i of L) best = Math.min(best, Math.hypot(rest0[i * 3] - x, rest0[i * 3 + 1] - y, rest0[i * 3 + 2] - z));
      }
      return best;
    };
    const out = []; let tries = 0;
    while (out.length < 150 && tries++ < 80000) {
      const x = (rnd() * 2 - 1) * (radius + 6), y = (rnd() * 2 - 1) * (radius + 6), z = (rnd() * 2 - 1) * (radius + 6);
      const dd = near(x, y, z);
      if (dd < 3.2 || dd > 7.5) continue;
      out.push({ p: [x, y, z], a: rnd() * 6.28, b: rnd() * 6.28, ph: [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], c: 9 + Math.floor(rnd() * 9) });
    }
    return out;
  })();

  // —— 整体姿态：hero 的 Euler 形式，但 y 不再匀速转，改成可循环的慢漂（旋转扩散）
  const YAW0 = 0.36 * 2.4;                      // 取 hero 第 2.4 s 附近的朝向做中心
  function orient(t) {
    const w = 2 * Math.PI * t / LOOP;
    return new THREE.Euler(
      0.10 * Math.sin(w + 0.7) + 0.04 * Math.sin(3 * w + 2.0),
      YAW0 + 0.30 * Math.sin(w) + 0.09 * Math.sin(2 * w + 1.1) + 0.04 * Math.sin(5 * w + 0.3),
      -0.08 + 0.05 * Math.sin(2 * w + 2.4),
    );
  }

  const pos = new Float32Array(md.nA * 3), work = new Float32Array(md.nA * 3);
  const v = new THREE.Vector3();

  // ═══════════ HUD 数据（全部从同一套物理里量出来，跟着原子走）═══════════
  const R = md.raw.residues;
  const caOf = new Int32Array(md.nR).fill(-1);
  for (let i = 0; i < md.nA; i++) if (md.raw.atoms.ca[i]) caOf[md.res[i]] = i;
  const resName = r => `${md.aa[r]}${R.seq[r]}`;
  const dist3 = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
  // 轨迹采样（真实振幅）：用来挑「凹槽宽度」那一对残基、量每个残基的 RMSF
  const SAMPLES = 48, traj = [];
  for (let s = 0; s < SAMPLES; s++) traj.push(md.pose((s / SAMPLES) * LOOP, {}, new Float32Array(md.nA * 3)));
  const rmsf = new Float32Array(md.nR);
  for (let r = 0; r < md.nR; r++) {
    const i = caOf[r]; let m = [0, 0, 0], acc = 0;
    for (const f of traj) for (let k = 0; k < 3; k++) m[k] += f[i * 3 + k] / SAMPLES;
    for (const f of traj) for (let k = 0; k < 3; k++) acc += (f[i * 3 + k] - m[k]) ** 2;
    rmsf[r] = Math.sqrt(acc / SAMPLES);
  }
  // 凹槽：α1 螺旋（重链 57–85）× α2 螺旋（138–175），静止距离 14–22 Å 里「呼吸」最明显的一对
  const resIdx = (ch, lo, hi) => [...Array(md.nR).keys()].filter(r => R.chain[r] === ch && R.seq[r] >= lo && R.seq[r] <= hi);
  let groove = null;
  for (const a of resIdx(0, 57, 85)) for (const b of resIdx(0, 138, 175)) {
    const d0 = dist3(md.xyz0, caOf[a], caOf[b]); if (d0 < 14 || d0 > 22) continue;
    let lo = 1e9, hi = -1e9; for (const f of traj) { const d = dist3(f, caOf[a], caOf[b]); lo = Math.min(lo, d); hi = Math.max(hi, d); }
    if (!groove || hi - lo > groove.swing) groove = { a, b, d0, swing: hi - lo };
  }
  // 肽段：G12D 的 D（序列 VVVGADGVGK 第 6 位）
  const pepRes = [...Array(md.nR).keys()].filter(r => R.chain[r] === 2);
  const mutRes = pepRes.find(r => md.aa[r] === 'D');
  const pepSeq = pepRes.map(r => md.aa[r]).join('');
  // 抖得最凶的 3 个残基（不含肽段），彼此相距 > 22 Å，避免标签挤在一起
  const hot = [];
  for (const r of [...Array(md.nR).keys()].filter(r => R.chain[r] !== 2).sort((a, b) => rmsf[b] - rmsf[a])) {
    if (hot.every(h => dist3(md.xyz0, caOf[h], caOf[r]) > 22)) hot.push(r);
    if (hot.length === 3) break;
  }
  const trailBuf = new Float32Array(md.nA * 3), trailRest = new Float32Array(md.nA * 3);

  const HUD_C = 'rgba(200,246,255,0.92)', HUD_DIM = 'rgba(200,246,255,0.45)', HUD_ACC = '#33c3ff';
  const FONT = '600 11px "JetBrains Mono", "SF Mono", Menlo, monospace';
  function tag(ctx, x, y, text, { align = 'left', color = HUD_C } = {}) {
    ctx.font = FONT; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 10;
    const x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    ctx.fillStyle = 'rgba(16,18,29,0.78)'; ctx.fillRect(x0, y - 9, w, 18);
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.fillText(text, x0 + 5, y + 0.5);
    return { x0, w };
  }

  function render(ctx, t, { modeGain = 1, noiseGain = 1, water = true, spin = false, hud = null, fit = null } = {}) {
    md.pose(t, { modeGain, noiseGain }, work);
    rest(work, pos);
    const rotAt = tt => spin
      ? new THREE.Euler(0.12 * Math.sin(0.22 * 2.25 * tt), 0.36 * tt, -0.08 + 0.06 * Math.sin(0.16 * 2.25 * tt))
      : orient(tt);
    let m = new THREE.Matrix4().makeRotationFromEuler(rotAt(t));
    // fit：整体缩放 + 平移（在投影后做，圆片半径一起缩，HUD 字号不变 → 文字不糊）
    const fk = fit ? fit.k : 1, fx = fit ? fit.ox : 0, fy = fit ? fit.oy : 0;
    const proj = (x, y, z, out) => {
      v.set(x, y, z).applyMatrix4(m);
      const depth = dist - v.z;
      v.project(camera);
      out[0] = ((v.x + 1) / 2 * CW * PR + OX) * fk + fx;
      out[1] = ((1 - v.y) / 2 * CH * PR + OY) * fk + fy;
      out[2] = depth;
      out[3] = focal / depth * fk;
    };

    const items = [];
    const P = [0, 0, 0, 0];
    let zMin = 1e9, zMax = -1e9;
    for (let i = 0; i < md.nA; i++) {
      proj(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], P);
      items.push({ d: P[2], x: P[0], y: P[1], s: P[3], i });
      zMin = Math.min(zMin, P[2]); zMax = Math.max(zMax, P[2]);
    }
    if (water) {
      const w = 2 * Math.PI * t / LOOP;
      for (const mo of waters) {
        const o = [0, 1, 2].map(k => mo.p[k] + 1.4 * Math.sin((mo.c + k) * w + mo.ph[k]));
        const a = mo.a + 0.8 * Math.sin((mo.c + 5) * w), b = mo.b;
        const hs = [a, a + 1.82].map(ang => [o[0] + 0.96 * Math.cos(ang), o[1] + 0.96 * Math.sin(ang) * Math.cos(b), o[2] + 0.96 * Math.sin(ang) * Math.sin(b)]);
        const pts = [o, ...hs].map(p => { const r = [0, 0, 0, 0]; proj(p[0], p[1], p[2], r); return r; });
        items.push({ d: pts[0][2], water: pts });
      }
    }
    items.sort((a, b) => b.d - a.d);   // 远 → 近

    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    const span = Math.max(1, zMax - zMin);
    for (const it of items) {
      const f = Math.min(1, Math.max(0, (it.d - zMin) / span));   // 0 近 … 1 远
      if (it.water) {
        ctx.globalAlpha = 0.34 - 0.2 * f;
        ctx.fillStyle = `rgb(${ICE})`;
        it.water.forEach((p, k) => { ctx.beginPath(); ctx.arc(p[0], p[1], (k ? 0.5 : 0.84) * p[3], 0, 7); ctx.fill(); });
        ctx.globalAlpha = 1;
        continue;
      }
      const i = it.i, col = color[i];
      // 远淡近实：往底色混（非线性——看得见的前表面基本保持原色，只有背面深处才淡下去）；
      // 侧链再轻 6%，让主链骨架隐约可读
      const k = 0.62 * Math.pow(f, 2.2) + (md.bb[i] ? 0 : 0.06);
      ctx.fillStyle = `rgb(${col.map((cc, j) => Math.round(cc + (BG_RGB[j] - cc) * k))})`;
      ctx.beginPath(); ctx.arc(it.x, it.y, (VDW[md.el[i]] || 1.7) * it.s * 0.94, 0, 7); ctx.fill();
    }

    if (hud) drawHUD(ctx, t, { modeGain, noiseGain, hud, proj, rotAt, setM: mm => { m = mm; } });
  }

  // ═══════════ HUD：只画在分子上，所有元素锚在原子上、跟着抖 ═══════════
  function drawHUD(ctx, t, { modeGain, noiseGain, hud, proj, rotAt, setM }) {
    const P = (i, src = pos) => { const o = [0, 0, 0, 0]; proj(src[i * 3], src[i * 3 + 1], src[i * 3 + 2], o); return o; };
    ctx.save();
    ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    // 每条 HUD 线先压一道深色底（2 px 宽、65% 底色），浅色原子上也读得清
    const S = () => { const lw = ctx.lineWidth; ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = 'rgba(16,18,29,0.65)'; ctx.lineWidth = lw + 2.2; ctx.stroke(); ctx.restore(); ctx.stroke(); };

    // 分子屏幕中心与轮廓半径（链标签往外引线用）
    let cx = 0, cy = 0; const all = [];
    for (let r = 0; r < md.nR; r++) { const p = P(caOf[r]); all.push(p); cx += p[0]; cy += p[1]; }
    cx /= md.nR; cy /= md.nR;
    const reach = (dx, dy) => { let mx = 0; for (const p of all) mx = Math.max(mx, (p[0] - cx) * dx + (p[1] - cy) * dy); return mx; };

    // ① 热抖动：最活跃的 3 个残基 —— RMSF 圈 + 0.5 s 轨迹尾迹 + 读数
    if (hud.hot !== false) {
      const N = 12, dt = 0.045;
      const tails = hot.map(() => []);
      for (let k = N; k >= 1; k--) {
        md.pose(t - k * dt, { modeGain, noiseGain }, trailBuf); rest(trailBuf, trailRest);
        setM(new THREE.Matrix4().makeRotationFromEuler(rotAt(t - k * dt)));
        hot.forEach((r, h) => tails[h].push(P(caOf[r], trailRest)));
      }
      setM(new THREE.Matrix4().makeRotationFromEuler(rotAt(t)));
      hot.forEach((r, h) => {
        const p = P(caOf[r]); tails[h].push(p);
        const tl = tails[h];
        for (let k = 1; k < tl.length; k++) {
          ctx.strokeStyle = `rgba(51,195,255,${(k / tl.length) * 0.9})`;
          ctx.beginPath(); ctx.moveTo(tl[k - 1][0], tl[k - 1][1]); ctx.lineTo(tl[k][0], tl[k][1]); S();
        }
        const rad = Math.max(8, rmsf[r] * p[3]);   // 1σ 圈：半径 = RMSF（Å → px）
        ctx.strokeStyle = HUD_C; ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, 7); S(); ctx.setLineDash([]);
        ctx.fillStyle = HUD_ACC; ctx.beginPath(); ctx.arc(p[0], p[1], 2.2, 0, 7); ctx.fill();
        const dx = p[0] - cx >= 0 ? 1 : -1;
        const lx = p[0] + dx * (rad + 10), ly = p[1] - rad * 0.6;
        ctx.strokeStyle = HUD_DIM; ctx.beginPath(); ctx.moveTo(p[0] + dx * rad * 0.7, p[1] - rad * 0.7); ctx.lineTo(lx, ly); S();
        tag(ctx, lx, ly, `${resName(r)} ±${(rmsf[r] * modeGain ** 0.5).toFixed(1)}Å`, { align: dx > 0 ? 'left' : 'right' });
      });
    }

    // ② 凹槽宽度：α1 / α2 螺旋上一对 Cα 的实时距离（集体「呼吸」的直接读数）
    if (hud.groove !== false && groove) {
      const ia = caOf[groove.a], ib = caOf[groove.b];
      const a = P(ia), b = P(ib), d = dist3(work, ia, ib);
      const ux = b[0] - a[0], uy = b[1] - a[1], L = Math.hypot(ux, uy) || 1, nx = -uy / L, ny = ux / L;
      ctx.strokeStyle = HUD_C;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); S();
      for (const p of [a, b]) {
        ctx.beginPath(); ctx.moveTo(p[0] - nx * 6, p[1] - ny * 6); ctx.lineTo(p[0] + nx * 6, p[1] + ny * 6); S();
        ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, 7); S();
      }
      const delta = d - groove.d0;
      // 标签放在远离肽段中心的那一侧，避免和 KRAS 框打架
      let pcx = 0, pcy = 0; for (const r of pepRes) { const q = P(caOf[r]); pcx += q[0] / pepRes.length; pcy += q[1] / pepRes.length; }
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const sgn = (mx - pcx) * nx + (my - pcy) * ny >= 0 ? 1 : -1;
      tag(ctx, mx + sgn * nx * 22, my + sgn * ny * 22,
        `GROOVE ${d.toFixed(1)}Å ${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`, { align: 'center' });
    }

    // ③ 肽段追踪：被原子挡住也照样框出来（X 光式），G12D 突变位点十字准星
    if (hud.peptide !== false) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const r of pepRes) for (let i = 0; i < md.nA; i++) if (md.res[i] === r) {
        const p = P(i); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      }
      x0 -= 8; y0 -= 8; x1 += 8; y1 += 8;
      const c = 10;
      ctx.strokeStyle = HUD_ACC; ctx.lineWidth = 1.5;
      for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(x + sx * c, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * c); S();
      }
      ctx.lineWidth = 1.2;
      tag(ctx, x0, y1 + 16, `KRAS ${pepSeq}`, { color: HUD_C });
      if (mutRes != null) {
        const p = P(caOf[mutRes]);
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, 7); S();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.moveTo(p[0] + dx * 4, p[1] + dy * 4); ctx.lineTo(p[0] + dx * 10, p[1] + dy * 10); S(); }
        tag(ctx, p[0] + 16, p[1] - 16, 'G12D', { color: '#ffffff' });
      }
    }

    // ④ 链标签：从链质心往分子外引线
    if (hud.chains !== false) {
      for (const [ch, text] of [[0, 'HLA-A*11:01'], [1, 'β2M']]) {
        let sx = 0, sy = 0, n = 0;
        for (let r = 0; r < md.nR; r++) if (R.chain[r] === ch) { sx += all[r][0]; sy += all[r][1]; n++; }
        sx /= n; sy /= n;
        let dx = sx - cx, dy = sy - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
        const out = reach(dx, dy) + 26;
        const ex = cx + dx * out, ey = cy + dy * out;
        ctx.strokeStyle = HUD_DIM;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(ex + (dx >= 0 ? 18 : -18), ey); S();
        ctx.fillStyle = HUD_C; ctx.beginPath(); ctx.arc(sx, sy, 2, 0, 7); ctx.fill();
        tag(ctx, ex + (dx >= 0 ? 20 : -20), ey, text, { align: dx >= 0 ? 'left' : 'right' });
      }
    }
    ctx.restore();
  }

  return { render, md, LOOP, hudInfo: { groove: groove && { a: resName(groove.a), b: resName(groove.b), d0: groove.d0, swing: groove.swing }, hot: hot.map(r => [resName(r), rmsf[r]]), pepSeq } };
}

