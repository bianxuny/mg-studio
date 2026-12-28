// 水母浮游
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '水母浮游', ACTS, createState, buildTimeline, createScene });
