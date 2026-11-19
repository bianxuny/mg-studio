// ════════════════════════════════════════════════════════════════
//  郁金香 · 代码重绘（2.5D 平面分面：每片花瓣左亮右暗，光源左上）
//  tulipShapes(o, opts) → { parts, ground, height }
//    o：0 = 花苞 · 0.5 = 半开 · 1 = 盛开（可连续插值，生长动画直接用）
//    opts.bend：茎的弯曲（落地点相对花托的水平偏移） · opts.stem：茎长倍率
//  局部坐标：花托底部在 (0,0)，y 向下；ground = 茎底（落地点）
//  parts[i].layer：leafL / stem / leafR / inner / back / sideL / sideR / front（生长动画按层控制）
// ════════════════════════════════════════════════════════════════

export const TULIP_COLORS = {
  // 花瓣：系列蓝（与原 2.5D 郁金香同一套色）
  hi: '#A6C8FF', light: '#78A9FF', mid: '#4589FF', base: '#0F62FE', dark: '#0043CE', deep: '#002D9C',
  // 茎叶：系列绿（呼应绿色 0/1 落地长成花）
  stemL: '#00CE70', stemR: '#00B260', leafL: '#00CE70', leafD: '#00A057', leaf2L: '#00B260', leaf2D: '#00A057',
};

const lerp = (a, b, k) => a + (b - a) * k;
const pt = (x, y) => `${+x.toFixed(3)} ${+y.toFixed(3)}`;

function cubic(p0, p1, p2, p3, t) {
  const m = 1 - t;
  return [0, 1].map(i => m * m * m * p0[i] + 3 * m * m * t * p1[i] + 3 * m * t * t * p2[i] + t * t * t * p3[i]);
}
function cubicD(p0, p1, p2, p3, t) {
  const m = 1 - t;
  return [0, 1].map(i => 3 * m * m * (p1[i] - p0[i]) + 6 * m * t * (p2[i] - p1[i]) + 3 * t * t * (p3[i] - p2[i]));
}

// 狭长披针形叶：沿中脉曲线展开宽度，基部略宽（半包茎），按中脉分成亮/暗两面
function leaf(b, c1, c2, tip, W, steps = 30) {
  const A = [], B = [], M = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, m = cubic(b, c1, c2, tip, t), d = cubicD(b, c1, c2, tip, t);
    const len = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / len, d[0] / len];
    const wd = W * (0.3 * (1 - t) + 0.85 * Math.sin(Math.PI * t)) * (1 - 0.15 * t);
    A.push([m[0] + n[0] * wd, m[1] + n[1] * wd]); B.push([m[0] - n[0] * wd, m[1] - n[1] * wd]); M.push(m);
  }
  const poly = pts => 'M' + pts.map(p => pt(p[0], p[1])).join('L') + 'Z';
  return { a: poly([...A, ...M.slice().reverse()]), b: poly([...M, ...B.slice().reverse()]) };
}

function ellipse(cx, cy, rx, ry) {
  const k = 0.5523;
  return `M${pt(cx - rx, cy)}C${pt(cx - rx, cy - ry * k)} ${pt(cx - rx * k, cy - ry)} ${pt(cx, cy - ry)}` +
    `C${pt(cx + rx * k, cy - ry)} ${pt(cx + rx, cy - ry * k)} ${pt(cx + rx, cy)}` +
    `C${pt(cx + rx, cy + ry * k)} ${pt(cx + rx * k, cy + ry)} ${pt(cx, cy + ry)}` +
    `C${pt(cx - rx * k, cy + ry)} ${pt(cx - rx, cy + ry * k)} ${pt(cx - rx, cy)}Z`;
}

// 花瓣色阶（浅 → 深）；tone = +1 整体提亮一级，-1 压暗一级（花园里做层次）
const BLUES = ['#E5F0FF', '#D0E2FF', '#A6C8FF', '#78A9FF', '#4589FF', '#0F62FE', '#0043CE', '#002D9C', '#001D6C'];
function toned(tone) {
  const at = c => BLUES[Math.min(BLUES.length - 1, Math.max(0, BLUES.indexOf(c) - tone))];
  return { ...TULIP_COLORS, hi: at(TULIP_COLORS.hi), light: at(TULIP_COLORS.light), mid: at(TULIP_COLORS.mid), base: at(TULIP_COLORS.base), dark: at(TULIP_COLORS.dark), deep: at(TULIP_COLORS.deep) };
}

export function tulipShapes(o = 1, { bend = 0.6, stem = 1, tone = 0 } = {}) {
  const C = tone ? toned(tone) : TULIP_COLORS, parts = [];
  const P = (layer, d, fill) => parts.push({ layer, d, fill });

  // ── 花头尺寸：花苞细长（约 1:1.7）→ 盛开杯形（约 1:1.2）──
  const w = lerp(4.8, 8.4, o), h = lerp(9.4, 10.8, o);
  const fl = 1.4 * Math.pow(o, 1.4);    // 花瓣尖外翻量（半开开始可见，盛开最明显）
  const L = 19.5 * stem, sx = bend;     // 茎长约为花头高度的 2 倍
  const lk = lerp(0.8, 1, o);           // 花苞时叶子更收拢

  // ── 叶（左长右短，从根部长出、半包茎、向外舒展）──
  const lfL = leaf([sx - 0.15, L - 0.4], [sx - 3.2 * lk, L - 1.4], [sx - 5.0 * lk, L - 5.6], [sx - 4.3 * lk, L - 11.0], 1.35);
  P('leafL', lfL.a, C.leafD); P('leafL', lfL.b, C.leafL);

  // ── 茎（细长，左亮右暗）──
  const sl = 0.36, sb = 0.44;
  P('stem', `M${pt(-sl, 0)}L${pt(0, 0)}C${pt(0, L * 0.35)} ${pt(sx, L * 0.65)} ${pt(sx, L)}L${pt(sx - sb, L)}C${pt(sx - sb, L * 0.65)} ${pt(-sl, L * 0.35)} ${pt(-sl, 0)}Z`, C.stemL);
  P('stem', `M${pt(0, 0)}L${pt(sl, 0)}C${pt(sl, L * 0.35)} ${pt(sx + sb, L * 0.65)} ${pt(sx + sb, L)}L${pt(sx, L)}C${pt(sx, L * 0.65)} ${pt(0, L * 0.35)} ${pt(0, 0)}Z`, C.stemR);

  const lfR = leaf([sx * 0.8 + 0.2, L - 4.2], [sx + 2.2 * lk, L - 5.0], [sx + 3.6 * lk, L - 7.4], [sx + 3.1 * lk, L - 11.2], 1.05);
  P('leafR', lfR.a, C.leaf2L); P('leafR', lfR.b, C.leaf2D);

  // ── 花头 ──
  const ft = -h * (1 - 0.04 * o);                 // 正面花瓣尖
  const st = -h * lerp(0.9, 0.95, o);             // 侧瓣尖高度
  const stx = w * 0.28 + fl * 0.9;                // 侧瓣尖横向位置
  const sw = w * 0.5, fw = w * 0.34;

  // 杯口内部（半开以后才露出）
  if (o > 0.35) { const k = (o - 0.35) / 0.65; P('inner', ellipse(0, -h * 0.93, w * 0.24 * k, h * 0.055 * k), C.dark); }

  // 后层花瓣：瓣尖从正面与侧瓣之间的缝隙露出
  const bty = -h * lerp(0.8, 0.99, Math.min(1, o * 1.3)), btx = w * 0.15 + fl * 0.35;
  for (const s of [-1, 1]) {
    const X = x => x * s;
    P('back', `M${pt(X(stx * 0.85), st * 0.97)}C${pt(X(btx + 0.6), -h * 0.9)} ${pt(X(btx + 0.3), bty + 0.4)} ${pt(X(btx), bty)}` +
      `C${pt(X(btx - 0.4), bty + 1.2)} ${pt(X(0.4), -h * 0.82)} ${pt(0, -h * 0.78)}L${pt(0, -h * 0.5)}Z`, s < 0 ? C.mid : C.base);
  }

  // 两侧花瓣：外半 + 内半
  for (const s of [-1, 1]) {
    const X = x => x * s, base = [X(w * 0.04), -h * 0.02], tip = [X(stx), st];
    const c1 = [X(sw * 1.1), -h * 0.2], c2 = [X(sw * 0.98 + fl), -h * 0.8];     // 外缘
    const m1 = [X(sw * 0.66), -h * 0.2], m2 = [X(sw * 0.82 + fl * 0.7), -h * 0.7];  // 分面线
    const i1 = [X(w * 0.12), -h * 0.78], i2 = [X(w * 0.06), -h * 0.35];            // 内缘（多被正面花瓣遮住）
    P(s < 0 ? 'sideL' : 'sideR', `M${pt(...base)}C${pt(...c1)} ${pt(...c2)} ${pt(...tip)}C${pt(...m2)} ${pt(...m1)} ${pt(...base)}Z`, s < 0 ? C.light : C.dark);
    P(s < 0 ? 'sideL' : 'sideR', `M${pt(...base)}C${pt(...m1)} ${pt(...m2)} ${pt(...tip)}C${pt(...i1)} ${pt(...i2)} ${pt(...base)}Z`, s < 0 ? C.mid : C.base);
  }

  // 正面花瓣：左半最亮、右半稍暗；分面线略偏左，显得饱满
  const fmid = `C${pt(-fw * 0.14, -h * 0.62)} ${pt(-fw * 0.06, -h * 0.28)} ${pt(0, 0)}Z`;
  P('front', `M${pt(0, 0)}C${pt(-fw * 1.2, -h * 0.2)} ${pt(-(fw * 1.06 + fl * 0.4), -h * 0.82)} ${pt(0, ft)}` + fmid, C.hi);
  P('front', `M${pt(0, 0)}C${pt(fw * 1.2, -h * 0.2)} ${pt(fw * 1.06 + fl * 0.4, -h * 0.82)} ${pt(0, ft)}` + fmid, C.light);
  // 高光弧
  parts.push({ layer: 'front', d: `M${pt(-fw * 0.62, -h * 0.18)}C${pt(-fw * 0.86, -h * 0.42)} ${pt(-fw * 0.8, -h * 0.66)} ${pt(-fw * 0.42, -h * 0.86)}`, stroke: '#FFFFFF', width: 0.3, opacity: 0.6 });

  return { parts, ground: [sx, L], height: L + h, leafL: [sx - 0.15, L - 0.4], leafR: [sx * 0.8 + 0.2, L - 4.2], L };
}

// 在 canvas 上画一朵：ground 对齐到 (x, y)，k = 每个局部单位多少像素
export function drawTulip(ctx, o, x, y, k, opts) {
  const T = tulipShapes(o, opts);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-T.ground[0], -T.ground[1]);
  for (const p of T.parts) {
    const path = new Path2D(p.d);
    if (p.stroke) { ctx.globalAlpha = p.opacity ?? 1; ctx.strokeStyle = p.stroke; ctx.lineWidth = p.width; ctx.lineCap = 'round'; ctx.stroke(path); ctx.globalAlpha = 1; }
    else { ctx.fillStyle = p.fill; ctx.fill(path); }
  }
  ctx.restore();
}
