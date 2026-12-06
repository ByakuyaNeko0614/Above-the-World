// 獨立道具、工具、武器、護甲、探索飾品與共鳴詞條登錄表（ID >= 1000 與方塊分離；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { BLOCKS, blockOf } from './blocks.js';

export const TIER_NAMES = Object.freeze(['徒手', '木石', '精鐵', '金鑽', '共鳴星鋼', '異界星核']);

export const AFFIXES = Object.freeze({
  vein_mine:    Object.freeze({ id: 'vein_mine',    name: '礦脈連鎖開採', enName: 'Vein Cascade',    cost: [[1006, 2], [35, 1]] }),
  magnet:       Object.freeze({ id: 'magnet',       name: '磁吸自動入袋', enName: 'Magnetic Pull',   cost: [[1006, 2], [1003, 1]] }),
  haste:        Object.freeze({ id: 'haste',        name: '迅捷節拍',     enName: 'Swift Cadence',   cost: [[1006, 2], [1004, 1]] }),
  aqua_lung:    Object.freeze({ id: 'aqua_lung',    name: '水下呼吸',     enName: 'Aqua Lung',       cost: [[1006, 2], [35, 1]] }),
  frost_walker: Object.freeze({ id: 'frost_walker', name: '冰霜行者',     enName: 'Frost Stride',    cost: [[1006, 2], [1005, 1]] }),
  feather_fall: Object.freeze({ id: 'feather_fall', name: '輕盈減傷',     enName: 'Feather Step',    cost: [[1006, 2], [1013, 1]] }),
  sharpness:    Object.freeze({ id: 'sharpness',    name: '鋒銳穿透',     enName: 'Astral Edge',     cost: [[1006, 2], [1005, 1]] }),
});

export const ITEMS = Object.freeze({
  // 基礎與鍛造材料 (1000..1019)
  1000: Object.freeze({ id: 1000, key: 'Stick',           name: '木棍',         enName: 'Stick',            cat: 'mat', maxStack: 64, color: '#9c7448' }),
  1001: Object.freeze({ id: 1001, key: 'Charcoal',        name: '木炭',         enName: 'Charcoal',         cat: 'mat', maxStack: 64, color: '#38383c' }),
  1002: Object.freeze({ id: 1002, key: 'Coal',            name: '精選煤炭',     enName: 'Refined Coal',     cat: 'mat', maxStack: 64, color: '#242830' }),
  1003: Object.freeze({ id: 1003, key: 'IronIngot',       name: '精鐵錠',       enName: 'Iron Ingot',       cat: 'mat', maxStack: 64, color: '#ced6de' }),
  1004: Object.freeze({ id: 1004, key: 'GoldIngot',       name: '黃金錠',       enName: 'Gold Ingot',       cat: 'mat', maxStack: 64, color: '#f2cb4c' }),
  1005: Object.freeze({ id: 1005, key: 'Diamond',         name: '星淵鑽石',     enName: 'Horizon Diamond',  cat: 'mat', maxStack: 64, color: '#6ef2ef' }),
  1006: Object.freeze({ id: 1006, key: 'CrystalShard',    name: '共鳴晶粉',     enName: 'Crystal Shard',    cat: 'mat', maxStack: 64, color: '#86fae8' }),
  1007: Object.freeze({ id: 1007, key: 'StarSteelIngot',  name: '共鳴星鋼錠',   enName: 'Star-Steel Ingot', cat: 'mat', maxStack: 64, color: '#70b6d6' }),
  1008: Object.freeze({ id: 1008, key: 'AstralIngot',     name: '異界星核錠',   enName: 'Astral Core Ingot',cat: 'mat', maxStack: 64, color: '#b488f2' }),
  1009: Object.freeze({ id: 1009, key: 'GlassBottle',     name: '煉金玻璃瓶',   enName: 'Glass Phial',      cat: 'mat', maxStack: 32, color: '#c8f0f4' }),
  1010: Object.freeze({ id: 1010, key: 'Fiber',           name: '植物纖維',     enName: 'Plant Fiber',      cat: 'mat', maxStack: 64, color: '#88b86a' }),
  1011: Object.freeze({ id: 1011, key: 'Leather',         name: '鞣製獸皮',     enName: 'Tanned Hide',      cat: 'mat', maxStack: 64, color: '#a26a44' }),
  1012: Object.freeze({ id: 1012, key: 'ClayBrick',       name: '精燒陶磚',     enName: 'Kiln Brick',       cat: 'mat', maxStack: 64, color: '#c8684e' }),
  1013: Object.freeze({ id: 1013, key: 'StarEssence',     name: '星塵精華',     enName: 'Starlight Dust',   cat: 'mat', maxStack: 64, color: '#d8f4a6' }),
  1014: Object.freeze({ id: 1014, key: 'RawFish',         name: '新鮮海魚',     enName: 'Fresh Catch',      cat: 'food', maxStack: 32, color: '#6ea8c8', food: 2 }),
  1015: Object.freeze({ id: 1015, key: 'CookedFish',      name: '香煎海魚',     enName: 'Seared Fillet',    cat: 'food', maxStack: 32, color: '#e2a266', food: 6 }),
  1016: Object.freeze({ id: 1016, key: 'AncientKeyShard', name: '古星鑰碎片',   enName: 'Astrolabe Key',    cat: 'mat', maxStack: 16, color: '#e6c87a' }),

  // 五階採集工具 (1020..1038)
  1020: Object.freeze({ id: 1020, key: 'WoodPickaxe',     name: '木質十字鎬',   enName: 'Wooden Pickaxe',   cat: 'tool', maxStack: 1, maxDurability: 59,   tier: 1, toolType: 'pickaxe', speed: 2.2, color: '#a87f52' }),
  1021: Object.freeze({ id: 1021, key: 'WoodAxe',         name: '木質伐木斧',   enName: 'Wooden Axe',       cat: 'tool', maxStack: 1, maxDurability: 59,   tier: 1, toolType: 'axe',     speed: 2.2, color: '#a87f52' }),
  1022: Object.freeze({ id: 1022, key: 'WoodShovel',      name: '木質寬頭鏟',   enName: 'Wooden Shovel',    cat: 'tool', maxStack: 1, maxDurability: 59,   tier: 1, toolType: 'shovel',  speed: 2.2, color: '#a87f52' }),
  1023: Object.freeze({ id: 1023, key: 'StonePickaxe',    name: '青石十字鎬',   enName: 'Stone Pickaxe',    cat: 'tool', maxStack: 1, maxDurability: 131,  tier: 1, toolType: 'pickaxe', speed: 3.4, color: '#8e9ba0' }),
  1024: Object.freeze({ id: 1024, key: 'StoneAxe',        name: '青石伐木斧',   enName: 'Stone Axe',        cat: 'tool', maxStack: 1, maxDurability: 131,  tier: 1, toolType: 'axe',     speed: 3.4, color: '#8e9ba0' }),
  1025: Object.freeze({ id: 1025, key: 'StoneShovel',     name: '青石寬頭鏟',   enName: 'Stone Shovel',     cat: 'tool', maxStack: 1, maxDurability: 131,  tier: 1, toolType: 'shovel',  speed: 3.4, color: '#8e9ba0' }),
  1026: Object.freeze({ id: 1026, key: 'IronPickaxe',     name: '精鐵十字鎬',   enName: 'Iron Pickaxe',     cat: 'tool', maxStack: 1, maxDurability: 250,  tier: 2, toolType: 'pickaxe', speed: 5.0, color: '#d0dae0' }),
  1027: Object.freeze({ id: 1027, key: 'IronAxe',         name: '精鐵伐木斧',   enName: 'Iron Axe',         cat: 'tool', maxStack: 1, maxDurability: 250,  tier: 2, toolType: 'axe',     speed: 5.0, color: '#d0dae0' }),
  1028: Object.freeze({ id: 1028, key: 'IronShovel',      name: '精鐵寬頭鏟',   enName: 'Iron Shovel',      cat: 'tool', maxStack: 1, maxDurability: 250,  tier: 2, toolType: 'shovel',  speed: 5.0, color: '#d0dae0' }),
  1029: Object.freeze({ id: 1029, key: 'DiamondPickaxe',  name: '星鑽十字鎬',   enName: 'Diamond Pickaxe',  cat: 'tool', maxStack: 1, maxDurability: 920,  tier: 3, toolType: 'pickaxe', speed: 6.8, color: '#6ef2ef' }),
  1030: Object.freeze({ id: 1030, key: 'DiamondAxe',      name: '星鑽伐木斧',   enName: 'Diamond Axe',      cat: 'tool', maxStack: 1, maxDurability: 920,  tier: 3, toolType: 'axe',     speed: 6.8, color: '#6ef2ef' }),
  1031: Object.freeze({ id: 1031, key: 'DiamondShovel',   name: '星鑽寬頭鏟',   enName: 'Diamond Shovel',   cat: 'tool', maxStack: 1, maxDurability: 920,  tier: 3, toolType: 'shovel',  speed: 6.8, color: '#6ef2ef' }),
  1032: Object.freeze({ id: 1032, key: 'StarPickaxe',     name: '星鋼共振鎬',   enName: 'Star-Steel Pick',  cat: 'tool', maxStack: 1, maxDurability: 1450, tier: 4, toolType: 'pickaxe', speed: 8.2, color: '#70b6d6' }),
  1033: Object.freeze({ id: 1033, key: 'StarAxe',         name: '星鋼重斧',     enName: 'Star-Steel Axe',   cat: 'tool', maxStack: 1, maxDurability: 1450, tier: 4, toolType: 'axe',     speed: 8.2, color: '#70b6d6' }),
  1034: Object.freeze({ id: 1034, key: 'StarShovel',      name: '星鋼圓鍬',     enName: 'Star-Steel Shovel',cat: 'tool', maxStack: 1, maxDurability: 1450, tier: 4, toolType: 'shovel',  speed: 8.2, color: '#70b6d6' }),
  1035: Object.freeze({ id: 1035, key: 'AstralPickaxe',   name: '星核破界鎬',   enName: 'Astral Core Pick', cat: 'tool', maxStack: 1, maxDurability: 2400, tier: 5, toolType: 'pickaxe', speed: 9.8, color: '#b488f2' }),
  1036: Object.freeze({ id: 1036, key: 'AstralAxe',       name: '星核開林斧',   enName: 'Astral Core Axe',  cat: 'tool', maxStack: 1, maxDurability: 2400, tier: 5, toolType: 'axe',     speed: 9.8, color: '#b488f2' }),
  1037: Object.freeze({ id: 1037, key: 'AstralShovel',    name: '星核寬鏟',     enName: 'Astral Core Shovel',cat: 'tool', maxStack: 1, maxDurability: 2400, tier: 5, toolType: 'shovel',  speed: 9.8, color: '#b488f2' }),
  1038: Object.freeze({ id: 1038, key: 'Shears',          name: '工藝修枝剪',   enName: 'Artisan Shears',   cat: 'tool', maxStack: 1, maxDurability: 238,  tier: 2, toolType: 'shears',  speed: 6.0, color: '#c4cdd4' }),

  // 武器與投射器 (1040..1049)
  1040: Object.freeze({ id: 1040, key: 'WoodSword',       name: '木劍',         enName: 'Wooden Blade',     cat: 'weapon', maxStack: 1, maxDurability: 59,   tier: 1, damage: 4, color: '#a87f52' }),
  1041: Object.freeze({ id: 1041, key: 'IronSword',       name: '精鐵長劍',     enName: 'Iron Longsword',   cat: 'weapon', maxStack: 1, maxDurability: 250,  tier: 2, damage: 7, color: '#d0dae0' }),
  1042: Object.freeze({ id: 1042, key: 'StarSword',       name: '星鋼長劍',     enName: 'Star-Steel Sword', cat: 'weapon', maxStack: 1, maxDurability: 1450, tier: 4, damage: 11, color: '#70b6d6' }),
  1043: Object.freeze({ id: 1043, key: 'StoneSpear',      name: '石矛',         enName: 'Flint Spear',      cat: 'weapon', maxStack: 1, maxDurability: 131,  tier: 1, damage: 5, color: '#8e9ba0' }),
  1044: Object.freeze({ id: 1044, key: 'StarSpear',       name: '共鳴長矛',     enName: 'Resonant Spear',   cat: 'weapon', maxStack: 1, maxDurability: 1450, tier: 4, damage: 10, color: '#7ad8e8' }),
  1045: Object.freeze({ id: 1045, key: 'RecurveBow',      name: '山嵐反曲弓',   enName: 'Recurve Bow',      cat: 'weapon', maxStack: 1, maxDurability: 384,  tier: 2, damage: 8, color: '#b48a54' }),
  1046: Object.freeze({ id: 1046, key: 'Arrow',           name: '羽箭',         enName: 'Feathered Arrow',  cat: 'weapon', maxStack: 64, color: '#dcd2be' }),
  1047: Object.freeze({ id: 1047, key: 'ResonanceStaff',  name: '晶能法杖',     enName: 'Resonance Staff',  cat: 'weapon', maxStack: 1, maxDurability: 600,  tier: 4, damage: 9, color: '#86fae8' }),
  1048: Object.freeze({ id: 1048, key: 'FlareOrb',        name: '投擲照明晶球', enName: 'Flare Crystal',    cat: 'weapon', maxStack: 16, color: '#ffdf88' }),

  // 四格護甲與二格探索飾品 (1050..1066)
  1050: Object.freeze({ id: 1050, key: 'HideHood',        name: '禦寒毛皮帽',   enName: 'Fur Hood',         cat: 'armor', maxStack: 1, maxDurability: 120, armorSlot: 'head',  defense: 2, coldResist: 15, heatResist: 0,  color: '#a26a44' }),
  1051: Object.freeze({ id: 1051, key: 'HideCoat',        name: '禦寒旅人氅',   enName: 'Traveler Coat',    cat: 'armor', maxStack: 1, maxDurability: 160, armorSlot: 'chest', defense: 3, coldResist: 25, heatResist: 5,  color: '#a26a44' }),
  1052: Object.freeze({ id: 1052, key: 'HideLeggings',    name: '毛皮護腿',     enName: 'Hide Leggings',    cat: 'armor', maxStack: 1, maxDurability: 145, armorSlot: 'legs',  defense: 2, coldResist: 15, heatResist: 0,  color: '#a26a44' }),
  1053: Object.freeze({ id: 1053, key: 'HideBoots',       name: '山地皮靴',     enName: 'Trail Boots',      cat: 'armor', maxStack: 1, maxDurability: 130, armorSlot: 'feet',  defense: 1, coldResist: 12, heatResist: 0,  color: '#885434' }),
  1054: Object.freeze({ id: 1054, key: 'IronHelm',        name: '精鐵頭盔',     enName: 'Iron Helm',        cat: 'armor', maxStack: 1, maxDurability: 240, armorSlot: 'head',  defense: 3, coldResist: 4,  heatResist: 6,  color: '#c8d2dc' }),
  1055: Object.freeze({ id: 1055, key: 'IronChest',       name: '精鐵胸甲',     enName: 'Iron Cuirass',     cat: 'armor', maxStack: 1, maxDurability: 320, armorSlot: 'chest', defense: 6, coldResist: 6,  heatResist: 6,  color: '#c8d2dc' }),
  1056: Object.freeze({ id: 1056, key: 'IronGreaves',     name: '精鐵護腿',     enName: 'Iron Greaves',     cat: 'armor', maxStack: 1, maxDurability: 290, armorSlot: 'legs',  defense: 5, coldResist: 4,  heatResist: 6,  color: '#c8d2dc' }),
  1057: Object.freeze({ id: 1057, key: 'IronBoots',       name: '精鐵戰靴',     enName: 'Iron Sabatons',    cat: 'armor', maxStack: 1, maxDurability: 250, armorSlot: 'feet',  defense: 3, coldResist: 4,  heatResist: 6,  color: '#b2bcc6' }),
  1058: Object.freeze({ id: 1058, key: 'StarCrown',       name: '星鋼冠冕',     enName: 'Star-Steel Circlet',cat: 'armor', maxStack: 1, maxDurability: 800, armorSlot: 'head',  defense: 5, coldResist: 14, heatResist: 16, color: '#70b6d6' }),
  1059: Object.freeze({ id: 1059, key: 'StarArmor',       name: '星鋼胸鎧',     enName: 'Star-Steel Mail',  cat: 'armor', maxStack: 1, maxDurability: 1050,armorSlot: 'chest', defense: 8, coldResist: 20, heatResist: 20, color: '#70b6d6' }),
  1060: Object.freeze({ id: 1060, key: 'StarGreaves',     name: '星鋼腿鎧',     enName: 'Star-Steel Legs',  cat: 'armor', maxStack: 1, maxDurability: 920, armorSlot: 'legs',  defense: 7, coldResist: 14, heatResist: 16, color: '#70b6d6' }),
  1061: Object.freeze({ id: 1061, key: 'StarBoots',       name: '星鋼雲靴',     enName: 'Star-Steel Boots', cat: 'armor', maxStack: 1, maxDurability: 800, armorSlot: 'feet',  defense: 4, coldResist: 12, heatResist: 14, color: '#60a6c6' }),
  1062: Object.freeze({ id: 1062, key: 'HorizonGlider',   name: '地平線滑翔翼', enName: 'Horizon Glider',   cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#d8f4b2' }),
  1063: Object.freeze({ id: 1063, key: 'NightCrystalLens',name: '夜視晶鏡',     enName: 'Night Crystal Lens',cat:'acc',   maxStack: 1, accessorySlot: 'acc', color: '#86fae8' }),
  1064: Object.freeze({ id: 1064, key: 'AquaTalisman',    name: '避水呼吸護符', enName: 'Aqua Talisman',    cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#64c8f0' }),
  1065: Object.freeze({ id: 1065, key: 'MagnetRing',      name: '磁吸指環',     enName: 'Magnet Ring',      cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#d08898' }),
  1066: Object.freeze({ id: 1066, key: 'ResonanceGrapple',name: '晶能鉤索',     enName: 'Resonance Grapple',cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#96e4ff' }),

  // 煉金料理、藥劑與星圖捲軸 (1070..1077)
  1070: Object.freeze({ id: 1070, key: 'SeaBreezeSoup',   name: '海風清湯',     enName: 'Sea Breeze Broth', cat: 'alchemy', maxStack: 16, food: 8, heal: 3, color: '#64d4c2' }),
  1071: Object.freeze({ id: 1071, key: 'FrostDew',        name: '抗熱涼露',     enName: 'Desert Frost Dew', cat: 'alchemy', maxStack: 16, food: 2, heatBuff: 30, color: '#9ae6f8' }),
  1072: Object.freeze({ id: 1072, key: 'WarmBrew',        name: '抗寒暖釀',     enName: 'Ember Hearth Brew',cat: 'alchemy', maxStack: 16, food: 3, coldBuff: 30, color: '#f29854' }),
  1073: Object.freeze({ id: 1073, key: 'CaveSightElixir', name: '洞窟夜視藥水', enName: 'Cave Sight Tonic', cat: 'alchemy', maxStack: 16, color: '#7af6d8' }),
  1074: Object.freeze({ id: 1074, key: 'VitalityElixir',  name: '瞬補精華',     enName: 'Vitality Elixir',  cat: 'alchemy', maxStack: 16, heal: 8, color: '#ff7b8a' }),
  1075: Object.freeze({ id: 1075, key: 'FeatherDew',      name: '緩降羽露',     enName: 'Featherfall Dew',  cat: 'alchemy', maxStack: 16, color: '#f2f0d4' }),
  1076: Object.freeze({ id: 1076, key: 'AstrolabeMapScroll',name:'星象遺跡捲軸',enName:'Astrolabe Chart',  cat: 'scroll',  maxStack: 16, color: '#ecdca8' }),
  1077: Object.freeze({ id: 1077, key: 'HomeRecallScroll',name: '返鄉星盤捲軸', enName: 'Recall Scroll',    cat: 'scroll',  maxStack: 16, color: '#a8e8f8' }),
});

export const ITEM_LIST = Object.freeze(Object.values(ITEMS));

export const isBlockId = (id) => Number.isInteger(id) && id > 0 && id < BLOCKS.length && blockOf(id).placeable;
export const isItemId = (id) => Number.isInteger(id) && ITEMS[id] !== undefined;
export const isValidEntryId = (id) => isBlockId(id) || isItemId(id);
export const itemOf = (id) => ITEMS[id] ?? null;

export function entryName(id, lang = 'zh-Hant') {
  const it = itemOf(id);
  if (it) return lang === 'en' ? it.enName : it.name;
  const blk = blockOf(id);
  return blk ? blk.name : '';
}

export function entryMaxStack(id) {
  const it = itemOf(id);
  if (it) return it.maxStack ?? 64;
  return 64;
}

export function canHarvest(blockId, heldSlot) {
  const info = blockOf(blockId);
  const reqTier = info.minTier || 0;
  if (reqTier <= 0) return true;
  if (reqTier === 1 && (info.tool !== 'pickaxe' || blockId === B.Stone || blockId === B.Cobblestone || blockId === B.CoalOre)) {
    return true;
  }
  const tool = heldSlot ? itemOf(heldSlot.id) : null;
  if (!tool || tool.toolType !== info.tool) return false;
  return (tool.tier || 0) >= reqTier;
}

export function miningSpeed(blockId, heldSlot) {
  const info = blockOf(blockId);
  const tool = heldSlot ? itemOf(heldSlot.id) : null;
  let mul = 1;
  if (tool && tool.toolType && (tool.toolType === info.tool || info.tool === 'any')) {
    mul = tool.speed || 2.0;
  } else if (info.minTier >= 2) {
    mul = 0.25;
  }
  if (heldSlot && Array.isArray(heldSlot.affixes) && heldSlot.affixes.includes('haste')) {
    mul *= 1.45;
  }
  return mul;
}

export function damageTool(slot, amount = 1) {
  if (!slot) return null;
  const info = itemOf(slot.id);
  if (!info || !info.maxDurability) return slot;
  const cur = typeof slot.dur === 'number' ? slot.dur : info.maxDurability;
  const next = cur - amount;
  if (next <= 0) return null;
  return { ...slot, dur: next, maxDur: info.maxDurability };
}

export function applyAffix(slot, affixId) {
  if (!slot || !AFFIXES[affixId]) return false;
  const info = itemOf(slot.id);
  if (!info || (info.cat !== 'tool' && info.cat !== 'weapon' && info.cat !== 'armor')) return false;
  const list = Array.isArray(slot.affixes) ? [...slot.affixes] : [];
  if (list.includes(affixId) || list.length >= 3) return false;
  list.push(affixId);
  slot.affixes = list;
  return true;
}

export function computeArmorStats(equipment) {
  const eq = equipment || {};
  let defense = 0, coldResist = 0, heatResist = 0;
  const passiveAcc = new Set();
  for (const k of ['head', 'chest', 'legs', 'feet', 'acc1', 'acc2']) {
    const slot = eq[k];
    if (!slot) continue;
    const it = itemOf(slot.id);
    if (!it) continue;
    defense += it.defense || 0;
    coldResist += it.coldResist || 0;
    heatResist += it.heatResist || 0;
    if (it.accessorySlot) passiveAcc.add(it.key);
    if (Array.isArray(slot.affixes)) {
      for (const af of slot.affixes) passiveAcc.add(af);
    }
  }
  return { defense, coldResist, heatResist, passiveAcc };
}
