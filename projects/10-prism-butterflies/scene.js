// 棱镜彩蝶 —— 画面层（草稿 v1：先确认静帧）
// 一只蓝色花瓣蝴蝶沿着白色的光束向上飞，穿过悬在半空的玻璃棱镜；
// 穿过的一瞬，棱镜把光散成一道彩色光谱，蝴蝶也「幻化」成一群彩色蝴蝶，顺着每一道光飞出去。
import { ACTS } from './timeline.js';
import { rng, clamp, lerp, ss, TAU, DEG, rgba } from '../../core/math.js';
import { createIso } from '../../core/iso.js';
import { PALETTE as P } from '../../core/palette.js';
import { drawPetal } from '../../core/elements/petal.js';
import { CAPSULE } from '../../core/elements/capsule-surface.js';
import { loadButterfly, bfPetals, bfPlace } from './butterfly.js';

const sm = x => ss(clamp(x));
const R2 = Math.SQRT1_2;

export const CONFIG = {
  pillScale: 0.95,
  wingspan: 0.4,                 // 主蝴蝶翼展 = 药丸长 × 2/5（与 08/09 一致）
  kidScale: [0.62, 0.98],        // 幻化出的彩色蝴蝶尺寸范围（× 主蝴蝶）
  el: 45,
  prism: { cy: 0.315, w: 0.40 },  // 棱镜：底边占画面宽的比例；整体中心高度
  rays: ['red', 'orange', 'gold', 'green', 'cyan', 'blue', 'violet'],
  rayAngles: [-148, -128.7, -109.3, -90, -70.7, -51.3, -32],   // 屏幕角（度，-90 = 正上）
  rayLen: [0.46, 0.30],          // 每道光的长（× 画面宽），两端交替
  flapHz: [2.0, 3.4],
  wing: { mid: 30, amp: 28 },
  down: 0.6,
};

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const u = createIso(W, H).u, k = CONFIG.pillScale * u;
  const PILL_LEN = 2 * (CAPSULE.Lc / 2 + CAPSULE.r) * k;
  const el = CONFIG.el * DEG, A = ACTS, END = A.结束;
  const cx = W / 2;

  // ── 棱镜几何 ──
  const pw = W * CONFIG.prism.w, ph = pw * 0.866;          // 等边三角形
  const py = H * CONFIG.prism.cy;
  const APEX = [cx, py - ph / 2], BL = [cx - pw / 2, py + ph / 2], BR = [cx + pw / 2, py + ph / 2];
  const E = [cx, py + ph * 0.02];                          // 光束穿出点（棱镜中心偏上）
  const entry = [cx, py + ph / 2];                         // 光束进入点（底边中点）

  // ── 七只蝴蝶：主蝶（蓝）+ 每道光一只彩色蝶 ──
  const mk = (hues, spacing, seed) => { const B = loadButterfly({ seed, spacing, drifters: 70, hues, mirror: true }), F = bfPetals(B); return { B, F, list: F.list }; };
  const mainS = (PILL_LEN * CONFIG.wingspan) / mk('blue', 24, 17).B.span;    // 先量一次取比例
  const main = mk('blue', 18, 17);
  const RP = rng(88);
  const kids = CONFIG.rays.map((hue, i) => {
    const bf = mk(hue, 22, 100 + i * 7);
    const ang = CONFIG.rayAngles[i] * DEG, len = W * lerp(CONFIG.rayLen[0], CONFIG.rayLen[1], i % 2);
    return { bf, hue, ang, dir: [Math.cos(ang), Math.sin(ang)], len, scale: lerp(CONFIG.kidScale[0], CONFIG.kidScale[1], RP()),
      delay: 0.10 + i * 0.055 + RP() * 0.05, phase: RP() * TAU, sway: 6 + RP() * 12, wob: 0.6 + RP() * 0.8 };
  });
  const specks = Array.from({ length: 120 }, () => { const i = Math.floor(RP() * 7);
    return { ray: i, d: RP(), off: (RP() - 0.5) * 26, size: 0.8 + RP() * 1.8, sp: 0.10 + RP() * 0.25 }; });

  // ── 时间轴（草稿）──
  const T_PASS = A.穿过;                                   // 主蝶到达棱镜
  const rush = t => sm((t - 0.2) / 1.2) * (0.35 + 0.65 * sm((t - (T_PASS - 1.4)) / 1.1));   // 越接近棱镜越快
  const mainY = t => {
    if (t <= T_PASS) return lerp(H * 0.92, E[1], Math.pow(clamp(t / T_PASS), 1.5));
    const dt = t - T_PASS;
    return E[1] - 900 * (dt - 0.35 * Math.pow(Math.min(dt, 0.6), 2) / 0.6);
  };
  const mainA = t => sm(t / 0.6) * (1 - sm((t - T_PASS) / 0.16));     // 穿过瞬间淡出（之后由彩色蝶接管）

  const wave = p => { const x = ((p / TAU) % 1 + 1) % 1, d = CONFIG.down;
    return x < d ? lerp(-1, 1, sm(x / d)) : lerp(1, -1, sm((x - d) / (1 - d))); };
  const RIGHT = [R2, 0, -R2], FWD = [0, 1, 0], UP = [R2, 0, R2];
  const drawBF = (bf, sc, x, y, alpha, ph, t) => {
    if (alpha <= 0.004) return;
    const a = clamp(CONFIG.wing.mid + CONFIG.wing.amp * wave(ph), 2, 80) * DEG;
    const items = bf.list.map(it => { const q = bfPlace(it, bf.F.rootF, { alpha: a, right: RIGHT, fwd: FWD, up: UP, s: sc, el }, {});
      return { it, q }; }).sort((p, q) => p.q.depth - q.q.depth);
    for (const { it, q } of items) drawPetal(ctx, x + q.sx, y + q.sy, 46 * sc * it.size, q.ang, q.flip, it.tone, it.alpha * alpha);
  };

  // ── 绘制：光束 ──
  function drawBeam(t) {
    const top = entry[1], bot = H * 1.04;
    ctx.save();
    // 一束暖白的阳光：越靠近棱镜越亮，向下淡出；两侧很柔
    const halfTop = 11, halfBot = 26;
    const g = ctx.createLinearGradient(0, bot, 0, top);
    g.addColorStop(0, 'rgba(255,238,206,0)'); g.addColorStop(0.45, 'rgba(255,238,206,0.30)');
    g.addColorStop(0.85, 'rgba(255,241,214,0.45)'); g.addColorStop(1, 'rgba(255,244,224,0.55)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(cx - halfTop, top); ctx.lineTo(cx + halfTop, top);
    ctx.lineTo(cx + halfBot, bot); ctx.lineTo(cx - halfBot, bot); ctx.closePath(); ctx.fill();
    // 中轴一缕更亮的白（只在棱镜下缘附近，不会变成灰条）
    const cg = ctx.createLinearGradient(0, bot, 0, top);
    cg.addColorStop(0, 'rgba(255,255,255,0)'); cg.addColorStop(0.6, 'rgba(255,255,255,0.5)'); cg.addColorStop(1, 'rgba(255,255,255,0.95)');
    ctx.strokeStyle = cg; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, bot); ctx.lineTo(cx, top); ctx.stroke();
    // 光尘：上浮的小亮点
    const R = rng(11);
    for (let i = 0; i < 20; i++) {
      const ph = R(), yv = ((t * (0.07 + R() * 0.12) + ph) % 1);
      const y = lerp(bot, top, yv), x = cx + (R() - 0.5) * 22;
      ctx.globalAlpha = 0.55 * Math.sin(Math.PI * yv);
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, 1.1, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // ── 绘制：棱镜 ──
  function drawPrism(t) {
    const lit = sm((t - T_PASS + 0.1) / 0.5);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(...APEX); ctx.lineTo(...BR); ctx.lineTo(...BL); ctx.closePath();
    const g = ctx.createLinearGradient(0, py - ph / 2, 0, py + ph / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.86)'); g.addColorStop(0.5, 'rgba(242,246,253,0.55)'); g.addColorStop(1, 'rgba(226,234,246,0.70)');
    ctx.fillStyle = g; ctx.fill();
    // 内部折射：三条很淡的斜线
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
    for (const kk of [0.28, 0.48, 0.68]) {
      ctx.beginPath(); ctx.moveTo(lerp(APEX[0], BL[0], kk), lerp(APEX[1], BL[1], kk));
      ctx.lineTo(lerp(APEX[0], BR[0], 1 - kk * 0.5), lerp(APEX[1], BR[1], 1 - kk * 0.5)); ctx.stroke();
    }
    // 边缘：白描边 + 一点光谱毛边（点亮后更明显）
    ctx.beginPath(); ctx.moveTo(...APEX); ctx.lineTo(...BR); ctx.lineTo(...BL); ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,1)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(150,166,196,0.28)'; ctx.lineWidth = 1; ctx.stroke();
    const edge = [[APEX, BL], [APEX, BR], [BL, BR]];
    const cols = ['#FFB3A7', '#FFD98A', '#A8E6D5', '#A9C9F5'];
    edge.forEach(([p0, p1], i) => {
      ctx.strokeStyle = rgba(cols[i], 0.10 + 0.18 * lit); ctx.lineWidth = 7 - i;
      ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.stroke();
    });
    // 顶部高光
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(APEX[0] - 2, APEX[1] + 22); ctx.lineTo(APEX[0] + 2, APEX[1] + 4); ctx.stroke();
    // 入光点的柔光
    const eg = ctx.createRadialGradient(entry[0], entry[1], 0, entry[0], entry[1], pw * 0.34);
    eg.addColorStop(0, 'rgba(255,255,255,0.9)'); eg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(entry[0], entry[1], pw * 0.34, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ── 绘制：光谱 ──
  function drawSpectrum(t) {
    const open = sm((t - T_PASS) / 0.55);
    if (open <= 0.004) return;
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    CONFIG.rays.forEach((hue, i) => {
      const kid = kids[i], len = kid.len * open, a0 = kid.ang, spread = 0.055;
      const [dx, dy] = kid.dir;
      const ex = E[0] + dx * len, ey = E[1] + dy * len;
      // 楔形光束：靠原点窄、远端宽，颜色淡淡地铺开
      const nx = -dy, ny = dx;
      const g = ctx.createLinearGradient(E[0], E[1], ex, ey);
      g.addColorStop(0, rgba(colorOf(hue), 0.30 * open)); g.addColorStop(0.45, rgba(colorOf(hue), 0.16 * open)); g.addColorStop(1, rgba(colorOf(hue), 0));
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(E[0] + nx * 2, E[1] + ny * 2);
      ctx.lineTo(ex + nx * len * Math.tan(spread), ey + ny * len * Math.tan(spread));
      ctx.lineTo(ex - nx * len * Math.tan(spread), ey - ny * len * Math.tan(spread));
      ctx.lineTo(E[0] - nx * 2, E[1] - ny * 2);
      ctx.closePath(); ctx.fill();
    });
    ctx.restore();
    // 每道光中间一条细细的亮芯
    ctx.save(); ctx.lineCap = 'round';
    CONFIG.rays.forEach((hue, i) => {
      const kid = kids[i], len = kid.len * open;
      const g = ctx.createLinearGradient(E[0], E[1], E[0] + kid.dir[0] * len, E[1] + kid.dir[1] * len);
      g.addColorStop(0, rgba('#FFFFFF', 0.85 * open)); g.addColorStop(1, rgba('#FFFFFF', 0));
      ctx.strokeStyle = g; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(E[0], E[1]); ctx.lineTo(E[0] + kid.dir[0] * len, E[1] + kid.dir[1] * len); ctx.stroke();
    });
    ctx.restore();
  }
  function colorOf(hue) {
    return { red: '#FF6B6B', orange: '#FF922B', gold: '#FFC53D', green: '#20C997', cyan: '#22B8CF', blue: '#4DABF7', violet: '#9775FA' }[hue];
  }

  // ── 绘制：光尘 ──
  function drawSpecks(t) {
    const open = sm((t - T_PASS) / 0.7);
    if (open <= 0.01) return;
    ctx.save();
    for (const sp of specks) {
      const kid = kids[sp.ray], d = (sp.d + t * sp.sp) % 1;
      const dist = kid.len * open * d, a = Math.sin(Math.PI * d) * 0.7 * open;
      const x = E[0] + kid.dir[0] * dist - kid.dir[1] * sp.off, y = E[1] + kid.dir[1] * dist + kid.dir[0] * sp.off;
      ctx.globalAlpha = a; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, sp.size, sp.size);
    }
    ctx.restore();
  }

  function drawBurst(t) {
    const age = t - T_PASS; if (age < -0.02 || age > 0.45) return;
    const a = age < 0 ? sm((age + 0.02) / 0.02) : 1 - sm(age / 0.45);
    const g = ctx.createRadialGradient(E[0], E[1], 0, E[0], E[1], pw * 0.55);
    g.addColorStop(0, rgba('#FFFFFF', 1 * a)); g.addColorStop(0.3, rgba('#FFFFFF', 0.55 * a));
    g.addColorStop(0.55, rgba('#FFE3C2', 0.22 * a)); g.addColorStop(1, rgba('#FFE3C2', 0));
    ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(E[0], E[1], pw * 0.55, 0, TAU); ctx.fill();
    // 一圈散开的细光
    ctx.globalAlpha = 0.5 * a; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(E[0], E[1], pw * (0.1 + 0.5 * sm(age / 0.4)), pw * (0.06 + 0.32 * sm(age / 0.4)), 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function render(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = P.white; ctx.fillRect(0, 0, W, H);
    drawBeam(t);
    drawSpectrum(t);
    drawPrism(t);
    drawBurst(t);
    drawSpecks(t);
    // 主蝴蝶
    const a = mainA(t); if (a > 0.004) drawBF(main, mainS, cx, mainY(t), a, t * TAU * lerp(CONFIG.flapHz[0], CONFIG.flapHz[1], rush(t)), t);
    // 彩色蝶：从棱镜穿出点沿各自的光飞出去
    for (const kid of kids) {
      const born = T_PASS + kid.delay, age = t - born;
      if (age <= 0) continue;
      const d = Math.min(age, 3.2), ease = 1 - Math.pow(1 - clamp(d / 1.6), 3);
      const dist = kid.len * 0.92 * clamp(ease);
      const bob = Math.sin(d * 2.2 + kid.phase) * kid.sway;
      const x = E[0] + kid.dir[0] * dist - kid.dir[1] * bob * 0.5;
      const y = E[1] + kid.dir[1] * dist + kid.dir[0] * bob * 0.5;
      const alpha = sm(age / 0.30) * (1 - sm((t - (END - 1.1)) / 1.0));
      drawBF(kid.bf, mainS * kid.scale, x, y, alpha, t * TAU * 2.6 * kid.wob + kid.phase, t);
    }
    ctx.globalAlpha = 1;
  }
  return { render };
}
