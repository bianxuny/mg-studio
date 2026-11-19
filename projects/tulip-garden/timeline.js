// ════════════════════════════════════════════════════════════════
//  郁金香花园 · 5s · 静态构图确认版（动作待方案确认后再加）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  花园: 0,
  结束: 5.0,
};

export function createState() {
  return { zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'sine.inOut' }, 0);   // 极轻推镜
  return finish();
}
