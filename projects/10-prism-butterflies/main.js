// 棱镜彩蝶
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '棱镜彩蝶', ACTS, createState, buildTimeline, createScene });
