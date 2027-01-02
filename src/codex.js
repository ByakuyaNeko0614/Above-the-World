// 探索圖鑑、64 項循序引導分類成就里程碑、深海魚種紀錄與 4 大季節慶典系統（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { BLOCKS } from './blocks.js';
import { BOSS_DEFS } from './bosses.js';
import { FISH_SPECIES } from './fishing.js';

const LOG_IDS = new Set([B.Log, B.SpruceLog, B.JungleLog, B.BirchLog, B.CherryLog, B.AmberLog]);
const ORE_IDS = new Set([B.CoalOre, B.IronOre, B.GoldOre, B.DiamondOre, B.AetheriumOre, B.PyriteOre, B.AstraliteOre]);

export const ACHIEVEMENT_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'journey', name: '新手啟程', enName: 'First Steps' }),
  Object.freeze({ id: 'mining',  name: '採掘建築', enName: 'Mining & Building' }),
  Object.freeze({ id: 'explore', name: '探索冒險', enName: 'Exploration' }),
  Object.freeze({ id: 'fishing', name: '深海垂釣', enName: 'Deep-Sea Fishing' }),
  Object.freeze({ id: 'craft',   name: '鍛造附魔', enName: 'Crafting & Arcane' }),
  Object.freeze({ id: 'farming', name: '農耕料理', enName: 'Farming & Cooking' }),
  Object.freeze({ id: 'combat',  name: '戰鬥討伐', enName: 'Combat & Bosses' }),
  Object.freeze({ id: 'tech',    name: '科技聚落', enName: 'Tech & Settlements' }),
]);

export const ACHIEVEMENT_DEFS = Object.freeze([
  // 1. 新手啟程 (8) — 循序引導玩家熟悉核心循環
  Object.freeze({ id: 'first_log',      cat: 'journey', stage: 1, icon: 'axe',     target: 1,    name: '第一根原木',   enName: 'First Timber',       desc: '徒手或用斧頭砍下 1 個原木',       enDesc: 'Chop 1 log block',                       hint: '對準樹木長按左鍵即可砍伐取得原木。',               enHint: 'Hold LMB on any tree trunk to gather logs.',                     xpReward: 10 }),
  Object.freeze({ id: 'bench_placed',   cat: 'journey', stage: 1, icon: 'anvil',   target: 1,    name: '工坊立基',     enName: 'Bench Ready',        desc: '合成並放置 1 座手藝工作站',       enDesc: 'Place 1 Artisan Bench',                  hint: '用 4 個木板合出工作站後，按右鍵放在地面。',         enHint: 'Craft an Artisan Bench from 4 Planks and place it with RMB.',    xpReward: 12 }),
  Object.freeze({ id: 'first_torch',    cat: 'journey', stage: 1, icon: 'torch',   target: 1,    name: '微光初燃',     enName: 'First Light',        desc: '放置 1 支火把照亮四周',           enDesc: 'Place 1 Torch',                          hint: '木炭／煤炭加木棍可做火把，也可直接插在牆壁上！',   enHint: 'Combine Coal/Charcoal + Stick. Torches mount on walls too!',     xpReward: 10 }),
  Object.freeze({ id: 'first_bed',      cat: 'journey', stage: 1, icon: 'heart',   target: 1,    name: '安營紮寨',     enName: 'Home Camp',          desc: '使用床鋪設定重生點並度過黑夜',   enDesc: 'Sleep in a Bed to set spawn',            hint: '纖維與木板可做露營床，對準右鍵即可休息回血。',     enHint: 'Craft a Camp Bed (Fiber + Planks) and RMB to rest & set spawn.', xpReward: 14 }),
  Object.freeze({ id: 'jei_scholar',    cat: 'journey', stage: 1, icon: 'book',    target: 1,    name: '查表能手',     enName: 'Recipe Scholar',     desc: '開啟一次遊戲內圖鑑合成表（R/U）', enDesc: 'Open the in-game JEI Recipe Inspector',  hint: '背包內游標對準物品按 R 看配方、按 U 看用途！',     enHint: 'Hover any item and press R for recipes or U for uses.',          xpReward: 10 }),
  Object.freeze({ id: 'biome_2',        cat: 'journey', stage: 1, icon: 'compass', target: 2,    name: '走出營地',     enName: 'Beyond Camp',        desc: '踏入第 2 種不同生態系',           enDesc: 'Discover 2 distinct biomes',             hint: '朝任一方向出發，留意左上角生態系名稱變化。',       enHint: 'Walk out from spawn and watch the biome indicator update.',      xpReward: 12 }),
  Object.freeze({ id: 'miner_20',       cat: 'journey', stage: 1, icon: 'pickaxe', target: 20,   name: '採集起步',     enName: 'Getting Started',    desc: '累計開採 20 個方塊',              enDesc: 'Break 20 blocks',                        hint: '做一把木鎬或石鎬往下挖，很快能找到煤炭與鐵礦。',   enHint: 'Craft a Wooden or Stone Pickaxe and mine downhill for Coal.',    xpReward: 14 }),
  Object.freeze({ id: 'craft_5',        cat: 'journey', stage: 1, icon: 'hammer',  target: 5,    name: '手工熟手',     enName: 'Handy Crafter',      desc: '累計完成 5 次物品合成',           enDesc: 'Craft 5 items',                          hint: '打開背包 [E] 或工作站，將素材排成所需工具與建築。', enHint: 'Open inventory [E] or Artisan Bench and craft 5 tools/items.',   xpReward: 15 }),

  // 2. 採掘建築 (8) — 含全部 6 項既有 ID + 2 項循序里程碑
  Object.freeze({ id: 'first_ore',      cat: 'mining',  stage: 1, icon: 'gem',     target: 1,    name: '礦脈初探',     enName: 'First Ore',          desc: '成功開採 1 塊礦石',               enDesc: 'Mine 1 ore block',                       hint: '在山壁與洞窟尋找煤礦或鐵礦石（記得用鎬子開採）。', enHint: 'Look in cliffs or caves for Coal or Iron Ore with a Pickaxe.',   xpReward: 14 }),
  Object.freeze({ id: 'torch_bearer',   cat: 'mining',  stage: 1, icon: 'torch',   target: 16,   name: '洞穴點燈人',   enName: 'Torchbearer',        desc: '插上 16 支火把照亮地面或牆壁',    enDesc: 'Place 16 floor or wall torches',         hint: '探洞時沿右壁插火把，既防怪又能輕鬆循光返程。',     enHint: 'Place torches along cave walls to light paths and find home.',   xpReward: 18 }),
  Object.freeze({ id: 'block_20',       cat: 'mining',  stage: 2, icon: 'box',     target: 20,   name: '博物採集者',   enName: 'Collector (20)',     desc: '記錄 20 種不同方塊',              enDesc: 'Catalog 20 distinct blocks',             hint: '多嘗試採集不同木材、花卉、砂岩、黏土與礦物。',     enHint: 'Gather varied logs, flowers, sandstone, clay, and ores.',        xpReward: 15 }),
  Object.freeze({ id: 'miner_100',      cat: 'mining',  stage: 2, icon: 'pickaxe', target: 100,  name: '地心掘進者',   enName: 'Deep Excavator',     desc: '累計開採 100 個方塊',             enDesc: 'Break 100 blocks',                       hint: '升級為精鐵十字鎬後挖掘效率將提升至 5×！',         enHint: 'Upgrade to an Iron Pickaxe for 5x mining speed.',                xpReward: 20 }),
  Object.freeze({ id: 'block_50',       cat: 'mining',  stage: 3, icon: 'archive', target: 50,   name: '萬物圖鑑',     enName: 'Archivist (50)',     desc: '記錄 50 種不同方塊',              enDesc: 'Catalog 50 distinct blocks',             hint: '探索地底晶洞、海洋遺址與其他維度收集特色方塊。',   enHint: 'Explore crystal caves, ocean ruins, and other dimensions.',      xpReward: 35 }),
  Object.freeze({ id: 'miner_500',      cat: 'mining',  stage: 3, icon: 'gem',     target: 500,  name: '礦脈之王',     enName: 'Vein Monarch',       desc: '累計開採 500 個方塊',             enDesc: 'Break 500 blocks',                       hint: '於共鳴祭壇附魔「礦脈連鎖開採」一次清完整條礦脈。', enHint: 'Infuse Vein Cascade at a Resonance Altar for huge yields.',      xpReward: 50 }),
  Object.freeze({ id: 'architect_300',  cat: 'mining',  stage: 3, icon: 'castle',  target: 300,  name: '星界建築師',   enName: 'Master Architect',   desc: '累計放置 300 個方塊',             enDesc: 'Place 300 blocks',                       hint: '善用半磚、階梯、玻璃與紅磚構築屬於你的基地！',     enHint: 'Combine slabs, stairs, glass, and bricks to build a base.',      xpReward: 45 }),
  Object.freeze({ id: 'miner_1000',     cat: 'mining',  stage: 4, icon: 'trophy',  target: 1000, name: '地質傳奇',     enName: 'Master Geologist',   desc: '累計開採 1,000 個方塊',           enDesc: 'Break 1,000 blocks',                     hint: '配戴星鋼或星核鎬與急掘螢光茶挑戰千塊里程碑！',     enHint: 'Use Star-Steel/Astral Pickaxes with Haste Glow Tea.',            xpReward: 85 }),

  // 3. 探索冒險 (8) — 含全部 6 項既有 ID + 2 項探索指引
  Object.freeze({ id: 'waypoint_first', cat: 'explore', stage: 1, icon: 'map',     target: 1,    name: '座標先驅',     enName: 'Waypoint Setter',    desc: '新增 1 個地圖座標或放置傳送信標', enDesc: 'Add 1 map waypoint or beacon',           hint: '開大地圖 [M] 記錄重要位置，或製作傳送信標。',       enHint: 'Press [M] to pin a waypoint or place a Waypoint Beacon.',        xpReward: 14 }),
  Object.freeze({ id: 'glider_flight',  cat: 'explore', stage: 2, icon: 'star',    target: 1,    name: '乘風滑翔',     enName: 'First Glide',        desc: '裝備滑翔翼在空中滑翔 1 次',       enDesc: 'Glide mid-air with Horizon Glider',      hint: '製作「地平線滑翔翼」裝進飾品欄，跳躍後再按 Space！', enHint: 'Equip Horizon Glider and press Space again mid-air.',           xpReward: 22 }),
  Object.freeze({ id: 'biome_5',        cat: 'explore', stage: 2, icon: 'compass', target: 5,    name: '山海旅人',     enName: 'Wanderer (5)',       desc: '探索 5 種不同生態系',             enDesc: 'Discover 5 distinct biomes',             hint: '可搭乘木質帆船沿海岸航行，快速發現鄰近生態域。',   enHint: 'Sail along the coast in a Wooden Sailboat to scout fast.',       xpReward: 15 }),
  Object.freeze({ id: 'festival_guest', cat: 'explore', stage: 2, icon: 'lantern', target: 1,    name: '慶典旅者',     enName: 'Festival Guest',     desc: '參與一次世界季節慶典',            enDesc: 'Witness a seasonal world festival',      hint: '每逢季節第 3 天會舉辦慶典，天際會升起繽紛天燈。',   enHint: 'Festivals occur every seasonal cycle with sky lanterns.',        xpReward: 15 }),
  Object.freeze({ id: 'dim_traveler',   cat: 'explore', stage: 3, icon: 'portal',  target: 2,    name: '異界訪客',     enName: 'Rift Traveler',      desc: '踏入 2 個不同維度',               enDesc: 'Visit 2 distinct dimensions',            hint: '合成「風穹星門鑰匙」右鍵即可前往雲穹浮界！',       enHint: 'Craft an Aetheris Gate Key and RMB to enter Aetheris.',          xpReward: 25 }),
  Object.freeze({ id: 'biome_12',       cat: 'explore', stage: 3, icon: 'map',     target: 12,   name: '穹頂測繪師',   enName: 'Cartographer (12)',  desc: '探索 12 種不同生態系',            enDesc: 'Discover 12 distinct biomes',            hint: '建議製作「共鳴浮空飛艇」俯瞰全大陸地貌。',         enHint: 'Build a Resonance Skyship to survey distant biomes quickly.',    xpReward: 30 }),
  Object.freeze({ id: 'dim_master',     cat: 'explore', stage: 4, icon: 'star',    target: 4,    name: '四界征服者',   enName: 'Dimension Master',   desc: '踏遍主世界、雲穹、熾核與星淵',    enDesc: 'Visit all 4 dimensions',                 hint: '依序鍛造風穹、熾核與星淵鑰匙，解鎖四界天空！',     enHint: 'Forge Aetheris, Pyroclasm, and Astral Rift Gate Keys.',          xpReward: 75 }),
  Object.freeze({ id: 'biome_all',      cat: 'explore', stage: 4, icon: 'globe',   target: 21,   name: '寰宇行者',     enName: 'World Walker (21)',  desc: '踏遍全部 21 種生態系',            enDesc: 'Discover all 21 distinct biomes',        hint: '特別留意深海溝、沉沒星城、塩沼與緋竹林等稀有區域。', enHint: 'Don’t miss Deep Ocean, Sunken Ruins, Salt Flats, and Bamboo.',   xpReward: 80 }),

  // 4. 深海垂釣 (8) — 全新釣魚與深海生態圖鑑成就
  Object.freeze({ id: 'first_cast',       cat: 'fishing', stage: 1, icon: 'boat',   target: 1,  name: '初拋銀線',     enName: 'First Cast',         desc: '持釣竿朝水域拋出 1 次浮標',       enDesc: 'Cast a fishing bobber into fluid',       hint: '用木棍＋植物纖維合成「旅人木釣竿」，對水域按右鍵。', enHint: 'Craft a Traveler Rod (Stick + Fiber) and RMB toward water.',     xpReward: 10 }),
  Object.freeze({ id: 'first_fish',       cat: 'fishing', stage: 1, icon: 'soup',   target: 1,  name: '漁獲初成',     enName: 'First Catch',        desc: '成功釣起 1 條魚',                 enDesc: 'Successfully catch 1 fish',              hint: '咬鉤出現「!」時右鍵起竿，按住左鍵或 Space 跟隨魚兒。', enHint: 'Click RMB on "!", then hold LMB/Space to align the reel bar.',   xpReward: 16 }),
  Object.freeze({ id: 'fish_5_species',   cat: 'fishing', stage: 2, icon: 'map',    target: 5,  name: '垂釣學徒',     enName: 'Angler (5)',         desc: '在圖鑑登錄 5 種不同魚類',         enDesc: 'Log 5 distinct fish species',            hint: '前往櫻花林、雪原、沙漠綠洲與海岸可釣到不同魚種。',   enHint: 'Fish in Cherry Grove, Taiga, Desert Oasis, and Ocean bays.',     xpReward: 28 }),
  Object.freeze({ id: 'first_treasure',   cat: 'fishing', stage: 2, icon: 'gem',    target: 1,  name: '撈起沉寶',     enName: 'Sunken Loot',        desc: '於收線時順便撈起 1 份沉沒寶藏',   enDesc: 'Reel in 1 sunken treasure chest',        hint: '控制條停在金色寶箱圖示上直到進度滿格即可獲得寶藏！', enHint: 'Keep the reel bar over the golden chest icon while reeling.',    xpReward: 25 }),
  Object.freeze({ id: 'fish_10_species',  cat: 'fishing', stage: 3, icon: 'archive',target: 10, name: '生態漁師',     enName: 'Ichthyologist (10)', desc: '在圖鑑登錄 10 種不同魚類',        enDesc: 'Log 10 distinct fish species',           hint: '嘗試在夜晚海邊、深海溝或地熱溫泉池垂釣罕見魚種！',   enHint: 'Try Ocean nights, Deep Ocean trenches, and Hot Springs.',        xpReward: 48 }),
  Object.freeze({ id: 'treasure_5',       cat: 'fishing', stage: 3, icon: 'crown',  target: 5,  name: '深海尋寶王',   enName: 'Treasure Diver',     desc: '累計撈起 5 份沉沒寶藏',           enDesc: 'Fish up 5 sunken treasures',             hint: '攜帶「星螢誘餌」並換用「星輝深海釣竿」大幅提高寶箱率。', enHint: 'Use Glow Bait and a Starlight Rod to boost treasure odds.',     xpReward: 50 }),
  Object.freeze({ id: 'mythic_angler',    cat: 'fishing', stage: 4, icon: 'star',   target: 1,  name: '傳說垂釣客',   enName: 'Mythic Angler',      desc: '釣起任意 1 種神話稀有度魚種',     enDesc: 'Catch any Mythic-tier fish species',     hint: '挑戰深海「深淵皇帶魚」、熔岩「腔棘魚」或「星淵錦鯉」！', enHint: 'Hunt Abyssal Oarfish, Halo Angelfish, Magma Coelacanth, or Astral Koi.', xpReward: 70 }),
  Object.freeze({ id: 'fish_all_species', cat: 'fishing', stage: 4, icon: 'trophy', target: 16, name: '萬海生態宗師', enName: 'Grand Piscator',     desc: '收齊全部 16 種四大維度生態魚種',  enDesc: 'Catalog all 16 fish species',            hint: '主世界 12 種＋雲穹 2 種＋熾核熔岩 1 種＋星淵 1 種。',   enHint: '12 Overworld + 2 Aetheris + 1 Pyroclasm + 1 Astral Rift fish.',  xpReward: 130 }),

  // 5. 鍛造附魔 (8) — 含全部 6 項既有 ID + 2 項進階引導
  Object.freeze({ id: 'first_craft',    cat: 'craft',   stage: 1, icon: 'hammer',  target: 1,  name: '匠心初醒',     enName: 'First Craft',        desc: '透過合成格完成 1 次物品製作',     enDesc: 'Craft an item in the crafting grid',     hint: '打開背包 [E] 右側的 2×2 合成格即可製作木板與木棍。', enHint: 'Use the 2x2 grid in inventory [E] to craft planks or sticks.',  xpReward: 10 }),
  Object.freeze({ id: 'builder_50',     cat: 'craft',   stage: 1, icon: 'brick',   target: 50, name: '築夢工兵',     enName: 'Mason Builder',      desc: '累計放置 50 個建築方塊',          enDesc: 'Place 50 blocks',                        hint: '為自己蓋一間遮風擋雨的小屋並擺放工作站與儲物箱。',   enHint: 'Build a cozy shelter with benches, kilns, and storage chests.',  xpReward: 18 }),
  Object.freeze({ id: 'first_smelt',    cat: 'craft',   stage: 2, icon: 'torch',   target: 1,  name: '爐火純青',     enName: 'First Smelt',        desc: '從風箱熔煉窯取出 1 次冶煉成品',   enDesc: 'Retrieve 1 smelted item from a Kiln',    hint: '用 8 顆鵝卵石合出熔煉窯，投入鐵礦／生魚與木炭燒製。', enHint: 'Craft a Kiln from 8 Cobble; smelt ores or cook raw fish.',       xpReward: 16 }),
  Object.freeze({ id: 'first_affix',    cat: 'craft',   stage: 2, icon: 'sparkle', target: 1,  name: '共鳴刻紋',     enName: 'First Infusion',     desc: '於共鳴祭壇為裝備刻上 1 個詞條',   enDesc: 'Apply 1 affix at a Resonance Altar',     hint: '準備共鳴晶粉，對準共鳴祭壇右鍵強化工具或護甲。',     enHint: 'Gather Crystal Shards and infuse gear at a Resonance Altar.',    xpReward: 22 }),
  Object.freeze({ id: 'artisan_30',     cat: 'craft',   stage: 2, icon: 'anvil',   target: 30, name: '巧匠大師',     enName: 'Master Artisan',     desc: '累計完成 30 次物品合成',          enDesc: 'Craft 30 items',                         hint: '在配方書中可點選「全部製作」或直接查表快速合成。',   enHint: 'Use the recipe book or JEI autofill to craft gear efficiently.', xpReward: 35 }),
  Object.freeze({ id: 'first_enchant',  cat: 'craft',   stage: 3, icon: 'book',    target: 1,  name: '符文初啟',     enName: 'Arcane Initiate',    desc: '於星紋附魔台完成首次附魔',        enDesc: 'Enchant an item at an Enchanting Table', hint: '以黑曜石、鑽石與青金星晶建造附魔台並注入符文。',     enHint: 'Build an Enchanting Table with Obsidian, Diamond, and Lapis.',   xpReward: 18 }),
  Object.freeze({ id: 'enchant_master', cat: 'craft',   stage: 4, icon: 'sparkle', target: 5,  name: '附魔宗師',     enName: 'Master Enchanter',   desc: '累計完成 5 次附魔',               enDesc: 'Complete 5 enchantments',                hint: '在「極光冬至典」期間附魔等級需求還可降低 25%！',     enHint: 'Aurora Solstice lowers enchanting level requirements by 25%.',   xpReward: 35 }),
  Object.freeze({ id: 'relic_awakened', cat: 'craft',   stage: 4, icon: 'relic',   target: 1,  name: '遺物覺醒',     enName: 'Relic Awakened',     desc: '施放一次 Boss 遺物主動技',        enDesc: 'Trigger a Boss Relic active skill',      hint: '擊敗首領獲得遺物後，將遺物放入快捷欄並按 [X] 施放！', enHint: 'Hold a Boss Relic in your hotbar and press [X] to cast.',        xpReward: 20 }),

  // 6. 農耕料理 (8) — 含全部 6 項既有 ID + 2 項農牧指引
  Object.freeze({ id: 'first_plant',    cat: 'farming', stage: 1, icon: 'sprout',  target: 1,  name: '播下希望',     enName: 'First Sowing',       desc: '在耕地上播種 1 株季節作物',       enDesc: 'Plant 1 crop seed on Farmland',          hint: '先用木鋤右鍵翻土，再手持麥種／星果種右鍵播種。',     enHint: 'Till grass/dirt with a Hoe (RMB), then plant seeds on it.',      xpReward: 10 }),
  Object.freeze({ id: 'first_harvest',  cat: 'farming', stage: 1, icon: 'sprout',  target: 1,  name: '初嘗豐收',     enName: 'First Harvest',      desc: '收穫第一株成熟農作物',            enDesc: 'Harvest your first mature crop',         hint: '使用灌溉水壺加速生長，作物成熟後採收即可獲得果實！', enHint: 'Use a Watering Can to hydrate crops and speed up growth.',       xpReward: 10 }),
  Object.freeze({ id: 'first_cook',     cat: 'farming', stage: 1, icon: 'soup',    target: 1,  name: '星夜主廚',     enName: 'Campfire Chef',      desc: '烹調或釀造 1 道進階料理',         enDesc: 'Cook or brew an advanced dish/elixir',   hint: '在煉金鍋中煮湯、泡茶，或製作「星海豪華海鮮盤」！',     enHint: 'Brew elixirs, teas, or a Grand Seafood Platter at a Cauldron.',  xpReward: 12 }),
  Object.freeze({ id: 'tamer_1',        cat: 'farming', stage: 2, icon: 'heart',   target: 1,  name: '牧野知音',     enName: 'Beast Friend',       desc: '成功馴服 1 隻動物夥伴',           enDesc: 'Tame a wild animal companion',           hint: '依物種右鍵餵食仙人掌/纖維（駱駝）、雲穹星花/晶石（天羽/雲鹿）或煤炭/晶石（熔岩步者）即可馴服。', enHint: 'Feed Cactus/Fiber (Camel), Sky Blossom/Crystal (Skywing/Cloud Deer), or Coal/Crystal (Strider) to tame.', xpReward: 22 }),
  Object.freeze({ id: 'farm_master',    cat: 'farming', stage: 2, icon: 'wheat',   target: 12, name: '四季農師',     enName: 'Seasonal Farmer',    desc: '累計收穫 12 株成熟作物',          enDesc: 'Harvest 12 mature crops',                hint: '在「金穗豐收祭」當日採收還可享有雙倍作物產量！',     enHint: 'Harvest during Golden Harvest Fest for double crop yields!',     xpReward: 25 }),
  Object.freeze({ id: 'tamer_3',        cat: 'farming', stage: 3, icon: 'paw',     target: 3,  name: '牧場總管',     enName: 'Ranch Keeper',       desc: '累計馴服 3 隻動物夥伴',           enDesc: 'Tame 3 wild animal companions',          hint: '用「馴獸哨笛」隨時把所有馴服夥伴召回營地身邊！',     enHint: 'Use the Beast Whistle (RMB) to summon tamed companions.',        xpReward: 34 }),
  Object.freeze({ id: 'crop_all',       cat: 'farming', stage: 3, icon: 'lotus',   target: 4,  name: '四時佳禾',     enName: 'Four-Season Crops',  desc: '收穫全部 4 種季節農作物',         enDesc: 'Harvest all 4 seasonal crop types',      hint: '分別栽培金穗小麥、星光果、螢光茶與寒霜雪蓮。',       enHint: 'Grow Golden Wheat, Starfruit, Glow Tea, and Snow Lotus.',        xpReward: 40 }),
  Object.freeze({ id: 'chef_10',        cat: 'farming', stage: 4, icon: 'cake',    target: 10, name: '宮廷御廚',     enName: 'Royal Chef',         desc: '累計烹調／釀造 10 道料理藥劑',    enDesc: 'Cook or brew 10 dishes or elixirs',      hint: '把釣到的稀有魚種、鮮乳與季節作物做成強力料理！',     enHint: 'Combine rare fish, milk, and seasonal crops in a Cauldron.',     xpReward: 38 }),

  // 7. 戰鬥討伐 (8) — 含全部 6 項既有 ID + 2 項進階獵殺
  Object.freeze({ id: 'first_kill',     cat: 'combat',  stage: 1, icon: 'sword',   target: 1,  name: '自衛初勝',     enName: 'First Victory',      desc: '擊敗任意 1 隻生物',               enDesc: 'Defeat 1 creature',                      hint: '打造木劍或石矛並適時右鍵持盾格擋反擊！',             enHint: 'Craft a sword or spear and hold RMB with a Shield to block.',    xpReward: 12 }),
  Object.freeze({ id: 'mob_5',          cat: 'combat',  stage: 2, icon: 'paw',     target: 5,  name: '生態學者',     enName: 'Naturalist',         desc: '記錄 5 種以上生物',               enDesc: 'Encounter 5 distinct creatures',         hint: '晝夜交替與不同生態系會出現各種獨特的野生生物。',     enHint: 'Explore different biomes at day and night to spot fauna.',       xpReward: 18 }),
  Object.freeze({ id: 'hunter_10',      cat: 'combat',  stage: 2, icon: 'sword',   target: 10, name: '荒野獵手',     enName: 'Wilds Hunter',       desc: '累計擊敗 10 隻生物',              enDesc: 'Defeat 10 creatures',                    hint: '搭配反曲弓與羽箭進行遠距風箏，有效降低受傷。',       enHint: 'Use a Recurve Bow with Feathered Arrows for safe ranged kills.', xpReward: 22 }),
  Object.freeze({ id: 'hunter_25',      cat: 'combat',  stage: 3, icon: 'shield',  target: 25, name: '巡林衛士',     enName: 'Warden Hunter',      desc: '累計擊敗 25 隻生物',              enDesc: 'Defeat 25 creatures',                    hint: '挑戰首領前先備妥星鑽套裝與瞬補精華藥水。',           enHint: 'Gear up with Diamond Armor and Vitality Elixirs first.',         xpReward: 38 }),
  Object.freeze({ id: 'slayer_50',      cat: 'combat',  stage: 3, icon: 'shield',  target: 50, name: '破影戰士',     enName: 'Shadow Slayer',      desc: '累計擊敗 50 隻生物',              enDesc: 'Defeat 50 creatures',                    hint: '使用「星鋼長劍」與力量釀迅速清場夜間襲擊。',         enHint: 'Pair a Star-Steel Sword with Strength Brew for night waves.',    xpReward: 55 }),
  Object.freeze({ id: 'first_boss',     cat: 'combat',  stage: 3, icon: 'skull',   target: 1,  name: '首領討伐者',   enName: 'Boss Slayer',        desc: '擊敗任意 1 位世界首領',           enDesc: 'Defeat any World Boss',                  hint: '用星象儀桌定位鄰近遺跡，或深入林地與海淵尋找首領。',   enHint: 'Locate ruins with an Astrolabe Table to challenge a Boss.',      xpReward: 40 }),
  Object.freeze({ id: 'boss_3',         cat: 'combat',  stage: 4, icon: 'crown',   target: 3,  name: '傳奇獵手',     enName: 'Mythic Hunter',      desc: '累計擊敗 3 位不同首領',           enDesc: 'Defeat 3 distinct World Bosses',         hint: '留意首領預警音效並以翻滾閃避（R）躲開致命招式！', enHint: 'Watch telegraphs and dodge roll (R) carefully against Boss skills.', xpReward: 65 }),
  Object.freeze({ id: 'boss_all',       cat: 'combat',  stage: 4, icon: 'trophy',  target: 7,  name: '七王終結者',   enName: 'Pantheon Vanquisher',desc: '擊敗全部 7 位世界首領',           enDesc: 'Defeat all 7 World Bosses',              hint: '跨足四大維度與試煉地城，收集七大傳奇首領遺物！',       enHint: 'Conquer all 4 dimensions and Trial Dungeons for 7 relics.',      xpReward: 120 }),

  // 8. 科技聚落 (8) — 含全部 6 項既有 ID + 2 項聚落鐵道進階
  Object.freeze({ id: 'event_witness',  cat: 'tech',    stage: 1, icon: 'meteor',  target: 1,  name: '天象見證者',   enName: 'Event Witness',      desc: '親歷 1 次世界奇遇或天象事件',     enDesc: 'Witness a dynamic world event',          hint: '留意畫面頂部提示，跟隨流星雨、商隊或極光潮事件！',     enHint: 'Watch HUD alerts for meteor showers, caravans, or auroras.',     xpReward: 20 }),
  Object.freeze({ id: 'set_sail',       cat: 'tech',    stage: 2, icon: 'boat',    target: 1,  name: '乘風破浪',     enName: 'Maiden Voyage',      desc: '建造並部署一艘載具',              enDesc: 'Craft and deploy a Sailboat or Skyship', hint: '以植物纖維與木板合成「木質遠航帆船」並放置於水面。',   enHint: 'Craft a Wooden Sailboat (Fiber + Planks) and place on water.',   xpReward: 20 }),
  Object.freeze({ id: 'rail_pioneer',   cat: 'tech',    stage: 2, icon: 'rail',    target: 1,  name: '軌道先驅',     enName: 'Rail Pioneer',       desc: '部署 1 輛鐵軌礦車或貨運礦車',     enDesc: 'Deploy a Minecart on rails',             hint: '鋪設鐵軌與共鳴動力軌，右鍵放上礦車按 [F] 搭乘。',     enHint: 'Lay rails, place a Minecart (RMB), and press [F] to ride.',      xpReward: 20 }),
  Object.freeze({ id: 'merchant_friend',cat: 'tech',    stage: 2, icon: 'coin',    target: 3,  name: '商隊貴賓',     enName: 'Caravan Patron',     desc: '與聚落 NPC 完成 3 次交易',        enDesc: 'Complete 3 trades with settlement NPCs', hint: '把多餘的礦石、古星殘片或漁獲帶到聚落兌換星晶幣！',     enHint: 'Trade ores, relic shards, or treasures for Star Coins.',         xpReward: 28 }),
  Object.freeze({ id: 'companion_hire', cat: 'tech',    stage: 3, icon: 'scroll',  target: 1,  name: '同行誓約',     enName: 'Trusted Companion',  desc: '招募 1 位冒險同伴同行',           enDesc: 'Recruit 1 adventure companion',          hint: '持「同行契約印」或星晶幣向聚落 NPC 締結同行契約。',   enHint: 'Use a Contract Seal or Star Coins at an NPC to hire an ally.',   xpReward: 34 }),
  Object.freeze({ id: 'quest_hero',     cat: 'tech',    stage: 3, icon: 'scroll',  target: 2,  name: '聚落英雄',     enName: 'Settlement Hero',    desc: '完成並交付 2 項聚落委託',         enDesc: 'Complete 2 settlement quests',           hint: '與村莊 NPC 對話接取委託任務，完成後可大幅提升聲望。',   enHint: 'Talk to settlement NPCs to accept and turn in quests.',          xpReward: 38 }),
  Object.freeze({ id: 'rail_network',   cat: 'tech',    stage: 3, icon: 'rail',    target: 3,  name: '鐵路總工程師', enName: 'Rail Engineer',      desc: '累計部署 3 輛鐵軌礦車或貨運車',   enDesc: 'Deploy 3 Minecarts or Cargo Carts',      hint: '搭配漏斗搬運槽與貨運礦車打造全自動礦坑運輸網！',       enHint: 'Pair Cargo Minecarts with Hopper Chutes to automate hauling.',   xpReward: 42 }),
  Object.freeze({ id: 'sky_captain',    cat: 'tech',    stage: 4, icon: 'ship',    target: 3,  name: '蒼穹艦長',     enName: 'Sky Captain',        desc: '累計部署 3 艘帆船或飛艇',         enDesc: 'Deploy 3 Sailboats or Skyships',         hint: '星鋼錠加上晶能即可建造可自由飛行的「共鳴浮空飛艇」。', enHint: 'Craft a Resonance Skyship with Star-Steel for free 3D flight.',  xpReward: 45 }),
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
  fishSpecies = new Set();
  fishBestCm = {};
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
    // v3.5.0 新增引導與釣魚計數器
    logsChopped: 0,
    oresMined: 0,
    benchesPlaced: 0,
    smeltsDone: 0,
    bedsUsed: 0,
    waypointsAdded: 0,
    jeiOpened: 0,
    glidesDone: 0,
    fishCasts: 0,
    fishCaught: 0,
    treasuresFished: 0,
    mythicFishCaught: 0,
    affixesApplied: 0,
    cropsPlanted: 0,
    companionsRecruited: 0,
  };

  _rawProgress(id) {
    const c = this.counters;
    switch (id) {
      case 'first_log':        return c.logsChopped;
      case 'bench_placed':     return c.benchesPlaced;
      case 'first_torch':
      case 'torch_bearer':     return c.torchesPlaced;
      case 'first_bed':        return c.bedsUsed;
      case 'jei_scholar':      return c.jeiOpened;
      case 'biome_2':
      case 'biome_5':
      case 'biome_12':
      case 'biome_all':        return this.biomes.size;
      case 'miner_20':
      case 'miner_100':
      case 'miner_500':
      case 'miner_1000':       return c.blocksBroken;
      case 'first_ore':        return c.oresMined;
      case 'block_20':
      case 'block_50':         return this.blocks.size;
      case 'builder_50':
      case 'architect_300':    return c.blocksPlaced;
      case 'waypoint_first':   return c.waypointsAdded;
      case 'glider_flight':    return c.glidesDone;
      case 'dim_traveler':
      case 'dim_master':       return this.dimensions.size;
      case 'festival_guest':   return c.festivalsJoined;
      case 'first_cast':       return c.fishCasts;
      case 'first_fish':       return c.fishCaught;
      case 'fish_5_species':
      case 'fish_10_species':
      case 'fish_all_species': return this.fishSpecies.size;
      case 'first_treasure':
      case 'treasure_5':       return c.treasuresFished;
      case 'mythic_angler':    return c.mythicFishCaught;
      case 'first_kill':
      case 'hunter_10':
      case 'hunter_25':
      case 'slayer_50':        return c.mobsDefeated;
      case 'mob_5':            return this.mobs.size;
      case 'first_boss':
      case 'boss_3':
      case 'boss_all':         return this.bosses.size;
      case 'first_craft':
      case 'craft_5':
      case 'artisan_30':       return c.itemsCrafted;
      case 'first_smelt':      return c.smeltsDone;
      case 'first_affix':      return c.affixesApplied;
      case 'first_enchant':
      case 'enchant_master':   return c.enchantsDone;
      case 'relic_awakened':   return c.relicUses;
      case 'first_plant':      return c.cropsPlanted;
      case 'first_harvest':
      case 'farm_master':      return c.cropsHarvested;
      case 'crop_all':         return this.crops.size;
      case 'first_cook':
      case 'chef_10':          return c.dishesCooked;
      case 'tamer_1':
      case 'tamer_3':          return c.tamedCount;
      case 'set_sail':
      case 'sky_captain':      return c.vehiclesBuilt;
      case 'rail_pioneer':
      case 'rail_network':     return c.cartsPlaced;
      case 'merchant_friend':  return c.tradesDone;
      case 'companion_hire':   return c.companionsRecruited;
      case 'quest_hero':       return c.questsCompleted;
      case 'event_witness':    return c.eventsJoined;
      default:                 return 0;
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

  getNextRecommended(limit = 3) {
    const pending = [];
    for (const def of ACHIEVEMENT_DEFS) {
      if (this.unlocked.has(def.id)) continue;
      const prog = this.getAchievementProgress(def);
      pending.push({ def, prog, rem: prog.max - prog.cur });
    }
    pending.sort((a, b) => {
      const sa = a.def.stage || 1, sb = b.def.stage || 1;
      if (sa !== sb) return sa - sb;
      if (a.prog.pct !== b.prog.pct) return b.prog.pct - a.prog.pct;
      return a.rem - b.rem;
    });
    return pending.slice(0, Math.max(1, limit));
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
    const id = String(biomeId);
    const overworldBiomes = [
      'deep_ocean', 'ocean', 'beach', 'swamp', 'taiga', 'mountain', 'badlands',
      'desert', 'savanna', 'jungle', 'cherry_grove', 'birch_forest', 'forest',
      'plains', 'luminescent_mycelia', 'basalt_prism_coast', 'wind_spires',
      'glass_salt_flats', 'sunken_ruins', 'crimson_bamboo', 'amber_canopy',
    ];
    if (!overworldBiomes.includes(id)) return [];
    this.biomes.add(id);
    return this._checkAll();
  }

  recordDimension(dimId) {
    if (!dimId) return [];
    this.dimensions.add(String(dimId));
    return this._checkAll();
  }

  recordBlock(blockId, broken = false) {
    if (Number.isInteger(blockId) && blockId > 0) this.blocks.add(blockId);
    if (broken) {
      this.counters.blocksBroken += 1;
      if (LOG_IDS.has(blockId)) this.counters.logsChopped += 1;
      if (ORE_IDS.has(blockId)) this.counters.oresMined += 1;
    }
    return this._checkAll();
  }

  recordPlace(blockId) {
    if (Number.isInteger(blockId) && blockId > 0) this.blocks.add(blockId);
    this.counters.blocksPlaced += 1;
    if (blockId === B.Torch) this.counters.torchesPlaced += 1;
    if (blockId === B.ArtisanBench) this.counters.benchesPlaced += 1;
    return this._checkAll();
  }

  recordCraft(qty = 1) {
    this.counters.itemsCrafted += Math.max(1, Math.floor(Number(qty) || 1));
    return this._checkAll();
  }

  recordSmelt(qty = 1) {
    this.counters.smeltsDone += Math.max(1, Math.floor(Number(qty) || 1));
    return this._checkAll();
  }

  recordBedUse() {
    this.counters.bedsUsed += 1;
    return this._checkAll();
  }

  recordWaypoint() {
    this.counters.waypointsAdded += 1;
    return this._checkAll();
  }

  recordJeiOpen() {
    this.counters.jeiOpened += 1;
    return this._checkAll();
  }

  recordGlide() {
    this.counters.glidesDone += 1;
    return this._checkAll();
  }

  recordFishCast() {
    this.counters.fishCasts += 1;
    return this._checkAll();
  }

  recordFishCatch(speciesId, sizeCm = 0, rarity = 'common', gotTreasure = false) {
    if (speciesId) {
      this.fishSpecies.add(String(speciesId));
      const cm = Number(sizeCm) || 0;
      if (cm > (this.fishBestCm[speciesId] || 0)) {
        this.fishBestCm[speciesId] = Math.round(cm * 10) / 10;
      }
    }
    this.counters.fishCaught += 1;
    if (rarity === 'mythic') this.counters.mythicFishCaught += 1;
    if (gotTreasure) this.counters.treasuresFished += 1;
    return this._checkAll();
  }

  recordAffix() {
    this.counters.affixesApplied += 1;
    return this._checkAll();
  }

  recordPlant() {
    this.counters.cropsPlanted += 1;
    return this._checkAll();
  }

  recordCompanion() {
    this.counters.companionsRecruited += 1;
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
      mobsTotal: 29,
      bosses: this.bosses.size,
      bossesTotal: Object.keys(BOSS_DEFS).length,
      dimensions: this.dimensions.size,
      dimensionsTotal: 4,
      fish: this.fishSpecies.size,
      fishTotal: FISH_SPECIES.length,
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
      fishSpecies: [...this.fishSpecies],
      fishBestCm: { ...this.fishBestCm },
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
    this.fishSpecies.clear();
    this.fishBestCm = {};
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
    this.fishSpecies = new Set(Array.isArray(raw.fishSpecies) ? raw.fishSpecies : []);
    this.fishBestCm = {};
    if (raw.fishBestCm && typeof raw.fishBestCm === 'object') {
      for (const [k, v] of Object.entries(raw.fishBestCm)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) this.fishBestCm[k] = n;
      }
    }
    this.unlocked = new Set(Array.isArray(raw.unlocked) ? raw.unlocked : []);
    if (raw.counters && typeof raw.counters === 'object') {
      for (const k of Object.keys(this.counters)) {
        const v = Number(raw.counters[k]);
        if (Number.isFinite(v) && v >= 0) this.counters[k] = Math.floor(v);
      }
    }
  }
}
