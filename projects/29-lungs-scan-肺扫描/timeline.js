// ════════════════════════════════════════════════════════════════
//  导演文件：节奏 / 时长 / 缓动 / 段落顺序 只改这里
//  ACTS：幕名 → 起始秒；「结束」= 片长
//  createState：画面所需的全部可动画状态（GSAP 唯一驱动对象）
// ════════════════════════════════════════════════════════════════
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  显影: 0.5,
  呼吸: 2.2,
  扫描: 4.4,
  示踪: 8.2,
  收敛: 10.0,
  结束: 12.0,
};

export function createState() {
  return {
    enter: 0,      // 点阵显影 0 → 1
    scan: 0,       // 扫描线自上而下 0 → 1
    tracer: 0,     // 示踪剂沿气道 0 → 1
    settle: 0,     // 收敛：示踪尾迹淡出、体积曲线滚平 0 → 1
    zoom: 1,
  };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);

  // ① 静（0 → 0.5）：网格、雷达环、四角取景框、刻度在 scene.js 里按 t 直接画

  // ② 显影（0.5 → 2.2）：点阵从轮廓外滑进来落位，按「肺尖 → 肺底」自上而下
  T({ enter: 0 }, { enter: 1, duration: 1.7, ease: 'power2.out' }, '显影');

  // ③ 呼吸（2.2 → 4.4）：呼吸相位由 scene.js 的 breathAt(t) 给出，第一口吸气在显影末段就起

  // ④ 扫描（4.4 → 8.2）：青绿扫描线匀速自上而下，landmark / 进度格随线亮起
  T({ scan: 0 }, { scan: 1, duration: 3.8, ease: 'none' }, '扫描');

  // ⑤ 示踪（8.2 → 9.65）：一团示踪剂从气管口进入 → 分叉 → 左主支气管 → 末梢
  T({ tracer: 0 }, { tracer: 1, duration: 1.45, ease: 'power1.inOut' }, '示踪');

  // ⑥ 收敛（10.0 → 12）：尾迹淡出、呼吸收平、读数落定
  T({ settle: 0 }, { settle: 1, duration: 2.0, ease: 'power2.out' }, '收敛');

  T({ zoom: 1 }, { zoom: 1.045, duration: ACTS.结束, ease: 'sine.inOut' }, 0);   // 几乎察觉不到的推镜

  return finish();
}
