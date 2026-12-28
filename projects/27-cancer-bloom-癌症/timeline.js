// 导演：幕名 → 秒。最后一个是片长。
// 一条主线：停下（正常）→ 无视停下（癌细胞）→ 长进脑里（肿瘤）。
import { createTimeline } from '../../core/timeline.js';
export const ACTS = {
  静: 0.00,
  落种: 0.30,      // 一颗细胞落下 → 长成一朵花
  分裂: 2.20,      // 1 → 2 → 4 → 8，然后停住
  越界: 4.60,      // 一朵转红，停止信号被无视，它又裂一朵
  转场: 6.40,      // 细胞升空 → 脑在它们的位置上成形
  生长: 8.20,      // 肿瘤在脑组织里长大
  侵润: 11.00,     // 触须沿回沟向外伸，边界永远是糊的
  收: 13.20,       // 脑淡出，只剩那团还在分裂
  结束: 14.00,
};

export function createState() {
  return {};
}

export function buildTimeline(S) {
  const { finish } = createTimeline(S, ACTS);
  return finish();
}
