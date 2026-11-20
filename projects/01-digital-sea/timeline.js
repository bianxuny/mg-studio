// ════════════════════════════════════════════════════════════════
//  导演文件 · 约 15s · MG 节奏：动作重叠接力、方向统一（左→右 / 顺时针）、极轻推镜
//  降落 → 蓄势（绕圈加速）→ 打开（顺势甩出）→ 成轨 → 流动 → 落地（丝带滑落）→ 生长（花园波）→ 收尾
//  GSAP 负责「段落时刻 + 缓动」；逐颗数字/逐朵花的错落由 scene.js 按这些时刻计算
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  降落: 0,      // 胶囊带 ∞ 风格拖尾斜落（约 5° 偏差），落定轻微回弹；落地前数字已在绕圈
  蓄势: 1.4,    // 绕圈逐渐加速（2.6s/圈 → 约 1.1s/圈），数字变亮
  打开: 3.0,    // 转速最快时打开，数字顺着绕圈方向被甩出，直接接上 ∞ 流向
  成轨: 3.4,    // 领头数字画出 ∞；两半胶囊外漂并淡出（3.9–5.1）
  流动: 5.2,    // ∞ 上匀速流动（约 1.3 圈）
  落地: 8.6,    // 数字流从尾部依次滑出轨道、螺旋落地（约 2s）；轨道在身后擦除
  生长: 9.7,    // 每颗数字一落地就长出一朵郁金香 → 从左到右的花园生长波
  收尾: 13.2,   // 花轻摆后静止
  结束: 15.0,
};

export const FALL = { from: 125, tilt: 5, drift: 10 };

export function createState() {
  return { fallY: FALL.from, fallRot: FALL.tilt, open: 0, fade: 0, zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // 降落：快落 → 轻微下沉 → 回到落点
  T({ fallY: FALL.from }, { fallY: -1, duration: 1.25, ease: 'power2.out' }, '降落');
  T({ fallY: -1 }, { fallY: 0, duration: 0.4, ease: 'sine.inOut' }, '降落+=1.25');
  T({ fallRot: FALL.tilt }, { fallRot: 0, duration: 1.1, ease: 'power2.out' }, '降落+=0.35');
  // 打开：两半沿轴平移（expo 先快后慢），随后继续外漂并淡出
  T({ open: 0 }, { open: 1, duration: 0.9, ease: 'expo.out' }, '打开');
  T({ open: 1 }, { open: 1.6, duration: 1.2, ease: 'sine.out' }, '打开+=0.9');
  T({ fade: 0 }, { fade: 1, duration: 1.2, ease: 'sine.inOut' }, '打开+=0.9');
  // 整片极轻推镜（约 5%，几乎察觉不到）
  T({ zoom: 1 }, { zoom: 1.05, duration: ACTS.结束, ease: 'sine.inOut' }, 0);

  return finish();
}
