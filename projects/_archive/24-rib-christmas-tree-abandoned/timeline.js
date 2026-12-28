// ════════════════════════════════════════════════════════════════
//  肋骨圣诞树 · 9.6s · 固定机位
//  12 层肋骨堆成锥形树，脊柱当树干；藤蔓缠上去当花环，挂球，树顶点星
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  出骨: 0.20,   // 树干 + 12 层枝条从下往上一层一层长出来；1.5s 扫完
  藤: 1.75,     // 藤蔓从底部螺旋缠上去
  球: 4.20,     // 装饰球自下而上依次亮起
  星: 5.50,     // 树顶点亮
  结束: 9.6,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
