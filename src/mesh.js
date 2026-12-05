// 區塊網格化：分離不透明/cutout 與半透明水體，含逐頂點 AO（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, index } from './constants.js';
import { hash } from './noise.js';
import { blockOf, isOpaque, blockTile } from './blocks.js';

export const TILE = 16;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;

const AO_CURVE = [0.48, 0.66, 0.83, 1.0];

// CCW as viewed from the exterior; four vertices per visible face.
const F = [
  { d: [1, 0, 0],  a1: 1, a2: 2, v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], light: .82 },
  { d: [-1, 0, 0], a1: 1, a2: 2, v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], light: .70 },
  { d: [0, 1, 0],  a1: 0, a2: 2, v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], light: 1.0 },
  { d: [0, -1, 0], a1: 0, a2: 2, v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], light: .56 },
  { d: [0, 0, 1],  a1: 0, a2: 1, v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], light: .88 },
  { d: [0, 0, -1], a1: 0, a2: 1, v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], light: .76 },
];

function makeBucket() {
  return { p: [], uv: [], co: [], ind: [], n: 0 };
}

function finishBucket(b) {
  return {
    positions: new Float32Array(b.p),
    uv: new Float32Array(b.uv),
    colors: new Float32Array(b.co),
    indices: new Uint32Array(b.ind),
  };
}

export function meshChunk(w, c) {
  const opq = makeBucket(), wat = makeBucket();
  const ox = c.cx * SIZE, oz = c.cz * SIZE;
  const atlasW = TILE * ATLAS_COLS, atlasH = TILE * ATLAS_ROWS;

  const at = (lx, ly, lz) => {
    if (ly < 0) return B.Bedrock;
    if (ly >= HEIGHT) return B.Air;
    if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) return c.blocks[index(lx, ly, lz)];
    return w.get(ox + lx, ly, oz + lz);
  };

  let maxY = 0;
  for (let i = c.blocks.length - 1; i >= 0; i--) {
    if (c.blocks[i]) {
      maxY = Math.min(HEIGHT, Math.floor(i / (SIZE * SIZE)) + 1);
      break;
    }
  }

  for (let y = 0; y < maxY; y++) {
    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) {
        const b = c.blocks[index(x, y, z)];
        if (!b) continue;
        const info = blockOf(b);
        const isLiquid = info.render === 'liquid' || info.render === 'translucent';
        const bucket = isLiquid ? wat : opq;
        const lowerTop = b === B.Water && at(x, y + 1, z) !== B.Water;

        for (let f = 0; f < 6; f++) {
          const { d, a1, a2, v, light } = F[f];
          const nx = x + d[0], ny = y + d[1], nz = z + d[2];
          const adj = at(nx, ny, nz);

          if (isLiquid) {
            if (adj === b || isOpaque(adj)) continue;
          } else if (info.render === 'cutout') {
            if (isOpaque(adj) || (b === B.Glass && adj === B.Glass)) continue;
          } else {
            if (isOpaque(adj)) continue;
          }

          const t = blockTile(b, f);
          const col = t % ATLAS_COLS, row = Math.floor(t / ATLAS_COLS);
          const shade = light * (.92 + .08 * hash(ox + x, oz + z, w.seed ^ y));
          const aoVals = [1, 1, 1, 1];

          for (let j = 0; j < 4; j++) {
            const q = v[j];
            let ao = 1;
            if (!isLiquid) {
              const s1 = q[a1] === 1 ? 1 : -1;
              const s2 = q[a2] === 1 ? 1 : -1;
              const p1 = [nx, ny, nz]; p1[a1] += s1;
              const p2 = [nx, ny, nz]; p2[a2] += s2;
              const pc = [nx, ny, nz]; pc[a1] += s1; pc[a2] += s2;
              const o1 = isOpaque(at(p1[0], p1[1], p1[2])) ? 1 : 0;
              const o2 = isOpaque(at(p2[0], p2[1], p2[2])) ? 1 : 0;
              const oc = isOpaque(at(pc[0], pc[1], pc[2])) ? 1 : 0;
              const lvl = o1 && o2 ? 0 : 3 - (o1 + o2 + oc);
              ao = AO_CURVE[lvl];
            }
            aoVals[j] = ao;

            const qy = lowerTop && q[1] === 1 ? 0.9 : q[1];
            bucket.p.push(x + ox + q[0], y + qy, z + oz + q[2]);
            const u = j === 1 || j === 2 ? 1 : 0, vv = j >= 2 ? 1 : 0;
            bucket.uv.push(
              (col * TILE + .5 + u * (TILE - 1)) / atlasW,
              (row * TILE + .5 + (1 - vv) * (TILE - 1)) / atlasH
            );
            const cVal = shade * ao;
            bucket.co.push(cVal, cVal, cVal);
          }

          const n = bucket.n;
          if (aoVals[0] + aoVals[2] >= aoVals[1] + aoVals[3]) {
            bucket.ind.push(n, n + 1, n + 2, n, n + 2, n + 3);
          } else {
            bucket.ind.push(n + 1, n + 2, n + 3, n + 1, n + 3, n);
          }
          bucket.n += 4;
        }
      }
    }
  }
  return { opaque: finishBucket(opq), water: finishBucket(wat) };
}
