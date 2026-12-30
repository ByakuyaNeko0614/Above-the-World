import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { Player, fallDamage, blockCollisionBox, stepPhysiology } from '../src/physics.js';
import { meshChunk, POS_QUANT } from '../src/mesh.js';
import { serialize, deserialize } from '../src/save.js';
import {
  INV_SIZE, MAX_STACK, RECIPES,
  createInventory, normalizeInventory, addItem, removeItem, countItem, consumeItems, canCraft, craft,
} from '../src/inventory.js';

test('物品欄堆疊、上限 64 與消耗', () => {
  const inv = createInventory();
  assert.equal(inv.length, INV_SIZE);
  assert.equal(addItem(inv, B.Stone, 50), 0);
  assert.equal(addItem(inv, B.Stone, 30), 0);
  assert.equal(inv[0].count, MAX_STACK);
  assert.equal(inv[1].count, 16);
  assert.equal(countItem(inv, B.Stone), 80);

  assert.equal(removeItem(inv, 1, 16), true);
  assert.equal(inv[1], null);
  assert.equal(removeItem(inv, 0, 100), false);
  assert.equal(consumeItems(inv, [[B.Stone, 20]]), true);
  assert.equal(countItem(inv, B.Stone), 44);
});

test('合成配方與材料不足判定', () => {
  const inv = createInventory();
  const planksRecipe = RECIPES.find(r => r.id === 'planks_oak');
  const glassRecipe = RECIPES.find(r => r.id === 'glass');
  assert.equal(canCraft(inv, planksRecipe), false);

  addItem(inv, B.Log, 2);
  assert.equal(canCraft(inv, planksRecipe), true);
  assert.equal(craft(inv, planksRecipe), true);
  assert.equal(countItem(inv, B.Log), 1);
  assert.equal(countItem(inv, B.Planks), 4);

  addItem(inv, B.Sand, 1);
  assert.equal(canCraft(inv, glassRecipe), false, '缺少煤炭應不可合成');
  addItem(inv, 1002, 1);
  assert.equal(craft(inv, glassRecipe), true);
  assert.equal(countItem(inv, B.Glass), 1);
});

test('摔落傷害計算與 Player 飛行／落地落差', () => {
  assert.equal(fallDamage(3.0), 0);
  assert.equal(fallDamage(3.5), 0);
  assert.equal(fallDamage(4.5), 1);
  assert.equal(fallDamage(8.5), 5);

  const w = new World(1);
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  for (let z = 0; z < SIZE; z++)
    for (let x = 0; x < SIZE; x++)
      for (let y = 0; y <= 10; y++) blocks[index(x, y, z)] = B.Stone;
  w.chunks.set('0,0', { cx: 0, cz: 0, blocks });

  const p = new Player();
  p.pos = { x: 4.5, y: 11, z: 4.5 };
  p.flying = true;
  p.step(w, 0.25, new Set(['Space']));
  assert.ok(p.pos.y > 12, '飛行時 Space 應上升');
  p.flying = false;

  p.pos = { x: 4.5, y: 20, z: 4.5 };
  p.vy = 0;
  let maxFall = 0;
  for (let i = 0; i < 400; i++) {
    p.step(w, 1 / 120, new Set());
    if (p.lastFallDist > maxFall) maxFall = p.lastFallDist;
  }
  assert.equal(p.grounded, true);
  assert.ok(Math.abs(maxFall - 9) < 0.2, `預期落差約 9，實際 ${maxFall}`);
});

test('生存存檔序列化與還原', () => {
  const inv = createInventory();
  addItem(inv, B.Bricks, 12);
  const json = serialize({
    id: 'w_surv',
    name: '生存測試',
    seedText: 'horizon-08',
    seed: 123,
    mode: 'survival',
    gen: 2,
    health: 14,
    spawn: { x: 2.5, y: 40, z: 3.5 },
    player: { x: 5.5, y: 42, z: 6.5, yaw: 0.5, pitch: 0.1 },
    inventory: inv,
  });
  const res = deserialize(json);
  assert.equal(res.ok, true);
  assert.equal(res.data.mode, 'survival');
  assert.equal(res.data.health, 14);
  assert.deepEqual(res.data.spawn, { x: 2.5, y: 40, z: 3.5 });
  const restoredInv = normalizeInventory(res.data.inventory);
  assert.deepEqual(restoredInv[0], { id: B.Bricks, count: 12 });
});

test('Unit 4 多維度生理體溫與四向木門碰撞盒', () => {
  const hotState = {
    mode: 'survival',
    survivalDifficulty: 'full',
    dead: false,
    health: 20,
    hunger: 20,
    temperature: 50,
    keys: new Set(),
    mouseHeld: false,
    equipment: { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null },
  };
  for (let i = 0; i < 15; i++) stepPhysiology(hotState, 1.0, 'plains', 0.8, false, 'pyroclasm');
  assert.ok(hotState.temperature > 70, '熾核地淵應快速升高體溫');

  const coldState = { ...hotState, temperature: 50 };
  for (let i = 0; i < 15; i++) stepPhysiology(coldState, 1.0, 'plains', 0.8, false, 'astral_rift');
  assert.ok(coldState.temperature < 30, '星淵裂境應快速降低體溫');

  assert.deepEqual(blockCollisionBox(B.WoodDoor, 0), [0, 0, 0, 1, 1, 0.25]);
  assert.deepEqual(blockCollisionBox(B.WoodDoor, 1), [0.75, 0, 0, 1, 1, 1]);
  assert.deepEqual(blockCollisionBox(B.WoodDoor, 2), [0, 0, 0.75, 1, 1, 1]);
  assert.deepEqual(blockCollisionBox(B.WoodDoor, 3), [0, 0, 0, 0.25, 1, 1]);
  assert.equal(blockCollisionBox(B.WoodDoor, 5), null);
});

test('R1.5 B.Bed 碰撞箱 [0, 0, 0, 1, 0.56, 1] 與 meshChunk 床鋪幾何生成', () => {
  assert.deepEqual(blockCollisionBox(B.Bed, 0), [0, 0, 0, 1, 0.56, 1]);
  assert.deepEqual(blockCollisionBox(B.Bed, 2), [0, 0, 0, 1, 0.56, 1]);

  const w = new World(77);
  const c = { cx: 0, cz: 0, blocks: new Uint8Array(SIZE * SIZE * HEIGHT) };
  w.chunks.set('0,0', c);
  c.blocks[index(4, 10, 4)] = B.Bed;
  const m = meshChunk(w, c);
  assert.ok(m.opaque.positions.length > 24 * 3, '床鋪應生成複合幾何（木框＋床墊＋枕頭）');
  assert.equal(m.water.indices.length, 0);
  let maxY = -Infinity;
  let minY = Infinity;
  for (let i = 1; i < m.opaque.positions.length; i += 3) {
    maxY = Math.max(maxY, m.opaque.positions[i]);
    minY = Math.min(minY, m.opaque.positions[i]);
  }
  assert.ok(minY >= 10 * POS_QUANT && maxY <= Math.ceil(10.7 * POS_QUANT), `床鋪高度應介於 10.0..10.7，實際 ${minY / POS_QUANT}..${maxY / POS_QUANT}`);
});

