import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE, index } from '../src/constants.js';
import { BLOCKS, blockShape } from '../src/blocks.js';
import { ITEM_LIST, itemOf, describeEntry } from '../src/items.js';
import { createIconFactory } from '../src/icons.js';
import { World } from '../src/world.js';
import { meshChunk } from '../src/mesh.js';
import { ResonanceNetwork } from '../src/resonance.js';
import { ParticleSystem } from '../src/wildlife.js';
import { buildMainShaders } from '../src/shaders.js';

test('describeEntry 為全數道具與方塊提供完整雙語名稱與用途說明', () => {
  for (const it of ITEM_LIST) {
    const zh = describeEntry(it.id, { id: it.id, dur: it.maxDurability, maxDur: it.maxDurability, affixes: ['haste'] }, 'zh-Hant');
    const en = describeEntry(it.id, null, 'en');
    assert.ok(zh.name.length > 0 && zh.desc.length > 0, `道具 ${it.key} 應具中文說明`);
    assert.ok(en.name.length > 0 && en.desc.length > 0, `道具 ${it.key} 應具英文說明`);
  }
  for (const blk of BLOCKS.filter(b => b.id > 0)) {
    const zh = describeEntry(blk.id, null, 'zh-Hant');
    const en = describeEntry(blk.id, null, 'en');
    assert.ok(zh.name.length > 0 && zh.desc.length > 0, `方塊 ${blk.key} 應具中文說明`);
    assert.ok(en.category.length > 0 && en.desc.length > 0, `方塊 ${blk.key} 應具英文說明`);
  }
});

test('CrimsonBamboo 纖細化（bamboo 形狀）與預計算區塊 bounds', () => {
  assert.equal(blockShape(B.CrimsonBamboo), 'bamboo');
  const w = new World(1);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(0);
  w.set(4, 20, 4, B.CrimsonBamboo);
  const m = meshChunk(w, c);
  assert.ok(Array.isArray(m.opaque.bounds) && m.opaque.bounds.length === 6);
  // x 寬度應介於 4.3..4.7 之間，代表竹竿半徑顯著纖細
  assert.ok(m.opaque.bounds[0] > 4.2 && m.opaque.bounds[3] < 4.8);
});

test('ParticleSystem.spawnSteam 溫和產生微量飄升輕煙且不暴衝', () => {
  const ps = new ParticleSystem();
  ps.spawnSteam(5, 65, 5, 1);
  assert.equal(ps.count, 1);
  const p = ps.particles[0];
  assert.ok(p.vy > 0 && p.gravity < 0, '蒸氣粒子應緩慢向上浮升');
  assert.ok(p.size < 0.045, '蒸氣粒子體積應細緻輕微');
});

test('ResonanceNetwork 使用區塊 _resNodes 快取並維持精確求解', () => {
  const w = new World(7);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(B.Air);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) c.blocks[index(x, 10, z)] = B.Stone;
  const res = new ResonanceNetwork();
  res.scanAndSolve(w, { x: 8, y: 12, z: 8 }, { daylight: 1, weather: 'clear', timeSec: 1 });
  assert.ok(Array.isArray(c._resNodes) && c._resNodes.length === 0);

  w.set(4, 11, 4, B.SolarCrystal);
  w.set(8, 11, 4, B.WarpPad);
  res.scanAndSolve(w, { x: 8, y: 12, z: 8 }, { daylight: 1, weather: 'clear', timeSec: 1 });
  assert.equal(c._resNodes.length, 2);
  assert.equal(res.isPowered(8, 11, 4), true);
});

test('日間著色器具備 dFdx/dFdy 法線照明、天光半球與 16-tap 硬體 PCF 陰影', () => {
  const high = buildMainShaders('high');
  assert.ok(high.fs.includes('dFdx(vWorldPos)') && high.fs.includes('skyHemi'));
  assert.ok(high.fs.includes('NdotL') && high.fs.includes('sampler2DShadow') && high.fs.includes('s / 16.0'));
});

test('R1.4 鑽石與星鋼色盤區隔且全數道具 1098..1116 可安全繪製圖示', () => {
  assert.equal(itemOf(1005).color, '#48f8ff');
  assert.equal(itemOf(1007).color, '#3c5ea8');
  assert.notEqual(itemOf(1005).color, itemOf(1007).color);

  const prevDoc = globalThis.document;
  const noop = () => {};
  const fakeGrad = () => ({ addColorStop: noop });
  const fakeCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    imageSmoothingEnabled: true,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    drawImage: noop,
    save: noop,
    restore: noop,
    scale: noop,
    setTransform: noop,
    createLinearGradient: fakeGrad,
    createRadialGradient: fakeGrad,
  });
  globalThis.document = {
    createElement: () => ({ width: 64, height: 64, style: {}, getContext: fakeCtx }),
  };
  try {
    const factory = createIconFactory();
    for (let id = 1098; id <= 1116; id++) {
      const icon = factory.makeIcon(id, null, 24);
      assert.ok(icon && icon.width === 64, `道具 ${id} 應正常產出 64×64 HiDPI 圖示`);
    }
    for (const id of [1005, 1007, 1042, 1044, 1058, 1059, 1060, 1061, 1090, 1092, 1093, 1094, 1095, 1096, 1097]) {
      const icon = factory.makeIcon(id, null, 24);
      assert.ok(icon && icon.width === 64);
    }
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
