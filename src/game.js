// 遊戲主迴圈與各模組協調器（串接 state / hud / menu / input / worker pool / renderer）。
import { SIZE, HEIGHT, SEA, B, key, chunkCoord } from './constants.js';
import { blockOf, blockShape } from './blocks.js';
import { elevation, findSpawn, biomeAt } from './worldgen.js';
import { DIMENSION_IDS, getDimension, findSafeDimLanding } from './dimensions.js';
import { seedOf } from './noise.js';
import { World } from './world.js';
import { computeChunkLight, updateLightAround, unpackSky } from './lighting.js';
import { WeatherSystem } from './weather.js';
import { meshChunk } from './mesh.js';
import { buildAtlases } from './textures.js';
import { CUSTOM_PACK_KEY, resolvePack, validateCustomPack, exportPackTemplate } from './pack.js';
import { Player, collides, overlaps, ray, fallDamage, stepPhysiology, blockCollisionBox } from './physics.js';
import { loadSettings } from './settings.js';
import { createWorldStorage } from './storage.js';
import { itemOf, isBlockId, canHarvest, miningSpeed, damageTool, computeArmorStats } from './items.js';
import { addItem, removeItem, consumeItems } from './inventory.js';
import { CRAFTING_RECIPES, unlockRecipesForItem } from './crafting.js';
import { stepKilns, computeAstrolabeClue } from './stations.js';
import { FallingBlockSystem } from './falling.js';
import { FluidSystem } from './fluid.js';
import { EntitySystem } from './entities.js';
import { GliderGrappleController } from './glider.js';
import { ResonanceNetwork } from './resonance.js';
import { AudioEngine } from './audio.js';
import { MusicEngine } from './music.js';
import { skyState } from './renderer.js';
import { t, localizedBlockName } from './i18n.js';
import { Minimap } from './minimap.js';
import { WAYPOINT_COLORS, addWaypoint, normalizeWaypoints } from './waypoints.js';
import { ParticleSystem, WildlifeManager } from './wildlife.js';
import { createGameState } from './state.js';
import { createHud } from './hud.js';
import { createMenu } from './menu.js';
import { createInput } from './input.js';

const $ = (id) => document.getElementById(id);

function spawnWorkers(count) {
  const pool = [];
  let blobUrl = null;
  if (typeof window.__BTH_WORKER_SRC__ === 'string') {
    blobUrl = URL.createObjectURL(new Blob([window.__BTH_WORKER_SRC__], { type: 'text/javascript' }));
  }
  for (let i = 0; i < count; i++) {
    try {
      const w = blobUrl
        ? new Worker(blobUrl)
        : new Worker('worker.js', { type: 'module' });
      pool.push({ w, busy: 0 });
    } catch {
      if (blobUrl && i === 0) {
        URL.revokeObjectURL(blobUrl);
        blobUrl = null;
      }
      break;
    }
  }
  return { pool, blobUrl };
}

export function start(factory) {
  const canvas = $('view'), play = $('play'), seed = $('seed'),
    modeSelect = $('mode'), debugpanel = $('debugpanel');

  let renderer;
  try {
    renderer = factory(canvas, { deferAtlas: true });
  } catch (e) {
    $('error').textContent = String(e);
    play.disabled = true;
    return;
  }

  const settings = loadSettings();
  const storage = createWorldStorage();
  const state = createGameState(settings, seed.value, modeSelect.value);
  state.lastStat = performance.now();
  state.last = state.lastStat;
  state.lastAutoSave = state.lastStat;

  const audio = new AudioEngine(settings.volume);
  const music = new MusicEngine(audio, settings.musicEnabled);
  const minimap = new Minimap($('minimap'));
  const particles = new ParticleSystem();
  const wildlife = new WildlifeManager();
  const weather = new WeatherSystem(state.world.seed, 0);
  const falling = new FallingBlockSystem();
  const fluid = new FluidSystem();
  const entities = new EntitySystem();
  const glider = new GliderGrappleController();
  const resonance = new ResonanceNetwork();
  let resonanceAcc = 0;
  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  const desiredPool = Math.max(1, Math.min(3, ((typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 2) || 2) - 1));
  const { pool: workerPool, blobUrl: workerBlobUrl } = spawnWorkers(desiredPool);
  addEventListener('beforeunload', () => {
    for (const slot of workerPool) {
      try { slot.w.terminate(); } catch { /* noop */ }
    }
    if (workerBlobUrl) URL.revokeObjectURL(workerBlobUrl);
  });
  const inFlightWorker = new Map();
  const pendingUploads = [];
  let cachedBiomeKey = '';
  let cachedBiome = 'plains';
  let kilnAcc = 0;
  let mergePosBuf = new Float32Array(2048);
  let mergeColBuf = new Float32Array(2048);

  const getCachedBiome = (wx, wz) => {
    const dim = state.world.activeDim || 'overworld';
    if (dim !== 'overworld') return getDimension(dim).biomeId;
    const bx = Math.floor(wx), bz = Math.floor(wz);
    const bk = `${dim}:${bx},${bz}`;
    if (bk !== cachedBiomeKey) {
      cachedBiomeKey = bk;
      cachedBiome = biomeAt(bx, bz, state.world.seed);
    }
    return cachedBiome;
  };

  function broadcastWorkers(msg) {
    for (const slot of workerPool) slot.w.postMessage(msg);
  }

  for (const slot of workerPool) {
    slot.w.onmessage = (e) => {
      const m = e.data;
      if (!m || m.type !== 'built') return;
      slot.busy = Math.max(0, slot.busy - 1);
      const k = key(m.cx, m.cz);
      state.inFlight.delete(k);
      inFlightWorker.delete(k);
      if (m.genId !== state.worldGenId || (m.dim && m.dim !== state.world.activeDim)) return;
      if (!state.targets.some(tg => tg.cx === m.cx && tg.cz === m.cz)) return;
      pendingUploads.push({ k, m });
    };
    slot.w.onerror = () => {
      const idx = workerPool.indexOf(slot);
      if (idx >= 0) workerPool.splice(idx, 1);
      try { slot.w.terminate(); } catch { /* noop */ }
      for (const [ck, owner] of inFlightWorker) {
        if (owner === slot) {
          inFlightWorker.delete(ck);
          state.inFlight.delete(ck);
        }
      }
    };
  }

  function syncWorkerReset() {
    state.worldGenId++;
    state.inFlight.clear();
    state.streamed.clear();
    inFlightWorker.clear();
    pendingUploads.length = 0;
    cachedBiomeKey = '';
    for (const slot of workerPool) slot.busy = 0;
    if (!workerPool.length) return;
    state.world.dirty.clear();
    const dimensions = {};
    for (const [dimId, bucket] of state.world.dimensions) {
      const edits = {};
      for (const [ck, m] of bucket.edits) if (m.size > 0) edits[ck] = [...m.entries()];
      const metaEdits = {};
      for (const [ck, m] of bucket.metaEdits) if (m.size > 0) metaEdits[ck] = [...m.entries()];
      dimensions[dimId] = { edits, metaEdits };
    }
    broadcastWorkers({
      type: 'reset',
      seed: state.world.seed,
      activeDim: state.world.activeDim,
      dimensions,
    });
  }

  function updateTargets() {
    const cx = chunkCoord(state.player.pos.x), cz = chunkCoord(state.player.pos.z);
    const k = `${state.world.activeDim}:${cx},${cz},${settings.radius}`;
    if (k === state.targetKey) return;
    state.targetKey = k;
    state.ready = false;
    state.targets = state.world.target(state.player.pos.x, state.player.pos.z, settings.radius);
    const want = new Set(state.targets.map(tg => key(tg.cx, tg.cz)));
    for (const [ck, c] of state.world.chunks) {
      if (!want.has(ck)) {
        renderer.remove(ck);
        state.world.unload(c.cx, c.cz);
        state.inFlight.delete(ck);
        state.streamed.delete(ck);
        inFlightWorker.delete(ck);
        broadcastWorkers({ type: 'unload', dim: state.world.activeDim, cx: c.cx, cz: c.cz });
      }
    }
  }

  const resize = () => {
    const dprScale = settings.quality > 1
      ? Math.min(2, (devicePixelRatio || 1) * settings.quality)
      : Math.min(1, devicePixelRatio || 1) * settings.quality;
    renderer.resize(innerWidth, innerHeight, dprScale);
  };
  addEventListener('resize', resize);
  resize();

  let input = null;
  let menu = null;

  const hud = createHud(state, settings, {
    canvas,
    onSyncTouchCreative(yes) {
      input?.touch.setCreative(yes);
    },
    openDialog(dlg) {
      menu?.openDialog(dlg);
    },
    enterPlay(fp) {
      input?.enterPlay(fp);
    },
    updateTargets,
    resetMinimap() {
      minimap.reset();
    },
    autosave(n) {
      return menu?.autosave(n) ?? false;
    },
    travelToDimension(dimId, tx = null, tz = null) {
      return travelToDimension(dimId, tx, tz);
    },
    onOverflowDrop(slot) {
      if (state.mode === 'survival' && slot && slot.id && slot.count > 0) {
        entities.spawnDrop(slot.id, slot.count, state.player.pos.x, state.player.pos.y + 0.6, state.player.pos.z, slot);
      }
    },
  });
  function readCustomPack() {
    try {
      const raw = localStorage.getItem(CUSTOM_PACK_KEY);
      if (!raw) return null;
      const check = validateCustomPack(raw);
      return check.ok ? check.pack : null;
    } catch {
      return null;
    }
  }

  let customPackData = readCustomPack();

  function applyVisualPack() {
    const packObj = resolvePack(settings.pack, customPackData);
    const atl = buildAtlases(packObj, settings.texRes);
    renderer.setAtlases(atl);
    hud.setAtlasCanvas(atl.albedo);
    hud.renderHotbar();
    return packObj;
  }

  function importCustomPack(rawText) {
    const check = validateCustomPack(rawText);
    if (!check.ok) return { ok: false, error: check.error };
    customPackData = check.pack;
    try {
      localStorage.setItem(CUSTOM_PACK_KEY, JSON.stringify(check.pack));
    } catch { /* ignore quota error */ }
    settings.pack = 'custom';
    settings.texRes = check.pack.resolution;
    applyVisualPack();
    return { ok: true, name: check.pack.name };
  }

  function exportCustomPackJson() {
    const baseStyle = settings.pack === 'custom' && customPackData ? customPackData.baseStyle : settings.pack;
    return exportPackTemplate(baseStyle);
  }

  function resetCustomPack() {
    customPackData = null;
    try {
      localStorage.removeItem(CUSTOM_PACK_KEY);
    } catch { /* ignore */ }
    settings.pack = 'horizon_ink';
    settings.texRes = 32;
    applyVisualPack();
  }

  function applyShaderPreset() {
    renderer.setPreset(settings.shaderPreset);
  }

  applyVisualPack();
  applyShaderPreset();

  if (!storage.storageOk) hud.show(tr('noStorageWarning'));

  function applyDamage(amount, reason) {
    if (state.mode !== 'survival' || state.dead || amount <= 0) return;
    state.health = Math.max(0, state.health - amount);
    state.lastDamageAgo = 0;
    state.regenAcc = 0;
    hud.renderVitals();
    if (state.health === 0) triggerDeath(reason);
  }

  function triggerDeath(reason) {
    state.dead = true;
    state.modalMode = 'dead';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    hud.resetMining();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    $('deathReason').textContent = tr('deathNote', { reason });
    $('deathOverlay').hidden = false;
    menu.autosave(false);
  }

  function onWorldBlockChanged(wx, wy, wz, bVal) {
    state.ready = false;
    updateLightAround(state.world, wx, wy, wz);
    broadcastWorkers({ type: 'edit', dim: state.world.activeDim, x: wx, y: wy, z: wz, b: bVal });
  }

  function breakBlock(h) {
    if (!blockOf(h.block).breakable) {
      hud.show(tr('unbreakable', { name: bName(h.block) }));
      return false;
    }
    const heldSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const harvested = state.mode !== 'survival' || canHarvest(h.block, heldSlot);
    if (!harvested) hud.show(tr('tierTooLow', { name: bName(h.block) }));

    const targets = [{ x: h.x, y: h.y, z: h.z, b: h.block }];
    if (state.mode === 'survival' && heldSlot?.affixes?.includes('vein_mine')) {
      const seen = new Set([`${h.x},${h.y},${h.z}`]);
      for (let i = 0; i < targets.length && targets.length < 8; i++) {
        const cur = targets[i];
        for (const [dx, dy, dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
          const nx = cur.x + dx, ny = cur.y + dy, nz = cur.z + dz;
          const vk = `${nx},${ny},${nz}`;
          if (seen.has(vk)) continue;
          seen.add(vk);
          if (state.world.get(nx, ny, nz) === h.block) targets.push({ x: nx, y: ny, z: nz, b: h.block });
        }
      }
    }

    let anyBroke = false;
    const activeDim = state.world.activeDim;
    for (const tb of targets) {
      const ent = state.world.blockEntities.get(activeDim, tb.x, tb.y, tb.z);
      if (!state.world.set(tb.x, tb.y, tb.z, B.Air)) {
        if (!anyBroke) hud.show(tr('editLimit'));
        break;
      }
      anyBroke = true;
      onWorldBlockChanged(tb.x, tb.y, tb.z, B.Air);
      if (ent) {
        const contained = [];
        if (ent.type === 'chest' && Array.isArray(ent.slots)) {
          for (const cs of ent.slots) if (cs && cs.id && cs.count > 0) contained.push(cs);
        } else if (ent.type === 'kiln') {
          for (const ks of [ent.input, ent.fuel, ent.output]) if (ks && ks.id && ks.count > 0) contained.push(ks);
        }
        if (state.mode === 'survival') {
          for (const cs of contained) {
            if (settings.directPickup) {
              const rem = addItem(state.inventory, cs.id, cs.count, cs);
              if (rem > 0) entities.spawnDrop(cs.id, rem, tb.x + 0.5, tb.y + 0.45, tb.z + 0.5, cs);
            } else {
              entities.spawnDrop(cs.id, cs.count, tb.x + 0.5, tb.y + 0.45, tb.z + 0.5, cs);
            }
          }
        }
        state.world.blockEntities.delete(activeDim, tb.x, tb.y, tb.z);
      }
      falling.checkSupport(state.world, tb.x, tb.y + 1, tb.z, onWorldBlockChanged);
      falling.triggerCaveCollapse(state.world, tb.x, tb.y, tb.z, settings.looseCaveCeiling);
      fluid.scheduleAround(tb.x, tb.y, tb.z);

      const drop = blockOf(tb.b).drop;
      if (state.mode === 'survival' && harvested && drop > 0) {
        if (settings.directPickup) {
          const rem = addItem(state.inventory, drop, 1);
          if (rem > 0) entities.spawnDrop(drop, rem, tb.x + 0.5, tb.y + 0.4, tb.z + 0.5);
        } else {
          entities.spawnDrop(drop, 1, tb.x + 0.5, tb.y + 0.4, tb.z + 0.5);
        }
        const unlocked = unlockRecipesForItem(state.discoveredRecipes, drop);
        if (!settings.showAllRecipes && unlocked.length > 0) {
          hud.show(tr('blueprintFound', { name: bName(unlocked[0].out[0]) }));
        }
      }
    }
    if (!anyBroke) return false;
    audio.playBreak(h.block);
    particles.spawnBreak(h.x, h.y, h.z, h.block);
    minimap.reset();
    if (state.mode === 'survival') {
      if (heldSlot) state.inventory[state.selected - 1] = damageTool(heldSlot, targets.length);
      hud.renderHotbar();
    }
    return true;
  }

  function placeBlock() {
    const slot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const heldId = state.mode === 'survival' ? (slot ? slot.id : 0) : state.hotbar[state.selected - 1];
    const heldItem = heldId >= 1000 ? itemOf(heldId) : null;

    if (heldItem && (heldItem.key === 'FlareOrb' || heldItem.key === 'ResonanceStaff' || heldItem.key === 'RecurveBow')) {
      const kind = heldItem.key === 'FlareOrb' ? 'flare' : heldItem.key === 'ResonanceStaff' ? 'bolt' : 'arrow';
      if (state.mode === 'creative' || kind !== 'arrow' || consumeItems(state.inventory, [[1046, 1]])) {
        entities.spawnProjectile(kind, state.player.eye(), state.player.direction(), kind === 'bolt' ? 28 : 20);
        if (state.mode === 'survival' && kind === 'flare') {
          removeItem(state.inventory, state.selected - 1, 1);
          hud.renderHotbar();
        }
        audio.playPlace(B.GlowCrystal);
        return true;
      }
    }

    if (heldItem && (heldItem.key === 'AetherGateKey' || heldItem.key === 'PyroGateKey' || heldItem.key === 'AstralGateKey')) {
      const targetDim = heldItem.key === 'AetherGateKey' ? 'aetheris' : heldItem.key === 'PyroGateKey' ? 'pyroclasm' : 'astral_rift';
      const nextDim = state.world.activeDim === targetDim ? 'overworld' : targetDim;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      travelToDimension(nextDim);
      return true;
    }

    if (heldItem && (heldItem.key === 'HomeRecallScroll' || heldItem.key === 'AstrolabeMapScroll')) {
      if (heldItem.key === 'HomeRecallScroll') {
        const spawnDim = state.spawn?.dim || 'overworld';
        if (state.world.activeDim !== spawnDim) {
          travelToDimension(spawnDim, state.spawn.x, state.spawn.z, null, false, state.spawn.y);
        } else {
          state.world.load(chunkCoord(state.spawn.x), chunkCoord(state.spawn.z));
          state.player.pos = { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z };
          while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
          state.player.vy = 0;
          state.player.fallStartY = null;
          updateTargets();
        }
      } else {
        const clue = computeAstrolabeClue(state.player.pos, state.world.seed, settings.language);
        state.waypoints = addWaypoint(state.waypoints, {
          name: clue.name,
          x: clue.x,
          y: clue.y,
          z: clue.z,
          color: WAYPOINT_COLORS[2] || '#8ad8ff',
          dim: state.world.activeDim,
        });
        minimap.reset();
        hud.show(tr('astrolabePinned', { name: clue.name, x: clue.x, z: clue.z }));
      }
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
        hud.renderVitals();
      }
      audio.playSplash();
      return true;
    }

    if (heldItem && heldItem.key === 'CaveSightElixir') {
      state.nightVisionUntil = performance.now() / 1000 + 180;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      audio.playSplash();
      hud.show(tr('caveSightOn'));
      return true;
    }

    if (heldItem && heldItem.key === 'FeatherDew') {
      state.featherFallUntil = performance.now() / 1000 + 180;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      audio.playSplash();
      hud.show(tr('featherDewOn'));
      return true;
    }

    if (heldItem && state.mode === 'survival' && (heldItem.food || heldItem.heal || heldItem.heatBuff || heldItem.coldBuff)) {
      if (heldItem.food) state.hunger = Math.min(20, (state.hunger ?? 20) + heldItem.food);
      if (heldItem.heal) state.health = Math.min(20, state.health + heldItem.heal);
      if (heldItem.heatBuff) state.temperature = Math.max(40, (state.temperature ?? 50) - heldItem.heatBuff);
      if (heldItem.coldBuff) state.temperature = Math.min(60, (state.temperature ?? 50) + heldItem.coldBuff);
      removeItem(state.inventory, state.selected - 1, 1);
      audio.playSplash();
      hud.renderHotbar();
      hud.renderVitals();
      return true;
    }

    state.hit = ray(state.world, state.player.eye(), state.player.direction());
    if (!state.hit) return false;

    const hitInfo = blockOf(state.hit.block);
    if (hitInfo.station === 'prism') {
      const nextMode = ((state.world.getMeta(state.hit.x, state.hit.y, state.hit.z) & 3) + 1) & 3;
      state.world.setMeta(state.hit.x, state.hit.y, state.hit.z, nextMode);
      broadcastWorkers({ type: 'meta', dim: state.world.activeDim, x: state.hit.x, y: state.hit.y, z: state.hit.z, v: nextMode });
      hud.show(['OR', 'AND', 'NOT', 'PULSE'][nextMode]);
      audio.playPlace(B.GlowCrystal);
      return true;
    }
    if (hitInfo.station === 'door' || hitInfo.station === 'trapdoor') {
      const m = state.world.getMeta(state.hit.x, state.hit.y, state.hit.z);
      state.world.setMeta(state.hit.x, state.hit.y, state.hit.z, m ^ 4);
      broadcastWorkers({ type: 'meta', dim: state.world.activeDim, x: state.hit.x, y: state.hit.y, z: state.hit.z, v: m ^ 4 });
      state.ready = false;
      audio.playPlace(state.hit.block);
      return true;
    }
    if (hitInfo.station === 'bed') {
      state.spawn = { x: state.hit.x + 0.5, y: state.hit.y + 0.6, z: state.hit.z + 0.5, dim: state.world.activeDim };
      const isNight = state.worldTime > 0.52 || state.worldTime < 0.05;
      if (isNight) {
        state.worldTime = 0.22;
        state.health = Math.min(20, state.health + 4);
        hud.show(tr('bedSaved'));
      } else {
        hud.show(tr('bedSpawnOnly'));
      }
      hud.renderVitals();
      return true;
    }
    if (hitInfo.station) {
      hud.openInventory({ kind: hitInfo.station, x: state.hit.x, y: state.hit.y, z: state.hit.z });
      return true;
    }

    const p = state.hit.prev;
    if (overlaps(state.player.pos, p.x, p.y, p.z)) {
      hud.show(tr('cantPlaceSelf'));
      return false;
    }
    const b = state.world.get(p.x, p.y, p.z);
    if (b !== B.Air && b !== B.Water && b !== B.Lava && b !== B.HotSpring) return false;

    const blkId = isBlockId(heldId) ? heldId : 0;
    if (!blkId) return false;
    if (getDimension(state.world.activeDim).vaporizeWater && (blkId === B.Water || blkId === B.HotSpring)) {
      particles.spawnSteam(p.x + 0.5, p.y + 0.5, p.z + 0.5, 4);
      audio.playSplash();
      hud.show(tr('dimPyroWaterNotice'));
      return false;
    }

    const ok = state.world.set(p.x, p.y, p.z, blkId);
    if (!ok) {
      hud.show(tr('editLimit'));
      return false;
    }
    const blkShape = blockShape(blkId);
    if (blkShape === 'stairs' || blkShape === 'door') {
      const dir = Math.floor(((-state.player.yaw * 2 / Math.PI) % 4 + 4) % 4) & 3;
      state.world.setMeta(p.x, p.y, p.z, dir);
      broadcastWorkers({ type: 'meta', dim: state.world.activeDim, x: p.x, y: p.y, z: p.z, v: dir });
    } else if (blkShape === 'slab') {
      const topHalf = p.y < state.hit.y || (p.y === state.hit.y && state.player.pitch > 0.15);
      if (topHalf) {
        state.world.setMeta(p.x, p.y, p.z, 1);
        broadcastWorkers({ type: 'meta', dim: state.world.activeDim, x: p.x, y: p.y, z: p.z, v: 1 });
      }
    }
    onWorldBlockChanged(p.x, p.y, p.z, blkId);
    falling.checkSupport(state.world, p.x, p.y, p.z, onWorldBlockChanged);
    fluid.scheduleAround(p.x, p.y, p.z);
    audio.playPlace(blkId);
    if (b === B.Water || blkId === B.Water) particles.spawnSplash(p.x + 0.5, p.y + 0.9, p.z + 0.5);
    minimap.reset();
    if (state.mode === 'survival') {
      removeItem(state.inventory, state.selected - 1, 1);
      hud.renderHotbar();
    }
    return true;
  }

  function travelToDimension(targetDim, targetX = null, targetZ = null, customNotice = null, skipPad = false, targetY = null) {
    const dest = DIMENSION_IDS.includes(targetDim) ? targetDim : 'overworld';
    const flash = $('portalFlash');
    if (flash) {
      flash.hidden = false;
      flash.classList.add('on');
      setTimeout(() => { flash.classList.remove('on'); setTimeout(() => { flash.hidden = true; }, 450); }, 220);
    }
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.world.setDimension(dest);
    if (!workerPool.length) {
      for (const k of state.world.chunks.keys()) state.world.dirty.add(k);
    }
    const tx = targetX ?? Math.floor(state.player.pos.x);
    const tz = targetZ ?? Math.floor(state.player.pos.z);
    if (skipPad) {
      state.player.pos = { x: tx, y: 196, z: tz };
    } else if (Number.isFinite(targetY)) {
      state.world.load(chunkCoord(tx), chunkCoord(tz));
      state.player.pos = { x: tx, y: targetY, z: tz };
      while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
      state.player.vy = 0;
    } else {
      const land = findSafeDimLanding(state.world, dest, tx, tz);
      state.player.pos = { x: land.x, y: land.y, z: land.z };
      state.player.vy = 0;
    }
    state.player.fallStartY = state.player.pos.y;
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    glider.reset();
    resonance.clear();
    minimap.reset();
    state.targetKey = '';
    state.lastCompassText = '';
    state.ready = false;
    syncWorkerReset();
    updateTargets();
    hud.updateCompassAndTarget();
    audio.playPlace(B.GlowCrystal);
    hud.show(customNotice || tr('dimArrivedNotice', { dim: tr(`dim_${dest}`) }));
    return dest;
  }

  function resetWorld(s) {
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.world = new World(seedOf(s));
    state.player = new Player();
    const sp = findSpawn(state.world.seed);
    state.world.load(chunkCoord(sp.x), chunkCoord(sp.z));
    state.player.pos = { x: sp.x + .5, y: sp.y, z: sp.z + .5 };
    while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
    state.spawn = { ...state.player.pos, dim: 'overworld' };
    state.player.pitch = -.08;
    let best = Infinity;
    state.player.yaw = .72;
    for (let j = 0; j < 16; j++) {
      const angle = j * Math.PI / 8;
      const h = elevation(sp.x - Math.round(22 * Math.sin(angle)), sp.z - Math.round(22 * Math.cos(angle)), state.world.seed);
      if (h < best) {
        best = h;
        state.player.yaw = angle;
      }
    }
    state.targetKey = '';
    state.lastCompassText = '';
    state.ready = false;
    state.acc = 0;
    state.hit = null;
    state.preview = true;
    state.dead = false;
    state.modalMode = null;
    state.health = 20;
    state.hunger = 20;
    state.temperature = 50;
    state.equipment = { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null };
    state.discoveredRecipes = new Set();
    state.oxygen = 10;
    state.lastDamageAgo = 99;
    state.drownAcc = 0;
    state.regenAcc = 0;
    state.wasInWater = false;
    state.waypoints = [];
    state.dayCount = 0;
    state.nightVisionUntil = 0;
    state.featherFallUntil = 0;
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    glider.reset();
    resonance.clear();
    weather.reset(state.world.seed, state.worldTime, 0);
    minimap.reset();
    hud.resetMining();
    syncWorkerReset();
    updateTargets();
  }

  function applyLoadedWorld(data) {
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.world = World.fromSave(data);
    state.player = new Player();
    state.player.pos = { x: data.player.x, y: data.player.y, z: data.player.z };
    state.player.yaw = data.player.yaw;
    state.player.pitch = data.player.pitch;
    state.currentWorldId = data.id;
    state.currentWorldName = data.name;
    state.currentSeedText = data.seedText;
    state.worldCreated = data.created;
    state.worldTime = data.time;
    state.dayCount = Math.max(0, Math.floor(data.dayCount ?? 0));
    state.nightVisionUntil = 0;
    state.featherFallUntil = 0;
    state.mode = data.mode === 'survival' ? 'survival' : 'creative';
    state.health = (data.health ?? 20) <= 0 ? 20 : (data.health ?? 20);
    state.hunger = data.hunger ?? 20;
    state.temperature = data.temperature ?? 50;
    state.survivalDifficulty = data.survivalDifficulty === 'full' ? 'full' : settings.survivalDifficulty;
    state.discoveredRecipes = new Set(Array.isArray(data.discoveredRecipes) ? data.discoveredRecipes : []);
    state.oxygen = 10;
    state.lastDamageAgo = 99;
    state.drownAcc = 0;
    state.regenAcc = 0;
    state.wasInWater = false;
    state.dead = false;
    state.modalMode = null;
    state.waypoints = normalizeWaypoints(data.waypoints);
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    glider.reset();
    resonance.clear();
    weather.reset(state.world.seed, state.worldTime, state.dayCount);
    minimap.reset();
    $('deathOverlay').hidden = true;
    state.spawn = data.spawn
      ? { x: data.spawn.x, y: data.spawn.y, z: data.spawn.z, dim: data.spawn.dim || 'overworld' }
      : { x: data.player.x, y: data.player.y, z: data.player.z, dim: data.activeDim || 'overworld' };
    state.targetKey = '';
    state.lastCompassText = '';
    state.ready = false;
    state.acc = 0;
    state.hit = null;
    state.preview = true;
    state.started = true;
    syncWorkerReset();
    updateTargets();
  }

  menu = createMenu(state, settings, storage, {
    canvas,
    show: hud.show,
    resetMining: hud.resetMining,
    renderHotbar: hud.renderHotbar,
    syncModeUI: hud.syncModeUI,
    renderWpModal: hud.renderWpModal,
    enterPlay(fp) { input.enterPlay(fp); },
    resetWorld,
    applyLoadedWorld,
    updateTargets,
    resize,
    unlockAudio() { audio.unlock(); },
    setVolume(v) { audio.setVolume(v); },
    setMusicEnabled(yes) { music.setEnabled(yes); },
    applyVisualPack,
    applyShaderPreset,
    importCustomPack,
    exportCustomPackJson,
    resetCustomPack,
  });

  input = createInput(canvas, state, settings, {
    unlockAudio() { audio.unlock(); },
    breakBlock,
    placeBlock,
    resetMining: hud.resetMining,
    show: hud.show,
    openInventory: hud.openInventory,
    closeInventory: hud.closeInventory,
    openWpDialog: hud.openWpDialog,
    closeWpDialog: hud.closeWpDialog,
    pause: menu.pause,
    autosave: menu.autosave,
    choose: hud.choose,
    renderHotbar: hud.renderHotbar,
    resetMinimap() { minimap.reset(); },
    onSpaceAir() {
      const { passiveAcc } = computeArmorStats(state.equipment);
      const canGlide = state.mode === 'creative' || passiveAcc.has('HorizonGlider');
      const on = glider.toggleGlide(state.player, canGlide);
      if (canGlide) hud.show(tr(on ? 'gliderOn' : 'gliderOff'));
    },
    onGrapple() {
      const { passiveAcc } = computeArmorStats(state.equipment);
      const canGrapple = state.mode === 'creative' || passiveAcc.has('ResonanceGrapple');
      glider.fireGrapple(state.world, state.player, canGrapple);
    },
  });

  $('respawn').onclick = () => {
    state.health = 20;
    state.hunger = 20;
    state.temperature = 50;
    state.oxygen = 10;
    state.lastDamageAgo = 99;
    state.drownAcc = 0;
    state.regenAcc = 0;
    state.wasInWater = false;
    state.dead = false;
    state.modalMode = null;
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    glider.reset();
    resonance.clear();
    weather.reset(state.world.seed, state.worldTime);
    minimap.reset();
    $('deathOverlay').hidden = true;
    const spawnDim = state.spawn?.dim || 'overworld';
    if (spawnDim !== state.world.activeDim) {
      travelToDimension(spawnDim, state.spawn.x, state.spawn.z, tr('respawnBtn'), false, state.spawn.y);
    }
    state.world.load(chunkCoord(state.spawn.x), chunkCoord(state.spawn.z));
    state.player.pos = { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z };
    while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
    state.player.vy = 0;
    state.player.fallStartY = null;
    updateTargets();
    hud.renderVitals();
    menu.autosave(false);
    input.enterPlay(true);
  };

  function pickNextBuildTarget() {
    const pcx = chunkCoord(state.player.pos.x), pcz = chunkCoord(state.player.pos.z);
    const d = state.player.direction();
    const fl = Math.hypot(d.x, d.z) || 1;
    const fx = d.x / fl, fz = d.z / fl;
    let best = null, bestScore = Infinity;
    for (const a of state.targets) {
      const ak = key(a.cx, a.cz);
      if (state.streamed.has(ak) || state.inFlight.has(ak)) continue;
      const dx = a.cx - pcx, dz = a.cz - pcz;
      const dist = Math.hypot(dx, dz) || 1;
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      const score = a.d - dot * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return best;
  }

  function scheduleChunkJob() {
    const t0 = performance.now();
    let didWork = false;
    if (workerPool.length > 0) {
      const maxUploads = !state.ready ? 4 : 2;
      for (let u = 0; u < maxUploads && pendingUploads.length > 0; u++) {
        const job = pendingUploads.shift();
        const m = job.m;
        if (m.genId !== state.worldGenId || (m.dim && m.dim !== state.world.activeDim)) continue;
        state.world.putChunk(m.cx, m.cz, m.blocks, m.light ?? null, m.meta ?? null, m.chests ?? null);
        renderer.put(job.k, { cx: m.cx, cz: m.cz, opaque: m.opaque, water: m.water });
        state.streamed.add(job.k);
        didWork = true;
      }
      const maxInFlight = workerPool.length * 2;
      while (state.inFlight.size < maxInFlight) {
        const next = pickNextBuildTarget();
        if (!next) break;
        const slot = workerPool.reduce((a, b) => (a.busy <= b.busy ? a : b));
        const nk = key(next.cx, next.cz);
        state.inFlight.add(nk);
        inFlightWorker.set(nk, slot);
        slot.busy++;
        slot.w.postMessage({ type: 'build', genId: state.worldGenId, dim: state.world.activeDim, cx: next.cx, cz: next.cz });
      }
      const neighborReady = state.targets.find(a =>
        state.world.dirty.has(key(a.cx, a.cz)) &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
          state.world.chunks.has(key(a.cx + x, a.cz + z)) || !state.targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
      const fallbackDirty = !neighborReady && state.targets.every(a => state.world.chunks.has(key(a.cx, a.cz)))
        ? state.targets.map(a => key(a.cx, a.cz)).find(dk => state.world.dirty.has(dk))
        : null;
      const dk = neighborReady ? key(neighborReady.cx, neighborReady.cz) : fallbackDirty;
      if (dk) {
        state.world.dirty.delete(dk);
        const c = state.world.chunks.get(dk);
        if (c) {
          if (!c.light) computeChunkLight(state.world, c);
          renderer.put(dk, meshChunk(state.world, c));
          state.streamed.add(dk);
          didWork = true;
        }
      }
      state.ready = pendingUploads.length === 0 &&
        state.targets.every(a => state.streamed.has(key(a.cx, a.cz))) &&
        state.world.dirty.size === 0 &&
        state.inFlight.size === 0;
    } else {
      const neighborReady = state.targets.find(a =>
        state.world.dirty.has(key(a.cx, a.cz)) &&
        [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) =>
          state.world.chunks.has(key(a.cx + x, a.cz + z)) || !state.targets.some(n => n.cx === a.cx + x && n.cz === a.cz + z)));
      if (neighborReady) {
        const k = key(neighborReady.cx, neighborReady.cz);
        state.world.dirty.delete(k);
        const c = state.world.chunks.get(k);
        if (c) {
          if (!c.light) computeChunkLight(state.world, c);
          renderer.put(k, meshChunk(state.world, c));
          didWork = true;
        }
      } else {
        const missing = state.targets.find(a => !state.world.chunks.has(key(a.cx, a.cz)));
        if (missing) { state.world.load(missing.cx, missing.cz); didWork = true; }
        else if (state.world.dirty.size) {
          const k = state.targets.map(a => key(a.cx, a.cz)).find(dk => state.world.dirty.has(dk));
          if (k) {
            state.world.dirty.delete(k);
            const c = state.world.chunks.get(k);
            if (c) {
              if (!c.light) computeChunkLight(state.world, c);
              renderer.put(k, meshChunk(state.world, c));
              didWork = true;
            }
          }
        }
      }
      state.ready = state.targets.every(a => state.world.chunks.has(key(a.cx, a.cz))) && state.world.dirty.size === 0;
    }
    if (didWork) {
      state.lastJob = performance.now() - t0;
      state.maxJob = Math.max(state.maxJob, state.lastJob);
    }
  }

  hud.renderHotbar();
  hud.syncModeUI();
  input.bindEvents();
  menu.bindMenuUI();
  menu.bindSettingsUI();
  menu.applyLanguage();
  resetWorld(seed.value);
  storage.hydrateFromIdb(() => menu.renderWorlds());

  const debugMode = new URLSearchParams(location.search).has('debug');
  if (debugMode) debugpanel.hidden = false;

  const diag = () => ({
    fps: state.fps,
    frameMs: state.frameMs,
    playing: state.playing,
    ready: state.ready,
    mode: state.mode,
    health: state.health,
    seed: state.world.seed,
    activeDim: state.world.activeDim,
    position: { ...state.player.pos },
    grounded: state.player.grounded,
    biome: getCachedBiome(state.player.pos.x, state.player.pos.z),
    height: HEIGHT,
    sea: SEA,
    loaded: state.world.chunks.size,
    dirty: state.world.dirty.size,
    workerQueue: state.inFlight.size,
    workerCount: workerPool.length,
    workerActive: workerPool.length > 0,
    edits: state.world.editCount,
    blockEntities: state.world.blockEntities.size,
    changes: state.world.changes,
    center: [chunkCoord(state.player.pos.x), chunkCoord(state.player.pos.z)],
    metrics: { ...state.metrics },
    maxJob: state.maxJob,
    renderer: renderer.name,
    selected: state.selected,
    fog: settings.fog,
    pack: settings.pack,
    texRes: settings.texRes,
    shaderPreset: settings.shaderPreset,
    musicMood: music.mood,
    recipeCount: CRAFTING_RECIPES.length,
    drops: entities.drops.length,
    falling: falling.entities.length,
    beams: resonance.edges.length,
    gliding: glider.gliding,
    hunger: state.hunger,
    activeStation: state.activeStation?.kind || null,
    weather: weather.effectiveWeather(getCachedBiome(state.player.pos.x, state.player.pos.z), state.worldTime, settings.weatherMode),
    season: weather.getSeason().id,
    day: weather.dayCount,
    waypoints: state.waypoints.length,
    hit: state.hit ? { ...state.hit } : null,
  });

  Object.defineProperty(window, 'horizonDiagnostics', { value: diag, configurable: false });

  if (debugMode) {
    Object.defineProperty(window, 'horizonDebug', {
      value: {
        teleport(x, y, z) {
          state.player.pos = { x: Number(x), y: Number(y), z: Number(z) };
          state.player.vy = 0;
          state.player.fallStartY = null;
          updateTargets();
          return { ...state.player.pos };
        },
        setBlock(x, y, z, b) {
          const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z), bv = Number(b);
          const ok = state.world.set(bx, by, bz, bv);
          if (ok) {
            state.ready = false;
            updateLightAround(state.world, bx, by, bz);
            broadcastWorkers({ type: 'edit', dim: state.world.activeDim, x: bx, y: by, z: bz, b: bv });
          }
          return ok;
        },
        setTime(time) {
          state.worldTime = ((Number(time) % 1) + 1) % 1;
          return state.worldTime;
        },
        setPreset(p) {
          if (p === 'low' || p === 'medium' || p === 'high' || p === 'ultra') {
            settings.shaderPreset = p;
            applyShaderPreset();
          }
          return settings.shaderPreset;
        },
        setWeather(w) {
          settings.weatherMode = w || 'auto';
          return settings.weatherMode;
        },
        setDimension(dimId) {
          return travelToDimension(dimId, 0, 0);
        },
        save() {
          return menu.autosave(true);
        },
        state() {
          return { ...diag(), worldId: state.currentWorldId, worldName: state.currentWorldName, time: state.worldTime };
        },
      },
      configurable: false,
    });
  }

  function frame(now) {
    const raw = (now - state.last) / 1000;
    state.last = now;
    const dt = Math.min(.05, Math.max(0, raw));
    if (state.playing && !state.dead) {
      state.worldTime = (state.worldTime + dt / 1200) % 1;
      const nowSec = now / 1000;
      const pxBefore = state.player.pos.x, pzBefore = state.player.pos.z;
      const pushVec = fluid.flowVectorAt(state.world, state.player.pos.x, state.player.pos.y + 0.5, state.player.pos.z);
      const frameArmor = state.mode === 'survival' ? computeArmorStats(state.equipment) : null;
      const featherLvl = (frameArmor?.passiveAcc?.has('feather_fall') ? 1 : 0) + ((state.featherFallUntil || 0) > nowSec ? 1 : 0);
      const canSprint = state.mode !== 'survival' || settings.survivalDifficulty !== 'full' || (state.hunger ?? 20) >= 6;
      const dimCfg = getDimension(state.world.activeDim);
      state.acc += dt;
      while (state.acc >= 1 / 120) {
        if (!glider.stepGlide(state.world, state.player, 1 / 120) && !glider.stepGrapple(state.world, state.player, 1 / 120)) {
          state.player.step(state.world, 1 / 120, state.keys, { canSprint, pushVec, gravityScale: dimCfg.gravityScale });
        }
        if (state.mode === 'survival' && !state.dead) {
          const dmg = fallDamage(state.player.lastFallDist, featherLvl);
          if (dmg > 0) applyDamage(dmg, tr('fallDeath'));
        }
        state.acc -= 1 / 120;
      }

      if (state.mode === 'survival' && frameArmor?.passiveAcc?.has('frost_walker') && !state.player.flying) {
        const fx0 = Math.floor(state.player.pos.x);
        const fy0 = Math.floor(state.player.pos.y - 0.1);
        const fz0 = Math.floor(state.player.pos.z);
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const tx = fx0 + dx, tz = fz0 + dz;
            if (state.world.get(tx, fy0, tz) === B.Water && (state.world.getMeta(tx, fy0, tz) & 7) === 0 && state.world.get(tx, fy0 + 1, tz) === B.Air) {
              if (state.world.set(tx, fy0, tz, B.Ice)) onWorldBlockChanged(tx, fy0, tz, B.Ice);
            }
          }
        }
      }

      if (state.world.activeDim === 'aetheris' && state.player.pos.y < -16) {
        travelToDimension('overworld', state.player.pos.x, state.player.pos.z, tr('dimAetherFallNotice'), true);
      } else if (state.world.activeDim === 'astral_rift' && state.player.pos.y < -20) {
        travelToDimension('astral_rift', 0, 0);
      }

      const haz = fluid.fluidHazardAt(state.world, state.player.pos);
      if (haz.inLava && state.mode === 'survival') {
        state.burnAcc = (state.burnAcc || 0) + dt;
        if (state.burnAcc >= 0.6) { state.burnAcc -= 0.6; applyDamage(2, tr('lavaDeath')); }
      } else if (haz.inHotSpring) {
        state.steamAcc = (state.steamAcc || 0) + dt;
        if (state.steamAcc >= 0.45) {
          state.steamAcc -= 0.45;
          particles.spawnSteam(state.player.pos.x + 0.55, state.player.pos.y + 0.85, state.player.pos.z - 0.45, 1);
        }
        state.springAcc = (state.springAcc || 0) + dt;
        if (state.springAcc >= 3.0) { state.springAcc -= 3.0; state.health = Math.min(20, state.health + 1); }
      } else {
        state.steamAcc = 0;
      }

      falling.step(state.world, dt, onWorldBlockChanged, (id, x, y, z) => {
        if (state.mode === 'survival') entities.spawnDrop(id, 1, x, y, z);
      });
      const fluidChanged = [];
      fluid.step(state.world, dt, {
        onChanged: (wx, wy, wz, bVal) => {
          state.ready = false;
          fluidChanged.push([wx, wy, wz]);
          broadcastWorkers({ type: 'edit', dim: state.world.activeDim, x: wx, y: wy, z: wz, b: bVal });
        },
        onSteam: (x, y, z) => { particles.spawnSteam(x, y, z, 3); audio.playSplash(); },
        onWash: (id, x, y, z) => { if (state.mode === 'survival') entities.spawnDrop(id, 1, x, y, z); },
      });
      if (fluidChanged.length > 0) {
        state.ready = false;
        if (fluidChanged.length <= 4) {
          for (const [wx, wy, wz] of fluidChanged) updateLightAround(state.world, wx, wy, wz);
        } else {
          const touchedChunks = new Set();
          for (const [wx, , wz] of fluidChanged) {
            const cx = chunkCoord(wx), cz = chunkCoord(wz);
            for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
              touchedChunks.add(key(cx + dx, cz + dz));
            }
          }
          for (const ck of touchedChunks) {
            const ch = state.world.chunks.get(ck);
            if (ch) {
              computeChunkLight(state.world, ch);
              state.world.mark(ch.cx, ch.cz);
            }
          }
        }
      }
      const { passiveAcc: pAcc } = computeArmorStats(state.equipment);
      const magnetRadius = (pAcc.has('MagnetRing') || pAcc.has('magnet')) ? 4.4 : 1.85;
      const picked = entities.step(state.world, dt, state.player.pos, state.mode === 'survival' ? state.inventory : null, {
        magnetRadius,
        flowVecFn: (w, wx, wy, wz) => fluid.flowVectorAt(w, wx, wy, wz),
        onFlareLand: (posAir) => {
          if (state.world.set(posAir.x, posAir.y, posAir.z, B.Torch)) onWorldBlockChanged(posAir.x, posAir.y, posAir.z, B.Torch);
        },
      });
      if (picked.length > 0) hud.renderHotbar();

      resonanceAcc += dt;
      if (resonanceAcc >= 0.25) {
        resonanceAcc = 0;
        const resWeather = weather.effectiveWeather(getCachedBiome(state.player.pos.x, state.player.pos.z), state.worldTime, settings.weatherMode);
        resonance.scanAndSolve(state.world, state.player.pos, {
          daylight: skyState(state.worldTime).daylight,
          weather: resWeather,
          timeSec: nowSec,
        });
      }
      resonance.applyActuators(
        state.world,
        state.player,
        dt,
        () => hud.show(tr('warpNotice')),
        (gx, gy, gz, v) => {
          state.ready = false;
          broadcastWorkers({ type: 'meta', dim: state.world.activeDim, x: gx, y: gy, z: gz, v });
        },
      );
      const bodyBlk = state.world.get(Math.floor(state.player.pos.x), Math.floor(state.player.pos.y + 0.6), Math.floor(state.player.pos.z));
      const inWater = bodyBlk === B.Water || bodyBlk === B.HotSpring;
      if (inWater && !state.wasInWater) {
        audio.playSplash();
        particles.spawnSplash(state.player.pos.x, Math.floor(state.player.pos.y + 0.6) + 0.9, state.player.pos.z);
      }
      state.wasInWater = inWater;
      if (state.player.grounded && !state.player.flying) {
        state.stepDist += Math.hypot(state.player.pos.x - pxBefore, state.player.pos.z - pzBefore);
        if (state.stepDist >= 1.8) {
          state.stepDist %= 1.8;
          const groundBlk = state.world.get(Math.floor(state.player.pos.x), Math.floor(state.player.pos.y - 0.1), Math.floor(state.player.pos.z));
          if (groundBlk) audio.playStep(groundBlk);
        }
      } else {
        state.stepDist = 0;
      }
      updateTargets();
      state.hit = ray(state.world, state.player.eye(), state.player.direction());

      if (state.mode === 'survival' && !state.dead) {
        const heldSlot = state.inventory[state.selected - 1];
        if (state.mouseHeld && state.hit && blockOf(state.hit.block).breakable) {
          const tk = `${state.hit.x},${state.hit.y},${state.hit.z}`;
          if (tk !== state.mineTarget) {
            state.mineTarget = tk;
            state.mineProgress = 0;
          }
          const spd = miningSpeed(state.hit.block, heldSlot);
          state.mineProgress += (dt * spd) / Math.max(0.05, blockOf(state.hit.block).hardness);
          hud.updateMineRing();
          if (state.mineProgress >= 1) {
            breakBlock(state.hit);
            hud.resetMining();
          }
        } else {
          hud.resetMining();
        }

        const { passiveAcc } = computeArmorStats(state.equipment);
        const aquaAir = passiveAcc.has('AquaTalisman') || passiveAcc.has('aqua_lung');
        if (state.player.submerged(state.world) && !aquaAir) {
          state.oxygen = Math.max(0, state.oxygen - dt);
          if (state.oxygen === 0) {
            state.drownAcc += dt;
            if (state.drownAcc >= 1) {
              state.drownAcc -= 1;
              applyDamage(1, tr('drownDeath'));
            }
          }
        } else {
          state.oxygen = Math.min(10, state.oxygen + dt * 2.5);
          state.drownAcc = 0;
        }
        const curBio = getCachedBiome(state.player.pos.x, state.player.pos.z);
        const px0 = Math.floor(state.player.pos.x), py0 = Math.floor(state.player.pos.y), pz0 = Math.floor(state.player.pos.z);
        let nearHeat = false;
        for (let dy = -1; dy <= 1 && !nearHeat; dy++)
          for (let dz = -2; dz <= 2 && !nearHeat; dz++)
            for (let dx = -2; dx <= 2 && !nearHeat; dx++) {
              const nb = state.world.get(px0 + dx, py0 + dy, pz0 + dz);
              if (nb === B.Torch || nb === B.Campfire || nb === B.Kiln || nb === B.Lava) nearHeat = true;
            }
        const physDmg = stepPhysiology(state, dt, curBio, skyState(state.worldTime).daylight, nearHeat, state.world.activeDim);
        if (physDmg.hungerDmg > 0) applyDamage(physDmg.hungerDmg, tr('starveDeath'));
        if (physDmg.tempDmg > 0) applyDamage(physDmg.tempDmg, (state.temperature ?? 50) < 50 ? tr('freezeDeath') : tr('heatDeath'));

        state.lastDamageAgo += dt;
        const canNaturalRegen = settings.survivalDifficulty !== 'full' || (state.hunger ?? 20) > 16;
        if (canNaturalRegen && state.lastDamageAgo >= 5 && state.health > 0 && state.health < 20) {
          state.regenAcc += dt;
          if (state.regenAcc >= 4) {
            state.regenAcc -= 4;
            state.health = Math.min(20, state.health + 1);
          }
        } else {
          state.regenAcc = 0;
        }
        hud.renderVitals();
      }

      if (now - state.lastAutoSave >= 30000) {
        state.lastAutoSave = now;
        menu.autosave(true);
      }
      wildlife.step(state.world, dt, state.player.pos, state.worldTime);
      particles.step(dt);
    } else {
      state.acc = 0;
      state.hit = null;
      if (state.preview && !settings.reducedMotion) wildlife.step(state.world, dt * 0.7, state.player.pos, state.worldTime);
    }

    if ((state.playing || state.activeStation?.kind === 'kiln') && !state.dead) {
      kilnAcc += dt;
      if (kilnAcc >= 0.25) {
        stepKilns(state.world.blockEntities, kilnAcc);
        kilnAcc = 0;
        if (state.modalMode === 'inventory' && state.activeStation?.kind === 'kiln') {
          hud.refreshKilnUI?.();
        }
      }
    }

    if (!state.ready || pendingUploads.length > 0 || state.world.dirty.size || (workerPool.length > 0 && state.inFlight.size < workerPool.length * 2 && state.targets.some(a => !state.streamed.has(key(a.cx, a.cz)) && !state.inFlight.has(key(a.cx, a.cz))))) {
      state.ready = false;
      scheduleChunkJob();
    }

    let eye = state.player.eye(), dir = state.player.direction();
    if (state.preview) {
      const angle = settings.reducedMotion ? 0.6 : now * .000025;
      eye = { x: state.player.pos.x + Math.sin(angle) * 5, y: state.player.pos.y + 11, z: state.player.pos.z + Math.cos(angle) * 5 };
      dir = { x: Math.sin(-state.player.yaw) * .82, y: -.42, z: -Math.cos(state.player.yaw) * .82 };
      const l = Math.hypot(dir.x, dir.y, dir.z);
      dir = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
    }
    const { daylight } = skyState(state.worldTime);
    const curBiome = getCachedBiome(state.player.pos.x, state.player.pos.z);
    const activeWeather = weather.step(state.playing && !state.dead ? dt : 0, state.worldTime, curBiome, settings.weatherMode);
    state.dayCount = weather.dayCount;
    if (weather.consumeThunder() && state.playing && !state.dead) audio.playThunder();
    audio.updateAmbient(dt, state.playing && !state.dead, daylight, activeWeather);
    const underwater = !state.preview && state.player.submerged(state.world);
    const playerSkyLight = unpackSky(state.world.getLight(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)));
    music.step(dt, state.playing && !state.dead, { eyeY: eye.y, underwater, daylight, weather: activeWeather });
    const wildGeom = wildlife.buildGeometry(particles);
    const wGeom = weather.buildWeatherGeometry(eye, curBiome, state.worldTime, settings.weatherMode, {
      world: state.world,
      dimId: state.world.activeDim,
      playerSkyLight,
    });
    const fGeom = falling.buildGeometry();
    const eGeom = entities.buildGeometry();
    const gGeom = glider.buildGeometry(state.player.pos);
    const rGeom = resonance.buildGeometry(now / 1000);
    const parts = [wildGeom, wGeom, fGeom, eGeom, gGeom, rGeom].filter(g => g && g.positions.length > 0);
    let extraGeom = wildGeom;
    if (parts.length > 1 || (parts.length === 1 && parts[0] !== wildGeom)) {
      const totalLen = parts.reduce((s, p) => s + p.positions.length, 0);
      if (totalLen > mergePosBuf.length) {
        const nextCap = Math.max(totalLen, mergePosBuf.length * 2);
        mergePosBuf = new Float32Array(nextCap);
        mergeColBuf = new Float32Array(nextCap);
      }
      let off = 0;
      for (const p of parts) {
        mergePosBuf.set(p.positions, off);
        mergeColBuf.set(p.colors, off);
        off += p.positions.length;
      }
      extraGeom = { positions: mergePosBuf.subarray(0, totalLen), colors: mergeColBuf.subarray(0, totalLen) };
    }
    const dimInfo = getDimension(state.world.activeDim);
    const { passiveAcc: framePassive } = computeArmorStats(state.equipment);
    const nightVision = (framePassive.has('NightCrystalLens') || (state.nightVisionUntil || 0) > now / 1000) ? 1.0 : 0.0;
    const highlightBox = state.hit ? blockCollisionBox(state.hit.block, state.world.getMeta(state.hit.x, state.hit.y, state.hit.z)) : null;
    const env = {
      weather: activeWeather,
      season: weather.getSeason(),
      lightning: weather.getLightningFlash(),
      rainMist: weather.intensity,
      aurora: dimInfo.aurora,
      worldChanges: state.world.changes,
      dim: dimInfo,
      playerSkyLight,
      nightVision,
      highlightBox,
    };
    state.metrics = renderer.draw(eye, dir, state.hit, settings.radius, settings.fov, state.worldTime, now / 1000, settings.fog, underwater, extraGeom, env);
    if (state.wantScreenshot) {
      state.wantScreenshot = false;
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `beyond-the-horizon-${Date.now()}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        hud.show(tr('shotNotice'));
      });
    }
    state.frames++;
    if (now - state.lastStat >= 500) {
      state.fps = state.frames * 1000 / (now - state.lastStat);
      state.frameMs = (now - state.lastStat) / state.frames;
      state.frames = 0;
      state.lastStat = now;
      hud.updateStats(renderer.name, workerPool.length);
      if (debugMode) debugpanel.textContent = JSON.stringify(diag());
    }
    if (state.playing) {
      hud.updateCompassAndTarget();
      if (!$('mapWrap').hidden && !$('hud').classList.contains('hud-min')) minimap.render(state.world, state.player, state.waypoints);
    }
    if (state.noticeUntil && now > state.noticeUntil) {
      $('notice').classList.remove('on');
      state.noticeUntil = 0;
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    play.disabled = true;
    $('error').textContent = 'WebGL 裝置已中斷，正在等待恢復…';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.restore();
    applyVisualPack();
    applyShaderPreset();
    resize();
    for (const c of state.world.chunks.values()) state.world.mark(c.cx, c.cz);
    state.ready = false;
    play.disabled = false;
    $('error').textContent = '';
    hud.show('WebGL 裝置已恢復');
  });
}
