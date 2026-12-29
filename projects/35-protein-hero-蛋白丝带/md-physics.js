// ════════════════════════════════════════════════════════════════
//  35 · 分子动力学方向 —— 物理层（三个画面方案共用）
//  数据：assets/md/md-data.json（tools/_md35_prep.py 从 PDB 7OW6 生成）
//
//  任意时刻 t 的原子坐标 = 晶体结构
//      + Σ_k  A_k · sin(2π c_k t / LOOP + φ_k) · v_k[残基]   ← ANM 集体模态（呼吸 / 铰链）
//      + 残基级平滑噪声 σ_res ∝ √B̄_res                       ← 热涨落（同残基原子一起动）
//      + 原子级小噪声（侧链大、主链小）                         ← 侧链摆动
//  A_k ∝ 1/√λ_k（能量均分）；c_k 取整数 → 10 s 无缝循环；频率顺序 ∝ √λ_k。
//  整体翻滚（旋转扩散）放在相机层：yaw/pitch 随时间慢漂。
// ════════════════════════════════════════════════════════════════

export const LOOP = 10;

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function loadMD(url = './assets/md/md-data.json') {
  const d = await (await fetch(url)).json();
  const nA = d.nAtoms, nR = d.nRes, K = d.modes.lam.length;
  const xyz0 = Float32Array.from(d.atoms.xyz);
  const res = Int32Array.from(d.atoms.res);
  const bb = Uint8Array.from(d.atoms.bb);
  const b = Float32Array.from(d.atoms.b);
  const el = d.atoms.el;
  const chain = Int32Array.from(d.residues.chain);
  const modeVec = Float32Array.from(d.modes.vec); // K × nR × 3
  const modeAmp = d.modes.amp;
  // 频率 ∝ √λ，归一到最低模态 2 圈 / 10 s
  const cyc = d.modes.lam.map(l => Math.max(1, Math.round(2 * Math.sqrt(l / d.modes.lam[0]))));

  const rnd = mulberry32(7);
  const modePh = modeAmp.map(() => rnd() * Math.PI * 2);

  const bRes = d.residues.bAvg;
  const bMed = [...bRes].sort((a, c) => a - c)[nR >> 1];
  // 残基级噪声：每轴 3 个整数圈正弦叠加（≈ 平滑的 OU 过程，且可循环）
  const RN = 3;
  const resC = new Float32Array(nR * 3 * RN), resP = new Float32Array(nR * 3 * RN), resS = new Float32Array(nR);
  for (let r = 0; r < nR; r++) {
    resS[r] = 0.42 * Math.sqrt(bRes[r] / bMed);
    for (let j = 0; j < 3 * RN; j++) { resC[r * 3 * RN + j] = 7 + Math.floor(rnd() * 9); resP[r * 3 * RN + j] = rnd() * Math.PI * 2; }
  }
  const atC = new Float32Array(nA * 3), atP = new Float32Array(nA * 3), atS = new Float32Array(nA);
  for (let i = 0; i < nA; i++) {
    atS[i] = (bb[i] ? 0.06 : 0.22) * Math.sqrt(b[i] / bMed);
    for (let j = 0; j < 3; j++) { atC[i * 3 + j] = 18 + Math.floor(rnd() * 14); atP[i * 3 + j] = rnd() * Math.PI * 2; }
  }

  // 每残基「活跃度」：实验 B 因子的分位数（0 稳定 … 1 活跃）
  const order = [...bRes.keys()].sort((a, c) => bRes[a] - bRes[c]);
  const mobility = new Float32Array(nR);
  order.forEach((r, i) => { mobility[r] = i / (nR - 1); });

  /** 时刻 t 的坐标；modeGain / noiseGain 用来放大演示 */
  function pose(t, { modeGain = 1, noiseGain = 1 } = {}, out = new Float32Array(nA * 3)) {
    const w = (2 * Math.PI * t) / LOOP;
    const disp = new Float32Array(nR * 3);
    for (let k = 0; k < K; k++) {
      const s = modeGain * modeAmp[k] * Math.sin(cyc[k] * w + modePh[k]);
      const off = k * nR * 3;
      for (let j = 0; j < nR * 3; j++) disp[j] += s * modeVec[off + j];
    }
    if (noiseGain) for (let r = 0; r < nR; r++) {
      for (let ax = 0; ax < 3; ax++) {
        let v = 0;
        for (let q = 0; q < RN; q++) { const j = r * 3 * RN + ax * RN + q; v += Math.sin(resC[j] * w + resP[j]); }
        disp[r * 3 + ax] += noiseGain * resS[r] * v / Math.sqrt(RN / 2) * 0.58;
      }
    }
    for (let i = 0; i < nA; i++) {
      const r = res[i];
      for (let ax = 0; ax < 3; ax++) {
        const j = i * 3 + ax;
        out[j] = xyz0[j] + disp[r * 3 + ax] + noiseGain * atS[i] * Math.sin(atC[j] * w + atP[j]) * 1.41;
      }
    }
    return out;
  }

  // 肽段长轴（选机位用）
  const pepCA = [];
  for (let i = 0; i < nA; i++) if (chain[res[i]] === 2 && d.atoms.ca[i]) pepCA.push(i);
  const p0 = pepCA[0], p1 = pepCA[pepCA.length - 1];
  const pepAxis = [0, 1, 2].map(a => xyz0[p1 * 3 + a] - xyz0[p0 * 3 + a]);

  return {
    raw: d, nA, nR, xyz0, res, bb, b, el, chain, mobility, cls: d.residues.cls, aa: d.residues.aa,
    pepCenter: d.pepCenter, grooveDir: d.grooveDir, pepAxis, cyc, pose,
    atomChain: i => chain[res[i]],
  };
}

// ── 相机：屏幕上方 = 凹槽开口（-x），肽段横向；yaw 绕竖轴，pitch 往凹槽里俯看
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, s = 1) => a.map((x, i) => x + s * b[i]);
const scl = (a, s) => a.map(x => x * s);

export function makeCamera(md, { yaw = 0, pitch = 0.5, roll = 0, flip = false, dist = 170 } = {}) {
  let U = norm(md.grooveDir);                    // 凹槽开口朝上
  let pa = md.pepAxis; const d0 = pa.reduce((s, x, i) => s + x * U[i], 0);
  let H = norm(add(pa, U, -d0));                  // 肽段方向 → 屏幕水平
  if (flip) H = scl(H, -1);
  let B = cross(H, U);                            // 指向相机
  // yaw
  [H, B] = [add(scl(H, Math.cos(yaw)), B, Math.sin(yaw)), add(scl(B, Math.cos(yaw)), H, -Math.sin(yaw))];
  // pitch：相机抬到上方俯看
  [B, U] = [add(scl(B, Math.cos(pitch)), U, Math.sin(pitch)), add(scl(U, Math.cos(pitch)), B, -Math.sin(pitch))];
  // roll
  [H, U] = [add(scl(H, Math.cos(roll)), U, Math.sin(roll)), add(scl(U, Math.cos(roll)), H, -Math.sin(roll))];
  return { H, U, B, dist };
}

/** 投影：返回屏幕坐标 / 视深（越大越近）/ 透视缩放 */
export function project(cam, xyz, { cx, cy, s, shift = [0, 0, 0] }) {
  const n = xyz.length / 3;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), P = new Float32Array(n);
  const { H, U, B, dist } = cam;
  for (let i = 0; i < n; i++) {
    const x = xyz[i * 3] - shift[0], y = xyz[i * 3 + 1] - shift[1], z = xyz[i * 3 + 2] - shift[2];
    const vx = x * H[0] + y * H[1] + z * H[2];
    const vy = x * U[0] + y * U[1] + z * U[2];
    const vz = x * B[0] + y * B[1] + z * B[2];
    const p = dist / (dist - vz);
    X[i] = cx + vx * s * p; Y[i] = cy - vy * s * p; Z[i] = vz; P[i] = p;
  }
  return { X, Y, Z, P };
}
