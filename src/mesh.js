// 區塊網格化：壓縮頂點（Int16 位置、Uint8 UV/CTM/旋轉/顏色/四通道光照、Uint16/32 索引）＋ AO（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, key, index } from './constants.js';
import { hash } from './noise.js';
import { blockOf, isOpaque, blockTile } from './blocks.js';
import { unpackSky, unpackR, unpackG, unpackB, blockEmission } from './lighting.js';

export const TILE = 16;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 6;

const AO_CURVE = [0.48, 0.66, 0.83, 1.0];

const ROTATE_ALL_FACES = new Set([
  B.Dirt, B.Stone, B.Sand, B.RedSand, B.DeepSlate, B.Clay, B.Snow, B.Gravel,
]);

const SWAY_BLOCKS = new Set([
  B.Leaves, B.SpruceLeaves, B.JungleLeaves, B.BirchLeaves, B.CherryLeaves,
]);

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
  return { p: [], uv: [], co: [], lt: [], ind: [], n: 0 };
}

function finishBucket(b) {
  return {
    positions: new Int16Array(b.p),
    uv: new Uint8Array(b.uv),
    colors: new Uint8Array(b.co),
    light: new Uint8Array(b.lt),
    indices: b.n <= 65535 ? new Uint16Array(b.ind) : new Uint32Array(b.ind),
  };
}

export function meshChunk(w, c) {
  const opq = makeBucket(), wat = makeBucket();
  const ox = c.cx * SIZE, oz = c.cz * SIZE;

  const at = (lx, ly, lz) => {
    if (ly < 0) return B.Bedrock;
    if (ly >= HEIGHT) return B.Air;
    if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) return c.blocks[index(lx, ly, lz)];
    return w.get(ox + lx, ly, oz + lz);
  };

  const hasChunkLight = Boolean(c.light);
  const lightAt = (lx, ly, lz, fb) => {
    if (ly < 0) return 0;
    if (ly >= HEIGHT) return 0xf000;
    if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) {
      return c.light ? c.light[index(lx, ly, lz)] : fb;
    }
    const dcx = Math.floor(lx / SIZE), dcz = Math.floor(lz / SIZE);
    const nb = w.chunks.get(key(c.cx + dcx, c.cz + dcz));
    if (nb && nb.light) return nb.light[index(lx - dcx * SIZE, ly, lz - dcz * SIZE)];
    return fb;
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

        let waterDepth = 0;
        if (b === B.Water) {
          for (let wy = y - 1; wy >= 1 && waterDepth < 15; wy--) {
            if (at(x, wy, z) !== B.Water) break;
            waterDepth++;
          }
        }

        const shouldRotateBase = ROTATE_ALL_FACES.has(b);
        const isGrassTop = b === B.Grass || b === B.SavannaGrass;
        const isLeaf = SWAY_BLOCKS.has(b);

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
          const shade = light * (.92 + .08 * hash(ox + x, oz + z, w.seed ^ y));
          const rot = (shouldRotateBase || (isGrassTop && f === 2))
            ? (Math.floor(hash(ox + x, oz + z, (y * 7 + f) ^ w.seed) * 4) & 3)
            : 0;

          let hi4 = 0;
          if (b === B.Glass) {
            // CTM 4-bit 鄰邊連紋遮罩（bit0:上, bit1:右, bit2:下, bit3:左）
            const td = [v[3][0] - v[0][0], v[3][1] - v[0][1], v[3][2] - v[0][2]];
            const rd = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
            if (at(x + td[0], y + td[1], z + td[2]) === B.Glass) hi4 |= 1;
            if (at(x + rd[0], y + rd[1], z + rd[2]) === B.Glass) hi4 |= 2;
            if (at(x - td[0], y - td[1], z - td[2]) === B.Glass) hi4 |= 4;
            if (at(x - rd[0], y - rd[1], z - rd[2]) === B.Glass) hi4 |= 8;
          } else if (isLeaf) {
            hi4 = 1;
          } else if (b === B.Water) {
            hi4 = waterDepth & 15;
          }

          const selfEm = blockEmission(b);
          const airLight = hasChunkLight ? lightAt(nx, ny, nz, 0xf000) : 0xf000;
          const aoVals = [1, 1, 1, 1];
          for (let j = 0; j < 4; j++) {
            const q = v[j];
            const s1 = q[a1] === 1 ? 1 : -1;
            const s2 = q[a2] === 1 ? 1 : -1;
            const p1 = [nx, ny, nz]; p1[a1] += s1;
            const p2 = [nx, ny, nz]; p2[a2] += s2;
            const pc = [nx, ny, nz]; pc[a1] += s1; pc[a2] += s2;
            const b1 = at(p1[0], p1[1], p1[2]);
            const b2 = at(p2[0], p2[1], p2[2]);
            const bc = at(pc[0], pc[1], pc[2]);
            const o1 = isOpaque(b1) ? 1 : 0;
            const o2 = isOpaque(b2) ? 1 : 0;
            const oc = isOpaque(bc) ? 1 : 0;
            let ao = 1;
            if (!isLiquid) {
              const lvl = o1 && o2 ? 0 : 3 - (o1 + o2 + oc);
              ao = AO_CURVE[lvl];
            }
            aoVals[j] = ao;

            const qy10 = lowerTop && q[1] === 1 ? 9 : q[1] * 10;
            bucket.p.push((x + q[0]) * 10, y * 10 + qy10, (z + q[2]) * 10);
            const u = j === 1 || j === 2 ? 1 : 0, vv = j >= 2 ? 1 : 0;
            bucket.uv.push(t, (u ? 1 : 0) | (vv ? 2 : 0) | (rot << 2) | (hi4 << 4));
            const cByte = Math.max(0, Math.min(255, Math.round(shade * ao * 255)));
            bucket.co.push(cByte, cByte, cByte);

            if (!hasChunkLight) {
              bucket.lt.push(255, 0, 0, 0);
            } else {
              let skySum = unpackSky(airLight), rSum = unpackR(airLight), gSum = unpackG(airLight), bSum = unpackB(airLight);
              let cnt = 1;
              if (!o1) {
                const l1 = lightAt(p1[0], p1[1], p1[2], airLight);
                skySum += unpackSky(l1); rSum += unpackR(l1); gSum += unpackG(l1); bSum += unpackB(l1); cnt++;
              }
              if (!o2) {
                const l2 = lightAt(p2[0], p2[1], p2[2], airLight);
                skySum += unpackSky(l2); rSum += unpackR(l2); gSum += unpackG(l2); bSum += unpackB(l2); cnt++;
              }
              if (!oc && (!o1 || !o2)) {
                const l3 = lightAt(pc[0], pc[1], pc[2], airLight);
                skySum += unpackSky(l3); rSum += unpackR(l3); gSum += unpackG(l3); bSum += unpackB(l3); cnt++;
              }
              let rVal = rSum / cnt, gVal = gSum / cnt, bVal = bSum / cnt;
              if (selfEm) {
                rVal = Math.max(rVal, selfEm[0]);
                gVal = Math.max(gVal, selfEm[1]);
                bVal = Math.max(bVal, selfEm[2]);
              }
              bucket.lt.push(
                Math.min(255, Math.round((skySum / cnt) * 17)),
                Math.min(255, Math.round(rVal * 17)),
                Math.min(255, Math.round(gVal * 17)),
                Math.min(255, Math.round(bVal * 17)),
              );
            }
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
  return { cx: c.cx, cz: c.cz, opaque: finishBucket(opq), water: finishBucket(wat) };
}
