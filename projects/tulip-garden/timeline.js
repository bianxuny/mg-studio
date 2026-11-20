// ════════════════════════════════════════════════════════════════
//  郁金香花园 · 5s · 一步一脚印 · 固定机位（无推镜）
//  满园 → 四步依次踩进花海（每步：脚下的花沉进土里消失、脚印压出来、周围的花被轻轻推开）→ 余韵
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  满园: 0,      // 花开满整块地（包括之后脚印的位置），只有微风
  第一步: 1.0,  // 最靠近镜头的脚印先落下，往远处走
  第二步: 1.8,
  第三步: 2.6,
  第四步: 3.4,
  余韵: 4.2,    // 周围的花回弹停住
  结束: 5.0,
};

// 每一步的细节（秒 / 度）
export const STEP = {
  sink: 0.32,    // 脚下的花沉入地面消失的时长
  press: 0.35,   // 脚印压出来（从略大、浅 → 原尺寸、实）的时长
  pressDelay: 0.08,
  push: 7,       // 周围的花被推开的最大倾斜角
  pushRadius: 9, // 受影响的范围（世界单位）
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
