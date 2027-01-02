// AI 地圖藍圖編譯器（純邏輯，零 DOM）：將簡潔的高階建築 DSL JSON 編譯為完整 Above the World v2 存檔。
import { SIZE, HEIGHT, SEA, DEFAULT_DIM, B, key, chunkCoord, index } from './constants.js';
import { BLOCKS, blockOf, isSolid } from './blocks.js';
import { ITEM_LIST } from './items.js';
import { seedOf, hash, fbm2 } from './noise.js';
import { SAVE_FORMAT, SAVE_VERSION, serialize, validate } from './save.js';
import { BlockEntityStore } from './blockEntities.js';
import { DIMENSIONS, getDimension } from './dimensions.js';
import { CUSTOM_BLOCK_ALIASES, CUSTOM_BLOCK_DEFS } from './customBlockDefs.js';

export const BLUEPRINT_FORMAT = 'above-the-world-blueprint';
export const BLUEPRINT_VERSION = 1;

const MAX_TRANSFORM_DEPTH = 4;
const DEFAULT_MAX_BLOCKS = 650000;

function num(v, fallback) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export const VALID_BOSS_IDS = Object.freeze([
  'sylvan_heartwarden',
  'abyssal_leviathan',
  'ignis_forge_lord',
  'astral_weaver',
  'aether_archon',
  'crystal_monarch',
  'obsidian_colossus',
]);

export function defaultBossForDim(dimId) {
  if (dimId === 'aetheris') return 'aether_archon';
  if (dimId === 'pyroclasm') return 'ignis_forge_lord';
  if (dimId === 'astral_rift') return 'astral_weaver';
  return 'crystal_monarch';
}

const BLOCK_ALIASES = Object.freeze({
  air: B.Air,
  empty: B.Air,
  none: B.Air,
  grass_block: B.Grass,
  grass: B.Grass,
  dirt: B.Dirt,
  soil: B.Dirt,
  stone: B.Stone,
  rock: B.Stone,
  stone_bricks: B.BasaltHex,
  stone_brick: B.BasaltHex,
  smooth_stone: B.Stone,
  cobble: B.Cobblestone,
  cobblestone: B.Cobblestone,
  sand: B.Sand,
  red_sand: B.RedSand,
  sandstone: B.Sandstone,
  gravel: B.Gravel,
  clay: B.Clay,
  brick: B.Bricks,
  bricks: B.Bricks,
  red_brick: B.Bricks,
  terracotta: B.Terracotta,
  wood: B.Log,
  log: B.Log,
  oak_log: B.Log,
  oak_wood: B.Log,
  spruce_log: B.SpruceLog,
  birch_log: B.BirchLog,
  jungle_log: B.JungleLog,
  cherry_log: B.CherryLog,
  sakura_log: B.CherryLog,
  amber_log: B.AmberLog,
  planks: B.Planks,
  oak_planks: B.Planks,
  wood_planks: B.Planks,
  wooden_planks: B.Planks,
  spruce_planks: B.Planks,
  birch_planks: B.Planks,
  leaves: B.Leaves,
  oak_leaves: B.Leaves,
  spruce_leaves: B.SpruceLeaves,
  birch_leaves: B.BirchLeaves,
  jungle_leaves: B.JungleLeaves,
  cherry_leaves: B.CherryLeaves,
  sakura_leaves: B.CherryLeaves,
  crimson_leaves: B.CrimsonLeaves,
  glass: B.Glass,
  glass_pane: B.Glass,
  window: B.Glass,
  water: B.Water,
  lava: B.Lava,
  magma: B.Lava,
  hot_spring: B.HotSpring,
  onsen: B.HotSpring,
  snow: B.Snow,
  ice: B.Ice,
  obsidian: B.Obsidian,
  obsidian_brick: B.ObsidianBrick,
  obsidian_bricks: B.ObsidianBrick,
  deepslate: B.DeepSlate,
  deep_slate: B.DeepSlate,
  basalt: B.BasaltHex,
  basalt_hex: B.BasaltHex,
  basalt_pillar: B.BasaltPillar,
  pillar: B.BasaltPillar,
  column: B.BasaltPillar,
  slab: B.WoodSlab,
  wood_slab: B.WoodSlab,
  stone_slab: B.StoneSlab,
  stairs: B.WoodStairs,
  wood_stairs: B.WoodStairs,
  oak_stairs: B.WoodStairs,
  stone_stairs: B.StoneStairs,
  fence: B.WoodFence,
  wood_fence: B.WoodFence,
  door: B.WoodDoor,
  wood_door: B.WoodDoor,
  trapdoor: B.Trapdoor,
  torch: B.Torch,
  lantern: B.Lantern,
  glowstone: B.GlowCrystal,
  glow_crystal: B.GlowCrystal,
  crystal: B.GlowCrystal,
  sea_lantern: B.SeaLanternBlock,
  sea_lantern_block: B.SeaLanternBlock,
  amber: B.AmberBlock,
  amber_block: B.AmberBlock,
  salt: B.SaltCrust,
  salt_crust: B.SaltCrust,
  float_stone: B.FloatStone,
  mycelium: B.MyceliumGrass,
  shroom_stem: B.StarShroomStem,
  shroom_cap: B.StarShroomCap,
  bamboo: B.CrimsonBamboo,
  crimson_bamboo: B.CrimsonBamboo,
  flower: B.WildFlower,
  wild_flower: B.WildFlower,
  sky_blossom: B.SkyBlossom,
  blossom: B.SkyBlossom,
  cactus: B.Cactus,
  savanna_grass: B.SavannaGrass,
  aether_grass: B.AetherGrass,
  aether_stone: B.AetherStone,
  marble: B.GildedMarble ?? B.AetherStone,
  white_stone: B.AetherStone,
  aetherium: B.AetheriumOre,
  pyro_stone: B.PyroStone,
  pyrite: B.PyriteOre,
  astral_stone: B.AstralStone,
  astral_crystal: B.AstralCrystalBlock,
  astralite: B.AstraliteOre,
  portal: B.DimensionPortal,
  dimension_portal: B.DimensionPortal,
  altar: B.BossAltar,
  boss_altar: B.BossAltar,
  monument: B.StarMonument,
  star_monument: B.StarMonument,
  beacon: B.WaypointBeacon,
  waypoint_beacon: B.WaypointBeacon,
  bench: B.ArtisanBench,
  crafting_table: B.ArtisanBench,
  artisan_bench: B.ArtisanBench,
  kiln: B.Kiln,
  furnace: B.Kiln,
  resonance_altar: B.ResonanceAltar,
  cauldron: B.Cauldron,
  astrolabe: B.AstrolabeTable,
  astrolabe_table: B.AstrolabeTable,
  bookshelf: B.OrnateBookshelf ?? B.ArtisanBench,
  enchant_table: B.EnchantTable,
  enchanting_table: B.EnchantTable,
  chest: B.Chest,
  sign: B.Sign,
  campfire: B.Campfire,
  bed: B.Bed,
  windmill: B.Windmill,
  solar_crystal: B.SolarCrystal,
  resonance_pillar: B.ResonancePillar,
  resonance_prism: B.ResonancePrism,
  levitation_pad: B.LevitationPad,
  beam_gate: B.BeamGate,
  warp_pad: B.WarpPad,
  farmland: B.Farmland,
  wheat: B.CropWheat,
  starfruit: B.CropStarfruit,
  glow_tea: B.CropGlowTea,
  snow_lotus: B.CropSnowLotus,
  rail: B.Rail,
  powered_rail: B.PoweredRail,
  hopper: B.HopperChute,
  pressure_plate: B.PressurePlate,
  timer_relay: B.TimerRelay,
  sound_sensor: B.SoundSensor,
  piston_door: B.PistonDoor,
  gold_ore: B.GoldOre,
  iron_ore: B.IronOre,
  coal_ore: B.CoalOre,
  diamond_ore: B.DiamondOre,
  ...CUSTOM_BLOCK_ALIASES,
});

const BLOCK_KEY_MAP = new Map();
const BLOCK_NAME_MAP = new Map();
for (const blk of BLOCKS) {
  BLOCK_KEY_MAP.set(blk.key.toLowerCase(), blk.id);
  BLOCK_NAME_MAP.set(blk.name.trim(), blk.id);
}

const ITEM_KEY_MAP = new Map();
const ITEM_NAME_MAP = new Map();
for (const it of ITEM_LIST) {
  ITEM_KEY_MAP.set(it.key.toLowerCase(), it.id);
  ITEM_NAME_MAP.set(it.name.trim(), it.id);
}

function normKey(raw) {
  return String(raw).trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function resolveBlock(ref, palette = null, depth = 0) {
  if (depth > 4) return { id: B.Stone, fallback: true };
  if (typeof ref === 'number' && Number.isInteger(ref)) {
    if (ref >= 0 && ref < BLOCKS.length) return { id: ref, fallback: false };
    return { id: B.Stone, fallback: true };
  }
  if (typeof ref !== 'string') return { id: B.Stone, fallback: true };
  const s = ref.trim();
  if (!s) return { id: B.Air, fallback: false };
  if (s.startsWith('$') && palette && typeof palette === 'object') {
    const pKey = s.slice(1);
    if (Object.hasOwn(palette, pKey)) {
      return resolveBlock(palette[pKey], palette, depth + 1);
    }
  }
  if (palette && typeof palette === 'object' && Object.hasOwn(palette, s) && !s.startsWith('$')) {
    const val = palette[s];
    if (val !== ref) return resolveBlock(val, palette, depth + 1);
  }
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (n >= 0 && n < BLOCKS.length) return { id: n, fallback: false };
  }
  const lower = s.toLowerCase();
  const norm = normKey(s);
  if (BLOCK_KEY_MAP.has(lower)) return { id: BLOCK_KEY_MAP.get(lower), fallback: false };
  if (BLOCK_KEY_MAP.has(norm)) return { id: BLOCK_KEY_MAP.get(norm), fallback: false };
  if (BLOCK_NAME_MAP.has(s)) return { id: BLOCK_NAME_MAP.get(s), fallback: false };
  if (Object.hasOwn(BLOCK_ALIASES, norm)) return { id: BLOCK_ALIASES[norm], fallback: false };
  return { id: B.Stone, fallback: true };
}

export function resolveItem(ref) {
  if (typeof ref === 'number' && Number.isInteger(ref)) {
    if ((ref >= 1 && ref < BLOCKS.length) || ITEM_LIST.some((it) => it.id === ref)) {
      return { id: ref, fallback: false };
    }
    return { id: 1005, fallback: true };
  }
  if (typeof ref !== 'string') return { id: 1005, fallback: true };
  const s = ref.trim();
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return resolveItem(n);
  }
  const lower = s.toLowerCase();
  const norm = normKey(s);
  if (ITEM_KEY_MAP.has(lower)) return { id: ITEM_KEY_MAP.get(lower), fallback: false };
  if (ITEM_KEY_MAP.has(norm)) return { id: ITEM_KEY_MAP.get(norm), fallback: false };
  if (ITEM_NAME_MAP.has(s)) return { id: ITEM_NAME_MAP.get(s), fallback: false };
  const br = resolveBlock(s);
  if (!br.fallback && br.id > 0) return br;
  return { id: 1005, fallback: true };
}

function stripJsonCommentsAndTrailingCommas(raw) {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < raw.length && raw[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

export function extractJsonFromText(text) {
  if (text && typeof text === 'object' && !Array.isArray(text)) {
    return { ok: true, data: text, error: null };
  }
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, data: null, error: '藍圖內容為空' };
  }
  const candidates = [];
  const trimmed = text.trim();
  candidates.push(trimmed);

  const fenceRe = /```(?:json|jsonc|javascript|js)?\s*([\s\S]*?)```/gi;
  for (const m of trimmed.matchAll(fenceRe)) {
    if (m[1]?.trim()) candidates.push(m[1].trim());
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  let lastErr = '無法解析 JSON';
  const parsedObjs = [];
  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedObjs.push(parsed);
        if (parsed.format === BLUEPRINT_FORMAT || Array.isArray(parsed.ops)) {
          return { ok: true, data: parsed, error: null };
        }
      }
    } catch (e) {
      lastErr = e.message;
    }
    try {
      const cleaned = stripJsonCommentsAndTrailingCommas(cand);
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedObjs.push(parsed);
        if (parsed.format === BLUEPRINT_FORMAT || Array.isArray(parsed.ops)) {
          return { ok: true, data: parsed, error: null };
        }
      }
    } catch (e) {
      lastErr = e.message;
    }
  }
  if (parsedObjs.length > 0) return { ok: true, data: parsedObjs[0], error: null };
  return { ok: false, data: null, error: `無法從文字中擷取有效 JSON 藍圖：${lastErr}` };
}

function posKey(x, y, z) {
  return `${x},${y},${z}`;
}

export class VoxelCanvas {
  cells = new Map();
  blockEntities = new BlockEntityStore();
  waypoints = [];
  dimId = DEFAULT_DIM;
  maxY = HEIGHT - 2;
  maxBlocks = DEFAULT_MAX_BLOCKS;
  capped = false;
  minX = Infinity;
  maxX = -Infinity;
  minY = Infinity;
  maxYUsed = -Infinity;
  minZ = Infinity;
  maxZ = -Infinity;

  constructor(dimId = DEFAULT_DIM, maxBlocks = DEFAULT_MAX_BLOCKS) {
    this.dimId = DIMENSIONS[dimId] ? dimId : DEFAULT_DIM;
    this.maxY = this.dimId === 'pyroclasm' ? 126 : HEIGHT - 2;
    this.maxBlocks = Math.max(1000, Math.floor(maxBlocks || DEFAULT_MAX_BLOCKS));
  }

  get count() {
    return this.cells.size;
  }

  get bounds() {
    if (this.cells.size === 0) {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0, width: 0, height: 0, depth: 0 };
    }
    return {
      minX: this.minX,
      maxX: this.maxX,
      minY: this.minY,
      maxY: this.maxYUsed,
      minZ: this.minZ,
      maxZ: this.maxZ,
      width: this.maxX - this.minX + 1,
      height: this.maxYUsed - this.minY + 1,
      depth: this.maxZ - this.minZ + 1,
    };
  }

  set(x, y, z, b, m = 0) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    const zi = Math.round(z);
    if (!Number.isFinite(xi) || !Number.isFinite(yi) || !Number.isFinite(zi)) return false;
    if (yi < 1 || yi > this.maxY) return false;
    const bi = Number.isInteger(b) && b >= 0 && b < BLOCKS.length ? b : B.Stone;
    const mi = (Number(m) || 0) & 0xff;
    const k = posKey(xi, yi, zi);
    if (!this.cells.has(k)) {
      if (this.cells.size >= this.maxBlocks) {
        this.capped = true;
        return false;
      }
      if (xi < this.minX) this.minX = xi;
      if (xi > this.maxX) this.maxX = xi;
      if (yi < this.minY) this.minY = yi;
      if (yi > this.maxYUsed) this.maxYUsed = yi;
      if (zi < this.minZ) this.minZ = zi;
      if (zi > this.maxZ) this.maxZ = zi;
    }
    this.cells.set(k, { x: xi, y: yi, z: zi, b: bi, m: mi });
    return true;
  }

  get(x, y, z) {
    return this.cells.get(posKey(Math.round(x), Math.round(y), Math.round(z))) ?? null;
  }

  delete(x, y, z) {
    return this.cells.delete(posKey(Math.round(x), Math.round(y), Math.round(z)));
  }

  forEach(fn) {
    for (const v of this.cells.values()) fn(v.x, v.y, v.z, v.b, v.m);
  }

  toWorldEdits(dimId = this.dimId) {
    const edits = {};
    const metaEdits = {};
    const chunks = new Set();
    const maxAllowedY = dimId === 'pyroclasm' ? 126 : HEIGHT - 2;
    for (const cell of this.cells.values()) {
      if (cell.y < 1 || cell.y > maxAllowedY) continue;
      const cx = chunkCoord(cell.x);
      const cz = chunkCoord(cell.z);
      const ck = key(cx, cz);
      chunks.add(ck);
      const lx = cell.x - cx * SIZE;
      const lz = cell.z - cz * SIZE;
      const idx = index(lx, cell.y, lz);
      if (!edits[ck]) edits[ck] = [];
      edits[ck].push([idx, cell.b]);
      if (cell.m !== 0) {
        if (!metaEdits[ck]) metaEdits[ck] = [];
        metaEdits[ck].push([idx, cell.m & 0xff]);
      }
    }
    return { edits, metaEdits, chunkCount: chunks.size };
  }
}

// meta 旋轉／鏡射工具（與 src/mesh.js 方向編碼一致）
// stairs: 0=+X high, 1=-X high, 2=+Z high, 3=-Z high
// door: 0=-Z edge, 1=+X edge, 2=+Z edge, 3=-X edge, bit 4 = opened
// custom rotatable: 0=+Z (south), 1=-X (west), 2=-Z (north), 3=+X (east)
function rotateDir90(infoOrShape, meta, steps) {
  const s = ((steps % 4) + 4) % 4;
  if (s === 0) return meta;
  const info = typeof infoOrShape === 'string' ? { shape: infoOrShape } : (infoOrShape || {});
  const shape = info.shape || 'cube';
  if (shape === 'stairs') {
    const map = [2, 3, 1, 0]; // (+X)->(+Z)->(-X)->(-Z)
    let d = meta & 3;
    for (let i = 0; i < s; i++) d = map[d];
    return (meta & ~3) | d;
  }
  if (shape === 'door') {
    const map = [1, 2, 3, 0]; // (-Z)->(+X)->(+Z)->(-X)
    let d = meta & 3;
    for (let i = 0; i < s; i++) d = map[d];
    return (meta & ~3) | d;
  }
  if (shape === 'custom' && info.rotatable) {
    return (meta & ~3) | (((meta & 3) + s) & 3);
  }
  if (shape === 'rail') {
    return (s & 1) ? (meta ^ 1) : meta;
  }
  if (shape === 'torch') {
    const d = meta & 7;
    if (d === 0) return meta;
    // 1:+X, 2:-X, 3:+Z, 4:-Z
    const tMap = [0, 3, 4, 2, 1];
    let cur = d;
    for (let i = 0; i < s; i++) cur = tMap[cur] || 0;
    return (meta & ~7) | cur;
  }
  return meta;
}

function mirrorMeta(infoOrShape, meta, mx, mz) {
  const info = typeof infoOrShape === 'string' ? { shape: infoOrShape } : (infoOrShape || {});
  const shape = info.shape || 'cube';
  let out = meta;
  if (shape === 'stairs') {
    let d = out & 3;
    if (mx && (d === 0 || d === 1)) d ^= 1;
    if (mz && (d === 2 || d === 3)) d ^= 1;
    out = (out & ~3) | d;
  } else if (shape === 'door') {
    let d = out & 3;
    if (mx && (d === 1 || d === 3)) d = d === 1 ? 3 : 1;
    if (mz && (d === 0 || d === 2)) d = d === 0 ? 2 : 0;
    out = (out & ~3) | d;
  } else if (shape === 'custom' && info.rotatable) {
    let d = out & 3;
    if (mx && (d === 1 || d === 3)) d = d === 1 ? 3 : 1;
    if (mz && (d === 0 || d === 2)) d = d === 0 ? 2 : 0;
    out = (out & ~3) | d;
  } else if (shape === 'torch') {
    let d = out & 7;
    if (mx && (d === 1 || d === 2)) d = d === 1 ? 2 : 1;
    if (mz && (d === 3 || d === 4)) d = d === 3 ? 4 : 3;
    out = (out & ~7) | d;
  }
  return out;
}

function makeTransform(ox, oy, oz) {
  return {
    mapPoint: (x, y, z) => [Math.round(x + ox), Math.round(y + oy), Math.round(z + oz)],
    mapMeta: (_b, m) => m,
    ox,
    oy,
    oz,
  };
}

function composeMirrorTransform(base, axis, cx, cz) {
  const mx = axis === 'x' || axis === 'xz' || axis === 'both';
  const mz = axis === 'z' || axis === 'xz' || axis === 'both';
  return {
    ox: base.ox,
    oy: base.oy,
    oz: base.oz,
    mapPoint: (x, y, z) => {
      const nx = mx ? 2 * cx - x : x;
      const nz = mz ? 2 * cz - z : z;
      return base.mapPoint(nx, y, nz);
    },
    mapMeta: (b, m) => base.mapMeta(b, mirrorMeta(blockOf(b), m, mx, mz)),
  };
}

function composeShiftTransform(base, dx, dy, dz) {
  return {
    ox: base.ox,
    oy: base.oy,
    oz: base.oz,
    mapPoint: (x, y, z) => base.mapPoint(x + dx, y + dy, z + dz),
    mapMeta: (b, m) => base.mapMeta(b, m),
  };
}

function composeRotateTransform(base, steps, cx, cz) {
  const s = ((steps % 4) + 4) % 4;
  return {
    ox: base.ox,
    oy: base.oy,
    oz: base.oz,
    mapPoint: (x, y, z) => {
      const dx = x - cx;
      const dz = z - cz;
      let rx = dx;
      let rz = dz;
      if (s === 1) { rx = -dz; rz = dx; }
      else if (s === 2) { rx = -dx; rz = -dz; }
      else if (s === 3) { rx = dz; rz = -dx; }
      return base.mapPoint(cx + rx, y, cz + rz);
    },
    mapMeta: (b, m) => base.mapMeta(b, rotateDir90(blockOf(b), m, s)),
  };
}

function composeArbitraryRotateTransform(base, rad, cx, cz) {
  const cs = Math.cos(rad);
  const sn = Math.sin(rad);
  const snapSteps = Math.round((rad / (Math.PI / 2))) & 3;
  return {
    ox: base.ox,
    oy: base.oy,
    oz: base.oz,
    mapPoint: (x, y, z) => {
      const dx = x - cx;
      const dz = z - cz;
      return base.mapPoint(Math.round(cx + dx * cs - dz * sn), y, Math.round(cz + dx * sn + dz * cs));
    },
    mapMeta: (b, m) => base.mapMeta(b, rotateDir90(blockOf(b), m, snapSteps)),
  };
}

function dirToMeta(shape, dir) {
  const d = String(dir || 'south').toLowerCase();
  if (shape === 'stairs') {
    if (d === 'east' || d === '+x' || d === 'x') return 0;
    if (d === 'west' || d === '-x') return 1;
    if (d === 'south' || d === '+z' || d === 'z') return 2;
    return 3; // north / -z
  }
  if (shape === 'door') {
    if (d === 'north' || d === '-z') return 0;
    if (d === 'east' || d === '+x') return 1;
    if (d === 'south' || d === '+z') return 2;
    return 3; // west / -x
  }
  return 0;
}

function createCompilerCtx(canvas, palette, seed, warnings) {
  const fallbackSeen = new Set();
  const blk = (ref, defaultId = B.Stone) => {
    if (ref === undefined || ref === null) return defaultId;
    const res = resolveBlock(ref, palette);
    if (res.fallback && !fallbackSeen.has(String(ref))) {
      fallbackSeen.add(String(ref));
      warnings.push(`未知方塊「${ref}」，已改用 ${blockOf(res.id).key}`);
    }
    return res.id;
  };
  const put = (tf, x, y, z, b, m = 0) => {
    const [wx, wy, wz] = tf.mapPoint(x, y, z);
    const wm = tf.mapMeta(b, m);
    canvas.set(wx, wy, wz, b, wm);
  };
  const putChest = (tf, x, y, z, loot = []) => {
    const [wx, wy, wz] = tf.mapPoint(x, y, z);
    canvas.set(wx, wy, wz, B.Chest, 0);
    const slots = Array(27).fill(null);
    if (Array.isArray(loot)) {
      for (let i = 0; i < Math.min(27, loot.length); i++) {
        const entry = loot[i];
        if (!entry) continue;
        if (Array.isArray(entry)) {
          const it = resolveItem(entry[0]);
          const qty = Math.max(1, Math.min(64, Math.round(Number(entry[1]) || 1)));
          slots[i] = { id: it.id, count: qty };
        } else if (typeof entry === 'object' && entry.id !== undefined) {
          const it = resolveItem(entry.id);
          const qty = Math.max(1, Math.min(64, Math.round(Number(entry.count ?? entry.qty) || 1)));
          slots[i] = { id: it.id, count: qty };
        } else {
          const it = resolveItem(entry);
          slots[i] = { id: it.id, count: 1 };
        }
      }
    }
    canvas.blockEntities.set(canvas.dimId, wx, wy, wz, { type: 'chest', slots });
  };
  const putSign = (tf, x, y, z, lines = []) => {
    const [wx, wy, wz] = tf.mapPoint(x, y, z);
    canvas.set(wx, wy, wz, B.Sign, 0);
    const arr = Array.isArray(lines) ? lines : String(lines ?? '').split('\n');
    const clean = [0, 1, 2, 3].map((i) => String(arr[i] ?? '').slice(0, 28));
    canvas.blockEntities.set(canvas.dimId, wx, wy, wz, { type: 'sign', lines: clean });
  };
  const putBossAltar = (tf, x, y, z, bossId) => {
    const [wx, wy, wz] = tf.mapPoint(x, y, z);
    let cleanBossId = String(bossId || '').trim().toLowerCase();
    if (!VALID_BOSS_IDS.includes(cleanBossId)) {
      if (cleanBossId) warnings.push(`未知首領「${bossId}」，已改用 ${defaultBossForDim(canvas.dimId)}`);
      cleanBossId = defaultBossForDim(canvas.dimId);
    }
    canvas.set(wx, wy, wz, B.BossAltar, 0);
    canvas.blockEntities.set(canvas.dimId, wx, wy, wz, {
      type: 'boss_altar',
      bossId: cleanBossId,
      awakened: false,
    });
  };
  return { canvas, palette, seed, warnings, blk, put, putChest, putSign, putBossAltar };
}

function drawLine3D(ctx, tf, x0, y0, z0, x1, y1, z1, b, m = 0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ctx.put(tf, Math.round(x0 + dx * t), Math.round(y0 + dy * t), Math.round(z0 + dz * t), b, m);
  }
}

function placeTree(ctx, tf, x, y, z, species = 'oak', height = null, withLanterns = false) {
  const sp = String(species || 'oak').toLowerCase();
  const hRand = hash(x + 17, z + 31, ctx.seed ^ 0x3377);
  if (sp === 'bamboo' || sp === 'crimson_bamboo') {
    const h = height ?? (7 + Math.floor(hRand * 5));
    for (let i = 0; i < h; i++) ctx.put(tf, x, y + i, z, B.CrimsonBamboo);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) + Math.abs(dz) <= 1) ctx.put(tf, x + dx, y + h, z + dz, B.CrimsonLeaves);
      }
    }
    ctx.put(tf, x, y + h + 1, z, B.CrimsonLeaves);
    return;
  }
  if (sp === 'shroom' || sp === 'star_shroom') {
    const h = height ?? (6 + Math.floor(hRand * 4));
    for (let i = 0; i < h; i++) ctx.put(tf, x, y + i, z, B.StarShroomStem);
    const r = 3;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const d = Math.hypot(dx, dz);
        if (d <= r + 0.15) ctx.put(tf, x + dx, y + h, z + dz, B.StarShroomCap);
        if (d <= r - 0.8) ctx.put(tf, x + dx, y + h + 1, z + dz, B.StarShroomCap);
      }
    }
    ctx.put(tf, x, y + h + 2, z, B.StarShroomCap);
    return;
  }
  if (sp === 'spruce' || sp === 'pine') {
    const h = height ?? (9 + Math.floor(hRand * 4));
    for (let i = 0; i < h; i++) ctx.put(tf, x, y + i, z, B.SpruceLog);
    for (let ly = 3; ly <= h + 1; ly++) {
      const r = Math.max(0, Math.round((h + 1 - ly) * 0.42));
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) + Math.abs(dz) <= r + 1 && (dx !== 0 || dz !== 0 || ly >= h)) {
            ctx.put(tf, x + dx, y + ly, z + dz, B.SpruceLeaves);
          }
        }
      }
    }
    ctx.put(tf, x, y + h + 1, z, B.SpruceLeaves);
    return;
  }
  if (sp === 'palm') {
    const h = height ?? (7 + Math.floor(hRand * 3));
    const leanX = hRand > 0.5 ? 1 : -1;
    let tx = x;
    for (let i = 0; i < h; i++) {
      if (i > 1 && i % 3 === 0) tx += leanX;
      ctx.put(tf, tx, y + i, z, B.JungleLog);
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const len = Math.abs(dx) + Math.abs(dz) === 1 ? 3 : 2;
      for (let k = 1; k <= len; k++) {
        ctx.put(tf, tx + dx * k, y + h - (k === len ? 1 : 0), z + dz * k, B.JungleLeaves);
      }
    }
    ctx.put(tf, tx, y + h, z, B.JungleLeaves);
    return;
  }

  let logB = B.Log;
  let leafB = B.Leaves;
  if (sp === 'cherry' || sp === 'sakura') { logB = B.CherryLog; leafB = B.CherryLeaves; }
  else if (sp === 'birch') { logB = B.BirchLog; leafB = B.BirchLeaves; }
  else if (sp === 'amber') { logB = B.AmberLog; leafB = B.AmberBlock; }
  else if (sp === 'aether') { logB = B.BirchLog; leafB = B.CherryLeaves; }

  const h = height ?? (sp === 'amber' ? 9 : sp === 'cherry' || sp === 'aether' ? 7 : 6);
  for (let i = 0; i < h; i++) {
    ctx.put(tf, x, y + i, z, logB);
    if (sp === 'amber' && i < 2) {
      ctx.put(tf, x + 1, y + i, z, logB);
      ctx.put(tf, x, y + i, z + 1, logB);
    }
  }
  const rad = sp === 'amber' ? 4 : (sp === 'cherry' || sp === 'aether') ? 3 : 2;
  const topY = y + h;
  for (let dy = -1; dy <= 2; dy++) {
    const lr = dy === 2 ? Math.max(1, rad - 2) : dy === 1 ? Math.max(1, rad - 1) : rad;
    for (let dx = -lr; dx <= lr; dx++) {
      for (let dz = -lr; dz <= lr; dz++) {
        const dist = Math.hypot(dx, dz) + Math.abs(dy) * 0.45;
        if (dist <= rad + 0.55) {
          if (sp === 'amber' && Math.abs(dx) === lr && Math.abs(dz) === lr && dy <= 0) continue;
          const bUse = sp === 'amber'
            ? (hash(x + dx, y + dy + z + dz, ctx.seed) > 0.72 ? B.AmberBlock : B.CrimsonLeaves)
            : leafB;
          ctx.put(tf, x + dx, topY + dy - (sp === 'cherry' ? 0 : 1), z + dz, bUse);
        }
      }
    }
  }
  // 優雅的枝條垂花或燈籠
  if (sp === 'cherry' || sp === 'aether') {
    for (const [bx, bz] of [[rad - 1, 0], [-(rad - 1), 0], [0, rad - 1], [0, -(rad - 1)]]) {
      ctx.put(tf, x + bx, topY - 1, z + bz, logB);
      if (withLanterns) ctx.put(tf, x + bx, topY - 2, z + bz, B.Lantern);
      else if (hash(x + bx, z + bz, ctx.seed ^ 99) > 0.45) ctx.put(tf, x + bx, topY - 2, z + bz, sp === 'aether' ? B.SkyBlossom : leafB);
    }
  } else if (withLanterns) {
    ctx.put(tf, x + 2, topY - 2, z, B.Lantern);
    ctx.put(tf, x - 2, topY - 2, z, B.Lantern);
  }
}

function buildHouse(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const w = Math.max(5, Math.min(28, Math.round(Number(op.w) || 9)));
  const d = Math.max(5, Math.min(28, Math.round(Number(op.d) || 7)));
  const stories = Math.max(1, Math.min(4, Math.round(Number(op.stories) || 1)));
  const floorH = Math.max(3, Math.min(6, Math.round(Number(op.floorH) || 4)));
  const wallB = ctx.blk(op.wall, B.Planks);
  const trimB = ctx.blk(op.trim, B.Log);
  const baseB = ctx.blk(op.foundation, B.Cobblestone);
  const floorB = ctx.blk(op.floor, B.Planks);
  const roofB = ctx.blk(op.roof, B.WoodStairs);
  const roofCapB = ctx.blk(op.roofCap, blockOf(roofB).shape === 'stairs' ? (roofB === B.StoneStairs ? B.StoneSlab : B.WoodSlab) : roofB);
  const doorB = ctx.blk(op.door, B.WoodDoor);
  const winB = ctx.blk(op.window, B.Glass);
  const facing = String(op.facing || 'south').toLowerCase();
  const roofStyle = String(op.roofStyle || 'gable').toLowerCase();
  const furnished = op.furnished !== false;

  const x0 = x - Math.floor(w / 2);
  const x1 = x0 + w - 1;
  const z0 = z - Math.floor(d / 2);
  const z1 = z0 + d - 1;

  // 地基底座
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      ctx.put(tf, ix, y - 1, iz, baseB);
      ctx.put(tf, ix, y, iz, floorB);
    }
  }

  // 各樓層牆體、角柱、窗戶與地板
  const totalWallH = stories * floorH;
  for (let s = 0; s < stories; s++) {
    const sy = y + 1 + s * floorH;
    for (let h = 0; h < floorH; h++) {
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const onX = ix === x0 || ix === x1;
          const onZ = iz === z0 || iz === z1;
          if (!onX && !onZ) {
            ctx.put(tf, ix, sy + h, iz, B.Air);
            continue;
          }
          const isCorner = onX && onZ;
          const isBeam = h === floorH - 1 && (onX || onZ);
          if (isCorner || isBeam) {
            ctx.put(tf, ix, sy + h, iz, trimB);
          } else if (h === 1 || (floorH >= 4 && h === 2)) {
            const winX = onZ && Math.abs(ix - x) >= 2 && (Math.abs(ix - x) % 2 === 0);
            const winZ = onX && Math.abs(iz - z) >= 2 && (Math.abs(iz - z) % 2 === 0);
            if ((winX || winZ) && h === 1) ctx.put(tf, ix, sy + h, iz, winB);
            else if ((winX || winZ) && floorH >= 4 && h === 2 && d >= 7) ctx.put(tf, ix, sy + h, iz, winB);
            else ctx.put(tf, ix, sy + h, iz, wallB);
          } else {
            ctx.put(tf, ix, sy + h, iz, wallB);
          }
        }
      }
    }
    if (s > 0) {
      for (let ix = x0 + 1; ix < x1; ix++) {
        for (let iz = z0 + 1; iz < z1; iz++) ctx.put(tf, ix, sy - 1, iz, floorB);
      }
    }
    // 樓內燈籠
    ctx.put(tf, x, sy + floorH - 2, z, B.Lantern);
  }

  // 正門與門廊燈籠
  let dx = x;
  let dz = z1;
  let doorDir = 'south';
  let pxOff = 0;
  let pzOff = 1;
  if (facing === 'north') { dz = z0; doorDir = 'north'; pzOff = -1; }
  else if (facing === 'east') { dx = x1; dz = z; doorDir = 'east'; pxOff = 1; pzOff = 0; }
  else if (facing === 'west') { dx = x0; dz = z; doorDir = 'west'; pxOff = -1; pzOff = 0; }
  const dm = dirToMeta('door', doorDir);
  ctx.put(tf, dx, y + 1, dz, doorB, dm);
  ctx.put(tf, dx, y + 2, dz, doorB, dm);
  ctx.put(tf, dx + pxOff, y, dz + pzOff, baseB);
  // 門廊側燈籠
  if (pxOff === 0) {
    ctx.put(tf, dx - 1, y + 2, dz + pzOff, B.Lantern);
    ctx.put(tf, dx + 1, y + 2, dz + pzOff, B.Lantern);
  } else {
    ctx.put(tf, dx + pxOff, y + 2, dz - 1, B.Lantern);
    ctx.put(tf, dx + pxOff, y + 2, dz + 1, B.Lantern);
  }

  // 內部樓梯（多層）
  if (stories > 1) {
    for (let s = 0; s < stories - 1; s++) {
      const sy = y + 1 + s * floorH;
      for (let step = 0; step < floorH; step++) {
        const sx = x0 + 1 + step;
        if (sx < x1) {
          ctx.put(tf, sx, sy + step, z0 + 1, B.WoodStairs, 0);
          ctx.put(tf, sx, sy + step + 1, z0 + 1, B.Air);
          ctx.put(tf, sx, sy + step + 2, z0 + 1, B.Air);
        }
      }
    }
  }

  // 屋頂造型
  const ry = y + 1 + totalWallH;
  const ov = 1;
  const isStairRoof = blockOf(roofB).shape === 'stairs';
  if (roofStyle === 'flat') {
    for (let ix = x0 - ov; ix <= x1 + ov; ix++) {
      for (let iz = z0 - ov; iz <= z1 + ov; iz++) {
        const edge = ix === x0 - ov || ix === x1 + ov || iz === z0 - ov || iz === z1 + ov;
        ctx.put(tf, ix, ry, iz, edge ? trimB : roofCapB);
      }
    }
    ctx.put(tf, x0 - ov, ry + 1, z0 - ov, B.Lantern);
    ctx.put(tf, x1 + ov, ry + 1, z0 - ov, B.Lantern);
    ctx.put(tf, x0 - ov, ry + 1, z1 + ov, B.Lantern);
    ctx.put(tf, x1 + ov, ry + 1, z1 + ov, B.Lantern);
  } else if (roofStyle === 'hip' || roofStyle === 'pagoda') {
    const layers = Math.ceil(Math.min(w, d) / 2) + 1;
    for (let i = 0; i <= layers; i++) {
      const lx0 = x0 - ov + i;
      const lx1 = x1 + ov - i;
      const lz0 = z0 - ov + i;
      const lz1 = z1 + ov - i;
      if (lx0 > lx1 || lz0 > lz1) break;
      const yCur = ry + i;
      for (let ix = lx0; ix <= lx1; ix++) {
        ctx.put(tf, ix, yCur, lz0, roofB, isStairRoof ? 2 : 0);
        ctx.put(tf, ix, yCur, lz1, roofB, isStairRoof ? 3 : 0);
      }
      for (let iz = lz0 + 1; iz < lz1; iz++) {
        ctx.put(tf, lx0, yCur, iz, roofB, isStairRoof ? 0 : 0);
        ctx.put(tf, lx1, yCur, iz, roofB, isStairRoof ? 1 : 0);
      }
      if (roofStyle === 'pagoda' && i === 0) {
        for (const [cx, cz] of [[lx0, lz0], [lx1, lz0], [lx0, lz1], [lx1, lz1]]) {
          ctx.put(tf, cx, yCur + 1, cz, roofCapB);
          ctx.put(tf, cx, yCur - 1, cz, B.Lantern);
        }
      }
      if (lx1 - lx0 <= 1 || lz1 - lz0 <= 1) {
        for (let ix = lx0; ix <= lx1; ix++) {
          for (let iz = lz0; iz <= lz1; iz++) ctx.put(tf, ix, yCur, iz, roofCapB);
        }
        break;
      }
    }
  } else {
    // 預設 gable 雙坡斜頂
    const halfD = Math.ceil(d / 2) + ov;
    for (let i = 0; i < halfD; i++) {
      const lzN = z0 - ov + i;
      const lzS = z1 + ov - i;
      if (lzN > lzS) break;
      for (let ix = x0 - ov; ix <= x1 + ov; ix++) {
        if (lzN === lzS) {
          ctx.put(tf, ix, ry + i, lzN, roofCapB);
        } else {
          ctx.put(tf, ix, ry + i, lzN, roofB, isStairRoof ? 2 : 0);
          ctx.put(tf, ix, ry + i, lzS, roofB, isStairRoof ? 3 : 0);
        }
        // 山牆補齊
        if ((ix === x0 || ix === x1) && i > 0 && lzN < lzS) {
          for (let iz = lzN + 1; iz < lzS; iz++) {
            ctx.put(tf, ix, ry + i - 1, iz, wallB);
          }
        }
      }
    }
  }

  // 簡易室內陳設
  if (furnished) {
    ctx.put(tf, x1 - 1, y + 1, z0 + 1, B.Bed);
    ctx.put(tf, x0 + 1, y + 1, z1 - 1, B.ArtisanBench);
    ctx.put(tf, x1 - 1, y + 1, z1 - 1, B.Kiln);
    if (w >= 7 && d >= 7) {
      ctx.putChest(tf, x0 + 2, y + 1, z0 + 1, [[1112, 6], [1005, 2], [B.Torch, 8]]);
    }
  }
}

function buildPagoda(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const tiers = Math.max(2, Math.min(7, Math.round(Number(op.tiers) || 4)));
  const baseRadius = Math.max(3, Math.min(10, Math.round(Number(op.radius) || 6)));
  const wallB = ctx.blk(op.wall, B.AetherStone);
  const pillarB = ctx.blk(op.pillar, B.CherryLog);
  const roofB = ctx.blk(op.roof, B.ObsidianBrick);
  const accentB = ctx.blk(op.accent, B.AmberBlock);

  // 石台基座
  for (let dx = -baseRadius - 2; dx <= baseRadius + 2; dx++) {
    for (let dz = -baseRadius - 2; dz <= baseRadius + 2; dz++) {
      ctx.put(tf, x + dx, y - 1, z + dz, wallB);
      ctx.put(tf, x + dx, y, z + dz, roofB);
    }
  }

  let curY = y + 1;
  for (let t = 0; t < tiers; t++) {
    const r = Math.max(2, baseRadius - t);
    const tierH = t === 0 ? 5 : 4;
    for (let h = 0; h < tierH; h++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const onEdge = Math.abs(dx) === r || Math.abs(dz) === r;
          const isCorner = Math.abs(dx) === r && Math.abs(dz) === r;
          if (!onEdge) {
            ctx.put(tf, x + dx, curY + h, z + dz, h === 0 ? wallB : B.Air);
            continue;
          }
          if (isCorner) ctx.put(tf, x + dx, curY + h, z + dz, pillarB);
          else if (h === 1 || h === 2) {
            if ((Math.abs(dx) === 0 || Math.abs(dz) === 0) && t === 0 && h <= 2) {
              ctx.put(tf, x + dx, curY + h, z + dz, B.Air);
            } else if ((Math.abs(dx) % 2 === 1 && Math.abs(dz) === r) || (Math.abs(dz) % 2 === 1 && Math.abs(dx) === r)) {
              ctx.put(tf, x + dx, curY + h, z + dz, B.Glass);
            } else {
              ctx.put(tf, x + dx, curY + h, z + dz, wallB);
            }
          } else {
            ctx.put(tf, x + dx, curY + h, z + dz, wallB);
          }
        }
      }
    }
    // 中心光柱
    for (let h = 1; h < tierH; h++) ctx.put(tf, x, curY + h, z, accentB);

    // 飛簷
    const er = r + 2;
    const ey = curY + tierH;
    for (let dx = -er; dx <= er; dx++) {
      for (let dz = -er; dz <= er; dz++) {
        const edge = Math.abs(dx) === er || Math.abs(dz) === er;
        const inner = Math.abs(dx) >= r + 1 || Math.abs(dz) >= r + 1;
        if (edge) {
          ctx.put(tf, x + dx, ey, z + dz, roofB);
          if (Math.abs(dx) === er && Math.abs(dz) === er) {
            ctx.put(tf, x + dx, ey + 1, z + dz, accentB);
            ctx.put(tf, x + dx, ey - 1, z + dz, B.Lantern);
          }
        } else if (inner) {
          ctx.put(tf, x + dx, ey, z + dz, roofB);
        } else {
          ctx.put(tf, x + dx, ey, z + dz, wallB);
        }
      }
    }
    curY = ey + 1;
  }

  // 塔頂相輪與星輝尖頂
  for (let i = 0; i < 6; i++) {
    ctx.put(tf, x, curY + i, z, i === 5 ? B.GlowCrystal : i % 2 === 0 ? accentB : B.BasaltPillar);
  }
}

function buildTower(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const r = Math.max(2, Math.min(12, Math.round(Number(op.radius) || 4)));
  const h = Math.max(6, Math.min(48, Math.round(Number(op.height) || 18)));
  const wallB = ctx.blk(op.wall, B.AetherStone);
  const trimB = ctx.blk(op.trim, B.BasaltPillar);
  const roofB = ctx.blk(op.roof, B.ObsidianBrick);
  const glowB = ctx.blk(op.glow, B.GlowCrystal);
  const roofStyle = String(op.roofStyle || 'spire').toLowerCase();

  for (let dy = 0; dy < h; dy++) {
    const isFloor = dy === 0 || (dy % 6 === 0 && dy < h - 2);
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const d = Math.hypot(dx, dz);
        if (d > r + 0.35) continue;
        if (d >= r - 0.85) {
          const isWin = dy > 2 && dy % 6 >= 2 && dy % 6 <= 3 && (dx === 0 || dz === 0);
          ctx.put(tf, x + dx, y + dy, z + dz, isWin ? B.Glass : (dy % 6 === 0 ? trimB : wallB));
        } else {
          ctx.put(tf, x + dx, y + dy, z + dz, isFloor ? wallB : B.Air);
        }
      }
    }
    // 旋轉內梯
    const ang = dy * 0.65;
    const sx = Math.round(Math.cos(ang) * Math.max(1, r - 2));
    const sz = Math.round(Math.sin(ang) * Math.max(1, r - 2));
    ctx.put(tf, x + sx, y + dy, z + sz, B.StoneSlab, (dy & 1));
    // 入口
    if (dy === 1 || dy === 2) {
      ctx.put(tf, x, y + dy, z + r, B.Air);
      ctx.put(tf, x, y + dy, z + r - 1, B.Air);
    }
  }

  // 懸挑陽台
  const topY = y + h;
  for (let dx = -r - 1; dx <= r + 1; dx++) {
    for (let dz = -r - 1; dz <= r + 1; dz++) {
      const d = Math.hypot(dx, dz);
      if (d <= r + 1.25) {
        ctx.put(tf, x + dx, topY, z + dz, trimB);
        if (d >= r + 0.15 && ((Math.abs(dx) + Math.abs(dz)) & 1) === 0) {
          ctx.put(tf, x + dx, topY + 1, z + dz, roofStyle === 'battlement' ? trimB : B.WoodFence);
        }
      }
    }
  }

  if (roofStyle === 'dome') {
    const dr = r;
    for (let dy = 1; dy <= dr + 1; dy++) {
      const lr = Math.sqrt(Math.max(0, dr * dr - (dy - 1) * (dy - 1)));
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const d = Math.hypot(dx, dz);
          if (Math.abs(d - lr) <= 0.8) ctx.put(tf, x + dx, topY + dy, z + dz, roofB);
        }
      }
    }
    ctx.put(tf, x, topY + dr + 2, z, glowB);
  } else if (roofStyle === 'battlement') {
    ctx.put(tf, x, topY + 1, z, glowB);
    ctx.put(tf, x, topY + 2, z, B.Lantern);
  } else {
    // spire
    const sh = Math.max(6, r * 2 + 2);
    for (let dy = 1; dy <= sh; dy++) {
      const lr = Math.max(0, (r + 1) * (1 - dy / sh));
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        for (let dz = -r - 1; dz <= r + 1; dz++) {
          const d = Math.hypot(dx, dz);
          if (d <= lr + 0.35 && d >= lr - 0.9) ctx.put(tf, x + dx, topY + dy, z + dz, roofB);
        }
      }
    }
    ctx.put(tf, x, topY + sh + 1, z, glowB);
  }
}

function buildBridge(ctx, tf, op) {
  const x1 = Math.round(num(op.x1, 0));
  const y1 = Math.round(num(op.y1 ?? op.y, 0));
  const z1 = Math.round(num(op.z1, 0));
  const x2 = Math.round(num(op.x2, 12));
  const y2 = Math.round(num(op.y2 ?? op.y1 ?? op.y, y1));
  const z2 = Math.round(num(op.z2, 0));
  const width = Math.max(3, Math.min(9, Math.round(num(op.width, 3))));
  const archH = Math.max(0, Math.min(12, Math.round(num(op.archHeight, 3))));
  const deckB = ctx.blk(op.deck, B.StoneSlab);
  const archB = ctx.blk(op.arch, B.BasaltHex);
  const railB = ctx.blk(op.rail, B.WoodFence);
  const pierDepth = Math.max(0, Math.min(24, Math.round(num(op.pierDepth, 6))));

  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.max(1, Math.hypot(dx, dz));
  const nx = -dz / len;
  const nz = dx / len;
  const halfW = Math.floor(width / 2);
  const steps = Math.ceil(len * 1.4);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x1 + dx * t;
    const cz = z1 + dz * t;
    const arc = Math.sin(t * Math.PI) * archH;
    const cy = Math.round(y1 + (y2 - y1) * t + arc);
    for (let w = -halfW; w <= halfW; w++) {
      const px = Math.round(cx + nx * w);
      const pz = Math.round(cz + nz * w);
      ctx.put(tf, px, cy - 1, pz, archB);
      ctx.put(tf, px, cy, pz, deckB);
      ctx.put(tf, px, cy + 1, pz, B.Air);
      ctx.put(tf, px, cy + 2, pz, B.Air);
      if (Math.abs(w) === halfW) {
        ctx.put(tf, px, cy + 1, pz, railB);
        if (i > 0 && i < steps && i % 6 === 0) {
          ctx.put(tf, px, cy + 2, pz, B.Lantern);
        }
      }
    }
    if (pierDepth > 0 && (i % 8 === 0) && i > 0 && i < steps) {
      for (const w of [-halfW, halfW]) {
        const px = Math.round(cx + nx * w);
        const pz = Math.round(cz + nz * w);
        for (let py = cy - 2; py >= cy - 1 - pierDepth; py--) ctx.put(tf, px, py, pz, archB);
      }
    }
  }
}

function buildPortalPlaza(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const r = Math.max(4, Math.min(18, Math.round(Number(op.radius) || 8)));
  const floorB = ctx.blk(op.floor, B.AetherStone);
  const trimB = ctx.blk(op.trim, B.BasaltHex);
  const pillarB = ctx.blk(op.pillar, B.BasaltPillar);
  const glowB = ctx.blk(op.glow, B.SeaLanternBlock);
  const center = String(op.center || 'portal').toLowerCase();

  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > r + 0.35) continue;
      const ring = Math.abs(d - r) < 1.1 || Math.abs(d - Math.round(r * 0.5)) < 0.7;
      const axis = dx === 0 || dz === 0;
      ctx.put(tf, x + dx, y - 1, z + dz, trimB);
      ctx.put(tf, x + dx, y, z + dz, ring ? trimB : axis ? glowB : floorB);
      for (let h = 1; h <= 6; h++) ctx.put(tf, x + dx, y + h, z + dz, B.Air);
    }
  }
  // 四角石柱與燈籠
  const pr = Math.max(3, r - 1);
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + Math.PI / 4;
    const px = Math.round(x + Math.cos(a) * pr);
    const pz = Math.round(z + Math.sin(a) * pr);
    for (let h = 1; h <= 4; h++) ctx.put(tf, px, y + h, pz, pillarB);
    ctx.put(tf, px, y + 5, pz, B.Lantern);
  }

  if (center === 'fountain') {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
        ctx.put(tf, x + dx, y + 1, z + dz, edge ? trimB : B.Water);
      }
    }
    ctx.put(tf, x, y + 2, z, pillarB);
    ctx.put(tf, x, y + 3, z, B.Water);
  } else if (center === 'monument') {
    ctx.put(tf, x, y + 1, z, trimB);
    ctx.put(tf, x, y + 2, z, B.StarMonument);
  } else if (center === 'altar') {
    ctx.put(tf, x, y + 1, z, B.ObsidianBrick);
    ctx.putBossAltar(tf, x, y + 2, z, op.bossId || defaultBossForDim(ctx.canvas.dimId));
  } else if (center === 'beacon') {
    ctx.put(tf, x, y + 1, z, B.ObsidianBrick);
    ctx.put(tf, x, y + 2, z, B.WaypointBeacon);
  } else {
    // 預設 portal 拱門
    for (let dy = 1; dy <= 5; dy++) {
      ctx.put(tf, x - 2, y + dy, z, trimB);
      ctx.put(tf, x + 2, y + dy, z, trimB);
    }
    for (let dx = -2; dx <= 2; dx++) ctx.put(tf, x + dx, y + 5, z, trimB);
    ctx.put(tf, x, y + 6, z, glowB);
    for (let dy = 1; dy <= 4; dy++) {
      for (let dx = -1; dx <= 1; dx++) ctx.put(tf, x + dx, y + dy, z, B.DimensionPortal);
    }
  }
}

function buildBossAltar(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const pedestal = op.pedestal !== false;
  const ring = op.ring !== false;
  const r = Math.max(2, Math.min(12, Math.round(Number(op.ringRadius) || 4)));
  const baseB = ctx.blk(op.base, B.ObsidianBrick);
  const pillarB = ctx.blk(op.pillar, B.BasaltPillar);
  const glowB = ctx.blk(op.glow, B.SeaLanternBlock);

  if (ring) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dz) > r + 0.35) continue;
        for (let h = 0; h <= 7; h++) ctx.put(tf, x + dx, y + h, z + dz, B.Air);
      }
    }
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const d = Math.hypot(dx, dz);
        if (d > r + 0.35) continue;
        if (Math.abs(d - r) < 0.95) ctx.put(tf, x + dx, y - 1, z + dz, glowB);
        else if (d < r - 0.95) ctx.put(tf, x + dx, y - 1, z + dz, baseB);
      }
    }
    const pr = Math.max(2, r);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const px = x + Math.round(sx * pr * 0.72);
      const pz = z + Math.round(sz * pr * 0.72);
      for (let h = 0; h < 4; h++) ctx.put(tf, px, y + h, pz, pillarB);
      ctx.put(tf, px, y + 4, pz, B.Lantern);
    }
  }

  let altarY = y;
  if (pedestal) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        ctx.put(tf, x + dx, y, z + dz, (dx === 0 && dz === 0) ? glowB : baseB);
      }
    }
    altarY = y + 1;
  }
  for (let h = 0; h <= 4; h++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (h === 0 && pedestal) continue;
        ctx.put(tf, x + dx, y + h, z + dz, B.Air);
      }
    }
  }
  ctx.putBossAltar(tf, x, altarY, z, op.bossId || defaultBossForDim(ctx.canvas.dimId));
}

function buildDungeonRoom(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const w = Math.max(7, Math.min(72, Math.round(Number(op.w) || 19)));
  const h = Math.max(5, Math.min(36, Math.round(Number(op.h) || 9)));
  const d = Math.max(7, Math.min(72, Math.round(Number(op.d) || 19)));
  const wallB = ctx.blk(op.wall, B.DeepSlate);
  const floorB = ctx.blk(op.floor, B.BasaltHex);
  const ceilB = ctx.blk(op.ceiling, B.ObsidianBrick);
  const pillarB = ctx.blk(op.pillar, B.BasaltPillar);
  const trimB = ctx.blk(op.trim, B.SeaLanternBlock);
  const lights = op.lights !== false;
  const doorW = Math.max(2, Math.min(9, Math.round(Number(op.doorW) || 3)));
  const doorH = Math.max(3, Math.min(h - 2, Math.round(Number(op.doorH) || 4)));
  const halfDW = Math.floor(doorW / 2);
  const doors = new Set((Array.isArray(op.archDoors) ? op.archDoors : []).map((s) => String(s).toLowerCase()));
  const glassB = B.StainedGlass ?? B.Glass;
  const ribB = B.RunicArchTrim ?? pillarB;
  const chandB = B.GrandChandelier ?? B.Lantern;
  const brazB = B.DragonBrazier ?? B.Lantern;
  const carpetB = B.RoyalCrimsonCarpet ?? floorB;
  const tapB = B.RoyalTapestry ?? trimB;
  const mosaicB = B.MosaicFloor ?? trimB;
  const gargB = B.StoneGargoyle ?? trimB;

  const x0 = x - Math.floor(w / 2);
  const x1 = x0 + w - 1;
  const z0 = z - Math.floor(d / 2);
  const z1 = z0 + d - 1;
  const y1 = y + h;

  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const onX = ix === x0 || ix === x1;
      const onZ = iz === z0 || iz === z1;
      const edgeRing = ix === x0 + 1 || ix === x1 - 1 || iz === z0 + 1 || iz === z1 - 1;
      let fBlk = (onX || onZ) ? wallB : (edgeRing && lights && ((ix + iz) % 4 === 0)) ? trimB : floorB;
      if (op.mosaicCenter && Math.abs(ix - x) <= 3 && Math.abs(iz - z) <= 3 && !(onX || onZ)) {
        fBlk = ((Math.abs(ix - x) + Math.abs(iz - z)) & 1) === 0 ? mosaicB : floorB;
      }
      ctx.put(tf, ix, y, iz, fBlk);
      ctx.put(tf, ix, y1, iz, (onX || onZ) ? wallB : ceilB);
      for (let iy = y + 1; iy < y1; iy++) {
        if (onX || onZ) {
          const isWin = Boolean(op.stainedGlass) && !(onX && onZ) && iy >= y + 3 && iy <= y1 - 3 && (((onX ? (iz - z0) : (ix - x0)) % 6) === 3);
          ctx.put(tf, ix, iy, iz, isWin ? glassB : (onX && onZ) ? pillarB : wallB);
        } else {
          ctx.put(tf, ix, iy, iz, B.Air);
        }
      }
    }
  }

  // 選用紅金地毯軸道
  if (op.carpet) {
    for (let iz = z0 + 2; iz <= z1 - 2; iz++) {
      for (let dx = -1; dx <= 1; dx++) ctx.put(tf, x + dx, y + 1, iz, carpetB);
    }
  }

  // 內部節奏柱列與頂樑燈籠
  for (let ix = x0 + 4; ix <= x1 - 4; ix += 6) {
    for (let iz = z0 + 4; iz <= z1 - 4; iz += 6) {
      if (Math.hypot(ix - x, iz - z) < 3.5) continue;
      if (Math.abs(ix - x) <= halfDW + 1 || Math.abs(iz - z) <= halfDW + 1) continue;
      const isPerimeterPillar = ix <= x0 + 5 || ix >= x1 - 5 || iz <= z0 + 5 || iz >= z1 - 5;
      if (!isPerimeterPillar && w > 22 && d > 22) continue;
      for (let iy = y + 1; iy < y1; iy++) ctx.put(tf, ix, iy, iz, pillarB);
      if (lights) ctx.put(tf, ix, y + 3, iz, B.Lantern);
    }
  }

  // 拱頂樑與垂燈／吊燈
  if (lights) {
    for (let ix = x0 + 2; ix <= x1 - 2; ix += 6) {
      for (let iz = z0 + 1; iz <= z1 - 1; iz++) ctx.put(tf, ix, y1 - 1, iz, op.vaulted ? ribB : pillarB);
      ctx.put(tf, ix, y1 - 2, z, op.vaulted ? chandB : B.Lantern);
    }
  }
  if (op.brazier) {
    for (const [sx, sz] of [[x0 + 2, z0 + 2], [x1 - 2, z0 + 2], [x0 + 2, z1 - 2], [x1 - 2, z1 - 2]]) {
      ctx.put(tf, sx, y + 1, sz, brazB);
    }
  }
  if (op.tapestry && h >= 7) {
    for (let ix = x0 + 4; ix <= x1 - 4; ix += 8) {
      if (Math.abs(ix - x) <= halfDW + 1) continue;
      ctx.put(tf, ix, y + 4, z0 + 1, tapB, 0);
      ctx.put(tf, ix, y + 4, z1 - 1, tapB, 2);
    }
  }
  if (op.buttresses) {
    for (let iz = z0 + 3; iz <= z1 - 3; iz += 6) {
      for (let iy = y; iy <= y1 - 2; iy++) {
        ctx.put(tf, x0 - 1, iy, iz, pillarB);
        ctx.put(tf, x1 + 1, iy, iz, pillarB);
        if (iy <= y + Math.floor(h * 0.55)) {
          ctx.put(tf, x0 - 2, iy, iz, wallB);
          ctx.put(tf, x1 + 2, iy, iz, wallB);
        }
      }
      if (op.gargoyles) {
        ctx.put(tf, x0 - 1, y1 - 1, iz, gargB, 1);
        ctx.put(tf, x1 + 1, y1 - 1, iz, gargB, 3);
      }
    }
  }
  if (op.gargoyles) {
    ctx.put(tf, x0, y1 + 1, z0, gargB, 2);
    ctx.put(tf, x1, y1 + 1, z0, gargB, 2);
    ctx.put(tf, x0, y1 + 1, z1, gargB, 0);
    ctx.put(tf, x1, y1 + 1, z1, gargB, 0);
  }

  // 選用凹陷液體池/熔岩溝
  if (op.pit) {
    const pitB = ctx.blk(op.pitLiquid, B.Lava);
    const pw = Math.max(2, Math.floor((w - 8) / 2));
    const pd = Math.max(2, Math.floor((d - 8) / 2));
    for (let ix = x - pw; ix <= x + pw; ix++) {
      for (let iz = z - pd; iz <= z + pd; iz++) {
        if (Math.abs(ix - x) < 3 && Math.abs(iz - z) < 3) continue;
        if (ix === x || iz === z) continue;
        ctx.put(tf, ix, y, iz, pitB);
        ctx.put(tf, ix, y - 1, iz, wallB);
      }
    }
  }

  // 四方拱門切口
  const carveDoor = (side) => {
    for (let dy = 1; dy <= doorH; dy++) {
      for (let off = -halfDW; off <= halfDW; off++) {
        if (dy === doorH && Math.abs(off) === halfDW && doorW >= 3) continue;
        if (side === 'n' || side === 'north') ctx.put(tf, x + off, y + dy, z0, B.Air);
        else if (side === 's' || side === 'south') ctx.put(tf, x + off, y + dy, z1, B.Air);
        else if (side === 'w' || side === 'west') ctx.put(tf, x0, y + dy, z + off, B.Air);
        else if (side === 'e' || side === 'east') ctx.put(tf, x1, y + dy, z + off, B.Air);
      }
    }
  };
  for (const s of doors) carveDoor(s);
}

function buildCorridor(ctx, tf, op) {
  const x1 = Math.round(num(op.x1, 0));
  const y1 = Math.round(num(op.y1 ?? op.y, 0));
  const z1 = Math.round(num(op.z1, 0));
  const x2 = Math.round(num(op.x2, 12));
  const y2 = Math.round(num(op.y2 ?? op.y1 ?? op.y, y1));
  const z2 = Math.round(num(op.z2, 0));
  const width = Math.max(3, Math.min(13, Math.round(num(op.width, 5))));
  const height = Math.max(4, Math.min(16, Math.round(num(op.height, 5))));
  const wallB = ctx.blk(op.wall, B.DeepSlate);
  const floorB = ctx.blk(op.floor, B.BasaltHex);
  const ceilB = ctx.blk(op.ceiling, B.ObsidianBrick);
  const trimB = ctx.blk(op.trim, B.BasaltPillar);
  const archEvery = Math.max(3, Math.round(Number(op.archEvery) || 6));
  const lights = op.lights !== false;

  const dx = x2 - x1;
  const dz = z2 - z1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dz));
  const nx = -dz / len;
  const nz = dx / len;
  const hw = Math.floor(width / 2);
  const steps = Math.ceil(len * 1.25);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x1 + dx * t;
    const cy = Math.round(y1 + dy * t);
    const cz = z1 + dz * t;
    const isArch = i > 0 && i < steps && (i % archEvery === 0);
    for (let w = -hw - 1; w <= hw + 1; w++) {
      const px = Math.round(cx + nx * w);
      const pz = Math.round(cz + nz * w);
      const side = Math.abs(w) === hw + 1;
      ctx.put(tf, px, cy, pz, side ? wallB : floorB);
      ctx.put(tf, px, cy + height, pz, side ? wallB : ceilB);
      for (let h = 1; h < height; h++) {
        if (side) {
          ctx.put(tf, px, cy + h, pz, isArch ? trimB : wallB);
        } else if (isArch && (Math.abs(w) === hw || h === height - 1)) {
          ctx.put(tf, px, cy + h, pz, trimB);
        } else {
          ctx.put(tf, px, cy + h, pz, B.Air);
        }
      }
    }
    if (lights && isArch) {
      ctx.put(tf, Math.round(cx), cy + height - 2, Math.round(cz), B.Lantern);
    }
  }
}

function buildGatehouse(ctx, tf, op) {
  const x = Math.round(Number(op.x) || 0);
  const y = Math.round(Number(op.y) || 0);
  const z = Math.round(Number(op.z) || 0);
  const w = Math.max(9, Math.min(35, Math.round(Number(op.w) || 15)));
  const h = Math.max(8, Math.min(36, Math.round(Number(op.h) || 13)));
  const d = Math.max(5, Math.min(21, Math.round(Number(op.d) || 9)));
  const gateW = Math.max(3, Math.min(9, Math.round(Number(op.gateW) || 5)));
  const gateH = Math.max(4, Math.min(h - 3, Math.round(Number(op.gateH) || 5)));
  const wallB = ctx.blk(op.wall, B.BasaltHex);
  const trimB = ctx.blk(op.trim, B.AetherStone);
  const roofB = ctx.blk(op.roof, B.ObsidianBrick);
  const portcullisB = B.IronPortcullis ?? B.WoodFence;
  const glassB = B.StainedGlass ?? B.Glass;
  const gargB = B.StoneGargoyle ?? trimB;
  const brazB = B.DragonBrazier ?? B.Lantern;
  const tapB = B.RoyalTapestry ?? trimB;
  const portcullis = op.portcullis !== false;
  const facing = String(op.facing || 'south').toLowerCase();
  const rotSteps = facing === 'west' ? 1 : facing === 'north' ? 2 : facing === 'east' ? 3 : 0;
  const gtf = rotSteps === 0 ? tf : composeRotateTransform(tf, rotSteps, x, z);

  const hw = Math.floor(w / 2);
  const hd = Math.floor(d / 2);
  const hgw = Math.floor(gateW / 2);

  // 中央城門主樓
  for (let ix = x - hw; ix <= x + hw; ix++) {
    for (let iz = z - hd; iz <= z + hd; iz++) {
      for (let iy = 0; iy < h; iy++) {
        const inGate = Math.abs(ix - x) <= hgw && iy >= 1 && iy <= gateH && !(iy === gateH && Math.abs(ix - x) === hgw);
        if (inGate) {
          ctx.put(gtf, ix, y + iy, iz, B.Air);
          continue;
        }
        const edge = ix === x - hw || ix === x + hw || iz === z - hd || iz === z + hd;
        const win = iy >= gateH + 2 && iy <= Math.min(h - 3, gateH + 5) && (Math.abs(ix - x) === 0 || Math.abs(ix - x) === 3) && (iz === z - hd || iz === z + hd);
        if (win) ctx.put(gtf, ix, y + iy, iz, glassB);
        else if (!edge && iy >= gateH + 2 && iy < h - 1) ctx.put(gtf, ix, y + iy, iz, B.Air);
        else ctx.put(gtf, ix, y + iy, iz, (iy === h - 1 || iy === gateH + 1) ? trimB : wallB);
      }
      // 城垛女兒牆
      if ((Math.abs(ix - x) === hw || Math.abs(iz - z) === hd) && ((ix + iz) & 1) === 0) {
        ctx.put(gtf, ix, y + h, iz, trimB);
      }
    }
  }
  // 互動式鍛鐵城門鐵柵（右鍵可升降）
  if (portcullis) {
    for (let ix = x - hgw; ix <= x + hgw; ix++) {
      for (let iy = gateH - 2; iy <= gateH - 1; iy++) {
        if (iy >= 1) ctx.put(gtf, ix, y + iy, z + hd - 1, portcullisB, 0);
      }
    }
    ctx.put(gtf, x - hgw, y + Math.max(1, gateH - 3), z + hd - 1, portcullisB, 0);
    ctx.put(gtf, x + hgw, y + Math.max(1, gateH - 3), z + hd - 1, portcullisB, 0);
  }
  // 門側龍紋熾火盆與織錦掛毯
  for (const sx of [-hgw - 2, hgw + 2]) {
    if (Math.abs(sx) <= hw) {
      ctx.put(gtf, x + sx, y + 1, z + hd + 1, brazB);
      ctx.put(gtf, x + sx, y + 1, z - hd - 1, brazB);
    }
  }
  if (h >= 12) {
    ctx.put(gtf, x - hgw - 1, y + gateH + 1, z + hd + 1, tapB, 0);
    ctx.put(gtf, x + hgw + 1, y + gateH + 1, z + hd + 1, tapB, 0);
  }
  // 兩翼角樓塔尖與石雕獅鷲
  for (const sx of [-hw + 1, hw - 1]) {
    const tx = x + sx;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        ctx.put(gtf, tx + dx, y + h, z + dz, roofB);
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) ctx.put(gtf, tx + dx, y + h + 1, z + dz, roofB);
      }
    }
    ctx.put(gtf, tx, y + h + 2, z, trimB);
    ctx.put(gtf, tx, y + h + 3, z, gargB, 0);
  }
}

function buildCathedralHall(ctx, tf, op) {
  const x = Math.round(num(op.x, 0));
  const y = Math.round(num(op.y, 0));
  const z = Math.round(num(op.z, 0));
  const w = Math.max(15, Math.min(61, Math.round(num(op.w, 33))));
  const h = Math.max(12, Math.min(34, Math.round(num(op.h, 20))));
  const d = Math.max(21, Math.min(71, Math.round(num(op.d, 45))));
  const facing = String(op.facing || 'south').toLowerCase();
  const rotSteps = facing === 'west' ? 1 : facing === 'north' ? 2 : facing === 'east' ? 3 : 0;
  const ctf = rotSteps === 0 ? tf : composeRotateTransform(tf, rotSteps, x, z);
  const wallB = ctx.blk(op.wall, B.GildedMarble ?? B.AetherStone);
  const trimB = ctx.blk(op.trim, B.CarvedRunestone ?? B.BasaltHex);
  const pillarB = ctx.blk(op.pillar, B.GildedPillar ?? B.BasaltPillar);
  const floorB = ctx.blk(op.floor, B.MosaicFloor ?? B.AetherStone);
  const carpetB = ctx.blk(op.carpet, B.RoyalCrimsonCarpet ?? B.Bricks);
  const roofB = ctx.blk(op.roof, B.ObsidianGildedBrick ?? B.ObsidianBrick);
  const glassB = ctx.blk(op.glass, B.StainedGlass ?? B.Glass);
  const ribB = B.RunicArchTrim ?? trimB;
  const chandB = B.GrandChandelier ?? B.Lantern;
  const brazB = B.DragonBrazier ?? B.Lantern;
  const tapB = B.RoyalTapestry ?? trimB;
  const gargB = B.StoneGargoyle ?? trimB;
  const shelfB = B.OrnateBookshelf ?? B.Planks;
  const throneB = B.RoyalThrone ?? B.GildedMarble ?? B.AetherStone;
  const orreryB = B.AstralOrreryPedestal ?? B.GlowCrystal;
  const candB = B.Candelabra ?? B.Lantern;
  const doors = new Set((Array.isArray(op.archDoors) ? op.archDoors : ['s']).map((s) => String(s).toLowerCase()));

  const hw = Math.floor(w / 2);
  const hd = Math.floor(d / 2);
  const x0 = x - hw, x1 = x + hw;
  const z0 = z - hd, z1 = z + hd;
  const naveHW = Math.max(5, Math.floor(hw * 0.56));
  const wallH = Math.floor(h * 0.65);

  // 1. 基座地坪與主外牆（含高聳彩繪花窗與外牆扶壁）
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const onX = ix === x0 || ix === x1;
      const onZ = iz === z0 || iz === z1;
      const isCorner = onX && onZ;
      const distEdge = Math.min(Math.abs(ix - x0), Math.abs(x1 - ix), Math.abs(iz - z0), Math.abs(z1 - iz));
      ctx.put(ctf, ix, y - 1, iz, trimB);
      ctx.put(ctf, ix, y, iz, distEdge <= 2 || ((ix + iz) % 4 === 0) ? floorB : wallB);
      for (let iy = y + 1; iy <= y + wallH; iy++) {
        if (onX || onZ) {
          const isBayWinX = onX && ((iz - z0) % 6 >= 2 && (iz - z0) % 6 <= 4) && iy >= y + 3 && iy <= y + wallH - 3;
          const isRoseN = onZ && iz === z0 && Math.hypot(ix - x, iy - (y + Math.floor(wallH * 0.58))) <= Math.min(5, hw * 0.36);
          const isRoseS = onZ && iz === z1 && Math.hypot(ix - x, iy - (y + Math.floor(wallH * 0.72))) <= Math.min(4, hw * 0.28);
          if (isBayWinX || isRoseN || isRoseS) ctx.put(ctf, ix, iy, iz, glassB);
          else ctx.put(ctf, ix, iy, iz, (isCorner || iy === y + 1 || iy === y + wallH) ? trimB : wallB);
        } else {
          ctx.put(ctf, ix, iy, iz, B.Air);
        }
      }
    }
  }

  // 2. 尖拱形哥德穹頂屋頂與內部肋拱
  for (let ix = x0; ix <= x1; ix++) {
    const t = Math.abs(ix - x) / Math.max(1, hw);
    const roofY = y + wallH + Math.round((1 - t * t) * (h - wallH));
    for (let iz = z0; iz <= z1; iz++) {
      const onZ = iz === z0 || iz === z1;
      const isRib = ((iz - z0) % 6 === 0);
      ctx.put(ctf, ix, roofY, iz, (onZ || isRib) ? trimB : roofB);
      if (isRib && !onZ && Math.abs(ix - x) < hw) {
        ctx.put(ctf, ix, roofY - 1, iz, ribB);
      }
      if (onZ) {
        for (let iy = y + wallH + 1; iy < roofY; iy++) {
          const isTopRose = Math.hypot(ix - x, iy - (y + wallH + 3)) <= 2.4;
          ctx.put(ctf, ix, iy, iz, isTopRose ? glassB : wallB);
        }
      } else {
        for (let iy = y + wallH + 1; iy < roofY; iy++) {
          ctx.put(ctf, ix, iy, iz, B.Air);
        }
      }
    }
  }

  // 3. 外部飛扶壁與守護獅鷲
  for (let iz = z0 + 6; iz <= z1 - 6; iz += 6) {
    for (const sx of [-1, 1]) {
      const bx1 = sx < 0 ? x0 - 1 : x1 + 1;
      const bx2 = sx < 0 ? x0 - 2 : x1 + 2;
      const bx3 = sx < 0 ? x0 - 3 : x1 + 3;
      for (let iy = y; iy <= y + wallH + 1; iy++) ctx.put(ctf, bx1, iy, iz, trimB);
      for (let iy = y; iy <= y + Math.floor(wallH * 0.72); iy++) ctx.put(ctf, bx2, iy, iz, wallB);
      for (let iy = y; iy <= y + Math.floor(wallH * 0.42); iy++) ctx.put(ctf, bx3, iy, iz, trimB);
      ctx.put(ctf, bx1, y + wallH + 2, iz, gargB, sx < 0 ? 1 : 3);
      ctx.put(ctf, bx2, y + Math.floor(wallH * 0.72) + 1, iz, brazB);
    }
  }

  // 4. 內部中殿巨柱柱廊、宮廷吊燈與織錦掛毯
  for (let iz = z0 + 6; iz <= z1 - 6; iz += 6) {
    for (const sx of [-1, 1]) {
      const px = x + sx * naveHW;
      for (let iy = y + 1; iy <= y + wallH + 1; iy++) {
        ctx.put(ctf, px, iy, iz, pillarB);
      }
      ctx.put(ctf, px + (sx < 0 ? 1 : -1), y + 1, iz, brazB);
      ctx.put(ctf, x + sx * (hw - 1), y + 5, iz, tapB, sx < 0 ? 3 : 1);
      ctx.put(ctf, x + sx * (hw - 1), y + 1, iz + 2, shelfB);
    }
    ctx.put(ctf, x, y + h - 3, iz, chandB);
    ctx.put(ctf, x, y + h - 2, iz, trimB);
  }

  // 5. 御用緋紅金紋大道地毯
  for (let iz = z0 + 5; iz <= z1 - 2; iz++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) === 2 && ((iz % 2) === 0)) ctx.put(ctf, x + dx, y, iz, floorB);
      ctx.put(ctf, x + dx, y + 1, iz, carpetB);
    }
  }

  // 6. 四角尖塔頂與守護獅鷲
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    for (let iy = y; iy <= y + wallH + 8; iy++) {
      ctx.put(ctf, cx, iy, cz, trimB);
    }
    ctx.put(ctf, cx, y + wallH + 9, cz, gargB, cz === z0 ? 2 : 0);
  }

  // 7. 門洞切口
  const carve = (side) => {
    const dw = 3, dh = Math.min(8, wallH - 2);
    for (let dy = 1; dy <= dh; dy++) {
      for (let off = -dw; off <= dw; off++) {
        if (dy === dh && Math.abs(off) === dw) continue;
        if (side === 's' || side === 'south') ctx.put(ctf, x + off, y + dy, z1, B.Air);
        else if (side === 'n' || side === 'north') ctx.put(ctf, x + off, y + dy, z0, B.Air);
        else if (side === 'w' || side === 'west') ctx.put(ctf, x0, y + dy, z + off, B.Air);
        else if (side === 'e' || side === 'east') ctx.put(ctf, x1, y + dy, z + off, B.Air);
      }
    }
  };
  for (const s of doors) carve(s);

  // 8. 北端星冠王座高台或首領星壇
  if (op.throneDais) {
    const tz = z0 + 4;
    for (let ix = x - 5; ix <= x + 5; ix++) {
      for (let iz = tz - 2; iz <= tz + 2; iz++) {
        ctx.put(ctf, ix, y + 1, iz, trimB);
        if (Math.abs(ix - x) <= 3 && iz <= tz + 1) ctx.put(ctf, ix, y + 2, iz, floorB);
      }
    }
    ctx.put(ctf, x, y + 3, tz - 1, throneB, 0);
    ctx.put(ctf, x - 3, y + 3, tz, candB, 0);
    ctx.put(ctf, x + 3, y + 3, tz, candB, 0);
    ctx.put(ctf, x - 4, y + 2, tz + 2, orreryB);
    ctx.put(ctf, x + 4, y + 2, tz + 2, orreryB);
  }
  if (op.bossId) {
    ctx.putBossAltar(ctf, x, y + 1, z, op.bossId);
  }
}

function buildFortressKeep(ctx, tf, op) {
  const x = Math.round(num(op.x, 0));
  const y = Math.round(num(op.y, 0));
  const z = Math.round(num(op.z, 0));
  const w = Math.max(19, Math.min(45, Math.round(num(op.w, 29))));
  const h = Math.max(18, Math.min(42, Math.round(num(op.h, 26))));
  const d = Math.max(19, Math.min(45, Math.round(num(op.d, 29))));
  const wallB = ctx.blk(op.wall, B.GildedMarble ?? B.BasaltHex);
  const trimB = ctx.blk(op.trim, B.CarvedRunestone ?? B.DeepSlate);
  const roofB = ctx.blk(op.roof, B.ObsidianGildedBrick ?? B.ObsidianBrick);
  const pillarB = B.GildedPillar ?? B.BasaltPillar;
  const floorB = B.MosaicFloor ?? wallB;
  const glassB = B.StainedGlass ?? B.Glass;
  const gargB = B.StoneGargoyle ?? trimB;
  const shelfB = B.OrnateBookshelf ?? B.Planks;
  const chandB = B.GrandChandelier ?? B.Lantern;
  const brazB = B.DragonBrazier ?? B.Lantern;

  const hw = Math.floor(w / 2), hd = Math.floor(d / 2);
  const x0 = x - hw, x1 = x + hw, z0 = z - hd, z1 = z + hd;
  const midY = y + Math.floor(h * 0.45);
  const topY = y + h;

  // 加厚基座與主塔體
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const onX = ix === x0 || ix === x1, onZ = iz === z0 || iz === z1;
      const skirt = Math.abs(ix - x) === hw + 1 || Math.abs(iz - z) === hd + 1;
      ctx.put(tf, ix, y, iz, floorB);
      ctx.put(tf, ix, midY, iz, (Math.abs(ix - x) <= 3 && Math.abs(iz - z) <= 3) ? B.Air : trimB);
      ctx.put(tf, ix, topY, iz, trimB);
      for (let iy = y + 1; iy < topY; iy++) {
        if (onX || onZ) {
          const isDoor = iz === z1 && Math.abs(ix - x) <= 2 && iy <= y + 6;
          const isWin = !isDoor && iy >= y + 4 && iy <= topY - 4 && (iy % 6 === 0 || iy % 6 === 1 || iy % 6 === 2) && (((onX ? iz : ix) % 5) === 0);
          ctx.put(tf, ix, iy, iz, isDoor ? B.Air : isWin ? glassB : (iy === midY ? trimB : wallB));
        } else if (iy !== midY) {
          ctx.put(tf, ix, iy, iz, B.Air);
        }
      }
      if ((onX || onZ) && ((ix + iz) & 1) === 0) ctx.put(tf, ix, topY + 1, iz, trimB);
      void skirt;
    }
  }
  // 四角大圓塔尖＋守護獅鷲
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    for (let iy = y; iy <= topY + 8; iy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
          if (iy <= topY + 4) {
            ctx.put(tf, cx + dx, iy, cz + dz, edge ? trimB : (iy === y || iy === midY ? floorB : B.Air));
          } else {
            const rad = Math.max(0, 2 - Math.floor((iy - (topY + 4)) / 2));
            if (Math.abs(dx) <= rad && Math.abs(dz) <= rad) ctx.put(tf, cx + dx, iy, cz + dz, roofB);
          }
        }
      }
    }
    ctx.put(tf, cx, topY + 9, cz, gargB, cz === z0 ? 2 : 0);
  }
  // 中央頂尖鐘塔
  for (let iy = topY; iy <= topY + 14; iy++) {
    const r = Math.max(1, 5 - Math.floor((iy - topY) / 3));
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r || Math.abs(dz) === r) ctx.put(tf, x + dx, iy, z + dz, iy > topY + 8 ? roofB : trimB);
      }
    }
  }
  ctx.put(tf, x, topY + 15, z, B.GlowCrystal);
  // 內部吊燈、火盆與皇家書庫
  ctx.put(tf, x, midY - 2, z, chandB);
  ctx.put(tf, x, topY - 2, z, chandB);
  for (const [sx, sz] of [[x - 5, z - 5], [x + 5, z - 5], [x - 5, z + 5], [x + 5, z + 5]]) {
    for (let iy = y + 1; iy < topY; iy++) ctx.put(tf, sx, iy, sz, pillarB);
    ctx.put(tf, sx + (sx < x ? 1 : -1), y + 1, sz, brazB);
  }
  if (op.library !== false) {
    for (let ix = x0 + 4; ix <= x1 - 4; ix++) {
      if (Math.abs(ix - x) <= 3) continue;
      ctx.put(tf, ix, midY + 1, z0 + 2, shelfB);
      ctx.put(tf, ix, midY + 2, z0 + 2, shelfB);
    }
    ctx.put(tf, x, midY + 1, z0 + 5, B.EnchantTable);
    ctx.put(tf, x - 2, midY + 1, z0 + 5, B.AstralOrreryPedestal ?? B.GlowCrystal);
    ctx.put(tf, x + 2, midY + 1, z0 + 5, B.AstralOrreryPedestal ?? B.GlowCrystal);
  }
}

function buildGrandStaircase(ctx, tf, op) {
  const x1 = Math.round(num(op.x1, 0)), y1 = Math.round(num(op.y1, 0)), z1 = Math.round(num(op.z1, 14));
  const x2 = Math.round(num(op.x2, 0)), y2 = Math.round(num(op.y2, 6)), z2 = Math.round(num(op.z2, 2));
  const width = Math.max(3, Math.min(13, Math.round(num(op.width, 7))));
  const blk = ctx.blk(op.block, B.GildedMarble ?? B.StoneStairs);
  const carpetB = ctx.blk(op.carpet, B.RoyalCrimsonCarpet ?? blk);
  const pillarB = ctx.blk(op.pillar, B.GildedPillar ?? B.BasaltPillar);
  const brazB = B.DragonBrazier ?? B.Lantern;
  const hw = Math.floor(width / 2);
  const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const steps = Math.max(1, Math.round(Math.hypot(dx, dz)));
  const alongZ = Math.abs(dz) >= Math.abs(dx);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.round(x1 + dx * t), cy = Math.round(y1 + dy * t), cz = Math.round(z1 + dz * t);
    for (let w = -hw; w <= hw; w++) {
      const px = alongZ ? cx + w : cx;
      const pz = alongZ ? cz : cz + w;
      for (let fy = Math.min(y1, y2); fy <= cy; fy++) ctx.put(tf, px, fy, pz, blk);
      if (Math.abs(w) < hw - 1) {
        ctx.put(tf, px, cy + 1, pz, carpetB);
        for (let hy = 2; hy <= 6; hy++) ctx.put(tf, px, cy + hy, pz, B.Air);
      } else if (Math.abs(w) === hw && i % 4 === 0) {
        ctx.put(tf, px, cy + 1, pz, pillarB);
        ctx.put(tf, px, cy + 2, pz, brazB);
        for (let hy = 3; hy <= 6; hy++) ctx.put(tf, px, cy + hy, pz, B.Air);
      } else if (Math.abs(w) === hw) {
        ctx.put(tf, px, cy + 1, pz, blk);
        for (let hy = 2; hy <= 6; hy++) ctx.put(tf, px, cy + hy, pz, B.Air);
      } else {
        for (let hy = 1; hy <= 6; hy++) ctx.put(tf, px, cy + hy, pz, B.Air);
      }
    }
  }
}

function buildCourtyardFountain(ctx, tf, op) {
  const x = Math.round(num(op.x, 0)), y = Math.round(num(op.y, 0)), z = Math.round(num(op.z, 0));
  const r = Math.max(4, Math.min(14, Math.round(num(op.radius, 7))));
  const floorB = ctx.blk(op.floor, B.MosaicFloor ?? B.AetherStone);
  const trimB = ctx.blk(op.trim, B.GildedMarble ?? B.AetherStone);
  const pillarB = B.GildedPillar ?? B.BasaltPillar;
  const candB = B.Candelabra ?? B.Lantern;
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      const dist = Math.hypot(dx, dz);
      if (dist > r + 0.3) continue;
      ctx.put(tf, x + dx, y, z + dz, dist > r - 1.5 ? trimB : floorB);
      if (dist <= r - 2 && dist > 1.6) {
        ctx.put(tf, x + dx, y + 1, z + dz, dist > r - 3 ? trimB : B.Water);
      } else if (dist <= 1.6) {
        ctx.put(tf, x + dx, y + 1, z + dz, trimB);
      }
    }
  }
  for (let iy = 1; iy <= 5; iy++) ctx.put(tf, x, y + iy, z, iy === 5 ? B.SeaLanternBlock : pillarB);
  for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let iy = 1; iy <= 4; iy++) ctx.put(tf, x + ox, y + iy, z + oz, B.Water);
    ctx.put(tf, x + ox * (r - 1), y + 1, z + oz * (r - 1), candB);
  }
}

function applyOp(ctx, tf, op, depth = 0) {
  if (!op || typeof op !== 'object') return;
  if (depth > MAX_TRANSFORM_DEPTH) {
    ctx.warnings.push(`略過過深的遞迴變換（>${MAX_TRANSFORM_DEPTH}）`);
    return;
  }
  const type = String(op.op || op.type || '').toLowerCase();

  // ---- 遞迴變換包裝 ----
  if (type === 'mirror') {
    const axis = String(op.axis || 'x').toLowerCase();
    const cx = Math.round(Number(op.cx) || 0);
    const cz = Math.round(Number(op.cz) || 0);
    const sub = Array.isArray(op.ops) ? op.ops : [];
    for (const s of sub) applyOp(ctx, tf, s, depth + 1);
    if (axis === 'x' || axis === 'xz' || axis === 'both') {
      const mx = composeMirrorTransform(tf, 'x', cx, cz);
      for (const s of sub) applyOp(ctx, mx, s, depth + 1);
    }
    if (axis === 'z' || axis === 'xz' || axis === 'both') {
      const mz = composeMirrorTransform(tf, 'z', cx, cz);
      for (const s of sub) applyOp(ctx, mz, s, depth + 1);
    }
    if (axis === 'xz' || axis === 'both') {
      const mxz = composeMirrorTransform(tf, 'xz', cx, cz);
      for (const s of sub) applyOp(ctx, mxz, s, depth + 1);
    }
    return;
  }
  if (type === 'repeat') {
    const count = Math.max(1, Math.min(24, Math.round(Number(op.count) || 2)));
    const dx = Number(op.dx) || 0;
    const dy = Number(op.dy) || 0;
    const dz = Number(op.dz) || 0;
    const sub = Array.isArray(op.ops) ? op.ops : [];
    for (let i = 0; i < count; i++) {
      const stf = composeShiftTransform(tf, dx * i, dy * i, dz * i);
      for (const s of sub) applyOp(ctx, stf, s, depth + 1);
    }
    return;
  }
  if (type === 'radial') {
    const count = Math.max(2, Math.min(12, Math.round(Number(op.count) || 4)));
    const cx = Math.round(Number(op.cx) || 0);
    const cz = Math.round(Number(op.cz) || 0);
    const sub = Array.isArray(op.ops) ? op.ops : [];
    for (let i = 0; i < count; i++) {
      const rtf = (count === 4 || count === 8) && (i % (count / 4) === 0)
        ? composeRotateTransform(tf, (i / (count / 4)) | 0, cx, cz)
        : composeArbitraryRotateTransform(tf, (i / count) * Math.PI * 2, cx, cz);
      for (const s of sub) applyOp(ctx, rtf, s, depth + 1);
    }
    return;
  }

  // ---- 地形塑形 ----
  if (type === 'flatten') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = (op.radius !== undefined && op.radius !== null && Number.isFinite(Number(op.radius)))
      ? Math.max(1, Math.min(72, Math.round(Number(op.radius))))
      : null;
    const hw = r ?? Math.max(1, Math.min(72, Math.round((Number(op.w) || 16) / 2)));
    const hd = r ?? Math.max(1, Math.min(72, Math.round((Number(op.d) || 16) / 2)));
    const fillDepth = Math.max(1, Math.min(20, Math.round(Number(op.depth) || 4)));
    const clearH = Math.max(0, Math.min(36, Math.round(num(op.clearH, 10))));
    const topB = ctx.blk(op.top ?? op.block, B.Grass);
    const fillB = ctx.blk(op.fill, B.Dirt);
    const rimB = op.rim !== undefined ? ctx.blk(op.rim, B.Stone) : null;
    for (let dx = -hw; dx <= hw; dx++) {
      for (let dz = -hd; dz <= hd; dz++) {
        if (r !== null && Math.hypot(dx, dz) > r + 0.35) continue;
        const isRim = rimB !== null && (r !== null ? Math.hypot(dx, dz) >= r - 0.8 : (Math.abs(dx) === hw || Math.abs(dz) === hd));
        ctx.put(tf, x + dx, y, z + dz, isRim ? rimB : topB);
        for (let d = 1; d <= fillDepth; d++) ctx.put(tf, x + dx, y - d, z + dz, fillB);
        for (let h = 1; h <= clearH; h++) ctx.put(tf, x + dx, y + h, z + dz, B.Air);
      }
    }
    return;
  }
  if (type === 'island') {
    const x = Math.round(num(op.x, 0));
    const y = Math.round(num(op.y, 0));
    const z = Math.round(num(op.z, 0));
    const rx = Math.max(4, Math.min(44, Math.round(num(op.rx ?? op.radius, 14))));
    const rz = Math.max(4, Math.min(44, Math.round(num(op.rz ?? op.radius, 14))));
    const depth = Math.max(4, Math.min(36, Math.round(num(op.depth, 12))));
    const clearH = Math.max(0, Math.min(28, Math.round(num(op.clearH, 0))));
    const topB = ctx.blk(op.top, B.AetherGrass);
    const bodyB = ctx.blk(op.body, B.AetherStone);
    const subB = ctx.blk(op.sub, topB === B.Grass ? B.Dirt : bodyB);
    const crystals = Boolean(op.crystals);
    const waterfall = Boolean(op.waterfall);
    for (let dx = -rx; dx <= rx; dx++) {
      for (let dz = -rz; dz <= rz; dz++) {
        const nd = Math.hypot(dx / rx, dz / rz);
        const edgeJitter = (fbm2(x + dx, z + dz, ctx.seed ^ 0x2019, 10, 2) - 0.5) * 0.22;
        if (nd + edgeJitter > 1.0) continue;
        const rimFactor = Math.max(0, 1 - (nd + edgeJitter));
        const colD = Math.max(1, Math.round(depth * Math.pow(rimFactor, 0.85) * (0.72 + fbm2(x + dx, z + dz, ctx.seed ^ 0x9911, 7, 2) * 0.58)));
        ctx.put(tf, x + dx, y, z + dz, topB);
        for (let dy = 1; dy <= colD; dy++) {
          ctx.put(tf, x + dx, y - dy, z + dz, dy <= 2 ? subB : bodyB);
        }
        if (clearH > 0) {
          for (let dy = 1; dy <= clearH; dy++) {
            ctx.put(tf, x + dx, y + dy, z + dz, B.Air);
          }
        }
        if (crystals && colD >= 5 && hash(x + dx, z + dz, ctx.seed ^ 0x4567) > 0.94) {
          ctx.put(tf, x + dx, y - colD - 1, z + dz, B.GlowCrystal);
          ctx.put(tf, x + dx, y - colD - 2, z + dz, B.GlowCrystal);
        }
      }
    }
    if (waterfall) {
      for (let dy = 0; dy <= depth + 16; dy++) {
        ctx.put(tf, x, y - dy, z + rz - 1, B.Water);
      }
    }
    return;
  }
  if (type === 'hill') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = Math.max(4, Math.min(40, Math.round(Number(op.radius) || 12)));
    const h = Math.max(3, Math.min(36, Math.round(Number(op.height) || 10)));
    const topB = ctx.blk(op.top, B.Grass);
    const bodyB = ctx.blk(op.body, B.Stone);
    const snowY = (op.snowY !== undefined && op.snowY !== null && Number.isFinite(Number(op.snowY))) ? Math.round(Number(op.snowY)) : Infinity;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const nd = Math.hypot(dx, dz) / r;
        if (nd > 1) continue;
        const n = fbm2(x + dx, z + dz, ctx.seed ^ 0x7711, 9, 2);
        const topH = Math.round(h * Math.pow(1 - nd * nd, 1.05) * (0.78 + n * 0.44));
        if (topH <= 0) continue;
        for (let dy = 0; dy <= topH; dy++) {
          const isTop = dy === topH;
          const bUse = isTop ? ((y + dy >= snowY) ? B.Snow : topB) : bodyB;
          ctx.put(tf, x + dx, y + dy, z + dz, bUse);
        }
      }
    }
    return;
  }
  if (type === 'pond' || type === 'moat') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const rx = Math.max(2, Math.min(40, Math.round(Number(op.rx ?? op.radius) || 6)));
    const rz = Math.max(2, Math.min(40, Math.round(Number(op.rz ?? op.radius) || 6)));
    const innerR = type === 'moat' ? Math.max(1, Math.round(Number(op.innerRadius) || Math.max(2, rx - 4))) : -1;
    const depth = Math.max(1, Math.min(8, Math.round(Number(op.depth) || 2)));
    const liqB = ctx.blk(op.liquid ?? op.block, B.Water);
    const rimB = ctx.blk(op.rim, liqB === B.Lava ? B.Obsidian : liqB === B.HotSpring ? B.BasaltHex : B.Cobblestone);
    for (let dx = -rx - 1; dx <= rx + 1; dx++) {
      for (let dz = -rz - 1; dz <= rz + 1; dz++) {
        const d = Math.hypot(dx / rx, dz / rz);
        const dRaw = Math.hypot(dx, dz);
        if (d > 1.15) continue;
        if (type === 'moat' && dRaw < innerR) continue;
        if (d >= 0.96 || (type === 'moat' && dRaw < innerR + 1.1)) {
          ctx.put(tf, x + dx, y, z + dz, rimB);
        } else {
          ctx.put(tf, x + dx, y, z + dz, liqB);
          for (let dy = 1; dy < depth; dy++) ctx.put(tf, x + dx, y - dy, z + dz, liqB);
          ctx.put(tf, x + dx, y - depth, z + dz, rimB);
          ctx.put(tf, x + dx, y + 1, z + dz, B.Air);
        }
      }
    }
    return;
  }
  if (type === 'path') {
    const pts = Array.isArray(op.points) ? op.points : [];
    const width = Math.max(1, Math.min(7, Math.round(Number(op.width) || 3)));
    const halfW = Math.floor(width / 2);
    const pathB = ctx.blk(op.block, B.Cobblestone);
    const curbB = ctx.blk(op.curb, B.StoneSlab);
    const lanterns = Boolean(op.lanterns);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const x1 = Number(a[0]) || 0, y1 = Number(a[1]) || 0, z1 = Number(a[2]) || 0;
      const x2 = Number(b[0]) || 0, y2 = Number(b[1]) || 0, z2 = Number(b[2]) || 0;
      const len = Math.max(1, Math.hypot(x2 - x1, z2 - z1));
      const nx = -(z2 - z1) / len;
      const nz = (x2 - x1) / len;
      const steps = Math.ceil(len * 1.3);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = x1 + (x2 - x1) * t;
        const cy = Math.round(y1 + (y2 - y1) * t);
        const cz = z1 + (z2 - z1) * t;
        for (let w = -halfW; w <= halfW; w++) {
          const px = Math.round(cx + nx * w);
          const pz = Math.round(cz + nz * w);
          ctx.put(tf, px, cy, pz, (width >= 3 && Math.abs(w) === halfW) ? curbB : pathB);
          ctx.put(tf, px, cy + 1, pz, B.Air);
          ctx.put(tf, px, cy + 2, pz, B.Air);
        }
        if (lanterns && s > 0 && s % 9 === 0) {
          const px = Math.round(cx + nx * (halfW + 1));
          const pz = Math.round(cz + nz * (halfW + 1));
          ctx.put(tf, px, cy, pz, pathB);
          ctx.put(tf, px, cy + 1, pz, B.WoodFence);
          ctx.put(tf, px, cy + 2, pz, B.Lantern);
        }
      }
    }
    return;
  }

  // ---- 幾何結構 ----
  if (type === 'box') {
    const x1 = Math.round(num(op.x1 ?? op.x, 0));
    const y1 = Math.round(num(op.y1 ?? op.y, 0));
    const z1 = Math.round(num(op.z1 ?? op.z, 0));
    const x2 = Math.round(num(op.x2, x1 + Math.max(1, Math.round(num(op.w, 1))) - 1));
    const y2 = Math.round(num(op.y2, y1 + Math.max(1, Math.round(num(op.h, 1))) - 1));
    const z2 = Math.round(num(op.z2, z1 + Math.max(1, Math.round(num(op.d, 1))) - 1));
    const loX = Math.min(x1, x2), hiX = Math.max(x1, x2);
    const loY = Math.min(y1, y2), hiY = Math.max(y1, y2);
    const loZ = Math.min(z1, z2), hiZ = Math.max(z1, z2);
    const bFill = ctx.blk(op.block ?? op.wall, B.Stone);
    const bFloor = ctx.blk(op.floor ?? op.block ?? op.wall, bFill);
    const bRoof = ctx.blk(op.roof ?? op.block ?? op.wall, bFill);
    const bCorner = op.corner !== undefined ? ctx.blk(op.corner, bFill) : null;
    const hollow = Boolean(op.hollow);
    const meta = (Number(op.meta) || 0) & 0xff;
    for (let ix = loX; ix <= hiX; ix++) {
      for (let iy = loY; iy <= hiY; iy++) {
        for (let iz = loZ; iz <= hiZ; iz++) {
          const onX = ix === loX || ix === hiX;
          const onY = iy === loY || iy === hiY;
          const onZ = iz === loZ || iz === hiZ;
          if (hollow && !onX && !onY && !onZ) {
            ctx.put(tf, ix, iy, iz, B.Air);
            continue;
          }
          let useB = bFill;
          if (bCorner !== null && onX && onZ) useB = bCorner;
          else if (iy === loY) useB = bFloor;
          else if (iy === hiY) useB = bRoof;
          ctx.put(tf, ix, iy, iz, useB, meta);
        }
      }
    }
    return;
  }
  if (type === 'cylinder') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = Math.max(1, Math.min(36, Math.round(Number(op.radius) || 4)));
    const h = Math.max(1, Math.min(48, Math.round(Number(op.height) || 6)));
    const bUse = ctx.blk(op.block, B.Stone);
    const hollow = Boolean(op.hollow);
    const cap = op.cap !== false && op.openTop !== true;
    const floor = op.floor !== false && op.openBottom !== true;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const d = Math.hypot(dx, dz);
          if (d > r + 0.35) continue;
          const shell = d >= r - 0.85 || (dy === 0 && floor) || (dy === h - 1 && cap);
          if (hollow && !shell) ctx.put(tf, x + dx, y + dy, z + dz, B.Air);
          else ctx.put(tf, x + dx, y + dy, z + dz, bUse);
        }
      }
    }
    return;
  }
  if (type === 'dome' || type === 'sphere') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = Math.max(2, Math.min(28, Math.round(Number(op.radius) || 6)));
    const bUse = ctx.blk(op.block, B.Glass);
    const hollow = op.hollow !== false;
    const loDy = type === 'dome' ? 0 : -r;
    for (let dy = loDy; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const d = Math.hypot(dx, dy, dz);
          if (d > r + 0.35) continue;
          if (!hollow || d >= r - 0.95) ctx.put(tf, x + dx, y + dy, z + dz, bUse);
        }
      }
    }
    return;
  }
  if (type === 'pyramid' || type === 'cone') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = Math.max(2, Math.min(30, Math.round(Number(op.radius) || 6)));
    const h = Math.max(2, Math.min(36, Math.round(Number(op.height) || r)));
    const bUse = ctx.blk(op.block, B.Sandstone);
    const hollow = Boolean(op.hollow);
    for (let dy = 0; dy <= h; dy++) {
      const lr = Math.max(0, Math.round(r * (1 - dy / h)));
      for (let dx = -lr; dx <= lr; dx++) {
        for (let dz = -lr; dz <= lr; dz++) {
          if (type === 'cone') {
            const d = Math.hypot(dx, dz);
            if (d > lr + 0.35) continue;
            if (!hollow || d >= lr - 0.9) ctx.put(tf, x + dx, y + dy, z + dz, bUse);
          } else {
            if (!hollow || Math.abs(dx) === lr || Math.abs(dz) === lr) ctx.put(tf, x + dx, y + dy, z + dz, bUse);
          }
        }
      }
    }
    return;
  }

  // ---- 建築元件 ----
  if (type === 'arch' || type === 'bridge') { buildBridge(ctx, tf, op); return; }
  if (type === 'house') { buildHouse(ctx, tf, op); return; }
  if (type === 'pagoda') { buildPagoda(ctx, tf, op); return; }
  if (type === 'tower') { buildTower(ctx, tf, op); return; }
  if (type === 'portal_plaza') { buildPortalPlaza(ctx, tf, op); return; }
  if (type === 'boss_altar') { buildBossAltar(ctx, tf, op); return; }
  if (type === 'dungeon_room') { buildDungeonRoom(ctx, tf, op); return; }
  if (type === 'corridor') { buildCorridor(ctx, tf, op); return; }
  if (type === 'gatehouse') { buildGatehouse(ctx, tf, op); return; }
  if (type === 'cathedral_hall') { buildCathedralHall(ctx, tf, op); return; }
  if (type === 'fortress_keep') { buildFortressKeep(ctx, tf, op); return; }
  if (type === 'grand_staircase') { buildGrandStaircase(ctx, tf, op); return; }
  if (type === 'courtyard_fountain') { buildCourtyardFountain(ctx, tf, op); return; }
  if (type === 'castle_wall') {
    const x1 = Math.round(num(op.x1, 0));
    const z1 = Math.round(num(op.z1, 0));
    const x2 = Math.round(num(op.x2, 16));
    const z2 = Math.round(num(op.z2, 0));
    const y = Math.round(num(op.y, 0));
    const h = Math.max(3, Math.min(20, Math.round(num(op.height, 7))));
    const thick = Math.max(1, Math.min(5, Math.round(num(op.thickness, 3))));
    const wallB = ctx.blk(op.wall, B.BasaltHex);
    const trimB = ctx.blk(op.trim, B.AetherStone);
    const gate = Boolean(op.gate);
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(1, Math.hypot(dx, dz));
    const nx = -dz / len;
    const nz = dx / len;
    const halfT = Math.floor(thick / 2);
    const steps = Math.ceil(len * 1.25);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = x1 + dx * t;
      const cz = z1 + dz * t;
      const inGate = gate && Math.abs(t - 0.5) * len < 2.2;
      for (let w = -halfT; w <= halfT; w++) {
        const px = Math.round(cx + nx * w);
        const pz = Math.round(cz + nz * w);
        for (let dy = 0; dy < h; dy++) {
          if (inGate && dy < Math.min(4, h - 2)) {
            ctx.put(tf, px, y + dy, pz, B.Air);
            continue;
          }
          ctx.put(tf, px, y + dy, pz, dy === h - 1 ? trimB : wallB);
        }
        if (Math.abs(w) === halfT && (i % 2 === 0)) {
          ctx.put(tf, px, y + h, pz, trimB);
        }
      }
      if (i > 0 && i < steps && i % 10 === 0) {
        ctx.put(tf, Math.round(cx), y + h, Math.round(cz), B.Lantern);
      }
    }
    return;
  }
  if (type === 'staircase') {
    const x1 = Math.round(num(op.x1, 0));
    const y1 = Math.round(num(op.y1, 0));
    const z1 = Math.round(num(op.z1, 0));
    const x2 = Math.round(num(op.x2, 6));
    const y2 = Math.round(num(op.y2, y1 + 6));
    const z2 = Math.round(num(op.z2, 0));
    const width = Math.max(1, Math.min(7, Math.round(num(op.width, 3))));
    const stairB = ctx.blk(op.block, B.StoneStairs);
    const baseB = ctx.blk(op.support, B.Cobblestone);
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dy = y2 - y1;
    const steps = Math.max(1, Math.abs(dy), Math.round(Math.hypot(dx, dz)));
    const horizX = Math.abs(dx) >= Math.abs(dz);
    const dirSign = dy < 0 ? -1 : 1;
    const sMeta = blockOf(stairB).shape === 'stairs'
      ? (horizX ? (dx * dirSign >= 0 ? 0 : 1) : (dz * dirSign >= 0 ? 2 : 3))
      : 0;
    const halfW = Math.floor(width / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(x1 + dx * t);
      const cy = Math.round(y1 + dy * t);
      const cz = Math.round(z1 + dz * t);
      for (let w = -halfW; w <= halfW; w++) {
        const px = horizX ? cx : cx + w;
        const pz = horizX ? cz + w : cz;
        ctx.put(tf, px, cy, pz, stairB, sMeta);
        ctx.put(tf, px, cy - 1, pz, baseB);
        ctx.put(tf, px, cy + 1, pz, B.Air);
        ctx.put(tf, px, cy + 2, pz, B.Air);
      }
    }
    return;
  }

  // ---- 自然生態與交通 ----
  if (type === 'tree') {
    placeTree(ctx, tf, Math.round(Number(op.x) || 0), Math.round(Number(op.y) || 0), Math.round(Number(op.z) || 0), op.species || 'oak', op.height, Boolean(op.lanterns));
    return;
  }
  if (type === 'grove') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = Math.max(4, Math.min(40, Math.round(Number(op.radius) || 12)));
    const count = Math.max(1, Math.min(24, Math.round(Number(op.count) || 6)));
    const species = op.species || 'cherry';
    const placed = [];
    for (let attempt = 0; attempt < count * 8 && placed.length < count; attempt++) {
      const a = hash(attempt, 13, ctx.seed ^ 0x5512) * Math.PI * 2;
      const dist = (0.2 + 0.8 * hash(attempt, 29, ctx.seed ^ 0x8834)) * r;
      const tx = Math.round(x + Math.cos(a) * dist);
      const tz = Math.round(z + Math.sin(a) * dist);
      if (placed.some(([px, pz]) => Math.hypot(px - tx, pz - tz) < 4.5)) continue;
      placed.push([tx, tz]);
      placeTree(ctx, tf, tx, y, tz, species, null, Boolean(op.lanterns) && attempt % 2 === 0);
    }
    return;
  }
  if (type === 'scatter') {
    const x = Math.round(Number(op.x) || 0);
    const y = Math.round(Number(op.y) || 0);
    const z = Math.round(Number(op.z) || 0);
    const r = Math.max(2, Math.min(36, Math.round(Number(op.radius) || 8)));
    const count = Math.max(1, Math.min(120, Math.round(Number(op.count) || 18)));
    const bUse = ctx.blk(op.block, B.WildFlower);
    for (let i = 0; i < count; i++) {
      const a = hash(i, 7, ctx.seed ^ 0x3214) * Math.PI * 2;
      const dist = Math.sqrt(hash(i, 19, ctx.seed ^ 0x7658)) * r;
      const px = Math.round(x + Math.cos(a) * dist);
      const pz = Math.round(z + Math.sin(a) * dist);
      if (op.crop) {
        ctx.put(tf, px, y - 1, pz, B.Farmland, 1);
        ctx.put(tf, px, y, pz, bUse, i & 3);
      } else {
        ctx.put(tf, px, y, pz, bUse);
      }
    }
    return;
  }
  if (type === 'rail_line') {
    const pts = Array.isArray(op.points) ? op.points : [];
    const baseB = ctx.blk(op.base, B.Cobblestone);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const x1 = Math.round(Number(a[0]) || 0), y1 = Math.round(Number(a[1]) || 0), z1 = Math.round(Number(a[2]) || 0);
      const x2 = Math.round(Number(b[0]) || 0), y2 = Math.round(Number(b[1]) || 0), z2 = Math.round(Number(b[2]) || 0);
      const steps = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1)));
      const xAxis = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = Math.round(x1 + (x2 - x1) * t);
        const py = Math.round(y1 + (y2 - y1) * t);
        const pz = Math.round(z1 + (z2 - z1) * t);
        ctx.put(tf, px, py - 1, pz, baseB);
        ctx.put(tf, px, py, pz, s % 8 === 0 ? B.PoweredRail : B.Rail, xAxis ? 1 : 0);
        ctx.put(tf, px, py + 1, pz, B.Air);
        ctx.put(tf, px, py + 2, pz, B.Air);
      }
    }
    return;
  }

  // ---- 細節與互動 ----
  if (type === 'chest') {
    ctx.putChest(tf, Number(op.x) || 0, Number(op.y) || 0, Number(op.z) || 0, op.loot || []);
    return;
  }
  if (type === 'sign') {
    ctx.putSign(tf, Number(op.x) || 0, Number(op.y) || 0, Number(op.z) || 0, op.lines || []);
    return;
  }
  if (type === 'waypoint') {
    const [wx, wy, wz] = tf.mapPoint(Number(op.x) || 0, Number(op.y) || 0, Number(op.z) || 0);
    ctx.canvas.waypoints.push({
      id: `bp_${ctx.canvas.waypoints.length + 1}`,
      name: String(op.name || '地標').slice(0, 24),
      x: wx + 0.5,
      y: wy,
      z: wz + 0.5,
      color: typeof op.color === 'string' ? op.color : '#86fae8',
      dim: ctx.canvas.dimId,
    });
    return;
  }
  if (type === 'set') {
    ctx.put(tf, Number(op.x) || 0, Number(op.y) || 0, Number(op.z) || 0, ctx.blk(op.block, B.Stone), (Number(op.meta) || 0) & 0xff);
    return;
  }
  if (type === 'line') {
    drawLine3D(ctx, tf, Number(op.x1) || 0, Number(op.y1) || 0, Number(op.z1) || 0, Number(op.x2) || 0, Number(op.y2) || 0, Number(op.z2) || 0, ctx.blk(op.block, B.Stone), (Number(op.meta) || 0) & 0xff);
    return;
  }
  if (type === 'blocks' && Array.isArray(op.list)) {
    for (const item of op.list) {
      if (!Array.isArray(item) || item.length < 4) continue;
      ctx.put(tf, Number(item[0]) || 0, Number(item[1]) || 0, Number(item[2]) || 0, ctx.blk(item[3], B.Stone), (Number(item[4]) || 0) & 0xff);
    }
    return;
  }

  ctx.warnings.push(`未支援的藍圖指令：「${type || '(empty)'}」`);
}

function findSafeSpawn(canvas, origin) {
  const ox = Math.round(origin[0]);
  const oy = Math.round(origin[1]);
  const oz = Math.round(origin[2]);
  const candidates = [];
  for (let r = 0; r <= 28; r += 2) {
    for (let dx = -r; dx <= r; dx += 2) {
      for (let dz = -r; dz <= r; dz += 2) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r && r > 0) continue;
        candidates.push([ox + dx, oz + dz]);
      }
    }
  }
  for (const [tx, tz] of candidates) {
    for (let y = Math.min(canvas.maxY - 2, oy + 12); y >= Math.max(2, oy - 12); y--) {
      const ground = canvas.get(tx, y, tz);
      if (!ground || !isSolid(ground.b) || blockOf(ground.b).render === 'liquid') continue;
      const a1 = canvas.get(tx, y + 1, tz);
      const a2 = canvas.get(tx, y + 2, tz);
      const clearCell = (c) => !c || (!isSolid(c.b) && blockOf(c.b).render !== 'liquid');
      if (clearCell(a1) && clearCell(a2)) {
        const yaw = Math.atan2(-(ox - tx), -(oz - tz));
        return { x: tx + 0.5, y: y + 1, z: tz + 0.5, yaw: Number.isFinite(yaw) ? yaw : 0, pitch: -0.08 };
      }
    }
  }
  return { x: ox + 0.5, y: oy + 2, z: oz + 12.5, yaw: 0, pitch: -0.1 };
}

export function compileBlueprint(blueprintInput, opts = {}) {
  const warnings = [];
  const errors = [];
  const extracted = extractJsonFromText(blueprintInput);
  if (!extracted.ok) {
    return { ok: false, blueprint: null, canvas: null, saveData: null, saveJson: '', stats: null, warnings, errors: [extracted.error] };
  }
  const bp = extracted.data;
  const dimId = DIMENSIONS[bp.dim] ? bp.dim : DEFAULT_DIM;
  const dimMeta = getDimension(dimId);
  const seedText = String(bp.seedText ?? bp.seed ?? 'ai-map-studio');
  const seed = typeof bp.seed === 'number' && Number.isFinite(bp.seed) ? (bp.seed >>> 0) : seedOf(seedText);
  const defaultOrigin = dimId === 'pyroclasm' ? [0, 48, 0] : (dimId === 'aetheris' || dimId === 'astral_rift') ? [0, 88, 0] : [0, SEA + 4, 0];
  const origin = Array.isArray(bp.origin) && bp.origin.length >= 3
    ? [Math.round(Number(bp.origin[0]) || 0), Math.round(Number(bp.origin[1]) || defaultOrigin[1]), Math.round(Number(bp.origin[2]) || 0)]
    : defaultOrigin;

  const palette = bp.palette && typeof bp.palette === 'object' ? bp.palette : {};
  const maxBlocks = opts.maxBlocks ?? DEFAULT_MAX_BLOCKS;
  const canvas = new VoxelCanvas(dimId, maxBlocks);
  const ctx = createCompilerCtx(canvas, palette, seed, warnings);
  const baseTf = makeTransform(origin[0], origin[1], origin[2]);

  const ops = Array.isArray(bp.ops) ? bp.ops : [];
  if (ops.length === 0 && !Array.isArray(bp.manualEdits)) {
    warnings.push('藍圖 ops 陣列為空，將只建立空場景存檔。');
  }
  for (const op of ops) {
    applyOp(ctx, baseTf, op, 0);
  }

  // 套用使用者在 2D 切片編輯器中的手動修飾（重編譯後不會遺失）
  if (Array.isArray(bp.manualEdits)) {
    for (const entry of bp.manualEdits) {
      if (!Array.isArray(entry) || entry.length < 4) continue;
      const mx = Math.round(Number(entry[0]) || 0);
      const my = Math.round(Number(entry[1]) || 0);
      const mz = Math.round(Number(entry[2]) || 0);
      const mb = ctx.blk(entry[3], B.Air);
      const mm = (Number(entry[4]) || 0) & 0xff;
      canvas.set(mx, my, mz, mb, mm);
    }
  }

  if (canvas.capped) warnings.push(`已達安全方塊上限（${maxBlocks} 格），部分方塊被裁切。`);

  const { edits, metaEdits, chunkCount } = canvas.toWorldEdits(dimId);
  const spawn = bp.spawn && Number.isFinite(bp.spawn.x) && Number.isFinite(bp.spawn.y) && Number.isFinite(bp.spawn.z)
    ? {
        x: bp.spawn.x,
        y: bp.spawn.y,
        z: bp.spawn.z,
        yaw: Number.isFinite(bp.spawn.yaw) ? bp.spawn.yaw : 0,
        pitch: Number.isFinite(bp.spawn.pitch) ? bp.spawn.pitch : -0.08,
      }
    : findSafeSpawn(canvas, origin);

  const now = Date.now();
  const id = String(opts.id || bp.id || `ai_${now.toString(36)}`);
  const name = String(bp.name || 'AI 建造地圖').slice(0, 60);
  const mode = bp.mode === 'survival' ? 'survival' : bp.mode === 'spectator' ? 'spectator' : 'creative';
  const timeVal = Number.isFinite(bp.time) ? ((bp.time % 1) + 1) % 1 : (dimId === 'astral_rift' ? 0.65 : 0.16);

  const starterInventory = Array.isArray(bp.starterKit) && bp.starterKit.length > 0
    ? (() => {
        const inv = Array(36).fill(null);
        let idx = 0;
        for (const entry of bp.starterKit) {
          if (idx >= 36) break;
          let rawRef = null;
          let qty = 1;
          if (Array.isArray(entry)) {
            rawRef = entry[0];
            qty = Math.max(1, Math.min(64, Math.round(Number(entry[1]) || 1)));
          } else if (entry && typeof entry === 'object') {
            rawRef = entry.id ?? entry.item;
            qty = Math.max(1, Math.min(64, Math.round(Number(entry.count ?? entry.qty) || 1)));
          }
          const resolved = resolveItem(rawRef);
          if (resolved && !resolved.fallback && resolved.id > 0) {
            inv[idx++] = { id: resolved.id, count: qty };
          } else if (rawRef !== null && rawRef !== undefined) {
            warnings.push(`starterKit 未知道具「${String(rawRef)}」，已略過`);
          }
        }
        return idx > 0 ? inv : null;
      })()
    : null;

  const starterEquipment = bp.starterArmor && typeof bp.starterArmor === 'object' && !Array.isArray(bp.starterArmor)
    ? (() => {
        const eq = { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null };
        let any = false;
        for (const slotKey of ['head', 'chest', 'legs', 'feet', 'acc1', 'acc2']) {
          const raw = bp.starterArmor[slotKey];
          if (raw === null || raw === undefined || raw === '') continue;
          const rawRef = (typeof raw === 'object' && !Array.isArray(raw)) ? (raw.id ?? raw.item) : raw;
          const resolved = resolveItem(rawRef);
          if (resolved && !resolved.fallback && resolved.id > 0) {
            eq[slotKey] = { id: resolved.id, count: 1 };
            any = true;
          } else {
            warnings.push(`starterArmor.${slotKey} 未知裝備「${String(rawRef)}」，已略過`);
          }
        }
        return any ? eq : null;
      })()
    : null;

  const saveData = {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    gen: 4,
    activeDim: dimId,
    id,
    name,
    seedText,
    seed,
    mode,
    created: now,
    updated: now,
    player: { x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw, pitch: spawn.pitch },
    spawn: { x: spawn.x, y: spawn.y, z: spawn.z, dim: dimId },
    time: timeVal,
    dayCount: 0,
    health: 20,
    hunger: 20,
    temperature: 50,
    worldDifficulty: bp.worldDifficulty === 'peaceful' || bp.worldDifficulty === 'hardcore' ? bp.worldDifficulty : 'normal',
    survivalDifficulty: 'classic',
    dimensions: {
      [dimId]: { edits, metaEdits },
    },
    blockEntities: canvas.blockEntities.toJSON(),
    chunkEntities: {},
    hotbar: [B.Stone, B.Planks, B.AetherStone, B.CherryLeaves, B.Glass, B.ObsidianBrick, B.Lantern, B.Torch, B.Chest],
    ...(starterInventory ? { inventory: starterInventory } : {}),
    ...(starterEquipment ? { equipment: starterEquipment } : {}),
    waypoints: canvas.waypoints,
  };

  const check = validate(saveData);
  if (!check.ok) errors.push(check.error);

  const saveJson = serialize(saveData);
  const bnds = canvas.bounds;
  const bossIds = [];
  for (const [k, ent] of canvas.blockEntities.map) {
    if (ent.type !== 'boss_altar') continue;
    const colon = k.indexOf(':');
    const coords = colon >= 0 ? k.slice(colon + 1).split(',').map(Number) : [0, 0, 0];
    bossIds.push({ bossId: ent.bossId, x: coords[0], y: coords[1], z: coords[2] });
  }
  const stats = {
    blockCount: canvas.count,
    chunkCount,
    chestCount: [...canvas.blockEntities.map.values()].filter((e) => e.type === 'chest').length,
    signCount: [...canvas.blockEntities.map.values()].filter((e) => e.type === 'sign').length,
    bossCount: bossIds.length,
    bossIds,
    waypointCount: canvas.waypoints.length,
    bounds: bnds,
    dimId,
    dimName: dimMeta.name,
    saveBytes: saveJson.length,
    fallbackWarnings: warnings.length,
  };

  return {
    ok: errors.length === 0,
    blueprint: {
      format: BLUEPRINT_FORMAT,
      version: BLUEPRINT_VERSION,
      name,
      dim: dimId,
      seedText,
      mode,
      time: timeVal,
      ...(bp.worldDifficulty === 'peaceful' || bp.worldDifficulty === 'hardcore' ? { worldDifficulty: bp.worldDifficulty } : {}),
      origin,
      ...(bp.spawn && Number.isFinite(bp.spawn.x) && Number.isFinite(bp.spawn.y) && Number.isFinite(bp.spawn.z) ? { spawn } : {}),
      palette,
      ...(Array.isArray(bp.starterKit) && bp.starterKit.length > 0 ? { starterKit: bp.starterKit } : {}),
      ...(bp.starterArmor && typeof bp.starterArmor === 'object' ? { starterArmor: bp.starterArmor } : {}),
      ops,
      ...(Array.isArray(bp.manualEdits) && bp.manualEdits.length > 0 ? { manualEdits: bp.manualEdits } : {}),
    },
    canvas,
    saveData,
    saveJson,
    stats,
    warnings,
    errors,
  };
}

export function buildAiSystemPrompt({ prompt = '', dim = 'overworld', style = '', size = 'medium', currentBlueprint = null } = {}) {
  const sizeHint = size === 'compact'
    ? 'compact diorama (~32x32 footprint, 8-14 ops)'
    : size === 'grand'
      ? 'grand landmark (~72x72 footprint, 20-36 ops with mirror/radial symmetry)'
      : 'detailed medium build (~48x48 footprint, 14-24 ops)';
  const refineBlock = currentBlueprint
    ? `\nCURRENT BLUEPRINT TO REFINE (modify/expand it according to user instructions, keeping format valid):\n\`\`\`json\n${JSON.stringify(currentBlueprint, null, 2).slice(0, 14000)}\n\`\`\`\n`
    : '';
  const customKeysLine = CUSTOM_BLOCK_DEFS.map((d) => d.key).join(', ');
  return `You are a master voxel architect for "Above the World".
Output ONLY one valid JSON object matching format "${BLUEPRINT_FORMAT}" (version ${BLUEPRINT_VERSION}). Do NOT include commentary outside the JSON code block.

DIMENSIONS ("dim"):
- "overworld" (origin [0, 68, 0], default SEA=64)
- "aetheris" (floating sky islands, origin [0, 88, 0])
- "pyroclasm" (lava cavern ceiling y=126, origin [0, 48, 0])
- "astral_rift" (starlight crystal void, origin [0, 88, 0])

TARGET SCALE: ${sizeHint}${style ? `\nSTYLE THEME: ${style}` : ''}

RECOMMENDED BLOCK KEYS (or define custom palette aliases referenced via "$alias"):
Air, Grass, Dirt, Stone, Sand, Sandstone, Gravel, Clay, Bricks, Terracotta, Cobblestone, DeepSlate,
Log, Planks, SpruceLog, BirchLog, JungleLog, CherryLog, AmberLog,
Leaves, SpruceLeaves, BirchLeaves, JungleLeaves, CherryLeaves, CrimsonLeaves,
Glass, Water, HotSpring, Lava, Snow, Ice, Obsidian, ObsidianBrick, BasaltHex, BasaltPillar,
WoodSlab, StoneSlab, WoodStairs, StoneStairs, WoodFence, WoodDoor, Trapdoor,
GlowCrystal, SeaLanternBlock, AmberBlock, SaltCrust, FloatStone,
MyceliumGrass, StarShroomStem, StarShroomCap, CrimsonBamboo, WildFlower, SkyBlossom,
AetherGrass, AetherStone, PyroStone, AstralStone, AstralCrystalBlock,
Torch, Lantern, Campfire, Bed, Chest, Sign, ArtisanBench, Kiln, EnchantTable, AstrolabeTable,
DimensionPortal, StarMonument, BossAltar, WaypointBeacon, Farmland, CropWheat, CropStarfruit, Rail, PoweredRail,
${customKeysLine}

HIGH-CRAFT DSL "ops" (coordinates relative to "origin", y=0 is ground deck):
- Terrain:
  { "op": "flatten", "x": 0, "y": 0, "z": 0, "radius": 20, "depth": 5, "clearH": 14, "top": "$ground", "fill": "$sub", "rim": "$trim" }
  { "op": "island", "x": 0, "y": 0, "z": 0, "rx": 18, "rz": 18, "depth": 14, "top": "AetherGrass", "body": "AetherStone", "crystals": true, "waterfall": true }
  { "op": "hill", "x": 0, "y": 0, "z": 0, "radius": 12, "height": 10, "top": "Grass", "body": "Stone", "snowY": 76 }
  { "op": "pond"|"moat", "x": 0, "y": 0, "z": 0, "rx": 8, "rz": 6, "innerRadius": 12, "depth": 2, "liquid": "Water"|"HotSpring"|"Lava", "rim": "Cobblestone" }
  { "op": "path", "points": [[0,0,0],[0,0,18]], "width": 3, "block": "Cobblestone", "curb": "StoneSlab", "lanterns": true }
- Architecture:
  { "op": "house", "x": 0, "y": 0, "z": 0, "w": 9, "d": 7, "stories": 2, "floorH": 4, "wall": "$wall", "trim": "$trim", "foundation": "$base", "roof": "WoodStairs", "roofStyle": "gable"|"hip"|"flat"|"pagoda", "facing": "south"|"north"|"east"|"west", "furnished": true }
  { "op": "pagoda", "x": 0, "y": 0, "z": 0, "tiers": 4, "radius": 6, "wall": "AetherStone", "pillar": "CherryLog", "roof": "ObsidianBrick", "accent": "AmberBlock" }
  { "op": "tower", "x": 0, "y": 0, "z": 0, "radius": 4, "height": 18, "wall": "$wall", "trim": "$trim", "roof": "$roof", "glow": "GlowCrystal", "roofStyle": "spire"|"dome"|"battlement" }
  { "op": "bridge", "x1": -14, "y1": 1, "z1": 0, "x2": 14, "y2": 1, "z2": 0, "width": 3, "archHeight": 3, "deck": "StoneSlab", "arch": "BasaltHex", "rail": "WoodFence", "pierDepth": 6 }
  { "op": "castle_wall", "x1": -20, "y": 0, "z1": -20, "x2": 20, "y": 0, "z2": -20, "height": 7, "thickness": 3, "wall": "BasaltHex", "trim": "AetherStone", "gate": true }
  { "op": "staircase", "x1": 0, "y1": 0, "z1": 10, "x2": 0, "y2": 6, "z2": 4, "width": 3, "block": "StoneStairs" }
  { "op": "portal_plaza", "x": 0, "y": 0, "z": 0, "radius": 8, "floor": "$floor", "trim": "$trim", "pillar": "BasaltPillar", "glow": "SeaLanternBlock", "center": "portal"|"monument"|"altar"|"fountain"|"beacon", "bossId": "crystal_monarch" }
  { "op": "boss_altar", "x": 0, "y": 1, "z": 0, "bossId": "sylvan_heartwarden"|"abyssal_leviathan"|"ignis_forge_lord"|"astral_weaver"|"aether_archon"|"crystal_monarch"|"obsidian_colossus", "pedestal": true, "ring": true, "ringRadius": 4, "base": "ObsidianBrick", "pillar": "BasaltPillar", "glow": "SeaLanternBlock" }
  { "op": "dungeon_room", "x": 0, "y": 0, "z": 0, "w": 19, "h": 9, "d": 19, "wall": "DeepSlate", "floor": "BasaltHex", "ceiling": "ObsidianBrick", "pillar": "BasaltPillar", "trim": "SeaLanternBlock", "archDoors": ["n","s","e","w"], "doorW": 3, "doorH": 4, "lights": true, "pit": false, "pitLiquid": "Lava" }
  { "op": "corridor", "x1": 0, "y1": 0, "z1": 0, "x2": 18, "y2": 0, "z2": 0, "width": 5, "height": 5, "wall": "DeepSlate", "floor": "BasaltHex", "ceiling": "ObsidianBrick", "trim": "BasaltPillar", "archEvery": 6, "lights": true }
  { "op": "gatehouse", "x": 0, "y": 0, "z": 0, "w": 15, "h": 13, "d": 9, "gateW": 5, "gateH": 5, "wall": "BasaltHex", "trim": "AetherStone", "roof": "ObsidianBrick", "facing": "south"|"north"|"east"|"west", "portcullis": true }
  { "op": "cathedral_hall", "x": 0, "y": 0, "z": 0, "w": 33, "h": 20, "d": 45, "wall": "GildedMarble", "trim": "CarvedRunestone", "pillar": "GildedPillar", "floor": "MosaicFloor", "carpet": "RoyalCrimsonCarpet", "roof": "ObsidianGildedBrick", "glass": "StainedGlass", "archDoors": ["s"], "facing": "south"|"north"|"east"|"west", "throneDais": true, "bossId": "aether_archon" }
  { "op": "fortress_keep", "x": 0, "y": 0, "z": 0, "w": 29, "h": 26, "d": 29, "wall": "GildedMarble", "trim": "CarvedRunestone", "roof": "ObsidianGildedBrick", "library": true }
  { "op": "grand_staircase", "x1": 0, "y1": 0, "z1": 14, "x2": 0, "y2": 6, "z2": 2, "width": 7, "block": "GildedMarble", "carpet": "RoyalCrimsonCarpet", "pillar": "GildedPillar" }
  { "op": "courtyard_fountain", "x": 0, "y": 0, "z": 0, "radius": 7, "floor": "MosaicFloor", "trim": "GildedMarble" }
- Primitives:
  { "op": "box", "x1": -4, "y1": 1, "z1": -4, "x2": 4, "y2": 5, "z2": 4, "block": "$wall", "floor": "$floor", "roof": "$roof", "corner": "$trim", "hollow": true }
  { "op": "cylinder", "x": 0, "y": 0, "z": 0, "radius": 5, "height": 6, "block": "$wall", "hollow": true }
  { "op": "dome"|"sphere", "x": 0, "y": 10, "z": 0, "radius": 6, "block": "Glass", "hollow": true }
  { "op": "pyramid"|"cone", "x": 0, "y": 0, "z": 0, "radius": 6, "height": 8, "block": "Sandstone" }
- Nature & Storytelling:
  { "op": "tree", "x": 8, "y": 1, "z": 8, "species": "oak"|"cherry"|"spruce"|"birch"|"amber"|"shroom"|"bamboo"|"aether"|"palm", "lanterns": true }
  { "op": "grove", "x": 0, "y": 1, "z": 0, "radius": 18, "count": 8, "species": "cherry", "lanterns": true }
  { "op": "scatter", "x": 0, "y": 1, "z": 0, "radius": 14, "count": 24, "block": "WildFlower", "crop": false }
  { "op": "rail_line", "points": [[-16,1,12],[16,1,12]], "base": "Cobblestone" }
  { "op": "chest", "x": 2, "y": 1, "z": 2, "loot": [["StarCoin", 12], ["Diamond", 4], ["Lantern", 4]] }
  { "op": "sign", "x": 0, "y": 1, "z": 10, "lines": ["Welcome", "Line 2", "", ""] }
  { "op": "waypoint", "x": 0, "y": 2, "z": 0, "name": "Landmark", "color": "#86fae8" }
- Transforms (nestable up to depth 4):
  { "op": "mirror", "axis": "x"|"z"|"xz", "cx": 0, "cz": 0, "ops": [...] }
  { "op": "repeat", "count": 4, "dx": 0, "dy": 0, "dz": 6, "ops": [...] }
  { "op": "radial", "count": 4, "cx": 0, "cz": 0, "ops": [...] }

OPTIONAL TOP-LEVEL DUNGEON FIELDS:
- "spawn": { "x": 0, "y": 70, "z": 40, "yaw": 0, "pitch": -0.05 } (absolute world coords; MUST be > 22 blocks from every boss_altar so bosses do not auto-awaken on spawn!)
- "starterKit": [["DiamondSword", 1], ["VitalityElixir", 4], ["GoldenBread", 12]] (up to 36 inventory slots)
- "starterArmor": { "head": "DiamondHelm", "chest": "DiamondChest", "legs": "DiamondGreaves", "feet": "DiamondBoots", "acc1": "StarlightLantern", "acc2": "AquaTalisman" }
- "worldDifficulty": "peaceful"|"normal"|"hardcore"

CRAFT RULES:
1. Build a cohesive 3-4 block palette in "palette" (primary wall, darker trim, bright accent/glow, ground).
2. Always grade or build terrain FIRST (island/flatten/moat/hill), then major centerpiece, then wings/houses/bridges/paths, then trees/flowers/lanterns/chests/signs/waypoints.
3. Layer vertical depth (foundation plinth, overhanging eaves, arched bridges, varied heights).
4. Include warm lighting (Lantern/Torch/GlowCrystal/SeaLanternBlock), at least 1 Chest with loot, 1 Sign, and 1 Waypoint.
5. Never place blocks below y=1 or above y=126 in pyroclasm (use relative y >= 0 for origin>=48).
6. Boss altars auto-awaken when a player steps within 22 blocks; keep explicit "spawn" strictly > 22 blocks away.
${refineBlock}
USER REQUEST (target dim="${dim}"):
${prompt || 'Build a breathtaking floating cherry blossom sky sanctuary with a central pagoda, arched bridges, gardens, and warm lanterns.'}`;
}
