// 背景執行緒：負責多維度地形生成、體素彩色光照與網格化，透過 Transferable 傳回主執行緒（純邏輯，不碰 DOM）。
import { key, chunkCoord } from './constants.js';
import { World } from './world.js';
import { computeChunkLight, updateLightAround } from './lighting.js';
import { meshChunk } from './mesh.js';

let world = new World(0);

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg) return;
  if (msg.type === 'reset') {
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
    world.load(chunkCoord(msg.x), chunkCoord(msg.z));
    if (world.set(msg.x, msg.y, msg.z, msg.b)) {
      updateLightAround(world, msg.x, msg.y, msg.z);
    }
    world.setDimension(prevDim);
    return;
  }
  if (msg.type === 'meta') {
    const prevDim = world.activeDim;
    if (typeof msg.dim === 'string') world.setDimension(msg.dim);
    world.load(chunkCoord(msg.x), chunkCoord(msg.z));
    world.setMeta(msg.x, msg.y, msg.z, msg.v);
    world.setDimension(prevDim);
    return;
  }
  if (msg.type === 'unload') {
    const prevDim = world.activeDim;
    if (typeof msg.dim === 'string') world.setDimension(msg.dim);
    world.unload(msg.cx, msg.cz);
    world.setDimension(prevDim);
    return;
  }
  if (msg.type === 'build') {
    const { genId, cx, cz, dim } = msg;
    if (typeof dim === 'string' && dim !== world.activeDim) world.setDimension(dim);
    // 先確保四鄰與自身區塊都載入並備齊體素光照，跨區塊 AO 與照明才無接縫
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      world.load(cx + dx, cz + dz);
      const ch = world.chunks.get(key(cx + dx, cz + dz));
      if (ch && !ch.light) computeChunkLight(world, ch);
    }
    world.load(cx, cz);
    const c = world.chunks.get(key(cx, cz));
    computeChunkLight(world, c);
    const mesh = meshChunk(world, c);
    const blocks = new Uint8Array(c.blocks);
    const light = new Uint16Array(c.light);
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
    self.postMessage(
      { type: 'built', genId, dim: world.activeDim, cx, cz, blocks, light, chests: c.chests ?? null, opaque: mesh.opaque, water: mesh.water },
      transfers,
    );
  }
};
