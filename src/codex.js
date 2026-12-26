// 探索圖鑑、16 項成就里程碑與 4 大季節慶典系統（純邏輯，不碰 DOM）。
import { BLOCKS } from './blocks.js';
import { BOSS_DEFS } from './bosses.js';

export const ACHIEVEMENT_DEFS = Object.freeze([
  Object.freeze({ id: 'first_harvest',  name: '初嘗豐收',   enName: 'First Harvest',     desc: '收穫第一株成熟農作物',     enDesc: 'Harvest your first mature crop',          xpReward: 10 }),
  Object.freeze({ id: 'farm_master',    name: '四季農師',   enName: 'Seasonal Farmer',   desc: '累計收穫 12 株作物',       enDesc: 'Harvest 12 mature crops',                 xpReward: 25 }),
  Object.freeze({ id: 'first_cook',     name: '星夜主廚',   enName: 'Campfire Chef',     desc: '烹調或釀造 1 道進階料理',  enDesc: 'Cook or brew an advanced dish/elixir',    xpReward: 12 }),
  Object.freeze({ id: 'first_enchant',  name: '符文初啟',   enName: 'Arcane Initiate',   desc: '於星紋附魔台完成首次附魔', enDesc: 'Enchant an item at an Enchanting Table',  xpReward: 18 }),
  Object.freeze({ id: 'enchant_master', name: '附魔宗師',   enName: 'Master Enchanter',  desc: '累計完成 5 次附魔',        enDesc: 'Complete 5 enchantments',                 xpReward: 35 }),
  Object.freeze({ id: 'relic_awakened', name: '遺物覺醒',   enName: 'Relic Awakened',    desc: '施放一次 Boss 遺物主動技', enDesc: 'Trigger a Boss Relic active skill',       xpReward: 20 }),
  Object.freeze({ id: 'set_sail',       name: '乘風破浪',   enName: 'Maiden Voyage',     desc: '建造並部署一艘載具',       enDesc: 'Craft and deploy a Sailboat or Skyship',  xpReward: 20 }),
  Object.freeze({ id: 'biome_5',        name: '山海旅人',   enName: 'Wanderer (5)',      desc: '探索 5 種不同生態系',      enDesc: 'Discover 5 distinct biomes',              xpReward: 15 }),
  Object.freeze({ id: 'biome_12',       name: '穹頂測繪師', enName: 'Cartographer (12)', desc: '探索 12 種不同生態系',     enDesc: 'Discover 12 distinct biomes',             xpReward: 30 }),
  Object.freeze({ id: 'block_20',       name: '博物採集者', enName: 'Collector (20)',    desc: '記錄 20 種不同方塊',       enDesc: 'Catalog 20 distinct blocks',              xpReward: 15 }),
  Object.freeze({ id: 'block_50',       name: '萬物圖鑑',   enName: 'Archivist (50)',    desc: '記錄 50 種不同方塊',       enDesc: 'Catalog 50 distinct blocks',              xpReward: 35 }),
  Object.freeze({ id: 'miner_100',      name: '地心掘進者', enName: 'Deep Excavator',    desc: '累計開採 100 個方塊',      enDesc: 'Break 100 blocks',                        xpReward: 20 }),
  Object.freeze({ id: 'first_boss',     name: '首領討伐者', enName: 'Boss Slayer',       desc: '擊敗任意 1 位世界首領',    enDesc: 'Defeat any World Boss',                   xpReward: 40 }),
  Object.freeze({ id: 'boss_3',         name: '傳奇獵手',   enName: 'Mythic Hunter',     desc: '累計擊敗 3 位不同首領',    enDesc: 'Defeat 3 distinct World Bosses',          xpReward: 65 }),
  Object.freeze({ id: 'festival_guest', name: '慶典旅者',   enName: 'Festival Guest',    desc: '參與一次世界季節慶典',     enDesc: 'Witness a seasonal world festival',       xpReward: 15 }),
  Object.freeze({ id: 'mob_5',          name: '生態學者',   enName: 'Naturalist',        desc: '記錄 5 種以上生物',        enDesc: 'Encounter 5 distinct creatures',          xpReward: 18 }),
]);

export const SEASONAL_FESTIVALS = Object.freeze([
  Object.freeze({ id: 'blossom_starlight', dayMod: 2,  season: 'spring', name: '春櫻星燈祭', enName: 'Blossom Lantern Fest', color: '#ffb8d4', desc: '春季作物生長 +50% · 天燈升空',         enDesc: '+50% crop growth · floating lanterns',  cropMult: 1.5, vehicleMult: 1.0, harvestDouble: false, enchantDiscount: 0,    xpMult: 1.25 }),
  Object.freeze({ id: 'azure_regatta',     dayMod: 5,  season: 'summer', name: '蔚海揚帆節', enName: 'Azure Regatta',        color: '#6ce8ff', desc: '載具航速 +25% · 經驗 +25%',           enDesc: '+25% vehicle speed · +25% XP',          cropMult: 1.0, vehicleMult: 1.25, harvestDouble: false, enchantDiscount: 0,   xpMult: 1.25 }),
  Object.freeze({ id: 'golden_harvest',    dayMod: 8,  season: 'autumn', name: '金穗豐收祭', enName: 'Golden Harvest Fest',  color: '#ffd26b', desc: '成熟農作物收穫雙倍產量！',             enDesc: 'Double mature crop harvest yields!',    cropMult: 1.25, vehicleMult: 1.0, harvestDouble: true, enchantDiscount: 0,    xpMult: 1.25 }),
  Object.freeze({ id: 'aurora_solstice',   dayMod: 11, season: 'winter', name: '極光冬至典', enName: 'Aurora Solstice',      color: '#a896ff', desc: '附魔台等級門檻 -25% · 經驗 +50%',     enDesc: '-25% enchant level req · +50% XP',      cropMult: 1.0, vehicleMult: 1.0, harvestDouble: false, enchantDiscount: 0.25, xpMult: 1.5 }),
]);

export function getActiveFestival(dayCount = 0, seasonId = null) {
  const mod = ((Math.floor(Number(dayCount) || 0) % 12) + 12) % 12;
  if (seasonId) {
    for (const f of SEASONAL_FESTIVALS) {
      if (f.season === seasonId && (mod === f.dayMod || mod % 3 === 2)) return f;
    }
    return null;
  }
  for (const f of SEASONAL_FESTIVALS) {
    if (mod === f.dayMod) return f;
  }
  return null;
}

export function buildFestivalGeometry(playerPos, festival, clock = 0) {
  if (!playerPos || !festival) return { positions: new Float32Array(0), colors: new Float32Array(0) };
  const hex = festival.color || '#ffd26b';
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const pos = [];
  const col = [];
  const count = 14;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + clock * 0.08;
    const rad = 14 + (i % 4) * 7;
    const rise = ((clock * 0.9 + i * 2.7) % 18);
    const lx = playerPos.x + Math.cos(ang) * rad;
    const ly = playerPos.y + 4 + rise;
    const lz = playerPos.z + Math.sin(ang) * rad;
    const s = 0.22;
    pos.push(
      lx - s, ly - s, lz, lx + s, ly - s, lz, lx, ly + s * 1.4, lz,
      lx, ly - s, lz - s, lx, ly - s, lz + s, lx, ly + s * 1.4, lz,
    );
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col) };
}

export class CodexSystem {
  biomes = new Set();
  blocks = new Set();
  mobs = new Set();
  bosses = new Set();
  crops = new Set();
  unlocked = new Set();
  counters = {
    blocksBroken: 0,
    cropsHarvested: 0,
    enchantsDone: 0,
    relicUses: 0,
    vehiclesBuilt: 0,
    dishesCooked: 0,
    festivalsJoined: 0,
  };

  _unlock(id, newly) {
    if (this.unlocked.has(id)) return;
    const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
    if (!def) return;
    this.unlocked.add(id);
    newly.push(def);
  }

  _checkAll() {
    const newly = [];
    if (this.counters.cropsHarvested >= 1) this._unlock('first_harvest', newly);
    if (this.counters.cropsHarvested >= 12) this._unlock('farm_master', newly);
    if (this.counters.dishesCooked >= 1) this._unlock('first_cook', newly);
    if (this.counters.enchantsDone >= 1) this._unlock('first_enchant', newly);
    if (this.counters.enchantsDone >= 5) this._unlock('enchant_master', newly);
    if (this.counters.relicUses >= 1) this._unlock('relic_awakened', newly);
    if (this.counters.vehiclesBuilt >= 1) this._unlock('set_sail', newly);
    if (this.biomes.size >= 5) this._unlock('biome_5', newly);
    if (this.biomes.size >= 12) this._unlock('biome_12', newly);
    if (this.blocks.size >= 20) this._unlock('block_20', newly);
    if (this.blocks.size >= 50) this._unlock('block_50', newly);
    if (this.counters.blocksBroken >= 100) this._unlock('miner_100', newly);
    if (this.bosses.size >= 1) this._unlock('first_boss', newly);
    if (this.bosses.size >= 3) this._unlock('boss_3', newly);
    if (this.counters.festivalsJoined >= 1) this._unlock('festival_guest', newly);
    if (this.mobs.size >= 5) this._unlock('mob_5', newly);
    return newly;
  }

  recordBiome(biomeId) {
    if (!biomeId) return [];
    this.biomes.add(String(biomeId));
    return this._checkAll();
  }

  recordBlock(blockId, broken = false) {
    if (Number.isInteger(blockId) && blockId > 0) this.blocks.add(blockId);
    if (broken) this.counters.blocksBroken += 1;
    return this._checkAll();
  }

  recordMob(mobType) {
    if (mobType) this.mobs.add(String(mobType));
    return this._checkAll();
  }

  recordBoss(bossId) {
    if (bossId) this.bosses.add(String(bossId));
    return this._checkAll();
  }

  recordCrop(cropId) {
    if (cropId) this.crops.add(cropId);
    this.counters.cropsHarvested += 1;
    return this._checkAll();
  }

  recordEnchant() {
    this.counters.enchantsDone += 1;
    return this._checkAll();
  }

  recordRelicUse() {
    this.counters.relicUses += 1;
    return this._checkAll();
  }

  recordVehicle() {
    this.counters.vehiclesBuilt += 1;
    return this._checkAll();
  }

  recordCook() {
    this.counters.dishesCooked += 1;
    return this._checkAll();
  }

  recordFestival(festId) {
    if (!festId) return [];
    this.counters.festivalsJoined = Math.max(1, this.counters.festivalsJoined);
    return this._checkAll();
  }

  getSummary() {
    return {
      biomes: this.biomes.size,
      biomesTotal: 21,
      blocks: this.blocks.size,
      blocksTotal: BLOCKS.length - 1,
      mobs: this.mobs.size,
      mobsTotal: 23,
      bosses: this.bosses.size,
      bossesTotal: Object.keys(BOSS_DEFS).length,
      achievements: this.unlocked.size,
      achievementsTotal: ACHIEVEMENT_DEFS.length,
    };
  }

  toJSON() {
    return {
      biomes: [...this.biomes],
      blocks: [...this.blocks],
      mobs: [...this.mobs],
      bosses: [...this.bosses],
      crops: [...this.crops],
      unlocked: [...this.unlocked],
      counters: { ...this.counters },
    };
  }

  clear() {
    this.biomes.clear();
    this.blocks.clear();
    this.mobs.clear();
    this.bosses.clear();
    this.crops.clear();
    this.unlocked.clear();
    for (const k of Object.keys(this.counters)) this.counters[k] = 0;
  }

  fromJSON(raw) {
    this.clear();
    if (!raw || typeof raw !== 'object') return;
    this.biomes = new Set(Array.isArray(raw.biomes) ? raw.biomes : []);
    this.blocks = new Set(Array.isArray(raw.blocks) ? raw.blocks : []);
    this.mobs = new Set(Array.isArray(raw.mobs) ? raw.mobs : []);
    this.bosses = new Set(Array.isArray(raw.bosses) ? raw.bosses : []);
    this.crops = new Set(Array.isArray(raw.crops) ? raw.crops : []);
    this.unlocked = new Set(Array.isArray(raw.unlocked) ? raw.unlocked : []);
    if (raw.counters && typeof raw.counters === 'object') {
      for (const k of Object.keys(this.counters)) {
        const v = Number(raw.counters[k]);
        if (Number.isFinite(v) && v >= 0) this.counters[k] = Math.floor(v);
      }
    }
  }
}
