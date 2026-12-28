// 23 · 面具 —— 先只占位，分镜定下来再往里填。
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
