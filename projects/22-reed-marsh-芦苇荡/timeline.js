// Reed marsh - 8s, fixed camera.
// Wind only for now: layered sway, no footstep disturbance.
//   front 1 from 0.35s, sweeps left to right over 1.2s
//   front 2 from 3.3s, weaker, sweeps again
// The real per-clump timing lives in scene.js; this file only sets acts and length.
import { createTimeline } from '../../core/timeline.js';

export const ACTS = {
  静: 0,
  第一阵风: 0.35,   // front sweeps 0.35 -> 1.55s
  第二阵风: 3.30,   // front sweeps 3.30 -> 4.35s, weaker than the first
  余韵: 5.40,
  结束: 8.0,
};

export const WIND = {
  lean: 17,      // peak bend of one gust, degrees
  spring: 7,     // spring-back frequency
  damp: 2.6,     // decay
  second: 0.75,  // strength of the second front relative to the first
};

export function createState() {
  return { wind: 0 };
}

export function buildTimeline(S) {
  const { T, finish } = createTimeline(S, ACTS);
  T({ wind: 0 }, { wind: 1, duration: ACTS.第二阵风 - ACTS.第一阵风, ease: 'power1.inOut' }, '第一阵风');
  T({ wind: 1 }, { wind: 2, duration: ACTS.余韵 - ACTS.第二阵风, ease: 'power1.out' }, '第二阵风');
  return finish();
}
