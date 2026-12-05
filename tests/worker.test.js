import test from 'node:test';
import assert from 'node:assert/strict';
import { bundle, buildHtml } from '../tools/build.mjs';

test('worker.js 可獨立打包且無語法錯誤', () => {
  const { js, order } = bundle('worker.js');
  assert.equal(order.at(-1), 'worker.js');
  assert.ok(!order.includes('game.js'));
  assert.ok(!order.includes('renderer.js'));
  assert.ok(!/^\s*(import|export)\s/m.test(js));
});

test('buildHtml 內嵌 __BTH_WORKER_SRC__', () => {
  const { html } = buildHtml();
  assert.ok(html.includes('__BTH_WORKER_SRC__'));
  assert.ok(!html.includes('type="module"'));
});
