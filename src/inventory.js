// 物品欄與合成系統（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { blockOf } from './blocks.js';

export const INV_SIZE = 36;
export const MAX_STACK = 64;

export const RECIPES = Object.freeze([
  Object.freeze({ id: 'planks_oak',     name: '木板 ×4（原木）',     out: [B.Planks, 4],     cost: [[B.Log, 1]] }),
  Object.freeze({ id: 'planks_spruce',  name: '木板 ×4（雲杉原木）', out: [B.Planks, 4],     cost: [[B.SpruceLog, 1]] }),
  Object.freeze({ id: 'planks_jungle',  name: '木板 ×4（叢林原木）', out: [B.Planks, 4],     cost: [[B.JungleLog, 1]] }),
  Object.freeze({ id: 'planks_birch',   name: '木板 ×4（樺木原木）', out: [B.Planks, 4],     cost: [[B.BirchLog, 1]] }),
  Object.freeze({ id: 'planks_cherry',  name: '木板 ×4（櫻花原木）', out: [B.Planks, 4],     cost: [[B.CherryLog, 1]] }),
  Object.freeze({ id: 'sandstone',      name: '砂岩 ×1',             out: [B.Sandstone, 1],  cost: [[B.Sand, 4]] }),
  Object.freeze({ id: 'glass',          name: '玻璃 ×1',             out: [B.Glass, 1],      cost: [[B.Sand, 1], [B.CoalOre, 1]] }),
  Object.freeze({ id: 'bricks',         name: '紅磚 ×1',             out: [B.Bricks, 1],     cost: [[B.Dirt, 2], [B.CoalOre, 1]] }),
  Object.freeze({ id: 'bricks_clay',    name: '紅磚 ×2（黏土）',     out: [B.Bricks, 2],     cost: [[B.Clay, 2], [B.CoalOre, 1]] }),
  Object.freeze({ id: 'terracotta_clay',name: '陶瓦 ×4',             out: [B.Terracotta, 4], cost: [[B.Clay, 2], [B.RedSand, 2]] }),
  Object.freeze({ id: 'stone',          name: '石頭 ×2',             out: [B.Stone, 2],      cost: [[B.Cobblestone, 4]] }),
  Object.freeze({ id: 'sand_gravel',   name: '沙子 ×1',             out: [B.Sand, 1],      cost: [[B.Gravel, 2]] }),
  Object.freeze({ id: 'ice_snow',      name: '冰 ×1',               out: [B.Ice, 1],       cost: [[B.Snow, 4]] }),
]);

export function createInventory() {
  return Array(INV_SIZE).fill(null);
}

export function normalizeInventory(raw) {
  const out = createInventory();
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < INV_SIZE && i < raw.length; i++) {
    const s = raw[i];
    if (s && Number.isInteger(s.id) && blockOf(s.id).placeable && Number.isInteger(s.count) && s.count > 0) {
      out[i] = { id: s.id, count: Math.min(MAX_STACK, s.count) };
    }
  }
  return out;
}

export function addItem(inv, id, count = 1) {
  if (!id || count <= 0 || !blockOf(id).placeable) return count;
  let rem = count;
  for (let i = 0; i < inv.length && rem > 0; i++) {
    const s = inv[i];
    if (s && s.id === id && s.count < MAX_STACK) {
      const add = Math.min(rem, MAX_STACK - s.count);
      s.count += add;
      rem -= add;
    }
  }
  for (let i = 0; i < inv.length && rem > 0; i++) {
    if (!inv[i]) {
      const add = Math.min(rem, MAX_STACK);
      inv[i] = { id, count: add };
      rem -= add;
    }
  }
  return rem;
}

export function removeItem(inv, slotIndex, count = 1) {
  const s = inv[slotIndex];
  if (!s || count <= 0 || s.count < count) return false;
  s.count -= count;
  if (s.count <= 0) inv[slotIndex] = null;
  return true;
}

export function countItem(inv, id) {
  let total = 0;
  for (const s of inv) if (s && s.id === id) total += s.count;
  return total;
}

export function consumeItems(inv, cost) {
  for (const [id, qty] of cost) {
    if (countItem(inv, id) < qty) return false;
  }
  for (const [id, qty] of cost) {
    let rem = qty;
    for (let i = 0; i < inv.length && rem > 0; i++) {
      const s = inv[i];
      if (s && s.id === id) {
        const take = Math.min(rem, s.count);
        s.count -= take;
        rem -= take;
        if (s.count <= 0) inv[i] = null;
      }
    }
  }
  return true;
}

export function canCraft(inv, recipe) {
  for (const [id, qty] of recipe.cost) {
    if (countItem(inv, id) < qty) return false;
  }
  // 模擬消耗後能否容納產出
  const copy = inv.map(s => (s ? { ...s } : null));
  consumeItems(copy, recipe.cost);
  return addItem(copy, recipe.out[0], recipe.out[1]) === 0;
}

export function craft(inv, recipe) {
  if (!canCraft(inv, recipe)) return false;
  consumeItems(inv, recipe.cost);
  addItem(inv, recipe.out[0], recipe.out[1]);
  return true;
}
