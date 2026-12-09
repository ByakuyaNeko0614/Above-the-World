import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE } from '../src/constants.js';
import { World } from '../src/world.js';
import { meshChunk } from '../src/mesh.js';
import {
  PACK_FORMAT,
  LEGACY_PACK_FORMAT,
  PACK_VERSION,
  CUSTOM_PACK_KEY,
  LEGACY_CUSTOM_PACK_KEY,
  PACK_IDS,
  DEFAULT_TILES_RGB,
  BUILTIN_PACKS,
  validateCustomPack,
  exportPackTemplate,
  resolvePack,
  loadCustomPack,
} from '../src/pack.js';

test('BUILTIN_PACKS 包含 3 套差異化原創風格與完整 44 色票', () => {
  assert.deepEqual(PACK_IDS, ['horizon_ink', 'astral_poly', 'terracotta_storybook']);
  for (const id of PACK_IDS) {
    const p = BUILTIN_PACKS[id];
    assert.ok(p, `缺少風格包 ${id}`);
    assert.equal(p.palette.length, DEFAULT_TILES_RGB.length);
    for (const rgb of p.palette) {
      assert.equal(rgb.length, 3);
      for (const ch of rgb) {
        assert.ok(Number.isInteger(ch) && ch >= 0 && ch <= 255);
      }
    }
    assert.ok(p.brush && typeof p.brush.stroke === 'number' && typeof p.brush.emissive === 'number');
  }
  // 確認三套風格的基礎草頂色票確實不同
  assert.notDeepEqual(BUILTIN_PACKS.horizon_ink.palette[0], BUILTIN_PACKS.astral_poly.palette[0]);
  assert.notDeepEqual(BUILTIN_PACKS.astral_poly.palette[0], BUILTIN_PACKS.terracotta_storybook.palette[0]);
});

test('validateCustomPack 與 resolvePack 嚴格驗證並支援匯出範本 roundtrip', () => {
  const tpl = exportPackTemplate('astral_poly');
  const check = validateCustomPack(tpl);
  assert.equal(check.ok, true);
  assert.equal(check.pack.format, PACK_FORMAT);
  assert.equal(check.pack.version, PACK_VERSION);
  assert.equal(check.pack.baseStyle, 'astral_poly');
  assert.equal(check.pack.resolution, 32);

  const edited = JSON.parse(tpl);
  edited.name = '  My Watercolor  ';
  edited.resolution = 16;
  edited.paletteOverrides = { 0: [250, 120, 999], 999: [1, 2, 3] };
  edited.brush.emissive = 5;
  const check2 = validateCustomPack(edited);
  assert.equal(check2.ok, true);
  assert.equal(check2.pack.name, 'My Watercolor');
  assert.equal(check2.pack.resolution, 16);
  assert.deepEqual(check2.pack.paletteOverrides[0], [250, 120, 255]);
  assert.equal(check2.pack.paletteOverrides[999], undefined);
  assert.equal(check2.pack.brush.emissive, 2.0);

  const resolved = resolvePack('custom', check2.pack);
  assert.equal(resolved.id, 'custom');
  assert.deepEqual(resolved.palette[0], [250, 120, 255]);
  assert.deepEqual(resolved.palette[1], BUILTIN_PACKS.astral_poly.palette[1]);

  assert.equal(validateCustomPack('{bad json').ok, false);
  assert.equal(validateCustomPack([]).ok, false);
  assert.equal(validateCustomPack({ format: 'wrong', version: 1 }).ok, false);
  assert.equal(validateCustomPack({ format: PACK_FORMAT, version: 99 }).ok, false);
  assert.equal(validateCustomPack({ format: PACK_FORMAT, version: PACK_VERSION, paletteOverrides: { 0: [1, 2] } }).ok, false);
  assert.equal(resolvePack('custom', null).id, 'horizon_ink');
});

test('meshChunk 正確編碼相鄰玻璃 4-bit CTM 遮罩、各向同性旋轉與樹葉/水深高四位元', () => {
  const w = new World(42);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(0);
  // 2x1 相鄰玻璃片 (4, 10, 4) 與 (5, 10, 4)
  w.set(4, 10, 4, B.Glass);
  w.set(5, 10, 4, B.Glass);
  // 雙格高水柱與一片樹葉、一塊石頭
  w.set(8, 10, 8, B.Water);
  w.set(8, 9, 8, B.Water);
  w.set(2, 10, 2, B.Leaves);
  w.set(6, 10, 6, B.Stone);

  const m = meshChunk(w, c);
  const uvs = m.opaque.uv;
  let glassFaceWithRightMask = false;
  let glassFaceWithLeftMask = false;
  let sawLeafSwayFlag = false;
  let sawNonZeroStoneRot = false;

  // 若種子剛好所有 6 面皆 rot=0，加測多格石頭確保隨機旋轉分布生效
  for (let x = 0; x < SIZE; x += 2) w.set(x, 20, 0, B.Stone);
  const m2 = meshChunk(w, c);
  for (let i = 0; i < m2.opaque.uv.length; i += 2) {
    const tile = m2.opaque.uv[i];
    const packed = m2.opaque.uv[i + 1];
    const rot = (packed >> 2) & 3;
    const hi4 = packed >> 4;
    if (tile === 12 && (hi4 & 2)) glassFaceWithRightMask = true;
    if (tile === 12 && (hi4 & 8)) glassFaceWithLeftMask = true;
    if (tile === 7 && hi4 === 1) sawLeafSwayFlag = true;
    if (tile === 3 && rot > 0) sawNonZeroStoneRot = true;
  }

  assert.ok(glassFaceWithRightMask, '玻璃左格應偵測右方相鄰玻璃並設定 hi4 bit 1');
  assert.ok(glassFaceWithLeftMask, '玻璃右格應偵測左方相鄰玻璃並設定 hi4 bit 3');
  assert.ok(sawLeafSwayFlag, '樹葉應於 uv.y hi4 標記搖曳旗標');
  assert.ok(sawNonZeroStoneRot, '石頭應於 uv.y bits2..3 產生多樣旋轉');

  let sawWaterDepth1 = false;
  for (let i = 0; i < m2.water.uv.length; i += 2) {
    const tile = m2.water.uv[i];
    const hi4 = m2.water.uv[i + 1] >> 4;
    if (tile === 8 && hi4 >= 1) sawWaterDepth1 = true;
  }
  assert.ok(sawWaterDepth1, '雙格水柱頂格應於 hi4 編碼水深 >= 1');
});

test('R2.1 PACK_FORMAT 為 above-the-world-pack、相容舊格式並使用 atw.customPack.v1', () => {
  assert.equal(PACK_FORMAT, 'above-the-world-pack');
  assert.equal(LEGACY_PACK_FORMAT, 'beyond-the-horizon-pack');
  assert.equal(CUSTOM_PACK_KEY, 'atw.customPack.v1');
  assert.equal(LEGACY_CUSTOM_PACK_KEY, 'bth.customPack.v1');

  const legacyCheck = validateCustomPack({
    format: 'beyond-the-horizon-pack',
    version: PACK_VERSION,
    name: 'Legacy Custom',
    baseStyle: 'horizon_ink',
    resolution: 16,
  });
  assert.equal(legacyCheck.ok, true, '應向下相容 beyond-the-horizon-pack 格式');
  assert.equal(legacyCheck.pack.format, 'above-the-world-pack');
  assert.equal(legacyCheck.pack.name, 'Legacy Custom');
  assert.equal(legacyCheck.pack.resolution, 16);

  // loadCustomPack fallback from bth.customPack.v1 -> atw.customPack.v1
  const legacyPackJson = JSON.stringify({
    format: 'beyond-the-horizon-pack',
    version: PACK_VERSION,
    name: 'Old BTH Pack',
    baseStyle: 'astral_poly',
    resolution: 16,
  });
  const mem = new Map([['bth.customPack.v1', legacyPackJson]]);
  const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const loadedLegacy = loadCustomPack(store);
  assert.equal(loadedLegacy?.name, 'Old BTH Pack');
  assert.equal(loadedLegacy?.format, 'above-the-world-pack');

  const modernPackJson = JSON.stringify({
    format: 'above-the-world-pack',
    version: PACK_VERSION,
    name: 'New ATW Pack',
    baseStyle: 'horizon_ink',
    resolution: 32,
  });
  mem.set('atw.customPack.v1', modernPackJson);
  const loadedModern = loadCustomPack(store);
  assert.equal(loadedModern?.name, 'New ATW Pack');
});
