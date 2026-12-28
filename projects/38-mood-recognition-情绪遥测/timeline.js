// ════════════════════════════════════════════════════════════════
//  导演文件：复刻 libraries.dev/mood-recognition 的 showcase · 15.8 s 循环（K = 15800 ms）
//  画面状态全部由 scene.js 的 render(t) 给出；ACTS 只做「幕」跳转标记
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静置: 0,
  画圈: 1.6,
  困惑: 2.8,
  按压: 6.0,
  烦躁: 6.35,
  平复: 10.1,
  再按: 12.5,
  重置: 15.0,
  结束: 15.8,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
