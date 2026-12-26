// 探索圖鑑、36 項分類成就里程碑與 4 大季節慶典系統（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { BLOCKS } from './blocks.js';
import { BOSS_DEFS } from './bosses.js';

export const ACHIEVEMENT_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'explore', name: '探索冒險', enName: 'Exploration' }),
  Object.freeze({ id: 'mining',  name: '採掘建築', enName: 'Mining & Building' }),
  Object.freeze({ id: 'combat',  name: '戰鬥討伐', enName: 'Combat & Bosses' }),
  Object.freeze({ id: 'craft',   name: '鍛造附魔', enName: 'Crafting & Arcane' }),
  Object.freeze({ id: 'farming', name: '農耕料理', enName: 'Farming & Cooking' }),
  Object.freeze({ id: 'tech',    name: '科技聚落', enName: 'Tech & Settlements' }),
]);

export const ACHIEVEMENT_DEFS = Object.freeze([
  // 探索冒險 (6)
  Object.freeze({ id: 'biome_5',        cat: 'explore', icon: 'compass',  target: 5,   name: '山海旅人',     enName: 'Wanderer (5)',       desc: '探索 5 種不同生態系',           enDesc: 'Discover 5 distinct biomes',               xpReward: 15 }),
  Object.freeze({ id: 'biome_12',       cat: 'explore', icon: 'map',      target: 12,  name: '穹頂測繪師',   enName: 'Cartographer (12)',  desc: '探索 12 種不同生態系',          enDesc: 'Discover 12 distinct biomes',              xpReward: 30 }),
  Object.freeze({ id: 'biome_all',      cat: 'explore', icon: 'globe',    target: 21,  name: '寰宇行者',     enName: 'World Walker (21)',  desc: '踏遍全部 21 種生態系',          enDesc: 'Discover all 21 distinct biomes',          xpReward: 80 }),
  Object.freeze({ id: 'dim_traveler',   cat: 'explore', icon: 'portal',   target: 2,   name: '異界訪客',     enName: 'Rift Traveler',      desc: '踏入 2 個不同維度',             enDesc: 'Visit 2 distinct dimensions',              xpReward: 25 }),
  Object.freeze({ id: 'dim_master',     cat: 'explore', icon: 'star',     target: 4,   name: '四界征服者',   enName: 'Dimension Master',   desc: '踏遍主世界、雲穹、熾核與星淵',  enDesc: 'Visit all 4 dimensions',                   xpReward: 75 }),
  Object.freeze({ id: 'festival_guest', cat: 'explore', icon: 'lantern',  target: 1,   name: '慶典旅者',     enName: 'Festival Guest',     desc: '參與一次世界季節慶典',          enDesc: 'Witness a seasonal world festival',        xpReward: 15 }),

  // 採掘建築 (6)
  Object.freeze({ id: 'miner_100',      cat: 'mining',  icon: 'pickaxe',  target: 100, name: '地心掘進者',   enName: 'Deep Excavator',     desc: '累計開採 100 個方塊',           enDesc: 'Break 100 blocks',                         xpReward: 20 }),
  Object.freeze({ id: 'miner_500',      cat: 'mining',  icon: 'gem',      target: 500, name: '礦脈之王',     enName: 'Vein Monarch',       desc: '累計開採 500 個方塊',           enDesc: 'Break 500 blocks',                         xpReward: 50 }),
  Object.freeze({ id: 'block_20',       cat: 'mining',  icon: 'box',      target: 20,  name: '博物採集者',   enName: 'Collector (20)',     desc: '記錄 20 種不同方塊',            enDesc: 'Catalog 20 distinct blocks',               xpReward: 15 }),
  Object.freeze({ id: 'block_50',       cat: 'mining',  icon: 'archive',  target: 50,  name: '萬物圖鑑',     enName: 'Archivist (50)',     desc: '記錄 50 種不同方塊',            enDesc: 'Catalog 50 distinct blocks',               xpReward: 35 }),
  Object.freeze({ id: 'torch_bearer',   cat: 'mining',  icon: 'torch',    target: 16,  name: '洞穴點燈人',   enName: 'Torchbearer',        desc: '插上 16 支火把照亮地面或牆壁',  enDesc: 'Place 16 floor or wall torches',           xpReward: 18 }),
  Object.freeze({ id: 'architect_300',  cat: 'mining',  icon: 'castle',   target: 300, name: '星界建築師',   enName: 'Master Architect',   desc: '累計放置 300 個方塊',           enDesc: 'Place 300 blocks',                         xpReward: 45 }),

  // 戰鬥討伐 (6)
  Object.freeze({ id: 'mob_5',          cat: 'combat',  icon: 'paw',      target: 5,   name: '生態學者',     enName: 'Naturalist',         desc: '記錄 5 種以上生物',             enDesc: 'Encounter 5 distinct creatures',           xpReward: 18 }),
  Object.freeze({ id: 'hunter_10',      cat: 'combat',  icon: 'sword',    target: 10,  name: '荒野獵手',     enName: 'Wilds Hunter',       desc: '累計擊敗 10 隻生物',            enDesc: 'Defeat 10 creatures',                      xpReward: 22 }),
  Object.freeze({ id: 'slayer_50',      cat: 'combat',  icon: 'shield',   target: 50,  name: '破影戰士',     enName: 'Shadow Slayer',      desc: '累計擊敗 50 隻生物',            enDesc: 'Defeat 50 creatures',                      xpReward: 55 }),
  Object.freeze({ id: 'first_boss',     cat: 'combat',  icon: 'skull',    target: 1,   name: '首領討伐者',   enName: 'Boss Slayer',        desc: '擊敗任意 1 位世界首領',         enDesc: 'Defeat any World Boss',                    xpReward: 40 }),
  Object.freeze({ id: 'boss_3',         cat: 'combat',  icon: 'crown',    target: 3,   name: '傳奇獵手',     enName: 'Mythic Hunter',      desc: '累計擊敗 3 位不同首領',         enDesc: 'Defeat 3 distinct World Bosses',           xpReward: 65 }),
  Object.freeze({ id: 'boss_all',       cat: 'combat',  icon: 'trophy',   target: 7,   name: '七王終結者',   enName: 'Pantheon Vanquisher',desc: '擊敗全部 7 位世界首領',         enDesc: 'Defeat all 7 World Bosses',                xpReward: 120 }),

  // 鍛造附魔 (6)
  Object.freeze({ id: 'first_craft',    cat: 'craft',   icon: 'hammer',   target: 1,   name: '匠心初醒',     enName: 'First Craft',        desc: '透過合成格完成 1 次物品製作',   enDesc: 'Craft an item in the crafting grid',       xpReward: 10 }),
  Object.freeze({ id: 'artisan_30',     cat: 'craft',   icon: 'anvil',    target: 30,  name: '巧匠大師',     enName: 'Master Artisan',     desc: '累計完成 30 次物品合成',        enDesc: 'Craft 30 items',                           xpReward: 35 }),
  Object.freeze({ id: 'builder_50',     cat: 'craft',   icon: 'brick',    target: 50,  name: '築夢工兵',     enName: 'Mason Builder',      desc: '累計放置 50 個建築方塊',        enDesc: 'Place 50 blocks',                          xpReward: 18 }),
  Object.freeze({ id: 'first_enchant',  cat: 'craft',   icon: 'book',     target: 1,   name: '符文初啟',     enName: 'Arcane Initiate',    desc: '於星紋附魔台完成首次附魔',      enDesc: 'Enchant an item at an Enchanting Table',   xpReward: 18 }),
  Object.freeze({ id: 'enchant_master', cat: 'craft',   icon: 'sparkle',  target: 5,   name: '附魔宗師',     enName: 'Master Enchanter',   desc: '累計完成 5 次附魔',             enDesc: 'Complete 5 enchantments',                  xpReward: 35 }),
  Object.freeze({ id: 'relic_awakened', cat: 'craft',   icon: 'relic',    target: 1,   name: '遺物覺醒',     enName: 'Relic Awakened',     desc: '施放一次 Boss 遺物主動技',      enDesc: 'Trigger a Boss Relic active skill',        xpReward: 20 }),

  // 農耕料理 (6)
  Object.freeze({ id: 'first_harvest',  cat: 'farming', icon: 'sprout',   target: 1,   name: '初嘗豐收',     enName: 'First Harvest',      desc: '收穫第一株成熟農作物',          enDesc: 'Harvest your first mature crop',           xpReward: 10 }),
  Object.freeze({ id: 'farm_master',    cat: 'farming', icon: 'wheat',    target: 12,  name: '四季農師',     enName: 'Seasonal Farmer',    desc: '累計收穫 12 株成熟作物',        enDesc: 'Harvest 12 mature crops',                  xpReward: 25 }),
  Object.freeze({ id: 'crop_all',       cat: 'farming', icon: 'lotus',    target: 4,   name: '四時佳禾',     enName: 'Four-Season Crops',  desc: '收穫全部 4 種季節農作物',       enDesc: 'Harvest all 4 seasonal crop types',        xpReward: 40 }),
  Object.freeze({ id: 'first_cook',     cat: 'farming', icon: 'soup',     target: 1,   name: '星夜主廚',     enName: 'Campfire Chef',      desc: '烹調或釀造 1 道進階料理',       enDesc: 'Cook or brew an advanced dish/elixir',     xpReward: 12 }),
  Object.freeze({ id: 'chef_10',        cat: 'farming', icon: 'cake',     target: 10,  name: '宮廷御廚',     enName: 'Royal Chef',         desc: '累計烹調／釀造 10 道料理藥劑',  enDesc: 'Cook or brew 10 dishes or elixirs',        xpReward: 38 }),
  Object.freeze({ id: 'tamer_1',        cat: 'farming', icon: 'heart',    target: 1,   name: '牧野知音',     enName: 'Beast Friend',       desc: '成功馴服 1 隻動物夥伴',         enDesc: 'Tame a wild animal companion',             xpReward: 22 }),

  // 科技聚落 (6)
  Object.freeze({ id: 'set_sail',       cat: 'tech',    icon: 'boat',     target: 1,   name: '乘風破浪',     enName: 'Maiden Voyage',      desc: '建造並部署一艘載具',            enDesc: 'Craft and deploy a Sailboat or Skyship',   xpReward: 20 }),
  Object.freeze({ id: 'sky_captain',    cat: 'tech',    icon: 'ship',     target: 3,   name: '蒼穹艦長',     enName: 'Sky Captain',        desc: '累計部署 3 艘帆船或飛艇',       enDesc: 'Deploy 3 Sailboats or Skyships',           xpReward: 45 }),
  Object.freeze({ id: 'rail_pioneer',   cat: 'tech',    icon: 'rail',     target: 1,   name: '軌道先驅',     enName: 'Rail Pioneer',       desc: '部署 1 輛鐵軌礦車或貨運礦車',   enDesc: 'Deploy a Minecart on rails',               xpReward: 20 }),
  Object.freeze({ id: 'merchant_friend',cat: 'tech',    icon: 'coin',     target: 3,   name: '商隊貴賓',     enName: 'Caravan Patron',     desc: '與聚落 NPC 完成 3 次交易',      enDesc: 'Complete 3 trades with settlement NPCs',   xpReward: 28 }),
  Object.freeze({ id: 'quest_hero',     cat: 'tech',    icon: 'scroll',   target: 2,   name: '聚落英雄',     enName: 'Settlement Hero',    desc: '完成並交付 2 項聚落委託',       enDesc: 'Complete 2 settlement quests',             xpReward: 38 }),
  Object.freeze({ id: 'event_witness',  cat: 'tech',    icon: 'meteor',   target: 1,   name: '天象見證者',   enName: 'Event Witness',      desc: '親歷 1 次世界奇遇或天象事件',   enDesc: 'Witness a dynamic world event',            xpReward: 20 }),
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
  dimensions = new Set();
  unlocked = new Set();
  counters = {
    blocksBroken: 0,
    blocksPlaced: 0,
    torchesPlaced: 0,
    itemsCrafted: 0,
    mobsDefeated: 0,
    cropsHarvested: 0,
    enchantsDone: 0,
    relicUses: 0,
    vehiclesBuilt: 0,
    cartsPlaced: 0,
    dishesCooked: 0,
    tamedCount: 0,
    tradesDone: 0,
    questsCompleted: 0,
    festivalsJoined: 0,
    eventsJoined: 0,
  };

  _rawProgress(id) {
    const c = this.counters;
    switch (id) {
      case 'biome_5':
      case 'biome_12':
      case 'biome_all':       return this.biomes.size;
      case 'dim_traveler':
      case 'dim_master':      return this.dimensions.size;
      case 'festival_guest':  return c.festivalsJoined;
      case 'miner_100':
      case 'miner_500':       return c.blocksBroken;
      case 'block_20':
      case 'block_50':        return this.blocks.size;
      case 'torch_bearer':    return c.torchesPlaced;
      case 'builder_50':
      case 'architect_300':   return c.blocksPlaced;
      case 'mob_5':           return this.mobs.size;
      case 'hunter_10':
      case 'slayer_50':       return c.mobsDefeated;
      case 'first_boss':
      case 'boss_3':
      case 'boss_all':        return this.bosses.size;
      case 'first_craft':
      case 'artisan_30':      return c.itemsCrafted;
      case 'first_enchant':
      case 'enchant_master':  return c.enchantsDone;
      case 'relic_awakened':  return c.relicUses;
      case 'first_harvest':
      case 'farm_master':     return c.cropsHarvested;
      case 'crop_all':        return this.crops.size;
      case 'first_cook':
      case 'chef_10':         return c.dishesCooked;
      case 'tamer_1':         return c.tamedCount;
      case 'set_sail':
      case 'sky_captain':     return c.vehiclesBuilt;
      case 'rail_pioneer':    return c.cartsPlaced;
      case 'merchant_friend': return c.tradesDone;
      case 'quest_hero':      return c.questsCompleted;
      case 'event_witness':   return c.eventsJoined;
      default:                return 0;
    }
  }

  getAchievementProgress(defOrId) {
    const def = typeof defOrId === 'string'
      ? ACHIEVEMENT_DEFS.find(a => a.id === defOrId)
      : defOrId;
    if (!def) return { cur: 0, max: 1, pct: 0, done: false };
    const max = Math.max(1, Number(def.target) || 1);
    const done = this.unlocked.has(def.id);
    const cur = done ? max : Math.min(max, Math.max(0, this._rawProgress(def.id)));
    return { cur, max, pct: Math.min(100, Math.round((cur / max) * 100)), done };
  }

  _unlock(id, newly) {
    if (this.unlocked.has(id)) return;
    const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
    if (!def) return;
    this.unlocked.add(id);
    newly.push(def);
  }

  _checkAll() {
    const newly = [];
    for (const def of ACHIEVEMENT_DEFS) {
      if (this.unlocked.has(def.id)) continue;
      if (this._rawProgress(def.id) >= (def.target || 1)) {
        this._unlock(def.id, newly);
      }
    }
    return newly;
  }

  recordBiome(biomeId) {
    if (!biomeId) return [];
    this.biomes.add(String(biomeId));
    return this._checkAll();
  }

  recordDimension(dimId) {
    if (!dimId) return [];
    this.dimensions.add(String(dimId));
    return this._checkAll();
  }

  recordBlock(blockId, broken = false) {
    if (Number.isInteger(blockId) && blockId > 0) this.blocks.add(blockId);
    if (broken) this.counters.blocksBroken += 1;
    return this._checkAll();
  }

  recordPlace(blockId) {
    if (Number.isInteger(blockId) && blockId > 0) this.blocks.add(blockId);
    this.counters.blocksPlaced += 1;
    if (blockId === B.Torch) this.counters.torchesPlaced += 1;
    return this._checkAll();
  }

  recordCraft(qty = 1) {
    this.counters.itemsCrafted += Math.max(1, Math.floor(Number(qty) || 1));
    return this._checkAll();
  }

  recordMob(mobType, defeated = false) {
    if (mobType) this.mobs.add(String(mobType));
    if (defeated) this.counters.mobsDefeated += 1;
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

  recordCart() {
    this.counters.cartsPlaced += 1;
    return this._checkAll();
  }

  recordCook() {
    this.counters.dishesCooked += 1;
    return this._checkAll();
  }

  recordTame() {
    this.counters.tamedCount += 1;
    return this._checkAll();
  }

  recordTrade() {
    this.counters.tradesDone += 1;
    return this._checkAll();
  }

  recordQuest() {
    this.counters.questsCompleted += 1;
    return this._checkAll();
  }

  recordWorldEvent() {
    this.counters.eventsJoined += 1;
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
      dimensions: this.dimensions.size,
      dimensionsTotal: 4,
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
      dimensions: [...this.dimensions],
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
    this.dimensions.clear();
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
    this.dimensions = new Set(Array.isArray(raw.dimensions) ? raw.dimensions : []);
    this.unlocked = new Set(Array.isArray(raw.unlocked) ? raw.unlocked : []);
    if (raw.counters && typeof raw.counters === 'object') {
      for (const k of Object.keys(this.counters)) {
        const v = Number(raw.counters[k]);
        if (Number.isFinite(v) && v >= 0) this.counters[k] = Math.floor(v);
      }
    }
  }
}
