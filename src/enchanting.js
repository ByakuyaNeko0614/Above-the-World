// Minecraft 式多層級附魔系統（12 種附魔、書櫃共鳴加成、經驗等級、修補與鐵砧合併；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { blockOf } from './blocks.js';
import { itemOf } from './items.js';
import { consumeItems, countItem } from './inventory.js';

export const ENCHANTMENTS = Object.freeze({
  sharpness:       Object.freeze({ id: 'sharpness',       name: '鋒利',   enName: 'Sharpness',       maxLevel: 5, targets: Object.freeze(['weapon', 'axe']),   conflicts: Object.freeze([]) }),
  fire_aspect:     Object.freeze({ id: 'fire_aspect',     name: '火焰附加', enName: 'Fire Aspect',   maxLevel: 2, targets: Object.freeze(['weapon']),          conflicts: Object.freeze([]) }),
  looting:         Object.freeze({ id: 'looting',         name: '掠奪',   enName: 'Looting',         maxLevel: 3, targets: Object.freeze(['weapon']),          conflicts: Object.freeze([]) }),
  power:           Object.freeze({ id: 'power',           name: '力量',   enName: 'Power',           maxLevel: 5, targets: Object.freeze(['bow']),             conflicts: Object.freeze([]) }),
  efficiency:      Object.freeze({ id: 'efficiency',      name: '效率',   enName: 'Efficiency',      maxLevel: 5, targets: Object.freeze(['tool']),            conflicts: Object.freeze([]) }),
  fortune:         Object.freeze({ id: 'fortune',         name: '時運',   enName: 'Fortune',         maxLevel: 3, targets: Object.freeze(['tool']),            conflicts: Object.freeze([]) }),
  unbreaking:      Object.freeze({ id: 'unbreaking',      name: '耐久',   enName: 'Unbreaking',      maxLevel: 3, targets: Object.freeze(['any']),             conflicts: Object.freeze([]) }),
  mending:         Object.freeze({ id: 'mending',         name: '經驗修補', enName: 'Mending',       maxLevel: 1, targets: Object.freeze(['any']),             conflicts: Object.freeze([]) }),
  protection:      Object.freeze({ id: 'protection',      name: '保護',   enName: 'Protection',      maxLevel: 4, targets: Object.freeze(['armor']),           conflicts: Object.freeze([]) }),
  feather_falling: Object.freeze({ id: 'feather_falling', name: '摔落緩衝', enName: 'Feather Falling', maxLevel: 4, targets: Object.freeze(['boots']),         conflicts: Object.freeze([]) }),
  depth_strider:   Object.freeze({ id: 'depth_strider',   name: '深海探索者', enName: 'Depth Strider', maxLevel: 3, targets: Object.freeze(['boots']),         conflicts: Object.freeze([]) }),
  thorns:          Object.freeze({ id: 'thorns',          name: '荊棘',   enName: 'Thorns',          maxLevel: 3, targets: Object.freeze(['armor']),           conflicts: Object.freeze([]) }),
});

const BOOKSHELF_BLOCKS = new Set([B.Planks, B.AmberBlock, B.StarMonument, B.AstralCrystalBlock]);
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export function toRoman(n) {
  const k = Math.max(0, Math.floor(Number(n) || 0));
  return ROMAN[k] || String(k);
}

export function xpForNextLevel(level = 0) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return 7 + lv * 4;
}

export function getEnchantLevel(slot, enchantId) {
  if (!slot?.enchants || typeof slot.enchants !== 'object') return 0;
  return Math.max(0, Math.floor(Number(slot.enchants[enchantId]) || 0));
}

export function formatEnchants(slot, lang = 'zh-Hant') {
  if (!slot?.enchants || typeof slot.enchants !== 'object') return [];
  const isEn = lang === 'en';
  const out = [];
  for (const [id, lvl] of Object.entries(slot.enchants)) {
    const def = ENCHANTMENTS[id];
    if (!def || lvl <= 0) continue;
    out.push(`${isEn ? def.enName : def.name} ${toRoman(lvl)}`);
  }
  return out;
}

export function grantXp(state, amount = 0) {
  const raw = Math.max(0, Math.floor(Number(amount) || 0));
  if (!state || raw <= 0) return { gained: 0, leveledUp: false, repaired: 0 };

  let rem = raw;
  let repaired = 0;
  const candidates = [];
  if (state.equipment) {
    for (const k of ['head', 'chest', 'legs', 'feet']) {
      if (state.equipment[k]) candidates.push(state.equipment[k]);
    }
  }
  const selSlot = state.inventory?.[Math.max(0, (state.selected || 1) - 1)];
  if (selSlot && !candidates.includes(selSlot)) candidates.push(selSlot);

  for (const s of candidates) {
    if (rem <= 0) break;
    if (getEnchantLevel(s, 'mending') <= 0) continue;
    const it = itemOf(s.id);
    const maxDur = s.maxDur || it?.maxDurability || 0;
    const curDur = typeof s.dur === 'number' ? s.dur : maxDur;
    if (maxDur > 0 && curDur < maxDur) {
      const needXp = Math.ceil((maxDur - curDur) / 2);
      const spend = Math.min(rem, needXp);
      s.dur = Math.min(maxDur, curDur + spend * 2);
      s.maxDur = maxDur;
      rem -= spend;
      repaired += spend * 2;
    }
  }

  state.xp = Math.max(0, Math.floor(Number(state.xp) || 0)) + rem;
  state.xpLevel = Math.max(0, Math.floor(Number(state.xpLevel) || 0));
  let leveledUp = false;
  while (state.xp >= xpForNextLevel(state.xpLevel)) {
    state.xp -= xpForNextLevel(state.xpLevel);
    state.xpLevel += 1;
    leveledUp = true;
  }
  return { gained: raw, leveledUp, repaired };
}

export function countNearbyBookshelves(world, x, y, z) {
  if (!world || typeof world.get !== 'function') return 0;
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
        const nb = world.get(x + dx, y + dy, z + dz);
        const ep = blockOf(nb).enchantPower || 0;
        if (ep > 0) count += ep;
        else if (BOOKSHELF_BLOCKS.has(nb)) count += 1;
        if (count >= 15) return 15;
      }
    }
  }
  return count;
}

export function getCompatibleEnchants(slot) {
  if (!slot || !slot.id) return [];
  const it = itemOf(slot.id);
  if (!it) return [];
  const isBook = it.key === 'EnchantedBook';
  if (!isBook && (it.maxStack !== 1 || (!it.maxDurability && !it.armorSlot))) return [];
  const isWeapon = it.cat === 'weapon' && it.key !== 'RecurveBow';
  const isBow = it.key === 'RecurveBow';
  const isAxe = it.toolType === 'axe';
  const isTool = it.cat === 'tool' && Boolean(it.toolType);
  const isArmor = it.cat === 'armor';
  const isBoots = it.armorSlot === 'feet';
  if (!isBook && !isWeapon && !isBow && !isTool && !isArmor) return [];

  return Object.values(ENCHANTMENTS).filter((def) => {
    if (isBook) return true;
    for (const t of def.targets) {
      if (t === 'any') return true;
      if (t === 'weapon' && isWeapon) return true;
      if (t === 'axe' && isAxe) return true;
      if (t === 'bow' && isBow) return true;
      if (t === 'tool' && isTool) return true;
      if (t === 'armor' && isArmor) return true;
      if (t === 'boots' && isBoots) return true;
    }
    return false;
  });
}

function seededRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateEnchantOffers(slot, shelfCount = 0, tableSeed = 1337) {
  const pool = getCompatibleEnchants(slot);
  if (!pool.length) return [];
  const shelves = Math.max(0, Math.min(15, Math.floor(Number(shelfCount) || 0)));
  const rng = seededRand(((slot.id * 73856093) ^ ((tableSeed >>> 0) * 19349663) ^ (shelves * 83492791)) >>> 0);
  const tiers = [1, 2, 3];
  const offers = [];

  for (const tier of tiers) {
    const minLevel = tier === 1
      ? Math.max(1, Math.round(1 + shelves * 0.35))
      : tier === 2
        ? Math.max(4, Math.round(4 + shelves * 0.70))
        : Math.max(8, Math.round(8 + shelves * 1.45));
    const powerRatio = Math.min(1, (minLevel + rng() * 4) / 30);
    const primary = pool[Math.floor(rng() * pool.length)];
    const pLvl = Math.max(1, Math.min(primary.maxLevel, Math.ceil(primary.maxLevel * Math.max(0.28, powerRatio))));
    const enchants = { [primary.id]: pLvl };

    if ((tier >= 2 && rng() < 0.45 + shelves * 0.02) || (tier === 3 && rng() < 0.85)) {
      const sec = pool[Math.floor(rng() * pool.length)];
      if (sec.id !== primary.id && !primary.conflicts.includes(sec.id)) {
        enchants[sec.id] = Math.max(1, Math.min(sec.maxLevel, Math.ceil(sec.maxLevel * Math.max(0.30, powerRatio * 0.85))));
      }
    }
    if (tier === 3 && shelves >= 10 && rng() < 0.35 && !enchants.mending && pool.some(p => p.id === 'mending')) {
      enchants.mending = 1;
    }

    offers.push({
      tier,
      minLevel,
      levelCost: tier,
      lapisCost: tier,
      previewId: primary.id,
      previewLevel: pLvl,
      enchants,
    });
  }
  return offers;
}

export function applyEnchantOffer(slot, offer, inv, state, discount = 0) {
  if (!slot || !offer || !state) return { ok: false, reason: 'invalid' };
  const isCreative = state.mode === 'creative';
  const reqLevel = Math.max(1, Math.floor(offer.minLevel * (1 - Math.max(0, Math.min(0.5, discount)))));
  const lvlCost = Math.max(1, offer.levelCost - (discount >= 0.25 ? 1 : 0));

  if (!isCreative) {
    if ((state.xpLevel || 0) < reqLevel) return { ok: false, reason: 'low_level', required: reqLevel };
    const lapisHave = countItem(inv, 1136);
    const shardHave = countItem(inv, 1006);
    const useLapis = Math.min(lapisHave, offer.lapisCost);
    const needShards = (offer.lapisCost - useLapis) * 2;
    if (shardHave < needShards) {
      return { ok: false, reason: 'need_lapis', required: offer.lapisCost };
    }
    if (useLapis > 0) consumeItems(inv, [[1136, useLapis]]);
    if (needShards > 0) consumeItems(inv, [[1006, needShards]]);
    state.xpLevel = Math.max(0, (state.xpLevel || 0) - lvlCost);
  }

  const nextEnch = { ...(slot.enchants || {}) };
  for (const [eid, lvl] of Object.entries(offer.enchants || {})) {
    const def = ENCHANTMENTS[eid];
    if (!def) continue;
    nextEnch[eid] = Math.min(def.maxLevel, Math.max(nextEnch[eid] || 0, lvl));
  }
  slot.enchants = nextEnch;
  state.enchantSeed = ((state.enchantSeed || 1337) * 1103515245 + 12345) >>> 0;
  return { ok: true, slot, enchants: nextEnch };
}

export function combineEnchantedItems(baseSlot, sacrificeSlot) {
  if (!baseSlot || !sacrificeSlot) return { ok: false, reason: 'missing' };
  const bIt = itemOf(baseSlot.id);
  const sIt = itemOf(sacrificeSlot.id);
  if (!bIt || !sIt) return { ok: false, reason: 'invalid' };
  const isBook = sIt.key === 'EnchantedBook';
  if (!isBook && baseSlot.id !== sacrificeSlot.id) return { ok: false, reason: 'mismatch' };

  const compat = new Set(getCompatibleEnchants(baseSlot).map(e => e.id));
  const merged = { ...(baseSlot.enchants || {}) };
  let cost = 0;

  for (const [eid, sLvl] of Object.entries(sacrificeSlot.enchants || {})) {
    const def = ENCHANTMENTS[eid];
    if (!def || !compat.has(eid) || sLvl <= 0) continue;
    const bLvl = merged[eid] || 0;
    const nextLvl = bLvl === sLvl ? Math.min(def.maxLevel, bLvl + 1) : Math.max(bLvl, sLvl);
    if (nextLvl > bLvl) {
      merged[eid] = nextLvl;
      cost += Math.max(1, nextLvl - (bLvl ? 1 : 0));
    }
  }

  const out = {
    ...baseSlot,
    ...(Object.keys(merged).length > 0 ? { enchants: merged } : {}),
  };
  if (Array.isArray(baseSlot.affixes)) out.affixes = [...baseSlot.affixes];
  if (!isBook && bIt.maxDurability) {
    const maxD = bIt.maxDurability;
    const dA = typeof baseSlot.dur === 'number' ? baseSlot.dur : maxD;
    const dB = typeof sacrificeSlot.dur === 'number' ? sacrificeSlot.dur : maxD;
    out.dur = Math.min(maxD, Math.round(dA + dB * 0.45 + maxD * 0.12));
    out.maxDur = maxD;
    cost = Math.max(1, cost);
  }
  if (cost <= 0) return { ok: false, reason: 'no_effect' };
  return { ok: true, result: out, levelCost: Math.min(12, Math.max(1, cost)) };
}
