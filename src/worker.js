// 背景執行緒：負責多維度地形生成、體素彩色光照與網格化，透過 Transferable 傳回主執行緒（純邏輯，不碰 DOM）。
import { key, chunkCoord } from './constants.js';
import { blockOf } from './blocks.js';
import { World } from './world.js';
import { computeChunkLight, updateLightAround } from './lighting.js';
import { meshChunk } from './mesh.js';

export const MAX_WORKER_CHUNKS = 144;

let world = new World(0);

const lru = new Map();

function touchLru(cx, cz) {
  const dim = world.activeDim;
  const k = `${dim}:${key(cx, cz)}`;
  lru.delete(k);
  lru.set(k, { dim, cx, cz });
  while (lru.size > MAX_WORKER_CHUNKS) {
    const first = lru.entries().next();
    if (first.done) break;
    const [ok, entry] = first.value;
    lru.delete(ok);
    const prevDim = world.activeDim;
    if (entry.dim !== prevDim) world.setDimension(entry.dim);
    world.unload(entry.cx, entry.cz, { markNeighbors: false });
    if (entry.dim !== prevDim) world.setDimension(prevDim);
  }
}

function ensureChunk(cx, cz) {
  const k = key(cx, cz);
  if (!world.chunks.has(k)) world.load(cx, cz);
  touchLru(cx, cz);
  return world.chunks.get(k);
}

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg) return;
  if (msg.type === 'reset') {
    lru.clear();
    world = World.fromSave({
      seed: msg.seed,
      activeDim: msg.activeDim,
      dimensions: msg.dimensions,
      edits: msg.edits || {},
    });
    return;
  }
  if (msg.type === 'setDim') {
    if (typeof msg.dim === 'string') world.setDimension(msg.dim);
    return;
  }
  if (msg.type === 'edit') {
    const prevDim = world.activeDim;
    if (typeof msg.dim === 'string') world.setDimension(msg.dim);
    const cx = chunkCoord(msg.x), cz = chunkCoord(msg.z);
    const loaded = world.chunks.has(key(cx, cz));
    if (world.setOrRecord(msg.x, msg.y, msg.z, msg.b) && loaded) {
      updateLightAround(world, msg.x, msg.y, msg.z);
    }
    if (loaded) touchLru(cx, cz);
    world.setDimension(prevDim);
    return;
  }
  if (msg.type === 'meta') {
    const prevDim = world.activeDim;
    if (typeof msg.dim === 'string') world.setDimension(msg.dim);
    const cx = chunkCoord(msg.x), cz = chunkCoord(msg.z);
    world.setMetaOrRecord(msg.x, msg.y, msg.z, msg.v);
    if (world.chunks.has(key(cx, cz))) {
      if (blockOf(world.get(msg.x, msg.y, msg.z)).interact?.kind === 'toggle_light') {
        updateLightAround(world, msg.x, msg.y, msg.z);
      }
      touchLru(cx, cz);
    }
    world.setDimension(prevDim);
    return;
  }
  if (msg.type === 'unload') {
    const prevDim = world.activeDim;
    if (typeof msg.dim === 'string') world.setDimension(msg.dim);
    lru.delete(`${world.activeDim}:${key(msg.cx, msg.cz)}`);
    world.unload(msg.cx, msg.cz, { markNeighbors: false });
    world.setDimension(prevDim);
    return;
  }
  if (msg.type === 'build') {
    const { genId, cx, cz, dim } = msg;
    if (typeof dim === 'string' && dim !== world.activeDim) world.setDimension(dim);
    // 先確保八鄰與自身區塊都載入並備齊體素光照，跨區塊 AO 與照明才無接縫
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const ch = ensureChunk(cx + dx, cz + dz);
        if (ch && !ch.light) computeChunkLight(world, ch);
      }
    }
    const c = ensureChunk(cx, cz);
    computeChunkLight(world, c);
    const mesh = meshChunk(world, c);
    const blocks = new Uint8Array(c.blocks);
    const light = new Uint16Array(c.light);
    const meta = c.meta ? new Uint8Array(c.meta) : null;
    const transfers = [
      blocks.buffer,
      light.buffer,
      mesh.opaque.positions.buffer,
      mesh.opaque.uv.buffer,
      mesh.opaque.colors.buffer,
      mesh.opaque.light.buffer,
      mesh.opaque.indices.buffer,
      mesh.water.positions.buffer,
      mesh.water.uv.buffer,
      mesh.water.colors.buffer,
      mesh.water.light.buffer,
      mesh.water.indices.buffer,
    ];
    if (meta) transfers.push(meta.buffer);
    self.postMessage(
      { type: 'built', genId, dim: world.activeDim, cx, cz, blocks, light, meta, chests: c.chests ?? null, opaque: mesh.opaque, water: mesh.water },
      transfers,
    );
  }
};
