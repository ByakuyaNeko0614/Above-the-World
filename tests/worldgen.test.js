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

test('地形 v4 FNV-1a 快照測試與決定性', () => {
  const cases = [
    ['horizon-08', 0, 0, '35f94bd7'],
    ['horizon-08', 5, -3, '27da2d48'],
    ['abc', 0, 0, 'f3f8b6a2'],
  ];
  for (const [text, cx, cz, expected] of cases) {
    const s = seedOf(text);
    const a = generate(cx, cz, s);
    const b = generate(cx, cz, s);
    assert.ok(Buffer.from(a.blocks).equals(Buffer.from(b.blocks)), '決定性失敗');
    assert.equal(fnv1a(a.blocks), expected, `${text} (${cx},${cz}) 快照不符`);
  }
});

test('海洋覆蓋率、深海與水域生成', () => {
  for (const text of ['horizon-08', 'abc', 'snow', 'desert']) {
    const s = seedOf(text);
    let total = 0, ocean = 0, deep = 0;
    for (let z = -1800; z <= 1800; z += 25) {
      for (let x = -1800; x <= 1800; x += 25) {
        const col = sampleColumn(x, z, s);
        total++;
        if (col.h < SEA) ocean++;
        if (col.biome === 'deep_ocean' && col.h <= SEA - 14) deep++;
        if (col.biome === 'beach') {
          assert.ok(col.h >= SEA && col.h <= SEA + 2, `${text} 沙灘高度應限制在 ${SEA}..${SEA + 2}：${col.h}`);
        }
      }
    }
    const ratio = ocean / total;
    assert.ok(ratio >= 0.22 && ratio <= 0.50, `${text} 海洋比例超出 22%–50%：${(ratio * 100).toFixed(1)}%`);
    assert.ok(deep > 0, `${text} 應存在深海（deep_ocean，h <= ${SEA - 14}）`);
  }

  const riverChunk = generate(5, 5, seedOf('horizon-08'));
  let water = 0;
  for (let i = 0; i < riverChunk.blocks.length; i++) {
    if (riverChunk.blocks[i] === B.Water) water++;
  }
  assert.ok(water > 0, 'horizon-08 出生點旁水域應實際生成 B.Water 方塊');
});

test('地形 v4 包含 21 種生態域、高山雪峰、寒帶結冰與深層礦脈', () => {
  const s = seedOf('horizon-08');
  const seen = new Set();
  let maxH = 0;
  for (let z = -1800; z <= 1800; z += 25) {
    for (let x = -1800; x <= 1800; x += 25) {
      const col = sampleColumn(x, z, s);
      seen.add(col.biome);
      if (col.h > maxH) maxH = col.h;
    }
  }
  for (const b of [
    'deep_ocean', 'ocean', 'beach', 'swamp', 'taiga', 'mountain', 'badlands',
    'desert', 'savanna', 'jungle', 'cherry_grove', 'birch_forest', 'forest', 'plains',
    'luminescent_mycelia', 'basalt_prism_coast', 'wind_spires', 'glass_salt_flats',
    'sunken_ruins', 'crimson_bamboo', 'amber_canopy',
  ]) {
    assert.ok(seen.has(b), `缺少生態域：${b}`);
  }
  assert.ok(maxH > 110, `應存在超過 110 格的高山高峰：${maxH}`);

  // 寒帶結冰
  const iceChunk = generate(8, -20, s);
  let ice = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (iceChunk.blocks[index(x, SEA, z)] === B.Ice) ice++;
    }
  }
  assert.ok(ice > 0, '寒帶水域水面應結冰');

  // 基岩、深板岩與分帶礦脈
  const c0 = generate(0, 0, s);
  let deepSlate = 0, coal = 0, iron = 0, gold = 0, diamond = 0, glow = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      assert.equal(c0.blocks[index(x, 0, z)], B.Bedrock);
      for (let y = 1; y < HEIGHT; y++) {
        const blk = c0.blocks[index(x, y, z)];
        if (blk === B.DeepSlate) deepSlate++;
        else if (blk === B.CoalOre) coal++;
        else if (blk === B.IronOre) iron++;
        else if (blk === B.GoldOre) gold++;
        else if (blk === B.DiamondOre) diamond++;
        else if (blk === B.GlowCrystal) glow++;
      }
    }
  }
  assert.ok(deepSlate > 0, '應生成深板岩');
  assert.ok(coal > 0 && iron > 0 && gold > 0 && diamond > 0 && glow > 0, '應生成煤、鐵、金、鑽石與發光晶石');
  assert.ok(coal < 350 && iron < 250 && gold < 100 && diamond < 50 && glow < 50, `R3.1 單一區塊礦脈應經節制平衡：coal=${coal}, iron=${iron}, gold=${gold}, diamond=${diamond}, glow=${glow}`);
});

test('洞穴不會挖穿海底', () => {
  const s = seedOf('horizon-08');
  for (const [cx, cz] of [[0, 0], [3, 4], [5, 5], [-5, 2], [8, -20]]) {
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

test('findSpawn 腳下為實心且頭上兩格為空氣，horizon-08 附近可見水域', () => {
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

    if (text === 'horizon-08') {
      let nearWater = false;
      for (let dz = -64; dz <= 64 && !nearWater; dz += 2) {
        for (let dx = -64; dx <= 64 && !nearWater; dx += 2) {
          if (dx * dx + dz * dz <= 64 * 64 && sampleColumn(sp.x + dx, sp.z + dz, s).h < SEA) {
            nearWater = true;
          }
        }
      }
      assert.ok(nearWater, 'horizon-08 出生點 64 格內應可見水域或河流');
    }
  }
});
