// 花园表盘
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '花园表盘', ACTS, createState, buildTimeline, createScene });
