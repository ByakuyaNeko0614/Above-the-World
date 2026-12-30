import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { meshChunk, POS_QUANT } from '../src/mesh.js';
import { seedOf } from '../src/noise.js';
import {
  RIG_PRESETS,
  RIG_FEATURE_OVERLAYS,
  sampleAnimationPose,
  appendRigGeometry,
} from '../src/models.js';
import { MOB_DEFS } from '../src/entities.js';
import { SHADER_PRESETS, buildMainShaders } from '../src/shaders.js';
import { BUILTIN_PACKS, PACK_IDS } from '../src/pack.js';

function make3x3World(seedStr = 'ice-test') {
  const w = new World(seedOf(seedStr));
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks: new Uint8Array(SIZE * SIZE * HEIGHT) });
    }
  }
  return w;
}

test('R1.1 models.js：9 組骨骼與 23 種生物皆具備五官／特徵子盒與手持裝備支援', () => {
  const palette = {
    body: [0.55, 0.42, 0.30],
    head: [0.62, 0.48, 0.34],
    limb: [0.42, 0.30, 0.22],
    accent: [0.85, 0.78, 0.64],
  };

  for (const [rigId, rig] of Object.entries(RIG_PRESETS)) {
    const pos = [];
    const col = [];
    const pose = sampleAnimationPose(rigId, 'idle', 0.2, 0, 0);
    appendRigGeometry(pos, col, rig, pose, { x: 0, y: 65, z: 0 }, 0, 1, palette, null);
    assert.equal(pos.length, col.length);
    assert.ok(pos.length % 18 === 0);
    // Must emit strictly more boxes than raw bones (facial/anatomical details present)
    assert.ok(pos.length > rig.bones.length * 108, `${rigId} 應包含額外五官／特徵幾何`);

    // Distinct colors present (eyes/pupils/details vs pure single-color body)
    const distinctColors = new Set();
    for (let i = 0; i < col.length; i += 18) {
      distinctColors.add(`${Math.round(col[i] * 20)},${Math.round(col[i + 1] * 20)},${Math.round(col[i + 2] * 20)}`);
    }
    assert.ok(distinctColors.size >= 3, `${rigId} 應包含多種可辨識五官/花紋色彩`);
  }

  // All 29 MOB_DEFS have species feature overlays and valid geometry
  const mobEntries = Object.values(MOB_DEFS);
  assert.equal(mobEntries.length, 29);
  for (const def of mobEntries) {
    assert.ok(RIG_FEATURE_OVERLAYS[def.id], `缺少 RIG_FEATURE_OVERLAYS.${def.id}`);
    const pos = [];
    const col = [];
    const pose = sampleAnimationPose(def.rigId, 'walk', 0.5, 0, 0);
    appendRigGeometry(pos, col, def.rigId, pose, { x: 2, y: 65, z: 2 }, 0.4, def.scale, def.palette, null, { species: def.id });
    assert.equal(pos.length, col.length);
    assert.ok(pos.length > RIG_PRESETS[def.rigId].bones.length * 108);
  }

  // Held lantern attachment on humanoid armR
  const basePos = [], baseCol = [], heldPos = [], heldCol = [];
  const p = sampleAnimationPose('humanoid', 'idle', 0, 0, 0);
  appendRigGeometry(basePos, baseCol, 'humanoid', p, { x: 0, y: 65, z: 0 }, 0, 1, palette, null);
  appendRigGeometry(heldPos, heldCol, 'humanoid', p, { x: 0, y: 65, z: 0 }, 0, 1, palette, null, {
    heldItem: { kind: 'lantern', color: [1.0, 0.88, 0.45] },
  });
  assert.ok(heldPos.length > basePos.length, '手持提燈應於主手附加幾何');
});

test('R1.3 world.js unload({ markNeighbors: false }) 與 mesh.js 冰海無重疊水頂與邊界簾幕', () => {
  const wUnload = make3x3World('unload-test');
  wUnload.dirty.clear();
  wUnload.unload(1, 0, { markNeighbors: false });
  assert.equal(wUnload.dirty.has('0,0'), false, 'markNeighbors: false 不應標記剩餘鄰近區塊 dirty');
  wUnload.unload(-1, 0);
  assert.equal(wUnload.dirty.has('0,0'), true, '預設 unload 應維持標記鄰近區塊 dirty');

  // 1) Ice above Water: no Water lowerTop (63.9) and no Ice bottom face against Water
  const w = make3x3World('ice-water-stack');
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const ch = w.chunks.get(`${dx},${dz}`);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          ch.blocks[index(x, 62, z)] = B.Stone;
          ch.blocks[index(x, 63, z)] = B.Water;
          ch.blocks[index(x, 64, z)] = B.Ice;
        }
      }
    }
  }
  const c0 = w.chunks.get('0,0');
  const m = meshChunk(w, c0);
  // Full flat sheet of 16x16 Ice over Water in a 3x3 chunk neighborhood -> ONLY top faces (256 * 2 tris = 1536 indices)
  assert.equal(m.water.indices.length, 256 * 6, '覆蓋水面的冰層只應輸出頂面，不應有重複水面或垂直側面');
  for (let i = 1; i < m.water.positions.length; i += 3) {
    assert.equal(m.water.positions[i], 65 * POS_QUANT, '不應產生 Water lowerTop 或 Ice bottom 雙重半透明層');
  }

  // 2) Ice overhanging Air DOES emit bottom face
  const wAir = make3x3World('ice-overhang');
  wAir.chunks.get('0,0').blocks[index(8, 64, 8)] = B.Ice;
  const mAir = meshChunk(wAir, wAir.chunks.get('0,0'));
  assert.equal(mAir.water.indices.length, 36, '懸空冰塊應正常輸出 6 面');

  // 3) Unloaded world-edge border suppresses outer vertical curtain for Water/Ice
  const wEdge = new World(seedOf('edge-curtain'));
  const cEdge = { cx: 0, cz: 0, blocks: new Uint8Array(SIZE * SIZE * HEIGHT) };
  wEdge.chunks.set('0,0', cEdge);
  cEdge.blocks[index(0, 63, 8)] = B.Water;
  cEdge.blocks[index(0, 64, 8)] = B.Ice;
  const mEdge = meshChunk(wEdge, cEdge);
  // 5 faces on Ice (top + 3 inner sides; -X unloaded border suppressed) + 3 inner sides on Water (-X suppressed, +Y covered by Ice, -Y exposed to Air)
  // Verify no vertex on x=0 has vertical side face spanning Water/Ice (-X face has x=0 for all 4 verts)
  let negXSideCount = 0;
  for (let i = 0; i < mEdge.water.indices.length; i += 6) {
    const i0 = mEdge.water.indices[i] * 3;
    const i1 = mEdge.water.indices[i + 1] * 3;
    const i2 = mEdge.water.indices[i + 2] * 3;
    if (
      mEdge.water.positions[i0] === 0 &&
      mEdge.water.positions[i1] === 0 &&
      mEdge.water.positions[i2] === 0
    ) {
      negXSideCount++;
    }
  }
  assert.equal(negXSideCount, 0, '未載入鄰區塊的水平邊界不得產生水/冰垂直簾幕面');
});

test('R1.2 / R1.3 / R2.1 shaders.js 與 pack.js：mode == 8、冰面分支、動態提燈與鑽石/星鋼色票', () => {
  for (const preset of SHADER_PRESETS) {
    const { fs } = buildMainShaders(preset);
    assert.ok(fs.includes('mode == 8'), `${preset} 應含 mode == 8 貼圖掉落物分支`);
    assert.ok(fs.includes('abs(vTile - 22.0) < 0.5'), `${preset} 應含無縫冰面分支`);
    assert.ok(fs.includes('uHeldLightPos') && fs.includes('uHeldLightCol'), `${preset} 應含手持動態光源 uniforms`);
    assert.ok(fs.includes('uCompLightPos') && fs.includes('uCompLightCol'), `${preset} 應含同伴動態光源 uniforms`);
  }

  for (const id of PACK_IDS) {
    const acc = BUILTIN_PACKS[id].accents;
    assert.deepEqual(acc.diamond, [72, 248, 255]);
    assert.deepEqual(acc.diamondGlint, [232, 255, 255]);
    assert.deepEqual(acc.starSteel, [60, 94, 168]);
    assert.deepEqual(acc.starSteelGold, [255, 216, 107]);
  }
});

test('R2.1 mesh.js：B.Torch 產生細長雙段非立方體網格（木柄 + 發光焰頭）', () => {
  const w = make3x3World('torch-test');
  const c = w.chunks.get('0,0');
  c.blocks[index(8, 65, 8)] = B.Torch;
  const m = meshChunk(w, c);
  assert.equal(m.opaque.indices.length, 72, '火把應由 2 個長方盒組成（12 面 = 72 索引）');
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < m.opaque.positions.length; i += 3) {
    minX = Math.min(minX, m.opaque.positions[i]);
    maxX = Math.max(maxX, m.opaque.positions[i]);
    maxY = Math.max(maxY, m.opaque.positions[i + 1]);
  }
  assert.ok((maxX - minX) <= Math.ceil(0.2 * POS_QUANT), `火把寬度應細長（<= 0.2 格），實際 ${(maxX - minX) / POS_QUANT}`);
  assert.equal(maxY, Math.round(65.72 * POS_QUANT), '火把總高應為 0.72 格（65.72 * POS_QUANT）');

  const tiles = new Set();
  for (let i = 0; i < m.opaque.uv.length; i += 2) tiles.add(m.opaque.uv[i]);
  assert.ok(tiles.has(11) && tiles.has(66), '火把應同時使用木板 (11) 柄身與火把 (66) 焰頭');
});
