// __TITLE__
import { mountStage } from '../../core/stage.js';
import { ACTS, createState, buildTimeline } from './timeline.js';
import { createScene } from './scene.js';

mountStage({ title: '__TITLE__', ACTS, createState, buildTimeline, createScene });
