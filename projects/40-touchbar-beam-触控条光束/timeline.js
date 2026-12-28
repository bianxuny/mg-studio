// ════════════════════════════════════════════════════════════════
//  触控条光束 · 24s 一轮，节奏 = 26 遥测鳐的时间轴（画面全部由 t 驱动，见 scene.js）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  亮起: 0,
  慢滑: 1.6,
  快拨: 10.0,
  收手: 12.2,
  回环: 14.0,
  结束: 24.0,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
