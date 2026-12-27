import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, B, chunkCoord } from '../src/constants.js';
import { blockOf } from '../src/blocks.js';
import { itemOf } from '../src/items.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { generate, sampleColumn } from '../src/worldgen.js';
import { REGION_CHUNKS, DIM_REGION_CHUNKS, SETTLEMENT_CULTURES, settlementForRegion, findNearestStructure, findNearestSettlement, stampDimensionStructures } from '../src/structures.js';
import { generateChestLoot } from '../src/loot.js';
import { MusicEngine } from '../src/music.js';

function findChunkWithChest(seed, maxChunks = REGION_CHUNKS) {
  for (let cz = 0; cz < maxChunks; cz++) {
    for (let cx = 0; cx < maxChunks; cx++) {
      const c = generate(cx, cz, seed);
      if (c.chests && c.chests.length > 0) return c;
    }
  }
  return null;
}

test('跨區塊遺跡／地下迷宮穩定生成且區塊邊界無縫對齊', () => {
  const s = seedOf('horizon-08');
  const first = findChunkWithChest(s);
  assert.ok(first, 'horizon-08 第一個區域應生成至少一座含寶箱的遺跡或地下地城');

  const second = generate(first.cx, first.cz, s);
  assert.deepEqual(first.chests, second.chests, '相同種子應決定性生成一致的寶箱清單');

  for (const ch of first.chests) {
    assert.equal(ch.slots.length, 27, '遺跡寶箱應為 27 格');
    const filled = ch.slots.filter(Boolean);
    assert.ok(filled.length >= 4, '遺跡寶箱至少應含 4 堆戰利品');
    for (const slot of filled) {
      assert.ok(Number.isInteger(slot.count) && slot.count >= 1);
      const valid = Boolean(itemOf(slot.id)) || blockOf(slot.id).id === slot.id;
      assert.ok(valid, `戰利品 ID 應為合法方塊或道具：${slot.id}`);
    }
  }

  // 驗證地下迷宮可跨越區塊邊界且兩側皆放置 DeepSlate 牆壁
  let stitched = null;
  for (let probe = 1; probe <= 64 && !stitched; probe++) {
    const c = findChunkWithChest(probe);
    if (!c) continue;
    for (const ch of c.chests) {
      const lx = ch.x - c.cx * SIZE;
      const lz = ch.z - c.cz * SIZE;
      if (lx <= 2 || lx >= 13 || lz <= 2 || lz >= 13) {
        stitched = { seed: probe, ch, cx: c.cx, cz: c.cz, lx, lz };
        break;
      }
    }
  }
  assert.ok(stitched, '應能找到跨越區塊邊界的地下地城或遺跡');
  const ncx = stitched.lx <= 2 ? stitched.cx - 1 : stitched.lx >= 13 ? stitched.cx + 1 : stitched.cx;
  const ncz = (stitched.lx <= 2 || stitched.lx >= 13) ? stitched.cz : (stitched.lz <= 2 ? stitched.cz - 1 : stitched.cz + 1);
  const neighbor = generate(ncx, ncz, stitched.seed);
  let deepSlateCount = 0;
  for (let i = 0; i < neighbor.blocks.length; i++) {
    if (neighbor.blocks[i] === B.DeepSlate) deepSlateCount++;
  }
  assert.ok(deepSlateCount > 0, '相鄰區塊應完整承接跨邊界地城結構');
});

test('World.load 與 World.putChunk 正確註冊生成的寶箱方塊實體且不覆寫已修改資料', () => {
  const s = seedOf('horizon-08');
  const c = findChunkWithChest(s);
  assert.ok(c);
  const ch = c.chests[0];

  const w = new World(s);
  w.load(c.cx, c.cz);
  const ent = w.blockEntities.get('overworld', ch.x, ch.y, ch.z);
  assert.ok(ent && ent.type === 'chest', 'World.load 後應自動註冊 type=chest 方塊實體');
  assert.equal(ent.slots.length, 27);

  // 修改箱子後卸載再重載，不應覆寫既有方塊實體
  ent.slots[0] = { id: B.Bricks, count: 9 };
  w.unload(c.cx, c.cz);
  w.load(c.cx, c.cz);
  assert.deepEqual(w.blockEntities.get('overworld', ch.x, ch.y, ch.z).slots[0], { id: B.Bricks, count: 9 });

  // 破壞箱子後重新載入，不應幽靈復活箱子方塊實體
  w.set(ch.x, ch.y, ch.z, B.Air);
  w.blockEntities.delete('overworld', ch.x, ch.y, ch.z);
  w.unload(c.cx, c.cz);
  w.load(c.cx, c.cz);
  assert.equal(w.get(ch.x, ch.y, ch.z), B.Air);
  assert.equal(w.blockEntities.get('overworld', ch.x, ch.y, ch.z), null);

  // Worker 傳回的 putChunk 也應正確註冊寶箱
  const w2 = new World(s);
  const fresh = generate(c.cx, c.cz, s);
  w2.putChunk(c.cx, c.cz, fresh.blocks, null, null, fresh.chests);
  const ent2 = w2.blockEntities.get('overworld', ch.x, ch.y, ch.z);
  assert.ok(ent2 && ent2.type === 'chest');
  assert.equal(chunkCoord(ch.x), c.cx);
  assert.equal(chunkCoord(ch.z), c.cz);
});

test('generateChestLoot 支援生態域特色物品與決定性生成', () => {
  const a = generateChestLoot(3, 'sunken_ruins', 12345, 42, 48, -19);
  const b = generateChestLoot(3, 'sunken_ruins', 12345, 42, 48, -19);
  assert.deepEqual(a, b);
  assert.ok(a.some(s => s && s.id === B.SeaLanternBlock), '沉沒星城寶箱應含古代海晶燈');

  const amber = generateChestLoot(2, 'amber_canopy', 12345, 11, 74, 29);
  assert.ok(amber.some(s => s && s.id === B.AmberBlock), '琥珀林寶箱應含古代琥珀塊');
});

test('MusicEngine 依高度／水域／天候／晝夜偵測心情且在 Node 環境安全空轉', () => {
  const m = new MusicEngine(null, true);
  assert.equal(m.detectMood(72, true, 1.0, 'clear'), 'ocean_breeze');
  assert.equal(m.detectMood(32, false, 1.0, 'clear'), 'cave_echo');
  assert.equal(m.detectMood(72, false, 1.0, 'storm'), 'storm_tense');
  assert.equal(m.detectMood(72, false, 0.25, 'clear'), 'night_astral');
  assert.equal(m.detectMood(72, false, 0.9, 'clear'), 'peaceful_day');
  assert.equal(m.detectMood(90, false, 1.0, 'clear', 'aetheris'), 'aether_sky');
  assert.equal(m.detectMood(40, false, 1.0, 'clear', 'pyroclasm'), 'pyro_deep');
  assert.equal(m.detectMood(80, false, 0.2, 'clear', 'astral_rift'), 'astral_void');

  assert.equal(m.step(0.05, true, { eyeY: 28, underwater: false, daylight: 0.8, weather: 'clear' }), 'cave_echo');
  assert.equal(m.mood, 'cave_echo');

  m.setEnabled(false);
  assert.equal(m.step(0.05, true, { eyeY: 80, underwater: true, daylight: 1, weather: 'clear' }), 'cave_echo');

  // 檢查 21 種生態域在預設種子內全數存在
  const seen = new Set();
  const s = seedOf('horizon-08');
  for (let z = -1800; z <= 1800; z += 50) {
    for (let x = -1800; x <= 1800; x += 50) {
      seen.add(sampleColumn(x, z, s).biome);
    }
  }
  assert.equal(seen.size, 21);

  // findNearestStructure 回傳真實遺跡座標，且對應區塊內確實有對應結構方塊
  const clue = findNearestStructure(12, 12, s, sampleColumn);
  assert.ok(clue && typeof clue.x === 'number' && typeof clue.z === 'number' && typeof clue.type === 'string');
  const clueChunk = generate(chunkCoord(clue.x), chunkCoord(clue.z), s);
  const lx = clue.x - clueChunk.cx * SIZE, lz = clue.z - clueChunk.cz * SIZE;
  const centerBlock = clueChunk.blocks[lx + (lz << 4) + (clue.y << 8)];
  assert.notEqual(centerBlock, B.Air, `findNearestStructure(${clue.type}) 中心應包含實際結構方塊`);
});

test('R3.1 stampDimensionStructures 14×14 區域決定性跨區遺跡與主世界 (0,0) 相容', () => {
  assert.equal(DIM_REGION_CHUNKS, 14);
  const seed = seedOf('horizon-08');
  // Overworld (0,0) region still produces its structure/chest
  assert.ok(findChunkWithChest(seed, REGION_CHUNKS));

  for (const dimId of ['aetheris', 'pyroclasm', 'astral_rift']) {
    const b1 = new Uint8Array(SIZE * SIZE * 192);
    const b2 = new Uint8Array(SIZE * SIZE * 192);
    const r1 = stampDimensionStructures(dimId, 7, 7, seed, b1);
    const r2 = stampDimensionStructures(dimId, 7, 7, seed, b2);
    assert.deepEqual(b1, b2, `${dimId} stampDimensionStructures 應完全決定性`);
    assert.deepEqual(r1, r2);
  }
});

test('Phase 19.6 boss_altar 區塊生成與 World.load/putChunk 註冊 + MusicEngine boss_epic 心情', () => {
  const m = new MusicEngine(null, true);
  assert.equal(m.detectMood(72, false, 1.0, 'clear', 'overworld', true), 'boss_epic');
  assert.equal(m.step(0.05, true, { eyeY: 72, underwater: false, daylight: 1.0, weather: 'clear', activeDim: 'overworld', bossActive: true }), 'boss_epic');

  // Search for a boss_altar chunk in Overworld or Aetheris and verify World.load + broken altar skip
  const s = 12345;
  let altarChunk = null;
  let altarEnt = null;
  for (let cz = 0; cz < REGION_CHUNKS && !altarEnt; cz++) {
    for (let cx = 0; cx < REGION_CHUNKS && !altarEnt; cx++) {
      const c = generate(cx, cz, s);
      const found = (c.chests || []).find(item => item.type === 'boss_altar');
      if (found) {
        altarChunk = c;
        altarEnt = found;
      }
    }
  }
  assert.ok(altarEnt && altarEnt.bossId, '主世界區域內應生成至少一座 boss_altar 結構');

  const w = new World(s);
  w.load(altarChunk.cx, altarChunk.cz);
  const reg = w.blockEntities.get('overworld', altarEnt.x, altarEnt.y, altarEnt.z);
  assert.ok(reg && reg.type === 'boss_altar' && reg.bossId === altarEnt.bossId, 'World.load 應註冊 boss_altar 方塊實體');

  // Breaking altar prevents ghost re-registration on reload
  w.set(altarEnt.x, altarEnt.y, altarEnt.z, B.Air);
  w.blockEntities.delete('overworld', altarEnt.x, altarEnt.y, altarEnt.z);
  w.unload(altarChunk.cx, altarChunk.cz);
  w.load(altarChunk.cx, altarChunk.cz);
  assert.equal(w.blockEntities.get('overworld', altarEnt.x, altarEnt.y, altarEnt.z), null);

  // putChunk also registers boss_altar
  const w2 = new World(s);
  const fresh = generate(altarChunk.cx, altarChunk.cz, s);
  w2.putChunk(altarChunk.cx, altarChunk.cz, fresh.blocks, null, null, fresh.chests);
  const reg2 = w2.blockEntities.get('overworld', altarEnt.x, altarEnt.y, altarEnt.z);
  assert.ok(reg2 && reg2.type === 'boss_altar');
});

test('Phase 20.1 五大文化聚落生成涵蓋主世界與雲穹浮界且維持決定性', () => {
  const s = seedOf('horizon-08');
  const seenCultures = new Set();
  for (let rz = -4; rz <= 4; rz++) {
    for (let rx = -4; rx <= 4; rx++) {
      const st = settlementForRegion(rx, rz, s, sampleColumn, 'overworld');
      if (st) seenCultures.add(st.culture);
    }
  }
  const aetherSt = findNearestSettlement(500, 0, 'aetheris', s, null);
  assert.ok(aetherSt && aetherSt.culture === 'aether_observatory', '雲穹浮界應生成白色觀星塔聚落');
  seenCultures.add(aetherSt.culture);
  const pyroSt = findNearestSettlement(500, 0, 'pyroclasm', s, null);
  assert.ok(pyroSt && pyroSt.culture === 'pyro_foundry', '熾核地淵應生成熔爐鑄造所聚落');
  seenCultures.add(pyroSt.culture);
  const astralSt = findNearestSettlement(500, 0, 'astral_rift', s, null);
  assert.ok(astralSt && astralSt.culture === 'astral_enclave', '星淵裂境應生成星淵隱修會聚落');
  seenCultures.add(astralSt.culture);

  for (const c of Object.keys(SETTLEMENT_CULTURES)) {
    assert.ok(seenCultures.has(c), `應能生成文化聚落 ${c}`);
  }
});
