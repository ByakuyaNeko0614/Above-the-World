import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { B } from '../src/constants.js';
import { World } from '../src/world.js';
import { meshChunk, POS_QUANT } from '../src/mesh.js';
import { isTorchSupported, resolveTorchMeta, blockHighlightBox } from '../src/physics.js';
import { isNonCubeBlockDrop, getItemVoxelBoxes } from '../src/itemModels.js';
import { EntitySystem } from '../src/entities.js';
import { buildFirstPersonViewmodel } from '../src/viewmodel.js';
import { ACHIEVEMENT_DEFS, ACHIEVEMENT_CATEGORIES, CodexSystem } from '../src/codex.js';
import { CRAFTING_RECIPES } from '../src/crafting.js';
import { SMELT_MAP } from '../src/stations.js';
import { buildWikiData } from '../tools/sync_wiki_data.mjs';

function makeEmptyWorld() {
  const w = new World(42);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(B.Air);
  if (c.meta) c.meta.fill(0);
  return { w, c };
}

test('Wall-mounted torches: support checks, orientation resolution, highlight box, and flush wall mesh', () => {
  const { w, c } = makeEmptyWorld();
  // Floating air -> refused (-1)
  assert.equal(resolveTorchMeta(w, 5, 10, 5, null), -1);
  assert.equal(isTorchSupported(w, 5, 10, 5, 0), false);

  // Floor solid -> meta 0
  w.set(5, 9, 5, B.Stone);
  assert.equal(resolveTorchMeta(w, 5, 10, 5, { x: 5, y: 9, z: 5 }), 0);
  assert.equal(isTorchSupported(w, 5, 10, 5, 0), true);

  // Test all 4 walls
  const walls = [
    { wx: 6, wy: 10, wz: 5, meta: 1, checkAxis: 0, expectVal: 6 * POS_QUANT }, // East wall x=1.0
    { wx: 4, wy: 10, wz: 5, meta: 2, checkAxis: 0, expectVal: 5 * POS_QUANT }, // West wall x=0.0
    { wx: 5, wy: 10, wz: 6, meta: 3, checkAxis: 2, expectVal: 6 * POS_QUANT }, // South wall z=1.0
    { wx: 5, wy: 10, wz: 4, meta: 4, checkAxis: 2, expectVal: 5 * POS_QUANT }, // North wall z=0.0
  ];
  for (const wall of walls) {
    const { w: tw, c: tc } = makeEmptyWorld();
    tw.set(wall.wx, wall.wy, wall.wz, B.Stone);
    const resolved = resolveTorchMeta(tw, 5, 10, 5, { x: wall.wx, y: wall.wy, z: wall.wz });
    assert.equal(resolved, wall.meta);
    assert.equal(isTorchSupported(tw, 5, 10, 5, wall.meta), true);
    assert.equal(isTorchSupported(tw, 5, 10, 5, 0), false);

    tw.set(5, 10, 5, B.Torch);
    tw.setMeta(5, 10, 5, wall.meta);
    const m = meshChunk(tw, tc);
    let touchesWall = false;
    for (let i = 0; i < m.opaque.positions.length; i += 3) {
      // Only consider vertices belonging to torch inside cell (5,10,5)
      const vx = m.opaque.positions[i], vy = m.opaque.positions[i + 1], vz = m.opaque.positions[i + 2];
      if (vy > 10 * POS_QUANT && vy < 11 * POS_QUANT && vx >= 5 * POS_QUANT && vx <= 6 * POS_QUANT && vz >= 5 * POS_QUANT && vz <= 6 * POS_QUANT) {
        if ((wall.checkAxis === 0 ? vx : vz) === wall.expectVal) touchesWall = true;
      }
    }
    assert.ok(touchesWall, `meta=${wall.meta} torch should attach flush to wall at ${wall.expectVal}`);

    const hb = blockHighlightBox(B.Torch, wall.meta);
    assert.ok(Array.isArray(hb) && hb.length === 6);
    assert.ok(hb[3] - hb[0] < 1 || hb[5] - hb[2] < 1, 'torch highlight box should be snug');
  }
});

test('Shared 3D voxel drops distinguish Diamond, DiamondSword, DiamondPickaxe, IronIngot, Potion, and Torch', () => {
  for (const id of [1005, 1098, 1029, 1003, 1074, B.Torch]) {
    const boxes = getItemVoxelBoxes(id);
    assert.ok(boxes.length >= 3, `entry ${id} should have >= 3 voxel boxes, got ${boxes.length}`);
  }
  assert.equal(isNonCubeBlockDrop(B.Torch), true);
  assert.equal(isNonCubeBlockDrop(B.Lantern), true);
  assert.equal(isNonCubeBlockDrop(B.Grass), false);

  const es = new EntitySystem();
  es.spawnDrop(B.Torch, 1, 5.5, 10, 5.5);
  es.spawnDrop(1005, 1, 6.5, 10, 5.5); // Diamond
  es.spawnDrop(1098, 1, 7.5, 10, 5.5); // DiamondSword
  const gNonCube = es.buildGeometry({ skipTexturedBlocks: true });
  assert.ok(gNonCube.positions.length >= (4 + 5 + 9) * 108);
  const td = es.buildTexturedBlockDrops(null);
  assert.equal(td.positions.length, 0, 'non-cube Torch and items must be excluded from cube textured drops');
});

test('First-person viewmodel keeps sword rigid across swing and stays safely in front of near plane', () => {
  const eye = { x: 0, y: 65, z: 0 };
  const dir = { x: 0, y: 0, z: -1 };
  const vm0 = buildFirstPersonViewmodel(eye, dir, 0, 0, { heldId: 1098, swing: 0, skin: { skinTone: '#112233', shirtColor: '#445566' } });
  const vm1 = buildFirstPersonViewmodel(eye, dir, 0, 0, { heldId: 1098, swing: 0.5, enchanted: true, skin: { skinTone: '#112233', shirtColor: '#445566' } });
  assert.ok(vm0.positions.length > 0 && vm0.positions.length === vm0.colors.length);
  assert.ok(vm1.positions.length > vm0.positions.length, 'enchanted adds slim glint strips');

  // Every vertex must sit safely in front of the camera (dot(v - eye, forward) > 0.12)
  for (let i = 0; i < vm0.positions.length; i += 3) {
    const cz = (vm0.positions[i + 2] - eye.z) * -1;
    assert.ok(Number.isFinite(cz) && cz > 0.12, `vertex clipped near plane: cz=${cz}`);
  }
  // Check skinTone actually appears in hand/arm vertices
  const hasSkinTone = (() => {
    const tr = 0x11 / 255, tg = 0x22 / 255, tb = 0x33 / 255;
    for (let i = 0; i < vm0.colors.length; i += 3) {
      if (vm0.colors[i] > 0 && Math.abs(vm0.colors[i] / tr - vm0.colors[i + 1] / tg) < 0.02 && Math.abs(vm0.colors[i] / tr - vm0.colors[i + 2] / tb) < 0.02) return true;
    }
    return false;
  })();
  assert.ok(hasSkinTone, 'viewmodel should read skin.skinTone');

  // Rigidity check: sword part vertex distances between pommel (vert 0) and blade tip (box 7 -> vert 7*36) stay invariant across swing!
  const dist = (arr, a, b) => Math.hypot(arr[a] - arr[b], arr[a + 1] - arr[b + 1], arr[a + 2] - arr[b + 2]);
  const d0 = dist(vm0.positions, 0, 7 * 36 * 3);
  const d1 = dist(vm1.positions, 0, 7 * 36 * 3);
  assert.ok(Math.abs(d0 - d1) < 1e-4, `sword sheared during swing: d0=${d0}, d1=${d1}`);
});

test('CodexSystem 64 achievements, categories, progress API, and legacy 16-achievement save migration', () => {
  assert.equal(ACHIEVEMENT_CATEGORIES.length, 8);
  assert.equal(ACHIEVEMENT_DEFS.length, 64);
  const legacyIds = [
    'first_harvest', 'farm_master', 'first_cook', 'first_enchant', 'enchant_master', 'relic_awakened',
    'set_sail', 'biome_5', 'biome_12', 'block_20', 'block_50', 'miner_100', 'first_boss', 'boss_3',
    'festival_guest', 'mob_5',
  ];
  for (const id of legacyIds) {
    assert.ok(ACHIEVEMENT_DEFS.some(a => a.id === id), `legacy achievement missing: ${id}`);
  }

  const cx = new CodexSystem();
  // Simulate legacy save missing new sets/counters
  cx.fromJSON({ unlocked: ['first_harvest'], counters: { blocksBroken: 42 } });
  assert.equal(cx.unlocked.has('first_harvest'), true);
  assert.equal(cx.getAchievementProgress('miner_100').cur, 42);
  assert.equal(cx.getAchievementProgress('miner_100').pct, 42);
  assert.equal(cx.counters.torchesPlaced, 0);

  for (let i = 0; i < 16; i++) cx.recordPlace(B.Torch);
  assert.equal(cx.unlocked.has('torch_bearer'), true);
  cx.recordCraft(1);
  assert.equal(cx.unlocked.has('first_craft'), true);
  cx.recordDimension('overworld');
  cx.recordDimension('aetheris');
  assert.equal(cx.unlocked.has('dim_traveler'), true);
  cx.recordCart();
  assert.equal(cx.unlocked.has('rail_pioneer'), true);
  cx.recordTame();
  assert.equal(cx.unlocked.has('tamer_1'), true);
  cx.recordWorldEvent();
  assert.equal(cx.unlocked.has('event_witness'), true);
  for (let i = 0; i < 3; i++) cx.recordTrade();
  assert.equal(cx.unlocked.has('merchant_friend'), true);
  for (let i = 0; i < 2; i++) cx.recordQuest();
  assert.equal(cx.unlocked.has('quest_hero'), true);
});

test('wiki.html stays offline-first (no CDN) and is synced with live game recipes and achievements', () => {
  const html = readFileSync(new URL('../wiki.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /https?:\/\/cdn\./i);
  assert.match(html, /class="craft-mat/);
  assert.match(html, /<svg viewBox=/);
  assert.match(html, /function getIconUrl\(/);
  assert.match(html, /id="ch-encyclopedia"/);
  assert.match(html, /id="entryModal"/);
  assert.match(html, /r\.st === 'kiln' && r\.inId/);

  const m = html.match(/const WIKI_DATA = (\{[\s\S]*?\});\s*\/\* WIKI_DATA_END \*\//);
  assert.ok(m, 'wiki.html must contain synced WIKI_DATA');
  const embedded = JSON.parse(m[1]);
  const live = buildWikiData();
  assert.equal(embedded.recipes.length, CRAFTING_RECIPES.length);
  assert.equal(embedded.smelt.length, Object.keys(SMELT_MAP).length);
  assert.equal(embedded.achievements.length, 64);
  assert.equal(embedded.bosses.length, live.bosses.length);
  assert.equal(embedded.commands.length, live.commands.length);
  assert.equal(Object.keys(embedded.blocks).length, 121);
  assert.equal(Object.keys(embedded.items).length, 158);
});

test('WIKI_DATA documents every block and item with ZH/EN usage and accurate bidirectional relations', () => {
  const html = readFileSync(new URL('../wiki.html', import.meta.url), 'utf8');
  const m = html.match(/const WIKI_DATA = (\{[\s\S]*?\});\s*\/\* WIKI_DATA_END \*\//);
  assert.ok(m, 'wiki.html must contain synced WIKI_DATA');
  const data = JSON.parse(m[1]);

  const blockIds = Object.keys(data.blocks);
  const itemIds = Object.keys(data.items);
  assert.equal(blockIds.length, 121);
  assert.equal(itemIds.length, 158);

  for (const id of blockIds) {
    const b = data.blocks[id];
    assert.ok(typeof b.d === 'string' && b.d.trim().length >= 8, `block ${id} missing ZH desc`);
    assert.ok(typeof b.ed === 'string' && b.ed.trim().length >= 8, `block ${id} missing EN desc`);
    assert.ok(data.rels[id], `block ${id} missing rels entry`);
  }
  for (const id of itemIds) {
    const it = data.items[id];
    assert.ok(typeof it.d === 'string' && it.d.trim().length >= 8, `item ${id} missing ZH desc`);
    assert.ok(typeof it.ed === 'string' && it.ed.trim().length >= 8, `item ${id} missing EN desc`);
    assert.ok(data.rels[id], `item ${id} missing rels entry`);
  }
  assert.equal(Object.keys(data.rels).length, 279);

  // Key bidirectional links
  assert.equal(data.rels['24']?.breaksInto?.id, 1005, 'DiamondOre breaksInto Diamond');
  const diaRel = data.rels['1005'];
  assert.ok(diaRel.minedFrom?.includes(24), 'Diamond minedFrom DiamondOre');
  assert.ok(diaRel.usedIn?.includes('diamond_sword'), 'Diamond usedIn diamond_sword');
  assert.ok(diaRel.usedIn?.includes('enchant_table_craft'), 'Diamond usedIn enchant_table_craft');
  assert.ok(diaRel.affixes?.some(a => a.id === 'frost_walker'), 'Diamond affixes frost_walker');
  assert.ok(diaRel.affixes?.some(a => a.id === 'sharpness'), 'Diamond affixes sharpness');

  const torchRel = data.rels['55'];
  assert.ok(torchRel.craftIn?.includes('torch_coal'), 'Torch craftIn torch_coal');
  assert.ok(torchRel.craftIn?.includes('torch_char'), 'Torch craftIn torch_char');
  assert.ok(torchRel.links?.some(l => l.id === 1048), 'Torch links FlareOrb');

  const cherryRel = data.rels['31'];
  assert.ok(cherryRel.usedIn?.includes('campfire_craft'), 'CherryLog includes anyLog recipe campfire_craft');
  assert.equal(cherryRel.smeltTo?.id, 1001, 'CherryLog smelts to Charcoal');

  // Crop triangle: WheatSeeds (1120) <-> CropWheat (91) <-> GoldenWheat (1124), plus Farmland (90)
  for (const cid of ['1120', '91', '1124']) {
    assert.ok(data.rels[cid]?.crop, `crop entry ${cid} should include crop info`);
  }
  assert.ok(data.rels['90']?.links?.some(l => l.id === 91), 'Farmland links CropWheat');
  assert.ok(data.rels['90']?.links?.some(l => l.id === 94), 'Farmland links FrostRoot/crop 94');

  // Relic + Boss + Craft: HeartOfTheGrove (1090)
  const groveRel = data.rels['1090'];
  assert.ok(groveRel.bossDrops?.length > 0, 'HeartOfTheGrove has bossDrops');
  assert.ok(groveRel.relicSkill, 'HeartOfTheGrove has relicSkill');
  assert.ok(groveRel.usedIn?.includes('nature_staff'), 'HeartOfTheGrove usedIn nature_staff');

  // WildFlower (54) taming foods & bonus seed drop (1120)
  const flowerRel = data.rels['54'];
  assert.ok(flowerRel.tames?.length > 0, 'WildFlower tames passive mobs');
  assert.ok(data.rels['1120']?.minedFrom?.includes(54), 'WheatSeeds minedFrom WildFlower bonus drop');

  // StarCoin (1112) NPC trades
  assert.ok(data.rels['1112']?.tradesSell?.length > 0, 'StarCoin appears in NPC tradesSell');
});
