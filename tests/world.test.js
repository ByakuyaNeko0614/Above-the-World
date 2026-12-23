import test from 'node:test';
import assert from 'node:assert/strict';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { B, HEIGHT } from '../src/constants.js';

const make = () => {
  const w = new World(seedOf('t'));
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) w.load(dx, dz);
  w.dirty.clear();
  return w;
};

test('set / get', () => {
  const w = make();
  const y = HEIGHT - 10;
  assert.equal(w.set(3, y, 3, B.Stone), true);
  assert.equal(w.get(3, y, 3), B.Stone);
  assert.equal(w.set(3, y, 3, B.Stone), false, '相同方塊不算修改');
  assert.equal(w.editCount, 1);
  assert.equal(w.set(3, 0, 3, B.Air), false, '最底層不可修改');
  assert.equal(w.set(3, HEIGHT, 3, B.Stone), false, '超過高度');
  assert.equal(w.set(3, y, 3, 999), false, '未知方塊');
  assert.equal(w.set(500, y, 3, B.Stone), false, '未載入區塊');
});

test('editLimit', () => {
  const w = make();
  const y = HEIGHT - 10;
  w.editLimit = 2;
  assert.equal(w.set(1, y, 1, B.Stone), true);
  assert.equal(w.set(2, y, 1, B.Stone), true);
  assert.equal(w.set(3, y, 1, B.Stone), false);
  assert.equal(w.set(1, y, 1, B.Dirt), true, '已修改過的格子可再修改');
});

test('區塊邊界修改會標記鄰區塊 dirty', () => {
  const w = make();
  const y = HEIGHT - 10;
  w.set(0, y, 5, B.Stone);
  assert.ok(w.dirty.has('0,0') && w.dirty.has('-1,0'));
  assert.ok(!w.dirty.has('1,0'));
  w.dirty.clear();
  w.set(15, y, 15, B.Stone);
  assert.ok(w.dirty.has('0,0') && w.dirty.has('1,0') && w.dirty.has('0,1'));
  w.dirty.clear();
  w.set(5, y, 5, B.Stone);
  assert.deepEqual([...w.dirty], ['0,0']);
});

test('unload 後 reload 保留修改', () => {
  const w = make();
  const y = HEIGHT - 10;
  w.set(4, y, 4, B.Wood);
  w.unload(0, 0);
  assert.equal(w.get(4, y, 4, -1), -1);
  w.load(0, 0);
  assert.equal(w.get(4, y, 4), B.Wood);
});

test('target 依距離排序且包含中心', () => {
  const w = new World(1), t = w.target(0, 0, 2);
  assert.equal(t.length, 25);
  assert.deepEqual([t[0].cx, t[0].cz], [0, 0]);
  for (let i = 1; i < t.length; i++) assert.ok(t[i - 1].d <= t[i].d);
});

test('多維度切換隔離區塊與修改紀錄，且支援延遲 meta／light 資料層', () => {
  const w = new World(seedOf('multi-dim'));
  w.load(0, 0);
  const y = HEIGHT - 12;
  assert.equal(w.activeDim, 'overworld');
  assert.equal(w.set(2, y, 2, B.Bricks), true);
  assert.equal(w.getMeta(2, y, 2), 0);
  assert.equal(w.setMeta(2, y, 2, 0x25), true);
  assert.equal(w.getMeta(2, y, 2), 0x25);
  assert.equal(w.getLight(2, y, 2), 0xf000);
  assert.equal(w.setLight(2, y, 2, 0x3abc), true);
  assert.equal(w.getLight(2, y, 2), 0x3abc);

  // 切換至異界維度不應影響主世界
  assert.equal(w.setDimension('aetheris'), 'aetheris');
  assert.equal(w.chunks.size, 0);
  w.load(0, 0);
  assert.notEqual(w.get(2, y, 2), B.Bricks);
  assert.equal(w.getMeta(2, y, 2), 0);
  assert.equal(w.set(4, y, 4, B.GlowCrystal), true);

  // 切回主世界所有資料完整存在
  w.setDimension('overworld');
  assert.equal(w.get(2, y, 2), B.Bricks);
  assert.equal(w.getMeta(2, y, 2), 0x25);
  w.unload(0, 0);
  w.load(0, 0);
  assert.equal(w.getMeta(2, y, 2), 0x25);
});

test('setOrRecord 與 setMetaOrRecord 在未載入區塊寫入並在載入後還原', () => {
  const w = new World(seedOf('write-through'));
  const y = HEIGHT - 15;
  assert.equal(w.chunks.has('2,-1'), false);
  assert.equal(w.setOrRecord(35, y, -12, B.Bricks), true);
  assert.equal(w.setMetaOrRecord(35, y, -12, 0x13), true);
  assert.equal(w.editCount, 1);

  w.load(2, -1);
  assert.equal(w.get(35, y, -12), B.Bricks);
  assert.equal(w.getMeta(35, y, -12), 0x13);

  assert.equal(w.setOrRecord(35, 0, -12, B.Air), false, '最底層基岩不可寫入');
  assert.equal(w.setOrRecord(35, y, -12, 999), false, '無效方塊 ID 不可寫入');
});
