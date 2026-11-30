// ════════════════════════════════════════════════════════════════
//  织流 · 10.0s · card 1080×1244 · 白底 · 无文字
//  紫色花瓣蝴蝶（与 07–13 同一只）从画面底部加速向上飞，身后拉出一根紫线（主干）；
//  飞过分叉点后线散成一束、追着它向上长，蝴蝶冲出画面顶；
//  束线交织成缓慢旋转的菱形网管（只有线，没有小球）。
//  蝴蝶的纵向飞行在 scene.js 的 CONFIG.fly。
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,        // 蝴蝶在画面底部
  起飞: 0.3,    // 起飞，一路加速，拉出主干
  分叉: 2.1,    // 飞过分叉点，束线散开追着它长
  冲出: 2.8,    // 不减速地冲出画面顶（3.2s 完全出画）
  交织: 3.4,    // 束线追到顶，菱形网成形
  流动: 4.2,    // 网缓慢旋转
  结束: 10.0,
};

export function createState() {
  return { zoom: 1 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ zoom: 1 }, { zoom: 1.04, duration: ACTS.结束, ease: 'none' }, '静');   // 全程极轻推镜 4%
  return finish();
}
