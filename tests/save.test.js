import test from 'node:test';
import assert from 'node:assert/strict';
import { serialize, deserialize, validate, SAVE_FORMAT, LEGACY_SAVE_FORMAT, SAVE_VERSION, WORLDS_KEY, worldKey } from '../src/save.js';
import { createWorldStorage } from '../src/storage.js';
import { World } from '../src/world.js';
import { seedOf } from '../src/noise.js';
import { B, HEIGHT } from '../src/constants.js';

test('save roundtrip 保留 edits 與玩家狀態', () => {
  const w = new World(seedOf('horizon-08'));
  const y = HEIGHT - 10;
  w.load(0, 0);
  w.set(3, y, 3, B.Sand);
  w.set(4, y + 1, 4, B.Wood);

  const json = serialize({
    id: 'w_test1',
    name: '測試世界',
    seedText: 'horizon-08',
    seed: w.seed,
    mode: 'creative',
    gen: 3,
    created: 1000,
    updated: 2000,
    player: { x: 3.5, y: y + 2, z: 3.5, yaw: 1.2, pitch: -0.3 },
    time: 0.25,
    dayCount: 14,
    world: w,
    waypoints: [{ id: 'wp_home', name: '海岸基地', x: 12.5, y: 38, z: -4.2, color: '#8ad8ff' }],
  });

  const res = deserialize(json);
  assert.equal(res.ok, true);
  assert.equal(res.data.name, '測試世界');
  assert.equal(res.data.player.x, 3.5);
  assert.equal(res.data.time, 0.25);
  assert.equal(res.data.dayCount, 14);
  assert.deepEqual(res.data.waypoints, [
    { id: 'wp_home', name: '海岸基地', x: 12.5, y: 38, z: -4.2, color: '#8ad8ff' },
  ]);

  const legacyObj = JSON.parse(json);
  delete legacyObj.waypoints;
  const legacyRes = deserialize(legacyObj);
  assert.equal(legacyRes.ok, true);
  assert.deepEqual(legacyRes.data.waypoints, []);

  const w2 = World.fromSave(res.data);
  w2.load(0, 0);
  assert.equal(w2.editCount, 2);
  assert.equal(w2.get(3, y, 3), B.Sand);
  assert.equal(w2.get(4, y + 1, 4), B.Wood);
});

test('壞檔與錯誤版本會被拒絕', () => {
  assert.equal(deserialize('{not-json').ok, false);
  assert.equal(validate({ format: 'other', version: 1 }).ok, false);
  assert.equal(validate({ format: SAVE_FORMAT, version: SAVE_VERSION + 1 }).ok, false);
  assert.equal(validate({ format: SAVE_FORMAT, version: SAVE_VERSION, seed: 1, player: { x: NaN, y: 0, z: 0 }, edits: {} }).ok, false);
  assert.equal(validate({ format: SAVE_FORMAT, version: SAVE_VERSION, seed: 1, player: { x: 0, y: 10, z: 0 }, edits: { bad: [] } }).ok, false);
});

test('v1 舊存檔無損遷移至 v2，且保留多維度編輯、metaEdits 與 blockEntities', () => {
  const y = HEIGHT - 10;
  const v1 = {
    format: SAVE_FORMAT,
    version: 1,
    gen: 2,
    id: 'w_v1',
    name: '舊版世界',
    seedText: 'horizon-08',
    seed: seedOf('horizon-08'),
    mode: 'survival',
    player: { x: 5.5, y: 40, z: 6.5, yaw: 0.4, pitch: 0 },
    edits: { '0,0': [[1024, B.Bricks]] },
    waypoints: [{ id: 'w1', name: '營地', x: 5, y: 40, z: 6, color: '#e6bd80' }],
  };
  const mig = deserialize(JSON.stringify(v1));
  assert.equal(mig.ok, true);
  assert.equal(mig.data.version, SAVE_VERSION);
  assert.equal(mig.data.activeDim, 'overworld');
  assert.deepEqual(mig.data.dimensions.overworld.edits, { '0,0': [[1024, B.Bricks]] });
  assert.equal(mig.data.waypoints[0].dim, 'overworld');

  // v2 多維度 + metaEdits + blockEntities 完整 roundtrip
  const w = new World(seedOf('horizon-08'));
  w.load(0, 0);
  w.set(3, y, 3, B.Glass);
  w.setMeta(3, y, 3, 7);
  w.blockEntities.set('overworld', 3, y, 3, { type: 'sign', lines: ['觀星台'] });
  w.setDimension('aetheris');
  w.load(0, 0);
  w.set(6, y, 6, B.GlowCrystal);

  const json2 = serialize({
    id: 'w_v2',
    name: '星象世界',
    seed: w.seed,
    world: w,
    player: { x: 0, y: y + 1, z: 0 },
    spawn: { x: 12.5, y: 52, z: -3.5, dim: 'pyroclasm' },
  });
  const parsed2 = JSON.parse(json2);
  assert.equal(parsed2.edits, undefined);
  assert.ok(parsed2.dimensions?.overworld?.edits?.['0,0']);
  const res2 = deserialize(json2);
  assert.equal(res2.ok, true);
  assert.equal(res2.data.activeDim, 'aetheris');
  assert.deepEqual(res2.data.spawn, { x: 12.5, y: 52, z: -3.5, dim: 'pyroclasm' });

  const wRestored = World.fromSave(res2.data);
  assert.equal(wRestored.activeDim, 'aetheris');
  assert.deepEqual(wRestored.blockEntities.get('overworld', 3, y, 3), { type: 'sign', lines: ['觀星台'] });
  wRestored.setDimension('overworld');
  wRestored.load(0, 0);
  assert.equal(wRestored.get(3, y, 3), B.Glass);
  assert.equal(wRestored.getMeta(3, y, 3), 7);
  wRestored.setDimension('aetheris');
  wRestored.load(0, 0);
  assert.equal(wRestored.get(6, y, 6), B.GlowCrystal);
});

test('R1.6 旁觀模式 spectator 存檔序列化與還原', () => {
  const json = serialize({
    id: 'w_spec',
    name: '旁觀測試',
    seedText: 'atw-spec',
    seed: 98765,
    mode: 'spectator',
    gen: 3,
    player: { x: 12.5, y: 120, z: -8.5, yaw: 0.2, pitch: -0.4 },
  });
  const res = deserialize(json);
  assert.equal(res.ok, true);
  assert.equal(res.data.mode, 'spectator');
});

test('R2.1 above-the-world-save 新格式、舊版相容載入與 bth.* → atw.* 無損遷移', () => {
  assert.equal(SAVE_FORMAT, 'above-the-world-save');
  assert.equal(LEGACY_SAVE_FORMAT, 'beyond-the-horizon-save');
  assert.equal(WORLDS_KEY, 'atw.worlds.v1');
  assert.equal(worldKey('abc'), 'atw.world.abc');

  const outJson = serialize({
    id: 'w_atw',
    name: '新紀元',
    seedText: 'atw-1',
    seed: 42,
    mode: 'creative',
    player: { x: 0.5, y: 70, z: 0.5 },
  });
  assert.equal(JSON.parse(outJson).format, 'above-the-world-save');

  // Legacy v1 & v2 'beyond-the-horizon-save' still validate & deserialize
  const legacyV1 = {
    format: 'beyond-the-horizon-save',
    version: 1,
    gen: 2,
    id: 'w_leg1',
    name: 'Legacy V1',
    seed: 101,
    mode: 'survival',
    player: { x: 1, y: 66, z: 1 },
    edits: { '0,0': [[1024, B.Stone]] },
  };
  assert.equal(validate(legacyV1).ok, true);
  const leg1Res = deserialize(legacyV1);
  assert.equal(leg1Res.ok, true);
  assert.equal(leg1Res.data.dimensions.overworld.edits['0,0'][0][1], B.Stone);

  const legacyV2 = {
    format: 'beyond-the-horizon-save',
    version: 2,
    gen: 3,
    activeDim: 'overworld',
    id: 'w_leg2',
    name: 'Legacy V2',
    seed: 202,
    mode: 'creative',
    player: { x: 2, y: 68, z: 2 },
    dimensions: { overworld: { edits: {}, metaEdits: {} } },
  };
  assert.equal(validate(legacyV2).ok, true);
  assert.equal(deserialize(legacyV2).ok, true);

  // Storage migration: bth.* -> atw.* without deleting bth.* or clobbering newer atw.*
  const origDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const makeMockLS = (seedEntries, throwOnAtwWrite = false) => {
    const map = new Map(Object.entries(seedEntries));
    return {
      map,
      api: {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => {
          if (throwOnAtwWrite && k.startsWith('atw.')) {
            const err = new Error('QuotaExceededError');
            err.name = 'QuotaExceededError';
            throw err;
          }
          map.set(k, String(v));
        },
        removeItem: (k) => map.delete(k),
      },
    };
  };

  try {
    // Case A: empty atw.*, migrate from bth.* non-destructively
    const legData = serialize({ id: 'w_old', name: 'Old', seed: 11, player: { x: 0, y: 70, z: 0 } });
    const lsA = makeMockLS({
      'bth.worlds.v1': JSON.stringify([{ id: 'w_old', name: 'Old', seedText: 's', updated: 1000, mode: 'creative' }]),
      'bth.world.w_old': legData,
    });
    Object.defineProperty(globalThis, 'localStorage', { value: lsA.api, configurable: true });
    const storeA = createWorldStorage();
    const idxA = storeA.readIndex();
    assert.equal(idxA.length, 1);
    assert.equal(idxA[0].id, 'w_old');
    assert.equal(storeA.getWorld('w_old'), legData);
    assert.ok(lsA.map.has('bth.worlds.v1') && lsA.map.has('bth.world.w_old'), '遷移不得刪除舊版 bth.* 資料');

    // Case B: newer atw.* must NOT be clobbered by older bth.*
    const newerJson = serialize({ id: 'w_shared', name: 'NewerATW', seed: 99, player: { x: 5, y: 80, z: 5 } });
    const olderJson = serialize({ id: 'w_shared', name: 'OlderBTH', seed: 99, player: { x: 1, y: 70, z: 1 } });
    const lsB = makeMockLS({
      'atw.worlds.v1': JSON.stringify([{ id: 'w_shared', name: 'NewerATW', seedText: 's', updated: 5000, mode: 'survival' }]),
      'atw.world.w_shared': newerJson,
      'bth.worlds.v1': JSON.stringify([{ id: 'w_shared', name: 'OlderBTH', seedText: 's', updated: 1000, mode: 'creative' }]),
      'bth.world.w_shared': olderJson,
    });
    Object.defineProperty(globalThis, 'localStorage', { value: lsB.api, configurable: true });
    const storeB = createWorldStorage();
    assert.equal(storeB.readIndex()[0].name, 'NewerATW');
    assert.equal(storeB.getWorld('w_shared'), newerJson);

    // Case C: QuotaExceededError during migration must not crash or delete bth.*
    const lsC = makeMockLS({
      'bth.worlds.v1': JSON.stringify([{ id: 'w_old', name: 'Old', seedText: 's', updated: 1000, mode: 'creative' }]),
      'bth.world.w_old': legData,
    }, true);
    Object.defineProperty(globalThis, 'localStorage', { value: lsC.api, configurable: true });
    assert.doesNotThrow(() => createWorldStorage());
    assert.ok(lsC.map.has('bth.world.w_old'));
  } finally {
    if (origDesc) Object.defineProperty(globalThis, 'localStorage', origDesc);
    else delete globalThis.localStorage;
  }
});

test('Phase 19 worldDifficulty 與 chunkEntities 經 v2 存檔完整序列化與還原', () => {
  const chunkEntities = {
    'overworld:0,0': [
      { id: 1, type: 'camel', x: 5.5, y: 65, z: 6.5, tamed: true, saddlebag: [{ id: 3, count: 12 }, ...Array(17).fill(null)] },
      { id: 2, type: 'stag', x: 9.2, y: 65, z: 3.1, tamed: false, baby: true, scale: 0.55 },
    ],
  };
  const json = serialize({
    id: 'w_m5',
    name: '生物存檔',
    seed: 777,
    mode: 'survival',
    worldDifficulty: 'hardcore',
    chunkEntities,
    player: { x: 4, y: 65, z: 4 },
  });
  const res = deserialize(json);
  assert.equal(res.ok, true);
  assert.equal(res.data.worldDifficulty, 'hardcore');
  assert.ok(Array.isArray(res.data.chunkEntities?.['overworld:0,0']));
  assert.equal(res.data.chunkEntities['overworld:0,0'].length, 2);
  assert.equal(res.data.chunkEntities['overworld:0,0'][0].tamed, true);
  assert.equal(res.data.chunkEntities['overworld:0,0'][0].saddlebag[0].count, 12);
});
