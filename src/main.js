import { start } from './game.js';
import { Renderer } from './renderer.js';

start(canvas => new Renderer(canvas));
