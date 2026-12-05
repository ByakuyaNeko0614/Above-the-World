import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLegacy, legacyModules } from './legacy.js';
import { SIZE, HEIGHT, SEA, B, chunkCoord, index } from '../src/constants.js';
import { isSolid } from '../src/blocks.js';
import { seedOf, hash } from '../src/noise.js';
import { generate, sampleColumn, findSpawn } from '../src/worldgen.js';
import { rng } from './util.js';

const old = loadLegacy('world');

function fnv1a(buf) {
  let h = 2166136261;
  for (let i = 0; i < buf.length; i++) {
    h ^= buf[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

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

test('地形 v2 FNV-1a 快照測試與決定性', () => {
  const cases = [
    ['horizon-08', 0, 0, 'f6958eef'],
    ['horizon-08', 5, -3, 'eb73d252'],
    ['abc', 0, 0, '1247c27b'],
  ];
  for (const [text, cx, cz, expected] of cases) {
    const s = seedOf(text);
    const a = generate(cx, cz, s);
    const b = generate(cx, cz, s);
    assert.ok(Buffer.from(a.blocks).equals(Buffer.from(b.blocks)), '決定性失敗');
    assert.equal(fnv1a(a.blocks), expected, `${text} (${cx},${cz}) 快照不符`);
  }
});

test('地形 v2 包含所有生態域、寒帶結冰與地下礦物', () => {
  const s = seedOf('horizon-08');
  const seen = new Set();
  for (let z = -1200; z <= 1200; z += 25) {
    for (let x = -1200; x <= 1200; x += 25) {
      seen.add(sampleColumn(x, z, s).biome);
    }
  }
  for (const b of ['ocean', 'beach', 'plains', 'forest', 'desert', 'taiga', 'mountain']) {
    assert.ok(seen.has(b), `缺少生態域：${b}`);
  }

  // 寒帶結冰
  const iceChunk = generate(8, -20, s);
  let ice = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (iceChunk.blocks[index(x, SEA, z)] === B.Ice) ice++;
    }
  }
  assert.ok(ice > 0, '寒帶水域水面應結冰');

  // 基岩、煤礦、鐵礦
  const c0 = generate(0, 0, s);
  let coal = 0, iron = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      assert.equal(c0.blocks[index(x, 0, z)], B.Bedrock);
      for (let y = 1; y < HEIGHT; y++) {
        const blk = c0.blocks[index(x, y, z)];
        if (blk === B.CoalOre) coal++;
        if (blk === B.IronOre) iron++;
      }
    }
  }
  assert.ok(coal > 0 && iron > 0, '應生成煤礦與鐵礦');
});

test('洞穴不會挖穿海底', () => {
  const s = seedOf('horizon-08');
  for (const [cx, cz] of [[0, 0], [3, 4], [-5, 2], [8, -20]]) {
    const c = generate(cx, cz, s);
    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) {
        const col = sampleColumn(cx * SIZE + x, cz * SIZE + z, s);
        if (col.h <= SEA + 3) {
          for (let y = Math.max(1, col.h - 3); y <= col.h; y++) {
            assert.notEqual(c.blocks[index(x, y, z)], B.Air, `海底附近不應開洞 @ ${cx},${cz} ${x},${y},${z}`);
          }
        }
      }
    }
  }
});

test('findSpawn 腳下為實心且頭上兩格為空氣', () => {
  for (const text of ['horizon-08', 'abc', 'snow', 'desert']) {
    const s = seedOf(text);
    const sp = findSpawn(s);
    assert.ok(sp.y > SEA + 1, `${text} 出生點低於海平面：${sp.y}`);
    const cx = chunkCoord(sp.x), cz = chunkCoord(sp.z);
    const lx = sp.x - cx * SIZE, lz = sp.z - cz * SIZE;
    const c = generate(cx, cz, s);
    assert.ok(isSolid(c.blocks[index(lx, sp.y - 1, lz)]), `${text} 出生點腳下不是實心`);
    assert.equal(c.blocks[index(lx, sp.y, lz)], B.Air, `${text} 出生點腳部不是空氣`);
    assert.equal(c.blocks[index(lx, sp.y + 1, lz)], B.Air, `${text} 出生點頭部不是空氣`);
  }
});
