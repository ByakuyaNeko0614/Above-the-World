import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE, index } from '../src/constants.js';

test('worker runtime：reset、非載入區塊 write-through edit/meta、build 傳輸與 144 LRU 上限', async () => {
  const prevSelf = globalThis.self;
  const posted = [];
  const selfMock = {
    onmessage: null,
    postMessage(msg, transfer) {
      posted.push({ msg, transfer });
    },
  };
  globalThis.self = selfMock;

  try {
    const { MAX_WORKER_CHUNKS } = await import('../src/worker.js');
    assert.equal(MAX_WORKER_CHUNKS, 144);
    assert.equal(typeof selfMock.onmessage, 'function');

    selfMock.onmessage({
      data: {
        type: 'reset',
        seed: 2026,
        activeDim: 'overworld',
        dimensions: {},
      },
    });

    // 對尚未載入的遠方區塊 (10, 10) 送出 edit 與 meta，不應提前觸發載入
    const wx = 10 * SIZE + 3;
    const wz = 10 * SIZE + 4;
    selfMock.onmessage({ data: { type: 'edit', dim: 'overworld', x: wx, y: 72, z: wz, b: B.GlowCrystal } });
    selfMock.onmessage({ data: { type: 'meta', dim: 'overworld', x: wx, y: 72, z: wz, v: 5 } });

    selfMock.onmessage({ data: { type: 'build', genId: 1, dim: 'overworld', cx: 10, cz: 10 } });
    assert.equal(posted.length, 1);
    const built = posted[0].msg;
    assert.equal(built.type, 'built');
    assert.equal(built.cx, 10);
    assert.equal(built.cz, 10);
    assert.equal(built.blocks[index(3, 72, 4)], B.GlowCrystal, '未載入區塊的 write-through edit 應於後續 build 套用');
    assert.ok(Array.isArray(posted[0].transfer) && posted[0].transfer.length === 12);

    // 建置超過 MAX_WORKER_CHUNKS 個區塊不應溢位或崩潰（LRU 回收維持常數記憶體）
    for (let i = 0; i < 40; i++) {
      selfMock.onmessage({ data: { type: 'build', genId: 1, dim: 'overworld', cx: 30 + i * 2, cz: 0 } });
    }
    assert.equal(posted.length, 41);
  } finally {
    if (prevSelf === undefined) delete globalThis.self;
    else globalThis.self = prevSelf;
  }
});
