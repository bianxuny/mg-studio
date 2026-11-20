// 《坠入数字海》画面层 —— 只负责「画什么」；段落时刻与缓动见 timeline.js
// 固定等距机位 + 极轻推镜 · 胶囊 = Figma SVG 原件（pill.json）· 郁金香 = 代码重绘（tulip-shapes.js）· 无文字
import PILL from '../../core/assets/pill.json';
import { ACTS, FALL } from './timeline.js';
import { tulipShapes } from '../../core/elements/tulip.js';

export const DURATION = ACTS.结束;

export const CONFIG = {
  palette: { grid: '#C9C9C9', gray2: '#C1C7CD', blueSeries: '#0C4ECB', green: '#00E47C', green2: '#00CE70', green3: '#00B260' },
  flowCount: 560,     // 流入 ∞ 的数字 = 花园里郁金香的数量（一颗数字长一朵花）
  pillScale: 0.95,    // 胶囊尺寸（1 = Figma 原尺寸）
  flowerScale: 0.42,  // 郁金香尺寸（每局部单位 = 0.42 设计单位，整朵约 13）
};

// 通用工具来自 core/（数学、缓动、字形缓存、等距投影与网格）
import { rng, clamp, lerp, ss, inOut, backOut, TAU, DEG, rgba, gauss } from '../../core/math.js';
import { glyph } from '../../core/sprites.js';
import { createIso, drawIsoGrid } from '../../core/iso.js';

// 郁金香形状缓存（o / 弯曲 / 茎长 量化后复用 Path2D）
const shapeCache = new Map();
function shape(o, bend, stem, tone) {
  const key = `${o}|${bend}|${stem}|${tone}`;
  if (!shapeCache.has(key)) {
    const T = tulipShapes(o, { bend, stem, tone }), groups = {};
    for (const p of T.parts) (groups[p.layer] ||= []).push({ ...p, path: new Path2D(p.d) });
    shapeCache.set(key, { ...T, groups });
  }
  return shapeCache.get(key);
}

async function loadPill() {
  const img = async svg => { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); return i; };
  const [cx, cy] = PILL.center;
  const ax = Math.cos(-PILL.angle * DEG), ay = Math.sin(-PILL.angle * DEG);
  const digits = PILL.digits.map(([side, d, fill, op], i) => {
    const m = d.match(/M([\d.]+)[ ,]([\d.]+)/), hx = +m[1], hy = +m[2];
    return { i, side, path: new Path2D(d), fill, op, hx, hy, ch: null, u: (hx - cx) * ax + (hy - cy) * ay, v: -(hx - cx) * ay + (hy - cy) * ax };
  });
  // 整体绕圈：800 个数字绕整只胶囊中心做大椭圆循环（上沿左→右、下沿右→左），t=0 与原稿一致
  const mu = digits.reduce((a, d) => a + d.u, 0) / digits.length, mv = digits.reduce((a, d) => a + d.v, 0) / digits.length;
  const A = Math.max(...digits.map(d => Math.abs(d.u - mu))) * 1.02, B = Math.max(...digits.map(d => Math.abs(d.v - mv))) * 1.02;
  for (const d of digits) {
    const nu = (d.u - mu) / A, nv = (d.v - mv) / B;
    Object.assign(d, { mu, mv, A, B, rr: Math.min(1, Math.hypot(nu, nv)), th: Math.atan2(nv, nu) });
  }
  return { L: await img(PILL.left), R: await img(PILL.right), clipL: new Path2D(PILL.clipL), clipR: new Path2D(PILL.clipR), digits, ax, ay };
}

// ═════════════════════════════════════════════════════════════════
export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, u = H / 190;
  const P = CONFIG.palette, A = ACTS;
  const PL = await loadPill();
  const [cx, cy] = PILL.center, { ax, ay } = PL, PS = CONFIG.pillScale;

  // ── 等距投影 ──
  const { iso } = createIso(W, H, { originX: 0.5, originY: 0.7 });

  // ── ∞ 轨道（s = π/2 为交叉点 = 胶囊中心）──
  const CROSS_Y = 36, S0 = Math.PI / 2;
  const track = (s, off = 0) => [58 * Math.cos(s), CROSS_Y + 30 * Math.cos(s) + off * 0.4, 23 * Math.sin(2 * s) + off];

  // ── 胶囊内绕圈：先匀速，蓄势段线性加速 ──
  const W0 = TAU / 2.6, ACC = (TAU / 1.1 - W0) / (A.打开 - A.蓄势);
  const loopPhase = t => W0 * t + (t > A.蓄势 ? 0.5 * ACC * (t - A.蓄势) ** 2 : 0);

  // 胶囊在画面上的位置（含降落位移）
  const pillXY = () => { const [x0, y0] = iso(0, CROSS_Y, 0), fy = S.fallY; return [x0 - fy * (FALL.drift / FALL.from) * u, y0 - fy * u]; };
  // 某颗胶囊数字在 t 时刻的「胶囊内」位置（帧坐标位移 + 屏幕坐标）
  function pillDigit(d, t, open) {
    const th = d.th - loopPhase(t) * (1.15 - 0.3 * d.rr);
    const u2 = d.mu + d.A * d.rr * Math.cos(th), v2 = d.mv + d.B * d.rr * Math.sin(th);
    const du = u2 - d.u, dv = v2 - d.v, side = u2 < 0 ? -1 : 1;
    const dx = du * ax - dv * ay + ax * side * open, dy = du * ay + dv * ax + ay * side * open;
    return { dx, dy, side, th };
  }
  const toScreen = (fx, fy) => { const [x, y] = pillXY(); return [x + (fx - cx) * PS * u, y + (fy - cy) * PS * u]; };

  // ── 释放顺序：离接缝近的先出（2.25–2.85s）──
  const rr0 = rng(5), maxSeam = Math.max(...PL.digits.map(d => Math.abs(d.hx - cx)));
  for (const d of PL.digits) d.tr = A.打开 + 0.05 + (Math.abs(d.hx - cx) / maxSeam * 0.8 + rr0() * 0.2) * 0.6;

  // ── 流动数字：每颗接替一颗胶囊数字（同色），其余胶囊数字飞向缺口淡出 ──
  const r = rng(88), N = CONFIG.flowCount;
  const order = PL.digits.slice().sort(() => r() - 0.5).slice(0, N);
  const V = 1.5, BOOST = 0, TAU_B = 0.6;        // ∞ 上匀速流动（约 1.3 圈）；BOOST>0 可加起步冲劲
  const flow = order.map(src => {
    src.flow = true;
    return { src, tr: src.tr, ch: r() < 0.5 ? '0' : '1', col: src.fill, a: 0.65 + r() * 0.35, s: 1.7 + r() * 1.1, off: gauss(r) * 1.5, lift: gauss(r) * 1.1, v: 0.9 + r() * 0.2 };
  });
  const travel = (f, t) => { const e = Math.max(0, t - f.tr - 0.25); return V * f.v * e + (BOOST ? BOOST * (1 - Math.exp(-e / TAU_B)) : 0); };

  // ── 落地顺序：按落地段开始时在轨道上的位置，从尾部开始依次滑出（约 2s 内）──
  const FD = 1.1;                                    // 坠落时长
  flow.forEach(f => (f.tv = travel(f, A.落地)));
  const byTail = flow.slice().sort((a, b) => a.tv - b.tv);
  byTail.forEach((f, i) => (f.drop = A.落地 + (i / N) * 2.0 + r() * 0.08));
  const tailArc = byTail[0].tv;

  // ── 花园（按示意图分区）：内区方形（黑框）茂密、完全不透明；外圈（红框）稀疏、半透明；红框外不长花 ──
  //    单位 = 世界坐标（与地面网格同一坐标系），地块中心在 ∞ 正下方；方形与网格对齐，边缘带一点自然起伏
  const GARDEN = { inner: 31, outer: 46, innerGap: 2.5, outerGap: [6.5, 10], outerAlpha: [0.55, 0.38, 0.22] };
  const rg = rng(31), pts = [];
  const sqr = (X, Z) => Math.pow(Math.abs(X) ** 6 + Math.abs(Z) ** 6, 1 / 6) / (1 + 0.035 * Math.sin(X * 0.23 + 1.3) * Math.cos(Z * 0.19 - 0.4));
  const CELL = 10, cell = new Map();
  const near = (X, Z, min) => {
    const gx = Math.floor(X / CELL), gz = Math.floor(Z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cell.get(`${gx + i},${gz + j}`) || []) if ((p.X - X) ** 2 + (p.Z - Z) ** 2 < min * min) return true;
    return false;
  };
  for (let tries = 0; pts.length < 800 && tries < 300000; tries++) {
    const R = GARDEN.outer + 2, X = (rg() - 0.5) * 2 * R, Z = (rg() - 0.5) * 2 * R, r = sqr(X, Z);
    if (r > GARDEN.outer) continue;
    const ring = r > GARDEN.inner, kr = ring ? clamp((r - GARDEN.inner) / (GARDEN.outer - GARDEN.inner)) : 0;
    if (ring && rg() > lerp(0.8, 0.35, kr)) continue;
    const min = ring ? lerp(GARDEN.outerGap[0], GARDEN.outerGap[1], kr) : GARDEN.innerGap * (1 + 0.15 * Math.sin(X * 0.3) * Math.cos(Z * 0.27));
    if (near(X, Z, min)) continue;
    const p = { X, Z, ring, kr }; pts.push(p);
    const k = `${Math.floor(X / CELL)},${Math.floor(Z / CELL)}`; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p);
  }
  const flowers = pts.map(p => {
    const v = rg();
    return { ...p, o: p.ring ? (v < 0.35 ? 0 : v < 0.7 ? 0.5 : 1) : (v < 0.12 ? 0 : v < 0.42 ? 0.5 : 1),
      s: (0.74 + rg() * 0.26) * (p.ring ? 0.85 : 1), bend: Math.round((rg() - 0.5) * 8) / 5, stem: [0.85, 0.95, 1.05, 1.15][Math.floor(rg() * 4)],
      tone: rg() < 0.2 ? 1 : rg() < 0.25 ? -1 : 0, ph: rg() * TAU, key: (p.X - p.Z) + gauss(rg) * 10,
      band: p.ring ? Math.min(2, Math.floor(p.kr * 3)) : -1 };   // 外圈按远近分 3 档透明度
  });
  const byX = flowers.slice().sort((a, b) => a.key - b.key);
  const byDrop = flow.slice().sort((a, b) => a.drop - b.drop);
  // 万一花不够（极端参数），多出的数字落到已有的花上
  byDrop.forEach((f, i) => { const fl = byX[Math.min(byX.length - 1, Math.floor((i * byX.length) / N))]; f.flower = fl; if (fl.land === undefined) fl.land = f.drop + FD; });
  console.log('[garden] flowers', byX.length, '/ digits', N);
  const garden = flowers.filter(f => f.land).sort((a, b) => (a.X + a.Z) - (b.X + b.Z));   // 远 → 近
  const innerF = garden.filter(f => f.band < 0);
  const ringF = [0, 1, 2].map(b => ({ far: garden.filter(f => f.band === b && f.X + f.Z < 0), near: garden.filter(f => f.band === b && f.X + f.Z >= 0) }));
  console.log('[garden] inner', innerF.length, 'ring', garden.length - innerF.length);

  // ───────── 绘制 ─────────
  function drawGlyph(ch, col, x, y, s, a) {
    if (a <= 0.004 || s < 0.3) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(glyph(ch, col), x - s * 0.375, y - s * 0.5, s * 0.75, s);
  }
  const depthA = d => clamp(0.4 + (d + 60) / 140);

  const grid = () => drawIsoGrid(ctx, iso, u, { extent: 84, color: P.grid });

  // ∞ 轨道：领头数字画出；落地段从尾部开始擦除（跟随滑落顺序）
  const headArc = t => { const f = { tr: A.打开 + 0.05, v: 1.12 }; return travel(f, t); };
  function rails(t) {
    const head = headArc(t); if (head <= 0) return;
    const er = TAU * inOut(clamp((t - A.落地) / 2.2));
    if (er >= TAU) return;
    ctx.save(); ctx.lineCap = 'round';
    const n = 260, span = Math.min(head, TAU);
    for (const [off, col, w, a] of [[-1.8, P.gray2, 0.22, 0.9], [1.8, P.gray2, 0.22, 0.9], [0, P.blueSeries, 0.16, 0.35]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w * u;
      for (let i = 0; i < n; i++) {
        const s0 = (i / n) * TAU; if (s0 > span) break;
        const gone = ((s0 - tailArc) % TAU + TAU) % TAU;          // 距尾部的弧长
        const eraseA = er > 0 ? clamp((gone - er) / 0.5) : 1;
        if (eraseA <= 0) continue;
        const [x0, y0, d] = iso(...track(S0 + s0, off)), [x1, y1] = iso(...track(S0 + s0 + TAU / n, off));
        ctx.globalAlpha = a * depthA(d) * clamp((head - s0) / 0.6) * eraseA;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 流动数字的世界坐标（落地段：继续沿轨道滑行并螺旋下降到花的位置）
  function flowPos(f, t) {
    if (t < f.drop) { const [X, Y, Z] = track(S0 + travel(f, t), f.off); return [X, Y + f.lift, Z]; }
    const k = clamp((t - f.drop) / FD), s = S0 + travel(f, f.drop) + V * f.v * 0.45 * FD * (k - k * k / 2);
    const [X0, Y0, Z0] = track(s, f.off), fl = f.flower, q = inOut(k);
    return [lerp(X0, fl.X, q), lerp(Y0 + f.lift, 0, k * k), lerp(Z0, fl.Z, q)];
  }
  function stream(t) {
    for (const f of flow) {
      if (t < f.tr) continue;
      const land = f.drop + FD; if (t > land + 0.3) continue;
      const hand = ss(clamp((t - f.tr) / 0.45));         // 从胶囊数字接棒 → 轨道
      let [X, Y, Z] = flowPos(f, t), [x, y, d] = iso(X, Y, Z);
      let size = f.s * u * (0.85 + 0.15 * depthA(d)), a = f.a * depthA(d);
      if (hand < 1) {
        const p = pillDigit(f.src, t, S.open * 7), [px, py] = toScreen(f.src.hx + p.dx + 0.3, f.src.hy + p.dy - 0.45);
        x = lerp(px, x, hand); y = lerp(py, y, hand);
        size = lerp(1.25 * PS * u, size, hand); a = lerp(f.src.op, a, hand);
      }
      if (t > land) { const k = clamp((t - land) / 0.3); size *= 1 - 0.8 * k; a *= 1 - k; }   // 落地：缩进土里
      // 拖尾
      if (hand > 0.3 && t < land) {
        const [Xp, Yp, Zp] = flowPos(f, t - 0.05), [qx, qy] = iso(Xp, Yp, Zp);
        const g = ctx.createLinearGradient(qx, qy, x, y); g.addColorStop(0, rgba(f.col, 0)); g.addColorStop(1, rgba(f.col, a * 0.5 * hand));
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = Math.max(0.5, 0.15 * f.s * u);
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(x, y); ctx.stroke();
      }
      drawGlyph(f.ch, f.col, x, y, size, a);
    }
  }

  // 胶囊：降落拖尾 → 绕圈（加速、变亮）→ 打开 → 外漂淡出
  function pill(t) {
    const alpha = 1 - S.fade; if (alpha <= 0.002) return;
    const [x, y] = pillXY(), [vx, vy, vw, vh] = PILL.view, open = S.open * 7, fy = S.fallY;
    const tailK = clamp(fy / 30);
    if (tailK > 0.01) {   // ∞ 风格拖尾：双细轨 + 系列蓝中线 + 零星 0/1
      const L = Math.min(fy, 70) * u * (0.6 + 0.4 * tailK), dx = FALL.drift / FALL.from, len = Math.hypot(dx, 1), tx = dx / len, ty = -1 / len;
      ctx.save(); ctx.lineCap = 'round';
      for (const [off, col, w, a] of [[-2.2, P.gray2, 0.22, 0.9], [2.2, P.gray2, 0.22, 0.9], [0, P.blueSeries, 0.18, 0.6]]) {
        const ox = -ty * off * u, oy = tx * off * u, g = ctx.createLinearGradient(x, y, x + tx * L, y + ty * L);
        g.addColorStop(0, rgba(col, a * tailK)); g.addColorStop(1, rgba(col, 0));
        ctx.strokeStyle = g; ctx.lineWidth = w * u; ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.lineTo(x + ox + tx * L, y + oy + ty * L); ctx.stroke();
      }
      for (let i = 0; i < 14; i++) {
        const k = (i * 0.618 + t * 1.7) % 1, off = Math.sin(i * 12.9) * 2.6;
        drawGlyph(i % 2 ? '1' : '0', [P.green, P.green2, P.green3][i % 3], x + tx * L * k - ty * off * u, y + ty * L * k + tx * off * u, 2.2 * u, 0.7 * tailK * (1 - k));
      }
      ctx.restore();
    }
    const bright = 1 + 0.35 * clamp((t - A.蓄势) / (A.打开 - A.蓄势));   // 蓄势：数字变亮
    ctx.save();
    ctx.translate(x, y); ctx.rotate(S.fallRot * DEG); ctx.scale(PS * u, PS * u); ctx.translate(-cx, -cy);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(ax * side * open, ay * side * open);
      ctx.globalAlpha = alpha; ctx.drawImage(side < 0 ? PL.L : PL.R, vx, vy, vw, vh);
      ctx.restore();
    }
    for (const d of PL.digits) {
      if (t >= d.tr && d.flow) continue;                                  // 已交给流动数字
      const k = d.flow ? 0 : ss(clamp((t - d.tr) / 0.4));               // 非接棒数字：飞向缺口淡出
      if (k >= 1) continue;
      const p = pillDigit(d, t, open);
      let dx = lerp(p.dx, cx - d.hx, k), dy = lerp(p.dy, cy - d.hy, k) - k * (1 - k) * 3;
      ctx.save();
      if (k <= 0) { const o = p.side * open; ctx.translate(ax * o, ay * o); ctx.clip(p.side < 0 ? PL.clipL : PL.clipR); ctx.translate(-ax * o, -ay * o); }
      ctx.translate(dx, dy);
      ctx.globalAlpha = Math.min(1, d.op * bright * (0.8 + 0.2 * Math.sin(p.th)) * alpha * (1 - k)); ctx.fillStyle = d.fill; ctx.fill(d.path);
      ctx.restore();
    }
    ctx.restore();
  }

  // 郁金香生长：茎上长（0.35s）→ 叶展开 → 花苞弹出 → 微开到目标形态 → 轻摆停住
  function tulip(fl, t, ctx) {
    const e = t - fl.land; if (e <= 0) return;
    const oNow = Math.round(lerp(0, fl.o, ss(clamp((e - 0.54) / 0.48))) * 20) / 20;
    const sh = shape(oNow, fl.bend, fl.stem, fl.tone), [gx, gy] = sh.ground, L = sh.L;
    const [x, y] = iso(fl.X, 0, fl.Z), k = CONFIG.flowerScale * u * fl.s;
    const sway = (e > 0.84 ? 3.5 * Math.exp(-(e - 0.84) * 2.2) * Math.sin((e - 0.84) * 7) : 0) + 0.6 * Math.sin(t * 1.3 + fl.ph) * clamp(e - 0.84);
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway * DEG); ctx.scale(k, k); ctx.translate(-gx, -gy);
    ctx.globalAlpha = 1;
    const fillGroup = g => { for (const p of g || []) { if (p.stroke) { ctx.globalAlpha = p.opacity ?? 1; ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.lineCap = 'round'; ctx.stroke(p.path); ctx.globalAlpha = 1; } else { ctx.fillStyle = p.fill; ctx.fill(p.path); } } };
    const scaled = (g, k2, ox, oy) => { if (k2 <= 0.01) return; ctx.save(); ctx.translate(ox, oy); ctx.scale(k2, k2); ctx.translate(-ox, -oy); fillGroup(g); ctx.restore(); };
    const stemK = ss(clamp(e / 0.42));
    scaled(sh.groups.leafL, backOut(clamp((e - 0.18) / 0.36)), ...sh.leafL);
    ctx.save(); ctx.beginPath(); ctx.rect(-10, L * (1 - stemK) - 0.2, 20, L * stemK + 1); ctx.clip(); fillGroup(sh.groups.stem); ctx.restore();
    scaled(sh.groups.leafR, backOut(clamp((e - 0.3) / 0.36)), ...sh.leafR);
    const headK = backOut(clamp((e - 0.36) / 0.36));
    if (headK > 0.01) { ctx.save(); ctx.translate(0, L * (1 - stemK)); ctx.scale(headK, headK); for (const g of ['inner', 'back', 'sideL', 'sideR', 'front']) fillGroup(sh.groups[g]); ctx.restore(); }
    ctx.restore();
  }

  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    const z = S.zoom, fx = W / 2, fyc = H * 0.58;   // 极轻推镜
    ctx.translate(fx, fyc); ctx.scale(z, z); ctx.translate(-fx, -fyc);
    grid();
    // 外圈半透明：同一档的花先画到离屏层，再整体降不透明度（避免茎叶花瓣重叠处透出深色）
    const band = (list, a) => {
      if (!list.some(f => t > f.land)) return;
      octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, W, H); octx.setTransform(ctx.getTransform());
      for (const fl of list) tulip(fl, t, octx);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore();
    };
    ringF.forEach((b, i) => band(b.far, GARDEN.outerAlpha[i]));      // 远侧外圈（在内区之后）
    for (const fl of innerF) tulip(fl, t, ctx);
    ringF.forEach((b, i) => band(b.near, GARDEN.outerAlpha[i]));     // 近侧外圈（在内区之前）
    rails(t);
    pill(t);
    stream(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  }
  return { render, W, H };
}
