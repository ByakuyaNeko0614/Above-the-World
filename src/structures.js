// 跨區塊程序化遺跡與地下試煉地城生成器（12×12 Region Grid＋邊界裁剪無縫拼接；純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, SEA, B, index } from './constants.js';
import { hash } from './noise.js';
import { generateChestLoot } from './loot.js';

export const REGION_CHUNKS = 12;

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

  return {
    ax,
    ay: col.h,
    az,
    biome: col.biome,
    surfaceKind,
    dungeonX: ax + (h > 0.5 ? 24 : -24),
    dungeonY: 16,
    dungeonZ: az + (h > 0.5 ? -24 : 24),
  };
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

  const addChest = (wx, wy, wz, tier, biome) => {
    if (wy <= 0 || wy >= HEIGHT - 1) return;
    if (wx < ox || wx >= ox + SIZE || wz < oz || wz >= oz + SIZE) return;
    put(wx, wy, wz, B.Chest);
    chests.push({ x: wx, y: wy, z: wz, slots: generateChestLoot(tier, biome, seed, wx, wy, wz) });
  };

  const anchor = getRegionAnchor(rx, rz, seed, sampleColFn);

  // 1. 地上／海底遺跡
  const dxA = Math.abs(ox + 8 - anchor.ax);
  const dzA = Math.abs(oz + 8 - anchor.az);
  if (dxA <= 20 && dzA <= 20) {
    const { ax, ay, az, biome, surfaceKind } = anchor;

    if (surfaceKind === 'star_observatory' && ay >= SEA + 5 && ay < HEIGHT - 16) {
      for (let dz = -5; dz <= 5; dz++) {
        for (let dx = -5; dx <= 5; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 26) continue;
          put(ax + dx, ay, az + dz, d2 < 6 ? B.DeepSlate : B.Cobblestone);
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
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          put(ax + dx, ay, az + dz, B.DeepSlate);
          const edge = Math.abs(dx) === 3 || Math.abs(dz) === 3;
          for (let h = 1; h <= 12; h++) {
            if (h === 12) {
              put(ax + dx, ay + h, az + dz, B.Cobblestone);
            } else if (edge) {
              const gap = (h === 1 || h === 2) && dx === 0 && dz === 3;
              const arrowSlit = (h === 5 || h === 9) && dx === 0;
              put(ax + dx, ay + h, az + dz, gap || arrowSlit ? B.Air : (Math.abs(dx) === 3 && Math.abs(dz) === 3 ? B.BasaltPillar : B.Cobblestone));
            } else {
              put(ax + dx, ay + h, az + dz, h === 6 ? B.Planks : B.Air);
            }
          }
        }
      }
      put(ax, ay + 13, az, B.Windmill);
      put(ax + 2, ay + 13, az + 2, B.Lantern);
      addChest(ax, ay + 7, az, 3, biome);
    } else if (surfaceKind === 'sunken_astrolabe' && ay < SEA - 5) {
      for (let dz = -4; dz <= 4; dz++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d2 = dx * dx + dz * dz;
          if (d2 > 18) continue;
          put(ax + dx, ay, az + dz, B.DeepSlate);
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

  // 2. 地下多房試煉迷宮地城（y = 16）
  const dxD = Math.abs(ox + 8 - anchor.dungeonX);
  const dzD = Math.abs(oz + 8 - anchor.dungeonZ);
  if (dxD <= 18 && dzD <= 18) {
    const { dungeonX, dungeonY, dungeonZ, biome } = anchor;
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const wall = Math.abs(dx) === 4 || Math.abs(dz) === 4;
        for (let dy = 0; dy <= 5; dy++) {
          if (dy === 0 || dy === 5 || wall) {
            put(dungeonX + dx, dungeonY + dy, dungeonZ + dz, B.DeepSlate);
          } else {
            put(dungeonX + dx, dungeonY + dy, dungeonZ + dz, B.Air);
          }
        }
      }
    }
    put(dungeonX - 3, dungeonY + 2, dungeonZ - 3, B.GlowCrystal);
    put(dungeonX + 3, dungeonY + 2, dungeonZ - 3, B.GlowCrystal);
    put(dungeonX, dungeonY + 1, dungeonZ, B.ResonanceAltar);
    addChest(dungeonX, dungeonY + 1, dungeonZ - 2, 4, biome);
  }

  return chests;
}
