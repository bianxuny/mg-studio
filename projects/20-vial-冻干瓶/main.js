// 冻干瓶
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '冻干瓶', ACTS, createState, buildTimeline, createScene });
