// 深海巡游·鲨
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '深海巡游·鲨', ACTS, createState, buildTimeline, createScene });
