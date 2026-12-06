// 真體素雙通道彩色光照引擎：16-bit SkyLight(4b) + R(4b) + G(4b) + B(4b)（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, key, chunkCoord, index } from './constants.js';
import { isOpaque, blockOf } from './blocks.js';

export const MAX_LIGHT = 15;

const LEAF_IDS = new Set([
  B.Leaves,
  B.SpruceLeaves,
  B.JungleLeaves,
  B.BirchLeaves,
  B.CherryLeaves,
  B.CrimsonLeaves,
]);

export function packLight(sky, r, g, b) {
  return ((sky & 15) << 12) | ((r & 15) << 8) | ((g & 15) << 4) | (b & 15);
}

export const unpackSky = (v) => (v >> 12) & 15;
export const unpackR = (v) => (v >> 8) & 15;
export const unpackG = (v) => (v >> 4) & 15;
export const unpackB = (v) => v & 15;

export function blockEmission(id) {
  const info = blockOf(id);
  if (Array.isArray(info.emit)) return info.emit;
  if (id === B.GlowCrystal) return [4, 15, 13];
  return null;
}

export function lightOpacity(id) {
  if (!id || id === B.Glass) return 0;
  if (id === B.Water || id === B.Ice || id === B.HotSpring) return 2;
  if (id === B.Lava) return 15;
  if (LEAF_IDS.has(id)) return 1;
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
const addQ = new Int32Array(65536);

function readNeighborLight(world, cx, cz, lx, ly, lz, selfLight) {
  if (ly < 0) return 0;
  if (ly >= HEIGHT) return 0xf000;
  if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) {
    return selfLight[index(lx, ly, lz)];
  }
  const ncx = cx + Math.floor(lx / SIZE);
  const ncz = cz + Math.floor(lz / SIZE);
  const nb = world.chunks.get(key(ncx, ncz));
  if (!nb || !nb.light) return -1;
  return nb.light[index(lx - Math.floor(lx / SIZE) * SIZE, ly, lz - Math.floor(lz / SIZE) * SIZE)];
}

function getWorldBlockSafe(world, c, cx, cz, wx, wy, wz) {
  if (wy < 0) return world.get(wx, wy, wz);
  if (wy >= HEIGHT) return B.Air;
  const lx = wx - cx * SIZE, lz = wz - cz * SIZE;
  if (lx >= 0 && lx < SIZE && lz >= 0 && lz < SIZE) return c.blocks[index(lx, wy, lz)];
  return world.get(wx, wy, wz);
}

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
      const op = lightOpacity(blocks[ni]);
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
        const op = lightOpacity(b);
        if (op >= 15) {
          sky = 0;
        } else if (op > 0) {
          sky = Math.max(0, sky - op);
        }
        const em = blockEmission(b);
        if (em) {
          light[i] = packLight(sky, em[0], em[1], em[2]);
          emitIndices.push(i);
        } else if (sky > 0) {
          light[i] = sky << 12;
        }
      }
    }
  }

  // Pass 2：從已計算光照的鄰近區塊邊界匯入天光與色光，並僅將能向暗處擴散的種子推入佇列
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y <= topY; y++) {
        const i = index(x, y, z);
        let packed = light[i];
        let sky = unpackSky(packed);
        const opSelf = lightOpacity(blocks[i]);

        if (opSelf < 15 && (x === 0 || x === SIZE - 1 || z === 0 || z === SIZE - 1)) {
          const edges = [];
          if (x === 0) edges.push([-1, 0]);
          if (x === SIZE - 1) edges.push([1, 0]);
          if (z === 0) edges.push([0, -1]);
          if (z === SIZE - 1) edges.push([0, 1]);
          for (const [dx, dz] of edges) {
            const nbChunk = world.chunks.get(key(cx + dx, cz + dz));
            if (!nbChunk) continue;
            const np = readNeighborLight(world, cx, cz, x + dx, y, z + dz, light);
            if (np < 0) {
              // 鄰近區塊已載入方塊但尚未計算 light 時，就地檢查該柱上方開放狀態避免接縫漏暗
              const nbBlock = getWorldBlockSafe(world, chunk, cx, cz, ox + x + dx, y, oz + z + dz);
              if (lightOpacity(nbBlock) < 15 && y >= topY - 4) {
                let clearUp = true;
                for (let uy = y + 1; uy <= topY; uy++) {
                  if (lightOpacity(world.get(ox + x + dx, uy, oz + z + dz)) > 0) {
                    clearUp = false;
                    break;
                  }
                }
                if (clearUp) sky = Math.max(sky, Math.max(0, 15 - Math.max(1, opSelf)));
              }
              continue;
            }
            const dec = Math.max(1, opSelf);
            const ns = unpackSky(np) - dec;
            const nr = unpackR(np) - dec;
            const ng = unpackG(np) - dec;
            const nb = unpackB(np) - dec;
            if (ns > sky) sky = ns;
            if (nr > unpackR(packed) || ng > unpackG(packed) || nb > unpackB(packed)) {
              packed = packLight(
                sky,
                Math.max(unpackR(packed), nr),
                Math.max(unpackG(packed), ng),
                Math.max(unpackB(packed), nb),
              );
              emitIndices.push(i);
            }
          }
          light[i] = (packed & 0x0fff) | (sky << 12);
        }

        if (sky > 1 && skyTail < LOCAL_CAP - 1) {
          const needSpread =
            (x > 0 && ((light[index(x - 1, y, z)] >> 12) & 15) < sky - 1 && lightOpacity(blocks[index(x - 1, y, z)]) < 15) ||
            (x < SIZE - 1 && ((light[index(x + 1, y, z)] >> 12) & 15) < sky - 1 && lightOpacity(blocks[index(x + 1, y, z)]) < 15) ||
            (z > 0 && ((light[index(x, y, z - 1)] >> 12) & 15) < sky - 1 && lightOpacity(blocks[index(x, y, z - 1)]) < 15) ||
            (z < SIZE - 1 && ((light[index(x, y, z + 1)] >> 12) & 15) < sky - 1 && lightOpacity(blocks[index(x, y, z + 1)]) < 15) ||
            (y > 0 && ((light[index(x, y - 1, z)] >> 12) & 15) < sky - 1 && lightOpacity(blocks[index(x, y - 1, z)]) < 15) ||
            (y < topY && ((light[index(x, y + 1, z)] >> 12) & 15) < sky - 1 && lightOpacity(blocks[index(x, y + 1, z)]) < 15);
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
  const touched = new Set();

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
    const idx = index(x - cx * SIZE, y, z - cz * SIZE);
    const cur = l[idx];
    const nextPacked = (cur & invMask) | ((val & 15) << shift);
    if (nextPacked !== cur) {
      l[idx] = nextPacked;
      touched.add(ck);
      world.dirty.add(ck);
    }
  };

  let remTail = 0;
  let remHead = 0;
  let addTail = 0;
  let addHead = 0;

  if (allowSky) {
    // 沿修改行 (wx, wz) 向下更新垂直天光柱至任意深度 y >= 1
    let curSky = wy + 1 >= HEIGHT ? 15 : getCh(wx, wy + 1, wz);
    for (let y = Math.min(HEIGHT - 1, wy); y >= 1; y--) {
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
        if (addTail < addQ.length) addQ[addTail++] = packRel(0, y, 0);
      } else if (curSky === 0 && old === 0) {
        break;
      }
    }

    for (const [dx, dy, dz] of DIRS) {
      const ny = wy + dy;
      if (ny >= 0 && ny < HEIGHT && getCh(wx + dx, ny, wz + dz) > 1 && addTail < addQ.length) {
        addQ[addTail++] = packRel(dx, ny, dz);
      }
    }
  } else {
    const chIdx = shift === 8 ? 0 : shift === 4 ? 1 : 2;
    const b = world.get(wx, wy, wz);
    const em = blockEmission(b);
    const newEm = em ? em[chIdx] : 0;
    const oldVal = getCh(wx, wy, wz);

    if (oldVal > newEm) {
      setCh(wx, wy, wz, 0);
      remQ[remTail++] = packRel(0, wy, 0);
      remQ[remTail++] = oldVal;
    }
    if (newEm > 0) {
      setCh(wx, wy, wz, newEm);
      addQ[addTail++] = packRel(0, wy, 0);
    }
    for (const [dx, dy, dz] of DIRS) {
      const ny = wy + dy;
      if (ny >= 0 && ny < HEIGHT && getCh(wx + dx, ny, wz + dz) > 1 && addTail < addQ.length) {
        addQ[addTail++] = packRel(dx, ny, dz);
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
        const nbEm = blockEmission(world.get(nx, ny, nz));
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
      } else if (addTail < addQ.length) {
        addQ[addTail++] = packRel(ndx, ny, ndz);
      }
    }
  }

  for (const [loc, nx, ny, nz, emVal] of localEmitters) {
    if (getCh(nx, ny, nz) < emVal) setCh(nx, ny, nz, emVal);
    if (addTail < addQ.length) addQ[addTail++] = loc;
  }

  // Light re-flood BFS
  while (addHead < addTail) {
    const packedCoord = addQ[addHead++];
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
        if (addTail < addQ.length) addQ[addTail++] = packRel(ndx, ny, ndz);
      }
    }
  }

  for (const ck of touched) {
    const c = world.chunks.get(ck);
    if (c) world.mark(c.cx, c.cz);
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
