// ════════════════════════════════════════════════════════════════
//  导演文件：无限循环，一轮 16 秒（与 28 深海巡游同拍）
//  画面状态全部由 scene.js 的周期函数给出，没有入场/收场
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
  return finish();
}
