// ════════════════════════════════════════════════════════════════
//  郁金香花园 · 5s · 风过花海（最克制）· 固定机位（无推镜）
//  0–1.5 静（微风）→ 1.5–3.5 一阵风左→右扫过，花依次弯腰再弹回 → 3.5–5 余波轻摆、停住
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  风过: 1.5,
  余波: 3.5,
  结束: 5.0,
};

export const WIND = {
  lean: 11,      // 风到时最大弯腰角度（度）
  spring: 5.2,   // 回弹频率
  damp: 1.9,     // 衰减（越大停得越快）
};

export function createState() {
  return { wind: 0 };   // 风前沿：0 = 画面最左，1 = 最右
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ wind: 0 }, { wind: 1, duration: ACTS.余波 - ACTS.风过, ease: 'sine.inOut' }, '风过');
  return finish();
}
