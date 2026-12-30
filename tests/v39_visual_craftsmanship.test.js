import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { B } from '../src/constants.js';
import { PACK_IDS, DEFAULT_TILES_RGB, resolvePack } from '../src/pack.js';
import { paintTilePixel } from '../src/textures.js';
import { buildMainShaders } from '../src/shaders.js';
import { getItemVoxelBoxes } from '../src/itemModels.js';
import { buildFirstPersonViewmodel } from '../src/viewmodel.js';

const ROOT = resolve(import.meta.dirname, '..');

test('paintTilePixel outputs valid clamped values with zero NaN across all base + custom tiles and 3 packs', () => {
  const samples = [0.04, 0.27, 0.52, 0.78, 0.96];
  for (const id of PACK_IDS) {
    const pack = resolvePack(id);
    assert.equal(pack.palette.length, DEFAULT_TILES_RGB.length);
    assert.ok(pack.palette.length >= 119, `${id} expected >= 119 tiles, got ${pack.palette.length}`);
    for (let t = 0; t < pack.palette.length; t++) {
      for (const u of samples) {
        const px = paintTilePixel(t, u, (u * 1.37) % 1, pack, 32);
        for (const ch of ['r', 'g', 'b', 'er', 'eg', 'eb', 'rough', 'height', 'spec']) {
          assert.ok(Number.isFinite(px[ch]), `${id} tile ${t} ch ${ch} not finite`);
          assert.ok(px[ch] >= 0 && px[ch] <= 255, `${id} tile ${t} ch ${ch} out of 0..255: ${px[ch]}`);
        }
        assert.ok(Number.isFinite(px.alpha) && px.alpha >= 0 && px.alpha <= 1, `${id} tile ${t} alpha invalid`);
      }
    }
  }
});

test('sculpted block tiles carry non-flat height micro-relief', () => {
  const pack = resolvePack('horizon_ink');
  const sculpted = [0, 2, 3, 10, 11, 21, 28, 44, 46, 54];
  for (const t of sculpted) {
    let minH = 255;
    let maxH = 0;
    for (let y = 0; y < 32; y += 2) {
      for (let x = 0; x < 32; x += 2) {
        const px = paintTilePixel(t, (x + 0.5) / 32, (y + 0.5) / 32, pack, 32);
        if (px.height < minH) minH = px.height;
        if (px.height > maxH) maxH = px.height;
      }
    }
    assert.ok(maxH - minH >= 10, `tile ${t} height range too flat: ${minH}..${maxH}`);
  }
});

test('seamless terrain tiles wrap periodically across horizontal borders', () => {
  const pack = resolvePack('horizon_ink');
  const seamlessTiles = [0, 2, 3, 4, 10, 13, 26, 92, 94, 96];
  for (const t of seamlessTiles) {
    let maxDelta = 0;
    for (let i = 0; i < 16; i++) {
      const v = (i + 0.5) / 16;
      const left = paintTilePixel(t, 0.001, v, pack, 32);
      const right = paintTilePixel(t, 0.999, v, pack, 32);
      const d = Math.max(Math.abs(left.r - right.r), Math.abs(left.g - right.g), Math.abs(left.b - right.b));
      if (d > maxDelta) maxDelta = d;
    }
    assert.ok(maxDelta < 32, `tile ${t} border seam too harsh: delta=${maxDelta}`);
  }
});

test('Glass tile keeps opaque CTM frame strictly along edges and clear interior', () => {
  const pack = resolvePack('horizon_ink');
  const edge = paintTilePixel(12, 0.01, 0.5, pack, 32);
  const center = paintTilePixel(12, 0.5, 0.5, pack, 32);
  assert.ok(edge.alpha > 0.8, `Glass edge should be framed/opaque, got ${edge.alpha}`);
  assert.ok(center.alpha < 0.35, `Glass interior should be transparent, got ${center.alpha}`);
});

test('Medium/High/Ultra shaders include tile-clamped relief bump, macro variation, and studio mode == 5', () => {
  for (const preset of ['medium', 'high', 'ultra']) {
    const { fs } = buildMainShaders(preset);
    assert.ok(fs.includes('uMaterialTex'), `${preset} missing uMaterialTex`);
    assert.ok(fs.includes('bumpN'), `${preset} missing bumpN`);
    assert.ok(fs.includes('tMin') && fs.includes('tMax'), `${preset} missing tile-clamped UV bounds`);
    assert.ok(fs.includes('isNaturalMacro'), `${preset} missing isNaturalMacro`);
    assert.ok(fs.includes('studioKey') && fs.includes('hemiTint') && fs.includes('mSpec') && fs.includes('mRim'),
      `${preset} missing upgraded mode == 5 lighting`);
  }
});

test('sculpted weapons, tools, armor, and all 7 Boss Relics produce rich distinct 3D models', () => {
  const weaponsAndTools = [1040, 1041, 1098, 1042, 1020, 1023, 1026, 1029, 1032, 1035, 1027, 1028, 1043, 1044, 1045, 1047, 1085, 1091];
  for (const id of weaponsAndTools) {
    const boxes = getItemVoxelBoxes(id);
    assert.ok(Array.isArray(boxes) && boxes.length >= 10, `item ${id} has too few boxes: ${boxes?.length}`);
  }
  for (const rodId of [1144, 1145]) {
    const rodBoxes = getItemVoxelBoxes(rodId);
    assert.ok(Array.isArray(rodBoxes) && rodBoxes.length >= 9, `fishing rod ${rodId} has too few boxes: ${rodBoxes?.length}`);
  }

  const armorIds = [1050, 1051, 1052, 1053, 1054, 1055, 1056, 1057, 1058, 1059, 1060, 1061, 1099, 1100, 1101, 1102];
  for (const id of armorIds) {
    const boxes = getItemVoxelBoxes(id);
    assert.ok(Array.isArray(boxes) && boxes.length >= 6, `armor ${id} has too few boxes: ${boxes?.length}`);
  }
  // 6 weapon/tool tiers produce distinct color signatures
  const pickaxes = [1020, 1023, 1026, 1029, 1032, 1035];
  const signatures = new Set(pickaxes.map(id => JSON.stringify(getItemVoxelBoxes(id).map(b => b.rgb))));
  assert.equal(signatures.size, 6, 'all 6 pickaxe tiers should have distinct color palettes');

  // All 7 Boss Relics have dedicated sculpted geometry (>= 6 boxes and distinct signatures)
  const relicIds = [1090, 1092, 1093, 1094, 1095, 1096, 1097];
  const relicSigs = new Set();
  for (const id of relicIds) {
    const boxes = getItemVoxelBoxes(id);
    assert.ok(boxes && boxes.length >= 6, `relic ${id} should emit >= 6 boxes, got ${boxes?.length}`);
    relicSigs.add(JSON.stringify(boxes.map(b => [b.hx, b.hy, b.hz, b.x, b.y, b.z])));
  }
  assert.equal(relicSigs.size, 7, 'all 7 boss relics should have distinct sculpted silhouettes');
});

test('buildFirstPersonViewmodel returns textured cube geometry alongside rigid arm geometry', () => {
  const pack = resolvePack('horizon_ink');
  const eye = { x: 0, y: 0, z: 0 };
  const dir = { x: 0, y: 0, z: 1 };
  for (const blockId of [B.Grass, B.Bricks, B.GlowCrystal]) {
    const vm = buildFirstPersonViewmodel(
      eye, dir, 0, 0,
      { heldId: blockId, skin: { skinTone: '#e8b994', shirtColor: '#3c7a72' }, tilePalette: pack.palette, playerLight: 0xF000 },
    );
    assert.ok(vm.positions.length > 0, `block ${blockId} should retain arm geometry in positions`);
    assert.ok(vm.textured && vm.textured.positions.length > 0, `block ${blockId} should emit textured held cube geometry`);
    assert.ok(vm.textured.uv.length > 0 && vm.textured.indices.length > 0 && vm.textured.light.length > 0);
    for (let i = 2; i < vm.textured.positions.length; i += 3) {
      assert.ok(vm.textured.positions[i] > 0.12, `block ${blockId} textured vertex behind near plane: ${vm.textured.positions[i]}`);
    }
    const p = vm.textured.positions;
    const idx = vm.textured.indices;
    const vCount = p.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < p.length; i += 3) { cx += p[i]; cy += p[i + 1]; cz += p[i + 2]; }
    cx /= vCount; cy /= vCount; cz /= vCount;
    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t] * 3, i1 = idx[t + 1] * 3, i2 = idx[t + 2] * 3;
      const ax = p[i1] - p[i0], ay = p[i1 + 1] - p[i0 + 1], az = p[i1 + 2] - p[i0 + 2];
      const bx = p[i2] - p[i0], by = p[i2 + 1] - p[i0 + 1], bz = p[i2 + 2] - p[i0 + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const mx = (p[i0] + p[i1] + p[i2]) / 3 - cx;
      const my = (p[i0 + 1] + p[i1 + 1] + p[i2 + 1]) / 3 - cy;
      const mz = (p[i0 + 2] + p[i1 + 2] + p[i2 + 2]) / 3 - cz;
      const dot = nx * mx + ny * my + nz * mz;
      assert.ok(dot > 0, `block ${blockId} tri ${t / 3} has inward winding (dot=${dot})`);
    }
  }
});

test('icon CSS and wiki.html use 64x64 HD smooth rendering (image-rendering:auto)', () => {
  const css = readFileSync(resolve(ROOT, 'src/style.css'), 'utf8');
  const iconsJs = readFileSync(resolve(ROOT, 'src/icons.js'), 'utf8');
  const wikiHtml = readFileSync(resolve(ROOT, 'wiki.html'), 'utf8');
  assert.ok(!css.includes('image-rendering:pixelated'), 'src/style.css should not force pixelated icons');
  assert.ok(!wikiHtml.includes('image-rendering:pixelated'), 'wiki.html should not force pixelated icons');
  assert.ok(iconsJs.includes('const ICON_PX = 64;'), 'src/icons.js should render at 64x64');
  assert.ok(wikiHtml.includes('c.width = 64; c.height = 64;'), 'wiki.html should render icons at 64x64');
});
