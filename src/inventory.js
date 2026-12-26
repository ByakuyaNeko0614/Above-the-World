// 物品欄管理：支援方塊 (1..999) 與獨立道具/裝備 (1000+)、耐久度、詞條與舊版簡易合成配方保留（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { itemOf, isValidEntryId, entryMaxStack } from './items.js';

export const INV_SIZE = 36;
export const MAX_STACK = 64;

export const RECIPES = Object.freeze([
  Object.freeze({ id: 'planks_oak',     name: '木板 ×4（原木）',     out: [B.Planks, 4],     cost: [[B.Log, 1]] }),
  Object.freeze({ id: 'planks_spruce',  name: '木板 ×4（雲杉原木）', out: [B.Planks, 4],     cost: [[B.SpruceLog, 1]] }),
  Object.freeze({ id: 'planks_jungle',  name: '木板 ×4（叢林原木）', out: [B.Planks, 4],     cost: [[B.JungleLog, 1]] }),
  Object.freeze({ id: 'planks_birch',   name: '木板 ×4（樺木原木）', out: [B.Planks, 4],     cost: [[B.BirchLog, 1]] }),
  Object.freeze({ id: 'planks_cherry',  name: '木板 ×4（櫻花原木）', out: [B.Planks, 4],     cost: [[B.CherryLog, 1]] }),
  Object.freeze({ id: 'sandstone',      name: '砂岩 ×1',             out: [B.Sandstone, 1],  cost: [[B.Sand, 4]] }),
  Object.freeze({ id: 'glass',          name: '玻璃 ×1',             out: [B.Glass, 1],      cost: [[B.Sand, 1], [1002, 1]] }),
  Object.freeze({ id: 'bricks',         name: '紅磚 ×1',             out: [B.Bricks, 1],     cost: [[B.Dirt, 2], [1002, 1]] }),
  Object.freeze({ id: 'bricks_clay',    name: '紅磚 ×2（黏土）',     out: [B.Bricks, 2],     cost: [[B.Clay, 2], [1002, 1]] }),
  Object.freeze({ id: 'terracotta_clay',name: '陶瓦 ×4',             out: [B.Terracotta, 4], cost: [[B.Clay, 2], [B.RedSand, 2]] }),
  Object.freeze({ id: 'stone',          name: '石頭 ×2',             out: [B.Stone, 2],      cost: [[B.Cobblestone, 4]] }),
  Object.freeze({ id: 'sand_gravel',    name: '沙子 ×1',             out: [B.Sand, 1],       cost: [[B.Gravel, 2]] }),
  Object.freeze({ id: 'ice_snow',       name: '冰 ×1',               out: [B.Ice, 1],        cost: [[B.Snow, 4]] }),
]);

export function createInventory() {
  return Array(INV_SIZE).fill(null);
}

function cloneEnchants(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  let has = false;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.length > 0 && typeof v === 'number' && Number.isFinite(v) && v >= 1) {
      out[k] = Math.floor(v);
      has = true;
    }
  }
  return has ? out : null;
}

function hasEnchants(slot) {
  return Boolean(slot?.enchants && typeof slot.enchants === 'object' && Object.keys(slot.enchants).length > 0);
}

export function normalizeSlot(s) {
  if (!s || !Number.isInteger(s.id) || !isValidEntryId(s.id) || !Number.isInteger(s.count) || s.count <= 0) {
    return null;
  }
  const lim = entryMaxStack(s.id);
  const out = { id: s.id, count: Math.min(lim, s.count) };
  const it = itemOf(s.id);
  if (it && it.maxDurability) {
    out.maxDur = it.maxDurability;
    out.dur = typeof s.dur === 'number' && s.dur > 0 ? Math.min(it.maxDurability, Math.round(s.dur)) : it.maxDurability;
  }
  if (Array.isArray(s.affixes) && s.affixes.length > 0) {
    out.affixes = s.affixes.slice(0, 3);
  }
  const ench = cloneEnchants(s.enchants);
  if (ench) out.enchants = ench;
  return out;
}

export function normalizeInventory(raw) {
  const out = createInventory();
  if (!Array.isArray(raw)) return out;
  for (let i = 0; i < INV_SIZE && i < raw.length; i++) {
    out[i] = normalizeSlot(raw[i]);
  }
  return out;
}

export function addItem(inv, id, count = 1, meta = null) {
  if (!id || count <= 0 || !isValidEntryId(id)) return count;
  const lim = entryMaxStack(id);
  let rem = count;
  const metaEnch = cloneEnchants(meta?.enchants);
  const hasUniqueMeta = Boolean(meta && (typeof meta.dur === 'number' || (Array.isArray(meta.affixes) && meta.affixes.length) || metaEnch));
  if (lim > 1 && !hasUniqueMeta) {
    for (let i = 0; i < inv.length && rem > 0; i++) {
      const s = inv[i];
      if (s && s.id === id && s.count < lim && !(s.affixes?.length) && !hasEnchants(s)) {
        const add = Math.min(rem, lim - s.count);
        s.count += add;
        rem -= add;
      }
    }
  }
  for (let i = 0; i < inv.length && rem > 0; i++) {
    if (!inv[i]) {
      const add = Math.min(rem, lim);
      const slot = { id, count: add };
      const it = itemOf(id);
      if (it && it.maxDurability) {
        slot.maxDur = it.maxDurability;
        slot.dur = typeof meta?.dur === 'number' ? Math.max(1, Math.min(it.maxDurability, meta.dur)) : it.maxDurability;
      }
      if (Array.isArray(meta?.affixes) && meta.affixes.length) {
        slot.affixes = meta.affixes.slice(0, 3);
      }
      if (metaEnch) slot.enchants = { ...metaEnch };
      inv[i] = slot;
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
  const copy = inv.map(s => (s ? { ...s } : null));
  consumeItems(copy, recipe.cost);
  return addItem(copy, recipe.out[0], recipe.out[1]) === 0;
}

export function canStackMerge(a, b) {
  return Boolean(
    a &&
    b &&
    a.id === b.id &&
    !(a.affixes?.length) &&
    !(b.affixes?.length) &&
    !hasEnchants(a) &&
    !hasEnchants(b) &&
    typeof a.dur !== 'number' &&
    typeof b.dur !== 'number',
  );
}

function cloneEntry(slot, count) {
  const out = { id: slot.id, count };
  if (typeof slot.maxDur === 'number') out.maxDur = slot.maxDur;
  if (typeof slot.dur === 'number') out.dur = slot.dur;
  if (Array.isArray(slot.affixes) && slot.affixes.length > 0) out.affixes = slot.affixes.slice(0, 3);
  const ench = cloneEnchants(slot.enchants);
  if (ench) out.enchants = ench;
  return out;
}

export function applyDragDistribute(held, targetSlots, mode = 'split') {
  if (!held || !Number.isFinite(held.count) || !Number.isInteger(held.count) || held.count <= 0 || !Array.isArray(targetSlots)) {
    return { distributed: 0, slots: Array.isArray(targetSlots) ? targetSlots : [], remainder: 0, count: 0 };
  }
  const maxStack = entryMaxStack(held.id);
  const eligible = [];
  for (let i = 0; i < targetSlots.length; i++) {
    const cur = targetSlots[i];
    if (!cur) {
      eligible.push(i);
    } else if (canStackMerge(held, cur) && cur.count < maxStack) {
      eligible.push(i);
    }
  }
  if (eligible.length === 0) {
    return { distributed: targetSlots, slots: targetSlots, remainder: held.count, count: 0 };
  }

  let distributedCount = 0;
  if (mode === 'single') {
    let rem = held.count;
    for (const idx of eligible) {
      if (rem <= 0) break;
      const cur = targetSlots[idx];
      if (!cur) {
        targetSlots[idx] = cloneEntry(held, 1);
      } else {
        cur.count += 1;
      }
      rem -= 1;
      distributedCount += 1;
    }
    return { distributed: targetSlots, slots: targetSlots, remainder: rem, count: distributedCount };
  }

  const perSlot = Math.floor(held.count / eligible.length);
  if (perSlot <= 0) {
    return { distributed: targetSlots, slots: targetSlots, remainder: held.count, count: 0 };
  }
  for (const idx of eligible) {
    const cur = targetSlots[idx];
    const space = cur ? (maxStack - cur.count) : maxStack;
    const add = Math.min(perSlot, space);
    if (add <= 0) continue;
    if (!cur) {
      targetSlots[idx] = cloneEntry(held, add);
    } else {
      cur.count += add;
    }
    distributedCount += add;
  }
  return {
    distributed: targetSlots,
    slots: targetSlots,
    remainder: held.count - distributedCount,
    count: distributedCount,
  };
}

export function craft(inv, recipe) {
  if (!canCraft(inv, recipe)) return false;
  consumeItems(inv, recipe.cost);
  addItem(inv, recipe.out[0], recipe.out[1]);
  return true;
}
