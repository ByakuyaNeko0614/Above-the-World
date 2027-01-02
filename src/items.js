// 獨立道具、工具、武器、護甲、探索飾品與共鳴詞條登錄表（ID >= 1000 與方塊分離；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { BLOCKS, blockOf } from './blocks.js';

export const TIER_NAMES = Object.freeze(['徒手', '木石', '精鐵', '金鑽', '共鳴星鋼', '異界星核']);
export const TIER_NAMES_EN = Object.freeze(['Unarmed', 'Wood / Stone', 'Iron', 'Diamond / Obsidian', 'Star-Steel', 'Astral Core']);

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
  1000: Object.freeze({ id: 1000, key: 'Stick',           name: '木棍',         enName: 'Stick',            cat: 'mat', maxStack: 64, color: '#9c7448', desc: '基礎柄材，用於合成各類工具、武器、火把與柵欄。', enDesc: 'Basic handle material for tools, torches, and fences.' }),
  1001: Object.freeze({ id: 1001, key: 'Charcoal',        name: '木炭',         enName: 'Charcoal',         cat: 'mat', maxStack: 64, color: '#38383c', desc: '原木窯燒炭塊，可用作熔煉窯燃料或合成火把。', enDesc: 'Kiln fuel and torch ingredient burned from logs.' }),
  1002: Object.freeze({ id: 1002, key: 'Coal',            name: '精選煤炭',     enName: 'Refined Coal',     cat: 'mat', maxStack: 64, color: '#242830', desc: '持久高效燃料，可驅動熔煉窯與鍛造星鋼。', enDesc: 'High-yield fuel for Blast Kilns and metallurgy.' }),
  1003: Object.freeze({ id: 1003, key: 'IronIngot',       name: '精鐵錠',       enName: 'Iron Ingot',       cat: 'mat', maxStack: 64, color: '#ced6de', desc: '由鐵礦石冶煉而成，用於二階工具、護甲與機械構件。', enDesc: 'Smelted iron bar used for Tier 2 gear and machinery.' }),
  1004: Object.freeze({ id: 1004, key: 'GoldIngot',       name: '黃金錠',       enName: 'Gold Ingot',       cat: 'mat', maxStack: 64, color: '#f2cb4c', desc: '高導電貴金屬，用於共鳴稜鏡、星盤儀與詞條附魔。', enDesc: 'Conductive metal for prisms, astrolabes, and affixes.' }),
  1005: Object.freeze({ id: 1005, key: 'Diamond',         name: '星淵鑽石',     enName: 'Horizon Diamond',  cat: 'mat', maxStack: 64, color: '#48f8ff', desc: '稜光澄藍的極硬結晶寶石，可鍛造三階鑽石裝備並開採黑曜石。', enDesc: 'Prism-aqua ultra-hard gem for Tier 3 Diamond gear and Obsidian.' }),
  1006: Object.freeze({ id: 1006, key: 'CrystalShard',    name: '共鳴晶粉',     enName: 'Crystal Shard',    cat: 'mat', maxStack: 64, color: '#86fae8', desc: '研磨發光晶石所得粉塵，用於共鳴器械、藥劑與詞條強化。', enDesc: 'Ground glow crystal dust for resonance tech and infusions.' }),
  1007: Object.freeze({ id: 1007, key: 'StarSteelIngot',  name: '共鳴星鋼錠',   enName: 'Star-Steel Ingot', cat: 'mat', maxStack: 64, color: '#3c5ea8', desc: '深邃星靛合金融合晶粉與黃金鍛紋（四階裝備素材）。', enDesc: 'Cosmic-indigo alloy forged with gold starlight crest (Tier 4).' }),
  1008: Object.freeze({ id: 1008, key: 'AstralIngot',     name: '異界星核錠',   enName: 'Astral Core Ingot',cat: 'mat', maxStack: 64, color: '#b488f2', desc: '匯聚多維度星核結晶的終階神鍛金屬（五階裝備素材）。', enDesc: 'Top-tier alloy infused with Astral Rift starlight.' }),
  1009: Object.freeze({ id: 1009, key: 'GlassBottle',     name: '煉金玻璃瓶',   enName: 'Glass Phial',      cat: 'mat', maxStack: 32, color: '#c8f0f4', desc: '空置玻璃藥瓶，於煉金營火鍋調劑各式機能藥水。', enDesc: 'Empty glass vessel for brewing potions in a Cauldron.' }),
  1010: Object.freeze({ id: 1010, key: 'Fiber',           name: '植物纖維',     enName: 'Plant Fiber',      cat: 'mat', maxStack: 64, color: '#88b86a', desc: '採集枝葉獲得的韌性草纖，用於編織繩索與滑翔翼布。', enDesc: 'Woven foliage fiber for bowstrings and glider wings.' }),
  1011: Object.freeze({ id: 1011, key: 'Leather',         name: '鞣製獸皮',     enName: 'Tanned Hide',      cat: 'mat', maxStack: 64, color: '#a26a44', desc: '柔韌皮革，可縫製極地禦寒毛皮護甲與裝飾。', enDesc: 'Supple hide for crafting cold-resistant traveler armor.' }),
  1012: Object.freeze({ id: 1012, key: 'ClayBrick',       name: '精燒陶磚',     enName: 'Kiln Brick',       cat: 'mat', maxStack: 64, color: '#c8684e', desc: '耐火紅磚錠塊，可砌成紅磚建築與熔窯爐體。', enDesc: 'Kiln-fired brick for masonry and furnaces.' }),
  1013: Object.freeze({ id: 1013, key: 'StarEssence',     name: '星塵精華',     enName: 'Starlight Dust',   cat: 'mat', maxStack: 64, color: '#d8f4a6', desc: '遺址與異界沉澱的微光精華，開啟傳送門與高階合成必需。', enDesc: 'Concentrated starlight used in portals and top-tier crafts.' }),
  1014: Object.freeze({ id: 1014, key: 'RawFish',         name: '新鮮海魚',     enName: 'Fresh Catch',      cat: 'food', maxStack: 32, color: '#6ea8c8', food: 2, desc: '右鍵可直接生食充飢（+2 飽食），建議放進熔煉窯或鍋具烹調。', enDesc: 'Use (RMB) to eat raw (+2 food), or cook for much better nutrition.' }),
  1015: Object.freeze({ id: 1015, key: 'CookedFish',      name: '香煎海魚',     enName: 'Seared Fillet',    cat: 'food', maxStack: 32, color: '#e2a266', food: 6, desc: '右鍵食用可恢復 6 點飽食度，長途探索的可靠乾糧。', enDesc: 'Use (RMB) to eat and restore 6 food.' }),
  1016: Object.freeze({ id: 1016, key: 'AncientKeyShard', name: '古星鑰碎片',   enName: 'Astrolabe Key',    cat: 'mat', maxStack: 16, color: '#e6c87a', desc: '失落星象儀遺跡的鑰匙部件，用來合成各維度傳送鑰匙。', enDesc: 'Ancient artifact fragment used to forge Dimension Gate Keys.' }),
  1017: Object.freeze({ id: 1017, key: 'AetheriumIngot',  name: '天穹秘銀錠',   enName: 'Aetherium Ingot',  cat: 'mat', maxStack: 64, color: '#96e8dc', desc: '雲穹浮界專屬冶煉金屬，輕盈堅韌，用來鑄造高階星核合金與熾核鑰匙。', enDesc: 'Refined sky-metal smelted from Aetherium Ore in Aetheris.' }),
  1018: Object.freeze({ id: 1018, key: 'PyriteIngot',     name: '熾核炎鋼錠',   enName: 'Pyrite Core Ingot',cat: 'mat', maxStack: 64, color: '#ee9a48', desc: '熾核地淵熔岩鍛造的超耐熱金屬，合成異界星核錠的必備素材。', enDesc: 'Heat-forged core ingot smelted from Pyroclasm Pyrite Ore.' }),
  1019: Object.freeze({ id: 1019, key: 'AstraliteGem',    name: '星界耀石晶',   enName: 'Astralite Crystal',cat: 'mat', maxStack: 64, color: '#b488f6', desc: '來自星淵裂境的璀璨終階晶石，驅動頂級異界科技與裝備。', enDesc: 'Luminous crystal refined from Astralite Ore in Astral Rift.' }),

  // 五階採集工具 (1020..1038)
  1020: Object.freeze({ id: 1020, key: 'WoodPickaxe',     name: '木質十字鎬',   enName: 'Wooden Pickaxe',   cat: 'tool', maxStack: 1, maxDurability: 59,   tier: 1, toolType: 'pickaxe', speed: 2.2, attackCooldown: 0.65, color: '#a87f52', desc: '一階開採工具：可挖掘石頭、鵝卵石、煤礦與基礎石材。', enDesc: 'Tier 1 mining tool for Stone, Cobblestone, and Coal Ore.' }),
  1021: Object.freeze({ id: 1021, key: 'WoodAxe',         name: '木質伐木斧',   enName: 'Wooden Axe',       cat: 'tool', maxStack: 1, maxDurability: 59,   tier: 1, toolType: 'axe',     speed: 2.2, attackCooldown: 0.95, color: '#a87f52', desc: '一階砍伐工具：大幅加速砍伐原木、木板、竹竿與木質傢俱。', enDesc: 'Tier 1 chopping tool for Logs, Planks, Bamboo, and timber.' }),
  1022: Object.freeze({ id: 1022, key: 'WoodShovel',      name: '木質寬頭鏟',   enName: 'Wooden Shovel',    cat: 'tool', maxStack: 1, maxDurability: 59,   tier: 1, toolType: 'shovel',  speed: 2.2, attackCooldown: 0.65, color: '#a87f52', desc: '一階掘土工具：加速鏟除草地、泥土、沙礫、雪塊與黏土。', enDesc: 'Tier 1 digging tool for Dirt, Sand, Gravel, Clay, and Snow.' }),
  1023: Object.freeze({ id: 1023, key: 'StonePickaxe',    name: '青石十字鎬',   enName: 'Stone Pickaxe',    cat: 'tool', maxStack: 1, maxDurability: 131,  tier: 1, toolType: 'pickaxe', speed: 3.4, attackCooldown: 0.65, color: '#8e9ba0', desc: '堅固石鎬：可開採鐵礦石與砂岩等一階礦岩（3.4× 速度）。', enDesc: 'Sturdy Tier 1 pickaxe able to harvest Iron Ore (3.4× speed).' }),
  1024: Object.freeze({ id: 1024, key: 'StoneAxe',        name: '青石伐木斧',   enName: 'Stone Axe',        cat: 'tool', maxStack: 1, maxDurability: 131,  tier: 1, toolType: 'axe',     speed: 3.4, attackCooldown: 0.95, color: '#8e9ba0', desc: '鋒利石斧：高耐久砍伐各類樹木與木材結構（3.4× 速度）。', enDesc: 'Durable Tier 1 axe for fast timber harvesting (3.4× speed).' }),
  1025: Object.freeze({ id: 1025, key: 'StoneShovel',     name: '青石寬頭鏟',   enName: 'Stone Shovel',     cat: 'tool', maxStack: 1, maxDurability: 131,  tier: 1, toolType: 'shovel',  speed: 3.4, attackCooldown: 0.65, color: '#8e9ba0', desc: '青石長鏟：高效開挖砂土、黏土與結晶鹽地（3.4× 速度）。', enDesc: 'Tier 1 stone shovel for rapid excavation (3.4× speed).' }),
  1026: Object.freeze({ id: 1026, key: 'IronPickaxe',     name: '精鐵十字鎬',   enName: 'Iron Pickaxe',     cat: 'tool', maxStack: 1, maxDurability: 250,  tier: 2, toolType: 'pickaxe', speed: 5.0, attackCooldown: 0.65, color: '#d0dae0', desc: '二階開採利器：可採收金礦、鑽石礦、深板岩與浮空磁晶岩。', enDesc: 'Tier 2 pickaxe: harvests Gold, Diamond, Deepslate & Floatstone.' }),
  1027: Object.freeze({ id: 1027, key: 'IronAxe',         name: '精鐵伐木斧',   enName: 'Iron Axe',         cat: 'tool', maxStack: 1, maxDurability: 250,  tier: 2, toolType: 'axe',     speed: 5.0, attackCooldown: 0.95, color: '#d0dae0', desc: '二階鐵斧：快速斬斷堅硬古原木與竹林（5.0× 速度）。', enDesc: 'Tier 2 iron axe for dense ancient timber (5.0× speed).' }),
  1028: Object.freeze({ id: 1028, key: 'IronShovel',      name: '精鐵寬頭鏟',   enName: 'Iron Shovel',      cat: 'tool', maxStack: 1, maxDurability: 250,  tier: 2, toolType: 'shovel',  speed: 5.0, attackCooldown: 0.65, color: '#d0dae0', desc: '二階鐵鏟：瞬間鏟開泥砂與礫石堆（5.0× 速度）。', enDesc: 'Tier 2 iron shovel for swift earthmoving (5.0× speed).' }),
  1029: Object.freeze({ id: 1029, key: 'DiamondPickaxe',  name: '星鑽十字鎬',   enName: 'Diamond Pickaxe',  cat: 'tool', maxStack: 1, maxDurability: 920,  tier: 3, toolType: 'pickaxe', speed: 6.8, attackCooldown: 0.65, color: '#48f8ff', desc: '三階鑽石鎬：可完整採下極硬黑曜石與各異界高階礦石！', enDesc: 'Tier 3 pickaxe: capable of harvesting Obsidian and higher ores.' }),
  1030: Object.freeze({ id: 1030, key: 'DiamondAxe',      name: '星鑽伐木斧',   enName: 'Diamond Axe',      cat: 'tool', maxStack: 1, maxDurability: 920,  tier: 3, toolType: 'axe',     speed: 6.8, attackCooldown: 0.95, color: '#48f8ff', desc: '三階鑽石斧：超高耐久與 6.8× 砍伐效率。', enDesc: 'Tier 3 diamond axe with 920 durability and 6.8× chop speed.' }),
  1031: Object.freeze({ id: 1031, key: 'DiamondShovel',   name: '星鑽寬頭鏟',   enName: 'Diamond Shovel',   cat: 'tool', maxStack: 1, maxDurability: 920,  tier: 3, toolType: 'shovel',  speed: 6.8, attackCooldown: 0.65, color: '#48f8ff', desc: '三階鑽石鏟：超高耐久快速平整大規模地貌。', enDesc: 'Tier 3 diamond shovel built for large-scale terraforming.' }),
  1032: Object.freeze({ id: 1032, key: 'StarPickaxe',     name: '星鋼共振鎬',   enName: 'Star-Steel Pick',  cat: 'tool', maxStack: 1, maxDurability: 1450, tier: 4, toolType: 'pickaxe', speed: 8.2, attackCooldown: 0.65, color: '#3c5ea8', desc: '四階星鋼神鎬：高頻共鳴震碎深層岩層與炎鋼礦脈（8.2×）。', enDesc: 'Tier 4 resonant pickaxe for Pyrite Ore and deep strata (8.2×).' }),
  1033: Object.freeze({ id: 1033, key: 'StarAxe',         name: '星鋼重斧',     enName: 'Star-Steel Axe',   cat: 'tool', maxStack: 1, maxDurability: 1450, tier: 4, toolType: 'axe',     speed: 8.2, attackCooldown: 0.95, color: '#3c5ea8', desc: '四階星鋼戰斧：輕鬆砍伐琥珀巨木與共鳴設施（8.2×）。', enDesc: 'Tier 4 resonant axe for mega amberwood and stations (8.2×).' }),
  1034: Object.freeze({ id: 1034, key: 'StarShovel',      name: '星鋼圓鍬',     enName: 'Star-Steel Shovel',cat: 'tool', maxStack: 1, maxDurability: 1450, tier: 4, toolType: 'shovel',  speed: 8.2, attackCooldown: 0.65, color: '#3c5ea8', desc: '四階星鋼鏟：8.2× 極速清理砂土與晶鹽層。', enDesc: 'Tier 4 resonant shovel for rapid excavation (8.2×).' }),
  1035: Object.freeze({ id: 1035, key: 'AstralPickaxe',   name: '星核破界鎬',   enName: 'Astral Core Pick', cat: 'tool', maxStack: 1, maxDurability: 2400, tier: 5, toolType: 'pickaxe', speed: 9.8, attackCooldown: 0.65, color: '#b488f2', desc: '五階傳奇異界鎬：可開採所有稀有星界耀石與任何可破壞岩層（9.8×）。', enDesc: 'Tier 5 apex pickaxe that harvests Astralite Ore at 9.8× speed.' }),
  1036: Object.freeze({ id: 1036, key: 'AstralAxe',       name: '星核開林斧',   enName: 'Astral Core Axe',  cat: 'tool', maxStack: 1, maxDurability: 2400, tier: 5, toolType: 'axe',     speed: 9.8, attackCooldown: 0.95, color: '#b488f2', desc: '五階傳奇巨斧：9.8× 斬伐與超高 2400 耐久。', enDesc: 'Tier 5 apex axe with 2400 durability and 9.8× chop speed.' }),
  1037: Object.freeze({ id: 1037, key: 'AstralShovel',    name: '星核寬鏟',     enName: 'Astral Core Shovel',cat: 'tool', maxStack: 1, maxDurability: 2400, tier: 5, toolType: 'shovel',  speed: 9.8, attackCooldown: 0.65, color: '#b488f2', desc: '五階傳奇聖鏟：幾乎瞬掘任何鬆軟表土。', enDesc: 'Tier 5 apex shovel for near-instant soil clearing.' }),
  1038: Object.freeze({ id: 1038, key: 'Shears',          name: '工藝修枝剪',   enName: 'Artisan Shears',   cat: 'tool', maxStack: 1, maxDurability: 238,  tier: 2, toolType: 'shears',  speed: 6.0, attackCooldown: 0.55, color: '#c4cdd4', desc: '園藝與建築剪：完整剪下樹葉、櫻花葉與緋紅竹葉方塊。', enDesc: 'Harvests intact Leaf, Blossom, and Bamboo Foliage blocks.' }),

  // 武器與投射器 (1040..1049)
  1040: Object.freeze({ id: 1040, key: 'WoodSword',       name: '木劍',         enName: 'Wooden Blade',     cat: 'weapon', maxStack: 1, maxDurability: 59,   tier: 1, damage: 4,  attackCooldown: 0.55, color: '#a87f52', desc: '輕便近戰護身木劍，可配合共鳴台進行詞條強化。', enDesc: 'Lightweight starter blade; compatible with Altar affixes.' }),
  1041: Object.freeze({ id: 1041, key: 'IronSword',       name: '精鐵長劍',     enName: 'Iron Longsword',   cat: 'weapon', maxStack: 1, maxDurability: 250,  tier: 2, damage: 7,  attackCooldown: 0.55, color: '#d0dae0', desc: '平衡可靠的精鐵長劍，造成 7 點斬擊傷害。', enDesc: 'Balanced iron longsword dealing 7 melee damage.' }),
  1042: Object.freeze({ id: 1042, key: 'StarSword',       name: '星鋼長劍',     enName: 'Star-Steel Sword', cat: 'weapon', maxStack: 1, maxDurability: 1450, tier: 4, damage: 12, attackCooldown: 0.50, color: '#3c5ea8', desc: '四階高階星鋼長劍，金紋護手星靛重刃（12 點傷害，0.50 秒冷卻）。', enDesc: 'Tier 4 cosmic-indigo Star-Steel blade with gold crest (12 damage, 0.50s cooldown).' }),
  1043: Object.freeze({ id: 1043, key: 'StoneSpear',      name: '石矛',         enName: 'Flint Spear',      cat: 'weapon', maxStack: 1, maxDurability: 131,  tier: 1, damage: 6,  attackCooldown: 0.85, color: '#8e9ba0', desc: '長柄石矛，利於中距刺擊防身（6 點傷害）。', enDesc: 'Long-reach stone spear for defensive thrusts (6 damage).' }),
  1044: Object.freeze({ id: 1044, key: 'StarSpear',       name: '共鳴長矛',     enName: 'Resonant Spear',   cat: 'weapon', maxStack: 1, maxDurability: 1450, tier: 4, damage: 11, attackCooldown: 0.80, color: '#3c5ea8', desc: '注入晶石共鳴波紋的星靛長矛（11 點傷害，0.80 秒冷卻）。', enDesc: 'Tier 4 Star-Steel spear with gold star crest (11 damage, 0.80s cooldown).' }),
  1045: Object.freeze({ id: 1045, key: 'RecurveBow',      name: '山嵐反曲弓',   enName: 'Recurve Bow',      cat: 'weapon', maxStack: 1, maxDurability: 384,  tier: 2, damage: 8,  attackCooldown: 0.70, color: '#b48a54', desc: '右鍵消耗背包中的「羽箭」射出高速拋物線箭矢。', enDesc: 'Use (RMB) to shoot Arrows from your inventory at range.' }),
  1046: Object.freeze({ id: 1046, key: 'Arrow',           name: '羽箭',         enName: 'Feathered Arrow',  cat: 'weapon', maxStack: 64, color: '#dcd2be', desc: '山嵐反曲弓的專用彈藥，放在背包即可自動搭箭射擊。', enDesc: 'Ammunition consumed automatically by Recurve Bow.' }),
  1047: Object.freeze({ id: 1047, key: 'ResonanceStaff',  name: '晶能法杖',     enName: 'Resonance Staff',  cat: 'weapon', maxStack: 1, maxDurability: 600,  tier: 4, damage: 9,  attackCooldown: 0.65, color: '#86fae8', desc: '右鍵釋放高速遠距共鳴光束飛彈，無須彈藥。', enDesc: 'Use (RMB) to launch high-velocity resonance bolts (no ammo).' }),
  1048: Object.freeze({ id: 1048, key: 'FlareOrb',        name: '投擲照明晶球', enName: 'Flare Crystal',    cat: 'weapon', maxStack: 16, color: '#ffdf88', desc: '右鍵向前拋出，著地時自動在深邃洞穴點亮一根琥珀火把！', enDesc: 'Use (RMB) to throw; plants an Amber Torch wherever it lands.' }),

  // 四格護甲與二格探索飾品 (1050..1066)
  1050: Object.freeze({ id: 1050, key: 'HideHood',        name: '禦寒毛皮帽',   enName: 'Fur Hood',         cat: 'armor', maxStack: 1, maxDurability: 120, armorSlot: 'head',  defense: 1, coldResist: 15, heatResist: 0,  color: '#a26a44', desc: '裝備於「頭部」：減免傷害並大幅抵抗針葉雪原低溫（+1 防禦）。', enDesc: 'Equip in Head slot (+1 defense, 15% cold resistance).' }),
  1051: Object.freeze({ id: 1051, key: 'HideCoat',        name: '禦寒旅人氅',   enName: 'Traveler Coat',    cat: 'armor', maxStack: 1, maxDurability: 160, armorSlot: 'chest', defense: 2, coldResist: 25, heatResist: 5,  color: '#a26a44', desc: '裝備於「胸甲」：提供溫暖防風層，完整生理探索必備（+2 防禦）。', enDesc: 'Equip in Chest slot (+2 defense, strong cold insulation).' }),
  1052: Object.freeze({ id: 1052, key: 'HideLeggings',    name: '毛皮護腿',     enName: 'Hide Leggings',    cat: 'armor', maxStack: 1, maxDurability: 145, armorSlot: 'legs',  defense: 2, coldResist: 15, heatResist: 0,  color: '#a26a44', desc: '裝備於「護腿」：減緩寒冷流失體溫並緩衝擦傷（+2 防禦）。', enDesc: 'Equip in Legs slot (+2 defense, +15 cold insulation).' }),
  1053: Object.freeze({ id: 1053, key: 'HideBoots',       name: '山地皮靴',     enName: 'Trail Boots',      cat: 'armor', maxStack: 1, maxDurability: 130, armorSlot: 'feet',  defense: 1, coldResist: 12, heatResist: 0,  color: '#885434', desc: '裝備於「戰靴」：保暖腳部以便攀登寒冷高山雪峰（+1 防禦）。', enDesc: 'Equip in Feet slot (+1 defense, alpine insulation).' }),
  1054: Object.freeze({ id: 1054, key: 'IronHelm',        name: '精鐵頭盔',     enName: 'Iron Helm',        cat: 'armor', maxStack: 1, maxDurability: 240, armorSlot: 'head',  defense: 2, coldResist: 4,  heatResist: 6,  color: '#c8d2dc', desc: '裝備於「頭部」：堅硬鐵甲防護，可附加水下呼吸詞條（+2 防禦）。', enDesc: 'Equip in Head slot (+2 armor defense).' }),
  1055: Object.freeze({ id: 1055, key: 'IronChest',       name: '精鐵胸甲',     enName: 'Iron Cuirass',     cat: 'armor', maxStack: 1, maxDurability: 320, armorSlot: 'chest', defense: 4, coldResist: 6,  heatResist: 6,  color: '#c8d2dc', desc: '裝備於「胸甲」：中堅戰鬥護身胸鎧，減免大量物理衝擊（+4 防禦）。', enDesc: 'Equip in Chest slot (+4 armor defense).' }),
  1056: Object.freeze({ id: 1056, key: 'IronGreaves',     name: '精鐵護腿',     enName: 'Iron Greaves',     cat: 'armor', maxStack: 1, maxDurability: 290, armorSlot: 'legs',  defense: 3, coldResist: 4,  heatResist: 6,  color: '#c8d2dc', desc: '裝備於「護腿」：強化下肢防禦，均衡抵禦冷熱環境（+3 防禦）。', enDesc: 'Equip in Legs slot (+3 armor defense).' }),
  1057: Object.freeze({ id: 1057, key: 'IronBoots',       name: '精鐵戰靴',     enName: 'Iron Sabatons',    cat: 'armor', maxStack: 1, maxDurability: 250, armorSlot: 'feet',  defense: 1, coldResist: 4,  heatResist: 6,  color: '#b2bcc6', desc: '裝備於「戰靴」：重裝靴具，建議於共鳴台刻上輕盈詞條（+1 防禦）。', enDesc: 'Equip in Feet slot (+1 armor defense).' }),
  1058: Object.freeze({ id: 1058, key: 'StarCrown',       name: '星鋼冠冕',     enName: 'Star-Steel Circlet',cat: 'armor', maxStack: 1, maxDurability: 800, armorSlot: 'head',  defense: 4, coldResist: 14, heatResist: 16, color: '#3c5ea8', desc: '裝備於「頭部」：星靛金紋頭冠，兼具高防與冷暖恆溫調節（+4 防禦）。', enDesc: 'Equip in Head slot (+4 defense, cosmic indigo & gold trim).' }),
  1059: Object.freeze({ id: 1059, key: 'StarArmor',       name: '星鋼胸鎧',     enName: 'Star-Steel Mail',  cat: 'armor', maxStack: 1, maxDurability: 1050,armorSlot: 'chest', defense: 6, coldResist: 20, heatResist: 20, color: '#3c5ea8', desc: '裝備於「胸甲」：金星紋章星靛胸鎧，深入極地與熔洞的頂級防護（+6 防禦）。', enDesc: 'Equip in Chest slot (+6 defense & +20 hot/cold shield).' }),
  1060: Object.freeze({ id: 1060, key: 'StarGreaves',     name: '星鋼腿鎧',     enName: 'Star-Steel Legs',  cat: 'armor', maxStack: 1, maxDurability: 920, armorSlot: 'legs',  defense: 5, coldResist: 14, heatResist: 16, color: '#3c5ea8', desc: '裝備於「護腿」：高耐久星靛鎧腿，抵抗灼熱熔岩環境（+5 防禦）。', enDesc: 'Equip in Legs slot (+5 defense, extreme climate shielding).' }),
  1061: Object.freeze({ id: 1061, key: 'StarBoots',       name: '星鋼雲靴',     enName: 'Star-Steel Boots', cat: 'armor', maxStack: 1, maxDurability: 800, armorSlot: 'feet',  defense: 3, coldResist: 12, heatResist: 14, color: '#3c5ea8', desc: '裝備於「戰靴」：星靛金邊雲靴，輕盈且抗高溫（+3 防禦）。', enDesc: 'Equip in Feet slot (+3 defense & thermal balance).' }),
  1062: Object.freeze({ id: 1062, key: 'HorizonGlider',   name: '地平線滑翔翼', enName: 'Horizon Glider',   cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#d8f4b2', desc: '裝備至「飾品欄」後，在空中二度按 Space 展開乘風滑翔；掠過溫泉／營火上方還可趁熱氣流抬升！', enDesc: 'Equip in Accessory slot: press Space mid-air to glide and catch thermals.' }),
  1063: Object.freeze({ id: 1063, key: 'NightCrystalLens',name: '夜視晶鏡',     enName: 'Night Crystal Lens',cat:'acc',   maxStack: 1, accessorySlot: 'acc', color: '#86fae8', desc: '裝備至「飾品欄」：增強深層洞窟與暗夜下的微光環境探索。', enDesc: 'Equip in Accessory slot to aid dark cave & night exploration.' }),
  1064: Object.freeze({ id: 1064, key: 'AquaTalisman',    name: '避水呼吸護符', enName: 'Aqua Talisman',    cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#64c8f0', desc: '裝備至「飾品欄」後，在深海與沉沒星城遺跡潛水永不消耗氧氣！', enDesc: 'Equip in Accessory slot to breathe underwater indefinitely.' }),
  1065: Object.freeze({ id: 1065, key: 'MagnetRing',      name: '磁吸指環',     enName: 'Magnet Ring',      cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#d08898', desc: '裝備至「飾品欄」後，3D 物品吸附半徑由 1.85 格大幅擴展至 4.4 格。', enDesc: 'Equip in Accessory slot to pull dropped items from 4.4 blocks away.' }),
  1066: Object.freeze({ id: 1066, key: 'ResonanceGrapple',name: '晶能鉤索',     enName: 'Resonance Grapple',cat: 'acc',   maxStack: 1, accessorySlot: 'acc', color: '#96e4ff', desc: '裝備至「飾品欄」後，對準 24 格內懸崖或浮島按 G 鍵瞬間牽引飛躍！', enDesc: 'Equip in Accessory slot: press G to grapple surfaces up to 24 blocks away.' }),

  // 煉金料理、藥劑與星圖捲軸 (1070..1077)
  1070: Object.freeze({ id: 1070, key: 'SeaBreezeSoup',   name: '海風清湯',     enName: 'Sea Breeze Broth', cat: 'alchemy', maxStack: 16, food: 8, heal: 3, color: '#64d4c2', desc: '右鍵飲用：一次恢復 8 點飽食度與 3 點生命值。', enDesc: 'Use (RMB) to drink: restores +8 food and +3 HP.' }),
  1071: Object.freeze({ id: 1071, key: 'FrostDew',        name: '抗熱涼露',     enName: 'Desert Frost Dew', cat: 'alchemy', maxStack: 16, food: 2, heatBuff: 30, color: '#9ae6f8', desc: '右鍵飲用：瞬間降低過熱體溫（-30°）並補少許飽食，抵禦沙漠與熾核酷暑。', enDesc: 'Use (RMB) to cool body temperature (-30°) in deserts or Pyroclasm.' }),
  1072: Object.freeze({ id: 1072, key: 'WarmBrew',        name: '抗寒暖釀',     enName: 'Ember Hearth Brew',cat: 'alchemy', maxStack: 16, food: 3, coldBuff: 30, color: '#f29854', desc: '右鍵飲用：瞬間回暖體溫（+30°）並補充 3 飽食，對抗針葉雪原嚴寒。', enDesc: 'Use (RMB) to warm up (+30°) against freezing alpine biomes.' }),
  1073: Object.freeze({ id: 1073, key: 'CaveSightElixir', name: '洞窟夜視藥水', enName: 'Cave Sight Tonic', cat: 'alchemy', maxStack: 16, color: '#7af6d8', desc: '煉金濃縮夜視劑，供探洞前整備或調劑高階材料使用。', enDesc: 'Alchemical elixir brewed for deep cavern expeditions.' }),
  1074: Object.freeze({ id: 1074, key: 'VitalityElixir',  name: '瞬補精華',     enName: 'Vitality Elixir',  cat: 'alchemy', maxStack: 16, heal: 8, color: '#ff7b8a', desc: '右鍵飲用：立即回復 8 點生命值，危急時刻救命藥水。', enDesc: 'Use (RMB) to immediately restore +8 HP.' }),
  1075: Object.freeze({ id: 1075, key: 'FeatherDew',      name: '緩降羽露',     enName: 'Featherfall Dew',  cat: 'alchemy', maxStack: 16, color: '#f2f0d4', desc: '輕盈煉金藥水，探索浮石風谷與雲穹群島的經典備藥。', enDesc: 'Lightweight tonic brewed for aerial island expeditions.' }),
  1076: Object.freeze({ id: 1076, key: 'AstrolabeMapScroll',name:'星象遺跡捲軸',enName:'Astrolabe Chart',  cat: 'scroll',  maxStack: 16, color: '#ecdca8', desc: '記錄失落星盤遺跡方位的古老海圖捲軸（右鍵使用／或搭配製圖星盤桌定位）。', enDesc: 'Ancient chart inscribed with lost astrolabe coordinates.' }),
  1077: Object.freeze({ id: 1077, key: 'HomeRecallScroll',name: '返鄉星盤捲軸', enName: 'Recall Scroll',    cat: 'scroll',  maxStack: 16, color: '#a8e8f8', desc: '右鍵使用：立即將你傳送回個人設定的重生點！', enDesc: 'Use (RMB) to teleport straight back to your Spawn point.' }),
  1078: Object.freeze({ id: 1078, key: 'AetherGateKey',   name: '風穹星門鑰匙', enName: 'Aetheris Gate Key',cat: 'scroll',  maxStack: 8,  color: '#96f2e2', desc: '右鍵對準異界星門或星盤桌使用（或直接右鍵施放），立即開啟前往「雲穹浮界 Aetheris」的通道！', enDesc: 'Use (RMB) on a Portal or in hand to travel to Aetheris.' }),
  1079: Object.freeze({ id: 1079, key: 'PyroGateKey',     name: '熾核裂隙鑰匙', enName: 'Pyroclasm Gate Key',cat:'scroll',  maxStack: 8,  color: '#f28a46', desc: '右鍵使用：開啟前往地下熔洞「熾核地淵 Pyroclasm」的傳送裂隙！', enDesc: 'Use (RMB) to enter the molten subterranean Pyroclasm Core.' }),
  1080: Object.freeze({ id: 1080, key: 'AstralGateKey',   name: '星淵鑰匙',     enName: 'Astral Rift Key',  cat: 'scroll',  maxStack: 8,  color: '#c298ff', desc: '融合秘銀與炎鋼鍛造的星界鑰匙；右鍵踏入終局空域「星淵裂境 Astral Rift」。', enDesc: 'Use (RMB) to cross into the starlit Astral Rift.' }),

  // Phase 19 生態、騎乘與戰鬥裝備 (1081..1086)
  1081: Object.freeze({ id: 1081, key: 'Venison',         name: '生鹿肉',       enName: 'Raw Venison',      cat: 'food',    maxStack: 32, food: 3, color: '#b85448', desc: '右鍵可直接生食（+3 飽食），建議放進風箱熔煉窯炙烤。', enDesc: 'Use (RMB) to eat raw (+3 food), or cook in a Blast Kiln.' }),
  1082: Object.freeze({ id: 1082, key: 'CookedVenison',   name: '炙烤鹿肉',     enName: 'Seared Venison',   cat: 'food',    maxStack: 32, food: 8, color: '#9e5c36', desc: '右鍵食用可恢復 8 點飽食度，遠征探索的極佳肉食。', enDesc: 'Use (RMB) to eat and restore 8 food.' }),
  1083: Object.freeze({ id: 1083, key: 'Saddlebag',       name: '駝獸鞍袋',     enName: 'Camel Saddlebag',  cat: 'acc',     maxStack: 1,  color: '#b8824c', desc: '可為已馴服的沙漠甲殼駝掛載 18 格移動行囊（潛行右鍵開啟）。', enDesc: 'Equips an 18-slot mobile pack onto a tamed Carapace Camel.' }),
  1084: Object.freeze({ id: 1084, key: 'AnimalWhistle',   name: '馴獸哨笛',     enName: 'Beast Whistle',    cat: 'tool',    maxStack: 1,  color: '#e0c678', desc: '右鍵吹響哨音，將 48 格內所有已馴服的夥伴與坐騎召回身邊！', enDesc: 'Use (RMB) to recall all tamed pets and mounts within 48m.' }),
  1085: Object.freeze({ id: 1085, key: 'HorizonShield',   name: '星紋圓盾',     enName: 'Horizon Shield',   cat: 'weapon',  maxStack: 1,  maxDurability: 380, tier: 2, damage: 3, attackCooldown: 0.65, blockRatio: 0.70, color: '#7ab8c6', desc: '手持並按右鍵格擋：減免 70% 正面傷害並反彈敵方飛彈！', enDesc: 'Hold RMB in hand to block 70% frontal damage and reflect projectiles.' }),
  1086: Object.freeze({ id: 1086, key: 'FrostCrystalOrb', name: '冷凍晶彈',     enName: 'Frost Orb',        cat: 'weapon',  maxStack: 16, color: '#9ef2ff', desc: '右鍵拋出冷卻晶彈，可凍結熾熱目標並打斷熾核鍛爐霸主過熱護甲！', enDesc: 'Use (RMB) to throw a frost orb that cools and stuns overheated foes.' }),
  // Phase 19.5 Boss 傳奇遺物與專屬武器 (1090..1097)
  1090: Object.freeze({ id: 1090, key: 'HeartOfTheGrove',    name: '古林生命之心', enName: 'Heart of the Grove',    cat: 'mat',    maxStack: 16, color: '#58c978', desc: '擊敗古林樹心巨像取得的躍動樹心，可在手藝台鍛造「森心自然法杖」。', enDesc: 'Pulsing forest relic from Sylvan Heartwarden; crafts the Verdant Nature Staff.' }),
  1091: Object.freeze({ id: 1091, key: 'NatureStaff',         name: '森心自然法杖', enName: 'Verdant Nature Staff',  cat: 'weapon', maxStack: 1, maxDurability: 520, tier: 4, damage: 10, attackCooldown: 0.65, color: '#47db85', desc: '右鍵施放翠綠晶彈同時恢復 +3 生命，揮擊具自然破敵之力。', enDesc: 'RMB fires an emerald nature bolt and heals +3 HP.' }),
  1092: Object.freeze({ id: 1092, key: 'AbyssalAquaCore',     name: '深海避水核',   enName: 'Abyssal Aqua Core',     cat: 'mat',    maxStack: 16, color: '#39c2e8', desc: '擊敗深海星盤巨獸掉落的古代水壓晶核，象徵征服幽海之證。', enDesc: 'Hydro-pressure core dropped by the Abyssal Leviathan.' }),
  1093: Object.freeze({ id: 1093, key: 'IgnisForgeHeart',     name: '熾核鍛心',     enName: 'Ignis Forge Heart',     cat: 'mat',    maxStack: 16, color: '#ff6e36', desc: '擊敗熾核鍛爐霸主取得的熾熱鍛心，蘊藏地淵無盡熔火脈動。', enDesc: 'Molten core dropped by the Ignis Forge-Lord.' }),
  1094: Object.freeze({ id: 1094, key: 'AstralCrownRelic',    name: '星穹織界冠印', enName: 'Astral Weaver Relic',   cat: 'mat',    maxStack: 16, color: '#c486ff', desc: '擊敗星淵終局首領「星穹織界者」的終極冠印，見證星界滑翔之力覺醒！', enDesc: 'Ultimate relic of the Astral Weaver; marks awakening of permanent Astral Glide.' }),
  1095: Object.freeze({ id: 1095, key: 'ZephyrCrest',         name: '風穹徽章',     enName: 'Zephyr Archon Crest',   cat: 'mat',    maxStack: 16, color: '#a8efe4', desc: '擊敗雲穹風暴執政官掉落的御風徽章，凝聚高空天風之力。', enDesc: 'Sky-storm crest dropped by the Aether Archon.' }),
  1096: Object.freeze({ id: 1096, key: 'MonarchResonanceCore',name: '晶王共鳴核',   enName: 'Crystal Monarch Core',  cat: 'mat',    maxStack: 16, color: '#6ff7e6', desc: '擊敗地下試煉地城晶王取得的純淨共鳴晶核。', enDesc: 'Pure resonance core dropped by the Trial Dungeon Crystal Monarch.' }),
  1097: Object.freeze({ id: 1097, key: 'ColossusEmberPlate',  name: '玄武炎甲片',   enName: 'Colossus Ember Plate',  cat: 'mat',    maxStack: 16, color: '#b55c42', desc: '擊敗黑曜熔岩巨像剝落的結晶炎甲片。', enDesc: 'Volcanic armor shard dropped by the Obsidian Colossus.' }),

  // R2.4 鑽石武器與護甲套裝 (1098..1102)
  1098: Object.freeze({ id: 1098, key: 'DiamondSword',   name: '星鑽長劍', enName: 'Diamond Longsword',  cat: 'weapon', maxStack: 1, maxDurability: 520, tier: 3, damage: 9, attackCooldown: 0.55, color: '#48f8ff', desc: '三階結晶鑽石鍛造的稜光長劍（9 點傷害，0.55 秒冷卻）。', enDesc: 'Tier 3 prism-aqua Diamond sword dealing 9 damage (0.55s cooldown).' }),
  1099: Object.freeze({ id: 1099, key: 'DiamondHelm',    name: '星鑽頭盔', enName: 'Diamond Helm',       cat: 'armor',  maxStack: 1, maxDurability: 360, armorSlot: 'head',  tier: 3, defense: 3, coldResist: 10, heatResist: 10, color: '#48f8ff', desc: '裝備於「頭部」：稜光晶鑽頭盔（+3 防禦，冷熱抗性 10%）。', enDesc: 'Equip in Head slot (+3 defense, 10% cold/heat resistance).' }),
  1100: Object.freeze({ id: 1100, key: 'DiamondChest',   name: '星鑽胸甲', enName: 'Diamond Chestplate', cat: 'armor',  maxStack: 1, maxDurability: 480, armorSlot: 'chest', tier: 3, defense: 5, coldResist: 15, heatResist: 15, color: '#48f8ff', desc: '裝備於「胸甲」：高硬度結晶護胸鎧（+5 防禦，冷熱抗性 15%）。', enDesc: 'Equip in Chest slot (+5 defense, 15% cold/heat resistance).' }),
  1101: Object.freeze({ id: 1101, key: 'DiamondGreaves', name: '星鑽護腿', enName: 'Diamond Greaves',    cat: 'armor',  maxStack: 1, maxDurability: 420, armorSlot: 'legs',  tier: 3, defense: 4, coldResist: 12, heatResist: 12, color: '#48f8ff', desc: '裝備於「護腿」：澄藍晶面護腿（+4 防禦，冷熱抗性 12%）。', enDesc: 'Equip in Legs slot (+4 defense, 12% cold/heat resistance).' }),
  1102: Object.freeze({ id: 1102, key: 'DiamondBoots',   name: '星鑽戰靴', enName: 'Diamond Boots',      cat: 'armor',  maxStack: 1, maxDurability: 340, armorSlot: 'feet',  tier: 3, defense: 2, coldResist: 8,  heatResist: 8,  color: '#48f8ff', desc: '裝備於「戰靴」：堅固鑽石戰靴（+2 防禦，冷熱抗性 8%）。', enDesc: 'Equip in Feet slot (+2 defense, 8% cold/heat resistance).' }),

  // R3.6 動物肉類與擴充料理 (1103..1111)
  1103: Object.freeze({ id: 1103, key: 'RawPoultry',      name: '生禽肉',   enName: 'Raw Poultry',       cat: 'food', maxStack: 32, food: 2, color: '#e6b29a', desc: '由雲穹天馬／鳥禽取得的新鮮生肉（+2 飽食），建議進窯爐炙烤。', enDesc: 'Raw meat from skywings (+2 food); roast in a Kiln for best nutrition.' }),
  1104: Object.freeze({ id: 1104, key: 'RoastedPoultry',  name: '香烤禽肉', enName: 'Roasted Poultry',   cat: 'food', maxStack: 32, food: 6, heal: 2, color: '#c9783c', desc: '右鍵食用：恢復 6 點飽食度與 2 點生命值，香脆多汁。', enDesc: 'Use (RMB) to eat: restores +6 food and +2 HP.' }),
  1105: Object.freeze({ id: 1105, key: 'RawCamelMeat',    name: '生駝肉',   enName: 'Raw Camel Cut',     cat: 'food', maxStack: 32, food: 3, color: '#bf5e52', desc: '右鍵可直接生食（+3 飽食），放入窯爐可烤成香料烤肉。', enDesc: 'Raw meat from camels or capybaras (+3 food); roast in a Kiln.' }),
  1106: Object.freeze({ id: 1106, key: 'SpicedRoast',     name: '香料烤肉', enName: 'Spiced Roast',      cat: 'food', maxStack: 32, food: 7, heal: 2, color: '#a84d2c', desc: '右鍵食用：恢復 7 點飽食度與 2 點生命值。', enDesc: 'Use (RMB) to eat: restores +7 food and +2 HP.' }),
  1107: Object.freeze({ id: 1107, key: 'RawFrogLegs',     name: '生蛙腿',   enName: 'Raw Frog Legs',     cat: 'food', maxStack: 32, food: 2, color: '#9ec488', desc: '由螢光樹蛙取得的鮮嫩蛙腿（+2 飽食），可進窯爐碳烤。', enDesc: 'Fresh frog legs (+2 food); grill in a Kiln.' }),
  1108: Object.freeze({ id: 1108, key: 'GrilledFrogLegs', name: '炙烤蛙腿', enName: 'Grilled Frog Legs', cat: 'food', maxStack: 32, food: 4, heal: 2, color: '#829e4a', desc: '右鍵食用：恢復 4 點飽食度與 2 點生命值。', enDesc: 'Use (RMB) to eat: restores +4 food and +2 HP.' }),
  1109: Object.freeze({ id: 1109, key: 'HeartyStew',      name: '星蕈濃燉', enName: 'Hearty Star-Stew',  cat: 'food', maxStack: 16, food: 10, heal: 4, coldBuff: 8, tempDelta: 8, color: '#d98a4a', desc: '右鍵享用：恢復 10 飽食、4 生命並回暖體溫（+8°）。', enDesc: 'Use (RMB) to eat: +10 food, +4 HP, and +8° warmth.' }),
  1110: Object.freeze({ id: 1110, key: 'BlossomTart',     name: '花蜜酥餅', enName: 'Blossom Tart',      cat: 'food', maxStack: 16, food: 6, heal: 3, color: '#f2a8c2', desc: '右鍵食用：清甜花香酥餅，恢復 6 飽食與 3 生命。', enDesc: 'Use (RMB) to eat: +6 food and +3 HP.' }),
  1111: Object.freeze({ id: 1111, key: 'GlowfishSkewer',  name: '晶烤魚串', enName: 'Glowfish Skewer',   cat: 'food', maxStack: 16, food: 7, heal: 3, color: '#6ce2d6', desc: '右鍵食用：晶粉提味串燒，恢復 7 飽食與 3 生命。', enDesc: 'Use (RMB) to eat: +7 food and +3 HP.' }),

  // R4 Phase 20 聚落經濟、委託與同伴道具 (1112..1116)
  1112: Object.freeze({ id: 1112, key: 'StarCoin',          name: '星晶幣',           enName: 'Star Coin',            cat: 'mat', maxStack: 99, color: '#ffd24d', desc: '聚落商隊通用的純金星紋鑄幣，用於向 NPC 交易、修補與雇用同伴。', enDesc: 'Settlement currency used for NPC trading, repairs, and companion hiring.' }),
  1113: Object.freeze({ id: 1113, key: 'StarlightLantern',  name: '星光提燈',         enName: 'Starlight Lantern',    cat: 'acc', maxStack: 1, accessorySlot: 'acc', color: '#ffdf78', desc: '裝備或手持時散發溫暖星光照明；亦可交給冒險同伴手提照亮洞窟！', enDesc: 'Casts warm dynamic light when held, equipped, or carried by a companion.' }),
  1114: Object.freeze({ id: 1114, key: 'AncientRelicShard', name: '古星殘片',         enName: 'Ancient Relic Shard',  cat: 'mat', maxStack: 64, color: '#7ef0d4', desc: '聚落星象師高價收購的失落遺跡碎片，可換取星晶幣或稀有藍圖。', enDesc: 'Relic fragment sought by settlement cartographers and astrologers.' }),
  1115: Object.freeze({ id: 1115, key: 'ContractSeal',      name: '同行契約印',       enName: 'Contract Seal',        cat: 'mat', maxStack: 16, color: '#e8b468', desc: '蓋有聚落徽記的冒險契約印信，可用於招募與締結冒險同伴。', enDesc: 'Official settlement seal used to recruit and bond an adventure companion.' }),
  1116: Object.freeze({ id: 1116, key: 'StyleScroll',       name: '原創材質樣式捲軸', enName: 'Artisan Style Scroll', cat: 'mat', maxStack: 16, color: '#c9a6ff', desc: '聚落聲望提升後由流浪星象商解鎖珍藏的原創紋樣捲軸。', enDesc: 'Rare decorative style scroll unlocked through high settlement reputation.' }),

  // v3.1 農耕畜牧、進階烹飪釀造、附魔、載具與節慶道具 (1117..1141)
  1117: Object.freeze({ id: 1117, key: 'WoodHoe',           name: '木製鋤頭',         enName: 'Wooden Hoe',           cat: 'tool',    maxStack: 1,  maxDurability: 75,  tier: 1, toolType: 'hoe',      speed: 2.0, attackCooldown: 0.55, color: '#a87f52', desc: '右鍵草地／泥土開墾為可播種耕地。', enDesc: 'RMB on Grass or Dirt to till Farmland for crops.' }),
  1118: Object.freeze({ id: 1118, key: 'IronHoe',           name: '精鐵鋤頭',         enName: 'Iron Hoe',             cat: 'tool',    maxStack: 1,  maxDurability: 260, tier: 2, toolType: 'hoe',      speed: 3.5, attackCooldown: 0.55, color: '#ced6de', desc: '高耐久農具，右鍵開墾大面積耕地。', enDesc: 'Durable hoe for tilling large farms quickly.' }),
  1119: Object.freeze({ id: 1119, key: 'WateringCan',       name: '灌溉水壺',         enName: 'Watering Can',         cat: 'tool',    maxStack: 1,  maxDurability: 160, tier: 1, toolType: 'watering', speed: 1.5, attackCooldown: 0.50, color: '#5ab6d6', desc: '右鍵灌溉 3×3 範圍耕地並加速作物生長。', enDesc: 'RMB to hydrate a 3x3 farmland patch and boost crop growth.' }),
  1120: Object.freeze({ id: 1120, key: 'WheatSeeds',        name: '金穗麥種',         enName: 'Wheat Seeds',          cat: 'mat',     maxStack: 64, seedCrop: B.CropWheat,     color: '#b4c658', desc: '右鍵播種於耕地，成熟後收穫金穗小麥。', enDesc: 'Plant on Farmland (RMB) to grow Golden Wheat.' }),
  1121: Object.freeze({ id: 1121, key: 'StarfruitSeeds',    name: '星光果種',         enName: 'Starfruit Seeds',      cat: 'mat',     maxStack: 64, seedCrop: B.CropStarfruit, color: '#ecd86a', desc: '右鍵播種於耕地，夏季豐收發光星果。', enDesc: 'Plant on Farmland (RMB); thrives in Summer.' }),
  1122: Object.freeze({ id: 1122, key: 'GlowTeaSeeds',      name: '螢光茶種',         enName: 'Glow Tea Seeds',       cat: 'mat',     maxStack: 64, seedCrop: B.CropGlowTea,   color: '#62e0b8', desc: '右鍵播種於耕地，春季豐收清香茶葉。', enDesc: 'Plant on Farmland (RMB); thrives in Spring.' }),
  1123: Object.freeze({ id: 1123, key: 'SnowLotusSeeds',    name: '寒霜雪蓮種',       enName: 'Snow Lotus Seeds',     cat: 'mat',     maxStack: 64, seedCrop: B.CropSnowLotus, color: '#bfe4fa', desc: '右鍵播種於耕地，冬季綻放珍稀雪蓮。', enDesc: 'Plant on Farmland (RMB); thrives in Winter.' }),
  1124: Object.freeze({ id: 1124, key: 'GoldenWheat',       name: '金穗小麥',         enName: 'Golden Wheat',         cat: 'mat',     maxStack: 64, color: '#e2bd4c', desc: '農耕收穫的飽滿麥穗，可烘焙金穗麵包或調配飼料。', enDesc: 'Harvested wheat used for baking bread and animal feed.' }),
  1125: Object.freeze({ id: 1125, key: 'Starfruit',         name: '星光果',           enName: 'Starfruit',            cat: 'food',    maxStack: 32, food: 5, heal: 1, color: '#f8da58', desc: '香甜發光果實（+5 飽食 / +1 HP），可烘製星果蛋糕。', enDesc: 'Sweet glowing fruit (+5 food, +1 HP); bakes into Starfruit Cake.' }),
  1126: Object.freeze({ id: 1126, key: 'GlowTeaLeaf',       name: '螢光茶葉',         enName: 'Glow Tea Leaf',        cat: 'mat',     maxStack: 64, color: '#4cd8a8', desc: '可於煉金鍋沖泡提神加速挖掘的螢光茶飲。', enDesc: 'Brew in a Cauldron for Haste-boosting Glow Tea.' }),
  1127: Object.freeze({ id: 1127, key: 'SnowLotus',         name: '寒霜雪蓮花',       enName: 'Snow Lotus',           cat: 'mat',     maxStack: 32, color: '#d8f0ff', desc: '稀世靈草，可釀製抗溫恆定與強效回復的雪蓮靈露。', enDesc: 'Rare alpine blossom brewed into thermal-stabilizing elixirs.' }),
  1128: Object.freeze({ id: 1128, key: 'FreshMilk',         name: '牧場鮮乳',         enName: 'Fresh Milk',           cat: 'food',    maxStack: 16, food: 3, heal: 2, color: '#f4f4ee', desc: '持玻璃瓶對馴服動物右鍵採集（+3 飽食 / +2 HP）。', enDesc: 'Gather from tamed animals with a Glass Phial (+3 food, +2 HP).' }),
  1129: Object.freeze({ id: 1129, key: 'GoldenBread',       name: '金穗軟麵包',       enName: 'Golden Bread',         cat: 'alchemy', maxStack: 32, food: 7, heal: 2, color: '#dda24a', desc: '右鍵享用：恢復 +7 飽食與 +2 HP。', enDesc: 'Use (RMB) to eat: +7 food and +2 HP.' }),
  1130: Object.freeze({ id: 1130, key: 'StarfruitCake',     name: '星光鮮乳蛋糕',     enName: 'Starfruit Cake',       cat: 'alchemy', maxStack: 16, food: 12, heal: 5, color: '#f6d27a', desc: '右鍵享用：盛宴級甜點（+12 飽食 / +5 HP）。', enDesc: 'Use (RMB) to feast: +12 food and +5 HP.' }),
  1131: Object.freeze({ id: 1131, key: 'GlowTeaBrew',       name: '急掘螢光茶',       enName: 'Haste Glow Tea',       cat: 'alchemy', maxStack: 16, food: 4, buff: 'haste', buffSec: 120, color: '#58f0c8', desc: '右鍵飲用：120 秒挖掘效率 +45%。', enDesc: 'RMB: +45% mining speed for 120s.' }),
  1132: Object.freeze({ id: 1132, key: 'LotusElixir',       name: '雪蓮恆溫靈露',     enName: 'Lotus Balance Elixir', cat: 'alchemy', maxStack: 16, heal: 4, buff: 'lotus', buffSec: 150, color: '#b4ecff', desc: '右鍵飲用：+4 HP 並於 150 秒內恆溫守護。', enDesc: 'RMB: +4 HP and ideal temperature shield for 150s.' }),
  1133: Object.freeze({ id: 1133, key: 'SwiftTonic',        name: '疾風藥水',         enName: 'Swiftness Tonic',      cat: 'alchemy', maxStack: 16, buff: 'swift', buffSec: 120, color: '#82d8ff', desc: '右鍵飲用：120 秒移動與游泳速度 +35%。', enDesc: 'RMB: +35% movement & swim speed for 120s.' }),
  1134: Object.freeze({ id: 1134, key: 'StrengthBrew',      name: '狂炎力量釀',       enName: 'Strength Brew',        cat: 'alchemy', maxStack: 16, buff: 'strength', buffSec: 120, color: '#ff8a54', desc: '右鍵飲用：120 秒近戰與遠程傷害 +40%。', enDesc: 'RMB: +40% attack damage for 120s.' }),
  1135: Object.freeze({ id: 1135, key: 'RegenNectar',       name: '生機再生蜜露',     enName: 'Regeneration Nectar',  cat: 'alchemy', maxStack: 16, heal: 2, buff: 'regen', buffSec: 90, color: '#ff96c2', desc: '右鍵飲用：90 秒持續緩慢回復生命。', enDesc: 'RMB: steady HP regeneration for 90s.' }),
  1136: Object.freeze({ id: 1136, key: 'LapisCrystal',      name: '青金星晶',         enName: 'Lapis Star Gem',       cat: 'mat',     maxStack: 64, color: '#3b6ef6', desc: '星紋附魔台必備催化劑，可注入高階多層級附魔。', enDesc: 'Essential catalyst for the Enchanting Table.' }),
  1137: Object.freeze({ id: 1137, key: 'WoodenSailboat',    name: '木質遠航帆船',     enName: 'Wooden Sailboat',      cat: 'tool',    maxStack: 1, vehicleKind: 'sailboat', color: '#c48f52', desc: '右鍵放置於水面，駕駛破浪航行（附 9 格貨艙）。', enDesc: 'Place on water (RMB) to sail with a 9-slot cargo hold.' }),
  1138: Object.freeze({ id: 1138, key: 'ResonanceSkyship',  name: '共鳴浮空飛艇',     enName: 'Resonance Skyship',    cat: 'tool',    maxStack: 1, vehicleKind: 'skyship',  color: '#76d8e8', desc: '右鍵召喚可 3D 自由飛行的空艇（附 18 格貨艙）。', enDesc: 'Deploy (RMB) a flyable skyship with an 18-slot cargo hold.' }),
  1139: Object.freeze({ id: 1139, key: 'EnchantedBook',     name: '附魔星典',         enName: 'Enchanted Tome',       cat: 'scroll',  maxStack: 1, color: '#a56eff', desc: '可在星紋附魔台鐵砧區與裝備融合附魔。', enDesc: 'Combine with gear at the Enchanting Table anvil.' }),
  1140: Object.freeze({ id: 1140, key: 'FeedTroughMix',     name: '牧草精華飼料',     enName: 'Pasture Feed Mix',     cat: 'food',    maxStack: 32, color: '#c4b85e', desc: '對馴服動物右鍵餵食，立即產出畜牧素材！', enDesc: 'Feed to tamed animals (RMB) for ranching produce!' }),
  1141: Object.freeze({ id: 1141, key: 'FestivalLantern',   name: '慶典天燈',         enName: 'Festival Sky Lantern', cat: 'mat',     maxStack: 16, color: '#ffcf6b', desc: '季節慶典紀念天燈，記錄一段星夜祝福。', enDesc: 'Keepsake lantern from seasonal world festivals.' }),
  1142: Object.freeze({ id: 1142, key: 'Minecart',          name: '鐵軌礦車',         enName: 'Minecart',             cat: 'tool', maxStack: 1, cartKind: 'passenger', color: '#b8c4ce', desc: '右鍵放置於鐵軌上，按 F 搭乘並沿軌道轉彎與爬坡。', enDesc: 'Place on rails (RMB); press F to ride across turns and slopes.' }),
  1143: Object.freeze({ id: 1143, key: 'CargoMinecart',     name: '貨運礦車',         enName: 'Cargo Minecart',       cat: 'tool', maxStack: 1, cartKind: 'cargo',     color: '#d4a65e', desc: '附 18 格貨艙；經過漏斗搬運槽時可自動裝卸礦石與燃料！', enDesc: '18-slot freight cart; auto-loads/unloads via Hopper Chutes.' }),

  // v3.5.0 釣魚系統、生態稀有魚種與深海寶藏 (1144..1165)
  1144: Object.freeze({ id: 1144, key: 'WoodenFishingRod',    name: '旅人木釣竿',     enName: 'Traveler Rod',          cat: 'tool',    maxStack: 1,  maxDurability: 80,  tier: 1, toolType: 'rod', rodPower: 1, rareBonus: 0,    lavaProof: false, color: '#a87846', desc: '對水域右鍵拋竿垂釣，咬鉤時再按右鍵收線；搭配「星螢誘餌」提升稀有魚率。', enDesc: 'RMB on water to cast; hold RMB/Space to keep the hook on the fish during reeling.' }),
  1145: Object.freeze({ id: 1145, key: 'StarlightFishingRod', name: '星輝深海釣竿',   enName: 'Starlight Abyss Rod',   cat: 'tool',    maxStack: 1,  maxDurability: 260, tier: 3, toolType: 'rod', rodPower: 2, rareBonus: 0.25, lavaProof: true,  color: '#5ae6f2', desc: '高階共鳴釣竿：稀有魚率 +25%、收線控制區更大，且支援「熾核地淵」熔岩垂釣！', enDesc: 'High-tier rod: +25% rare fish odds, wider reel zone, and lava-proof for Pyroclasm!' }),
  1146: Object.freeze({ id: 1146, key: 'GlowBait',            name: '星螢誘餌',       enName: 'Glow Bait',             cat: 'mat',     maxStack: 64, color: '#7bf8e0', desc: '背包持有時拋竿會自動消耗 1 枚，大幅縮短等待時間並提升稀有魚與沉沒寶藏機率。', enDesc: 'Auto-consumed on cast when in inventory; speeds up bites and boosts rare/treasure odds.' }),
  1147: Object.freeze({ id: 1147, key: 'BlossomKoi',          name: '櫻華錦鯉',       enName: 'Blossom Koi',           cat: 'food',    maxStack: 32, food: 3, heal: 1, color: '#f7a4be', desc: '棲息於櫻花丘陵溪畔的粉白錦鯉（+3 飽食 / +1 HP），可煎烤或製成海鮮拼盤。', enDesc: 'Delicate pink koi from Cherry Hills streams (+3 food, +1 HP).' }),
  1148: Object.freeze({ id: 1148, key: 'MireLoach',           name: '翠澤泥鰍',       enName: 'Mire Loach',            cat: 'food',    maxStack: 32, food: 3, color: '#7ea862', desc: '叢林與草原濕地水域常見的靈巧泥鰍（+3 飽食），可烹煮為香煎海魚。', enDesc: 'Nimble loach native to Jungle and wet lowland waters (+3 food).' }),
  1149: Object.freeze({ id: 1149, key: 'FrostSturgeon',       name: '極地冰鱘',       enName: 'Frost Sturgeon',        cat: 'food',    maxStack: 32, food: 4, heal: 1, color: '#8ad4f0', desc: '冰川與針葉雪原水域的厚鱗冷水鱘魚（+4 飽食 / +1 HP）。', enDesc: 'Cold-water sturgeon caught in Glacier and Taiga lakes (+4 food, +1 HP).' }),
  1150: Object.freeze({ id: 1150, key: 'ReefSeahorse',        name: '珊瑚海馬',       enName: 'Reef Seahorse',         cat: 'food',    maxStack: 32, food: 2, color: '#f5a858', desc: '海洋與珊瑚礁淺灘的鮮橘海馬（+2 飽食），深海生態圖鑑珍藏魚種。', enDesc: 'Bright amber seahorse drifting along Ocean coral reefs (+2 food).' }),
  1151: Object.freeze({ id: 1151, key: 'GlassSandRay',        name: '沙影玻璃鰩',     enName: 'Glass Sand Ray',        cat: 'food',    maxStack: 32, food: 3, color: '#d8cfa4', desc: '沙漠與赤砂綠洲水池特有的半透明沙鰩（+3 飽食）。', enDesc: 'Translucent sand ray found in Desert and Oasis pools (+3 food).' }),
  1152: Object.freeze({ id: 1152, key: 'SpringGoldfish',      name: '溫泉琉璃金魚',   enName: 'Spring Goldfish',       cat: 'food',    maxStack: 32, food: 3, heal: 2, color: '#ff8e52', desc: '僅棲息於地熱溫泉中的溫順紅金魚（+3 飽食 / +2 HP）。', enDesc: 'Warm-water goldfish exclusive to Geothermal Hot Springs (+3 food, +2 HP).' }),
  1153: Object.freeze({ id: 1153, key: 'AbyssAngler',         name: '深海燈籠魚',     enName: 'Abyss Angler',          cat: 'food',    maxStack: 32, food: 4, heal: 1, color: '#4c7ef0', desc: '深海夜行發光怪魚（+4 飽食 / +1 HP），額角提燈指引幽暗海淵。', enDesc: 'Bioluminescent predator of deep Ocean waters (+4 food, +1 HP).' }),
  1154: Object.freeze({ id: 1154, key: 'MoonJellyfish',       name: '月光水母',       enName: 'Moon Jellyfish',        cat: 'food',    maxStack: 32, food: 2, heal: 2, color: '#c4b8ff', desc: '夜晚現身於海岸與深海的半透明水母（+2 飽食 / +2 HP）。', enDesc: 'Nocturnal glowing jellyfish pulsing under the moon (+2 food, +2 HP).' }),
  1155: Object.freeze({ id: 1155, key: 'StarNautilus',        name: '星紋鸚鵡螺',     enName: 'Star Nautilus',         cat: 'food',    maxStack: 32, food: 4, heal: 2, color: '#78e8d8', desc: '深海遺址旁的史前螺旋貝類（+4 飽食 / +2 HP），殼紋映照星光。', enDesc: 'Prehistoric spiral cephalopod drawn to sunken ruins (+4 food, +2 HP).' }),
  1156: Object.freeze({ id: 1156, key: 'AbyssalOarfish',      name: '深淵皇帶魚',     enName: 'Abyssal Oarfish',       cat: 'food',    maxStack: 32, food: 6, heal: 2, color: '#58b4ff', desc: '極罕見的深海神話長魚（+6 飽食 / +2 HP），建議留作海鮮盛宴或圖鑑紀錄。', enDesc: 'Mythic deep-sea ribbon fish; prized trophy and feast ingredient (+6 food, +2 HP).' }),
  1157: Object.freeze({ id: 1157, key: 'AetherSkyRay',        name: '雲穹天鰩',       enName: 'Aether Sky Ray',        cat: 'food',    maxStack: 32, food: 5, heal: 2, color: '#9cf6ec', desc: '僅產於「雲穹浮界 Aetheris」高空水池的夢幻羽鰩（+5 飽食 / +2 HP）。', enDesc: 'Iridescent gliding ray fished from Aetheris sky pools (+5 food, +2 HP).' }),
  1158: Object.freeze({ id: 1158, key: 'HaloAngelfish',       name: '光環神仙魚',     enName: 'Halo Angelfish',        cat: 'food',    maxStack: 32, food: 5, heal: 3, color: '#f7d87c', desc: '雲穹浮界聖光水域的稀有金環魚種（+5 飽食 / +3 HP）。', enDesc: 'Radiant golden angelfish exclusive to Aetheris (+5 food, +3 HP).' }),
  1159: Object.freeze({ id: 1159, key: 'MagmaCoelacanth',     name: '熔岩腔棘魚',     enName: 'Magma Coelacanth',      cat: 'food',    maxStack: 32, food: 6, heal: 2, color: '#ff7a36', desc: '必須使用「星輝深海釣竿」於「熾核地淵 Pyroclasm」熔岩中垂釣的遠古活化石！', enDesc: 'Ancient living fossil fished from Pyroclasm lava using a Starlight Rod.' }),
  1160: Object.freeze({ id: 1160, key: 'AstralKoi',           name: '星淵琉璃錦鯉',   enName: 'Astral Koi',            cat: 'food',    maxStack: 32, food: 6, heal: 4, color: '#d48cff', desc: '「星淵裂境 Astral Rift」終局神話魚種，鱗片如星雲流轉（+6 飽食 / +4 HP）。', enDesc: 'Mythic Astral Rift koi shimmering with live nebula scales (+6 food, +4 HP).' }),
  1161: Object.freeze({ id: 1161, key: 'SunkenPearl',         name: '深海明珠',       enName: 'Sunken Pearl',          cat: 'mat',     maxStack: 64, color: '#eef4ff', desc: '垂釣沉沒寶藏時偶得的光澤珍珠，用來鍛造「潮汐呼喚護符」。', enDesc: 'Lustrous pearl hauled from sunken treasure; crafts the Tidecaller Charm.' }),
  1162: Object.freeze({ id: 1162, key: 'AncientAmphora',      name: '沉沒古雙耳瓶',   enName: 'Ancient Amphora',       cat: 'scroll',  maxStack: 16, color: '#c88c58', desc: '右鍵開啟！隨機開出星晶幣、鑽石、共鳴晶粉、明珠、古星殘片或冠飾碎片！', enDesc: 'Use (RMB) to crack open for random coins, gems, pearls, relics, or crown shards.' }),
  1163: Object.freeze({ id: 1163, key: 'SunkenCrownShard',    name: '海神冠飾碎片',   enName: 'Sunken Crown Shard',    cat: 'mat',     maxStack: 16, color: '#ffd966', desc: '沉沒古城遺落的黃金皇冠殘片，可鍛造強大的「潮汐呼喚護符」。', enDesc: 'Gilded relic shard from sunken ruins; key ingredient for Tidecaller Charm.' }),
  1164: Object.freeze({ id: 1164, key: 'SeafoodPlatter',      name: '星海豪華海鮮盤', enName: 'Grand Seafood Platter', cat: 'alchemy', maxStack: 16, food: 12, heal: 6, buff: 'regen', buffSec: 120, color: '#f2b868', desc: '右鍵享用：恢復 +12 飽食、+6 生命，並獲得 120 秒生命再生效果！', enDesc: 'Use (RMB): restores +12 food, +6 HP, and 120s HP regeneration.' }),
  1165: Object.freeze({ id: 1165, key: 'TidecallerCharm',     name: '潮汐呼喚護符',   enName: 'Tidecaller Charm',      cat: 'acc',     maxStack: 1, accessorySlot: 'acc', color: '#4ee6d8', desc: '裝備於「飾品欄」：永久水下呼吸並提升水下移動速度（深海疾行 +1）。', enDesc: 'Equip in Accessory slot: infinite underwater breathing & +1 Depth Strider swim speed.' }),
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
  if (!blk) return '';
  return lang === 'en' ? (blk.enName || blk.key || blk.name) : blk.name;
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

export function miningSpeed(blockId, heldSlot, hasteBuff = false) {
  const info = blockOf(blockId);
  const tool = heldSlot ? itemOf(heldSlot.id) : null;
  let mul = 1;
  if (tool && tool.toolType && (tool.toolType === info.tool || info.tool === 'any') && (tool.tier || 0) >= (info.minTier || 0)) {
    mul = tool.speed || 2.0;
  } else if (info.minTier >= 2) {
    mul = 0.25;
  }
  if (heldSlot && Array.isArray(heldSlot.affixes) && heldSlot.affixes.includes('haste')) {
    mul *= 1.45;
  }
  const effLvl = Number(heldSlot?.enchants?.efficiency) || 0;
  if (effLvl > 0) mul *= 1 + effLvl * 0.30;
  if (hasteBuff) mul *= 1.45;
  return mul;
}

export function damageTool(slot, amount = 1, rng = Math.random) {
  if (!slot) return null;
  const info = itemOf(slot.id);
  if (!info || !info.maxDurability) return slot;
  const unb = Number(slot.enchants?.unbreaking) || 0;
  if (unb > 0 && amount > 0) {
    let eff = 0;
    for (let i = 0; i < amount; i++) {
      if (rng() < 1 / (unb + 1)) eff++;
    }
    if (eff <= 0) return slot;
    amount = eff;
  }
  const cur = typeof slot.dur === 'number' ? slot.dur : info.maxDurability;
  const next = cur - amount;
  if (next <= 0) return null;
  return { ...slot, dur: next, maxDur: info.maxDurability };
}

const AFFIX_TARGET_CHECK = Object.freeze({
  vein_mine: (info) => info.cat === 'tool' && Boolean(info.toolType),
  haste: (info) => info.cat === 'tool' && Boolean(info.toolType),
  sharpness: (info) => info.cat === 'weapon' || (info.cat === 'tool' && Boolean(info.toolType)),
  aqua_lung: (info) => info.cat === 'armor' && Boolean(info.armorSlot),
  frost_walker: (info) => info.cat === 'armor' && Boolean(info.armorSlot),
  magnet: (info) => info.cat === 'armor' && Boolean(info.armorSlot),
  feather_fall: (info) => info.cat === 'armor' && Boolean(info.armorSlot),
});

export function applyAffix(slot, affixId) {
  if (!slot || !AFFIXES[affixId]) return false;
  const info = itemOf(slot.id);
  if (!info || info.maxStack !== 1 || (!info.maxDurability && !info.armorSlot)) return false;
  if (info.cat !== 'tool' && info.cat !== 'weapon' && info.cat !== 'armor') return false;
  const checker = AFFIX_TARGET_CHECK[affixId];
  if (checker && !checker(info)) return false;
  const list = Array.isArray(slot.affixes) ? [...slot.affixes] : [];
  if (list.includes(affixId) || list.length >= 3) return false;
  list.push(affixId);
  slot.affixes = list;
  return true;
}

export function computeArmorStats(equipment) {
  const eq = equipment || {};
  let defense = 0, coldResist = 0, heatResist = 0;
  let protLevel = 0, featherLevel = 0, depthStrider = 0, thorns = 0;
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
    if (slot.enchants && typeof slot.enchants === 'object') {
      protLevel += Number(slot.enchants.protection) || 0;
      featherLevel += Number(slot.enchants.feather_falling) || 0;
      depthStrider += Number(slot.enchants.depth_strider) || 0;
      thorns += Number(slot.enchants.thorns) || 0;
    }
  }
  if (passiveAcc.has('feather_fall')) featherLevel += 1;
  if (passiveAcc.has('TidecallerCharm')) {
    depthStrider += 1;
    passiveAcc.add('aqua_lung');
  }
  return { defense, coldResist, heatResist, passiveAcc, protLevel, featherLevel, depthStrider, thorns };
}

const CAT_LABELS = Object.freeze({
  'zh-Hant': { mat: '素材', food: '食材', tool: '工具', weapon: '武器', armor: '護甲', acc: '飾品', alchemy: '煉金', scroll: '星圖捲軸', block: '方塊', station: '工藝設備', resonance: '共鳴晶能', portal: '異界傳送' },
  en: { mat: 'Material', food: 'Food', tool: 'Tool', weapon: 'Weapon', armor: 'Armor', acc: 'Accessory', alchemy: 'Alchemy', scroll: 'Scroll', block: 'Block', station: 'Workstation', resonance: 'Resonance', portal: 'Dimension Gate' },
});

const TOOL_LABELS = Object.freeze({
  'zh-Hant': { pickaxe: '十字鎬', axe: '斧頭', shovel: '鏟子', shears: '剪刀', hoe: '鋤頭', watering: '水壺', rod: '釣竿', any: '徒手／任意' },
  en: { pickaxe: 'Pickaxe', axe: 'Axe', shovel: 'Shovel', shears: 'Shears', hoe: 'Hoe', watering: 'Watering Can', rod: 'Fishing Rod', any: 'Any tool' },
});

const BLOCK_SPECIAL_DESC = Object.freeze({
  GlowCrystal: ['洞窟發光晶簇，散發冷冽青綠微光；合成共鳴裝備與詞條的關鍵來源。', 'Emits cool cyan light in caves; key source for Resonance shards.'],
  ArtisanBench: ['右鍵開啟 3×3 手藝工作站，解鎖工具、機械與大型建築配方。', 'Right-click to open the 3×3 crafting grid and full recipe book.'],
  Kiln: ['右鍵投入礦石與木炭/煤炭進行背景冶煉，關窗後亦持續燃燒。', 'Right-click to smelt ores and cook fish; runs in the background.'],
  ResonanceAltar: ['右鍵開啟詞條強化介面，使用晶粉與礦物為武器、工具與護甲注入附魔。', 'Right-click to infuse weapons, tools, and armor with special affixes.'],
  Cauldron: ['右鍵調劑各式抗寒、抗熱、回血與海風料理等煉金藥水。', 'Right-click to brew survival tonics, broths, and resistance elixirs.'],
  AstrolabeTable: ['右鍵可推算鄰近遺跡座標標記，並於星象儀進行跨維度傳送！', 'Right-click to locate nearby ruins and chart cross-dimension portals.'],
  Chest: ['右鍵開啟 27 格儲物空間，支援自動整理與單擊轉移物品。', 'Right-click for 27-slot storage with auto-sort and quick transfer.'],
  Sign: ['右鍵編輯 3 行木質告示文字，標註基地或地城岔路。', 'Right-click to inscribe 3 custom text lines on the sign.'],
  Campfire: ['夜晚露營光源（15 級暖光），同時形成滑翔翼可用的上升熱氣流。', 'Warm light source and rising thermal updraft for Horizon Gliders.'],
  Bed: ['右鍵設定個人重生點並立即休息跳過黑夜、小幅回復生命值。', 'Right-click to set your personal respawn point and skip night.'],
  Lantern: ['精緻金屬晶石懸掛光源，點亮室內外而不佔滿地磚。', 'Compact bright lantern casting warm amber light.'],
  Torch: ['採礦基本照明火把，亦可藉由投擲照明晶球遠距離插設。', 'Essential mining torch casting warm light across caves.'],
  Lava: ['極度熾熱的滾燙岩漿；遇靜止水源凝固成黑曜石、遇流動水成深板岩。', 'Scorching molten rock; reacts with water to form Obsidian or Deepslate.'],
  HotSpring: ['自然療癒溫泉：浸泡其中緩慢回復生命，並向上升起滑翔翼熱氣流。', 'Healing geothermal water that restores HP and creates updrafts.'],
  Obsidian: ['水與源頭熔岩反應生成的極硬玄黑琉璃石，需三階以上鑽石鎬方能開採。', 'Volcanic glass from water meeting lava source; requires Tier 3+ Pickaxe.'],
  Windmill: ['風能發電站：置於空曠高處即向 16 格內共鳴方塊輸送穩定光束能源。', 'Wind generator: powers nearby resonance nodes wirelessly within 16 blocks.'],
  SolarCrystal: ['太陽能聚晶板：白晝晴天或晴朗夜晚時自動發出晶能光束。', 'Solar generator: emits wireless power beams during clear daylight.'],
  ResonancePillar: ['16 格光束中繼柱；若緊鄰岩漿亦能轉化為地熱發電源頭。', '16-block beam relay pylon; also generates geothermal power next to Lava.'],
  ResonancePrism: ['右鍵切換邏輯模式（OR / AND / NOT / PULSE），組合精密自動化機關。', 'Right-click to cycle logic mode (OR / AND / NOT / PULSE) for circuits.'],
  LevitationPad: ['供能後在上方 6 格形成穩定反重力浮力柱，快速垂直攀升建築樓層。', 'Powered vertical lift pad raising players up to 6 blocks cleanly.'],
  BeamGate: ['通電供能時解除光欄屏障允許穿越，斷電時封閉阻擋通行。', 'Energy barrier gate that opens while powered by a resonance beam.'],
  WarpPad: ['成對架設並供能後，踏上即可於 64 格內雙向空間瞬移。', 'Pair of powered pads allowing instant teleportation within 64 blocks.'],
  FloatStone: ['含反重力磁晶的浮谷礦石，點綴建築並散發柔青輝光。', 'Anti-gravity mineral rock native to floating sky islands and spires.'],
  SeaLanternBlock: ['古代海底神殿遺留的高亮度淨水照明結晶磚。', 'Radiant ancient ocean-temple lantern lighting underwater ruins.'],
  AmberBlock: ['封存遠古微光的澄淨天然琥珀晶塊，高階照明與裝飾珍品。', 'Translucent fossilized golden amber radiating warm light.'],
  AetherGrass: ['雲穹浮界特有的青金柔草土表，散發清爽天風氣息。', 'Celadon-gold sky turf native to the Aetheris floating islands.'],
  AetherStone: ['構成浮空群島的白玉浮岩，堅實且可塑為雲穹神殿磚柱。', 'Pale sky-island limestone abundant in the Aetheris dimension.'],
  AetheriumOre: ['僅產於雲穹浮界（二階鎬以上），於熔煉窯燒製成天穹秘銀錠。', 'Rare ore in Aetheris (Tier 2+ Pickaxe); smelts into Aetherium Ingot.'],
  PyroStone: ['熾核地淵極高溫鍛出的玄紅火岩，抗熔爆破性能極佳。', 'Deep volcanic stone forming the caverns of Pyroclasm Core.'],
  PyriteOre: ['熾核地淵專產高能礦脈（三階鑽石鎬以上），燒成熾核炎鋼錠。', 'Volatile core ore in Pyroclasm (Tier 3+ Pickaxe); smelts into Pyrite Ingot.'],
  AstralStone: ['星淵裂境失重碎島的星晶基底岩，深沉靜謐泛著藍紫波光。', 'Starlit bedrock stone of the Astral Rift floating shards.'],
  AstraliteOre: ['終局維度最珍稀星礦（四階星鋼鎬以上），用於提煉星核晶。', 'Apex crystal ore in Astral Rift (Tier 4+ Pickaxe).'],
  DimensionPortal: ['異界星門：放置並右鍵觸碰即可切換穿梭四大維度，或以星門鑰匙直接導向指定界別！', 'Dimension Gate: right-click after placing to travel across Overworld, Aetheris, Pyroclasm & Astral Rift.'],
  Rail: ['地下鐵軌：可鋪設直線、轉角與斜坡，讓礦車與貨運礦車快速通行。', 'Minecart track supporting straights, corners, and slopes.'],
  PoweredRail: ['共鳴動力軌：接入共鳴能量時強力加速礦車；斷電時充當車站煞車。', 'Boosts minecarts when powered by resonance; brakes them when unpowered.'],
  HopperChute: ['漏斗搬運槽：自動在儲物箱、熔煉窯與貨運礦車之間上下搬運物資。', 'Automatically transfers items between chests, kilns, and Cargo Minecarts.'],
  PressurePlate: ['壓力感應板：玩家、生物或礦車踏上時，立即發出無線共鳴訊號。', 'Emits a resonance signal when stepped on by players, mobs, or carts.'],
  TimerRelay: ['計時延遲中繼器：右鍵切換 1s / 2s / 4s / 8s 延遲後輸出脈衝訊號。', 'Right-click to cycle 1s / 2s / 4s / 8s delayed pulse relay.'],
  SoundSensor: ['聲波感測晶體：偵測 8.5 格內的腳步、挖掘、放置或礦車行駛聲並輸出訊號。', 'Detects footsteps, mining, building, or carts within 8.5m and emits a pulse.'],
  PistonDoor: ['活塞重型閘門：接入共鳴能量時自動開啟，斷電時緊閉防護。', 'Heavy blast bulkhead that opens automatically while powered.'],
});

export function describeEntry(entryId, slot = null, lang = 'zh-Hant', displayName = '') {
  const isEn = lang === 'en';
  const labels = isEn ? CAT_LABELS.en : CAT_LABELS['zh-Hant'];
  const it = itemOf(entryId);
  if (it) {
    const stats = [];
    if (it.tier) {
      const tNames = isEn ? TIER_NAMES_EN : TIER_NAMES;
      stats.push(isEn ? `Tier: ${tNames[it.tier] || it.tier}` : `階級：${tNames[it.tier] || it.tier}`);
    }
    if (it.speed) stats.push(isEn ? `Mining Speed: ${it.speed}×` : `挖掘效率：${it.speed}×`);
    if (it.damage) stats.push(isEn ? `Attack: ${it.damage} DMG` : `攻擊傷害：${it.damage}`);
    if (it.attackCooldown) stats.push(isEn ? `Cooldown: ${it.attackCooldown}s` : `攻擊冷卻：${it.attackCooldown}s`);
    if (it.defense) stats.push(isEn ? `Defense: +${it.defense}` : `防禦護甲：+${it.defense}`);
    if (it.coldResist || it.heatResist) {
      stats.push(isEn ? `Climate: Cold ${it.coldResist || 0}% / Heat ${it.heatResist || 0}%` : `溫控抗性：抗寒 ${it.coldResist || 0}% · 抗熱 ${it.heatResist || 0}%`);
    }
    if (it.food) stats.push(isEn ? `Food: +${it.food}` : `飽食度：+${it.food}`);
    if (it.heal) stats.push(isEn ? `Heal: +${it.heal} HP` : `治療生命：+${it.heal} HP`);
    const maxDur = slot?.maxDur ?? it.maxDurability;
    if (maxDur) {
      const curDur = typeof slot?.dur === 'number' ? slot.dur : maxDur;
      stats.push(isEn ? `Durability: ${curDur} / ${maxDur}` : `耐久度：${curDur} / ${maxDur}`);
    }
    const affixes = Array.isArray(slot?.affixes)
      ? slot.affixes.map(afId => (isEn ? AFFIXES[afId]?.enName : AFFIXES[afId]?.name) || afId)
      : [];
    if (slot?.enchants && typeof slot.enchants === 'object') {
      const roman = ['', 'I', 'II', 'III', 'IV', 'V'];
      for (const [eid, lvl] of Object.entries(slot.enchants)) {
        if (lvl > 0) affixes.push(`✦ ${eid.replace(/_/g, ' ')} ${roman[Math.min(5, lvl)] || lvl}`);
      }
    }
    if (entryId >= 1090 && entryId <= 1097) {
      stats.push(isEn ? 'Relic Skill: RMB (held) or [X]' : '遺物主動技：手持右鍵或按 [X] 施放');
    }
    return {
      name: displayName || (isEn ? it.enName : it.name),
      category: labels[it.cat] || it.cat,
      tierLabel: it.tier ? (isEn ? `Tier ${it.tier}` : `T${it.tier}`) : '',
      stats,
      affixes,
      desc: (isEn ? it.enDesc : it.desc) || '',
    };
  }

  const blk = blockOf(entryId);
  if (!blk || !blk.id) {
    return { name: '', category: '', tierLabel: '', stats: [], affixes: [], desc: '' };
  }
  const stats = [];
  const toolDict = isEn ? TOOL_LABELS.en : TOOL_LABELS['zh-Hant'];
  if (blk.tool && blk.tool !== 'any') {
    const req = blk.minTier > 0 ? ` (T${blk.minTier}+)` : '';
    stats.push((isEn ? 'Best Tool: ' : '建議工具：') + (toolDict[blk.tool] || blk.tool) + req);
  }
  if (blk.emit) {
    stats.push(isEn ? `Light Emit: RGB(${blk.emit.join(',')})` : `光源亮度：RGB(${blk.emit.join(',')})`);
  }
  if (blk.enchantPower > 0) {
    stats.push(isEn ? `Enchant Power: +${blk.enchantPower}` : `附魔共鳴力：+${blk.enchantPower}`);
  }
  if (blk.thermal) {
    stats.push(isEn ? 'Glider Thermal Updraft' : '滑翔翼上升熱氣流');
  }
  if (blk.heatSource) {
    stats.push(isEn ? 'Heat Source (Warms Nearby)' : '熱源方塊（提供周圍保暖）');
  }
  if (blk.interact?.kind === 'toggle_light') {
    stats.push(isEn ? 'Interact: RMB toggle light' : '互動：右鍵點燃／熄滅');
  } else if (blk.interact?.kind === 'toggle_open') {
    stats.push(isEn ? 'Interact: RMB open / close' : '互動：右鍵開啟／關閉');
  } else if (blk.interact?.kind === 'sit') {
    stats.push(isEn ? 'Interact: RMB rest' : '互動：右鍵歇息回復');
  } else if (blk.interact?.kind === 'sound') {
    stats.push(isEn ? 'Interact: RMB chime' : '互動：右鍵敲擊鳴響');
  } else if (blk.interact?.kind === 'buff') {
    stats.push(isEn ? 'Interact: RMB gain blessing' : '互動：右鍵祈福增益');
  }
  if (blk.shape && blk.shape !== 'cube' && blk.shape !== 'custom') {
    stats.push(isEn ? `Form: ${blk.shape}` : `造型構件：${blk.shape}`);
  }
  let category = labels.block;
  if ((blk.id >= 59 && blk.id <= 65) || (blk.id >= 97 && blk.id <= 103)) category = labels.resonance;
  else if (blk.station === 'portal') category = labels.portal;
  else if (blk.station) category = labels.station;

  const special = BLOCK_SPECIAL_DESC[blk.key];
  let desc = special ? (isEn ? special[1] : special[0]) : '';
  if (!desc && (isEn ? blk.enDesc : blk.desc)) {
    desc = isEn ? blk.enDesc : blk.desc;
  }
  if (!desc) {
    if (!blk.breakable) desc = isEn ? 'Indestructible terrain layer.' : '堅不可摧的世界邊界地層。';
    else if (blk.shape === 'stairs' || blk.shape === 'slab') desc = isEn ? 'Smooth architectural block; step up automatically without jumping.' : '流線建築構件；可行走時自動平順踏上，無須跳躍。';
    else if (blk.station === 'door' || blk.station === 'trapdoor') desc = isEn ? 'Right-click to toggle open or closed.' : '放置後對準右鍵即可切換開啟／關閉通行。';
    else if (blk.interact?.kind === 'toggle_light') desc = isEn ? 'Right-click to ignite or extinguish this sculpted light fixture.' : '精緻造型光源方塊，右鍵可切換點燃／熄滅狀態。';
    else desc = isEn ? 'Place with right-click to build, or craft into stations & blocks.' : '右鍵放置構築建築或於工作站作為鍛造原料。';
  }
  return {
    name: displayName || (isEn ? (blk.enName || blk.key || blk.name) : blk.name),
    category,
    tierLabel: blk.minTier > 0 ? (isEn ? `T${blk.minTier}+` : `${blk.minTier}階+`) : '',
    stats,
    affixes: [],
    desc,
  };
}
