// 區塊網格化：壓縮頂點（Int16 位置、Uint8 UV/CTM/旋轉/顏色/四通道光照、Uint16/32 索引）＋ 非方塊幾何（半磚/階梯/柱/柵/門/植物）＋ AO（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, key, index } from './constants.js';
import { hash } from './noise.js';
import { blockOf, isOpaque, isSolid, blockTile, blockShape } from './blocks.js';
import { unpackSky, unpackR, unpackG, unpackB, blockEmission } from './lighting.js';
import { CUSTOM_TILES_RGB } from './customBlockDefs.js';

export const TILE = 16;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = Math.max(15, Math.ceil((119 + CUSTOM_TILES_RGB.length) / ATLAS_COLS));
export const POS_QUANT = 128;
export const POS_SCALE = 1 / POS_QUANT;

const AO_CURVE = [0.48, 0.66, 0.83, 1.0];

const ROTATE_ALL_FACES = new Set([
  B.Dirt, B.Stone, B.Sand, B.RedSand, B.DeepSlate, B.Clay, B.Snow, B.Gravel,
]);

const SWAY_BLOCKS = new Set([
  B.Leaves, B.SpruceLeaves, B.JungleLeaves, B.BirchLeaves, B.CherryLeaves, B.WildFlower, B.CrimsonLeaves, B.SkyBlossom,
  B.CropWheat, B.CropStarfruit, B.CropGlowTea, B.CropSnowLotus,
]);

// CCW as viewed from the exterior; four vertices per visible face.
const F = [
  { d: [1, 0, 0],  a1: 1, a2: 2, v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], light: .95 },
  { d: [-1, 0, 0], a1: 1, a2: 2, v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], light: .91 },
  { d: [0, 1, 0],  a1: 0, a2: 2, v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], light: 1.0 },
  { d: [0, -1, 0], a1: 0, a2: 2, v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], light: .82 },
  { d: [0, 0, 1],  a1: 0, a2: 1, v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], light: .97 },
  { d: [0, 0, -1], a1: 0, a2: 1, v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], light: .93 },
];

function rotateUnitBoxXZ(x0, y0, z0, x1, y1, z1, dir) {
  const d = dir & 3;
  if (d === 0) return [x0, y0, z0, x1, y1, z1];
  if (d === 1) return [1 - z1, y0, x0, 1 - z0, y1, x1];
  if (d === 2) return [1 - x1, y0, 1 - z1, 1 - x0, y1, 1 - z0];
  return [z0, y0, 1 - x1, z1, y1, 1 - x0];
}

function rotateTiltXZ(dx, dz, dir) {
  const d = dir & 3;
  if (d === 1) return [-dz, dx];
  if (d === 2) return [-dx, -dz];
  if (d === 3) return [dz, -dx];
  return [dx, dz];
}

function makeBucket() {
  return { p: [], uv: [], co: [], lt: [], ind: [], n: 0 };
}

function finishBucket(b) {
  const positions = new Int16Array(b.p);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const px = positions[i], py = positions[i + 1], pz = positions[i + 2];
    if (px < x0) x0 = px;
    if (py < y0) y0 = py;
    if (pz < z0) z0 = pz;
    if (px > x1) x1 = px;
    if (py > y1) y1 = py;
    if (pz > z1) z1 = pz;
  }
  return {
    positions,
    uv: new Uint8Array(b.uv),
    colors: new Uint8Array(b.co),
    light: new Uint8Array(b.lt),
    indices: b.n <= 65535 ? new Uint16Array(b.ind) : new Uint32Array(b.ind),
    bounds: positions.length ? [x0 * POS_SCALE, y0 * POS_SCALE, z0 * POS_SCALE, x1 * POS_SCALE, y1 * POS_SCALE, z1 * POS_SCALE] : null,
  };
}

function pushSubBox(bucket, bx, by, bz, x0, y0, z0, x1, y1, z1, blkId, shadeSeed, packedLight, selfEm, hi4 = 0, tileOverride = -1) {
  const ltBytes = packedLight === null
    ? [255, 0, 0, 0]
    : [
        Math.min(255, Math.round(unpackSky(packedLight) * 17)),
        Math.min(255, Math.round(Math.max(unpackR(packedLight), selfEm ? selfEm[0] : 0) * 17)),
        Math.min(255, Math.round(Math.max(unpackG(packedLight), selfEm ? selfEm[1] : 0) * 17)),
        Math.min(255, Math.round(Math.max(unpackB(packedLight), selfEm ? selfEm[2] : 0) * 17)),
      ];

  for (let f = 0; f < 6; f++) {
    const { v, light } = F[f];
    const t = tileOverride >= 0 ? tileOverride : blockTile(blkId, f);
    const cByte = Math.max(0, Math.min(255, Math.round(light * shadeSeed * 255)));
    const n = bucket.n;
    for (let j = 0; j < 4; j++) {
      const q = v[j];
      const px = q[0] ? x1 : x0;
      const py = q[1] ? y1 : y0;
      const pz = q[2] ? z1 : z0;
      bucket.p.push(Math.round((bx + px) * POS_QUANT), Math.round((by + py) * POS_QUANT), Math.round((bz + pz) * POS_QUANT));
      const u = j === 1 || j === 2 ? 1 : 0, vv = j >= 2 ? 1 : 0;
      bucket.uv.push(t, (u ? 1 : 0) | (vv ? 2 : 0) | (hi4 << 4));
      bucket.co.push(cByte, cByte, cByte);
      bucket.lt.push(ltBytes[0], ltBytes[1], ltBytes[2], ltBytes[3]);
    }
    bucket.ind.push(n, n + 1, n + 2, n, n + 2, n + 3);
    bucket.n += 4;
  }
}

function pushTiltedBox(bucket, bx, by, bz, x0, y0, z0, x1, y1, z1, topDx, topDz, blkId, shadeSeed, packedLight, selfEm, hi4 = 0, tileOverride = -1) {
  const ltBytes = packedLight === null
    ? [255, 0, 0, 0]
    : [
        Math.min(255, Math.round(unpackSky(packedLight) * 17)),
        Math.min(255, Math.round(Math.max(unpackR(packedLight), selfEm ? selfEm[0] : 0) * 17)),
        Math.min(255, Math.round(Math.max(unpackG(packedLight), selfEm ? selfEm[1] : 0) * 17)),
        Math.min(255, Math.round(Math.max(unpackB(packedLight), selfEm ? selfEm[2] : 0) * 17)),
      ];

  for (let f = 0; f < 6; f++) {
    const { v, light } = F[f];
    const t = tileOverride >= 0 ? tileOverride : blockTile(blkId, f);
    const cByte = Math.max(0, Math.min(255, Math.round(light * shadeSeed * 255)));
    const n = bucket.n;
    for (let j = 0; j < 4; j++) {
      const q = v[j];
      const isTop = q[1] !== 0;
      const px = (q[0] ? x1 : x0) + (isTop ? topDx : 0);
      const py = isTop ? y1 : y0;
      const pz = (q[2] ? z1 : z0) + (isTop ? topDz : 0);
      bucket.p.push(Math.round((bx + px) * POS_QUANT), Math.round((by + py) * POS_QUANT), Math.round((bz + pz) * POS_QUANT));
      const u = j === 1 || j === 2 ? 1 : 0, vv = j >= 2 ? 1 : 0;
      bucket.uv.push(t, (u ? 1 : 0) | (vv ? 2 : 0) | (hi4 << 4));
      bucket.co.push(cByte, cByte, cByte);
      bucket.lt.push(ltBytes[0], ltBytes[1], ltBytes[2], ltBytes[3]);
    }
    bucket.ind.push(n, n + 1, n + 2, n, n + 2, n + 3);
    bucket.n += 4;
  }
}

function pushCrossQuad(bucket, bx, by, bz, blkId, shadeSeed, packedLight, hi4 = 1, heightScale = 1.0) {
  const t = blockTile(blkId, 0);
  const cByte = Math.max(0, Math.min(255, Math.round(0.95 * shadeSeed * 255)));
  const ltBytes = packedLight === null
    ? [255, 0, 0, 0]
    : [
        Math.min(255, Math.round(unpackSky(packedLight) * 17)),
        Math.min(255, Math.round(unpackR(packedLight) * 17)),
        Math.min(255, Math.round(unpackG(packedLight) * 17)),
        Math.min(255, Math.round(unpackB(packedLight) * 17)),
      ];
  const topH = Math.max(0.2, Math.min(1.0, 0.9 * heightScale));
  const quads = [
    [[0.15, 0, 0.15], [0.85, 0, 0.85], [0.85, topH, 0.85], [0.15, topH, 0.15]],
    [[0.85, 0, 0.15], [0.15, 0, 0.85], [0.15, topH, 0.85], [0.85, topH, 0.15]],
  ];
  for (const pts of quads) {
    for (const rev of [false, true]) {
      const n = bucket.n;
      const ord = rev ? [pts[3], pts[2], pts[1], pts[0]] : pts;
      for (let j = 0; j < 4; j++) {
        bucket.p.push(Math.round((bx + ord[j][0]) * POS_QUANT), Math.round((by + ord[j][1]) * POS_QUANT), Math.round((bz + ord[j][2]) * POS_QUANT));
        const u = j === 1 || j === 2 ? 1 : 0;
        const vv = rev ? (j < 2 ? 1 : 0) : (j >= 2 ? 1 : 0);
        bucket.uv.push(t, (u ? 1 : 0) | (vv ? 2 : 0) | (hi4 << 4));
        bucket.co.push(cByte, cByte, cByte);
        bucket.lt.push(ltBytes[0], ltBytes[1], ltBytes[2], ltBytes[3]);
      }
      bucket.ind.push(n, n + 1, n + 2, n, n + 2, n + 3);
      bucket.n += 4;
    }
  }
}

export function meshChunk(w, c) {
  const opq = makeBucket(), wat = makeBucket();
  const ox = c.cx * SIZE, oz = c.cz * SIZE;
  const cPX = w.chunks.get(key(c.cx + 1, c.cz));
  const cNX = w.chunks.get(key(c.cx - 1, c.cz));
  const cPZ = w.chunks.get(key(c.cx, c.cz + 1));
  const cNZ = w.chunks.get(key(c.cx, c.cz - 1));
  const cPP = w.chunks.get(key(c.cx + 1, c.cz + 1));
  const cPN = w.chunks.get(key(c.cx + 1, c.cz - 1));
  const cNP = w.chunks.get(key(c.cx - 1, c.cz + 1));
  const cNN = w.chunks.get(key(c.cx - 1, c.cz - 1));

  const neighborChunk = (lx, lz) => {
    const cxOff = lx >= SIZE ? (lx < SIZE * 2 ? 1 : 99) : (lx < 0 ? (lx >= -SIZE ? -1 : 99) : 0);
    const czOff = lz >= SIZE ? (lz < SIZE * 2 ? 1 : 99) : (lz < 0 ? (lz >= -SIZE ? -1 : 99) : 0);
    if (cxOff === 1) {
      if (czOff === 0) return cPX;
      if (czOff === 1) return cPP;
      if (czOff === -1) return cPN;
    } else if (cxOff === -1) {
      if (czOff === 0) return cNX;
      if (czOff === 1) return cNP;
      if (czOff === -1) return cNN;
    } else if (cxOff === 0) {
      if (czOff === 1) return cPZ;
      if (czOff === -1) return cNZ;
    }
    return w.chunks.get(key(c.cx + Math.floor(lx / SIZE), c.cz + Math.floor(lz / SIZE)));
  };

  const at = (lx, ly, lz) => {
    if (ly < 0) return w.get(ox + lx, ly, oz + lz);
    if (ly >= HEIGHT) return B.Air;
    if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) return c.blocks[index(lx, ly, lz)];
    const nb = neighborChunk(lx, lz);
    if (nb && nb.blocks) {
      const nlx = lx - Math.floor(lx / SIZE) * SIZE;
      const nlz = lz - Math.floor(lz / SIZE) * SIZE;
      return nb.blocks[index(nlx, ly, nlz)];
    }
    return w.get(ox + lx, ly, oz + lz);
  };

  const hasChunkLight = Boolean(c.light);
  const lightAt = (lx, ly, lz, fb) => {
    if (ly < 0) return 0;
    if (ly >= HEIGHT) return 0xf000;
    if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) {
      return c.light ? c.light[index(lx, ly, lz)] : fb;
    }
    const nb = neighborChunk(lx, lz);
    if (nb && nb.light) return nb.light[index(lx - Math.floor(lx / SIZE) * SIZE, ly, lz - Math.floor(lz / SIZE) * SIZE)];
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
        const idx = index(x, y, z);
        const b = c.blocks[idx];
        if (!b) continue;
        const info = blockOf(b);
        const shape = blockShape(b);
        const isLiquid = info.render === 'liquid';
        const isTranslucent = info.render === 'translucent';
        const isWaterBucket = isLiquid || isTranslucent;
        const bucket = isWaterBucket ? wat : opq;
        const shadeSeed = .92 + .08 * hash(ox + x, oz + z, w.seed ^ y);
        const meta = c.meta ? c.meta[idx] : 0;
        const selfEm = blockEmission(b, meta);

        if (shape !== 'cube' || b === B.Bed) {
          const cellLt = hasChunkLight ? lightAt(x, y, z, 0xf000) : null;
          if (b === B.Bed || shape === 'bed') {
            // Wooden frame & 4 legs (B.Planks = tile 11)
            pushSubBox(bucket, x, y, z, 0.04, 0.12, 0.04, 0.96, 0.24, 0.96, B.Planks, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.04, 0, 0.04, 0.18, 0.12, 0.18, B.Planks, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.82, 0, 0.04, 0.96, 0.12, 0.18, B.Planks, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.04, 0, 0.82, 0.18, 0.12, 0.96, B.Planks, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.82, 0, 0.82, 0.96, 0.12, 0.96, B.Planks, shadeSeed, cellLt, selfEm);
            // Mattress & blanket (B.Bed top tile 58, side tile 59)
            pushSubBox(bucket, x, y, z, 0.06, 0.24, 0.06, 0.94, 0.50, 0.94, B.Bed, shadeSeed, cellLt, selfEm);
            // Raised pillow (B.Snow = tile 13)
            pushSubBox(bucket, x, y, z, 0.12, 0.50, 0.10, 0.88, 0.56, 0.34, B.Snow, shadeSeed, cellLt, selfEm);
          } else if (shape === 'timer_slab') {
            pushSubBox(bucket, x, y, z, 0, 0, 0, 1, 0.5, 1, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'slab') {
            const topHalf = (meta & 1) !== 0;
            pushSubBox(bucket, x, y, z, 0, topHalf ? 0.5 : 0, 0, 1, topHalf ? 1 : 0.5, 1, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'stairs') {
            pushSubBox(bucket, x, y, z, 0, 0, 0, 1, 0.5, 1, b, shadeSeed, cellLt, selfEm);
            const dir = meta & 3;
            const sBox = dir === 0 ? [0.5, 0.5, 0, 1, 1, 1] : dir === 1 ? [0, 0.5, 0, 0.5, 1, 1] : dir === 2 ? [0, 0.5, 0.5, 1, 1, 1] : [0, 0.5, 0, 1, 1, 0.5];
            pushSubBox(bucket, x, y, z, sBox[0], sBox[1], sBox[2], sBox[3], sBox[4], sBox[5], b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'pillar') {
            pushSubBox(bucket, x, y, z, 0.15, 0, 0.15, 0.85, 1.0, 0.85, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'bamboo') {
            pushSubBox(bucket, x, y, z, 0.36, 0, 0.36, 0.64, 1.0, 0.64, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'fence') {
            pushSubBox(bucket, x, y, z, 0.38, 0, 0.38, 0.62, 1.0, 0.62, b, shadeSeed, cellLt, selfEm);
            if (isSolid(at(x + 1, y, z))) pushSubBox(bucket, x, y, z, 0.62, 0.38, 0.44, 1.0, 0.82, 0.56, b, shadeSeed, cellLt, selfEm);
            if (isSolid(at(x - 1, y, z))) pushSubBox(bucket, x, y, z, 0.0, 0.38, 0.44, 0.38, 0.82, 0.56, b, shadeSeed, cellLt, selfEm);
            if (isSolid(at(x, y, z + 1))) pushSubBox(bucket, x, y, z, 0.44, 0.38, 0.62, 0.56, 0.82, 1.0, b, shadeSeed, cellLt, selfEm);
            if (isSolid(at(x, y, z - 1))) pushSubBox(bucket, x, y, z, 0.44, 0.38, 0.0, 0.56, 0.82, 0.38, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'door') {
            const dir = meta & 3;
            const opened = (meta & 4) !== 0;
            const dBox = opened
              ? (dir === 0 ? [0, 0, 0, 0.18, 1.0, 1.0]
                : dir === 1 ? [0, 0, 0.82, 1.0, 1.0, 1.0]
                : dir === 2 ? [0.82, 0, 0, 1.0, 1.0, 1.0]
                : [0, 0, 0, 1.0, 1.0, 0.18])
              : (dir === 0 ? [0, 0, 0, 1.0, 1.0, 0.18]
                : dir === 1 ? [0.82, 0, 0, 1.0, 1.0, 1.0]
                : dir === 2 ? [0, 0, 0.82, 1.0, 1.0, 1.0]
                : [0, 0, 0, 0.18, 1.0, 1.0]);
            pushSubBox(bucket, x, y, z, dBox[0], dBox[1], dBox[2], dBox[3], dBox[4], dBox[5], b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'trapdoor') {
            const opened = (meta & 4) !== 0;
            if (opened) pushSubBox(bucket, x, y, z, 0, 0, 0, 1.0, 1.0, 0.18, b, shadeSeed, cellLt, selfEm);
            else pushSubBox(bucket, x, y, z, 0, 0, 0, 1.0, 0.18, 1.0, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'cross_plant') {
            pushCrossQuad(bucket, x, y, z, b, shadeSeed, cellLt, 1);
          } else if (shape === 'farmland') {
            pushSubBox(bucket, x, y, z, 0, 0, 0, 1, 0.94, 1, b, (meta & 1) ? shadeSeed * 0.68 : shadeSeed, cellLt, selfEm);
          } else if (shape === 'crop') {
            const stage = meta & 3;
            const hScale = 0.30 + stage * 0.24;
            pushCrossQuad(bucket, x, y, z, b, stage === 3 ? shadeSeed * 1.12 : shadeSeed, cellLt, 1, hScale);
          } else if (shape === 'enchant_table') {
            pushSubBox(bucket, x, y, z, 0, 0, 0, 1, 0.72, 1, B.ObsidianBrick, shadeSeed, cellLt, null);
            pushSubBox(bucket, x, y, z, 0, 0.72, 0, 1, 0.78, 1, b, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.32, 0.84, 0.36, 0.68, 0.94, 0.64, B.GlowCrystal, shadeSeed, cellLt, [8, 12, 14]);
          } else if (shape === 'beacon') {
            pushSubBox(bucket, x, y, z, 0.1, 0, 0.1, 0.9, 0.24, 0.9, B.StarMonument, shadeSeed, cellLt, null);
            pushSubBox(bucket, x, y, z, 0.22, 0.24, 0.22, 0.78, 0.88, 0.78, b, shadeSeed, 0xffd8, selfEm);
            pushSubBox(bucket, x, y, z, 0.15, 0.88, 0.15, 0.85, 1.0, 0.85, B.Glass, shadeSeed, cellLt, null);
          } else if (shape === 'torch') {
            const tDir = meta & 7;
            if (tDir === 1) {
              pushTiltedBox(bucket, x, y, z, 0.82, 0.20, 0.44, 1.00, 0.68, 0.56, -0.20, 0, B.Planks, shadeSeed, cellLt, null);
              pushTiltedBox(bucket, x, y, z, 0.62, 0.68, 0.43, 0.82, 0.86, 0.57, -0.06, 0, b, shadeSeed, 0xffb6, [15, 11, 6]);
            } else if (tDir === 2) {
              pushTiltedBox(bucket, x, y, z, 0.00, 0.20, 0.44, 0.18, 0.68, 0.56, 0.20, 0, B.Planks, shadeSeed, cellLt, null);
              pushTiltedBox(bucket, x, y, z, 0.18, 0.68, 0.43, 0.38, 0.86, 0.57, 0.06, 0, b, shadeSeed, 0xffb6, [15, 11, 6]);
            } else if (tDir === 3) {
              pushTiltedBox(bucket, x, y, z, 0.44, 0.20, 0.82, 0.56, 0.68, 1.00, 0, -0.20, B.Planks, shadeSeed, cellLt, null);
              pushTiltedBox(bucket, x, y, z, 0.43, 0.68, 0.62, 0.57, 0.86, 0.82, 0, -0.06, b, shadeSeed, 0xffb6, [15, 11, 6]);
            } else if (tDir === 4) {
              pushTiltedBox(bucket, x, y, z, 0.44, 0.20, 0.00, 0.56, 0.68, 0.18, 0, 0.20, B.Planks, shadeSeed, cellLt, null);
              pushTiltedBox(bucket, x, y, z, 0.43, 0.68, 0.18, 0.57, 0.86, 0.38, 0, 0.06, b, shadeSeed, 0xffb6, [15, 11, 6]);
            } else {
              pushSubBox(bucket, x, y, z, 0.44, 0, 0.44, 0.56, 0.54, 0.56, B.Planks, shadeSeed, cellLt, null);
              pushSubBox(bucket, x, y, z, 0.43, 0.54, 0.43, 0.57, 0.72, 0.57, b, shadeSeed, 0xffb6, [15, 11, 6]);
            }
          } else if (shape === 'lantern') {
            pushSubBox(bucket, x, y, z, 0.25, 0.05, 0.25, 0.75, 0.72, 0.75, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'campfire') {
            pushSubBox(bucket, x, y, z, 0.1, 0, 0.2, 0.9, 0.32, 0.8, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'sign') {
            pushSubBox(bucket, x, y, z, 0.44, 0, 0.44, 0.56, 0.52, 0.56, b, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.08, 0.46, 0.43, 0.92, 0.94, 0.57, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'rail') {
            const isRailN = (nb) => nb === B.Rail || nb === B.PoweredRail;
            const alongX = isRailN(at(x + 1, y, z)) || isRailN(at(x - 1, y, z)) || isRailN(at(x + 1, y + 1, z)) || isRailN(at(x - 1, y + 1, z)) || isRailN(at(x + 1, y - 1, z)) || isRailN(at(x - 1, y - 1, z));
            const alongZ = isRailN(at(x, y, z + 1)) || isRailN(at(x, y, z - 1)) || isRailN(at(x, y + 1, z + 1)) || isRailN(at(x, y + 1, z - 1)) || isRailN(at(x, y - 1, z + 1)) || isRailN(at(x, y - 1, z - 1));
            const xAxis = alongX && !alongZ ? true : alongZ && !alongX ? false : ((meta & 1) !== 0);
            if (xAxis) pushSubBox(bucket, x, y, z, 0, 0, 0.08, 1, 0.10, 0.92, b, shadeSeed, cellLt, selfEm);
            else pushSubBox(bucket, x, y, z, 0.08, 0, 0, 0.92, 0.10, 1, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'hopper') {
            pushSubBox(bucket, x, y, z, 0.06, 0.56, 0.06, 0.94, 1.0, 0.94, b, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.24, 0.24, 0.24, 0.76, 0.56, 0.76, b, shadeSeed, cellLt, selfEm);
            pushSubBox(bucket, x, y, z, 0.36, 0.0, 0.36, 0.64, 0.24, 0.64, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'plate') {
            pushSubBox(bucket, x, y, z, 0.12, 0, 0.12, 0.88, 0.09, 0.88, b, shadeSeed, cellLt, selfEm);
          } else if (shape === 'custom' && Array.isArray(info.boxes)) {
            const dir = info.rotatable ? (meta & 3) : 0;
            const gateOpen = info.interact?.kind === 'toggle_gate' && (meta & 4) !== 0;
            const lightOff = info.interact?.kind === 'toggle_light' && (meta & 8) !== 0;
            const hasPerBoxEmit = info.boxes.some((x) => Array.isArray(x.emit));
            for (const bx of info.boxes) {
              if (gateOpen && bx.openHide) continue;
              if (lightOff && bx.litOnly) continue;
              let [x0, y0, z0] = bx.min;
              let [x1, y1, z1] = bx.max;
              if (gateOpen && bx.openLift) {
                y0 = Math.min(1.0, y0 + bx.openLift);
                y1 = Math.min(1.0, y1 + bx.openLift);
                if (y1 - y0 < 0.02) continue;
              }
              if (dir !== 0) {
                [x0, y0, z0, x1, y1, z1] = rotateUnitBoxXZ(x0, y0, z0, x1, y1, z1, dir);
              }
              const ft = bx.faceTile;
              let tOvr = -1;
              if (ft === 'top') tOvr = info.tiles.top;
              else if (ft === 'side') tOvr = info.tiles.side;
              else if (ft === 'bottom') tOvr = info.tiles.bottom;
              else if (ft === 'accent') tOvr = info.tiles.accent ?? info.tiles.top;
              const bxEm = lightOff ? null : (Array.isArray(bx.emit) ? bx.emit : (hasPerBoxEmit ? null : selfEm));
              const bxShade = shadeSeed * (bx.shade ?? 1);
              if (Array.isArray(bx.tilt) && (bx.tilt[0] !== 0 || bx.tilt[1] !== 0)) {
                const [tdx, tdz] = rotateTiltXZ(bx.tilt[0], bx.tilt[1], dir);
                pushTiltedBox(bucket, x, y, z, x0, y0, z0, x1, y1, z1, tdx, tdz, b, bxShade, cellLt, bxEm, 0, tOvr);
              } else {
                pushSubBox(bucket, x, y, z, x0, y0, z0, x1, y1, z1, b, bxShade, cellLt, bxEm, 0, tOvr);
              }
            }
          }
          continue;
        }

        const isWaterOrLava = isLiquid;
        const aboveBlk = at(x, y + 1, z);
        const coveredByIce = (b === B.Water || b === B.HotSpring) && aboveBlk === B.Ice;
        const lowerTop = isWaterOrLava && aboveBlk !== b && !coveredByIce;
        const liqMeta = isWaterOrLava && c.meta ? c.meta[idx] : 0;

        let waterDepth = -1;

        const shouldRotateBase = ROTATE_ALL_FACES.has(b);
        const isGrassTop = b === B.Grass || b === B.SavannaGrass;
        const isLeaf = SWAY_BLOCKS.has(b);

        for (let f = 0; f < 6; f++) {
          const { d, a1, a2, v, light } = F[f];
          const nx = x + d[0], ny = y + d[1], nz = z + d[2];
          if ((isLiquid || b === B.Ice) && (nx < 0 || nx >= SIZE || nz < 0 || nz >= SIZE) && !neighborChunk(nx, nz)) {
            continue;
          }
          if (coveredByIce && f === 2) continue;
          const adj = at(nx, ny, nz);

          if (b === B.Ice) {
            if (adj === B.Ice || isOpaque(adj)) continue;
            if (f === 3 && (adj === B.Water || adj === B.HotSpring)) continue;
          } else if (isWaterBucket) {
            if (adj === b || isOpaque(adj) || ((b === B.Water || b === B.HotSpring) && adj === B.Ice)) continue;
          } else if (info.render === 'cutout') {
            if (isOpaque(adj) || (b === B.Glass && adj === B.Glass)) continue;
          } else {
            if (isOpaque(adj)) continue;
          }

          if (b === B.Water && waterDepth < 0) {
            waterDepth = 0;
            for (let wy = y - 1; wy >= 1 && waterDepth < 15; wy--) {
              if (at(x, wy, z) !== B.Water) break;
              waterDepth++;
            }
          }

          const t = blockTile(b, f);
          const shade = light * shadeSeed;
          const rot = (shouldRotateBase || (isGrassTop && f === 2))
            ? (Math.floor(hash(ox + x, oz + z, (y * 7 + f) ^ w.seed) * 4) & 3)
            : 0;

          let hi4 = 0;
          if (b === B.Glass) {
            // CTM 4-bit 鄰邊連紋遮罩（bit0:上, bit1:右, bit2:下, bit3:左）
            const tdx = v[3][0] - v[0][0], tdy = v[3][1] - v[0][1], tdz = v[3][2] - v[0][2];
            const rdx = v[1][0] - v[0][0], rdy = v[1][1] - v[0][1], rdz = v[1][2] - v[0][2];
            if (at(x + tdx, y + tdy, z + tdz) === B.Glass) hi4 |= 1;
            if (at(x + rdx, y + rdy, z + rdz) === B.Glass) hi4 |= 2;
            if (at(x - tdx, y - tdy, z - tdz) === B.Glass) hi4 |= 4;
            if (at(x - rdx, y - rdy, z - rdz) === B.Glass) hi4 |= 8;
          } else if (isLeaf) {
            hi4 = 1;
          } else if (b === B.Water) {
            hi4 = waterDepth & 15;
          } else if (!isWaterBucket && (adj === B.Water || adj === B.HotSpring)) {
            hi4 = 2;
          }

          const airLight = hasChunkLight ? lightAt(nx, ny, nz, 0xf000) : 0xf000;
          let ao0 = 1, ao1 = 1, ao2 = 1, ao3 = 1;
          for (let j = 0; j < 4; j++) {
            const q = v[j];
            const s1 = q[a1] === 1 ? 1 : -1;
            const s2 = q[a2] === 1 ? 1 : -1;
            const d1x = a1 === 0 ? s1 : 0, d1y = a1 === 1 ? s1 : 0, d1z = a1 === 2 ? s1 : 0;
            const d2x = a2 === 0 ? s2 : 0, d2y = a2 === 1 ? s2 : 0, d2z = a2 === 2 ? s2 : 0;
            const p1x = nx + d1x, p1y = ny + d1y, p1z = nz + d1z;
            const p2x = nx + d2x, p2y = ny + d2y, p2z = nz + d2z;
            const pcx = nx + d1x + d2x, pcy = ny + d1y + d2y, pcz = nz + d1z + d2z;
            const o1 = isOpaque(at(p1x, p1y, p1z)) ? 1 : 0;
            const o2 = isOpaque(at(p2x, p2y, p2z)) ? 1 : 0;
            const oc = isOpaque(at(pcx, pcy, pcz)) ? 1 : 0;
            let ao = 1;
            if (!isWaterBucket) {
              const lvl = o1 && o2 ? 0 : 3 - (o1 + o2 + oc);
              ao = AO_CURVE[lvl];
            }
            if (j === 0) ao0 = ao;
            else if (j === 1) ao1 = ao;
            else if (j === 2) ao2 = ao;
            else ao3 = ao;

            const qy = lowerTop && q[1] === 1
              ? Math.round(Math.max(0.2, 0.9 - (liqMeta & 7) * 0.1) * POS_QUANT)
              : q[1] * POS_QUANT;
            bucket.p.push((x + q[0]) * POS_QUANT, y * POS_QUANT + qy, (z + q[2]) * POS_QUANT);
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
                const l1 = lightAt(p1x, p1y, p1z, airLight);
                skySum += unpackSky(l1); rSum += unpackR(l1); gSum += unpackG(l1); bSum += unpackB(l1); cnt++;
              }
              if (!o2) {
                const l2 = lightAt(p2x, p2y, p2z, airLight);
                skySum += unpackSky(l2); rSum += unpackR(l2); gSum += unpackG(l2); bSum += unpackB(l2); cnt++;
              }
              if (!oc && (!o1 || !o2)) {
                const l3 = lightAt(pcx, pcy, pcz, airLight);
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
          if (ao0 + ao2 >= ao1 + ao3) {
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
