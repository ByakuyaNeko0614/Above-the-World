// 遊戲內 JEI 配方／用途查詢引擎與 Wiki 共用圖鑑資料（純邏輯、不碰 DOM，遵守 PLAN.md §3.1）。
import { B } from './constants.js';
import { BLOCKS, blockOf } from './blocks.js';
import { ITEMS, ITEM_LIST, AFFIXES, itemOf } from './items.js';
import { CRAFTING_RECIPES, LOG_GROUP, LEAF_GROUP } from './crafting.js';
import { SMELT_MAP, FUEL_BURN } from './stations.js';
import { MOB_DEFS } from './entities.js';
import { BOSS_DEFS } from './bosses.js';
import { NPC_ROLES, TRADES_BY_ROLE } from './npc.js';
import { CROP_DEFS } from './farming.js';
import { RELIC_SKILLS } from './relics.js';
import { FISH_SPECIES, SUNKEN_TREASURES } from './fishing.js';
import { CUSTOM_BLOCK_DOCS, CUSTOM_SYNERGIES } from './customBlockDefs.js';
import { localizedBlockName } from './i18n.js';

export const JEI_CATEGORIES = Object.freeze(['all', 'blocks', 'materials', 'tools', 'combat', 'farming', 'tech']);

export const MOB_NAMES = {
  stag: ['荒原鹿', 'Wild Stag'],
  fox: ['雪地赤狐', 'Snow Fox'],
  frog: ['螢光樹蛙', 'Glow Frog'],
  capybara: ['溫泉水豚', 'Hot Spring Capybara'],
  camel: ['沙漠甲殼駝', 'Carapace Camel'],
  jellyfish: ['幽海發光水母', 'Abyssal Jellyfish'],
  whale: ['深海星鯨', 'Star Whale'],
  skywing: ['雲穹天馬', 'Aether Skywing'],
  amber_beetle: ['琥珀甲蟲', 'Amber Beetle'],
  cloud_manta: ['雲海蝠鱝', 'Cloud Manta'],
  magma_strider: ['熔岩行者', 'Magma Strider'],
  star_moth: ['星淵光蛾', 'Star Moth'],
  crystal_golem: ['晶石魔像', 'Crystal Golem'],
  umbra_stalker: ['暗影潛行者', 'Umbra Stalker'],
  dune_scarab: ['沙丘聖甲蟲', 'Dune Scarab'],
  abyssal_wisp: ['深海幽靈', 'Abyssal Wisp'],
  spore_stalker: ['菌絲潛行者', 'Spore Stalker'],
  gale_elemental: ['疾風元素', 'Gale Elemental'],
  aether_seraph: ['雲穹星使', 'Aether Seraph'],
  pyrite_sentinel: ['熾核炎衛', 'Pyrite Sentinel'],
  magma_hound: ['熔岩獵犬', 'Magma Hound'],
  astral_shade: ['星淵暗影', 'Astral Shade'],
  void_leech: ['虛空水蛭', 'Void Leech'],
  cloud_deer: ['雲鹿', 'Cloud Deer'],
  zephyr_sprite: ['微風精靈', 'Zephyr Sprite'],
  ember_salamander: ['餘燼蠑螈', 'Ember Salamander'],
  cinder_wraith: ['灰燼怨靈', 'Cinder Wraith'],
  nebula_jelly: ['星雲水母', 'Nebula Jelly'],
  prism_stalker: ['稜鏡潛行者', 'Prism Stalker'],
};

export const BLOCK_DOCS = {
  1: ['主世界平原與森林的表層土壤；開採後會轉為泥土掉落。使用鋤頭右鍵可開墾為耕地以種植四季作物。', 'Surface soil of plains and forests; drops Dirt when broken. Right-click with a Hoe to till into Farmland.'],
  2: ['基礎地形泥土方塊，常用於整地、填平地形或作為農田基底；使用鋤頭右鍵可開墾成耕地。', 'Core earth block for terraforming and farms; right-click with a Hoe to till into Farmland.'],
  3: ['地底最常見的堅硬岩層；開採後掉落鵝卵石。可在風箱熔煉窯中將鵝卵石燒回平滑石頭用於建築與石質半磚。', 'Common underground rock; drops Cobblestone when mined. Smelt Cobblestone back into smooth Stone in a Blast Kiln.'],
  4: ['常見於海灘與沙漠的重力方塊（下方懸空會下落）；放進風箱熔煉窯可燒製成透明玻璃。', 'Gravity-affected sand found on beaches and deserts; smelt in a Blast Kiln to craft Glass.'],
  5: ['橡木樹幹原木，可作為所有木材配方的通用原木（分解為木板），也可投入熔煉窯當燃料或窯燒成木炭。', 'Oak trunk usable in any log recipe to craft Planks; also burns as kiln fuel or smelts into Charcoal.'],
  6: ['橡木樹冠葉片，使用工藝修枝剪可完整剪下裝飾；普通破壞時有機率額外掉落螢光茶種。', 'Oak canopy leaves; shear cleanly for decoration, or break for a chance to drop Glow Tea Seeds.'],
  7: ['可流動與游泳的水體，能濕潤周圍 4 格內的耕地加速作物生長；在熾核地淵會直接蒸發。', 'Flowing liquid for swimming and hydrating nearby Farmland (within 4 blocks); vaporizes in Pyroclasm.'],
  8: ['世界最底層不可破壞的基石，防止玩家掉出地圖邊界，亦無法在生存或連線客端被覆蓋或敲除。', 'Indestructible bottom boundary of the world; cannot be mined or overwritten by visitors.'],
  9: ['開採石頭所得的基礎建材；用來合成青石工具、風箱熔煉窯與石質階梯，也能燒回平滑石頭。', 'Mined from Stone; essential for Stone tools, Blast Kilns, Stone Stairs, or smelting back into Stone.'],
  10: ['由任意原木合成的基礎木建材，是手藝台、木棒、木門、儲物箱、行軍床與帆船等配方的核心材料。', 'Versatile timber crafted from any Log; core ingredient for benches, Sticks, doors, Chests, Beds, and Sailboats.'],
  11: ['由沙子在熔煉窯燒製的透明採光方塊，可用於建築窗戶、玻璃瓶與星光信標柱；普通敲碎不掉落本體。', 'Transparent block smelted from Sand; used for windows, Glass Phials, and Waypoint Beacons. Breaks without dropping.'],
  12: ['雪原與高山峰頂的潔白積雪方塊，可作建築裝飾或與金穗麥種合成寒霜雪蓮種。', 'Frosty surface block from snowy peaks; use for decor or combine with Wheat Seeds to craft Snow Lotus Seeds.'],
  13: ['受重力影響的松散礫石，常見於河床、海床與洞穴；適合快速鏟除或作為道路材質。', 'Gravity-affected loose gravel along rivers and caves; quick to excavate with a Shovel.'],
  14: ['地下常見燃料礦脈，開採直接掉落精選煤炭（可燒 24 秒），用於熔煉窯燃料、火把與合成青金星晶。', 'Common underground fuel ore dropping Refined Coal for Blast Kilns, Torches, and Lapis Star Gems.'],
  15: ['一階重要金屬礦脈，需用青石十字鎬以上開採；放入熔煉窯燒成精鐵錠後可鍛造二階工具、護甲、鐵軌與礦車。', 'Vital Tier 1 metal ore (Stone Pickaxe+); smelt into Iron Ingots for Tier 2 gear, rails, and Minecarts.'],
  16: ['生長於沙漠的刺狀植物，可作為建築點綴或用來馴服與餵食沙漠甲殼駝。', 'Spiny desert flora used for decor and for feeding or taming Carapace Camels.'],
  17: ['沙漠地層下方的堅固砂岩，適合建造神殿、沙漠堡壘與黃色系建築牆體。', 'Sturdy sedimentary rock beneath deserts; ideal for desert temples and warm-toned builds.'],
  18: ['由精燒陶磚拼砌的高耐火建築方塊，適合用於工坊、壁爐與紅瓦屋頂裝飾。', 'Fired red masonry block assembled from Kiln Bricks; great for workshops and hearth walls.'],
  19: ['寒冷生態域水面凍結而成的半透明滑面方塊，可作為冰上高速滑道或冬季裝飾；破壞不掉落。', 'Translucent frozen water block in cold biomes; great for ice bridges and winter builds. Drops nothing when broken.'],
  20: ['針葉雪原常見的深色雲杉樹幹，與所有原木通用，可分解為木板、當燃料或燒成木炭。', 'Dark conifer log from snowy taiga; works in all universal log recipes, kiln fuel, and Charcoal smelting.'],
  21: ['雲杉針葉方塊，適合搭配雪塊建造冬季林屋；使用修枝剪可完整採集。', 'Taiga spruce foliage; harvest intact with Artisan Shears for winter cabins and hedges.'],
  22: ['深層洞窟堅固岩層（需精鐵十字鎬以上開採），用於合成晶石共鳴台與聲波感測晶體等深層裝置。', 'Dense deep-cave rock (Iron Pickaxe+); used for Resonance Altars, Sound Sensors, and dark stone builds.'],
  23: ['稀有貴金屬礦脈（需精鐵十字鎬以上），熔煉成黃金錠後用於動力軌、計時延遲中繼器與共鳴裝置。', 'Precious ore (Iron Pickaxe+); smelt into Gold Ingots for Powered Rails, Timer Relays, and resonance tech.'],
  24: ['深層極硬寶石礦脈（需精鐵十字鎬以上），開採直接掉落星淵鑽石，是三階星鑽裝備與星紋附魔台的關鍵來源。', 'Rare deep gem ore (Iron Pickaxe+) dropping Horizon Diamonds for Tier 3 gear and Enchanting Tables.'],
  25: ['荒地與紅沙地帶的暖橘色陶土岩石，適合建造峽谷城市與異國風情牆面。', 'Warm terracotta rock from badlands; prized for canyon architecture and vibrant builds.'],
  26: ['惡地與荒漠表面的紅橘色細沙，與一般沙子同樣會受重力下落並可作為特色地面。', 'Reddish-orange gravity sand found in badlands and red deserts; adds bold contrast to builds.'],
  27: ['熱帶叢林的巨大樹幹，適用於所有通用原木合成配方、窯爐燃料與木炭燒製。', 'Tall jungle tree trunk compatible with all universal log recipes, fuel, and Charcoal smelting.'],
  28: ['茂密的熱帶叢林樹葉，可搭出樹屋或遮蔽林冠，使用工藝修枝剪可完整剪下。', 'Lush jungle canopy leaves; shear cleanly with Artisan Shears for treehouses and gardens.'],
  29: ['白樺林的銀白樹皮原木，適用於所有通用原木合成配方、木板分解與木炭燒製。', 'Pale-barked birch trunk usable in all universal log recipes, Plank crafting, and Charcoal smelting.'],
  30: ['清翠明亮的白樺葉片，適合搭配白樺木打造庭園造景，用修枝剪可完整採收。', 'Bright birch foliage ideal for gardens; harvest intact with Artisan Shears.'],
  31: ['櫻花谷的深色花樹原木，適用於所有通用原木合成配方、窯爐燃料與木炭燒製。', 'Dark cherry-grove trunk usable in all universal log recipes, kiln fuel, and Charcoal smelting.'],
  32: ['粉嫩的櫻花花瓣樹葉，可用修枝剪採集裝飾；普通破壞時有機率額外掉落螢光茶種。', 'Blossom pink canopy leaves; shear for decor, or break for a chance to drop Glow Tea Seeds.'],
  33: ['河岸與淺水底的濕潤黏土方塊，放進風箱熔煉窯可燒出 2 塊精燒陶磚用於製作紅磚。', 'Soft clay found along riverbanks and shallows; smelts into 2 Kiln Bricks for red Brick masonry.'],
  34: ['熱帶莽原的暖黃色表層草地，開採後掉落泥土，非常適合搭配紅木與陶瓦建造莽原聚落。', 'Dry golden-green savanna turf; drops Dirt when broken and fits rustic savanna builds.'],
  35: ['洞穴與地底常見的自發光晶石，可照亮環境，亦是合成共鳴晶粉、晶石燈籠、聲波感測與星光信標柱的重要素材。', 'Luminous cave crystal emitting bright aqua light; crafts Crystal Shards, Lanterns, Sound Sensors, and Beacons.'],
  36: ['最核心的工作站！右鍵開啟 3×3 完整合成格與配方書，可製作高階工具、護甲、家具與共鳴機械。', 'Essential workstation! Right-click to open the 3×3 crafting grid and recipe book for advanced gear and tech.'],
  37: ['右鍵放入礦石／沙子／黏土／生肉與燃料即可自動熔煉與烹煮；搭配上方或側面漏斗搬運槽還可全自動進卸料。', 'Right-click to smelt ores, sand, clay, and cook meat with fuel; pairs with Hopper Chutes for full automation.'],
  38: ['進階強化工作站！右鍵消耗共鳴晶粉與材料，為工具或武器刻上礦脈連鎖、磁吸、迅捷、鋒銳等 7 種強力詞條。', 'Infusion station! Right-click to imbue tools and weapons with any of the 7 Resonance Affixes using Crystal Shards.'],
  39: ['右鍵打開煉金釀造介面，能用季節作物、牧場鮮乳與玻璃瓶調配蛋糕、急掘茶、恆溫靈露與各式強化藥水。', 'Brewing station! Right-click to cook Starfruit Cake and brew Haste, Swift, Strength, Regen, and Lotus elixirs.'],
  40: ['右鍵可推算最近星象遺跡方位，或搭配異界星門鑰匙開啟雲穹浮界、熾核地淵與星淵裂境的跨維度通道。', 'Right-click to locate Astrolabe ruins or travel across dimensions alongside Dimension Gate Keys.'],
  41: ['擁有 27 格容量的個人／據點收納箱，右鍵開啟整理；可配合漏斗搬運槽自動收取礦車卸載或熔煉完成的物資。', '27-slot storage container; right-click to organize items, or attach Hopper Chutes for automated intake/output.'],
  42: ['右鍵可編輯多行文字留言，用於標記倉庫分類、礦坑路線、地下鐵站名與基地提示。', 'Right-click to write custom multi-line labels for storage chests, tunnels, rail stations, and landmarks.'],
  43: ['溫暖的雙層柴火照明方塊，同時可產生上升熱氣流，裝備地平線滑翔翼掠過上方時會被托舉抬升！', 'Warm outdoor light source that creates thermal updrafts to lift players flying with a Horizon Glider!'],
  44: ['右鍵即可就寢跳過黑夜、恢復生命並清除周圍敵怪，同時將個人重生點綁定在此床鋪位置。', 'Right-click to sleep through the night, heal HP, clear nearby monsters, and set your personal respawn point.'],
  45: ['柔和溫暖的精緻吊燈照明方塊，亮度達 14，適合作為室內、玄關與村落街道的高雅光源。', 'Decorative warm lantern casting level-14 light; perfect for interiors, porches, and settlement paths.'],
  46: ['高度為半格的木質建築板，支援上下半格放置，適合製作屋簷、階梯過渡與細緻木造內裝。', 'Half-height timber slab supporting lower or upper placement for roofs, landings, and interiors.'],
  47: ['高度為半格的石質建築板，適合打造石橋邊緣、堡壘平台與簡潔現代感地面。', 'Half-height stone slab for bridges, parapet walkways, and sleek flooring.'],
  48: ['隨面向自動轉向的木質階梯方塊，可順暢上下樓層不必跳躍，亦能作為斜屋頂瓦片使用。', 'Directional wooden stairs for smooth climbing without jumping and sloped roof styling.'],
  49: ['堅固的石質階梯方塊，適合用於城堡長階、地下礦道入口與神殿廣場台階。', 'Sturdy stone stairs ideal for castle staircases, mine entrances, and temple plazas.'],
  50: ['細長直立的深灰玄武岩圓柱，具備古典神殿輪廓，適合支撐廊道、大廳與紀念建築。', 'Slender fluted basalt pillar crafted for temple colonnades, halls, and monuments.'],
  51: ['自動與相鄰方塊連接的木質圍欄，高度可阻擋生物與玩家翻越，非常適合圍建牧場與庭院。', 'Auto-connecting wooden fence tall enough to keep mobs and livestock inside ranches and courtyards.'],
  52: ['可開關的木質大門，右鍵切換開啟／關閉（亦會被聚落 NPC 進出屋舍時自動開關）。', 'Interactive hinged door (RMB to toggle open/close); settlement NPCs also open and close it automatically.'],
  53: ['水平掀開式的活板門，右鍵可開關，適合作為地下密道蓋板、百葉窗與建築裝飾格柵。', 'Horizontal hinged hatch (RMB to toggle) for cellar entrances, shutters, and decorative grilles.'],
  54: ['點綴草原的微光野花，破壞時有 45% 機率額外掉落金穗麥種，也可用來餵食馴服荒原鹿、螢光樹蛙與水豚！', 'Meadow blossom with a 45% bonus chance to drop Wheat Seeds; also tames Stags, Frogs, and Capybaras!'],
  55: ['最強基礎照明工具（亮度 15）！支援地面直立或對實心牆面右鍵 22° 斜插，不可懸空放置，敲掉支撐方塊會自動掉落。', 'Essential light source (level 15)! Stands on floors or mounts diagonally at 22° onto solid walls; pops off if unsupported.'],
  56: ['地下深層與熾核地淵的致命流動岩漿，會造成高溫灼傷與掉落傷害；接觸水流時可冷卻凝固為黑曜石。', 'Dangerous molten liquid causing burn damage in deep caves and Pyroclasm; cools into Obsidian near water.'],
  57: ['散發溫熱療癒蒸氣的天然泉水，浸泡可維持體溫並舒緩傷害；掠過上方也能為滑翔翼提供上升熱氣流。', 'Healing geothermal water that warms players and creates rising thermal drafts for Horizon Gliders.'],
  58: ['極為堅硬的深紫黑火山岩（需三階星鑽十字鎬以上開採），是打造星紋附魔台與黑曜磚的必備基礎材料。', 'Ultra-hard volcanic rock (Diamond Pickaxe+); required to craft Enchanting Tables and Obsidian Bricks.'],
  59: ['共鳴供能裝置：在露天風勢充足處可產生無線共鳴信號，驅動 16 格內的浮力台、光束閘與活塞重型閘門。', 'Resonance power generator that emits wireless signals in open air to drive machines within 16 blocks.'],
  60: ['共鳴供能裝置：白天受陽光照射時自動輸出共鳴能量，可與分束邏輯稜鏡或計時延遲中繼器串聯成光能系統。', 'Daylight-powered resonance emitter; chain with Prisms or Timer Relays to automate daytime doors and rails.'],
  61: ['共鳴中樞與發光能量柱，能穩定收發並傳遞周邊 16 格內的無線共鳴光束，同時發出青藍輝光。', 'Glowing resonance conduit pillar that amplifies and relays wireless beams across 16 blocks.'],
  62: ['無線共鳴邏輯節點：右鍵點擊可切換分束／轉折／邏輯模式，能將單道光束延伸轉向或組合條件控制門禁。', 'Wireless logic splitter (RMB to cycle modes) that bends, extends, or gates resonance beams.'],
  63: ['通電後會將站立其上的玩家向上浮力托舉，適合取代爬梯建立高速垂直升降井與空中基地電梯。', 'Powered lift pad that levitates players upward when energized by a resonance beam.'],
  64: ['受共鳴能量控制的能量柵門：未通電時緊閉封鎖通路，接收到共鳴信號後立即切換放行。', 'Resonance-controlled security barrier that toggles open when powered by a wireless beam.'],
  65: ['高級共鳴傳送平台，接通能量後可協助玩家在基地與分據點之間快速躍遷（並重置摔落高度）。', 'High-tier resonance teleport pad that safely shifts players across linked points and resets fall height.'],
  66: ['地底星螢菌林的發光菌毯表層，開採掉落泥土，微弱紫藍螢光為地底洞穴增添奇幻氛圍。', 'Bioluminescent subterranean mycelium surface; drops Dirt when broken and casts faint violet glow.'],
  67: ['巨型星螢蘑菇的淡色蕈柄方塊，適合用來打造奇幻真菌屋、巨菇村落與異色木造建築。', 'Giant glowing mushroom stalk block great for fantasy cottages and subterranean fungal villages.'],
  68: ['自發紫藍冷光的巨型星螢蕈蓋，可作為洞窟屋頂與特色照明裝飾方塊。', 'Bioluminescent mushroom cap radiating cool violet-blue light for cave roofs and glowing decor.'],
  69: ['自然形成的六角柱狀玄武岩塊，極具幾何力量感，適合建造火山神殿與海岸懸崖地標。', 'Hexagonal volcanic rock column block with bold geometric texture for shrines and dark cliffs.'],
  70: ['浮空磁晶群島核心的青輝岩石（需精鐵鎬以上），帶有天然微光，是高空建築與遺跡探索的標誌方塊。', 'Magnetic floating-island stone (Iron Pickaxe+) casting soft cyan light; iconic sky-biome building block.'],
  71: ['鹽晶荒原的閃亮結晶表層，挖掘容易，適合鋪設明亮反射感強的廣場地板與鹽湖景觀。', 'Sparkling crystalline salt crust from salt flats; easy to mine and great for bright plazas.'],
  72: ['沉沒星城與深海遺跡中的古老照明方塊（亮度 15），可在水下發出穩定冷青色強光。', 'Ancient underwater prism block emitting bright level-15 cyan light; found in sunken ruins chests.'],
  73: ['細長緋紅竹幹，可用於裝飾東方庭園，亦可拿來餵食與馴服溫馴的溫泉水豚。', 'Slender crimson bamboo stalk for gardens and decor; also feeds and tames Hot Spring Capybaras.'],
  74: ['豔麗的緋紅竹林葉片，可用修枝剪完整採下，亦是溫泉水豚偏愛的鮮嫩點心。', 'Vibrant crimson bamboo foliage; shear cleanly for decor or feed to Hot Spring Capybaras.'],
  75: ['琥珀巨樹林的厚實古木原木，適用於所有通用原木配方，分解木板、窯燒木炭皆可。', 'Dense ancient amberwood trunk usable in all universal log recipes, kiln fuel, and Charcoal smelting.'],
  76: ['散發溫暖金橘光的珍稀化石樹脂方塊，亮度 14；可用來裝飾神殿或餵食可愛的琥珀甲蟲！', 'Warm glowing ancient amber block (light 14); treasured decor and favorite food of Amber Beetles.'],
  77: ['雲穹浮界空島表層的青金草皮，破壞後掉落雲穹白石，見證抵達第二維度的標誌方塊。', 'Turquoise-gold sky turf atop Aetheris islands; drops Aether Stone when mined.'],
  78: ['雲穹浮界的潔白輕盈岩石，適合構築空中聖殿、純白長橋與天界風格建築。', 'Pure pale sky-stone of Aetheris; ideal for floating sanctuaries and gleaming bridges.'],
  79: ['雲穹浮界專屬金屬礦脈（需精鐵十字鎬以上），熔煉成天穹秘銀錠後可打造熾核裂隙鑰匙與高階合金！', 'Aetheris-exclusive ore (Iron Pickaxe+); smelts into Aetherium Ingots for Pyroclasm Keys and endgame alloys.'],
  80: ['熾核地淵的暗紅耐熱玄岩（需精鐵鎬以上），可作為地下熔岩堡壘的高強度建築石材。', 'Heat-forged dark rock of Pyroclasm (Iron Pickaxe+); sturdy material for molten strongholds.'],
  81: ['熾核地淵專屬稀有礦脈（需三階星鑽十字鎬以上），熔煉成熾核炎鋼錠後用於星淵鑰匙與異界星核錠。', 'Pyroclasm-exclusive ore (Diamond Pickaxe+); smelts into Pyrite Core Ingots for Astral Keys and Tier 5 metal.'],
  82: ['星淵裂境的星輝暗紫岩石（需精鐵鎬以上），構成終局浮空裂隙群島的基礎地貌。', 'Starlit deep-violet rock of Astral Rift (Iron Pickaxe+); forms the islands of the final dimension.'],
  83: ['終局最強寶石礦脈（需四階星鋼共振鎬以上），熔煉成星界耀石晶後可鍛造五階異界星核神裝！', 'Apex endgame ore (Star-Steel Pickaxe+); smelts into Astralite Crystals for Tier 5 Astral Core gear.'],
  84: ['跨維度傳送門方塊！右鍵點擊（或搭配各維度鑰匙）即可自由往返主世界、雲穹、熾核與星淵四大維度。', 'Interdimensional gateway! Right-click with Dimension Gate Keys to travel across all 4 realms.'],
  85: ['世界首領的召喚與鎮守祭壇！靠近符合條件的星壇會喚醒對應 Boss，擊敗後掉落傳奇遺物。', 'World Boss summoning pillar! Approach an active altar to awaken its guardian and earn legendary relics.'],
  86: ['蘊含星輝的可互動紀念石柱（亮度 15），常見於異界遺跡、聚落與首領戰場旁。右鍵共鳴可依所在維度獲得專屬祝福增益、回復生命/降溫與 XP；首次發掘還會贈送星界獎勵並提示最近地標座標（冷卻 180 秒）。', 'Interactive luminous monument pillar (light 15) found in dimensional ruins, settlements, and boss arenas. Right-click to resonate for dimension-specific buffs, healing/cooling, and XP; first discovery grants bonus loot and reveals the nearest landmark coordinates (180s cooldown).'],
  87: ['雲穹浮界綻放的微光星花，是馴服與餵食雲穹天馬和雲海蝠鱝的專屬珍貴花朵。', 'Glowing sky-meadow blossom in Aetheris; favorite treat to feed and tame Skywings and Cloud Mantas.'],
  88: ['由黑曜石精雕的超高強度磚塊，耐爆耐熱，適合構築地下藏寶庫、附魔室與末日堡壘。', 'Chiseled volcanic brick with extreme durability; perfect for treasure vaults and enchanting halls.'],
  89: ['星淵裂境中閃耀紫光的結晶岩柱，提供明亮奇幻光源與終局風格建築素材。', 'Radiant violet crystal block native to Astral Rift; illuminates builds with eerie starlight.'],
  90: ['以鋤頭開墾草地或泥土而成的濕潤農田，可種植 4 種季節作物；保持鄰近水源或用水壺灌溉會加速生長。', 'Tilled soil created by right-clicking Grass or Dirt with a Hoe; hydrate via water or Watering Can for fast crops.'],
  91: ['金穗麥種種植後生長 4 階段的作物，秋季享受 +65% 加倍加成！成熟採收掉落金穗小麥與額外麥種。', 'Golden Wheat crop with 4 growth stages; gains +65% Autumn Boost! Harvest for Wheat and extra seeds.'],
  92: ['星光果種種植的微光作物，夏季生長加速 +50%；成熟收穫發光星光果以烘焙頂級星光鮮乳蛋糕。', 'Luminous Starfruit vine thriving in Summer (+50%); harvest Starfruit for cakes and Swiftness Tonics.'],
  93: ['螢光茶種種植的清香茶叢，春季生長加速 +50%；成熟採收螢光茶葉可沖泡挖掘加速 +45% 的急掘茶。', 'Aromatic Glow Tea bush thriving in Spring (+50%); harvest leaves to brew Haste Glow Tea.'],
  94: ['寒霜雪蓮種種植的耐寒靈草，冬季生長加速 +50%；成熟採收雪蓮花用於釀製恆溫靈露與再生蜜露。', 'Alpine Snow Lotus thriving in Winter (+50%); harvest blossoms for Balance Elixirs and Regen Nectar.'],
  95: ['Minecraft 式多層級附魔台！右鍵打開附魔與鐵砧介面，外圍 2 格擺放最多 15 座書架可解鎖頂級附魔。', 'Multi-tier enchanting station! Place up to 15 bookshelves around a 1-block gap to unlock top-level enchants and anvil merges.'],
  96: ['高亮度地標信標柱！右鍵可將目前座標釘選為衝天彩色光柱地標（按 H 可隨時切換顯示），永遠不迷路。', 'Sky-beam landmark! Right-click to pin a colored vertical beacon visible from afar (toggle with H).'],
  97: ['鐵質鋪設軌道，會依相鄰軌道自動轉彎與銜接斜坡，供鐵軌礦車與貨運礦車順暢行駛。', 'Auto-connecting iron track that curves and climbs slopes for passenger and Cargo Minecarts.'],
  98: ['通電後會強力加速經過的礦車，斷電時則會充當煞車減速；常搭配壓力板與礦車迴路實現自動化。', 'Accelerates passing Minecarts when powered by resonance, and brakes them smoothly when unpowered.'],
  99: ['全自動物流核心！可從上方的儲物箱或貨運礦車抽取物品，自動填入風箱熔煉窯或下方儲物箱中。', 'Automation funnel! Extracts items from Chests or Cargo Minecarts above and feeds Blast Kilns or Chests below.'],
  100: ['當玩家、生物或礦車經過時自動觸發無線共鳴信號，最適合搭配計時延遲中繼器製作感應自動門。', 'Triggers a wireless resonance pulse when stepped on by players, mobs, or carts; ideal for auto-doors.'],
  101: ['右鍵點擊可循環切換延遲秒數（1 / 2 / 4 / 8 秒），用來延長壓力板或聲波感測晶體的輸出時間。', 'Right-click to cycle delay (1s / 2s / 4s / 8s); holds open doors and bridges after a pulse arrives.'],
  102: ['偵測 8.5 格內的腳步、方塊挖掘、放置與礦車聲響並發射無線共鳴脈衝，打造免接觸聲控機關！', 'Detects footsteps, mining, building, and carts within 8.5 blocks to emit wireless resonance pulses.'],
  103: ['重型強化金屬閘門，接收到共鳴能量（如壓力板／中繼器／聲波晶體）時會自動開啟放行，斷電後緊密閉合。', 'Heavy armored gate that opens automatically when powered by a resonance beam and seals tight when unpowered.'],
  ...CUSTOM_BLOCK_DOCS,
};

export const LOOT_SOURCES = [
  { pool: '常見探索寶箱', en: 'Common Ruins Chest', ids: [B.Planks, B.Torch, 1000, 1002, 1014, 1010] },
  { pool: '進階探索寶箱', en: 'Uncommon Ruins Chest', ids: [1003, 1004, 1006, B.GlowCrystal, 1070, 1074, 1026, 1046] },
  { pool: '稀有遺跡寶箱', en: 'Rare Relic Chest', ids: [1005, 1007, 1013, 1016, B.AmberBlock, 1076, 1077, 1062, 1065] },
  { pool: '深海沉沒遺跡寶箱', en: 'Sunken Ruins Chest', ids: [B.SeaLanternBlock] },
  { pool: '琥珀巨林寶箱', en: 'Amber Canopy Chest', ids: [B.AmberBlock] },
  { pool: '風穹石塔寶箱', en: 'Wind Spires Chest', ids: [B.SkyBlossom] },
  { pool: '惡地遺跡寶箱', en: 'Badlands Ruins Chest', ids: [B.ObsidianBrick] },
  { pool: '星螢菌林寶箱', en: 'Mycelia Cavern Chest', ids: [B.AstralCrystalBlock] },
];

function resolveSynergyTarget(t) {
  if (typeof t === 'number') return t;
  if (typeof t === 'string') {
    if (B[t] !== undefined) return B[t];
    const hit = ITEM_LIST.find((it) => it.key === t);
    if (hit) return hit.id;
  }
  return 0;
}

export const SYNERGY_PAIRS = [
  [1023, B.IronOre, '需青石十字鎬以上才能開採', 'Requires Stone Pickaxe+ to mine'],
  [1026, B.GoldOre, '需精鐵十字鎬以上才能開採', 'Requires Iron Pickaxe+ to mine'],
  [1026, B.DiamondOre, '需精鐵十字鎬以上才能開採', 'Requires Iron Pickaxe+ to mine'],
  [1026, B.DeepSlate, '需精鐵十字鎬以上才能開採', 'Requires Iron Pickaxe+ to mine'],
  [1026, B.AetheriumOre, '需精鐵十字鎬以上才能開採', 'Requires Iron Pickaxe+ to mine'],
  [1029, B.Obsidian, '需星鑽十字鎬以上才能開採', 'Requires Diamond Pickaxe+ to mine'],
  [1029, B.PyriteOre, '需星鑽十字鎬以上才能開採', 'Requires Diamond Pickaxe+ to mine'],
  [1032, B.AstraliteOre, '需星鋼共振鎬以上才能開採', 'Requires Star-Steel Pickaxe+ to mine'],
  [1038, B.Leaves, '可完整剪下樹葉方塊', 'Shears intact leaf blocks'],
  [1038, B.CherryLeaves, '可完整剪下櫻花葉', 'Shears intact blossom leaves'],
  [1038, B.CrimsonLeaves, '可完整剪下緋紅竹葉', 'Shears intact crimson leaves'],
  [1117, B.Farmland, '右鍵開墾草地／泥土為耕地', 'Tills Grass/Dirt into Farmland'],
  [1118, B.Farmland, '高耐久右鍵開墾大面積耕地', 'Durable hoe for tilling Farmland'],
  [1119, B.Farmland, '右鍵灌溉 3×3 範圍並加速生長', 'Waters a 3×3 patch for faster growth'],
  [1117, B.Grass, '右鍵可直接開墾為耕地', 'Right-click Grass to till'],
  [1117, B.Dirt, '右鍵可直接開墾為耕地', 'Right-click Dirt to till'],
  [B.ArtisanBench, B.Planks, '3×3 工作台核心建材來源', 'Core timber for 3×3 crafting'],
  [B.Kiln, 1002, '高效燃料（可燒 24 秒）', 'High-yield fuel (24s burn)'],
  [B.Kiln, 1001, '優質窯燒燃料（可燒 18 秒）', 'Strong kiln fuel (18s burn)'],
  [B.Kiln, B.IronOre, '冶煉鐵礦產出精鐵錠', 'Smelts Iron Ore into ingots'],
  [B.Kiln, B.HopperChute, '漏斗可自動進料並取出成品', 'Auto-loads ore & extracts output'],
  [B.Cauldron, 1009, '所有藥水釀造皆需空玻璃瓶', 'Base phial for all elixirs'],
  [B.Cauldron, 1074, '於煉金營火鍋調配瞬補精華', 'Brewed inside the Cauldron'],
  [B.Cauldron, 1131, '於煉金營火鍋沖泡急掘茶', 'Brewed inside the Cauldron'],
  [B.EnchantTable, 1136, '附魔時必備的催化結晶', 'Required enchanting catalyst'],
  [B.EnchantTable, 1139, '於鐵砧區合併附魔星典', 'Combine Enchanted Tomes at anvil'],
  [B.EnchantTable, B.Obsidian, '合成附魔台必需的硬石基底', 'Base material to craft table'],
  [B.ResonanceAltar, 1006, '強化 7 種共鳴詞條的必備粉塵', 'Currency for all 7 Altar affixes'],
  [B.AstrolabeTable, 1076, '搭配星象捲軸定位失落遺跡', 'Finds lost astrolabe ruins'],
  [B.AstrolabeTable, 1078, '可配合鑰匙切換雲穹浮界', 'Travels to Aetheris with key'],
  [B.DimensionPortal, 1078, '開啟前往「雲穹浮界」的通道', 'Opens gateway to Aetheris'],
  [B.DimensionPortal, 1079, '開啟前往「熾核地淵」的通道', 'Opens gateway to Pyroclasm'],
  [B.DimensionPortal, 1080, '開啟前往「星淵裂境」的通道', 'Opens gateway to Astral Rift'],
  [B.BossAltar, B.StarMonument, '常並存於世界首領神壇遺址', 'Marks World Boss arenas'],
  [B.Chest, B.HopperChute, '自動收取或輸出箱內物資', 'Auto-transfers stored items'],
  [B.Chest, 1143, '合成貨運礦車並配合自動卸貨', 'Crafts & receives from Cargo Cart'],
  [B.Windmill, B.ResonancePrism, '露天發電並以稜鏡轉向延長光束', 'Sends power beam through Prisms'],
  [B.SolarCrystal, B.ResonancePrism, '白天供電串聯分束邏輯網路', 'Daytime power for Prism networks'],
  [B.ResonancePillar, B.LevitationPad, '傳導無線能量驅動升降井', 'Powers vertical lift pads'],
  [B.ResonancePillar, B.BeamGate, '通電控制光束門禁閘開關', 'Toggles Beam Gate barriers'],
  [B.ResonancePillar, B.WarpPad, '啟動跨據點共鳴傳送陣', 'Energizes Warp Pads'],
  [B.PressurePlate, B.TimerRelay, '自動門電路：觸發後延遲保持開啟', 'Triggers timed hold for auto-doors'],
  [B.SoundSensor, B.TimerRelay, '聲控電路：感測腳步與開採聲波', 'Voice/sound trigger for timed gates'],
  [B.TimerRelay, B.PistonDoor, '自動門輸出端：穩定控制重型閘門', 'Holds Piston Door open smoothly'],
  [B.PressurePlate, B.PoweredRail, '經過時啟動動力軌加速礦車', 'Activates Powered Rails on pass'],
  [B.Rail, 1142, '鋪設軌道供玩家按 F 搭乘移動', 'Track for rideable Minecarts'],
  [B.Rail, 1143, '自動運輸礦石與燃料至漏斗', 'Track for automated Cargo Carts'],
  [B.PoweredRail, 1142, '通電時強力加速／斷電煞車', 'Boosts or brakes Minecarts'],
  [B.HopperChute, 1143, '礦車經過時自動裝卸 18 格貨艙', 'Auto-loads/unloads Cargo Carts'],
  [1045, 1046, '射擊時自動消耗背包中的羽箭', 'Consumes Arrows from inventory'],
  [1062, B.Campfire, '掠過營火上方可乘熱氣流抬升', 'Catches Campfire thermal updrafts'],
  [1062, B.HotSpring, '掠過溫泉上方可獲得上升氣流', 'Catches Hot Spring thermal updrafts'],
  [1086, 1093, '打斷熾核鍛爐霸主過熱護甲並暈眩', 'Stuns & breaks Forge-Lord overheat'],
  [1009, 1128, '持空瓶右鍵馴服動物採集鮮乳', 'Milk tamed animals using phials'],
  [1140, 1128, '餵食馴服動物加速產出牧場鮮乳', 'Feed animals for ranching produce'],
  [1083, 1084, '駝獸裝備鞍袋後可用哨笛召回', 'Recall saddled camel with whistle'],
  [1113, 1115, '可交給招募的冒險同伴手提照明', 'Hand to recruited companion for light'],
  [B.Lava, B.Obsidian, '熔岩遇水冷卻凝固為黑曜石', 'Lava cools into Obsidian with water'],
  [B.WaypointBeacon, 1077, '搭配返鄉捲軸建立清楚的地標網', 'Pair with Recall Scroll landmarks'],
  [B.Torch, 1048, '照明晶球著地後自動點亮斜插火把', 'Flare Orb plants mounted Torches'],
  [B.Water, B.Farmland, '濕潤 4 格內耕地加速作物成長', 'Hydrates Farmland within 4 blocks'],
  [1144, 1146, '背包持有星螢誘餌時拋竿自動消耗，大幅縮短咬鉤時間', 'Auto-consumes Glow Bait on cast for faster bites'],
  [1145, 1146, '搭配星螢誘餌大幅提升神話魚與沉沒寶箱出現率', 'Pairs with Glow Bait for peak mythic & treasure odds'],
  [1145, B.Lava, '耐熱共鳴釣線可直接於熾核地淵熔岩池垂釣', 'Lava-proof rod capable of fishing in Pyroclasm magma'],
  [1145, 1159, '於熾核地淵熔岩垂釣熔岩腔棘魚的必要釣竿', 'Required rod for catching Magma Coelacanth in lava'],
  [1144, B.Water, '對準任何水域或深海按右鍵拋竿垂釣', 'Right-click water or oceans to cast and reel'],
  [1162, 1161, '開啟沉沒古雙耳瓶有機率獲得深海明珠', 'Cracking Ancient Amphorae can yield Sunken Pearls'],
  [1162, 1163, '開啟沉沒古雙耳瓶有機率開出海神冠飾碎片', 'Cracking Ancient Amphorae can yield Crown Shards'],
  [1165, 1064, '由避水呼吸護符進階鍛造，額外附帶深海疾行加速', 'Upgraded from Aqua Talisman with +1 Depth Strider'],
  [1164, 1155, '以星紋鸚鵡螺與海馬烹製的頂級海鮮盛宴', 'Grand feast cooked with Star Nautilus and Seahorse'],
  [1141, B.Lantern, '節慶燈籠可手持照明並懸掛裝飾據點，與晶石燈籠相映成輝', 'Festival lantern provides decorative warmth alongside Crystal Lanterns'],
  ...CUSTOM_SYNERGIES.map(([src, tgt, zh, en]) => [src, resolveSynergyTarget(tgt), zh, en]).filter(([, tgt]) => tgt > 0),
];

export function expandRecipeGrid(recipe) {
  if (!recipe || !Array.isArray(recipe.pattern) || !recipe.key) return null;
  const h = recipe.pattern.length;
  const w = Math.max(...recipe.pattern.map(r => r.length));
  const size = (h <= 2 && w <= 2) ? 2 : 3;
  const grid = new Array(size * size).fill(0);
  const offR = Math.floor((size - h) / 2);
  const offC = Math.floor((size - w) / 2);
  for (let r = 0; r < h; r++) {
    const row = recipe.pattern[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === ' ') continue;
      const id = recipe.key[ch];
      if (id) grid[(r + offR) * size + (c + offC)] = id;
    }
  }
  return { size, grid };
}

export function getEntryDoc(id, lang = 'zh-Hant') {
  const numId = Number(id);
  const isEn = lang === 'en';
  if (numId >= 1000) {
    const it = itemOf(numId);
    if (!it) return '';
    return (isEn ? it.enDesc : it.desc) || '';
  }
  const doc = BLOCK_DOCS[numId];
  if (doc) return isEn ? doc[1] : doc[0];
  const b = blockOf(numId);
  if (!b || !b.id) return '';
  return isEn
    ? `${localizedBlockName(numId, 'en')} block for exploration and building.`
    : `${b.name}方塊，用於探索與建築配置。`;
}

export function classifyEntry(id) {
  const numId = Number(id);
  if (numId >= 1000) {
    const it = itemOf(numId);
    if (!it) return 'materials';
    if (it.cat === 'food' || it.cat === 'alchemy') return 'farming';
    if (numId >= 1117 && numId <= 1135) return 'farming';
    if (numId === 1140 || numId === 1146) return 'farming';
    if (numId === 1142 || numId === 1143 || numId === 1062 || numId === 1065 || numId === 1066) return 'tools';
    if (it.cat === 'tool') return 'tools';
    if (RELIC_SKILLS[numId] || numId === 1090 || (numId >= 1092 && numId <= 1097)) return 'combat';
    if (it.cat === 'weapon' || it.cat === 'armor' || it.cat === 'acc' || it.cat === 'relic') return 'combat';
    return 'materials';
  }
  if (numId >= 90 && numId <= 94) return 'farming';
  if (
    (numId >= 36 && numId <= 45)
    || (numId >= 59 && numId <= 65)
    || (numId >= 84 && numId <= 86)
    || (numId >= 95 && numId <= 103)
  ) return 'tech';
  return 'blocks';
}

function ensureRel(rels, id) {
  if (!rels[id]) {
    rels[id] = {
      craftIn: [], usedIn: [], smeltFrom: [], smeltTo: null, fuelSec: 0,
      breaksInto: null, minedFrom: [], crop: null, mobDrops: [], tames: [],
      bossDrops: [], relicSkill: null, affixes: [], tradesBuy: [], tradesSell: [],
      loot: [], links: [],
    };
  }
  return rels[id];
}

function pushUnique(arr, val) {
  if (!arr.includes(val)) arr.push(val);
}

export function buildRelationGraph() {
  const rels = {};
  for (const b of BLOCKS) {
    if (b && b.id > 0) ensureRel(rels, b.id);
  }
  for (const it of ITEM_LIST) {
    if (it && it.id >= 1000) ensureRel(rels, it.id);
  }

  for (const r of CRAFTING_RECIPES) {
    const outId = r.out[0];
    if (rels[outId]) pushUnique(rels[outId].craftIn, r.id);
    const seen = new Set();
    for (const [cid] of (r.cost || r.ingredients || [])) {
      seen.add(cid);
      if (r.anyLog && cid === B.Log) {
        for (const lid of LOG_GROUP) seen.add(lid);
      }
      if (r.anyLeaf && cid === B.Leaves) {
        for (const lid of LEAF_GROUP) seen.add(lid);
      }
    }
    for (const cid of seen) {
      if (rels[cid]) pushUnique(rels[cid].usedIn, r.id);
    }
  }

  for (const [inStr, info] of Object.entries(SMELT_MAP)) {
    const inId = Number(inStr);
    if (rels[inId]) rels[inId].smeltTo = { id: info.out, qty: info.qty, time: info.time };
    if (rels[info.out]) rels[info.out].smeltFrom.push({ id: inId, qty: info.qty, time: info.time });
  }
  for (const [idStr, sec] of Object.entries(FUEL_BURN)) {
    const fid = Number(idStr);
    if (rels[fid]) rels[fid].fuelSec = sec;
  }

  for (const b of BLOCKS) {
    if (!b || b.id === 0) continue;
    if (b.drop && b.drop !== b.id) {
      if (rels[b.id]) rels[b.id].breaksInto = { id: b.drop };
      if (rels[b.drop]) pushUnique(rels[b.drop].minedFrom, b.id);
    }
  }
  if (rels[B.WildFlower] && rels[1120]) {
    rels[B.WildFlower].links.push({ id: 1120, why: '破壞時有 45% 機率額外掉落', enWhy: '45% bonus drop when broken' });
    pushUnique(rels[1120].minedFrom, B.WildFlower);
  }
  for (const leafId of [B.Leaves, B.CherryLeaves]) {
    if (rels[leafId] && rels[1122]) {
      rels[leafId].links.push({ id: 1122, why: '破壞時有 8% 機率額外掉落', enWhy: '8% bonus drop when broken' });
      pushUnique(rels[1122].minedFrom, leafId);
    }
  }

  const seasonZhMap = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  for (const cd of Object.values(CROP_DEFS)) {
    const info = { seedId: cd.seedId, blockId: cd.blockId, yieldId: cd.yieldId, season: cd.season };
    if (rels[cd.seedId]) rels[cd.seedId].crop = info;
    if (rels[cd.blockId]) rels[cd.blockId].crop = info;
    if (rels[cd.yieldId]) rels[cd.yieldId].crop = info;
    if (rels[B.Farmland]) {
      const sz = seasonZhMap[cd.season] || cd.season;
      rels[B.Farmland].links.push({ id: cd.blockId, why: `可於耕地上種植（${sz}季最佳）`, enWhy: `Grows on Farmland (${cd.season} boost)` });
    }
  }

  for (const m of Object.values(MOB_DEFS)) {
    const [mn, me] = MOB_NAMES[m.id] || [m.id, m.id];
    for (const [did] of (m.drops || [])) {
      if (rels[did]) rels[did].mobDrops.push({ mob: m.id, n: mn, e: me, hostile: Boolean(m.hostile) });
    }
    if (!m.hostile && Array.isArray(m.preferredFood)) {
      for (const fid of m.preferredFood) {
        if (rels[fid]) rels[fid].tames.push({ mob: m.id, n: mn, e: me });
      }
    }
  }

  for (const b of Object.values(BOSS_DEFS)) {
    for (const [did] of (b.drops || [])) {
      if (rels[did]) rels[did].bossDrops.push({ bossId: b.id, n: b.name, e: b.enName });
    }
  }
  for (const [idStr, sk] of Object.entries(RELIC_SKILLS)) {
    const rid = Number(idStr);
    if (rels[rid]) rels[rid].relicSkill = { n: sk.name, e: sk.enName, cd: sk.cooldown, d: sk.desc, ed: sk.enDesc };
  }

  for (const a of Object.values(AFFIXES)) {
    if (rels[B.ResonanceAltar]) rels[B.ResonanceAltar].affixes.push({ id: a.id, n: a.name, e: a.enName });
    for (const [cid] of (a.cost || [])) {
      if (rels[cid]) rels[cid].affixes.push({ id: a.id, n: a.name, e: a.enName });
    }
  }

  for (const [roleKey, trades] of Object.entries(TRADES_BY_ROLE)) {
    const roleMeta = NPC_ROLES[roleKey] || { name: roleKey, enName: roleKey };
    for (const tr of trades) {
      const rewId = tr.reward[0];
      if (rels[rewId]) {
        rels[rewId].tradesBuy.push({ role: roleKey, rn: roleMeta.name, re: roleMeta.enName, cost: tr.cost, qty: tr.reward[1] });
      }
      for (const [cid] of (tr.cost || [])) {
        if (rels[cid]) {
          rels[cid].tradesSell.push({ role: roleKey, rn: roleMeta.name, re: roleMeta.enName, reward: tr.reward[0], qty: tr.reward[1] });
        }
      }
    }
  }

  for (const lp of LOOT_SOURCES) {
    for (const id of lp.ids) {
      if (rels[id]) rels[id].loot.push({ n: lp.pool, e: lp.en });
    }
  }

  for (const sp of FISH_SPECIES) {
    const target = rels[sp.itemId];
    if (!target) continue;
    const zn = `垂釣 · ${sp.habitat}`;
    if (!target.loot.some(l => l.n === zn)) {
      target.loot.push({ n: zn, e: `Fishing · ${sp.enHabitat}` });
    }
  }
  for (const tr of SUNKEN_TREASURES) {
    const target = rels[tr.itemId];
    if (!target) continue;
    const zn = '垂釣 · 沉沒寶藏箱';
    if (!target.loot.some(l => l.n === zn)) {
      target.loot.push({ n: zn, e: 'Fishing · Sunken Treasure' });
    }
  }

  for (const [a, b, zh, en] of SYNERGY_PAIRS) {
    if (rels[a] && rels[b]) {
      if (!rels[a].links.some(x => x.id === b)) rels[a].links.push({ id: b, why: zh, enWhy: en });
      if (!rels[b].links.some(x => x.id === a)) rels[b].links.push({ id: a, why: zh, enWhy: en });
    }
  }

  const compact = {};
  for (const [id, r] of Object.entries(rels)) {
    const out = {};
    if (r.craftIn.length) out.craftIn = r.craftIn;
    if (r.usedIn.length) out.usedIn = r.usedIn;
    if (r.smeltFrom.length) out.smeltFrom = r.smeltFrom;
    if (r.smeltTo) out.smeltTo = r.smeltTo;
    if (r.fuelSec) out.fuelSec = r.fuelSec;
    if (r.breaksInto) out.breaksInto = r.breaksInto;
    if (r.minedFrom.length) out.minedFrom = r.minedFrom;
    if (r.crop) out.crop = r.crop;
    if (r.mobDrops.length) out.mobDrops = r.mobDrops;
    if (r.tames.length) out.tames = r.tames;
    if (r.bossDrops.length) out.bossDrops = r.bossDrops;
    if (r.relicSkill) out.relicSkill = r.relicSkill;
    if (r.affixes.length) out.affixes = r.affixes;
    if (r.tradesBuy.length) out.tradesBuy = r.tradesBuy;
    if (r.tradesSell.length) out.tradesSell = r.tradesSell;
    if (r.loot.length) out.loot = r.loot;
    if (r.links.length) out.links = r.links;
    compact[id] = out;
  }
  return compact;
}

let cachedIndex = null;

export function getEncyclopediaIndex() {
  if (cachedIndex) return cachedIndex;
  const entries = [];
  for (const b of BLOCKS) {
    if (b && b.id > 0) entries.push(b.id);
  }
  for (const it of ITEM_LIST) {
    if (it && it.id >= 1000) entries.push(it.id);
  }
  const entrySet = new Set(entries);
  const recipeMap = new Map();
  for (const r of CRAFTING_RECIPES) {
    const g = expandRecipeGrid(r);
    recipeMap.set(r.id, {
      ...r,
      cost: r.cost || r.ingredients || [],
      grid: g ? g.grid : null,
      gridSize: g ? g.size : 0,
    });
  }
  const smeltList = Object.entries(SMELT_MAP).map(([inId, info]) => ({
    inId: Number(inId),
    outId: info.out,
    qty: info.qty,
    time: info.time,
  }));
  const rels = buildRelationGraph();
  cachedIndex = { entries, entrySet, recipeMap, rels, smeltList };
  return cachedIndex;
}

export function getEntryGuide(id) {
  const numId = Number(id);
  const idx = getEncyclopediaIndex();
  if (!idx.entrySet.has(numId)) return null;
  const isItem = numId >= 1000;
  const block = isItem ? null : (blockOf(numId) || null);
  const item = isItem ? (itemOf(numId) || null) : null;
  const rel = idx.rels[numId] || {};
  const smeltFrom = rel.smeltFrom || [];
  const smeltInSet = new Set(smeltFrom.map(s => s.id));

  const obtainRecipes = (rel.craftIn || [])
    .map(rid => idx.recipeMap.get(rid))
    .filter(r => {
      if (!r) return false;
      if (r.station === 'kiln' && r.cost.length === 1 && smeltInSet.has(r.cost[0][0])) return false;
      return true;
    });

  const useRecipes = (rel.usedIn || [])
    .map(rid => idx.recipeMap.get(rid))
    .filter(r => {
      if (!r) return false;
      if (r.station === 'kiln' && r.cost.length === 1 && rel.smeltTo && r.out[0] === rel.smeltTo.id) return false;
      return true;
    });

  const useOutSet = new Set();
  for (const r of useRecipes) useOutSet.add(r.out[0]);
  if (rel.smeltTo?.id) useOutSet.add(rel.smeltTo.id);
  const useOutputIds = [...useOutSet];

  const obtainCount = obtainRecipes.length
    + smeltFrom.length
    + (rel.minedFrom?.length || 0)
    + (rel.mobDrops?.length || 0)
    + (rel.bossDrops?.length || 0)
    + (rel.tradesBuy?.length || 0)
    + (rel.loot?.length || 0);

  const usesCount = useRecipes.length
    + (rel.smeltTo ? 1 : 0)
    + (rel.fuelSec ? 1 : 0)
    + (rel.breaksInto ? 1 : 0)
    + (rel.affixes?.length || 0)
    + (rel.tradesSell?.length || 0)
    + (rel.tames?.length || 0)
    + (rel.crop ? 1 : 0)
    + (rel.relicSkill ? 1 : 0)
    + (rel.links?.length || 0);

  return {
    id: numId,
    isItem,
    block,
    item,
    rel,
    obtainRecipes,
    smeltFrom,
    useRecipes,
    useOutputIds,
    obtainCount,
    usesCount,
  };
}

export function searchEncyclopediaEntries(query = '', lang = 'zh-Hant', category = 'all') {
  const idx = getEncyclopediaIndex();
  const q = String(query || '').trim().toLowerCase();
  const out = [];
  for (const id of idx.entries) {
    if (category && category !== 'all' && classifyEntry(id) !== category) continue;
    if (!q) {
      out.push(id);
      continue;
    }
    const isItem = id >= 1000;
    const it = isItem ? ITEMS[id] : null;
    const blk = isItem ? null : blockOf(id);
    const zhName = isItem ? (it?.name || '') : (blk?.name || '');
    const enName = isItem ? (it?.enName || '') : localizedBlockName(id, 'en');
    const keyName = isItem ? (it?.key || '') : (blk?.key || '');
    const zhDoc = getEntryDoc(id, 'zh-Hant');
    const enDoc = getEntryDoc(id, 'en');
    const hay = `${zhName} ${enName} ${keyName} #${id} ${id} ${zhDoc} ${enDoc}`.toLowerCase();
    if (hay.includes(q)) out.push(id);
  }
  return out;
}
