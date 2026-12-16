import test from 'node:test';
import assert from 'node:assert/strict';
import { B, chunkCoord } from '../src/constants.js';
import { createInventory } from '../src/inventory.js';
import {
  COMMAND_DEFS,
  parseCommand,
  getCommandSuggestions,
  executeCommand,
} from '../src/commands.js';

function createMockCtx(overrides = {}) {
  const loadedChunks = [];
  let targetUpdates = 0;
  let traveledDim = null;
  let switchedMode = null;
  let died = false;

  const state = {
    mode: 'survival',
    dead: false,
    health: 12,
    hunger: 8,
    oxygen: 4,
    temperature: 80,
    worldTime: 0.25,
    dayCount: 2,
    seedText: 'atw-test99',
    seed: 123456789,
    worldDifficulty: 'normal',
    survivalDifficulty: 'classic',
    spawn: { x: 0.5, y: 70, z: 0.5, dim: 'overworld' },
    hotbar: [B.Grass, B.Dirt, B.Stone, B.Cobblestone, B.Planks, B.Log, B.Glass, B.Sand, B.Bricks],
    slot: 0,
    inventory: createInventory(),
    waypoints: [],
    player: {
      pos: { x: 10.5, y: 70, z: -4.5 },
      vx: 0,
      vy: 0,
      vz: 0,
      flying: false,
      gliding: false,
      grounded: true,
    },
    ...(overrides.state || {}),
  };

  const weather = {
    dayCount: state.dayCount,
    lastWorldTime: state.worldTime,
    intensity: 0.5,
    lightningFlash: 0.4,
    thunderPending: true,
    stepCalls: 0,
    step(dt, t) {
      this.stepCalls++;
      this.lastWorldTime = t;
    },
    forceClearMorning(d, t = 0.06) {
      this.dayCount = d;
      this.lastWorldTime = t;
      this.intensity = 0;
      this.lightningFlash = 0;
      this.thunderPending = false;
    },
  };

  const world = {
    activeDim: 'overworld',
    load(cx, cz) {
      loadedChunks.push([cx, cz]);
    },
    get() {
      return B.Air;
    },
  };

  const settings = {
    weatherMode: 'auto',
    language: 'en',
  };

  const ctx = {
    state,
    settings,
    weather,
    world,
    setGameMode(mode) {
      switchedMode = mode;
      state.mode = mode;
      if (mode === 'spectator') state.player.flying = true;
      if (mode === 'survival') state.player.flying = false;
    },
    updateTargets() {
      targetUpdates++;
    },
    travelToDimension(dim) {
      traveledDim = dim;
      world.activeDim = dim;
    },
    triggerDeath() {
      died = true;
      state.dead = true;
      state.health = 0;
    },
    applyDamage(amt) {
      state.health = Math.max(0, state.health - amt);
      if (state.health <= 0) {
        died = true;
        state.dead = true;
      }
    },
    hud: {
      show() {},
      renderHotbar() {},
      renderVitals() {},
      syncModeUI() {},
    },
    ...overrides,
  };

  return {
    ctx,
    spies: {
      loadedChunks,
      getTargetUpdates: () => targetUpdates,
      getTraveledDim: () => traveledDim,
      getSwitchedMode: () => switchedMode,
      getDied: () => died,
    },
  };
}

test('R1.7 COMMAND_DEFS, parseCommand 與 getCommandSuggestions 自動補全', () => {
  assert.ok(COMMAND_DEFS && (Array.isArray(COMMAND_DEFS) ? COMMAND_DEFS.length >= 10 : Object.keys(COMMAND_DEFS).length >= 10));

  const parsed = parseCommand('/tp aetheris ~10 110 ~-5');
  assert.ok(parsed);
  assert.equal(parsed.cmd || parsed.name, 'tp');
  assert.deepEqual(parsed.args, ['aetheris', '~10', '110', '~-5']);

  assert.equal(parseCommand('   '), null);

  const suggText = (list) => list.map(s => (typeof s === 'string' ? s : (s.cmd || s.value || s.text || s.name || '')));
  const cmdSugg = suggText(getCommandSuggestions('/g'));
  assert.ok(cmdSugg.some(s => s.includes('gamemode')), '應補全 /gamemode');
  assert.ok(cmdSugg.some(s => s.includes('give')), '應補全 /give');

  const gmSugg = suggText(getCommandSuggestions('/gamemode '));
  assert.ok(gmSugg.some(s => s.includes('survival')));
  assert.ok(gmSugg.some(s => s.includes('creative')));
  assert.ok(gmSugg.some(s => s.includes('spectator')));

  const weatherSugg = suggText(getCommandSuggestions('/weather '));
  assert.ok(weatherSugg.some(s => s.includes('clear')));
  assert.ok(weatherSugg.some(s => s.includes('storm')));
});

test('R1.7 /help, /gamemode (/gm), /difficulty 與無效指令錯誤處理', () => {
  const { ctx, spies } = createMockCtx();

  const helpAll = executeCommand('/help', ctx);
  assert.equal(helpAll.ok, true);
  assert.ok(typeof helpAll.message === 'string' && helpAll.message.length > 10);

  const helpTp = executeCommand('/help tp', ctx);
  assert.equal(helpTp.ok, true);

  // /gamemode & /gm aliases
  for (const [input, expected] of [
    ['/gamemode creative', 'creative'],
    ['/gm sp', 'spectator'],
    ['/gm 0', 'survival'],
    ['/gm 1', 'creative'],
    ['/gm 3', 'spectator'],
    ['/gm s', 'survival'],
    ['/gamemode c', 'creative'],
  ]) {
    const r = executeCommand(input, ctx);
    assert.equal(r.ok, true, `${input} 應成功`);
    assert.equal(spies.getSwitchedMode(), expected);
    assert.equal(ctx.state.mode, expected);
  }

  const badGm = executeCommand('/gamemode invalid_mode', ctx);
  assert.equal(badGm.ok, false);

  // /difficulty
  assert.equal(executeCommand('/difficulty peaceful', ctx).ok, true);
  assert.equal(ctx.state.worldDifficulty, 'peaceful');
  assert.equal(executeCommand('/difficulty hardcore', ctx).ok, true);
  assert.equal(ctx.state.worldDifficulty, 'hardcore');
  assert.equal(executeCommand('/difficulty full', ctx).ok, true);
  assert.equal(ctx.state.survivalDifficulty, 'full');

  // Unknown command
  const unknown = executeCommand('/notarealcommand 123', ctx);
  assert.equal(unknown.ok, false);
  assert.ok(typeof unknown.message === 'string' && unknown.message.length > 0);
});

test('R1.7 /tp 支援絕對座標、相對 ~ 座標、先 load 區塊與跨維度傳送', () => {
  const { ctx, spies } = createMockCtx();
  ctx.state.player.pos = { x: 10.5, y: 70, z: -4.5 };

  // Relative coordinates in same dimension -> must load chunk & updateTargets
  const rRel = executeCommand('/tp ~5 ~10 ~-2', ctx);
  assert.equal(rRel.ok, true);
  assert.ok(Math.abs(ctx.state.player.pos.x - 15.5) < 1e-6);
  assert.ok(Math.abs(ctx.state.player.pos.y - 80) < 1e-6);
  assert.ok(Math.abs(ctx.state.player.pos.z - (-6.5)) < 1e-6);
  assert.ok(
    spies.loadedChunks.some(([cx, cz]) => cx === chunkCoord(15.5) && cz === chunkCoord(-6.5)),
    '/tp 同維度傳送應先呼叫 world.load(chunkCoord(x), chunkCoord(z))',
  );
  assert.ok(spies.getTargetUpdates() >= 1, '/tp 應呼叫 updateTargets()');

  // Absolute coordinates with y clamped to [-32, 256]
  const rClamp = executeCommand('/tp 32 999 -16', ctx);
  assert.equal(rClamp.ok, true);
  assert.equal(ctx.state.player.pos.y, 256);

  const rClampLow = executeCommand('/tp 32 -120 -16', ctx);
  assert.equal(rClampLow.ok, true);
  assert.equal(ctx.state.player.pos.y, -32);

  // Dimension prefix
  const rDim = executeCommand('/tp aetheris 0 110 0', ctx);
  assert.equal(rDim.ok, true);
  assert.equal(spies.getTraveledDim(), 'aetheris');
  assert.equal(ctx.state.player.pos.x, 0);
  assert.equal(ctx.state.player.pos.y, 110);
  assert.equal(ctx.state.player.pos.z, 0);
});

test('R1.7 /time 預設名稱、ticks、add 跨日累進與 weather.lastWorldTime 同步', () => {
  const { ctx } = createMockCtx();

  assert.equal(executeCommand('/time set noon', ctx).ok, true);
  assert.ok(Math.abs(ctx.state.worldTime - 0.25) < 1e-6);
  assert.ok(Math.abs(ctx.weather.lastWorldTime - 0.25) < 1e-6);

  assert.equal(executeCommand('/time night', ctx).ok, true);
  assert.ok(Math.abs(ctx.state.worldTime - 0.60) < 1e-6);
  assert.ok(Math.abs(ctx.weather.lastWorldTime - 0.60) < 1e-6);

  // Ticks (>1): 6000 / 24000 = 0.25
  assert.equal(executeCommand('/time set 6000', ctx).ok, true);
  assert.ok(Math.abs(ctx.state.worldTime - 0.25) < 1e-6);

  // /time add wrapping past 1.0 increments dayCount & syncs weather
  ctx.state.dayCount = 3;
  ctx.state.worldTime = 0.85;
  ctx.weather.dayCount = 3;
  ctx.weather.lastWorldTime = 0.85;
  assert.equal(executeCommand('/time add 0.30', ctx).ok, true);
  assert.equal(ctx.state.dayCount, 4);
  assert.ok(Math.abs(ctx.state.worldTime - 0.15) < 1e-6);
  assert.equal(ctx.weather.dayCount, 4);
  assert.ok(Math.abs(ctx.weather.lastWorldTime - 0.15) < 1e-6);

  // /time query
  const q = executeCommand('/time query', ctx);
  assert.equal(q.ok, true);
});

test('R1.7 /weather, /give, /spawnpoint, /dim, /heal, /seed 指令契約', () => {
  const { ctx, spies } = createMockCtx();

  // /weather
  assert.equal(executeCommand('/weather storm', ctx).ok, true);
  assert.equal(ctx.settings.weatherMode, 'storm');
  assert.equal(executeCommand('/weather clear', ctx).ok, true);
  assert.equal(ctx.settings.weatherMode, 'clear');
  assert.equal(executeCommand('/weather nope', ctx).ok, false);

  // /give by numeric ID and by case-insensitive key
  assert.equal(executeCommand(`/give ${B.Stone} 12`, ctx).ok, true);
  assert.equal(ctx.state.inventory[0]?.id, B.Stone);
  assert.equal(ctx.state.inventory[0]?.count, 12);

  assert.equal(executeCommand('/give glowcrystal 4', ctx).ok, true);
  assert.equal(ctx.state.inventory[1]?.id, B.GlowCrystal);
  assert.equal(ctx.state.inventory[1]?.count, 4);

  assert.equal(executeCommand('/give invalid_item_xyz 1', ctx).ok, false);

  // /spawnpoint
  assert.equal(executeCommand('/spawnpoint 24 88 -12', ctx).ok, true);
  assert.equal(ctx.state.spawn.x, 24);
  assert.equal(ctx.state.spawn.y, 88);
  assert.equal(ctx.state.spawn.z, -12);

  // /dim
  assert.equal(executeCommand('/dim pyroclasm', ctx).ok, true);
  assert.equal(spies.getTraveledDim(), 'pyroclasm');
  assert.equal(executeCommand('/dim invalid_dim', ctx).ok, false);

  // /heal
  ctx.state.health = 3;
  ctx.state.hunger = 2;
  ctx.state.oxygen = 1;
  ctx.state.temperature = 90;
  assert.equal(executeCommand('/heal', ctx).ok, true);
  assert.equal(ctx.state.health, 20);
  assert.equal(ctx.state.hunger, 20);
  assert.equal(ctx.state.oxygen, 10);
  assert.equal(ctx.state.temperature, 50);

  // /seed
  const sRes = executeCommand('/seed', ctx);
  assert.equal(sRes.ok, true);
  assert.ok(sRes.message.includes('atw-test99') || sRes.message.includes('123456789'));
});

test('Regression (Gate 2): /locate 指定特定結構類型應正確篩選或傳遞 kind', () => {
  const { ctx } = createMockCtx();
  ctx.world.seed = 2660099567; // horizon-08
  ctx.state.player.pos = { x: 8, y: 70, z: 8 };

  const dungRes = executeCommand('/locate underground_dungeon', ctx);
  assert.equal(dungRes.ok, true, '/locate underground_dungeon 應成功定位地下迷宮');
  assert.ok(
    dungRes.message.includes('underground_dungeon') || dungRes.type === 'underground_dungeon',
    `指定 underground_dungeon 時不應回傳其他結構類型：${dungRes.message}`,
  );
});
