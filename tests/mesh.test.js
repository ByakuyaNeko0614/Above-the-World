import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLegacy } from './legacy.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { meshChunk } from '../src/mesh.js';

const oldWorld = loadLegacy('world'), oldMesh = loadLegacy('mesh');

function load3x3(w) {
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) w.load(dx, dz);
  return w;
}

for (const text of ['horizon-08', 'abc']) {
  test(`meshChunk(0,0) 與舊版一致（${text}）`, () => {
    const wa = load3x3(new World(seedOf(text))), wb = load3x3(new oldWorld.World(oldWorld.seedOf(text)));
    const ma = meshChunk(wa, wa.chunks.get('0,0')), mb = oldMesh.meshChunk(wb, wb.chunks.get('0,0'));
    assert.ok(ma.positions.length > 0);
    for (const k of ['positions', 'uv', 'colors', 'indices']) {
      assert.equal(ma[k].constructor, mb[k].constructor, k);
      assert.deepStrictEqual(Array.from(ma[k]), Array.from(mb[k]), k);
    }
  });
}
