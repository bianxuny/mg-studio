// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  显影: 0,
  巡游: 1.8,
  尾击: 6.6,
  收束: 8.8,
  结束: 11.0,
};

export function createState() {
  return {
    enter: 0,     // 点阵显影 0 → 1
    swim: 0,      // 前进航程 0 → 1
    beat: 0,      // 游泳足摆动幅度 0 → 1
    flick: 0,     // 尾击：腹部屈曲 + 尾扇合拢 0 → 1 → 0
    surge: 0,     // 尾击后的弹射位移 0 → 1
    fade: 1,      // 片尾淡出
    zoom: 1,
  };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // ① 显影（0 → 2.0）：点从额剑往尾扇依次落位
  T({ enter: 0 }, { enter: 1, duration: 2.0, ease: 'power2.out' }, '显影');

  // ② 巡游（1.8 → 10.4）：游泳足起动，整只缓慢右移
  T({ beat: 0 }, { beat: 1, duration: 1.1, ease: 'power2.out' }, '巡游-=0.2');
  T({ swim: 0 }, { swim: 1, duration: 8.6, ease: 'sine.inOut' }, '巡游');

  // ③ 尾击（6.6）：腹部猛地一屈再弹回，同时往前一窜
  T({ flick: 0 }, { flick: 1, duration: 0.14, ease: 'power3.out' }, '尾击');
  T({ flick: 1 }, { flick: 0, duration: 0.72, ease: 'power2.out' }, '尾击+=0.20');
  T({ surge: 0 }, { surge: 1, duration: 2.4, ease: 'expo.out' }, '尾击+=0.12');

  // ④ 收束（8.8 → 11.0）：余势转成滑行，片尾淡出到白底
  T({ fade: 1 }, { fade: 0, duration: 1.6, ease: 'power1.in' }, '结束-=1.6');
  T({ zoom: 1 }, { zoom: 1.045, duration: ACTS.结束, ease: 'sine.inOut' }, 0);

  return finish();
}
