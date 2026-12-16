// 地形生成 v4（gen: 4）：21 種生態域、奇幻地景、跨區塊遺跡與深層礦脈（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, SEA, B, chunkCoord, index } from './constants.js';
import { hash, fbm2, noise3, ridged2 } from './noise.js';
import { isSolid } from './blocks.js';
import { stampStructures } from './structures.js';

const LOG_BLOCKS = new Set([B.Log, B.SpruceLog, B.JungleLog, B.BirchLog, B.CherryLog, B.StarShroomStem, B.CrimsonBamboo, B.AmberLog]);

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function sampleColumn(x, z, s) {
  const temp = smoothstep(0.22, 0.78, fbm2(x, z, s ^ 0x2468, 420, 3));
  const moist = smoothstep(0.22, 0.78, fbm2(x, z, s ^ 0x3579, 420, 3));
  const weird = smoothstep(0.22, 0.78, fbm2(x, z, s ^ 0x7bc3, 360, 3));

  const cont = fbm2(x, z, s ^ 0x1357, 280, 3);
  const ridge = ridged2(x, z, s ^ 0x468a, 160, 3);
  const detail = fbm2(x, z, s ^ 0x579b, 48, 3);
  const riverDist = Math.abs(fbm2(x, z, s ^ 0x6a09, 240, 3) - 0.5);

  // 對比拉伸大陸噪聲：深海 30..48、陡峭海岸架、內陸緩坡
  const shelf = smoothstep(0.35, 0.49, cont);
  const oceanFloor = 30 + Math.min(1, cont / 0.35) * 18;
  const landBase = 66 + Math.max(0, cont - 0.48) * 62;
  let base = oceanFloor + (landBase - oceanFloor) * shelf + detail * (3.5 + 4.5 * shelf);

  if (cont > 0.44 && ridge > 0.54) {
    base += (ridge - 0.54) * 180 * Math.min(1, (cont - 0.44) * 4);
  }

  // 惡地階梯高台（內陸炎熱乾燥區平滑抬升至 95..116 階地）
  if (temp > 0.64 && moist < 0.34 && base > SEA + 3) {
    const mesaMask = smoothstep(0.64, 0.72, temp) * smoothstep(0.34, 0.24, moist) * smoothstep(SEA + 3, SEA + 9, base);
    const mesaRaw = 74 + ridge * 38 + detail * 6;
    const stepH = 4;
    const terraced = Math.floor(mesaRaw / stepH) * stepH + smoothstep(0.7, 1.0, (mesaRaw % stepH) / stepH) * stepH;
    base += (Math.max(base, terraced) - base) * mesaMask;
  }

  // 沼澤濕地（低窪高濕溫帶柔化至 SEA - 1 .. SEA + 4 形成淺水窪）
  if (moist > 0.64 && temp >= 0.32 && temp <= 0.68 && cont < 0.58 && base < SEA + 14 && base >= SEA - 4) {
    const swampMask = (
      smoothstep(0.64, 0.72, moist) *
      smoothstep(0.32, 0.38, temp) *
      smoothstep(0.68, 0.62, temp) *
      smoothstep(0.58, 0.50, cont) *
      smoothstep(SEA + 14, SEA + 8, base)
    );
    const marshTarget = (SEA - 1.5) + fbm2(x, z, s ^ 0x89ab, 24, 2) * 5.5;
    base += (marshTarget - base) * swampMask;
  }

  // 蜿蜒河流：平緩侵蝕至海平面以下 y = 59..62
  if (riverDist < 0.025 && base < SEA + 26) {
    const riverProfile = smoothstep(0.025, 0.012, riverDist);
    const landFade = smoothstep(SEA + 26, SEA + 18, base);
    const riverBed = (SEA - 5) + detail * 3.5;
    const carve = riverProfile * landFade;
    if (base > riverBed) base += (riverBed - base) * carve;
  }

  const h = Math.max(12, Math.min(HEIGHT - 16, Math.floor(base)));

  let biome = 'plains';
  if (h <= SEA - 14) biome = 'deep_ocean';
  else if (h < SEA - 5 && weird > 0.66) biome = 'sunken_ruins';
  else if (h < SEA) biome = 'ocean';
  else if (h <= SEA + 5 && moist > 0.64 && temp >= 0.32 && temp <= 0.68 && cont < 0.58) biome = 'swamp';
  else if (h <= SEA + 5 && temp >= 0.28 && weird > 0.68 && cont < 0.56) biome = 'basalt_prism_coast';
  else if (h <= SEA + 2 && temp >= 0.28 && !(temp > 0.64 && moist < 0.34)) biome = 'beach';
  else if (temp < 0.28) biome = 'taiga';
  else if (temp > 0.64 && moist < 0.34 && h <= 118) biome = 'badlands';
  else if ((h > 104 || (cont > 0.48 && ridge > 0.62)) && weird > 0.62) biome = 'wind_spires';
  else if (h > 104 || (cont > 0.48 && ridge > 0.62)) biome = 'mountain';
  else if (temp > 0.58 && moist < 0.46 && weird > 0.62 && h <= 96) biome = 'glass_salt_flats';
  else if (temp > 0.58 && moist < 0.46) biome = 'desert';
  else if (temp > 0.54 && moist < 0.62) biome = 'savanna';
  else if (temp > 0.52 && moist >= 0.62 && weird > 0.60) biome = 'amber_canopy';
  else if (temp > 0.52 && moist >= 0.62) biome = 'jungle';
  else if (temp >= 0.34 && temp <= 0.58 && moist >= 0.46 && weird < 0.28) biome = 'crimson_bamboo';
  else if (temp >= 0.34 && temp <= 0.56 && moist >= 0.38 && moist <= 0.64 && weird > 0.58 && weird <= 0.72) biome = 'cherry_grove';
  else if (temp >= 0.28 && temp <= 0.58 && weird > 0.72) biome = 'luminescent_mycelia';
  else if (moist > 0.52 && weird <= 0.52) biome = 'birch_forest';
  else if (moist > 0.46) biome = 'forest';

  return { h, biome, temp, moist, cont, ridge, weird, detail };
}

export function elevation(x, z, s) {
  return sampleColumn(x, z, s).h;
}

export function biomeAt(x, z, s) {
  return sampleColumn(x, z, s).biome;
}

function treeChance(x, z, s, biome, h) {
  if (h <= SEA + 1 || h >= HEIGHT - 16) return null;
  const r = hash(x, z, s ^ 0x9e3779b9);
  if (biome === 'jungle' && r > 0.962) return 'jungle';
  if (biome === 'forest' && r > 0.968) return 'oak';
  if (biome === 'birch_forest' && r > 0.970) return 'birch';
  if (biome === 'cherry_grove' && r > 0.974) return 'cherry';
  if (biome === 'taiga' && r > 0.976) return 'spruce';
  if (biome === 'swamp' && r > 0.985) return 'oak';
  if (biome === 'savanna' && r > 0.990) return 'acacia';
  if (biome === 'desert' && r > 0.991) return 'cactus';
  if (biome === 'plains' && r > 0.993) return 'oak';
  if (biome === 'badlands' && r > 0.994) return 'cactus';
  if (biome === 'luminescent_mycelia' && r > 0.972) return 'star_shroom';
  if (biome === 'crimson_bamboo' && r > 0.968) return 'crimson_bamboo';
  if (biome === 'amber_canopy' && r > 0.978 && h < HEIGHT - 28) return 'amber_mega';
  return null;
}

function surfaceBlock(col, wx, y, wz, s) {
  const { h, biome } = col;
  if (biome === 'badlands') {
    if (y >= h - 1 && y <= 76) return B.RedSand;
    if (y >= h - 22) {
      const band = (y + Math.floor(col.detail * 2)) % 7;
      return band === 1 || band === 4 ? B.Sandstone : band === 3 ? B.RedSand : B.Terracotta;
    }
    return B.Stone;
  }
  if (biome === 'desert') return y >= h - 3 ? B.Sand : y >= h - 7 ? B.Sandstone : B.Stone;
  if (biome === 'beach') return y >= h - 2 ? B.Sand : B.Stone;
  if (biome === 'deep_ocean') return y >= h - 2 ? B.Gravel : B.Stone;
  if (biome === 'ocean') {
    if (y >= h - 1 && h >= SEA - 6 && hash(wx, wz, s ^ 0x33cc) > 0.62) return B.Clay;
    return y >= h - 2 ? B.Sand : B.Stone;
  }
  if (biome === 'swamp') {
    if (y >= h - 1 && h <= SEA + 1 && hash(wx, wz, s ^ 0x33cc) > 0.45) return B.Clay;
    return y === h ? B.Grass : y >= h - 3 ? B.Dirt : B.Stone;
  }
  if (biome === 'savanna') return y === h ? B.SavannaGrass : y >= h - 3 ? B.Dirt : B.Stone;
  if (biome === 'mountain') {
    if (y === h && y > 118) return B.Snow;
    if (y >= h - 1 && y <= 98 && hash(wx, wz, s ^ 0x777) > 0.65) return B.Gravel;
    return B.Stone;
  }
  if (biome === 'taiga') return y === h ? B.Snow : y >= h - 3 ? B.Dirt : B.Stone;
  if (biome === 'luminescent_mycelia') return y === h ? B.MyceliumGrass : y >= h - 3 ? B.Dirt : B.Stone;
  if (biome === 'basalt_prism_coast') return y >= h - 4 ? B.BasaltHex : B.Stone;
  if (biome === 'wind_spires') return y === h && y > 122 ? B.Snow : y >= h - 2 ? B.FloatStone : B.Stone;
  if (biome === 'glass_salt_flats') return y >= h - 2 ? B.SaltCrust : y >= h - 5 ? B.Sandstone : B.Stone;
  if (biome === 'sunken_ruins') return y >= h - 2 ? B.DeepSlate : B.Stone;
  return y === h ? B.Grass : y >= h - 3 ? B.Dirt : B.Stone;
}

export function generate(cx, cz, s) {
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT), ox = cx * SIZE, oz = cz * SIZE;
  const cols = new Array(SIZE * SIZE);

  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const wx = ox + x, wz = oz + z;
      const col = sampleColumn(wx, wz, s);
      cols[z * SIZE + x] = col;
      const { h } = col;
      const topY = Math.max(h, SEA);
      const slateTop = 26 + Math.floor(hash(wx, wz, s ^ 0x55aa) * 4);
      const seabedSafe = h <= SEA + 3;
      const cavLimit = seabedSafe ? h - 4 : h - 1;
      let nextSpagY = 3, nextCavY = 5;

      for (let y = 0; y <= topY; y++) {
        let b = B.Air;
        if (y === 0) {
          b = B.Bedrock;
        } else if (y > h) {
          b = (y === SEA && col.temp < 0.28) ? B.Ice : B.Water;
        } else {
          b = surfaceBlock(col, wx, y, wz, s);
          if (b === B.Stone && y <= slateTop) b = B.DeepSlate;
        }

        // 洞穴（不挖穿海底：海平面附近距地表 4 格內不開洞；利用噪聲梯度上界跳過安全區段）
        if (y >= 3 && y <= cavLimit) {
          if (y >= nextSpagY) {
            const n1 = Math.abs(noise3(wx, y, wz, s ^ 0x51a7, 22) - 0.5);
            if (n1 < 0.064) {
              const n2 = Math.abs(noise3(wx, y, wz, s ^ 0x9b31, 22) - 0.5);
              if (n2 < 0.064) b = B.Air;
            } else {
              nextSpagY = y + 1 + Math.floor((n1 - 0.064) / 0.07);
            }
          }
          // 深層拱形洞窟（y = 5..30，邊緣漸變收斂）
          if (b !== B.Air && y >= nextCavY && y <= 30) {
            const edge = Math.min((y - 5) / 4, (30 - y) / 4, 1);
            const cav = noise3(wx, y * 1.4, wz, s ^ 0x7c31, 28);
            if (cav > 0.72 + (1 - edge) * 0.14) b = B.Air;
            else if (cav < 0.72) nextCavY = y + 1 + Math.floor((0.72 - cav) / 0.076);
          }
        }

        // 依高度分帶生成礦脈與礫石
        if ((b === B.Stone || b === B.DeepSlate) && y >= 2) {
          if (y >= 5 && y <= 30 && noise3(wx, y, wz, s ^ 0x6666, 2.7) > 0.922) b = B.GlowCrystal;
          else if (y <= 20 && noise3(wx, y, wz, s ^ 0x5555, 2.6) > 0.928) b = B.DiamondOre;
          else if (y >= 4 && y <= 34 && noise3(wx, y, wz, s ^ 0x4444, 2.8) > 0.916) b = B.GoldOre;
          else if (y >= 6 && y <= 58 && noise3(wx, y, wz, s ^ 0x2222, 3.0) > 0.896) b = B.IronOre;
          else if (y >= 10 && y <= 100 && noise3(wx, y, wz, s ^ 0x1111, 3.2) > 0.880) b = B.CoalOre;
          else if (b === B.Stone && y >= 20 && y <= 76 && noise3(wx, y, wz, s ^ 0x3333, 8.5) > 0.80) b = B.Gravel;
        }

        blocks[index(x, y, z)] = b;
      }
    }
  }

  const colH = (nx, nz) => (nx >= 0 && nx < SIZE && nz >= 0 && nz < SIZE)
    ? cols[nz * SIZE + nx].h
    : sampleColumn(ox + nx, oz + nz, s).h;
  const isFlatPool = (px, pz, curH) =>
    colH(px + 1, pz) >= curH && colH(px - 1, pz) >= curH && colH(px, pz + 1) >= curH && colH(px, pz - 1) >= curH;

  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const wx = ox + x, wz = oz + z;
      const col = cols[z * SIZE + x];
      const { h } = col;

      if (col.biome === 'wind_spires') {
        const skyIsland = fbm2(wx, wz, s ^ 0x9931, 34, 2);
        if (skyIsland > 0.665) {
          const lift = skyIsland - 0.665;
          const iy = Math.min(HEIGHT - 12, Math.max(h + 18, 126 + Math.floor(lift * 28)));
          const thick = Math.max(1, Math.floor(lift * 32));
          for (let dy = -thick; dy <= 0; dy++) {
            const yy = iy + dy;
            if (yy >= 2 && yy < HEIGHT - 1) {
              blocks[index(x, yy, z)] = dy === 0 ? B.AetherGrass : (dy <= -thick + 1 ? B.FloatStone : B.Stone);
            }
          }
          if (lift > 0.11 && iy - thick - 1 >= 3) blocks[index(x, iy - thick - 1, z)] = B.GlowCrystal;
          if (iy + 1 < HEIGHT - 1 && hash(wx, wz, s ^ 0x9941) > 0.94) blocks[index(x, iy + 1, z)] = B.WildFlower;
        }
      } else if (col.biome === 'crimson_bamboo' && h >= SEA + 5) {
        const pool = fbm2(wx, wz, s ^ 0x51c2, 22, 2);
        if (pool > 0.73 && isFlatPool(x, z, h)) {
          blocks[index(x, h, z)] = B.HotSpring;
          blocks[index(x, h - 1, z)] = B.Stone;
        } else if (pool > 0.68 && pool <= 0.73) {
          blocks[index(x, h, z)] = hash(wx, wz, s ^ 0x912) > 0.45 ? B.Cobblestone : B.Stone;
        }
      } else if (col.biome === 'glass_salt_flats' && h >= SEA + 3) {
        const brine = fbm2(wx, wz, s ^ 0x8811, 24, 2);
        if (brine > 0.74 && isFlatPool(x, z, h)) {
          blocks[index(x, h, z)] = B.Water;
          blocks[index(x, h - 1, z)] = B.SaltCrust;
        } else if (hash(wx, wz, s ^ 0x8822) > 0.994 && h + 3 < HEIGHT - 2) {
          blocks[index(x, h + 1, z)] = B.SaltCrust;
          blocks[index(x, h + 2, z)] = B.SaltCrust;
          blocks[index(x, h + 3, z)] = B.Glass;
        }
      } else if (col.biome === 'basalt_prism_coast' && h >= SEA - 1 && h <= SEA + 7) {
        const qx = Math.floor(wx / 2), qz = Math.floor(wz / 2);
        const tierH = Math.floor(hash(qx, qz, s ^ 0x6123) * 4);
        for (let dy = 1; dy <= tierH && h + dy < HEIGHT - 2; dy++) {
          blocks[index(x, h + dy, z)] = B.BasaltHex;
        }
        if (tierH >= 3 && (wx & 1) === 0 && (wz & 1) === 0 && hash(qx, qz, s ^ 0x6199) > 0.72 && h + tierH < HEIGHT - 2) {
          blocks[index(x, h + tierH, z)] = B.GlowCrystal;
        }
      } else if (col.biome === 'sunken_ruins' && h < SEA - 6) {
        const ruinF = fbm2(wx, wz, s ^ 0x7142, 18, 2);
        if (ruinF > 0.76) {
          const rh = ruinF > 0.83 ? 3 : 2;
          for (let dy = 1; dy <= rh && h + dy < SEA - 2; dy++) {
            const topBeacon = dy === rh && hash(wx, wz, s ^ 0x7155) > 0.78;
            blocks[index(x, h + dy, z)] = topBeacon ? B.SeaLanternBlock : ((wx ^ wz) & 1 ? B.BasaltPillar : B.DeepSlate);
          }
        }
      }
    }
  }

  const set = (x, y, z, b) => {
    if (x >= 0 && x < SIZE && z >= 0 && z < SIZE && y < HEIGHT && y >= 1 && (blocks[index(x, y, z)] === B.Air || LOG_BLOCKS.has(b))) {
      blocks[index(x, y, z)] = b;
    }
  };

  const placeCanopy = (cx0, cy0, cz0, layers, leafBlock) => {
    for (const [dy, r] of layers) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) + Math.abs(dz) <= r + 1) set(cx0 + dx, cy0 + dy, cz0 + dz, leafBlock);
        }
      }
    }
  };

  for (let z = -4; z < SIZE + 4; z++) {
    for (let x = -4; x < SIZE + 4; x++) {
      const wx = ox + x, wz = oz + z;
      const inChunk = x >= 0 && x < SIZE && z >= 0 && z < SIZE;
      if (!inChunk && hash(wx, wz, s ^ 0x9e3779b9) <= 0.955) continue;
      const col = inChunk ? cols[z * SIZE + x] : sampleColumn(wx, wz, s);
      const kind = treeChance(wx, wz, s, col.biome, col.h);
      if (!kind) continue;

      const r1 = hash(wx, wz, s ^ 87);
      if (kind === 'cactus') {
        if (x >= 0 && x < SIZE && z >= 0 && z < SIZE) {
          const ground = blocks[index(x, col.h, z)];
          if (ground === B.Sand || ground === B.RedSand) {
            const ch = 2 + Math.floor(r1 * 2);
            for (let y = 1; y <= ch; y++) set(x, col.h + y, z, B.Cactus);
          }
        }
        continue;
      }

      if (kind === 'spruce') {
        const th = 5 + Math.floor(r1 * 3);
        for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.SpruceLog);
        placeCanopy(x, col.h + th, z, [[1, 0], [0, 1], [-1, 2], [-2, 1], [-3, 2]], B.SpruceLeaves);
        continue;
      }

      if (kind === 'jungle') {
        const th = 8 + Math.floor(r1 * 6);
        for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.JungleLog);
        placeCanopy(x, col.h + th, z, [[1, 1], [0, 3], [-1, 3], [-2, 2], [-4, 2], [-5, 2]], B.JungleLeaves);
        continue;
      }

      if (kind === 'birch') {
        const th = 5 + Math.floor(r1 * 3);
        for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.BirchLog);
        placeCanopy(x, col.h + th, z, [[1, 1], [0, 2], [-1, 2], [-2, 2]], B.BirchLeaves);
        continue;
      }

      if (kind === 'cherry') {
        const th = 4 + Math.floor(r1 * 3);
        const dir = Math.floor(hash(wx, wz, s ^ 0x314) * 4);
        const lx = dir === 0 ? 1 : dir === 1 ? -1 : 0;
        const lz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
        for (let y = 1; y < th; y++) set(x, col.h + y, z, B.CherryLog);
        set(x + lx, col.h + th - 1, z + lz, B.CherryLog);
        set(x + lx, col.h + th, z + lz, B.CherryLog);
        set(x - lx, col.h + th - 1, z - lz, B.CherryLog);
        placeCanopy(x + lx, col.h + th, z + lz, [[1, 2], [0, 3], [-1, 2]], B.CherryLeaves);
        continue;
      }

      if (kind === 'acacia') {
        const th = 4 + Math.floor(r1 * 2);
        const dir = Math.floor(hash(wx, wz, s ^ 0x517) * 4);
        const lx = dir === 0 ? 1 : dir === 1 ? -1 : 0;
        const lz = dir === 2 ? 1 : dir === 3 ? -1 : 0;
        for (let y = 1; y <= th - 2; y++) set(x, col.h + y, z, B.Log);
        set(x + lx, col.h + th - 1, z + lz, B.Log);
        set(x + lx, col.h + th, z + lz, B.Log);
        placeCanopy(x + lx, col.h + th, z + lz, [[1, 2], [0, 3]], B.Leaves);
        continue;
      }

      if (kind === 'star_shroom') {
        const th = 5 + Math.floor(r1 * 4);
        for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.StarShroomStem);
        placeCanopy(x, col.h + th + 2, z, [[0, 1]], B.StarShroomCap);
        placeCanopy(x, col.h + th + 1, z, [[0, 2]], B.StarShroomCap);
        for (let dz = -3; dz <= 3; dz++) {
          for (let dx = -3; dx <= 3; dx++) {
            const d2 = dx * dx + dz * dz;
            if (d2 >= 4 && d2 <= 10) set(x + dx, col.h + th, z + dz, B.StarShroomCap);
          }
        }
        continue;
      }

      if (kind === 'crimson_bamboo') {
        const th = 9 + Math.floor(r1 * 7);
        for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.CrimsonBamboo);
        placeCanopy(x, col.h + th, z, [[1, 0], [0, 1], [-1, 1]], B.CrimsonLeaves);
        continue;
      }

      if (kind === 'amber_mega') {
        const th = 14 + Math.floor(r1 * 8);
        const midY = Math.floor(th * 0.55);
        for (let y = 0; y <= th; y++) {
          for (const [ox0, oz0] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const isHeart = y >= midY - 1 && y <= midY + 1 && ox0 === 0 && oz0 === 0 && hash(wx, wz, s ^ 0x421) > 0.35;
            set(x + ox0, col.h + y, z + oz0, isHeart ? B.AmberBlock : B.AmberLog);
          }
        }
        for (const [rx, rz] of [[-1, 0], [2, 0], [0, -1], [0, 2]]) {
          set(x + rx, col.h + 1, z + rz, B.AmberLog);
          set(x + rx, col.h, z + rz, B.AmberLog);
        }
        set(x + 2, col.h + th - 3, z, B.AmberBlock);
        set(x - 1, col.h + th - 4, z + 1, B.AmberBlock);
        placeCanopy(x, col.h + th, z, [[2, 2], [1, 4], [0, 4], [-1, 3]], B.Leaves);
        placeCanopy(x + 1, col.h + th - 1, z + 1, [[1, 3], [0, 3]], B.CrimsonLeaves);
        continue;
      }

      // 橡樹
      const th = 4 + Math.floor(r1 * 2);
      for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.Log);
      placeCanopy(x, col.h + th, z, [[1, 1], [0, 2], [-1, 2], [-2, 2]], B.Leaves);
    }
  }
  const chests = stampStructures(cx, cz, s, blocks, sampleColumn);
  return { cx, cz, blocks, chests };
}

function hasWaterNear(x, z, seed, radii) {
  for (const r of radii) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (sampleColumn(x + Math.round(r * Math.cos(a)), z + Math.round(r * Math.sin(a)), seed).h < SEA) {
        return true;
      }
    }
  }
  return false;
}

export function findSpawn(seed) {
  const choices = [[0, 0]];
  for (const [start, end, step] of [[4, 48, 4], [56, 240, 8], [256, 320, 32]]) {
    for (let r = start; r <= end; r += step) {
      for (let dz = -r; dz <= r; dz += step) {
        for (let dx = -r; dx <= r; dx += step) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) === r) choices.push([dx, dz]);
        }
      }
    }
  }

  const cache = new Map();
  const isSafe = (x, z, col) => {
    const cx = chunkCoord(x), cz = chunkCoord(z), k = `${cx},${cz}`;
    let c = cache.get(k);
    if (!c) {
      c = generate(cx, cz, seed);
      cache.set(k, c);
    }
    const lx = x - cx * SIZE, lz = z - cz * SIZE;
    return (
      isSolid(c.blocks[index(lx, col.h, lz)]) &&
      c.blocks[index(lx, col.h + 1, lz)] === B.Air &&
      c.blocks[index(lx, col.h + 2, lz)] === B.Air
    );
  };

  // 優先挑選臨近海岸或河流的開闊景觀出生點，找不到再退回一般安全陸地
  for (const [maxH, radii] of [[SEA + 18, [14, 24]], [HEIGHT - 6, [32, 48]], [HEIGHT - 6, null]]) {
    for (const [x, z] of choices) {
      const col = sampleColumn(x, z, seed);
      if (col.h <= SEA + 1 || col.h > maxH || col.biome === 'ocean' || col.biome === 'deep_ocean' || col.biome === 'sunken_ruins') continue;
      if (radii && !hasWaterNear(x, z, seed, radii)) continue;
      if (isSafe(x, z, col)) return { x, y: col.h + 1, z };
    }
  }
  return { x: 0, y: Math.max(SEA, elevation(0, 0, seed)) + 1, z: 0 };
}
