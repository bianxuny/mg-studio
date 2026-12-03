// ════════════════════════════════════════════════════════════════
//  冻干瓶 · 视觉：白色背景 + 等距网格 + 一只站在平面上的冻干瓶（玻璃瓶 + 白色粉饼 + 铝盖 + 蓝盖）
//  v1 只做静态设计稿；节奏等定稿后再排。
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  结束: 6.0,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
