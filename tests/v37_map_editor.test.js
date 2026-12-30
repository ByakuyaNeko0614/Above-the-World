import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { B, chunkCoord } from '../src/constants.js';
import { isSolid } from '../src/blocks.js';
import { BossManager } from '../src/bosses.js';
import { validate, deserialize } from '../src/save.js';
import { World } from '../src/world.js';
import {
  BLUEPRINT_FORMAT,
  resolveBlock,
  resolveItem,
  extractJsonFromText,
  compileBlueprint,
  buildAiSystemPrompt,
} from '../src/mapBlueprint.js';
import { MAP_PRESETS, getPresetById, composeBlueprintFromPrompt } from '../src/mapPresets.js';
import { buildEditorHtml } from '../tools/build_editor.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('v3.7 resolveBlock, resolveItem, and extractJsonFromText handle aliases, fences, comments, trailing commas', () => {
  assert.equal(resolveBlock('AetherStone').id, B.AetherStone);
  assert.equal(resolveBlock('stone_bricks').id, B.BasaltHex);
  assert.equal(resolveBlock('sakura_leaves').id, B.CherryLeaves);
  assert.equal(resolveBlock('櫻花葉').id, B.CherryLeaves);
  assert.equal(resolveBlock('$wall', { wall: 'ObsidianBrick' }).id, B.ObsidianBrick);
  assert.equal(resolveBlock(B.Lantern).id, B.Lantern);
  assert.equal(resolveBlock('nonexistent_xyz').fallback, true);

  assert.equal(resolveItem('StarCoin').fallback, false);
  assert.equal(resolveItem('Diamond').fallback, false);
  assert.equal(resolveItem('Lantern').id, B.Lantern);

  const messy = `Here is your castle!
\`\`\`json
{
  // comment line
  "format": "${BLUEPRINT_FORMAT}",
  "name": "Test",
  "ops": [
    { "op": "set", "x": 0, "y": 1, "z": 0, "block": "Lantern", },
  ],
}
\`\`\`
Enjoy!`;
  const ext = extractJsonFromText(messy);
  assert.equal(ext.ok, true);
  assert.equal(ext.data.name, 'Test');
  assert.equal(ext.data.ops.length, 1);
});

test('v3.7 all blueprint ops, transforms, bedrock clamps, BlockEntities, and manualEdits compile cleanly', () => {
  const bp = {
    format: BLUEPRINT_FORMAT,
    version: 1,
    name: 'All-Ops Showcase',
    dim: 'pyroclasm',
    origin: [0, 48, 0],
    palette: { w: 'ObsidianBrick', t: 'BasaltHex' },
    ops: [
      { op: 'flatten', x: 0, y: 0, z: 0, radius: 18, depth: 3, clearH: 14, top: 'PyroStone', fill: 'Obsidian', rim: '$t' },
      { op: 'island', x: 24, y: 8, z: 0, rx: 6, rz: 6, depth: 6, top: 'PyroStone', body: 'Obsidian', crystals: true },
      { op: 'hill', x: -16, y: 0, z: -16, radius: 6, height: 6, top: 'PyroStone', body: 'Obsidian' },
      { op: 'pond', x: 10, y: 0, z: 10, rx: 3, rz: 3, depth: 1, liquid: 'HotSpring' },
      { op: 'moat', x: 0, y: 0, z: 0, rx: 16, rz: 16, innerRadius: 13, depth: 1, liquid: 'Lava' },
      { op: 'path', points: [[0, 0, 14], [0, 0, 4]], width: 3, block: '$t', lanterns: true },
      { op: 'box', x1: -2, y1: 1, z1: -2, x2: 2, y2: 4, z2: 2, wall: '$w', hollow: true },
      { op: 'cylinder', x: -8, y: 1, z: 8, radius: 2, height: 4, block: '$t', hollow: true },
      { op: 'dome', x: 0, y: 5, z: 0, radius: 3, block: 'Glass', hollow: true },
      { op: 'sphere', x: 0, y: 14, z: 0, radius: 2, block: 'AmberBlock', hollow: false },
      { op: 'pyramid', x: -10, y: 1, z: 0, radius: 3, height: 3, block: 'ObsidianBrick' },
      { op: 'cone', x: 10, y: 1, z: -6, radius: 3, height: 4, block: 'BasaltHex' },
      { op: 'bridge', x1: 0, y1: 1, z1: 18, x2: 0, y2: 1, z2: 11, width: 3, archHeight: 2, deck: 'StoneSlab', arch: '$t' },
      { op: 'house', x: 8, y: 1, z: -12, w: 7, d: 7, stories: 2, floorH: 3, wall: '$w', trim: '$t', roof: 'StoneStairs', roofStyle: 'gable' },
      { op: 'pagoda', x: 0, y: 1, z: -14, tiers: 2, radius: 3, wall: '$w', pillar: '$t', roof: 'Obsidian' },
      { op: 'tower', x: -12, y: 1, z: 10, radius: 2, height: 8, wall: '$w', trim: '$t', roof: 'Obsidian', roofStyle: 'spire' },
      { op: 'castle_wall', x1: -12, y: 1, z1: -12, x2: -4, z2: -12, height: 4, wall: '$w', trim: '$t', gate: true },
      { op: 'staircase', x1: -6, y1: 1, z1: 2, x2: -6, y2: 5, z2: -2, width: 2, block: 'StoneStairs' },
      { op: 'portal_plaza', x: 0, y: 1, z: 0, radius: 4, floor: '$w', trim: '$t', center: 'monument' },
      { op: 'tree', x: 12, y: 1, z: 4, species: 'bamboo' },
      { op: 'grove', x: -12, y: 1, z: -6, radius: 5, count: 2, species: 'cherry' },
      { op: 'scatter', x: 4, y: 1, z: 8, radius: 3, count: 5, block: 'SkyBlossom' },
      { op: 'rail_line', points: [[-6, 2, 12], [6, 2, 12]], base: '$t' },
      { op: 'mirror', axis: 'x', cx: 0, cz: 0, ops: [{ op: 'set', x: 5, y: 2, z: 5, block: 'Lantern' }] },
      { op: 'repeat', count: 3, dx: 2, dy: 0, dz: 0, ops: [{ op: 'set', x: -2, y: 2, z: 14, block: 'Torch' }] },
      { op: 'radial', count: 4, cx: 0, cz: 0, ops: [{ op: 'set', x: 4, y: 2, z: 0, block: 'GlowCrystal' }] },
      { op: 'chest', x: 1, y: 2, z: 2, loot: [['StarCoin', 10], ['Diamond', 3]] },
      { op: 'sign', x: 2, y: 2, z: 2, lines: ['Hello', 'Pyroclasm', '', ''] },
      { op: 'waypoint', x: 0, y: 2, z: 0, name: 'TestWP', color: '#ff967a' },
      { op: 'line', x1: -2, y1: 1, z1: 6, x2: 2, y2: 1, z2: 6, block: 'AmberBlock' },
      { op: 'blocks', list: [[0, 120, 0, 'GlowCrystal'], [0, 999, 0, 'Stone'], [0, -50, 0, 'Stone']] },
      { op: 'cathedral_hall', x: 0, y: 1, z: 0, w: 17, h: 14, d: 23, facing: 'east', archDoors: ['s'], throneDais: true },
      { op: 'fortress_keep', x: 0, y: 1, z: -26, w: 19, h: 18, d: 19, library: true },
      { op: 'grand_staircase', x1: 0, y1: 1, z1: 18, x2: 0, y2: 5, z2: 12, width: 5 },
      { op: 'courtyard_fountain', x: -16, y: 1, z: 16, radius: 5 },
    ],
    manualEdits: [[0, 52, 0, B.SeaLanternBlock, 0]],
  };

  const res = compileBlueprint(bp);
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.ok(res.stats.blockCount > 200);
  assert.equal(res.stats.chestCount >= 1, true);
  assert.equal(res.stats.signCount >= 1, true);
  assert.equal(res.stats.waypointCount, 1);

  // Bedrock invariants: y<=0 and pyroclasm y>=127 must never be written
  res.canvas.forEach((_x, y) => {
    assert.ok(y >= 1 && y <= 126, `invalid pyroclasm y=${y}`);
  });
  // Manual edit applied after ops
  assert.equal(res.canvas.get(0, 52, 0)?.b, B.SeaLanternBlock);
  // Save validation & roundtrip
  assert.equal(validate(res.saveData).ok, true);
  const ds = deserialize(res.saveJson);
  assert.equal(ds.ok, true);
  const w = World.fromSave(ds.data);
  assert.ok(w.editLimit > w.editCount, 'World.fromSave must expand editLimit above editCount');
});

test('v3.7 all 21 MAP_PRESETS compile cleanly with zero warnings and pass World.fromSave roundtrip', () => {
  assert.equal(MAP_PRESETS.length, 21);
  assert.equal(MAP_PRESETS.filter((p) => p.category === 'scenic').length, 9);
  assert.equal(MAP_PRESETS.filter((p) => p.category === 'boss_dungeon').length, 7);
  assert.equal(MAP_PRESETS.filter((p) => p.category === 'dungeon').length, 5);

  const coveredBosses = new Set();
  for (const preset of MAP_PRESETS) {
    for (const b of preset.bosses || []) coveredBosses.add(b);
    const res = compileBlueprint(preset.blueprint);
    assert.equal(res.ok, true, `${preset.id} failed: ${res.errors.join('; ')}`);
    assert.equal(res.warnings.length, 0, `${preset.id} warnings: ${res.warnings.join('; ')}`);
    assert.equal(res.canvas.capped, false, `${preset.id} hit block cap`);
    assert.ok(res.stats.blockCount >= 2000, `${preset.id} should be a substantial build (got ${res.stats.blockCount})`);
    assert.ok(res.stats.chestCount >= 1, `${preset.id} should include loot chests`);
    assert.ok(res.stats.signCount >= 1, `${preset.id} should include signs`);
    assert.ok(res.stats.waypointCount >= 1, `${preset.id} should include waypoints`);
    assert.equal(validate(res.saveData).ok, true);
    const ds = deserialize(res.saveJson);
    assert.equal(ds.ok, true);
    const w = World.fromSave(ds.data);
    assert.ok(w.editLimit > w.editCount);
  }
  assert.equal(coveredBosses.size, 7, 'all 7 bosses must have Map Studio dungeons');
  assert.equal(getPresetById('sky_citadel').dim, 'aetheris');
});

test('v3.7 boss_altar, dungeon_room, corridor (x2:0), gatehouse, starterKit, starterArmor, and island clearH work', () => {
  const bp = {
    format: BLUEPRINT_FORMAT,
    version: 1,
    name: 'Dungeon DSL Test',
    dim: 'overworld',
    origin: [0, 50, 0],
    spawn: { x: 0, y: 51, z: 32, yaw: 0, pitch: 0 },
    starterArmor: { head: 'DiamondHelm', chest: 'DiamondChest', legs: 'DiamondGreaves', feet: 'DiamondBoots', acc1: 'StarlightLantern', acc2: 'AquaTalisman' },
    starterKit: [['DiamondSword', 1], ['VitalityElixir', 4], ['GoldenBread', 12]],
    ops: [
      { op: 'island', x: 0, y: 0, z: 32, rx: 6, rz: 6, depth: 6, clearH: 8, top: 'Stone', body: 'DeepSlate' },
      { op: 'gatehouse', x: 0, y: 0, z: 24, w: 13, h: 11, d: 7, gateW: 5, gateH: 5, facing: 'south', portcullis: true },
      { op: 'corridor', x1: 0, y1: 0, z1: 20, x2: 0, y2: 0, z2: 8, width: 5, height: 6 },
      { op: 'dungeon_room', x: 0, y: 0, z: 0, w: 19, h: 10, d: 17, archDoors: ['s'], doorW: 5, doorH: 4, lights: true },
      { op: 'boss_altar', x: 0, y: 1, z: 0, bossId: 'crystal_monarch', pedestal: true, ring: true, ringRadius: 4 },
    ],
  };
  const res = compileBlueprint(bp);
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.equal(res.warnings.length, 0, res.warnings.join('; '));
  assert.equal(res.stats.bossCount, 1);
  assert.equal(res.stats.bossIds[0].bossId, 'crystal_monarch');
  assert.equal(res.saveData.inventory.length, 36);
  assert.ok(res.saveData.inventory[0]?.id > 0);
  assert.ok(res.saveData.equipment.head?.id > 0);
  assert.ok(res.saveData.equipment.acc1?.id > 0);
  // Corridor with x2:0 must stay centered on x=0 (not silently drift to x=12!)
  assert.equal(res.canvas.get(0, 52, 14)?.b, B.Air);
  assert.equal(res.canvas.get(12, 52, 14), null);
  // Island clearH cleared air above spawn
  assert.equal(res.canvas.get(0, 54, 32)?.b, B.Air);
});

test('v3.7 all 7 Boss dungeons awaken real bosses and keep safe spawn >22m; all 5 boss-free maps have 0 bosses', () => {
  const bossDungeons = MAP_PRESETS.filter((p) => p.category === 'boss_dungeon');
  const freeDungeons = MAP_PRESETS.filter((p) => p.category === 'dungeon');
  assert.equal(bossDungeons.length, 7);
  assert.equal(freeDungeons.length, 5);

  for (const preset of bossDungeons) {
    const res = compileBlueprint(preset.blueprint);
    assert.equal(res.stats.bossCount, preset.bosses.length, `${preset.id} boss count mismatch`);
    const w = World.fromSave(res.saveData);
    const sp = res.saveData.player;
    const sx = Math.floor(sp.x), sy = Math.floor(sp.y), sz = Math.floor(sp.z);
    w.load(chunkCoord(sx), chunkCoord(sz));
    assert.equal(isSolid(w.get(sx, sy - 1, sz)), true, `${preset.id} spawn lacks solid ground`);
    assert.equal(isSolid(w.get(sx, sy, sz)), false, `${preset.id} spawn feet blocked`);
    assert.equal(isSolid(w.get(sx, sy + 1, sz)), false, `${preset.id} spawn head blocked`);

    const bm0 = new BossManager();
    for (const b of res.stats.bossIds) w.load(chunkCoord(b.x), chunkCoord(b.z));
    assert.equal(bm0.checkAltarProximity(w, { x: sp.x, y: sp.y, z: sp.z }, w.activeDim), null, `${preset.id} must not awaken boss at spawn`);

    for (const b of res.stats.bossIds) {
      const dist = Math.hypot(sp.x - b.x, sp.y - b.y, sp.z - b.z);
      assert.ok(dist > 22, `${preset.id} altar ${b.bossId} too close to spawn (${dist.toFixed(1)}m)`);
      const w2 = World.fromSave(res.saveData);
      w2.load(chunkCoord(b.x), chunkCoord(b.z));
      assert.equal(w2.get(b.x, b.y, b.z), B.BossAltar, `${preset.id} missing BossAltar block`);
      const bm = new BossManager();
      const spawned = bm.checkAltarProximity(w2, { x: b.x + 2, y: b.y + 1, z: b.z + 2 }, w2.activeDim);
      assert.equal(spawned?.id, b.bossId, `${preset.id} failed to awaken ${b.bossId}`);
    }
    if (res.stats.dimId === 'pyroclasm') {
      res.canvas.forEach((_x, y) => {
        assert.ok(y >= 1 && y <= 126, `${preset.id} pyroclasm y=${y} out of bounds`);
      });
    }
  }

  for (const preset of freeDungeons) {
    const res = compileBlueprint(preset.blueprint);
    assert.equal(res.stats.bossCount, 0, `${preset.id} must have 0 bosses`);
    assert.ok(res.stats.blockCount >= 15000, `${preset.id} should be a large build`);
    const w = World.fromSave(res.saveData);
    const sp = res.saveData.player;
    const sx = Math.floor(sp.x), sy = Math.floor(sp.y), sz = Math.floor(sp.z);
    w.load(chunkCoord(sx), chunkCoord(sz));
    assert.equal(isSolid(w.get(sx, sy - 1, sz)), true, `${preset.id} spawn lacks solid ground`);
    assert.equal(isSolid(w.get(sx, sy, sz)), false, `${preset.id} spawn feet blocked`);
    assert.equal(isSolid(w.get(sx, sy + 1, sz)), false, `${preset.id} spawn head blocked`);
  }
});

test('v3.7 all 15 exported maps/*.atw-save.json files deserialize and load cleanly', () => {
  const exportedIds = [
    'sovereign_crown_citadel',
    'infernal_sovereign_cathedral',
    'celestial_pantheon_megacitadel',
    'abyssal_crystal_catacombs',
    'obsidian_forge_bastion',
    'aether_storm_colosseum',
    'astral_weaver_citadel',
    'emerald_vine_temple',
    'ironcrown_grand_fortress',
    'sunken_echo_undercity',
    'sunspire_desert_tomb',
    'frostveil_ice_citadel',
    'aether_cloud_village',
    'pyro_magma_rail_hub',
    'astral_nebula_gardens',
  ];
  for (const id of exportedIds) {
    const savePath = join(ROOT, 'maps', `${id}.atw-save.json`);
    const bpPath = join(ROOT, 'maps', `${id}.blueprint.json`);
    assert.equal(existsSync(savePath), true, `missing ${savePath}`);
    assert.equal(existsSync(bpPath), true, `missing ${bpPath}`);
    const ds = deserialize(readFileSync(savePath, 'utf8'));
    assert.equal(ds.ok, true, `${id} save failed deserialize`);
    const w = World.fromSave(ds.data);
    assert.ok(w.editLimit > w.editCount);
  }
});

test('v3.7 composeBlueprintFromPrompt & buildAiSystemPrompt work across ZH/EN prompts', () => {
  const cases = [
    ['浮空櫻花天空城，有寶塔與瀑布', 'aetheris'],
    ['An obsidian lava fortress with moat and minecart rails', 'pyroclasm'],
    ['星淵觀星聖殿與玻璃穹頂', 'astral_rift'],
    ['海邊村莊農田與溫泉小屋', 'overworld'],
  ];
  for (const [prompt, expectedDim] of cases) {
    const bp = composeBlueprintFromPrompt(prompt, { size: 'compact' });
    assert.equal(bp.dim, expectedDim);
    const res = compileBlueprint(bp);
    assert.equal(res.ok, true, `prompt "${prompt}" failed`);
    assert.ok(res.stats.blockCount > 800);
  }

  const pFresh = buildAiSystemPrompt({ prompt: 'Sky pagoda', dim: 'aetheris', size: 'grand' });
  assert.ok(pFresh.includes(BLUEPRINT_FORMAT) && pFresh.includes('Sky pagoda'));
  const pRef = buildAiSystemPrompt({ prompt: 'Add bridges', dim: 'aetheris', currentBlueprint: MAP_PRESETS[0].blueprint });
  assert.ok(pRef.includes('CURRENT BLUEPRINT TO REFINE'));
});

test('v3.7 buildEditorHtml produces valid offline single-file HTML with zero external CDN links', () => {
  const { html, order } = buildEditorHtml();
  assert.ok(html.length > 20000);
  assert.equal(order.at(-1), 'editorApp.js');
  assert.ok(!/https?:\/\/(?:fonts\.googleapis|cdn\.|unpkg\.com|cdnjs\.)/i.test(html), 'editor.html must not load external CDNs');
});

test('v3.7 tools/mapgen.mjs CLI --list and --preset smoke test', () => {
  const listOut = execFileSync('node', ['tools/mapgen.mjs', '--list'], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(listOut.includes('sky_citadel') && listOut.includes('astral_sanctum'));

  const genOut = execFileSync('node', ['tools/mapgen.mjs', '--preset', 'sky_citadel'], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(genOut.includes('編譯成功') && genOut.includes('"blockCount"'));
});
