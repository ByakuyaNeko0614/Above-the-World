import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLegacy, legacyModules } from './legacy.js';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { seedOf, hash } from '../src/noise.js';
import { elevation, generate } from '../src/worldgen.js';
import { rng } from './util.js';

const old = loadLegacy('world');

test('legacy 模組皆可取出', () => {
  for (const n of ['game', 'mesh', 'native', 'offline', 'physics', 'render', 'world']) assert.ok(legacyModules.includes(n), n);
});

test('seedOf / hash 與舊版一致', () => {
  for (const s of ['horizon-08', 'abc', '', '無盡之境']) assert.equal(seedOf(s), old.seedOf(s));
  const r = rng(1);
  for (let i = 0; i < 200; i++) {
    const x = Math.floor(r() * 2000 - 1000), z = Math.floor(r() * 2000 - 1000), s = Math.floor(r() * 2 ** 32);
    assert.equal(hash(x, z, s), old.hash(x, z, s));
  }
});

for (const text of ['horizon-08', 'abc']) {
  test(`elevation 抽樣與舊版一致（${text}）`, () => {
    const s = seedOf(text), r = rng(7);
    for (let i = 0; i < 200; i++) {
      const x = Math.floor(r() * 4000 - 2000), z = Math.floor(r() * 4000 - 2000);
      assert.equal(elevation(x, z, s), old.elevation(x, z, s));
    }
  });
  test(`generate 區塊 y>=1 與舊版一致，y=0 為基岩（${text}）`, () => {
    const s = seedOf(text);
    for (const [cx, cz] of [[0, 0], [5, -3], [-7, 12]]) {
      const a = generate(cx, cz, s), b = old.generate(cx, cz, s);
      assert.equal(a.cx, b.cx);
      assert.equal(a.cz, b.cz);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          assert.equal(a.blocks[index(x, 0, z)], B.Bedrock);
          for (let y = 1; y < HEIGHT; y++) {
            const idx = index(x, y, z);
            assert.equal(a.blocks[idx], b.blocks[idx], `區塊 ${cx},${cz} @ ${x},${y},${z}`);
          }
        }
      }
    }
  });
}
