// 肺扫描
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({
  title: '肺扫描', ACTS, createState, buildTimeline, createScene,
  fonts: ['500 14px "IBM Plex Mono"', '600 14px "IBM Plex Mono"', '700 14px "IBM Plex Mono"',
    '400 14px "IBM Plex Sans"', '500 14px "IBM Plex Sans"', '600 14px "IBM Plex Sans"'],
});
