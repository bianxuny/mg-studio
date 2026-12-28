// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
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
  return {
    enter: 0,      // 点阵显影 0 → 1
    glide: 0,      // 航线：左 → 右
    amp: 0,        // 拍动幅度（0 = 滑翔不拍）
    curl: 0,       // 近目标一侧的鳍卷起
    track: 0,      // HUD 追踪框 / 引线 / 读数
    dash: 0,       // 刺击：向前窜出
    pulse: 0,      // 刺击：沿身轴扫过的脉冲
    settle: 0,     // 收束
    zoom: 1,
    dotSize: 1,
    alpha: 1,
    fade: 1,       // 片尾整体淡出
  };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // ① 显影（0 → 2.2）：点从鼻尖往后落位，地面环同时扫进来
  T({ enter: 0 }, { enter: 1, duration: 2.2, ease: 'power2.out' }, '显影');

  // ② 巡游（1.6 → 8.4）：三条鱼从画面外进场，在高处平游；拍动幅度慢慢起来
  T({ amp: 0 }, { amp: 1, duration: 2.4, ease: 'power2.inOut' }, '巡游-=0.4');

  // ③ 下潜（8.4 → 13.4）：三条鱼按错开的节奏沿 +Z 下潜（航迹在 scene.js 的 KF 里）

  // ④ 锁定（13.4）：追踪框逐个扣上，读数出现，近侧鳍卷起
  T({ track: 0 }, { track: 1, duration: 1.1, ease: 'power2.out' }, '锁定-=0.3');
  T({ curl: 0 }, { curl: 1, duration: 1.5, ease: 'expo.out' }, '锁定+=0.9');

  // ⑤ 刺击（17.4）：慢慢攒起来的推力，不是一下跳出去
  T({ curl: 1 }, { curl: 0.3, duration: 0.7, ease: 'power2.inOut' }, '刺击-=0.3');
  T({ amp: 1 }, { amp: 0.64, duration: 0.4, ease: 'power2.in' }, '刺击-=0.45');
  T({ amp: 0.64 }, { amp: 1.1, duration: 0.7, ease: 'power2.out' }, '刺击-=0.05');
  T({ dash: 0 }, { dash: 1, duration: 3.0, ease: 'sine.inOut' }, '刺击-=0.4');
  T({ pulse: 0 }, { pulse: 1, duration: 1.3, ease: 'sine.inOut' }, '刺击-=0.2');

  // ⑥ 收束（19.6 → 24）：幅度回落、追踪淡出、整体在最后 2 秒化进白底
  T({ amp: 1.1 }, { amp: 0.72, duration: 3.2, ease: 'power2.inOut' }, '收束');
  T({ curl: 0.3 }, { curl: 0, duration: 1.8, ease: 'power1.out' }, '收束');
  T({ dash: 1 }, { dash: 0.5, duration: 3.2, ease: 'sine.inOut' }, '收束');
  T({ track: 1 }, { track: 0.18, duration: 2.6, ease: 'power2.inOut' }, '收束-=0.2');
  T({ fade: 1 }, { fade: 0, duration: 2.2, ease: 'power1.in' }, '结束-=2.2');

  T({ zoom: 1 }, { zoom: 1.045, duration: ACTS.结束, ease: 'sine.inOut' }, 0);

  return finish();
}
