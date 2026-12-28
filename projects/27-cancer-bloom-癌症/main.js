// 癌症
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '癌症', ACTS, createState, buildTimeline, createScene });
