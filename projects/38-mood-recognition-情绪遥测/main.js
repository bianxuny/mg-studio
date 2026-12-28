// 情绪遥测 · 复刻 libraries.dev/mood-recognition 的 showcase（880×520）
// 去掉 Pay/条款/UI STATE，改为：指针带着点阵鳐鱼游 + 卡顶深海元素 + 情绪 HUD
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({
  title: '情绪遥测', ACTS, createState, buildTimeline, createScene,
  format: 'stage',
  fonts: ['500 9px "Roboto Mono"', '500 11.25px "Roboto Mono"', '400 9px "Roboto Mono"'],
});
