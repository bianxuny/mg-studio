// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  出现: 0,
  展开: 1.5,
  流动: 3.0,
  收束: 6.0,
  结束: 8.0,
};

export function createState() {
  return { enter: 0, spread: 0, settle: 0, zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // 动作重叠接力：下一个动作在上一个完成约 60–70% 时开始
  T({ enter: 0 }, { enter: 1, duration: 1.2, ease: 'back.out(1.4)' }, '出现');
  T({ spread: 0 }, { spread: 1, duration: 1.4, ease: 'power3.inOut' }, '展开-=0.4');
  T({ settle: 0 }, { settle: 1, duration: 1.6, ease: 'expo.out' }, '收束');
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'sine.inOut' }, 0);   // 几乎察觉不到的推镜

  return finish();
}
