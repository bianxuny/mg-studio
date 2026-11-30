// 蝶影
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '蝶影', ACTS, createState, buildTimeline, createScene });
