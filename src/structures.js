// 跨區塊程序化遺跡、地下試煉地城與 Phase 20 五大文化聚落生成器（Region Grid＋邊界裁剪無縫拼接；純邏輯，不碰 DOM，絕不 import worldgen.js）。
import { SIZE, HEIGHT, SEA, B, key, chunkCoord, index } from './constants.js';
import { hash } from './noise.js';
import { generateChestLoot } from './loot.js';

export const REGION_CHUNKS = 12;
export const DIM_REGION_CHUNKS = 14;
export const SETTLEMENT_REGION_CHUNKS = 18;

export const SETTLEMENT_CULTURES = Object.freeze({
  coastal_port: Object.freeze({
    id: 'coastal_port',
    name: '海岸木屋漁港',
    enName: 'Coastal Timber Port',
    dim: 'overworld',
    floorBlock: B.Planks,
    wallBlock: B.Planks,
    pillarBlock: B.Log,
    roofBlock: B.WoodSlab,
    stairBlock: B.WoodStairs,
    roadBlock: B.Planks,
    stationBlocks: Object.freeze([B.ArtisanBench, B.Kiln]),
  }),
  cherry_shrine: Object.freeze({
    id: 'cherry_shrine',
    name: '櫻花木構山社',
    enName: 'Cherry-Wood Shrine',
    dim: 'overworld',
    floorBlock: B.Cobblestone,
    wallBlock: B.Planks,
    pillarBlock: B.CherryLog,
    roofBlock: B.CherryLeaves,
    stairBlock: B.WoodStairs,
    roadBlock: B.Cobblestone,
    stationBlocks: Object.freeze([B.ArtisanBench, B.Kiln]),
  }),
  desert_oasis: Object.freeze({
    id: 'desert_oasis',
    name: '沙漠商隊綠洲帳篷',
    enName: 'Desert Caravan Oasis',
    dim: 'overworld',
    floorBlock: B.Sandstone,
    wallBlock: B.Terracotta,
    pillarBlock: B.Log,
    roofBlock: B.Terracotta,
    stairBlock: B.StoneStairs,
    roadBlock: B.Sandstone,
    stationBlocks: Object.freeze([B.ArtisanBench, B.Kiln]),
  }),
  aether_observatory: Object.freeze({
    id: 'aether_observatory',
    name: '浮界白色觀星塔',
    enName: 'Aetheris Observatory',
    dim: 'aetheris',
    floorBlock: B.AetherStone,
    wallBlock: B.AetherStone,
    pillarBlock: B.BasaltPillar,
    roofBlock: B.FloatStone,
    stairBlock: B.StoneStairs,
    roadBlock: B.AetherStone,
    stationBlocks: Object.freeze([B.AstrolabeTable, B.ArtisanBench]),
  }),
  crystal_camp: Object.freeze({
    id: 'crystal_camp',
    name: '地底晶匠避風營地',
    enName: 'Underground Crystal Camp',
    dim: 'overworld',
    floorBlock: B.DeepSlate,
    wallBlock: B.Cobblestone,
    pillarBlock: B.BasaltPillar,
    roofBlock: B.DeepSlate,
    stairBlock: B.StoneStairs,
    roadBlock: B.Cobblestone,
    stationBlocks: Object.freeze([B.ArtisanBench, B.Kiln]),
  }),
  pyro_foundry: Object.freeze({
    id: 'pyro_foundry',
    name: '熾核鍛匠據點',
    enName: 'Pyroclasm Obsidian Foundry',
    dim: 'pyroclasm',
    floorBlock: B.ObsidianBrick,
    wallBlock: B.BasaltHex,
    pillarBlock: B.Obsidian,
    roofBlock: B.ObsidianBrick,
    stairBlock: B.StoneStairs,
    roadBlock: B.ObsidianBrick,
    stationBlocks: Object.freeze([B.Kiln, B.ResonanceAltar]),
  }),
  astral_enclave: Object.freeze({
    id: 'astral_enclave',
    name: '星淵觀星隱修院',
    enName: 'Astral Starlight Enclave',
    dim: 'astral_rift',
    floorBlock: B.AstralStone,
    wallBlock: B.ObsidianBrick,
    pillarBlock: B.AstralCrystalBlock,
    roofBlock: B.FloatStone,
    stairBlock: B.StoneStairs,
    roadBlock: B.AstralStone,
    stationBlocks: Object.freeze([B.EnchantTable, B.AstrolabeTable]),
  }),
});

const OVERWORLD_CULTURE_ORDER = Object.freeze([
  'coastal_port',
  'cherry_shrine',
  'desert_oasis',
  'aether_observatory',
  'crystal_camp',
]);

function pickSettlementCulture(rx, rz, s, dimId, col) {
  if (dimId === 'aetheris') {
    return { culture: 'aether_observatory', ay: 94 };
  }
  if (dimId === 'pyroclasm') {
    return { culture: 'pyro_foundry', ay: 50 };
  }
  if (dimId === 'astral_rift') {
    return { culture: 'astral_enclave', ay: 90 };
  }
  if (dimId !== 'overworld') return null;

  if (!col) {
    const idx = Math.floor(hash(rx, rz, s ^ 0x517d) * OVERWORLD_CULTURE_ORDER.length) % OVERWORLD_CULTURE_ORDER.length;
    const culture = OVERWORLD_CULTURE_ORDER[idx];
    const ay = culture === 'crystal_camp' ? 30 : culture === 'aether_observatory' ? 98 : SEA + 4;
    return { culture, ay };
  }

  const { h, biome } = col;
  if (biome === 'beach' || biome === 'basalt_prism_coast' || biome === 'ocean' || biome === 'swamp') {
    if (h >= SEA - 6 && h <= SEA + 6) return { culture: 'coastal_port', ay: Math.max(SEA + 1, h) };
    return { culture: 'crystal_camp', ay: 30 };
  }
  if (biome === 'cherry_grove' || biome === 'birch_forest' || biome === 'forest' || biome === 'amber_canopy' || biome === 'crimson_bamboo' || biome === 'taiga') {
    if (h >= SEA + 3 && h < HEIGHT - 28) return { culture: 'cherry_shrine', ay: h };
    return { culture: 'crystal_camp', ay: 30 };
  }
  if (biome === 'desert' || biome === 'badlands' || biome === 'savanna' || biome === 'glass_salt_flats') {
    if (h >= SEA + 2 && h < HEIGHT - 24) return { culture: 'desert_oasis', ay: h };
    return { culture: 'crystal_camp', ay: 30 };
  }
  if (biome === 'wind_spires' || biome === 'mountain') {
    if (h >= 94 && h < HEIGHT - 28) return { culture: 'aether_observatory', ay: h };
    if (h >= SEA + 3 && h < HEIGHT - 26) return { culture: 'cherry_shrine', ay: h };
    return { culture: 'crystal_camp', ay: 30 };
  }
  if (biome === 'luminescent_mycelia' || biome === 'deep_ocean' || biome === 'sunken_ruins') {
    return { culture: 'crystal_camp', ay: 30 };
  }
  // plains / jungle fallback
  const r = hash(rx, rz, s ^ 0x9933);
  if (h <= SEA + 6 && h >= SEA - 6) return { culture: 'coastal_port', ay: Math.max(SEA + 1, h) };
  if (h >= SEA + 3 && h < HEIGHT - 26) {
    if (r < 0.36) return { culture: 'cherry_shrine', ay: h };
    if (r < 0.68) return { culture: 'desert_oasis', ay: h };
  }
  return { culture: 'crystal_camp', ay: 30 };
}

function isSettlementDim(dimId) {
  return dimId === 'overworld' || dimId === 'aetheris' || dimId === 'pyroclasm' || dimId === 'astral_rift';
}

function dimSettlementSalt(dimId) {
  if (dimId === 'aetheris') return 0x2f1a7b3d;
  if (dimId === 'pyroclasm') return 0x6b41c895;
  if (dimId === 'astral_rift') return 0x9e74b521;
  return 0x54a9e31f;
}

export function settlementForRegion(rx, rz, seed = 0, sampleColFn = null, dimId = 'overworld') {
  if (!isSettlementDim(dimId)) return null;
  const s = ((seed >>> 0) ^ dimSettlementSalt(dimId)) >>> 0;

  let offX = 3 + Math.floor(hash(rx, rz, s ^ 0x71a3) * 12);
  let offZ = 3 + Math.floor(hash(rx, rz, s ^ 0x82b4) * 12);
  if (dimId === 'overworld') {
    // 確保第一環正側邊界區域 (1,0) / (0,1) 能穩定落於距原點 400..460 格左右（同時維持 >= 384 安全距離）
    if (rx === 1 && rz === 0) {
      offX = 6 + Math.floor(hash(rx, rz, s ^ 0x71a3) * 6);
      offZ = 3 + Math.floor(hash(rx, rz, s ^ 0x82b4) * 7);
    } else if (rx === 0 && rz === 1) {
      offX = 3 + Math.floor(hash(rx, rz, s ^ 0x71a3) * 7);
      offZ = 6 + Math.floor(hash(rx, rz, s ^ 0x82b4) * 6);
    }
  } else if (rx === 0 && rz === 0) {
    // 異界於 (0,0) 區域保證在抵達星門約 140..240 格處有一座特色據點
    offX = 7 + Math.floor(hash(rx, rz, s ^ 0x71a3) * 5);
    offZ = 7 + Math.floor(hash(rx, rz, s ^ 0x82b4) * 5);
  }

  const acx = rx * SETTLEMENT_REGION_CHUNKS + offX;
  const acz = rz * SETTLEMENT_REGION_CHUNKS + offZ;
  const ax = acx * SIZE + 8;
  const az = acz * SIZE + 8;

  // 主世界嚴格排除出生點搜尋範圍 (r <= 320 + 48m buffer)；異界僅避開抵達星門近圈 (r < 96)
  const minDist = dimId === 'overworld' ? 384 : 96;
  if (Math.hypot(ax, az) < minDist) return null;

  const col = typeof sampleColFn === 'function' && dimId === 'overworld'
    ? sampleColFn(ax, az, seed)
    : null;
  const picked = pickSettlementCulture(rx, rz, s, dimId, col);
  if (!picked) return null;

  const { culture, ay } = picked;
  const meta = SETTLEMENT_CULTURES[culture];

  const houses = [
    { x0: ax + 4, x1: ax + 8, z0: az - 2, z1: az + 2, doorX: ax + 6, doorY: ay + 1, doorZ: az + 2, dir: 2, inside: { x: ax + 6, y: ay + 1, z: az } },
    { x0: ax - 8, x1: ax - 4, z0: az + 3, z1: az + 7, doorX: ax - 6, doorY: ay + 1, doorZ: az + 7, dir: 2, inside: { x: ax - 6, y: ay + 1, z: az + 5 } },
  ];
  const homeDoors = houses.map(h => ({ x: h.doorX, y: h.doorY, z: h.doorZ, dir: h.dir, inside: h.inside }));
  const well = { x: ax - 5, y: ay, z: az - 4 };
  const noticeBoard = { x: ax + 2, y: ay + 1, z: az - 3 };
  const stations = [
    { block: meta.stationBlocks[0], x: ax - 1, y: ay + 1, z: az - 3 },
    { block: meta.stationBlocks[1], x: ax, y: ay + 1, z: az - 3 },
  ];
  const lanterns = [
    { x: ax + 3, y: ay + 3, z: az + 3 },
    { x: ax - 3, y: ay + 3, z: az - 3 },
    { x: ax + 6, y: ay + 3, z: az + 4 },
    { x: ax - 6, y: ay + 3, z: az + 9 },
  ];

  return {
    id: `${dimId}:${rx},${rz}:${culture}`,
    dim: dimId,
    rx,
    rz,
    culture,
    name: meta.name,
    enName: meta.enName,
    ax,
    ay,
    az,
    radius: 11,
    plaza: { x: ax, y: ay, z: az },
    well,
    noticeBoard,
    stations,
    houses,
    homeDoors,
    lanterns,
  };
}

export function getSettlementsInRange(px, pz, range = 512, dimId = 'overworld', seed = 0, sampleColFn = null) {
  if (!isSettlementDim(dimId)) return [];
  const regionW = SIZE * SETTLEMENT_REGION_CHUNKS;
  const rx0 = Math.floor(px / regionW);
  const rz0 = Math.floor(pz / regionW);
  const maxRing = Math.max(1, Math.min(6, Math.ceil((range + regionW) / regionW)));
  const out = [];
  for (let drz = -maxRing; drz <= maxRing; drz++) {
    for (let drx = -maxRing; drx <= maxRing; drx++) {
      const s = settlementForRegion(rx0 + drx, rz0 + drz, seed, sampleColFn, dimId);
      if (!s) continue;
      const dist = Math.hypot(s.ax - px, s.az - pz);
      if (dist <= range) out.push({ ...s, dist: Math.round(dist) });
    }
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

export function findNearestSettlement(px, pz, dimId = 'overworld', seed = 0, sampleColFn = null, cultureFilter = null) {
  if (!isSettlementDim(dimId)) return null;
  const regionW = SIZE * SETTLEMENT_REGION_CHUNKS;
  const rx0 = Math.floor(px / regionW);
  const rz0 = Math.floor(pz / regionW);
  const maxRing = cultureFilter ? 4 : 2;
  let best = null;
  for (let drz = -maxRing; drz <= maxRing; drz++) {
    for (let drx = -maxRing; drx <= maxRing; drx++) {
      const s = settlementForRegion(rx0 + drx, rz0 + drz, seed, sampleColFn, dimId);
      if (!s) continue;
      if (cultureFilter && s.culture !== cultureFilter) continue;
      const dist = Math.hypot(s.ax - px, s.az - pz);
      if (!best || dist < best.dist) best = { ...s, dist: Math.round(dist) };
    }
  }
  return best;
}

export function isProtectedSettlementBlock(x, y, z, dimId = 'overworld', seed = 0, sampleColFn = null) {
  if (!isSettlementDim(dimId)) return false;
  const rx = Math.floor(chunkCoord(x) / SETTLEMENT_REGION_CHUNKS);
  const rz = Math.floor(chunkCoord(z) / SETTLEMENT_REGION_CHUNKS);
  const s = settlementForRegion(rx, rz, seed, sampleColFn, dimId);
  if (!s) return false;
  if (Math.abs(x - s.ax) > 12 || Math.abs(z - s.az) > 12) return false;
  if (y < s.ay - 1 || y > s.ay + 12) return false;

  // 公告委託板與柱座
  const nb = s.noticeBoard;
  if (x === nb.x && z === nb.z && (y === nb.y || y === nb.y - 1)) return true;

  // 公共工藝台與其基座
  for (const st of s.stations) {
    if (x === st.x && z === st.z && (y === st.y || y === st.y - 1)) return true;
  }

  // 水井核心
  const wl = s.well;
  if (Math.abs(x - wl.x) <= 1 && Math.abs(z - wl.z) <= 1 && y >= wl.y && y <= wl.y + 3) return true;

  // 燈籠與燈柱
  for (const l of s.lanterns) {
    if (x === l.x && z === l.z && y >= s.ay && y <= l.y) return true;
  }

  // 房屋門扉與外牆屋頂框架
  for (const h of s.houses) {
    if (x === h.doorX && z === h.doorZ && y >= h.doorY && y <= h.doorY + 1) return true;
    if (x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1 && y >= s.ay && y <= s.ay + 4) {
      const onWall = x === h.x0 || x === h.x1 || z === h.z0 || z === h.z1;
      if (y === s.ay || y === s.ay + 4 || onWall) return true;
    }
  }

  // 觀星塔／熔爐煙囪／星淵紀念碑核心基座
  if ((s.culture === 'aether_observatory' || s.culture === 'pyro_foundry' || s.culture === 'astral_enclave')
    && Math.abs(x - s.ax) <= 2 && Math.abs(z - s.az + 6) <= 2 && y >= s.ay && y <= s.ay + 9) {
    return true;
  }

  return false;
}

export function updateSettlementLighting(world, worldTime, seed = null, sampleColFn = null) {
  if (!world || !world.chunks) return { changed: 0, isNight: false, coords: [] };
  const wt = Number.isFinite(worldTime) ? ((worldTime % 1) + 1) % 1 : 0.2;
  const isNight = wt >= 0.48 || wt <= 0.04;
  const targetBlk = isNight ? B.Lantern : B.Glass;
  const targetMeta = isNight ? 1 : 0;
  const dimId = world.activeDim || 'overworld';
  const worldSeed = seed !== null ? seed : (world.seed ?? 0);

  const visited = new Set();
  const coords = [];
  let changed = 0;
  for (const c of world.chunks.values()) {
    const rx = Math.floor(c.cx / SETTLEMENT_REGION_CHUNKS);
    const rz = Math.floor(c.cz / SETTLEMENT_REGION_CHUNKS);
    const rk = `${rx},${rz}`;
    if (visited.has(rk)) continue;
    visited.add(rk);

    const s = settlementForRegion(rx, rz, worldSeed, sampleColFn, dimId);
    if (!s) continue;
    for (const l of s.lanterns) {
      if (l.y < 1 || l.y >= HEIGHT) continue;
      const lck = key(chunkCoord(l.x), chunkCoord(l.z));
      const lc = world.chunks.get(lck);
      if (!lc) continue;
      const lx = l.x - lc.cx * SIZE;
      const lz = l.z - lc.cz * SIZE;
      const idx = index(lx, l.y, lz);
      const cur = lc.blocks[idx];
      if (cur !== B.Lantern && cur !== B.Glass) continue;
      const curMeta = lc.meta ? lc.meta[idx] : 0;
      let dirty = false;
      if (cur !== targetBlk) {
        lc.blocks[idx] = targetBlk;
        changed++;
        dirty = true;
      }
      if (curMeta !== targetMeta) {
        if (!lc.meta) lc.meta = new Uint8Array(SIZE * SIZE * HEIGHT);
        lc.meta[idx] = targetMeta;
        dirty = true;
      }
      if (dirty) {
        world.mark(lc.cx, lc.cz);
        coords.push({ x: l.x, y: l.y, z: l.z, block: targetBlk, meta: targetMeta });
      }
    }
  }
  return { changed, isNight, coords };
}

function getRegionAnchor(rx, rz, seed, sampleColFn) {
  const h = hash(rx, rz, seed ^ 0x4f1bbcdc);
  // 錨點限制在每塊 12×12 區域的內圈 [3..8]，絕不跨越區域邊界
  const acx = rx * REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, seed ^ 0x111) * 6);
  const acz = rz * REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, seed ^ 0x222) * 6);
  const ax = acx * SIZE + 4 + Math.floor(hash(rx, rz, seed ^ 0x333) * 8);
  const az = acz * SIZE + 4 + Math.floor(hash(rx, rz, seed ^ 0x444) * 8);
  const col = sampleColFn(ax, az, seed);

  let surfaceKind = 'star_observatory';
  if (col.biome === 'deep_ocean' || col.biome === 'ocean' || col.biome === 'sunken_ruins') {
    surfaceKind = 'sunken_astrolabe';
  } else if (col.biome === 'mountain' || col.biome === 'wind_spires' || col.biome === 'taiga') {
    surfaceKind = 'wind_watchtower';
  } else if (col.biome === 'forest' || col.biome === 'birch_forest' || col.biome === 'amber_canopy' || col.biome === 'cherry_grove') {
    surfaceKind = 'moss_workshop';
  }

  const bcx = rx * REGION_CHUNKS + 11;
  const bcz = rz * REGION_CHUNKS + 11;
  const bx = bcx * SIZE + 8;
  const bz = bcz * SIZE + 8;
  const bCol = sampleColFn(bx, bz, seed);

  return {
    ax,
    ay: col.h,
    az,
    biome: col.biome,
    surfaceKind,
    bx,
    by: bCol.h,
    bz,
    bossKind: bCol.h < SEA - 4 ? 'abyssal_leviathan' : 'sylvan_heartwarden',
    dungeonX: ax + (h > 0.5 ? 24 : -24),
    dungeonY: 16,
    dungeonZ: az + (h > 0.5 ? -24 : 24),
  };
}

function isSurfaceValid(anchor) {
  const { ay, surfaceKind } = anchor;
  if (surfaceKind === 'sunken_astrolabe') return ay < SEA - 5;
  if (surfaceKind === 'wind_watchtower') return ay >= SEA + 5 && ay < HEIGHT - 22;
  if (surfaceKind === 'moss_workshop') return ay >= SEA + 5 && ay < HEIGHT - 14;
  return ay >= SEA + 5 && ay < HEIGHT - 16;
}

export function findNearestStructure(px, pz, seed, sampleColFn, targetType = null) {
  const regionW = SIZE * REGION_CHUNKS;
  const rx0 = Math.floor(px / regionW);
  const rz0 = Math.floor(pz / regionW);
  const maxRing = targetType ? 4 : 1;
  let best = null;
  for (let drz = -maxRing; drz <= maxRing; drz++) {
    for (let drx = -maxRing; drx <= maxRing; drx++) {
      const a = getRegionAnchor(rx0 + drx, rz0 + drz, seed, sampleColFn);
      const candidates = [{ type: 'underground_dungeon', x: a.dungeonX, y: a.dungeonY + 1, z: a.dungeonZ }];
      if (isSurfaceValid(a)) {
        candidates.push({ type: a.surfaceKind, x: a.ax, y: a.ay + 1, z: a.az });
      }
      for (const c of candidates) {
        if (targetType && c.type !== targetType) continue;
        const dist = Math.hypot(c.x - px, c.z - pz);
        if (!best || dist < best.dist) {
          best = { ...c, dist: Math.round(dist) };
        }
      }
    }
  }
  return best;
}

export function findNearestBossAltar(px, pz, dimId, seed, sampleColFn, bossFilter = null) {
  if (dimId === 'overworld') {
    if (typeof sampleColFn !== 'function') return null;
    const regionW = SIZE * REGION_CHUNKS;
    const rx0 = Math.floor(px / regionW);
    const rz0 = Math.floor(pz / regionW);
    let best = null;
    for (let drz = -1; drz <= 1; drz++) {
      for (let drx = -1; drx <= 1; drx++) {
        const a = getRegionAnchor(rx0 + drx, rz0 + drz, seed, sampleColFn);
        const candidates = [{ bossId: 'crystal_monarch', x: a.bx, y: 19, z: a.bz }];
        if (a.by < SEA - 4 || (a.by >= SEA + 3 && a.by < HEIGHT - 20)) {
          candidates.push({ bossId: a.bossKind, x: a.bx, y: a.by + 1, z: a.bz });
        }
        for (const c of candidates) {
          if (bossFilter && c.bossId !== bossFilter) continue;
          const dist = Math.round(Math.hypot(c.x - px, c.z - pz));
          if (!best || dist < best.dist) best = { ...c, dist };
        }
      }
    }
    return best;
  }

  const regionW = SIZE * DIM_REGION_CHUNKS;
  const rx0 = Math.floor(px / regionW);
  const rz0 = Math.floor(pz / regionW);
  const dimSalt = dimId === 'aetheris' ? 0x2f1a7b3d : dimId === 'pyroclasm' ? 0x6b41c895 : 0x9e74b521;
  const s = (seed ^ dimSalt) >>> 0;
  let best = null;
  for (let drz = -1; drz <= 1; drz++) {
    for (let drx = -1; drx <= 1; drx++) {
      const rx = rx0 + drx, rz = rz0 + drz;
      const acx = rx * DIM_REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, s ^ 0x1234) * 8);
      const acz = rz * DIM_REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, s ^ 0x2345) * 8);
      const bcx = rx * DIM_REGION_CHUNKS + 3 + ((acx - rx * DIM_REGION_CHUNKS + 4) % 8);
      const bcz = rz * DIM_REGION_CHUNKS + 3 + ((acz - rz * DIM_REGION_CHUNKS + 4) % 8);
      let cand;
      if (dimId === 'astral_rift') {
        cand = { bossId: 'astral_weaver', x: acx * SIZE + 8, y: 91, z: acz * SIZE + 8 };
      } else if (dimId === 'aetheris') {
        cand = { bossId: 'aether_archon', x: bcx * SIZE + 8, y: 103, z: bcz * SIZE + 8 };
      } else {
        cand = { bossId: (Math.abs(rx + rz) & 1) ? 'obsidian_colossus' : 'ignis_forge_lord', x: bcx * SIZE + 8, y: 53, z: bcz * SIZE + 8 };
      }
      const dist = Math.round(Math.hypot(cand.x - px, cand.z - pz));
      if (!best || dist < best.dist) best = { ...cand, dist };
    }
  }
  return best;
}

export function stampStructures(cx, cz, seed, blocks, sampleColFn) {
  const rx = Math.floor(cx / REGION_CHUNKS);
  const rz = Math.floor(cz / REGION_CHUNKS);
  const ox = cx * SIZE, oz = cz * SIZE;
  const chests = [];

  const put = (wx, wy, wz, b) => {
    if (wy <= 0 || wy >= HEIGHT - 1) return;
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    blocks[index(wx - ox, wy, wz - oz)] = b;
  };

  const fillFoundation = (wx, wy, wz, mat, maxDepth = 10) => {
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    const lx = wx - ox, lz = wz - oz;
    for (let d = 1; d <= maxDepth; d++) {
      const yy = wy - d;
      if (yy <= 1) break;
      const cur = blocks[index(lx, yy, lz)];
      if (cur !== B.Air && cur !== B.Water && cur !== B.HotSpring && cur !== B.Ice) break;
      blocks[index(lx, yy, lz)] = mat;
    }
  };

  const addChest = (wx, wy, wz, tier, biome) => {
    if (wy <= 0 || wy >= HEIGHT - 1) return;
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    put(wx, wy, wz, B.Chest);
    chests.push({ x: wx, y: wy, z: wz, slots: generateChestLoot(tier, biome, seed, wx, wy, wz) });
  };

  const anchor = getRegionAnchor(rx, rz, seed, sampleColFn);

  const putMeta = (wx, wy, wz, val) => {
    // 預留 meta hook（World.load 會依 edits/metaEdits 套用，聚落木門於動態作息切換）
    void wx; void wy; void wz; void val;
  };

  // 1. 地上／海底遺跡（含山坡柱基延伸填補，避免懸空）
  const dxA = Math.abs(ox + 8 - anchor.ax);
  const dzA = Math.abs(oz + 8 - anchor.az);
  if (dxA <= 20 && dzA <= 20) {
    const { ax, ay, az, biome, surfaceKind } = anchor;

    if (surfaceKind === 'star_observatory' && ay >= SEA + 5 && ay < HEIGHT - 16) {
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 26) continue;
          const floorMat = d2 < 6 ? B.DeepSlate : B.Cobblestone;
          put(ax + dx, ay, az + dz, floorMat);
          fillFoundation(ax + dx, ay, az + dz, B.Cobblestone, 9);
          for (let h = 1; h <= 5; h++) put(ax + dx, ay + h, az + dz, B.Air);
          if (d2 >= 18 && d2 <= 25 && (Math.abs(dx) === 4 || Math.abs(dz) === 4 || (Math.abs(dx) === 0 && Math.abs(dz) === 4) || (Math.abs(dz) === 0 && Math.abs(dx) === 4))) {
            for (let p = 1; p <= 4; p++) put(ax + dx, ay + p, az + dz, B.BasaltPillar);
            put(ax + dx, ay + 5, az + dz, B.Lantern);
          }
        }
      }
      put(ax, ay + 1, az, B.AstrolabeTable);
      addChest(ax + 2, ay + 1, az, 2, biome);
    } else if (surfaceKind === 'moss_workshop' && ay >= SEA + 5 && ay < HEIGHT - 14) {
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          put(ax + dx, ay, az + dz, B.Cobblestone);
          fillFoundation(ax + dx, ay, az + dz, B.Cobblestone, 8);
          const wall = Math.abs(dx) === 3 || Math.abs(dz) === 3;
          for (let h = 1; h <= 4; h++) {
            if (h === 4) put(ax + dx, ay + h, az + dz, B.Planks);
            else if (wall) {
              const isDoor = dx === 0 && dz === 3 && h <= 2;
              const isWin = !isDoor && h === 2 && (Math.abs(dx) === 1 || Math.abs(dz) === 1);
              put(ax + dx, ay + h, az + dz, isDoor ? (h === 1 ? B.WoodDoor : B.Air) : isWin ? B.Glass : B.Planks);
            } else {
              put(ax + dx, ay + h, az + dz, B.Air);
            }
          }
        }
      }
      put(ax - 2, ay + 1, az - 2, B.ArtisanBench);
      put(ax - 1, ay + 1, az - 2, B.Kiln);
      put(ax + 2, ay + 1, az - 2, B.Torch);
      addChest(ax + 2, ay + 1, az + 1, 2, biome);
    } else if (surfaceKind === 'wind_watchtower' && ay >= SEA + 5 && ay < HEIGHT - 22) {
      const stairPath = [[-2, 1], [-2, 0], [-2, -2], [0, -2], [2, -2], [2, 0], [2, 2], [0, 2]];
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          put(ax + dx, ay, az + dz, B.DeepSlate);
          fillFoundation(ax + dx, ay, az + dz, B.DeepSlate, 10);
          const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3;
          for (let h = 1; h <= 12; h++) {
            if (h === 12) {
              const roofHole = dx === 2 && dz >= 0 && dz <= 1;
              put(ax + dx, ay + h, az + dz, roofHole ? B.Air : B.Cobblestone);
            } else if (edge) {
              const gap = (h === 1 || h === 2) && dx === 0 && dz === 3;
              const arrowSlit = (h === 5 || h === 9) && dx === 0;
              put(ax + dx, ay + h, az + dz, gap || arrowSlit ? B.Air : (Math.abs(dx) === 3 && Math.abs(dz) === 3 ? B.BasaltPillar : B.Cobblestone));
            } else {
              const midHole = dx === 2 && (dz === -1 || dz === 0);
              put(ax + dx, ay + h, az + dz, (h === 6 && !midHole) ? B.Planks : B.Air);
            }
          }
        }
      }
      // 塔內盤旋階梯直達二樓與屋頂風車平台
      for (let step = 0; step < 11; step++) {
        const [sx, sz] = stairPath[step % stairPath.length];
        put(ax + sx, ay + 1 + step, az + sz, B.WoodSlab);
        if (step > 0) put(ax + sx, ay + step, az + sz, B.Planks);
      }
      put(ax, ay + 13, az, B.Windmill);
      put(ax + 2, ay + 13, az + 2, B.Lantern);
      addChest(ax - 1, ay + 7, az - 1, 3, biome);
    } else if (surfaceKind === 'sunken_astrolabe' && ay < SEA - 5) {
      for (let dz = -4; dz <= 4; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 18) continue;
          put(ax + dx, ay, az + dz, B.DeepSlate);
          fillFoundation(ax + dx, ay, az + dz, B.DeepSlate, 6);
          if (d2 >= 12 && (Math.abs(dx) === 3 || Math.abs(dz) === 3)) {
            for (let p = 1; p <= 4; p++) put(ax + dx, ay + p, az + dz, B.BasaltPillar);
            put(ax + dx, ay + 5, az + dz, B.SeaLanternBlock);
          }
        }
      }
      put(ax, ay + 1, az, B.SeaLanternBlock);
      addChest(ax + 1, ay + 1, az, 3, biome);
    }
  }

  // 2. 地下多房試煉迷宮地城（y = 16，含中央主廳、東側寶庫、西側工坊與地表入口豎井）
  const dxD = Math.abs(ox + 8 - anchor.dungeonX);
  const dzD = Math.abs(oz + 8 - anchor.dungeonZ);
  if (dxD <= 22 && dzD <= 22) {
    const { dungeonX, dungeonY, dungeonZ, biome } = anchor;
    // 中央主廳 (-5..5 × -5..5)
    for (let dz = -5; dz <= 5; dz++) {
      for (let dx = -5; dx <= 5; dx++) {
        const wall = Math.abs(dx) === 5 || Math.abs(dz) === 5;
        for (let dy = 0; dy <= 5; dy++) {
          if (dy === 0 || dy === 5 || wall) {
            put(dungeonX + dx, dungeonY + dy, dungeonZ + dz, B.DeepSlate);
          } else {
            put(dungeonX + dx, dungeonY + dy, dungeonZ + dz, B.Air);
          }
        }
      }
    }
    // 東側寶庫 (-2..2 × 6..10) 與西側鍛造間 (-2..2 × -10..-6)
    for (const side of [-1, 1]) {
      const startX = side > 0 ? 6 : -10;
      const endX = side > 0 ? 10 : -6;
      const doorX = side > 0 ? 5 : -5;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = startX; dx <= endX; dx++) {
          const wall = dx === startX || dx === endX || Math.abs(dz) === 2;
          for (let dy = 0; dy <= 4; dy++) {
            put(dungeonX + dx, dungeonY + dy, dungeonZ + dz, (dy === 0 || dy === 4 || wall) ? B.DeepSlate : B.Air);
          }
        }
        if (Math.abs(dz) <= 1) {
          for (let dy = 1; dy <= 3; dy++) put(dungeonX + doorX, dungeonY + dy, dungeonZ + dz, B.Air);
        }
      }
    }
    // 中廳陳設＋雙房功能台與寶箱
    put(dungeonX - 4, dungeonY + 2, dungeonZ - 4, B.GlowCrystal);
    put(dungeonX + 4, dungeonY + 2, dungeonZ - 4, B.GlowCrystal);
    put(dungeonX, dungeonY + 1, dungeonZ, B.ResonanceAltar);
    addChest(dungeonX, dungeonY + 1, dungeonZ - 3, 4, biome);
    put(dungeonX + 8, dungeonY + 3, dungeonZ, B.SeaLanternBlock);
    addChest(dungeonX + 9, dungeonY + 1, dungeonZ, 3, biome);
    put(dungeonX - 8, dungeonY + 1, dungeonZ - 1, B.Kiln);
    put(dungeonX - 8, dungeonY + 1, dungeonZ + 1, B.ArtisanBench);
    put(dungeonX - 8, dungeonY + 2, dungeonZ, B.Torch);

    // 北側地表入口階梯豎井（連通地表與 y=16）
    const shaftZ = dungeonZ - 7;
    const shaftCol = sampleColFn(dungeonX, shaftZ, seed);
    if (shaftCol.h > SEA + 2 && shaftCol.h < HEIGHT - 8) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const isCore = dx === 0 && dz === 0;
          for (let y = dungeonY; y <= shaftCol.h; y++) {
            if (isCore || (dz === 1 && y <= dungeonY + 3)) {
              put(dungeonX + dx, y, shaftZ + dz, y === dungeonY ? B.DeepSlate : B.Air);
            } else {
              put(dungeonX + dx, y, shaftZ + dz, B.DeepSlate);
            }
          }
          // 豎井內旋梯台階
          if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1 && !(dx === 0 && dz === 0)) {
            for (let y = dungeonY + 1; y < shaftCol.h; y++) {
              const stepPhase = (y - dungeonY) & 3;
              const match = (stepPhase === 0 && dx === -1 && dz === 0)
                || (stepPhase === 1 && dx === 0 && dz === -1)
                || (stepPhase === 2 && dx === 1 && dz === 0)
                || (stepPhase === 3 && dx === 0 && dz === 1);
              if (match) put(dungeonX + dx, y, shaftZ + dz, B.Cobblestone);
            }
          }
        }
      }
      put(dungeonX, dungeonY + 1, shaftZ + 2, B.Air);
      put(dungeonX, dungeonY + 2, shaftZ + 2, B.Air);
      put(dungeonX, dungeonY + 3, shaftZ + 2, B.Air);
      // 地表入口標誌石柱與燈籠
      put(dungeonX - 2, shaftCol.h + 1, shaftZ - 1, B.BasaltPillar);
      put(dungeonX - 2, shaftCol.h + 2, shaftZ - 1, B.Lantern);
      put(dungeonX + 2, shaftCol.h + 1, shaftZ - 1, B.BasaltPillar);
      put(dungeonX + 2, shaftCol.h + 2, shaftZ - 1, B.Lantern);
    }
  }

  // 3. 主世界 Boss 副本建築群（v4.0.0 宏偉大教堂／亞特蘭提斯圓穹殿／地底水晶聖殿）
  for (let drz = -1; drz <= 1; drz++) {
    for (let drx = -1; drx <= 1; drx++) {
      const ba = (drx === 0 && drz === 0) ? anchor : getRegionAnchor(rx + drx, rz + drz, seed, sampleColFn);
      if (Math.abs(ox + 8 - ba.bx) > 42 || Math.abs(oz + 8 - ba.bz) > 42) continue;
      const { bx, by, bz, bossKind } = ba;

      if (bossKind === 'abyssal_leviathan' && by < SEA - 4) {
        // 深海星盤神殿：35×35 亞特蘭提斯巨型圓穹殿、8 根輝金掩體石柱、彩繪玻璃肋拱穹頂、南向凱旋閘門
        for (let dz = -17; dz <= 17; dz++) {
          for (let dx = -17; dx <= 17; dx++) {
            const d2 = dx * dx + dz * dz;
            if (d2 > 278) continue;
            const dist = Math.sqrt(d2);
            const wx = bx + dx, wz = bz + dz;
            const outer = dist >= 14.8;
            const isDoor = dz >= 12 && Math.abs(dx) <= 3;
            const isCarpet = dz >= 3 && dz <= 16 && Math.abs(dx) <= 1;
            const floorBlk = dist <= 4.2 ? B.MosaicFloor
              : (dist <= 9.2 && ((Math.abs(dx) + Math.abs(dz)) % 4 === 0) ? B.GildedMarble
                : (outer ? B.CarvedRunestone : B.MosaicFloor));
            put(wx, by, wz, floorBlk);
            fillFoundation(wx, by, wz, B.CarvedRunestone, 12);
            if (isCarpet) put(wx, by + 1, wz, B.RoyalCrimsonCarpet);
            const domeH = Math.max(8, Math.min(18, Math.round(18 - dist * 0.56)));
            const isRib = Math.abs(dx) <= 1 || Math.abs(dz) <= 1 || Math.abs(Math.abs(dx) - Math.abs(dz)) <= 1;
            for (let h = 1; h <= domeH; h++) {
              if (h === domeH) {
                if (dist <= 3.6) put(wx, by + h, wz, B.Glass);
                else if (isRib) put(wx, by + h, wz, B.GildedMarble);
                else put(wx, by + h, wz, ((dx + dz) & 1) === 0 ? B.StainedGlass : B.CarvedRunestone);
              } else if (outer && !(isDoor && h <= 7)) {
                const isWin = h >= 4 && h <= domeH - 3 && (((Math.abs(dx) + Math.abs(dz)) % 5) <= 1) && !(Math.abs(dx) <= 2 && dz < -12);
                put(wx, by + h, wz, isWin ? B.StainedGlass
                  : (h === 1 || h === 2 || h === domeH - 1 ? B.GildedMarble : B.CarvedRunestone));
              } else {
                if (!(isCarpet && h === 1)) put(wx, by + h, wz, B.Air);
              }
            }
          }
        }
        // 8 根八角形戰術掩體輝金石柱（擋水束）＋海晶燈＋高腳燭台
        for (const [px, pz] of [[-8, 0], [8, 0], [0, -8], [-6, -6], [6, -6], [-6, 6], [6, 6], [0, 8]]) {
          for (let p = 1; p <= 10; p++) put(bx + px, by + p, bz + pz, p === 5 ? B.SeaLanternBlock : (p === 10 ? B.RunicArchTrim : B.GildedPillar));
          const cxOff = px === 0 ? (pz < 0 ? -1 : 1) : (px < 0 ? 1 : -1);
          if (!(px === 0 && pz === 8)) put(bx + px + cxOff, by + 1, bz + pz, B.Candelabra);
        }
        // 懸吊宮廷吊燈與北端星儀祭壁掛毯
        for (const [lx, lz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
          put(bx + lx, by + 11, bz + lz, B.GrandChandelier);
          put(bx + lx, by + 12, bz + lz, B.GildedMarble);
        }
        put(bx, by + 1, bz - 13, B.AstralOrreryPedestal);
        put(bx - 2, by + 5, bz - 14, B.RoyalTapestry);
        put(bx + 2, by + 5, bz - 14, B.RoyalTapestry);
        put(bx, by + 5, bz - 14, B.RoyalTapestry);
        // 南向凱旋閘門長廊（dz = 15..22）
        for (let dz = 15; dz <= 22; dz++) {
          for (let dx = -5; dx <= 5; dx++) {
            const edge = Math.abs(dx) === 5;
            const pillar = edge && (dz === 15 || dz === 18 || dz === 22);
            put(bx + dx, by, bz + dz, Math.abs(dx) <= 1 ? B.MosaicFloor : B.CarvedRunestone);
            fillFoundation(bx + dx, by, bz + dz, B.DeepSlate, 12);
            if (Math.abs(dx) <= 1 && dz <= 21) put(bx + dx, by + 1, bz + dz, B.RoyalCrimsonCarpet);
            for (let h = 1; h <= 9; h++) {
              if (h === 9) put(bx + dx, by + h, bz + dz, edge ? B.GildedMarble : B.ObsidianGildedBrick);
              else if (h === 8 && edge) put(bx + dx, by + h, bz + dz, B.RunicArchTrim);
              else if (edge) put(bx + dx, by + h, bz + dz, pillar ? B.GildedPillar : (h >= 3 && h <= 6 ? B.StainedGlass : B.CarvedRunestone));
              else if (!(Math.abs(dx) <= 1 && dz <= 21 && h === 1)) put(bx + dx, by + h, bz + dz, B.Air);
            }
          }
        }
        for (let dx = -3; dx <= 3; dx++) {
          put(bx + dx, by + 6, bz + 21, B.IronPortcullis);
          put(bx + dx, by + 7, bz + 21, B.IronPortcullis);
        }
        put(bx - 4, by + 1, bz + 22, B.DragonBrazier);
        put(bx + 4, by + 1, bz + 22, B.DragonBrazier);
        put(bx - 5, by + 10, bz + 22, B.StoneGargoyle);
        put(bx + 5, by + 10, bz + 22, B.StoneGargoyle);
        put(bx, by + 1, bz, B.BossAltar);
        if (bx >= ox && bx < ox + SIZE && bz >= oz && bz < oz + SIZE) {
          chests.push({ x: bx, y: by + 1, z: bz, type: 'boss_altar', bossId: 'abyssal_leviathan' });
        }
      } else if (by >= SEA + 3 && by < HEIGHT - 20) {
        // 古林心殿遺址：33×33 苔紋要塞大教堂、四角 22 高鐘塔、飛扶壁火盆、彩繪高窗、南向甕城閘門
        const wallH = 11;
        const maxH = 16;
        for (let dz = -16; dz <= 16; dz++) {
          for (let dx = -16; dx <= 16; dx++) {
            const wx = bx + dx, wz = bz + dz;
            const onWall = Math.abs(dx) === 16 || Math.abs(dz) === 16;
            const isCorner = Math.abs(dx) >= 14 && Math.abs(dz) >= 14;
            const isDoor = dz === 16 && Math.abs(dx) <= 3;
            const isCarpet = dz >= 2 && dz <= 15 && Math.abs(dx) <= 2;
            const d2 = dx * dx + dz * dz;
            const roofY = Math.round(wallH + (1 - (dx * dx) / 256) * (maxH - wallH));
            put(wx, by, wz, d2 <= 25 ? B.MosaicFloor : (onWall ? B.CarvedRunestone : ((Math.abs(dx) + Math.abs(dz)) % 4 === 0 ? B.GildedMarble : B.MosaicFloor)));
            fillFoundation(wx, by, wz, B.CarvedRunestone, 14);
            if (isCarpet) put(wx, by + 1, wz, B.RoyalCrimsonCarpet);
            for (let h = 1; h <= roofY; h++) {
              if (h === roofY) {
                if (d2 <= 16) put(wx, by + h, wz, B.Glass);
                else if (Math.abs(dz) % 6 === 0) put(wx, by + h, wz, B.GildedMarble);
                else put(wx, by + h, wz, isCorner ? B.GildedMarble : B.ObsidianGildedBrick);
                if (h > wallH && Math.abs(dz) % 6 === 0 && !onWall) put(wx, by + h - 1, wz, B.RunicArchTrim);
              } else if (onWall && !(isDoor && h <= 7)) {
                const isWin = !isCorner && h >= 4 && h <= wallH - 2 && (((Math.abs(dx) === 16 ? Math.abs(dz) : Math.abs(dx)) % 6) >= 2 && ((Math.abs(dx) === 16 ? Math.abs(dz) : Math.abs(dx)) % 6) <= 4);
                const isRoseN = dz === -16 && Math.hypot(dx, h - 7) <= 3.5;
                put(wx, by + h, wz, (isWin || isRoseN) ? B.StainedGlass
                  : (h === 1 || h === wallH ? B.GildedMarble : (isCorner ? B.CarvedRunestone : B.MossyTempleBrick)));
              } else if (!(isCarpet && h === 1) && !(h === roofY - 1 && h > wallH && Math.abs(dz) % 6 === 0)) {
                put(wx, by + h, wz, B.Air);
              }
            }
          }
        }
        // 外部飛扶壁與龍紋熾火盆
        for (const off of [-10, -4, 4, 10]) {
          for (const side of [-1, 1]) {
            const bx1 = bx + side * 17;
            for (let h = 1; h <= 9; h++) put(bx1, by + h, bz + off, B.GildedMarble);
            fillFoundation(bx1, by, bz + off, B.CarvedRunestone, 12);
            put(bx1, by + 10, bz + off, B.DragonBrazier);
            const bz1 = bz + side * 17;
            for (let h = 1; h <= 9; h++) put(bx + off, by + h, bz1, B.GildedMarble);
            fillFoundation(bx + off, by, bz1, B.CarvedRunestone, 12);
            put(bx + off, by + 10, bz1, B.DragonBrazier);
          }
        }
        // 四角 22 高鐘塔＋石雕獅鷲與晶石燈火
        for (const [cxOff, czOff] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
          for (let h = 1; h <= 21; h++) {
            for (let tdz = -1; tdz <= 1; tdz++) {
              for (let tdx = -1; tdx <= 1; tdx++) {
                const isMid = tdx === 0 && tdz === 0;
                if (h <= 18) {
                  put(bx + cxOff + tdx, by + h, bz + czOff + tdz, isMid ? (h % 6 === 0 ? B.Lantern : B.Air) : (h === 18 || h === 12 ? B.GildedMarble : B.MossyTempleBrick));
                } else {
                  put(bx + cxOff + tdx, by + h, bz + czOff + tdz, h === 19 ? B.ObsidianGildedBrick : (isMid ? B.CarvedRunestone : B.Air));
                }
              }
            }
          }
          put(bx + cxOff, by + 22, bz + czOff, B.StoneGargoyle);
          put(bx + cxOff, by + 20, bz + czOff, B.GlowCrystal);
        }
        // 內殿 8 根輝金巨柱柱廊、燭台與 4 盞宮廷吊燈
        for (const [px, pz] of [[-8, -10], [8, -10], [-8, -3], [8, -3], [-8, 4], [8, 4], [-8, 10], [8, 10]]) {
          for (let p = 1; p <= 11; p++) put(bx + px, by + p, bz + pz, p === 11 ? B.RunicArchTrim : B.GildedPillar);
          put(bx + px + (px < 0 ? 1 : -1), by + 1, bz + pz, B.Candelabra);
        }
        for (const [lx, lz] of [[-4, -6], [4, -6], [-4, 6], [4, 6]]) {
          put(bx + lx, by + 12, bz + lz, B.GrandChandelier);
          put(bx + lx, by + 13, bz + lz, B.GildedMarble);
        }
        // 北牆織錦掛毯、西側御書閣壁龕、東側星儀祭壇
        for (const tx of [-9, -5, 5, 9]) put(bx + tx, by + 6, bz - 15, B.RoyalTapestry);
        for (let iz = -5; iz <= 5; iz += 2) {
          put(bx - 14, by + 1, bz + iz, B.OrnateBookshelf);
          put(bx - 14, by + 2, bz + iz, B.OrnateBookshelf);
        }
        put(bx - 12, by + 1, bz, B.Candelabra);
        put(bx + 13, by + 1, bz, B.AstralOrreryPedestal);
        put(bx + 13, by + 1, bz - 3, B.DragonBrazier);
        put(bx + 13, by + 1, bz + 3, B.DragonBrazier);
        // 南向甕城門樓（dz = 16..21, dx = -5..5）
        for (let dz = 16; dz <= 21; dz++) {
          for (let dx = -5; dx <= 5; dx++) {
            const side = Math.abs(dx) === 5;
            put(bx + dx, by, bz + dz, Math.abs(dx) <= 2 ? B.MosaicFloor : B.CarvedRunestone);
            fillFoundation(bx + dx, by, bz + dz, B.CarvedRunestone, 12);
            if (Math.abs(dx) <= 2 && dz <= 20) put(bx + dx, by + 1, bz + dz, B.RoyalCrimsonCarpet);
            for (let h = 1; h <= 10; h++) {
              if (h === 10 && dz <= 20) put(bx + dx, by + h, bz + dz, B.ObsidianGildedBrick);
              else if (h === 9 && dz <= 20) put(bx + dx, by + h, bz + dz, B.GildedMarble);
              else if (side && dz <= 20) put(bx + dx, by + h, bz + dz, (dz === 20 || dz === 16) ? B.GildedPillar : B.MossyTempleBrick);
              else if (!(Math.abs(dx) <= 2 && dz <= 20 && h === 1)) put(bx + dx, by + h, bz + dz, B.Air);
            }
          }
        }
        for (let dx = -3; dx <= 3; dx++) {
          put(bx + dx, by + 6, bz + 20, B.IronPortcullis);
          put(bx + dx, by + 7, bz + 20, B.IronPortcullis);
        }
        put(bx - 4, by + 1, bz + 21, B.DragonBrazier);
        put(bx + 4, by + 1, bz + 21, B.DragonBrazier);
        put(bx - 5, by + 11, bz + 20, B.StoneGargoyle);
        put(bx + 5, by + 11, bz + 20, B.StoneGargoyle);
        put(bx, by + 1, bz, B.BossAltar);
        if (bx >= ox && bx < ox + SIZE && bz >= oz && bz < oz + SIZE) {
          chests.push({ x: bx, y: by + 1, z: bz, type: 'boss_altar', bossId: 'sylvan_heartwarden' });
        }
      }

      // 地底多廳室副本：29×29 結晶地底聖殿大廳（晶王廳 y=18 + 東西宏偉翼廳 + 南向甕城豎井錯開地表建築）
      const cy = 18;
      for (let dz = -14; dz <= 14; dz++) {
        for (let dx = -14; dx <= 14; dx++) {
          const wall = Math.abs(dx) === 14 || Math.abs(dz) === 14;
          const isDoorS = dz === 14 && Math.abs(dx) <= 3;
          const isDoorEW = Math.abs(dx) === 14 && Math.abs(dz) <= 2;
          const isCarpet = dz >= 2 && dz <= 13 && Math.abs(dx) <= 2;
          const floorBlk = (Math.abs(dx) <= 4 && Math.abs(dz) <= 4) ? B.ObsidianGildedBrick : B.MosaicFloor;
          put(bx + dx, cy, bz + dz, wall ? B.CarvedRunestone : floorBlk);
          if (isCarpet) put(bx + dx, cy + 1, bz + dz, B.RoyalCrimsonCarpet);
          for (let dy = 1; dy <= 14; dy++) {
            if (dy === 14) {
              const isRib = Math.abs(dx) % 7 === 0 || Math.abs(dz) % 7 === 0;
              put(bx + dx, cy + dy, bz + dz, isRib ? B.GildedMarble : B.ObsidianGildedBrick);
            } else if (dy === 13 && (Math.abs(dx) % 7 === 0 || Math.abs(dz) % 7 === 0) && !wall) {
              put(bx + dx, cy + dy, bz + dz, B.RunicArchTrim);
            } else if (wall && !((isDoorS && dy <= 6) || (isDoorEW && dy <= 5))) {
              const isCorner = Math.abs(dx) === 14 && Math.abs(dz) === 14;
              put(bx + dx, cy + dy, bz + dz, isCorner ? B.GildedPillar : (dy === 1 || dy === 13 ? B.GildedMarble : B.CarvedRunestone));
            } else if (!(isCarpet && dy === 1) && !(dy === 13 && (Math.abs(dx) % 7 === 0 || Math.abs(dz) % 7 === 0))) {
              put(bx + dx, cy + dy, bz + dz, B.Air);
            }
          }
        }
      }
      // 8 根輝金巨柱柱廊、晶石、吊燈與王座高台
      for (const [px, pz] of [[-7, -7], [7, -7], [-7, 7], [7, 7], [-7, 0], [7, 0], [0, -7], [0, 7]]) {
        for (let dy = 1; dy <= 12; dy++) {
          put(bx + px, cy + dy, bz + pz, dy === 6 ? B.SeaLanternBlock : (dy === 12 ? B.RunicArchTrim : B.GildedPillar));
        }
      }
      for (const [lx, lz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
        put(bx + lx, cy + 11, bz + lz, B.GrandChandelier);
        put(bx + lx, cy + 12, bz + lz, B.GildedMarble);
      }
      for (const [gx, gz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) put(bx + gx, cy + 1, bz + gz, B.GlowCrystal);
      // 北端王座觀景台與織錦掛毯
      for (let dx = -3; dx <= 3; dx++) put(bx + dx, cy + 1, bz - 11, B.GildedMarble);
      put(bx, cy + 2, bz - 11, B.RoyalThrone);
      put(bx - 2, cy + 2, bz - 11, B.Candelabra);
      put(bx + 2, cy + 2, bz - 11, B.Candelabra);
      for (const tx of [-9, -4, 4, 9]) put(bx + tx, cy + 6, bz - 13, B.RoyalTapestry);
      put(bx, cy + 1, bz, B.BossAltar);
      if (bx >= ox && bx < ox + SIZE && bz >= oz && bz < oz + SIZE) {
        chests.push({ x: bx, y: cy + 1, z: bz, type: 'boss_altar', bossId: 'crystal_monarch' });
      }

      // 東西側宏偉翼廳（西：皇家附魔書庫 / 東：巨匠鍛造與王座休憩室）
      for (const side of [-1, 1]) {
        const minX = side < 0 ? -22 : 15;
        const maxX = side < 0 ? -15 : 22;
        const midX = side < 0 ? -18 : 18;
        for (let dz = -6; dz <= 6; dz++) {
          for (let dx = minX; dx <= maxX; dx++) {
            const wWall = dx === minX || dx === maxX || Math.abs(dz) === 6;
            const door = dx === (side < 0 ? -15 : 15) && Math.abs(dz) <= 2;
            put(bx + dx, cy, bz + dz, B.MosaicFloor);
            for (let dy = 1; dy <= 8; dy++) {
              if (dy === 8) put(bx + dx, cy + dy, bz + dz, B.ObsidianGildedBrick);
              else if (wWall && !(door && dy <= 5)) put(bx + dx, cy + dy, bz + dz, dy === 1 || dy === 7 ? B.GildedMarble : B.CarvedRunestone);
              else put(bx + dx, cy + dy, bz + dz, B.Air);
            }
          }
        }
        put(bx + midX, cy + 6, bz, B.GrandChandelier);
        put(bx + midX, cy + 7, bz, B.GildedMarble);
        put(bx + midX, cy + 4, bz - 5, B.RoyalTapestry);
        if (side === -1) {
          for (let dz = -4; dz <= 4; dz += 2) {
            put(bx - 21, cy + 1, bz + dz, B.OrnateBookshelf);
            put(bx - 21, cy + 2, bz + dz, B.OrnateBookshelf);
          }
          put(bx - 18, cy + 1, bz, B.EnchantTable);
          put(bx - 18, cy + 1, bz - 3, B.AstralOrreryPedestal);
          put(bx - 18, cy + 1, bz + 3, B.Candelabra);
        } else {
          put(bx + 21, cy + 1, bz - 3, B.Kiln);
          put(bx + 21, cy + 1, bz, B.ArtisanBench);
          put(bx + 21, cy + 1, bz + 3, B.RoyalThrone);
          put(bx + 19, cy + 1, bz - 2, B.DragonBrazier);
          put(bx + 19, cy + 1, bz + 2, B.DragonBrazier);
        }
      }

      // 南向前庭門廳（dz = 14..26）＋互動鐵柵門
      for (let dz = 14; dz <= 26; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const wWall = Math.abs(dx) === 4 || dz === 26;
          put(bx + dx, cy, bz + dz, Math.abs(dx) <= 1 ? B.MosaicFloor : B.CarvedRunestone);
          if (Math.abs(dx) <= 1 && dz <= 23) put(bx + dx, cy + 1, bz + dz, B.RoyalCrimsonCarpet);
          for (let dy = 1; dy <= 7; dy++) {
            if (dy === 7) put(bx + dx, cy + dy, bz + dz, B.ObsidianGildedBrick);
            else if (wWall && !(dz === 14 && Math.abs(dx) <= 3 && dy <= 6)) put(bx + dx, cy + dy, bz + dz, dy === 1 ? B.GildedMarble : B.CarvedRunestone);
            else if (!(Math.abs(dx) <= 1 && dz <= 23 && dy === 1)) put(bx + dx, cy + dy, bz + dz, B.Air);
          }
        }
      }
      for (let dx = -3; dx <= 3; dx++) {
        put(bx + dx, cy + 5, bz + 15, B.IronPortcullis);
        put(bx + dx, cy + 6, bz + 15, B.IronPortcullis);
      }
      put(bx - 3, cy + 1, bz + 17, B.DragonBrazier);
      put(bx + 3, cy + 1, bz + 17, B.DragonBrazier);
      put(bx - 3, cy + 1, bz + 22, B.Candelabra);
      put(bx + 3, cy + 1, bz + 22, B.Candelabra);

      // 螺旋階梯豎井錯開至 bz+26（完全避開地表古林／深海聖殿南門樓）並加築地表迎賓涼亭
      const shaftZ = bz + 26;
      const topY = Math.min(HEIGHT - 8, Math.max(cy + 10, sampleColFn(bx, shaftZ, seed).h));
      for (let sy = cy + 1; sy <= topY + 1; sy++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const onEdge = Math.abs(dx) === 1 || Math.abs(dz) === 1;
            const isArch = dz === -1 && dx === 0 && sy >= cy + 1 && sy <= cy + 4;
            if (isArch) put(bx + dx, sy, shaftZ + dz, B.Air);
            else if (onEdge && sy <= topY) put(bx + dx, sy, shaftZ + dz, (sy % 6 === 0 && dx === 0) ? B.SeaLanternBlock : B.CarvedRunestone);
            else if (!onEdge) put(bx + dx, sy, shaftZ + dz, B.Air);
          }
        }
        // Alternating step ledges inside shaft (north/west/east) keeping bottom doorway clear
        if (sy >= cy + 2 && sy <= topY) {
          const side = sy % 2 === 0 ? -1 : 1;
          put(bx + side, sy, shaftZ, B.GildedMarble);
        }
      }
      // Clear vestibule side just inside the archway
      for (let sy = cy + 1; sy <= cy + 4; sy++) put(bx, sy, bz + 25, B.Air);
      // 地表迎賓涼亭
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          const isCorner = Math.abs(dx) === 3 && Math.abs(dz) === 3;
          const isShaftHole = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
          if (!isShaftHole) {
            put(bx + dx, topY, shaftZ + dz, B.GildedMarble);
            fillFoundation(bx + dx, topY, shaftZ + dz, B.CarvedRunestone, 10);
          }
          for (let h = 1; h <= 5; h++) {
            if (h === 5) put(bx + dx, topY + h, shaftZ + dz, isCorner ? B.GildedMarble : B.ObsidianGildedBrick);
            else if (isCorner) put(bx + dx, topY + h, shaftZ + dz, B.GildedPillar);
            else put(bx + dx, topY + h, shaftZ + dz, B.Air);
          }
        }
      }
      put(bx - 3, topY + 6, shaftZ + 3, B.StoneGargoyle);
      put(bx + 3, topY + 6, shaftZ + 3, B.StoneGargoyle);
      put(bx, topY + 4, shaftZ, B.GrandChandelier);
    }
  }

  // 4. 依生態域／維度配置 Phase 20 特色文化聚落（與出生點保持 >= 384m 隔離）
  const srx = Math.floor(cx / SETTLEMENT_REGION_CHUNKS);
  const srz = Math.floor(cz / SETTLEMENT_REGION_CHUNKS);
  const settlement = settlementForRegion(srx, srz, seed, sampleColFn, 'overworld');
  if (settlement) {
    stampSettlementBlocks(settlement, ox, oz, put, fillFoundation, putMeta);
  }

  return chests;
}

function stampSettlementBlocks(s, ox, oz, put, fillFoundation, putMeta = null) {
  if (Math.abs(ox + 8 - s.ax) > 22 || Math.abs(oz + 8 - s.az) > 22) return;
  const style = SETTLEMENT_CULTURES[s.culture];
  if (!style) return;
  const { ax, ay, az } = s;
  const foundMat = s.culture === 'desert_oasis' ? B.Sandstone
    : s.culture === 'aether_observatory' ? B.AetherStone
      : s.culture === 'pyro_foundry' ? B.Obsidian
        : s.culture === 'astral_enclave' ? B.AstralStone
          : s.culture === 'crystal_camp' ? B.DeepSlate
            : B.Cobblestone;
  const foundDepth = s.culture === 'coastal_port' ? 20 : s.culture === 'pyro_foundry' ? 16 : 14;

  // 地底晶匠避風營地先挖出拱形石窟空間
  if (s.culture === 'crystal_camp') {
    for (let dz = -10; dz <= 10; dz++) {
      for (let dx = -10; dx <= 10; dx++) {
        if (dx * dx + dz * dz > 110) continue;
        put(ax + dx, ay, az + dz, B.DeepSlate);
        fillFoundation(ax + dx, ay, az + dz, B.DeepSlate, 8);
        for (let h = 1; h <= 6; h++) {
          put(ax + dx, ay + h, az + dz, h === 6 ? B.DeepSlate : B.Air);
        }
      }
    }
    put(ax - 7, ay + 3, az - 7, B.GlowCrystal);
    put(ax + 7, ay + 3, az + 7, B.GlowCrystal);
  } else if (s.culture === 'pyro_foundry') {
    for (let dz = -10; dz <= 10; dz++) {
      for (let dx = -10; dx <= 10; dx++) {
        if (dx * dx + dz * dz > 115) continue;
        for (let h = 1; h <= 7; h++) put(ax + dx, ay + h, az + dz, B.Air);
      }
    }
  }

  // 1. 中央廣場與連通道（含階梯與防浮空填地）
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      const mat = Math.abs(dx) <= 2 && Math.abs(dz) <= 2 ? style.roadBlock : style.floorBlock;
      put(ax + dx, ay, az + dz, mat);
      fillFoundation(ax + dx, ay, az + dz, s.culture === 'coastal_port' ? B.Log : foundMat, foundDepth);
      if (s.culture !== 'crystal_camp') {
        for (let h = 1; h <= 5; h++) put(ax + dx, ay + h, az + dz, B.Air);
      }
    }
  }
  for (let d = -8; d <= 8; d++) {
    put(ax + d, ay, az, style.roadBlock);
    fillFoundation(ax + d, ay, az, foundMat, foundDepth);
    put(ax, ay, az + d, style.roadBlock);
    fillFoundation(ax, ay, az + d, foundMat, foundDepth);
  }
  // 廣場出口階梯（木質／石質階梯）
  put(ax + 5, ay, az, style.stairBlock);
  put(ax - 5, ay, az, style.stairBlock);
  put(ax, ay, az + 5, style.stairBlock);
  put(ax, ay, az - 5, style.stairBlock);

  // 2. 水井（3×3 石木井框＋清水／溫泉）
  const wl = s.well;
  const wellLiquid = s.culture === 'pyro_foundry' ? B.HotSpring : B.Water;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const center = dx === 0 && dz === 0;
      const isCorner = Math.abs(dx) === 1 && Math.abs(dz) === 1;
      const rimBlk = (s.culture === 'astral_enclave' && isCorner) ? B.SeaLanternBlock : style.floorBlock;
      put(wl.x + dx, ay, wl.z + dz, center ? wellLiquid : rimBlk);
      fillFoundation(wl.x + dx, ay, wl.z + dz, foundMat, foundDepth);
      if (center) {
        put(wl.x + dx, ay - 1, wl.z + dz, foundMat);
        put(wl.x + dx, ay + 1, wl.z + dz, B.Air);
      } else if (isCorner) {
        put(wl.x + dx, ay + 1, wl.z + dz, B.WoodFence);
        put(wl.x + dx, ay + 2, wl.z + dz, B.WoodFence);
      } else {
        put(wl.x + dx, ay + 1, wl.z + dz, style.floorBlock);
      }
      put(wl.x + dx, ay + 3, wl.z + dz, style.roofBlock);
    }
  }

  // 3. 公告委託板與公共工藝台
  const nb = s.noticeBoard;
  put(nb.x, ay, nb.z, style.roadBlock);
  fillFoundation(nb.x, ay, nb.z, foundMat, foundDepth);
  put(nb.x, nb.y - 1, nb.z, B.WoodFence);
  put(nb.x, nb.y, nb.z, B.Sign);

  for (const st of s.stations) {
    put(st.x, ay, st.z, style.roadBlock);
    fillFoundation(st.x, ay, st.z, foundMat, foundDepth);
    put(st.x, st.y, st.z, st.block);
  }

  // 4. 民居／帳篷／神社（帶木門 meta 朝向、窗戶、床鋪與實心地基）
  for (let hi = 0; hi < s.houses.length; hi++) {
    const h = s.houses[hi];
    for (let wz = h.z0; wz <= h.z1; wz++) {
      for (let wx = h.x0; wx <= h.x1; wx++) {
        put(wx, ay, wz, style.floorBlock);
        fillFoundation(wx, ay, wz, foundMat, foundDepth);
        const corner = (wx === h.x0 || wx === h.x1) && (wz === h.z0 || wz === h.z1);
        const wall = wx === h.x0 || wx === h.x1 || wz === h.z0 || wz === h.z1;
        for (let dy = 1; dy <= 4; dy++) {
          if (dy === 4) {
            put(wx, ay + dy, wz, corner ? style.pillarBlock : style.roofBlock);
          } else if (wx === h.doorX && wz === h.doorZ && dy <= 2) {
            if (dy === 1) {
              put(wx, ay + dy, wz, B.WoodDoor);
              putMeta?.(wx, ay + dy, wz, (h.dir & 3) | 4); // 白天預設開門
            } else {
              put(wx, ay + dy, wz, B.Air);
            }
          } else if (wall) {
            const isWin = dy === 2 && !corner && (wx === Math.floor((h.x0 + h.x1) / 2) || wz === Math.floor((h.z0 + h.z1) / 2));
            put(wx, ay + dy, wz, corner ? style.pillarBlock : isWin ? B.Glass : style.wallBlock);
          } else {
            put(wx, ay + dy, wz, B.Air);
          }
        }
      }
    }
    put(h.inside.x - 1, ay + 1, h.inside.z - 1, B.Bed);
    put(h.inside.x + 1, ay + 1, h.inside.z - 1, B.Torch);
    if (s.culture === 'cherry_shrine' && hi === 0) {
      // 櫻花鳥居門廊
      put(ax - 1, ay + 1, az + 5, B.CherryLog);
      put(ax - 1, ay + 2, az + 5, B.CherryLog);
      put(ax + 1, ay + 1, az + 5, B.CherryLog);
      put(ax + 1, ay + 2, az + 5, B.CherryLog);
      for (let tx = -2; tx <= 2; tx++) put(ax + tx, ay + 3, az + 5, B.CherryLog);
    }
  }

  // 5. 浮界／高山白色觀星塔主塔
  if (s.culture === 'aether_observatory') {
    const tx = ax, tz = az - 6;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        put(tx + dx, ay, tz + dz, B.AetherStone);
        if (s.dim === 'aetheris') {
          put(tx + dx, ay - 1, tz + dz, B.FloatStone);
          if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) put(tx + dx, ay - 2, tz + dz, B.AetherStone);
        } else {
          fillFoundation(tx + dx, ay, tz + dz, B.AetherStone, foundDepth);
        }
        const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
        for (let dy = 1; dy <= 8; dy++) {
          if (dy === 8) put(tx + dx, ay + dy, tz + dz, B.Glass);
          else if (edge) {
            const gate = dy <= 2 && dx === 0 && dz === 2;
            put(tx + dx, ay + dy, tz + dz, gate ? B.Air : (Math.abs(dx) === 2 && Math.abs(dz) === 2 ? B.BasaltPillar : B.AetherStone));
          } else {
            put(tx + dx, ay + dy, tz + dz, B.Air);
          }
        }
      }
    }
    put(tx, ay + 1, tz, B.AstrolabeTable);
    put(tx, ay + 9, tz, B.StarMonument);
  } else if (s.culture === 'pyro_foundry') {
    const tx = ax, tz = az - 6;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        put(tx + dx, ay, tz + dz, B.ObsidianBrick);
        fillFoundation(tx + dx, ay, tz + dz, B.Obsidian, foundDepth);
        const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
        for (let dy = 1; dy <= 7; dy++) {
          if (corner && dy <= 5) put(tx + dx, ay + dy, tz + dz, dy === 5 ? B.AmberBlock : B.BasaltHex);
          else put(tx + dx, ay + dy, tz + dz, B.Air);
        }
      }
    }
    // 安全黑曜石熔岩火盆＋鍛爐煙囪＋星界紀念碑
    put(tx, ay - 1, tz - 1, B.Obsidian);
    put(tx, ay, tz - 1, B.Lava);
    put(tx - 1, ay + 1, tz - 1, B.Obsidian);
    put(tx + 1, ay + 1, tz - 1, B.Obsidian);
    put(tx, ay + 1, tz - 2, B.Obsidian);
    put(tx - 1, ay + 1, tz, B.Kiln);
    put(tx + 1, ay + 1, tz, B.AmberBlock);
    put(tx, ay + 1, tz, B.StarMonument);
  } else if (s.culture === 'astral_enclave') {
    const tx = ax, tz = az - 6;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        put(tx + dx, ay, tz + dz, B.AstralStone);
        fillFoundation(tx + dx, ay, tz + dz, B.FloatStone, 8);
        for (let dy = 1; dy <= 8; dy++) put(tx + dx, ay + dy, tz + dz, B.Air);
      }
    }
    // 雙生星淵晶柱尖塔＋星界紀念碑
    for (const sx of [-2, 2]) {
      for (let dy = 1; dy <= 6; dy++) {
        put(tx + sx, ay + dy, tz - 1, dy === 6 ? B.SeaLanternBlock : B.AstralCrystalBlock);
      }
    }
    put(tx, ay + 1, tz - 2, B.EnchantTable);
    put(tx, ay + 1, tz, B.StarMonument);
  }

  // 6. 聚落燈柱與夜間自動亮燈燈籠
  for (const l of s.lanterns) {
    put(l.x, ay, l.z, style.roadBlock);
    fillFoundation(l.x, ay, l.z, foundMat, foundDepth);
    put(l.x, ay + 1, l.z, B.WoodFence);
    put(l.x, ay + 2, l.z, B.WoodFence);
    put(l.x, l.y, l.z, B.Lantern);
    putMeta?.(l.x, l.y, l.z, 1);
  }
}

export function stampDimensionStructures(dimId, cx, cz, baseSeed, blocks) {
  const rx = Math.floor(cx / DIM_REGION_CHUNKS);
  const rz = Math.floor(cz / DIM_REGION_CHUNKS);
  const ox = cx * SIZE, oz = cz * SIZE;
  const chests = [];
  const bossAltars = [];
  const maxY = dimId === 'pyroclasm' ? 126 : HEIGHT - 2;

  const put = (wx, wy, wz, b) => {
    if (wy <= 1 || wy >= maxY) return;
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    blocks[index(wx - ox, wy, wz - oz)] = b;
  };

  const addChest = (wx, wy, wz, tier, biome) => {
    if (wy <= 1 || wy >= maxY) return;
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    put(wx, wy, wz, B.Chest);
    chests.push({ x: wx, y: wy, z: wz, slots: generateChestLoot(tier, biome, baseSeed, wx, wy, wz) });
  };

  const addAltar = (wx, wy, wz, bossId) => {
    if (wy <= 1 || wy >= maxY) return;
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    put(wx, wy, wz, B.BossAltar);
    bossAltars.push({ x: wx, y: wy, z: wz, bossId });
    chests.push({ x: wx, y: wy, z: wz, type: 'boss_altar', bossId });
  };

  const dimSalt = dimId === 'aetheris' ? 0x2f1a7b3d : dimId === 'pyroclasm' ? 0x6b41c895 : 0x9e74b521;
  const s = (baseSeed ^ dimSalt) >>> 0;

  // 14×14 區域網格主建築錨點（嚴格位於 [3..10] 內圈，跨界區域約 0.5%–1% 寶箱率）
  const acx = rx * DIM_REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, s ^ 0x1234) * 8);
  const acz = rz * DIM_REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, s ^ 0x2345) * 8);
  const ax = acx * SIZE + 8;
  const az = acz * SIZE + 8;

  // 同區域次要 Boss 競技場錨點（[3..10] 內錯開）
  const bcx = rx * DIM_REGION_CHUNKS + 3 + ((acx - rx * DIM_REGION_CHUNKS + 4) % 8);
  const bcz = rz * DIM_REGION_CHUNKS + 3 + ((acz - rz * DIM_REGION_CHUNKS + 4) % 8);
  const bx = bcx * SIZE + 8;
  const bz = bcz * SIZE + 8;

  if (dimId === 'aetheris') {
    // 1. 天穹聖殿地城（含 SkyBlossom、柱列與單一高階寶箱）
    if (Math.abs(ox + 8 - ax) <= 18 && Math.abs(oz + 8 - az) <= 18) {
      const ay = 94;
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 28) continue;
          put(ax + dx, ay, az + dz, d2 < 9 ? B.FloatStone : B.AetherStone);
          for (let h = 1; h <= 6; h++) put(ax + dx, ay + h, az + dz, B.Air);
          if (Math.abs(dx) === 4 && Math.abs(dz) === 4) {
            for (let p = 1; p <= 4; p++) put(ax + dx, ay + p, az + dz, B.BasaltPillar);
            put(ax + dx, ay + 5, az + dz, B.Lantern);
          } else if (d2 >= 16 && d2 <= 21 && ((dx + dz) & 3) === 0) {
            put(ax + dx, ay + 1, az + dz, B.SkyBlossom);
          }
        }
      }
      put(ax, ay + 1, az - 2, B.StarMonument);
      addChest(ax, ay + 1, az + 2, 3, 'wind_spires');
    }

    // 2. 雲穹風暴萬神殿（35×35 浮空輝金大理石聖殿、雙重柱廊、四角 22 高風塔尖頂、南向凱旋天橋門樓）
    if (Math.abs(ox + 8 - bx) <= 38 && Math.abs(oz + 8 - bz) <= 38) {
      const by = 102;
      for (let dz = -17; dz <= 17; dz++) {
        for (let dx = -17; dx <= 17; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 278) continue;
          const dist = Math.sqrt(d2);
          const wx = bx + dx, wz = bz + dz;
          const skirt = Math.max(3, Math.round(13 - dist * 0.65));
          for (let dd = 1; dd <= skirt; dd++) put(wx, by - dd, wz, dd <= 2 ? B.GildedMarble : (dd <= 4 ? B.AetherStone : B.FloatStone));
          if (dist >= 4 && dist <= 13 && ((dx * dx + dz * dz) % 19 === 0)) {
            put(wx, by - skirt - 1, wz, B.GlowCrystal);
            put(wx, by - skirt - 2, wz, B.GlowCrystal);
          }
          const isCarpet = dz >= 3 && dz <= 16 && Math.abs(dx) <= 1;
          const floorBlk = dist < 4.5 ? B.MosaicFloor
            : (dist > 13.5 ? B.GildedMarble : (((Math.abs(dx) + Math.abs(dz)) % 4 === 0) ? B.AetherStone : B.MosaicFloor));
          put(wx, by, wz, floorBlk);
          if (isCarpet) put(wx, by + 1, wz, B.RoyalCrimsonCarpet);
          const isWall = dist >= 14.6 && dist <= 16.0;
          const isPortal = Math.abs(dx) <= 3 && dz >= 12;
          const isSideArch = Math.abs(dz) <= 2 && Math.abs(dx) >= 13;
          for (let h = 1; h <= 14; h++) {
            if (isWall && h <= 11 && !((isPortal || isSideArch) && h <= 7)) {
              const isWin = h >= 4 && h <= 9 && (((Math.abs(dx) + Math.abs(dz)) % 5) <= 1);
              put(wx, by + h, wz, isWin ? B.StainedGlass
                : (h === 1 || h === 11 ? B.GildedMarble : (((dx + dz) & 1) === 0 ? B.GildedMarble : B.AetherStone)));
            } else if (h === 12 && dist >= 11.2 && dist <= 16.2) {
              put(wx, by + h, wz, dist >= 14.2 ? B.GildedMarble : (dist >= 12.2 ? B.RunicArchTrim : B.StainedGlass));
            } else if (h === 14 && dist >= 5.2 && dist <= 6.4 && ((dx + dz) & 1) === 0) {
              put(wx, by + h, wz, B.GlowCrystal);
            } else if (!(isCarpet && h === 1)) {
              put(wx, by + h, wz, B.Air);
            }
          }
        }
      }
      // 內殿 8 根輝金巨柱柱廊、燭台與 4 盞吊燈
      for (const [px, pz] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [-10, 0], [10, 0], [0, -10], [0, 10]]) {
        for (let h = 1; h <= 11; h++) put(bx + px, by + h, bz + pz, h === 11 ? B.RunicArchTrim : (h === 6 ? B.SeaLanternBlock : B.GildedPillar));
        if (!(px === 0 && pz === 10)) put(bx + px + (px < 0 ? 1 : (px > 0 ? -1 : 0)), by + 1, bz + pz + (px === 0 ? (pz < 0 ? 1 : -1) : 0), B.Candelabra);
      }
      for (const [lx, lz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
        put(bx + lx, by + 11, bz + lz, B.GrandChandelier);
        put(bx + lx, by + 12, bz + lz, B.GildedMarble);
      }
      // 北端星儀祭壇與織錦掛毯
      put(bx, by + 1, bz - 12, B.AstralOrreryPedestal);
      for (const tx of [-3, 0, 3]) put(bx + tx, by + 6, bz - 14, B.RoyalTapestry);
      // 四角 22 高雲穹風塔尖頂＋石雕獅鷲
      for (const [tx, tz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
        for (let h = 1; h <= 20; h++) {
          put(bx + tx, by + h, bz + tz, h === 20 ? B.SeaLanternBlock : (h % 6 === 0 ? B.GildedMarble : B.GildedPillar));
        }
        put(bx + tx, by + 21, bz + tz, B.GlowCrystal);
        put(bx + tx, by + 22, bz + tz, B.StoneGargoyle);
      }
      // 南向登陸天橋與凱旋閘門門樓（dz = 16..23）
      for (let dz = 16; dz <= 23; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const rail = Math.abs(dx) === 5;
          put(bx + dx, by, bz + dz, Math.abs(dx) <= 1 ? B.MosaicFloor : B.GildedMarble);
          put(bx + dx, by - 1, bz + dz, B.FloatStone);
          if (Math.abs(dx) <= 1 && dz <= 22) put(bx + dx, by + 1, bz + dz, B.RoyalCrimsonCarpet);
          for (let h = 1; h <= 9; h++) {
            if (dz <= 20 && h === 9) put(bx + dx, by + h, bz + dz, B.GildedMarble);
            else if (dz <= 20 && rail) put(bx + dx, by + h, bz + dz, (dz === 16 || dz === 20) ? B.GildedPillar : (h >= 3 && h <= 6 ? B.StainedGlass : B.AetherStone));
            else if (dz > 20 && rail && h === 1) put(bx + dx, by + h, bz + dz, B.GildedPillar);
            else if (!(Math.abs(dx) <= 1 && dz <= 22 && h === 1)) put(bx + dx, by + h, bz + dz, B.Air);
          }
        }
      }
      for (let dx = -3; dx <= 3; dx++) {
        put(bx + dx, by + 6, bz + 20, B.IronPortcullis);
        put(bx + dx, by + 7, bz + 20, B.IronPortcullis);
      }
      put(bx - 4, by + 1, bz + 23, B.DragonBrazier);
      put(bx + 4, by + 1, bz + 23, B.DragonBrazier);
      put(bx - 5, by + 10, bz + 20, B.StoneGargoyle);
      put(bx + 5, by + 10, bz + 20, B.StoneGargoyle);
      addAltar(bx, by + 1, bz, 'aether_archon');
    }
  } else if (dimId === 'pyroclasm') {
    // 1. 熾核鍛造聖殿（ObsidianBrick + Kiln + 單一寶箱）
    if (Math.abs(ox + 8 - ax) <= 18 && Math.abs(oz + 8 - az) <= 18) {
      const ay = 50;
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const wall = Math.abs(dx) === 5 || Math.abs(dz) === 5;
          put(ax + dx, ay, az + dz, B.ObsidianBrick);
          put(ax + dx, ay - 1, az + dz, B.Obsidian);
          for (let h = 1; h <= 5; h++) {
            const isDoor = h <= 3 && dx === 0 && Math.abs(dz) === 5;
            if (h === 5) put(ax + dx, ay + h, az + dz, B.ObsidianBrick);
            else if (wall && !isDoor) put(ax + dx, ay + h, az + dz, (Math.abs(dx) === 5 && Math.abs(dz) === 5) ? B.BasaltHex : B.ObsidianBrick);
            else put(ax + dx, ay + h, az + dz, B.Air);
          }
        }
      }
      put(ax - 3, ay + 1, az - 3, B.Kiln);
      put(ax + 3, ay + 1, az - 3, B.Torch);
      put(ax - 3, ay + 1, az + 3, B.Torch);
      addChest(ax, ay + 1, az, 4, 'badlands');
    }

    // 2. 黑曜熔爐巨型堡壘（35×35 熔岩護城河黑曜輝金城堡、四角 21 高箭樓火盆、4 座溫泉冷卻池、南門甕城吊橋）
    if (Math.abs(ox + 8 - bx) <= 38 && Math.abs(oz + 8 - bz) <= 38) {
      const by = 52;
      for (let dz = -17; dz <= 17; dz++) {
        for (let dx = -17; dx <= 17; dx++) {
          const wx = bx + dx, wz = bz + dz;
          const isMoat = Math.abs(dx) >= 16 || Math.abs(dz) >= 16;
          const wall = !isMoat && (Math.abs(dx) === 15 || Math.abs(dz) === 15);
          const isDoor = dz === 15 && Math.abs(dx) <= 3;
          const isCarpet = !isMoat && dz >= 2 && dz <= 14 && Math.abs(dx) <= 2;
          const isHotPool = Math.abs(dx) >= 6 && Math.abs(dx) <= 10 && Math.abs(dz) >= 6 && Math.abs(dz) <= 10;
          put(wx, by - 2, wz, B.Obsidian);
          put(wx, by - 1, wz, B.Obsidian);
          if (isMoat && !(Math.abs(dx) <= 4 && dz >= 16)) {
            put(wx, by, wz, B.Lava);
            for (let h = 1; h <= 16; h++) put(wx, by + h, wz, B.Air);
            continue;
          }
          const floorBlk = isHotPool ? B.HotSpring : (wall ? B.CarvedRunestone : ((Math.abs(dx) + Math.abs(dz)) % 4 === 0 ? B.MosaicFloor : B.ObsidianGildedBrick));
          put(wx, by, wz, floorBlk);
          if (isCarpet) put(wx, by + 1, wz, B.RoyalCrimsonCarpet);
          const vaultH = isMoat ? 0 : 14;
          for (let h = 1; h <= 16; h++) {
            if (isMoat) {
              put(wx, by + h, wz, B.Air);
            } else if (h === vaultH) {
              const skyVent = Math.abs(dx) <= 3 && Math.abs(dz) <= 3;
              const isRib = Math.abs(dx) % 5 === 0 || Math.abs(dz) % 5 === 0;
              put(wx, by + h, wz, skyVent ? B.Air : (isRib ? B.GildedMarble : B.ObsidianGildedBrick));
            } else if (h === vaultH - 1 && !wall && (Math.abs(dx) % 5 === 0 || Math.abs(dz) % 5 === 0)) {
              put(wx, by + h, wz, B.RunicArchTrim);
            } else if (h > vaultH) {
              if (wall && ((dx + dz) & 1) === 0 && h === vaultH + 1) put(wx, by + h, wz, B.CarvedRunestone);
              else put(wx, by + h, wz, B.Air);
            } else if (wall && !(isDoor && h <= 7)) {
              const corner = Math.abs(dx) === 15 && Math.abs(dz) === 15;
              const isWin = !corner && h >= 4 && h <= 10 && (((Math.abs(dx) === 15 ? Math.abs(dz) : Math.abs(dx)) % 6) >= 2 && ((Math.abs(dx) === 15 ? Math.abs(dz) : Math.abs(dx)) % 6) <= 4);
              put(wx, by + h, wz, corner ? B.GildedPillar : (isWin ? B.StainedGlass : (h === 1 || h === vaultH - 1 ? B.CarvedRunestone : B.ObsidianGildedBrick)));
            } else if (!(isCarpet && h === 1)) {
              put(wx, by + h, wz, B.Air);
            }
          }
        }
      }
      // 四角 21 高堡壘箭樓、龍紋熾火盆與石雕獅鷲（最高 by + 21 = 73 <= 124）
      for (const [cxOff, czOff] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) {
        for (let h = 14; h <= 19; h++) {
          for (let tdz = -2; tdz <= 2; tdz++) {
            for (let tdx = -2; tdx <= 2; tdx++) {
              if (Math.abs(tdx) === 2 && Math.abs(tdz) === 2) continue;
              const edge = Math.abs(tdx) === 2 || Math.abs(tdz) === 2;
              put(bx + cxOff + tdx, by + h, bz + czOff + tdz, edge ? (h === 19 ? B.CarvedRunestone : B.ObsidianGildedBrick) : (h === 14 ? B.GildedMarble : B.Air));
            }
          }
        }
        put(bx + cxOff, by + 20, bz + czOff, B.DragonBrazier);
        put(bx + cxOff + (cxOff < 0 ? 1 : -1), by + 20, bz + czOff, B.StoneGargoyle);
      }
      // 內殿 8 根輝金巨柱柱廊、4 盞吊燈與北端統帥王座
      for (const [px, pz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [-11, -5], [11, -5], [-11, 5], [11, 5]]) {
        for (let p = 1; p <= 12; p++) put(bx + px, by + p, bz + pz, p === 6 ? B.AmberBlock : (p === 12 ? B.RunicArchTrim : B.GildedPillar));
      }
      for (const [lx, lz] of [[-4, -8], [4, -8], [-4, 8], [4, 8]]) {
        put(bx + lx, by + 11, bz + lz, B.GrandChandelier);
        put(bx + lx, by + 12, bz + lz, B.GildedMarble);
      }
      for (let dx = -3; dx <= 3; dx++) put(bx + dx, by + 1, bz - 12, B.CarvedRunestone);
      put(bx, by + 2, bz - 12, B.RoyalThrone);
      put(bx - 2, by + 2, bz - 12, B.DragonBrazier);
      put(bx + 2, by + 2, bz - 12, B.DragonBrazier);
      for (const tx of [-9, -4, 4, 9]) put(bx + tx, by + 6, bz - 14, B.RoyalTapestry);
      // 南向黑曜城門吊橋與甕城（dz = 16..23）
      for (let dz = 16; dz <= 23; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const edge = Math.abs(dx) === 4;
          put(bx + dx, by, bz + dz, Math.abs(dx) <= 1 ? B.MosaicFloor : B.ObsidianGildedBrick);
          put(bx + dx, by - 1, bz + dz, B.Obsidian);
          if (Math.abs(dx) <= 1 && dz <= 22) put(bx + dx, by + 1, bz + dz, B.RoyalCrimsonCarpet);
          for (let h = 1; h <= 9; h++) {
            if (dz <= 19 && h === 9) put(bx + dx, by + h, bz + dz, B.CarvedRunestone);
            else if (dz <= 19 && edge) put(bx + dx, by + h, bz + dz, (dz === 19) ? B.GildedPillar : B.ObsidianGildedBrick);
            else if (dz > 19 && edge && h === 1) put(bx + dx, by + h, bz + dz, B.GildedPillar);
            else if (!(Math.abs(dx) <= 1 && dz <= 22 && h === 1)) put(bx + dx, by + h, bz + dz, B.Air);
          }
        }
      }
      for (let dx = -3; dx <= 3; dx++) {
        put(bx + dx, by + 6, bz + 19, B.IronPortcullis);
        put(bx + dx, by + 7, bz + 19, B.IronPortcullis);
      }
      put(bx - 3, by + 1, bz + 23, B.DragonBrazier);
      put(bx + 3, by + 1, bz + 23, B.DragonBrazier);
      put(bx - 4, by + 10, bz + 19, B.StoneGargoyle);
      put(bx + 4, by + 10, bz + 19, B.StoneGargoyle);
      addAltar(bx, by + 1, bz, (Math.abs(rx + rz) & 1) ? 'obsidian_colossus' : 'ignis_forge_lord');
    }
  } else if (dimId === 'astral_rift') {
    // 星穹織界大聖殿：35×35 八角星晶彩繪穹頂大教堂 + 3 座內嵌高空漂浮共鳴錨塔 + 南向星門甕城
    if (Math.abs(ox + 8 - ax) <= 38 && Math.abs(oz + 8 - az) <= 38) {
      const ay = 90;
      for (let dz = -17; dz <= 17; dz++) {
        for (let dx = -17; dx <= 17; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 268) continue;
          const dist = Math.sqrt(d2);
          const wx = ax + dx, wz = az + dz;
          const skirt = Math.max(3, Math.round(13 - dist * 0.65));
          for (let dd = 1; dd <= skirt; dd++) put(wx, ay - dd, wz, dd <= 2 ? B.CarvedRunestone : B.ObsidianGildedBrick);
          const isCarpet = dz >= 3 && dz <= 16 && Math.abs(dx) <= 1;
          const floorBlk = dist < 4.5 ? B.AstralCrystalBlock
            : (dist > 13.5 ? B.ObsidianGildedBrick : (((Math.abs(dx) + Math.abs(dz)) % 4 === 0) ? B.AstralStone : B.MosaicFloor));
          put(wx, ay, wz, floorBlk);
          if (isCarpet) put(wx, ay + 1, wz, B.RoyalCrimsonCarpet);
          const domeH = Math.max(10, Math.min(19, Math.round(19 - dist * 0.52)));
          const isOuter = dist >= 14.5;
          const isDoor = dz >= 12 && Math.abs(dx) <= 3;
          const isRib = Math.abs(dx) <= 1 || Math.abs(dz) <= 1 || Math.abs(Math.abs(dx) - Math.abs(dz)) <= 1;
          for (let h = 1; h <= domeH; h++) {
            if (h === domeH) {
              if (dist < 4.5) put(wx, ay + h, wz, B.Glass);
              else if (isRib) put(wx, ay + h, wz, B.GildedMarble);
              else put(wx, ay + h, wz, ((dx + dz) & 1) === 0 ? B.StainedGlass : B.AstralCrystalBlock);
            } else if (isOuter && !(isDoor && h <= 7)) {
              const isWin = h >= 4 && h <= domeH - 3 && (((Math.abs(dx) + Math.abs(dz)) % 5) <= 1);
              put(wx, ay + h, wz, isWin ? B.StainedGlass
                : (h === 1 || h === domeH - 1 ? B.CarvedRunestone : B.ObsidianGildedBrick));
            } else if (!(isCarpet && h === 1)) {
              put(wx, ay + h, wz, B.Air);
            }
          }
        }
      }
      // 內殿 8 根輝金星柱、吊燈與北端星儀祭壇
      for (const [px, pz] of [[-7, -7], [7, -7], [-7, 7], [7, 7], [0, -11], [0, 11], [-12, 0], [12, 0]]) {
        if (px === 12 && pz === 0) continue; // 保留東側共鳴錨塔空間
        for (let h = 1; h <= 11; h++) put(ax + px, ay + h, az + pz, h === 6 ? B.SeaLanternBlock : (h === 11 ? B.RunicArchTrim : B.GildedPillar));
      }
      for (const [lx, lz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
        put(ax + lx, ay + 13, az + lz, B.GrandChandelier);
        put(ax + lx, ay + 14, az + lz, B.GildedMarble);
      }
      put(ax, ay + 1, az - 7, B.StarMonument);
      put(ax, ay + 1, az - 12, B.AstralOrreryPedestal);
      for (const tx of [-4, -1, 2, 5]) put(ax + tx, ay + 6, az - 14, B.RoyalTapestry);
      // 南向星門甕城門廊（dz = 15..22）
      for (let dz = 15; dz <= 22; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const rail = Math.abs(dx) === 4;
          put(ax + dx, ay, az + dz, Math.abs(dx) <= 1 ? B.MosaicFloor : B.AstralStone);
          put(ax + dx, ay - 1, az + dz, B.ObsidianGildedBrick);
          if (Math.abs(dx) <= 1 && dz <= 21) put(ax + dx, ay + 1, az + dz, B.RoyalCrimsonCarpet);
          for (let h = 1; h <= 9; h++) {
            if (dz <= 19 && h === 9) put(ax + dx, ay + h, az + dz, B.ObsidianGildedBrick);
            else if (dz <= 19 && rail) put(ax + dx, ay + h, az + dz, (dz === 19) ? B.GildedPillar : (h >= 3 && h <= 6 ? B.StainedGlass : B.CarvedRunestone));
            else if (dz > 19 && rail && h === 1) put(ax + dx, ay + h, az + dz, B.GildedPillar);
            else if (!(Math.abs(dx) <= 1 && dz <= 21 && h === 1)) put(ax + dx, ay + h, az + dz, B.Air);
          }
        }
      }
      for (let dx = -3; dx <= 3; dx++) {
        put(ax + dx, ay + 6, az + 19, B.IronPortcullis);
        put(ax + dx, ay + 7, az + 19, B.IronPortcullis);
      }
      put(ax - 3, ay + 1, az + 22, B.DragonBrazier);
      put(ax + 3, ay + 1, az + 22, B.DragonBrazier);
      put(ax - 4, ay + 10, az + 19, B.StoneGargoyle);
      put(ax + 4, ay + 10, az + 19, B.StoneGargoyle);
      addAltar(ax, ay + 1, az, 'astral_weaver');
      addChest(ax + 4, ay + 1, az + 3, 4, 'luminescent_mycelia');

      // 3 座高架漂浮共鳴錨塔（精確對應 bosses.js 錨點座標 [11,0], [-11,6], [-11,-6]，宏偉穹頂內懸空祭台）
      const anchors = [[11, 0], [-11, 6], [-11, -6]];
      for (const [adx, adz] of anchors) {
        const tx = ax + adx, tz = az + adz, ty = ay + 6;
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
            put(tx + dx, ty, tz + dz, (dx === 0 && dz === 0) ? B.AstralCrystalBlock : B.ObsidianGildedBrick);
            put(tx + dx, ty - 1, tz + dz, B.GildedMarble);
            for (let h = 1; h <= 4; h++) put(tx + dx, ty + h, tz + dz, B.Air);
          }
        }
        put(tx, ty + 1, tz, B.AstralCrystalBlock);
        put(tx, ty + 2, tz, B.ResonancePillar);
        put(tx, ty + 3, tz, B.SeaLanternBlock);
        put(tx + (adx > 0 ? -1 : 1), ty + 1, tz, B.Candelabra);
        // 往主殿方向的引導晶石踏板
        const sx = Math.round(adx * 0.72), sz = Math.round(adz * 0.72);
        put(ax + sx, ay + 3, az + sz, B.AstralCrystalBlock);
      }
    }
  }

  if (dimId === 'aetheris' || dimId === 'pyroclasm' || dimId === 'astral_rift') {
    const fillDimFoundation = (wx, wy, wz, mat, maxDepth = 10) => {
      if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
      const lx = wx - ox, lz = wz - oz;
      for (let d = 1; d <= maxDepth; d++) {
        const yy = wy - d;
        if (yy <= 2) break;
        if (blocks[index(lx, yy, lz)] !== B.Air && blocks[index(lx, yy, lz)] !== B.Lava) break;
        blocks[index(lx, yy, lz)] = mat;
      }
    };

    const srx0 = Math.floor(cx / SETTLEMENT_REGION_CHUNKS);
    const srz0 = Math.floor(cz / SETTLEMENT_REGION_CHUNKS);
    const settlement = settlementForRegion(srx0, srz0, baseSeed, null, dimId);
    if (settlement) {
      stampSettlementBlocks(settlement, ox, oz, put, fillDimFoundation, null);
    }

    const prx0 = Math.floor(cx / DIM_POI_CHUNKS);
    const prz0 = Math.floor(cz / DIM_POI_CHUNKS);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const poi = getDimensionPoiForCell(dimId, prx0 + dx, prz0 + dz, baseSeed);
        if (!poi) continue;
        if (Math.abs(ox + 8 - poi.x) > 16 || Math.abs(oz + 8 - poi.z) > 16) continue;
        stampDimensionPoi(poi, put, fillDimFoundation);
      }
    }
  }

  return { chests, bossAltars };
}

export const DIM_POI_CHUNKS = 6;

const DIM_POI_KINDS = Object.freeze({
  aetheris: Object.freeze([
    { kind: 'aether_wind_ring', y: 98, radius: 5 },
    { kind: 'aether_pavilion', y: 92, radius: 5 },
    { kind: 'aether_skyfall', y: 94, radius: 5 },
  ]),
  pyroclasm: Object.freeze([
    { kind: 'pyro_forge_shrine', y: 50, radius: 5 },
    { kind: 'pyro_geyser', y: 45, radius: 5 },
    { kind: 'pyro_watch_bridge', y: 47, radius: 6 },
  ]),
  astral_rift: Object.freeze([
    { kind: 'astral_orrery', y: 92, radius: 5 },
    { kind: 'astral_star_pool', y: 88, radius: 6 },
    { kind: 'astral_lev_spire', y: 88, radius: 5 },
  ]),
});

export function getDimensionPoiForCell(dimId, prx, prz, baseSeed = 0) {
  const kinds = DIM_POI_KINDS[dimId];
  if (!kinds) return null;
  const s = ((baseSeed >>> 0) ^ dimSettlementSalt(dimId) ^ 0x4b7d21) >>> 0;
  const offX = 1 + Math.floor(hash(prx, prz, s ^ 0x19a1) * (DIM_POI_CHUNKS - 2));
  const offZ = 1 + Math.floor(hash(prx, prz, s ^ 0x28b2) * (DIM_POI_CHUNKS - 2));
  const px = (prx * DIM_POI_CHUNKS + offX) * SIZE + 8;
  const pz = (prz * DIM_POI_CHUNKS + offZ) * SIZE + 8;

  // 避開同區域的 14×14 主聖殿／首領祭壇與聚落核心
  const regX = Math.floor(chunkCoord(px) / DIM_REGION_CHUNKS);
  const regZ = Math.floor(chunkCoord(pz) / DIM_REGION_CHUNKS);
  const rs = ((baseSeed >>> 0) ^ dimSettlementSalt(dimId)) >>> 0;
  const acx = regX * DIM_REGION_CHUNKS + 3 + Math.floor(hash(regX, regZ, rs ^ 0x1234) * 8);
  const acz = regZ * DIM_REGION_CHUNKS + 3 + Math.floor(hash(regX, regZ, rs ^ 0x2345) * 8);
  if (Math.hypot(px - (acx * SIZE + 8), pz - (acz * SIZE + 8)) < 34) return null;
  const bcx = regX * DIM_REGION_CHUNKS + 3 + ((acx - regX * DIM_REGION_CHUNKS + 4) % 8);
  const bcz = regZ * DIM_REGION_CHUNKS + 3 + ((acz - regZ * DIM_REGION_CHUNKS + 4) % 8);
  if (Math.hypot(px - (bcx * SIZE + 8), pz - (bcz * SIZE + 8)) < 34) return null;

  const srx = Math.floor(chunkCoord(px) / SETTLEMENT_REGION_CHUNKS);
  const srz = Math.floor(chunkCoord(pz) / SETTLEMENT_REGION_CHUNKS);
  const settle = settlementForRegion(srx, srz, baseSeed, null, dimId);
  if (settle && Math.hypot(px - settle.ax, pz - settle.az) < 28) return null;

  const pickIdx = Math.floor(hash(prx, prz, s ^ 0x37c3) * kinds.length) % kinds.length;
  const spec = kinds[pickIdx];
  return {
    id: `${dimId}:poi:${prx},${prz}:${spec.kind}`,
    dim: dimId,
    prx,
    prz,
    kind: spec.kind,
    x: px,
    y: spec.y,
    z: pz,
    radius: spec.radius,
  };
}

export function getDimensionPoisInRange(px, pz, range = 96, dimId = 'aetheris', baseSeed = 0) {
  if (!DIM_POI_KINDS[dimId]) return [];
  const cellW = SIZE * DIM_POI_CHUNKS;
  const prx0 = Math.floor(px / cellW);
  const prz0 = Math.floor(pz / cellW);
  const ring = Math.max(1, Math.min(4, Math.ceil((range + cellW) / cellW)));
  const out = [];
  for (let dz = -ring; dz <= ring; dz++) {
    for (let dx = -ring; dx <= ring; dx++) {
      const poi = getDimensionPoiForCell(dimId, prx0 + dx, prz0 + dz, baseSeed);
      if (!poi) continue;
      const dist = Math.hypot(poi.x - px, poi.z - pz);
      if (dist <= range) out.push({ ...poi, dist: Math.round(dist) });
    }
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

export function findNearestDimensionLandmark(px, pz, dimId, baseSeed = 0) {
  if (!DIM_POI_KINDS[dimId]) return null;
  const candidates = [];
  const pois = getDimensionPoisInRange(px, pz, 240, dimId, baseSeed);
  for (const p of pois) candidates.push({ type: p.kind, x: p.x, y: p.y + 1, z: p.z, dist: p.dist });
  const settle = findNearestSettlement(px, pz, dimId, baseSeed, null);
  if (settle) candidates.push({ type: settle.culture, x: settle.ax, y: settle.ay + 1, z: settle.az, dist: settle.dist });

  const regW = SIZE * DIM_REGION_CHUNKS;
  const rx0 = Math.floor(px / regW), rz0 = Math.floor(pz / regW);
  const s = ((baseSeed >>> 0) ^ dimSettlementSalt(dimId)) >>> 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const rx = rx0 + dx, rz = rz0 + dz;
      const acx = rx * DIM_REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, s ^ 0x1234) * 8);
      const acz = rz * DIM_REGION_CHUNKS + 3 + Math.floor(hash(rx, rz, s ^ 0x2345) * 8);
      const sx = acx * SIZE + 8, sz = acz * SIZE + 8;
      const sy = dimId === 'pyroclasm' ? 51 : dimId === 'aetheris' ? 95 : 91;
      const sType = dimId === 'pyroclasm' ? 'pyro_forge_sanctum' : dimId === 'aetheris' ? 'aether_sanctuary' : 'astral_nexus';
      candidates.push({ type: sType, x: sx, y: sy, z: sz, dist: Math.round(Math.hypot(sx - px, sz - pz)) });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0] || null;
}

function stampDimensionPoi(poi, put, fillFoundation) {
  const { x: px, y: py, z: pz, kind } = poi;

  if (kind === 'aether_wind_ring') {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        put(px + dx, py - 4, pz + dz, B.AetherStone);
        for (let h = -3; h <= 4; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    put(px, py - 3, pz + 2, B.LevitationPad);
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const r = Math.hypot(dx, dy);
        if (r >= 3.3 && r <= 4.35) {
          const isCardinal = (Math.abs(dx) === 4 && dy === 0) || (Math.abs(dy) === 4 && dx === 0);
          put(px + dx, py + dy, pz, isCardinal ? B.GlowCrystal : B.FloatStone);
        }
      }
    }
    return;
  }

  if (kind === 'aether_pavilion') {
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const isCorner = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        put(px + dx, py, pz + dz, (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) ? B.FloatStone : B.AetherStone);
        fillFoundation(px + dx, py, pz + dz, B.FloatStone, 4);
        for (let h = 1; h <= 4; h++) put(px + dx, py + h, pz + dz, B.Air);
        put(px + dx, py + 5, pz + dz, (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) ? B.Glass : B.AetherStone);
        if (isCorner) {
          for (let h = 1; h <= 4; h++) put(px + dx, py + h, pz + dz, B.BasaltPillar);
          put(px + dx, py + 6, pz + dz, B.Lantern);
        }
      }
    }
    put(px, py + 1, pz, B.StarMonument);
    put(px - 2, py + 1, pz + 2, B.SkyBlossom);
    put(px + 2, py + 1, pz - 2, B.SkyBlossom);
    put(px + 4, py, pz, B.AetherStone);
    put(px + 4, py + 1, pz, B.LevitationPad);
    put(px - 4, py, pz, B.AetherStone);
    put(px - 4, py + 1, pz, B.Windmill);
    return;
  }

  if (kind === 'aether_skyfall') {
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3;
        put(px + dx, py - 2, pz + dz, B.AetherStone);
        put(px + dx, py - 1, pz + dz, edge ? B.AetherStone : B.Water);
        put(px + dx, py, pz + dz, edge ? B.AetherGrass : B.Water);
        for (let h = 1; h <= 5; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    put(px + 3, py, pz, B.Water);
    for (let y = py - 8; y < py; y++) put(px + 4, y, pz, B.Water);
    put(px - 2, py + 1, pz - 2, B.AetheriumOre);
    put(px + 2, py + 1, pz + 2, B.AetheriumOre);
    for (let dy = 1; dy <= 4; dy++) put(px - 3, py + dy, pz + 2, B.CherryLog);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) put(px - 3 + dx, py + 5, pz + 2 + dz, B.CherryLeaves);
    }
    return;
  }

  if (kind === 'pyro_forge_shrine') {
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const isCorner = Math.abs(dx) === 3 && Math.abs(dz) === 3;
        put(px + dx, py - 1, pz + dz, B.Obsidian);
        put(px + dx, py, pz + dz, B.ObsidianBrick);
        if (isCorner) fillFoundation(px + dx, py - 1, pz + dz, B.BasaltHex, 12);
        for (let h = 1; h <= 5; h++) put(px + dx, py + h, pz + dz, B.Air);
        if (isCorner) {
          put(px + dx, py + 1, pz + dz, B.BasaltHex);
          put(px + dx, py + 2, pz + dz, B.AmberBlock);
        }
      }
    }
    put(px, py + 1, pz, B.StarMonument);
    put(px - 2, py + 1, pz, B.Kiln);
    put(px + 2, py, pz + 2, B.HotSpring);
    put(px + 2, py, pz + 1, B.HotSpring);
    return;
  }

  if (kind === 'pyro_geyser') {
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const inner = Math.abs(dx) <= 1 && Math.abs(dz) <= 1;
        const rim = Math.max(Math.abs(dx), Math.abs(dz)) === 2;
        put(px + dx, py - 1, pz + dz, B.Obsidian);
        put(px + dx, py, pz + dz, inner ? B.Lava : (rim ? B.BasaltHex : B.PyroStone));
        if (rim && (dx === 0 || dz === 0)) put(px + dx, py + 1, pz + dz, B.GlowCrystal);
        else if (Math.abs(dx) === 2 && Math.abs(dz) === 2) put(px + dx, py + 1, pz + dz, B.PyriteOre);
        for (let h = (rim ? 2 : 1); h <= 11; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    return;
  }

  if (kind === 'pyro_watch_bridge') {
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        put(px + dx, py - 1, pz + dz, B.Obsidian);
        put(px + dx, py, pz + dz, B.ObsidianBrick);
        for (let h = 1; h <= 5; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    for (const sx of [-5, 5]) {
      fillFoundation(px + sx, py - 1, pz - 1, B.BasaltHex, 10);
      fillFoundation(px + sx, py - 1, pz + 1, B.BasaltHex, 10);
      for (let h = 1; h <= 3; h++) {
        put(px + sx, py + h, pz - 1, B.BasaltPillar);
        put(px + sx, py + h, pz + 1, B.BasaltPillar);
      }
      put(px + sx, py + 4, pz - 1, B.Lantern);
      put(px + sx, py + 4, pz + 1, B.Lantern);
      put(px + sx, py + 1, pz, B.Air);
    }
    put(px, py + 1, pz - 1, B.AmberBlock);
    put(px, py + 1, pz + 1, B.PyriteOre);
    return;
  }

  if (kind === 'astral_orrery') {
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > 11) continue;
        put(px + dx, py - 1, pz + dz, B.FloatStone);
        put(px + dx, py, pz + dz, d2 <= 4 ? B.AstralStone : B.ObsidianBrick);
        for (let h = 1; h <= 7; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    put(px, py + 1, pz, B.StarMonument);
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const r = Math.hypot(dx, dz);
        if (r >= 3.5 && r <= 4.35) {
          put(px + dx, py + 5, pz + dz, (dx === 0 || dz === 0) ? B.SeaLanternBlock : B.AstralCrystalBlock);
        }
      }
    }
    return;
  }

  if (kind === 'astral_star_pool') {
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > 18) continue;
        const inPool = Math.abs(dx) <= 2 && Math.abs(dz) <= 2;
        put(px + dx, py - 3, pz + dz, B.AstralStone);
        put(px + dx, py - 2, pz + dz, inPool ? (((dx + dz) & 1) === 0 ? B.SeaLanternBlock : B.AstralCrystalBlock) : B.AstralStone);
        put(px + dx, py - 1, pz + dz, inPool ? B.Water : B.AstralStone);
        put(px + dx, py, pz + dz, inPool ? B.Water : B.MyceliumGrass);
        for (let h = 1; h <= 6; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    for (let dy = 1; dy <= 5; dy++) put(px - 3, py + dy, pz - 1, B.StarShroomStem);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) put(px - 3 + dx, py + 6, pz - 1 + dz, B.StarShroomCap);
    }
    put(px + 3, py + 1, pz + 1, B.SkyBlossom);
    put(px + 3, py + 1, pz - 1, B.SkyBlossom);
    return;
  }

  if (kind === 'astral_lev_spire') {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        put(px + dx, py, pz + dz, B.ObsidianBrick);
        for (let h = 1; h <= 11; h++) put(px + dx, py + h, pz + dz, B.Air);
      }
    }
    put(px, py + 1, pz, B.LevitationPad);
    put(px - 2, py + 1, pz, B.PressurePlate);
    put(px + 2, py + 1, pz, B.ResonancePillar);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
          put(px + dx, py + 10, pz + dz, (dx === 0 || dz === 0) ? B.AstraliteOre : B.AstralCrystalBlock);
        }
      }
    }
    put(px, py + 10, pz, B.SeaLanternBlock);
  }
}
