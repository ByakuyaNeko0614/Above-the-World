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
    world: w,
    waypoints: [{ id: 'wp_home', name: '海岸基地', x: 12.5, y: 38, z: -4.2, color: '#8ad8ff' }],
  });

  const res = deserialize(json);
  assert.equal(res.ok, true);
  assert.equal(res.data.name, '測試世界');
  assert.equal(res.data.player.x, 3.5);
  assert.equal(res.data.time, 0.25);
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
