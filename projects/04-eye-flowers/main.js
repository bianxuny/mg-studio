// 乱花渐欲迷人眼
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '乱花渐欲迷人眼', ACTS, createState, buildTimeline, createScene });
