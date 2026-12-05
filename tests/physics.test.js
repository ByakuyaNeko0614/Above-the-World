import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { Player, collides, ray, overlaps } from '../src/physics.js';

function flatWorld(floorY = 10) {
  const w = new World(1);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          blocks[index(x, 0, z)] = B.Bedrock;
          for (let y = 1; y <= floorY; y++) blocks[index(x, y, z)] = B.Stone;
        }
      }
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks });
    }
  }
  return w;
}

test('collides 與 overlaps 判斷實心／空氣／水', () => {
  const w = flatWorld(10);
  assert.equal(collides(w, { x: 4.5, y: 11, z: 4.5 }), false);
  assert.equal(collides(w, { x: 4.5, y: 10.5, z: 4.5 }), true);

  w.set(6, 12, 6, B.Water);
  assert.equal(collides(w, { x: 6.5, y: 11, z: 6.5 }), false, '水不阻擋碰撞');

  assert.equal(overlaps({ x: 4.5, y: 11, z: 4.5 }, 4, 11, 4), true);
  assert.equal(overlaps({ x: 4.5, y: 11, z: 4.5 }, 8, 11, 8), false);
});

test('ray 命中方塊、忽略水體並遵守最大距離', () => {
  const w = flatWorld(10);
  w.set(2, 12, 0, B.Water);
  w.set(4, 12, 0, B.Wood);

  const hit = ray(w, { x: 0.5, y: 12.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 6);
  assert.ok(hit);
  assert.equal(hit.x, 4);
  assert.equal(hit.y, 12);
  assert.equal(hit.z, 0);
  assert.equal(hit.block, B.Wood);
  assert.deepEqual(hit.prev, { x: 3, y: 12, z: 0 });

  const miss = ray(w, { x: 0.5, y: 12.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 2);
  assert.equal(miss, null);
});

test('Player 從空中落下後 grounded === true，水中按 Space 上浮', () => {
  const w = flatWorld(10);
  const p = new Player();
  p.pos = { x: 4.5, y: 20, z: 4.5 };
  const none = new Set();
  for (let i = 0; i < 400; i++) p.step(w, 1 / 120, none);
  assert.equal(p.grounded, true);
  assert.ok(Math.abs(p.pos.y - 11) < 1e-4, `預期落地 y=11，實際 ${p.pos.y}`);

  // 水池上浮
  for (let y = 11; y <= 16; y++) w.set(8, y, 8, B.Water);
  p.pos = { x: 8.5, y: 11.5, z: 8.5 };
  p.vy = 0;
  const swim = new Set(['Space']);
  for (let i = 0; i < 60; i++) p.step(w, 1 / 120, swim);
  assert.ok(p.pos.y > 11.5 && p.vy > 0, '水中按 Space 應上浮');
});
