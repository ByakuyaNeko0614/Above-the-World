import test from 'node:test';
import assert from 'node:assert/strict';
import { CRAFTING_RECIPES, matchGrid, autoFillGrid } from '../src/crafting.js';
import { AudioEngine } from '../src/audio.js';
import { MobSystem } from '../src/entities.js';
import { buildFirstPersonViewmodel } from '../src/viewmodel.js';
import { createActions } from '../src/actions.js';
import { Player } from '../src/physics.js';
import { B } from '../src/constants.js';
import { RelicSystem } from '../src/relics.js';
import { RailSystem } from '../src/rails.js';
import { VehicleSystem } from '../src/vehicles.js';

function makeFlatWorld(wallAt = null) {
  return {
    seed: 12345,
    activeDim: 'overworld',
    chunks: new Map(),
    changes: new Map(),
    blockEntities: new Map(),
    get(x, y, z) {
      if (wallAt && x === wallAt.x && y === wallAt.y && z === wallAt.z) return B.Stone;
      return y <= 10 ? B.Stone : B.Air;
    },
    getMeta() { return 0; },
    getLight() { return 0xf000; },
    set() { return true; },
    setMeta() {},
    load() {},
  };
}

function makeInvForRecipe(recipe) {
  const inv = Array(36).fill(null);
  let i = 0;
  for (const [id, qty] of recipe.cost) {
    const reqId = id === -1 ? B.Log : id === -2 ? B.Leaves : id;
    inv[i++] = { id: reqId, count: qty };
  }
  return inv;
}

test('v3.10 crafting: every recipe round-trips autoFillGrid -> matchGrid cleanly', () => {
  const failures = [];
  for (const r of CRAFTING_RECIPES) {
    if (r.station === 'kiln' || r.station === 'cauldron') continue;
    const inv = makeInvForRecipe(r);
    const gridSize = r.station === 'artisan' ? 3 : 2;
    const grid = autoFillGrid(inv, r, gridSize);
    const matched = matchGrid(grid, gridSize, r.station === 'artisan');
    if (!matched || matched.out[0] !== r.out[0]) {
      failures.push(`${r.id} (station=${r.station}, matched=${matched?.id || 'null'})`);
    }
  }
  assert.deepEqual(failures, []);
});

test('v3.10 crafting: nature_staff matches in left, center, and right columns of 3x3 grid', () => {
  const cols = [0, 1, 2];
  for (const c of cols) {
    const grid = Array(9).fill(null);
    grid[0 * 3 + c] = { id: 1090, count: 1 };
    grid[1 * 3 + c] = { id: 1006, count: 1 };
    grid[2 * 3 + c] = { id: 1007, count: 1 };
    const m = matchGrid(grid, 3, true);
    assert.ok(m, `nature_staff should match in column ${c}`);
    assert.equal(m.id, 'nature_staff');
    assert.equal(m.out[0], 1091);
  }
});

test('v3.10 crafting: 5+ ingredient shapeless recipes auto-promote to artisan station', () => {
  for (const id of ['pyro_key', 'astral_key', 'timer_relay', 'sound_sensor']) {
    const r = CRAFTING_RECIPES.find(x => x.id === id);
    assert.ok(r, `recipe ${id} should exist`);
    assert.equal(r.station, 'artisan', `${id} must require artisan 3x3 grid`);
    const grid = autoFillGrid(makeInvForRecipe(r), r, 3);
    assert.equal(matchGrid(grid, 3, true)?.id, id);
  }
});

test('v3.10 controls: unified RMB relics, nature staff, grapple, cart priority, LMB pack, auto-equip, and aim hints', () => {
  const world = makeFlatWorld();
  const player = new Player();
  player.pos = { x: 0.5, y: 11, z: 0.5 };
  player.yaw = 0; // looking toward -Z
  player.pitch = -0.15;

  const rails = new RailSystem();
  const vehicles = new VehicleSystem();
  const relics = new RelicSystem();
  const spawnedProjectiles = [];
  const spawnedDrops = [];
  let grappleCalls = 0;
  const audioLog = [];

  const inv = Array(36).fill(null);
  inv[0] = { id: 1093, count: 1 }; // Ignis Forge Heart (pure boss relic)
  inv[1] = { id: 1091, count: 1 }; // NatureStaff
  inv[2] = { id: 1066, count: 1 }; // ResonanceGrapple
  inv[3] = { id: 1142, count: 1 }; // Minecart item
  inv[4] = { id: 1054, count: 1 }; // IronHelm

  const state = {
    world,
    player,
    mode: 'survival',
    selected: 1,
    inventory: inv,
    hotbar: [],
    equipment: { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null },
    health: 15,
    hunger: 20,
    temperature: 50,
    buffs: {},
    dead: false,
    sleeping: 0,
    attackCooldown: 0,
    attackCooldownMax: 0.4,
    localSwingTimer: 0,
    hit: null,
    mountedMobId: null,
    riddenCartId: null,
    pilotedVehicleId: null,
    relics,
  };

  const systems = {
    audio: new Proxy({}, { get: (_, k) => (...args) => audioLog.push([k, ...args]) }),
    hud: {
      show() {},
      renderHotbar() {},
      renderVitals() {},
      updateRelicHud() {},
      updateXpAndBuffs() {},
      openInventory() {},
      openNpcModal() {},
      openCompanionModal() {},
      flashHitMarker() {},
      flashHurt() {},
    },
    particles: { spawnBurst() {}, spawnBreak() {}, spawnSplash() {}, spawnSteam() {} },
    entities: {
      projectiles: spawnedProjectiles,
      spawnProjectile(kind, eye, dir, spd) { spawnedProjectiles.push({ kind, eye, dir, spd }); },
      spawnDrop(id, qty, x, y, z) { spawnedDrops.push({ id, qty, x, y, z }); },
    },
    mobSystem: { mobs: [], pickTargetMob: () => null },
    npcSystem: null,
    bossManager: null,
    glider: {
      fireGrapple() { grappleCalls++; return true; },
    },
    rails,
    vehicles,
    relics,
    codex: null,
    resonance: null,
    falling: null,
    fluid: null,
    workerPool: { broadcast() {}, updateTargets() {} },
    minimap: { reset() {} },
    net: null,
    fishing: null,
  };

  const actions = createActions(state, { language: 'zh-Hant' }, systems, {});

  // 1) Pure boss relic triggers directly via RMB
  state.selected = 1;
  assert.equal(actions.placeBlock(), true);
  assert.ok(audioLog.some(([k, id]) => k === 'playRelicSkill' && id === 'forge_burst'));

  // 2) NatureStaff normal RMB casts nature_bolt + heals 3 HP; crouch+RMB casts relic skill
  state.selected = 2;
  player.crouching = false;
  assert.equal(actions.placeBlock(), true);
  assert.equal(spawnedProjectiles.at(-1).kind, 'nature_bolt');
  assert.equal(state.health, 18);
  assert.ok(audioLog.some(([k, kind]) => k === 'playMagicCast' && kind === 'nature'));

  player.crouching = true;
  assert.equal(actions.placeBlock(), true);
  assert.ok(audioLog.some(([k, id]) => k === 'playRelicSkill' && id === 'grove_bloom'));
  player.crouching = false;

  // 3) Held ResonanceGrapple fires via RMB
  state.selected = 3;
  assert.equal(actions.placeBlock(), true);
  assert.equal(grappleCalls, 1);
  assert.ok(audioLog.some(([k]) => k === 'playGrapple'));

  // 4) Aimed minecart boards via RMB even while holding another minecart item
  const cart = rails.spawnCart('cargo', { x: 0.5, y: 11.08, z: -2.0 }, 'overworld', 0, -1);
  cart.cargo[0] = { id: B.DiamondOre, count: 3 };
  state.selected = 4;
  player.pitch = -0.35;
  const hint = actions.getAimInteractionHint();
  assert.match(hint, /右鍵搭乘/);
  assert.equal(actions.placeBlock(), true);
  assert.equal(rails.getRidden()?.id, cart.id);
  assert.equal(state.inventory[3]?.id, 1142, 'must NOT consume held minecart item when boarding aimed cart');

  // 5) Dismount and LMB reclaims cart + cargo
  rails.dismount(player);
  state.riddenCartId = null;
  player.pos = { x: 0.5, y: 11, z: 0.5 };
  player.pitch = -0.35;
  assert.equal(actions.attackMelee(), true);
  assert.equal(rails.carts.length, 0);
  assert.ok(state.inventory.some(s => s && s.id === B.DiamondOre && s.count === 3));

  // 6) Fallback RMB auto-equips held armor
  state.selected = 5;
  player.pitch = 0.8; // looking at open sky
  assert.equal(actions.placeBlock(), true);
  assert.equal(state.equipment.head?.id, 1054);
  assert.equal(state.inventory[4], null);
  assert.ok(audioLog.some(([k]) => k === 'playEquip'));
});

test('v3.10 audio: new SFX methods run safely headless and wire DynamicsCompressorNode', () => {
  const headless = new AudioEngine(0.5);
  assert.doesNotThrow(() => {
    headless.playMineTick(B.Stone, 0.5);
    headless.playSwing(true);
    headless.playHit(true, { heavy: true, bladed: true, weakness: true });
    headless.playHit(false, { immune: true });
    headless.playKill();
    headless.playBowShoot();
    headless.playMagicCast('frost_orb');
    headless.playEat();
    headless.playDrink();
    headless.playEquip();
    headless.playCraft();
    headless.playBoard();
    headless.playGrapple();
    headless.playUpdraftWhoosh();
    headless.playMonumentChime('aetheris');
  });

  // Mock AudioContext to confirm compressor routing and volume===0 guard
  const prevAC = globalThis.AudioContext;
  let compCreated = 0;
  let nodesStarted = 0;
  const noopParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  globalThis.AudioContext = class MockAC {
    sampleRate = 44100;
    currentTime = 0;
    state = 'running';
    destination = {};
    createGain() { return { gain: noopParam(), connect() {}, disconnect() {} }; }
    createDynamicsCompressor() {
      compCreated++;
      return { threshold: noopParam(), knee: noopParam(), ratio: noopParam(), attack: noopParam(), release: noopParam(), connect() {}, disconnect() {} };
    }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() { return { buffer: null, loop: false, onended: null, connect() {}, disconnect() {}, start() { nodesStarted++; }, stop() {} }; }
    createBiquadFilter() { return { type: '', frequency: noopParam(), Q: noopParam(), connect() {}, disconnect() {} }; }
    createOscillator() { return { type: '', frequency: noopParam(), onended: null, connect() {}, disconnect() {}, start() { nodesStarted++; }, stop() {} }; }
    resume() { return Promise.resolve(); }
  };
  try {
    const ae = new AudioEngine(0.8);
    assert.equal(ae.unlock(), true);
    assert.equal(compCreated, 1);
    const beforeMuted = nodesStarted;
    ae.setVolume(0);
    ae.playUpdraftWhoosh();
    ae.playMonumentChime('overworld');
    assert.equal(nodesStarted, beforeMuted, 'volume<=0 must silence playUpdraftWhoosh and playMonumentChime');
  } finally {
    globalThis.AudioContext = prevAC;
  }
});

test('v3.10 hit feel: MobSystem velocity knockback integrates arc and blocks wall tunneling', () => {
  const world = makeFlatWorld({ x: 2, y: 11, z: 0 });
  const ms = new MobSystem();
  const mob = ms.spawnMob('crystal_golem', { x: 1.5, y: 11, z: 0.5 }, { dim: 'overworld' });
  assert.ok(mob);
  const startY = mob.y;
  ms.damageMob(mob, { damage: 2 }, { x: 5.0, y: 3.0, z: 0 });
  assert.ok(mob.kbVx > 0);
  assert.ok(mob.kbVy > 0);
  for (let i = 0; i < 6; i++) {
    ms.step(world, 0.03, { pos: { x: -10, y: 11, z: 0.5 }, mode: 'creative' });
  }
  assert.ok(mob.x < 2.0, `mob should not tunnel into solid wall at x=2 (got ${mob.x})`);
  assert.ok(mob.y >= startY, `mob should stay above ground (got ${mob.y})`);
});

test('v3.10 viewmodel: asymmetric slash curve and hitRecoil stay rigid and in front of camera', () => {
  const eye = { x: 0, y: 1.6, z: 0 };
  const dir = { x: 0, y: 0, z: -1 };
  const rest = buildFirstPersonViewmodel(eye, dir, 0, 0, { heldId: 1098, swing: 0, hitRecoil: 0 });
  const midSlash = buildFirstPersonViewmodel(eye, dir, 0, 0, { heldId: 1098, swing: 0.74, hitRecoil: 0 });
  const recoil = buildFirstPersonViewmodel(eye, dir, 0, 0, { heldId: 1098, swing: 0.5, hitRecoil: 1.0 });
  assert.equal(rest.positions.length, midSlash.positions.length);
  assert.equal(rest.positions.length, recoil.positions.length);
  for (let i = 0; i < recoil.positions.length; i += 3) {
    const cz = -(recoil.positions[i + 2] - eye.z);
    assert.ok(cz > 0.12, `vertex ${i / 3} clipped behind near plane (cz=${cz})`);
  }
  let diffFound = false;
  for (let i = 0; i < midSlash.positions.length; i++) {
    if (Math.abs(midSlash.positions[i] - recoil.positions[i]) > 1e-4) {
      diffFound = true;
      break;
    }
  }
  assert.ok(diffFound, 'hitRecoil should shift viewmodel pose');
});
