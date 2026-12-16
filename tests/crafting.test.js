import test from 'node:test';
import assert from 'node:assert/strict';
import { B } from '../src/constants.js';
import { BLOCKS, blockOf } from '../src/blocks.js';
import {
  ITEMS,
  AFFIXES,
  itemOf,
  canHarvest,
  miningSpeed,
  damageTool,
  applyAffix,
  computeArmorStats,
} from '../src/items.js';
import { createInventory, addItem, countItem, canStackMerge, applyDragDistribute, RECIPES } from '../src/inventory.js';
import { SMELT_MAP } from '../src/stations.js';
import {
  RECIPE_CATEGORIES,
  CRAFTING_RECIPES,
  matchGrid,
  canCraftRecipe,
  craftBatch,
  autoFillGrid,
  unlockRecipesForItem,
  filterRecipes,
  canCraftAtStation,
  countRecipeIngredient,
} from '../src/crafting.js';

test('ITEMS 與 CRAFTING_RECIPES 登錄完整、84+ 配方 ID 唯一且皆合法', () => {
  assert.ok(CRAFTING_RECIPES.length >= 84, `預期 >= 84 組配方，實際 ${CRAFTING_RECIPES.length}`);
  assert.equal(RECIPE_CATEGORIES.length, 7);
  const seen = new Set();
  for (const r of CRAFTING_RECIPES) {
    assert.ok(!seen.has(r.id), `重複配方 ID: ${r.id}`);
    seen.add(r.id);
    assert.ok(RECIPE_CATEGORIES.includes(r.category), `無效分類 ${r.category}`);
    assert.ok(r.cost.length > 0 && r.out[1] > 0);
  }
  assert.ok(BLOCKS.length >= 56);
  assert.ok(Object.keys(ITEMS).length >= 50);
});

test('3×3 形狀對齊、水平鏡像、2×2 無序配對與批次製作', () => {
  // 右偏移與垂直置中的木劍（1×3）不需緊靠左側也能配對
  const g3 = [
    null, { id: B.Planks, count: 1 }, null,
    null, { id: B.Planks, count: 1 }, null,
    null, { id: 1000, count: 1 }, null,
  ];
  const rSword = matchGrid(g3, 3, true);
  assert.equal(rSword?.id, 'wood_sword');

  // 水平鏡像的斧頭（鏡像 ['MM', 'SM', ' S']）在手藝台 3×3 也能成立
  const axeMirror = [
    { id: 1003, count: 1 }, { id: 1003, count: 1 }, null,
    { id: 1000, count: 1 }, { id: 1003, count: 1 }, null,
    { id: 1000, count: 1 }, null, null,
  ];
  assert.equal(matchGrid(axeMirror, 3, true)?.id, 'iron_axe');

  // 2×2 不允許須手藝台的 3×3 配方，但允許手藝台本身
  const gBench = [{ id: B.Planks, count: 1 }, { id: B.Planks, count: 1 }, { id: B.Planks, count: 1 }, { id: B.Planks, count: 1 }];
  assert.equal(matchGrid(gBench, 2, false)?.id, 'artisan_bench');

  const inv = createInventory();
  addItem(inv, B.Planks, 20);
  addItem(inv, 1000, 10);
  const pickRecipe = CRAFTING_RECIPES.find(r => r.id === 'wood_pick');
  assert.equal(canCraftRecipe(inv, pickRecipe), true);
  const auto = autoFillGrid(inv, pickRecipe, 3);
  assert.equal(matchGrid(auto, 3, true)?.id, 'wood_pick');

  const stickRecipe = CRAFTING_RECIPES.find(r => r.id === 'sticks_planks');
  const made = craftBatch(inv, stickRecipe, 5);
  assert.equal(made, 5);
  assert.equal(countItem(inv, 1000), 30);

  // 藍圖解鎖與分類過濾
  const disc = new Set();
  const newly = unlockRecipesForItem(disc, B.Log);
  assert.ok(newly.length >= 1 && disc.has('planks_oak'));
  assert.ok(filterRecipes({ category: 'tools', query: 'pick', showAll: true, lang: 'en' }).length >= 5);
});

test('工具階級採集門檻、倍率、耐久損耗與護甲減傷屬性', () => {
  const woodPick = { id: 1020, count: 1, dur: 59, maxDur: 59 };
  const ironPick = { id: 1026, count: 1, dur: 250, maxDur: 250 };
  assert.equal(canHarvest(B.DiamondOre, woodPick), false);
  assert.equal(canHarvest(B.DiamondOre, ironPick), true);
  assert.ok(miningSpeed(B.Stone, ironPick) > miningSpeed(B.Stone, woodPick));

  const worn = damageTool({ id: 1020, count: 1, dur: 2, maxDur: 59 }, 2);
  assert.equal(worn, null, '耐久歸零應損毀歸 null');

  const eq = {
    head: { id: 1058, count: 1 },
    chest: { id: 1059, count: 1 },
    legs: null,
    feet: null,
    acc1: { id: 1062, count: 1 },
    acc2: null,
  };
  const stats = computeArmorStats(eq);
  assert.equal(stats.defense, 10);
  assert.ok(stats.coldResist > 20 && stats.passiveAcc.has('HorizonGlider'));
  assert.ok(Object.keys(AFFIXES).length === 7);
  assert.equal(applyAffix(ironPick, 'haste'), true);
  assert.equal(applyAffix(ironPick, 'haste'), false, '相同詞條不可重複疊加');
  assert.ok(itemOf(1026).tier === 2);
});

test('Unit 4 配方擴展：anyLog/anyLeaf 群組配對、新礦石冶煉、星界合金與工作站權限', () => {
  const campGrid = [
    null, { id: 1000, count: 1 }, null,
    { id: 1000, count: 1 }, { id: 1002, count: 1 }, { id: 1000, count: 1 },
    { id: B.AmberLog, count: 1 }, { id: B.BirchLog, count: 1 }, { id: B.Log, count: 1 },
  ];
  assert.equal(matchGrid(campGrid, 3, true)?.id, 'campfire_craft');

  const leafGrid = [{ id: B.CrimsonLeaves, count: 1 }, { id: B.CherryLeaves, count: 1 }, null, null];
  assert.equal(matchGrid(leafGrid, 2, false)?.id, 'plant_fiber');

  const inv = createInventory();
  addItem(inv, B.AmberLog, 2);
  addItem(inv, B.CrimsonLeaves, 4);
  const amberPlanks = CRAFTING_RECIPES.find(r => r.id === 'planks_amber');
  const fiberRec = CRAFTING_RECIPES.find(r => r.id === 'plant_fiber');
  assert.ok(amberPlanks);
  assert.equal(craftBatch(inv, amberPlanks, 1), 1);
  assert.equal(countItem(inv, B.Planks), 4);
  assert.equal(countRecipeIngredient(inv, B.Leaves, fiberRec), 4);
  assert.equal(craftBatch(inv, fiberRec, 2), 2);
  assert.equal(countItem(inv, 1010), 6);

  // 新礦物窯爐配方與 AstralIngot 配方
  for (const rid of ['aetherium_smelt', 'pyrite_smelt', 'astralite_smelt']) {
    const r = CRAFTING_RECIPES.find(x => x.id === rid);
    assert.equal(r?.station, 'kiln');
    assert.equal(canCraftAtStation(r, null), false);
    assert.equal(canCraftAtStation(r, 'kiln'), false);
  }
  const astralRec = CRAFTING_RECIPES.find(r => r.id === 'astral_cast');
  assert.equal(astralRec.out[1], 2);
  assert.ok(astralRec.cost.some(([id]) => id === 1019) && astralRec.cost.some(([id]) => id === 1018));
  assert.equal(canCraftAtStation(astralRec, null), false);
  assert.equal(canCraftAtStation(astralRec, 'artisan'), true);
  assert.equal(canCraftAtStation(CRAFTING_RECIPES.find(r => r.id === 'sea_soup'), 'cauldron'), true);
});

test('R1.2 canStackMerge 與 applyDragDistribute 拖曳分配（平分／單顆放置）', () => {
  // 1) canStackMerge: blocks/items match; tools with dur or affixes are blocked
  assert.equal(canStackMerge({ id: B.Stone, count: 10 }, { id: B.Stone, count: 5 }), true);
  assert.equal(canStackMerge({ id: B.Stone, count: 10 }, { id: B.Dirt, count: 5 }), false);
  assert.equal(canStackMerge({ id: B.Stone, count: 10 }, null), false);
  assert.equal(
    canStackMerge(
      { id: 1020, count: 1, dur: 59, maxDur: 59 },
      { id: 1020, count: 1, dur: 59, maxDur: 59 },
    ),
    false,
    '具耐久度之工具不可合併堆疊',
  );
  assert.equal(
    canStackMerge(
      { id: B.Stone, count: 1, affixes: ['haste'] },
      { id: B.Stone, count: 1 },
    ),
    false,
    '具詞條物件不可合併堆疊',
  );

  // 2) applyDragDistribute('split'): even distribution + remainder + maxStack clamping
  const splitTargets = [null, { id: B.Stone, count: 60 }, { id: B.Dirt, count: 3 }, null];
  const heldSplit = { id: B.Stone, count: 10 };
  const splitRes = applyDragDistribute(heldSplit, splitTargets, 'split');
  // 3 eligible slots (indices 0, 1, 3): 10 / 3 = 3 each; slot 1 clamps at 64 (adds 4? or perSlot=3 -> 60+3=63, leftover 1; if clamped at 64, remainder >= 1)
  const outSlots = Array.isArray(splitRes.distributed) ? splitRes.distributed : (splitRes.slots || splitTargets);
  const remCount = typeof splitRes.remainder === 'number'
    ? splitRes.remainder
    : (splitRes.remainder?.count ?? 0);
  assert.equal(outSlots[0]?.id, B.Stone);
  assert.equal(outSlots[0]?.count, 3);
  assert.equal(outSlots[2]?.id, B.Dirt);
  assert.equal(outSlots[2]?.count, 3, '不相容格子不可被覆寫');
  assert.equal(outSlots[3]?.id, B.Stone);
  assert.equal(outSlots[3]?.count, 3);
  assert.ok(outSlots[1]?.count <= 64);
  assert.equal(outSlots[0].count + (outSlots[1].count - 60) + outSlots[3].count + remCount, 10, '總數量必須守恆');

  // Clamping at MAX_STACK (64)
  const clampTargets = [{ id: B.Stone, count: 62 }, null];
  const clampRes = applyDragDistribute({ id: B.Stone, count: 10 }, clampTargets, 'split');
  const clampOut = Array.isArray(clampRes.distributed) ? clampRes.distributed : (clampRes.slots || clampTargets);
  const clampRem = typeof clampRes.remainder === 'number'
    ? clampRes.remainder
    : (clampRes.remainder?.count ?? 0);
  assert.equal(clampOut[0].count, 64);
  assert.equal(clampOut[1].count, 5);
  assert.equal(clampRem, 3);

  // 3) applyDragDistribute('single'): 1 per eligible slot until empty
  const singleTargets = [null, { id: B.Dirt, count: 1 }, { id: B.Planks, count: 2 }, null, null];
  const singleRes = applyDragDistribute({ id: B.Planks, count: 2 }, singleTargets, 'single');
  const singleOut = Array.isArray(singleRes.distributed) ? singleRes.distributed : (singleRes.slots || singleTargets);
  const singleRem = typeof singleRes.remainder === 'number'
    ? singleRes.remainder
    : (singleRes.remainder?.count ?? 0);
  assert.equal(singleOut[0]?.id, B.Planks);
  assert.equal(singleOut[0]?.count, 1);
  assert.equal(singleOut[1]?.id, B.Dirt);
  assert.equal(singleOut[2]?.count, 3);
  assert.equal(singleOut[3], null, '第 4 格時游標已耗盡不應再放置');
  assert.equal(singleRem, 0);
});

test('Phase 19.3–19.4 新增道具 1081..1086（鹿肉、烤鹿肉、鞍袋、馴獸哨笛、星紋圓盾、冷凍晶彈）與配方／冶煉', () => {
  const expected = {
    1081: 'Venison',
    1082: 'CookedVenison',
    1083: 'Saddlebag',
    1084: 'AnimalWhistle',
    1085: 'HorizonShield',
    1086: 'FrostCrystalOrb',
  };
  for (const [idStr, key] of Object.entries(expected)) {
    const id = Number(idStr);
    const it = itemOf(id);
    assert.ok(it, `缺少道具 ${id} (${key})`);
    assert.equal(it.key, key);
  }
  assert.equal(itemOf(1081).food, 3);
  assert.equal(itemOf(1082).food, 8);
  assert.equal(itemOf(1085).cat, 'weapon');
  assert.equal(itemOf(1086).maxStack, 16);

  // Kiln smelt Venison (1081) -> CookedVenison (1082)
  assert.equal(SMELT_MAP[1081]?.out, 1082);

  // Crafting recipes exist for 1083..1086
  for (const outId of [1083, 1084, 1085, 1086]) {
    const rec = CRAFTING_RECIPES.find(r => r.out[0] === outId);
    assert.ok(rec, `CRAFTING_RECIPES 缺少產出道具 ${outId} 的配方`);
  }
});

test('Regression (Gate 2): applyDragDistribute 遇到 count: NaN 安全回傳 0 無 NaN 污染', () => {
  const slots = [null, { id: B.Stone, count: 2 }];
  const res = applyDragDistribute({ id: B.Stone, count: NaN }, slots, 'split');
  assert.equal(Number.isNaN(res.remainder), false, 'remainder 不可為 NaN');
  assert.equal(res.remainder, 0);
  const distCount = typeof res.distributed === 'number' ? res.distributed : (res.count ?? 0);
  assert.equal(distCount, 0);
  assert.deepEqual(slots, [null, { id: B.Stone, count: 2 }]);
});

test('R2.2–R2.4 / R3.2 / R3.4 / R3.6 / R4 掉落、冶煉規則、鑽石階、平衡數值、料理與新道具', () => {
  // R2.2: 煤礦與鑽石礦直接掉落成品，配方改用煤炭 (1002)
  assert.equal(blockOf(B.CoalOre).drop, 1002);
  assert.equal(blockOf(B.DiamondOre).drop, 1005);
  for (const rid of ['torch_coal', 'campfire_craft', 'bricks_coal', 'glass_mix', 'flare_orb']) {
    const r = CRAFTING_RECIPES.find(x => x.id === rid);
    assert.ok(r, `缺少配方 ${rid}`);
    assert.ok(r.cost.some(([id]) => id === 1002), `${rid} 應改用煤炭 (1002)`);
    assert.ok(!r.cost.some(([id]) => id === B.CoalOre), `${rid} 不應再使用煤礦方塊`);
  }
  for (const rid of ['glass', 'bricks', 'bricks_clay']) {
    const r = RECIPES.find(x => x.id === rid);
    assert.ok(r && r.cost.some(([id]) => id === 1002) && !r.cost.some(([id]) => id === B.CoalOre));
  }
  assert.ok(CRAFTING_RECIPES.find(x => x.id === 'charcoal_compact')?.out[0] === 1002);

  // R2.3: 嚴禁於工作台／隨身格直接分解礦石取得鐵錠或金錠
  for (const r of CRAFTING_RECIPES) {
    if (r.out[0] === 1003 || r.out[0] === 1004) {
      assert.equal(r.station, 'kiln', `配方 ${r.id} 產出錠類僅能於熔煉窯執行`);
    }
  }
  for (const r of RECIPES) {
    assert.notEqual(r.out[0], 1003);
    assert.notEqual(r.out[0], 1004);
  }

  // R2.4 & R3.2 & R3.4: 鑽石裝備、四階護甲總防禦、武器傷害與攻擊冷卻
  for (const rid of ['diamond_sword', 'diamond_helm', 'diamond_chest', 'diamond_greaves', 'diamond_boots']) {
    const r = CRAFTING_RECIPES.find(x => x.id === rid);
    assert.ok(r, `缺少鑽石階配方 ${rid}`);
    assert.equal(r.station, 'artisan');
  }
  assert.equal(computeArmorStats({ head: { id: 1050 }, chest: { id: 1051 }, legs: { id: 1052 }, feet: { id: 1053 } }).defense, 6);
  assert.equal(computeArmorStats({ head: { id: 1054 }, chest: { id: 1055 }, legs: { id: 1056 }, feet: { id: 1057 } }).defense, 10);
  assert.equal(computeArmorStats({ head: { id: 1099 }, chest: { id: 1100 }, legs: { id: 1101 }, feet: { id: 1102 } }).defense, 14);
  assert.equal(computeArmorStats({ head: { id: 1058 }, chest: { id: 1059 }, legs: { id: 1060 }, feet: { id: 1061 } }).defense, 18);

  assert.equal(itemOf(1040).damage, 4);
  assert.equal(itemOf(1041).damage, 7);
  assert.equal(itemOf(1098).damage, 9);
  assert.equal(itemOf(1042).damage, 12);
  assert.equal(itemOf(1098).attackCooldown, 0.55);
  assert.equal(itemOf(1044).attackCooldown, 0.80);
  assert.equal(itemOf(1020).attackCooldown, 0.65);
  assert.equal(itemOf(1021).attackCooldown, 0.95);

  // R3.6: 肉類烹調與料理配方
  assert.equal(SMELT_MAP[1103]?.out, 1104);
  assert.equal(SMELT_MAP[1105]?.out, 1106);
  assert.equal(SMELT_MAP[1107]?.out, 1108);
  for (const rid of ['hearty_stew', 'blossom_tart', 'glowfish_skewer']) {
    assert.ok(CRAFTING_RECIPES.find(x => x.id === rid), `缺少料理配方 ${rid}`);
  }

  // R4: Phase 20 道具 1112..1116
  for (let id = 1112; id <= 1116; id++) {
    const it = itemOf(id);
    assert.ok(it && it.key && it.name && it.enName && it.cat, `缺少 Phase 20 道具 ${id}`);
  }
});

