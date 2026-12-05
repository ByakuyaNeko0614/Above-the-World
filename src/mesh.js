// 區塊網格化（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, index } from './constants.js';
import { hash } from './noise.js';

// CCW as viewed from the exterior; four vertices per visible face.
const F = [
  { d: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], light: .82 },
  { d: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], light: .70 },
  { d: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], light: 1 },
  { d: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], light: .56 },
  { d: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], light: .88 },
  { d: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], light: .76 },
];

export const TILE = 16;
export const TILES = 10;

function tile(b, f) {
  return b === B.Grass ? (f === 2 ? 0 : f === 3 ? 2 : 1)
    : b === B.Dirt ? 2
    : b === B.Stone ? 3
    : b === B.Sand ? 4
    : b === B.Wood ? (f === 2 || f === 3 ? 6 : 5)
    : b === B.Leaves ? 7
    : 8;
}

export function meshChunk(w, c) {
  const p = [], uv = [], co = [], ind = [], ox = c.cx * SIZE, oz = c.cz * SIZE;
  let n = 0;
  for (let y = 0; y < HEIGHT; y++)
    for (let z = 0; z < SIZE; z++)
      for (let x = 0; x < SIZE; x++) {
        const b = c.blocks[index(x, y, z)];
        if (!b) continue;
        for (let f = 0; f < 6; f++) {
          const { d, v, light } = F[f], nx = x + d[0], ny = y + d[1], nz = z + d[2];
          const adj = ny < 0 ? B.Stone
            : ny >= HEIGHT ? B.Air
            : nx >= 0 && nx < SIZE && nz >= 0 && nz < SIZE ? c.blocks[index(nx, ny, nz)]
            : w.get(ox + nx, ny, oz + nz);
          if (adj !== B.Air && (b === B.Water || adj !== B.Water)) continue;
          const t = tile(b, f), shade = light * (.92 + .08 * hash(ox + x, oz + z, w.seed ^ y));
          for (let j = 0; j < 4; j++) {
            const q = v[j];
            p.push(x + ox + q[0], y + q[1], z + oz + q[2]);
            const u = j === 1 || j === 2 ? 1 : 0, vv = j >= 2 ? 1 : 0;
            uv.push((t * TILE + .5 + u * (TILE - 1)) / (TILE * TILES), (.5 + (1 - vv) * (TILE - 1)) / TILE);
            co.push(shade, shade, shade);
          }
          ind.push(n, n + 1, n + 2, n, n + 2, n + 3);
          n += 4;
        }
      }
  return { positions: new Float32Array(p), uv: new Float32Array(uv), colors: new Float32Array(co), indices: new Uint32Array(ind) };
}
