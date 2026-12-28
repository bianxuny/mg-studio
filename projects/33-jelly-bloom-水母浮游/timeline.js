// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
//
//  游动节奏由 scene.js 的「划水 + 滑行」模型驱动（不定周期脉冲），
//  这里只管：显影、整体平移、片尾淡出、推镜。
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  显影: 0,
  浮游: 1.8,
  结束: 10.4,
};

export function createState() {
  return {
    enter: 0,   // 点阵显影 0 → 1
    glide: 0,   // 整体轻微前移（叠在每只水母自己的划水航程上）
    fade: 1,    // 片尾淡出
    zoom: 1,
  };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  T({ enter: 0 }, { enter: 1, duration: 1.8, ease: 'power2.out' }, '显影');
  T({ fade: 1 }, { fade: 0, duration: 1.6, ease: 'power1.in' }, '结束-=1.6');
  T({ zoom: 1 }, { zoom: 1.045, duration: ACTS.结束, ease: 'sine.inOut' }, 0);

  return finish();
}
