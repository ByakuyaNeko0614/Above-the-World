// 方塊實體登錄表（儲物箱、熔爐、工作站、告示牌、傳送陣等；純邏輯，不碰 DOM）。
import { SIZE, chunkCoord } from './constants.js';

const ENTITY_KEY_RE = /^([a-z0-9_]+):(-?\d+),(-?\d+),(-?\d+)$/;

export function entityKey(dim, x, y, z) {
  return `${dim}:${x},${y},${z}`;
}

function cloneEntry(entry) {
  return JSON.parse(JSON.stringify(entry));
}

function validEntry(entry) {
  return Boolean(entry && typeof entry === 'object' && !Array.isArray(entry) && typeof entry.type === 'string' && entry.type.trim().length > 0);
}

export class BlockEntityStore {
  map = new Map();

  get size() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  set(dim, x, y, z, entry) {
    if (typeof dim !== 'string' || !dim || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return false;
    if (!validEntry(entry)) return false;
    const copy = cloneEntry(entry);
    copy.type = copy.type.trim();
    this.map.set(entityKey(dim, x, y, z), copy);
    return true;
  }

  get(dim, x, y, z) {
    return this.map.get(entityKey(dim, x, y, z)) ?? null;
  }

  delete(dim, x, y, z) {
    return this.map.delete(entityKey(dim, x, y, z));
  }

  forChunk(dim, cx, cz) {
    const out = [];
    for (const [k, entry] of this.map) {
      const m = ENTITY_KEY_RE.exec(k);
      if (!m || m[1] !== dim) continue;
      const x = Number(m[2]), y = Number(m[3]), z = Number(m[4]);
      if (chunkCoord(x) === cx && chunkCoord(z) === cz) {
        out.push({ x, y, z, entry });
      }
    }
    return out;
  }

  toJSON() {
    const out = {};
    for (const [k, v] of this.map) {
      out[k] = cloneEntry(v);
    }
    return out;
  }

  static fromJSON(raw) {
    const store = new BlockEntityStore();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return store;
    for (const [k, entry] of Object.entries(raw)) {
      const m = ENTITY_KEY_RE.exec(k);
      if (!m || !validEntry(entry)) continue;
      store.set(m[1], Number(m[2]), Number(m[3]), Number(m[4]), entry);
    }
    return store;
  }
}
