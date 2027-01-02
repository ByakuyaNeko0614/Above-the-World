// 深度 2×2 / 3×3 合成系統與分類藍圖配方書（84+ 配方，支援形狀對齊、水平鏡像、無序合成、探索解鎖與批次製作；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { isValidEntryId, entryName, ITEM_LIST } from './items.js';
import { addItem, consumeItems, countItem } from './inventory.js';
import { CUSTOM_RECIPES } from './customBlockDefs.js';

export const RECIPE_CATEGORIES = Object.freeze([
  'tools',
  'building',
  'smelting',
  'resonance',
  'armor',
  'alchemy',
  'dimensional',
]);

export const LOG_GROUP = Object.freeze([B.Log, B.SpruceLog, B.JungleLog, B.BirchLog, B.CherryLog, B.AmberLog]);
export const LEAF_GROUP = Object.freeze([B.Leaves, B.SpruceLeaves, B.JungleLeaves, B.BirchLeaves, B.CherryLeaves, B.CrimsonLeaves]);
const LOG_SET = new Set(LOG_GROUP);
const LEAF_SET = new Set(LEAF_GROUP);

// 工具 / 武器 / 裝備 ID 對照方便定義表格
const I = {
  Stick: 1000, Charcoal: 1001, Coal: 1002, IronIngot: 1003, GoldIngot: 1004,
  Diamond: 1005, CrystalShard: 1006, StarSteel: 1007, AstralIngot: 1008,
  GlassBottle: 1009, Fiber: 1010, Leather: 1011, ClayBrick: 1012,
  StarEssence: 1013, RawFish: 1014, CookedFish: 1015, AncientKeyShard: 1016,
  Aetherium: 1017, Pyrite: 1018, Astralite: 1019,
  WoodPick: 1020, WoodAxe: 1021, WoodShovel: 1022,
  StonePick: 1023, StoneAxe: 1024, StoneShovel: 1025,
  IronPick: 1026, IronAxe: 1027, IronShovel: 1028,
  DiaPick: 1029, DiaAxe: 1030, DiaShovel: 1031,
  StarPick: 1032, StarAxe: 1033, StarShovel: 1034,
  AstralPick: 1035, AstralAxe: 1036, AstralShovel: 1037,
  Shears: 1038,
  WoodSword: 1040, IronSword: 1041, StarSword: 1042, StoneSpear: 1043, StarSpear: 1044,
  Bow: 1045, Arrow: 1046, Staff: 1047, FlareOrb: 1048,
  HideHood: 1050, HideCoat: 1051, HideLegs: 1052, HideBoots: 1053,
  IronHelm: 1054, IronChest: 1055, IronLegs: 1056, IronBoots: 1057,
  StarHelm: 1058, StarChest: 1059, StarLegs: 1060, StarBoots: 1061,
  Glider: 1062, Lens: 1063, AquaTalisman: 1064, MagnetRing: 1065, Grapple: 1066,
  Soup: 1070, FrostDew: 1071, WarmBrew: 1072, SightElixir: 1073, VitalElixir: 1074, FeatherDew: 1075,
  MapScroll: 1076, RecallScroll: 1077,
  AetherKey: 1078, PyroKey: 1079, AstralKey: 1080,
  Venison: 1081, CookedVenison: 1082, Saddlebag: 1083, AnimalWhistle: 1084, HorizonShield: 1085, FrostOrb: 1086,
  HeartOfTheGrove: 1090, NatureStaff: 1091,
  DiamondSword: 1098, DiamondHelm: 1099, DiamondChest: 1100, DiamondLegs: 1101, DiamondBoots: 1102,
  RawPoultry: 1103, RoastedPoultry: 1104, RawCamelMeat: 1105, SpicedRoast: 1106,
  RawFrogLegs: 1107, GrilledFrogLegs: 1108, HeartyStew: 1109, BlossomTart: 1110, GlowfishSkewer: 1111,
  WoodHoe: 1117, IronHoe: 1118, WateringCan: 1119,
  WheatSeeds: 1120, StarfruitSeeds: 1121, GlowTeaSeeds: 1122, SnowLotusSeeds: 1123,
  GoldenWheat: 1124, Starfruit: 1125, GlowTeaLeaf: 1126, SnowLotus: 1127, FreshMilk: 1128,
  GoldenBread: 1129, StarfruitCake: 1130, GlowTeaBrew: 1131, LotusElixir: 1132,
  SwiftTonic: 1133, StrengthBrew: 1134, RegenNectar: 1135, LapisCrystal: 1136,
  Sailboat: 1137, Skyship: 1138, FeedMix: 1140,
  Minecart: 1142, CargoMinecart: 1143,
  WoodRod: 1144, StarRod: 1145, GlowBait: 1146,
  BlossomKoi: 1147, MireLoach: 1148, FrostSturgeon: 1149, ReefSeahorse: 1150,
  GlassSandRay: 1151, SpringGoldfish: 1152, AbyssAngler: 1153, MoonJellyfish: 1154,
  StarNautilus: 1155, AbyssalOarfish: 1156, AetherSkyRay: 1157, HaloAngelfish: 1158,
  MagmaCoelacanth: 1159, AstralKoi: 1160,
  SunkenPearl: 1161, AncientAmphora: 1162, SunkenCrownShard: 1163,
  SeafoodPlatter: 1164, TidecallerCharm: 1165,
};

function trimPattern(pattern) {
  let minR = pattern.length, maxR = -1, minC = pattern[0]?.length || 0, maxC = -1;
  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < pattern[r].length; c++) {
      const ch = pattern[r][c];
      if (ch === ' ' || ch === '.') continue;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
    }
  }
  if (maxR < 0) return pattern;
  return pattern.slice(minR, maxR + 1).map(row => row.slice(minC, maxC + 1));
}

function compileRecipe(spec) {
  const counts = new Map();
  let matchPattern = null;
  if (spec.pattern) {
    const h = spec.pattern.length;
    const w = spec.pattern[0].length;
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const ch = spec.pattern[r][c];
        if (ch === ' ' || ch === '.') continue;
        const id = spec.key[ch];
        if (!isValidEntryId(id)) throw new Error(`Invalid ingredient in ${spec.id}: ${ch}`);
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    }
    matchPattern = Object.freeze(trimPattern(spec.pattern));
  } else if (spec.ingredients) {
    for (const entry of spec.ingredients) {
      const [id, qty] = Array.isArray(entry) ? entry : [entry, 1];
      if (!isValidEntryId(id)) throw new Error(`Invalid shapeless ingredient in ${spec.id}: ${id}`);
      counts.set(id, (counts.get(id) || 0) + qty);
    }
  }
  const cost = [...counts.entries()].map(([id, qty]) => [id, qty]);
  const shapelessSlots = spec.ingredients ? cost.reduce((s, [, q]) => s + q, 0) : 0;
  if (!isValidEntryId(spec.out[0])) throw new Error(`Invalid output in ${spec.id}`);
  return Object.freeze({
    ...spec,
    matchPattern,
    anyLog: Boolean(spec.anyLog),
    anyLeaf: Boolean(spec.anyLeaf),
    station: spec.station || ((matchPattern && (matchPattern.length > 2 || matchPattern[0].length > 2)) || shapelessSlots > 4 ? 'artisan' : 'pocket'),
    cost: Object.freeze(cost),
  });
}

function toolSet(prefix, matId, cat, pId, aId, sId) {
  return [
    { id: `${prefix}_pick`, category: cat, pattern: ['MMM', ' S ', ' S '], key: { M: matId, S: I.Stick }, out: [pId, 1] },
    { id: `${prefix}_axe`,  category: cat, pattern: ['MM', 'MS', ' S'],   key: { M: matId, S: I.Stick }, out: [aId, 1] },
    { id: `${prefix}_shov`, category: cat, pattern: ['M', 'S', 'S'],      key: { M: matId, S: I.Stick }, out: [sId, 1] },
  ];
}

function armorSet(prefix, matId, hId, cId, lId, bId) {
  return [
    { id: `${prefix}_head`,  category: 'armor', pattern: ['MMM', 'M M'],           key: { M: matId }, out: [hId, 1] },
    { id: `${prefix}_chest`, category: 'armor', pattern: ['M M', 'MMM', 'MMM'],    key: { M: matId }, out: [cId, 1] },
    { id: `${prefix}_legs`,  category: 'armor', pattern: ['MMM', 'M M', 'M M'],    key: { M: matId }, out: [lId, 1] },
    { id: `${prefix}_feet`,  category: 'armor', pattern: ['M M', 'M M'],           key: { M: matId }, out: [bId, 1] },
  ];
}

const RAW_RECIPES = [
  // ---- 1. tools (基礎、五階工具與武器: 29 組) ----
  { id: 'planks_oak',     category: 'tools', ingredients: [[B.Log, 1]],         out: [B.Planks, 4] },
  { id: 'planks_spruce',  category: 'tools', ingredients: [[B.SpruceLog, 1]],   out: [B.Planks, 4] },
  { id: 'planks_jungle',  category: 'tools', ingredients: [[B.JungleLog, 1]],   out: [B.Planks, 4] },
  { id: 'planks_birch',   category: 'tools', ingredients: [[B.BirchLog, 1]],    out: [B.Planks, 4] },
  { id: 'planks_cherry',  category: 'tools', ingredients: [[B.CherryLog, 1]],   out: [B.Planks, 4] },
  { id: 'planks_amber',   category: 'tools', ingredients: [[B.AmberLog, 1]],    out: [B.Planks, 4] },
  { id: 'sticks_planks',  category: 'tools', pattern: ['P', 'P'], key: { P: B.Planks }, out: [I.Stick, 4] },
  { id: 'artisan_bench',  category: 'tools', pattern: ['PP', 'PP'], key: { P: B.Planks }, out: [B.ArtisanBench, 1] },
  ...toolSet('wood', B.Planks, 'tools', I.WoodPick, I.WoodAxe, I.WoodShovel),
  ...toolSet('stone', B.Cobblestone, 'tools', I.StonePick, I.StoneAxe, I.StoneShovel),
  ...toolSet('iron', I.IronIngot, 'tools', I.IronPick, I.IronAxe, I.IronShovel),
  ...toolSet('dia', I.Diamond, 'tools', I.DiaPick, I.DiaAxe, I.DiaShovel),
  ...toolSet('star', I.StarSteel, 'tools', I.StarPick, I.StarAxe, I.StarShovel),
  ...toolSet('astral', I.AstralIngot, 'tools', I.AstralPick, I.AstralAxe, I.AstralShovel),
  { id: 'shears',         category: 'tools', pattern: [' I', 'I '], key: { I: I.IronIngot }, out: [I.Shears, 1] },
  { id: 'wood_sword',     category: 'tools', pattern: ['M', 'M', 'S'], key: { M: B.Planks, S: I.Stick }, out: [I.WoodSword, 1] },
  { id: 'iron_sword',     category: 'tools', pattern: ['M', 'M', 'S'], key: { M: I.IronIngot, S: I.Stick }, out: [I.IronSword, 1] },
  { id: 'diamond_sword',  category: 'tools', pattern: ['M', 'M', 'S'], key: { M: I.Diamond, S: I.Stick }, out: [I.DiamondSword, 1] },
  { id: 'star_sword',     category: 'tools', pattern: ['M', 'M', 'S'], key: { M: I.StarSteel, S: I.Stick }, out: [I.StarSword, 1] },
  { id: 'stone_spear',    category: 'tools', pattern: ['  M', ' S ', 'S  '], key: { M: B.Cobblestone, S: I.Stick }, out: [I.StoneSpear, 1] },
  { id: 'star_spear',     category: 'tools', pattern: ['  M', ' S ', 'S  '], key: { M: I.StarSteel, S: I.Stick }, out: [I.StarSpear, 1] },
  { id: 'recurve_bow',    category: 'tools', pattern: [' SF', 'S F', ' SF'], key: { S: I.Stick, F: I.Fiber }, out: [I.Bow, 1] },
  { id: 'arrows_batch',   category: 'tools', pattern: ['C', 'S', 'F'], key: { C: B.Gravel, S: I.Stick, F: I.Fiber }, out: [I.Arrow, 6] },
  { id: 'horizon_shield', category: 'tools', pattern: ['PIP', 'PPP', ' P '], key: { P: B.Planks, I: I.IronIngot }, out: [I.HorizonShield, 1] },
  { id: 'animal_whistle', category: 'tools', pattern: ['G', 'S'], key: { G: I.GoldIngot, S: I.Stick }, out: [I.AnimalWhistle, 1] },

  // ---- 2. building (建築構件與實用家具: 24 組) ----
  { id: 'torch_coal',     category: 'building', pattern: ['C', 'S'], key: { C: I.Coal, S: I.Stick }, out: [B.Torch, 4] },
  { id: 'torch_char',     category: 'building', pattern: ['C', 'S'], key: { C: I.Charcoal, S: I.Stick }, out: [B.Torch, 4] },
  { id: 'lantern_crystal',category: 'building', pattern: ['III', 'IGI', 'III'], key: { I: I.IronIngot, G: B.GlowCrystal }, out: [B.Lantern, 2] },
  { id: 'campfire_craft', category: 'building', anyLog: true, pattern: [' S ', 'SCS', 'LLL'], key: { S: I.Stick, C: I.Coal, L: B.Log }, out: [B.Campfire, 1] },
  { id: 'chest_wood',     category: 'building', pattern: ['PPP', 'P P', 'PPP'], key: { P: B.Planks }, out: [B.Chest, 1] },
  { id: 'sign_wood',      category: 'building', pattern: ['PPP', 'PPP', ' S '], key: { P: B.Planks, S: I.Stick }, out: [B.Sign, 2] },
  { id: 'bed_camp',       category: 'building', pattern: ['FFF', 'PPP'], key: { F: I.Fiber, P: B.Planks }, out: [B.Bed, 1] },
  { id: 'wood_slab',      category: 'building', pattern: ['PPP'], key: { P: B.Planks }, out: [B.WoodSlab, 6] },
  { id: 'stone_slab',     category: 'building', pattern: ['SSS'], key: { S: B.Stone }, out: [B.StoneSlab, 6] },
  { id: 'wood_stairs',    category: 'building', pattern: ['P  ', 'PP ', 'PPP'], key: { P: B.Planks }, out: [B.WoodStairs, 4] },
  { id: 'stone_stairs',   category: 'building', pattern: ['C  ', 'CC ', 'CCC'], key: { C: B.Cobblestone }, out: [B.StoneStairs, 4] },
  { id: 'basalt_pillar',  category: 'building', pattern: ['D', 'D'], key: { D: B.DeepSlate }, out: [B.BasaltPillar, 2] },
  { id: 'wood_fence',     category: 'building', pattern: ['PSP', 'PSP'], key: { P: B.Planks, S: I.Stick }, out: [B.WoodFence, 4] },
  { id: 'wood_door',      category: 'building', pattern: ['PP', 'PP', 'PP'], key: { P: B.Planks }, out: [B.WoodDoor, 2] },
  { id: 'wood_trapdoor',  category: 'building', pattern: ['PPP', 'PPP'], key: { P: B.Planks }, out: [B.Trapdoor, 2] },
  { id: 'sandstone_pack', category: 'building', pattern: ['SS', 'SS'], key: { S: B.Sand }, out: [B.Sandstone, 2] },
  { id: 'bricks_clay',    category: 'building', pattern: ['BB', 'BB'], key: { B: I.ClayBrick }, out: [B.Bricks, 2] },
  { id: 'bricks_coal',    category: 'building', ingredients: [[B.Clay, 2], [I.Coal, 1]], out: [B.Bricks, 2] },
  { id: 'terracotta_pack',category: 'building', ingredients: [[B.Clay, 2], [B.RedSand, 2]], out: [B.Terracotta, 4] },
  { id: 'glass_mix',      category: 'building', ingredients: [[B.Sand, 2], [I.Coal, 1]], out: [B.Glass, 2] },
  { id: 'cobble_press',   category: 'building', pattern: ['CC', 'CC'], key: { C: B.Cobblestone }, out: [B.Stone, 4] },
  { id: 'gravel_sift',    category: 'building', ingredients: [[B.Gravel, 2]], out: [B.Sand, 1] },
  { id: 'ice_freeze',     category: 'building', pattern: ['SS', 'SS'], key: { S: B.Snow }, out: [B.Ice, 2] },
  { id: 'clay_comp',      category: 'building', ingredients: [[B.Dirt, 2], [B.Sand, 1]], out: [B.Clay, 2] },

  // ---- 3. smelting (工作站＋精煉熔鑄: 10 組) ----
  { id: 'kiln_craft',     category: 'smelting', pattern: ['CCC', 'C C', 'CCC'], key: { C: B.Cobblestone }, out: [B.Kiln, 1] },
  { id: 'charcoal_compact',category:'smelting', ingredients: [[I.Charcoal, 2]], out: [I.Coal, 1] },
  { id: 'charcoal_burn',  category: 'smelting', station: 'kiln', anyLog: true, ingredients: [[B.Log, 1]], out: [I.Charcoal, 1] },
  { id: 'iron_smelt',     category: 'smelting', station: 'kiln', ingredients: [[B.IronOre, 1]], out: [I.IronIngot, 1] },
  { id: 'gold_smelt',     category: 'smelting', station: 'kiln', ingredients: [[B.GoldOre, 1]], out: [I.GoldIngot, 1] },
  { id: 'aetherium_smelt',category: 'smelting', station: 'kiln', ingredients: [[B.AetheriumOre, 1]], out: [I.Aetherium, 1] },
  { id: 'pyrite_smelt',   category: 'smelting', station: 'kiln', ingredients: [[B.PyriteOre, 1]], out: [I.Pyrite, 1] },
  { id: 'astralite_smelt',category: 'smelting', station: 'kiln', ingredients: [[B.AstraliteOre, 1]], out: [I.Astralite, 1] },
  { id: 'brick_bake',     category: 'smelting', station: 'kiln', ingredients: [[B.Clay, 1]], out: [I.ClayBrick, 2] },
  { id: 'diamond_cut',    category: 'smelting', station: 'kiln', ingredients: [[B.DiamondOre, 1]], out: [I.Diamond, 1] },
  { id: 'fish_cook',      category: 'smelting', station: 'kiln', ingredients: [[I.RawFish, 1]], out: [I.CookedFish, 1] },
  { id: 'venison_cook',   category: 'smelting', station: 'kiln', ingredients: [[I.Venison, 1]], out: [I.CookedVenison, 1] },
  { id: 'poultry_cook',   category: 'smelting', station: 'kiln', ingredients: [[I.RawPoultry, 1]], out: [I.RoastedPoultry, 1] },
  { id: 'camel_cook',     category: 'smelting', station: 'kiln', ingredients: [[I.RawCamelMeat, 1]], out: [I.SpicedRoast, 1] },
  { id: 'frog_cook',      category: 'smelting', station: 'kiln', ingredients: [[I.RawFrogLegs, 1]], out: [I.GrilledFrogLegs, 1] },
  { id: 'star_steel_cast',category: 'smelting', station: 'artisan', pattern: ['IGI', 'GSG', 'IGI'], key: { I: I.IronIngot, G: I.CrystalShard, S: B.GlowCrystal }, out: [I.StarSteel, 2] },
  { id: 'astral_cast',    category: 'smelting', station: 'artisan', pattern: ['ADA', 'PSP', 'ADA'], key: { A: I.Astralite, D: I.Diamond, P: I.Pyrite, S: I.StarSteel }, out: [I.AstralIngot, 2] },

  // ---- 4. resonance (晶石共鳴設備、法杖與探索裝備: 11 組) ----
  { id: 'shard_crush',    category: 'resonance', ingredients: [[B.GlowCrystal, 1]], out: [I.CrystalShard, 4] },
  { id: 'star_dust_synth',category: 'resonance', ingredients: [[I.CrystalShard, 2], [I.GoldIngot, 1]], out: [I.StarEssence, 2] },
  { id: 'altar_craft',    category: 'resonance', pattern: [' G ', 'DCD', 'SSS'], key: { G: B.GlowCrystal, D: I.Diamond, C: I.CrystalShard, S: B.DeepSlate }, out: [B.ResonanceAltar, 1] },
  { id: 'resonance_staff',category: 'resonance', pattern: ['  G', ' S ', 'I  '], key: { G: B.GlowCrystal, S: I.StarSteel, I: I.Stick }, out: [I.Staff, 1] },
  { id: 'flare_orb',      category: 'resonance', ingredients: [[I.CrystalShard, 1], [I.Coal, 1]], out: [I.FlareOrb, 4] },
  { id: 'frost_crystal_orb', category: 'resonance', ingredients: [[B.Ice, 1], [I.CrystalShard, 1]], out: [I.FrostOrb, 4] },
  { id: 'horizon_glider', category: 'resonance', pattern: ['F F', 'FLF', 'S S'], key: { F: I.Fiber, L: I.Leather, S: I.Stick }, out: [I.Glider, 1] },
  { id: 'night_lens',     category: 'resonance', pattern: ['IGI', 'C C'], key: { I: I.IronIngot, G: B.Glass, C: I.CrystalShard }, out: [I.Lens, 1] },
  { id: 'aqua_talisman',  category: 'resonance', pattern: [' C ', 'GSG', ' C '], key: { C: I.CrystalShard, G: I.GoldIngot, S: B.GlowCrystal }, out: [I.AquaTalisman, 1] },
  { id: 'magnet_ring',    category: 'resonance', pattern: [' I ', 'I I', ' C '], key: { I: I.IronIngot, C: I.CrystalShard }, out: [I.MagnetRing, 1] },
  { id: 'grapple_hook',   category: 'resonance', pattern: [' SI', ' FF', 'C  '], key: { S: I.StarSteel, I: I.IronIngot, F: I.Fiber, C: I.CrystalShard }, out: [I.Grapple, 1] },
  { id: 'glow_restore',   category: 'resonance', pattern: ['CC', 'CC'], key: { C: I.CrystalShard }, out: [B.GlowCrystal, 1] },
  { id: 'windmill_craft', category: 'resonance', pattern: [' P ', 'PIP', ' P '], key: { P: B.Planks, I: I.IronIngot }, out: [B.Windmill, 1] },
  { id: 'solar_craft',    category: 'resonance', pattern: ['GGG', 'CDC', 'SSS'], key: { G: B.Glass, C: I.CrystalShard, D: I.Diamond, S: B.DeepSlate }, out: [B.SolarCrystal, 1] },
  { id: 'pylon_craft',    category: 'resonance', pattern: ['C', 'S', 'I'], key: { C: I.CrystalShard, S: B.Stone, I: I.IronIngot }, out: [B.ResonancePillar, 2] },
  { id: 'prism_craft',    category: 'resonance', pattern: [' G ', 'GCG', ' I '], key: { G: B.Glass, C: B.GlowCrystal, I: I.GoldIngot }, out: [B.ResonancePrism, 1] },
  { id: 'lev_pad_craft',  category: 'resonance', pattern: ['CCC', 'SDS'], key: { C: I.CrystalShard, S: I.StarSteel, D: B.DeepSlate }, out: [B.LevitationPad, 1] },
  { id: 'gate_craft',     category: 'resonance', pattern: ['ICI', 'ICI'], key: { I: I.IronIngot, C: I.CrystalShard }, out: [B.BeamGate, 1] },
  { id: 'warp_craft',     category: 'resonance', pattern: ['OEO', 'SCS', 'OOO'], key: { O: B.Obsidian, E: I.StarEssence, S: I.StarSteel, C: B.GlowCrystal }, out: [B.WarpPad, 2] },

  // ---- 5. armor (纖維、獸皮與三套完整四部位護甲: 14 組) ----
  { id: 'plant_fiber',    category: 'armor', anyLeaf: true, ingredients: [[B.Leaves, 2]], out: [I.Fiber, 3] },
  { id: 'tanned_leather', category: 'armor', ingredients: [[I.Fiber, 2], [B.Clay, 1]], out: [I.Leather, 2] },
  { id: 'camel_saddlebag',category: 'armor', pattern: ['L L', 'LCL', 'LLL'], key: { L: I.Leather, C: B.Chest }, out: [I.Saddlebag, 1] },
  ...armorSet('hide', I.Leather, I.HideHood, I.HideCoat, I.HideLegs, I.HideBoots),
  ...armorSet('iron', I.IronIngot, I.IronHelm, I.IronChest, I.IronLegs, I.IronBoots),
  { id: 'diamond_helm',    category: 'armor', pattern: ['MMM', 'M M'],        key: { M: I.Diamond }, out: [I.DiamondHelm, 1] },
  { id: 'diamond_chest',   category: 'armor', pattern: ['M M', 'MMM', 'MMM'], key: { M: I.Diamond }, out: [I.DiamondChest, 1] },
  { id: 'diamond_greaves', category: 'armor', pattern: ['MMM', 'M M', 'M M'], key: { M: I.Diamond }, out: [I.DiamondLegs, 1] },
  { id: 'diamond_boots',   category: 'armor', pattern: ['M M', 'M M'],        key: { M: I.Diamond }, out: [I.DiamondBoots, 1] },
  ...armorSet('star', I.StarSteel, I.StarHelm, I.StarChest, I.StarLegs, I.StarBoots),

  // ---- 6. alchemy (煉金鍋、料理與探索藥劑: 8 組) ----
  { id: 'cauldron_craft', category: 'alchemy', pattern: ['I I', 'I I', 'III'], key: { I: I.IronIngot }, out: [B.Cauldron, 1] },
  { id: 'glass_bottle',   category: 'alchemy', pattern: ['G G', ' G '], key: { G: B.Glass }, out: [I.GlassBottle, 3] },
  { id: 'sea_soup',       category: 'alchemy', station: 'cauldron', ingredients: [[I.RawFish, 1], [B.WildFlower, 1], [I.GlassBottle, 1]], out: [I.Soup, 1] },
  { id: 'frost_dew',      category: 'alchemy', station: 'cauldron', ingredients: [[B.Ice, 1], [I.CrystalShard, 1], [I.GlassBottle, 1]], out: [I.FrostDew, 1] },
  { id: 'warm_brew',      category: 'alchemy', station: 'cauldron', ingredients: [[I.Charcoal, 1], [B.WildFlower, 1], [I.GlassBottle, 1]], out: [I.WarmBrew, 1] },
  { id: 'cave_sight',     category: 'alchemy', station: 'cauldron', ingredients: [[B.GlowCrystal, 1], [I.GoldIngot, 1], [I.GlassBottle, 1]], out: [I.SightElixir, 1] },
  { id: 'vital_elixir',   category: 'alchemy', station: 'cauldron', ingredients: [[B.WildFlower, 2], [I.CrystalShard, 1], [I.GlassBottle, 1]], out: [I.VitalElixir, 1] },
  { id: 'feather_dew',    category: 'alchemy', station: 'cauldron', ingredients: [[I.Fiber, 2], [I.StarEssence, 1], [I.GlassBottle, 1]], out: [I.FeatherDew, 1] },
  { id: 'hearty_stew',    category: 'alchemy', station: 'cauldron', ingredients: [[I.Venison, 1], [B.StarShroomCap, 1], [I.Stick, 1]], out: [I.HeartyStew, 1] },
  { id: 'blossom_tart',   category: 'alchemy', ingredients: [[B.WildFlower, 1], [B.SkyBlossom, 1], [I.Fiber, 1]], out: [I.BlossomTart, 1] },
  { id: 'glowfish_skewer',category: 'alchemy', ingredients: [[I.RawFish, 1], [I.CrystalShard, 1], [I.Stick, 1]], out: [I.GlowfishSkewer, 1] },

  // ---- 7. dimensional (星盤製圖、捲軸與異界鑰匙前導: 5 組) ----
  { id: 'astrolabe_craft',category: 'dimensional', pattern: [' G ', 'CCC', 'P P'], key: { G: I.GoldIngot, C: I.CrystalShard, P: B.Planks }, out: [B.AstrolabeTable, 1] },
  { id: 'map_scroll',     category: 'dimensional', pattern: [' F ', 'FCF', ' F '], key: { F: I.Fiber, C: I.CrystalShard }, out: [I.MapScroll, 1] },
  { id: 'recall_scroll',  category: 'dimensional', pattern: [' S ', 'FEF', ' G '], key: { S: I.StarEssence, F: I.Fiber, E: B.GlowCrystal, G: I.GoldIngot }, out: [I.RecallScroll, 1] },
  { id: 'key_shard',       category: 'dimensional', pattern: ['G G', ' S ', 'C C'], key: { G: I.GoldIngot, S: I.Diamond, C: I.StarEssence }, out: [I.AncientKeyShard, 1] },
  { id: 'fish_bait',       category: 'dimensional', ingredients: [[I.Fiber, 2], [I.Stick, 1]], out: [I.RawFish, 1] },
  { id: 'aether_key',      category: 'dimensional', ingredients: [[I.AncientKeyShard, 1], [I.CrystalShard, 2], [B.FloatStone, 1]], out: [I.AetherKey, 1] },
  { id: 'pyro_key',        category: 'dimensional', ingredients: [[I.AncientKeyShard, 1], [I.Aetherium, 2], [B.Obsidian, 2]], out: [I.PyroKey, 1] },
  { id: 'astral_key',      category: 'dimensional', ingredients: [[I.AncientKeyShard, 1], [I.Aetherium, 2], [I.Pyrite, 2], [I.StarEssence, 1]], out: [I.AstralKey, 1] },
  { id: 'dimension_portal',category: 'dimensional', pattern: ['OGO', 'CSC', 'OGO'], key: { O: B.Obsidian, G: I.GoldIngot, C: B.GlowCrystal, S: I.StarEssence }, out: [B.DimensionPortal, 2] },
  { id: 'astral_core_ingot',category: 'dimensional', ingredients: [[I.Aetherium, 1], [I.Pyrite, 1], [I.Astralite, 1], [I.StarSteel, 1]], out: [I.AstralIngot, 2] },
  { id: 'nature_staff', category: 'tools', station: 'artisan', pattern: [' H ', ' C ', ' S '], key: { H: I.HeartOfTheGrove, C: I.CrystalShard, S: I.StarSteel }, out: [I.NatureStaff, 1] },

  // ---- v3.1 農耕畜牧、進階烹飪釀造、附魔、信標與載具 ----
  { id: 'wood_hoe',               category: 'tools',       pattern: ['PP', ' S', ' S'], key: { P: B.Planks, S: I.Stick }, out: [I.WoodHoe, 1] },
  { id: 'iron_hoe',               category: 'tools',       pattern: ['II', ' S', ' S'], key: { I: I.IronIngot, S: I.Stick }, out: [I.IronHoe, 1] },
  { id: 'watering_can',           category: 'tools',       pattern: ['I I', 'ICI', ' I '], key: { I: I.IronIngot, C: I.CrystalShard }, out: [I.WateringCan, 1] },
  { id: 'wheat_seeds_wild',       category: 'alchemy',     ingredients: [[I.Fiber, 2]], out: [I.WheatSeeds, 3] },
  { id: 'starfruit_seeds_craft',  category: 'alchemy',     ingredients: [[I.WheatSeeds, 1], [I.StarEssence, 1]], out: [I.StarfruitSeeds, 2] },
  { id: 'glow_tea_seeds_craft',   category: 'alchemy',     ingredients: [[I.WheatSeeds, 1], [I.CrystalShard, 1]], out: [I.GlowTeaSeeds, 2] },
  { id: 'snow_lotus_seeds_craft', category: 'alchemy',     ingredients: [[I.WheatSeeds, 1], [B.Snow, 1]], out: [I.SnowLotusSeeds, 2] },
  { id: 'feed_trough_mix',        category: 'alchemy',     ingredients: [[I.GoldenWheat, 1], [I.Fiber, 2]], out: [I.FeedMix, 3] },
  { id: 'golden_bread',           category: 'alchemy',     ingredients: [[I.GoldenWheat, 3]], out: [I.GoldenBread, 2] },
  { id: 'starfruit_cake',         category: 'alchemy',     station: 'cauldron', ingredients: [[I.GoldenWheat, 2], [I.FreshMilk, 1], [I.Starfruit, 2]], out: [I.StarfruitCake, 1] },
  { id: 'glow_tea_brew',          category: 'alchemy',     station: 'cauldron', ingredients: [[I.GlowTeaLeaf, 2], [I.GlassBottle, 1]], out: [I.GlowTeaBrew, 1] },
  { id: 'lotus_elixir',           category: 'alchemy',     station: 'cauldron', ingredients: [[I.SnowLotus, 1], [I.CrystalShard, 1], [I.GlassBottle, 1]], out: [I.LotusElixir, 1] },
  { id: 'swift_tonic',            category: 'alchemy',     station: 'cauldron', ingredients: [[I.Starfruit, 1], [I.Fiber, 1], [I.GlassBottle, 1]], out: [I.SwiftTonic, 1] },
  { id: 'strength_brew',          category: 'alchemy',     station: 'cauldron', ingredients: [[I.GoldenWheat, 1], [I.Coal, 1], [I.GlassBottle, 1]], out: [I.StrengthBrew, 1] },
  { id: 'regen_nectar',           category: 'alchemy',     station: 'cauldron', ingredients: [[I.SnowLotus, 1], [I.FreshMilk, 1], [I.GlassBottle, 1]], out: [I.RegenNectar, 1] },
  { id: 'lapis_crystal_craft',    category: 'resonance',   ingredients: [[I.CrystalShard, 2], [I.Coal, 1]], out: [I.LapisCrystal, 3] },
  { id: 'enchant_table_craft',    category: 'resonance',   pattern: [' G ', 'DLD', 'OOO'], key: { G: I.Diamond, D: I.LapisCrystal, L: I.StarEssence, O: B.Obsidian }, out: [B.EnchantTable, 1] },
  { id: 'waypoint_beacon_craft',  category: 'building',    pattern: ['GGG', 'GCG', 'SSS'], key: { G: B.Glass, C: B.GlowCrystal, S: B.Stone }, out: [B.WaypointBeacon, 1] },
  { id: 'wooden_sailboat_craft',  category: 'tools',       pattern: [' F ', 'PFP', 'PPP'], key: { F: I.Fiber, P: B.Planks }, out: [I.Sailboat, 1] },
  { id: 'resonance_skyship_craft',category: 'tools',       pattern: ['FFF', 'ISI', 'PGP'], key: { F: I.Fiber, I: I.IronIngot, S: I.StarSteel, P: B.Planks, G: B.GlowCrystal }, out: [I.Skyship, 1] },
  // ---- v3.2 地下礦車軌道與進階共鳴邏輯 ----
  { id: 'iron_rail',              category: 'building',    pattern: ['I I', 'ISI', 'I I'], key: { I: I.IronIngot, S: I.Stick }, out: [B.Rail, 8] },
  { id: 'powered_rail',           category: 'resonance',   pattern: ['G G', 'GCG', 'G G'], key: { G: I.GoldIngot, C: I.CrystalShard }, out: [B.PoweredRail, 4] },
  { id: 'hopper_chute',           category: 'resonance',   pattern: ['I I', 'ICI', ' I '], key: { I: I.IronIngot, C: B.Chest }, out: [B.HopperChute, 1] },
  { id: 'pressure_plate',         category: 'resonance',   ingredients: [[B.Stone, 2], [I.CrystalShard, 1]], out: [B.PressurePlate, 2] },
  { id: 'timer_relay',            category: 'resonance',   ingredients: [[B.Stone, 2], [I.GoldIngot, 1], [I.CrystalShard, 2]], out: [B.TimerRelay, 1] },
  { id: 'sound_sensor',           category: 'resonance',   ingredients: [[B.GlowCrystal, 1], [I.CrystalShard, 2], [B.DeepSlate, 2]], out: [B.SoundSensor, 1] },
  { id: 'piston_door',            category: 'resonance',   pattern: ['ISI', 'ICI', 'ISI'], key: { I: I.IronIngot, S: B.Stone, C: I.CrystalShard }, out: [B.PistonDoor, 1] },
  { id: 'minecart_craft',         category: 'tools',       pattern: ['I I', 'III'], key: { I: I.IronIngot }, out: [I.Minecart, 1] },
  { id: 'cargo_minecart_craft',   category: 'tools',       ingredients: [[I.Minecart, 1], [B.Chest, 1]], out: [I.CargoMinecart, 1] },
  // ---- v3.5.0 釣竿、誘餌、深海盛宴與潮汐護符 ----
  { id: 'wooden_fishing_rod',     category: 'tools',       pattern: ['  S', ' SF', 'S F'], key: { S: I.Stick, F: I.Fiber }, out: [I.WoodRod, 1] },
  { id: 'starlight_fishing_rod',  category: 'tools',       pattern: ['  I', ' IC', 'R P'], key: { I: I.StarSteel, C: I.CrystalShard, R: I.WoodRod, P: I.SunkenPearl }, out: [I.StarRod, 1] },
  { id: 'glow_bait_craft',        category: 'alchemy',     ingredients: [[I.Fiber, 1], [I.CrystalShard, 1]], out: [I.GlowBait, 4] },
  { id: 'glow_bait_crystal',      category: 'alchemy',     ingredients: [[I.RawFish, 1], [I.CrystalShard, 1]], out: [I.GlowBait, 6] },
  { id: 'seafood_platter_craft',  category: 'alchemy',     station: 'cauldron', ingredients: [[I.CookedFish, 1], [I.ReefSeahorse, 1], [I.StarNautilus, 1]], out: [I.SeafoodPlatter, 1] },
  { id: 'seafood_platter_koi',    category: 'alchemy',     station: 'cauldron', ingredients: [[I.BlossomKoi, 1], [I.AbyssAngler, 1], [I.SunkenPearl, 1]], out: [I.SeafoodPlatter, 1] },
  { id: 'tidecaller_charm_craft', category: 'resonance',   pattern: [' P ', 'SCS', ' P '], key: { P: I.SunkenPearl, S: I.SunkenCrownShard, C: I.AquaTalisman }, out: [I.TidecallerCharm, 1] },
];

function resolveCustomRecipeKey(k) {
  if (typeof k === 'number') return k;
  if (typeof k !== 'string') return 0;
  if (B[k] !== undefined) return B[k];
  if (I[k] !== undefined) return I[k];
  const hit = ITEM_LIST.find((it) => it.key === k);
  return hit ? hit.id : 0;
}

const COMPILED_CUSTOM_RECIPES = CUSTOM_RECIPES.map((r) => {
  const outId = resolveCustomRecipeKey(r.outKey) || r.outId;
  const spec = {
    id: r.id,
    category: r.category || 'building',
    station: r.station || undefined,
    out: [outId, r.qty || 1],
    anyLog: Boolean(r.anyLog),
    anyLeaf: Boolean(r.anyLeaf),
  };
  if (r.pattern && r.key) {
    spec.pattern = r.pattern;
    const km = {};
    for (const [ch, val] of Object.entries(r.key)) {
      km[ch] = resolveCustomRecipeKey(val);
    }
    spec.key = km;
  } else if (Array.isArray(r.ingredients)) {
    spec.ingredients = r.ingredients.map(([k, q]) => [resolveCustomRecipeKey(k), q || 1]);
  }
  return spec;
});

export const CRAFTING_RECIPES = Object.freeze([...RAW_RECIPES, ...COMPILED_CUSTOM_RECIPES].map(compileRecipe));

function trimGrid(grid, gridSize) {
  let minR = gridSize, maxR = -1, minC = gridSize, maxC = -1;
  const counts = new Map();
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const slot = grid[r * gridSize + c];
      const id = slot?.id || 0;
      if (!id) continue;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  if (maxR < 0) return null;
  const h = maxR - minR + 1, w = maxC - minC + 1;
  const rows = [];
  for (let r = 0; r < h; r++) {
    const row = [];
    for (let c = 0; c < w; c++) {
      const s = grid[(minR + r) * gridSize + (minC + c)];
      row.push(s?.id || 0);
    }
    rows.push(row);
  }
  return { h, w, rows, counts };
}

function matchIngredientId(actual, want, recipe) {
  if (actual === want) return true;
  if (!want || !actual || !recipe) return false;
  if (recipe.anyLog && want === B.Log && LOG_SET.has(actual)) return true;
  if (recipe.anyLeaf && want === B.Leaves && LEAF_SET.has(actual)) return true;
  return false;
}

export function ingredientGroup(id, recipe) {
  if (recipe?.anyLog && (id === B.Log || LOG_SET.has(id))) return LOG_GROUP;
  if (recipe?.anyLeaf && (id === B.Leaves || LEAF_SET.has(id))) return LEAF_GROUP;
  return null;
}

export function countRecipeIngredient(inv, id, recipe) {
  const grp = ingredientGroup(id, recipe);
  if (!grp) return countItem(inv, id);
  let total = 0;
  for (const gid of grp) total += countItem(inv, gid);
  return total;
}

export function consumeRecipeIngredients(inv, recipe) {
  for (const [id, qty] of recipe.cost) {
    const grp = ingredientGroup(id, recipe);
    if (!grp) {
      if (!consumeItems(inv, [[id, qty]])) return false;
      continue;
    }
    let rem = qty;
    const order = [id, ...grp.filter(g => g !== id)];
    for (const gid of order) {
      if (rem <= 0) break;
      const have = countItem(inv, gid);
      if (have > 0) {
        const take = Math.min(have, rem);
        consumeItems(inv, [[gid, take]]);
        rem -= take;
      }
    }
    if (rem > 0) return false;
  }
  return true;
}

export function canCraftAtStation(recipe, stationKind = null) {
  if (!recipe) return false;
  const req = recipe.station || 'pocket';
  if (req === 'pocket') return true;
  if (req === 'kiln') return false;
  return req === stationKind;
}

function matchPatternRows(trimmed, pattern, keyMap, mirrored, recipe = null) {
  const ph = pattern.length, pw = pattern[0].length;
  if (trimmed.h !== ph || trimmed.w !== pw) return false;
  for (let r = 0; r < ph; r++) {
    for (let c = 0; c < pw; c++) {
      const ch = pattern[r][mirrored ? pw - 1 - c : c];
      const want = ch === ' ' || ch === '.' ? 0 : keyMap[ch];
      if (!matchIngredientId(trimmed.rows[r][c], want, recipe)) return false;
    }
  }
  return true;
}

export function matchGrid(grid, gridSize = 2, allowArtisan = false) {
  const trimmed = trimGrid(grid, gridSize);
  if (!trimmed) return null;
  for (const r of CRAFTING_RECIPES) {
    if (r.station === 'kiln' || r.station === 'cauldron') continue;
    if (r.station === 'artisan' && !allowArtisan && gridSize < 3) continue;
    if (r.pattern) {
      const mp = r.matchPattern || r.pattern;
      if (matchPatternRows(trimmed, mp, r.key, false, r) || matchPatternRows(trimmed, mp, r.key, true, r)) {
        return r;
      }
    } else if (r.ingredients) {
      // 無序合成：比對每個格子的數量總合（支援任意木頭／樹葉群組映射）
      const effCounts = (r.anyLog || r.anyLeaf) ? new Map() : trimmed.counts;
      if (effCounts !== trimmed.counts) {
        for (const [cid, qty] of trimmed.counts) {
          const mapped = (r.anyLog && LOG_SET.has(cid)) ? B.Log
            : (r.anyLeaf && LEAF_SET.has(cid)) ? B.Leaves
            : cid;
          effCounts.set(mapped, (effCounts.get(mapped) || 0) + qty);
        }
      }
      if (r.cost.length !== effCounts.size) continue;
      let ok = true;
      for (const [id, qty] of r.cost) {
        if ((effCounts.get(id) || 0) !== qty) { ok = false; break; }
      }
      if (ok) return r;
    }
  }
  return null;
}

export function canCraftRecipe(inv, recipe) {
  if (!recipe) return false;
  for (const [id, qty] of recipe.cost) {
    if (countRecipeIngredient(inv, id, recipe) < qty) return false;
  }
  const sim = inv.map(s => (s ? { ...s } : null));
  if (!consumeRecipeIngredients(sim, recipe)) return false;
  return addItem(sim, recipe.out[0], recipe.out[1]) === 0;
}

export function craftBatch(inv, recipe, times = 1) {
  if (!recipe || times <= 0) return 0;
  let crafted = 0;
  const maxRuns = Math.min(64, Math.floor(times));
  for (let i = 0; i < maxRuns; i++) {
    if (!canCraftRecipe(inv, recipe)) break;
    consumeRecipeIngredients(inv, recipe);
    addItem(inv, recipe.out[0], recipe.out[1]);
    crafted++;
  }
  return crafted;
}

function pickAvailableSlot(pool, wantId, recipe, usedCounts) {
  const grp = ingredientGroup(wantId, recipe);
  const candidates = grp ? [wantId, ...grp.filter(g => g !== wantId)] : [wantId];
  for (const gid of candidates) {
    for (let i = 0; i < pool.length; i++) {
      const s = pool[i];
      if (!s || s.id !== gid) continue;
      const used = usedCounts[i] || 0;
      const have = s.count || 1;
      if (have > used) {
        usedCounts[i] = used + 1;
        const unit = { id: gid, count: 1 };
        if (typeof s.dur === 'number') unit.dur = s.dur;
        if (typeof s.maxDur === 'number') unit.maxDur = s.maxDur;
        if (Array.isArray(s.affixes) && s.affixes.length > 0) unit.affixes = [...s.affixes];
        if (s.enchants && typeof s.enchants === 'object' && Object.keys(s.enchants).length > 0) unit.enchants = { ...s.enchants };
        return unit;
      }
    }
  }
  return null;
}

export function autoFillGrid(inv, recipe, gridSize = 3, extraPool = null) {
  const grid = Array(gridSize * gridSize).fill(null);
  if (!recipe) return grid;
  const pool = Array.isArray(extraPool) ? [...inv, ...extraPool] : inv;
  const usedCounts = Array(pool.length).fill(0);
  if (recipe.pattern) {
    const pat = (recipe.pattern.length <= gridSize && recipe.pattern[0].length <= gridSize)
      ? recipe.pattern
      : (recipe.matchPattern || recipe.pattern);
    const ph = pat.length, pw = pat[0].length;
    if (ph > gridSize || pw > gridSize) return grid;
    for (let r = 0; r < ph; r++) {
      for (let c = 0; c < pw; c++) {
        const ch = pat[r][c];
        if (ch === ' ' || ch === '.') continue;
        const chosen = pickAvailableSlot(pool, recipe.key[ch], recipe, usedCounts);
        if (!chosen) return Array(gridSize * gridSize).fill(null);
        grid[r * gridSize + c] = chosen;
      }
    }
    return grid;
  }
  let idx = 0;
  for (const [id, qty] of recipe.cost) {
    for (let q = 0; q < qty; q++) {
      if (idx >= grid.length) return Array(gridSize * gridSize).fill(null);
      const chosen = pickAvailableSlot(pool, id, recipe, usedCounts);
      if (!chosen) return Array(gridSize * gridSize).fill(null);
      grid[idx++] = chosen;
    }
  }
  return grid;
}

export function unlockRecipesForItem(discovered, itemId) {
  const newlyUnlocked = [];
  for (const r of CRAFTING_RECIPES) {
    if (discovered.has(r.id)) continue;
    if (r.cost.some(([cid]) => cid === itemId || Boolean(ingredientGroup(cid, r)?.includes(itemId)))) {
      discovered.add(r.id);
      newlyUnlocked.push(r);
    }
  }
  return newlyUnlocked;
}

export function filterRecipes({ category = 'all', query = '', inv = null, discovered = null, craftableOnly = false, showAll = false, lang = 'zh-Hant' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  return CRAFTING_RECIPES.filter((r) => {
    if (category && category !== 'all' && r.category !== category) return false;
    if (!showAll && discovered && !discovered.has(r.id)) return false;
    if (craftableOnly && inv && !canCraftRecipe(inv, r)) return false;
    if (q) {
      const nm = entryName(r.out[0], lang).toLowerCase();
      if (!nm.includes(q) && !r.id.includes(q)) return false;
    }
    return true;
  });
}
