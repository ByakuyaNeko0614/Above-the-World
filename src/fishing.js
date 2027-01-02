// 互動釣魚迷你遊戲與深海生態圖鑑純邏輯系統（支援四大維度、生態域、晝夜、溫泉、熔岩垂釣與 3D 浮標幾何；不碰 DOM）。
import { B } from './constants.js';
import { itemOf } from './items.js';
import { ENCHANTMENTS } from './enchanting.js';
import { biomeAt } from './worldgen.js';

function rollBookEnchants(rng = Math.random) {
  const keys = Object.keys(ENCHANTMENTS);
  if (keys.length === 0) return undefined;
  const pick = ENCHANTMENTS[keys[Math.floor(rng() * keys.length) % keys.length]];
  const lvl = 1 + Math.floor(rng() * pick.maxLevel);
  return { [pick.id]: lvl };
}

export const FISH_RARITIES = Object.freeze({
  common:   Object.freeze({ id: 'common',   name: '常見', enName: 'Common',   color: '#9ec4d8', xp: 6 }),
  uncommon: Object.freeze({ id: 'uncommon', name: '珍稀', enName: 'Uncommon', color: '#6ee2a8', xp: 12 }),
  rare:     Object.freeze({ id: 'rare',     name: '稀有', enName: 'Rare',     color: '#6bb8ff', xp: 24 }),
  mythic:   Object.freeze({ id: 'mythic',   name: '神話', enName: 'Mythic',   color: '#d48cff', xp: 48 }),
});

export const FISH_SPECIES = Object.freeze([
  Object.freeze({
    id: 'river_carp', itemId: 1014, name: '溪流青鯉', enName: 'Stream Carp',
    rarity: 'common', dims: ['overworld'], biomes: ['plains', 'forest', 'birch_forest', 'savanna', 'mountain'],
    timeOfDay: 'any', fluid: 'water', minCm: 22, maxCm: 64, speed: 0.24, erratic: 0.35, weight: 34,
    habitat: '主世界溪流與平原湖泊', enHabitat: 'Overworld rivers & lowland lakes',
  }),
  Object.freeze({
    id: 'shore_perch', itemId: 1014, name: '海灣銀鱸', enName: 'Shoreline Perch',
    rarity: 'common', dims: ['overworld'], biomes: ['beach', 'ocean', 'basalt_prism_coast'],
    timeOfDay: 'any', fluid: 'water', minCm: 18, maxCm: 52, speed: 0.28, erratic: 0.40, weight: 30,
    habitat: '主世界海岸與淺海灣', enHabitat: 'Overworld beaches & shallow bays',
  }),
  Object.freeze({
    id: 'blossom_koi', itemId: 1147, name: '櫻華錦鯉', enName: 'Blossom Koi',
    rarity: 'uncommon', dims: ['overworld'], biomes: ['cherry_grove', 'birch_forest'],
    timeOfDay: 'day', fluid: 'water', minCm: 26, maxCm: 72, speed: 0.34, erratic: 0.45, weight: 22,
    habitat: '櫻花林溪畔（白天）', enHabitat: 'Cherry Grove streams (Day)',
  }),
  Object.freeze({
    id: 'mire_loach', itemId: 1148, name: '翠澤泥鰍', enName: 'Mire Loach',
    rarity: 'common', dims: ['overworld'], biomes: ['swamp', 'jungle', 'amber_canopy', 'crimson_bamboo'],
    timeOfDay: 'any', fluid: 'water', minCm: 16, maxCm: 48, speed: 0.31, erratic: 0.50, weight: 24,
    habitat: '沼澤、叢林與緋竹林水域', enHabitat: 'Swamp, Jungle & Crimson Bamboo waters',
  }),
  Object.freeze({
    id: 'frost_sturgeon', itemId: 1149, name: '極地冰鱘', enName: 'Frost Sturgeon',
    rarity: 'uncommon', dims: ['overworld'], biomes: ['taiga', 'wind_spires', 'mountain'],
    timeOfDay: 'any', fluid: 'water', minCm: 48, maxCm: 145, speed: 0.38, erratic: 0.46, weight: 18,
    habitat: '針葉雪原與高山冷水湖', enHabitat: 'Taiga & alpine cold waters',
  }),
  Object.freeze({
    id: 'reef_seahorse', itemId: 1150, name: '珊瑚海馬', enName: 'Reef Seahorse',
    rarity: 'uncommon', dims: ['overworld'], biomes: ['ocean', 'beach', 'sunken_ruins'],
    timeOfDay: 'day', fluid: 'water', minCm: 10, maxCm: 28, speed: 0.33, erratic: 0.52, weight: 18,
    habitat: '海洋珊瑚淺灘與沉城（白天）', enHabitat: 'Ocean reefs & sunken shallows (Day)',
  }),
  Object.freeze({
    id: 'glass_sand_ray', itemId: 1151, name: '沙影玻璃鰩', enName: 'Glass Sand Ray',
    rarity: 'uncommon', dims: ['overworld'], biomes: ['desert', 'badlands', 'glass_salt_flats'],
    timeOfDay: 'any', fluid: 'water', minCm: 35, maxCm: 92, speed: 0.36, erratic: 0.48, weight: 20,
    habitat: '沙漠、惡地與結晶鹽沼綠洲', enHabitat: 'Desert, Badlands & Salt Flat oasis pools',
  }),
  Object.freeze({
    id: 'spring_goldfish', itemId: 1152, name: '溫泉琉璃金魚', enName: 'Spring Goldfish',
    rarity: 'rare', dims: ['overworld'], biomes: ['*'],
    timeOfDay: 'any', fluid: 'hot_spring', minCm: 14, maxCm: 36, speed: 0.42, erratic: 0.55, weight: 22,
    habitat: '地熱溫泉池專屬', enHabitat: 'Exclusive to Geothermal Hot Springs',
  }),
  Object.freeze({
    id: 'abyss_angler', itemId: 1153, name: '深海燈籠魚', enName: 'Abyss Angler',
    rarity: 'rare', dims: ['overworld'], biomes: ['deep_ocean', 'sunken_ruins'],
    timeOfDay: 'any', fluid: 'water', minCm: 42, maxCm: 118, speed: 0.48, erratic: 0.58, weight: 14,
    habitat: '深海溝與沉沒星城遺跡', enHabitat: 'Deep Ocean & Sunken Ruins',
  }),
  Object.freeze({
    id: 'moon_jellyfish', itemId: 1154, name: '月光水母', enName: 'Moon Jellyfish',
    rarity: 'rare', dims: ['overworld'], biomes: ['ocean', 'deep_ocean', 'beach', 'luminescent_mycelia'],
    timeOfDay: 'night', fluid: 'water', minCm: 20, maxCm: 58, speed: 0.40, erratic: 0.62, weight: 16,
    habitat: '海岸、深海與螢光菌林（夜晚）', enHabitat: 'Ocean, Deep Ocean & Mycelia (Night)',
  }),
  Object.freeze({
    id: 'star_nautilus', itemId: 1155, name: '星紋鸚鵡螺', enName: 'Star Nautilus',
    rarity: 'rare', dims: ['overworld'], biomes: ['deep_ocean', 'sunken_ruins', 'ocean'],
    timeOfDay: 'any', fluid: 'water', minCm: 24, maxCm: 62, speed: 0.44, erratic: 0.52, weight: 13,
    habitat: '深海與沉沒星城遺址', enHabitat: 'Deep Ocean & Sunken Ruins',
  }),
  Object.freeze({
    id: 'abyssal_oarfish', itemId: 1156, name: '深淵皇帶魚', enName: 'Abyssal Oarfish',
    rarity: 'mythic', dims: ['overworld'], biomes: ['deep_ocean', 'sunken_ruins'],
    timeOfDay: 'any', fluid: 'water', minCm: 210, maxCm: 480, speed: 0.62, erratic: 0.72, weight: 6,
    habitat: '極深海域罕見神話魚種', enHabitat: 'Rare mythic catch in Deep Ocean',
  }),
  Object.freeze({
    id: 'aether_sky_ray', itemId: 1157, name: '雲穹天鰩', enName: 'Aether Sky Ray',
    rarity: 'rare', dims: ['aetheris'], biomes: ['*'],
    timeOfDay: 'any', fluid: 'water', minCm: 60, maxCm: 165, speed: 0.48, erratic: 0.58, weight: 22,
    habitat: '雲穹浮界 Aetheris 高空水池', enHabitat: 'Aetheris floating-island pools',
  }),
  Object.freeze({
    id: 'halo_angelfish', itemId: 1158, name: '光環神仙魚', enName: 'Halo Angelfish',
    rarity: 'mythic', dims: ['aetheris'], biomes: ['*'],
    timeOfDay: 'any', fluid: 'water', minCm: 22, maxCm: 56, speed: 0.56, erratic: 0.68, weight: 9,
    habitat: '雲穹浮界 Aetheris 聖光水域', enHabitat: 'Aetheris sunlit waters (Mythic)',
  }),
  Object.freeze({
    id: 'magma_coelacanth', itemId: 1159, name: '熔岩腔棘魚', enName: 'Magma Coelacanth',
    rarity: 'mythic', dims: ['pyroclasm'], biomes: ['*'],
    timeOfDay: 'any', fluid: 'lava', minCm: 88, maxCm: 215, speed: 0.64, erratic: 0.74, weight: 18,
    habitat: '熾核地淵熔岩池（需星輝釣竿）', enHabitat: 'Pyroclasm magma pools (Starlight Rod)',
  }),
  Object.freeze({
    id: 'astral_koi', itemId: 1160, name: '星淵琉璃錦鯉', enName: 'Astral Koi',
    rarity: 'mythic', dims: ['astral_rift'], biomes: ['*'],
    timeOfDay: 'any', fluid: 'water', minCm: 40, maxCm: 112, speed: 0.60, erratic: 0.70, weight: 16,
    habitat: '星淵裂境 Astral Rift 星海', enHabitat: 'Astral Rift starlight pools (Mythic)',
  }),
]);

export const SUNKEN_TREASURES = Object.freeze([
  Object.freeze({ itemId: 1161, qty: [1, 2], weight: 28, name: '深海明珠',     enName: 'Sunken Pearl' }),
  Object.freeze({ itemId: 1162, qty: [1, 1], weight: 24, name: '沉沒古雙耳瓶', enName: 'Ancient Amphora' }),
  Object.freeze({ itemId: 1112, qty: [2, 5], weight: 22, name: '星晶幣',       enName: 'Star Coin' }),
  Object.freeze({ itemId: 1006, qty: [2, 4], weight: 16, name: '共鳴晶粉',     enName: 'Crystal Shard' }),
  Object.freeze({ itemId: 1163, qty: [1, 1], weight: 10, name: '海神冠飾碎片', enName: 'Sunken Crown Shard' }),
  Object.freeze({ itemId: 1005, qty: [1, 1], weight: 6,  name: '星淵鑽石',     enName: 'Horizon Diamond' }),
  Object.freeze({ itemId: 1139, qty: [1, 1], weight: 4,  name: '附魔星典',     enName: 'Enchanted Tome' }),
]);

export function fishById(id) {
  return FISH_SPECIES.find(f => f.id === id) || null;
}

export function openSunkenAmphora(rng = Math.random) {
  const rewards = [];
  const r = rng();
  if (r < 0.30) {
    rewards.push({ id: 1112, qty: 3 + Math.floor(rng() * 5) });
    rewards.push({ id: 1006, qty: 2 + Math.floor(rng() * 3) });
  } else if (r < 0.56) {
    rewards.push({ id: 1161, qty: 1 + Math.floor(rng() * 2) });
    rewards.push({ id: 1004, qty: 1 + Math.floor(rng() * 2) });
  } else if (r < 0.76) {
    rewards.push({ id: 1163, qty: 1 });
    rewards.push({ id: 1112, qty: 2 + Math.floor(rng() * 3) });
  } else if (r < 0.90) {
    rewards.push({ id: 1005, qty: 1 });
    rewards.push({ id: 1013, qty: 2 });
  } else {
    rewards.push({ id: 1114, qty: 2 });
    rewards.push({ id: 1139, qty: 1, enchants: rollBookEnchants(rng) });
  }
  return rewards;
}

export function pickFishForContext({ dimId = 'overworld', biome = 'plains', fluid = 'water', isNight = false, usedBait = false, rareBonus = 0, rng = Math.random } = {}) {
  const pool = FISH_SPECIES.filter((f) => {
    if (!f.dims.includes(dimId)) return false;
    if (f.fluid !== fluid) return false;
    if (!f.biomes.includes('*') && !f.biomes.includes(biome)) return false;
    if (f.timeOfDay === 'day' && isNight) return false;
    if (f.timeOfDay === 'night' && !isNight) return false;
    return true;
  });
  if (pool.length === 0) return null;
  const candidates = pool;
  const luckMult = 1 + rareBonus + (usedBait ? 0.55 : 0);
  const weights = candidates.map((f) => {
    if (f.rarity === 'mythic') return f.weight * luckMult * 1.15;
    if (f.rarity === 'rare') return f.weight * luckMult;
    if (f.rarity === 'uncommon') return f.weight * (1 + (luckMult - 1) * 0.45);
    return f.weight;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let pick = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function rollSunkenTreasure(rng = Math.random) {
  const total = SUNKEN_TREASURES.reduce((a, t) => a + t.weight, 0);
  let pick = rng() * total;
  let chosen = SUNKEN_TREASURES[0];
  for (const t of SUNKEN_TREASURES) {
    pick -= t.weight;
    if (pick <= 0) { chosen = t; break; }
  }
  const qty = chosen.qty[0] + Math.floor(rng() * (chosen.qty[1] - chosen.qty[0] + 1));
  const out = { itemId: chosen.itemId, qty, name: chosen.name, enName: chosen.enName };
  if (chosen.itemId === 1139) out.enchants = rollBookEnchants(rng);
  return out;
}

function classifyFluidBlock(b) {
  if (b === B.Water) return 'water';
  if (b === B.HotSpring) return 'hot_spring';
  if (b === B.Lava) return 'lava';
  return null;
}

function pushBox(pos, col, cx, cy, cz, hx, hy, hz, r, g, b) {
  const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  const faces = [
    [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1], 0.90],
    [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0], 0.78],
    [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0], 1.00],
    [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1], 0.60],
    [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1], 0.94],
    [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0], 0.82],
  ];
  for (const [p0, p1, p2, p3, sh] of faces) {
    pos.push(p0[0],p0[1],p0[2], p1[0],p1[1],p1[2], p2[0],p2[1],p2[2], p0[0],p0[1],p0[2], p2[0],p2[1],p2[2], p3[0],p3[1],p3[2]);
    for (let i = 0; i < 6; i++) col.push(r * sh, g * sh, b * sh);
  }
}

export class FishingSystem {
  state = 'idle'; // 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling'
  bobber = null;  // { x, y, z, vx, vy, vz }
  fluid = 'water';
  usedBait = false;
  dimId = 'overworld';
  waitTimer = 0;
  biteTimer = 0;
  reeling = null; // { species, progress, barPos, barSize, barVel, fishPos, fishTarget, fishTimer, treasureBonus, treasurePos, treasureGot, time }
  lastCatchBanner = null;
  bannerTimer = 0;

  reset() {
    this.state = 'idle';
    this.bobber = null;
    this.reeling = null;
    this.waitTimer = 0;
    this.biteTimer = 0;
  }

  cast(origin, dir, world, rodItem, { dimId = 'overworld', usedBait = false, rng = Math.random } = {}) {
    if (!origin || !dir) return { ok: false, reason: 'invalid' };
    if (this.state !== 'idle') return { ok: false, reason: 'busy' };
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const dx = dir[0] / len, dy = dir[1] / len, dz = dir[2] / len;
    const speed = 11.5;
    this.bobber = {
      x: origin[0] + dx * 0.8,
      y: origin[1] + dy * 0.4,
      z: origin[2] + dz * 0.8,
      vx: dx * speed,
      vy: Math.max(2.6, dy * speed + 3.2),
      vz: dz * speed,
    };
    this.dimId = dimId;
    this.usedBait = Boolean(usedBait);
    this.fluid = 'water';
    this.state = 'casting';
    this.waitTimer = 0;
    this.biteTimer = 0;
    this.reeling = null;
    return { ok: true, rodLavaProof: Boolean(rodItem?.lavaProof), seedWait: rng() };
  }

  onReelTap(ctx = {}) {
    const rng = ctx.rng || Math.random;
    if (this.state === 'waiting' || this.state === 'casting') {
      this.reset();
      return { type: 'retract' };
    }
    if (this.state === 'bite') {
      this._beginReeling(ctx, rng);
      if (!this.reeling) return { type: 'escape', species: null };
      return { type: 'hook', species: this.reeling?.species || null };
    }
    return { type: 'none' };
  }

  _beginReeling({ daylight = 0.8, biome = 'plains', seed = 0, rodItem = null } = {}, rng = Math.random) {
    const resolvedBiome = biome || (this.bobber ? biomeAt(Math.floor(this.bobber.x), Math.floor(this.bobber.z), seed) : 'plains');
    const isNight = daylight < 0.35;
    const rareBonus = Number(rodItem?.rareBonus) || 0;
    const species = pickFishForContext({
      dimId: this.dimId,
      biome: resolvedBiome,
      fluid: this.fluid,
      isNight,
      usedBait: this.usedBait,
      rareBonus,
      rng,
    });
    if (!species) {
      this.reset();
      return;
    }
    const power = Number(rodItem?.rodPower) || 1;
    const barSize = Math.min(0.42, 0.24 + (power - 1) * 0.08 + (this.usedBait ? 0.04 : 0));
    const treasureChance = 0.18 + (this.usedBait ? 0.16 : 0) + rareBonus * 0.5;
    const hasTreasure = rng() < treasureChance;
    this.reeling = {
      species,
      progress: 0.26,
      barPos: 0.35,
      barSize,
      barVel: 0,
      fishPos: 0.48,
      fishTarget: 0.30 + rng() * 0.50,
      fishTimer: 0.6 + rng() * 0.7,
      hasTreasure,
      treasurePos: 0.22 + rng() * 0.58,
      treasureProg: 0,
      treasureGot: false,
      time: 0,
      graceTimer: 0,
    };
    this.state = 'reeling';
  }

  startDemo(origin, speciesId = 'abyss_angler') {
    const species = fishById(speciesId) || FISH_SPECIES[0];
    this.bobber = { x: origin[0], y: origin[1], z: origin[2] - 4, vx: 0, vy: 0, vz: 0 };
    this.fluid = species.fluid || 'water';
    this.state = 'reeling';
    this.reeling = {
      species,
      progress: 0.52,
      barPos: 0.38,
      barSize: 0.28,
      barVel: 0,
      fishPos: 0.50,
      fishTarget: 0.62,
      fishTimer: 0.9,
      hasTreasure: true,
      treasurePos: 0.72,
      treasureProg: 0.42,
      treasureGot: false,
      time: 0,
      graceTimer: 0,
    };
    return this.getHudState();
  }

  step(dt, opts = {}) {
    const safeDt = Math.min(0.1, Math.max(0, dt || 0));
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - safeDt);
      if (this.bannerTimer <= 0) this.lastCatchBanner = null;
    }
    if (this.state === 'idle') return null;
    const rng = opts.rng || Math.random;
    const world = opts.world;
    const rodItem = opts.rodItem || itemOf(1144);
    const dimId = opts.dimId || this.dimId;

    if (this.state === 'casting' && this.bobber) {
      const b = this.bobber;
      b.vy -= 18.0 * safeDt;
      b.x += b.vx * safeDt;
      b.y += b.vy * safeDt;
      b.z += b.vz * safeDt;
      const dist = opts.playerPos ? Math.hypot(b.x - opts.playerPos[0], b.z - opts.playerPos[2]) : 0;
      if (dist > 28 || b.y < 0) {
        this.reset();
        return { type: 'retract', reason: 'miss' };
      }
      if (world && typeof world.get === 'function') {
        const blk = world.get(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z));
        const fluid = classifyFluidBlock(blk);
        if (fluid) {
          if (fluid === 'lava' && !rodItem?.lavaProof) {
            this.reset();
            return { type: 'escape', reason: 'lava_burn' };
          }
          b.y = Math.floor(b.y) + 0.92;
          b.vx = b.vy = b.vz = 0;
          this.fluid = fluid;
          this.dimId = dimId;
          this.state = 'waiting';
          const baseMin = this.usedBait ? 1.8 : 3.2;
          const baseSpan = this.usedBait ? 2.4 : 4.2;
          this.waitTimer = baseMin + rng() * baseSpan;
          return { type: 'splash', fluid };
        }
        if (blk && blk !== B.Air) {
          this.reset();
          return { type: 'retract', reason: 'land' };
        }
      }
      return null;
    }

    if (this.state === 'waiting') {
      if (opts.playerPos && this.bobber) {
        const dist = Math.hypot(this.bobber.x - opts.playerPos[0], this.bobber.z - opts.playerPos[2]);
        if (dist > 24) {
          this.reset();
          return { type: 'retract', reason: 'far' };
        }
      }
      const rainBoost = opts.rain ? 1.3 : 1.0;
      this.waitTimer -= safeDt * rainBoost;
      if (this.waitTimer <= 0) {
        this.state = 'bite';
        this.biteTimer = 2.6;
        return { type: 'bite' };
      }
      return null;
    }

    if (this.state === 'bite') {
      this.biteTimer -= safeDt;
      if (this.biteTimer <= 0) {
        this.reset();
        return { type: 'escape', reason: 'timeout' };
      }
      return null;
    }

    if (this.state === 'reeling' && this.reeling) {
      const r = this.reeling;
      r.time += safeDt;
      const sp = r.species;
      // 玩家按住滑鼠左/右鍵或 Space 抬升綠色控制條
      const accel = opts.holdingReel ? 2.15 : -1.85;
      r.barVel = Math.max(-1.25, Math.min(1.25, r.barVel + accel * safeDt));
      r.barPos += r.barVel * safeDt;
      if (r.barPos < 0) { r.barPos = 0; r.barVel = Math.max(0, -r.barVel * 0.25); }
      const maxBar = 1 - r.barSize;
      if (r.barPos > maxBar) { r.barPos = maxBar; r.barVel = Math.min(0, -r.barVel * 0.25); }

      // 目標魚隻遊動 AI
      r.fishTimer -= safeDt;
      if (r.fishTimer <= 0) {
        const jump = (rng() * 2 - 1) * (0.28 + sp.erratic * 0.42);
        r.fishTarget = Math.max(0.06, Math.min(0.94, r.fishPos + jump));
        r.fishTimer = Math.max(0.32, (1.15 - sp.erratic * 0.65) * (0.65 + rng() * 0.7));
      }
      const diff = r.fishTarget - r.fishPos;
      const stepSpd = sp.speed * (0.65 + Math.abs(diff) * 1.45);
      r.fishPos += Math.sign(diff) * Math.min(Math.abs(diff), stepSpd * safeDt);
      r.fishPos = Math.max(0.04, Math.min(0.96, r.fishPos));

      const barTop = r.barPos + r.barSize;
      const inBar = r.fishPos >= r.barPos - 0.025 && r.fishPos <= barTop + 0.025;
      if (inBar) {
        r.progress = Math.min(1, r.progress + 0.30 * safeDt);
        r.graceTimer = 0.08;
      } else {
        const drain = r.graceTimer > 0 ? 0.04 : 0.17;
        r.graceTimer = Math.max(0, r.graceTimer - safeDt);
        r.progress = Math.max(0, r.progress - drain * safeDt);
      }

      if (r.hasTreasure && !r.treasureGot) {
        const onChest = r.treasurePos >= r.barPos - 0.02 && r.treasurePos <= barTop + 0.02;
        if (onChest) r.treasureProg = Math.min(1, r.treasureProg + 0.48 * safeDt);
        if (r.treasureProg >= 1) r.treasureGot = true;
      }

      if (r.progress >= 1) {
        const sizeCm = Math.round((sp.minCm + (sp.maxCm - sp.minCm) * Math.pow(rng(), 0.78)) * 10) / 10;
        const treasure = r.treasureGot ? rollSunkenTreasure(rng) : null;
        this.lastCatchBanner = {
          speciesId: sp.id,
          itemId: sp.itemId,
          name: sp.name,
          enName: sp.enName,
          rarity: sp.rarity,
          sizeCm,
          treasure,
        };
        this.bannerTimer = 4.2;
        const result = { type: 'catch', species: sp, sizeCm, treasure };
        this.reset();
        return result;
      }
      if (r.progress <= 0) {
        const spLost = r.species;
        this.reset();
        return { type: 'escape', reason: 'snapped', species: spLost };
      }
    }
    return null;
  }

  getHudState() {
    if (this.state === 'idle' && !this.lastCatchBanner) return null;
    return {
      state: this.state,
      fluid: this.fluid,
      usedBait: this.usedBait,
      biteLeft: this.biteTimer,
      banner: this.lastCatchBanner,
      reeling: this.reeling ? {
        speciesId: this.reeling.species.id,
        itemId: this.reeling.species.itemId,
        name: this.reeling.species.name,
        enName: this.reeling.species.enName,
        rarity: this.reeling.species.rarity,
        rarityColor: FISH_RARITIES[this.reeling.species.rarity]?.color || '#9ec4d8',
        progress: this.reeling.progress,
        barPos: this.reeling.barPos,
        barSize: this.reeling.barSize,
        fishPos: this.reeling.fishPos,
        hasTreasure: this.reeling.hasTreasure,
        treasurePos: this.reeling.treasurePos,
        treasureProg: this.reeling.treasureProg,
        treasureGot: this.reeling.treasureGot,
      } : null,
    };
  }

  buildGeometry(handPos, time = 0) {
    const pos = [], col = [];
    if (this.state === 'idle' || !this.bobber) return { positions: new Float32Array(0), colors: new Float32Array(0) };
    const b = this.bobber;
    const dip = this.state === 'bite' ? Math.sin(time * 28) * 0.14 - 0.10
      : this.state === 'waiting' ? Math.sin(time * 3.1) * 0.045
        : this.state === 'reeling' ? Math.sin(time * 18) * 0.07 : 0;
    const by = b.y + dip;
    // 浮標主體（白底紅頂）
    pushBox(pos, col, b.x, by - 0.06, b.z, 0.08, 0.07, 0.08, 0.96, 0.96, 0.98);
    pushBox(pos, col, b.x, by + 0.06, b.z, 0.09, 0.07, 0.09, 0.98, 0.28, 0.24);
    pushBox(pos, col, b.x, by + 0.16, b.z, 0.025, 0.07, 0.025, 1.0, 0.90, 0.35);

    // 水面漣漪環
    if (this.state === 'waiting' || this.state === 'bite' || this.state === 'reeling') {
      const ripple = 0.22 + ((time * (this.state === 'bite' ? 1.8 : 0.65)) % 1.0) * 0.55;
      const rc = this.fluid === 'lava' ? [1.0, 0.55, 0.18] : this.state === 'bite' ? [1.0, 0.92, 0.48] : [0.76, 0.96, 1.0];
      pushBox(pos, col, b.x + ripple, b.y + 0.02, b.z, 0.05, 0.015, ripple * 0.6, rc[0], rc[1], rc[2]);
      pushBox(pos, col, b.x - ripple, b.y + 0.02, b.z, 0.05, 0.015, ripple * 0.6, rc[0], rc[1], rc[2]);
      pushBox(pos, col, b.x, b.y + 0.02, b.z + ripple, ripple * 0.6, 0.015, 0.05, rc[0], rc[1], rc[2]);
      pushBox(pos, col, b.x, b.y + 0.02, b.z - ripple, ripple * 0.6, 0.015, 0.05, rc[0], rc[1], rc[2]);
    }
    // 咬鉤感嘆號方塊提示
    if (this.state === 'bite') {
      pushBox(pos, col, b.x, by + 0.62, b.z, 0.06, 0.18, 0.06, 1.0, 0.90, 0.22);
      pushBox(pos, col, b.x, by + 0.34, b.z, 0.06, 0.06, 0.06, 1.0, 0.90, 0.22);
    }
    // 釣線節點（從手部垂弧至浮標）
    if (handPos) {
      const segs = 10;
      const slack = this.state === 'reeling' ? 0.08 : 0.48;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const lx = handPos[0] + (b.x - handPos[0]) * t;
        const ly = handPos[1] + (by + 0.12 - handPos[1]) * t - Math.sin(t * Math.PI) * slack;
        const lz = handPos[2] + (b.z - handPos[2]) * t;
        pushBox(pos, col, lx, ly, lz, 0.016, 0.016, 0.016, 0.92, 0.97, 1.0);
      }
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
