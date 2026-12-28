// ════════════════════════════════════════════════════════════════
//  深潜小卡 · 深海主题 UI 组件（遥测卡 + 点阵鳐鱼），16 s 无缝循环
//
//  画面只有两样东西：
//    · 遥测卡（UI）：顶栏 SONAR LINK、日志逐行打勾、DEPTH 进度条、
//      右侧实时视窗、LIVE 读数行
//    · 鱼：视窗里的一条点阵鳐鱼（feed.js 绘制，与 28 同一条深度曲线）
//  没有灯塔、光束、海雪、颗粒、暗角、文案 —— 底色就是一块平静的深海蓝。
// ════════════════════════════════════════════════════════════════
import { ACTS } from './timeline.js';
import { clamp, lerp, TAU } from '../../core/math.js';
import { createScene as createFeed } from './feed.js';

const MONO = (px, w = 500) => `${w} ${px}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// 日志勾选点：深度阈值 + 对应时刻（由 28 的深度曲线解出）+ HUD 读数
const CHECKS = [
  { m: 50,   t: 2.497,  press: 6,   desc: '59.2' },
  { m: 350,  t: 5.758,  press: 36,  desc: '96.3' },
  { m: 650,  t: 8.874,  press: 66,  desc: '96.3' },
  { m: 950,  t: 11.989, press: 96,  desc: '96.3' },
  { m: 1100, t: 13.583, press: 111, desc: '83.5' },
];

// 版面：卡片在 1080×1350 画面里垂直居中
const CARD = { x: 64, y: 397, w: 952, h: 556, r: 24 };
const VP = { x: CARD.x + 594, y: CARD.y + 84, w: 330, h: 380 };   // 鱼的实时视窗
const COL_A = [116, 172, 255];   // 冰蓝（卡片强调色）

const TAU2 = Math.PI * 2;

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export async function createScene(canvas, S) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const T = ACTS.结束;
  const wrap = t => ((t % T) + T) % T;

  // ── 视窗里的鱼：2× 离屏画布，画进卡片时再缩到 330×380
  const DW = 660, DH = 760;
  const feedCv = document.createElement('canvas');
  feedCv.width = DW; feedCv.height = DH;
  const feed = await createFeed(feedCv, { enter: 1, dotSize: 1, pulse: 0 });

  // ── 卡片
  function drawCard(t) {
    const { x, y, w, h, r } = CARD;
    const tt = wrap(t);
    const d = feed.depthAt(tt);

    // 投影
    ctx.save();
    ctx.filter = 'blur(38px)';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x + 6, y + 18, w, h, r);
    ctx.fill();
    ctx.restore();

    // 玻璃底
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
    const cg = ctx.createLinearGradient(0, y, 0, y + h);
    cg.addColorStop(0, 'rgba(14,26,44,0.86)');
    cg.addColorStop(0.55, 'rgba(8,16,29,0.84)');
    cg.addColorStop(1, 'rgba(6,13,24,0.88)');
    ctx.fillStyle = cg;
    ctx.fillRect(x, y, w, h);

    // 顶栏
    ctx.fillStyle = 'rgba(120,169,255,0.075)';
    ctx.fillRect(x, y, w, 56);
    ctx.fillStyle = 'rgba(120,169,255,0.18)';
    ctx.fillRect(x, y + 56, w, 1);

    // ── 右侧：实时视窗（只有鱼）
    feed.render(tt);
    ctx.save();
    roundRect(ctx, VP.x, VP.y, VP.w, VP.h, 14);
    ctx.clip();
    ctx.drawImage(feedCv, 0, 0, DW, DH, VP.x, VP.y, VP.w, VP.h);
    // 视窗内沿轻微暗角，让鱼收在视窗里
    const vg = ctx.createRadialGradient(VP.x + VP.w / 2, VP.y + VP.h / 2, VP.w * 0.35, VP.x + VP.w / 2, VP.y + VP.h / 2, VP.h * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(VP.x, VP.y, VP.w, VP.h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(130,170,230,0.28)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, VP.x + 0.6, VP.y + 0.6, VP.w - 1.2, VP.h - 1.2, 14);
    ctx.stroke();

    // ── 左侧文字
    ctx.textBaseline = 'alphabetic';
    const lx = x + 32;

    // 顶栏文字
    ctx.textAlign = 'left';
    ctx.font = MONO(20, 600);
    ctx.fillStyle = 'rgba(150,203,255,0.92)';
    ctx.fillText('✓', lx, y + 36);
    ctx.fillStyle = 'rgba(226,236,248,0.94)';
    ctx.fillText('SONAR LINK', lx + 26, y + 36);
    ctx.font = MONO(19, 500);
    ctx.fillStyle = 'rgba(166,200,255,0.62)';
    ctx.fillText('·  LOOP 16.0 s', lx + 152, y + 36);
    ctx.textAlign = 'right';
    ctx.font = MONO(15, 500);
    ctx.fillStyle = 'rgba(166,200,255,0.45)';
    ctx.fillText('DIVE FEED', x + w - 28, y + 35);
    ctx.textAlign = 'left';

    // 文件路径行
    ctx.font = MONO(18, 400);
    ctx.fillStyle = 'rgba(166,200,255,0.55)';
    ctx.fillText('▸  dive/loop-16s.log', lx, y + 98);

    // 日志行
    const rowsY0 = y + 164, rowH = 56;
    for (let i = 0; i < CHECKS.length; i++) {
      const c = CHECKS[i];
      const ry = rowsY0 + i * rowH;
      const done = tt >= c.t;
      const fl = done ? Math.exp(-(tt - c.t) * 2.6) : 0;        // 勾上瞬间的一次闪亮
      const dim = done ? 1 : 0.24;
      ctx.font = MONO(19, done ? 600 : 500);

      // 勾
      ctx.fillStyle = done ? rgba([120, 169, 255], 0.95) : 'rgba(166,200,255,0.28)';
      ctx.fillText(done ? '✓' : '·', lx, ry);

      // 深度
      ctx.fillStyle = `rgba(${Math.round(lerp(166, 255, done ? 0.85 : 0) + fl * 10)},${Math.round(lerp(200, 250, done ? 0.85 : 0))},255,${dim})`;
      ctx.fillText(`${String(c.m).padStart(4, '0')} m`, lx + 28, ry);

      // 气压 / 下潜速度
      ctx.font = MONO(19, 500);
      ctx.fillStyle = done ? `rgba(214,228,246,${0.86 + fl * 0.14})` : 'rgba(166,200,255,0.24)';
      ctx.fillText(done ? `PRESSURE ${String(c.press).padStart(3, ' ')} atm` : 'PRESSURE   — atm', lx + 152, ry);
      ctx.fillStyle = done ? `rgba(166,200,255,${0.72 + fl * 0.28})` : 'rgba(166,200,255,0.22)';
      ctx.fillText(done ? `DESCENT ${c.desc} m/s` : 'DESCENT   — m/s', lx + 352, ry);
    }

    // 深度进度条
    {
      const by = y + 460, bx = lx + 82, bw = 452;
      ctx.font = MONO(15, 600);
      ctx.fillStyle = 'rgba(166,200,255,0.55)';
      ctx.fillText('DEPTH', lx, by + 5);
      ctx.fillStyle = 'rgba(120,169,255,0.16)';
      ctx.fillRect(bx, by, bw, 4);
      const k = clamp(d / 1200);
      ctx.fillStyle = 'rgba(120,169,255,0.92)';
      ctx.fillRect(bx, by, bw * k, 4);
      // 刻度点
      for (const c of CHECKS) {
        const tx = bx + (c.m / 1200) * bw;
        ctx.fillStyle = tt >= c.t ? 'rgba(226,236,248,0.85)' : 'rgba(166,200,255,0.35)';
        ctx.fillRect(tx - 1, by - 4, 2, 12);
      }
      // 指针
      const pxr = bx + bw * k;
      ctx.fillStyle = '#EAF2FC';
      ctx.beginPath();
      ctx.moveTo(pxr, by - 12); ctx.lineTo(pxr + 5, by - 20); ctx.lineTo(pxr - 5, by - 20);
      ctx.closePath(); ctx.fill();
      ctx.font = MONO(14, 500);
      ctx.fillStyle = 'rgba(166,200,255,0.5)';
      ctx.textAlign = 'right';
      ctx.fillText('1200 m', bx + bw, by + 26);
      ctx.textAlign = 'left';
      ctx.fillText('0000', bx, by + 26);
    }

    // 视窗下的 LIVE 行
    {
      const ly = VP.y + VP.h + 30;
      const blink = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((tt / T) * TAU2 * 8));
      ctx.fillStyle = rgba([120, 169, 255], blink);
      ctx.beginPath(); ctx.arc(VP.x + 6, ly - 6, 4, 0, TAU2); ctx.fill();
      ctx.font = MONO(16, 600);
      ctx.fillStyle = 'rgba(226,236,248,0.82)';
      ctx.fillText('LIVE', VP.x + 18, ly);
      ctx.font = MONO(16, 500);
      ctx.fillStyle = 'rgba(166,200,255,0.62)';
      ctx.fillText(`DEPTH ${String(Math.floor(d) % 1200).padStart(4, '0')} m`, VP.x + 70, ly);
      ctx.fillStyle = 'rgba(166,200,255,0.42)';
      ctx.textAlign = 'right';
      ctx.fillText(`${feed.speedAt(tt).toFixed(1)} m/s`, VP.x + VP.w, ly);
      ctx.textAlign = 'left';
    }

    // 卡底细字
    ctx.font = MONO(13, 500);
    ctx.fillStyle = 'rgba(166,200,255,0.38)';
    ctx.fillText('16.0 s LOOP  ·  0000 → 1200 m', lx, y + h - 22);

    ctx.restore();

    // 卡片描边 + 顶边高光
    ctx.save();
    const bg = ctx.createLinearGradient(0, y, 0, y + h);
    bg.addColorStop(0, 'rgba(160,196,244,0.42)');
    bg.addColorStop(0.25, 'rgba(120,169,255,0.20)');
    bg.addColorStop(1, 'rgba(90,130,190,0.12)');
    ctx.strokeStyle = bg;
    ctx.lineWidth = 1.4;
    roundRect(ctx, x + 0.7, y + 0.7, w - 1.4, h - 1.4, r);
    ctx.stroke();
    ctx.restore();
  }

  function render(t) {
    const tt = wrap(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // 1. 深海底色（只有一层平静的纵向渐变）
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#050B15');
    bg.addColorStop(0.55, '#07101D');
    bg.addColorStop(1, '#0A1626');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. 遥测卡（含视窗里的鱼）
    drawCard(tt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  return { render };
}
