import { start } from './game.js';
import { Renderer } from './renderer.js';

start((canvas, opts) => new Renderer(canvas, opts));
