// 导演文件：幕 / 时长 / 状态（动画待方案确认后再接）
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  显形: 0.7,
  悬浮: 2.6,
  吸附: 4.6,
  置换: 8.4,
  呼吸: 10.4,
  结束: 12.5,
};

export function createState() {
  return { enter: 1, spin: 0, glyph: 0, solid: 1, grow: 1, zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'sine.inOut' }, 0);
  return finish();
}
