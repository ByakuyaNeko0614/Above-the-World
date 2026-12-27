import test from 'node:test';
import assert from 'node:assert/strict';
import { B } from '../src/constants.js';
import { World } from '../src/world.js';
import { RailSystem } from '../src/rails.js';
import { ResonanceNetwork } from '../src/resonance.js';
import { WorldEventSystem, WORLD_EVENT_IDS } from '../src/events.js';
import { executeCommand, getCommandSuggestions } from '../src/commands.js';
import { ensureChestEntity, ensureKilnEntity } from '../src/stations.js';
import { serialize, deserialize } from '../src/save.js';
import { CodexSystem } from '../src/codex.js';
import { VehicleSystem } from '../src/vehicles.js';
import { createInventory } from '../src/inventory.js';

function flatWorld() {
  const w = new World(42);
  w.load(0, 0);
  w.load(1, 0);
  for (let z = -2; z <= 10; z++) {
    for (let x = -2; x <= 14; x++) {
      w.set(x, 69, z, B.Stone);
      for (let y = 70; y <= 76; y++) w.set(x, y, z, B.Air);
    }
  }
  return w;
}

test('RailSystem supports straight travel, turns, powered acceleration, and braking', () => {
  const w = flatWorld();
  // L-shaped track: (0..4, 70, 0) turning north/south at x=4 -> (4, 70, 0..3)
  w.set(0, 70, 0, B.PoweredRail);
  w.set(1, 70, 0, B.PoweredRail);
  w.set(2, 70, 0, B.Rail);
  w.set(3, 70, 0, B.Rail);
  w.set(4, 70, 0, B.Rail);
  w.set(4, 70, 1, B.Rail);
  w.set(4, 70, 2, B.Rail);
  w.set(4, 70, 3, B.Rail);
  w.set(0, 70, 1, B.PressurePlate);

  const res = new ResonanceNetwork();
  const rails = new RailSystem();
  const cart = rails.spawnCart('passenger', { x: 0.5, y: 70.08, z: 0.5 }, 'overworld', 1, 0);
  const player = { pos: { x: 0.5, y: 70.5, z: 0.5 }, vx: 0, vy: 0, vz: 0, fallStartY: 0, grounded: false };
  rails.board(cart.id);

  // Powered by pressure plate at (0,70,1)
  res.scanAndSolve(w, { x: 1, y: 70, z: 0 }, { daylight: 1, weather: 'clear', timeSec: 1, playerPos: { x: 0.5, y: 70, z: 1.5 }, carts: rails.carts });
  assert.equal(res.isPowered(0, 70, 0), true);
  assert.equal(res.isPowered(1, 70, 0), true);

  for (let i = 0; i < 40; i++) {
    rails.step(w, 0.04, 'overworld', player, new Set(), res);
  }
  assert.ok(cart.z > 0.5 || cart.x > 2.0, `cart should advance along L-track, got (${cart.x.toFixed(2)}, ${cart.z.toFixed(2)})`);
  assert.ok(Math.abs(player.pos.x - cart.x) < 0.01 && Math.abs(player.pos.z - cart.z) < 0.01);

  // Unpowered PoweredRail brakes a moving cart
  res.clear();
  cart.x = 0.5; cart.z = 0.5; cart.dirX = 1; cart.dirZ = 0; cart.speed = 6.0;
  for (let i = 0; i < 10; i++) rails.step(w, 0.04, 'overworld', null, null, res);
  assert.ok(cart.speed < 2.0, `unpowered rail should brake cart, got speed=${cart.speed}`);
});

test('RailSystem HopperChute automates CargoMinecart & Chest→Hopper→Kiln transfers', () => {
  const w = flatWorld();
  const dim = 'overworld';
  // Standalone: Chest(2,72,2) -> Hopper(2,71,2) -> Kiln(2,70,2)
  w.set(2, 72, 2, B.Chest);
  w.set(2, 71, 2, B.HopperChute);
  w.set(2, 70, 2, B.Kiln);
  const topChest = ensureChestEntity(w.blockEntities, dim, 2, 72, 2);
  topChest.slots[0] = { id: B.IronOre, count: 3 };
  w.blockEntities.set(dim, 2, 72, 2, topChest);

  // Cart loading: Chest(6,72,2) -> Hopper(6,71,2) -> CargoCart(6.5,70.08,2.5)
  w.set(6, 72, 2, B.Chest);
  w.set(6, 71, 2, B.HopperChute);
  w.set(6, 70, 2, B.Rail);
  const loadChest = ensureChestEntity(w.blockEntities, dim, 6, 72, 2);
  loadChest.slots[0] = { id: B.CoalOre, count: 2 };
  w.blockEntities.set(dim, 6, 72, 2, loadChest);

  const rails = new RailSystem();
  const cargo = rails.spawnCart('cargo', { x: 6.5, y: 70.08, z: 2.5 }, dim, 1, 0);
  const moved = rails.stepHoppers(w, dim, { x: 4, y: 70, z: 2 });
  assert.ok(moved >= 2, `expected both hopper transfers, got ${moved}`);

  const kiln = ensureKilnEntity(w.blockEntities, dim, 2, 70, 2);
  assert.equal(kiln.input?.id, B.IronOre);
  assert.equal(kiln.input?.count, 1);
  assert.equal(cargo.cargo[0]?.id, B.CoalOre);

  // Save roundtrip preserves minecarts
  const saved = serialize({
    id: 'w_rail',
    name: 'Rail Test',
    seed: 42,
    player: { x: 0, y: 72, z: 0 },
    rails,
  });
  const loaded = deserialize(saved);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.data.minecarts.length, 1);
  assert.equal(loaded.data.minecarts[0].cargo[0]?.id, B.CoalOre);
});

test('ResonanceNetwork discovers v3.2 nodes: PressurePlate, SoundSensor, TimerRelay, PistonDoor', () => {
  const w = flatWorld();
  w.set(2, 70, 2, B.SoundSensor);
  w.set(5, 70, 2, B.TimerRelay);
  w.setMeta(5, 70, 2, 1); // 2s delay
  w.set(8, 70, 2, B.PistonDoor);
  w.setMeta(8, 70, 2, 1); // direction bits preserved

  const res = new ResonanceNetwork();
  res.emitSound(2.5, 70.5, 2.5, 10.0, 4.0);
  res.scanAndSolve(w, { x: 5, y: 70, z: 2 }, { daylight: 1, weather: 'clear', timeSec: 10.0 });
  assert.equal(res.isPowered(2, 70, 2), true, 'SoundSensor should trigger on nearby sound');
  assert.equal(res.isPowered(5, 70, 2), false, 'TimerRelay should delay output by 2s');

  res.scanAndSolve(w, { x: 5, y: 70, z: 2 }, { daylight: 1, weather: 'clear', timeSec: 12.1 });
  assert.equal(res.isPowered(5, 70, 2), true, 'TimerRelay should fire after 2s');
  assert.equal(res.isPowered(8, 70, 2), true, 'PistonDoor should receive delayed pulse');

  res.applyActuators(w, { pos: { x: 0, y: 70, z: 0 } }, 0.05);
  assert.equal(w.getMeta(8, 70, 2), 5, 'PistonDoor should open (bit 4) while preserving facing (bit 0)');
});

test('WorldEventSystem triggers, modifies stats, spawns drops, and builds geometry', () => {
  const ev = new WorldEventSystem();
  assert.deepEqual(WORLD_EVENT_IDS, [
    'meteor_shower',
    'aurora_surge',
    'mirage_caravan',
    'aether_gale',
    'pyro_eruption',
    'astral_convergence',
  ]);
  const drops = [];
  const pPos = { x: 10, y: 70, z: 10 };

  ev.trigger('aurora_surge', pPos, 'overworld');
  const mods = ev.getModifiers();
  assert.equal(mods.xpMult, 1.5);
  assert.equal(mods.enchantDiscount, 0.25);
  assert.ok(ev.buildGeometry(pPos, 'overworld', 1.0).positions.length > 0);

  ev.trigger('meteor_shower', pPos, 'overworld');
  for (let i = 0; i < 160; i++) {
    ev.step(0.05, { dim: 'overworld', playerPos: pPos, onSpawnDrop: (id, qty) => drops.push([id, qty]) });
  }
  assert.ok(drops.length >= 1, 'meteor_shower should drop gems');

  ev.trigger('mirage_caravan', pPos, 'overworld');
  const cDrops = [];
  ev.step(0.05, { dim: 'overworld', playerPos: pPos, onSpawnDrop: (id, qty) => cDrops.push([id, qty]) });
  assert.equal(cDrops.length, 4, 'mirage_caravan should spawn 4 supply drops');
  ev.stop();
  assert.equal(ev.getActive(), null);
});

test('Expanded v3.2 slash commands and autocomplete suggestions work cleanly', () => {
  const w = flatWorld();
  const inv = createInventory();
  inv[0] = { id: 1026, count: 1, dur: 250, maxDur: 250 }; // Iron Pickaxe
  const codex = new CodexSystem();
  const vehicles = new VehicleSystem();
  const rails = new RailSystem();
  const worldEvents = new WorldEventSystem();
  const state = {
    world: w,
    player: { pos: { x: 2, y: 70, z: 2 }, vy: 0, yaw: 0, flying: false, fallStartY: null },
    spawn: { x: 0.5, y: 71, z: 0.5, dim: 'overworld' },
    selected: 1,
    inventory: inv,
    xp: 0,
    xpLevel: 0,
    buffs: { hasteUntil: 0, swiftUntil: 0, strengthUntil: 0, regenUntil: 0, lotusUntil: 0 },
    codex,
  };
  const ctx = { state, world: w, settings: { language: 'en' }, vehicles, rails, worldEvents };

  assert.ok(getCommandSuggestions('/enc').includes('/enchant'));
  assert.ok(getCommandSuggestions('/event ')[0]);
  assert.equal(executeCommand('/enchant efficiency 3', ctx).ok, true);
  assert.equal(inv[0].enchants.efficiency, 3);
  assert.equal(executeCommand('/xp add 10 levels', ctx).ok, true);
  assert.equal(state.xpLevel, 10);
  assert.equal(executeCommand('/effect haste 60', ctx).ok, true);
  assert.ok(state.buffs.hasteUntil > 0);
  assert.equal(executeCommand('/effect clear', ctx).ok, true);
  assert.equal(state.buffs.hasteUntil, 0);

  // Bounded /fill
  assert.equal(executeCommand('/fill ~0 ~0 ~0 ~1 ~1 ~1 Stone', ctx).ok, true);
  assert.equal(w.get(2, 70, 2), B.Stone);
  assert.equal(executeCommand('/fill 0 1 0 30 30 30 Stone', ctx).ok, false);

  assert.equal(executeCommand('/event meteor_shower', ctx).ok, true);
  assert.equal(worldEvents.getActive()?.id, 'meteor_shower');
  assert.equal(executeCommand('/event stop', ctx).ok, true);

  assert.equal(executeCommand('/spawnvehicle skyship', ctx).ok, true);
  assert.equal(vehicles.vehicles.length, 1);
  assert.equal(executeCommand('/spawnvehicle cargocart', ctx).ok, true);
  assert.equal(rails.carts.length, 1);

  assert.equal(executeCommand('/fly', ctx).ok, true);
  assert.equal(state.player.flying, true);
  assert.equal(executeCommand('/home', ctx).ok, true);
  assert.equal(state.player.pos.x, 0.5);

  assert.equal(executeCommand('/codex unlock_all', ctx).ok, true);
  assert.equal(codex.unlocked.size, 64);
  assert.equal(executeCommand('/clear', ctx).ok, true);
  assert.equal(inv[0], null);
});
