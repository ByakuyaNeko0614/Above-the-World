// 地形生成 v2（gen: 2）：生態域、山脈、義大利麵洞穴、礦物與多種樹木（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, SEA, B, chunkCoord, index } from './constants.js';
import { hash, fbm2, noise3, ridged2 } from './noise.js';
import { isSolid } from './blocks.js';

export function sampleColumn(x, z, s) {
  const cont = fbm2(x, z, s ^ 0x1357, 260, 3);
  const temp = fbm2(x, z, s ^ 0x2468, 400, 3);
  const moist = fbm2(x, z, s ^ 0x3579, 400, 3);
  const ridge = ridged2(x, z, s ^ 0x468a, 140, 3);
  const detail = fbm2(x, z, s ^ 0x579b, 48, 3);

  let base = 16 + cont * 36 + detail * 8;
  if (cont > 0.45 && ridge > 0.56) {
    base += (ridge - 0.56) * 85 * Math.min(1, (cont - 0.45) * 4);
  }
  const h = Math.max(8, Math.min(HEIGHT - 10, Math.floor(base)));

  let biome = 'plains';
  if (h < SEA) biome = 'ocean';
  else if (h <= SEA + 2 && temp >= 0.34) biome = 'beach';
  else if (temp < 0.34) biome = 'taiga';
  else if (h > 58 || (cont > 0.48 && ridge > 0.64)) biome = 'mountain';
  else if (temp > 0.62 && moist < 0.48) biome = 'desert';
  else if (moist > 0.52) biome = 'forest';

  return { h, biome, temp, moist, cont, ridge };
}

export function elevation(x, z, s) {
  return sampleColumn(x, z, s).h;
}

export function biomeAt(x, z, s) {
  return sampleColumn(x, z, s).biome;
}

function treeChance(x, z, s, biome, h) {
  if (h <= SEA + 1 || h >= HEIGHT - 9) return null;
  const r = hash(x, z, s ^ 0x9e3779b9);
  if (biome === 'forest' && r > 0.968) return 'oak';
  if (biome === 'plains' && r > 0.992) return 'oak';
  if (biome === 'taiga' && r > 0.976) return 'spruce';
  if (biome === 'desert' && r > 0.991) return 'cactus';
  return null;
}

export function generate(cx, cz, s) {
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT), ox = cx * SIZE, oz = cz * SIZE;
  const cols = new Array(SIZE * SIZE);

  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const col = sampleColumn(ox + x, oz + z, s);
      cols[z * SIZE + x] = col;
      const { h, biome } = col;
      const topY = Math.max(h, SEA);

      for (let y = 0; y <= topY; y++) {
        let b = B.Air;
        if (y === 0) {
          b = B.Bedrock;
        } else if (y > h) {
          b = (y === SEA && col.temp < 0.34) ? B.Ice : B.Water;
        } else if (biome === 'desert') {
          b = y >= h - 3 ? B.Sand : y >= h - 6 ? B.Sandstone : B.Stone;
        } else if (biome === 'beach' || (biome === 'ocean' && y >= h - 2)) {
          b = y >= h - 2 ? B.Sand : B.Stone;
        } else if (biome === 'mountain') {
          if (y === h && y > 70) b = B.Snow;
          else if (y >= h - 1 && y <= 62 && hash(ox + x, oz + z, s ^ 0x777) > 0.65) b = B.Gravel;
          else b = B.Stone;
        } else if (biome === 'taiga') {
          b = y === h ? B.Snow : y >= h - 3 ? B.Dirt : B.Stone;
        } else {
          b = y === h ? B.Grass : y >= h - 3 ? B.Dirt : B.Stone;
        }

        // 洞穴（不挖穿海底：海平面附近距地表 4 格內不開洞）
        if (y >= 2 && y <= h - 1 && !(h <= SEA + 3 && y > h - 4)) {
          const n1 = Math.abs(noise3(ox + x, y, oz + z, s ^ 0x51a7, 22) - 0.5);
          const n2 = Math.abs(noise3(ox + x, y, oz + z, s ^ 0x9b31, 22) - 0.5);
          if (n1 < 0.062 && n2 < 0.062) b = B.Air;
        }

        // 礦物與礫石（僅取代石頭）
        if (b === B.Stone && y >= 2) {
          if (y < 45 && noise3(ox + x, y, oz + z, s ^ 0x2222, 4.5) > 0.81) b = B.IronOre;
          else if (y < 70 && noise3(ox + x, y, oz + z, s ^ 0x1111, 5.0) > 0.77) b = B.CoalOre;
          else if (y < 52 && noise3(ox + x, y, oz + z, s ^ 0x3333, 8.5) > 0.79) b = B.Gravel;
        }

        blocks[index(x, y, z)] = b;
      }
    }
  }

  const set = (x, y, z, b) => {
    if (x >= 0 && x < SIZE && z >= 0 && z < SIZE && y < HEIGHT && y >= 1 && (blocks[index(x, y, z)] === B.Air || b === B.Log || b === B.SpruceLog)) {
      blocks[index(x, y, z)] = b;
    }
  };

  for (let z = -2; z < SIZE + 2; z++) {
    for (let x = -2; x < SIZE + 2; x++) {
      const wx = ox + x, wz = oz + z;
      const col = (x >= 0 && x < SIZE && z >= 0 && z < SIZE) ? cols[z * SIZE + x] : sampleColumn(wx, wz, s);
      const kind = treeChance(wx, wz, s, col.biome, col.h);
      if (!kind) continue;

      if (kind === 'cactus') {
        if (x >= 0 && x < SIZE && z >= 0 && z < SIZE && blocks[index(x, col.h, z)] === B.Sand) {
          const ch = 2 + Math.floor(hash(wx, wz, s ^ 87) * 2);
          for (let y = 1; y <= ch; y++) set(x, col.h + y, z, B.Cactus);
        }
        continue;
      }

      if (kind === 'spruce') {
        const th = 5 + Math.floor(hash(wx, wz, s ^ 87) * 3);
        for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.SpruceLog);
        for (let dy = -3; dy <= 1; dy++) {
          const r = dy === 1 ? 0 : dy === 0 ? 1 : dy === -1 ? 2 : dy === -2 ? 1 : 2;
          for (let dz = -r; dz <= r; dz++)
            for (let dx = -r; dx <= r; dx++)
              if (Math.abs(dx) + Math.abs(dz) <= r + 1) set(x + dx, col.h + th + dy, z + dz, B.SpruceLeaves);
        }
        continue;
      }

      // 橡樹
      const th = 4 + Math.floor(hash(wx, wz, s ^ 87) * 2);
      for (let y = 1; y <= th; y++) set(x, col.h + y, z, B.Log);
      for (let dy = -2; dy <= 1; dy++) {
        const r = dy === 1 ? 1 : 2;
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++)
            if (Math.abs(dx) + Math.abs(dz) <= r + 1) set(x + dx, col.h + th + dy, z + dz, B.Leaves);
      }
    }
  }
  return { cx, cz, blocks };
}

export function findSpawn(seed) {
  const choices = [[0, 0]];
  for (let r = 4; r <= 48; r += 4)
    for (let dz = -r; dz <= r; dz += 4)
      for (let dx = -r; dx <= r; dx += 4)
        if (Math.max(Math.abs(dx), Math.abs(dz)) === r) choices.push([dx, dz]);
  for (let r = 64; r <= 320; r += 32)
    for (let dz = -r; dz <= r; dz += 32)
      for (let dx = -r; dx <= r; dx += 32)
        if (Math.max(Math.abs(dx), Math.abs(dz)) === r) choices.push([dx, dz]);

  const cache = new Map();
  for (const [x, z] of choices) {
    const col = sampleColumn(x, z, seed);
    if (col.h <= SEA + 1 || col.h > HEIGHT - 6 || col.biome === 'ocean') continue;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = `${cx},${cz}`;
    let c = cache.get(k);
    if (!c) {
      c = generate(cx, cz, seed);
      cache.set(k, c);
    }
    const lx = x - cx * SIZE, lz = z - cz * SIZE;
    if (
      isSolid(c.blocks[index(lx, col.h, lz)]) &&
      c.blocks[index(lx, col.h + 1, lz)] === B.Air &&
      c.blocks[index(lx, col.h + 2, lz)] === B.Air
    ) {
      return { x, y: col.h + 1, z };
    }
  }
  return { x: 0, y: Math.max(SEA, elevation(0, 0, seed)) + 1, z: 0 };
}
