// 18 張大師級預設地圖藍圖（含 5 座 Boss 副本涵蓋全部 7 位首領、4 座無 Boss 地下城/要塞、9 座建築與景觀地標）與離線關鍵字 AI 建築生成器（純邏輯，零 DOM）。
import { hash, seedOf } from './noise.js';

export const MAP_PRESETS = Object.freeze([
  {
    id: 'sky_citadel',
    category: 'scenic',
    bosses: [],
    name: '雲穹櫻花天空城',
    enName: 'Aetheris Sakura Citadel',
    dim: 'aetheris',
    style: 'sky-sanctuary',
    desc: '浮空三島群由拱橋串聯，中央白石櫻花寶塔配瀑布、星門廣場與燈籠庭園。',
    enDesc: 'Three floating islands linked by arched bridges around a cherry-blossom sky pagoda with waterfalls and star portal.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '雲穹櫻花天空城',
      dim: 'aetheris',
      seedText: 'sky-citadel-v1',
      mode: 'creative',
      time: 0.14,
      origin: [0, 88, 0],
      palette: {
        wall: 'AetherStone',
        trim: 'BasaltPillar',
        roof: 'ObsidianBrick',
        accent: 'AmberBlock',
        ground: 'AetherGrass',
      },
      ops: [
        // 主島與雙側衛星浮島
        { op: 'island', x: 0, y: 0, z: 0, rx: 22, rz: 20, depth: 16, top: '$ground', body: '$wall', crystals: true, waterfall: true },
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'island', x: 30, y: 2, z: -2, rx: 10, rz: 10, depth: 10, top: '$ground', body: '$wall', crystals: true },
          { op: 'bridge', x1: 18, y1: 1, z1: -2, x2: 24, y2: 3, z2: -2, width: 3, archHeight: 3, deck: 'StoneSlab', arch: 'AetherStone', rail: 'WoodFence', pierDepth: 0 },
          { op: 'tower', x: 30, y: 2, z: -2, radius: 4, height: 15, wall: '$wall', trim: '$trim', roof: '$roof', glow: 'SeaLanternBlock', roofStyle: 'dome' },
          { op: 'tree', x: 14, y: 1, z: 10, species: 'cherry', lanterns: true },
          { op: 'tree', x: 14, y: 1, z: -12, species: 'aether', lanterns: true },
        ] },
        // 南側登陸浮島與拱橋
        { op: 'island', x: 0, y: -1, z: 29, rx: 9, rz: 9, depth: 9, top: '$ground', body: '$wall', crystals: true },
        { op: 'bridge', x1: 0, y1: 0, z1: 23, x2: 0, y2: 1, z2: 15, width: 3, archHeight: 2, deck: 'StoneSlab', arch: 'AetherStone', rail: 'WoodFence', pierDepth: 0 },
        { op: 'portal_plaza', x: 0, y: -1, z: 29, radius: 6, floor: '$wall', trim: '$roof', pillar: '$trim', glow: 'SeaLanternBlock', center: 'portal' },
        // 中央五層天空櫻花寶塔
        { op: 'pagoda', x: 0, y: 0, z: -2, tiers: 5, radius: 7, wall: '$wall', pillar: 'CherryLog', roof: '$roof', accent: '$accent' },
        // 廣場步道與裝飾
        { op: 'path', points: [[0, 0, 16], [0, 0, 6]], width: 3, block: '$wall', curb: 'StoneSlab', lanterns: true },
        { op: 'pond', x: -10, y: 0, z: 4, rx: 4, rz: 3, depth: 2, liquid: 'Water', rim: '$wall' },
        { op: 'pond', x: 10, y: 0, z: 4, rx: 4, rz: 3, depth: 2, liquid: 'Water', rim: '$wall' },
        { op: 'scatter', x: 0, y: 1, z: 0, radius: 19, count: 32, block: 'SkyBlossom' },
        { op: 'chest', x: 0, y: 1, z: 8, loot: [['StarCoin', 24], ['AetheriumIngot', 8], ['HorizonGlider', 1], ['Lantern', 8]] },
        { op: 'sign', x: 3, y: 1, z: 14, lines: ['雲穹櫻花天空城', 'Aetheris Citadel', '前方為五層星輝寶塔', '祝旅途順風！'] },
        { op: 'waypoint', x: 0, y: 2, z: -2, name: '櫻花天空塔', color: '#86fae8' },
        { op: 'waypoint', x: 0, y: 1, z: 29, name: '星門迎賓島', color: '#f3d28f' },
      ],
    },
  },
  {
    id: 'starlight_harbor',
    category: 'scenic',
    bosses: [],
    name: '星象古港與燈塔城鎮',
    enName: 'Starlight Harbor Town',
    dim: 'overworld',
    style: 'coastal-port',
    desc: '繁華海灣石砌城鎮，含海堤燈塔、5 棟雙坡屋頂民宅工坊、拱橋運河與星象噴泉廣場。',
    enDesc: 'A coastal harbor town featuring a tall lighthouse, five gabled timber houses, arched canal bridges, and a fountain plaza.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '星象古港與燈塔城鎮',
      dim: 'overworld',
      seedText: 'starlight-harbor-v1',
      mode: 'creative',
      time: 0.12,
      origin: [0, 68, 0],
      palette: {
        wall: 'Planks',
        stone: 'Cobblestone',
        trim: 'SpruceLog',
        roof: 'WoodStairs',
        plaza: 'Sandstone',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, w: 60, d: 54, depth: 6, clearH: 18, top: 'Grass', fill: 'Dirt', rim: '$stone' },
        { op: 'pond', x: 0, y: 0, z: 19, rx: 28, rz: 9, depth: 3, liquid: 'Water', rim: 'Sandstone' },
        { op: 'portal_plaza', x: 0, y: 0, z: -2, radius: 9, floor: '$plaza', trim: 'BasaltHex', pillar: 'BasaltPillar', glow: 'SeaLanternBlock', center: 'fountain' },
        { op: 'path', points: [[-22, 0, -2], [22, 0, -2]], width: 3, block: '$stone', curb: 'StoneSlab', lanterns: true },
        { op: 'path', points: [[0, 0, -22], [0, 0, 12]], width: 3, block: '$stone', curb: 'StoneSlab', lanterns: true },
        // 雙層木石民宅群
        { op: 'house', x: -16, y: 0, z: -13, w: 11, d: 9, stories: 2, floorH: 4, wall: '$wall', trim: '$trim', foundation: '$stone', roof: '$roof', roofStyle: 'gable', facing: 'south', furnished: true },
        { op: 'house', x: 16, y: 0, z: -13, w: 11, d: 9, stories: 2, floorH: 4, wall: 'Bricks', trim: '$trim', foundation: '$stone', roof: 'StoneStairs', roofStyle: 'hip', facing: 'south', furnished: true },
        { op: 'house', x: -16, y: 0, z: 6, w: 9, d: 7, stories: 1, floorH: 4, wall: '$wall', trim: 'Log', foundation: '$stone', roof: '$roof', roofStyle: 'gable', facing: 'north', furnished: true },
        { op: 'house', x: 16, y: 0, z: 6, w: 9, d: 7, stories: 1, floorH: 4, wall: 'Terracotta', trim: '$trim', foundation: '$stone', roof: '$roof', roofStyle: 'pagoda', facing: 'north', furnished: true },
        { op: 'house', x: 0, y: 0, z: -19, w: 13, d: 8, stories: 2, floorH: 4, wall: '$plaza', trim: 'BasaltPillar', foundation: 'BasaltHex', roof: 'StoneStairs', roofStyle: 'hip', facing: 'south', furnished: true },
        // 海港棧橋與燈塔
        { op: 'bridge', x1: -10, y1: 1, z1: 11, x2: -10, y2: 1, z2: 24, width: 3, archHeight: 1, deck: 'Planks', arch: 'Log', rail: 'WoodFence', pierDepth: 4 },
        { op: 'bridge', x1: 10, y1: 1, z1: 11, x2: 10, y2: 1, z2: 24, width: 3, archHeight: 1, deck: 'Planks', arch: 'Log', rail: 'WoodFence', pierDepth: 4 },
        { op: 'tower', x: 24, y: 0, z: 18, radius: 4, height: 22, wall: 'AetherStone', trim: 'Bricks', roof: 'ObsidianBrick', glow: 'SeaLanternBlock', roofStyle: 'dome' },
        // 農田與樹林
        { op: 'scatter', x: -24, y: 1, z: -4, radius: 5, count: 16, block: 'CropWheat', crop: true },
        { op: 'grove', x: -24, y: 1, z: -19, radius: 6, count: 3, species: 'birch', lanterns: true },
        { op: 'grove', x: 24, y: 1, z: -19, radius: 6, count: 3, species: 'oak', lanterns: true },
        { op: 'scatter', x: 0, y: 1, z: -2, radius: 18, count: 22, block: 'WildFlower' },
        { op: 'chest', x: 3, y: 1, z: 5, loot: [['StarCoin', 18], ['WoodenFishingRod', 1], ['IronIngot', 12], ['GoldenBread', 8]] },
        { op: 'sign', x: 0, y: 1, z: 8, lines: ['星象古港鎮', 'Starlight Harbor', '右側為海灣燈塔', '歡迎冒險者補給！'] },
        { op: 'waypoint', x: 0, y: 2, z: -2, name: '古港噴泉廣場', color: '#86fae8' },
        { op: 'waypoint', x: 24, y: 12, z: 18, name: '星輝燈塔', color: '#ffd86b' },
      ],
    },
  },
  {
    id: 'pyro_citadel',
    category: 'scenic',
    bosses: [],
    name: '熾核黑曜鍛造要塞',
    enName: 'Pyroclasm Obsidian Citadel',
    dim: 'pyroclasm',
    style: 'obsidian-fortress',
    desc: '坐落熔岩護城河之上的四方對稱黑曜石堡壘，含四大哨塔、鍛造大殿、溫泉庭園與礦車軌道。',
    enDesc: 'Symmetrical obsidian fortress ringed by a lava moat with four corner towers, great forge hall, hot-spring court, and rail line.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '熾核黑曜鍛造要塞',
      dim: 'pyroclasm',
      seedText: 'pyro-citadel-v1',
      mode: 'creative',
      time: 0.25,
      origin: [0, 48, 0],
      palette: {
        wall: 'ObsidianBrick',
        trim: 'BasaltHex',
        floor: 'PyroStone',
        glow: 'AmberBlock',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 32, depth: 8, clearH: 26, top: '$floor', fill: 'Obsidian', rim: '$wall' },
        { op: 'moat', x: 0, y: 0, z: 0, rx: 30, rz: 30, innerRadius: 21, depth: 3, liquid: 'Lava', rim: 'Obsidian' },
        // 四角城牆與對稱哨塔
        { op: 'mirror', axis: 'xz', cx: 0, cz: 0, ops: [
          { op: 'castle_wall', x1: -18, y: 1, z1: -18, x2: 0, z2: -18, height: 8, thickness: 3, wall: '$wall', trim: '$trim', gate: true },
          { op: 'castle_wall', x1: -18, y: 1, z1: -18, x2: -18, z2: 0, height: 8, thickness: 3, wall: '$wall', trim: '$trim', gate: true },
          { op: 'tower', x: -18, y: 1, z: -18, radius: 4, height: 18, wall: '$wall', trim: '$trim', roof: 'Obsidian', glow: '$glow', roofStyle: 'battlement' },
        ] },
        { op: 'bridge', x1: 0, y1: 1, z1: 31, x2: 0, y2: 1, z2: 18, width: 5, archHeight: 2, deck: '$trim', arch: '$wall', rail: 'BasaltPillar', pierDepth: 4 },
        // 中央黑曜鍛造大殿與星碑
        { op: 'box', x1: -9, y1: 1, z1: -9, x2: 9, y2: 10, z2: 9, wall: '$wall', floor: '$trim', roof: '$wall', corner: 'Obsidian', hollow: true },
        { op: 'pyramid', x: 0, y: 11, z: 0, radius: 10, height: 7, block: '$trim', hollow: false },
        { op: 'box', x1: -2, y1: 1, z1: 9, x2: 2, y2: 5, z2: 9, block: 'Air' },
        { op: 'portal_plaza', x: 0, y: 1, z: 0, radius: 6, floor: '$wall', trim: '$glow', pillar: 'BasaltPillar', glow: '$glow', center: 'monument' },
        // 東西側緋紅竹溫泉休憩角
        { op: 'pond', x: -12, y: 1, z: 12, rx: 3, rz: 3, depth: 1, liquid: 'HotSpring', rim: '$trim' },
        { op: 'tree', x: -14, y: 1, z: 9, species: 'bamboo' },
        { op: 'tree', x: 14, y: 1, z: 9, species: 'bamboo' },
        { op: 'rail_line', points: [[-16, 2, 13], [16, 2, 13]], base: '$trim' },
        { op: 'chest', x: 6, y: 2, z: 5, loot: [['PyriteIngot', 12], ['ObsidianBrick', 32], ['StarCoin', 28], ['Lantern', 8]] },
        { op: 'sign', x: 3, y: 2, z: 16, lines: ['熾核黑曜鍛造要塞', 'Pyroclasm Citadel', '慎防熔岩護城河', '殿內設有星界紀念碑'] },
        { op: 'waypoint', x: 0, y: 3, z: 0, name: '黑曜鍛造殿', color: '#ff967a' },
      ],
    },
  },
  {
    id: 'astral_sanctum',
    category: 'scenic',
    bosses: [],
    name: '星淵雙環觀星聖殿',
    enName: 'Astral Twin-Ring Sanctum',
    dim: 'astral_rift',
    style: 'astral-observatory',
    desc: '懸浮在紫霧星海上的對稱觀星聖殿，中央玻璃穹頂、四座晶柱尖塔與星光水池供垂釣星淵錦鯉。',
    enDesc: 'A levitating starlight observatory with a crystal dome, four radiating crystal spires, and glowing starlight pools.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '星淵雙環觀星聖殿',
      dim: 'astral_rift',
      seedText: 'astral-sanctum-v1',
      mode: 'creative',
      time: 0.65,
      origin: [0, 88, 0],
      palette: {
        stone: 'AstralStone',
        crystal: 'AstralCrystalBlock',
        brick: 'ObsidianBrick',
        glow: 'SeaLanternBlock',
      },
      ops: [
        { op: 'island', x: 0, y: 0, z: 0, rx: 24, rz: 24, depth: 18, top: '$stone', body: '$brick', crystals: true },
        { op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 13, floor: '$stone', trim: '$crystal', pillar: '$crystal', glow: '$glow', center: 'monument' },
        { op: 'dome', x: 0, y: 1, z: 0, radius: 11, block: 'Glass', hollow: true },
        // 四方輻射晶塔與連橋
        { op: 'radial', count: 4, cx: 0, cz: 0, ops: [
          { op: 'bridge', x1: 0, y1: 1, z1: 12, x2: 0, y2: 2, z2: 24, width: 3, archHeight: 2, deck: '$stone', arch: '$crystal', rail: 'BasaltPillar', pierDepth: 0 },
          { op: 'island', x: 0, y: 1, z: 27, rx: 7, rz: 7, depth: 9, top: '$stone', body: '$brick', crystals: true },
          { op: 'tower', x: 0, y: 2, z: 27, radius: 3, height: 14, wall: '$brick', trim: '$crystal', roof: '$crystal', glow: '$glow', roofStyle: 'spire' },
          { op: 'pond', x: 14, y: 0, z: 14, rx: 4, rz: 4, depth: 2, liquid: 'Water', rim: '$crystal' },
          { op: 'tree', x: 16, y: 1, z: 7, species: 'shroom' },
        ] },
        { op: 'sphere', x: 0, y: 22, z: 0, radius: 4, block: '$crystal', hollow: true },
        { op: 'sphere', x: 0, y: 22, z: 0, radius: 2, block: '$glow', hollow: false },
        { op: 'chest', x: 4, y: 1, z: 6, loot: [['AstraliteGem', 6], ['StarCoin', 35], ['GlowBait', 10], ['EnchantTable', 1]] },
        { op: 'sign', x: 0, y: 1, z: 14, lines: ['星淵雙環觀星聖殿', 'Astral Sanctum', '四角星光池可垂釣', '星淵錦鯉！'] },
        { op: 'waypoint', x: 0, y: 2, z: 0, name: '星淵聖殿穹頂', color: '#c496ff' },
      ],
    },
  },
  {
    id: 'sakura_onsen',
    category: 'scenic',
    bosses: [],
    name: '東方緋櫻溫泉山社',
    enName: 'Sakura Onsen Shrine',
    dim: 'overworld',
    style: 'eastern-shrine',
    desc: '隱身於櫻花與緋紅竹林之間的溫泉旅宿，含三層和風木塔、露天溫泉池、朱紅鳥居步道與迎客茶屋。',
    enDesc: 'A serene eastern hot-spring retreat nestled in cherry blossoms and crimson bamboo with a 3-tier pagoda and open-air bath.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '東方緋櫻溫泉山社',
      dim: 'overworld',
      seedText: 'sakura-onsen-v1',
      mode: 'creative',
      time: 0.10,
      origin: [0, 68, 0],
      palette: {
        wall: 'AetherStone',
        wood: 'CherryLog',
        roof: 'Bricks',
        stone: 'BasaltHex',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 28, depth: 6, clearH: 20, top: 'Grass', fill: 'Dirt', rim: '$stone' },
        { op: 'hill', x: -16, y: 0, z: -15, radius: 11, height: 8, top: 'Grass', body: 'Stone' },
        { op: 'hill', x: 16, y: 0, z: -15, radius: 11, height: 8, top: 'Grass', body: 'Stone' },
        // 中央溫泉大池與木拱橋
        { op: 'pond', x: 0, y: 0, z: 8, rx: 10, rz: 6, depth: 2, liquid: 'HotSpring', rim: '$stone' },
        { op: 'bridge', x1: -10, y1: 1, z1: 8, x2: 10, y2: 1, z2: 8, width: 3, archHeight: 3, deck: 'WoodSlab', arch: '$wood', rail: 'WoodFence', pierDepth: 2 },
        // 三層和風神塔與雙側茶屋
        { op: 'pagoda', x: 0, y: 0, z: -9, tiers: 3, radius: 5, wall: '$wall', pillar: '$wood', roof: '$roof', accent: 'AmberBlock' },
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'house', x: 15, y: 0, z: 6, w: 9, d: 7, stories: 1, floorH: 4, wall: 'Planks', trim: '$wood', foundation: '$stone', roof: 'WoodStairs', roofStyle: 'pagoda', facing: 'west', furnished: true },
          { op: 'tree', x: 12, y: 1, z: -4, species: 'cherry', lanterns: true },
          { op: 'tree', x: 18, y: 1, z: -7, species: 'bamboo' },
          { op: 'tree', x: 15, y: 1, z: -9, species: 'bamboo' },
        ] },
        // 入口鳥居
        { op: 'box', x1: -3, y1: 1, z1: 20, x2: -3, y2: 6, z2: 20, block: 'Bricks' },
        { op: 'box', x1: 3, y1: 1, z1: 20, x2: 3, y2: 6, z2: 20, block: 'Bricks' },
        { op: 'box', x1: -5, y1: 6, z1: 20, x2: 5, y2: 6, z2: 20, block: 'Bricks' },
        { op: 'box', x1: -4, y1: 4, z1: 20, x2: 4, y2: 4, z2: 20, block: 'ObsidianBrick' },
        { op: 'path', points: [[0, 0, 24], [0, 0, 15]], width: 3, block: 'StoneSlab', curb: '$stone', lanterns: true },
        { op: 'scatter', x: 0, y: 1, z: 0, radius: 22, count: 30, block: 'WildFlower' },
        { op: 'chest', x: 0, y: 1, z: -2, loot: [['GlowTeaLeaf', 10], ['SnowLotus', 4], ['StarCoin', 16], ['Lantern', 6]] },
        { op: 'sign', x: 3, y: 1, z: 18, lines: ['緋櫻溫泉山社', 'Sakura Onsen Shrine', '入池浸泡可回暖療癒', '靜賞落櫻與竹影'] },
        { op: 'waypoint', x: 0, y: 2, z: -9, name: '緋櫻溫泉山社', color: '#f2acc4' },
      ],
    },
  },
  {
    id: 'starlight_labyrinth',
    category: 'scenic',
    bosses: [],
    name: '失落星城迷宮試煉',
    enName: 'Lost Starlight Labyrinth',
    dim: 'overworld',
    style: 'ruins-labyrinth',
    desc: '對稱星象石牆迷宮，四周守護高塔與星光燈籠通道，通往中央附魔密室與試煉寶藏祭壇。',
    enDesc: 'Symmetrical ancient stone labyrinth with corner guardian towers, lantern corridors, and a glowing central sanctum.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '失落星城迷宮試煉',
      dim: 'overworld',
      seedText: 'starlight-labyrinth-v1',
      mode: 'creative',
      time: 0.72,
      origin: [0, 68, 0],
      palette: {
        wall: 'BasaltHex',
        trim: 'AetherStone',
        floor: 'DeepSlate',
        glow: 'SeaLanternBlock',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, w: 50, d: 50, depth: 5, clearH: 18, top: '$floor', fill: 'DeepSlate', rim: '$trim' },
        { op: 'mirror', axis: 'xz', cx: 0, cz: 0, ops: [
          { op: 'castle_wall', x1: -22, y: 1, z1: -22, x2: 0, z2: -22, height: 6, thickness: 2, wall: '$wall', trim: '$trim', gate: true },
          { op: 'castle_wall', x1: -22, y: 1, z1: -22, x2: -22, z2: 0, height: 6, thickness: 2, wall: '$wall', trim: '$trim', gate: true },
          { op: 'castle_wall', x1: -15, y: 1, z1: -15, x2: -4, z2: -15, height: 5, thickness: 2, wall: '$wall', trim: '$glow' },
          { op: 'castle_wall', x1: -15, y: 1, z1: -15, x2: -15, z2: -4, height: 5, thickness: 2, wall: '$wall', trim: '$trim' },
          { op: 'castle_wall', x1: -9, y: 1, z1: -9, x2: -9, z2: -3, height: 5, thickness: 2, wall: '$trim', trim: '$glow' },
          { op: 'tower', x: -22, y: 1, z: -22, radius: 3, height: 14, wall: '$wall', trim: '$trim', roof: 'ObsidianBrick', glow: '$glow', roofStyle: 'spire' },
          { op: 'tree', x: 18, y: 1, z: 18, species: 'shroom' },
        ] },
        { op: 'portal_plaza', x: 0, y: 1, z: 0, radius: 7, floor: '$floor', trim: '$trim', pillar: 'BasaltPillar', glow: '$glow', center: 'beacon' },
        { op: 'set', x: -2, y: 2, z: -2, block: 'EnchantTable' },
        { op: 'chest', x: 2, y: 2, z: -2, loot: [['Diamond', 6], ['StarCoin', 30], ['EnchantTable', 1], ['StarfruitCake', 3]] },
        { op: 'sign', x: 0, y: 2, z: 24, lines: ['失落星城迷宮', 'Starlight Labyrinth', '沿藍光尋回星碑核心', '中央設有密室寶箱'] },
        { op: 'waypoint', x: 0, y: 3, z: 0, name: '迷宮中央星碑', color: '#86fae8' },
      ],
    },
  },
  // ---- 4 座大型 Boss 地下城・要塞 ----
  {
    id: 'abyssal_crystal_catacombs',
    category: 'boss_dungeon',
    bosses: ['crystal_monarch', 'abyssal_leviathan'],
    name: '結晶深淵地下城',
    enName: 'Abyssal Crystal Catacombs',
    dim: 'overworld',
    style: 'boss-catacombs',
    desc: '深埋地底的多廳室雙王地城！穿越拱頂長廊、寶庫與鍛匠翼廳，討伐「結晶君王」與沉水洞窟中的「深淵利維坦」。',
    enDesc: 'A sprawling multi-chamber dual-boss catacomb housing the Crystal Monarch throne room and the submerged Abyssal Leviathan cavern.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '結晶深淵地下城',
      dim: 'overworld',
      seedText: 'abyssal-catacombs-v1',
      mode: 'survival',
      worldDifficulty: 'normal',
      time: 0.72,
      origin: [0, 38, 0],
      spawn: { x: 0, y: 39, z: 46, yaw: 0, pitch: -0.04 },
      starterArmor: {
        head: 'DiamondHelm',
        chest: 'DiamondChest',
        legs: 'DiamondGreaves',
        feet: 'DiamondBoots',
        acc1: 'StarlightLantern',
        acc2: 'AquaTalisman',
      },
      starterKit: [
        ['DiamondSword', 1],
        ['DiamondPickaxe', 1],
        ['RecurveBow', 1],
        ['Arrow', 48],
        ['VitalityElixir', 6],
        ['CaveSightElixir', 4],
        ['GoldenBread', 16],
        ['Torch', 32],
      ],
      palette: {
        wall: 'DeepSlate',
        floor: 'BasaltHex',
        ceil: 'ObsidianBrick',
        pillar: 'BasaltPillar',
        glow: 'SeaLanternBlock',
        crystal: 'GlowCrystal',
      },
      ops: [
        // 入口集結大廳
        { op: 'dungeon_room', x: 0, y: 0, z: 46, w: 17, h: 8, d: 13, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$glow', archDoors: ['n'], doorW: 5, doorH: 4, lights: true },
        { op: 'corridor', x1: 0, y1: 0, z1: 40, x2: 0, y2: 0, z2: 13, width: 5, height: 6, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 6, lights: true },
        // 中央水池圓廳
        { op: 'dungeon_room', x: 0, y: 0, z: 0, w: 27, h: 11, d: 27, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$crystal', archDoors: ['n', 's', 'e', 'w'], doorW: 5, doorH: 5, lights: true, pit: true, pitLiquid: 'Water' },
        { op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 5, floor: '$floor', trim: '$crystal', pillar: '$pillar', glow: '$glow', center: 'monument' },
        // 西翼秘寶庫
        { op: 'corridor', x1: -13, y1: 0, z1: 0, x2: -23, y2: 0, z2: 0, width: 5, height: 5, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 5, lights: true },
        { op: 'dungeon_room', x: -30, y: 0, z: 0, w: 15, h: 8, d: 15, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$glow', archDoors: ['e'], doorW: 5, doorH: 4, lights: true },
        { op: 'set', x: -32, y: 1, z: -3, block: 'EnchantTable' },
        { op: 'chest', x: -32, y: 1, z: 3, loot: [['Diamond', 8], ['StarCoin', 45], ['VitalityElixir', 4], ['RegenNectar', 3]] },
        // 東翼鍛匠補給廳
        { op: 'corridor', x1: 13, y1: 0, z1: 0, x2: 23, y2: 0, z2: 0, width: 5, height: 5, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 5, lights: true },
        { op: 'dungeon_room', x: 30, y: 0, z: 0, w: 15, h: 8, d: 15, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$crystal', archDoors: ['w'], doorW: 5, doorH: 4, lights: true },
        { op: 'set', x: 32, y: 1, z: -3, block: 'ArtisanBench' },
        { op: 'set', x: 32, y: 1, z: -1, block: 'Kiln' },
        { op: 'chest', x: 32, y: 1, z: 3, loot: [['IronIngot', 20], ['Arrow', 48], ['HeartyStew', 6], ['AetheriumIngot', 6]] },
        // 北向長廊 → 結晶君王王座廳
        { op: 'corridor', x1: 0, y1: 0, z1: -13, x2: 0, y2: 0, z2: -26, width: 5, height: 6, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$crystal', archEvery: 5, lights: true },
        { op: 'dungeon_room', x: 0, y: 0, z: -36, w: 25, h: 12, d: 21, wall: '$ceil', floor: '$floor', ceiling: '$ceil', pillar: '$crystal', trim: '$glow', archDoors: ['s', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        { op: 'boss_altar', x: 0, y: 1, z: -36, bossId: 'crystal_monarch', pedestal: true, ring: true, ringRadius: 5, base: '$ceil', pillar: '$crystal', glow: '$glow' },
        // 東北水下通道 → 深淵利維坦洞窟
        { op: 'corridor', x1: 12, y1: 0, z1: -36, x2: 23, y2: -3, z2: -36, width: 5, height: 6, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$glow', archEvery: 5, lights: true },
        { op: 'dungeon_room', x: 34, y: -3, z: -36, w: 23, h: 12, d: 23, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$glow', archDoors: ['w'], doorW: 5, doorH: 5, lights: true, pit: true, pitLiquid: 'Water' },
        { op: 'boss_altar', x: 34, y: -2, z: -36, bossId: 'abyssal_leviathan', pedestal: true, ring: true, ringRadius: 5, base: '$ceil', pillar: '$pillar', glow: '$glow' },
        // 西北遺物密室
        { op: 'corridor', x1: -12, y1: 0, z1: -36, x2: -23, y2: 0, z2: -36, width: 5, height: 5, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 5, lights: true },
        { op: 'dungeon_room', x: -30, y: 0, z: -36, w: 15, h: 8, d: 15, wall: '$ceil', floor: '$floor', ceiling: '$ceil', pillar: '$crystal', trim: '$glow', archDoors: ['e'], doorW: 5, doorH: 4, lights: true },
        { op: 'chest', x: -32, y: 1, z: -36, loot: [['AstraliteGem', 6], ['StarCoin', 60], ['StarfruitCake', 4], ['ResonanceGrapple', 1]] },
        // 入口補給與路標
        { op: 'chest', x: -5, y: 1, z: 48, loot: [['GoldenBread', 16], ['VitalityElixir', 4], ['Lantern', 8], ['StarCoin', 20]] },
        { op: 'sign', x: 3, y: 1, z: 43, lines: ['結晶深淵地下城', '雙首領討伐試煉', '北廳：結晶君王', '東北：深淵利維坦'] },
        { op: 'waypoint', x: 0, y: 2, z: 46, name: '深淵入口大廳', color: '#86fae8' },
        { op: 'waypoint', x: 0, y: 3, z: -36, name: '結晶君王王座', color: '#ff6b8b' },
        { op: 'waypoint', x: 34, y: 0, z: -36, name: '深淵利維坦窟', color: '#58b8ff' },
      ],
    },
  },
  {
    id: 'obsidian_forge_bastion',
    category: 'boss_dungeon',
    bosses: ['obsidian_colossus', 'ignis_forge_lord'],
    name: '黑曜熔爐雙王要塞',
    enName: 'Obsidian Forge Bastion',
    dim: 'pyroclasm',
    style: 'boss-fortress',
    desc: '坐落熔岩護城河之上的黑曜石雙王巨堡，內含溫泉冷卻池、鍛造工坊，迎戰「黑曜巨像」與「熾焰鍛主」。',
    enDesc: 'A colossal pyroclasm dual-boss fortress ringed by lava, complete with cooling hot springs, foundry wing, Obsidian Colossus, and Ignis Forge Lord.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '黑曜熔爐雙王要塞',
      dim: 'pyroclasm',
      seedText: 'obsidian-forge-bastion-v1',
      mode: 'survival',
      worldDifficulty: 'normal',
      time: 0.25,
      origin: [0, 48, 0],
      spawn: { x: 0, y: 49, z: 46, yaw: 0, pitch: -0.05 },
      starterArmor: {
        head: 'StarCrown',
        chest: 'DiamondChest',
        legs: 'DiamondGreaves',
        feet: 'DiamondBoots',
        acc1: 'StarlightLantern',
        acc2: 'AquaTalisman',
      },
      starterKit: [
        ['StarSword', 1],
        ['DiamondPickaxe', 1],
        ['RecurveBow', 1],
        ['Arrow', 48],
        ['VitalityElixir', 8],
        ['RegenNectar', 6],
        ['LotusElixir', 4],
        ['StarfruitCake', 8],
        ['GoldenBread', 16],
      ],
      palette: {
        wall: 'ObsidianBrick',
        trim: 'BasaltHex',
        floor: 'PyroStone',
        pillar: 'BasaltPillar',
        glow: 'AmberBlock',
      },
      ops: [
        // 基地平台與熔岩護城河
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 38, depth: 6, clearH: 24, top: '$floor', fill: 'Obsidian', rim: '$wall' },
        { op: 'moat', x: 0, y: 0, z: 0, rx: 36, rz: 36, innerRadius: 30, depth: 3, liquid: 'Lava', rim: 'Obsidian' },
        // 南側安全登陸台與跨熔岩大橋
        { op: 'flatten', x: 0, y: 0, z: 46, radius: 8, depth: 5, clearH: 14, top: '$trim', fill: 'Obsidian', rim: '$wall' },
        { op: 'bridge', x1: 0, y1: 1, z1: 42, x2: 0, y2: 1, z2: 29, width: 5, archHeight: 2, deck: '$trim', arch: '$wall', rail: '$pillar', pierDepth: 4 },
        // 南城門樓與四角對稱城牆哨塔
        { op: 'gatehouse', x: 0, y: 1, z: 27, w: 15, h: 13, d: 9, gateW: 5, gateH: 5, wall: '$trim', trim: '$glow', roof: 'Obsidian', facing: 'south', portcullis: true },
        { op: 'mirror', axis: 'xz', cx: 0, cz: 0, ops: [
          { op: 'castle_wall', x1: -26, y: 1, z1: -26, x2: -8, z2: -26, height: 8, thickness: 3, wall: '$wall', trim: '$trim' },
          { op: 'castle_wall', x1: -26, y: 1, z1: -26, x2: -26, z2: -8, height: 8, thickness: 3, wall: '$wall', trim: '$trim' },
          { op: 'tower', x: -26, y: 1, z: -26, radius: 4, height: 18, wall: '$wall', trim: '$trim', roof: 'Obsidian', glow: '$glow', roofStyle: 'battlement' },
        ] },
        // 中央戰備大廳
        { op: 'corridor', x1: 0, y1: 1, z1: 23, x2: 0, y2: 1, z2: 12, width: 5, height: 6, wall: '$wall', floor: '$trim', ceiling: '$wall', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: 0, y: 1, z: 4, w: 19, h: 10, d: 17, wall: '$wall', floor: '$trim', ceiling: '$wall', pillar: '$pillar', trim: '$glow', archDoors: ['n', 's', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        // 西翼：黑曜巨像角鬥廳
        { op: 'corridor', x1: -9, y1: 1, z1: 4, x2: -13, y2: 1, z2: 4, width: 5, height: 6, wall: '$wall', floor: '$trim', ceiling: '$wall', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: -22, y: 1, z: 4, w: 19, h: 11, d: 19, wall: '$wall', floor: '$trim', ceiling: '$wall', pillar: '$pillar', trim: '$glow', archDoors: ['e'], doorW: 5, doorH: 5, lights: true, pit: true, pitLiquid: 'Lava' },
        { op: 'boss_altar', x: -22, y: 2, z: 4, bossId: 'obsidian_colossus', pedestal: true, ring: true, ringRadius: 4, base: '$wall', pillar: '$pillar', glow: '$glow' },
        // 東翼：熾核鍛造工坊
        { op: 'corridor', x1: 9, y1: 1, z1: 4, x2: 13, y2: 1, z2: 4, width: 5, height: 6, wall: '$wall', floor: '$trim', ceiling: '$wall', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: 22, y: 1, z: 4, w: 19, h: 10, d: 19, wall: '$wall', floor: '$trim', ceiling: '$wall', pillar: '$pillar', trim: '$glow', archDoors: ['w'], doorW: 5, doorH: 5, lights: true },
        { op: 'set', x: 26, y: 2, z: -2, block: 'Kiln' },
        { op: 'set', x: 26, y: 2, z: 0, block: 'ArtisanBench' },
        { op: 'rail_line', points: [[16, 2, 9], [28, 2, 9]], base: '$trim' },
        { op: 'chest', x: 26, y: 2, z: 4, loot: [['PyriteIngot', 16], ['AetheriumIngot', 8], ['StarCoin', 55], ['LotusElixir', 4]] },
        // 北殿：熾焰鍛主大殿（附四角溫泉冷卻池）
        { op: 'corridor', x1: 0, y1: 1, z1: -4, x2: 0, y2: 1, z2: -12, width: 5, height: 6, wall: '$wall', floor: '$trim', ceiling: '$wall', trim: '$glow', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: 0, y: 1, z: -22, w: 25, h: 13, d: 21, wall: '$wall', floor: '$trim', ceiling: '$wall', pillar: '$pillar', trim: '$glow', archDoors: ['s'], doorW: 5, doorH: 5, lights: true },
        { op: 'pond', x: -8, y: 1, z: -16, rx: 2, rz: 2, depth: 1, liquid: 'HotSpring', rim: '$wall' },
        { op: 'pond', x: 8, y: 1, z: -16, rx: 2, rz: 2, depth: 1, liquid: 'HotSpring', rim: '$wall' },
        { op: 'pond', x: -8, y: 1, z: -28, rx: 2, rz: 2, depth: 1, liquid: 'HotSpring', rim: '$wall' },
        { op: 'pond', x: 8, y: 1, z: -28, rx: 2, rz: 2, depth: 1, liquid: 'HotSpring', rim: '$wall' },
        { op: 'boss_altar', x: 0, y: 2, z: -22, bossId: 'ignis_forge_lord', pedestal: true, ring: true, ringRadius: 5, base: '$wall', pillar: '$pillar', glow: '$glow' },
        // 入口補給箱、告示與路標
        { op: 'chest', x: -4, y: 1, z: 45, loot: [['LotusElixir', 6], ['VitalityElixir', 6], ['GoldenBread', 12], ['StarCoin', 30]] },
        { op: 'sign', x: 4, y: 1, z: 44, lines: ['黑曜熔爐雙王要塞', '西翼：黑曜巨像', '北殿：熾焰鍛主', '四角設溫泉冷卻池'] },
        { op: 'waypoint', x: 0, y: 2, z: 46, name: '熔爐橋頭堡', color: '#ff967a' },
        { op: 'waypoint', x: -22, y: 4, z: 4, name: '黑曜巨像廳', color: '#ff6b6b' },
        { op: 'waypoint', x: 0, y: 4, z: -22, name: '熾焰鍛主殿', color: '#ffaa44' },
      ],
    },
  },
  {
    id: 'aether_storm_colosseum',
    category: 'boss_dungeon',
    bosses: ['aether_archon'],
    name: '天穹雷暴競技場',
    enName: 'Aether Storm Colosseum',
    dim: 'aetheris',
    style: 'sky-colosseum',
    desc: '懸浮在浮界雲海之上的巨型階梯圓形競技場，雙翼晶塔拱橋包夾中央「天穹執政官」祭壇。',
    enDesc: 'A grand tiered sky colosseum floating above the clouds, flanked by twin crystal shrine islands guarding the Aether Archon.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '天穹雷暴競技場',
      dim: 'aetheris',
      seedText: 'aether-storm-colosseum-v1',
      mode: 'survival',
      worldDifficulty: 'normal',
      time: 0.14,
      origin: [0, 88, 0],
      spawn: { x: 0, y: 89, z: 46, yaw: 0, pitch: -0.05 },
      starterArmor: {
        head: 'StarCrown',
        chest: 'StarArmor',
        legs: 'StarGreaves',
        feet: 'StarBoots',
        acc1: 'StarlightLantern',
        acc2: 'AquaTalisman',
      },
      starterKit: [
        ['StarSword', 1],
        ['ResonanceStaff', 1],
        ['RecurveBow', 1],
        ['Arrow', 64],
        ['HorizonGlider', 1],
        ['FeatherDew', 6],
        ['VitalityElixir', 6],
        ['StarfruitCake', 8],
      ],
      palette: {
        wall: 'AetherStone',
        trim: 'BasaltPillar',
        roof: 'ObsidianBrick',
        glow: 'SeaLanternBlock',
        ground: 'AetherGrass',
      },
      ops: [
        // 南側登陸浮島與門樓
        { op: 'island', x: 0, y: 0, z: 46, rx: 11, rz: 9, depth: 10, clearH: 14, top: '$ground', body: '$wall', crystals: true },
        { op: 'gatehouse', x: 0, y: 0, z: 38, w: 13, h: 11, d: 7, gateW: 5, gateH: 5, wall: '$wall', trim: '$trim', roof: '$roof', facing: 'south', portcullis: false },
        { op: 'bridge', x1: 0, y1: 1, z1: 35, x2: 0, y2: 1, z2: 22, width: 5, archHeight: 2, deck: '$wall', arch: '$trim', rail: 'WoodFence', pierDepth: 0 },
        // 中央競技場浮島與階梯看台
        { op: 'island', x: 0, y: 0, z: 0, rx: 26, rz: 26, depth: 15, clearH: 14, top: '$wall', body: 'BasaltHex', crystals: true, waterfall: true },
        { op: 'cylinder', x: 0, y: 1, z: 0, radius: 24, height: 3, block: '$wall', hollow: true },
        { op: 'cylinder', x: 0, y: 4, z: 0, radius: 22, height: 3, block: '$wall', hollow: true },
        { op: 'cylinder', x: 0, y: 7, z: 0, radius: 20, height: 3, block: '$trim', hollow: true },
        // 清理南側入園拱口
        { op: 'box', x1: -3, y1: 1, z1: 18, x2: 3, y2: 9, z2: 25, block: 'Air' },
        // 四方浮空尖塔
        { op: 'radial', count: 4, cx: 0, cz: 0, ops: [
          { op: 'tower', x: 0, y: 1, z: -22, radius: 3, height: 18, wall: '$wall', trim: '$trim', roof: '$roof', glow: '$glow', roofStyle: 'spire' },
        ] },
        // 東西衛星聖殿
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'island', x: 35, y: 1, z: 0, rx: 9, rz: 9, depth: 9, clearH: 14, top: '$ground', body: '$wall', crystals: true },
          { op: 'bridge', x1: 23, y1: 1, z1: 0, x2: 29, y2: 2, z2: 0, width: 3, archHeight: 2, deck: '$wall', arch: '$trim', rail: 'WoodFence', pierDepth: 0 },
          { op: 'box', x1: 18, y1: 1, z1: -2, x2: 25, y2: 8, z2: 2, block: 'Air' },
          { op: 'tower', x: 35, y: 2, z: 0, radius: 3, height: 13, wall: '$wall', trim: '$trim', roof: '$roof', glow: '$glow', roofStyle: 'dome' },
        ] },
        // 競技場中央天穹執政官祭壇
        { op: 'boss_altar', x: 0, y: 1, z: 0, bossId: 'aether_archon', pedestal: true, ring: true, ringRadius: 6, base: '$wall', pillar: '$trim', glow: '$glow' },
        // 空中光環
        { op: 'sphere', x: 0, y: 24, z: 0, radius: 4, block: '$glow', hollow: true },
        { op: 'chest', x: 35, y: 2, z: 5, loot: [['AetheriumIngot', 16], ['ResonanceGrapple', 1], ['StarCoin', 50], ['FeatherDew', 4]] },
        { op: 'chest', x: -5, y: 1, z: 46, loot: [['HorizonGlider', 1], ['FeatherDew', 4], ['VitalityElixir', 4], ['GoldenBread', 12]] },
        { op: 'sign', x: 3, y: 1, z: 44, lines: ['天穹雷暴競技場', 'Aether Colosseum', '前方挑戰：天穹執政官', '善用滑翔翼與羽毛露！'] },
        { op: 'waypoint', x: 0, y: 2, z: 46, name: '天穹登陸港', color: '#86fae8' },
        { op: 'waypoint', x: 0, y: 3, z: 0, name: '天穹執政官壇', color: '#ffd86b' },
      ],
    },
  },
  {
    id: 'astral_weaver_citadel',
    category: 'boss_dungeon',
    bosses: ['astral_weaver'],
    name: '星淵織夢者之城',
    enName: 'Astral Weaver Citadel',
    dim: 'astral_rift',
    style: 'astral-boss-citadel',
    desc: '懸於紫霧星淵的對稱星晶堡壘，沿星光長橋穿越玻璃穹頂聖殿，挑戰終焉首領「星淵織夢者」。',
    enDesc: 'A dramatic starlight void citadel featuring a south arrival gate, vaulted crystal dome, north library pagoda, and the Astral Weaver altar.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '星淵織夢者之城',
      dim: 'astral_rift',
      seedText: 'astral-weaver-citadel-v1',
      mode: 'survival',
      worldDifficulty: 'normal',
      time: 0.65,
      origin: [0, 88, 0],
      spawn: { x: 0, y: 89, z: 48, yaw: 0, pitch: -0.05 },
      starterArmor: {
        head: 'StarCrown',
        chest: 'StarArmor',
        legs: 'StarGreaves',
        feet: 'StarBoots',
        acc1: 'StarlightLantern',
        acc2: 'AquaTalisman',
      },
      starterKit: [
        ['StarSword', 1],
        ['StarPickaxe', 1],
        ['ResonanceStaff', 1],
        ['FrostCrystalOrb', 1],
        ['HorizonGlider', 1],
        ['RegenNectar', 6],
        ['VitalityElixir', 8],
        ['StarfruitCake', 10],
      ],
      palette: {
        stone: 'AstralStone',
        crystal: 'AstralCrystalBlock',
        brick: 'ObsidianBrick',
        glow: 'SeaLanternBlock',
      },
      ops: [
        // 南側星門迎賓島
        { op: 'island', x: 0, y: 0, z: 48, rx: 11, rz: 9, depth: 10, clearH: 16, top: '$stone', body: '$brick', crystals: true },
        { op: 'gatehouse', x: 0, y: 0, z: 40, w: 13, h: 12, d: 7, gateW: 5, gateH: 5, wall: '$brick', trim: '$crystal', roof: '$crystal', facing: 'south', portcullis: false },
        { op: 'bridge', x1: 0, y1: 1, z1: 37, x2: 0, y2: 1, z2: 20, width: 5, archHeight: 3, deck: '$stone', arch: '$crystal', rail: 'BasaltPillar', pierDepth: 0 },
        // 中央星晶主城浮島與穹頂
        { op: 'island', x: 0, y: 0, z: 0, rx: 22, rz: 22, depth: 16, clearH: 16, top: '$stone', body: '$brick', crystals: true },
        { op: 'dome', x: 0, y: 1, z: 0, radius: 13, block: 'Glass', hollow: true },
        { op: 'box', x1: -3, y1: 1, z1: 10, x2: 3, y2: 6, z2: 15, block: 'Air' },
        { op: 'box', x1: -3, y1: 1, z1: -15, x2: 3, y2: 6, z2: -10, block: 'Air' },
        { op: 'boss_altar', x: 0, y: 1, z: -2, bossId: 'astral_weaver', pedestal: true, ring: true, ringRadius: 5, base: '$brick', pillar: '$crystal', glow: '$glow' },
        // 東西衛星晶塔浮島
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'island', x: 31, y: 1, z: 0, rx: 8, rz: 8, depth: 10, clearH: 16, top: '$stone', body: '$brick', crystals: true },
          { op: 'bridge', x1: 20, y1: 1, z1: 0, x2: 25, y2: 2, z2: 0, width: 3, archHeight: 2, deck: '$stone', arch: '$crystal', rail: 'BasaltPillar', pierDepth: 0 },
          { op: 'tower', x: 31, y: 2, z: 0, radius: 3, height: 16, wall: '$brick', trim: '$crystal', roof: '$crystal', glow: '$glow', roofStyle: 'spire' },
          { op: 'tree', x: 14, y: 1, z: 12, species: 'shroom' },
        ] },
        // 北側星淵書庫浮島與寶塔
        { op: 'bridge', x1: 0, y1: 1, z1: -20, x2: 0, y2: 2, z2: -28, width: 4, archHeight: 2, deck: '$stone', arch: '$crystal', rail: 'BasaltPillar', pierDepth: 0 },
        { op: 'island', x: 0, y: 1, z: -34, rx: 11, rz: 11, depth: 11, clearH: 16, top: '$stone', body: '$brick', crystals: true },
        { op: 'pagoda', x: 0, y: 2, z: -34, tiers: 3, radius: 5, wall: '$brick', pillar: '$crystal', roof: '$crystal', accent: '$glow' },
        // 空中懸浮星核
        { op: 'sphere', x: 0, y: 22, z: 0, radius: 4, block: '$crystal', hollow: true },
        { op: 'sphere', x: 0, y: 22, z: 0, radius: 2, block: '$glow', hollow: false },
        { op: 'chest', x: 5, y: 2, z: -34, loot: [['AstraliteGem', 12], ['StarCoin', 80], ['EnchantTable', 1], ['StarfruitCake', 6]] },
        { op: 'chest', x: -5, y: 1, z: 48, loot: [['VitalityElixir', 6], ['RegenNectar', 4], ['GlowBait', 12], ['StarCoin', 30]] },
        { op: 'sign', x: 3, y: 1, z: 45, lines: ['星淵織夢者之城', 'Astral Weaver Citadel', '前方挑戰：星淵織夢者', '北島藏有星界書庫'] },
        { op: 'waypoint', x: 0, y: 2, z: 48, name: '星淵城南門', color: '#c496ff' },
        { op: 'waypoint', x: 0, y: 3, z: -2, name: '織夢者星壇', color: '#ff6bd6' },
      ],
    },
  },
  // ---- 2 座大型無 Boss 地下城・要塞 ----
  {
    id: 'ironcrown_grand_fortress',
    category: 'dungeon',
    bosses: [],
    name: '鐵冠王朝巨型石堡',
    enName: 'Ironcrown Grand Fortress',
    dim: 'overworld',
    style: 'grand-castle',
    desc: '純探索與角色扮演的無 Boss 巨型中世紀石堡，含護城河、城門樓、四座角樓、雙層王座堡壘、軍營與後花園。',
    enDesc: 'A grand boss-free medieval fortress with a water moat, gatehouse, four bastion towers, two-story royal keep, barracks, and courtyard garden.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '鐵冠王朝巨型石堡',
      dim: 'overworld',
      seedText: 'ironcrown-fortress-v1',
      mode: 'creative',
      time: 0.14,
      origin: [0, 68, 0],
      spawn: { x: 0, y: 69, z: 46, yaw: 0, pitch: -0.04 },
      palette: {
        wall: 'Cobblestone',
        trim: 'BasaltHex',
        pillar: 'BasaltPillar',
        roof: 'ObsidianBrick',
        stone: 'AetherStone',
      },
      ops: [
        // 堡壘基地與護城河
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 40, depth: 6, clearH: 26, top: 'Grass', fill: 'Dirt', rim: '$trim' },
        { op: 'moat', x: 0, y: 0, z: 0, rx: 38, rz: 38, innerRadius: 31, depth: 3, liquid: 'Water', rim: '$wall' },
        { op: 'flatten', x: 0, y: 0, z: 46, radius: 7, depth: 5, clearH: 14, top: 'Grass', fill: 'Dirt', rim: '$wall' },
        { op: 'bridge', x1: 0, y1: 1, z1: 42, x2: 0, y2: 1, z2: 29, width: 5, archHeight: 2, deck: 'Planks', arch: '$trim', rail: 'WoodFence', pierDepth: 4 },
        // 南門樓與四方外城牆、四角哨塔
        { op: 'gatehouse', x: 0, y: 1, z: 27, w: 15, h: 14, d: 9, gateW: 5, gateH: 5, wall: '$trim', trim: '$stone', roof: '$roof', facing: 'south', portcullis: true },
        { op: 'mirror', axis: 'xz', cx: 0, cz: 0, ops: [
          { op: 'castle_wall', x1: -27, y: 1, z1: -27, x2: -8, z2: -27, height: 8, thickness: 3, wall: '$wall', trim: '$trim' },
          { op: 'castle_wall', x1: -27, y: 1, z1: -27, x2: -27, z2: -8, height: 8, thickness: 3, wall: '$wall', trim: '$trim' },
          { op: 'tower', x: -27, y: 1, z: -27, radius: 4, height: 22, wall: '$trim', trim: '$stone', roof: '$roof', glow: 'Lantern', roofStyle: 'battlement' },
        ] },
        // 中庭道路與噴泉廣場
        { op: 'path', points: [[0, 0, 23], [0, 0, 0]], width: 4, block: '$wall', curb: 'StoneSlab', lanterns: true },
        { op: 'portal_plaza', x: 0, y: 0, z: 8, radius: 6, floor: '$stone', trim: '$trim', pillar: '$pillar', glow: 'SeaLanternBlock', center: 'fountain' },
        // 雙側軍營與工坊
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'house', x: 17, y: 0, z: 12, w: 11, d: 8, stories: 2, floorH: 4, wall: 'Planks', trim: 'SpruceLog', foundation: '$wall', roof: 'WoodStairs', roofStyle: 'gable', facing: 'west', furnished: true },
        ] },
        // 東側鍛造場與西側櫻花庭園
        { op: 'house', x: 17, y: 0, z: -9, w: 10, d: 8, stories: 1, floorH: 4, wall: '$wall', trim: '$trim', foundation: '$trim', roof: 'StoneStairs', roofStyle: 'hip', facing: 'west', furnished: true },
        { op: 'pond', x: -17, y: 0, z: -9, rx: 5, rz: 4, depth: 2, liquid: 'Water', rim: '$stone' },
        { op: 'tree', x: -21, y: 1, z: -14, species: 'cherry', lanterns: true },
        { op: 'tree', x: -12, y: 1, z: -15, species: 'oak', lanterns: true },
        { op: 'rail_line', points: [[-20, 1, 20], [20, 1, 20]], base: '$wall' },
        // 主堡王座廳與二樓圖書廊道（無 Boss）
        { op: 'dungeon_room', x: 0, y: 0, z: -11, w: 21, h: 9, d: 19, wall: '$trim', floor: '$stone', ceiling: '$roof', pillar: '$pillar', trim: 'SeaLanternBlock', archDoors: ['s', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        { op: 'dungeon_room', x: 0, y: 9, z: -11, w: 17, h: 8, d: 15, wall: '$stone', floor: 'Planks', ceiling: '$roof', pillar: '$pillar', trim: 'AmberBlock', archDoors: ['s'], doorW: 3, doorH: 4, lights: true },
        { op: 'tower', x: 0, y: 17, z: -11, radius: 4, height: 14, wall: '$stone', trim: '$trim', roof: '$roof', glow: 'SeaLanternBlock', roofStyle: 'spire' },
        { op: 'set', x: -5, y: 10, z: -14, block: 'EnchantTable' },
        { op: 'chest', x: 5, y: 1, z: -14, loot: [['Diamond', 12], ['IronIngot', 32], ['StarCoin', 50], ['Minecart', 2]] },
        { op: 'chest', x: -5, y: 1, z: -14, loot: [['StarfruitCake', 6], ['EnchantTable', 1], ['Lantern', 16], ['GoldenBread', 16]] },
        { op: 'sign', x: 3, y: 1, z: 44, lines: ['鐵冠王朝巨型石堡', '無首領・自由探索堡壘', '含王座廳、軍營、庭園', '祝建築與冒險愉快！'] },
        { op: 'waypoint', x: 0, y: 2, z: 46, name: '鐵冠堡吊橋', color: '#f3d28f' },
        { op: 'waypoint', x: 0, y: 2, z: -11, name: '王朝王座廳', color: '#86fae8' },
      ],
    },
  },
  {
    id: 'sunken_echo_undercity',
    category: 'dungeon',
    bosses: [],
    name: '幽谷迴響地下古城',
    enName: 'Sunken Echo Undercity',
    dim: 'overworld',
    style: 'boss-free-undercity',
    desc: '宏偉的純探索地下古城（無 Boss），由迴響市集大廳、地下水庫釣場、鍛匠工坊、北側星碑書庫與礦車軌道串聯。',
    enDesc: 'An atmospheric boss-free subterranean ancient city featuring a vaulted echo market, flooded fishing cistern, foundry, rail avenue, and archive hall.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '幽谷迴響地下古城',
      dim: 'overworld',
      seedText: 'sunken-echo-undercity-v1',
      mode: 'survival',
      worldDifficulty: 'normal',
      time: 0.72,
      origin: [0, 40, 0],
      spawn: { x: 0, y: 41, z: 38, yaw: 0, pitch: -0.04 },
      starterArmor: {
        head: 'DiamondHelm',
        chest: 'DiamondChest',
        legs: 'DiamondGreaves',
        feet: 'DiamondBoots',
        acc1: 'StarlightLantern',
        acc2: 'AquaTalisman',
      },
      starterKit: [
        ['DiamondPickaxe', 1],
        ['WoodenFishingRod', 1],
        ['GlowBait', 16],
        ['CaveSightElixir', 4],
        ['GoldenBread', 16],
        ['Torch', 32],
        ['Minecart', 2],
      ],
      palette: {
        wall: 'DeepSlate',
        floor: 'BasaltHex',
        ceil: 'ObsidianBrick',
        pillar: 'BasaltPillar',
        glow: 'SeaLanternBlock',
        accent: 'GlowCrystal',
      },
      ops: [
        // 入口大廳與礦車大道
        { op: 'dungeon_room', x: 0, y: 0, z: 38, w: 15, h: 8, d: 13, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$glow', archDoors: ['n'], doorW: 5, doorH: 4, lights: true },
        { op: 'corridor', x1: 0, y1: 0, z1: 32, x2: 0, y2: 0, z2: 13, width: 7, height: 7, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 6, lights: true },
        { op: 'rail_line', points: [[2, 1, 33], [2, 1, 13]], base: '$floor' },
        // 中央迴響市集大廳
        { op: 'dungeon_room', x: 0, y: 0, z: 0, w: 29, h: 12, d: 27, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$accent', archDoors: ['n', 's', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        { op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 6, floor: '$floor', trim: '$accent', pillar: '$pillar', glow: '$glow', center: 'fountain' },
        { op: 'tree', x: -9, y: 1, z: 8, species: 'shroom' },
        { op: 'tree', x: 9, y: 1, z: 8, species: 'shroom' },
        // 北向星碑書庫廳
        { op: 'corridor', x1: 0, y1: 0, z1: -13, x2: 0, y2: 0, z2: -21, width: 5, height: 6, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: 0, y: 0, z: -29, w: 21, h: 10, d: 17, wall: '$ceil', floor: '$floor', ceiling: '$ceil', pillar: '$accent', trim: '$glow', archDoors: ['s'], doorW: 5, doorH: 5, lights: true },
        { op: 'set', x: -4, y: 1, z: -32, block: 'EnchantTable' },
        { op: 'set', x: 0, y: 1, z: -32, block: 'StarMonument' },
        { op: 'chest', x: 4, y: 1, z: -32, loot: [['AstraliteGem', 4], ['StarCoin', 45], ['EnchantTable', 1], ['StarfruitCake', 4]] },
        // 西翼沉水蓄水池（釣魚點）
        { op: 'corridor', x1: -14, y1: 0, z1: 0, x2: -21, y2: 0, z2: 0, width: 5, height: 6, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: -29, y: 0, z: 0, w: 17, h: 9, d: 19, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: '$glow', archDoors: ['e', 'n'], doorW: 5, doorH: 4, lights: true, pit: true, pitLiquid: 'Water' },
        { op: 'chest', x: -34, y: 1, z: 6, loot: [['WoodenFishingRod', 1], ['GlowBait', 16], ['StarCoin', 30], ['GoldenBread', 10]] },
        // 西北遺物儲藏室
        { op: 'corridor', x1: -29, y1: 0, z1: -9, x2: -29, y2: 0, z2: -17, width: 5, height: 5, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: -29, y: 0, z: -24, w: 15, h: 8, d: 15, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$accent', trim: '$glow', archDoors: ['s'], doorW: 5, doorH: 4, lights: true },
        { op: 'chest', x: -29, y: 1, z: -27, loot: [['Diamond', 8], ['AetheriumIngot', 6], ['CaveSightElixir', 4], ['StarCoin', 40]] },
        // 東翼鍛匠溫泉工坊
        { op: 'corridor', x1: 14, y1: 0, z1: 0, x2: 21, y2: 0, z2: 0, width: 5, height: 6, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: 29, y: 0, z: 0, w: 17, h: 9, d: 19, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: 'AmberBlock', archDoors: ['w', 'n'], doorW: 5, doorH: 4, lights: true },
        { op: 'pond', x: 33, y: 0, z: 5, rx: 2, rz: 2, depth: 1, liquid: 'HotSpring', rim: '$wall' },
        { op: 'set', x: 33, y: 1, z: -5, block: 'Kiln' },
        { op: 'set', x: 33, y: 1, z: -3, block: 'ArtisanBench' },
        { op: 'chest', x: 25, y: 1, z: -6, loot: [['IronIngot', 24], ['PyriteIngot', 12], ['HeartyStew', 8], ['Lantern', 16]] },
        // 東北礦藏庫房
        { op: 'corridor', x1: 29, y1: 0, z1: -9, x2: 29, y2: 0, z2: -17, width: 5, height: 5, wall: '$wall', floor: '$floor', ceiling: '$ceil', trim: '$pillar', archEvery: 4, lights: true },
        { op: 'dungeon_room', x: 29, y: 0, z: -24, w: 15, h: 8, d: 15, wall: '$wall', floor: '$floor', ceiling: '$ceil', pillar: '$pillar', trim: 'AmberBlock', archDoors: ['s'], doorW: 5, doorH: 4, lights: true },
        { op: 'chest', x: 29, y: 1, z: -27, loot: [['Diamond', 6], ['IronIngot', 20], ['Minecart', 2], ['StarCoin', 35]] },
        // 入口告示與路標
        { op: 'sign', x: -3, y: 1, z: 35, lines: ['幽谷迴響地下古城', '無首領・純探索遺跡', '西翼蓄水池可垂釣', '東翼設溫泉與工坊'] },
        { op: 'waypoint', x: 0, y: 2, z: 38, name: '迴響古城入口', color: '#86fae8' },
        { op: 'waypoint', x: 0, y: 2, z: 0, name: '迴響市集大廳', color: '#c496ff' },
        { op: 'waypoint', x: -29, y: 2, z: 0, name: '沉水蓄水池', color: '#58b8ff' },
      ],
    },
  },
  // ---- v3.8.0 新增 6 座跨維度地下城／副本／建築／景觀 ----
  {
    id: 'emerald_vine_temple',
    category: 'boss_dungeon',
    bosses: ['sylvan_heartwarden'],
    name: '翡翠藤心神廟',
    enName: 'Emerald Heartwarden Temple',
    dim: 'overworld',
    style: 'jungle-boss-temple',
    desc: '隱沒於翠林與竹海中的階梯神廟副本，護水壕、門樓與拱橋引向內殿，討伐第 7 位首領「古林樹心巨像」。',
    enDesc: 'An overgrown stepped forest temple ringed by a moat, gatehouse, and bamboo groves housing the Sylvan Heartwarden boss sanctum.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '翡翠藤心神廟',
      dim: 'overworld',
      seedText: 'emerald-vine-temple-v1',
      mode: 'survival',
      worldDifficulty: 'normal',
      time: 0.14,
      origin: [0, 68, 0],
      spawn: { x: 0, y: 69, z: 42, yaw: 0, pitch: -0.04 },
      starterArmor: {
        head: 'DiamondHelm',
        chest: 'DiamondChest',
        legs: 'DiamondGreaves',
        feet: 'DiamondBoots',
        acc1: 'StarlightLantern',
        acc2: 'AquaTalisman',
      },
      starterKit: [
        ['DiamondSword', 1],
        ['DiamondPickaxe', 1],
        ['RecurveBow', 1],
        ['Arrow', 48],
        ['VitalityElixir', 6],
        ['RegenNectar', 4],
        ['GoldenBread', 16],
        ['Torch', 32],
      ],
      palette: {
        wall: 'Cobblestone',
        trim: 'BasaltHex',
        pillar: 'Log',
        roof: 'WoodSlab',
        glow: 'GlowCrystal',
        accent: 'AmberBlock',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 38, depth: 6, clearH: 24, top: 'Grass', fill: 'Dirt', rim: '$wall' },
        { op: 'moat', x: 0, y: 0, z: 0, rx: 35, rz: 35, innerRadius: 28, depth: 2, liquid: 'Water', rim: '$wall' },
        { op: 'flatten', x: 0, y: 0, z: 42, radius: 8, depth: 5, clearH: 14, top: 'Grass', fill: 'Dirt', rim: '$wall' },
        { op: 'bridge', x1: 0, y1: 1, z1: 37, x2: 0, y2: 1, z2: 26, width: 5, archHeight: 2, deck: 'WoodSlab', arch: '$wall', rail: 'WoodFence', pierDepth: 3 },
        { op: 'gatehouse', x: 0, y: 1, z: 24, w: 15, h: 12, d: 9, gateW: 5, gateH: 5, wall: '$wall', trim: '$pillar', roof: '$trim', facing: 'south', portcullis: false },
        { op: 'path', points: [[0, 0, 20], [0, 0, 5]], width: 4, block: '$wall', curb: '$trim', lanterns: true },
        // 神廟本體（內殿 23x11x21 + 外層階梯神壇）
        { op: 'dungeon_room', x: 0, y: 0, z: -8, w: 23, h: 11, d: 21, wall: '$wall', floor: 'Planks', ceiling: '$trim', pillar: '$pillar', trim: '$glow', archDoors: ['s', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        { op: 'pyramid', x: 0, y: 11, z: -8, radius: 11, height: 8, block: '$trim', hollow: false },
        { op: 'box', x1: -2, y1: 11, z1: -10, x2: 2, y2: 12, z2: -6, block: 'Glass' },
        { op: 'boss_altar', x: 0, y: 1, z: -8, bossId: 'sylvan_heartwarden', pedestal: true, ring: true, ringRadius: 5, base: '$trim', pillar: '$pillar', glow: '$glow' },
        // 雙側竹櫻庭園與補給亭
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'pond', x: 18, y: 0, z: 10, rx: 4, rz: 4, depth: 2, liquid: 'Water', rim: '$wall' },
          { op: 'tree', x: 18, y: 1, z: 18, species: 'cherry', lanterns: true },
          { op: 'tree', x: 21, y: 1, z: -4, species: 'bamboo' },
          { op: 'tree', x: 18, y: 1, z: -12, species: 'oak', lanterns: true },
          { op: 'tower', x: 21, y: 0, z: 20, radius: 3, height: 13, wall: '$wall', trim: '$pillar', roof: '$trim', glow: '$glow', roofStyle: 'spire' },
        ] },
        { op: 'scatter', x: 0, y: 1, z: 6, radius: 22, count: 32, block: 'WildFlower' },
        { op: 'chest', x: -4, y: 1, z: 42, loot: [['GoldenBread', 12], ['VitalityElixir', 4], ['StarCoin', 28], ['Lantern', 8]] },
        { op: 'chest', x: -16, y: 1, z: -8, loot: [['AetheriumIngot', 6], ['Diamond', 6], ['StarfruitCake', 4], ['StarCoin', 40]] },
        { op: 'sign', x: 3, y: 1, z: 39, lines: ['翡翠藤心神廟', 'Emerald Temple', '內殿：古林樹心巨像', '善用斧頭擊碎木甲！'] },
        { op: 'waypoint', x: 0, y: 2, z: 42, name: '神廟南門廣場', color: '#6ef0a6' },
        { op: 'waypoint', x: 0, y: 3, z: -8, name: '樹心巨像內殿', color: '#4ee68a' },
      ],
    },
  },
  {
    id: 'sunspire_desert_tomb',
    category: 'dungeon',
    bosses: [],
    name: '日冕金字塔王陵',
    enName: 'Sunspire Desert Tomb',
    dim: 'overworld',
    style: 'desert-pyramid-tomb',
    desc: '矗立沙海綠洲上的宏偉階梯金字塔（無 Boss），配備雙座方尖碑、綠洲棕櫚池與可探索的砂岩地下陵墓迷廳。',
    enDesc: 'A monumental boss-free desert step-pyramid rising beside a palm oasis with obelisks and multi-room sandstone burial vaults.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '日冕金字塔王陵',
      dim: 'overworld',
      seedText: 'sunspire-desert-tomb-v1',
      mode: 'creative',
      time: 0.14,
      origin: [0, 68, 0],
      spawn: { x: 0, y: 69, z: 38, yaw: 0, pitch: -0.04 },
      palette: {
        sand: 'Sandstone',
        trim: 'AmberBlock',
        brick: 'Terracotta',
        floor: 'BasaltHex',
        glow: 'SeaLanternBlock',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 42, depth: 6, clearH: 26, top: 'Sand', fill: '$sand', rim: '$sand' },
        // 中央階梯金字塔與內部王陵大廳
        { op: 'pyramid', x: 0, y: 0, z: -4, radius: 22, height: 21, block: '$sand', hollow: false },
        { op: 'pyramid', x: 0, y: 20, z: -4, radius: 4, height: 4, block: '$trim', hollow: false },
        { op: 'dungeon_room', x: 0, y: 0, z: -4, w: 19, h: 9, d: 19, wall: '$sand', floor: '$floor', ceiling: '$brick', pillar: '$trim', trim: '$glow', archDoors: ['s', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        { op: 'corridor', x1: 0, y1: 0, z1: 5, x2: 0, y2: 0, z2: 19, width: 5, height: 6, wall: '$sand', floor: '$floor', ceiling: '$brick', trim: '$trim', archEvery: 4, lights: true },
        { op: 'portal_plaza', x: 0, y: 0, z: -4, radius: 4, floor: '$brick', trim: '$trim', pillar: '$sand', glow: '$glow', center: 'monument' },
        // 雙側墓室與方尖碑
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'corridor', x1: 9, y1: 0, z1: -4, x2: 16, y2: 0, z2: -4, width: 3, height: 5, wall: '$sand', floor: '$floor', ceiling: '$brick', trim: '$trim', archEvery: 4, lights: true },
          { op: 'dungeon_room', x: 22, y: 0, z: -4, w: 11, h: 6, d: 11, wall: '$sand', floor: '$floor', ceiling: '$brick', pillar: '$trim', trim: '$glow', archDoors: ['w'], doorW: 3, doorH: 4, lights: true },
          { op: 'tower', x: 14, y: 0, z: 24, radius: 2, height: 15, wall: '$sand', trim: '$trim', roof: '$trim', glow: '$glow', roofStyle: 'spire' },
          { op: 'pond', x: 20, y: 0, z: 16, rx: 6, rz: 4, depth: 2, liquid: 'Water', rim: '$sand' },
          { op: 'tree', x: 25, y: 1, z: 14, species: 'palm' },
          { op: 'tree', x: 16, y: 1, z: 21, species: 'palm' },
        ] },
        { op: 'path', points: [[0, 0, 38], [0, 0, 18]], width: 4, block: '$sand', curb: '$brick', lanterns: true },
        { op: 'set', x: -22, y: 1, z: -6, block: 'EnchantTable' },
        { op: 'chest', x: 22, y: 1, z: -6, loot: [['StarCoin', 55], ['Diamond', 8], ['AmberBlock', 16], ['StarfruitCake', 4]] },
        { op: 'chest', x: -22, y: 1, z: -2, loot: [['IronIngot', 24], ['AetheriumIngot', 6], ['Lantern', 12], ['GoldenBread', 12]] },
        { op: 'sign', x: 3, y: 1, z: 33, lines: ['日冕金字塔王陵', 'Sunspire Desert Tomb', '無首領・純探索陵墓', '兩側藏有秘寶墓室'] },
        { op: 'waypoint', x: 0, y: 2, z: 38, name: '綠洲參道口', color: '#f3d28f' },
        { op: 'waypoint', x: 0, y: 2, z: -4, name: '日冕王陵主室', color: '#ffcb5c' },
      ],
    },
  },
  {
    id: 'frostveil_ice_citadel',
    category: 'scenic',
    bosses: [],
    name: '霜帷冰晶雪堡',
    enName: 'Frostveil Ice Citadel',
    dim: 'overworld',
    style: 'arctic-citadel',
    desc: '銀白雪原上的冰晶城堡與暖燈溫泉別苑，含結冰護城河、冰晶尖塔、原木暖爐小屋與露天溫泉池。',
    enDesc: 'A glistening snow-and-ice alpine citadel ringed by a frozen moat with crystalline spires, a cozy timber lodge, and steaming hot springs.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '霜帷冰晶雪堡',
      dim: 'overworld',
      seedText: 'frostveil-ice-citadel-v1',
      mode: 'creative',
      time: 0.08,
      origin: [0, 72, 0],
      spawn: { x: 0, y: 73, z: 36, yaw: 0, pitch: -0.04 },
      palette: {
        wall: 'AetherStone',
        ice: 'Ice',
        trim: 'BasaltHex',
        wood: 'SpruceLog',
        glow: 'SeaLanternBlock',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, radius: 34, depth: 6, clearH: 26, top: 'Snow', fill: 'Stone', rim: '$ice' },
        { op: 'moat', x: 0, y: 0, z: 0, rx: 32, rz: 32, innerRadius: 25, depth: 2, liquid: 'Ice', rim: 'Snow' },
        { op: 'flatten', x: 0, y: 0, z: 36, radius: 6, depth: 5, clearH: 12, top: 'Snow', fill: 'Stone', rim: '$ice' },
        { op: 'bridge', x1: 0, y1: 1, z1: 34, x2: 0, y2: 1, z2: 21, width: 4, archHeight: 2, deck: 'Planks', arch: '$wall', rail: 'WoodFence', pierDepth: 3 },
        { op: 'mirror', axis: 'xz', cx: 0, cz: 0, ops: [
          { op: 'castle_wall', x1: -20, y: 1, z1: -20, x2: -4, z2: -20, height: 7, thickness: 2, wall: '$wall', trim: '$ice' },
          { op: 'castle_wall', x1: -20, y: 1, z1: -20, x2: -20, z2: -4, height: 7, thickness: 2, wall: '$wall', trim: '$ice' },
          { op: 'tower', x: -20, y: 1, z: -20, radius: 3, height: 18, wall: '$wall', trim: '$ice', roof: '$ice', glow: '$glow', roofStyle: 'spire' },
        ] },
        { op: 'pagoda', x: 0, y: 0, z: -8, tiers: 4, radius: 6, wall: '$wall', pillar: '$ice', roof: '$trim', accent: '$glow' },
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'house', x: 12, y: 0, z: 10, w: 9, d: 7, stories: 1, floorH: 4, wall: 'Planks', trim: '$wood', foundation: '$trim', roof: 'WoodStairs', roofStyle: 'gable', facing: 'west', furnished: true },
          { op: 'tree', x: 15, y: 1, z: -2, species: 'spruce', lanterns: true },
        ] },
        { op: 'pond', x: 0, y: 0, z: 9, rx: 5, rz: 4, depth: 2, liquid: 'HotSpring', rim: '$wall' },
        { op: 'chest', x: 0, y: 1, z: 14, loot: [['SnowLotus', 8], ['GlowTeaLeaf', 12], ['StarCoin', 30], ['Lantern', 10]] },
        { op: 'sign', x: 3, y: 1, z: 33, lines: ['霜帷冰晶雪堡', 'Frostveil Citadel', '中庭設有暖身溫泉', '賞雪與建築首選！'] },
        { op: 'waypoint', x: 0, y: 2, z: -8, name: '霜帷晶塔', color: '#86fae8' },
        { op: 'waypoint', x: 0, y: 2, z: 9, name: '雪域暖燈泉', color: '#ffd86b' },
      ],
    },
  },
  {
    id: 'aether_cloud_village',
    category: 'scenic',
    bosses: [],
    name: '雲海風帆浮島村',
    enName: 'Aether Cloudhaven Village',
    dim: 'aetheris',
    style: 'sky-village',
    desc: '橫跨五座雲穹浮島的童話村落，由拱橋串起 4 棟天穹木屋、觀星燈塔、瀑布與櫻花星果園。',
    enDesc: 'A picturesque five-island sky village linked by arched bridges with four cozy cottages, waterfalls, orchards, and a lookout spire.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '雲海風帆浮島村',
      dim: 'aetheris',
      seedText: 'aether-cloud-village-v1',
      mode: 'creative',
      time: 0.12,
      origin: [0, 90, 0],
      spawn: { x: 0, y: 92, z: 26, yaw: 0, pitch: -0.04 },
      palette: {
        wall: 'AetherStone',
        wood: 'BirchLog',
        roof: 'WoodStairs',
        ground: 'AetherGrass',
        glow: 'SeaLanternBlock',
      },
      ops: [
        { op: 'island', x: 0, y: 0, z: 0, rx: 19, rz: 19, depth: 14, clearH: 18, top: '$ground', body: '$wall', crystals: true, waterfall: true },
        { op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 7, floor: '$wall', trim: 'BasaltPillar', pillar: 'BasaltPillar', glow: '$glow', center: 'fountain' },
        { op: 'radial', count: 4, cx: 0, cz: 0, ops: [
          { op: 'island', x: 28, y: 1, z: 0, rx: 9, rz: 9, depth: 9, clearH: 16, top: '$ground', body: '$wall', crystals: true },
          { op: 'bridge', x1: 16, y1: 1, z1: 0, x2: 22, y2: 2, z2: 0, width: 3, archHeight: 2, deck: 'StoneSlab', arch: '$wall', rail: 'WoodFence', pierDepth: 0 },
        ] },
        { op: 'house', x: 28, y: 1, z: 0, w: 9, d: 7, stories: 2, floorH: 4, wall: 'Planks', trim: '$wood', foundation: '$wall', roof: '$roof', roofStyle: 'gable', facing: 'west', furnished: true },
        { op: 'house', x: -28, y: 1, z: 0, w: 9, d: 7, stories: 1, floorH: 4, wall: 'Planks', trim: 'CherryLog', foundation: '$wall', roof: '$roof', roofStyle: 'pagoda', facing: 'east', furnished: true },
        { op: 'house', x: -10, y: 0, z: 10, w: 7, d: 5, stories: 1, floorH: 4, wall: '$wall', trim: '$wood', foundation: 'BasaltHex', roof: 'StoneStairs', roofStyle: 'hip', facing: 'east', furnished: false },
        { op: 'tower', x: 0, y: 1, z: -28, radius: 4, height: 18, wall: '$wall', trim: 'BasaltPillar', roof: 'ObsidianBrick', glow: '$glow', roofStyle: 'dome' },
        { op: 'tree', x: 11, y: 1, z: -10, species: 'cherry', lanterns: true },
        { op: 'tree', x: -11, y: 1, z: -10, species: 'aether', lanterns: true },
        { op: 'scatter', x: 0, y: 1, z: 0, radius: 15, count: 28, block: 'SkyBlossom' },
        { op: 'chest', x: 3, y: 1, z: 6, loot: [['HorizonGlider', 1], ['StarCoin', 26], ['AetheriumIngot', 10], ['GoldenBread', 10]] },
        { op: 'sign', x: -3, y: 2, z: 24, lines: ['雲海風帆浮島村', 'Aether Cloudhaven', '五座浮島拱橋相連', '備有滑翔翼補給箱'] },
        { op: 'waypoint', x: 0, y: 2, z: 0, name: '雲海噴泉廣場', color: '#86fae8' },
        { op: 'waypoint', x: 0, y: 6, z: -28, name: '天穹觀望塔', color: '#ffd86b' },
      ],
    },
  },
  {
    id: 'pyro_magma_rail_hub',
    category: 'dungeon',
    bosses: [],
    name: '熾核熔岩礦軌樞紐',
    enName: 'Pyroclasm Rail Station',
    dim: 'pyroclasm',
    style: 'volcanic-rail-hub',
    desc: '橫跨熔岩大峽谷的無 Boss 工業轉運站，配備雙層礦軌、高架石橋、熔爐工坊大廳、溫泉浴池與雙側礦倉。',
    enDesc: 'A dramatic boss-free volcanic transit hub spanning a lava chasm with arched rail bridges, a great kiln hall, bathhouse, and ore depots.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '熾核熔岩礦軌樞紐',
      dim: 'pyroclasm',
      seedText: 'pyro-magma-rail-hub-v1',
      mode: 'creative',
      time: 0.25,
      origin: [0, 48, 0],
      spawn: { x: 0, y: 49, z: 32, yaw: 0, pitch: -0.04 },
      palette: {
        wall: 'ObsidianBrick',
        trim: 'BasaltHex',
        floor: 'PyroStone',
        pillar: 'BasaltPillar',
        glow: 'AmberBlock',
      },
      ops: [
        { op: 'flatten', x: 0, y: 0, z: 0, w: 72, d: 72, depth: 5, clearH: 22, top: '$floor', fill: 'Obsidian', rim: '$wall' },
        // 橫向熔岩峽谷
        { op: 'box', x1: -34, y1: -2, z1: -7, x2: 34, y2: 0, z2: 7, block: 'Lava' },
        { op: 'box', x1: -34, y1: -3, z1: -7, x2: 34, y2: -3, z2: 7, block: 'Obsidian' },
        // 雙座跨峽谷拱橋
        { op: 'bridge', x1: 0, y1: 1, z1: 12, x2: 0, y2: 1, z2: -12, width: 7, archHeight: 3, deck: '$trim', arch: '$wall', rail: '$pillar', pierDepth: 4 },
        { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
          { op: 'bridge', x1: 20, y1: 1, z1: 12, x2: 20, y2: 1, z2: -12, width: 5, archHeight: 2, deck: '$trim', arch: '$wall', rail: '$pillar', pierDepth: 4 },
          { op: 'dungeon_room', x: 24, y: 0, z: -22, w: 15, h: 8, d: 15, wall: '$wall', floor: '$trim', ceiling: '$wall', pillar: '$pillar', trim: '$glow', archDoors: ['s', 'w'], doorW: 5, doorH: 4, lights: true },
        ] },
        // 北岸中央鍛造轉運總站
        { op: 'dungeon_room', x: 0, y: 0, z: -22, w: 23, h: 11, d: 17, wall: '$wall', floor: '$trim', ceiling: '$wall', pillar: '$pillar', trim: '$glow', archDoors: ['s', 'e', 'w'], doorW: 5, doorH: 5, lights: true },
        { op: 'set', x: -6, y: 1, z: -26, block: 'Kiln' },
        { op: 'set', x: -4, y: 1, z: -26, block: 'Kiln' },
        { op: 'set', x: 4, y: 1, z: -26, block: 'ArtisanBench' },
        // 礦車主線與支線
        { op: 'rail_line', points: [[-30, 1, 18], [30, 1, 18]], base: '$trim' },
        { op: 'rail_line', points: [[-20, 1, 18], [-20, 1, -18]], base: '$trim' },
        { op: 'rail_line', points: [[20, 1, 18], [20, 1, -18]], base: '$trim' },
        // 南岸溫泉歇腳亭
        { op: 'pond', x: -12, y: 0, z: 26, rx: 4, rz: 3, depth: 1, liquid: 'HotSpring', rim: '$wall' },
        { op: 'tree', x: -16, y: 1, z: 22, species: 'bamboo' },
        { op: 'tree', x: 16, y: 1, z: 22, species: 'bamboo' },
        { op: 'chest', x: 6, y: 1, z: -26, loot: [['PyriteIngot', 20], ['IronIngot', 24], ['Minecart', 4], ['StarCoin', 42]] },
        { op: 'chest', x: 10, y: 1, z: 28, loot: [['Minecart', 2], ['LotusElixir', 4], ['Lantern', 16], ['GoldenBread', 12]] },
        { op: 'sign', x: 3, y: 1, z: 29, lines: ['熾核熔岩礦軌樞紐', '無首領・礦車轉運站', '北站配備雙座熔煉窯', '西側設溫泉冷卻池'] },
        { op: 'waypoint', x: 0, y: 2, z: 32, name: '南岸月台', color: '#ff967a' },
        { op: 'waypoint', x: 0, y: 2, z: -22, name: '熔岩總站', color: '#ffaa44' },
      ],
    },
  },
  {
    id: 'astral_nebula_gardens',
    category: 'scenic',
    bosses: [],
    name: '星淵浮空鏡花苑',
    enName: 'Astral Nebula Gardens',
    dim: 'astral_rift',
    style: 'astral-gardens',
    desc: '懸浮在紫霧星海中的夢幻鏡池庭園，三層星晶花壇、玻璃涼亭、螢蕈林與垂釣星淵錦鯉的星光水池。',
    enDesc: 'A dreamy floating botanical sanctuary in Astral Rift with crystal gazebos, glowing star-shroom groves, bridges, and fishing pools.',
    blueprint: {
      format: 'above-the-world-blueprint',
      version: 1,
      name: '星淵浮空鏡花苑',
      dim: 'astral_rift',
      seedText: 'astral-nebula-gardens-v1',
      mode: 'creative',
      time: 0.65,
      origin: [0, 88, 0],
      spawn: { x: 0, y: 88, z: 30, yaw: 0, pitch: -0.04 },
      palette: {
        stone: 'AstralStone',
        crystal: 'AstralCrystalBlock',
        brick: 'ObsidianBrick',
        glow: 'SeaLanternBlock',
      },
      ops: [
        { op: 'island', x: 0, y: 0, z: 0, rx: 22, rz: 22, depth: 15, clearH: 18, top: '$stone', body: '$brick', crystals: true },
        { op: 'island', x: 0, y: -1, z: 30, rx: 9, rz: 8, depth: 8, clearH: 12, top: '$stone', body: '$brick', crystals: true },
        { op: 'bridge', x1: 0, y1: 0, z1: 24, x2: 0, y2: 1, z2: 15, width: 3, archHeight: 2, deck: '$stone', arch: '$crystal', rail: 'BasaltPillar', pierDepth: 0 },
        { op: 'radial', count: 4, cx: 0, cz: 0, ops: [
          { op: 'pond', x: 10, y: 0, z: 10, rx: 4, rz: 4, depth: 2, liquid: 'Water', rim: '$crystal' },
          { op: 'tree', x: 15, y: 1, z: 4, species: 'shroom' },
          { op: 'tree', x: 4, y: 1, z: 15, species: 'cherry', lanterns: true },
        ] },
        { op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 8, floor: '$stone', trim: '$crystal', pillar: '$crystal', glow: '$glow', center: 'fountain' },
        { op: 'dome', x: 0, y: 1, z: 0, radius: 7, block: 'Glass', hollow: true },
        { op: 'box', x1: -2, y1: 1, z1: 5, x2: 2, y2: 4, z2: 9, block: 'Air' },
        { op: 'box', x1: -2, y1: 1, z1: -9, x2: 2, y2: 4, z2: -5, block: 'Air' },
        { op: 'island', x: 0, y: 4, z: -30, rx: 9, rz: 9, depth: 9, clearH: 16, top: '$stone', body: '$brick', crystals: true },
        { op: 'bridge', x1: 0, y1: 1, z1: -16, x2: 0, y2: 5, z2: -24, width: 3, archHeight: 2, deck: '$stone', arch: '$crystal', rail: 'BasaltPillar', pierDepth: 0 },
        { op: 'tower', x: 0, y: 5, z: -30, radius: 3, height: 15, wall: '$brick', trim: '$crystal', roof: '$crystal', glow: '$glow', roofStyle: 'spire' },
        { op: 'chest', x: 3, y: 0, z: 30, loot: [['WoodenFishingRod', 1], ['GlowBait', 20], ['AstraliteGem', 8], ['StarCoin', 36]] },
        { op: 'sign', x: -3, y: 0, z: 27, lines: ['星淵浮空鏡花苑', 'Astral Gardens', '四角鏡池可垂釣錦鯉', '北島高塔可俯瞰星海'] },
        { op: 'waypoint', x: 0, y: 2, z: 0, name: '鏡花玻璃涼亭', color: '#c496ff' },
        { op: 'waypoint', x: 0, y: 9, z: -30, name: '星海觀景尖塔', color: '#86fae8' },
      ],
    },
  },
]);

export function getPresetById(id) {
  return MAP_PRESETS.find((p) => p.id === id) ?? MAP_PRESETS[0];
}

export function composeBlueprintFromPrompt(promptText, opts = {}) {
  const raw = String(promptText || '').trim();
  const lower = raw.toLowerCase();
  const sHash = seedOf(raw || 'custom-ai-map');

  // 1. 推斷維度
  let dim = opts.dim && opts.dim !== 'auto' ? opts.dim : null;
  if (!dim) {
    if (/星淵|星界|紫|虛空|太空|astral|void|nebula|cosmic|space/.test(lower)) dim = 'astral_rift';
    else if (/熾核|火山|熔岩|岩漿|地獄|黑曜|要塞|pyro|lava|volcan|magma|nether|obsidian|inferno/.test(lower)) dim = 'pyroclasm';
    else if (/浮島|天空|雲穹|空島|飛空|aether|sky|floating|cloud/.test(lower)) dim = 'aetheris';
    else dim = 'overworld';
  }

  // 2. 推斷風格與主建材色票
  const isEastern = /櫻|和風|東方|神社|寶塔|塔樓|竹|溫泉|sakura|cherry|pagoda|shrine|onsen|japanese|eastern|temple|bamboo/.test(lower);
  const isCastle = /城堡|要塞|城牆|護城河|堡壘|castle|fortress|citadel|keep|moat|wall/.test(lower);
  const isObservatory = /觀星|天文|聖殿|星門|祭壇|穹頂|observatory|dome|sanctum|portal|altar/.test(lower);
  const isLabyrinth = /迷宮|試煉|遺跡|地城|maze|labyrinth|ruin|dungeon/.test(lower);
  const isVillage = /村|鎮|港|小屋|農莊|市場|town|village|harbor|port|cottage|house|farm/.test(lower);
  const isIsland = /浮島|空島|island|floating/.test(lower) || dim === 'aetheris' || dim === 'astral_rift';
  const hasHotSpring = /溫泉|熱泉|onsen|hot.?spring/.test(lower);
  const hasRail = /礦車|鐵軌|車站|rail|minecart|train/.test(lower);
  const hasFarm = /農|麥|茶|田|farm|wheat|garden/.test(lower);

  const size = opts.size === 'compact' || opts.size === 'grand' ? opts.size : 'medium';
  const radius = size === 'compact' ? 16 : size === 'grand' ? 30 : 22;
  const origin = dim === 'pyroclasm' ? [0, 48, 0] : (dim === 'aetheris' || dim === 'astral_rift') ? [0, 88, 0] : [0, 68, 0];

  const palette = dim === 'pyroclasm'
    ? { wall: 'ObsidianBrick', trim: 'BasaltHex', floor: 'PyroStone', roof: 'Obsidian', glow: 'AmberBlock', top: 'PyroStone' }
    : dim === 'astral_rift'
      ? { wall: 'AstralStone', trim: 'AstralCrystalBlock', floor: 'ObsidianBrick', roof: 'AstralCrystalBlock', glow: 'SeaLanternBlock', top: 'AstralStone' }
      : dim === 'aetheris'
        ? { wall: 'AetherStone', trim: 'BasaltPillar', floor: 'AetherStone', roof: isEastern ? 'Bricks' : 'ObsidianBrick', glow: 'SeaLanternBlock', top: 'AetherGrass' }
        : isEastern
          ? { wall: 'AetherStone', trim: 'CherryLog', floor: 'Planks', roof: 'Bricks', glow: 'AmberBlock', top: 'Grass' }
          : { wall: 'Planks', trim: 'SpruceLog', floor: 'Cobblestone', roof: 'WoodStairs', glow: 'Lantern', top: 'Grass' };

  const treeSpecies = dim === 'astral_rift'
    ? 'shroom'
    : dim === 'pyroclasm'
      ? 'bamboo'
      : isEastern
        ? 'cherry'
        : dim === 'aetheris'
          ? 'aether'
          : (hash(1, 2, sHash) > 0.5 ? 'oak' : 'birch');

  const ops = [];

  // 地形基底
  if (isIsland) {
    ops.push({
      op: 'island',
      x: 0,
      y: 0,
      z: 0,
      rx: radius,
      rz: radius - 2,
      depth: size === 'grand' ? 18 : 13,
      top: '$top',
      body: dim === 'pyroclasm' ? 'Obsidian' : '$floor',
      crystals: dim !== 'overworld',
      waterfall: dim === 'aetheris' || /瀑布|waterfall/.test(lower),
    });
  } else {
    ops.push({
      op: 'flatten',
      x: 0,
      y: 0,
      z: 0,
      radius: radius + 4,
      depth: 6,
      clearH: 22,
      top: '$top',
      fill: dim === 'pyroclasm' ? 'Obsidian' : 'Dirt',
      rim: '$trim',
    });
  }

  // 護城河 / 溫泉 / 池塘
  if (isCastle && !isIsland) {
    ops.push({
      op: 'moat',
      x: 0,
      y: 0,
      z: 0,
      rx: radius + 2,
      rz: radius + 2,
      innerRadius: radius - 5,
      depth: 3,
      liquid: dim === 'pyroclasm' ? 'Lava' : hasHotSpring ? 'HotSpring' : 'Water',
      rim: '$trim',
    });
    ops.push({ op: 'bridge', x1: 0, y1: 1, z1: radius + 4, x2: 0, y2: 1, z2: radius - 7, width: 4, archHeight: 2, deck: 'StoneSlab', arch: '$trim', rail: 'BasaltPillar', pierDepth: 4 });
  } else if (hasHotSpring || /池|湖|河|水|pond|lake|spring|pool/.test(lower)) {
    ops.push({
      op: 'pond',
      x: 0,
      y: 0,
      z: Math.round(radius * 0.45),
      rx: Math.max(4, Math.round(radius * 0.34)),
      rz: Math.max(3, Math.round(radius * 0.22)),
      depth: 2,
      liquid: hasHotSpring ? 'HotSpring' : dim === 'pyroclasm' ? 'Lava' : 'Water',
      rim: '$trim',
    });
    ops.push({ op: 'bridge', x1: -7, y1: 1, z1: Math.round(radius * 0.45), x2: 7, y2: 1, z2: Math.round(radius * 0.45), width: 3, archHeight: 2, deck: 'WoodSlab', arch: '$trim', rail: 'WoodFence', pierDepth: 2 });
  }

  // 主體建築
  if (isLabyrinth) {
    const half = Math.max(10, radius - 4);
    ops.push({
      op: 'mirror',
      axis: 'xz',
      cx: 0,
      cz: 0,
      ops: [
        { op: 'castle_wall', x1: -half, y: 1, z1: -half, x2: 0, z2: -half, height: 6, thickness: 2, wall: '$wall', trim: '$trim', gate: true },
        { op: 'castle_wall', x1: -half, y: 1, z1: -half, x2: -half, z2: 0, height: 6, thickness: 2, wall: '$wall', trim: '$trim', gate: true },
        { op: 'castle_wall', x1: -Math.round(half * 0.6), y: 1, z1: -Math.round(half * 0.6), x2: -3, z2: -Math.round(half * 0.6), height: 5, thickness: 2, wall: '$wall', trim: '$glow' },
        { op: 'tower', x: -half, y: 1, z: -half, radius: 3, height: 13, wall: '$wall', trim: '$trim', roof: '$roof', glow: '$glow', roofStyle: 'spire' },
      ],
    });
    ops.push({ op: 'portal_plaza', x: 0, y: 1, z: 0, radius: 6, floor: '$floor', trim: '$trim', pillar: 'BasaltPillar', glow: '$glow', center: 'beacon' });
  } else if (isEastern) {
    ops.push({ op: 'pagoda', x: 0, y: 0, z: -4, tiers: size === 'grand' ? 5 : size === 'compact' ? 3 : 4, radius: size === 'compact' ? 5 : 6, wall: '$wall', pillar: '$trim', roof: '$roof', accent: 'AmberBlock' });
    ops.push({ op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [
      { op: 'house', x: Math.round(radius * 0.56), y: 0, z: 4, w: 8, d: 6, stories: 1, floorH: 4, wall: 'Planks', trim: '$trim', foundation: '$floor', roof: 'WoodStairs', roofStyle: 'pagoda', facing: 'west', furnished: true },
    ] });
  } else if (isCastle) {
    const half = Math.max(11, radius - 6);
    ops.push({
      op: 'mirror',
      axis: 'xz',
      cx: 0,
      cz: 0,
      ops: [
        { op: 'castle_wall', x1: -half, y: 1, z1: -half, x2: 0, z2: -half, height: 7, thickness: 3, wall: '$wall', trim: '$trim', gate: true },
        { op: 'castle_wall', x1: -half, y: 1, z1: -half, x2: -half, z2: 0, height: 7, thickness: 3, wall: '$wall', trim: '$trim', gate: true },
        { op: 'tower', x: -half, y: 1, z: -half, radius: 4, height: size === 'grand' ? 21 : 16, wall: '$wall', trim: '$trim', roof: '$roof', glow: '$glow', roofStyle: 'battlement' },
      ],
    });
    ops.push({ op: 'box', x1: -7, y1: 1, z1: -7, x2: 7, y2: 9, z2: 7, wall: '$wall', floor: '$floor', roof: '$roof', corner: '$trim', hollow: true });
    ops.push({ op: 'box', x1: -1, y1: 1, z1: 7, x2: 1, y2: 4, z2: 7, block: 'Air' });
    ops.push({ op: 'portal_plaza', x: 0, y: 1, z: 0, radius: 5, floor: '$floor', trim: '$glow', pillar: 'BasaltPillar', glow: '$glow', center: 'monument' });
  } else if (isObservatory) {
    ops.push({ op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 10, floor: '$wall', trim: '$trim', pillar: 'BasaltPillar', glow: '$glow', center: 'portal' });
    ops.push({ op: 'dome', x: 0, y: 1, z: 0, radius: 9, block: 'Glass', hollow: true });
    ops.push({ op: 'radial', count: 4, cx: 0, cz: 0, ops: [
      { op: 'tower', x: 0, y: 1, z: Math.round(radius * 0.72), radius: 3, height: 13, wall: '$wall', trim: '$trim', roof: '$roof', glow: '$glow', roofStyle: 'spire' },
    ] });
  } else {
    // 村鎮 / 通用精品聚落
    ops.push({ op: 'portal_plaza', x: 0, y: 0, z: 0, radius: 7, floor: '$wall', trim: '$trim', pillar: 'BasaltPillar', glow: '$glow', center: 'fountain' });
    ops.push({ op: 'house', x: -10, y: 0, z: -8, w: 9, d: 7, stories: isVillage ? 2 : 1, floorH: 4, wall: '$wall', trim: '$trim', foundation: '$floor', roof: 'WoodStairs', roofStyle: 'gable', facing: 'south', furnished: true });
    ops.push({ op: 'house', x: 10, y: 0, z: -8, w: 9, d: 7, stories: 1, floorH: 4, wall: '$wall', trim: '$trim', foundation: '$floor', roof: 'WoodStairs', roofStyle: 'hip', facing: 'south', furnished: true });
    if (size !== 'compact') {
      ops.push({ op: 'tower', x: 0, y: 0, z: -13, radius: 4, height: 16, wall: '$wall', trim: '$trim', roof: '$roof', glow: '$glow', roofStyle: 'spire' });
    }
  }

  // 步道、農田、鐵軌、植栽與故事細節
  ops.push({ op: 'path', points: [[0, 0, Math.round(radius * 0.78)], [0, 0, 5]], width: 3, block: '$floor', curb: 'StoneSlab', lanterns: true });
  if (hasFarm) {
    ops.push({ op: 'scatter', x: -Math.round(radius * 0.55), y: 1, z: Math.round(radius * 0.3), radius: 5, count: 16, block: 'CropWheat', crop: true });
  }
  if (hasRail) {
    ops.push({ op: 'rail_line', points: [[-Math.round(radius * 0.75), 1, Math.round(radius * 0.55)], [Math.round(radius * 0.75), 1, Math.round(radius * 0.55)]], base: '$floor' });
  }
  ops.push({ op: 'grove', x: 0, y: 1, z: 0, radius: Math.max(8, radius - 2), count: size === 'grand' ? 12 : size === 'compact' ? 5 : 8, species: treeSpecies, lanterns: true });
  ops.push({ op: 'scatter', x: 0, y: 1, z: 0, radius: Math.max(6, radius - 3), count: 24, block: dim === 'aetheris' ? 'SkyBlossom' : 'WildFlower' });

  const shortTitle = raw ? raw.slice(0, 26) : 'AI 靈感構築';
  ops.push({ op: 'chest', x: 3, y: 1, z: 6, loot: [['StarCoin', 20], ['Diamond', 4], ['Lantern', 6], ['GoldenBread', 6]] });
  ops.push({ op: 'sign', x: 2, y: 1, z: Math.round(radius * 0.65), lines: [shortTitle, 'AI Map Studio 生成', '探索中央地標與寶箱', '祝你冒險愉快！'] });
  ops.push({ op: 'waypoint', x: 0, y: 2, z: 0, name: shortTitle.slice(0, 14), color: dim === 'pyroclasm' ? '#ff967a' : dim === 'astral_rift' ? '#c496ff' : '#86fae8' });

  return {
    format: 'above-the-world-blueprint',
    version: 1,
    name: shortTitle,
    dim,
    seedText: `ai-${(sHash >>> 0).toString(36)}`,
    mode: 'creative',
    time: dim === 'astral_rift' ? 0.65 : 0.14,
    origin,
    palette,
    ops,
  };
}
