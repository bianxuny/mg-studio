// ════════════════════════════════════════════════════════════════
//  导演文件：三张浅色 UI 小卡 · 16 s（首尾白场，可循环）
//  画面状态全部由 scene.js 的 render(t) 给出；ACTS 只做「幕」跳转标记
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  开场: 0,
  静置: 2.6,
  点击: 7.1,
  重排: 8.4,
  再点: 11.55,
  收尾: 14.4,
  结束: 16.0,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
