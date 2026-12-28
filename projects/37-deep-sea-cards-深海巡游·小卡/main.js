// 深海巡游·小卡
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({
  title: '深海巡游·小卡', ACTS, createState, buildTimeline, createScene,
  format: 'wide',
  fonts: [
    '700 42px "IBM Plex Sans"', '600 22px "IBM Plex Sans"', '400 22px "IBM Plex Sans"',
    '800 132px "IBM Plex Sans"',
  ],
});
