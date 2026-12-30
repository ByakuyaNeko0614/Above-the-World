import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { BLOCKS } from '../src/blocks.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { meshChunk, POS_QUANT } from '../src/mesh.js';

function emptyWorld() {
  const w = new World(seedOf('mesh-test'));
  const c = { cx: 0, cz: 0, blocks: new Uint8Array(SIZE * SIZE * HEIGHT) };
  w.chunks.set('0,0', c);
  return { w, c };
}

test('方塊登錄表 ID 唯一且連續', () => {
  const seen = new Set();
  BLOCKS.forEach((b, i) => {
    assert.equal(b.id, i, `ID ${b.id} 應為 ${i}`);
    assert.ok(!seen.has(b.key), `重複的 key: ${b.key}`);
    seen.add(b.key);
  });
});

test('空世界單一方塊產生 6 面且使用壓縮頂點格式', () => {
  const { w, c } = emptyWorld();
  c.blocks[index(5, 10, 5)] = B.Stone;
  const m = meshChunk(w, c);
  assert.ok(m.opaque.positions instanceof Int16Array);
  assert.ok(m.opaque.uv instanceof Uint8Array);
  assert.ok(m.opaque.colors instanceof Uint8Array);
  assert.ok(m.opaque.indices instanceof Uint16Array);
  assert.equal(m.opaque.positions.length, 24 * 3);
  assert.equal(m.opaque.indices.length, 36);
  assert.equal(m.water.indices.length, 0);

  // 每頂點位元組數（含索引攤提）< 16 bytes（原 32+ bytes 減少 50% 以上）
  const bytes = m.opaque.positions.byteLength + m.opaque.uv.byteLength + m.opaque.colors.byteLength + m.opaque.indices.byteLength;
  assert.ok(bytes / 24 < 16, `壓縮後每頂點 ${bytes / 24} B 過高`);
});

test('meshChunk 分離水體與不透明方塊，且水面頂面下降 0.1', () => {
  const { w, c } = emptyWorld();
  c.blocks[index(5, 10, 5)] = B.Stone;
  c.blocks[index(7, 10, 7)] = B.Water;
  const m = meshChunk(w, c);
  assert.ok(m.opaque.indices.length > 0);
  assert.ok(m.water.indices.length > 0);
  let maxWaterY = -Infinity;
  for (let i = 1; i < m.water.positions.length; i += 3) {
    maxWaterY = Math.max(maxWaterY, m.water.positions[i]);
  }
  const expectedY = 10 * POS_QUANT + Math.round(0.9 * POS_QUANT);
  assert.equal(maxWaterY, expectedY, `預期水面頂高 ${expectedY} (10.9)，實際 ${maxWaterY}`);
});

test('AO 壓縮數值在 0..255 且被遮蔽頂點較暗', () => {
  const { w, c } = emptyWorld();
  c.blocks[index(5, 10, 5)] = B.Stone;
  const unoccluded = meshChunk(w, c);
  const maxOpen = Math.max(...unoccluded.opaque.colors);
  assert.ok(maxOpen > 0 && maxOpen <= 255);

  c.blocks[index(6, 11, 5)] = B.Stone;
  const occluded = meshChunk(w, c);
  const minOccluded = Math.min(...occluded.opaque.colors);
  assert.ok(minOccluded < maxOpen * 0.85, `預期出現 AO 變暗（min=${minOccluded}, max=${maxOpen}）`);
  for (const v of occluded.opaque.colors) assert.ok(v >= 0 && v <= 255);
});
