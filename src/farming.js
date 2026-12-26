// 農耕畜牧系統：開墾耕地、灌溉濕潤度、四季作物生長、收穫時運與馴服動物採集（純邏輯，不碰 DOM）。
import { B, SIZE, HEIGHT, chunkCoord, key, index } from './constants.js';

export const CROP_DEFS = Object.freeze({
  [B.CropWheat]:     Object.freeze({ blockId: B.CropWheat,     seedId: 1120, yieldId: 1124, season: 'autumn', baseGrowthSec: 22 }),
  [B.CropStarfruit]: Object.freeze({ blockId: B.CropStarfruit, seedId: 1121, yieldId: 1125, season: 'summer', baseGrowthSec: 28 }),
  [B.CropGlowTea]:   Object.freeze({ blockId: B.CropGlowTea,   seedId: 1122, yieldId: 1126, season: 'spring', baseGrowthSec: 24 }),
  [B.CropSnowLotus]: Object.freeze({ blockId: B.CropSnowLotus, seedId: 1123, yieldId: 1127, season: 'winter', baseGrowthSec: 30 }),
});

export const SEED_TO_CROP = Object.freeze({
  1120: B.CropWheat,
  1121: B.CropStarfruit,
  1122: B.CropGlowTea,
  1123: B.CropSnowLotus,
});

export const isFarmCrop = (blockId) => CROP_DEFS[blockId] !== undefined;

export function tillGround(world, x, y, z) {
  if (!world || typeof world.get !== 'function') return false;
  const b = world.get(x, y, z);
  if (b !== B.Grass && b !== B.Dirt && b !== B.SavannaGrass && b !== B.AetherGrass) return false;
  if (world.get(x, y + 1, z) !== B.Air) return false;
  if (!world.set(x, y, z, B.Farmland)) return false;
  const wet = hasNearbyWater(world, x, y, z, 4) ? 1 : 0;
  world.setMeta(x, y, z, wet);
  return true;
}

export function hasNearbyWater(world, x, y, z, r = 4) {
  if (!world || typeof world.get !== 'function') return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const b = world.get(x + dx, y + dy, z + dz);
        if (b === B.Water || b === B.HotSpring) return true;
      }
    }
  }
  return false;
}

export function waterFarmlandArea(world, x, y, z, radius = 1) {
  if (!world || typeof world.get !== 'function') return [];
  const changed = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const fx = x + dx, fz = z + dz;
      for (const fy of [y, y - 1]) {
        if (world.get(fx, fy, fz) === B.Farmland) {
          if ((world.getMeta(fx, fy, fz) & 1) === 0) {
            world.setMeta(fx, fy, fz, 1);
            changed.push({ x: fx, y: fy, z: fz, block: B.Farmland, meta: 1 });
          }
          const above = world.get(fx, fy + 1, fz);
          if (isFarmCrop(above)) {
            const st = world.getMeta(fx, fy + 1, fz) & 3;
            if (st < 3 && Math.random() < 0.35) {
              world.setMeta(fx, fy + 1, fz, st + 1);
              changed.push({ x: fx, y: fy + 1, z: fz, block: above, meta: st + 1 });
            }
          }
        }
      }
    }
  }
  return changed;
}

export function plantCrop(world, x, y, z, seedItemId) {
  const cropId = SEED_TO_CROP[seedItemId];
  if (!cropId || !world || typeof world.get !== 'function') return false;
  if (world.get(x, y, z) !== B.Air) return false;
  if (world.get(x, y - 1, z) !== B.Farmland) return false;
  if (!world.set(x, y, z, cropId)) return false;
  world.setMeta(x, y, z, 0);
  return true;
}

let farmTickAcc = 0;

function getChunkFarmCells(c) {
  const rev = c.changeRev ?? 0;
  if (c._farmCells && c._farmRev === rev) return c._farmCells;
  const cells = [];
  const blocks = c.blocks;
  if (blocks) {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b === B.Farmland || CROP_DEFS[b] !== undefined) {
        const lx = i & (SIZE - 1);
        const lz = (i >> 4) & (SIZE - 1);
        const y = i >> 8;
        cells.push({ lx, y, lz, b });
      }
    }
  }
  c._farmCells = cells;
  c._farmRev = rev;
  return cells;
}

function processFarmCell(world, x, y, z, b, isRaining, seasonId, stepSec, festMult, rng, updates) {
  if (b === B.Farmland) {
    const curWet = world.getMeta(x, y, z) & 1;
    const shouldWet = isRaining || hasNearbyWater(world, x, y, z, 4);
    if (shouldWet && curWet === 0) {
      world.setMeta(x, y, z, 1);
      updates.push({ x, y, z, block: b, meta: 1 });
    }
    return;
  }
  const def = CROP_DEFS[b];
  if (!def) return;
  const stage = world.getMeta(x, y, z) & 3;
  if (stage >= 3) return;
  const wet = world.get(x, y - 1, z) === B.Farmland && (world.getMeta(x, y - 1, z) & 1) === 1;
  let rate = wet ? 1.0 : 0.35;
  if (def.season === seasonId) rate *= 1.65;
  rate *= festMult;
  const chance = Math.min(0.95, (stepSec / (def.baseGrowthSec / 3)) * rate);
  if (rng() < chance) {
    const nextStage = stage + 1;
    world.setMeta(x, y, z, nextStage);
    updates.push({ x, y, z, block: b, meta: nextStage });
  }
}

export function stepFarming(world, dt, playerPos, seasonId = 'spring', weatherType = 'clear', opts = null) {
  if (!world || !playerPos || dt <= 0) return [];
  const stepSec = Number.isFinite(opts?.interval) ? opts.interval : 2.0;
  farmTickAcc += Math.min(0.25, dt);
  if (!opts?.force && farmTickAcc < stepSec) return [];
  if (!opts?.force) farmTickAcc -= stepSec;

  const r = Math.min(28, Number(opts?.radius) || 20);
  const px = Math.floor(playerPos.x);
  const py = Math.floor(playerPos.y);
  const pz = Math.floor(playerPos.z);
  const y0 = Math.max(1, py - 8);
  const y1 = Math.min(HEIGHT - 2, py + 8);
  const isRaining = weatherType === 'rain' || weatherType === 'storm';
  const festMult = Number(opts?.cropMult) || 1.0;
  const rng = opts?.rng || Math.random;
  const updates = [];

  if (world.chunks && typeof world.chunks.get === 'function') {
    const cx0 = chunkCoord(px - r), cx1 = chunkCoord(px + r);
    const cz0 = chunkCoord(pz - r), cz1 = chunkCoord(pz + r);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = world.chunks.get(key(cx, cz));
        if (!c || !c.blocks) continue;
        const cells = getChunkFarmCells(c);
        if (cells.length === 0) continue;
        const ox = cx * SIZE, oz = cz * SIZE;
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i];
          if (cell.y < y0 || cell.y > y1) continue;
          const x = ox + cell.lx, z = oz + cell.lz;
          if (Math.abs(x - px) > r || Math.abs(z - pz) > r) continue;
          processFarmCell(world, x, cell.y, z, cell.b, isRaining, seasonId, stepSec, festMult, rng, updates);
        }
      }
    }
    return updates;
  }

  for (let y = y0; y <= y1; y++) {
    for (let z = pz - r; z <= pz + r; z++) {
      for (let x = px - r; x <= px + r; x++) {
        const b = world.get(x, y, z);
        if (b === B.Farmland || CROP_DEFS[b] !== undefined) {
          processFarmCell(world, x, y, z, b, isRaining, seasonId, stepSec, festMult, rng, updates);
        }
      }
    }
  }
  return updates;
}

export function harvestCrop(world, x, y, z, fortuneLevel = 0, festivalDouble = false, rng = Math.random) {
  const b = world?.get?.(x, y, z);
  const def = CROP_DEFS[b];
  if (!def) return null;
  const stage = world.getMeta(x, y, z) & 3;
  if (stage < 3) {
    return { mature: false, cropId: b, drops: [[def.seedId, 1]], xp: 0 };
  }
  let yieldQty = 1 + (fortuneLevel > 0 ? Math.floor(rng() * (fortuneLevel + 1)) : 0);
  if (festivalDouble) yieldQty *= 2;
  const seedQty = 1 + (rng() < 0.65 + fortuneLevel * 0.12 ? 1 : 0);
  return {
    mature: true,
    cropId: b,
    drops: [[def.yieldId, yieldQty], [def.seedId, seedQty]],
    xp: 2,
  };
}

export function ranchInteract(mob, heldItemId, nowSec = 0) {
  if (!mob || mob.dead || mob.hostile || !mob.tamed) return { ok: false, reason: 'not_tamed' };
  const last = Number(mob._ranchCooldownUntil) || 0;
  if (nowSec < last) return { ok: false, reason: 'cooldown', waitSec: Math.ceil(last - nowSec) };

  if (heldItemId === 1009) {
    mob._ranchCooldownUntil = nowSec + 45;
    return { ok: true, consume: false, drops: [[1128, 1]], xp: 2 };
  }
  if (heldItemId === 1140) {
    mob._ranchCooldownUntil = nowSec + 45;
    let drops;
    if (mob.type === 'crystal_fox') drops = [[1006, 2], [1013, 1]];
    else if (mob.type === 'skywing') drops = [[1010, 3], [1013, 1]];
    else drops = [[1128, 1], [1011, 1]];
    return { ok: true, consume: true, drops, xp: 3 };
  }
  return { ok: false, reason: 'wrong_item' };
}
