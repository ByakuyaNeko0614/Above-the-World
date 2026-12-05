import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLegacy } from './legacy.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { Player, collides, ray, overlaps } from '../src/physics.js';
import { elevation } from '../src/worldgen.js';
import { rng } from './util.js';

const oldWorld = loadLegacy('world'), oldPhys = loadLegacy('physics');

function load(radius, W, s) {
  const w = new W(s);
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) w.load(dx, dz);
  return w;
}

test('collides 隨機抽樣與舊版一致', () => {
  const wa = load(2, World, seedOf('horizon-08')), wb = load(2, oldWorld.World, oldWorld.seedOf('horizon-08')), r = rng(3);
  for (let i = 0; i < 2000; i++) {
    const p = { x: r() * 64 - 32, y: r() * 60, z: r() * 64 - 32 };
    assert.equal(collides(wa, p), oldPhys.collides(wb, { ...p }));
    const bx = Math.floor(r() * 10), by = Math.floor(r() * 10), bz = Math.floor(r() * 10);
    assert.equal(overlaps(p, bx, by, bz), oldPhys.overlaps(p, bx, by, bz));
  }
});

test('ray 隨機抽樣與舊版一致', () => {
  const wa = load(2, World, seedOf('abc')), wb = load(2, oldWorld.World, oldWorld.seedOf('abc')), r = rng(5);
  let hits = 0;
  for (let i = 0; i < 1000; i++) {
    const o = { x: r() * 40 - 20, y: 20 + r() * 40, z: r() * 40 - 20 };
    const d = { x: r() * 2 - 1, y: r() * 2 - 1, z: r() * 2 - 1 }, l = Math.hypot(d.x, d.y, d.z);
    d.x /= l; d.y /= l; d.z /= l;
    const a = ray(wa, o, d), b = oldPhys.ray(wb, o, d);
    assert.deepStrictEqual(a, b);
    if (a) hits++;
  }
  assert.ok(hits > 50, `命中次數太少：${hits}`);
});

test('Player 從空中落下後 grounded 為 true，且與舊版軌跡一致', () => {
  const s = seedOf('horizon-08');
  const wa = load(2, World, s), wb = load(2, oldWorld.World, oldWorld.seedOf('horizon-08'));
  const pa = new Player(), pb = new oldPhys.Player();
  pa.pos = { x: 8.5, y: elevation(8, 8, s) + 15, z: 8.5 };
  pb.pos = { ...pa.pos };
  const keys = new Set(['KeyW']);
  for (let i = 0; i < 600; i++) {
    pa.step(wa, 1 / 120, keys);
    pb.step(wb, 1 / 120, keys);
    assert.deepStrictEqual(pa.pos, pb.pos);
  }
  pa.step(wa, 1 / 120, new Set());
  assert.equal(pa.grounded, true);
});
