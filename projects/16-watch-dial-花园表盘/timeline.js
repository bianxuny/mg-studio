// ════════════════════════════════════════════════════════════════
//  节奏草案（静态确认阶段：先不动画，只占位定片长）
//  0.0 静 → 0.4 点亮 → 1.0 花环生长 → 2.2 指针 → 3.2 圆环 → 5.0 呼吸 → 6.6 走时 → 8.8 定
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  点亮: 0.4,
  花环: 1.0,
  指针: 2.2,
  圆环: 3.2,
  呼吸: 5.0,
  走时: 6.6,
  定: 8.8,
  结束: 10.5,
};

export function createState() {
  return { zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'sine.inOut' }, 0);   // 几乎察觉不到的推镜
  return finish();
}
