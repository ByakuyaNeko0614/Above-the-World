// 遊戲主迴圈與各模組協調器（串接 state / hud / menu / input / workerPool / actions / renderer）。
import { HEIGHT, SEA, B, key, chunkCoord } from './constants.js';
import { blockOf } from './blocks.js';
import { biomeAt, sampleColumn } from './worldgen.js';
import { getSettlementsInRange, updateSettlementLighting, findNearestStructure } from './structures.js';
import { NpcSystem, buildNpcGeometry } from './npc.js';
import { QuestSystem } from './quests.js';
import { getDimension } from './dimensions.js';
import { computeChunkLight, updateLightAround, unpackSky } from './lighting.js';
import { WeatherSystem } from './weather.js';
import { buildAtlases } from './textures.js';
import { resolvePack, validateCustomPack, exportPackTemplate, loadCustomPack, CUSTOM_PACK_KEY } from './pack.js';
import { ray, fallDamage, stepPhysiology, blockCollisionBox, resolvePlayerOverlap } from './physics.js';
import { World } from './world.js';
import { generateRandomSeed } from './noise.js';
import { loadSettings, saveSettings } from './settings.js';
import { executeCommand } from './commands.js';
import { createWorldStorage } from './storage.js';
import { miningSpeed, computeArmorStats } from './items.js';
import { CRAFTING_RECIPES } from './crafting.js';
import { stepKilns } from './stations.js';
import { FallingBlockSystem } from './falling.js';
import { FluidSystem } from './fluid.js';
import { EntitySystem, MobSystem } from './entities.js';
import { BossManager, BOSS_DEFS } from './bosses.js';
import { stepDodge, computeWeaponHit } from './combat.js';
import { GliderGrappleController } from './glider.js';
import { ResonanceNetwork } from './resonance.js';
import { AudioEngine } from './audio.js';
import { MusicEngine } from './music.js';
import { skyState } from './renderer.js';
import { t } from './i18n.js';
import { Minimap } from './minimap.js';
import { ParticleSystem, WildlifeManager } from './wildlife.js';
import { createGameState } from './state.js';
import { createHud } from './hud.js';
import { createMenu } from './menu.js';
import { createInput } from './input.js';
import { createWorkerPool } from './workerPool.js';
import { createActions } from './actions.js';
import { MultiplayerSession, buildRemotePlayersGeometry, buildLocalPlayerShadowGeometry, buildPlayerShadowDecals, getRemotePlayerCollisionBoxes, getRemotePlayerMinimapMarkers, projectNameplates } from './net.js';
import { RelicSystem } from './relics.js';
import { VehicleSystem } from './vehicles.js';
import { CodexSystem, getActiveFestival, buildFestivalGeometry } from './codex.js';
import { stepFarming } from './farming.js';
import { buildFirstPersonViewmodel, buildWaypointBeaconsGeometry } from './viewmodel.js';
import { RailSystem } from './rails.js';
import { WorldEventSystem } from './events.js';

const $ = (id) => document.getElementById(id);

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
  if (!seed.value.trim()) seed.value = generateRandomSeed();
  const state = createGameState(settings, seed.value, modeSelect.value);
  state.lastStat = performance.now();
  state.last = state.lastStat;
  state.lastAutoSave = state.lastStat;

  const audio = new AudioEngine(settings.volume);
  const music = new MusicEngine(audio, settings.musicEnabled);
  const minimap = new Minimap($('minimap'));
  const bigMinimap = new Minimap($('bigMapCanvas'), 80);
  const particles = new ParticleSystem();
  const wildlife = new WildlifeManager();
  const weather = new WeatherSystem(state.world.seed, 0);
  const falling = new FallingBlockSystem();
  const fluid = new FluidSystem();
  const entities = new EntitySystem();
  const mobSystem = new MobSystem();
  const npcSystem = new NpcSystem();
  const bossManager = new BossManager();
  const relics = new RelicSystem();
  const vehicles = new VehicleSystem();
  const codex = new CodexSystem();
  const rails = new RailSystem();
  const worldEvents = new WorldEventSystem();
  state.npcs = npcSystem;
  state.quests = new QuestSystem();
  state.relics = relics;
  state.vehicles = vehicles;
  state.codex = codex;
  state.rails = rails;
  state.worldEvents = worldEvents;
  let lastFestId = '';
  let regenBuffAcc = 0;
  const glider = new GliderGrappleController();
  const resonance = new ResonanceNetwork();
  let resonanceAcc = 0;
  let activePackPalette = null;
  let cachedSettlements = [];
  const tr = (k, vars) => t(settings.language, k, vars);

  let cachedBiomeKey = '';
  let cachedBiome = 'plains';
  let kilnAcc = 0;
  let mergePosBuf = new Float32Array(2048);
  let mergeColBuf = new Float32Array(2048);
  let shadowCasterBuf = new Float32Array(2048);
  let localAnimPhase = 0;
  let localAnimState = 'idle';

  const net = new MultiplayerSession();
  net.localName = settings.playerName || 'Explorer';
  net.localSkin = settings.playerSkin;
  net.setWorld(state.world, state.currentSeedText);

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

  let restoredMobDimKey = '';
  const restoredMobChunks = new Set();
  let mobChunkSyncAcc = 0;

  const workerPool = createWorkerPool(state, renderer, {
    getRadius: () => settings.radius,
    onResetCache() { cachedBiomeKey = ''; },
    onChunkUnload(cx, cz) {
      mobSystem.saveChunkEntities(state.world, state.world.activeDim, cx, cz);
      restoredMobChunks.delete(key(cx, cz));
    },
  });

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
  let actions = null;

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
    updateTargets: workerPool.updateTargets,
    resetMinimap() {
      minimap.reset();
    },
    getVehicleById(id) {
      return vehicles.getById(id);
    },
    getCartById(id) {
      return rails.getById(id);
    },
    packCartById(id) {
      return rails.packCart(id);
    },
    getEventEnchantDiscount() {
      return worldEvents.getModifiers().enchantDiscount || 0;
    },
    getActiveFestival() {
      return getActiveFestival(state.dayCount || 0, weather.getSeason()?.id);
    },
    onEnchantDone() {
      audio.playEnchant?.();
      if (codex) actions.grantCodexAchievements?.(codex.recordEnchant());
      hud.updateXpAndBuffs?.();
    },
    toggleBeacons() {
      settings.showBeacons = !settings.showBeacons;
      if ($('showBeacons')) $('showBeacons').checked = settings.showBeacons;
      saveSettings(settings);
      hud.show(tr(settings.showBeacons ? 'beaconsOnNotice' : 'beaconsOffNotice'));
    },
    renderBigMapCanvas(span, panX, panZ, force) {
      const remoteNow = net.isOnline ? net.getRemotePlayers(Date.now()) : [];
      const activeBossNow = bossManager.getActiveBoss();
      const overlayMarkers = [
        ...(state.quests?.getMinimapMarkers?.(cachedSettlements, npcSystem) || []),
        ...getRemotePlayerMinimapMarkers(remoteNow, state.world.activeDim),
      ];
      bigMinimap.render(state.world, state.player, state.waypoints, force, {
        scanBlocks: span,
        centerX: state.player.pos.x + panX,
        centerZ: state.player.pos.z + panZ,
        showLabels: true,
        markers: overlayMarkers,
        companion: npcSystem.companion,
        boss: activeBossNow && !activeBossNow.dead ? activeBossNow : null,
        bossLabel: activeBossNow ? tr(`boss_${activeBossNow.id}`) : '',
      });
    },
    autosave(n) {
      return menu?.autosave(n) ?? false;
    },
    getMobById: (id) => mobSystem.getMobById(id),
    getNpcSystem: () => npcSystem,
    getSettlements: () => cachedSettlements,
    isMultiplayerOnline: () => net.isOnline,
    sendChat: (txt) => net.sendChat(txt),
    shareWaypoint: (wp) => net.shareWaypoint(wp),
    getPeerNames: () => [...net.peers.values()].map(p => p.name),
    travelToDimension(dimId, tx = null, tz = null) {
      return actions.travelToDimension(dimId, tx, tz);
    },
    onOverflowDrop(slot) {
      if (state.mode === 'survival' && slot && slot.id && slot.count > 0) {
        entities.throwDrop(state.world, slot.id, slot.count, state.player.eye(), state.player.direction(), slot);
      }
    },
    executeCommand(raw) {
      return executeCommand(raw, {
        state,
        world: state.world,
        settings,
        weather,
        saveSettings,
        hud,
        mobSystem,
        npcSystem,
        bossManager,
        vehicles,
        rails,
        worldEvents,
        net,
        onWorldBlockChanged: actions.onWorldBlockChanged,
        onWorldSync: () => net.broadcastWorldSync(),
        setGameMode: actions.setGameMode,
        travelToDimension: actions.travelToDimension,
        triggerDeath: actions.triggerDeath,
        clearHostiles: actions.clearHostiles,
        summonEntity: (type, pos) => BOSS_DEFS[type]
          ? { ok: Boolean(bossManager.spawnBoss(type, pos, state.world.activeDim)), message: type }
          : (() => { const m = mobSystem.spawnMob(type, pos, { dim: state.world.activeDim }); return { ok: Boolean(m), message: m ? m.type : type }; })(),
        updateTargets: workerPool.updateTargets,
        resetMinimap: () => minimap.reset(),
        renderHotbar: () => hud.renderHotbar(),
        renderVitals: () => hud.renderVitals(),
        syncModeUI: () => hud.syncModeUI(),
        onOverflowDrop(slot) {
          if (state.mode === 'survival' && slot && slot.id && slot.count > 0) {
            entities.throwDrop(state.world, slot.id, slot.count, state.player.eye(), state.player.direction(), slot);
          }
        },
      });
    },
  });

  actions = createActions(state, settings, {
    renderer,
    audio,
    minimap,
    particles,
    wildlife,
    weather,
    falling,
    fluid,
    entities,
    mobSystem,
    npcSystem,
    bossManager,
    glider,
    resonance,
    hud,
    workerPool,
    net,
    relics,
    vehicles,
    codex,
    rails,
    worldEvents,
  }, {
    canvas,
    autosave: (n) => menu?.autosave(n) ?? false,
    enterPlay: (fp) => input?.enterPlay(fp),
  });
  function readCustomPack() {
    return loadCustomPack();
  }

  let customPackData = readCustomPack();

  function applyVisualPack() {
    const packObj = resolvePack(settings.pack, customPackData);
    activePackPalette = packObj.palette;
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

  menu = createMenu(state, settings, storage, {
    canvas,
    show: hud.show,
    resetMining: hud.resetMining,
    renderHotbar: hud.renderHotbar,
    syncModeUI: hud.syncModeUI,
    renderWpModal: hud.renderWpModal,
    setGameMode: actions.setGameMode,
    flushChunkEntities: actions.flushChunkEntities,
    clearHostiles: actions.clearHostiles,
    enterPlay(fp) { input.enterPlay(fp); },
    resetWorld: actions.resetWorld,
    applyLoadedWorld: actions.applyLoadedWorld,
    updateTargets: workerPool.updateTargets,
    resize,
    unlockAudio() { audio.unlock(); },
    setVolume(v) { audio.setVolume(v); },
    setMusicEnabled(yes) { music.setEnabled(yes); },
    applyVisualPack,
    applyShaderPreset,
    importCustomPack,
    exportCustomPackJson,
    resetCustomPack,
    getNet: () => net,
    onProfileChange: (name, skin) => net.updateLocalProfile(name, skin),
  });

  net.setHandlers({
    getLocalState: () => {
      const hSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      const heldId = state.mode === 'survival' ? (hSlot ? hSlot.id : 0) : state.hotbar[state.selected - 1];
      return {
        dim: state.world.activeDim,
        mode: state.mode,
        crouching: state.player.crouching,
        flying: state.player.flying,
        gliding: glider.gliding,
        x: state.player.pos.x,
        y: state.player.pos.y,
        z: state.player.pos.z,
        yaw: state.player.yaw,
        pitch: state.player.pitch,
        vx: state.player.vx,
        vy: state.player.vy,
        vz: state.player.vz,
        heldId,
        anim: localAnimState,
        animPhase: localAnimPhase,
        swing: Math.max(0, Math.min(1, (state.localSwingTimer || 0) / 0.28)),
        worldTime: state.worldTime,
        dayCount: state.dayCount || 0,
        weather: settings.weatherMode,
        worldDifficulty: state.worldDifficulty,
        spawn: state.spawn,
      };
    },
    getTargets: () => state.targets,
    onWelcome: (msg) => {
      for (const k of state.world.chunks.keys()) renderer.remove(k);
      state.world = new World(msg.seed >>> 0);
      state.world.setDimension(msg.activeDim || 'overworld');
      state.currentWorldId = null;
      state.currentWorldName = msg.roomName || 'Multiplayer';
      state.currentSeedText = msg.seedText || String(msg.seed >>> 0);
      state.worldTime = Number.isFinite(msg.worldTime) ? msg.worldTime : 0.14;
      state.dayCount = Math.max(0, Math.floor(msg.dayCount || 0));
      state.worldDifficulty = msg.worldDifficulty || 'normal';
      settings.weatherMode = msg.weather || 'auto';
      const sp = msg.spawn || { x: 0.5, y: 72, z: 0.5, dim: msg.activeDim || 'overworld' };
      state.spawn = { x: sp.x, y: sp.y, z: sp.z, dim: sp.dim || state.world.activeDim };
      state.player.pos = { x: sp.x, y: sp.y, z: sp.z };
      state.player.vy = 0;
      state.player.fallStartY = null;
      state.targetKey = '';
      state.ready = false;
      state.started = true;
      net.setWorld(state.world, state.currentSeedText);
      workerPool.syncReset();
      workerPool.updateTargets();
      net.syncVisibleChunks(state.world.activeDim, state.targets);
      minimap.reset();
      hud.syncModeUI();
      hud.renderHotbar();
      if ($('mpDialog')?.open) $('mpDialog').close();
      input?.enterPlay(false);
    },
    onRemoteBlockOp: (op) => actions.applyRemoteBlockOp(op),
    onChunksDeltaApplied: (deltas) => {
      state.ready = false;
      for (const d of deltas) {
        for (const [idx, b] of (d.edits || [])) {
          const lx = idx % 16;
          const lz = Math.floor(idx / 16) % 16;
          const ly = Math.floor(idx / 256);
          const wx = d.cx * 16 + lx;
          const wz = d.cz * 16 + lz;
          workerPool.broadcast({ type: 'edit', dim: d.dim, x: wx, y: ly, z: wz, b });
          if (d.dim === state.world.activeDim) updateLightAround(state.world, wx, ly, wz);
        }
        for (const [idx, v] of (d.meta || [])) {
          const lx = idx % 16;
          const lz = Math.floor(idx / 16) % 16;
          const ly = Math.floor(idx / 256);
          workerPool.broadcast({ type: 'meta', dim: d.dim, x: d.cx * 16 + lx, y: ly, z: d.cz * 16 + lz, v });
        }
      }
      minimap.reset();
    },
    onBlockRejected: (reason) => hud.show(tr('mpBlockRejected', { reason })),
    onWorldSync: (msg) => {
      if (net.role !== 'client') return;
      if (Number.isFinite(msg.worldTime)) state.worldTime = msg.worldTime;
      if (Number.isFinite(msg.dayCount)) state.dayCount = msg.dayCount;
      if (msg.worldDifficulty) state.worldDifficulty = msg.worldDifficulty;
      if (msg.weather) settings.weatherMode = msg.weather;
    },
    onChatMessage: (pkt) => hud.appendChatMessage(pkt),
    onWaypointShared: (pkt) => hud.appendChatMessage(pkt),
    onKicked: (reason) => {
      hud.show(reason);
      menu?.syncMpUI?.();
      hud.updateMpBadge({ online: false });
    },
    onPeersChanged: () => {
      menu?.syncMpUI?.();
      hud.updateMpBadge({ online: net.isOnline, role: net.role, peers: net.peerCount, ping: net.pingMs });
    },
  });

  input = createInput(canvas, state, settings, {
    unlockAudio() { audio.unlock(); },
    breakBlock: actions.breakBlock,
    placeBlock: actions.placeBlock,
    dropHeldItem: actions.dropHeldItem,
    dropCursorItem: hud.dropCursorItem,
    attackMelee: actions.attackMelee,
    triggerMissSwing: actions.triggerMissSwing,
    interactNpcOrCompanion: actions.interactNpcOrCompanion,
    useRelicSkill: actions.useRelicSkill,
    openQuestModal: hud.openQuestModal,
    closeQuestModal: hud.closeQuestModal,
    openCodexModal: hud.openCodexModal,
    closeCodexModal: hud.closeCodexModal,
    toggleBeacons() {
      settings.showBeacons = !settings.showBeacons;
      if ($('showBeacons')) $('showBeacons').checked = settings.showBeacons;
      saveSettings(settings);
      hud.show(tr(settings.showBeacons ? 'beaconsOnNotice' : 'beaconsOffNotice'));
    },
    toggleVehiclePilot() {
      if (rails.getRidden()) {
        rails.dismount(state.player);
        state.riddenCartId = null;
        hud.show(tr('cartDismounted'));
        return true;
      }
      const nearCart = rails.findNearest(state.player.pos, state.world.activeDim, 3.6);
      if (nearCart) {
        rails.board(nearCart.id);
        state.riddenCartId = nearCart.id;
        hud.show(tr('cartBoarded', { name: settings.language === 'en' ? (nearCart.kind === 'cargo' ? 'Cargo Minecart' : 'Minecart') : (nearCart.kind === 'cargo' ? '貨運礦車' : '鐵軌礦車') }));
        return true;
      }
      if (vehicles.getPiloted()) {
        vehicles.dismount(state.player);
        state.pilotedVehicleId = null;
        hud.show(tr('vehicleDismounted'));
        return true;
      }
      const nearV = vehicles.findNearest(state.player.pos, state.world.activeDim, 4.2);
      if (nearV) {
        vehicles.board(nearV.id);
        state.pilotedVehicleId = nearV.id;
        hud.show(tr('vehicleBoarded', { name: settings.language === 'en' ? (nearV.kind === 'skyship' ? 'Skyship' : 'Sailboat') : (nearV.kind === 'skyship' ? '浮空飛艇' : '遠航帆船') }));
        return true;
      }
      return false;
    },
    closeNpcModal: hud.closeNpcModal,
    closeCompanionModal: hud.closeCompanionModal,
    onDodgeRoll: actions.dodgeRoll,
    onDismount: actions.dismountMob,
    resetMining: hud.resetMining,
    show: hud.show,
    openInventory: hud.openInventory,
    closeInventory: hud.closeInventory,
    openWpDialog: hud.openWpDialog,
    closeWpDialog: hud.closeWpDialog,
    openMapModal: hud.openMapModal,
    closeMapModal: hud.closeMapModal,
    cycleCornerMap: hud.cycleCornerMap,
    mapZoomIn: hud.mapZoomIn,
    mapZoomOut: hud.mapZoomOut,
    mapRecenter: hud.mapRecenter,
    openCommandPanel: hud.openCommandPanel,
    closeCommandPanel: hud.closeCommandPanel,
    pause: menu.pause,
    autosave: menu.autosave,
    choose: hud.choose,
    renderHotbar: hud.renderHotbar,
    resetMinimap() { minimap.reset(); },
    onSpaceAir() {
      const { passiveAcc } = computeArmorStats(state.equipment);
      const canGlide = state.mode === 'creative' || Boolean(state.astralWings) || passiveAcc.has('HorizonGlider');
      const on = glider.toggleGlide(state.player, canGlide);
      if (canGlide) hud.show(tr(on ? 'gliderOn' : 'gliderOff'));
    },
    onGrapple() {
      const { passiveAcc } = computeArmorStats(state.equipment);
      const canGrapple = state.mode === 'creative' || passiveAcc.has('ResonanceGrapple');
      glider.fireGrapple(state.world, state.player, canGrapple);
    },
  });

  $('respawn').onclick = actions.respawn;

  hud.renderHotbar();
  hud.syncModeUI();
  input.bindEvents();
  menu.bindMenuUI();
  menu.bindSettingsUI();
  menu.applyLanguage();
  document.body.classList.toggle('reduced-motion', !!settings.reducedMotion);
  actions.resetWorld(seed.value);
  net.setWorld(state.world, state.currentSeedText);
  storage.hydrateFromIdb(() => menu.renderWorlds());

  const urlParams = new URLSearchParams(location.search);
  const inviteRoom = urlParams.get('room');
  if (inviteRoom && $('mpJoinCode')) {
    $('mpJoinCode').value = inviteRoom.trim().toUpperCase().slice(0, 10);
    hud.show(tr('mpRoomInviteNotice', { code: $('mpJoinCode').value }));
  }

  const debugMode = urlParams.has('debug');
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
    workerCount: workerPool.count,
    workerActive: workerPool.count > 0,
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
    mpRole: net.role,
    mpPeers: net.peerCount,
    mpPing: net.pingMs,
    playerSkinPreset: settings.playerSkin?.preset || 'seiran_explorer',
  });

  Object.defineProperty(window, 'atwDiagnostics', { value: diag, configurable: false });
  Object.defineProperty(window, 'horizonDiagnostics', { value: diag, configurable: false });

  if (debugMode) {
    const debugApi = {
      teleport(x, y, z) {
        state.player.pos = { x: Number(x), y: Number(y), z: Number(z) };
        state.player.vy = 0;
        state.player.fallStartY = null;
        workerPool.updateTargets();
        return { ...state.player.pos };
      },
      setBlock(x, y, z, b) {
        const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z), bv = Number(b);
        const ok = state.world.set(bx, by, bz, bv);
        if (ok) {
          state.ready = false;
          updateLightAround(state.world, bx, by, bz);
          workerPool.broadcast({ type: 'edit', dim: state.world.activeDim, x: bx, y: by, z: bz, b: bv });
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
        return actions.travelToDimension(dimId, 0, 0);
      },
      save() {
        return menu.autosave(true);
      },
      state() {
        return { ...diag(), worldId: state.currentWorldId, worldName: state.currentWorldName, time: state.worldTime };
      },
    };
    Object.defineProperty(window, 'atwDebug', { value: debugApi, configurable: false });
    Object.defineProperty(window, 'horizonDebug', { value: debugApi, configurable: false });
  }

  function frame(now) {
    const raw = (now - state.last) / 1000;
    state.last = now;
    const dt = Math.min(.05, Math.max(0, raw));
    const nowMs = Date.now();
    const remotePlayersPre = net.isOnline ? net.getRemotePlayers(nowMs) : [];
    const remoteCollisionBoxes = net.isOnline ? getRemotePlayerCollisionBoxes(remotePlayersPre, state.world.activeDim) : null;
    if (state.playing && !state.dead) {
      const nowSec = now / 1000;
      state.worldTime = (state.worldTime + dt / 1200) % 1;
      state.attackCooldown = Math.max(0, (state.attackCooldown || 0) - dt);
      state.localSwingTimer = Math.max(0, (state.localSwingTimer || 0) - dt);
      state.equipDip = Math.max(0, (state.equipDip || 0) - dt * 4.5);
      const evMods = worldEvents.getModifiers();
      relics.step(dt * (evMods.relicCdMult || 1));
      const activeFest = getActiveFestival(state.dayCount || 0, weather.getSeason()?.id);
      if (activeFest && activeFest.id !== lastFestId) {
        lastFestId = activeFest.id;
        actions.grantCodexAchievements?.(codex.recordFestival(activeFest.id));
        hud.show(tr('festivalStarted', { name: settings.language === 'en' ? activeFest.enName : activeFest.name }));
      }
      hud.updateFestivalBadge?.(activeFest);
      worldEvents.step(dt, {
        dim: state.world.activeDim,
        playerPos: state.player.pos,
        bossActive: Boolean(bossManager.getActiveBoss()),
        onSpawnDrop: (id, qty, x, y, z, meta) => entities.spawnDrop(id, qty, x, y, z, meta),
        onEventStart: (def) => hud.show(tr('eventStartedNotice', { name: settings.language === 'en' ? def.enName : def.name })),
        onEventEnd: (def) => hud.show(tr('eventEndedNotice', { name: settings.language === 'en' ? def.enName : def.name })),
      });
      hud.updateEventBanner?.(worldEvents.getHudInfo());
      if ((state.buffs?.regenUntil || 0) > nowSec && state.mode === 'survival') {
        regenBuffAcc += dt;
        if (regenBuffAcc >= 2.5) {
          regenBuffAcc -= 2.5;
          state.health = Math.min(20, state.health + 1);
          hud.renderVitals();
        }
      }
      if ((state.buffs?.lotusUntil || 0) > nowSec) {
        state.temperature = 50;
      }
      const farmUpdates = stepFarming(state.world, dt, state.player.pos, weather.getSeason()?.id, weather.effectiveWeather(getCachedBiome(state.player.pos.x, state.player.pos.z), state.worldTime, settings.weatherMode), {
        cropMult: activeFest?.cropMult || 1.0,
      });
      if (farmUpdates.length > 0) {
        for (const fu of farmUpdates) {
          workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: fu.x, y: fu.y, z: fu.z, v: fu.meta });
        }
        state.ready = false;
      }
      hud.updateAttackCharge?.();
      const mobDimKey = `${state.world.seed}:${state.world.activeDim}`;
      if (mobDimKey !== restoredMobDimKey) {
        restoredMobDimKey = mobDimKey;
        restoredMobChunks.clear();
      }
      mobChunkSyncAcc += dt;
      if (mobChunkSyncAcc >= 0.35) {
        mobChunkSyncAcc = 0;
        for (const [ck, ch] of state.world.chunks) {
          if (!restoredMobChunks.has(ck)) {
            restoredMobChunks.add(ck);
            mobSystem.restoreForChunk(state.world, state.world.activeDim, ch.cx, ch.cz);
          }
        }
        cachedSettlements = getSettlementsInRange(state.player.pos.x, state.player.pos.z, 520, state.world.activeDim, state.world.seed, sampleColumn);
        const stableSettlements = [...cachedSettlements].sort((a, b) => a.id.localeCompare(b.id));
        for (const s of stableSettlements) {
          const sck = key(chunkCoord(s.ax), chunkCoord(s.az));
          if (state.world.chunks.has(sck)) {
            npcSystem.spawnForSettlement(s, state.dayCount || 0, stableSettlements);
          }
        }
        const litRes = updateSettlementLighting(state.world, state.worldTime, state.world.seed, sampleColumn);
        if (litRes.coords?.length > 0) {
          state.ready = false;
          for (const lc of litRes.coords) {
            updateLightAround(state.world, lc.x, lc.y, lc.z);
            workerPool.broadcast({ type: 'edit', dim: state.world.activeDim, x: lc.x, y: lc.y, z: lc.z, b: lc.block });
            workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: lc.x, y: lc.y, z: lc.z, v: lc.meta });
          }
        }
        const astQuest = state.quests?.active?.q_sunken_astrolabe;
        if (astQuest && !astQuest.target && state.world.activeDim === 'overworld') {
          const found = findNearestStructure(state.player.pos.x, state.player.pos.z, state.world.seed, sampleColumn, 'sunken_astrolabe');
          if (found) astQuest.target = { x: found.x, y: found.y, z: found.z, dim: 'overworld', type: found.type };
        }
        actions.grantCodexAchievements?.(codex.recordBiome(getCachedBiome(state.player.pos.x, state.player.pos.z)));
        state.quests?.onExplore?.(state.player.pos, getCachedBiome(state.player.pos.x, state.player.pos.z), [], state.world.activeDim);
        const awakened = bossManager.checkAltarProximity(state.world, state.player.pos, state.world.activeDim, state.defeatedBosses, state.worldDifficulty);
        if (awakened) {
          audio.playBossRoar?.();
          hud.show(tr('bossAwakened', { name: tr(`boss_${awakened.id}`) }));
        }
      }
      stepDodge(state, dt);
      let mountedMob = state.mountedMobId ? mobSystem.getMobById(state.mountedMobId) : null;
      if (state.mountedMobId && (!mountedMob || mountedMob.dead || (mountedMob.dim && mountedMob.dim !== state.world.activeDim))) {
        state.mountedMobId = null;
        mountedMob = null;
      }
      const pxBefore = state.player.pos.x, pzBefore = state.player.pos.z;
      const pushVec = fluid.flowVectorAt(state.world, state.player.pos.x, state.player.pos.y + 0.5, state.player.pos.z);
      if ((state.dodgeIframes || 0) > 0 && state.dodgeDir) {
        pushVec.x += state.dodgeDir.x * 5.0;
        pushVec.z += state.dodgeDir.z * 5.0;
      }
      const frameArmor = state.mode === 'survival' ? computeArmorStats(state.equipment) : null;
      const featherLvl = (frameArmor?.passiveAcc?.has('feather_fall') ? 1 : 0) + ((state.featherFallUntil || 0) > nowSec ? 1 : 0);
      const canSprint = state.mode !== 'survival' || settings.survivalDifficulty !== 'full' || (state.hunger ?? 20) >= 6;
      const dimCfg = getDimension(state.world.activeDim);
      const activeBossPre = bossManager.getActiveBoss();
      const effGravScale = (activeBossPre?.id === 'astral_weaver' && activeBossPre.gravityPulse)
        ? dimCfg.gravityScale * 0.45
        : dimCfg.gravityScale;
      if ((state.sleeping || 0) > 0) {
        state.acc = 0;
        state.sleeping -= dt;
        if (state.sleeping <= 0) actions.completeSleep();
      } else {
        state.acc += dt;
        const vehPiloted = vehicles.getPiloted();
        const cartRidden = rails.getRidden();
        rails.step(state.world, dt, state.world.activeDim, cartRidden ? state.player : null, cartRidden ? state.keys : null, resonance, (cx, cy, cz) => {
          resonance.emitSound(cx, cy, cz, nowSec);
        });
        if (cartRidden) {
          state.acc = 0;
        } else if (vehPiloted) {
          vehicles.step(state.world, dt, state.world.activeDim, state.player, state.keys, activeFest?.vehicleMult || 1.0);
          state.acc = 0;
        } else {
          vehicles.step(state.world, dt, state.world.activeDim, null, null, 1.0);
        }
        while (state.acc >= 1 / 120) {
          if (state.mode === 'spectator' || (!glider.stepGlide(state.world, state.player, 1 / 120) && !glider.stepGrapple(state.world, state.player, 1 / 120))) {
            const swiftMult = (state.buffs?.swiftUntil || 0) > nowSec ? 1.35 : 1.0;
            const depthMult = 1 + (frameArmor?.depthStrider || 0) * 0.25;
            state.player.step(state.world, 1 / 120, state.keys, {
              canSprint,
              pushVec,
              gravityScale: effGravScale,
              noclip: state.mode === 'spectator',
              flySpeedMult: state.mode === 'spectator' ? (state.spectatorSpeed || 1) : 1,
              moveSpeedMult: swiftMult,
              swimSpeedMult: swiftMult * depthMult,
              solidBoxes: remoteCollisionBoxes,
            });
            if (net.isOnline) {
              resolvePlayerOverlap(state.world, state.player, remotePlayersPre, state.world.activeDim, 1 / 120, state.mode === 'spectator');
            }
          }
          if (state.mode === 'survival' && !state.dead) {
            const dmg = fallDamage(state.player.lastFallDist, featherLvl);
            if (dmg > 0) actions.applyDamage(dmg, tr('fallDeath'));
          }
          state.acc -= 1 / 120;
        }
        if (mountedMob) {
          if (mountedMob.type === 'skywing' && state.keys.has('Space')) {
            state.player.vy = Math.min(5.2, state.player.vy + 22 * dt);
          } else if (mountedMob.type === 'magma_strider') {
            const belowB = state.world.get(Math.floor(state.player.pos.x), Math.floor(state.player.pos.y - 0.15), Math.floor(state.player.pos.z));
            if (belowB === B.Lava) {
              state.player.pos.y = Math.floor(state.player.pos.y - 0.15) + 1.02;
              state.player.vy = Math.max(0, state.player.vy);
              state.player.grounded = true;
            }
          }
        }
      }

      if (state.mode === 'survival' && frameArmor?.passiveAcc?.has('frost_walker') && !state.player.flying) {
        const fx0 = Math.floor(state.player.pos.x);
        const fy0 = Math.floor(state.player.pos.y - 0.1);
        const fz0 = Math.floor(state.player.pos.z);
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const tx = fx0 + dx, tz = fz0 + dz;
            if (state.world.get(tx, fy0, tz) === B.Water && (state.world.getMeta(tx, fy0, tz) & 7) === 0 && state.world.get(tx, fy0 + 1, tz) === B.Air) {
              if (state.world.set(tx, fy0, tz, B.Ice)) actions.onWorldBlockChanged(tx, fy0, tz, B.Ice);
            }
          }
        }
      }

      if (state.world.activeDim === 'aetheris' && state.player.pos.y < -16) {
        actions.travelToDimension('overworld', state.player.pos.x, state.player.pos.z, tr('dimAetherFallNotice'), true);
      } else if (state.world.activeDim === 'astral_rift' && state.player.pos.y < -20) {
        actions.travelToDimension('astral_rift', 0, 0);
      }

      const haz = fluid.fluidHazardAt(state.world, state.player.pos);
      if (haz.inLava && state.mode === 'survival' && mountedMob?.type !== 'magma_strider') {
        state.burnAcc = (state.burnAcc || 0) + dt;
        if (state.burnAcc >= 0.6) { state.burnAcc -= 0.6; actions.applyDamage(2, tr('lavaDeath')); }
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

      falling.step(state.world, dt, actions.onWorldBlockChanged, (id, x, y, z) => {
        if (state.mode === 'survival') entities.spawnDrop(id, 1, x, y, z);
      });
      const fluidChanged = [];
      fluid.step(state.world, dt, {
        onChanged: (wx, wy, wz, bVal) => {
          state.ready = false;
          fluidChanged.push([wx, wy, wz]);
          workerPool.broadcast({ type: 'edit', dim: state.world.activeDim, x: wx, y: wy, z: wz, b: bVal });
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
      const magnetRadius = (pAcc.has('MagnetRing') || pAcc.has('magnet')) ? 4.4 : 1.10;
      const dropPlayerPos = state.mode === 'spectator' ? null : state.player.pos;
      const picked = entities.step(state.world, dt, dropPlayerPos, state.mode === 'survival' ? state.inventory : null, {
        magnetRadius,
        flowVecFn: (w, wx, wy, wz) => fluid.flowVectorAt(w, wx, wy, wz),
        onFlareLand: (posAir) => {
          if (state.world.set(posAir.x, posAir.y, posAir.z, B.Torch)) actions.onWorldBlockChanged(posAir.x, posAir.y, posAir.z, B.Torch);
        },
        onProjectileStep: (p) => {
          if (p.kind === 'mob_bolt') {
            if (state.mode === 'survival' && !state.dead && Math.hypot(p.x - state.player.pos.x, p.y - (state.player.pos.y + 0.9), p.z - state.player.pos.z) < 0.85) {
              actions.applyDamage(p.damage || 3, tr('mobDeath', { type: p.mobType || 'mob' }), { x: p.x, y: p.y, z: p.z }, { isProjectile: true, combat: true });
              return true;
            }
            return false;
          }
          if (p.kind !== 'arrow' && p.kind !== 'bolt' && p.kind !== 'nature_bolt' && p.kind !== 'frost_orb') return false;
          const boss = bossManager.getActiveBoss();
          if (boss && !boss.dead && (!boss.dim || boss.dim === state.world.activeDim)) {
            if (Array.isArray(boss.anchors)) {
              for (const a of boss.anchors) {
                if (a.alive && Math.hypot(p.x - a.x, p.y - (a.y + 0.6), p.z - a.z) <= 1.15) {
                  bossManager.breakAnchor(a.idx);
                  audio.playHit?.();
                  return true;
                }
              }
            }
            const bHitR = 1.1 * (boss.scale || 1.6);
            if (Math.hypot(p.x - boss.x, p.y - (boss.y + boss.height * 0.5), p.z - boss.z) <= bHitR) {
              if (p.kind === 'frost_orb') {
                const cooled = bossManager.applyFrostOrb({ x: p.x, y: p.y, z: p.z });
                if (cooled.cooled) {
                  audio.playSplash();
                  hud.show(tr('bossCooled'));
                }
              }
              const baseDmg = p.kind === 'nature_bolt' ? 11 : p.kind === 'bolt' ? 9 : p.kind === 'frost_orb' ? 5 : 7;
              const bossRes = bossManager.damageBoss(
                baseDmg,
                { projectileKind: p.kind, weaponId: p.kind === 'nature_bolt' ? 1091 : p.kind === 'frost_orb' ? 1086 : 1046 },
                { x: p.x, y: p.y, z: p.z },
                { defeatedBosses: state.defeatedBosses },
              );
              actions.handleBossDefeated(bossRes);
              audio.playHit?.();
              return true;
            }
          }
          for (const m of mobSystem.mobs) {
            if (!m || m.dead || (m.dim && m.dim !== state.world.activeDim)) continue;
            const hitR = 0.75 * (m.scale || 1) + 0.35;
            if (Math.hypot(p.x - m.x, p.y - (m.y + m.height * 0.5), p.z - m.z) <= hitR) {
              const wSlot = {
                id: p.kind === 'arrow' ? 1046 : p.kind === 'frost_orb' ? 1086 : p.kind === 'nature_bolt' ? 1091 : 1047,
                damage: p.kind === 'nature_bolt' ? 10 : p.kind === 'bolt' ? 9 : p.kind === 'frost_orb' ? 5 : 7,
                isProjectile: p.kind === 'arrow',
              };
              const dmgInfo = computeWeaponHit({ projectileKind: p.kind, voxelLight: m.light || 0 }, m, wSlot, false, null);
              const res = mobSystem.damageMob(m, dmgInfo, { x: p.vx * 0.2, z: p.vz * 0.2 });
              if (res.killed) {
                for (const [dropId, qty] of res.drops) entities.spawnDrop(dropId, qty, m.x, m.y + 0.5, m.z);
                state.quests?.onKill?.(m.type, 1);
              }
              audio.playHit?.();
              return true;
            }
          }
          return false;
        },
      });
      if (picked.length > 0) {
        state.quests?.syncInventoryCounts?.(state.inventory);
        hud.renderHotbar();
      }

      const heldSlotCur = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      const heldIdCur = state.mode === 'survival' ? (heldSlotCur ? heldSlotCur.id : 0) : state.hotbar[state.selected - 1];
      const accLantern = state.equipment?.acc1?.id === 1113 || state.equipment?.acc2?.id === 1113;
      const activeLightId = (heldIdCur === B.Torch || heldIdCur === B.Lantern || heldIdCur === B.SeaLanternBlock || heldIdCur === B.GlowCrystal || heldIdCur === B.Campfire || heldIdCur === 1113)
        ? heldIdCur
        : (accLantern ? 1113 : 0);
      const playerHeldLightLevel = activeLightId ? ((activeLightId === B.Lantern || activeLightId === 1113) ? 15 : 14) : 0;

      mobSystem.step(state.world, dt, {
        pos: state.player.pos,
        yaw: state.player.yaw,
        mode: state.mode,
        worldTime: state.worldTime,
        dayCount: state.dayCount || 0,
        worldDifficulty: state.worldDifficulty,
        mountedMobId: state.mountedMobId,
        playerHeldLightLevel,
      }, {
        onMobAttack: (mob) => {
          if (mob.attackType === 'ranged') {
            const dx = state.player.pos.x - mob.x;
            const dy = (state.player.pos.y + 1.0) - (mob.y + mob.height * 0.7);
            const dz = state.player.pos.z - mob.z;
            const dist = Math.hypot(dx, dy, dz) || 1;
            if (dist > 2.6) {
              entities.spawnProjectile('mob_bolt', { x: mob.x, y: mob.y + mob.height * 0.7, z: mob.z }, { x: dx / dist, y: dy / dist, z: dz / dist }, 18);
              const prj = entities.projectiles[entities.projectiles.length - 1];
              if (prj) {
                prj.damage = mob.damage || 3;
                prj.mobType = mob.type;
              }
              return;
            }
          }
          actions.applyDamage(mob.damage || 3, tr('mobDeath', { type: mob.type }), { x: mob.x, y: mob.y, z: mob.z }, { combat: true });
        },
      });

      const npcWeather = weather.effectiveWeather(getCachedBiome(state.player.pos.x, state.player.pos.z), state.worldTime, settings.weatherMode);
      const stableSettlementsStep = [...cachedSettlements].sort((a, b) => a.id.localeCompare(b.id));
      npcSystem.step(state.world, dt, {
        dim: state.world.activeDim,
        worldTime: state.worldTime,
        dayCount: state.dayCount || 0,
        weather: npcWeather,
        mobs: mobSystem.mobs,
        playerPos: state.player.pos,
        settlements: stableSettlementsStep,
        onDoorMetaChange: (dx, dy, dz, meta) => {
          state.ready = false;
          workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: dx, y: dy, z: dz, v: meta });
        },
        onSentinelHit: (target, dmg) => {
          const res = mobSystem.damageMob(target, { damage: dmg }, null);
          if (res.killed) {
            for (const [dropId, qty] of res.drops) entities.spawnDrop(dropId, qty, target.x, target.y + 0.5, target.z);
          }
        },
        onCompanionAttack: (target, dmg) => {
          const res = mobSystem.damageMob(target, { damage: dmg }, null);
          if (res.killed) {
            for (const [dropId, qty] of res.drops) entities.spawnDrop(dropId, qty, target.x, target.y + 0.5, target.z);
            state.quests?.onKill?.(target.type, 1);
          }
        },
      });
      if (state.quests?.active?.q_caravan_escort) {
        const wanderer = npcSystem.npcs.find(n => n.role === 'wandering_astrologer' && n.dim === state.world.activeDim);
        if (wanderer) {
          state.quests.onEscortStep({ x: wanderer.x, y: wanderer.y, z: wanderer.z }, null, wanderer.hp > 0, dt, state.player.pos);
        }
      }

      bossManager.step(state.world, dt, {
        pos: state.player.pos,
        dim: state.world.activeDim,
        mode: state.mode,
        worldDifficulty: state.worldDifficulty,
      }, {
        onBossAttack: (boss, kind, dmg, src) => {
          if (kind === 'hydro_beam' || kind === 'beam') audio.playBossBeam?.();
          actions.applyDamage(dmg, tr('mobDeath', { type: boss.id }), src, { combat: true });
        },
        onTelegraph: (boss) => audio.playBossTelegraph?.(boss.id, boss.telegraphKind),
        onBossVfx: (boss, vfx) => {
          audio.playBossAttack?.(boss.id, vfx.kind);
          particles.spawnBurst?.(vfx.x, vfx.y + 0.5, vfx.z, vfx.particleColors, vfx.particleCount, vfx.particleStyle);
        },
        onPhaseChange: () => audio.playBossRoar?.(),
      });

      resonanceAcc += dt;
      if (resonanceAcc >= 0.25) {
        resonanceAcc = 0;
        const resWeather = weather.effectiveWeather(getCachedBiome(state.player.pos.x, state.player.pos.z), state.worldTime, settings.weatherMode);
        resonance.scanAndSolve(state.world, state.player.pos, {
          daylight: skyState(state.worldTime).daylight,
          weather: resWeather,
          timeSec: nowSec,
          playerPos: state.player.pos,
          mobs: mobSystem.mobs,
          carts: rails.carts,
        });
      }
      resonance.applyActuators(
        state.world,
        state.player,
        dt,
        () => hud.show(tr('warpNotice')),
        (gx, gy, gz, v) => {
          state.ready = false;
          workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: gx, y: gy, z: gz, v });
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
          if (groundBlk) {
            audio.playStep(groundBlk);
            if (!state.player.crouching) resonance.emitSound(state.player.pos.x, state.player.pos.y, state.player.pos.z, nowSec);
          }
        }
      } else {
        state.stepDist = 0;
      }
      workerPool.updateTargets();
      if (net.role === 'client') {
        net.syncVisibleChunks(state.world.activeDim, state.targets);
      }
      state.hit = state.mode === 'spectator' ? null : ray(state.world, state.player.eye(), state.player.direction());

      if (state.mode === 'survival' && !state.dead) {
        const heldSlot = state.inventory[state.selected - 1];
        if (state.mouseHeld && state.hit && blockOf(state.hit.block).breakable) {
          const tk = `${state.hit.x},${state.hit.y},${state.hit.z}`;
          if (tk !== state.mineTarget) {
            state.mineTarget = tk;
            state.mineProgress = 0;
          }
          const spd = miningSpeed(state.hit.block, heldSlot, (state.buffs?.hasteUntil || 0) > nowSec);
          state.mineProgress += (dt * spd) / Math.max(0.05, blockOf(state.hit.block).hardness);
          hud.updateMineRing();
          if (state.mineProgress >= 1) {
            actions.breakBlock(state.hit);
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
              actions.applyDamage(1, tr('drownDeath'), null, { ignoreArmor: true });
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
        if (physDmg.hungerDmg > 0) actions.applyDamage(physDmg.hungerDmg, tr('starveDeath'), null, { ignoreArmor: true });
        if (physDmg.tempDmg > 0) actions.applyDamage(physDmg.tempDmg, (state.temperature ?? 50) < 50 ? tr('freezeDeath') : tr('heatDeath'), null, { ignoreArmor: true });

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
      actions.cancelSleep();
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

    if (workerPool.hasPendingWork()) {
      state.ready = false;
      workerPool.scheduleChunkJob();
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
    audio.updateAmbient(dt, state.playing && !state.dead, daylight, activeWeather, curBiome, state.world.activeDim);
    const underwater = !state.preview && state.player.submerged(state.world);
    const playerSkyLight = unpackSky(state.world.getLight(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)));
    const activeBoss = bossManager.getActiveBoss();
    const hudBoss = (state.started && !state.preview && !state.dead) ? bossManager.getHudBoss(state.player.pos, state.world.activeDim) : null;
    hud.updateBossBar(hudBoss);
    music.step(dt, state.playing && !state.dead, {
      eyeY: eye.y,
      underwater,
      daylight,
      weather: activeWeather,
      activeDim: state.world.activeDim,
      bossActive: Boolean(activeBoss),
    });
    const wildGeom = wildlife.buildGeometry(particles);
    const wGeom = weather.buildWeatherGeometry(eye, curBiome, state.worldTime, settings.weatherMode, {
      world: state.world,
      dimId: state.world.activeDim,
      playerSkyLight,
    });
    const fGeom = falling.buildGeometry();
    const eGeom = entities.buildGeometry({ skipTexturedBlocks: true, tilePalette: activePackPalette });
    const texturedDrops = entities.buildTexturedBlockDrops(state.world, activePackPalette);
    const mGeom = mobSystem.buildGeometry(state.world.activeDim);
    const dimNpcs = npcSystem.npcs.filter(n => n.dim === state.world.activeDim);
    const dimComp = npcSystem.companion && npcSystem.companion.recruited && npcSystem.companion.dim === state.world.activeDim ? npcSystem.companion : null;
    const nGeomRaw = buildNpcGeometry(dimNpcs, dimComp, now / 1000);
    const npcGeom = nGeomRaw.pos.length > 0 ? { positions: nGeomRaw.pos, colors: nGeomRaw.col } : null;
    const bGeom = bossManager.buildGeometry(state.world.activeDim);
    const gGeom = glider.buildGeometry(state.player.pos);
    const rGeom = resonance.buildGeometry(now / 1000);
    const vGeom = vehicles.buildGeometry(state.world.activeDim, now / 1000);
    const railCartGeom = rails.buildGeometry(state.world.activeDim, now / 1000);
    const evGeom = worldEvents.buildGeometry(state.player.pos, state.world.activeDim, now / 1000);
    const relGeom = relics.buildGeometry(state.world.activeDim);
    const festNow = getActiveFestival(state.dayCount || 0, weather.getSeason()?.id);
    const festGeom = festNow ? buildFestivalGeometry(state.player.pos, festNow, now / 1000) : null;
    const beaconGeom = buildWaypointBeaconsGeometry(state.waypoints, state.world.activeDim, state.player.pos, now / 1000, settings.showBeacons !== false);

    const hMoveSpeed = Math.hypot(state.player.pos.x - (state._prevPx ?? state.player.pos.x), state.player.pos.z - (state._prevPz ?? state.player.pos.z)) / Math.max(0.001, dt);
    state._prevPx = state.player.pos.x;
    state._prevPz = state.player.pos.z;
    if ((state.localSwingTimer || 0) > 0.01) localAnimState = 'attack';
    else if (glider.gliding) localAnimState = 'glide';
    else if (underwater) localAnimState = 'swim';
    else if (!state.player.grounded && !state.player.flying) localAnimState = 'jump';
    else if (state.player.crouching) localAnimState = 'crouch';
    else if (hMoveSpeed > 5.5) localAnimState = 'run';
    else if (hMoveSpeed > 0.35) localAnimState = 'walk';
    else localAnimState = 'idle';
    localAnimPhase += dt * (localAnimState === 'run' ? 9 : localAnimState === 'walk' ? 6 : 2.2);

    if (net.isOnline) {
      net.step(dt, nowMs, { mobs: mobSystem.mobs, boss: activeBoss });
    }
    const remotePlayers = net.isOnline ? net.getRemotePlayers(nowMs) : [];
    const remoteGeom = remotePlayers.length > 0 ? buildRemotePlayersGeometry(remotePlayers, state.world.activeDim, now / 1000) : null;

    const parts = [wildGeom, wGeom, fGeom, eGeom, mGeom, npcGeom, bGeom, gGeom, rGeom, remoteGeom, vGeom, railCartGeom, evGeom, relGeom, festGeom, beaconGeom].filter(g => g && g.positions.length > 0);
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
    if (texturedDrops && texturedDrops.indices && texturedDrops.indices.length > 0) {
      extraGeom = { positions: extraGeom.positions, colors: extraGeom.colors, texturedDrops };
    }
    const localHeldSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const localHeldId = state.mode === 'survival' ? (localHeldSlot ? localHeldSlot.id : 0) : state.hotbar[state.selected - 1];
    const localShadowPos = buildLocalPlayerShadowGeometry(
      state.player,
      settings.playerSkin,
      localAnimState,
      localAnimPhase,
      now / 1000,
      state.mode,
      localHeldId,
    );
    const remotePosLen = remoteGeom?.positions?.length || 0;
    const scTotal = localShadowPos.length + remotePosLen;
    let shadowCasters = null;
    if (scTotal >= 9) {
      if (scTotal > shadowCasterBuf.length) {
        shadowCasterBuf = new Float32Array(Math.max(scTotal, shadowCasterBuf.length * 2));
      }
      if (localShadowPos.length > 0) shadowCasterBuf.set(localShadowPos, 0);
      if (remotePosLen > 0) shadowCasterBuf.set(remoteGeom.positions, localShadowPos.length);
      shadowCasters = shadowCasterBuf.subarray(0, scTotal);
    }
    const shadowDecals = buildPlayerShadowDecals(state.world, state.player, remotePlayers, state.world.activeDim, state.mode);
    const shadowCastersKey = `${Math.round(state.player.pos.x * 8)},${Math.round(state.player.pos.y * 8)},${Math.round(state.player.pos.z * 8)}:${localAnimState}:${remotePlayers.map(p => `${p.id}@${Math.round(p.x * 6)},${Math.round(p.y * 6)},${Math.round(p.z * 6)}`).join('|')}`;
    if (shadowCasters || shadowDecals.positions.length > 0) {
      extraGeom = {
        ...extraGeom,
        shadowCasters,
        shadowDecals,
      };
    }
    if (settings.showViewmodel !== false && !state.preview && state.mode !== 'spectator' && !vehicles.getPiloted()) {
      state.bobPhase = (state.bobPhase || 0) + dt * Math.min(10, hMoveSpeed * 1.45);
      const vmSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      const vmGeom = buildFirstPersonViewmodel(eye, dir, state.player.yaw, state.player.pitch, {
        heldId: localHeldId,
        skin: settings.playerSkin,
        swing: Math.max(0, Math.min(1, (state.localSwingTimer || 0) / 0.28)),
        mineProgress: state.mode === 'survival' && state.mouseHeld ? state.mineProgress : 0,
        equipDip: state.equipDip || 0,
        bobPhase: state.bobPhase,
        moveSpeed: hMoveSpeed,
        enchanted: Boolean(vmSlot?.enchants && Object.keys(vmSlot.enchants).length > 0),
        shieldActive: (state.shieldUntil || 0) > now / 1000,
      });
      extraGeom = { ...extraGeom, viewmodel: vmGeom };
    }
    const dimInfo = getDimension(state.world.activeDim);
    const { passiveAcc: framePassive } = computeArmorStats(state.equipment);
    const nightVision = (framePassive.has('NightCrystalLens') || (state.nightVisionUntil || 0) > now / 1000) ? 1.0 : 0.0;
    const highlightBox = state.hit ? blockCollisionBox(state.hit.block, state.world.getMeta(state.hit.x, state.hit.y, state.hit.z)) : null;

    let heldLight = null;
    if (!state.preview) {
      const hSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
      const hId = state.mode === 'survival' ? (hSlot ? hSlot.id : 0) : state.hotbar[state.selected - 1];
      const hasAccLantern = state.equipment?.acc1?.id === 1113 || state.equipment?.acc2?.id === 1113;
      const lid = (hId === B.Torch || hId === B.Lantern || hId === B.SeaLanternBlock || hId === B.GlowCrystal || hId === B.Campfire || hId === 1113)
        ? hId
        : (hasAccLantern ? 1113 : 0);
      if (lid) {
        const isCyan = lid === B.GlowCrystal || lid === B.SeaLanternBlock;
        const isLant = lid === B.Lantern || lid === 1113;
        heldLight = {
          x: eye.x,
          y: eye.y - 0.15,
          z: eye.z,
          range: isLant ? 13 : isCyan ? 12 : 11,
          color: isCyan ? [0.46, 0.96, 0.90] : isLant ? [1.0, 0.86, 0.50] : [1.0, 0.78, 0.42],
        };
      }
    }
    const rawCompLight = npcSystem.getCompanionLight(state.world.activeDim);
    const companionLight = rawCompLight
      ? {
          x: rawCompLight.x,
          y: rawCompLight.y,
          z: rawCompLight.z,
          range: rawCompLight.range,
          color: rawCompLight.color || [rawCompLight.r ?? 1.0, rawCompLight.g ?? 0.84, rawCompLight.b ?? 0.45],
        }
      : null;

    const env = {
      weather: activeWeather,
      season: weather.getSeason(),
      lightning: weather.getLightningFlash(),
      rainMist: weather.intensity,
      aurora: Math.min(1.5, (dimInfo.aurora || 0) + (worldEvents.getModifiers().auroraBoost || 0)),
      worldChanges: state.world.changes,
      dim: dimInfo,
      playerSkyLight,
      nightVision,
      highlightBox,
      heldLight,
      companionLight,
      shadowCastersKey,
      mineProgress: state.mode === 'survival' && state.mouseHeld ? state.mineProgress : 0,
    };
    state.metrics = renderer.draw(eye, dir, state.hit, settings.radius, settings.fov, state.worldTime, now / 1000, settings.fog, underwater, extraGeom, env);
    if (net.isOnline && state.playing) {
      hud.updateNameplates(projectNameplates(remotePlayers, state.world.activeDim, renderer.getViewProj(), innerWidth, innerHeight, eye));
    } else {
      hud.updateNameplates([]);
    }
    if (state.wantScreenshot) {
      state.wantScreenshot = false;
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `above-the-world-${Date.now()}.png`;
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
      hud.updateStats(renderer.name, workerPool.count, { online: net.isOnline, role: net.role, peers: net.peerCount, ping: net.pingMs });
      hud.updateMpBadge({ online: net.isOnline, role: net.role, peers: net.peerCount, ping: net.pingMs });
      hud.updateXpAndBuffs?.();
      hud.updateRelicHud?.();
      if (debugMode) debugpanel.textContent = JSON.stringify(diag());
    }
    if (state.playing) {
      hud.updateCompassAndTarget();
      hud.updateQuestTracker?.(cachedSettlements);
      if (!$('mapWrap').hidden && !$('hud').classList.contains('hud-min')) {
        const overlayMarkers = [
          ...(state.quests?.getMinimapMarkers?.(cachedSettlements, npcSystem) || []),
          ...getRemotePlayerMinimapMarkers(remotePlayers, state.world.activeDim),
        ];
        const cornerSpan = state.mapCornerMode === 'wide' ? 192 : state.mapCornerMode === 'large' ? 128 : 64;
        minimap.render(state.world, state.player, state.waypoints, false, {
          scanBlocks: cornerSpan,
          markers: overlayMarkers,
          companion: npcSystem.companion,
          boss: activeBoss && !activeBoss.dead ? activeBoss : null,
          bossLabel: activeBoss ? tr(`boss_${activeBoss.id}`) : '',
        });
      }
    }
    if ($('mapDialog')?.open) {
      hud.renderBigMap(false);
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
