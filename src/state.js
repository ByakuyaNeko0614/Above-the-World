// 遊戲執行時期狀態容器與初始工廠（純邏輯，不碰 DOM）。
import { SEA } from './constants.js';
import { DEFAULT_HOTBAR } from './blocks.js';
import { seedOf, generateRandomSeed } from './noise.js';
import { World } from './world.js';
import { Player } from './physics.js';
import { createInventory } from './inventory.js';
import { WAYPOINT_COLORS } from './waypoints.js';

export const GAME_MODES = Object.freeze(['creative', 'survival', 'spectator']);

export function createGameState(settings, seedText = '', initialMode = 'creative') {
  const effectiveSeed = typeof seedText === 'string' && seedText.trim() ? seedText.trim() : generateRandomSeed();
  const world = new World(seedOf(effectiveSeed));
  const mode = GAME_MODES.includes(initialMode) ? initialMode : 'creative';
  return {
    world,
    player: new Player(),
    selected: 1,
    playing: false,
    started: false,
    ready: false,
    hit: null,
    metrics: { calls: 0, triangles: 0, bytes: 0 },
    acc: 0,
    noticeUntil: 0,
    frames: 0,
    fps: 0,
    frameMs: 0,
    lastStat: 0,
    last: 0,
    lastAutoSave: 0,
    lastJob: 0,
    maxJob: 0,
    preview: true,
    targets: world.target(0, 0, settings.radius),
    targetKey: '',
    lastHitName: '',
    lastCompassText: '',
    currentWorldId: null,
    currentWorldName: '',
    currentSeedText: effectiveSeed,
    worldCreated: 0,
    worldTime: 0.14,
    dayCount: 0,
    sleeping: 0,
    nightVisionUntil: 0,
    featherFallUntil: 0,
    mode,
    spectatorSpeed: 1.0,
    inventory: createInventory(),
    equipment: { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null },
    craftGrid: [null, null, null, null, null, null, null, null, null],
    heldCursor: null,
    altarItem: null,
    discoveredRecipes: new Set(),
    activeStation: null,
    recipeCat: 'all',
    recipeQuery: '',
    recipeCraftableOnly: false,
    health: 20,
    hunger: 20,
    temperature: 50,
    survivalDifficulty: settings.survivalDifficulty || 'classic',
    oxygen: 10,
    lastDamageAgo: 99,
    drownAcc: 0,
    regenAcc: 0,
    spawn: { x: 0.5, y: SEA + 12, z: 0.5, dim: 'overworld' },
    dead: false,
    modalMode: null,
    mouseHeld: false,
    mineTarget: '',
    mineProgress: 0,
    invSwapIdx: -1,
    hotbar: [...DEFAULT_HOTBAR],
    keys: new Set(),
    waypoints: [],
    wpColor: WAYPOINT_COLORS[0],
    cmdHistory: [],
    stepDist: 0,
    wasInWater: false,
    wantScreenshot: false,
    lastDialogFocus: null,
    worldGenId: 0,
    inFlight: new Set(),
    streamed: new Set(),
  };
}
