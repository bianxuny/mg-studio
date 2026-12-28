// 触控条光束
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({
  title: '触控条光束', ACTS, createState, buildTimeline, createScene,
  format: 'bar',
  fonts: ['500 20px "IBM Plex Mono"', '600 20px "IBM Plex Mono"', '700 20px "IBM Plex Mono"'],
});
