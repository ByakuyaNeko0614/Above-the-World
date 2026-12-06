import test from 'node:test';
import assert from 'node:assert/strict';
import { B } from '../src/constants.js';
import { BLOCKS } from '../src/blocks.js';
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
import { createInventory, addItem, countItem } from '../src/inventory.js';
import {
  RECIPE_CATEGORIES,
  CRAFTING_RECIPES,
  matchGrid,
  canCraftRecipe,
  craftBatch,
  autoFillGrid,
  unlockRecipesForItem,
  filterRecipes,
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
  assert.equal(stats.defense, 13);
  assert.ok(stats.coldResist > 20 && stats.passiveAcc.has('HorizonGlider'));
  assert.ok(Object.keys(AFFIXES).length === 7);
  assert.equal(applyAffix(ironPick, 'haste'), true);
  assert.equal(applyAffix(ironPick, 'haste'), false, '相同詞條不可重複疊加');
  assert.ok(itemOf(1026).tier === 2);
});
