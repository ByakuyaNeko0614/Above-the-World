// 共用精雕 3D 體素物品／裝備／遺物／非立方體方塊模型建構器：供地面掉落物與第一人稱手持視角共用（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { blockOf, blockTile, blockShape } from './blocks.js';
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
const WOOD_DK = [0.34, 0.22, 0.12];
const LEATHER = [0.46, 0.28, 0.16];
const GOLD = [0.96, 0.78, 0.28];
const GOLD_DK = [0.72, 0.54, 0.16];
const IRON = [0.78, 0.82, 0.86];
const IRON_DK = [0.46, 0.50, 0.56];
const DARK = [0.16, 0.18, 0.24];
const OBS = [0.18, 0.14, 0.26];
const WHITE = [0.96, 0.98, 1.0];
const CYAN = [0.28, 0.97, 1.0];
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

function getTierStyle(it, c) {
  const key = it?.key || '';
  const tier = Number(it?.tier) || 0;
  const isWood = key.startsWith('Wood') || key.startsWith('Hide');
  const isStone = key.startsWith('Stone');
  const isIron = key.startsWith('Iron') || key === 'Shears';
  const isDia = key.startsWith('Diamond');
  const isStar = key.startsWith('Star') || key.includes('StarSteel');
  const isAstral = key.startsWith('Astral');

  if (isAstral || tier === 5) {
    return {
      tierName: 'astral', main: c, edge: tint(c, WHITE, 0.52), dark: [0.26, 0.18, 0.42],
      spine: OBS, guard: GOLD, collar: GOLD_DK, handle: [0.22, 0.16, 0.34],
      wrap: GOLD_DK, pommel: GOLD, gem: [0.72, 0.98, 1.0],
      isStar: false, isDia: false, isAstral: true, isHide: false,
    };
  }
  if (isStar || tier === 4) {
    return {
      tierName: 'star_steel', main: c, edge: tint(c, [0.78, 0.88, 1.0], 0.55), dark: [0.14, 0.22, 0.44],
      spine: [0.18, 0.28, 0.52], guard: GOLD, collar: GOLD_DK, handle: [0.30, 0.22, 0.42],
      wrap: GOLD_DK, pommel: GOLD, gem: CYAN,
      isStar: true, isDia: false, isAstral: false, isHide: false,
    };
  }
  if (isDia || tier === 3) {
    return {
      tierName: 'diamond', main: c, edge: tint(c, WHITE, 0.62), dark: [0.08, 0.54, 0.68],
      spine: [0.10, 0.66, 0.78], guard: [0.12, 0.58, 0.70], collar: IRON_DK, handle: WOOD_DK,
      wrap: [0.22, 0.36, 0.46], pommel: CYAN, gem: WHITE,
      isStar: false, isDia: true, isAstral: false, isHide: false,
    };
  }
  if (isIron || tier === 2) {
    return {
      tierName: 'iron', main: c, edge: tint(c, WHITE, 0.45), dark: IRON_DK,
      spine: mix(c, 0.74), guard: IRON_DK, collar: DARK, handle: WOOD,
      wrap: LEATHER, pommel: IRON, gem: null,
      isStar: false, isDia: false, isAstral: false, isHide: false,
    };
  }
  if (isStone) {
    return {
      tierName: 'stone', main: c, edge: tint(c, WHITE, 0.26), dark: mix(c, 0.62),
      spine: mix(c, 0.76), guard: mix(c, 0.68), collar: LEATHER, handle: WOOD,
      wrap: [0.36, 0.26, 0.16], pommel: mix(c, 0.65), gem: null,
      isStar: false, isDia: false, isAstral: false, isHide: false,
    };
  }
  return {
    tierName: isWood ? 'wood' : 'base', main: c, edge: tint(c, WHITE, 0.22), dark: mix(c, 0.66),
    spine: mix(c, 0.78), guard: WOOD_DK, collar: LEATHER, handle: WOOD,
    wrap: [0.40, 0.26, 0.15], pommel: WOOD_DK, gem: null,
    isStar: false, isDia: false, isAstral: false, isHide: key.startsWith('Hide'),
  };
}

// 精雕長劍（18–22 盒：刻面配重球、纏皮握柄、翼型護手、血槽、雙側開鋒、漸收劍尖與階級紋章）
function buildSwordBoxes(it, c) {
  const s = getTierStyle(it, c);
  const out = [
    // 配重球與鑲嵌寶石
    box(0, -0.44, 0, 0.056, 0.042, 0.046, s.pommel),
    box(0, -0.44, 0.018, 0.032, 0.026, 0.036, s.gem || s.edge),
    // 纏皮分節握柄
    box(0, -0.34, 0, 0.034, 0.095, 0.034, s.handle),
    box(0, -0.38, 0, 0.040, 0.014, 0.040, s.wrap),
    box(0, -0.33, 0, 0.040, 0.014, 0.040, s.wrap),
    box(0, -0.28, 0, 0.040, 0.014, 0.040, s.wrap),
    // 翼型護手與中央紋章
    box(0, -0.21, 0, 0.155, 0.034, 0.044, s.guard),
    box(-0.16, -0.175, 0, 0.046, 0.036, 0.042, s.isStar || s.isAstral ? GOLD : s.dark, { rotZ: -0.35 }),
    box(0.16, -0.175, 0, 0.046, 0.036, 0.042, s.isStar || s.isAstral ? GOLD : s.dark, { rotZ: 0.35 }),
    box(0, -0.20, 0.022, 0.052, 0.046, 0.032, s.gem || s.dark),
    // 劍根護頸 (Ricasso)
    box(0, -0.135, 0, 0.068, 0.042, 0.032, s.dark),
    // 主劍身與中央暗血槽
    box(0, 0.07, 0, 0.064, 0.215, 0.024, s.main),
    box(0, 0.06, 0.008, 0.020, 0.175, 0.024, s.dark),
    box(0, 0.06, -0.008, 0.020, 0.175, 0.024, s.dark),
    // 雙側鋒利亮刃
    box(-0.062, 0.08, 0, 0.018, 0.205, 0.018, s.edge),
    box(0.062, 0.08, 0, 0.018, 0.205, 0.018, s.edge),
    // 漸收刃尖
    box(0, 0.315, 0, 0.058, 0.078, 0.022, s.main),
    box(-0.048, 0.325, 0, 0.018, 0.068, 0.016, s.edge),
    box(0.048, 0.325, 0, 0.018, 0.068, 0.016, s.edge),
    box(0, 0.415, 0, 0.036, 0.052, 0.018, s.edge),
    box(0, 0.478, 0, 0.018, 0.034, 0.014, WHITE),
  ];
  if (s.isDia || s.isStar || s.isAstral) {
    out.push(box(0, 0.12, 0.020, 0.016, 0.11, 0.014, s.gem || WHITE));
  }
  return out;
}

// 精雕十字鎬（16–18 盒：纏皮柄身、金屬套箍、彎弧雙刃鎬頭、脊樑加強筋與高光尖端）
function buildPickaxeBoxes(it, c) {
  const s = getTierStyle(it, c);
  const out = [
    box(0, -0.43, 0, 0.048, 0.042, 0.046, s.pommel),
    box(0, -0.09, 0, 0.033, 0.32, 0.033, s.handle),
    box(0, -0.30, 0, 0.040, 0.068, 0.040, s.wrap),
    box(0, 0.10, 0, 0.044, 0.026, 0.042, s.collar),
    // 套箍與中心脊樑
    box(0, 0.25, 0, 0.082, 0.068, 0.058, s.spine),
    box(0, 0.33, 0, 0.048, 0.038, 0.042, s.isStar || s.isAstral ? GOLD : s.collar),
    // 左弧翼與利尖
    box(-0.12, 0.25, 0, 0.085, 0.052, 0.044, s.main, { rotZ: 0.18 }),
    box(-0.22, 0.20, 0, 0.075, 0.042, 0.036, s.main, { rotZ: 0.50 }),
    box(-0.29, 0.11, 0, 0.058, 0.030, 0.028, s.edge, { rotZ: 0.85 }),
    // 右弧翼與利尖
    box(0.12, 0.25, 0, 0.085, 0.052, 0.044, s.main, { rotZ: -0.18 }),
    box(0.22, 0.20, 0, 0.075, 0.042, 0.036, s.main, { rotZ: -0.50 }),
    box(0.29, 0.11, 0, 0.058, 0.030, 0.028, s.edge, { rotZ: -0.85 }),
    // 雙側脊面護邊
    box(-0.14, 0.285, 0, 0.082, 0.018, 0.038, s.dark, { rotZ: 0.18 }),
    box(0.14, 0.285, 0, 0.082, 0.018, 0.038, s.dark, { rotZ: -0.18 }),
  ];
  if (s.gem) {
    out.push(box(0, 0.25, 0.038, 0.040, 0.040, 0.028, s.gem));
    out.push(box(0, 0.25, -0.038, 0.040, 0.040, 0.028, s.gem));
  }
  return out;
}

// 精雕戰斧／伐木斧（15 盒：配重尾帽、纏柄、厚重斧箍、尾錘、弧形髯刃）
function buildAxeBoxes(it, c) {
  const s = getTierStyle(it, c);
  const out = [
    box(0, -0.43, 0, 0.048, 0.042, 0.046, s.pommel),
    box(0, -0.08, 0, 0.034, 0.34, 0.034, s.handle),
    box(0, -0.29, 0, 0.042, 0.072, 0.042, s.wrap),
    box(0, 0.10, 0, 0.045, 0.024, 0.042, s.collar),
    // 斧套與後方平衡槌
    box(0, 0.25, 0, 0.068, 0.082, 0.052, s.spine),
    box(0.095, 0.26, 0, 0.052, 0.048, 0.040, s.dark),
    box(0.14, 0.26, 0, 0.022, 0.062, 0.038, s.guard),
    // 斧面與鬍刃
    box(-0.11, 0.25, 0, 0.082, 0.115, 0.036, s.main),
    box(-0.12, 0.11, 0, 0.068, 0.052, 0.028, s.main, { rotZ: 0.24 }),
    box(-0.13, 0.35, 0, 0.068, 0.038, 0.028, s.main, { rotZ: -0.24 }),
    box(-0.20, 0.23, 0, 0.032, 0.155, 0.024, s.edge),
    box(-0.22, 0.23, 0, 0.016, 0.125, 0.016, WHITE),
    box(-0.10, 0.25, 0.026, 0.048, 0.058, 0.016, s.dark),
  ];
  if (s.gem) out.push(box(-0.08, 0.25, 0.038, 0.032, 0.036, 0.018, s.gem));
  return out;
}

// 精雕圓鍬／寬頭鏟（12 盒：D型手柄、金屬套箍、加強筋、弧形鏟斗與亮刃）
function buildShovelBoxes(it, c) {
  const s = getTierStyle(it, c);
  return [
    box(0, -0.44, 0, 0.075, 0.024, 0.036, s.pommel),
    box(-0.062, -0.39, 0, 0.022, 0.052, 0.032, s.collar),
    box(0.062, -0.39, 0, 0.022, 0.052, 0.032, s.collar),
    box(0, -0.10, 0, 0.032, 0.28, 0.032, s.handle),
    box(0, -0.24, 0, 0.038, 0.055, 0.038, s.wrap),
    box(0, 0.16, 0, 0.052, 0.048, 0.044, s.collar),
    box(0, 0.22, 0, 0.135, 0.024, 0.038, s.dark),
    box(0, 0.32, 0, 0.125, 0.105, 0.026, s.main),
    box(0, 0.30, 0.014, 0.026, 0.095, 0.020, s.spine),
    box(-0.105, 0.33, 0.010, 0.022, 0.095, 0.022, s.dark),
    box(0.105, 0.33, 0.010, 0.022, 0.095, 0.022, s.dark),
    box(0, 0.44, 0, 0.088, 0.042, 0.020, s.edge),
  ];
}

// 精雕鋤頭（10 盒）
function buildHoeBoxes(it, c) {
  const s = getTierStyle(it, c);
  return [
    box(0, -0.43, 0, 0.044, 0.040, 0.042, s.pommel),
    box(0, -0.09, 0, 0.032, 0.32, 0.032, s.handle),
    box(0, -0.28, 0, 0.038, 0.062, 0.038, s.wrap),
    box(0, 0.25, 0, 0.068, 0.058, 0.046, s.spine),
    box(-0.12, 0.25, 0, 0.105, 0.046, 0.036, s.main),
    box(-0.22, 0.19, 0, 0.042, 0.082, 0.028, s.main, { rotZ: 0.28 }),
    box(-0.25, 0.11, 0, 0.026, 0.052, 0.020, s.edge, { rotZ: 0.38 }),
    box(0.08, 0.25, 0, 0.034, 0.044, 0.036, s.dark),
  ];
}

// 精雕長矛（12 盒：配重槍尾、纏皮握帶、翼型槍領、柳葉雙刃槍頭）
function buildSpearBoxes(it, c) {
  const s = getTierStyle(it, c);
  return [
    box(0, -0.44, 0, 0.038, 0.042, 0.038, s.guard),
    box(0, -0.09, 0, 0.028, 0.36, 0.028, s.handle),
    box(0, -0.18, 0, 0.036, 0.085, 0.036, s.wrap),
    box(0, 0.14, 0, 0.038, 0.022, 0.038, s.collar),
    box(0, 0.24, 0, 0.058, 0.036, 0.044, s.guard),
    box(-0.08, 0.23, 0, 0.044, 0.024, 0.032, s.guard, { rotZ: -0.4 }),
    box(0.08, 0.23, 0, 0.044, 0.024, 0.032, s.guard, { rotZ: 0.4 }),
    box(0, 0.34, 0, 0.072, 0.092, 0.024, s.main),
    box(0, 0.34, 0.012, 0.020, 0.085, 0.018, s.spine),
    box(-0.064, 0.35, 0, 0.018, 0.080, 0.018, s.edge),
    box(0.064, 0.35, 0, 0.018, 0.080, 0.018, s.edge),
    box(0, 0.46, 0, 0.036, 0.056, 0.018, s.edge),
  ];
}

// 精雕法杖（14 盒：環節木杖、四爪金座托、雙層輝光法晶球）
function buildStaffBoxes(c, glow, isNature) {
  const metal = isNature ? [0.28, 0.56, 0.34] : GOLD;
  const shaft = isNature ? [0.38, 0.28, 0.18] : [0.28, 0.22, 0.34];
  return [
    box(0, -0.44, 0, 0.048, 0.042, 0.048, metal),
    box(0, -0.10, 0, 0.032, 0.34, 0.032, shaft),
    box(0, -0.24, 0, 0.040, 0.060, 0.040, LEATHER),
    box(0, 0.06, 0, 0.042, 0.022, 0.042, metal),
    box(0, 0.22, 0, 0.085, 0.038, 0.048, metal),
    box(-0.095, 0.34, 0, 0.028, 0.105, 0.030, metal, { rotZ: -0.24 }),
    box(0.095, 0.34, 0, 0.028, 0.105, 0.030, metal, { rotZ: 0.24 }),
    box(0, 0.32, -0.052, 0.030, 0.092, 0.022, metal),
    box(-0.065, 0.45, 0, 0.022, 0.048, 0.024, metal, { rotZ: 0.48 }),
    box(0.065, 0.45, 0, 0.022, 0.048, 0.024, metal, { rotZ: -0.48 }),
    // 核心結晶
    box(0, 0.37, 0, 0.078, 0.088, 0.076, c),
    box(0, 0.37, 0.024, 0.050, 0.054, 0.058, glow),
    box(0, 0.47, 0, 0.036, 0.036, 0.036, WHITE),
  ];
}

// 精雕反曲弓（11 盒）
function buildBowBoxes(c) {
  return [
    box(0.09, 0.0, 0, 0.038, 0.115, 0.046, LEATHER),
    box(0.08, 0.13, 0, 0.042, 0.022, 0.048, GOLD),
    box(0.08, -0.13, 0, 0.042, 0.022, 0.048, GOLD),
    box(0.045, 0.22, 0, 0.036, 0.105, 0.038, c, { rotZ: 0.30 }),
    box(-0.02, 0.34, 0, 0.032, 0.085, 0.034, mix(c, 0.78), { rotZ: 0.65 }),
    box(-0.085, 0.40, 0, 0.026, 0.048, 0.030, GOLD, { rotZ: 1.05 }),
    box(0.045, -0.22, 0, 0.036, 0.105, 0.038, c, { rotZ: -0.30 }),
    box(-0.02, -0.34, 0, 0.032, 0.085, 0.034, mix(c, 0.78), { rotZ: -0.65 }),
    box(-0.085, -0.40, 0, 0.026, 0.048, 0.030, GOLD, { rotZ: -1.05 }),
    box(-0.105, 0.0, 0, 0.012, 0.39, 0.012, WHITE),
  ];
}

// 精雕星紋圓盾（13 盒）
function buildShieldBoxes(c) {
  return [
    box(0, 0, 0, 0.26, 0.32, 0.044, c),
    box(0, 0.31, 0, 0.28, 0.042, 0.056, IRON),
    box(0, -0.31, 0, 0.22, 0.042, 0.056, IRON),
    box(-0.26, 0.02, 0, 0.042, 0.28, 0.056, IRON),
    box(0.26, 0.02, 0, 0.042, 0.28, 0.056, IRON),
    // 十字飾條與角鉚釘
    box(0, 0, 0.028, 0.042, 0.29, 0.028, GOLD),
    box(0, 0, 0.028, 0.23, 0.042, 0.028, GOLD),
    // 中央星盾浮雕
    box(0, 0.0, 0.044, 0.105, 0.105, 0.032, GOLD),
    box(0, 0.0, 0.058, 0.062, 0.062, 0.026, CYAN),
    box(0, 0.0, 0.066, 0.028, 0.028, 0.020, WHITE),
    box(-0.20, 0.25, 0.048, 0.028, 0.028, 0.022, GOLD),
    box(0.20, 0.25, 0.048, 0.028, 0.028, 0.022, GOLD),
    box(0, 0, -0.062, 0.046, 0.13, 0.032, WOOD_DK),
  ];
}

// 精雕切面寶石（8 盒）
function buildGemBoxes(c) {
  const hi = tint(c, WHITE, 0.58);
  const dk = mix(c, 0.68);
  return [
    box(0, 0.03, 0, 0.22, 0.11, 0.095, c),
    box(0, 0.16, 0, 0.16, 0.075, 0.078, hi),
    box(0, 0.24, 0, 0.09, 0.045, 0.060, WHITE),
    box(0, -0.11, 0, 0.16, 0.085, 0.078, dk),
    box(0, -0.22, 0, 0.10, 0.068, 0.060, dk),
    box(0, -0.30, 0, 0.045, 0.048, 0.042, mix(c, 0.5)),
    box(-0.08, 0.10, 0.068, 0.055, 0.062, 0.042, hi),
    box(0.08, 0.10, 0.068, 0.042, 0.052, 0.036, WHITE),
  ];
}

// 精雕鑄錠（6 盒）
function buildIngotBoxes(c, crest = null, trim = null) {
  const dk = mix(c, 0.68);
  const hi = tint(c, WHITE, 0.38);
  const list = [
    box(0, -0.11, 0, 0.29, 0.065, 0.155, dk),
    box(0, -0.02, 0, 0.25, 0.062, 0.135, c),
    box(0, 0.065, 0.01, 0.20, 0.042, 0.105, hi),
    box(0.04, 0.085, 0.02, 0.13, 0.022, 0.068, tint(c, WHITE, 0.58)),
  ];
  if (trim) list.push(box(0, -0.02, 0, 0.26, 0.022, 0.142, trim));
  if (crest) list.push(box(0, 0.11, 0.01, 0.068, 0.032, 0.058, crest));
  return list;
}

// 精雕藥瓶（8 盒）
function buildBottleBoxes(liquid) {
  return [
    box(0, -0.16, 0, 0.165, 0.155, 0.135, GLASS),
    box(0, -0.18, 0, 0.132, 0.118, 0.110, liquid),
    box(0, -0.06, 0, 0.132, 0.024, 0.110, tint(liquid, WHITE, 0.45)),
    box(0, 0.03, 0, 0.105, 0.048, 0.095, GLASS),
    box(0, 0.12, 0, 0.068, 0.065, 0.068, GLASS),
    box(0, 0.21, 0, 0.096, 0.038, 0.096, GOLD),
    box(0, 0.28, 0, 0.064, 0.052, 0.064, WOOD),
    box(-0.082, -0.13, 0.098, 0.026, 0.092, 0.026, WHITE),
  ];
}

// 精雕全套護甲（12–18 盒：階級專屬毛邊／鉚釘／鑽光／金冠）
function buildArmorBoxes(it, slot, c) {
  const s = getTierStyle(it, c);
  const trim = s.isStar || s.isAstral ? GOLD : s.isDia ? WHITE : s.isHide ? BONE : IRON_DK;
  const hi = s.edge;
  const dk = s.dark;
  if (slot === 'head') {
    const out = [
      box(0, 0.15, 0, 0.23, 0.095, 0.21, c),
      box(0, 0.24, 0, 0.17, 0.045, 0.17, hi),
      box(-0.185, -0.01, 0.02, 0.055, 0.14, 0.19, c),
      box(0.185, -0.01, 0.02, 0.055, 0.14, 0.19, c),
      box(0, -0.02, -0.16, 0.22, 0.16, 0.052, dk),
      box(0, 0.05, 0.18, 0.21, 0.042, 0.042, trim),
      box(0, -0.04, 0.175, 0.044, 0.088, 0.034, trim),
      box(0, -0.05, 0.155, 0.15, 0.046, 0.028, DARK),
      box(-0.12, -0.14, 0.12, 0.068, 0.042, 0.052, c),
      box(0.12, -0.14, 0.12, 0.068, 0.042, 0.052, c),
    ];
    if (s.isStar || s.isAstral) {
      out.push(box(0, 0.26, 0.13, 0.058, 0.085, 0.042, GOLD));
      out.push(box(0, 0.24, 0.165, 0.032, 0.042, 0.024, s.gem));
    } else if (s.isDia) {
      out.push(box(0, 0.19, 0.19, 0.042, 0.048, 0.028, WHITE));
    }
    return out;
  }
  if (slot === 'chest') {
    const out = [
      box(0, 0.01, 0, 0.20, 0.23, 0.105, c),
      // 胸甲立體胸肌浮雕
      box(-0.09, 0.10, 0.088, 0.088, 0.085, 0.032, hi),
      box(0.09, 0.10, 0.088, 0.088, 0.085, 0.032, hi),
      // 層疊護肩
      box(-0.26, 0.14, 0, 0.098, 0.105, 0.115, c),
      box(0.26, 0.14, 0, 0.098, 0.105, 0.115, c),
      box(-0.27, 0.21, 0, 0.105, 0.038, 0.122, trim),
      box(0.27, 0.21, 0, 0.105, 0.038, 0.122, trim),
      // 護領與腰帶帶扣
      box(0, 0.24, 0, 0.115, 0.048, 0.122, trim),
      box(0, -0.17, 0, 0.212, 0.044, 0.116, s.isHide ? LEATHER : dk),
      box(0, -0.17, 0.098, 0.062, 0.052, 0.032, GOLD),
      // 中央胸徽
      box(0, 0.06, 0.108, 0.058, 0.072, 0.028, trim),
    ];
    if (s.gem) out.push(box(0, 0.08, 0.126, 0.032, 0.042, 0.020, s.gem));
    return out;
  }
  if (slot === 'legs') {
    return [
      box(0, 0.20, 0, 0.22, 0.068, 0.105, dk),
      box(0, 0.20, 0.092, 0.062, 0.046, 0.028, trim),
      // 雙側腰甲裙片 (Tassets)
      box(-0.18, 0.11, 0, 0.068, 0.085, 0.112, trim),
      box(0.18, 0.11, 0, 0.068, 0.085, 0.112, trim),
      // 護腿本體
      box(-0.12, -0.06, 0, 0.095, 0.21, 0.096, c),
      box(0.12, -0.06, 0, 0.095, 0.21, 0.096, c),
      // 浮雕護膝
      box(-0.12, -0.04, 0.088, 0.072, 0.062, 0.032, hi),
      box(0.12, -0.04, 0.088, 0.072, 0.062, 0.032, hi),
      box(-0.12, -0.24, 0, 0.100, 0.032, 0.102, trim),
      box(0.12, -0.24, 0, 0.100, 0.032, 0.102, trim),
    ];
  }
  return [
    // 靴筒與翻口飾邊
    box(-0.135, 0.01, -0.02, 0.092, 0.15, 0.094, c),
    box(0.135, 0.01, -0.02, 0.092, 0.15, 0.094, c),
    box(-0.135, 0.13, -0.02, 0.102, 0.036, 0.104, trim),
    box(0.135, 0.13, -0.02, 0.102, 0.036, 0.104, trim),
    // 護脛與繫帶
    box(-0.135, 0.02, 0.068, 0.064, 0.10, 0.024, hi),
    box(0.135, 0.02, 0.068, 0.064, 0.10, 0.024, hi),
    // 厚實靴底與甲包鞋頭
    box(-0.135, -0.13, 0.065, 0.098, 0.062, 0.125, c),
    box(0.135, -0.13, 0.065, 0.098, 0.062, 0.125, c),
    box(-0.135, -0.185, 0.065, 0.102, 0.024, 0.130, DARK),
    box(0.135, -0.185, 0.065, 0.102, 0.024, 0.130, DARK),
  ];
}

// 精雕鑰匙（7 盒）
function buildKeyBoxes(c) {
  return [
    box(0, 0.23, 0, 0.145, 0.145, 0.048, c),
    box(0, 0.23, 0.022, 0.072, 0.072, 0.042, tint(c, WHITE, 0.6)),
    box(0, 0.09, 0, 0.082, 0.032, 0.052, GOLD),
    box(0, -0.10, 0, 0.040, 0.22, 0.040, GOLD),
    box(0.10, -0.24, 0, 0.088, 0.036, 0.038, GOLD),
    box(0.08, -0.14, 0, 0.066, 0.032, 0.038, GOLD),
    box(0.06, -0.29, 0, 0.046, 0.028, 0.034, tint(c, WHITE, 0.3)),
  ];
}

// 精雕 Boss 傳奇遺物（全部 7 件專屬雕塑）
function buildBossRelicBoxes(key, c) {
  const hi = tint(c, WHITE, 0.45);
  if (key === 'HeartOfTheGrove') {
    return [
      box(0, -0.06, 0, 0.18, 0.18, 0.14, c),
      box(-0.11, 0.12, 0, 0.11, 0.10, 0.12, hi),
      box(0.11, 0.12, 0, 0.11, 0.10, 0.12, hi),
      box(0, -0.22, 0, 0.10, 0.09, 0.10, mix(c, 0.72)),
      box(-0.22, -0.08, 0, 0.065, 0.14, 0.048, [0.28, 0.56, 0.28], { rotZ: 0.4 }),
      box(0.22, -0.08, 0, 0.065, 0.14, 0.048, [0.28, 0.56, 0.28], { rotZ: -0.4 }),
      box(0, 0.02, 0.09, 0.085, 0.095, 0.042, WHITE),
    ];
  }
  if (key === 'AbyssalAquaCore') {
    return [
      box(0, 0, 0, 0.16, 0.16, 0.16, c),
      box(0, 0, 0, 0.10, 0.10, 0.19, WHITE),
      box(0, 0, 0, 0.25, 0.032, 0.25, GOLD, { rotZ: 0.35 }),
      box(0, 0, 0, 0.032, 0.25, 0.25, GOLD, { rotZ: -0.25 }),
      box(0, 0.24, 0, 0.065, 0.065, 0.065, CYAN),
      box(0, -0.24, 0, 0.065, 0.065, 0.065, CYAN),
    ];
  }
  if (key === 'IgnisForgeHeart') {
    return [
      box(0, 0, 0, 0.15, 0.15, 0.15, [1.0, 0.48, 0.14]),
      box(0, 0, 0, 0.10, 0.10, 0.18, [1.0, 0.90, 0.36]),
      box(-0.18, 0, 0, 0.048, 0.20, 0.18, OBS),
      box(0.18, 0, 0, 0.048, 0.20, 0.18, OBS),
      box(0, 0.18, 0, 0.22, 0.048, 0.18, OBS),
      box(0, -0.18, 0, 0.22, 0.048, 0.18, OBS),
      box(0, 0.25, 0, 0.11, 0.042, 0.11, GOLD),
    ];
  }
  if (key === 'AstralCrownRelic') {
    return [
      box(0, -0.10, 0, 0.24, 0.075, 0.18, GOLD),
      box(-0.18, 0.08, 0, 0.055, 0.14, 0.062, GOLD),
      box(0, 0.12, 0, 0.068, 0.19, 0.068, GOLD),
      box(0.18, 0.08, 0, 0.055, 0.14, 0.062, GOLD),
      box(0, 0.14, 0.06, 0.052, 0.065, 0.042, c),
      box(-0.16, -0.06, 0.10, 0.042, 0.042, 0.032, CYAN),
      box(0.16, -0.06, 0.10, 0.042, 0.042, 0.032, CYAN),
    ];
  }
  if (key === 'ZephyrCrest') {
    return [
      box(0, 0, 0, 0.12, 0.18, 0.065, c),
      box(0, 0.02, 0.04, 0.068, 0.105, 0.036, WHITE),
      box(-0.19, 0.06, 0, 0.12, 0.055, 0.036, GOLD, { rotZ: 0.35 }),
      box(0.19, 0.06, 0, 0.12, 0.055, 0.036, GOLD, { rotZ: -0.35 }),
      box(-0.16, -0.06, 0, 0.10, 0.042, 0.032, hi, { rotZ: 0.55 }),
      box(0.16, -0.06, 0, 0.10, 0.042, 0.032, hi, { rotZ: -0.55 }),
    ];
  }
  if (key === 'MonarchResonanceCore') {
    return [
      box(0, 0, 0, 0.14, 0.24, 0.14, c),
      box(0, 0, 0, 0.19, 0.11, 0.19, hi),
      box(0, 0, 0, 0.08, 0.28, 0.08, WHITE),
      box(-0.22, 0.02, 0, 0.042, 0.16, 0.042, GOLD, { rotZ: 0.35 }),
      box(0.22, 0.02, 0, 0.042, 0.16, 0.042, GOLD, { rotZ: -0.35 }),
      box(0, -0.26, 0, 0.11, 0.042, 0.11, DARK),
    ];
  }
  // ColossusEmberPlate
  return [
    box(0, 0, 0, 0.24, 0.26, 0.058, OBS),
    box(0, 0, 0.038, 0.16, 0.18, 0.036, c),
    box(0, 0, 0.056, 0.065, 0.12, 0.026, [1.0, 0.56, 0.14]),
    box(0, 0.24, 0, 0.26, 0.042, 0.068, GOLD_DK),
    box(0, -0.24, 0, 0.22, 0.042, 0.068, GOLD_DK),
    box(-0.22, 0, 0, 0.042, 0.22, 0.068, DARK),
    box(0.22, 0, 0, 0.042, 0.22, 0.068, DARK),
  ];
}

function buildTorchBoxes() {
  return [
    box(0, -0.14, 0, 0.064, 0.29, 0.064, WOOD),
    box(0, 0.11, 0, 0.072, 0.024, 0.072, IRON_DK),
    box(0, 0.17, 0, 0.072, 0.048, 0.072, [0.22, 0.16, 0.12]),
    box(0, 0.29, 0, 0.088, 0.112, 0.088, [1.0, 0.54, 0.12]),
    box(0, 0.37, 0, 0.056, 0.082, 0.056, [1.0, 0.94, 0.44]),
  ];
}

function buildNonCubeBlockBoxes(blockId, tilePalette) {
  const shape = blockShape(blockId);
  const top = tileRgb(blockTile(blockId, 2), tilePalette);
  const side = tileRgb(blockTile(blockId, 0), tilePalette);
  const bot = tileRgb(blockTile(blockId, 3), tilePalette);

  if (shape === 'custom') {
    const blk = blockOf(blockId);
    if (Array.isArray(blk.boxes) && blk.boxes.length > 0) {
      const s = 0.72;
      const out = [];
      for (const bx of blk.boxes) {
        const [x0, y0, z0] = bx.min;
        const [x1, y1, z1] = bx.max;
        const cx = ((x0 + x1) * 0.5 - 0.5) * s;
        const cy = ((y0 + y1) * 0.5 - 0.5) * s;
        const cz = ((z0 + z1) * 0.5 - 0.5) * s;
        const hx = Math.max(0.018, (x1 - x0) * 0.5 * s);
        const hy = Math.max(0.018, (y1 - y0) * 0.5 * s);
        const hz = Math.max(0.018, (z1 - z0) * 0.5 * s);
        const ft = bx.faceTile;
        const shade = bx.shade ?? 1;
        if (!ft || ft === 'all') {
          const scaleRgb = (rgb) => [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
          out.push(box(cx, cy, cz, hx, hy, hz, scaleRgb(side), {
            faceRgbs: { top: scaleRgb(top), bottom: scaleRgb(bot), side: scaleRgb(side) },
          }));
        } else {
          const tIdx = ft === 'top' ? blk.tiles.top
            : ft === 'bottom' ? blk.tiles.bottom
            : ft === 'accent' ? (blk.tiles.accent ?? blk.tiles.top)
            : blk.tiles.side;
          const rgb = tileRgb(tIdx, tilePalette);
          out.push(box(cx, cy, cz, hx, hy, hz, [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade]));
        }
      }
      return out;
    }
  }
  if (shape === 'torch') return buildTorchBoxes();
  if (shape === 'lantern') {
    const core = blockId === B.SoundSensor ? [0.42, 0.88, 1.0] : [1.0, 0.84, 0.40];
    return [
      box(0, -0.24, 0, 0.20, 0.055, 0.20, DARK),
      box(-0.15, 0, -0.15, 0.032, 0.22, 0.032, DARK),
      box(0.15, 0, -0.15, 0.032, 0.22, 0.032, DARK),
      box(-0.15, 0, 0.15, 0.032, 0.22, 0.032, DARK),
      box(0.15, 0, 0.15, 0.032, 0.22, 0.032, DARK),
      box(0, 0.0, 0, 0.15, 0.19, 0.15, core),
      box(0, 0.0, 0, 0.09, 0.11, 0.165, WHITE),
      box(0, 0.24, 0, 0.20, 0.055, 0.20, DARK),
      box(0, 0.31, 0, 0.13, 0.035, 0.13, IRON_DK),
      box(0, 0.38, 0, 0.075, 0.055, 0.035, GOLD),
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
  if (blockId === B.Bed || shape === 'bed') {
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
      box(0, 0.06, 0.05, 0.048, 0.18, 0.052, tint(c, WHITE, 0.55)),
      box(-0.14, -0.06, 0.03, 0.068, 0.17, 0.068, tint(c, WHITE, 0.28), { rotZ: 0.35 }),
      box(0.14, -0.08, -0.02, 0.068, 0.15, 0.068, mix(c, 0.82), { rotZ: -0.35 }),
    ];
  }
  if (key === 'StarSteelIngot' || key === 'AstralIngot') return buildIngotBoxes(c, GOLD, GOLD_DK);
  if (key.endsWith('Ingot') || key === 'ClayBrick') return buildIngotBoxes(c);
  if (key === 'Charcoal' || key === 'Coal') {
    return [
      box(0, -0.02, 0, 0.19, 0.17, 0.16, c),
      box(0.11, 0.11, 0.05, 0.11, 0.10, 0.10, mix(c, 1.45)),
      box(-0.11, -0.10, -0.06, 0.10, 0.11, 0.09, mix(c, 0.72)),
      box(-0.04, 0.08, 0.10, 0.06, 0.05, 0.04, mix(c, 1.85)),
    ];
  }
  if (key === 'Stick') {
    return [
      box(0, 0, 0, 0.044, 0.38, 0.044, WOOD, { rotZ: -0.38 }),
      box(0.02, 0.06, 0.025, 0.024, 0.14, 0.028, WOOD_DK, { rotZ: -0.38 }),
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
  if (key === 'HorizonShield') return buildShieldBoxes(c);
  if (key === 'RecurveBow') return buildBowBoxes(c);
  if (key === 'Arrow') {
    return [
      box(0, 0, 0, 0.024, 0.34, 0.024, WOOD),
      box(0, 0.36, 0, 0.058, 0.078, 0.024, IRON),
      box(0, 0.43, 0, 0.026, 0.042, 0.018, WHITE),
      box(-0.058, -0.30, 0, 0.048, 0.078, 0.018, WHITE),
      box(0.058, -0.30, 0, 0.048, 0.078, 0.018, WHITE),
    ];
  }
  if (key === 'ResonanceStaff' || key === 'NatureStaff') {
    return buildStaffBoxes(c, key === 'NatureStaff' ? [0.78, 1.0, 0.72] : WHITE, key === 'NatureStaff');
  }
  if (key === 'FlareOrb' || key === 'FrostCrystalOrb') {
    return [
      box(0, 0, 0, 0.17, 0.17, 0.17, c),
      box(0, 0, 0, 0.21, 0.11, 0.11, tint(c, WHITE, 0.4)),
      box(0, 0, 0, 0.11, 0.21, 0.11, tint(c, WHITE, 0.55)),
    ];
  }
  if (it.cat === 'weapon') {
    if (key.includes('Spear')) return buildSpearBoxes(it, c);
    return buildSwordBoxes(it, c);
  }
  if (it.cat === 'tool') {
    if (it.toolType === 'pickaxe') return buildPickaxeBoxes(it, c);
    if (it.toolType === 'axe') return buildAxeBoxes(it, c);
    if (it.toolType === 'shovel') return buildShovelBoxes(it, c);
    if (it.toolType === 'hoe') return buildHoeBoxes(it, c);
    if (it.toolType === 'rod') {
      const isStarRod = key === 'StarlightFishingRod';
      const tipCol = isStarRod ? [0.42, 0.96, 1.0] : WOOD_DK;
      const trim = isStarRod ? GOLD : IRON;
      return [
        box(-0.20, -0.28, 0, 0.044, 0.14, 0.044, WOOD_DK, { rotZ: -0.45 }),
        box(-0.08, -0.10, 0, 0.036, 0.14, 0.036, c, { rotZ: -0.45 }),
        box(0.04, 0.12, 0, 0.028, 0.15, 0.028, c, { rotZ: -0.48 }),
        box(0.15, 0.34, 0, 0.022, 0.13, 0.022, tipCol, { rotZ: -0.54 }),
        box(-0.10, -0.15, 0.045, 0.058, 0.058, 0.038, trim),
        box(0.01, 0.06, 0.032, 0.032, 0.018, 0.024, trim),
        box(0.24, 0.12, 0, 0.010, 0.25, 0.010, isStarRod ? [0.58, 0.98, 1.0] : WHITE),
        box(0.24, -0.02, 0, 0.042, 0.042, 0.042, [0.96, 0.34, 0.26]),
        box(0.24, -0.055, 0, 0.038, 0.026, 0.038, WHITE),
      ];
    }
    if (it.toolType === 'shears') {
      return [
        box(-0.09, 0.10, 0, 0.042, 0.20, 0.026, IRON, { rotZ: -0.25 }),
        box(0.09, 0.10, 0, 0.042, 0.20, 0.026, IRON, { rotZ: 0.25 }),
        box(0, -0.02, 0.02, 0.035, 0.035, 0.032, GOLD),
        box(-0.12, -0.18, 0, 0.075, 0.095, 0.036, [0.78, 0.28, 0.24]),
        box(0.12, -0.18, 0, 0.075, 0.095, 0.036, [0.78, 0.28, 0.24]),
      ];
    }
    if (key === 'WateringCan') {
      return [
        box(0, -0.06, 0, 0.18, 0.16, 0.15, c),
        box(0.24, 0.05, 0, 0.12, 0.042, 0.042, c, { rotZ: 0.52 }),
        box(0.31, 0.11, 0, 0.042, 0.058, 0.052, IRON),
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
  if (it.armorSlot) return buildArmorBoxes(it, it.armorSlot, c);
  if (key.includes('GateKey') || key === 'AncientKeyShard') return buildKeyBoxes(c);
  if (
    key === 'HeartOfTheGrove' || key === 'AbyssalAquaCore' || key === 'IgnisForgeHeart' ||
    key === 'AstralCrownRelic' || key === 'ZephyrCrest' || key === 'MonarchResonanceCore' ||
    key === 'ColossusEmberPlate'
  ) {
    return buildBossRelicBoxes(key, c);
  }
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
  // Ornate fallback crystal emblem
  return [
    box(0, 0, 0, 0.16, 0.18, 0.14, c),
    box(0, 0.21, 0, 0.085, 0.085, 0.085, GOLD),
    box(-0.21, 0, 0, 0.062, 0.11, 0.062, tint(c, WHITE, 0.45)),
    box(0.21, 0, 0, 0.062, 0.11, 0.062, tint(c, WHITE, 0.45)),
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
