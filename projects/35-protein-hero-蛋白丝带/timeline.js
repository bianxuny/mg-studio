// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

// 蛋白质动画：0–1.33 s 残基逐段描出（原页面 intro），之后持续旋转到片尾
export const ACTS = {
  出现: 0,
  旋转: 1.33,
  结束: 10,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
