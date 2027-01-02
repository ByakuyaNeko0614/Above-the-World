// World：多維度區塊容器、方塊修改紀錄、延遲 meta／light 資料層與 dirty 標記（純邏輯，不碰 DOM）。
import { SIZE, HEIGHT, DEFAULT_DIM, B, key, chunkCoord, index } from './constants.js';
import { BLOCKS } from './blocks.js';
import { generateDimensionChunk } from './dimensions.js';
import { BlockEntityStore } from './blockEntities.js';

const DEFAULT_SKY_LIGHT = 0xf000;

function makeBucket() {
  return {
    chunks: new Map(),
    edits: new Map(),
    metaEdits: new Map(),
    dirty: new Set(),
    chunkEntities: new Map(),
  };
}

export class World {
  seed;
  activeDim = DEFAULT_DIM;
  dimensions = new Map();
  blockEntities = new BlockEntityStore();
  editCount = 0;
  changes = 0;
  blockChanges = 0;
  editLimit = 800000;

  constructor(seed) {
    this.seed = seed;
    const initialBucket = makeBucket();
    this.dimensions.set(DEFAULT_DIM, initialBucket);
    this._activeBucket = initialBucket;
  }

  get chunks() {
    return this._activeBucket.chunks;
  }

  get edits() {
    return this._activeBucket.edits;
  }

  get metaEdits() {
    return this._activeBucket.metaEdits;
  }

  get dirty() {
    return this._activeBucket.dirty;
  }

  get chunkEntities() {
    return this._activeBucket.chunkEntities;
  }

  exportChunkEntities() {
    const out = {};
    for (const [dimId, bucket] of this.dimensions) {
      if (!bucket?.chunkEntities) continue;
      for (const [ck, list] of bucket.chunkEntities) {
        if (Array.isArray(list) && list.length > 0) {
          out[`${dimId}:${ck}`] = list.slice(0, 8);
        }
      }
    }
    return out;
  }

  getDimensionBucket(dim = this.activeDim) {
    if (dim === this.activeDim && this._activeBucket) return this._activeBucket;
    const id = typeof dim === 'string' && dim.trim() ? dim.trim() : DEFAULT_DIM;
    let b = this.dimensions.get(id);
    if (!b) {
      b = makeBucket();
      this.dimensions.set(id, b);
    }
    return b;
  }

  setDimension(dim) {
    const id = typeof dim === 'string' && dim.trim() ? dim.trim() : DEFAULT_DIM;
    let b = this.dimensions.get(id);
    if (!b) {
      b = makeBucket();
      this.dimensions.set(id, b);
    }
    this.activeDim = id;
    this._activeBucket = b;
    return id;
  }

  static fromSave(data) {
    const w = new World(data.seed >>> 0);
    let total = 0;

    const loadEditsIntoBucket = (bucket, editsObj, metaObj) => {
      if (editsObj && typeof editsObj === 'object') {
        for (const [ck, pairs] of Object.entries(editsObj)) {
          if (!Array.isArray(pairs)) continue;
          const m = new Map();
          for (const [i, b] of pairs) m.set(i, b);
          if (m.size > 0) {
            bucket.edits.set(ck, m);
            total += m.size;
          }
        }
      }
      if (metaObj && typeof metaObj === 'object') {
        for (const [ck, pairs] of Object.entries(metaObj)) {
          if (!Array.isArray(pairs)) continue;
          const m = new Map();
          for (const [i, v] of pairs) m.set(i, v & 0xff);
          if (m.size > 0) bucket.metaEdits.set(ck, m);
        }
      }
    };

    if (data.dimensions && typeof data.dimensions === 'object') {
      for (const [dimId, dimData] of Object.entries(data.dimensions)) {
        if (!dimData || typeof dimData !== 'object') continue;
        const bucket = w.getDimensionBucket(dimId);
        loadEditsIntoBucket(bucket, dimData.edits, dimData.metaEdits);
      }
    } else if (data.edits && typeof data.edits === 'object') {
      loadEditsIntoBucket(w.getDimensionBucket(DEFAULT_DIM), data.edits, data.metaEdits);
    }

    if (typeof data.activeDim === 'string' && data.activeDim.trim()) {
      w.setDimension(data.activeDim.trim());
    }
    if (data.blockEntities) {
      w.blockEntities = BlockEntityStore.fromJSON(data.blockEntities);
    }
    if (data.chunkEntities && typeof data.chunkEntities === 'object') {
      for (const [fullKey, list] of Object.entries(data.chunkEntities)) {
        if (!Array.isArray(list) || list.length === 0) continue;
        const colon = fullKey.indexOf(':');
        if (colon <= 0) continue;
        const dimId = fullKey.slice(0, colon);
        const ck = fullKey.slice(colon + 1);
        w.getDimensionBucket(dimId).chunkEntities.set(ck, list.slice(0, 8));
      }
    }
    w.editCount = total;
    w.editLimit = Math.max(w.editLimit, total + 120000);
    return w;
  }

  get(x, y, z, missing = 0) {
    if (y < 0) return (this.activeDim === 'aetheris' || this.activeDim === 'astral_rift') ? B.Air : B.Bedrock;
    if (y >= HEIGHT) return B.Air;
    const cx = chunkCoord(x), cz = chunkCoord(z), c = this.chunks.get(key(cx, cz));
    return c ? c.blocks[index(x - cx * SIZE, y, z - cz * SIZE)] : missing;
  }

  getMeta(x, y, z) {
    if (y < 0 || y >= HEIGHT) return 0;
    const cx = chunkCoord(x), cz = chunkCoord(z), c = this.chunks.get(key(cx, cz));
    if (!c || !c.meta) return 0;
    return c.meta[index(x - cx * SIZE, y, z - cz * SIZE)];
  }

  setMeta(x, y, z, val) {
    if (y <= 0 || y >= HEIGHT) return false;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz), c = this.chunks.get(k);
    if (!c) return false;
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    const v = val & 0xff;
    if (!c.meta) {
      if (v === 0) return false;
      c.meta = new Uint8Array(SIZE * SIZE * HEIGHT);
    }
    if (c.meta[i] === v) return false;
    c.meta[i] = v;
    c.changeRev = (c.changeRev || 0) + 1;
    const metaMap = this.metaEdits;
    let m = metaMap.get(k);
    if (v === 0) {
      if (m) {
        m.delete(i);
        if (m.size === 0) metaMap.delete(k);
      }
    } else {
      if (!m) {
        m = new Map();
        metaMap.set(k, m);
      }
      m.set(i, v);
    }
    this.changes++;
    this.blockChanges++;
    this.dirty.add(k);
    for (const [yes, dx, dz] of [
      [lx === 0, -1, 0], [lx === 15, 1, 0], [lz === 0, 0, -1], [lz === 15, 0, 1],
      [lx === 0 && lz === 0, -1, -1], [lx === 0 && lz === 15, -1, 1],
      [lx === 15 && lz === 0, 1, -1], [lx === 15 && lz === 15, 1, 1],
    ]) {
      const n = key(cx + dx, cz + dz);
      if (yes && this.chunks.has(n)) this.dirty.add(n);
    }
    return true;
  }

  ensureLight(c) {
    if (!c) return null;
    if (!c.light) c.light = new Uint16Array(SIZE * SIZE * HEIGHT);
    return c.light;
  }

  getLight(x, y, z) {
    if (y < 0) return 0;
    if (y >= HEIGHT) return DEFAULT_SKY_LIGHT;
    const cx = chunkCoord(x), cz = chunkCoord(z), c = this.chunks.get(key(cx, cz));
    if (!c || !c.light) return DEFAULT_SKY_LIGHT;
    return c.light[index(x - cx * SIZE, y, z - cz * SIZE)];
  }

  setLight(x, y, z, packed) {
    if (y < 0 || y >= HEIGHT) return false;
    const cx = chunkCoord(x), cz = chunkCoord(z), c = this.chunks.get(key(cx, cz));
    if (!c) return false;
    this.ensureLight(c)[index(x - cx * SIZE, y, z - cz * SIZE)] = packed & 0xffff;
    return true;
  }

  seedChests(chests) {
    if (!Array.isArray(chests) || chests.length === 0) return;
    for (const ch of chests) {
      if (!ch || !Number.isInteger(ch.x) || !Number.isInteger(ch.y) || !Number.isInteger(ch.z)) continue;
      const cx = chunkCoord(ch.x), cz = chunkCoord(ch.z);
      const ck = key(cx, cz);
      const cellIdx = index(ch.x - cx * SIZE, ch.y, ch.z - cz * SIZE);
      if (this.edits.get(ck)?.has(cellIdx)) continue;
      if (ch.type === 'boss_altar') {
        if (this.get(ch.x, ch.y, ch.z) !== B.BossAltar) continue;
        if (!this.blockEntities.get(this.activeDim, ch.x, ch.y, ch.z)) {
          this.blockEntities.set(this.activeDim, ch.x, ch.y, ch.z, {
            type: 'boss_altar',
            bossId: ch.bossId || 'sylvan_heartwarden',
            awakened: false,
          });
        }
        continue;
      }
      if (this.get(ch.x, ch.y, ch.z) !== B.Chest) continue;
      if (!this.blockEntities.get(this.activeDim, ch.x, ch.y, ch.z)) {
        this.blockEntities.set(this.activeDim, ch.x, ch.y, ch.z, {
          type: 'chest',
          slots: Array.isArray(ch.slots) ? ch.slots.map(s => (s ? { ...s } : null)) : Array(27).fill(null),
        });
      }
    }
  }

  load(cx, cz) {
    const k = key(cx, cz);
    if (this.chunks.has(k)) return;
    const c = generateDimensionChunk(this.activeDim, cx, cz, this.seed);
    this.edits.get(k)?.forEach((b, i) => c.blocks[i] = b);
    const me = this.metaEdits.get(k);
    if (me && me.size > 0) {
      c.meta = new Uint8Array(SIZE * SIZE * HEIGHT);
      me.forEach((v, i) => c.meta[i] = v);
    }
    c.changeRev = 0;
    this.chunks.set(k, c);
    this.seedChests(c.chests);
    this.mark(cx, cz);
  }

  putChunk(cx, cz, blocks, light = null, meta = null, chests = null) {
    const k = key(cx, cz);
    this.edits.get(k)?.forEach((b, i) => blocks[i] = b);
    let chunkMeta = meta;
    const me = this.metaEdits.get(k);
    if (me && me.size > 0) {
      if (!chunkMeta) chunkMeta = new Uint8Array(SIZE * SIZE * HEIGHT);
      me.forEach((v, i) => chunkMeta[i] = v);
    }
    this.chunks.set(k, { cx, cz, blocks, light: light ?? null, meta: chunkMeta ?? null, chests: chests ?? null, changeRev: 0 });
    this.seedChests(chests);
    this.dirty.delete(k);
  }

  unload(cx, cz, opts = null) {
    const k = key(cx, cz);
    this.chunks.delete(k);
    this.dirty.delete(k);
    if (opts?.markNeighbors !== false) this.mark(cx, cz);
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
    if (c.meta && c.meta[i] !== 0) {
      c.meta[i] = 0;
      const m = this.metaEdits.get(k);
      if (m) {
        m.delete(i);
        if (m.size === 0) this.metaEdits.delete(k);
      }
    }
    this.changes++;
    this.blockChanges++;
    c.changeRev = (c.changeRev || 0) + 1;
    c.blocks[i] = b;
    this.dirty.add(k);
    for (const [yes, dx, dz] of [
      [lx === 0, -1, 0], [lx === 15, 1, 0], [lz === 0, 0, -1], [lz === 15, 0, 1],
      [lx === 0 && lz === 0, -1, -1], [lx === 0 && lz === 15, -1, 1],
      [lx === 15 && lz === 0, 1, -1], [lx === 15 && lz === 15, 1, 1],
    ]) {
      const n = key(cx + dx, cz + dz);
      if (yes && this.chunks.has(n)) this.dirty.add(n);
    }
    return true;
  }

  setOrRecord(x, y, z, b) {
    if (y <= 0 || y >= HEIGHT || b < 0 || b >= BLOCKS.length) return false;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
    if (this.chunks.has(k)) return this.set(x, y, z, b);
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    let e = this.edits.get(k);
    if (!e?.has(i) && this.editCount >= this.editLimit) return false;
    if (!e) {
      e = new Map();
      this.edits.set(k, e);
    }
    if (!e.has(i)) this.editCount++;
    e.set(i, b);
    const m = this.metaEdits.get(k);
    if (m) {
      m.delete(i);
      if (m.size === 0) this.metaEdits.delete(k);
    }
    this.changes++;
    this.blockChanges++;
    return true;
  }

  setMetaOrRecord(x, y, z, val) {
    if (y <= 0 || y >= HEIGHT) return false;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
    if (this.chunks.has(k)) return this.setMeta(x, y, z, val);
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    const v = val & 0xff;
    let m = this.metaEdits.get(k);
    if (!m) {
      if (v === 0) return false;
      m = new Map();
      this.metaEdits.set(k, m);
    }
    if (m.get(i) === v) return false;
    if (v === 0) {
      m.delete(i);
      if (m.size === 0) this.metaEdits.delete(k);
    } else m.set(i, v);
    this.changes++;
    this.blockChanges++;
    return true;
  }

  target(x, z, r) {
    const cx = chunkCoord(x), cz = chunkCoord(z), out = [];
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) out.push({ cx: cx + dx, cz: cz + dz, d: dx * dx + dz * dz });
    return out.sort((a, b) => a.d - b.d);
  }

  getInDim(dim, x, y, z, missing = 0) {
    const d = typeof dim === 'string' && dim ? dim : this.activeDim;
    if (y < 0) return (d === 'aetheris' || d === 'astral_rift') ? B.Air : B.Bedrock;
    if (y >= HEIGHT) return B.Air;
    const bucket = this.dimensions.get(d);
    if (!bucket) return missing;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    const c = bucket.chunks.get(k);
    if (c) return c.blocks[i];
    const edited = bucket.edits.get(k)?.get(i);
    return edited !== undefined ? edited : missing;
  }

  getMetaInDim(dim, x, y, z) {
    const d = typeof dim === 'string' && dim ? dim : this.activeDim;
    if (y < 0 || y >= HEIGHT) return 0;
    const bucket = this.dimensions.get(d);
    if (!bucket) return 0;
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    const c = bucket.chunks.get(k);
    if (c) return c.meta ? c.meta[i] : 0;
    const edited = bucket.metaEdits.get(k)?.get(i);
    return edited !== undefined ? edited : 0;
  }

  setInDim(dim, x, y, z, b) {
    const d = typeof dim === 'string' && dim ? dim : this.activeDim;
    if (d === this.activeDim) return this.setOrRecord(x, y, z, b);
    if (y <= 0 || y >= HEIGHT || b < 0 || b >= BLOCKS.length) return false;
    const bucket = this.getDimensionBucket(d);
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    const c = bucket.chunks.get(k);
    if (c && c.blocks[i] === b) return false;
    let e = bucket.edits.get(k);
    if (!e?.has(i) && this.editCount >= this.editLimit) return false;
    if (!e) {
      e = new Map();
      bucket.edits.set(k, e);
    }
    if (!e.has(i)) this.editCount++;
    e.set(i, b);
    if (c) {
      c.blocks[i] = b;
      c.changeRev = (c.changeRev || 0) + 1;
      bucket.dirty.add(k);
      for (const [yes, dx, dz] of [
        [lx === 0, -1, 0], [lx === 15, 1, 0], [lz === 0, 0, -1], [lz === 15, 0, 1],
        [lx === 0 && lz === 0, -1, -1], [lx === 0 && lz === 15, -1, 1],
        [lx === 15 && lz === 0, 1, -1], [lx === 15 && lz === 15, 1, 1],
      ]) {
        const n = key(cx + dx, cz + dz);
        if (yes && bucket.chunks.has(n)) bucket.dirty.add(n);
      }
      if (c.meta && c.meta[i] !== 0) c.meta[i] = 0;
    }
    bucket.metaEdits.get(k)?.delete(i);
    this.changes++;
    this.blockChanges++;
    return true;
  }

  setMetaInDim(dim, x, y, z, val) {
    const d = typeof dim === 'string' && dim ? dim : this.activeDim;
    if (d === this.activeDim) return this.setMetaOrRecord(x, y, z, val);
    if (y <= 0 || y >= HEIGHT) return false;
    const bucket = this.getDimensionBucket(d);
    const cx = chunkCoord(x), cz = chunkCoord(z), k = key(cx, cz);
    const lx = x - cx * SIZE, lz = z - cz * SIZE, i = index(lx, y, lz);
    const v = val & 0xff;
    const c = bucket.chunks.get(k);
    if (c) {
      if (!c.meta) {
        if (v === 0) return false;
        c.meta = new Uint8Array(SIZE * SIZE * HEIGHT);
      }
      if (c.meta[i] === v) return false;
      c.meta[i] = v;
      c.changeRev = (c.changeRev || 0) + 1;
      bucket.dirty.add(k);
      for (const [yes, dx, dz] of [[lx === 0, -1, 0], [lx === 15, 1, 0], [lz === 0, 0, -1], [lz === 15, 0, 1]]) {
        const n = key(cx + dx, cz + dz);
        if (yes && bucket.chunks.has(n)) bucket.dirty.add(n);
      }
    }
    let m = bucket.metaEdits.get(k);
    if (!m) {
      if (v === 0) return false;
      m = new Map();
      bucket.metaEdits.set(k, m);
    }
    if (m.get(i) === v) return false;
    if (v === 0) {
      m.delete(i);
      if (m.size === 0) bucket.metaEdits.delete(k);
    } else m.set(i, v);
    this.changes++;
    this.blockChanges++;
    return true;
  }

  getChunkEditsInDim(dim, cx, cz) {
    const d = typeof dim === 'string' && dim ? dim : this.activeDim;
    const bucket = this.dimensions.get(d);
    if (!bucket) return { edits: [], meta: [] };
    const k = key(cx, cz);
    const e = bucket.edits.get(k);
    const m = bucket.metaEdits.get(k);
    return {
      edits: e ? [...e.entries()] : [],
      meta: m ? [...m.entries()] : [],
    };
  }
}
