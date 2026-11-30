// ════════════════════════════════════════════════════════════════
//  花瓣成分子 · 8.6s · 固定机位（无推镜）
//  起风 → 外层花瓣在弯腰最低点被掀起（茎顶留花苞）→ 漫天顺时针回旋 → 顺时针依次凝聚成分子
//  → 聚焦：花园淡下去、分子背后泛起光晕、轻呼吸并收紧、一道光沿分子顺时针走一圈
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  满园: 0,
  起风: 0.3,    // 风前沿 0.3–1.5s 左→右（同 02，越吹越急）
  吹散: 0.9,    // 花弯到最低时外层花瓣离开，茎顶留花苞
  漫天: 2.0,    // 花瓣顺时针回旋、翻滚
  凝聚: 4.2,    // 从左侧开始顺时针依次收拢到键上（约 1.6s 扫一圈）
  成形: 6.0,    // 花园淡下去，光晕起，分子轻呼吸、收紧
  聚焦: 6.4,    // 一道光沿分子顺时针走一圈
  结束: 8.6,
};

export const WIND = { lean: 17, spring: 7, damp: 2.6 };

export function createState() {
  return { wind: 0, dim: 0, glow: 0, tight: 0, breath: 0, shimmer: 0 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ wind: 0 }, { wind: 1, duration: 1.2, ease: 'power2.in' }, '起风');
  T({ dim: 0 }, { dim: 1, duration: 1.2, ease: 'power2.inOut' }, '成形-=0.4');
  T({ glow: 0 }, { glow: 1, duration: 1.4, ease: 'sine.out' }, '成形-=0.2');
  T({ tight: 0 }, { tight: 1, duration: 0.9, ease: 'expo.out' }, '成形+=0.1');
  T({ breath: 0 }, { breath: 1, duration: 0.35, ease: 'sine.out' }, '成形+=0.1');
  T({ breath: 1 }, { breath: 0, duration: 0.9, ease: 'sine.inOut' }, '成形+=0.45');
  T({ shimmer: 0 }, { shimmer: 1, duration: 1.6, ease: 'none' }, '聚焦');
  return finish();
}
