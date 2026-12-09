// 跨區塊程序化遺跡與地下試煉地城生成器（12×12 Region Grid＋邊界裁剪無縫拼接；純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, SEA, B, index } from './constants.js';
import { hash } from './noise.js';
import { generateChestLoot } from './loot.js';

export const REGION_CHUNKS = 12;
export const DIM_REGION_CHUNKS = 14;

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

export function findNearestStructure(px, pz, seed, sampleColFn) {
  const regionW = SIZE * REGION_CHUNKS;
  const rx0 = Math.floor(px / regionW);
  const rz0 = Math.floor(pz / regionW);
  let best = null;
  for (let drz = -1; drz <= 1; drz++) {
    for (let drx = -1; drx <= 1; drx++) {
      const a = getRegionAnchor(rx0 + drx, rz0 + drz, seed, sampleColFn);
      const candidates = [{ type: 'underground_dungeon', x: a.dungeonX, y: a.dungeonY + 1, z: a.dungeonZ }];
      if (isSurfaceValid(a)) {
        candidates.push({ type: a.surfaceKind, x: a.ax, y: a.ay + 1, z: a.az });
      }
      for (const c of candidates) {
        const dist = Math.hypot(c.x - px, c.z - pz);
        if (!best || dist < best.dist) {
          best = { ...c, dist: Math.round(dist) };
        }
      }
    }
  }
  return best;
}

export function findNearestBossAltar(px, pz, dimId, seed, sampleColFn) {
  if (dimId === 'overworld') {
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

  // 3. 主世界 Boss 競技場（位於區域末梢 (11,11)，含 Sacred Grove / Sunken Astrolabe 與地下 Trial Dungeon 晶王廳）
  const dxB = Math.abs(ox + 8 - anchor.bx);
  const dzB = Math.abs(oz + 8 - anchor.bz);
  if (dxB <= 7 && dzB <= 7) {
    const { bx, by, bz, bossKind } = anchor;
    if (bossKind === 'abyssal_leviathan' && by < SEA - 4) {
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 28) continue;
          put(bx + dx, by, bz + dz, d2 > 16 ? B.DeepSlate : B.ObsidianBrick);
          fillFoundation(bx + dx, by, bz + dz, B.DeepSlate, 5);
          if ((Math.abs(dx) === 3 && dx !== 0 && dz === 0) || (Math.abs(dz) === 3 && dz !== 0 && dx === 0)) {
            for (let p = 1; p <= 4; p++) put(bx + dx, by + p, bz + dz, B.BasaltPillar);
            put(bx + dx, by + 5, bz + dz, B.SeaLanternBlock);
          }
        }
      }
      put(bx, by + 1, bz, B.BossAltar);
      chests.push({ x: bx, y: by + 1, z: bz, type: 'boss_altar', bossId: 'abyssal_leviathan' });
    } else if (by >= SEA + 3 && by < HEIGHT - 20) {
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 28) continue;
          put(bx + dx, by, bz + dz, d2 < 9 ? B.Planks : B.Grass);
          fillFoundation(bx + dx, by, bz + dz, B.Dirt, 6);
          for (let h = 1; h <= 5; h++) put(bx + dx, by + h, bz + dz, B.Air);
          if (Math.abs(dx) === 3 && Math.abs(dz) === 3) {
            for (let p = 1; p <= 4; p++) put(bx + dx, by + p, bz + dz, B.Log);
            put(bx + dx, by + 5, bz + dz, B.GlowCrystal);
          } else if (d2 >= 16 && d2 <= 21 && ((dx + dz) & 3) === 0) {
            put(bx + dx, by + 1, bz + dz, B.WildFlower);
          }
        }
      }
      put(bx, by + 1, bz, B.BossAltar);
      chests.push({ x: bx, y: by + 1, z: bz, type: 'boss_altar', bossId: 'sylvan_heartwarden' });
    }

    // 地底 Trial Dungeon Boss Chamber（晶王廳 y = 18）
    const cy = 18;
    for (let dz = -5; dz <= 5; dz++) {
      for (let dx = -5; dx <= 5; dx++) {
        const wall = Math.abs(dx) === 5 || Math.abs(dz) === 5;
        for (let dy = 0; dy <= 5; dy++) {
          put(bx + dx, cy + dy, bz + dz, (dy === 0 || dy === 5 || wall) ? B.DeepSlate : B.Air);
        }
      }
    }
    put(bx - 3, cy + 2, bz - 3, B.GlowCrystal);
    put(bx + 3, cy + 2, bz + 3, B.GlowCrystal);
    put(bx, cy + 1, bz, B.BossAltar);
    chests.push({ x: bx, y: cy + 1, z: bz, type: 'boss_altar', bossId: 'crystal_monarch' });
  }

  return chests;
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

    // 2. 雲穹風主競技場（BossAltar）
    if (Math.abs(ox + 8 - bx) <= 20 && Math.abs(oz + 8 - bz) <= 20) {
      const by = 102;
      for (let dz = -7; dz <= 7; dz++) {
        for (let dx = -7; dx <= 7; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 50) continue;
          put(bx + dx, by, bz + dz, d2 > 36 ? B.FloatStone : B.AetherStone);
          for (let h = 1; h <= 7; h++) put(bx + dx, by + h, bz + dz, B.Air);
          if (d2 >= 36 && d2 <= 45 && (Math.abs(dx) === 5 || Math.abs(dz) === 5)) {
            for (let p = 1; p <= 4; p++) put(bx + dx, by + p, bz + dz, B.BasaltPillar);
            put(bx + dx, by + 5, bz + dz, B.GlowCrystal);
          }
        }
      }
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

    // 2. 黑曜鍛庫競技場（Obsidian + HotSpring 冷卻槽 + BossAltar）
    if (Math.abs(ox + 8 - bx) <= 20 && Math.abs(oz + 8 - bz) <= 20) {
      const by = 52;
      for (let dz = -7; dz <= 7; dz++) {
        for (let dx = -7; dx <= 7; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 50) continue;
          const isHotPool = Math.abs(dx) >= 4 && Math.abs(dx) <= 5 && Math.abs(dz) >= 4 && Math.abs(dz) <= 5;
          put(bx + dx, by - 1, bz + dz, B.Obsidian);
          put(bx + dx, by, bz + dz, isHotPool ? B.HotSpring : B.ObsidianBrick);
          for (let h = 1; h <= 7; h++) put(bx + dx, by + h, bz + dz, B.Air);
          if (Math.abs(dx) === 6 && Math.abs(dz) === 0 || Math.abs(dz) === 6 && Math.abs(dx) === 0) {
            for (let p = 1; p <= 4; p++) put(bx + dx, by + p, bz + dz, B.BasaltPillar);
            put(bx + dx, by + 5, bz + dz, B.Lantern);
          }
        }
      }
      addAltar(bx, by + 1, bz, (Math.abs(rx + rz) & 1) ? 'obsidian_colossus' : 'ignis_forge_lord');
    }
  } else if (dimId === 'astral_rift') {
    // 星淵樞紐神殿：中央平台 (BossAltar + 1 Chest + StarMonument) + 3 座懸浮共鳴錨塔
    if (Math.abs(ox + 8 - ax) <= 24 && Math.abs(oz + 8 - az) <= 24) {
      const ay = 90;
      for (let dz = -6; dz <= 6; dz++) {
        for (let dx = -6; dx <= 6; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 38) continue;
          put(ax + dx, ay, az + dz, d2 > 24 ? B.ObsidianBrick : B.AstralStone);
          for (let h = 1; h <= 7; h++) put(ax + dx, ay + h, az + dz, B.Air);
        }
      }
      put(ax, ay + 1, az - 4, B.StarMonument);
      addAltar(ax, ay + 1, az, 'astral_weaver');
      addChest(ax + 3, ay + 1, az + 2, 4, 'luminescent_mycelia');

      // 3 座外圍漂浮共鳴錨塔（需滑翔翼或鉤索登頂）
      const anchors = [[11, 0], [-11, 6], [-11, -6]];
      for (const [adx, adz] of anchors) {
        const tx = ax + adx, tz = az + adz, ty = ay + 6;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            put(tx + dx, ty, tz + dz, B.ObsidianBrick);
            for (let h = 1; h <= 4; h++) put(tx + dx, ty + h, tz + dz, B.Air);
          }
        }
        put(tx, ty + 1, tz, B.AstralCrystalBlock);
        put(tx, ty + 2, tz, B.ResonancePillar);
        put(tx, ty + 3, tz, B.SeaLanternBlock);
      }
    }
  }

  return { chests, bossAltars };
}
