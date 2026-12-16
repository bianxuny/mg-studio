// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  显影: 0,
  巡游: 1.2,
  锁定: 4.8,
  刺击: 7.4,
  收束: 9.8,
  结束: 12.0,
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
  };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // ① 显影：点由鼻尖往后落位，HUD 环同时扫进来
  T({ enter: 0 }, { enter: 1, duration: 1.8, ease: 'power2.out' }, '显影');

  // ② 巡游：拍动幅度起来后保持匀速；整片左 → 右
  T({ amp: 0 }, { amp: 1, duration: 1.5, ease: 'power2.inOut' }, '巡游-=0.35');
  T({ glide: 0 }, { glide: 1, duration: 10.2, ease: 'none' }, '巡游-=0.6');

  // ③ 锁定：HUD 追踪框逐个扣上，引线汇向 TARGET，扫描线过一遍
  T({ track: 0 }, { track: 1, duration: 0.85, ease: 'power2.out' }, '锁定-=0.2');

  // ④ 蜷鳍：近目标的一侧卷起来（参考里的 proximity 行为）
  T({ curl: 0 }, { curl: 1, duration: 0.9, ease: 'expo.out' }, '锁定+=0.5');

  // ⑤ 刺击：两下快拍（频率在 scene 里抬高）→ 前窜 → 回位
  T({ curl: 1 }, { curl: 0.25, duration: 0.5, ease: 'power2.inOut' }, '刺击-=0.2');
  T({ amp: 1 }, { amp: 0.62, duration: 0.28, ease: 'power2.in' }, '刺击-=0.3');
  T({ amp: 0.62 }, { amp: 1.12, duration: 0.5, ease: 'power2.out' }, '刺击-=0.02');
  // 前窜：没有「一下跳出去」，是慢慢攒上来的推力（2.4s 起落，只有一档缓动）
  T({ dash: 0 }, { dash: 1, duration: 2.4, ease: 'sine.inOut' }, '刺击-=0.2');
  T({ pulse: 0 }, { pulse: 1, duration: 0.9, ease: 'sine.inOut' }, '刺击-=0.1');

  // ⑥ 收束：幅度降下来，追踪框淡出，只剩地面环
  T({ amp: 1.12 }, { amp: 0.74, duration: 2.0, ease: 'power2.inOut' }, '收束');
  T({ curl: 0.25 }, { curl: 0, duration: 1.2, ease: 'power1.out' }, '收束');
  T({ dash: 1 }, { dash: 0.55, duration: 2.2, ease: 'sine.inOut' }, '收束');
  T({ track: 1 }, { track: 0.30, duration: 1.6, ease: 'power2.inOut' }, '收束-=0.3');
  T({ zoom: 1 }, { zoom: 1.045, duration: ACTS.结束, ease: 'sine.inOut' }, 0);

  return finish();
}
