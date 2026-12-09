// 原創多維度核心引擎與三大異界地形生成器（雲穹浮界 Aetheris / 熾核地淵 Pyroclasm / 星淵裂境 Astral Rift；純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, SEA, B, chunkCoord, key, index } from './constants.js';
import { hash, fbm2, noise3, ridged2 } from './noise.js';
import { isSolid } from './blocks.js';
import { generate } from './worldgen.js';
import { stampDimensionStructures } from './structures.js';

export const DIMENSION_IDS = Object.freeze(['overworld', 'aetheris', 'pyroclasm', 'astral_rift']);

export const DIMENSIONS = Object.freeze({
  overworld: Object.freeze({
    id: 'overworld',
    seedSalt: 0,
    height: HEIGHT,
    sea: SEA,
    gravityScale: 1.0,
    hasSun: true,
    skyColor: null,
    aurora: 0.45,
    cloudY: HEIGHT - 16,
    vaporizeWater: false,
    minimapStartY: HEIGHT - 1,
    biomeId: 'plains',
  }),
  aetheris: Object.freeze({
    id: 'aetheris',
    seedSalt: 0x2f1a7b3d,
    height: HEIGHT,
    sea: 0,
    gravityScale: 0.55,
    hasSun: true,
    skyColor: Object.freeze([0.60, 0.85, 0.90]),
    aurora: 0.25,
    cloudY: 18,
    vaporizeWater: false,
    minimapStartY: HEIGHT - 1,
    biomeId: 'wind_spires',
  }),
  pyroclasm: Object.freeze({
    id: 'pyroclasm',
    seedSalt: 0x6b41c895,
    height: 128,
    sea: 42,
    gravityScale: 1.0,
    hasSun: false,
    skyColor: Object.freeze([0.22, 0.08, 0.06]),
    aurora: 0.0,
    cloudY: -999,
    vaporizeWater: true,
    minimapStartY: 112,
    biomeId: 'badlands',
  }),
  astral_rift: Object.freeze({
    id: 'astral_rift',
    seedSalt: 0x9e74b521,
    height: HEIGHT,
    sea: 0,
    gravityScale: 0.68,
    hasSun: false,
    skyColor: Object.freeze([0.05, 0.07, 0.16]),
    aurora: 1.0,
    cloudY: -999,
    vaporizeWater: false,
    minimapStartY: HEIGHT - 1,
    biomeId: 'luminescent_mycelia',
  }),
});

export function getDimension(dimId) {
  return DIMENSIONS[dimId] ?? DIMENSIONS.overworld;
}

function generateAetheris(cx, cz, baseSeed) {
  const s = (baseSeed ^ DIMENSIONS.aetheris.seedSalt) >>> 0;
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  const ox = cx * SIZE, oz = cz * SIZE;

  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const wx = ox + x, wz = oz + z;
      const distCenter = Math.hypot(wx, wz);
      const centerBonus = distCenter < 26 ? (1 - distCenter / 26) * 0.24 : 0;
      const island = fbm2(wx, wz, s ^ 0x11a1, 95, 3) + centerBonus;
      const subIsland = fbm2(wx, wz, s ^ 0x22b2, 58, 2);
      const archVal = ridged2(wx, wz, s ^ 0x7a11, 74, 2);

      if (island > 0.43) {
        const lift = island - 0.43;
        const top = Math.min(156, Math.floor(82 + lift * 90 + fbm2(wx, wz, s ^ 0x33c3, 28, 2) * 12));
        const bot = Math.max(24, Math.floor(80 - lift * 72 - Math.abs(fbm2(wx, wz, s ^ 0x44d4, 18, 2) - 0.5) * 26));
        const hasSpring = lift > 0.18 && fbm2(wx, wz, s ^ 0x55e5, 22, 2) > 0.74;
        for (let y = bot; y <= top; y++) {
          let b = B.AetherStone;
          if (y === top) b = hasSpring ? B.Water : B.AetherGrass;
          else if (y >= top - 2 && hasSpring) b = B.AetherStone;
          else if (y <= bot + 2 && hash(wx, wz, s ^ y) > 0.72) b = B.FloatStone;
          else if (noise3(wx, y, wz, s ^ 0x66f6, 4.6) > 0.815) b = B.AetheriumOre;
          blocks[index(x, y, z)] = b;
        }
        // 島內水晶晶洞（深厚浮島內部挖出晶洞並鑲嵌發光晶石與秘銀礦）
        if (lift > 0.22 && top - bot >= 14) {
          for (let y = bot + 4; y <= top - 5; y++) {
            const cav = noise3(wx, y, wz, s ^ 0x6c11, 5.4);
            if (cav > 0.72) {
              blocks[index(x, y, z)] = B.Air;
              if (y === bot + 4 && hash(wx, wz, s ^ (y * 19)) > 0.62) {
                blocks[index(x, y - 1, z)] = B.GlowCrystal;
              }
            } else if (cav > 0.67 && blocks[index(x, y, z)] === B.AetherStone) {
              blocks[index(x, y, z)] = hash(wx, wz, s ^ (y * 31)) > 0.55 ? B.AetheriumOre : B.GlowCrystal;
            }
          }
        }
        // 天穹瀑流（泉源邊緣垂落雲海飛瀑）
        if (hasSpring && lift < 0.23 && top - bot >= 4 && hash(wx, wz, s ^ 0x5a77) > 0.86) {
          for (let y = Math.max(18, bot - 6); y < top; y++) {
            blocks[index(x, y, z)] = B.Water;
          }
        }
        // 雲穹星花與山野晶花草甸
        if (!hasSpring && top < HEIGHT - 6 && blocks[index(x, top, z)] === B.AetherGrass && blocks[index(x, top + 1, z)] === B.Air) {
          const fl = hash(wx, wz, s ^ 0xaa11);
          if (fl > 0.935) blocks[index(x, top + 1, z)] = fl > 0.962 ? B.SkyBlossom : B.WildFlower;
        }
        // 點綴天穹櫻木／樺木樹叢
        const tr = hash(wx, wz, s ^ 0x7711);
        if (!hasSpring && tr > 0.985 && top < HEIGHT - 12 && x >= 2 && x < SIZE - 2 && z >= 2 && z < SIZE - 2) {
          const isCherry = hash(wx, wz, s ^ 0x8822) > 0.48;
          const logB = isCherry ? B.CherryLog : B.BirchLog;
          const leafB = isCherry ? B.CherryLeaves : B.BirchLeaves;
          const th = 4 + Math.floor(hash(wx, wz, s ^ 0x9933) * 3);
          for (let dy = 1; dy <= th; dy++) blocks[index(x, top + dy, z)] = logB;
          for (let dy = th - 1; dy <= th + 1; dy++) {
            const rad = dy === th + 1 ? 1 : 2;
            for (let dz = -rad; dz <= rad; dz++) {
              for (let dx = -rad; dx <= rad; dx++) {
                if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && blocks[index(x + dx, top + dy, z + dz)] === B.Air) {
                  blocks[index(x + dx, top + dy, z + dz)] = leafB;
                }
              }
            }
          }
        }
      } else if (subIsland <= 0.58 && archVal > 0.855) {
        // 風蝕磁晶石拱橋跨越島隙
        const ay = 95 + Math.round(Math.sin((wx * 0.11 + wz * 0.09)) * 9);
        for (let dy = -1; dy <= 1; dy++) {
          blocks[index(x, ay + dy, z)] = dy === 1 ? B.AetherStone : B.FloatStone;
        }
      }

      if (subIsland > 0.58) {
        const sy = Math.min(144, 114 + Math.floor((subIsland - 0.58) * 65));
        const sb = Math.max(92, sy - Math.floor(2 + (subIsland - 0.58) * 28));
        for (let y = sb; y <= sy; y++) {
          if (blocks[index(x, y, z)] === B.Air) {
            blocks[index(x, y, z)] = y === sy ? B.AetherGrass : B.FloatStone;
          }
        }
        if (sy < HEIGHT - 4 && blocks[index(x, sy + 1, z)] === B.Air && hash(wx, wz, s ^ 0xaa29) > 0.94) {
          blocks[index(x, sy + 1, z)] = B.SkyBlossom;
        }
      }
    }
  }

  const { chests, bossAltars } = stampDimensionStructures('aetheris', cx, cz, baseSeed, blocks);
  return { cx, cz, blocks, chests, bossAltars };
}

function generatePyroclasm(cx, cz, baseSeed) {
  const s = (baseSeed ^ DIMENSIONS.pyroclasm.seedSalt) >>> 0;
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  const ox = cx * SIZE, oz = cz * SIZE;
  const maxY = 127;
  const lavaSea = 42;

  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const wx = ox + x, wz = oz + z;
      const floorN = fbm2(wx, wz, s ^ 0x5511, 82, 3);
      const ridgeN = ridged2(wx, wz, s ^ 0x6622, 60, 2);
      const floorH = Math.max(26, Math.min(82, Math.floor(32 + floorN * 34 + ridgeN * 20)));
      const ceilH = Math.max(floorH + 14, Math.min(122, Math.floor(118 - fbm2(wx, wz, s ^ 0x7733, 72, 3) * 24)));
      const isPillar = ridged2(wx, wz, s ^ 0x8844, 52, 2) > 0.80 && Math.hypot(wx, wz) > 12;
      const isBridge = floorH <= lavaSea && ridged2(wx, wz, s ^ 0x9b21, 94, 2) > 0.885;
      const alcoveVal = floorH >= 58 && floorH <= 78 ? fbm2(wx, wz, s ^ 0x5d11, 30, 2) : 0;

      for (let y = 0; y <= maxY; y++) {
        let b = B.Air;
        if (y === 0 || y === maxY) {
          b = B.Bedrock;
        } else if (isPillar) {
          b = noise3(wx, y, wz, s ^ 0x1010, 7) > 0.72 ? B.Obsidian : B.BasaltHex;
        } else if (y <= floorH || y >= ceilH) {
          b = y <= 36 && noise3(wx, y, wz, s ^ 0x2020, 6) > 0.65 ? B.DeepSlate : B.PyroStone;
          if (y === floorH && floorH > lavaSea && hash(wx, wz, s ^ 0x3030) > 0.97) b = B.GlowCrystal;
          else if (noise3(wx, y, wz, s ^ 0x4040, 4.4) > 0.815) b = B.PyriteOre;
          else if (noise3(wx, y, wz, s ^ 0x5050, 4.8) > 0.845) b = B.GoldOre;
        } else if (y <= lavaSea) {
          b = B.Lava;
        }
        blocks[index(x, y, z)] = b;
      }

      // 地熱溫泉壁龕（y = 58..78 高地黑曜石鑲邊溫泉池）
      if (!isPillar && alcoveVal > 0.68) {
        if (alcoveVal > 0.725) {
          blocks[index(x, floorH - 1, z)] = B.Obsidian;
          blocks[index(x, floorH, z)] = B.HotSpring;
        } else {
          blocks[index(x, floorH, z)] = B.Obsidian;
        }
      }

      // 跨越熔岩海的黑曜石拱橋
      if (isBridge && !isPillar) {
        const by = lavaSea + 3 + Math.floor(Math.sin((wx + wz) * 0.14) * 1.5);
        blocks[index(x, by - 1, z)] = B.BasaltHex;
        blocks[index(x, by, z)] = hash(wx, wz, s ^ 0x9b99) > 0.45 ? B.ObsidianBrick : B.Obsidian;
        for (let h = 1; h <= 4 && by + h < ceilH; h++) blocks[index(x, by + h, z)] = B.Air;
      }

      // 洞頂鐘乳石柱與熔岩瀑布
      const stal = hash(wx, wz, s ^ 0x3b11);
      if (!isPillar && ceilH > lavaSea + 26 && stal > 0.962) {
        const len = 3 + Math.floor(hash(wx, wz, s ^ 0x3b22) * 4);
        for (let dy = 1; dy <= len; dy++) {
          blocks[index(x, ceilH - dy, z)] = dy === len ? B.PyroStone : B.BasaltHex;
        }
        if (stal > 0.991 && Math.hypot(wx, wz) > 20) {
          for (let y = lavaSea + 1; y < ceilH - len; y++) {
            if (blocks[index(x, y, z)] === B.Air) blocks[index(x, y, z)] = B.Lava;
          }
        }
      }
    }
  }

  const { chests, bossAltars } = stampDimensionStructures('pyroclasm', cx, cz, baseSeed, blocks);
  return { cx, cz, blocks, chests, bossAltars };
}

function generateAstralRift(cx, cz, baseSeed) {
  const s = (baseSeed ^ DIMENSIONS.astral_rift.seedSalt) >>> 0;
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  const ox = cx * SIZE, oz = cz * SIZE;

  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const wx = ox + x, wz = oz + z;
      const dist = Math.hypot(wx, wz);
      const sanctum = dist < 18 ? (1 - dist / 18) * 0.35 : 0;
      const shard = fbm2(wx, wz, s ^ 0x99a1, 76, 3) + sanctum;
      const arc = ridged2(wx, wz, s ^ 0x88b2, 108, 2);
      const myceliaZone = fbm2(wx, wz, s ^ 0x4e11, 56, 2);
      const monoBridge = ridged2(wx, wz, s ^ 0x8d11, 86, 2);

      if (shard > 0.44 || arc > 0.66) {
        const lift = Math.max(shard - 0.44, (arc - 0.66) * 0.8);
        const top = Math.min(144, Math.floor(84 + lift * 68));
        const bot = Math.max(46, Math.floor(82 - lift * 52 - hash(wx, wz, s ^ 0x1337) * 8));
        for (let y = bot; y <= top; y++) {
          let b = B.AstralStone;
          if (y === top) {
            if (hash(wx, wz, s ^ 0x2448) > 0.95) b = B.GlowCrystal;
            else if (myceliaZone > 0.50) b = B.MyceliumGrass;
          } else if (y <= bot + 1) b = B.FloatStone;
          else if (noise3(wx, y, wz, s ^ 0x3559, 4.4) > 0.825) b = B.AstraliteOre;
          blocks[index(x, y, z)] = b;
        }

        // 星螢菌毯島：巨型星螢蕈叢與晶花
        if (blocks[index(x, top, z)] === B.MyceliumGrass && top < HEIGHT - 10) {
          const sr = hash(wx, wz, s ^ 0x4e77);
          if (sr > 0.978 && x >= 2 && x < SIZE - 2 && z >= 2 && z < SIZE - 2) {
            const sh = 3 + Math.floor(hash(wx, wz, s ^ 0x4e88) * 3);
            for (let dy = 1; dy <= sh; dy++) blocks[index(x, top + dy, z)] = B.StarShroomStem;
            for (let dz = -1; dz <= 1; dz++) {
              for (let dx = -1; dx <= 1; dx++) {
                if (blocks[index(x + dx, top + sh + 1, z + dz)] === B.Air) {
                  blocks[index(x + dx, top + sh + 1, z + dz)] = B.StarShroomCap;
                }
              }
            }
          } else if (sr > 0.925 && blocks[index(x, top + 1, z)] === B.Air) {
            blocks[index(x, top + 1, z)] = sr > 0.95 ? B.SkyBlossom : B.WildFlower;
          }
        } else if (blocks[index(x, top, z)] === B.AstralStone && top < HEIGHT - 8) {
          // 共鳴晶柱祭壇尖碑點綴
          const shrine = hash(wx, wz, s ^ 0x7e22);
          if (shrine > 0.992) {
            blocks[index(x, top + 1, z)] = B.AstralCrystalBlock;
            blocks[index(x, top + 2, z)] = B.ResonancePillar;
            blocks[index(x, top + 3, z)] = B.SeaLanternBlock;
          }
        }
      } else if (monoBridge > 0.875) {
        // 碎裂黑曜石／星淵晶柱浮空斷橋
        const gap = hash(wx, wz, s ^ 0x8d55);
        if (gap > 0.22) {
          const by = 88 + Math.round(Math.sin(wx * 0.15 - wz * 0.12) * 3);
          blocks[index(x, by, z)] = gap > 0.82 ? B.AstralCrystalBlock : B.ObsidianBrick;
          if (gap > 0.93) blocks[index(x, by + 1, z)] = B.SeaLanternBlock;
        }
      }
    }
  }

  const { chests, bossAltars } = stampDimensionStructures('astral_rift', cx, cz, baseSeed, blocks);
  return { cx, cz, blocks, chests, bossAltars };
}

export function generateDimensionChunk(dimId, cx, cz, seed) {
  if (!dimId || dimId === 'overworld') return generate(cx, cz, seed);
  if (dimId === 'aetheris') return generateAetheris(cx, cz, seed);
  if (dimId === 'pyroclasm') return generatePyroclasm(cx, cz, seed);
  if (dimId === 'astral_rift') return generateAstralRift(cx, cz, seed);
  return generate(cx, cz, seed);
}

export function findSafeDimLanding(world, dimId, targetX = 0, targetZ = 0) {
  const dim = getDimension(dimId);
  let wx = Math.floor(targetX);
  let wz = Math.floor(targetZ);

  const loY = dimId === 'pyroclasm' ? 43 : dimId === 'overworld' ? SEA + 1 : 40;
  const hiY = Math.min(dim.height - 6, HEIGHT - 6);
  const scanColumn = (sx, sz) => {
    const cx = chunkCoord(sx), cz = chunkCoord(sz), ck = key(cx, cz);
    const wasLoaded = world.chunks.has(ck);
    if (!wasLoaded) world.load(cx, cz);
    for (let y = hiY; y >= loY; y--) {
      const ground = world.get(sx, y, sz);
      const a1 = world.get(sx, y + 1, sz);
      const a2 = world.get(sx, y + 2, sz);
      if (isSolid(ground) && ground !== B.Lava && ground !== B.Water && a1 === B.Air && a2 === B.Air) {
        return y;
      }
    }
    if (!wasLoaded) world.unload(cx, cz);
    return -1;
  };

  let safeY = scanColumn(wx, wz);
  if (safeY < 0 && (dimId === 'aetheris' || dimId === 'astral_rift')) {
    const offsets = [];
    for (let dz = -16; dz <= 16; dz += 4) {
      for (let dx = -16; dx <= 16; dx += 4) {
        if (dx !== 0 || dz !== 0) offsets.push([dx, dz, dx * dx + dz * dz]);
      }
    }
    offsets.sort((a, b) => a[2] - b[2]);
    for (const [dx, dz] of offsets) {
      const found = scanColumn(wx + dx, wz + dz);
      if (found >= 0) {
        wx += dx;
        wz += dz;
        safeY = found;
        break;
      }
    }
  }

  let builtPad = false;
  if (safeY < 0) {
    safeY = dimId === 'pyroclasm' ? 48 : dimId === 'overworld' ? SEA + 8 : 84;
    const padBlk = dimId === 'aetheris'
      ? B.AetherStone
      : dimId === 'pyroclasm'
        ? B.Obsidian
        : dimId === 'astral_rift'
          ? B.AstralStone
          : B.Stone;
    const rad = dimId === 'aetheris' || dimId === 'astral_rift' ? 2 : 1;
    for (let dz = -rad; dz <= rad; dz++) {
      for (let dx = -rad; dx <= rad; dx++) {
        world.load(chunkCoord(wx + dx), chunkCoord(wz + dz));
        world.set(wx + dx, safeY, wz + dz, padBlk);
        for (let h = 1; h <= 3; h++) world.set(wx + dx, safeY + h, wz + dz, B.Air);
        if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) {
          world.set(wx + dx, safeY + 1, wz + dz, B.Lantern);
        }
      }
    }
    builtPad = true;
  }

  // 在非主世界異界確保傳送門旁永遠設有回程星門方塊（不覆寫既有）
  if (dimId !== 'overworld') {
    let hasPortalNear = false;
    for (let dz = -3; dz <= 3 && !hasPortalNear; dz++) {
      for (let dx = -3; dx <= 3 && !hasPortalNear; dx++) {
        for (let dy = 0; dy <= 2; dy++) {
          if (world.get(wx + dx, safeY + dy, wz + dz) === B.DimensionPortal) {
            hasPortalNear = true;
            break;
          }
        }
      }
    }
    if (!hasPortalNear) {
      world.load(chunkCoord(wx + 2), chunkCoord(wz));
      if (!isSolid(world.get(wx + 2, safeY, wz))) {
        world.set(wx + 2, safeY, wz, dimId === 'pyroclasm' ? B.Obsidian : dimId === 'aetheris' ? B.AetherStone : B.AstralStone);
      }
      world.set(wx + 2, safeY + 1, wz, B.DimensionPortal);
      world.set(wx + 2, safeY + 2, wz, B.Air);
    }
  }

  return { x: wx + 0.5, y: safeY + 1, z: wz + 0.5, builtPad };
}
