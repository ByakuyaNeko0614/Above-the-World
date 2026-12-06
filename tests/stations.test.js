import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE, HEIGHT, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { serialize, deserialize } from '../src/save.js';
import { createInventory, addItem, countItem } from '../src/inventory.js';
import { Player, collides, stepPhysiology } from '../src/physics.js';
import {
  CHEST_SIZE,
  ensureKilnEntity,
  stepKilns,
  infuseToolWithAffix,
  brewAlchemyRecipe,
  ensureChestEntity,
  quickTransferSlot,
  sortChestSlots,
  setSignLines,
  getSignLines,
  SMELT_MAP,
  FUEL_BURN,
  computeAstrolabeClue,
} from '../src/stations.js';

test('風箱熔煉窯背景熔煉消耗燃料並正確產出精鐵錠', () => {
  const w = new World(7);
  const kiln = ensureKilnEntity(w.blockEntities, 'overworld', 2, 70, 3);
  kiln.input = { id: B.IronOre, count: 2 };
  kiln.fuel = { id: 1002, count: 1 };
  w.blockEntities.set('overworld', 2, 70, 3, kiln);

  for (let i = 0; i < 10; i++) stepKilns(w.blockEntities, 1.0);
  const after = w.blockEntities.get('overworld', 2, 70, 3);
  assert.equal(after.input, null);
  assert.equal(after.fuel, null);
  assert.deepEqual(after.output, { id: 1003, count: 2 });
});

test('晶石共鳴台定點附魔詞條與煉金營火鍋調劑', () => {
  const inv = createInventory();
  addItem(inv, 1026, 1); // IronPickaxe
  addItem(inv, 1006, 4); // CrystalShard
  addItem(inv, B.GlowCrystal, 1);
  const res = infuseToolWithAffix(inv, 0, 'vein_mine');
  assert.equal(res.ok, true);
  assert.deepEqual(inv[0].affixes, ['vein_mine']);
  assert.equal(countItem(inv, B.GlowCrystal), 0);

  addItem(inv, B.WildFlower, 2);
  addItem(inv, 1006, 1);
  addItem(inv, 1009, 1);
  assert.equal(brewAlchemyRecipe(inv, 'vital_elixir'), true);
  assert.equal(countItem(inv, 1074), 1);

  // 滿包時煉金不可消耗原料（除非某樣原料剛好耗盡騰出空格）
  const fullInv = createInventory();
  for (let i = 0; i < fullInv.length; i++) fullInv[i] = { id: B.Stone, count: 64 };
  fullInv[0] = { id: B.WildFlower, count: 10 };
  fullInv[1] = { id: 1006, count: 5 };
  fullInv[2] = { id: 1009, count: 5 };
  assert.equal(brewAlchemyRecipe(fullInv, 'vital_elixir'), false);
  assert.equal(countItem(fullInv, B.WildFlower), 10);
  assert.equal(countItem(fullInv, 1009), 5);
});

test('儲物箱 27 格讀寫、快速移轉、告示牌 3 行文字經 v2 存檔完整持久化', () => {
  const w = new World(19);
  const chest = ensureChestEntity(w.blockEntities, 'overworld', 4, 65, 6);
  const inv = createInventory();
  addItem(inv, B.DiamondOre, 12);
  addItem(inv, B.Stone, 20);
  assert.equal(quickTransferSlot(inv, 0, chest.slots), true);
  assert.equal(quickTransferSlot(inv, 1, chest.slots), true);
  assert.equal(chest.slots.length, CHEST_SIZE);
  sortChestSlots(chest.slots);
  w.blockEntities.set('overworld', 4, 65, 6, chest);
  setSignLines(w.blockEntities, 'overworld', 5, 65, 6, ['海岸基地', 'Welcome Explorers', '3F Vault']);

  const json = serialize({
    id: 'w_st',
    name: '工藝測試',
    seed: 19,
    hunger: 14,
    temperature: 62,
    survivalDifficulty: 'full',
    player: { x: 4, y: 66, z: 6, yaw: 0, pitch: 0 },
    world: w,
    inventory: inv,
  });
  const parsed = deserialize(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.hunger, 14);
  assert.equal(parsed.data.temperature, 62);
  assert.equal(parsed.data.survivalDifficulty, 'full');
  const w2 = World.fromSave(parsed.data);
  const chest2 = w2.blockEntities.get('overworld', 4, 65, 6);
  assert.equal(chest2.slots[0].count, 20);
  assert.equal(chest2.slots[1].count, 12);
  assert.deepEqual(getSignLines(w2.blockEntities, 'overworld', 5, 65, 6), ['海岸基地', 'Welcome Explorers', '3F Vault']);
});

test('半磚／階梯自動平滑踏上碰撞、木門開關通行與生存生理系統', () => {
  const w = new World(1);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(B.Air);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) c.blocks[index(x, 10, z)] = B.Stone;
  }
  // 在 (6, 11, 5) 放石半磚（高度 0.5）與 (8, 11, 5) 放木門
  c.blocks[index(6, 11, 5)] = B.StoneSlab;
  c.blocks[index(8, 11, 5)] = B.WoodDoor;

  const p = new Player();
  p.pos = { x: 5.2, y: 11, z: 5.5 };
  p.grounded = true;
  assert.equal(p.move(w, 'x', 0.6, true), true);
  assert.ok(p.pos.y > 11.4, '走上半磚應自動平滑抬升不須跳躍');

  // 木門關閉時阻擋，開啟（meta |= 4）後可直接通過
  assert.equal(collides(w, { x: 8.5, y: 11, z: 5.15 }), true);
  w.setMeta(8, 11, 5, 4);
  assert.equal(collides(w, { x: 8.5, y: 11, z: 5.15 }), false);

  // 飽食度衝刺消耗與極端溫度降溫/暖身
  const st = {
    mode: 'survival',
    survivalDifficulty: 'full',
    dead: false,
    health: 20,
    hunger: 20,
    temperature: 50,
    keys: new Set(['KeyW', 'ShiftLeft']),
    mouseHeld: false,
    equipment: { head: { id: 1050, count: 1 } },
  };
  for (let i = 0; i < 20; i++) stepPhysiology(st, 0.5, 'taiga', 0.2, false);
  assert.ok(st.hunger < 20, '衝刺應消耗飽食度');
  assert.ok(st.temperature < 50, '寒帶夜晚應使體溫下降');
});

test('Unit 4 工作站擴展：鑽石礦與琥珀木燃燒、真實星象建築定位', () => {
  assert.equal(SMELT_MAP[B.DiamondOre]?.out, 1005);
  assert.equal(SMELT_MAP[B.AmberLog]?.out, 1001);
  assert.ok(FUEL_BURN[B.AmberLog] > 0 && FUEL_BURN[B.CherryLog] > 0);

  const w = new World(77);
  const kiln = ensureKilnEntity(w.blockEntities, 'overworld', 1, 65, 1);
  kiln.input = { id: B.DiamondOre, count: 1 };
  kiln.fuel = { id: B.AmberLog, count: 1 };
  w.blockEntities.set('overworld', 1, 65, 1, kiln);
  for (let i = 0; i < 7; i++) stepKilns(w.blockEntities, 1.0);
  const res = w.blockEntities.get('overworld', 1, 65, 1);
  assert.equal(res.output?.id, 1005);

  const clueA = computeAstrolabeClue({ x: 0, y: 70, z: 0 }, 20260401, 'en');
  const clueB = computeAstrolabeClue({ x: 0, y: 70, z: 0 }, 20260401, 'en');
  assert.deepEqual(clueA, clueB);
  assert.ok(Number.isFinite(clueA.x) && Number.isFinite(clueA.z) && clueA.type.length > 0);
});

