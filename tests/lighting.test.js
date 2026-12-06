import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { meshChunk } from '../src/mesh.js';
import {
  packLight,
  unpackSky,
  unpackR,
  unpackG,
  unpackB,
  blockEmission,
  lightOpacity,
  computeChunkLight,
  updateLightAround,
} from '../src/lighting.js';

function makeFlatChunkWorld(roofY = 18) {
  const w = new World(1);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(B.Air);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      c.blocks[index(x, 0, z)] = B.Bedrock;
      c.blocks[index(x, 10, z)] = B.Stone;
      c.blocks[index(x, roofY, z)] = B.Stone;
    }
  }
  return { w, c };
}

test('packLight / unpack 與透光率／發光查詢正確', () => {
  const p = packLight(14, 4, 15, 13);
  assert.equal(unpackSky(p), 14);
  assert.equal(unpackR(p), 4);
  assert.equal(unpackG(p), 15);
  assert.equal(unpackB(p), 13);
  assert.equal(lightOpacity(B.Air), 0);
  assert.equal(lightOpacity(B.Glass), 0);
  assert.equal(lightOpacity(B.Water), 2);
  assert.equal(lightOpacity(B.Leaves), 1);
  assert.equal(lightOpacity(B.Stone), 15);
  assert.deepEqual(blockEmission(B.GlowCrystal), [4, 15, 13]);
  assert.equal(blockEmission(B.Stone), null);
});

test('computeChunkLight：洞頂下方呈現漆黑、開窗後垂直與水平 BFS 擴散並衰減', () => {
  const { w, c } = makeFlatChunkWorld(20);
  // 留出 x=0 整側透光、x=2..14 被 y=20 石頂封死
  for (let z = 0; z < SIZE; z++) {
    c.blocks[index(0, 20, z)] = B.Air;
    c.blocks[index(1, 20, z)] = B.Air;
  }
  computeChunkLight(w, c);

  // 洞外上方應滿天光
  assert.equal(unpackSky(w.getLight(8, 25, 8)), 15);
  // 開口處垂直向下保持 15
  assert.equal(unpackSky(w.getLight(0, 12, 8)), 15);
  // 向右進洞內逐步遞減（x=8 距 x=1 相距 7 格）
  const skyEdge = unpackSky(w.getLight(2, 12, 8));
  const skyDeep = unpackSky(w.getLight(8, 12, 8));
  assert.equal(skyEdge, 14);
  assert.equal(skyDeep, 8);
  assert.ok(unpackSky(w.getLight(15, 12, 8)) <= 1);

  // 封閉所有洞頂：深處應為 0
  for (let z = 0; z < SIZE; z++) {
    c.blocks[index(0, 20, z)] = B.Stone;
    c.blocks[index(1, 20, z)] = B.Stone;
  }
  computeChunkLight(w, c);
  assert.equal(unpackSky(w.getLight(8, 12, 8)), 0);

  // 水面與樹葉衰減（以 5×5 水平範圍覆蓋避免側向天空繞過）
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      c.blocks[index(8 + dx, 25, 8 + dz)] = B.Water;
      c.blocks[index(8 + dx, 24, 8 + dz)] = B.Leaves;
    }
  }
  c.blocks[index(8, 20, 8)] = B.Air;
  computeChunkLight(w, c);
  assert.equal(unpackSky(w.getLight(8, 25, 8)), 13);
  assert.equal(unpackSky(w.getLight(8, 24, 8)), 12);
});

test('updateLightAround：RGB 彩色光源混色、拆光後無殘留鬼光，並寫入 mesh 頂點光照', () => {
  const { w, c } = makeFlatChunkWorld(20);
  computeChunkLight(w, c);
  assert.equal(w.getLight(8, 12, 8), 0);

  // 洞內放置青碧發光晶石 [4, 15, 13]
  w.set(8, 12, 8, B.GlowCrystal);
  updateLightAround(w, 8, 12, 8);
  const atSrc = w.getLight(8, 12, 8);
  assert.equal(unpackR(atSrc), 4);
  assert.equal(unpackG(atSrc), 15);
  assert.equal(unpackB(atSrc), 13);

  const twoAway = w.getLight(10, 12, 8);
  assert.equal(unpackR(twoAway), 2);
  assert.equal(unpackG(twoAway), 13);
  assert.equal(unpackB(twoAway), 11);

  // 網格化應包含 light Uint8Array 且頂點色帶出非零 G/B 光照
  const mesh = meshChunk(w, c);
  assert.ok(mesh.opaque.light instanceof Uint8Array);
  assert.equal(mesh.opaque.light.length, (mesh.opaque.positions.length / 3) * 4);

  // 拆除晶石後所有色光必須完全歸零（無鬼光殘留）
  w.set(8, 12, 8, B.Air);
  updateLightAround(w, 8, 12, 8);
  assert.equal(unpackG(w.getLight(8, 12, 8)), 0);
  assert.equal(unpackG(w.getLight(10, 12, 8)), 0);
  assert.equal(unpackB(w.getLight(11, 12, 8)), 0);

  assert.equal(lightOpacity(B.Lava), 15);
  assert.equal(lightOpacity(B.HotSpring), 2);
});

test('大範圍空洞天光與高量 BFS 佇列不因環形回繞提前中止', () => {
  const w = new World(2);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(B.Air);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      c.blocks[index(x, 0, z)] = B.Bedrock;
      c.blocks[index(x, 120, z)] = B.Stone;
    }
  }
  // 留出一側開天光並在高空塞滿發光晶石觸發大量多通道種子
  for (let y = 1; y < 120; y++) c.blocks[index(0, y, 0)] = B.Air;
  c.blocks[index(0, 120, 0)] = B.Air;
  for (let y = 10; y < 110; y += 2) c.blocks[index(8, y, 8)] = B.GlowCrystal;
  computeChunkLight(w, c);
  assert.equal(unpackG(w.getLight(10, 50, 8)), 13);
  assert.ok(unpackSky(w.getLight(3, 80, 0)) > 10);
});
