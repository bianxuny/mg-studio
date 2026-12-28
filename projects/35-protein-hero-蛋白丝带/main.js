// 蛋白丝带
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '蛋白丝带', ACTS, createState, buildTimeline, createScene, format: 'hero' });
