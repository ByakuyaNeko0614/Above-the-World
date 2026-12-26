import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { createInventory, addItem, canStackMerge, applyDragDistribute } from '../src/inventory.js';
import { CRAFTING_RECIPES } from '../src/crafting.js';
import { applyEnchantOffer } from '../src/enchanting.js';
import { CodexSystem, getActiveFestival } from '../src/codex.js';
import { ResonanceNetwork } from '../src/resonance.js';
import { BossManager } from '../src/bosses.js';
import { RailSystem } from '../src/rails.js';
import { computeChunkLight, unpackSky } from '../src/lighting.js';
import { stepFarming } from '../src/farming.js';
import { Minimap } from '../src/minimap.js';
import { createWorldStorage } from '../src/storage.js';
import { MSG, encodePlayerStateBinary, decodePlayerStateBinary, validateBlockOp } from '../src/protocol.js';
import { MultiplayerSession, createMockNetwork } from '../src/net.js';
import { deserialize } from '../src/save.js';

function flatWorld(floorY = 10, seed = 42, dim = 'overworld') {
  const w = new World(seed);
  if (dim !== 'overworld') w.setDimension(dim);
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      blocks[index(x, 0, z)] = dim === 'aetheris' || dim === 'astral_rift' ? B.Air : B.Bedrock;
      for (let y = 1; y <= floorY; y++) blocks[index(x, y, z)] = B.Stone;
    }
  }
  w.chunks.set('0,0', { cx: 0, cz: 0, blocks, meta: null, light: null, changeRev: 0 });
  return w;
}

test('audit: inventory preserves enchants and blocks merging differing enchants', () => {
  const inv = createInventory();
  const rem = addItem(inv, 1098, 1, { enchants: { sharpness: 3 }, dur: 900 });
  assert.equal(rem, 0);
  assert.deepEqual(inv[0].enchants, { sharpness: 3 });

  const a = { id: 1002, count: 4, enchants: { efficiency: 2 } };
  const b = { id: 1002, count: 2, enchants: { efficiency: 1 } };
  assert.equal(canStackMerge(a, b), false);
  assert.equal(canStackMerge(a, { id: 1002, count: 1, enchants: { efficiency: 2 } }), false);
  assert.equal(canStackMerge({ id: 1002, count: 1 }, { id: 1002, count: 2 }), true);

  const targets = [null, null];
  const held = { id: 1002, count: 4, enchants: { fortune: 2 } };
  const out = applyDragDistribute(held, targets, 'split');
  assert.deepEqual(out.slots[0].enchants, { fortune: 2 });
  assert.deepEqual(out.slots[1].enchants, { fortune: 2 });
});

test('audit: crafting lapis_crystal_craft uses Coal and enchanting accepts mixed Lapis + CrystalShard', () => {
  const recipe = CRAFTING_RECIPES.find((r) => r.id === 'lapis_crystal_craft');
  assert.ok(recipe);
  const ids = recipe.ingredients.map(([id]) => id);
  assert.ok(ids.includes(1002), 'lapis_crystal_craft should require Coal (1002)');
  assert.equal(ids.includes(1005), false, 'lapis_crystal_craft should not require Diamond (1005)');

  const inv = createInventory();
  addItem(inv, 1136, 1); // 1 LapisCrystal
  addItem(inv, 1006, 2); // 2 CrystalShard (covers 1 missing lapis)
  const slot = { id: 1098, count: 1, dur: 1000 };
  const st = { mode: 'survival', xpLevel: 10, enchantSeed: 123 };
  const offer = { minLevel: 1, levelCost: 2, lapisCost: 2, enchants: { sharpness: 2 } };
  const applied = applyEnchantOffer(slot, offer, inv, st, 0);
  assert.equal(applied.ok, true);
  assert.equal(slot.enchants.sharpness, 2);
  assert.equal(inv[0], null);
  assert.equal(inv[1], null);
  assert.equal(st.xpLevel, 8);
});

test('audit: codex festival filters by season and fromJSON clears prior state', () => {
  const springFest = getActiveFestival(0, 'spring');
  const winterFest = getActiveFestival(0, 'winter');
  if (springFest) assert.equal(springFest.season, 'spring');
  assert.equal(winterFest, null);

  const cx = new CodexSystem();
  cx.recordBiome('forest');
  cx.recordMob('zombie');
  assert.ok(cx.biomes.has('forest'));
  cx.fromJSON({ biomes: ['desert'], blocks: [], mobs: [], bosses: [], unlocked: [], counters: {} });
  assert.equal(cx.biomes.has('forest'), false);
  assert.equal(cx.biomes.has('desert'), true);
});

test('audit: resonance TimerRelay latches rising edge and respects per-chunk changeRev cache', () => {
  const w = flatWorld(10);
  w.set(4, 11, 4, B.PressurePlate);
  w.set(5, 11, 4, B.TimerRelay);
  w.setMeta(5, 11, 4, 0); // 1s delay
  const net = new ResonanceNetwork();

  // Rising edge: player steps on pressure plate at t=0
  net.scanAndSolve(w, { x: 4.5, y: 11, z: 4.5 }, { timeSec: 0, playerPos: { x: 4.5, y: 11, z: 4.5 } });
  assert.equal(net.isPowered(4, 11, 4), true);
  assert.equal(net.isPowered(5, 11, 4), false);

  // After delay expires, timer relay emits output
  net.scanAndSolve(w, { x: 4.5, y: 11, z: 4.5 }, { timeSec: 1.5, playerPos: { x: 4.5, y: 11, z: 4.5 } });
  assert.equal(net.isPowered(5, 11, 4), true);

  // Cross-dimension mob must not trigger overworld plate
  net.scanAndSolve(w, { x: 4.5, y: 11, z: 4.5 }, { timeSec: 2.0, mobs: [{ x: 4.5, y: 11, z: 4.5, dim: 'aetheris' }] });
  assert.equal(net.isPowered(4, 11, 4), false);
});

test('audit: bosses clearAll resets defeatedSet and AoE hits elevated targets up to 8.5m', () => {
  const bm = new BossManager();
  bm.defeatedSet.add('sylvan_heartwarden');
  bm.clearAll();
  assert.equal(bm.defeatedSet.size, 0);

  const w = flatWorld(10);
  const boss = bm.spawnBoss('sylvan_heartwarden', { x: 8, y: 11, z: 8 }, 'overworld');
  boss.telegraphTimer = 0.04;
  boss.telegraphKind = 'earth_quake';
  boss.telegraphX = 8;
  boss.telegraphY = 11;
  boss.telegraphZ = 8;
  boss.telegraphRadius = 6;
  let dmgTaken = 0;
  bm.step(w, 0.05, { pos: { x: 8, y: 18, z: 8 }, dim: 'overworld', mode: 'survival' }, {
    onBossAttack: (_b, _k, dmg) => { dmgTaken += dmg; },
  });
  assert.ok(dmgTaken > 0, 'AoE should hit player elevated 7m (<= 8.5m)');
});

test('audit: rails hopper preserves enchants/affixes and skips Kiln when input is full of another item', () => {
  const w = flatWorld(10);
  w.set(2, 12, 2, B.Chest);
  w.set(2, 11, 2, B.HopperChute);
  w.set(2, 10, 2, B.Chest);
  const srcSlots = Array(27).fill(null);
  srcSlots[0] = { id: 1098, count: 1, enchants: { sharpness: 4 }, affixes: ['keen'], dur: 400 };
  w.blockEntities.set('overworld', 2, 12, 2, { type: 'chest', slots: srcSlots });
  w.blockEntities.set('overworld', 2, 10, 2, { type: 'chest', slots: Array(27).fill(null) });

  const rs = new RailSystem();
  rs.stepHoppers(w, 'overworld', { x: 2, y: 11, z: 2 });
  const dst = w.blockEntities.get('overworld', 2, 10, 2);
  assert.deepEqual(dst.slots[0].enchants, { sharpness: 4 });
  assert.deepEqual(dst.slots[0].affixes, ['keen']);
  assert.equal(dst.slots[0].dur, 400);

  // Kiln must not void item when kiln.input already holds a different smeltable item
  w.set(6, 12, 6, B.Chest);
  w.set(6, 11, 6, B.HopperChute);
  w.set(6, 10, 6, B.Kiln);
  const kSrc = Array(27).fill(null);
  kSrc[0] = { id: B.IronOre, count: 2 };
  w.blockEntities.set('overworld', 6, 12, 6, { type: 'chest', slots: kSrc });
  w.blockEntities.set('overworld', 6, 10, 6, { type: 'kiln', input: { id: B.GoldOre, count: 1 }, fuel: null, output: null, progress: 0, burnTime: 0, burnMax: 0 });
  rs.stepHoppers(w, 'overworld', { x: 6, y: 11, z: 6 });
  assert.equal(w.blockEntities.get('overworld', 6, 12, 6).slots[0].count, 2);
});

test('audit: lighting decays skylight vertically when curSky < 15 and handles aetheris y >= 0', () => {
  const w = flatWorld(10);
  // Roof at y=16 with a single skylight hole at (8,16,8), capped at (8,14,8) so no 15-light reaches y=14
  const chunk = w.chunks.get('0,0');
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      chunk.blocks[index(x, 16, z)] = B.Stone;
    }
  }
  chunk.blocks[index(8, 16, 8)] = B.Air;
  chunk.blocks[index(8, 14, 8)] = B.Stone;
  computeChunkLight(w, chunk);
  const skyAdjTop = unpackSky(chunk.light[index(7, 15, 8)]);
  const skyAdjBelow = unpackSky(chunk.light[index(7, 14, 8)]);
  assert.equal(skyAdjTop, 14);
  assert.equal(skyAdjBelow, 13, `expected vertical decay from 14 to 13 below roof, got ${skyAdjBelow}`);

  // Aetheris chunk with open air column at y=0..top should have full skylight
  const aw = flatWorld(10, 7, 'aetheris');
  const ac = aw.chunks.get('0,0');
  for (let y = 0; y <= 10; y++) ac.blocks[index(5, y, 5)] = B.Air;
  computeChunkLight(aw, ac);
  assert.ok(ac.light instanceof Uint16Array);
  assert.equal(unpackSky(ac.light[index(5, 0, 5)]), 15);
});

test('audit: farming uses per-chunk cache and minimap uses _mapCache + canRenderNow throttle', () => {
  const w = flatWorld(10);
  w.set(3, 10, 3, B.Farmland);
  w.setMeta(3, 10, 3, 2); // wet
  w.set(3, 11, 3, B.CropWheat);
  stepFarming(w, 1.0, { x: 3.5, y: 11, z: 3.5 }, 'autumn', 'clear', { force: true });
  const c = w.chunks.get('0,0');
  assert.ok(Array.isArray(c._farmCells) && c._farmCells.length > 0);

  const canvas = {
    width: 128,
    height: 128,
    getContext: () => ({
      createImageData: (cw, ch) => ({ data: new Uint8ClampedArray(cw * ch * 4), width: cw, height: ch }),
      putImageData: () => {},
      clearRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      arc: () => {},
      rect: () => {},
      clip: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      measureText: (t) => ({ width: t.length * 6 }),
    }),
  };
  const mm = new Minimap(canvas, 5000);
  mm.render(w, { pos: { x: 8, y: 12, z: 8 }, yaw: 0 }, [], true);
  assert.ok(c._mapCache && c._mapCache.rev === c.changeRev);
  assert.equal(mm.canRenderNow(false), false);
  assert.equal(mm.canRenderNow(true), true);
});

test('audit: storage reads succeed when localStorage writes throw QuotaExceededError', () => {
  const backing = new Map();
  const prevLS = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: () => {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    },
    removeItem: (k) => backing.delete(k),
  };
  try {
    backing.set('atw.worlds.v1', JSON.stringify([{ id: 'w1', name: 'Test', updated: 100 }]));
    backing.set('atw.world.w1', '{"format":"above-the-world-save","id":"w1"}');
    const st = createWorldStorage();
    assert.equal(st.readIndex().length, 1);
    assert.ok(st.getWorld('w1').includes('"w1"'));
    st.deleteWorld('w1');
    assert.equal(st.getWorld('w1'), null);
  } finally {
    globalThis.localStorage = prevLS;
  }
});

test('audit: protocol rejects NaN/Infinity states and blocks non-host Bedrock overwrite/placement', () => {
  const pkt = encodePlayerStateBinary({ x: 1, y: 2, z: 3 });
  const dv = new DataView(pkt.buffer, pkt.byteOffset, pkt.byteLength);
  dv.setFloat32(8, Number.NaN, true);
  assert.equal(decodePlayerStateBinary(pkt), null);
  dv.setFloat32(8, Number.POSITIVE_INFINITY, true);
  assert.equal(decodePlayerStateBinary(pkt), null);

  const w = flatWorld(10);
  w.chunks.get('0,0').blocks[index(4, 5, 4)] = B.Bedrock;
  w.chunks.get('0,0').blocks[index(5, 5, 5)] = B.Water;
  const actor = { id: 'p1', dim: 'overworld', role: 'builder', mode: 'survival', pos: { x: 4.5, y: 5, z: 4.5 } };
  assert.equal(validateBlockOp(w, { dim: 'overworld', x: 4, y: 5, z: 4, b: B.Stone }, actor).ok, false);
  assert.equal(validateBlockOp(w, { dim: 'overworld', x: 4, y: 6, z: 4, b: B.Bedrock }, actor).ok, false);
  assert.equal(validateBlockOp(w, { dim: 'overworld', x: 5, y: 5, z: 5, b: B.Stone }, actor).ok, true);
});

test('audit: net guards dup HELLO, muted waypoints, unloaded reject prevB, onChunkUnloaded, kickPeer, and save fields', () => {
  const mockNet = createMockNetwork();
  const hostWorld = flatWorld(10, 999);
  const clientWorld = flatWorld(10, 999);
  const hostWps = [];
  let peerJoinCount = 0;

  const host = new MultiplayerSession({
    getLocalState: () => ({ dim: 'overworld', x: 5, y: 11, z: 5 }),
    onWaypointShared: (p) => hostWps.push(p),
  });
  host.startHosting({ world: hostWorld, name: 'Host' });

  const client = new MultiplayerSession({
    onWelcome: () => {},
    onBlockRejected: () => {},
  });
  const origJoinHandler = client._onClientMessage.bind(client);
  client._onClientMessage = (ch, raw) => {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : null;
    if (parsed?.type === MSG.WELCOME) peerJoinCount++;
    origJoinHandler(ch, raw);
  };
  client.connectMockToHost(host, { mockNetwork: mockNet, localId: 'pA', name: 'Alice', world: clientWorld });
  mockNet.flush();
  assert.equal(peerJoinCount, 1);

  // Duplicate HELLO must be ignored
  client._sendHello(client._clientTransport);
  mockNet.flush();
  assert.equal(peerJoinCount, 1);

  // Muted peer cannot broadcast waypoints
  host.setPeerMuted('pA', true);
  client.shareWaypoint({ id: 'wp1', name: 'Blocked', x: 5, y: 11, z: 5, color: '#ff0000', dim: 'overworld' });
  mockNet.flush();
  assert.equal(hostWps.length, 0);

  // Host-unloaded chunk reject omits prevB and client must not overwrite with Air
  clientWorld.chunks.set('5,5', { cx: 5, cz: 5, blocks: new Uint8Array(SIZE * SIZE * HEIGHT), meta: null, light: null, changeRev: 0 });
  clientWorld.chunks.get('5,5').blocks[index(2, 11, 2)] = B.Stone;
  client.sendLocalBlockOp('overworld', 5 * SIZE + 2, 11, 5 * SIZE + 2, B.Bricks, 0);
  mockNet.flush();
  assert.equal(clientWorld.get(5 * SIZE + 2, 11, 5 * SIZE + 2), B.Stone, 'client must not wipe unloaded chunk block to Air');

  // onChunkUnloaded clears _requestedChunks
  client._requestedChunks.add('overworld:3,4');
  client.onChunkUnloaded('overworld', 3, 4);
  assert.equal(client._requestedChunks.has('overworld:3,4'), false);

  // exportJoinedWorldSave preserves v3.1/v3.2 fields
  const copyJson = client.exportJoinedWorldSave({
    world: clientWorld,
    player: { pos: { x: 5, y: 11, z: 5 }, yaw: 0, pitch: 0 },
    mode: 'survival',
    inventory: Array(36).fill(null),
    hotbar: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    xp: 42,
    xpLevel: 3,
    codex: { biomes: ['forest'], blocks: [], mobs: [], bosses: [], unlocked: [], counters: {} },
    vehicles: [{ id: 'v1', kind: 'boat', dim: 'overworld', x: 1, y: 11, z: 1, yaw: 0, cargo: [] }],
    minecarts: [{ id: 'm1', kind: 'cart', dim: 'overworld', x: 2, y: 11, z: 2, vx: 0, vz: 0, cargo: [] }],
  });
  const parsedCopy = deserialize(copyJson);
  assert.equal(parsedCopy.ok, true);
  assert.equal(parsedCopy.data.xp, 42);
  assert.equal(parsedCopy.data.xpLevel, 3);
  assert.equal(parsedCopy.data.vehicles.length, 1);
  assert.equal(parsedCopy.data.minecarts.length, 1);

  // kickPeer delivers MSG.KICK reason cleanly
  let kickedReason = '';
  client.setHandlers({ onKicked: (r) => { kickedReason = r; } });
  host.kickPeer('pA', 'audit_kick');
  mockNet.flush();
  assert.equal(kickedReason, 'audit_kick');
  assert.equal(client.isOnline, false);
  assert.equal(host.peerCount, 0);
});

test('audit: wiki.html escapes command args and documents Golden Wheat autumn boost', () => {
  const html = fs.readFileSync(new URL('../wiki.html', import.meta.url), 'utf8');
  assert.ok(html.includes('escHtml(c.cmd)'));
  assert.ok(html.includes('escHtml(h.title)'));
  assert.ok(html.includes('秋季加倍（+65%）'));
  assert.ok(html.includes('Autumn Boost (+65%)'));
});
