import test from 'node:test';
import assert from 'node:assert/strict';
import { serialize, deserialize, validate, SAVE_FORMAT, SAVE_VERSION } from '../src/save.js';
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
