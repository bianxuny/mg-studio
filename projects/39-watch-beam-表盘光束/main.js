// 表盘光束
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({
  title: '表盘光束', ACTS, createState, buildTimeline, createScene,
  format: 'stage',
  fonts: ['500 20px "IBM Plex Mono"', '700 20px "IBM Plex Mono"'],
});
