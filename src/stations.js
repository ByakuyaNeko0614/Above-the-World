// 五大工藝工作站、儲物箱、告示牌與營火/床鋪純邏輯系統（搭配 BlockEntityStore 持久化；不碰 DOM）。
import { B } from './constants.js';
import { addItem, consumeItems, normalizeSlot } from './inventory.js';
import { AFFIXES, applyAffix, entryMaxStack } from './items.js';
import { CRAFTING_RECIPES, canCraftRecipe } from './crafting.js';
import { findNearestStructure, findNearestDimensionLandmark } from './structures.js';
import { sampleColumn } from './worldgen.js';

export const CHEST_SIZE = 27;

export const SMELT_MAP = Object.freeze({
  [B.IronOre]: { out: 1003, qty: 1, time: 4.0 },
  [B.GoldOre]: { out: 1004, qty: 1, time: 4.5 },
  [B.DiamondOre]: { out: 1005, qty: 1, time: 5.0 },
  [B.AetheriumOre]: { out: 1017, qty: 1, time: 4.5 },
  [B.PyriteOre]: { out: 1018, qty: 1, time: 5.0 },
  [B.AstraliteOre]: { out: 1019, qty: 1, time: 5.5 },
  [B.Sand]: { out: B.Glass, qty: 1, time: 2.5 },
  [B.Clay]: { out: 1012, qty: 2, time: 3.0 },
  [B.Cobblestone]: { out: B.Stone, qty: 1, time: 3.0 },
  [B.Log]: { out: 1001, qty: 1, time: 3.0 },
  [B.SpruceLog]: { out: 1001, qty: 1, time: 3.0 },
  [B.BirchLog]: { out: 1001, qty: 1, time: 3.0 },
  [B.JungleLog]: { out: 1001, qty: 1, time: 3.0 },
  [B.CherryLog]: { out: 1001, qty: 1, time: 3.0 },
  [B.AmberLog]: { out: 1001, qty: 1, time: 3.0 },
  1014: { out: 1015, qty: 1, time: 2.5 },
  1081: { out: 1082, qty: 1, time: 2.5 },
  1103: { out: 1104, qty: 1, time: 2.5 },
  1105: { out: 1106, qty: 1, time: 2.5 },
  1107: { out: 1108, qty: 1, time: 2.5 },
  1124: { out: 1129, qty: 1, time: 2.5 },
  1147: { out: 1015, qty: 1, time: 2.5 },
  1148: { out: 1015, qty: 1, time: 2.5 },
  1149: { out: 1015, qty: 1, time: 2.5 },
  1150: { out: 1015, qty: 1, time: 2.5 },
  1151: { out: 1015, qty: 1, time: 2.5 },
  1152: { out: 1015, qty: 1, time: 2.5 },
  1153: { out: 1015, qty: 1, time: 2.5 },
  1154: { out: 1015, qty: 1, time: 2.5 },
  1155: { out: 1015, qty: 1, time: 2.5 },
  1156: { out: 1015, qty: 1, time: 2.5 },
  1157: { out: 1015, qty: 1, time: 2.5 },
  1158: { out: 1015, qty: 1, time: 2.5 },
  1159: { out: 1015, qty: 1, time: 2.5 },
  1160: { out: 1015, qty: 1, time: 2.5 },
});

export const FUEL_BURN = Object.freeze({
  [B.CoalOre]: 16,
  1002: 24,
  1001: 18,
  [B.Log]: 8,
  [B.SpruceLog]: 8,
  [B.BirchLog]: 8,
  [B.JungleLog]: 8,
  [B.CherryLog]: 8,
  [B.AmberLog]: 8,
  [B.Planks]: 6,
  1000: 3,
});

export function ensureKilnEntity(store, dim, x, y, z) {
  let e = store.get(dim, x, y, z);
  if (!e || e.type !== 'kiln') {
    store.set(dim, x, y, z, { type: 'kiln', input: null, fuel: null, output: null, burnLeft: 0, burnMax: 1, progress: 0 });
    e = store.get(dim, x, y, z);
  }
  return e;
}

export function stepKilns(store, dt) {
  if (!store || dt <= 0) return false;
  let changed = false;
  for (const [k, ent] of store.map) {
    if (!ent || ent.type !== 'kiln') continue;
    let dirty = false;
    const rule = ent.input ? SMELT_MAP[ent.input.id] : null;
    const maxStack = rule ? entryMaxStack(rule.out) : 64;
    const canOut = rule && (!ent.output || (ent.output.id === rule.out && ent.output.count + rule.qty <= maxStack));

    if (ent.burnLeft > 0) {
      ent.burnLeft = Math.max(0, ent.burnLeft - dt);
      dirty = true;
    }
    if (ent.burnLeft <= 0 && rule && canOut && ent.fuel && FUEL_BURN[ent.fuel.id]) {
      const burnDur = FUEL_BURN[ent.fuel.id];
      ent.burnLeft = burnDur;
      ent.burnMax = burnDur;
      ent.fuel.count--;
      if (ent.fuel.count <= 0) ent.fuel = null;
      dirty = true;
    }

    if (ent.burnLeft > 0 && rule && canOut) {
      ent.progress += dt;
      if (ent.progress >= rule.time) {
        ent.progress -= rule.time;
        ent.input.count--;
        if (ent.input.count <= 0) ent.input = null;
        if (!ent.output) ent.output = { id: rule.out, count: rule.qty };
        else ent.output.count += rule.qty;
      }
      dirty = true;
    } else if (ent.progress > 0) {
      ent.progress = 0;
      dirty = true;
    }

    if (dirty) {
      store.map.set(k, ent);
      changed = true;
    }
  }
  return changed;
}

export function infuseToolWithAffix(inv, targetSlotIdx, affixId) {
  const slot = inv[targetSlotIdx];
  const aff = AFFIXES[affixId];
  if (!slot || !aff) return { ok: false, error: 'invalid' };
  const sim = inv.map(s => (s ? { ...s, affixes: s.affixes ? [...s.affixes] : undefined } : null));
  if (!consumeItems(sim, aff.cost)) return { ok: false, error: 'cost' };
  if (!applyAffix(sim[targetSlotIdx], affixId)) return { ok: false, error: 'full' };
  for (let i = 0; i < inv.length; i++) inv[i] = sim[i];
  return { ok: true };
}

export const BREW_RECIPES = CRAFTING_RECIPES.filter(r => r.station === 'cauldron');

export function brewAlchemyRecipe(inv, recipeId) {
  const r = BREW_RECIPES.find(x => x.id === recipeId);
  if (!r || !canCraftRecipe(inv, r)) return false;
  if (!consumeItems(inv, r.cost)) return false;
  addItem(inv, r.out[0], r.out[1]);
  return true;
}

export function ensureChestEntity(store, dim, x, y, z) {
  let e = store.get(dim, x, y, z);
  if (!e || e.type !== 'chest') {
    store.set(dim, x, y, z, { type: 'chest', slots: Array(CHEST_SIZE).fill(null) });
    e = store.get(dim, x, y, z);
  }
  if (!Array.isArray(e.slots)) e.slots = [];
  while (e.slots.length < CHEST_SIZE) e.slots.push(null);
  return e;
}

export function normalizeChestSlots(slots) {
  const out = Array(CHEST_SIZE).fill(null);
  if (!Array.isArray(slots)) return out;
  for (let i = 0; i < CHEST_SIZE && i < slots.length; i++) out[i] = normalizeSlot(slots[i]);
  return out;
}

export function quickTransferSlot(fromArr, fromIdx, toArr) {
  const src = fromArr[fromIdx];
  if (!src) return false;
  const rem = addItem(toArr, src.id, src.count, src);
  if (rem === src.count) return false;
  if (rem <= 0) fromArr[fromIdx] = null;
  else src.count = rem;
  return true;
}

export function sortChestSlots(slots, size = null) {
  if (!Array.isArray(slots)) return;
  const cap = Number.isInteger(size) && size > 0 ? size : (slots.length || CHEST_SIZE);
  const items = slots.filter(Boolean).sort((a, b) => a.id - b.id);
  const fresh = Array(cap).fill(null);
  for (const s of items) addItem(fresh, s.id, s.count, s);
  slots.length = cap;
  for (let i = 0; i < cap; i++) slots[i] = fresh[i];
}

export function setSignLines(store, dim, x, y, z, lines) {
  const clean = (Array.isArray(lines) ? lines : String(lines || '').split('\n'))
    .slice(0, 3)
    .map(l => String(l || '').slice(0, 24));
  store.set(dim, x, y, z, { type: 'sign', lines: clean });
  return clean;
}

export function getSignLines(store, dim, x, y, z) {
  const e = store.get(dim, x, y, z);
  return e && e.type === 'sign' && Array.isArray(e.lines) ? e.lines : ['', '', ''];
}

export function computeAstrolabeClue(playerPos, seed, lang = 'zh-Hant', activeDim = 'overworld') {
  if (activeDim && activeDim !== 'overworld') {
    const dFound = findNearestDimensionLandmark(playerPos.x, playerPos.z, activeDim, seed);
    if (!dFound) {
      const fx = Math.round(playerPos.x), fz = Math.round(playerPos.z);
      return { x: fx, y: Math.max(1, Math.round(playerPos.y || 74)), z: fz, type: 'landmark', dist: 0, name: `(${fx}, ${fz})` };
    }
    const lbl = lang === 'en' ? (dFound.enName || dFound.type) : (dFound.name || dFound.type);
    return { x: dFound.x, y: dFound.y, z: dFound.z, type: dFound.type, dist: dFound.dist, name: `${lbl} (${dFound.x}, ${dFound.z})` };
  }
  const found = findNearestStructure(playerPos.x, playerPos.z, seed, sampleColumn);
  if (!found) {
    const fx = Math.round(playerPos.x), fz = Math.round(playerPos.z);
    return { x: fx, y: 74, z: fz, type: 'star_observatory', dist: 0, name: `(${fx}, ${fz})` };
  }
  const labels = lang === 'en'
    ? {
        star_observatory: 'Star Observatory',
        moss_workshop: 'Mossy Workshop',
        wind_watchtower: 'Windmill Watchtower',
        sunken_astrolabe: 'Sunken Astrolabe',
        underground_dungeon: 'Trial Dungeon',
      }
    : {
        star_observatory: '星象觀測環',
        moss_workshop: '苔蘚古工坊',
        wind_watchtower: '風車瞭望塔',
        sunken_astrolabe: '海底星盤殿',
        underground_dungeon: '試煉迷宮',
      };
  const lbl = labels[found.type] || found.type;
  return { x: found.x, y: found.y, z: found.z, type: found.type, dist: found.dist, name: `${lbl} (${found.x}, ${found.z})` };
}
