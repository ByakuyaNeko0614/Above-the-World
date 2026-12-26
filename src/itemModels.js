// 共用 3D 體素物品／非立方體方塊模型建構器：供地面掉落物與第一人稱手持視角共用（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { blockTile, blockShape } from './blocks.js';
import { itemOf } from './items.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { hexToRgb01 } from './skins.js';

const SHADES = [0.88, 0.72, 1.0, 0.58, 0.94, 0.80];
const FACES = [
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
];

const box = (x, y, z, hx, hy, hz, rgb, extra = null) => (extra ? { x, y, z, hx, hy, hz, rgb, ...extra } : { x, y, z, hx, hy, hz, rgb });
const mix = (c, f) => [Math.min(1, Math.max(0, c[0] * f)), Math.min(1, Math.max(0, c[1] * f)), Math.min(1, Math.max(0, c[2] * f))];
const tint = (c, t, f) => [c[0] + (t[0] - c[0]) * f, c[1] + (t[1] - c[1]) * f, c[2] + (t[2] - c[2]) * f];

const WOOD = [0.54, 0.36, 0.20];
const WOOD_DK = [0.36, 0.23, 0.12];
const GOLD = [0.95, 0.78, 0.28];
const IRON = [0.76, 0.80, 0.84];
const DARK = [0.18, 0.20, 0.24];
const WHITE = [0.96, 0.97, 0.98];
const BONE = [0.94, 0.91, 0.82];
const GLASS = [0.76, 0.92, 0.96];
const LEAF = [0.30, 0.68, 0.34];

function tileRgb(tileIdx, tilePalette) {
  const pal = tilePalette || DEFAULT_TILES_RGB;
  const c = pal?.[tileIdx] ?? DEFAULT_TILES_RGB[tileIdx];
  return c ? [c[0] / 255, c[1] / 255, c[2] / 255] : [0.68, 0.72, 0.70];
}

export function isNonCubeBlockDrop(blockId) {
  if (!Number.isInteger(blockId) || blockId <= 0 || blockId >= 1000) return false;
  return blockShape(blockId) !== 'cube';
}

function buildSwordBoxes(c, isGoldGuard) {
  const guard = isGoldGuard ? GOLD : mix(c, 0.68);
  const edge = tint(c, WHITE, 0.42);
  return [
    box(0, -0.44, 0, 0.055, 0.045, 0.048, isGoldGuard ? GOLD : DARK),
    box(0, -0.32, 0, 0.036, 0.105, 0.036, WOOD_DK),
    box(0, -0.19, 0, 0.175, 0.036, 0.044, guard),
    box(-0.17, -0.16, 0, 0.032, 0.032, 0.038, guard),
    box(0.17, -0.16, 0, 0.032, 0.032, 0.038, guard),
    box(0, 0.04, 0, 0.072, 0.21, 0.028, c),
    box(0, 0.30, 0, 0.058, 0.12, 0.026, edge),
    box(0, 0.45, 0, 0.034, 0.065, 0.022, tint(c, WHITE, 0.62)),
    box(-0.045, 0.08, 0.004, 0.020, 0.24, 0.030, edge),
  ];
}

function buildPickaxeBoxes(c) {
  const dk = mix(c, 0.72);
  const hi = tint(c, WHITE, 0.35);
  return [
    box(0, -0.10, 0, 0.036, 0.38, 0.036, WOOD),
    box(0, -0.42, 0, 0.042, 0.055, 0.042, WOOD_DK),
    box(0, 0.26, 0, 0.078, 0.068, 0.058, dk),
    box(-0.16, 0.24, 0, 0.11, 0.055, 0.044, c, { rotZ: 0.22 }),
    box(0.16, 0.24, 0, 0.11, 0.055, 0.044, c, { rotZ: -0.22 }),
    box(-0.30, 0.15, 0, 0.085, 0.042, 0.036, hi, { rotZ: 0.68 }),
    box(0.30, 0.15, 0, 0.085, 0.042, 0.036, hi, { rotZ: -0.68 }),
  ];
}

function buildAxeBoxes(c) {
  const hi = tint(c, WHITE, 0.38);
  return [
    box(0, -0.08, 0, 0.036, 0.38, 0.036, WOOD),
    box(0, 0.26, 0, 0.068, 0.078, 0.052, mix(c, 0.72)),
    box(-0.13, 0.25, 0, 0.095, 0.135, 0.036, c),
    box(-0.22, 0.22, 0, 0.042, 0.165, 0.026, hi),
    box(-0.11, 0.10, 0, 0.075, 0.045, 0.030, c),
    box(0.08, 0.27, 0, 0.045, 0.058, 0.040, mix(c, 0.68)),
  ];
}

function buildShovelBoxes(c) {
  return [
    box(0, -0.14, 0, 0.034, 0.34, 0.034, WOOD),
    box(0, 0.16, 0, 0.052, 0.045, 0.044, mix(c, 0.70)),
    box(0, 0.30, 0, 0.125, 0.125, 0.030, c),
    box(0, 0.44, 0, 0.085, 0.042, 0.026, tint(c, WHITE, 0.38)),
  ];
}

function buildHoeBoxes(c) {
  return [
    box(0, -0.10, 0, 0.034, 0.36, 0.034, WOOD),
    box(0, 0.25, 0, 0.065, 0.055, 0.045, mix(c, 0.72)),
    box(-0.15, 0.25, 0, 0.12, 0.052, 0.036, c),
    box(-0.24, 0.16, 0, 0.048, 0.095, 0.030, tint(c, WHITE, 0.36)),
  ];
}

function buildSpearBoxes(c) {
  return [
    box(0, -0.12, 0, 0.030, 0.42, 0.030, WOOD),
    box(0, 0.24, 0, 0.058, 0.042, 0.048, GOLD),
    box(0, 0.35, 0, 0.072, 0.095, 0.028, c),
    box(0, 0.46, 0, 0.042, 0.062, 0.022, tint(c, WHITE, 0.45)),
  ];
}

function buildStaffBoxes(c, glow) {
  return [
    box(0, -0.08, 0, 0.034, 0.40, 0.034, WOOD_DK),
    box(0, 0.24, 0, 0.092, 0.038, 0.048, GOLD),
    box(-0.09, 0.36, 0, 0.030, 0.10, 0.032, GOLD),
    box(0.09, 0.36, 0, 0.030, 0.10, 0.032, GOLD),
    box(0, 0.39, 0, 0.088, 0.088, 0.088, c),
    box(0, 0.41, 0.03, 0.048, 0.048, 0.068, glow),
  ];
}

function buildGemBoxes(c) {
  const hi = tint(c, WHITE, 0.58);
  const dk = mix(c, 0.72);
  return [
    box(0, 0.02, 0, 0.21, 0.13, 0.095, c),
    box(0, 0.17, 0, 0.145, 0.09, 0.078, hi),
    box(0, -0.14, 0, 0.135, 0.09, 0.078, dk),
    box(0, -0.26, 0, 0.065, 0.065, 0.055, dk),
    box(0.07, 0.10, 0.065, 0.065, 0.075, 0.048, WHITE),
  ];
}

function buildIngotBoxes(c, crest = null) {
  const dk = mix(c, 0.72);
  const hi = tint(c, WHITE, 0.35);
  const list = [
    box(0, -0.10, 0, 0.28, 0.075, 0.15, dk),
    box(0, 0.01, 0, 0.23, 0.068, 0.125, c),
    box(0, 0.09, 0.01, 0.17, 0.032, 0.085, hi),
  ];
  if (crest) list.push(box(0, 0.11, 0.01, 0.065, 0.035, 0.055, crest));
  return list;
}

function buildBottleBoxes(liquid) {
  return [
    box(0, -0.14, 0, 0.165, 0.165, 0.135, GLASS),
    box(0, -0.16, 0, 0.132, 0.125, 0.112, liquid),
    box(0, 0.08, 0, 0.075, 0.085, 0.075, GLASS),
    box(0, 0.20, 0, 0.095, 0.042, 0.095, GLASS),
    box(0, 0.28, 0, 0.068, 0.055, 0.068, WOOD),
    box(-0.075, -0.11, 0.10, 0.028, 0.095, 0.028, WHITE),
  ];
}

function buildArmorBoxes(slot, c) {
  const hi = tint(c, WHITE, 0.26);
  const dk = mix(c, 0.65);
  if (slot === 'head') {
    return [
      box(0, 0.14, 0, 0.23, 0.11, 0.21, c),
      box(-0.18, -0.02, 0.02, 0.055, 0.14, 0.19, c),
      box(0.18, -0.02, 0.02, 0.055, 0.14, 0.19, c),
      box(0, -0.01, -0.15, 0.22, 0.16, 0.055, dk),
      box(0, 0.03, 0.17, 0.20, 0.045, 0.045, hi),
      box(0, -0.06, 0.16, 0.14, 0.05, 0.035, DARK),
    ];
  }
  if (slot === 'chest') {
    return [
      box(0, 0.02, 0, 0.20, 0.24, 0.11, c),
      box(-0.27, 0.15, 0, 0.105, 0.11, 0.115, hi),
      box(0.27, 0.15, 0, 0.105, 0.11, 0.115, hi),
      box(0, 0.24, 0, 0.095, 0.05, 0.12, dk),
      box(0, 0.04, 0.10, 0.075, 0.085, 0.032, hi),
    ];
  }
  if (slot === 'legs') {
    return [
      box(0, 0.20, 0, 0.22, 0.075, 0.105, dk),
      box(-0.12, -0.05, 0, 0.095, 0.22, 0.098, c),
      box(0.12, -0.05, 0, 0.095, 0.22, 0.098, c),
    ];
  }
  return [
    box(-0.13, -0.02, -0.02, 0.095, 0.16, 0.095, c),
    box(0.13, -0.02, -0.02, 0.095, 0.16, 0.095, c),
    box(-0.13, -0.14, 0.07, 0.10, 0.065, 0.12, dk),
    box(0.13, -0.14, 0.07, 0.10, 0.065, 0.12, dk),
  ];
}

function buildKeyBoxes(c) {
  return [
    box(0, 0.23, 0, 0.14, 0.14, 0.052, c),
    box(0, 0.23, 0.02, 0.065, 0.065, 0.058, tint(c, WHITE, 0.55)),
    box(0, -0.09, 0, 0.042, 0.24, 0.042, GOLD),
    box(0.10, -0.22, 0, 0.085, 0.036, 0.038, GOLD),
    box(0.08, -0.12, 0, 0.065, 0.032, 0.038, GOLD),
  ];
}

function buildTorchBoxes() {
  return [
    box(0, -0.14, 0, 0.068, 0.29, 0.068, WOOD),
    box(0, 0.17, 0, 0.072, 0.045, 0.072, [0.22, 0.16, 0.12]),
    box(0, 0.29, 0, 0.088, 0.115, 0.088, [1.0, 0.54, 0.12]),
    box(0, 0.37, 0, 0.056, 0.085, 0.056, [1.0, 0.94, 0.42]),
  ];
}

function buildNonCubeBlockBoxes(blockId, tilePalette) {
  const shape = blockShape(blockId);
  const top = tileRgb(blockTile(blockId, 2), tilePalette);
  const side = tileRgb(blockTile(blockId, 0), tilePalette);
  const bot = tileRgb(blockTile(blockId, 3), tilePalette);

  if (shape === 'torch') return buildTorchBoxes();
  if (shape === 'lantern') {
    const core = blockId === B.SoundSensor ? [0.42, 0.88, 1.0] : [1.0, 0.84, 0.40];
    return [
      box(0, -0.24, 0, 0.20, 0.06, 0.20, DARK),
      box(0, 0.0, 0, 0.16, 0.19, 0.16, core),
      box(0, 0.24, 0, 0.20, 0.06, 0.20, DARK),
      box(0, 0.35, 0, 0.08, 0.07, 0.04, IRON),
    ];
  }
  if (shape === 'cross_plant' || shape === 'crop') {
    const petal = blockId === B.SkyBlossom ? [0.62, 0.92, 1.0] : blockId === B.WildFlower ? [0.98, 0.56, 0.68] : top;
    return [
      box(0, -0.14, 0, 0.045, 0.24, 0.045, LEAF),
      box(-0.14, 0.14, 0, 0.10, 0.075, 0.075, petal),
      box(0.14, 0.14, 0, 0.10, 0.075, 0.075, petal),
      box(0, 0.14, -0.14, 0.075, 0.075, 0.10, petal),
      box(0, 0.14, 0.14, 0.075, 0.075, 0.10, petal),
      box(0, 0.18, 0, 0.075, 0.075, 0.075, GOLD),
    ];
  }
  if (shape === 'rail') {
    const powered = blockId === B.PoweredRail;
    const list = [
      box(0, -0.06, -0.28, 0.34, 0.032, 0.055, WOOD),
      box(0, -0.06, 0.0, 0.34, 0.032, 0.055, WOOD),
      box(0, -0.06, 0.28, 0.34, 0.032, 0.055, WOOD),
      box(-0.22, 0.01, 0, 0.045, 0.055, 0.42, powered ? GOLD : IRON),
      box(0.22, 0.01, 0, 0.045, 0.055, 0.42, powered ? GOLD : IRON),
    ];
    if (powered) list.push(box(0, 0.01, 0, 0.048, 0.04, 0.36, [1.0, 0.34, 0.22]));
    return list;
  }
  if (shape === 'campfire') {
    return [
      box(0, -0.18, 0, 0.34, 0.065, 0.085, WOOD_DK, { rotZ: 0 }),
      box(0, -0.18, 0, 0.085, 0.065, 0.34, WOOD),
      box(0, 0.04, 0, 0.16, 0.18, 0.16, [1.0, 0.48, 0.12]),
      box(0, 0.16, 0, 0.09, 0.14, 0.09, [1.0, 0.90, 0.35]),
    ];
  }
  if (shape === 'sign') {
    return [
      box(0, -0.18, 0, 0.055, 0.24, 0.055, WOOD_DK),
      box(0, 0.16, 0, 0.34, 0.20, 0.048, side),
    ];
  }
  if (shape === 'hopper') {
    return [
      box(0, 0.18, 0, 0.32, 0.14, 0.32, side),
      box(0, -0.06, 0, 0.20, 0.12, 0.20, mix(side, 0.85)),
      box(0, -0.26, 0, 0.11, 0.10, 0.11, mix(side, 0.72)),
    ];
  }
  if (shape === 'bed') {
    return [
      box(0, -0.06, 0, 0.30, 0.09, 0.38, [0.78, 0.28, 0.28]),
      box(0, 0.04, -0.24, 0.27, 0.055, 0.12, WHITE),
      box(0, -0.18, 0, 0.30, 0.05, 0.38, WOOD),
    ];
  }
  if (shape === 'enchant_table') {
    return [
      box(0, -0.08, 0, 0.34, 0.22, 0.34, [0.16, 0.14, 0.22]),
      box(0, 0.16, 0, 0.34, 0.045, 0.34, [0.72, 0.18, 0.24]),
      box(0, 0.28, 0, 0.14, 0.045, 0.11, [0.45, 0.92, 0.98]),
    ];
  }
  if (shape === 'beacon') {
    return [
      box(0, -0.22, 0, 0.30, 0.08, 0.30, DARK),
      box(0, 0.04, 0, 0.20, 0.20, 0.20, [0.46, 0.96, 0.92]),
      box(0, 0.28, 0, 0.26, 0.05, 0.26, GLASS),
    ];
  }
  if (shape === 'door') {
    return [box(0, 0, 0, 0.24, 0.42, 0.065, side, { faceRgbs: { top, bottom: bot, side } })];
  }
  if (shape === 'trapdoor' || shape === 'plate' || shape === 'timer_slab') {
    return [box(0, -0.06, 0, 0.34, shape === 'timer_slab' ? 0.14 : 0.06, 0.34, top, { faceRgbs: { top, bottom: bot, side } })];
  }
  if (shape === 'slab') {
    return [box(0, -0.06, 0, 0.34, 0.17, 0.34, side, { faceRgbs: { top, bottom: bot, side } })];
  }
  if (shape === 'stairs') {
    return [
      box(0, -0.14, 0, 0.34, 0.17, 0.34, side, { faceRgbs: { top, bottom: bot, side } }),
      box(0.17, 0.14, 0, 0.17, 0.17, 0.34, side, { faceRgbs: { top, bottom: bot, side } }),
    ];
  }
  if (shape === 'fence') {
    return [
      box(-0.20, 0, 0, 0.08, 0.34, 0.08, side),
      box(0.20, 0, 0, 0.08, 0.34, 0.08, side),
      box(0, 0.14, 0, 0.32, 0.055, 0.05, side),
      box(0, -0.10, 0, 0.32, 0.055, 0.05, side),
    ];
  }
  if (shape === 'bamboo' || shape === 'pillar') {
    const r = shape === 'bamboo' ? 0.11 : 0.22;
    return [box(0, 0, 0, r, 0.40, r, side, { faceRgbs: { top, bottom: bot, side } })];
  }
  return [box(0, 0, 0, 0.32, 0.32, 0.32, side, { faceRgbs: { top, bottom: bot, side } })];
}

export function getItemVoxelBoxes(id, tilePalette = null) {
  if (id > 0 && id < 1000) return buildNonCubeBlockBoxes(id, tilePalette);
  const it = itemOf(id);
  if (!it) return [box(0, 0, 0, 0.20, 0.20, 0.12, [0.75, 0.82, 0.88])];
  const c = hexToRgb01(it.color, [0.76, 0.84, 0.90]);
  const key = it.key;

  if (key === 'Diamond' || key === 'AstraliteGem' || key === 'LapisCrystal') return buildGemBoxes(c);
  if (key === 'CrystalShard' || key === 'StarEssence' || key === 'AncientRelicShard') {
    return [
      box(0, 0.02, 0, 0.095, 0.26, 0.095, c),
      box(-0.14, -0.06, 0.03, 0.068, 0.17, 0.068, tint(c, WHITE, 0.28), { rotZ: 0.35 }),
      box(0.14, -0.08, -0.02, 0.068, 0.15, 0.068, mix(c, 0.82), { rotZ: -0.35 }),
    ];
  }
  if (key === 'StarSteelIngot' || key === 'AstralIngot') return buildIngotBoxes(c, GOLD);
  if (key.endsWith('Ingot') || key === 'ClayBrick') return buildIngotBoxes(c);
  if (key === 'Charcoal' || key === 'Coal') {
    return [
      box(0, -0.02, 0, 0.19, 0.17, 0.16, c),
      box(0.11, 0.11, 0.05, 0.11, 0.10, 0.10, mix(c, 1.35)),
      box(-0.11, -0.10, -0.06, 0.10, 0.11, 0.09, mix(c, 0.78)),
    ];
  }
  if (key === 'Stick') {
    return [
      box(0, 0, 0, 0.048, 0.38, 0.048, WOOD, { rotZ: -0.38 }),
      box(0.02, 0.06, 0.025, 0.025, 0.14, 0.032, WOOD_DK, { rotZ: -0.38 }),
    ];
  }
  if (key === 'Fiber') {
    return [
      box(0, 0, 0, 0.22, 0.065, 0.09, c),
      box(0, 0.08, 0, 0.18, 0.055, 0.08, tint(c, WHITE, 0.2)),
      box(0, 0, 0, 0.045, 0.13, 0.11, GOLD),
    ];
  }
  if (key === 'Leather') {
    return [
      box(0, 0, 0, 0.26, 0.18, 0.055, c),
      box(0, 0.02, 0.04, 0.18, 0.11, 0.035, tint(c, WHITE, 0.15)),
    ];
  }
  if (key === 'HorizonShield') {
    return [
      box(0, 0, 0, 0.28, 0.34, 0.052, c),
      box(0, 0.32, 0, 0.30, 0.045, 0.064, IRON),
      box(0, -0.32, 0, 0.24, 0.045, 0.064, IRON),
      box(-0.27, 0.02, 0, 0.042, 0.30, 0.064, IRON),
      box(0.27, 0.02, 0, 0.042, 0.30, 0.064, IRON),
      box(0, 0.02, 0.045, 0.11, 0.11, 0.036, GOLD),
    ];
  }
  if (key === 'RecurveBow') {
    return [
      box(0.08, 0.0, 0, 0.038, 0.12, 0.044, WOOD_DK),
      box(0.04, 0.20, 0, 0.036, 0.12, 0.038, c, { rotZ: 0.35 }),
      box(-0.04, 0.34, 0, 0.032, 0.09, 0.034, c, { rotZ: 0.72 }),
      box(0.04, -0.20, 0, 0.036, 0.12, 0.038, c, { rotZ: -0.35 }),
      box(-0.04, -0.34, 0, 0.032, 0.09, 0.034, c, { rotZ: -0.72 }),
      box(-0.10, 0.0, 0, 0.014, 0.36, 0.014, WHITE),
    ];
  }
  if (key === 'Arrow') {
    return [
      box(0, 0, 0, 0.025, 0.34, 0.025, WOOD),
      box(0, 0.36, 0, 0.055, 0.075, 0.026, IRON),
      box(-0.055, -0.30, 0, 0.048, 0.075, 0.020, WHITE),
      box(0.055, -0.30, 0, 0.048, 0.075, 0.020, WHITE),
    ];
  }
  if (key === 'ResonanceStaff' || key === 'NatureStaff') {
    return buildStaffBoxes(c, key === 'NatureStaff' ? [0.78, 1.0, 0.72] : WHITE);
  }
  if (key === 'FlareOrb' || key === 'FrostCrystalOrb') {
    return [
      box(0, 0, 0, 0.17, 0.17, 0.17, c),
      box(0, 0, 0, 0.21, 0.11, 0.11, tint(c, WHITE, 0.4)),
      box(0, 0, 0, 0.11, 0.21, 0.11, tint(c, WHITE, 0.55)),
    ];
  }
  if (it.cat === 'weapon') {
    if (key.includes('Spear')) return buildSpearBoxes(c);
    return buildSwordBoxes(c, key === 'StarSword');
  }
  if (it.cat === 'tool') {
    if (it.toolType === 'pickaxe') return buildPickaxeBoxes(c);
    if (it.toolType === 'axe') return buildAxeBoxes(c);
    if (it.toolType === 'shovel') return buildShovelBoxes(c);
    if (it.toolType === 'hoe') return buildHoeBoxes(c);
    if (it.toolType === 'rod') {
      const isStarRod = key === 'StarlightFishingRod';
      const tipCol = isStarRod ? [0.42, 0.96, 1.0] : WOOD_DK;
      return [
        box(-0.18, -0.26, 0, 0.042, 0.14, 0.042, WOOD_DK, { rotZ: -0.45 }),
        box(-0.02, 0.04, 0, 0.030, 0.30, 0.030, c, { rotZ: -0.45 }),
        box(0.14, 0.34, 0, 0.024, 0.13, 0.024, tipCol, { rotZ: -0.52 }),
        box(-0.09, -0.14, 0.04, 0.055, 0.055, 0.036, isStarRod ? GOLD : IRON),
        box(0.24, 0.12, 0, 0.010, 0.24, 0.010, isStarRod ? [0.58, 0.98, 1.0] : WHITE),
        box(0.24, -0.02, 0, 0.038, 0.048, 0.038, [0.96, 0.36, 0.28]),
      ];
    }
    if (it.toolType === 'shears') {
      return [
        box(-0.09, 0.10, 0, 0.042, 0.20, 0.026, IRON, { rotZ: -0.25 }),
        box(0.09, 0.10, 0, 0.042, 0.20, 0.026, IRON, { rotZ: 0.25 }),
        box(-0.12, -0.18, 0, 0.075, 0.095, 0.036, [0.78, 0.28, 0.24]),
        box(0.12, -0.18, 0, 0.075, 0.095, 0.036, [0.78, 0.28, 0.24]),
      ];
    }
    if (key === 'WateringCan') {
      return [
        box(0, -0.06, 0, 0.18, 0.16, 0.15, c),
        box(0.24, 0.05, 0, 0.12, 0.042, 0.042, c, { rotZ: 0.52 }),
        box(-0.08, 0.16, 0, 0.12, 0.042, 0.042, mix(c, 0.78)),
      ];
    }
    if (key === 'AnimalWhistle') {
      return [
        box(0, 0, 0, 0.20, 0.075, 0.075, c),
        box(0.16, 0.07, 0, 0.065, 0.055, 0.065, GOLD),
      ];
    }
    if (key === 'WoodenSailboat') {
      return [
        box(0, -0.18, 0, 0.34, 0.09, 0.17, WOOD),
        box(0, 0.10, 0, 0.035, 0.24, 0.035, WOOD_DK),
        box(0.06, 0.14, 0, 0.16, 0.17, 0.028, WHITE),
      ];
    }
    if (key === 'ResonanceSkyship') {
      return [
        box(0, -0.22, 0, 0.24, 0.075, 0.12, WOOD),
        box(0, 0.12, 0, 0.32, 0.17, 0.19, c),
        box(0, 0.12, 0, 0.14, 0.19, 0.21, GOLD),
      ];
    }
    if (key === 'Minecart' || key === 'CargoMinecart') {
      const list = [
        box(0, -0.14, 0, 0.28, 0.06, 0.22, IRON),
        box(-0.24, 0.0, 0, 0.04, 0.14, 0.22, IRON),
        box(0.24, 0.0, 0, 0.04, 0.14, 0.22, IRON),
        box(0, 0.0, -0.20, 0.24, 0.14, 0.04, mix(IRON, 0.8)),
        box(0, 0.0, 0.20, 0.24, 0.14, 0.04, mix(IRON, 0.8)),
        box(-0.18, -0.22, 0.18, 0.065, 0.065, 0.045, DARK),
        box(0.18, -0.22, 0.18, 0.065, 0.065, 0.045, DARK),
        box(-0.18, -0.22, -0.18, 0.065, 0.065, 0.045, DARK),
        box(0.18, -0.22, -0.18, 0.065, 0.065, 0.045, DARK),
      ];
      if (key === 'CargoMinecart') list.push(box(0, 0.08, 0, 0.18, 0.14, 0.15, WOOD));
      return list;
    }
  }
  if (it.armorSlot) return buildArmorBoxes(it.armorSlot, c);
  if (key.includes('GateKey') || key === 'AncientKeyShard') return buildKeyBoxes(c);
  if (key === 'StarCoin') {
    return [
      box(0, 0, 0, 0.19, 0.19, 0.048, GOLD),
      box(0, 0, 0, 0.23, 0.13, 0.045, GOLD),
      box(0, 0, 0, 0.13, 0.23, 0.045, GOLD),
      box(0, 0, 0.02, 0.09, 0.09, 0.046, tint(GOLD, WHITE, 0.55)),
    ];
  }
  if (key === 'GlassBottle' || key === 'FreshMilk' || key.includes('Elixir') || key.includes('Dew') || key.includes('Brew') || key.includes('Tonic') || key.includes('Nectar')) {
    return buildBottleBoxes(key === 'GlassBottle' ? GLASS : c);
  }
  if (key === 'SeaBreezeSoup' || key === 'HeartyStew') {
    return [
      box(0, -0.10, 0, 0.24, 0.11, 0.20, WOOD),
      box(0, 0.0, 0, 0.21, 0.045, 0.17, c),
      box(-0.07, 0.05, 0, 0.065, 0.04, 0.065, tint(c, WHITE, 0.4)),
    ];
  }
  if (key === 'RawFish' || key === 'CookedFish' || (id >= 1147 && id <= 1160)) {
    const fin = key === 'AbyssalOarfish' || key === 'AstralKoi' ? GOLD : key === 'MagmaCoelacanth' ? [1.0, 0.42, 0.14] : tint(c, WHITE, 0.25);
    const bodyLen = key === 'AbyssalOarfish' ? 0.29 : key === 'ReefSeahorse' ? 0.13 : 0.22;
    if (key === 'MoonJellyfish') {
      return [
        box(0, 0.10, 0, 0.20, 0.12, 0.18, c),
        box(-0.12, -0.14, 0, 0.032, 0.16, 0.032, tint(c, WHITE, 0.4)),
        box(0, -0.16, 0.04, 0.032, 0.18, 0.032, WHITE),
        box(0.12, -0.14, -0.02, 0.032, 0.16, 0.032, tint(c, WHITE, 0.4)),
      ];
    }
    if (key === 'StarNautilus') {
      return [
        box(0, 0.02, 0, 0.21, 0.20, 0.11, c),
        box(0.02, 0.04, 0.06, 0.11, 0.11, 0.065, WHITE),
        box(0.02, 0.04, 0.09, 0.055, 0.055, 0.05, GOLD),
        box(-0.18, -0.12, 0, 0.065, 0.08, 0.065, [0.92, 0.72, 0.62]),
      ];
    }
    if (key === 'ReefSeahorse') {
      return [
        box(0, 0.14, 0, 0.095, 0.095, 0.065, c),
        box(0.11, 0.14, 0, 0.055, 0.032, 0.032, c),
        box(-0.02, -0.04, 0, 0.085, 0.13, 0.065, c),
        box(-0.08, -0.22, 0, 0.055, 0.085, 0.048, fin),
        box(0.03, 0.17, 0.05, 0.022, 0.022, 0.02, DARK),
      ];
    }
    return [
      box(0.02, 0, 0, bodyLen, 0.115, 0.068, c),
      box(-bodyLen - 0.04, 0, 0, 0.09, 0.16, 0.042, fin),
      box(0.02, 0.14, 0, 0.10, 0.048, 0.028, fin),
      box(bodyLen - 0.06, 0.03, 0.055, 0.028, 0.028, 0.024, DARK),
    ];
  }
  if (key === 'GlowBait') {
    return [
      box(0, 0.02, 0, 0.15, 0.15, 0.12, c),
      box(0, 0.16, 0, 0.055, 0.095, 0.055, GOLD),
      box(0, 0.02, 0.07, 0.075, 0.075, 0.065, WHITE),
    ];
  }
  if (key === 'SunkenPearl') {
    return [
      box(0, 0, 0, 0.17, 0.17, 0.17, c),
      box(0, 0, 0, 0.21, 0.12, 0.12, WHITE),
      box(0.05, 0.06, 0.10, 0.055, 0.055, 0.045, [0.85, 0.96, 1.0]),
    ];
  }
  if (key === 'AncientAmphora') {
    return [
      box(0, -0.06, 0, 0.20, 0.20, 0.16, c),
      box(0, 0.16, 0, 0.095, 0.10, 0.095, mix(c, 0.85)),
      box(0, 0.26, 0, 0.13, 0.045, 0.13, GOLD),
      box(-0.21, 0.08, 0, 0.04, 0.11, 0.045, mix(c, 0.72)),
      box(0.21, 0.08, 0, 0.04, 0.11, 0.045, mix(c, 0.72)),
    ];
  }
  if (key === 'SunkenCrownShard') {
    return [
      box(0, -0.06, 0, 0.24, 0.09, 0.065, GOLD),
      box(-0.16, 0.10, 0, 0.055, 0.12, 0.055, GOLD),
      box(0, 0.14, 0, 0.065, 0.16, 0.060, tint(GOLD, WHITE, 0.25)),
      box(0.16, 0.08, 0, 0.055, 0.10, 0.055, GOLD),
      box(0, -0.04, 0.05, 0.055, 0.055, 0.04, [0.35, 0.92, 0.98]),
    ];
  }
  if (key === 'SeafoodPlatter') {
    return [
      box(0, -0.10, 0, 0.30, 0.06, 0.22, [0.88, 0.90, 0.92]),
      box(-0.10, 0.02, 0, 0.14, 0.08, 0.09, [0.96, 0.62, 0.42]),
      box(0.10, 0.03, 0.02, 0.12, 0.08, 0.09, [0.46, 0.92, 0.88]),
      box(0, 0.08, -0.04, 0.08, 0.07, 0.07, GOLD),
    ];
  }
  if (key === 'TidecallerCharm') {
    return [
      box(0, 0, 0, 0.18, 0.22, 0.075, GOLD),
      box(0, 0.02, 0.045, 0.12, 0.14, 0.065, c),
      box(0, 0.24, 0, 0.075, 0.075, 0.06, WHITE),
    ];
  }
  if (key === 'Venison' || key === 'CookedVenison' || key === 'RawPoultry' || key === 'RoastedPoultry' || key === 'RawCamelMeat' || key === 'SpicedRoast' || key === 'RawFrogLegs' || key === 'GrilledFrogLegs') {
    return [
      box(-0.05, 0.02, 0, 0.21, 0.14, 0.095, c),
      box(0.18, -0.02, 0, 0.095, 0.048, 0.048, BONE),
      box(0.26, -0.02, 0, 0.05, 0.075, 0.055, BONE),
    ];
  }
  if (key === 'GoldenBread') {
    return [
      box(0, -0.02, 0, 0.28, 0.12, 0.16, c),
      box(0, 0.09, 0, 0.23, 0.055, 0.13, tint(c, WHITE, 0.24)),
      box(-0.09, 0.12, 0, 0.03, 0.035, 0.11, mix(c, 0.65)),
      box(0.09, 0.12, 0, 0.03, 0.035, 0.11, mix(c, 0.65)),
    ];
  }
  if (key === 'StarfruitCake') {
    return [
      box(0, -0.08, 0, 0.27, 0.12, 0.24, [0.76, 0.48, 0.26]),
      box(0, 0.06, 0, 0.28, 0.065, 0.25, WHITE),
      box(0, 0.18, 0, 0.095, 0.085, 0.095, GOLD),
    ];
  }
  if (key === 'BlossomTart') {
    return [
      box(0, -0.06, 0, 0.25, 0.085, 0.22, [0.84, 0.64, 0.34]),
      box(0, 0.02, 0, 0.20, 0.055, 0.17, c),
    ];
  }
  if (key === 'GlowfishSkewer') {
    return [
      box(0, 0, 0, 0.028, 0.34, 0.028, WOOD, { rotZ: -0.35 }),
      box(-0.08, -0.10, 0, 0.095, 0.075, 0.085, c, { rotZ: -0.35 }),
      box(0.0, 0.06, 0, 0.095, 0.075, 0.085, tint(c, WHITE, 0.25), { rotZ: -0.35 }),
      box(0.08, 0.22, 0, 0.085, 0.075, 0.085, c, { rotZ: -0.35 }),
    ];
  }
  if (key === 'Starfruit') {
    return [
      box(0, 0, 0, 0.18, 0.18, 0.12, c),
      box(0, 0.20, 0, 0.09, 0.09, 0.09, tint(c, WHITE, 0.35)),
      box(-0.20, 0, 0, 0.09, 0.09, 0.09, c),
      box(0.20, 0, 0, 0.09, 0.09, 0.09, c),
      box(0, -0.20, 0, 0.09, 0.09, 0.09, mix(c, 0.85)),
    ];
  }
  if (key === 'GoldenWheat') {
    return [
      box(-0.09, 0.04, 0, 0.048, 0.28, 0.048, c, { rotZ: 0.18 }),
      box(0, 0.06, 0, 0.052, 0.30, 0.052, tint(c, WHITE, 0.2)),
      box(0.09, 0.04, 0, 0.048, 0.28, 0.048, c, { rotZ: -0.18 }),
      box(0, -0.06, 0, 0.15, 0.042, 0.075, [0.76, 0.30, 0.22]),
    ];
  }
  if (key === 'SnowLotus' || key === 'GlowTeaLeaf' || key.endsWith('Seeds') || key === 'FeedTroughMix') {
    if (key.endsWith('Seeds')) {
      return [
        box(-0.12, -0.06, 0, 0.08, 0.06, 0.06, c),
        box(0.11, -0.04, 0.04, 0.08, 0.06, 0.06, tint(c, WHITE, 0.2)),
        box(0, 0.08, -0.03, 0.085, 0.065, 0.06, mix(c, 0.85)),
      ];
    }
    return [
      box(0, -0.04, 0, 0.14, 0.14, 0.09, c),
      box(-0.16, 0.04, 0, 0.10, 0.075, 0.06, tint(c, WHITE, 0.35), { rotZ: 0.45 }),
      box(0.16, 0.04, 0, 0.10, 0.075, 0.06, tint(c, WHITE, 0.35), { rotZ: -0.45 }),
    ];
  }
  if (key === 'EnchantedBook') {
    return [
      box(0, 0, 0, 0.22, 0.26, 0.085, c),
      box(0.03, 0, 0, 0.20, 0.23, 0.062, WHITE),
      box(-0.19, 0, 0, 0.055, 0.27, 0.095, GOLD),
    ];
  }
  if (key.includes('Scroll')) {
    return [
      box(0, 0, 0, 0.12, 0.30, 0.12, c, { rotZ: -0.42 }),
      box(0, 0, 0, 0.14, 0.055, 0.14, [0.80, 0.24, 0.24], { rotZ: -0.42 }),
      box(0.12, 0.26, 0, 0.135, 0.045, 0.135, mix(c, 0.78), { rotZ: -0.42 }),
      box(-0.12, -0.26, 0, 0.135, 0.045, 0.135, mix(c, 0.78), { rotZ: -0.42 }),
    ];
  }
  if (key === 'HorizonGlider') {
    return [
      box(0, 0.08, 0, 0.045, 0.06, 0.24, WOOD),
      box(-0.22, 0.05, 0, 0.20, 0.032, 0.17, c, { rotZ: 0.15 }),
      box(0.22, 0.05, 0, 0.20, 0.032, 0.17, c, { rotZ: -0.15 }),
    ];
  }
  if (key === 'StarlightLantern' || key === 'FestivalLantern') {
    return buildNonCubeBlockBoxes(B.Lantern, tilePalette);
  }
  if (key === 'MagnetRing') {
    return [
      box(-0.14, 0, 0, 0.065, 0.18, 0.065, [0.86, 0.26, 0.30]),
      box(0.14, 0, 0, 0.065, 0.18, 0.065, [0.86, 0.26, 0.30]),
      box(0, -0.14, 0, 0.18, 0.065, 0.065, [0.86, 0.26, 0.30]),
      box(-0.14, 0.18, 0, 0.068, 0.055, 0.068, IRON),
      box(0.14, 0.18, 0, 0.068, 0.055, 0.068, IRON),
    ];
  }
  if (key === 'ResonanceGrapple') {
    return [
      box(0, -0.12, 0, 0.042, 0.24, 0.042, IRON),
      box(0, 0.14, 0, 0.18, 0.048, 0.048, c),
      box(-0.16, 0.24, 0, 0.045, 0.10, 0.042, tint(c, WHITE, 0.4)),
      box(0.16, 0.24, 0, 0.045, 0.10, 0.042, tint(c, WHITE, 0.4)),
    ];
  }
  if (key === 'NightCrystalLens') {
    return [
      box(-0.16, 0, 0, 0.11, 0.11, 0.05, c),
      box(0.16, 0, 0, 0.11, 0.11, 0.05, c),
      box(0, 0, 0, 0.29, 0.036, 0.062, GOLD),
    ];
  }
  if (key === 'AquaTalisman' || key === 'ContractSeal' || key === 'Saddlebag') {
    return [
      box(0, 0, 0, 0.20, 0.20, 0.075, key === 'Saddlebag' ? c : GOLD),
      box(0, 0.02, 0.04, 0.12, 0.12, 0.062, key === 'Saddlebag' ? WOOD_DK : c),
    ];
  }
  // Boss relics and fallback ornate crystal emblem
  return [
    box(0, 0, 0, 0.18, 0.18, 0.18, c),
    box(0, 0.22, 0, 0.085, 0.085, 0.085, GOLD),
    box(-0.22, 0, 0, 0.065, 0.11, 0.065, tint(c, WHITE, 0.45)),
    box(0.22, 0, 0, 0.065, 0.11, 0.065, tint(c, WHITE, 0.45)),
  ];
}

export function pushVoxelBoxes(pos, col, boxes, transformVertex) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const cz = b.rotZ ? Math.cos(b.rotZ) : 1;
    const sz = b.rotZ ? Math.sin(b.rotZ) : 0;
    const cx = b.rotX ? Math.cos(b.rotX) : 1;
    const sx = b.rotX ? Math.sin(b.rotX) : 0;
    for (let f = 0; f < 6; f++) {
      const sh = SHADES[f];
      const baseRgb = b.faceRgbs ? (f === 2 ? b.faceRgbs.top : f === 3 ? b.faceRgbs.bottom : b.faceRgbs.side) : b.rgb;
      const r = baseRgb[0] * sh;
      const g = baseRgb[1] * sh;
      const bl = baseRgb[2] * sh;
      const face = FACES[f];
      const q = new Array(4);
      for (let j = 0; j < 4; j++) {
        let lx = face[j][0] * b.hx;
        let ly = face[j][1] * b.hy;
        let lz = face[j][2] * b.hz;
        if (b.rotZ) {
          const nx = lx * cz - ly * sz;
          ly = lx * sz + ly * cz;
          lx = nx;
        }
        if (b.rotX) {
          const ny = ly * cx - lz * sx;
          lz = ly * sx + lz * cx;
          ly = ny;
        }
        q[j] = transformVertex(b.x + lx, b.y + ly, b.z + lz);
      }
      pos.push(
        q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
        q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
      );
      for (let v = 0; v < 6; v++) col.push(r, g, bl);
    }
  }
}
