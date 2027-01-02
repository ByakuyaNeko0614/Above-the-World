// 真體素雙通道彩色光照引擎：16-bit SkyLight(4b) + R(4b) + G(4b) + B(4b)（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, key, chunkCoord, index } from './constants.js';
import { BLOCKS, isOpaque, blockOf } from './blocks.js';

export const MAX_LIGHT = 15;

const LEAF_IDS = new Set([
  B.Leaves,
  B.SpruceLeaves,
  B.JungleLeaves,
  B.BirchLeaves,
  B.CherryLeaves,
  B.CrimsonLeaves,
]);

const OPACITY_LUT = new Uint8Array(Math.max(256, BLOCKS.length + 1));
const EMIT_LUT = new Array(Math.max(256, BLOCKS.length + 1)).fill(null);
for (let id = 0; id < BLOCKS.length; id++) {
  const info = BLOCKS[id];
  if (!info) continue;
  if (!id || id === B.Glass) OPACITY_LUT[id] = 0;
  else if (id === B.Water || id === B.Ice || id === B.HotSpring) OPACITY_LUT[id] = 2;
  else if (id === B.Lava) OPACITY_LUT[id] = 15;
  else if (LEAF_IDS.has(id)) OPACITY_LUT[id] = 1;
  else OPACITY_LUT[id] = info.render === 'opaque' ? 15 : 0;

  if (Array.isArray(info.emit)) EMIT_LUT[id] = info.emit;
  else if (id === B.GlowCrystal) EMIT_LUT[id] = [4, 15, 13];
}

export function packLight(sky, r, g, b) {
  return ((sky & 15) << 12) | ((r & 15) << 8) | ((g & 15) << 4) | (b & 15);
}

export const unpackSky = (v) => (v >> 12) & 15;
export const unpackR = (v) => (v >> 8) & 15;
export const unpackG = (v) => (v >> 4) & 15;
export const unpackB = (v) => v & 15;

export function blockEmission(id, meta = 0) {
  if ((meta & 8) !== 0 && blockOf(id).interact?.kind === 'toggle_light') return null;
  if (id >= 0 && id < EMIT_LUT.length) return EMIT_LUT[id];
  const info = blockOf(id);
  if (Array.isArray(info.emit)) return info.emit;
  return id === B.GlowCrystal ? [4, 15, 13] : null;
}

export function lightOpacity(id) {
  if (id >= 0 && id < OPACITY_LUT.length) return OPACITY_LUT[id];
  return isOpaque(id) ? 15 : 0;
}

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

// 本地 BFS 使用平坦 Int32Array 環形佇列避免 GC 壓力與回繞提前中止
const LOCAL_CAP = 131072;
const LOCAL_MASK = LOCAL_CAP - 1;
const qBuf = new Int32Array(LOCAL_CAP);
const remQ = new Int32Array(LOCAL_CAP);
const addQ = new Int32Array(LOCAL_CAP);

function propagateLocalChannel(c, shift, mask, seedCount, allowDownFreeSky) {
  const light = c.light;
  const blocks = c.blocks;
  let head = 0;
  let tail = seedCount & LOCAL_MASK;
  let qCount = Math.min(seedCount, LOCAL_CAP);
  const invMask = (~mask) & 0xffff;

  while (qCount > 0) {
    const idx = qBuf[head];
    head = (head + 1) & LOCAL_MASK;
    qCount--;
    const val = (light[idx] >> shift) & 15;
    if (val <= 1 && !(allowDownFreeSky && val === 1)) continue;

    const x = idx & 15;
    const z = (idx >> 4) & 15;
    const y = idx >> 8;

    for (let d = 0; d < 6; d++) {
      const dx = DIRS[d][0], dy = DIRS[d][1], dz = DIRS[d][2];
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (nx < 0 || nx >= SIZE || nz < 0 || nz >= SIZE || ny < 0 || ny >= HEIGHT) continue;
      const ni = index(nx, ny, nz);
      const nb = blocks[ni];
      const op = nb < OPACITY_LUT.length ? OPACITY_LUT[nb] : 15;
      if (op >= 15) continue;
      const decay = (allowDownFreeSky && dy === -1 && val === 15 && op === 0) ? 0 : Math.max(1, op);
      const next = val - decay;
      if (next <= ((light[ni] >> shift) & 15)) continue;
      light[ni] = (light[ni] & invMask) | (next << shift);
      if (qCount < LOCAL_CAP) {
        qBuf[tail] = ni;
        tail = (tail + 1) & LOCAL_MASK;
        qCount++;
      }
    }
  }
}

export function computeChunkLight(world, chunk) {
  if (!chunk || !chunk.blocks) return null;
  const light = world.ensureLight(chunk);
  const blocks = chunk.blocks;
  const { cx, cz } = chunk;
  const ox = cx * SIZE, oz = cz * SIZE;

  let topY = 0;
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (blocks[i]) {
      topY = Math.min(HEIGHT - 1, Math.floor(i / (SIZE * SIZE)) + 1);
      break;
    }
  }

  // 高於最高方塊以上的空氣直接填入全滿天光 15
  light.fill(0);
  if (topY + 1 < HEIGHT) {
    light.fill(0xf000, (topY + 1) * SIZE * SIZE);
  }

  let skyTail = 0;
  const emitIndices = [];

  // Pass 1：逐柱向下垂直透光與統計光源方塊
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      let sky = 15;
      for (let y = topY; y >= 0; y--) {
        const i = index(x, y, z);
        const b = blocks[i];
        const op = b < OPACITY_LUT.length ? OPACITY_LUT[b] : 15;
        if (op >= 15) {
          sky = 0;
        } else if (op > 0) {
          sky = Math.max(0, sky - op);
        }
        const em = (chunk.meta && (chunk.meta[i] & 8) !== 0)
          ? blockEmission(b, chunk.meta[i])
          : (b < EMIT_LUT.length ? EMIT_LUT[b] : null);
        if (em) {
          light[i] = packLight(sky, em[0], em[1], em[2]);
          emitIndices.push(i);
        } else if (sky > 0) {
          light[i] = sky << 12;
        }
      }
    }
  }

  // Pass 2：預取四鄰區塊參考，以 y → z → x 快取友善順序匯入邊界光與播種
  const cNX = world.chunks.get(key(cx - 1, cz)) || null;
  const cPX = world.chunks.get(key(cx + 1, cz)) || null;
  const cNZ = world.chunks.get(key(cx, cz - 1)) || null;
  const cPZ = world.chunks.get(key(cx, cz + 1)) || null;

  let importTopY = topY;
  for (const nb of [cNX, cPX, cNZ, cPZ]) {
    if (!nb || !nb.blocks) continue;
    for (let i = nb.blocks.length - 1; i >= (importTopY + 1) * SIZE * SIZE; i--) {
      if (nb.blocks[i] || (nb.light && (nb.light[i] & 0x0fff) !== 0)) {
        importTopY = Math.min(HEIGHT - 1, Math.floor(i / (SIZE * SIZE)) + 1);
        break;
      }
    }
  }

  const importEdge = (nbChunk, nlx, ny, nlz, curPacked, curSky, opSelf) => {
    if (!nbChunk) return [curPacked, curSky, false];
    const ni = index(nlx, ny, nlz);
    if (!nbChunk.light) {
      const nbBlock = nbChunk.blocks[ni];
      const nbOp = nbBlock < OPACITY_LUT.length ? OPACITY_LUT[nbBlock] : 15;
      if (nbOp < 15 && ny >= topY - 4) {
        let clearUp = true;
        for (let uy = ny + 1; uy < HEIGHT; uy++) {
          const ub = nbChunk.blocks[index(nlx, uy, nlz)];
          if ((ub < OPACITY_LUT.length ? OPACITY_LUT[ub] : 15) > 0) {
            clearUp = false;
            break;
          }
        }
        if (clearUp) {
          const nextSky = Math.max(curSky, Math.max(0, 15 - Math.max(1, opSelf)));
          return [curPacked, nextSky, false];
        }
      }
      return [curPacked, curSky, false];
    }
    const np = nbChunk.light[ni];
    const dec = Math.max(1, opSelf);
    const ns = ((np >> 12) & 15) - dec;
    const nr = ((np >> 8) & 15) - dec;
    const ng = ((np >> 4) & 15) - dec;
    const nb = (np & 15) - dec;
    let sky = ns > curSky ? ns : curSky;
    const pr = (curPacked >> 8) & 15, pg = (curPacked >> 4) & 15, pb = curPacked & 15;
    if (nr > pr || ng > pg || nb > pb) {
      return [packLight(sky, nr > pr ? nr : pr, ng > pg ? ng : pg, nb > pb ? nb : pb), sky, true];
    }
    return [curPacked, sky, false];
  };

  for (let y = 0; y <= importTopY; y++) {
    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) {
        const i = index(x, y, z);
        let packed = light[i];
        let sky = (packed >> 12) & 15;
        const bSelf = blocks[i];
        const opSelf = bSelf < OPACITY_LUT.length ? OPACITY_LUT[bSelf] : 15;

        if (opSelf < 15 && (x === 0 || x === 15 || z === 0 || z === 15)) {
          let emitted = false;
          if (x === 0 && cNX) {
            const r = importEdge(cNX, 15, y, z, packed, sky, opSelf);
            packed = r[0]; sky = r[1]; if (r[2]) emitted = true;
          }
          if (x === 15 && cPX) {
            const r = importEdge(cPX, 0, y, z, packed, sky, opSelf);
            packed = r[0]; sky = r[1]; if (r[2]) emitted = true;
          }
          if (z === 0 && cNZ) {
            const r = importEdge(cNZ, x, y, 15, packed, sky, opSelf);
            packed = r[0]; sky = r[1]; if (r[2]) emitted = true;
          }
          if (z === 15 && cPZ) {
            const r = importEdge(cPZ, x, y, 0, packed, sky, opSelf);
            packed = r[0]; sky = r[1]; if (r[2]) emitted = true;
          }
          if (emitted) emitIndices.push(i);
          light[i] = (packed & 0x0fff) | (sky << 12);
        }

        if (sky > 1 && skyTail < LOCAL_CAP - 1) {
          const sLim = sky - 1;
          const needSpread =
            (x > 0 && ((light[i - 1] >> 12) & 15) < sLim && OPACITY_LUT[blocks[i - 1]] < 15) ||
            (x < 15 && ((light[i + 1] >> 12) & 15) < sLim && OPACITY_LUT[blocks[i + 1]] < 15) ||
            (z > 0 && ((light[i - 16] >> 12) & 15) < sLim && OPACITY_LUT[blocks[i - 16]] < 15) ||
            (z < 15 && ((light[i + 16] >> 12) & 15) < sLim && OPACITY_LUT[blocks[i + 16]] < 15) ||
            (y > 0 && ((light[i - 256] >> 12) & 15) < sLim && OPACITY_LUT[blocks[i - 256]] < 15) ||
            (y < importTopY && ((light[i + 256] >> 12) & 15) < sLim && OPACITY_LUT[blocks[i + 256]] < 15);
          if (needSpread) qBuf[skyTail++] = i;
        }
      }
    }
  }

  // Pass 3：天光水平＋垂直 BFS
  propagateLocalChannel(chunk, 12, 0xf000, skyTail, true);

  // Pass 4：RGB 色光三通道 BFS
  if (emitIndices.length > 0) {
    const channels = [
      [8, 0x0f00],
      [4, 0x00f0],
      [0, 0x000f],
    ];
    for (const [shift, mask] of channels) {
      let seedCount = 0;
      for (let j = 0; j < emitIndices.length && seedCount < LOCAL_CAP - 1; j++) {
        const ei = emitIndices[j];
        if (((light[ei] >> shift) & 15) > 1) {
          qBuf[seedCount++] = ei;
        }
      }
      if (seedCount > 0) {
        propagateLocalChannel(chunk, shift, mask, seedCount, false);
      }
    }
  }

  return light;
}

const packRel = (dx, y, dz) => ((y & 0xff) << 12) | (((dz + 16) & 0x3f) << 6) | ((dx + 16) & 0x3f);
const relDx = (p) => (p & 0x3f) - 16;
const relDz = (p) => ((p >> 6) & 0x3f) - 16;
const relY = (p) => (p >> 12) & 0xff;

function updateWorldChannel(world, wx, wy, wz, shift, mask, allowSky) {
  const invMask = (~mask) & 0xffff;
  const borderTouched = new Set();
  const minY = (world.activeDim === 'aetheris' || world.activeDim === 'astral_rift') ? 0 : 1;

  const getCh = (x, y, z) => {
    if (y < 0) return 0;
    if (y >= HEIGHT) return allowSky ? 15 : 0;
    const cx = chunkCoord(x), cz = chunkCoord(z);
    const c = world.chunks.get(key(cx, cz));
    if (!c || !c.light) return 0;
    return (c.light[index(x - cx * SIZE, y, z - cz * SIZE)] >> shift) & 15;
  };

  const setCh = (x, y, z, val) => {
    if (y < 0 || y >= HEIGHT) return;
    const cx = chunkCoord(x), cz = chunkCoord(z), ck = key(cx, cz);
    const c = world.chunks.get(ck);
    if (!c) return;
    const l = world.ensureLight(c);
    const lx = x - cx * SIZE, lz = z - cz * SIZE;
    const idx = index(lx, y, lz);
    const cur = l[idx];
    const nextPacked = (cur & invMask) | ((val & 15) << shift);
    if (nextPacked !== cur) {
      l[idx] = nextPacked;
      world.dirty.add(ck);
      if (lx === 0) borderTouched.add(key(cx - 1, cz));
      if (lx === 15) borderTouched.add(key(cx + 1, cz));
      if (lz === 0) borderTouched.add(key(cx, cz - 1));
      if (lz === 15) borderTouched.add(key(cx, cz + 1));
      if (lx === 0 && lz === 0) borderTouched.add(key(cx - 1, cz - 1));
      if (lx === 0 && lz === 15) borderTouched.add(key(cx - 1, cz + 1));
      if (lx === 15 && lz === 0) borderTouched.add(key(cx + 1, cz - 1));
      if (lx === 15 && lz === 15) borderTouched.add(key(cx + 1, cz + 1));
    }
  };

  let remTail = 0;
  let remHead = 0;
  let addTail = 0;
  let addHead = 0;
  let addCount = 0;
  const pushAdd = (p) => {
    if (addCount < LOCAL_CAP) {
      addQ[addTail] = p;
      addTail = (addTail + 1) & LOCAL_MASK;
      addCount++;
    }
  };

  if (allowSky) {
    // 沿修改行 (wx, wz) 向下更新垂直天光柱（與 Pass 1 衰減規則一致）
    let curSky = wy + 1 >= HEIGHT ? 15 : getCh(wx, wy + 1, wz);
    for (let y = Math.min(HEIGHT - 1, wy); y >= minY; y--) {
      const b = world.get(wx, y, wz);
      const op = lightOpacity(b);
      if (op >= 15) curSky = 0;
      else if (op > 0) curSky = Math.max(0, curSky - op);
      const old = getCh(wx, y, wz);
      if (curSky < old) {
        if (remTail + 2 < remQ.length) {
          remQ[remTail++] = packRel(0, y, 0);
          remQ[remTail++] = old;
        }
        setCh(wx, y, wz, curSky);
      } else if (curSky > old) {
        setCh(wx, y, wz, curSky);
        pushAdd(packRel(0, y, 0));
      } else if (curSky === 0 && old === 0) {
        break;
      }
    }

    for (const [dx, dy, dz] of DIRS) {
      const ny = wy + dy;
      if (ny >= 0 && ny < HEIGHT && getCh(wx + dx, ny, wz + dz) > 1) {
        pushAdd(packRel(dx, ny, dz));
      }
    }
  } else {
    const chIdx = shift === 8 ? 0 : shift === 4 ? 1 : 2;
    const b = world.get(wx, wy, wz);
    const em = blockEmission(b, world.getMeta?.(wx, wy, wz) ?? 0);
    const newEm = em ? em[chIdx] : 0;
    const oldVal = getCh(wx, wy, wz);

    if (oldVal > newEm) {
      setCh(wx, wy, wz, 0);
      remQ[remTail++] = packRel(0, wy, 0);
      remQ[remTail++] = oldVal;
    }
    if (newEm > 0) {
      setCh(wx, wy, wz, newEm);
      pushAdd(packRel(0, wy, 0));
    }
    for (const [dx, dy, dz] of DIRS) {
      const ny = wy + dy;
      if (ny >= 0 && ny < HEIGHT && getCh(wx + dx, ny, wz + dz) > 1) {
        pushAdd(packRel(dx, ny, dz));
      }
    }
  }

  // Dark removal BFS（X/Z 相對編輯點限制 <= 15，Y 可覆蓋整根光柱範圍）
  const localEmitters = [];
  while (remHead < remTail) {
    const packedCoord = remQ[remHead++];
    const oldLevel = remQ[remHead++];
    const dx = relDx(packedCoord);
    const y = relY(packedCoord);
    const dz = relDz(packedCoord);

    for (let d = 0; d < 6; d++) {
      const ndx = dx + DIRS[d][0], ny = y + DIRS[d][1], ndz = dz + DIRS[d][2];
      if (Math.abs(ndx) > 15 || Math.abs(ndz) > 15 || ny < 0 || ny >= HEIGHT) continue;
      const nx = wx + ndx, nz = wz + ndz;
      const nVal = getCh(nx, ny, nz);
      if (nVal === 0) continue;

      if (!allowSky) {
        const nbEm = blockEmission(world.get(nx, ny, nz), world.getMeta?.(nx, ny, nz) ?? 0);
        const chIdx = shift === 8 ? 0 : shift === 4 ? 1 : 2;
        if (nbEm && nbEm[chIdx] > 0) {
          localEmitters.push([packRel(ndx, ny, ndz), nx, ny, nz, nbEm[chIdx]]);
        }
      }

      if (nVal < oldLevel) {
        setCh(nx, ny, nz, 0);
        if (remTail + 2 < remQ.length) {
          remQ[remTail++] = packRel(ndx, ny, ndz);
          remQ[remTail++] = nVal;
        }
      } else {
        pushAdd(packRel(ndx, ny, ndz));
      }
    }
  }

  for (const [loc, nx, ny, nz, emVal] of localEmitters) {
    if (getCh(nx, ny, nz) < emVal) setCh(nx, ny, nz, emVal);
    pushAdd(loc);
  }

  // Light re-flood BFS
  while (addCount > 0) {
    const packedCoord = addQ[addHead];
    addHead = (addHead + 1) & LOCAL_MASK;
    addCount--;
    const dx = relDx(packedCoord);
    const y = relY(packedCoord);
    const dz = relDz(packedCoord);
    const x = wx + dx, z = wz + dz;
    const level = getCh(x, y, z);
    if (level <= 1) continue;

    for (let d = 0; d < 6; d++) {
      const ndx = dx + DIRS[d][0], ny = y + DIRS[d][1], ndz = dz + DIRS[d][2];
      if (Math.abs(ndx) > 15 || Math.abs(ndz) > 15 || ny < 0 || ny >= HEIGHT) continue;
      const nx = wx + ndx, nz = wz + ndz;
      const cx = chunkCoord(nx), cz = chunkCoord(nz);
      if (!world.chunks.has(key(cx, cz))) continue;
      const b = world.get(nx, ny, nz);
      const op = lightOpacity(b);
      if (op >= 15) continue;
      const decay = (allowSky && DIRS[d][1] === -1 && level === 15 && op === 0) ? 0 : Math.max(1, op);
      const next = level - decay;
      if (next > getCh(nx, ny, nz)) {
        setCh(nx, ny, nz, next);
        pushAdd(packRel(ndx, ny, ndz));
      }
    }
  }

  for (const nk of borderTouched) {
    if (world.chunks.has(nk)) world.dirty.add(nk);
  }
}

export function updateLightAround(world, wx, wy, wz) {
  if (!world || wy < 0 || wy >= HEIGHT) return;
  const cx = chunkCoord(wx), cz = chunkCoord(wz);
  const c = world.chunks.get(key(cx, cz));
  if (!c) return;
  if (!c.light) computeChunkLight(world, c);

  updateWorldChannel(world, wx, wy, wz, 12, 0xf000, true);
  updateWorldChannel(world, wx, wy, wz, 8, 0x0f00, false);
  updateWorldChannel(world, wx, wy, wz, 4, 0x00f0, false);
  updateWorldChannel(world, wx, wy, wz, 0, 0x000f, false);
}
