// ════════════════════════════════════════════════════════════════
//  导演文件：无限循环动画，一轮 16 秒（入场 → 共舞 → 谢幕）
//  所有随时间变化的量都在 scene.js 里按整轮周期设计（整数次打腿 / 摆尾 / 气泡串）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  入场: 0,
  共舞: 2.4,
  谢幕: 13.2,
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
