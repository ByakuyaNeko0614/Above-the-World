// Phase 20 NPC 個體系統、日夜／雷暴／遇敵返屋關門作息 AI、雙軌交易防作弊與可招募冒險同伴（純邏輯，不碰 DOM，絕不 import quests.js 或 worldgen.js）。
import { B, HEIGHT } from './constants.js';
import { isSolid } from './blocks.js';
import { itemOf, isValidEntryId } from './items.js';
import { addItem, removeItem } from './inventory.js';
import { hash } from './noise.js';
import { sampleAnimationPose, appendRigGeometry } from './models.js';
import { SETTLEMENT_CULTURES } from './structures.js';

export const NPC_ROLES = Object.freeze({
  builder: Object.freeze({
    id: 'builder',
    name: '村落建築工匠',
    enName: 'Settlement Mason',
    profession: true,
    palette: Object.freeze({ body: [0.36, 0.48, 0.56], head: [0.88, 0.75, 0.63], limb: [0.28, 0.34, 0.40], accent: [0.85, 0.68, 0.36], belly: [0.76, 0.80, 0.84] }),
  }),
  blacksmith: Object.freeze({
    id: 'blacksmith',
    name: '鍛爐鐵匠',
    enName: 'Forge Blacksmith',
    profession: true,
    palette: Object.freeze({ body: [0.30, 0.25, 0.24], head: [0.84, 0.70, 0.58], limb: [0.22, 0.20, 0.22], accent: [0.92, 0.52, 0.22], belly: [0.46, 0.34, 0.26] }),
  }),
  cartographer: Object.freeze({
    id: 'cartographer',
    name: '製圖星象師',
    enName: 'Star Cartographer',
    profession: true,
    palette: Object.freeze({ body: [0.24, 0.34, 0.58], head: [0.88, 0.77, 0.66], limb: [0.20, 0.26, 0.46], accent: [0.94, 0.80, 0.38], belly: [0.78, 0.88, 0.96] }),
  }),
  herbalist: Object.freeze({
    id: 'herbalist',
    name: '草藥醫者',
    enName: 'Herbalist Healer',
    profession: true,
    palette: Object.freeze({ body: [0.28, 0.56, 0.42], head: [0.90, 0.78, 0.68], limb: [0.24, 0.44, 0.34], accent: [0.74, 0.94, 0.72], belly: [0.86, 0.92, 0.82] }),
  }),
  wandering_astrologer: Object.freeze({
    id: 'wandering_astrologer',
    name: '流浪星象商',
    enName: 'Wandering Astrologer',
    profession: true,
    migrates: true,
    palette: Object.freeze({ body: [0.38, 0.26, 0.60], head: [0.86, 0.76, 0.68], limb: [0.26, 0.20, 0.44], accent: [0.54, 0.94, 0.90], belly: [0.92, 0.82, 0.46] }),
  }),
  star_sentinel: Object.freeze({
    id: 'star_sentinel',
    name: '星衛守望者',
    enName: 'Star Sentinel',
    guard: true,
    palette: Object.freeze({ body: [0.22, 0.32, 0.48], head: [0.82, 0.72, 0.64], limb: [0.28, 0.36, 0.46], accent: [0.46, 0.92, 0.96], belly: [0.72, 0.80, 0.90] }),
  }),
  companion: Object.freeze({
    id: 'companion',
    name: '冒險同伴',
    enName: 'Adventure Companion',
    recruitable: true,
    palette: Object.freeze({ body: [0.24, 0.50, 0.54], head: [0.88, 0.76, 0.66], limb: [0.22, 0.34, 0.38], accent: [0.94, 0.78, 0.36], belly: [0.84, 0.88, 0.82] }),
  }),
});

export const COMPANION_STANCES = Object.freeze(['follow', 'stay', 'aggro', 'holdLantern']);

export const TRADES_BY_ROLE = Object.freeze({
  builder: Object.freeze([
    Object.freeze({ id: 'b_sell_cobble', role: 'builder', cost: Object.freeze([[B.Cobblestone, 16]]), reward: Object.freeze([1112, 2]), minRep: 0 }),
    Object.freeze({ id: 'b_sell_log', role: 'builder', cost: Object.freeze([[B.Log, 8]]), reward: Object.freeze([1112, 2]), minRep: 0 }),
    Object.freeze({ id: 'b_buy_pillar', role: 'builder', cost: Object.freeze([[1112, 3]]), reward: Object.freeze([B.BasaltPillar, 4]), minRep: 0 }),
    Object.freeze({ id: 'b_buy_lantern', role: 'builder', cost: Object.freeze([[1112, 4]]), reward: Object.freeze([B.Lantern, 2]), minRep: 0 }),
    Object.freeze({ id: 'b_buy_obs_brick', role: 'builder', cost: Object.freeze([[1112, 8]]), reward: Object.freeze([B.ObsidianBrick, 8]), minRep: 20 }),
    Object.freeze({ id: 'b_buy_sealantern', role: 'builder', cost: Object.freeze([[1112, 10]]), reward: Object.freeze([B.SeaLanternBlock, 2]), minRep: 40 }),
  ]),
  blacksmith: Object.freeze([
    Object.freeze({ id: 's_buy_iron', role: 'blacksmith', cost: Object.freeze([[1112, 5]]), reward: Object.freeze([1003, 2]), minRep: 0 }),
    Object.freeze({ id: 's_buy_sword', role: 'blacksmith', cost: Object.freeze([[1112, 10]]), reward: Object.freeze([1041, 1]), minRep: 0 }),
    Object.freeze({ id: 's_buy_shield', role: 'blacksmith', cost: Object.freeze([[1112, 14]]), reward: Object.freeze([1085, 1]), minRep: 10 }),
    Object.freeze({ id: 's_buy_starsteel', role: 'blacksmith', cost: Object.freeze([[1112, 12], [1006, 2]]), reward: Object.freeze([1007, 1]), minRep: 15 }),
    Object.freeze({ id: 's_buy_pyrite', role: 'blacksmith', cost: Object.freeze([[1112, 14], [1006, 2]]), reward: Object.freeze([1018, 1]), minRep: 15 }),
  ]),
  cartographer: Object.freeze([
    Object.freeze({ id: 'c_buy_astromap', role: 'cartographer', cost: Object.freeze([[1112, 6]]), reward: Object.freeze([1076, 1]), minRep: 0 }),
    Object.freeze({ id: 'c_buy_recall', role: 'cartographer', cost: Object.freeze([[1112, 8]]), reward: Object.freeze([1077, 1]), minRep: 0 }),
    Object.freeze({ id: 'c_sell_relic', role: 'cartographer', cost: Object.freeze([[1114, 1]]), reward: Object.freeze([1112, 8]), minRep: 0 }),
    Object.freeze({ id: 'c_buy_seal', role: 'cartographer', cost: Object.freeze([[1112, 20]]), reward: Object.freeze([1115, 1]), minRep: 10 }),
  ]),
  herbalist: Object.freeze([
    Object.freeze({ id: 'h_buy_vitality', role: 'herbalist', cost: Object.freeze([[1112, 5]]), reward: Object.freeze([1074, 1]), minRep: 0 }),
    Object.freeze({ id: 'h_buy_frost', role: 'herbalist', cost: Object.freeze([[1112, 4]]), reward: Object.freeze([1071, 1]), minRep: 0 }),
    Object.freeze({ id: 'h_buy_warm', role: 'herbalist', cost: Object.freeze([[1112, 4]]), reward: Object.freeze([1072, 1]), minRep: 0 }),
    Object.freeze({ id: 'h_buy_cavesight', role: 'herbalist', cost: Object.freeze([[1112, 6]]), reward: Object.freeze([1073, 1]), minRep: 0 }),
    Object.freeze({ id: 'h_buy_phial', role: 'herbalist', cost: Object.freeze([[1112, 2]]), reward: Object.freeze([1009, 3]), minRep: 0 }),
    Object.freeze({ id: 'h_buy_bait', role: 'herbalist', cost: Object.freeze([[1112, 3]]), reward: Object.freeze([1146, 4]), minRep: 0 }),
    Object.freeze({ id: 'h_buy_lotus', role: 'herbalist', cost: Object.freeze([[1112, 7]]), reward: Object.freeze([1132, 1]), minRep: 10 }),
  ]),
  wandering_astrologer: Object.freeze([
    Object.freeze({ id: 'w_buy_lantern', role: 'wandering_astrologer', cost: Object.freeze([[1112, 16]]), reward: Object.freeze([1113, 1]), minRep: 0 }),
    Object.freeze({ id: 'w_buy_essence', role: 'wandering_astrologer', cost: Object.freeze([[1112, 10]]), reward: Object.freeze([1013, 3]), minRep: 0 }),
    Object.freeze({ id: 'w_sell_amber', role: 'wandering_astrologer', cost: Object.freeze([[B.AmberBlock, 1]]), reward: Object.freeze([1112, 6]), minRep: 0 }),
    Object.freeze({ id: 'w_buy_aetherkey', role: 'wandering_astrologer', cost: Object.freeze([[1112, 28]]), reward: Object.freeze([1078, 1]), minRep: 25 }),
    Object.freeze({ id: 'w_buy_pyrokey', role: 'wandering_astrologer', cost: Object.freeze([[1112, 32]]), reward: Object.freeze([1079, 1]), minRep: 25 }),
    Object.freeze({ id: 'w_buy_astralkey', role: 'wandering_astrologer', cost: Object.freeze([[1112, 38]]), reward: Object.freeze([1080, 1]), minRep: 35 }),
    Object.freeze({ id: 'w_buy_stylescroll', role: 'wandering_astrologer', cost: Object.freeze([[1112, 18]]), reward: Object.freeze([1116, 1]), minRep: 30 }),
  ]),
});

const FIRST_NAMES_ZH = Object.freeze(['林青', '沈硯', '蘇璃', '顧衡', '白川', '許瀾', '葉遙', '陸星', '唐瑾', '謝嵐', '秦牧', '溫澄']);
const FIRST_NAMES_EN = Object.freeze(['Lin', 'Shen', 'Suri', 'Guheng', 'Haku', 'Xulan', 'Yeyao', 'Lux', 'Tanjin', 'Xielan', 'Qinmu', 'Wen']);

export function isNightTime(worldTime) {
  if (!Number.isFinite(worldTime)) return false;
  const t = ((worldTime % 1) + 1) % 1;
  return t >= 0.50 || t < 0.04;
}

function countInInventory(inventory, id) {
  if (!Array.isArray(inventory)) return 0;
  let total = 0;
  for (const s of inventory) {
    if (s && s.id === id && Number.isInteger(s.count) && s.count > 0) total += s.count;
  }
  return total;
}

function consumeFromInventory(inventory, id, totalQty, removeItemFn) {
  let rem = totalQty;
  for (let i = 0; i < inventory.length && rem > 0; i++) {
    const s = inventory[i];
    if (!s || s.id !== id || s.count <= 0) continue;
    const take = Math.min(rem, s.count);
    const ok = removeItemFn(inventory, i, take);
    if (!ok) return false;
    rem -= take;
  }
  return rem === 0;
}

export function executeTrade(trade, inventory, addItemFn = addItem, removeItemFn = removeItem, qty = 1, reputation = 0) {
  if (!trade || typeof trade !== 'object' || !Array.isArray(inventory)) {
    return { ok: false, reason: 'invalid_input' };
  }
  if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0 || qty > 64) {
    return { ok: false, reason: 'invalid_qty' };
  }
  if (typeof addItemFn !== 'function' || typeof removeItemFn !== 'function') {
    return { ok: false, reason: 'invalid_handlers' };
  }
  const rep = Number.isFinite(reputation) ? reputation : 0;
  const reqRep = Number.isFinite(trade.minRep) ? trade.minRep : 0;
  if (rep < reqRep) {
    return { ok: false, reason: 'reputation_too_low' };
  }
  if (!Array.isArray(trade.cost) || trade.cost.length === 0 || !Array.isArray(trade.reward) || trade.reward.length < 2) {
    return { ok: false, reason: 'invalid_trade_def' };
  }

  // 嚴格驗證所有價格與產出必須為正整數且為合法道具／方塊
  const mergedCosts = new Map();
  for (const pair of trade.cost) {
    if (!Array.isArray(pair) || pair.length < 2) return { ok: false, reason: 'invalid_cost' };
    const [cid, cqty] = pair;
    if (!Number.isInteger(cid) || !isValidEntryId(cid) || !Number.isFinite(cqty) || !Number.isInteger(cqty) || cqty <= 0) {
      return { ok: false, reason: 'invalid_cost' };
    }
    const totalNeed = cqty * qty;
    if (!Number.isSafeInteger(totalNeed) || totalNeed <= 0) return { ok: false, reason: 'invalid_cost' };
    mergedCosts.set(cid, (mergedCosts.get(cid) || 0) + totalNeed);
  }

  const [rid, rqty] = trade.reward;
  if (!Number.isInteger(rid) || !isValidEntryId(rid) || !Number.isFinite(rqty) || !Number.isInteger(rqty) || rqty <= 0) {
    return { ok: false, reason: 'invalid_reward' };
  }
  const totalOut = rqty * qty;
  if (!Number.isSafeInteger(totalOut) || totalOut <= 0) {
    return { ok: false, reason: 'invalid_reward' };
  }

  for (const [cid, totalNeed] of mergedCosts) {
    if (countInInventory(inventory, cid) < totalNeed) {
      return { ok: false, reason: 'insufficient_items', missingId: cid };
    }
  }

  // 先以複本模擬扣除與加入，防止背包滿格吞道具或局部扣款
  const simInv = inventory.map(s => (s ? { ...s } : null));
  for (const [cid, totalNeed] of mergedCosts) {
    if (!consumeFromInventory(simInv, cid, totalNeed, removeItem)) {
      return { ok: false, reason: 'insufficient_items', missingId: cid };
    }
  }
  const leftover = addItemFn(simInv, rid, totalOut);
  if (leftover !== 0) {
    return { ok: false, reason: 'inventory_full' };
  }

  for (const [cid, totalNeed] of mergedCosts) {
    consumeFromInventory(inventory, cid, totalNeed, removeItemFn);
  }
  addItemFn(inventory, rid, totalOut);
  return { ok: true, rewardId: rid, rewardCount: totalOut };
}

export function repairGear(slot, inventory, removeItemFn = removeItem, coinCost = 4) {
  if (!slot || typeof slot !== 'object' || !Number.isInteger(slot.id)) {
    return { ok: false, reason: 'no_gear' };
  }
  const info = itemOf(slot.id);
  const maxDur = slot.maxDur || info?.maxDurability || 0;
  if (!maxDur || (typeof slot.dur === 'number' && slot.dur >= maxDur)) {
    return { ok: false, reason: 'already_full' };
  }
  if (!Number.isInteger(coinCost) || coinCost < 0 || !Array.isArray(inventory)) {
    return { ok: false, reason: 'invalid_cost' };
  }
  if (coinCost > 0 && countInInventory(inventory, 1112) < coinCost) {
    return { ok: false, reason: 'insufficient_coins' };
  }
  if (coinCost > 0) {
    consumeFromInventory(inventory, 1112, coinCost, removeItemFn);
  }
  slot.maxDur = maxDur;
  slot.dur = maxDur;
  return { ok: true, dur: maxDur, maxDur };
}

function makeNpcPalette(role, variantHash) {
  const base = NPC_ROLES[role]?.palette ?? NPC_ROLES.builder.palette;
  const shift = (variantHash - 0.5) * 0.14;
  const clamp01 = (v) => Math.max(0.08, Math.min(0.96, v));
  return {
    body: [clamp01(base.body[0] + shift), clamp01(base.body[1] - shift * 0.5), clamp01(base.body[2] + shift * 0.4)],
    head: [...base.head],
    limb: [...base.limb],
    accent: [...base.accent],
    belly: [...base.belly],
    eye: [0.96, 0.97, 0.99],
    pupil: [0.08, 0.10, 0.14],
  };
}

function isNpcPassable(world, bx, by, bz, entity) {
  const b = world.get(bx, by, bz);
  if (!isSolid(b)) return true;
  if (b === B.WoodDoor) {
    if (typeof world.getMeta === 'function' && (world.getMeta(bx, by, bz) & 0x04) !== 0) return true;
    const hd = entity?.homeDoor;
    if (hd && hd.x === bx && hd.y === by && hd.z === bz) return true;
  }
  return false;
}

function stepHorizontalMove(world, entity, tx, tz, speed, dt) {
  const dx = tx - entity.x;
  const dz = tz - entity.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.08) return false;
  const step = Math.min(dist, speed * dt);
  const nx = entity.x + (dx / dist) * step;
  const nz = entity.z + (dz / dist) * step;
  entity.yaw = Math.atan2(-dx, -dz);

  if (world && typeof world.get === 'function') {
    const bx = Math.floor(nx), by = Math.floor(entity.y), bz = Math.floor(nz);
    const feetPass = isNpcPassable(world, bx, by, bz, entity);
    const headPass = isNpcPassable(world, bx, by + 1, bz, entity);
    if (feetPass && headPass) {
      entity.x = nx;
      entity.z = nz;
      // 貼地微調與垂直落差重力落地
      const below = world.get(bx, by - 1, bz);
      if (!isSolid(below) && by > 2) {
        let groundY = null;
        for (let dy = 2; dy <= 5 && by - dy >= 1; dy++) {
          if (isSolid(world.get(bx, by - dy, bz))) {
            groundY = by - dy + 1;
            break;
          }
        }
        if (groundY !== null) entity.y = groundY;
        else entity.y = Math.max(1, by - 1);
      }
      return true;
    }
    // 嘗試跨上一格階梯／地形
    const upFeet = isNpcPassable(world, bx, by + 1, bz, entity);
    const upHead = isNpcPassable(world, bx, by + 2, bz, entity);
    if (!feetPass && upFeet && upHead) {
      entity.x = nx;
      entity.z = nz;
      entity.y = by + 1;
      return true;
    }
    return false;
  }

  entity.x = nx;
  entity.z = nz;
  return true;
}

export class NpcSystem {
  npcs = [];
  companion = null;
  clock = 0;
  seededSettlements = new Set();
  lastMigratedDay = -1;

  clear() {
    this.npcs.length = 0;
    this.seededSettlements.clear();
  }

  getWanderingSettlement(settlements, dayCount = 0) {
    if (!Array.isArray(settlements) || settlements.length === 0) return null;
    const period = Math.max(0, Math.floor((Number.isFinite(dayCount) ? dayCount : 0) / 2));
    const idx = period % settlements.length;
    return settlements[idx] ?? settlements[0];
  }

  spawnForSettlement(settlement, dayCount = 0, allSettlements = null) {
    if (!settlement || !settlement.id) return [];
    if (this.seededSettlements.has(settlement.id)) {
      return this.npcs.filter(n => n.settlementId === settlement.id);
    }
    this.seededSettlements.add(settlement.id);

    const sHash = Math.abs(Math.imul(settlement.ax ^ settlement.az, 2654435761));
    const roles = ['builder', 'blacksmith', 'cartographer', 'herbalist', 'star_sentinel'];
    const wanderingHost = allSettlements ? this.getWanderingSettlement(allSettlements, dayCount) : null;
    const dimId = settlement.dim || 'overworld';
    const hasWandererInDim = this.npcs.some(n => n.role === 'wandering_astrologer' && n.dim === dimId);
    if ((!wanderingHost || wanderingHost.id === settlement.id) && !hasWandererInDim) {
      roles.push('wandering_astrologer');
    }

    const spawned = [];
    const doors = Array.isArray(settlement.homeDoors) && settlement.homeDoors.length > 0
      ? settlement.homeDoors
      : [{ x: settlement.ax + 4, y: settlement.ay + 1, z: settlement.az + 2, dir: 2, inside: { x: settlement.ax + 4, y: settlement.ay + 1, z: settlement.az } }];

    for (let i = 0; i < roles.length; i++) {
      const role = roles[i];
      const v = hash(settlement.ax + i * 19, settlement.az - i * 23, sHash ^ 0x3b21);
      const nameIdx = Math.floor(v * FIRST_NAMES_ZH.length) % FIRST_NAMES_ZH.length;
      const roleDef = NPC_ROLES[role];
      const angle = (i / roles.length) * Math.PI * 2;
      const px = settlement.ax + Math.cos(angle) * 2.6;
      const pz = settlement.az + Math.sin(angle) * 2.6;
      const homeDoor = doors[i % doors.length];
      const npc = {
        id: `${settlement.id}:${role}:${i}`,
        name: `${FIRST_NAMES_ZH[nameIdx]}（${roleDef.name}）`,
        enName: `${FIRST_NAMES_EN[nameIdx]} (${roleDef.enName})`,
        role,
        culture: settlement.culture,
        settlementId: settlement.id,
        dim: settlement.dim || 'overworld',
        x: px,
        y: settlement.ay + 1,
        z: pz,
        homeX: px,
        homeY: settlement.ay + 1,
        homeZ: pz,
        homeDoor: role === 'star_sentinel' ? null : { ...homeDoor },
        indoorPos: homeDoor?.inside ? { ...homeDoor.inside } : { x: settlement.ax, y: settlement.ay + 1, z: settlement.az },
        palette: makeNpcPalette(role, v),
        state: role === 'star_sentinel' ? 'patrol' : 'work',
        yaw: angle,
        animState: 'idle',
        animPhase: i * 1.1,
        hp: role === 'star_sentinel' ? 32 : 20,
        maxHp: role === 'star_sentinel' ? 32 : 20,
        patrolSeed: v,
        cooldown: 0,
      };
      this.npcs.push(npc);
      spawned.push(npc);
    }
    return spawned;
  }

  healPlayer(state, inventory = null, coinCost = 0) {
    if (!state || typeof state.health !== 'number') return { ok: false, reason: 'invalid_state' };
    if (coinCost > 0) {
      if (!Array.isArray(inventory) || countInInventory(inventory, 1112) < coinCost) {
        return { ok: false, reason: 'insufficient_coins' };
      }
      consumeFromInventory(inventory, 1112, coinCost, removeItem);
    }
    state.health = 20;
    state.hunger = Math.max(state.hunger ?? 20, 20);
    state.temperature = 50;
    return { ok: true, health: state.health };
  }

  recruitCompanion(opts = {}) {
    if (this.companion && this.companion.recruited) {
      return { ok: true, companion: this.companion, alreadyRecruited: true };
    }
    const inv = opts.inventory || null;
    const coinCost = Number.isInteger(opts.coinCost) ? opts.coinCost : 0;
    const useSeal = Boolean(opts.useSeal);
    if (!opts.free) {
      if (useSeal) {
        if (!Array.isArray(inv) || countInInventory(inv, 1115) < 1) {
          return { ok: false, reason: 'missing_seal' };
        }
        consumeFromInventory(inv, 1115, 1, removeItem);
      } else if (coinCost > 0) {
        if (!Array.isArray(inv) || countInInventory(inv, 1112) < coinCost) {
          return { ok: false, reason: 'insufficient_coins' };
        }
        consumeFromInventory(inv, 1112, coinCost, removeItem);
      }
    }

    const pos = opts.pos || { x: 0, y: 65, z: 0 };
    const dim = typeof opts.dim === 'string' && opts.dim ? opts.dim : 'overworld';
    this.companion = {
      id: 'companion_main',
      name: typeof opts.name === 'string' && opts.name ? opts.name : '星旅同伴・青嵐',
      enName: typeof opts.enName === 'string' && opts.enName ? opts.enName : 'Companion Seiran',
      recruited: true,
      stance: COMPANION_STANCES.includes(opts.stance) ? opts.stance : 'follow',
      dim,
      x: Number(pos.x) || 0,
      y: Number(pos.y) || 65,
      z: Number(pos.z) || 0,
      yaw: 0,
      hp: 26,
      maxHp: 26,
      animState: 'idle',
      animPhase: 0,
      attackCd: 0,
      equipment: {
        weapon: opts.weapon ?? null,
        armor: opts.armor ?? null,
        lantern: opts.lantern ?? null,
      },
      backpack: Array(9).fill(null),
      palette: { ...NPC_ROLES.companion.palette, eye: [0.96, 0.97, 0.99], pupil: [0.08, 0.12, 0.18] },
    };
    return { ok: true, companion: this.companion };
  }

  setCompanionStance(stance) {
    if (!this.companion || !this.companion.recruited) return false;
    if (!COMPANION_STANCES.includes(stance)) return false;
    this.companion.stance = stance;
    return true;
  }

  equipCompanionSlot(slotName, itemSlot) {
    if (!this.companion || !this.companion.recruited) return { ok: false, reason: 'no_companion' };
    if (slotName !== 'weapon' && slotName !== 'armor' && slotName !== 'lantern') {
      return { ok: false, reason: 'invalid_slot' };
    }
    if (itemSlot !== null && itemSlot !== undefined) {
      if (slotName === 'lantern') {
        if (itemSlot.id !== 1113 && itemSlot.id !== B.Lantern && itemSlot.id !== B.Torch) {
          return { ok: false, reason: 'wrong_category' };
        }
      } else {
        const it = itemOf(itemSlot.id);
        if (!it) return { ok: false, reason: 'invalid_item' };
        if (slotName === 'weapon' && (it.cat !== 'weapon' || it.maxStack !== 1 || !it.maxDurability)) {
          return { ok: false, reason: 'wrong_category' };
        }
        if (slotName === 'armor' && (it.cat !== 'armor' || !it.armorSlot)) {
          return { ok: false, reason: 'wrong_category' };
        }
      }
    }
    const prev = this.companion.equipment[slotName] || null;
    this.companion.equipment[slotName] = itemSlot ? { ...itemSlot } : null;
    return { ok: true, prev };
  }

  getCompanionLight(dim = null) {
    const c = this.companion;
    if (!c || !c.recruited) return null;
    if (dim && c.dim !== dim) return null;
    const holding = c.stance === 'holdLantern' || Boolean(c.equipment?.lantern);
    if (!holding) return null;
    return {
      x: c.x,
      y: c.y + 1.15,
      z: c.z,
      r: 1.0,
      g: 0.84,
      b: 0.45,
      range: 11,
    };
  }

  findNearestInteractable(px, py, pz, dim = 'overworld', maxDist = 4.5) {
    let best = null;
    let bestD = maxDist;
    if (this.companion && this.companion.recruited && this.companion.dim === dim) {
      const d = Math.hypot(this.companion.x - px, this.companion.y - py, this.companion.z - pz);
      if (d <= bestD) {
        bestD = d;
        best = { kind: 'companion', entity: this.companion, dist: d };
      }
    }
    for (const npc of this.npcs) {
      if (npc.dim !== dim) continue;
      const d = Math.hypot(npc.x - px, npc.y - py, npc.z - pz);
      if (d <= bestD) {
        bestD = d;
        best = { kind: 'npc', entity: npc, dist: d };
      }
    }
    return best;
  }

  step(world, dt, ctx = {}) {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0));
    this.clock += safeDt;
    const activeDim = ctx.dim || world?.activeDim || 'overworld';
    const worldTime = Number.isFinite(ctx.worldTime) ? ctx.worldTime : 0.2;
    const dayCount = Number.isFinite(ctx.dayCount) ? Math.floor(ctx.dayCount) : 0;
    const weather = ctx.weather || 'clear';
    const isNight = isNightTime(worldTime);
    const isStorm = weather === 'storm';
    const mobs = Array.isArray(ctx.mobs) ? ctx.mobs : [];
    const playerPos = ctx.playerPos || null;

    // 定期遷移流浪星象商
    if (Array.isArray(ctx.settlements) && ctx.settlements.length > 0 && dayCount !== this.lastMigratedDay) {
      this.lastMigratedDay = dayCount;
      const host = this.getWanderingSettlement(ctx.settlements, dayCount);
      if (host) {
        const wanderer = this.npcs.find(n => n.role === 'wandering_astrologer' && n.dim === host.dim);
        if (wanderer && wanderer.settlementId !== host.id) {
          wanderer.settlementId = host.id;
          wanderer.culture = host.culture;
          wanderer.x = host.ax + 1.5;
          wanderer.y = host.ay + 1;
          wanderer.z = host.az + 1.5;
          wanderer.homeX = wanderer.x;
          wanderer.homeY = wanderer.y;
          wanderer.homeZ = wanderer.z;
          wanderer.homeDoor = host.homeDoors?.[0] ? { ...host.homeDoors[0] } : null;
          wanderer.indoorPos = host.homeDoors?.[0]?.inside ? { ...host.homeDoors[0].inside } : { x: host.ax, y: host.ay + 1, z: host.az };
        }
      }
    }

    const doorDemand = new Map();
    if (!this._doorCooldowns) this._doorCooldowns = new Map();
    const canToggleDoor = (dk) => (this.clock - (this._doorCooldowns.get(dk) ?? -99)) >= 1.5;

    for (const npc of this.npcs) {
      if (npc.dim !== activeDim) continue;
      if (playerPos && world?.chunks && typeof world.chunks.has === 'function') {
        const nck = `${Math.floor(npc.x / 16)},${Math.floor(npc.z / 16)}`;
        if (!world.chunks.has(nck) && Math.hypot(npc.x - playerPos.x, npc.z - playerPos.z) > 48) continue;
      }
      npc.cooldown = Math.max(0, (npc.cooldown || 0) - safeDt);

      // 偵測 14m 內敵怪
      let threat = null;
      let threatDist = 14;
      for (const m of mobs) {
        if (!m || !m.hostile || m.hp <= 0) continue;
        if (m.dim && m.dim !== activeDim) continue;
        const d = Math.hypot(m.x - npc.x, m.z - npc.z);
        if (d <= threatDist) {
          threatDist = d;
          threat = m;
        }
      }

      if (npc.role === 'star_sentinel') {
        if (threat) {
          npc.state = 'combat';
          if (threatDist > 1.8) {
            const moved = stepHorizontalMove(world, npc, threat.x, threat.z, 3.6, safeDt);
            npc.animState = moved ? 'run' : 'idle';
          } else {
            npc.yaw = Math.atan2(-(threat.x - npc.x), -(threat.z - npc.z));
            npc.animState = 'attack';
            if (npc.cooldown <= 0) {
              npc.cooldown = 0.9;
              if (typeof ctx.onSentinelHit === 'function') {
                ctx.onSentinelHit(threat, 6, npc);
              } else {
                threat.hp = Math.max(0, threat.hp - 6);
              }
            }
          }
        } else {
          npc.state = 'patrol';
          const orbit = this.clock * 0.35 + npc.patrolSeed * 6.28;
          const tx = npc.homeX + Math.cos(orbit) * 4.5;
          const tz = npc.homeZ + Math.sin(orbit) * 4.5;
          const moved = stepHorizontalMove(world, npc, tx, tz, 2.2, safeDt);
          npc.animState = moved ? 'walk' : 'idle';
        }
        npc.animPhase += safeDt * (npc.animState === 'run' ? 8 : npc.animState === 'walk' ? 5 : 2);
        continue;
      }

      // 常駐 NPC 日夜／雷暴／遇敵返屋關門作息 AI
      const needShelter = isNight || isStorm || Boolean(threat);
      if (needShelter) {
        npc.state = 'shelter';
        const ix = (npc.indoorPos?.x ?? npc.homeX) + (npc.indoorPos ? 0.5 : 0);
        const iz = (npc.indoorPos?.z ?? npc.homeZ) + (npc.indoorPos ? 0.5 : 0);
        const dIndoor = Math.hypot(npc.x - ix, npc.z - iz);
        let goalX = ix, goalZ = iz;
        if (npc.homeDoor) {
          const dDoor = Math.hypot(npc.x - (npc.homeDoor.x + 0.5), npc.z - (npc.homeDoor.z + 0.5));
          if (dIndoor > 2.0 && dDoor > 0.85 && dIndoor > dDoor) {
            goalX = npc.homeDoor.x + 0.5;
            goalZ = npc.homeDoor.z + 0.5;
          }
        }
        const moved = stepHorizontalMove(world, npc, goalX, goalZ, 2.8, safeDt);
        npc.animState = moved ? 'walk' : 'idle';
        if (npc.homeDoor) {
          const { x: dx, y: dy, z: dz } = npc.homeDoor;
          const dDoor = Math.hypot(npc.x - dx, npc.z - dz);
          const dIndoorNow = Math.hypot(npc.x - ix, npc.z - iz);
          if (dIndoorNow <= 2.4 || (dDoor <= 4.5 && !moved)) {
            doorDemand.set(`${dx},${dy},${dz}`, { x: dx, y: dy, z: dz, close: true });
          }
        }
      } else {
        if (npc.homeDoor) {
          const { x: dx, y: dy, z: dz } = npc.homeDoor;
          const dk = `${dx},${dy},${dz}`;
          if (!doorDemand.has(dk)) doorDemand.set(dk, { x: dx, y: dy, z: dz, close: false });
        }
        const nearPlayer = playerPos ? Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z) : 99;
        if (nearPlayer <= 5.0) {
          npc.state = 'chat';
          npc.yaw = Math.atan2(-(playerPos.x - npc.x), -(playerPos.z - npc.z));
          npc.animState = 'idle';
        } else {
          npc.state = 'work';
          const angle = this.clock * 0.25 + npc.patrolSeed * 6.28;
          const tx = npc.homeX + Math.cos(angle) * 2.2;
          const tz = npc.homeZ + Math.sin(angle) * 2.2;
          const moved = stepHorizontalMove(world, npc, tx, tz, 1.5, safeDt);
          npc.animState = moved ? 'walk' : 'idle';
        }
      }
      npc.animPhase += safeDt * (npc.animState === 'walk' ? 4.5 : 1.8);
    }

    if (world && typeof world.get === 'function' && typeof world.setMeta === 'function') {
      for (const [dk, req] of doorDemand) {
        if (world.get(req.x, req.y, req.z) !== B.WoodDoor) continue;
        const meta = world.getMeta(req.x, req.y, req.z);
        const isOpen = (meta & 0x04) !== 0;
        if (req.close && isOpen) {
          const nextMeta = meta & ~0x04;
          world.setMeta(req.x, req.y, req.z, nextMeta);
          this._doorCooldowns.set(dk, this.clock);
          ctx.onDoorMetaChange?.(req.x, req.y, req.z, nextMeta);
        } else if (!req.close && !isOpen && canToggleDoor(dk)) {
          const nextMeta = meta | 0x04;
          world.setMeta(req.x, req.y, req.z, nextMeta);
          this._doorCooldowns.set(dk, this.clock);
          ctx.onDoorMetaChange?.(req.x, req.y, req.z, nextMeta);
        }
      }
    }

    // 冒險同伴更新
    const comp = this.companion;
    if (comp && comp.recruited) {
      comp.attackCd = Math.max(0, (comp.attackCd || 0) - safeDt);
      if (comp.dim !== activeDim && playerPos && comp.stance !== 'stay') {
        comp.dim = activeDim;
        comp.x = playerPos.x + 1.8;
        comp.z = playerPos.z + 1.8;
        let ty = playerPos.y;
        if (world && typeof world.get === 'function') {
          const bx = Math.floor(comp.x), bz = Math.floor(comp.z), by0 = Math.floor(ty);
          for (let dy = 0; dy <= 5 && by0 - dy >= 1; dy++) {
            if (isSolid(world.get(bx, by0 - dy - 1, bz)) && !isSolid(world.get(bx, by0 - dy, bz))) {
              ty = by0 - dy;
              break;
            }
          }
        }
        comp.y = ty;
      }
      if (comp.dim !== activeDim) {
        comp.animState = 'idle';
        return;
      }

      if (comp.stance === 'stay') {
        comp.animState = 'idle';
        if (playerPos) comp.yaw = Math.atan2(-(playerPos.x - comp.x), -(playerPos.z - comp.z));
      } else if (comp.stance === 'aggro') {
        let target = null;
        let bestD = 12;
        for (const m of mobs) {
          if (!m || !m.hostile || m.hp <= 0) continue;
          if (m.dim && m.dim !== activeDim) continue;
          const dComp = Math.hypot(m.x - comp.x, m.z - comp.z);
          const dPlayer = playerPos ? Math.hypot(m.x - playerPos.x, m.z - playerPos.z) : dComp;
          if ((dComp <= 12 || dPlayer <= 12) && dComp < bestD) {
            bestD = dComp;
            target = m;
          }
        }
        if (target) {
          if (bestD > 1.8) {
            const moved = stepHorizontalMove(world, comp, target.x, target.z, 4.6, safeDt);
            comp.animState = moved ? 'run' : 'idle';
          } else {
            comp.yaw = Math.atan2(-(target.x - comp.x), -(target.z - comp.z));
            comp.animState = 'attack';
            if (comp.attackCd <= 0) {
              comp.attackCd = 0.75;
              const wepInfo = comp.equipment?.weapon ? itemOf(comp.equipment.weapon.id) : null;
              const dmg = 4 + (wepInfo?.damage || 0);
              if (typeof ctx.onCompanionAttack === 'function') {
                ctx.onCompanionAttack(target, dmg, comp);
              } else {
                target.hp = Math.max(0, target.hp - dmg);
              }
            }
          }
        } else if (playerPos) {
          const distP = Math.hypot(playerPos.x - comp.x, playerPos.z - comp.z);
          if (distP > 3.2) {
            const moved = stepHorizontalMove(world, comp, playerPos.x, playerPos.z, 4.4, safeDt);
            comp.animState = moved ? 'walk' : 'idle';
          } else {
            comp.animState = 'idle';
          }
        }
      } else if (playerPos) {
        // 'follow' 或 'holdLantern'
        const targetDist = comp.stance === 'holdLantern' ? 1.8 : 2.8;
        const distP = Math.hypot(playerPos.x - comp.x, playerPos.z - comp.z);
        if (distP > 28) {
          comp.x = playerPos.x + 1.6;
          comp.z = playerPos.z + 1.6;
          let ty = playerPos.y;
          if (world && typeof world.get === 'function') {
            const bx = Math.floor(comp.x), bz = Math.floor(comp.z), by0 = Math.floor(ty);
            for (let dy = 0; dy <= 5 && by0 - dy >= 1; dy++) {
              if (isSolid(world.get(bx, by0 - dy - 1, bz)) && !isSolid(world.get(bx, by0 - dy, bz))) {
                ty = by0 - dy;
                break;
              }
            }
          }
          comp.y = ty;
          comp.animState = 'idle';
        } else if (distP > targetDist) {
          const moved = stepHorizontalMove(world, comp, playerPos.x, playerPos.z, 4.4, safeDt);
          comp.animState = moved ? 'walk' : 'idle';
        } else {
          comp.animState = 'idle';
          comp.yaw = Math.atan2(-(playerPos.x - comp.x), -(playerPos.z - comp.z));
        }
      }
      comp.animPhase += safeDt * (comp.animState === 'run' ? 8 : comp.animState === 'walk' ? 5 : 2);
    }
  }

  serializeState() {
    return {
      companion: this.companion ? JSON.parse(JSON.stringify(this.companion)) : null,
      npcStates: {
        lastMigratedDay: this.lastMigratedDay,
        npcs: this.npcs.slice(0, 48).map(n => ({
          id: n.id,
          role: n.role,
          settlementId: n.settlementId,
          dim: n.dim,
          x: n.x,
          y: n.y,
          z: n.z,
          state: n.state,
        })),
      },
    };
  }

  restoreState(companionData = null, npcStatesData = null) {
    if (companionData && typeof companionData === 'object' && companionData.recruited) {
      this.companion = {
        id: 'companion_main',
        name: typeof companionData.name === 'string' && companionData.name ? companionData.name : '星旅同伴・青嵐',
        enName: typeof companionData.enName === 'string' && companionData.enName ? companionData.enName : 'Companion Seiran',
        recruited: true,
        stance: COMPANION_STANCES.includes(companionData.stance) ? companionData.stance : 'follow',
        dim: typeof companionData.dim === 'string' && companionData.dim ? companionData.dim : 'overworld',
        x: Number.isFinite(companionData.x) ? companionData.x : 0,
        y: Number.isFinite(companionData.y) ? companionData.y : 65,
        z: Number.isFinite(companionData.z) ? companionData.z : 0,
        yaw: Number.isFinite(companionData.yaw) ? companionData.yaw : 0,
        hp: Number.isFinite(companionData.hp) ? Math.max(1, Math.min(40, companionData.hp)) : 26,
        maxHp: Number.isFinite(companionData.maxHp) ? Math.max(1, Math.min(40, companionData.maxHp)) : 26,
        animState: 'idle',
        animPhase: 0,
        attackCd: 0,
        equipment: {
          weapon: companionData.equipment?.weapon ?? null,
          armor: companionData.equipment?.armor ?? null,
          lantern: companionData.equipment?.lantern ?? null,
        },
        backpack: Array.isArray(companionData.backpack)
          ? Array.from({ length: 9 }, (_, i) => companionData.backpack[i] ?? null)
          : Array(9).fill(null),
        palette: { ...NPC_ROLES.companion.palette, eye: [0.96, 0.97, 0.99], pupil: [0.08, 0.12, 0.18] },
      };
    } else {
      this.companion = null;
    }

    if (npcStatesData && typeof npcStatesData === 'object' && Array.isArray(npcStatesData.npcs) && npcStatesData.npcs.length > 0) {
      if (Number.isInteger(npcStatesData.lastMigratedDay)) {
        this.lastMigratedDay = npcStatesData.lastMigratedDay;
      }
    } else {
      this.lastMigratedDay = -1;
    }
  }
}

function hexToRgbNorm(hex, fallback) {
  if (typeof hex !== 'string' || hex[0] !== '#') return fallback;
  const n = parseInt(hex.slice(1, 7), 16);
  if (!Number.isFinite(n)) return fallback;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function buildNpcGeometry(npcs = [], companion = null, time = 0, playerPos = null) {
  const pos = [];
  const col = [];
  const list = Array.isArray(npcs) ? npcs : [];

  for (const npc of list) {
    if (!npc || !Number.isFinite(npc.x) || !Number.isFinite(npc.y) || !Number.isFinite(npc.z)) continue;
    if (playerPos && Math.hypot(npc.x - playerPos.x, npc.z - playerPos.z) > 96) continue;
    const pose = sampleAnimationPose('humanoid', npc.animState || 'idle', (npc.animPhase || 0) + time * 0.2, 0, 0);
    const heldItem = npc.role === 'star_sentinel'
      ? { kind: 'weapon', color: [0.46, 0.92, 0.96] }
      : npc.role === 'wandering_astrologer'
        ? { kind: 'staff', color: [0.54, 0.94, 0.90] }
        : null;
    appendRigGeometry(pos, col, 'humanoid', pose, { x: npc.x, y: npc.y, z: npc.z }, npc.yaw || 0, 0.96, npc.palette || NPC_ROLES.builder.palette, null, heldItem ? { heldItem } : null);
  }

  if (companion && companion.recruited && Number.isFinite(companion.x) && Number.isFinite(companion.y) && Number.isFinite(companion.z)) {
    const pose = sampleAnimationPose('humanoid', companion.animState || 'idle', (companion.animPhase || 0) + time * 0.2, 0, 0);
    let heldItem = null;
    if (companion.stance === 'holdLantern' || companion.equipment?.lantern) {
      heldItem = { kind: 'lantern', color: [1.0, 0.86, 0.42], glowColor: [1.0, 0.90, 0.48] };
    } else if (companion.equipment?.weapon) {
      const it = itemOf(companion.equipment.weapon.id);
      heldItem = { kind: 'weapon', color: hexToRgbNorm(it?.color, [0.80, 0.88, 0.96]) };
    }
    const basePal = companion.palette || NPC_ROLES.companion.palette;
    let pal = basePal;
    if (companion.equipment?.armor) {
      const arm = itemOf(companion.equipment.armor.id);
      if (arm) pal = { ...basePal, body: hexToRgbNorm(arm.color, basePal.body) };
    }
    appendRigGeometry(pos, col, 'humanoid', pose, { x: companion.x, y: companion.y, z: companion.z }, companion.yaw || 0, 0.96, pal, null, heldItem ? { heldItem } : null);
  }

  return { pos: new Float32Array(pos), col: new Float32Array(col), count: pos.length / 3 };
}
