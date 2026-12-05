// World：區塊、修改紀錄、dirty 標記（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, B, key, chunkCoord, index } from './constants.js';
import { BLOCKS } from './blocks.js';
import { generate } from './worldgen.js';

export class World {
  seed;
  chunks = new Map();
  edits = new Map();
  dirty = new Set();
  editCount = 0;
  changes = 0;
  editLimit = 24000;

  constructor(seed) {
    this.seed = seed;
  }

  static fromSave(data) {
    const w = new World(data.seed >>> 0);
    let total = 0;
    if (data.edits && typeof data.edits === 'object') {
      for (const [ck, pairs] of Object.entries(data.edits)) {
        const m = new Map();
        for (const [i, b] of pairs) m.set(i, b);
        if (m.size > 0) {
          w.edits.set(ck, m);
          total += m.size;
        }
      }
    }
    w.editCount = total;
    return w;
  }

  get(x, y, z, missing = 0) {
    if (y < 0) return B.Bedrock;
    if (y >= HEIGHT) return B.Air;
    const cx = chunkCoord(x), cz = chunkCoord(z), c = this.chunks.get(key(cx, cz));
    return c ? c.blocks[index(x - cx * SIZE, y, z - cz * SIZE)] : missing;
  }

  load(cx, cz) {
    const k = key(cx, cz);
    if (this.chunks.has(k)) return;
    const c = generate(cx, cz, this.seed);
    this.edits.get(k)?.forEach((b, i) => c.blocks[i] = b);
    this.chunks.set(k, c);
    this.mark(cx, cz);
  }

  putChunk(cx, cz, blocks) {
    const k = key(cx, cz);
    this.edits.get(k)?.forEach((b, i) => blocks[i] = b);
    this.chunks.set(k, { cx, cz, blocks });
    this.dirty.delete(k);
  }

  unload(cx, cz) {
    const k = key(cx, cz);
    this.chunks.delete(k);
    this.dirty.delete(k);
    this.mark(cx, cz);
  }

  mark(cx, cz) {
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(cx + dx, cz + dz);
      if (this.chunks.has(k)) this.dirty.add(k);
    }
  }

  set(x, y, z, b) {
    if (y <= 0 || y >= HEIGHT || b < 0 || b >= BLOCKS.length) return false;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz), c = this.chunks.get(k);
    if (!c) return false;
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    if (c.blocks[i] === b) return false;
    let e = this.edits.get(k);
    if (!e?.has(i) && this.editCount >= this.editLimit) return false;
    if (!e) {
      e = new Map();
      this.edits.set(k, e);
    }
    if (!e.has(i)) this.editCount++;
    e.set(i, b);
    this.changes++;
    c.blocks[i] = b;
    this.dirty.add(k);
    for (const [yes, dx, dz] of [[lx === 0, -1, 0], [lx === 15, 1, 0], [lz === 0, 0, -1], [lz === 15, 0, 1]]) {
      const n = key(cx + dx, cz + dz);
      if (yes && this.chunks.has(n)) this.dirty.add(n);
    }
    return true;
  }

  target(x, z, r) {
    const cx = chunkCoord(x), cz = chunkCoord(z), out = [];
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) out.push({ cx: cx + dx, cz: cz + dz, d: dx * dx + dz * dz });
    return out.sort((a, b) => a.d - b.d);
  }
}
