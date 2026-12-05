// 地形生成（純邏輯，不碰 DOM）。gen 版本 1，必須與 v0.1 逐位元組相同。
import { SIZE, HEIGHT, SEA, B, index } from './constants.js';
import { hash, noise2 } from './noise.js';

export function elevation(x, z, s) {
  return Math.max(10, Math.min(51, Math.floor(10 + noise2(x, z, s, 95) * 29 + noise2(x, z, s ^ 12345, 30) * 12 + noise2(x, z, s ^ 6789, 12) * 5)));
}

export function tree(x, z, s) {
  const h = elevation(x, z, s);
  return h > SEA + 2 && h < HEIGHT - 8 && hash(x, z, s ^ 0x9e3779b9) > .982 && noise2(x, z, s ^ 1793, 48) > .37;
}

export function generate(cx, cz, s) {
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT), ox = cx * SIZE, oz = cz * SIZE;
  for (let z = 0; z < SIZE; z++)
    for (let x = 0; x < SIZE; x++) {
      const h = elevation(ox + x, oz + z, s), beach = h <= SEA + 1;
      for (let y = 0; y <= Math.max(h, SEA); y++)
        blocks[index(x, y, z)] = y > h ? B.Water : y === 0 ? B.Bedrock : y < h - 3 ? B.Stone : beach ? B.Sand : y === h ? B.Grass : B.Dirt;
    }
  const set = (x, y, z, b) => {
    if (x >= 0 && x < SIZE && z >= 0 && z < SIZE && y < HEIGHT && y >= 0 && (blocks[index(x, y, z)] === B.Air || b === B.Wood))
      blocks[index(x, y, z)] = b;
  };
  for (let z = -2; z < SIZE + 2; z++)
    for (let x = -2; x < SIZE + 2; x++) {
      if (!tree(x + ox, z + oz, s)) continue;
      const h = elevation(x + ox, z + oz, s), t = 4 + Math.floor(hash(x + ox, z + oz, s ^ 87) * 2);
      for (let y = 1; y <= t; y++) set(x, h + y, z, B.Wood);
      for (let dy = -2; dy <= 1; dy++) {
        const r = dy === 1 ? 1 : 2;
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++)
            if (Math.abs(dx) + Math.abs(dz) <= r + 1) set(x + dx, h + t + dy, z + dz, B.Leaves);
      }
    }
  return { cx, cz, blocks };
}
