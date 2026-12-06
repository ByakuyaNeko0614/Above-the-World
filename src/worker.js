// 背景執行緒：負責多維度地形生成與網格化，透過 Transferable 傳回主執行緒（純邏輯，不碰 DOM）。
import { key, chunkCoord } from './constants.js';
import { World } from './world.js';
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
    world.set(msg.x, msg.y, msg.z, msg.b);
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
    // 先確保自身與四鄰區塊都載入，跨區塊 AO 與面剔除才會完整
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      world.load(cx + dx, cz + dz);
    }
    const c = world.chunks.get(key(cx, cz));
    const mesh = meshChunk(world, c);
    const blocks = new Uint8Array(c.blocks);
    const transfers = [
      blocks.buffer,
      mesh.opaque.positions.buffer,
      mesh.opaque.uv.buffer,
      mesh.opaque.colors.buffer,
      mesh.opaque.indices.buffer,
      mesh.water.positions.buffer,
      mesh.water.uv.buffer,
      mesh.water.colors.buffer,
      mesh.water.indices.buffer,
    ];
    self.postMessage(
      { type: 'built', genId, dim: world.activeDim, cx, cz, blocks, opaque: mesh.opaque, water: mesh.water },
      transfers,
    );
  }
};
