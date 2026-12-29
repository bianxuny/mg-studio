// 乐高积木版 v5 · 丝带积木（离线烘焙页，构建期使用）
// 结合原 hero（真实 7OW6 丝带形态 / 同一构图与旋转 / 蓝色渐变深底）与乐高画法（参考 Epigenomes 封面）：
//   · 沿真实主链扫掠出一节节「弯曲砖」，接缝可见、顶面带凸点，形态完全跟着丝带走：
//       螺旋 = 2 格宽弯板（真螺旋）· 折叠 = 2 格宽弯板 + 末端箭头 · loop = 细圆管 · 肽链 = 橙色圆管，第 6 位 G12D 金色
//   · 不透明塑料 + 自阴影 + GTAO；颜色沿用原丝带渐变（y + .35x 两段插值），量化成几种乐高蓝
//   · 拼装：按残基序列（与原 intro 同一 traceTime）一节节翻转着扣上去，之后同原 hero 旋转
// 参数：?w=635&h=400&pr=2&s=1.45（凸点间距 Å）&build=6&bg=dark|light&ao=1&seed=5
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const params = new URLSearchParams(location.search);
const CSS_W = Number(params.get('w') || 635);
const CSS_H = Number(params.get('h') || 400);
const PR = Number(params.get('pr') || 2);
const S = Number(params.get('s') || 2.0);
const BUILD = Number(params.get('build') || 6.5);
const SUPPORT = params.get('support') !== '0';           // 透明支架 + 底座
const SPAN = Number(params.get('span') || 30);          // 支点间距（沿链，Å）
const AO = params.get('ao') !== '0';
const LIGHT = params.get('bg') === 'light';   // 默认深底 #10121d（与原 hero / 已导出片一致）
const BG = LIGHT ? 0xf3f7f5 : 0x10121d;
let seed = Number(params.get('seed') || 5);
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const DROP = 0.45;

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(PR);
renderer.setSize(CSS_W, CSS_H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = params.get('shadow') !== '0';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

function loadGeometry(buffer) {
  const [v, i] = new Uint32Array(buffer, 0, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, 8, 3 * v), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, 8 + 24 * v, i), 1));
  g.setAttribute('sequence', new THREE.BufferAttribute(new Float32Array(buffer, 8 + 24 * v + 4 * i, v), 1));
  g.computeBoundingBox();
  return g;
}

// ── 主链提取：网格按残基分块，序列值 = k / D（HLA D=275，β2M D=98，肽 D=9）。
//    按分母把残基分到各条链；两链共享的端点（0 / 1）按离哪条链的相邻残基近来分。
function chainsOf(geo, dens) {
  const pos = geo.getAttribute('position'), seq = geo.getAttribute('sequence');
  const byVal = new Map();
  for (let i = 0; i < pos.count; i++) {
    const s = seq.getX(i), key = s.toFixed(6);
    if (!byVal.has(key)) byVal.set(key, { s, ix: [] });
    byVal.get(key).ix.push(i);
  }
  const centroid = ix => { const c = new THREE.Vector3(); for (const i of ix) c.x += pos.getX(i), c.y += pos.getY(i), c.z += pos.getZ(i); return c.multiplyScalar(1 / ix.length); };
  const chains = dens.map(D => ({ D, res: new Map(), pos }));
  const shared = [];
  for (const { s, ix } of byVal.values()) {
    const owners = chains.filter(ch => Math.abs(s * ch.D - Math.round(s * ch.D)) < 1e-3);
    if (owners.length === 1) owners[0].res.set(Math.round(s * owners[0].D), { seq: s, ix });
    else if (owners.length > 1) shared.push({ s, ix, owners });
  }
  const p = new THREE.Vector3();
  for (const { s, ix, owners } of shared) {
    const refs = owners.map(ch => { const k = Math.round(s * ch.D); const nb = ch.res.get(k === 0 ? 1 : k - 1); return nb ? centroid(nb.ix) : null; });
    const parts = owners.map(() => []);
    for (const i of ix) {
      p.fromBufferAttribute(pos, i);
      let best = 0, bd = Infinity;
      refs.forEach((r, j) => { if (r) { const d = r.distanceToSquared(p); if (d < bd) { bd = d; best = j; } } });
      parts[best].push(i);
    }
    owners.forEach((ch, j) => { if (parts[j].length) ch.res.set(Math.round(s * ch.D), { seq: s, ix: parts[j] }); });
  }
  return chains.map(ch => ({ pos, res: [...ch.res.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => ({ ...r, c: centroid(r.ix) })) }))
    .filter(ch => ch.res.length >= 3);
}

// 每个残基：切向 T、截面主轴 W（丝带宽向）、宽 / 厚
function analyse(chain) {
  const { res, pos } = chain;
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  let prevW = null;
  res.forEach((r, k) => {
    const a = res[Math.max(0, k - 1)].c, b = res[Math.min(res.length - 1, k + 1)].c;
    const T = b.clone().sub(a).normalize();
    // 截面协方差（去掉切向分量）
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const offs = [];
    for (const i of r.ix) {
      p.fromBufferAttribute(pos, i).sub(r.c);
      p.addScaledVector(T, -p.dot(T));
      offs.push(p.clone());
      C[0] += p.x * p.x; C[1] += p.x * p.y; C[2] += p.x * p.z; C[4] += p.y * p.y; C[5] += p.y * p.z; C[8] += p.z * p.z;
    }
    C[3] = C[1]; C[6] = C[2]; C[7] = C[5];
    let W = new THREE.Vector3(1, 0.3, 0.2).cross(T).normalize();
    for (let it = 0; it < 30; it++) {
      d.set(C[0] * W.x + C[1] * W.y + C[2] * W.z, C[3] * W.x + C[4] * W.y + C[5] * W.z, C[6] * W.x + C[7] * W.y + C[8] * W.z);
      if (d.lengthSq() < 1e-12) break;
      W.copy(d).normalize();
    }
    if (prevW && W.dot(prevW) < 0) W.negate();
    prevW = W;
    const N = new THREE.Vector3().crossVectors(T, W).normalize();
    let wmin = 0, wmax = 0, nmin = 0, nmax = 0;
    for (const o of offs) { const u = o.dot(W), v = o.dot(N); wmin = Math.min(wmin, u); wmax = Math.max(wmax, u); nmin = Math.min(nmin, v); nmax = Math.max(nmax, v); }
    Object.assign(r, { T, W, width: wmax - wmin, thick: nmax - nmin });
  });
  // 二级结构：扁 + i→i+3 距离短 = 螺旋；扁 + 舒展 = 折叠；其余 loop
  res.forEach((r, k) => {
    const j = Math.min(res.length - 1, k + 3), i0 = Math.max(0, j - 3);
    const d3 = res[i0].c.distanceTo(res[j].c); r.d3 = d3;
    const flat = r.width > 1.8 * r.thick && r.width > 1.6;
    r.ss = !flat ? 'coil' : d3 < 7 ? 'helix' : d3 > 8.5 ? 'sheet' : 'coil';
  });
  // 平滑：孤立的单个残基并入两侧
  for (let k = 1; k < res.length - 1; k++) if (res[k - 1].ss === res[k + 1].ss && res[k].ss !== res[k - 1].ss) res[k].ss = res[k - 1].ss;
}

// ── 弯曲砖：截面沿曲线扫掠（每个采样点可以有自己的截面，点数相同；截面在 (B, U) 平面）──
function clean(list) {
  return mergeGeometries(list.map(g => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    return n;
  }));
}
function sweep(samples) {
  const m = samples[0].prof.length;
  const P = (s, [x, y]) => [s.c.x + s.B.x * x + s.U.x * y, s.c.y + s.B.y * x + s.U.y * y, s.c.z + s.B.z * x + s.U.z * y];
  const pos = [], idx = [];
  samples.forEach(s => { for (const q of s.prof) pos.push(...P(s, q)); });
  for (let i = 0; i < samples.length - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + (j + 1) % m, c = (i + 1) * m + j, d = (i + 1) * m + (j + 1) % m;
    idx.push(a, c, b, b, c, d);
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  side.setIndex(idx); side.computeVertexNormals();
  const caps = [0, samples.length - 1].map((end, e) => {
    const s = samples[end];
    let mx = 0, my = 0; for (const [x, y] of s.prof) { mx += x / m; my += y / m; }
    const cp = [...P(s, [mx, my])], ci = [];
    for (const q of s.prof) cp.push(...P(s, q));
    for (let j = 0; j < m; j++) { const a = 1 + j, b = 1 + (j + 1) % m; if (e === 0) ci.push(0, a, b); else ci.push(0, b, a); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    g.setIndex(ci); g.computeVertexNormals();
    return g;
  });
  return [side, ...caps];
}
// 圆角矩形截面，以曲线为中心（y ∈ [−h/2, h/2]）
function rrect(w, h, r, n = 3) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
  const pts = [];
  const cs = [[w / 2 - r, -h / 2 + r, -Math.PI / 2], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
const ring = (r, n) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (i / n) * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a)]; });
const studProto = new THREE.CylinderGeometry(0.3 * S, 0.3 * S, 0.2 * S, 18, 1);
const UPV = new THREE.Vector3(0, 1, 0);
const BH = 1.2 * S;

// 乐高蓝（原丝带渐变量化）
const LEGO = [0x1f5fd6, 0x2f86ea, 0x4fb3f5, 0x8fd6fb, 0xcdeeff, 0xf2fbff].map(c => new THREE.Color(c));
const nearest = c => { let b = LEGO[0], d = 1e9; for (const p of LEGO) { const e = (p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2; if (e < d) { d = e; b = p; } } return b; };
function gradientColor(colors, u) {
  const k = u < 0.5 ? 0 : 1;
  let h = 2 * u - k; h = h <= 0 ? 0 : h >= 1 ? 1 : h * h * (3 - 2 * h);
  return new THREE.Color(colors[k]).lerp(new THREE.Color(colors[k + 1]), h);
}

async function init() {
  const [binderBuf, targetBuf] = await Promise.all([
    fetch('./source/hero-binder.bin').then(r => r.arrayBuffer()),
    fetch('./source/hero-target-backbone.bin').then(r => r.arrayBuffer()),
  ]);
  const binder = loadGeometry(binderBuf), target = loadGeometry(targetBuf);
  // 对齐（与 bake.js 一致）
  const uc = target.boundingBox.getCenter(new THREE.Vector3());
  const dd = binder.boundingBox.getCenter(new THREE.Vector3()).sub(uc).normalize();
  const q0 = new THREE.Quaternion().setFromUnitVectors(dd, new THREE.Vector3(1, .18, .15).normalize());
  const both = [binder, target];
  for (const g of both) { g.applyQuaternion(q0); g.computeBoundingBox(); }
  const box = new THREE.Box3();
  for (const g of both) box.union(g.boundingBox);
  const c0 = box.getCenter(new THREE.Vector3());
  for (const g of both) g.translate(-c0.x, -c0.y, -c0.z);
  let r2 = 0; const v3 = new THREE.Vector3();
  for (const g of both) { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) r2 = Math.max(r2, v3.fromBufferAttribute(p, i).lengthSq()); }
  const radius = Math.sqrt(r2);
  // 原丝带渐变的归一化范围
  const gradRange = g => { const p = g.getAttribute('position'); let mn = Infinity, mx = -Infinity; for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.35 * p.getX(i); mn = Math.min(mn, v); mx = Math.max(mx, v); } return [mn, mx]; };
  const gT = gradRange(target), gB = gradRange(binder);

  const [hla, b2m] = chainsOf(target, [275, 98]);
  const [pep] = chainsOf(binder, [9]);
  const chains = [
    { ...hla, role: 'hla', off: 0, colors: [0x33c3ff, 0xc8f6ff, 0xeffbff], gr: gT },
    { ...b2m, role: 'b2m', off: 0, colors: [0x33c3ff, 0xc8f6ff, 0xeffbff], gr: gT },
    { ...pep, role: 'pep', off: 0.12, colors: null, gr: gB },
  ];
  chains.forEach(analyse);

  const pieces = [];
  const stat = { helix: 0, sheet: 0, coil: 0 };
  const VAR = 5;   // 10 肽 VVVGADGVGK 第 6 位（G12D）
  for (const ch of chains) {
    const res = ch.res;
    const curve = new THREE.CatmullRomCurve3(res.map(r => r.c), false, 'centripetal');
    curve.arcLengthDivisions = res.length * 20;
    const total = curve.getLength();
    // 每个残基在弧长上的位置
    const lens = curve.getLengths(curve.arcLengthDivisions);
    const resS = res.map((_, k) => lens[Math.round(k / (res.length - 1) * curve.arcLengthDivisions)]);
    const frame = s => {
      const u = Math.min(1, Math.max(0, s / total));
      const t = curve.getUtoTmapping(u);
      const c = curve.getPoint(t), T = curve.getTangent(t).normalize();
      const f = t * (res.length - 1), k = Math.min(res.length - 2, Math.floor(f));
      const W = res[k].W.clone().lerp(res[k + 1].W, f - k);
      const B = W.addScaledVector(T, -W.dot(T)).normalize();
      const U = new THREE.Vector3().crossVectors(T, B).normalize();
      return { c, T, B, U, r: res[Math.round(f)], f };
    };
    // 二级结构段（按弧长）；肽链整条当一段 loop 管
    const runs = [];
    res.forEach((r, k) => {
      const ss = ch.role === 'pep' ? 'pep' : r.ss;
      if (!runs.length || runs[runs.length - 1].ss !== ss) runs.push({ ss, k0: k, s0: k === 0 ? 0 : (resS[k - 1] + resS[k]) / 2 });
    });
    runs.forEach((r, i) => { r.s1 = i + 1 < runs.length ? runs[i + 1].s0 : total; r.k1 = i + 1 < runs.length ? runs[i + 1].k0 - 1 : res.length - 1; });

    // 按结构域的饱和乐高色（参考封面配色）：α1α2 蓝系 · α3 紫 · β2M 青绿 · 肽橙 · G12D 金
    const DOM = {
      a12: { helix: [0x2a5bc8, 0x2f63d1], sheet: [0x86b8f0, 0x7aaeea], coil: [0x4f86dc, 0x5a90e2] },
      a3: { helix: [0x4a2f96, 0x55389f], sheet: [0x7a5cd0, 0x6c4fc4], coil: [0x5b3ca8, 0x6446b4] },
      b2m: { helix: [0x0c7470, 0x0f7f7c], sheet: [0x2fb8b0, 0x22aca5], coil: [0x11928e, 0x19a69f] },
    };
    const colorAt = (c, f, ss = 'coil') => {
      if (ch.role === 'pep') return new THREE.Color(Math.round(f) === VAR ? 0xf5c518 : 0xf08a1c);
      if (!params.get('grad')) {
        const dom = ch.role === 'b2m' ? DOM.b2m : Math.round(f) >= 181 ? DOM.a3 : DOM.a12;
        const arr = dom[ss] || dom.coil;
        return new THREE.Color(arr[Math.floor(rnd() * arr.length)]);
      }
      const u = Math.min(1, Math.max(0, (c.y + 0.35 * c.x - ch.gr[0]) / (ch.gr[1] - ch.gr[0])));
      return nearest(gradientColor(ch.colors, u));
    };

    for (const run of runs) {
      const len = run.s1 - run.s0;
      if (len < 0.3 * S) continue;
      // 螺旋：2×2 圆砖沿螺旋轴叠成圆柱（结构生物学的「圆柱」画法）
      if (run.ss === 'helix' && run.k1 - run.k0 >= 5) {
        const rr = res.slice(run.k0, run.k1 + 1), ax = [];
        for (let i = 0; i + 3 < rr.length; i++) ax.push(rr.slice(i, i + 4).reduce((a, r) => a.add(r.c), new THREE.Vector3()).multiplyScalar(0.25));
        const acv = new THREE.CatmullRomCurve3(ax, false, 'centripetal');
        const La = acv.getLength(), nB = Math.max(1, Math.round(La / BH));
        for (let j = 0; j < nB; j++) {
          const pa = acv.getPointAt(j / nB), pb = acv.getPointAt((j + 1) / nB);
          const dir = pb.clone().sub(pa); const h = dir.length() - 0.06 * S; dir.normalize();
          const body = new THREE.CylinderGeometry(S - 0.05 * S, S - 0.05 * S, h, 40, 1); body.translate(0, h / 2, 0);
          const parts = [body];
          for (const [x, z] of [[-S / 2, -S / 2], [S / 2, -S / 2], [-S / 2, S / 2], [S / 2, S / 2]]) { const st = studProto.clone(); st.translate(x, h + 0.1 * S, z); parts.push(st); }
          const g = clean(parts);
          const idx = Math.min(res.length - 1, Math.round(run.k0 + 1.5 + (j + 0.5) / nB * (run.k1 - run.k0 - 3)));
          const quat = new THREE.Quaternion().setFromUnitVectors(UPV, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UPV, j * 0.35));
          pieces.push({ g, color: colorAt(pa.clone().lerp(pb, 0.5), idx, 'helix'), pos: pa.clone().addScaledVector(dir, 0.03 * S), quat, U: dir.clone(), t: 1.55 * res[idx].seq + ch.off, chain: ch.role, variant: false,
            tumble: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), spin: 0.6 + rnd() * 0.8 });
          stat.helix++;
        }
        continue;
      }
      const ribbon = run.ss === 'sheet';
      const segLen = ribbon ? 3 * S : run.ss === 'pep' ? 2.6 * S : 2.2 * S;
      // 肽链：按残基切（G12D 那节单独一块）
      let cuts;
      if (run.ss === 'pep') cuts = [0, ...res.slice(0, -1).map((_, k) => (resS[k] + resS[k + 1]) / 2), total];
      else { const nSeg = Math.max(1, Math.round(len / segLen)); cuts = Array.from({ length: nSeg + 1 }, (_, i) => run.s0 + len * i / nSeg); }
      for (let q = 0; q + 1 < cuts.length; q++) {
        const sa = cuts[q] + 0.05 * S, sb = cuts[q + 1] - 0.05 * S;
        if (sb - sa < 0.2 * S) continue;
        const isArrow = run.ss === 'sheet' && q === cuts.length - 2 && len > 4 * S;
        const steps = Math.max(5, Math.ceil((sb - sa) / (0.35 * S)));
        const samples = [];
        for (let i = 0; i <= steps; i++) {
          const s = sa + (sb - sa) * i / steps, fr = frame(s);
          let prof;
          if (ribbon) {
            let w = 2 * S - 0.06 * S;
            if (isArrow) { const a = i / steps; w = a < 0.35 ? 3 * S : 3 * S * (1 - (a - 0.35) / 0.65) + 0.4 * S * ((a - 0.35) / 0.65); }
            prof = rrect(w, 0.8 * S, 0.14 * S);
          } else {
            prof = ring(run.ss === 'pep' ? 0.66 * S : 0.5 * S, 18);
            // 把 16 点圆补成和圆角矩形同点数无所谓：同一块内点数一致即可
          }
          samples.push({ ...fr, prof, w: ribbon ? (isArrow ? null : 2 * S) : 0 });
        }
        const parts = sweep(samples);
        // 凸点：螺旋 / 折叠顶面，每格两颗；箭头段只在宽处放
        if (!ribbon) {
          // loop / 肽管：顶面一排凸点（像参考图的 DNA 骨架轨道）
          const rr0 = run.ss === 'pep' ? 0.66 * S : 0.5 * S;
          const nS = Math.max(1, Math.round((sb - sa) / S));
          for (let j = 0; j < nS; j++) {
            const fr = frame(sa + (sb - sa) * (j + 0.5) / nS);
            const st = studProto.clone(); st.translate(0, 0.1 * S - 0.06 * S, 0);
            st.applyMatrix4(new THREE.Matrix4().makeBasis(fr.B, fr.U, new THREE.Vector3().crossVectors(fr.B, fr.U)).setPosition(fr.c.clone().addScaledVector(fr.U, rr0)));
            parts.push(st);
          }
        }
        if (ribbon) {
          const nS = Math.max(1, Math.round((sb - sa) / S));
          for (let j = 0; j < nS; j++) {
            const a = (j + 0.5) / nS;
            if (isArrow && a > 0.4) continue;
            const fr = frame(sa + (sb - sa) * a);
            for (const off of (isArrow ? [-S, 0, S] : [-S / 2, S / 2])) {
              const st = studProto.clone(); st.translate(0, 0.1 * S, 0);
              st.applyMatrix4(new THREE.Matrix4().makeBasis(fr.B, fr.U, new THREE.Vector3().crossVectors(fr.B, fr.U)).setPosition(fr.c.clone().addScaledVector(fr.U, 0.4 * S).addScaledVector(fr.B, off)));
              parts.push(st);
            }
          }
        }
        const mid = frame((sa + sb) / 2);
        // 必须是右手系（T × U = −B，所以第三轴取 T × U），否则四元数换算出错、零件转飞
        const M = new THREE.Matrix4().makeBasis(mid.T, mid.U, new THREE.Vector3().crossVectors(mid.T, mid.U)).setPosition(mid.c);
        const g = clean(parts);
        g.applyMatrix4(M.clone().invert());
        pieces.push({
          g, color: colorAt(mid.c, mid.f, run.ss), pos: mid.c.clone(), quat: new THREE.Quaternion().setFromRotationMatrix(M), U: mid.U.clone(),
          t: 1.55 * res[Math.min(res.length - 1, Math.round(frame(sa).f))].seq + ch.off,
          chain: ch.role, variant: ch.role === 'pep' && Math.round(mid.f) === VAR,
          tumble: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), spin: 0.6 + rnd() * 0.8,
        });
        stat[run.ss === 'pep' ? 'coil' : run.ss]++;
      }
    }
  }
  // 时间：按 traceTime（原 intro 顺序）铺到 0–BUILD；G12D 最后单独落下
  const tMax = Math.max(...pieces.map(p => p.t));
  const T0 = SUPPORT ? 1.0 : 0.1;   // 有底座时先让底座出现
  for (const p of pieces) p.start = p.variant ? BUILD + 0.35 : T0 + (p.t / tMax) * (BUILD - DROP - T0) + (rnd() - 0.5) * 0.08;

  // ── 透明支架：让整件立得住（重力 = 局部 −y，模型只绕竖直轴转）──
  // 采样每块的世界坐标点，用来找「正下方第一块挡住的零件」
  const pts = [];   // [x, y, z, pieceIndex]
  const mtmp = new THREE.Matrix4(), vtmp = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  pieces.forEach((p, pi) => {
    mtmp.compose(p.pos, p.quat, ONE);
    const a = p.g.getAttribute('position');
    let lo = null, cx = 0, cy = 0, cz = 0, n = 0;
    for (let i = 0; i < a.count; i += 5) {
      vtmp.fromBufferAttribute(a, i).applyMatrix4(mtmp);
      pts.push(vtmp.x, vtmp.y, vtmp.z, pi);
      cx += vtmp.x; cy += vtmp.y; cz += vtmp.z; n++;
      if (!lo || vtmp.y < lo.y) lo = vtmp.clone();
    }
    p.center = new THREE.Vector3(cx / n, cy / n, cz / n);
    p.low = lo;
  });
  let minY = Infinity; for (let i = 1; i < pts.length; i += 4) minY = Math.min(minY, pts[i]);
  const baseTop = minY - 2.2 * BH;
  let bcx = 0, bcz = 0; for (const p of pieces) { bcx += p.center.x; bcz += p.center.z; } bcx /= pieces.length; bcz /= pieces.length;
  let bR = 0; for (const p of pieces) bR = Math.max(bR, Math.hypot(p.center.x - bcx, p.center.z - bcz));
  bR = Math.ceil(bR * 0.82 / S) * S;
  const supports = [], columns = [];
  if (SUPPORT) {
    const RC = 0.75 * S;
    // 支点：每块零件在自身中心附近的最低点
    const attachOf = p => {
      let best = null;
      for (let i = 0; i < pts.length; i += 4) {
        if (pts[i + 3] !== p.idx) continue;
        if (Math.hypot(pts[i] - p.center.x, pts[i + 2] - p.center.z) > 0.9 * S) continue;
        if (!best || pts[i + 1] < best.y) best = new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]);
      }
      return best || p.low;
    };
    const blockerBelow = (x, y, z, self) => {
      let best = -1, by = -Infinity;
      for (let i = 0; i < pts.length; i += 4) {
        const pi = pts[i + 3];
        if (pi === self || pts[i + 1] > y - 0.15 * S || pts[i + 1] < by) continue;
        if (Math.hypot(pts[i] - x, pts[i + 2] - z) > RC) continue;
        best = pi; by = pts[i + 1];
      }
      return best < 0 ? null : { pi: best, y: by };
    };
    pieces.forEach((p, i) => { p.idx = i; });
    // 沿每条链走，约每 SPAN Å 找一个支点（窗口内选柱子最短的合法候选）
    const order = pieces.filter(p => !p.variant).slice().sort((a, b) => (a.chain < b.chain ? -1 : a.chain > b.chain ? 1 : 0) || a.t - b.t);
    let acc = SPAN * 0.6, prev = null;
    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      if (prev && prev.chain === p.chain) acc += p.center.distanceTo(prev.center); else acc = SPAN * 0.6;
      prev = p;
      if (acc < SPAN) continue;
      let best = null;
      for (let j = i; j < Math.min(order.length, i + 8) && order[j].chain === p.chain; j++) {
        const c = order[j], at = attachOf(c);
        const blk = blockerBelow(at.x, at.y, at.z, c.idx);
        let bottom, onBase = false;
        if (blk) { if (pieces[blk.pi].start > c.start - 0.6) continue; bottom = blk.y; }
        else { if (Math.hypot(at.x - bcx, at.z - bcz) > bR - 1.2 * S) continue; bottom = baseTop; onBase = true; }
        const len = at.y - bottom;
        if (len < 0.4 * S) continue;
        if (!best || len < best.len) best = { c, j, at, bottom, len, onBase };
      }
      if (best) { columns.push(best); acc = 0; i = best.j; prev = best.c; }
    }
    // 柱子：底脚 2×2 透明圆板（落在底座上时）+ 1×1 透明圆砖若干 + 顶托 2×2 透明圆板
    const PH = 0.4 * S, gp = 0.05 * S;
    const roundG = (r, h, studs) => {
      const b = new THREE.CylinderGeometry(r, r, h - gp, 32, 1); b.translate(0, (h - gp) / 2, 0);
      const parts = [b];
      for (const [x, z] of studs) { const st = studProto.clone(); st.translate(x, h - gp + 0.1 * S, z); parts.push(st); }
      const g = clean(parts); g.computeBoundingBox(); return g;
    };
    const G = {
      brick: roundG(0.5 * S - gp, BH, [[0, 0]]), plate1: roundG(0.5 * S - gp, PH, [[0, 0]]),
      foot: roundG(S - gp, PH, [[-S / 2, -S / 2], [S / 2, -S / 2], [-S / 2, S / 2], [S / 2, S / 2]]),
      cup: roundG(0.8 * S - gp, PH, []),
    };
    const I = new THREE.Quaternion();
    for (const col of columns) {
      const { c, at } = col;
      const stack = [];
      let room = col.len;
      if (col.onBase) { stack.push([G.foot, PH]); room -= PH; }
      room -= PH;   // 顶托
      while (room >= BH) { stack.push([G.brick, BH]); room -= BH; }
      while (room >= PH * 0.95) { stack.push([G.plate1, PH]); room -= PH; }
      stack.push([G.cup, PH]);
      let y = col.bottom + Math.max(0, room);   // 余量垫在最底下
      const n = stack.length;
      stack.forEach(([g, h], k) => {
        supports.push({ g, glass: true, pos: new THREE.Vector3(at.x, y, at.z), quat: I, U: UPV, start: c.start - 0.55 + 0.45 * (k / n), variant: false,
          tumble: new THREE.Vector3(1, 0, 0), spin: 0, lift: 2.2 * S });
        y += h;
      });
    }
  }

  // ── 场景（取景 / 姿态与原 hero 一致）──
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = LIGHT ? 0.55 : 0.45;
  scene.add(new THREE.HemisphereLight(0xeaf4ff, LIGHT ? 0xd9e2ea : 0x1a2236, LIGHT ? 1.2 : 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-20, 30, 40); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xc8f6ff, 0.9); rim.position.set(35, 10, 5); scene.add(rim);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 200 });
  key.position.setLength(90); key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.04 * S; key.shadow.radius = 3;

  // 每块一个 Mesh（几何各不相同，颜色烘进顶点色）——BatchedMesh 在几百个不同几何时会漏画
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.34, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.22, side: THREE.DoubleSide });
  const group = new THREE.Group(); scene.add(group);
  const inner = new THREE.Group(); group.add(inner);
  for (const p of pieces) {
    const n = p.g.getAttribute('position').count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.color.toArray(col, i * 3);
    p.g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    p.mesh = new THREE.Mesh(p.g, mat);
    p.mesh.castShadow = p.mesh.receiveShadow = true;
    p.mesh.matrixAutoUpdate = false;
    inner.add(p.mesh);
  }
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 1.2 * S, ior: 1.45, roughness: 0.05, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.03, attenuationColor: new THREE.Color(0xdff3ff), attenuationDistance: 10 * S, envMapIntensity: LIGHT ? 1.3 : 2.4,
    // 深底上透射只能看到黑，补一点冰蓝内发光，让透明柱读得出来
    emissive: new THREE.Color(LIGHT ? 0x000000 : 0x2a4f78), emissiveIntensity: LIGHT ? 0 : 0.55 });
  for (const p of supports) { p.mesh = new THREE.Mesh(p.g, glassMat); p.mesh.matrixAutoUpdate = false; p.mesh.receiveShadow = true; inner.add(p.mesh); }
  // 底座：圆形带凸点底板（凸点从中心往外波纹亮起）
  let base = null, studsMesh = null; const studPos = [];
  if (SUPPORT) {
    const baseMat = new THREE.MeshPhysicalMaterial({ color: LIGHT ? 0xe6ebf1 : 0x1a2131, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3 });
    base = new THREE.Mesh(new THREE.CylinderGeometry(bR, bR * 1.02, 0.6 * S, 128, 1), baseMat);
    base.position.set(bcx, baseTop - 0.3 * S, bcz); base.receiveShadow = true; base.castShadow = true;
    inner.add(base);
    for (let i = -Math.ceil(bR / S); i <= Math.ceil(bR / S); i++) for (let k = -Math.ceil(bR / S); k <= Math.ceil(bR / S); k++) {
      const x = (i + 0.5) * S, z = (k + 0.5) * S, d = Math.hypot(x, z);
      if (d < bR - 0.6 * S) studPos.push({ x: bcx + x, z: bcz + z, d });
    }
    studsMesh = new THREE.InstancedMesh(studProto, baseMat, studPos.length);
    studsMesh.receiveShadow = studsMesh.castShadow = true;
    inner.add(studsMesh);
  }
  // 取景中心（含底座）
  const bb = new THREE.Box3();
  for (let i = 0; i < pts.length; i += 4) bb.expandByPoint(vtmp.set(pts[i], pts[i + 1], pts[i + 2]));
  if (SUPPORT) { bb.expandByPoint(vtmp.set(bcx - bR, baseTop - 0.6 * S, bcz - bR)); bb.expandByPoint(vtmp.set(bcx + bR, baseTop, bcz + bR)); }
  const ctr = bb.getCenter(new THREE.Vector3());
  inner.position.copy(ctr).negate();
  let rad = 0;
  for (let i = 0; i < pts.length; i += 4) rad = Math.max(rad, vtmp.set(pts[i], pts[i + 1], pts[i + 2]).distanceTo(ctr));
  if (SUPPORT) for (let a = 0; a < 16; a++) rad = Math.max(rad, vtmp.set(bcx + bR * Math.cos(a * Math.PI / 8), baseTop - 0.6 * S, bcz + bR * Math.sin(a * Math.PI / 8)).distanceTo(ctr));
  Object.assign(key.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad }); key.shadow.camera.updateProjectionMatrix();

  const camera = new THREE.PerspectiveCamera(35, CSS_W / CSS_H, 0.1, 500);
  camera.position.set(0, 0, 96);
  camera.zoom = 1.5;
  const halfFov = camera.getEffectiveFOV() * Math.PI / 360;
  const hHalf = Math.atan(Math.tan(halfFov) * camera.aspect);
  const dist = (SUPPORT ? 1.0 * rad : 1.05 * radius) / Math.sin(Math.min(halfFov, hHalf)) / Number(params.get('zoom') || 1);
  const elev = SUPPORT ? 16 * Math.PI / 180 : 0;
  camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  function pose(B) {
    const i = 2.25 * B;
    // 立在底座上：只绕竖直轴转（同原 hero 转速）；无底座时同原 hero 的俯仰 / 侧倾摆动
    if (SUPPORT) group.rotation.set(0, 0.16 * i, 0);
    else group.rotation.set(0.12 * Math.sin(0.22 * i), 0.16 * i, -0.08 + 0.06 * Math.sin(0.16 * i));
  }

  let composer = null;
  if (AO) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(PR); composer.setSize(CSS_W, CSS_H);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, CSS_W * PR, CSS_H * PR);
    gtao.updateGtaoMaterial({ radius: 1.2 * S, distanceExponent: 1.4, thickness: 1.5 * S, scale: 1.0, samples: 16 });
    gtao.blendIntensity = LIGHT ? 0.85 : 0.55;
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
  }

  const allPieces = pieces.concat(supports);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tq = new THREE.Quaternion(), pp = new THREE.Vector3(), sc = new THREE.Vector3();
  const ease = x => 1 - (1 - x) ** 3;
  function draw(time) {
    pose(time);
    if (base) {
      const kb = Math.min(1, Math.max(0, time / 0.45)), eb = ease(kb);
      base.scale.set(0.7 + 0.3 * eb, Math.max(eb, 1e-3), 0.7 + 0.3 * eb); base.visible = kb > 0;
      studPos.forEach((sp, i) => {
        const k = Math.min(1, Math.max(0, (time - 0.25 - (sp.d / bR) * 0.45) / 0.2)), e = ease(k);
        m4.makeScale(e, e, e).setPosition(sp.x, baseTop + 0.1 * S * e, sp.z);
        studsMesh.setMatrixAt(i, m4);
      });
      studsMesh.instanceMatrix.needsUpdate = true;
    }
    for (const p of allPieces) {
      const k = (time - p.start) / DROP;
      if (k <= 0) { p.mesh.visible = false; continue; }
      p.mesh.visible = true;
      const e = ease(Math.min(k, 1));
      // 沿自身凸点方向扣上来，带一点翻转
      pp.copy(p.pos).addScaledVector(p.U, (1 - e) * (p.lift || (p.variant ? 10 : 5) * S));
      tq.setFromAxisAngle(p.tumble, (1 - e) * p.spin);
      q.copy(p.quat).premultiply(tq);
      let s = 1;
      if (p.variant) s = 1 + Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 1) / 0.9))) * 0.3;
      else s = 1 - Math.sin(Math.PI * Math.max(0, Math.min(1, (k - 0.85) / 0.35))) * 0.05;
      sc.setScalar(s);
      m4.compose(pp, q, sc);
      p.mesh.matrix.copy(m4); p.mesh.matrixWorldNeedsUpdate = true;
    }
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  const crop = document.createElement('canvas'); crop.width = 1064; crop.height = 766;
  const cctx = crop.getContext('2d');
  window.__info = { columns: columns.length, onBase: columns.filter(c => c.onBase).length, supports: supports.length, baseR: +bR.toFixed(1), pieces: pieces.length, stat, verts: pieces.reduce((a, p) => a + p.g.getAttribute('position').count, 0) };
  window.__lego = {
    draw,
    frame: (time, quality = 0.9) => {
      draw(time);
      cctx.fillStyle = '#' + BG.toString(16).padStart(6, '0'); cctx.fillRect(0, 0, 1064, 766);
      cctx.drawImage(canvas, SUPPORT ? -103 : -140, SUPPORT ? -17 : -16);   // 有底座时居中；否则同原 hero 摆位
      return crop.toDataURL('image/webp', quality);
    },
  };
  window.__ready = true;
}

init().catch(e => { window.__error = String(e && e.stack || e); console.error(e); });
