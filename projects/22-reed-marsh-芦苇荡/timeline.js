// ════════════════════════════════════════════════════════════════
//  芦苇荡 · 8s · 固定机位（无推镜）—— 节奏完全对齐 02「郁金香花园」
//  上半（0–2.3s）风过苇塘：短暂静 → 一阵急风左→右扫过，苇丛大幅弯腰、快速回弹 → 余波
//  下半（2.3–8s）：余波还没停，第一下扰动就落下（动作接力）；四下按节拍掠过苇丛
//  每一下 = 预兆（周围苇丛先微微让开）→ 落脚处的苇丛由中心向外依次倒伏沉下 → 周围的被推开、一圈圈回弹
//  ⚠️ 与 02 的差别：地面不出现脚印
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  风过: 0.35,    // 风前沿 0.35–1.55s 从左扫到右（1.2s，一阵急风）
  余波: 1.55,
  第一步: 2.3,   // 与余波重叠，不留空等
  第二步: 3.25,
  第三步: 4.2,
  第四步: 5.15,
  余韵: 6.1,
  结束: 8.0,
};

export const WIND = {
  lean: 17,      // 风到时最大弯腰角度（度）
  spring: 7,     // 回弹频率
  damp: 2.6,     // 衰减
};

export const STEP = {
  fold: 0.5,         // 每丛芦苇倒伏沉下的时长
  foldSpread: 0.22,  // 中心到边缘的先后差
  foldLean: 38,      // 倒伏时向外倒的角度
  recover: 0.95,     // 扰动过去后，倒下的芦苇再长回来（没有脚印，所以不留空道）
  recoverGap: 0.95,  // 倒伏结束到开始恢复之间的停顿
  push: 15,          // 最大推开角度
  pushRadius: 13,    // 影响范围（世界单位）
  pushWave: 0.035,   // 波纹外扩速度（每单位距离延迟秒数）
  pushDamp: 2.6, pushFreq: 7.5,
  anticip: 0.18,     // 落脚前周围先微微让开的提前量
};

export function createState() {
  return { wind: 0 };   // 风前沿：0 = 画面最左，1 = 最右
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ wind: 0 }, { wind: 1, duration: ACTS.余波 - ACTS.风过, ease: 'power2.in' }, '风过');
  return finish();
}
