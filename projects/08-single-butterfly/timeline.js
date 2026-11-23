// ════════════════════════════════════════════════════════════════
//  蝴蝶飞升 · 8s · 固定机位 · 蝴蝶（花瓣，翼展 = 药丸长 × 2/5，与 06/07 同尺寸）停在画面正中，
//  笔直向上飞：蝴蝶相对画面静止，是地面网格、飘落花瓣向下流动，才让人感觉在上升
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  起飞: 0,      // 蝴蝶淡入，翅膀开始扇动，网格从静止慢慢加速向下流
  巡航: 2.0,    // 匀速笔直上升，翅膀稳定扇动，翅边不断飘落花瓣
  收束: 6.4,    // 缓缓减速，网格几乎停下，翅膀放慢，蝴蝶悬停
  结束: 8.0,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
