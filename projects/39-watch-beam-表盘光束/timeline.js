// ════════════════════════════════════════════════════════════════
//  表盘光束 · 节奏 = 直接沿用 26 遥测鳐的 24s 一轮（表盘里循环播 26）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  显影: 0,
  巡游: 1.6,
  下潜: 9.0,
  锁定: 13.4,
  刺击: 16.6,
  收束: 18.6,
  结束: 24.0,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  // 片长占位到 24s；画面由 scene.js 读 t 驱动
  return finish();
}
