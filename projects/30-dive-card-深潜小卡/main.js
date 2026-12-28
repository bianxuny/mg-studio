// 深潜小卡
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({
  title: '深潜小卡', ACTS, createState, buildTimeline, createScene,
  format: 'poster',
  fonts: ['600 20px "IBM Plex Mono"', '500 20px "IBM Plex Mono"'],
});
