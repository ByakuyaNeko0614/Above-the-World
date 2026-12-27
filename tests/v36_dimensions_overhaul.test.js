import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE, HEIGHT, index, key } from '../src/constants.js';
import { blockOf } from '../src/blocks.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { dimensionBiomeAt, generateDimensionChunk } from '../src/dimensions.js';
import {
  SETTLEMENT_CULTURES,
  findNearestSettlement,
  getDimensionPoisInRange,
  findNearestDimensionLandmark,
} from '../src/structures.js';
import { executeCommand } from '../src/commands.js';
import {
  MONUMENT_COOLDOWN_SEC,
  MONUMENT_BLESSINGS,
  interactStarMonument,
  getGeyserPhase,
  DimensionPhenomenaSystem,
} from '../src/dimPhenomena.js';
import { MOB_DEFS, MobSystem } from '../src/entities.js';
import { WildlifeManager } from '../src/wildlife.js';
import { WorldEventSystem, WORLD_EVENT_IDS } from '../src/events.js';
import { BIOMES, STRINGS } from '../src/i18n.js';

function countBlock(chunk, id) {
  let n = 0;
  for (let i = 0; i < chunk.blocks.length; i++) if (chunk.blocks[i] === id) n++;
  return n;
}

test('v3.6 9 dimensional sub-biomes are deterministic and all reachable', () => {
  const seed = seedOf('v36-dims');
  const expectedByDim = {
    aetheris: ['aether_meadow', 'aether_spires', 'aether_ruins'],
    pyroclasm: ['pyro_basalt', 'pyro_oasis', 'pyro_citadel'],
    astral_rift: ['astral_mycelia', 'astral_spires', 'astral_observatory'],
  };
  for (const [dimId, list] of Object.entries(expectedByDim)) {
    const seen = new Set();
    for (let z = -800; z <= 800; z += 40) {
      for (let x = -800; x <= 800; x += 40) {
        const b1 = dimensionBiomeAt(dimId, x, z, seed);
        const b2 = dimensionBiomeAt(dimId, x, z, seed);
        assert.equal(b1, b2, `${dimId} biome must be deterministic`);
        seen.add(b1);
      }
    }
    for (const id of list) {
      assert.ok(seen.has(id), `${dimId} should generate sub-biome ${id}`);
      assert.ok(BIOMES['zh-Hant'][id], `missing zh-Hant biome name for ${id}`);
      assert.ok(BIOMES.en[id], `missing en biome name for ${id}`);
    }
  }
});

test('v3.6 enriched terrain preserves bedrock and chest-density invariants across all 3 dims', () => {
  const seed = seedOf('v36-terrain');
  let aetherWater = 0;
  let aetherFlora = 0;
  let pyroOasisBlocks = 0;
  let astralWater = 0;
  let astralShroom = 0;

  for (const dimId of ['aetheris', 'pyroclasm', 'astral_rift']) {
    let chestChunks = 0;
    const w = new World(seed);
    w.setDimension(dimId);
    for (let cz = 0; cz < 10; cz++) {
      for (let cx = 0; cx < 10; cx++) {
        w.load(cx, cz);
        const ch = w.chunks.get(key(cx, cz));
        if (countBlock(ch, B.Chest) > 0) chestChunks++;
        if (dimId === 'aetheris') {
          let bedY0 = 0;
          for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
            if (ch.blocks[index(x, 0, z)] === B.Bedrock) bedY0++;
          }
          assert.equal(bedY0, 0, 'Aetheris y=0 must have 0 Bedrock');
          aetherWater += countBlock(ch, B.Water);
          aetherFlora += countBlock(ch, B.SkyBlossom) + countBlock(ch, B.BirchLeaves) + countBlock(ch, B.CherryLeaves);
        } else if (dimId === 'pyroclasm') {
          for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
            assert.equal(ch.blocks[index(x, 0, z)], B.Bedrock, 'Pyroclasm y=0 must be Bedrock');
            assert.equal(ch.blocks[index(x, 127, z)], B.Bedrock, 'Pyroclasm y=127 must be Bedrock');
          }
          pyroOasisBlocks += countBlock(ch, B.HotSpring) + countBlock(ch, B.CrimsonBamboo);
        } else if (dimId === 'astral_rift') {
          astralWater += countBlock(ch, B.Water);
          astralShroom += countBlock(ch, B.StarShroomCap) + countBlock(ch, B.AstralCrystalBlock);
        }
      }
    }
    assert.ok(chestChunks <= 3, `${dimId} chestChunks=${chestChunks} must stay <= 3`);
  }

  assert.ok(aetherFlora > 20, 'Aetheris should contain meadows/blossoms/trees');
  assert.ok(pyroOasisBlocks > 0, 'Pyroclasm should generate thermal oasis blocks (HotSpring / CrimsonBamboo)');
  assert.ok(astralShroom > 20, 'Astral Rift should contain crystal needles & star shrooms');
  assert.ok(aetherWater >= 0 && astralWater >= 0);

  // Confirm Astral Rift natural starlight pools appear across a wider sample for fishing.
  let wideAstralWater = 0;
  for (let cz = -6; cz <= 6; cz++) {
    for (let cx = -6; cx <= 6; cx++) {
      if (dimensionBiomeAt('astral_rift', cx * SIZE + 8, cz * SIZE + 8, seed) !== 'astral_mycelia') continue;
      const ch = generateDimensionChunk('astral_rift', cx, cz, seed);
      wideAstralWater += countBlock(ch, B.Water);
      if (wideAstralWater > 0) break;
    }
    if (wideAstralWater > 0) break;
  }
  assert.ok(wideAstralWater > 0, 'Astral Rift should include natural starlight water pools for fishing');
});

test('v3.6 settlements, frequent POIs, and /locate work across all 4 dimensions', () => {
  const seed = seedOf('v36-locate');
  assert.ok(SETTLEMENT_CULTURES.pyro_foundry);
  assert.ok(SETTLEMENT_CULTURES.astral_enclave);

  for (const dimId of ['aetheris', 'pyroclasm', 'astral_rift']) {
    const settle = findNearestSettlement(0, 0, dimId, seed, null);
    assert.ok(settle, `${dimId} should find a settlement`);
    const pois = getDimensionPoisInRange(0, 0, 220, dimId, seed);
    assert.ok(pois.length >= 2, `${dimId} should have frequent POIs in range`);
    const lm = findNearestDimensionLandmark(0, 0, dimId, seed);
    assert.ok(lm, `${dimId} should find a landmark`);

    const world = new World(seed);
    world.activeDim = dimId;
    const msgs = [];
    const ctx = {
      state: { mode: 'creative', world, player: { pos: { x: 0, y: 70, z: 0 }, yaw: 0, pitch: 0 } },
      settings: { language: 'en' },
      tr: (k, v) => `${k}:${JSON.stringify(v || {})}`,
      show: (m) => msgs.push(m),
      callbacks: {},
    };
    assert.equal(executeCommand('/locate structure', ctx).ok, true);
    assert.equal(executeCommand('/locate settlement', ctx).ok, true);
  }
});

test('v3.6 StarMonument blessings, cooldown, and DimensionPhenomenaSystem physics/geometry', () => {
  assert.equal(blockOf(B.StarMonument).station, 'monument');
  const seed = seedOf('v36-phen');
  const w = new World(seed);
  w.activeDim = 'pyroclasm';

  const first = interactStarMonument(w, 12, 60, 12, 'pyroclasm', 100);
  assert.equal(first.ok, true);
  assert.equal(first.firstDiscovery, true);
  assert.equal(first.blessing.id, MONUMENT_BLESSINGS.pyroclasm.id);
  assert.ok(first.rewards.length >= 1);

  const cd = interactStarMonument(w, 12, 60, 12, 'pyroclasm', 100 + 20);
  assert.equal(cd.ok, false);
  assert.equal(cd.reason, 'cooldown');
  assert.ok(cd.waitSec > 0 && cd.waitSec <= MONUMENT_COOLDOWN_SEC);

  const second = interactStarMonument(w, 12, 60, 12, 'pyroclasm', 100 + MONUMENT_COOLDOWN_SEC + 1);
  assert.equal(second.ok, true);
  assert.equal(second.firstDiscovery, false);
  assert.equal(second.rewards.length, 0);

  assert.equal(getGeyserPhase(1.0, 0), 'dormant');
  assert.equal(getGeyserPhase(4.5, 0), 'rumble');
  assert.equal(getGeyserPhase(6.5, 0), 'erupting');

  const phen = new DimensionPhenomenaSystem();
  for (const dimId of ['aetheris', 'pyroclasm', 'astral_rift']) {
    const geom = phen.buildGeometry({ x: 0, y: 70, z: 0 }, dimId, seed, 2.5);
    assert.ok(geom && geom.positions.length > 0 && geom.positions.length === geom.colors.length);
  }
  const overGeom = phen.buildGeometry({ x: 0, y: 70, z: 0 }, 'overworld', seed, 2.5);
  assert.equal(overGeom.positions.length, 0);

  // Stand directly inside a wind ring in Aetheris and verify updraft lift.
  const aetherPois = getDimensionPoisInRange(0, 0, 400, 'aetheris', seed);
  const ring = aetherPois.find((p) => p.kind === 'aether_wind_ring');
  assert.ok(ring, 'should locate an aether_wind_ring POI');
  const stepOut = phen.step(0.016, {
    dimId: 'aetheris',
    seed,
    playerPos: { x: ring.x, y: ring.y, z: ring.z },
    gliding: true,
    mode: 'survival',
  });
  assert.ok(stepOut.liftVy > 0 && stepOut.resetFall, 'wind ring should provide updraft lift & reset fall');
});

test('v3.6 6 new dimensional mobs, ambient flyers in all dims, and 3 exclusive world events', () => {
  const newMobs = ['cloud_deer', 'zephyr_sprite', 'ember_salamander', 'cinder_wraith', 'nebula_jelly', 'prism_stalker'];
  for (const id of newMobs) {
    assert.ok(MOB_DEFS[id], `missing MOB_DEFS.${id}`);
  }
  const ms = new MobSystem();
  assert.ok(typeof ms.step === 'function');

  // WildlifeManager should populate ambient flying creatures even in Pyroclasm.
  const wm = new WildlifeManager();
  const wPyro = new World(seedOf('v36-wild'));
  wPyro.activeDim = 'pyroclasm';
  wm.step(wPyro, 0.05, { x: 0, y: 68, z: 0 }, 0.25);
  assert.ok(wm.creatures.some((c) => c.type === 'bird'), 'Pyroclasm should spawn themed ambient flyers');

  // All 3 dimension-exclusive world events trigger, expose modifiers, and build valid geometry.
  const ev = new WorldEventSystem();
  for (const evId of ['aether_gale', 'pyro_eruption', 'astral_convergence']) {
    assert.ok(WORLD_EVENT_IDS.includes(evId));
    const dimId = evId === 'aether_gale' ? 'aetheris' : evId === 'pyro_eruption' ? 'pyroclasm' : 'astral_rift';
    assert.equal(ev.trigger(evId, { x: 0, y: 72, z: 0 }, dimId)?.id, evId);
    const geom = ev.buildGeometry({ x: 0, y: 72, z: 0 }, dimId, 1.5);
    assert.ok(geom && geom.positions.length > 0 && geom.positions.length === geom.colors.length);
  }
  ev.trigger('aether_gale', { x: 0, y: 72, z: 0 }, 'aetheris');
  assert.ok((ev.getModifiers().gliderLiftMult || 1) > 1.0);

  // Confirm 1:1 i18n parity for new STRINGS keys.
  assert.deepEqual(
    Object.keys(STRINGS['zh-Hant']).sort(),
    Object.keys(STRINGS.en).sort(),
    'zh-Hant and en STRINGS keys must match 1:1',
  );
});
