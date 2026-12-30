import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { B, SIZE, HEIGHT, SEA } from '../src/constants.js';
import { BLOCKS, blockOf } from '../src/blocks.js';
import { CUSTOM_BLOCK_DEFS, CUSTOM_TILES_RGB } from '../src/customBlockDefs.js';
import { validateBlockSpec, paintLayerTexture, buildBlockAiPrompt } from '../src/blockDsl.js';
import { PACK_IDS, DEFAULT_TILES_RGB, resolvePack } from '../src/pack.js';
import { ATLAS_ROWS } from '../src/mesh.js';
import { getItemVoxelBoxes } from '../src/itemModels.js';
import { localizedBlockName } from '../src/i18n.js';
import { BLOCK_DOCS } from '../src/encyclopedia.js';
import { CRAFTING_RECIPES } from '../src/crafting.js';
import { blockCollisionBox } from '../src/physics.js';
import { countNearbyBookshelves } from '../src/enchanting.js';
import { GliderGrappleController } from '../src/glider.js';
import { findNearestBossAltar, stampStructures, stampDimensionStructures } from '../src/structures.js';
import { sampleColumn } from '../src/worldgen.js';
import { MAP_PRESETS } from '../src/mapPresets.js';
import { compileBlueprint } from '../src/mapBlueprint.js';
import { validate } from '../src/save.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function mockWorldFromMap(entries, defaultBlock = B.Air) {
  const m = new Map();
  for (const [x, y, z, b, meta = 0] of entries) {
    m.set(`${x},${y},${z}`, { b, meta });
  }
  return {
    get: (x, y, z) => m.get(`${x},${y},${z}`)?.b ?? defaultBlock,
    getMeta: (x, y, z) => m.get(`${x},${y},${z}`)?.meta ?? 0,
  };
}

test('v4.0 validateBlockSpec accepts valid custom specs and rejects malformed inputs', () => {
  const validSpec = JSON.parse(readFileSync(join(ROOT, 'blocks/116_GrandChandelier.block.json'), 'utf8'));
  const okRes = validateBlockSpec(validSpec);
  assert.equal(okRes.ok, true, okRes.errors.join('; '));

  assert.equal(validateBlockSpec({}).ok, false);
  assert.equal(validateBlockSpec({ ...validSpec, id: 10 }).ok, false, 'should reject core block ID < 104');
  assert.equal(validateBlockSpec({ ...validSpec, id: 300 }).ok, false, 'should reject ID > 255');
  assert.equal(validateBlockSpec({
    ...validSpec,
    geometry: { type: 'sculpted', boxes: [{ min: [0.8, 0, 0], max: [0.2, 1, 1] }] },
  }).ok, false, 'should reject inverted box bounds');
  assert.equal(validateBlockSpec({
    ...validSpec,
    textures: { side: { baseRgb: [100, 100, 100], layers: [{ type: 'not_a_real_layer' }] } },
  }).ok, false, 'should reject unknown texture layer primitive');

  const prompt = buildBlockAiPrompt(['GildedMarble', 'GrandChandelier']);
  assert.ok(prompt.includes('GildedMarble') && prompt.includes('blocks/') && prompt.includes('Zero API Key'));
});

test('v4.0 paintLayerTexture produces valid 4-channel PBR data with micro-relief and stained glass alpha', () => {
  const marble = JSON.parse(readFileSync(join(ROOT, 'blocks/104_GildedMarble.block.json'), 'utf8'));
  let minH = 255, maxH = 0;
  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      const px = paintLayerTexture(marble.textures.side, (x + 0.5) / 32, (y + 0.5) / 32, 32, 42);
      for (const ch of ['r', 'g', 'b', 'er', 'eg', 'eb', 'rough', 'height', 'spec']) {
        assert.ok(Number.isFinite(px[ch]) && px[ch] >= 0 && px[ch] <= 255);
      }
      if (px.height < minH) minH = px.height;
      if (px.height > maxH) maxH = px.height;
    }
  }
  assert.ok(maxH - minH >= 12, `GildedMarble relief too flat: ${minH}..${maxH}`);

  const glass = JSON.parse(readFileSync(join(ROOT, 'blocks/109_StainedGlass.block.json'), 'utf8'));
  let minA = 1, maxA = 0;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const px = paintLayerTexture(glass.textures.all, (x + 0.5) / 32, (y + 0.5) / 32, 32, 99);
      assert.ok(Number.isFinite(px.alpha) && px.alpha >= 0 && px.alpha <= 1);
      if (px.alpha < minA) minA = px.alpha;
      if (px.alpha > maxA) maxA = px.alpha;
    }
  }
  assert.ok(maxA > 0.9 && minA < 0.8, `StainedGlass should have opaque lead mullions and translucent panes (got ${minA}..${maxA})`);
});

test('v4.0 all 18 custom blocks (104..121) are wired across engine registries, packs, atlas, i18n, wiki, and recipes', () => {
  assert.equal(CUSTOM_BLOCK_DEFS.length, 18);
  assert.ok(ATLAS_ROWS >= 22, `ATLAS_ROWS should be >= 22, got ${ATLAS_ROWS}`);
  assert.ok(CUSTOM_TILES_RGB.length >= 52);

  for (const id of PACK_IDS) {
    const pack = resolvePack(id);
    assert.equal(pack.palette.length, DEFAULT_TILES_RGB.length, `${id} palette length mismatch`);
  }

  for (const def of CUSTOM_BLOCK_DEFS) {
    assert.ok(def.id >= 104 && def.id <= 121);
    assert.equal(B[def.key], def.id, `B.${def.key} missing`);
    assert.ok(BLOCKS[def.id], `BLOCKS[${def.id}] missing`);
    assert.equal(localizedBlockName(def.id, 'en'), def.enName, `localizedBlockName(${def.id}, 'en') mismatch`);
    assert.ok(BLOCK_DOCS[def.id], `BLOCK_DOCS[${def.id}] missing`);
    const recipe = CRAFTING_RECIPES.find((r) => (Array.isArray(r.out) ? r.out[0] : r.out) === def.id);
    assert.ok(recipe, `crafting recipe missing for ${def.key} (${def.id})`);
  }

  // Sculpted custom blocks emit multi-box 3D held/drop item models
  for (const key of ['GrandChandelier', 'RoyalThrone', 'StoneGargoyle', 'DragonBrazier', 'AstralOrreryPedestal']) {
    const boxes = getItemVoxelBoxes(B[key]);
    assert.ok(Array.isArray(boxes) && boxes.length >= 6, `${key} should produce >= 6 sculpted item boxes`);
  }
});

test('v4.0 custom gameplay mechanics: physics rotation/gate toggle, OrnateBookshelf enchantPower, DragonBrazier thermal', () => {
  // Rotatable IronPortcullis changes collision box orientation with meta & 3
  const box0 = blockCollisionBox(B.IronPortcullis, 0);
  const box1 = blockCollisionBox(B.IronPortcullis, 1);
  assert.ok(Array.isArray(box0) && Array.isArray(box1));
  assert.notDeepEqual(box0, box1, 'rotatable custom block boxes should rotate by meta & 3');

  // IronPortcullis solid when closed (meta=0), pass-through (null) when open (meta=4)
  assert.ok(box0.length === 4 || box0.length === 6, 'closed IronPortcullis must block');
  assert.equal(blockCollisionBox(B.IronPortcullis, 4), null, 'open IronPortcullis must allow passage');

  // OrnateBookshelf grants enchantPower: 2
  assert.equal(blockOf(B.OrnateBookshelf).enchantPower, 2);
  const shelfWorld = mockWorldFromMap([[2, 10, 0, B.OrnateBookshelf]]);
  assert.equal(countNearbyBookshelves(shelfWorld, 0, 10, 0), 2);

  // DragonBrazier produces glider thermal updraft when lit, none when extinguished (meta & 4)
  const glider = new GliderGrappleController();
  const litWorld = mockWorldFromMap([[5, 20, 5, B.DragonBrazier, 0]]);
  const offWorld = mockWorldFromMap([[5, 20, 5, B.DragonBrazier, 4]]);
  assert.equal(glider.hasThermalBelow(litWorld, 5.5, 24, 5.5), true);
  assert.equal(glider.hasThermalBelow(offWorld, 5.5, 24, 5.5), false);
});

test('v4.0 all 6 enlarged procedural Boss Dungeons stamp custom blocks and keep altars & limits intact', () => {
  const seed = 42;
  const customIds = new Set(CUSTOM_BLOCK_DEFS.map((d) => d.id));

  // Verify Overworld boss sanctuary (region -1,-1 has altar at (-8, *, -8))
  const owAltar = findNearestBossAltar(-8, -8, 'overworld', seed, sampleColumn);
  assert.ok(owAltar);
  const owCustomFound = new Set();
  for (let cz = -3; cz <= 2; cz++) {
    for (let cx = -3; cx <= 2; cx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      stampStructures(cx, cz, seed, blocks, sampleColumn);
      for (let i = 0; i < blocks.length; i++) {
        if (customIds.has(blocks[i])) owCustomFound.add(blocks[i]);
      }
    }
  }
  assert.ok(owCustomFound.size >= 8, `Overworld Boss Dungeons should stamp >= 8 custom block types, got ${owCustomFound.size}`);

  // Verify all 3 dimensional Boss Dungeons (including Pyroclasm y <= 125 and chestChunks <= 3)
  for (const dimId of ['aetheris', 'pyroclasm', 'astral_rift']) {
    const dimAltar = findNearestBossAltar(100, 100, dimId, seed, sampleColumn);
    assert.ok(dimAltar, `missing ${dimId} altar`);
    const acx = Math.floor(dimAltar.x / SIZE);
    const acz = Math.floor(dimAltar.z / SIZE);
    const foundCustom = new Set();
    let chestChunks = 0;
    let foundExactAltar = false;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cx = acx + dx, cz = acz + dz;
        const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
        const { chests, bossAltars } = stampDimensionStructures(dimId, cx, cz, seed, blocks);
        if (chests.some((c) => c.type !== 'boss_altar')) chestChunks++;
        for (const a of bossAltars) {
          if (a.x === dimAltar.x && a.y === dimAltar.y && a.z === dimAltar.z) foundExactAltar = true;
        }
        for (let i = 0; i < blocks.length; i++) {
          if (customIds.has(blocks[i])) {
            foundCustom.add(blocks[i]);
            if (dimId === 'pyroclasm') {
              const y = Math.floor(i / (SIZE * SIZE));
              assert.ok(y <= 125, `pyroclasm custom block y=${y} exceeded 125`);
            }
          }
        }
      }
    }
    assert.equal(foundExactAltar, true, `${dimId} lost exact BossAltar coordinates`);
    assert.ok(foundCustom.size >= 8, `${dimId} boss dungeon should stamp >= 8 custom block types, got ${foundCustom.size}`);
    assert.ok(chestChunks <= 3, `${dimId} chestChunks exceeded 3 (got ${chestChunks})`);
  }
});

test('v4.0 all 3 colossal megastructures span >=80x80, use >=10 custom blocks, and pass safe-spawn & save checks', () => {
  const megaIds = ['sovereign_crown_citadel', 'infernal_sovereign_cathedral', 'celestial_pantheon_megacitadel'];
  const customIds = new Set(CUSTOM_BLOCK_DEFS.map((d) => d.id));
  for (const id of megaIds) {
    const preset = MAP_PRESETS.find((p) => p.id === id);
    assert.ok(preset, `missing preset ${id}`);
    const res = compileBlueprint(preset.blueprint);
    assert.equal(res.ok, true, `${id} compile failed: ${res.errors.join('; ')}`);
    assert.equal(res.warnings.length, 0, `${id} warnings: ${res.warnings.join('; ')}`);
    const b = res.stats.bounds;
    assert.ok(b.maxX - b.minX + 1 >= 80, `${id} width < 80`);
    assert.ok(b.maxZ - b.minZ + 1 >= 80, `${id} depth < 80`);
    const usedCustom = new Set();
    res.canvas.forEach((_x, _y, _z, blk) => {
      if (customIds.has(blk)) usedCustom.add(blk);
    });
    assert.ok(usedCustom.size >= 10, `${id} used only ${usedCustom.size} custom block types`);
    for (const bi of res.stats.bossIds) {
      const dist = Math.hypot(res.saveData.spawn.x - bi.x, res.saveData.spawn.z - bi.z);
      assert.ok(dist > 22, `${id} spawn too close to ${bi.bossId}: ${dist.toFixed(1)}m`);
    }
    if (res.stats.dimId === 'pyroclasm') {
      assert.ok(b.maxY <= 125, `${id} pyroclasm maxY=${b.maxY} exceeded 125`);
    }
    assert.equal(validate(res.saveData).ok, true);
  }
});

test('v4.0 block-editor.html is standalone offline with zero external CDNs and zero API-key inputs', () => {
  const html = readFileSync(join(ROOT, 'block-editor.html'), 'utf8');
  assert.ok(html.length > 50000);
  assert.ok(!/<(?:script|link)[^>]+(?:src|href)=["']https?:\/\//i.test(html), 'must not reference external CDNs');
  assert.ok(!/api[_-]?key/i.test(html.replace(/no internal api[_-]?key|zero api[_-]?key|without api[_-]?key|免\s*api\s*key|無須\s*api\s*key|不需\s*api\s*key|不用\s*api\s*key/gi, '')), 'must not contain API-key input controls');
});
