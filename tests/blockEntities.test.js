import test from 'node:test';
import assert from 'node:assert/strict';
import { entityKey, BlockEntityStore } from '../src/blockEntities.js';

test('BlockEntityStore 支援 CRUD、區塊查詢、深拷貝隔離與容錯載入', () => {
  const s = new BlockEntityStore();
  assert.equal(entityKey('overworld', 3, 70, -2), 'overworld:3,70,-2');

  const item = { type: 'chest', slots: [{ id: 1, count: 12 }] };
  assert.equal(s.set('overworld', 3, 70, -2, item), true);
  assert.equal(s.set('overworld', 17, 70, -2, { type: 'sign', lines: ['Hello'] }), true);
  assert.equal(s.set('aetheris', 3, 70, -2, { type: 'altar', charge: 5 }), true);

  // 外部物件修改不應汙染 store 內部狀態
  item.slots[0].count = 99;
  assert.equal(s.get('overworld', 3, 70, -2).slots[0].count, 12);

  assert.equal(s.size, 3);
  const inChunk0 = s.forChunk('overworld', 0, -1);
  assert.equal(inChunk0.length, 1);
  assert.equal(inChunk0[0].entry.type, 'chest');

  // 非法資料拒絕寫入
  assert.equal(s.set('', 0, 1, 0, { type: 'chest' }), false);
  assert.equal(s.set('overworld', 0.5, 1, 0, { type: 'chest' }), false);
  assert.equal(s.set('overworld', 0, 1, 0, { type: '' }), false);

  const json = s.toJSON();
  const restored = BlockEntityStore.fromJSON({
    ...json,
    'bad_key': { type: 'chest' },
    'overworld:1,2,3': { missingType: true },
  });
  assert.equal(restored.size, 3);
  assert.deepEqual(restored.get('aetheris', 3, 70, -2), { type: 'altar', charge: 5 });

  assert.equal(restored.delete('overworld', 17, 70, -2), true);
  assert.equal(restored.size, 2);
});
