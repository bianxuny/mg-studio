// ════════════════════════════════════════════════════════════════
//  导演文件：无限循环动画，一轮 16 秒
//  所有随时间变化的量都在 scene.js 里按整轮周期设计（整数次拍动 / 整数格滚动 / 100m 一轮）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  循环: 0,
  结束: 16.0,
};

export function createState() {
  return { enter: 1, dotSize: 1, pulse: 0 };
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  // 循环版没有入场/收场：画面状态全部由 render(t) 的周期函数给出
  return finish();
}
