// 节奏：ACTS = 幕名 → 起始秒，「结束」= 片长（单位：秒）
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  出现: 0,
  巡游: 1.5,
  结束: 6.0,
};

export function createState() {
  return { enter: 0, zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // 入场：点阵从外向内聚拢（drawRay 自己读 S.enter）
  T({ enter: 0 }, { enter: 1, duration: 1.2, ease: 'expo.out' }, '出现');
  // 全程极轻推镜（几乎察觉不到）
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'sine.inOut' }, 0);

  return finish();
}
