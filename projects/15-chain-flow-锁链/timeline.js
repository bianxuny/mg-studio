// ════════════════════════════════════════════════════════════════
//  锁链 · 10.0s · card 1080×1244 · 白底 · 无文字
//  与 14 同一套节奏：蝴蝶加速起飞 → 分叉 → 冲出画面 → 锁链网成形并缓慢旋转。
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  起飞: 0.3,
  分叉: 2.1,
  冲出: 2.8,
  交织: 3.4,
  流动: 4.2,
  结束: 10.0,
};

export function createState() {
  return { zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'none' }, '静');
  return finish();
}
