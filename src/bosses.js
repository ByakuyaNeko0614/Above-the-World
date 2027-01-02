// 七大階梯式多階段 Boss、專屬破防機制、紅區預警幾何與召喚星壇觸發系統（純邏輯，不碰 DOM；絕不 import entities.js/structures.js）。
import { B } from './constants.js';
import { isSolid } from './blocks.js';
import { itemOf } from './items.js';
import { sampleAnimationPose, appendRigGeometry } from './models.js';

export const BOSS_DEFS = Object.freeze({
  sylvan_heartwarden: Object.freeze({
    id: 'sylvan_heartwarden',
    i18nKey: 'boss_sylvan_heartwarden',
    name: '古林樹心巨像',
    enName: 'Sylvan Heartwarden',
    dim: 'overworld',
    rigId: 'golem',
    maxHp: 280,
    phases: 2,
    scale: 1.55,
    damage: 6,
    speed: 3.2,
    weakTool: 'axe',
    drop: 1090,
    drops: Object.freeze([Object.freeze([1090, 1]), Object.freeze([1013, 2])]),
    palette: Object.freeze({
      body: [0.34, 0.25, 0.16],
      core: [0.28, 0.88, 0.48],
      head: [0.30, 0.44, 0.22],
      armL: [0.36, 0.27, 0.18],
      armR: [0.36, 0.27, 0.18],
      legL: [0.28, 0.21, 0.14],
      legR: [0.28, 0.21, 0.14],
      crown: [0.46, 0.92, 0.56],
    }),
  }),
  abyssal_leviathan: Object.freeze({
    id: 'abyssal_leviathan',
    i18nKey: 'boss_abyssal_leviathan',
    name: '深海星盤巨獸',
    enName: 'Abyssal Leviathan',
    dim: 'overworld',
    rigId: 'aquatic',
    maxHp: 260,
    phases: 2,
    scale: 1.85,
    damage: 7,
    speed: 3.8,
    aquatic: true,
    drop: 1092,
    drops: Object.freeze([Object.freeze([1092, 1]), Object.freeze([1013, 2])]),
    palette: Object.freeze({
      body: [0.14, 0.36, 0.54],
      head: [0.18, 0.48, 0.68],
      finL: [0.32, 0.84, 0.92],
      finR: [0.32, 0.84, 0.92],
      tail: [0.12, 0.32, 0.48],
    }),
  }),
  ignis_forge_lord: Object.freeze({
    id: 'ignis_forge_lord',
    i18nKey: 'boss_ignis_forge_lord',
    name: '熾核鍛爐霸主',
    enName: 'Ignis Forge-Lord',
    dim: 'pyroclasm',
    rigId: 'golem',
    maxHp: 300,
    phases: 2,
    scale: 1.70,
    damage: 8,
    speed: 3.4,
    drop: 1093,
    drops: Object.freeze([Object.freeze([1093, 1]), Object.freeze([1018, 3])]),
    palette: Object.freeze({
      body: [0.24, 0.14, 0.14],
      core: [1.0, 0.44, 0.12],
      head: [0.34, 0.18, 0.16],
      armL: [0.42, 0.20, 0.16],
      armR: [0.85, 0.38, 0.14],
      legL: [0.22, 0.14, 0.14],
      legR: [0.22, 0.14, 0.14],
      crown: [1.0, 0.68, 0.22],
    }),
  }),
  astral_weaver: Object.freeze({
    id: 'astral_weaver',
    i18nKey: 'boss_astral_weaver',
    name: '星穹織界者',
    enName: 'Astral Weaver',
    dim: 'astral_rift',
    rigId: 'weaver',
    maxHp: 360,
    phases: 3,
    scale: 1.85,
    damage: 9,
    speed: 4.0,
    flying: true,
    drop: 1094,
    drops: Object.freeze([Object.freeze([1094, 1]), Object.freeze([1013, 4])]),
    palette: Object.freeze({
      body: [0.22, 0.16, 0.42],
      core: [0.58, 0.92, 1.0],
      head: [0.34, 0.22, 0.62],
      wingL: [0.52, 0.36, 0.88],
      wingR: [0.52, 0.36, 0.88],
      crown: [0.95, 0.82, 0.44],
    }),
  }),
  aether_archon: Object.freeze({
    id: 'aether_archon',
    i18nKey: 'boss_aether_archon',
    name: '雲穹風暴執政官',
    enName: 'Aether Archon',
    dim: 'aetheris',
    rigId: 'avian',
    maxHp: 240,
    phases: 2,
    scale: 1.75,
    damage: 6,
    speed: 4.4,
    flying: true,
    drop: 1095,
    drops: Object.freeze([Object.freeze([1095, 1]), Object.freeze([1017, 3])]),
    palette: Object.freeze({
      body: [0.84, 0.92, 0.96],
      head: [0.92, 0.96, 1.0],
      wingL: [0.52, 0.88, 0.92],
      wingR: [0.52, 0.88, 0.92],
      tail: [0.68, 0.92, 0.95],
      crown: [0.96, 0.84, 0.48],
    }),
  }),
  crystal_monarch: Object.freeze({
    id: 'crystal_monarch',
    i18nKey: 'boss_crystal_monarch',
    name: '試煉晶王',
    enName: 'Crystal Monarch',
    dim: 'overworld',
    rigId: 'golem',
    maxHp: 250,
    phases: 2,
    scale: 1.60,
    damage: 7,
    speed: 3.3,
    weakTool: 'pickaxe',
    drop: 1096,
    drops: Object.freeze([Object.freeze([1096, 1]), Object.freeze([1006, 4])]),
    palette: Object.freeze({
      body: [0.22, 0.56, 0.64],
      core: [0.68, 0.98, 0.96],
      head: [0.32, 0.72, 0.82],
      armL: [0.28, 0.62, 0.72],
      armR: [0.28, 0.62, 0.72],
      legL: [0.20, 0.48, 0.56],
      legR: [0.20, 0.48, 0.56],
      crown: [0.86, 0.98, 1.0],
    }),
  }),
  obsidian_colossus: Object.freeze({
    id: 'obsidian_colossus',
    i18nKey: 'boss_obsidian_colossus',
    name: '黑曜熔岩巨像',
    enName: 'Obsidian Colossus',
    dim: 'pyroclasm',
    rigId: 'golem',
    maxHp: 320,
    phases: 2,
    scale: 1.80,
    damage: 9,
    speed: 3.0,
    weakTool: 'pickaxe',
    drop: 1097,
    drops: Object.freeze([Object.freeze([1097, 1]), Object.freeze([1008, 1])]),
    palette: Object.freeze({
      body: [0.14, 0.12, 0.18],
      core: [0.96, 0.36, 0.14],
      head: [0.20, 0.16, 0.24],
      armL: [0.24, 0.18, 0.26],
      armR: [0.24, 0.18, 0.26],
      legL: [0.14, 0.12, 0.16],
      legR: [0.14, 0.12, 0.16],
      crown: [1.0, 0.52, 0.20],
    }),
  }),
});

export const BOSS_ENGAGE_RADIUS = 28;
export const BOSS_DISENGAGE_RADIUS = 40;
export const BOSS_LEASH_RADIUS = 42;
export const BOSS_RESET_RADIUS = 72;
export const BOSS_RESET_DELAY = 5.0;
export const BOSS_GRAVITY = 22;
export const BOSS_STEP_HEIGHT = 1.6;

export const BOSS_ATTACK_CATALOG = Object.freeze({
  sylvan_heartwarden: Object.freeze(['vine_snare', 'earth_quake']),
  abyssal_leviathan: Object.freeze(['hydro_beam', 'abyssal_vortex']),
  ignis_forge_lord: Object.freeze(['magma_smash', 'lava_geyser']),
  astral_weaver: Object.freeze(['star_lances', 'void_rift']),
  aether_archon: Object.freeze(['gale_blades', 'sky_lightning']),
  crystal_monarch: Object.freeze(['crystal_spikes', 'prism_nova']),
  obsidian_colossus: Object.freeze(['obsidian_fissure', 'meteor_crush']),
});

const ATTACK_VFX_META = Object.freeze({
  vine_snare: Object.freeze({ radius: 4.4, maxTele: 1.05, dur: 0.90, pStyle: 'upward', pCount: 18, pCols: [[0.22, 0.78, 0.34], [0.42, 0.30, 0.16], [0.58, 0.96, 0.44]] }),
  earth_quake: Object.freeze({ radius: 5.4, maxTele: 1.15, dur: 0.95, pStyle: 'ring', pCount: 22, pCols: [[0.54, 0.42, 0.28], [0.34, 0.68, 0.30], [0.78, 0.72, 0.50]] }),
  hydro_beam: Object.freeze({ radius: 3.4, maxTele: 1.10, dur: 0.85, pStyle: 'spiral', pCount: 20, pCols: [[0.22, 0.88, 1.0], [0.68, 0.98, 1.0], [0.14, 0.54, 0.86]] }),
  abyssal_vortex: Object.freeze({ radius: 5.0, maxTele: 1.10, dur: 1.05, pStyle: 'spiral', pCount: 24, pCols: [[0.14, 0.46, 0.78], [0.36, 0.90, 0.98], [0.82, 0.98, 1.0]] }),
  magma_smash: Object.freeze({ radius: 5.2, maxTele: 1.15, dur: 0.95, pStyle: 'radial', pCount: 24, pCols: [[1.0, 0.34, 0.08], [1.0, 0.72, 0.18], [0.32, 0.16, 0.12]] }),
  lava_geyser: Object.freeze({ radius: 4.8, maxTele: 1.05, dur: 1.00, pStyle: 'upward', pCount: 22, pCols: [[1.0, 0.42, 0.08], [1.0, 0.84, 0.26], [0.85, 0.20, 0.08]] }),
  star_lances: Object.freeze({ radius: 4.6, maxTele: 1.00, dur: 0.90, pStyle: 'radial', pCount: 22, pCols: [[0.62, 0.94, 1.0], [0.68, 0.40, 1.0], [1.0, 0.90, 0.48]] }),
  void_rift: Object.freeze({ radius: 5.0, maxTele: 1.15, dur: 1.05, pStyle: 'spiral', pCount: 24, pCols: [[0.48, 0.22, 0.88], [0.22, 0.88, 1.0], [0.96, 0.76, 1.0]] }),
  gale_blades: Object.freeze({ radius: 4.4, maxTele: 0.92, dur: 0.80, pStyle: 'ring', pCount: 18, pCols: [[0.76, 0.98, 1.0], [0.46, 0.88, 0.92], [1.0, 1.0, 1.0]] }),
  sky_lightning: Object.freeze({ radius: 4.0, maxTele: 0.95, dur: 0.75, pStyle: 'radial', pCount: 22, pCols: [[0.82, 0.98, 1.0], [1.0, 0.94, 0.46], [0.44, 0.86, 1.0]] }),
  crystal_spikes: Object.freeze({ radius: 4.6, maxTele: 1.00, dur: 0.95, pStyle: 'upward', pCount: 20, pCols: [[0.46, 0.98, 0.98], [0.86, 1.0, 1.0], [0.26, 0.68, 0.88]] }),
  prism_nova: Object.freeze({ radius: 5.2, maxTele: 1.08, dur: 0.90, pStyle: 'ring', pCount: 24, pCols: [[0.48, 1.0, 0.94], [0.96, 0.62, 1.0], [1.0, 0.96, 0.68]] }),
  obsidian_fissure: Object.freeze({ radius: 4.6, maxTele: 1.10, dur: 1.00, pStyle: 'upward', pCount: 22, pCols: [[0.22, 0.14, 0.30], [0.98, 0.34, 0.14], [0.76, 0.28, 0.88]] }),
  meteor_crush: Object.freeze({ radius: 5.4, maxTele: 1.25, dur: 1.10, pStyle: 'radial', pCount: 26, pCols: [[1.0, 0.44, 0.12], [0.26, 0.16, 0.32], [1.0, 0.82, 0.30]] }),
});

function pushSolidBox(pos, col, cx, cy, cz, hx, hy, hz, rgb) {
  const shades = [0.85, 0.72, 1.0, 0.60, 0.90, 0.78];
  const faces = [
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
    [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  for (let f = 0; f < 6; f++) {
    const sh = shades[f];
    const r = rgb[0] * sh, g = rgb[1] * sh, b = rgb[2] * sh;
    const fc = faces[f];
    const q = new Array(4);
    for (let i = 0; i < 4; i++) {
      q[i] = [cx + fc[i][0] * hx, cy + fc[i][1] * hy, cz + fc[i][2] * hz];
    }
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
}

function pushTiltedBox(pos, col, cx, cy, cz, hx, hy, hz, yaw, tiltX, rgb) {
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
  const ct = Math.cos(tiltX), st = Math.sin(tiltX);
  const shades = [0.86, 0.72, 1.0, 0.62, 0.90, 0.78];
  const faces = [
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
    [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  const xform = (lx, ly, lz) => {
    const ty = ly * ct - lz * st;
    const tz = ly * st + lz * ct;
    return [cx + lx * cyaw - tz * syaw, cy + ty, cz + lx * syaw + tz * cyaw];
  };
  for (let f = 0; f < 6; f++) {
    const sh = shades[f];
    const r = rgb[0] * sh, g = rgb[1] * sh, b = rgb[2] * sh;
    const fc = faces[f];
    const q = fc.map(c => xform(c[0] * hx, c[1] * hy, c[2] * hz));
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
}

function pushOrientedBeam(pos, col, ax, ay, az, bx, by, bz, radius, rgb) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.05) return;
  const fx = dx / len, fy = dy / len, fz = dz / len;
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(fy) > 0.92) { ux = 1; uy = 0; uz = 0; }
  let rx = fy * uz - fz * uy;
  let ry = fz * ux - fx * uz;
  let rz = fx * uy - fy * ux;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx = (rx / rl) * radius; ry = (ry / rl) * radius; rz = (rz / rl) * radius;
  const tx = (ry * fz - rz * fy) / (radius || 1) * radius;
  const ty = (rz * fx - rx * fz) / (radius || 1) * radius;
  const tz = (rx * fy - ry * fx) / (radius || 1) * radius;
  const a0 = [ax + rx + tx, ay + ry + ty, az + rz + tz];
  const a1 = [ax - rx + tx, ay - ry + ty, az - rz + tz];
  const a2 = [ax - rx - tx, ay - ry - ty, az - rz - tz];
  const a3 = [ax + rx - tx, ay + ry - ty, az + rz - tz];
  const b0 = [bx + rx + tx, by + ry + ty, bz + rz + tz];
  const b1 = [bx - rx + tx, by - ry + ty, bz - rz + tz];
  const b2 = [bx - rx - tx, by - ry - ty, bz - rz - tz];
  const b3 = [bx + rx - tx, by + ry - ty, bz + rz - tz];
  const quads = [
    [a0, a1, b1, b0, 1.0],
    [a1, a2, b2, b1, 0.80],
    [a2, a3, b3, b2, 0.68],
    [a3, a0, b0, b3, 0.88],
  ];
  for (const [q0, q1, q2, q3, sh] of quads) {
    pos.push(
      q0[0], q0[1], q0[2], q1[0], q1[1], q1[2], q2[0], q2[1], q2[2],
      q0[0], q0[1], q0[2], q2[0], q2[1], q2[2], q3[0], q3[1], q3[2],
    );
    const r = rgb[0] * sh, g = rgb[1] * sh, b = rgb[2] * sh;
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
}

function findFirstObstaclePoint(world, a, b) {
  if (!world) return b;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  const steps = Math.max(2, Math.ceil(dist * 2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = a.x + dx * t, py = a.y + dy * t, pz = a.z + dz * t;
    const blk = world.get(Math.floor(px), Math.floor(py), Math.floor(pz));
    if (isSolid(blk) && blk !== B.Water && blk !== B.HotSpring) return { x: px, y: py, z: pz, blocked: true };
  }
  return { x: b.x, y: b.y, z: b.z, blocked: false };
}

function hasLineOfSightObstacle(world, a, b) {
  return Boolean(findFirstObstaclePoint(world, a, b).blocked);
}

function appendTelegraphVfx(pos, col, boss, clock) {
  const rad = boss.telegraphRadius || 4.2;
  const pulse = 0.72 + 0.28 * Math.sin(clock * 16);
  const red = [0.98 * pulse, 0.14, 0.12];
  const tx = boss.telegraphX, ty = boss.telegraphY, tz = boss.telegraphZ;
  const ox = boss.telegraphOriginX ?? boss.x;
  const oy = boss.telegraphOriginY ?? (boss.y + 1.8);
  const oz = boss.telegraphOriginZ ?? boss.z;
  const kind = boss.telegraphKind || 'slam';
  const prog = 1 - Math.max(0, Math.min(1, boss.telegraphTimer / Math.max(0.05, boss.telegraphMax || 1)));

  // 基礎鮮紅危險標記環（確保任何招式都具備清楚的閃避辨識度與紅色預警幾何）
  pushSolidBox(pos, col, tx, ty + 0.10, tz, 0.52, 0.07, 0.52, red);
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * Math.PI * 2 + clock * 1.4;
    pushSolidBox(pos, col, tx + Math.cos(ang) * rad, ty + 0.10, tz + Math.sin(ang) * rad, 0.30, 0.08, 0.30, red);
  }

  // 各 Boss 專屬元素蓄力預警
  if (kind === 'vine_snare' || kind === 'earth_quake') {
    const gCol = kind === 'vine_snare' ? [0.24, 0.88, 0.38] : [0.76, 0.62, 0.34];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      pushTiltedBox(pos, col, tx + Math.cos(a) * rad * (1 - prog * 0.3), ty + 0.25 + prog * 0.4, tz + Math.sin(a) * rad * (1 - prog * 0.3), 0.16, 0.35 + prog * 0.3, 0.16, a, 0.4, gCol);
    }
  } else if (kind === 'hydro_beam') {
    pushOrientedBeam(pos, col, ox, oy, oz, tx, ty + 0.8, tz, 0.08 + prog * 0.08, [0.36, 0.94, 1.0]);
    pushSolidBox(pos, col, ox, oy, oz, 0.32 + prog * 0.28, 0.32 + prog * 0.28, 0.32 + prog * 0.28, [0.46, 0.98, 1.0]);
  } else if (kind === 'abyssal_vortex') {
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - clock * 4.5;
      const r = rad * (1.0 - (k % 2) * 0.22);
      pushSolidBox(pos, col, tx + Math.cos(a) * r, ty + 0.35 + (k % 3) * 0.35, tz + Math.sin(a) * r, 0.20, 0.22, 0.20, [0.24, 0.82, 0.98]);
    }
  } else if (kind === 'magma_smash' || kind === 'lava_geyser') {
    const fCol = [1.0, 0.56, 0.12];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      pushSolidBox(pos, col, tx + Math.cos(a) * rad * 0.65, ty + 0.16, tz + Math.sin(a) * rad * 0.65, 0.24, 0.14 + prog * 0.55, 0.24, fCol);
    }
  } else if (kind === 'star_lances' || kind === 'void_rift') {
    const sCol = kind === 'star_lances' ? [0.68, 0.92, 1.0] : [0.68, 0.36, 1.0];
    const h = kind === 'star_lances' ? 9.0 : 2.6;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + clock * 2.1;
      pushSolidBox(pos, col, tx + Math.cos(a) * (rad * 0.72), ty + h, tz + Math.sin(a) * (rad * 0.72), 0.22, 0.22, 0.22, sCol);
    }
    if (kind === 'star_lances') {
      pushOrientedBeam(pos, col, tx, ty + h, tz, tx, ty + 0.1, tz, 0.06 + prog * 0.06, [0.84, 0.92, 1.0]);
    }
  } else if (kind === 'gale_blades') {
    const yaw = Math.atan2(tx - ox, tz - oz);
    pushOrientedBeam(pos, col, ox, oy, oz, tx, ty + 0.9, tz, 0.07, [0.78, 0.98, 1.0]);
    pushTiltedBox(pos, col, ox, oy, oz, 0.9 + prog * 0.6, 0.08, 0.22, yaw, 0, [0.56, 0.94, 0.98]);
  } else if (kind === 'sky_lightning') {
    const topY = ty + 14;
    pushOrientedBeam(pos, col, tx, topY, tz, tx, ty + 0.1, tz, 0.06 + prog * 0.06, [0.92, 0.98, 1.0]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + clock * 3.8;
      pushSolidBox(pos, col, tx + Math.cos(a) * 1.6, topY - 1.5, tz + Math.sin(a) * 1.6, 0.24, 0.24, 0.24, [1.0, 0.94, 0.48]);
    }
  } else if (kind === 'crystal_spikes' || kind === 'prism_nova') {
    const cCol = [0.56, 1.0, 0.98];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      pushOrientedBeam(pos, col, tx, ty + 0.4, tz, tx + Math.cos(a) * rad, ty + 0.4, tz + Math.sin(a) * rad, 0.06 + prog * 0.05, cCol);
    }
  } else if (kind === 'obsidian_fissure') {
    pushOrientedBeam(pos, col, ox, boss.y + 0.15, oz, tx, ty + 0.15, tz, 0.16 + prog * 0.10, [0.84, 0.28, 0.96]);
  } else if (kind === 'meteor_crush') {
    const my = ty + 14 * (1 - prog * 0.85);
    pushSolidBox(pos, col, tx, my, tz, 0.95, 0.95, 0.95, [0.24, 0.14, 0.28]);
    pushSolidBox(pos, col, tx, my + 0.65, tz, 0.72, 0.45, 0.72, [1.0, 0.46, 0.12]);
  }
}

function appendReleaseVfx(pos, col, e) {
  const t = Math.max(0, Math.min(1, e.age / Math.max(0.05, e.duration)));
  const fade = 1 - t;
  const rad = e.radius || 4.4;
  const x = e.x, y = e.y, z = e.z;
  const ox = e.ox ?? x, oy = e.oy ?? (y + 1.8), oz = e.oz ?? z;

  switch (e.kind) {
    case 'vine_snare': {
      const rise = Math.sin(t * Math.PI);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const r = rad * (0.45 + (k % 2) * 0.42);
        const h = (1.35 + (k % 3) * 0.55) * rise;
        pushTiltedBox(pos, col, x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, 0.18, Math.max(0.08, h), 0.18, a, 0.36, k % 2 ? [0.22, 0.78, 0.34] : [0.40, 0.28, 0.15]);
      }
      break;
    }
    case 'earth_quake': {
      const rr = rad * (0.2 + t * 1.15);
      const lift = Math.max(0.08, (1 - t) * 1.45);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        pushTiltedBox(pos, col, x + Math.cos(a) * rr, y + lift * 0.5, z + Math.sin(a) * rr, 0.45, lift * 0.65, 0.38, a, -0.32, k % 3 === 0 ? [0.32, 0.72, 0.30] : [0.50, 0.42, 0.30]);
      }
      break;
    }
    case 'hydro_beam': {
      const ex = e.endX ?? x, ey = e.endY ?? (y + 0.9), ez = e.endZ ?? z;
      const thick = (0.48 - t * 0.26);
      pushOrientedBeam(pos, col, ox, oy, oz, ex, ey, ez, Math.max(0.10, thick), [0.24, 0.88, 1.0]);
      pushOrientedBeam(pos, col, ox, oy, oz, ex, ey, ez, Math.max(0.06, thick * 0.52), [0.84, 1.0, 1.0]);
      for (let k = 0; k < 6; k++) {
        const f = (k + 0.5) / 6;
        const px = ox + (ex - ox) * f, py = oy + (ey - oy) * f, pz = oz + (ez - oz) * f;
        const a = t * 12 + k * 1.4;
        pushSolidBox(pos, col, px + Math.cos(a) * 0.65, py + Math.sin(a) * 0.65, pz, 0.14, 0.14, 0.14, [0.52, 0.98, 1.0]);
      }
      break;
    }
    case 'abyssal_vortex': {
      for (let k = 0; k < 16; k++) {
        const frac = k / 16;
        const a = frac * Math.PI * 6 + t * 11;
        const r = rad * (0.28 + frac * 0.72) * (0.85 + fade * 0.25);
        const py = y + frac * 5.2 * (0.5 + Math.sin(t * Math.PI) * 0.65);
        pushSolidBox(pos, col, x + Math.cos(a) * r, py, z + Math.sin(a) * r, 0.24 * fade + 0.08, 0.28, 0.24 * fade + 0.08, k % 2 ? [0.18, 0.66, 0.92] : [0.58, 0.96, 1.0]);
      }
      break;
    }
    case 'magma_smash': {
      const dr = 0.7 + t * rad * 0.95;
      const dh = Math.max(0.1, (1 - t) * 2.2);
      pushSolidBox(pos, col, x, y + dh * 0.5, z, dr * 0.65, dh * 0.5, dr * 0.65, [1.0, 0.42 + fade * 0.35, 0.10]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        pushOrientedBeam(pos, col, x, y + 0.4, z, x + Math.cos(a) * dr * 1.15, y + 0.2 + Math.sin(t * Math.PI) * 2.8, z + Math.sin(a) * dr * 1.15, 0.18 * fade + 0.05, [1.0, 0.68, 0.16]);
      }
      break;
    }
    case 'lava_geyser': {
      const h = 6.2 * Math.sin(Math.min(1, t * 1.1) * Math.PI);
      const offsets = [[0, 0], [2.1, 0], [-2.0, 1.3], [-1.5, -1.9], [1.6, -1.8]];
      for (let i = 0; i < offsets.length; i++) {
        const gx = x + offsets[i][0], gz = z + offsets[i][1];
        const gh = Math.max(0.15, h * (i === 0 ? 1.15 : 0.85));
        pushSolidBox(pos, col, gx, y + gh * 0.5, gz, 0.42 * fade + 0.14, gh * 0.5, 0.42 * fade + 0.14, [1.0, 0.36 + (i % 2) * 0.32, 0.08]);
      }
      break;
    }
    case 'star_lances': {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const r = k === 0 ? 0 : rad * 0.72;
        const lx = x + Math.cos(a) * r, lz = z + Math.sin(a) * r;
        const dropTop = y + 11 * (1 - Math.min(1, t * 1.6)) + 1.5;
        pushOrientedBeam(pos, col, lx, dropTop + 5.5, lz, lx, Math.max(y, dropTop - 4.0), lz, 0.18 * fade + 0.06, k % 2 ? [0.62, 0.96, 1.0] : [0.76, 0.42, 1.0]);
        pushSolidBox(pos, col, lx, y + 0.25, lz, 0.42 * (0.4 + t), 0.18 * fade + 0.04, 0.42 * (0.4 + t), [1.0, 0.90, 0.50]);
      }
      break;
    }
    case 'void_rift': {
      const rr = rad * (0.35 + t * 0.95);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + t * 6;
        pushSolidBox(pos, col, x + Math.cos(a) * rr, y + 1.6, z + Math.sin(a) * rr, 0.22, 0.22, 0.22, [0.58, 0.26, 1.0]);
        pushSolidBox(pos, col, x + Math.cos(a) * rr * 0.75, y + 1.6 + Math.sin(a) * rr * 0.65, z, 0.18, 0.18, 0.18, [0.34, 0.94, 1.0]);
      }
      pushTiltedBox(pos, col, x, y + 1.6, z, 0.55 + t * 1.4, 0.55 + t * 1.4, 0.55 + t * 1.4, t * 4, t * 2.5, [0.92, 0.78, 1.0]);
      break;
    }
    case 'gale_blades': {
      const baseYaw = Math.atan2(x - ox, z - oz);
      for (let b = -1; b <= 1; b++) {
        const yaw = baseYaw + b * 0.34;
        const dist = (Math.hypot(x - ox, z - oz) + 3.0) * t;
        const bx = ox + Math.sin(yaw) * dist;
        const bz = oz + Math.cos(yaw) * dist;
        pushTiltedBox(pos, col, bx, oy - 0.3, bz, 1.8 * fade + 0.6, 0.10, 0.34, yaw, 0, b === 0 ? [0.92, 1.0, 1.0] : [0.46, 0.88, 0.94]);
      }
      break;
    }
    case 'sky_lightning': {
      let lx = x, ly = y + 16, lz = z;
      const segs = 7;
      for (let s = 1; s <= segs; s++) {
        const nx = s === segs ? x : x + Math.sin(s * 3.7 + e.seed) * 1.4;
        const ny = y + 16 * (1 - s / segs);
        const nz = s === segs ? z : z + Math.cos(s * 4.3 + e.seed) * 1.4;
        pushOrientedBeam(pos, col, lx, ly, lz, nx, ny, nz, 0.24 * fade + 0.08, s % 2 ? [1.0, 0.98, 0.68] : [0.58, 0.96, 1.0]);
        lx = nx; ly = ny; lz = nz;
      }
      const rr = rad * (0.25 + t * 1.0);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        pushSolidBox(pos, col, x + Math.cos(a) * rr, y + 0.18, z + Math.sin(a) * rr, 0.32, 0.12 * fade + 0.04, 0.32, [0.74, 0.98, 1.0]);
      }
      break;
    }
    case 'crystal_spikes': {
      const rise = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        const r = k === 0 ? 0.1 : rad * (0.45 + (k % 2) * 0.42);
        const h = (k === 0 ? 2.8 : 1.7 + (k % 3) * 0.4) * rise;
        pushTiltedBox(pos, col, x + Math.cos(a) * r, y + h * 0.6, z + Math.sin(a) * r, 0.28 * fade + 0.10, Math.max(0.1, h), 0.28 * fade + 0.10, a, 0.26, k % 2 ? [0.46, 0.98, 1.0] : [0.88, 1.0, 1.0]);
      }
      break;
    }
    case 'prism_nova': {
      const rayLen = rad * (0.5 + t * 1.25);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + t * 2.2;
        const c = k % 3 === 0 ? [0.44, 1.0, 0.96] : k % 3 === 1 ? [0.96, 0.56, 1.0] : [1.0, 0.96, 0.58];
        pushOrientedBeam(pos, col, x, y + 1.0, z, x + Math.cos(a) * rayLen, y + 1.0 + Math.sin(t * Math.PI) * 1.2, z + Math.sin(a) * rayLen, 0.22 * fade + 0.06, c);
      }
      break;
    }
    case 'obsidian_fissure': {
      const dx = x - ox, dz = z - oz;
      const yaw = Math.atan2(dx, dz);
      const count = 8;
      for (let k = 1; k <= count; k++) {
        const frac = k / count;
        if (frac > t * 1.5 + 0.15) continue;
        const sx = ox + dx * frac, sz = oz + dz * frac;
        const h = (1.1 + frac * 1.4) * fade;
        pushTiltedBox(pos, col, sx, y + h * 0.55, sz, 0.34, Math.max(0.1, h), 0.28, yaw, -0.25, k % 2 ? [0.22, 0.14, 0.28] : [1.0, 0.38, 0.12]);
      }
      break;
    }
    case 'meteor_crush': {
      const rBurst = rad * (0.35 + t * 1.1);
      pushSolidBox(pos, col, x, y + 0.4 + fade * 1.4, z, 0.95 * fade + 0.15, 0.95 * fade + 0.15, 0.95 * fade + 0.15, [0.20, 0.14, 0.26]);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        pushSolidBox(pos, col, x + Math.cos(a) * rBurst, y + Math.sin(t * Math.PI) * 2.2 + 0.2, z + Math.sin(a) * rBurst, 0.32 * fade + 0.08, 0.32 * fade + 0.08, 0.32 * fade + 0.08, k % 2 ? [1.0, 0.42, 0.12] : [0.96, 0.78, 0.22]);
      }
      break;
    }
    default:
      pushSolidBox(pos, col, x, y + 0.5, z, rad * 0.5 * fade + 0.1, 0.4 * fade + 0.1, rad * 0.5 * fade + 0.1, [1.0, 0.35, 0.15]);
  }
}

function isBossChunkLoaded(world, x, z) {
  if (!world?.chunks || typeof world.chunks.has !== 'function') return true;
  const cx = Math.floor(x / 16);
  const cz = Math.floor(z / 16);
  return world.chunks.has(`${cx},${cz}`);
}

function findBossGroundY(world, x, y, z, maxDrop = 24) {
  if (!world || typeof world.get !== 'function') return null;
  if (!isBossChunkLoaded(world, x, z)) return null;
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const startY = Math.floor(y + BOSS_STEP_HEIGHT);
  const minY = Math.max(1, Math.floor(y - maxDrop));
  for (let iy = startY; iy >= minY; iy--) {
    const b = world.get(bx, iy, bz);
    if (isSolid(b) || b === B.HotSpring || b === B.Water) {
      return iy + 1;
    }
  }
  return null;
}

function isBossBlockedAt(world, x, y, z) {
  if (!world || typeof world.get !== 'function') return false;
  if (!isBossChunkLoaded(world, x, z)) return true;
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const by = Math.floor(y);
  // 需避開高於 stepHeight 的實心牆壁（1 格階梯可踏上）
  return isSolid(world.get(bx, by + 1, bz)) || isSolid(world.get(bx, by + 2, bz));
}

export class BossManager {
  activeBoss = null;
  floatingEvents = [];
  vfx = [];
  defeatedSet = new Set();
  clock = 0;

  clear() {
    this.activeBoss = null;
    this.floatingEvents.length = 0;
    this.vfx.length = 0;
  }

  clearAll() {
    this.clear();
    this.defeatedSet.clear();
  }

  resetActiveBossAltar(world = null) {
    const boss = this.activeBoss;
    if (boss?.altarKey && world?.blockEntities) {
      const [dim, coords] = String(boss.altarKey).split(':');
      const [ax, ay, az] = (coords || '').split(',').map(Number);
      if (Number.isInteger(ax) && Number.isInteger(ay) && Number.isInteger(az)) {
        const ent = world.blockEntities.get(dim || boss.dim || 'overworld', ax, ay, az);
        if (ent && ent.type === 'boss_altar' && ent.awakened) {
          ent.awakened = false;
          world.blockEntities.set(dim || boss.dim || 'overworld', ax, ay, az, ent);
        }
      }
    }
  }

  onPlayerDeath(world = null) {
    this.resetActiveBossAltar(world);
    this.clear();
  }

  getActiveBoss() {
    return this.activeBoss;
  }

  getHudBoss(playerPos = null, activeDim = null) {
    const boss = this.activeBoss;
    if (!boss || boss.dead) return null;
    if (activeDim && boss.dim && boss.dim !== activeDim) return null;
    if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
      const py = Number.isFinite(playerPos.y) ? playerPos.y : boss.y;
      const d = Math.hypot(playerPos.x - boss.x, py - boss.y, playerPos.z - boss.z);
      const dHome = Math.hypot(playerPos.x - boss.homeX, playerPos.z - boss.homeZ);
      if (d <= BOSS_ENGAGE_RADIUS && dHome <= BOSS_LEASH_RADIUS) boss.engaged = true;
      else if (d > BOSS_DISENGAGE_RADIUS || dHome > BOSS_LEASH_RADIUS) boss.engaged = false;
    }
    return boss.engaged ? boss : null;
  }

  spawnBoss(bossId, pos = { x: 0, y: 70, z: 0 }, dim = 'overworld', altarKey = null, opts = null) {
    const def = BOSS_DEFS[bossId];
    if (!def) return null;
    const x = Number(pos.x) || 0;
    const y = Number(pos.y) || 70;
    const z = Number(pos.z) || 0;
    const aKey = altarKey || `${dim}:${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
    const moves = BOSS_ATTACK_CATALOG[def.id] || ['slam'];
    const anchors = def.id === 'astral_weaver'
      ? [
          { idx: 0, x: x + 11, y: y + 6, z, alive: true, hp: 30 },
          { idx: 1, x: x - 11, y: y + 6, z: z + 6, alive: true, hp: 30 },
          { idx: 2, x: x - 11, y: y + 6, z: z - 6, alive: true, hp: 30 },
        ]
      : null;

    if (this.activeBoss && opts?.world) this.resetActiveBossAltar(opts.world);
    this.activeBoss = {
      id: def.id,
      name: def.name,
      enName: def.enName,
      rigId: def.rigId,
      dim: dim || def.dim || 'overworld',
      altarKey: aKey,
      x,
      y,
      z,
      vy: 0,
      homeX: x,
      homeY: y,
      homeZ: z,
      yaw: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      phase: 1,
      maxPhases: def.phases || 2,
      scale: def.scale || 1.6,
      height: 2.8 * (def.scale || 1.6),
      damage: def.damage || 6,
      speed: def.speed || 3.4,
      engaged: opts?.engaged !== undefined ? Boolean(opts.engaged) : true,
      disengageTimer: 0,
      shellIntegrity: (def.id === 'sylvan_heartwarden' || def.id === 'crystal_monarch') ? 100 : 0,
      overheated: false,
      overheatAcc: 0,
      stunTimer: 0,
      shielded: Boolean(anchors),
      anchors,
      gravityPulse: false,
      attackIdx: -1,
      telegraphTimer: 0,
      telegraphMax: 1.0,
      telegraphKind: moves[0],
      telegraphX: x,
      telegraphY: y,
      telegraphZ: z,
      telegraphOriginX: x,
      telegraphOriginY: y + 1.8,
      telegraphOriginZ: z,
      telegraphRadius: 4.5,
      attackCooldown: 1.6,
      hitFlash: 0,
      animPhase: 0,
      dead: false,
    };
    return this.activeBoss;
  }

  breakAnchor(idx) {
    const boss = this.activeBoss;
    if (!boss || !Array.isArray(boss.anchors) || !boss.anchors[idx]) return false;
    if (!boss.anchors[idx].alive) return false;
    boss.anchors[idx].alive = false;
    boss.shielded = boss.anchors.some(a => a.alive);
    if (!boss.shielded) {
      boss.stunTimer = Math.max(boss.stunTimer || 0, 2.2);
    }
    return true;
  }

  applyFrostOrb(pos = null) {
    const boss = this.activeBoss;
    if (!boss || boss.dead) return { cooled: false, stunned: false };
    if (boss.id !== 'ignis_forge_lord') return { cooled: false, stunned: false };
    if (pos && Math.hypot((pos.x ?? boss.x) - boss.x, (pos.z ?? boss.z) - boss.z) > 14) {
      return { cooled: false, stunned: false };
    }
    boss.overheated = false;
    boss.overheatAcc = 0;
    boss.stunTimer = Math.max(boss.stunTimer || 0, 3.5);
    this.floatingEvents.push({
      x: boss.x,
      y: boss.y + boss.height + 0.5,
      z: boss.z,
      vy: 1.2,
      age: 0,
      maxLife: 0.9,
      color: [0.55, 0.94, 1.0],
    });
    return { cooled: true, stunned: true };
  }

  damageBoss(amount, weaponCtx = {}, attackerPos = null, opts = null) {
    const boss = this.activeBoss;
    if (!boss || boss.dead) return { damage: 0, killed: false, drops: [] };
    boss.engaged = true;

    const raw = Math.max(1, Number(amount) || 1);
    const it = weaponCtx?.weaponId ? itemOf(weaponCtx.weaponId) : null;
    const toolType = weaponCtx?.toolType || it?.toolType || null;
    const projKind = weaponCtx?.projectileKind || null;

    let dmg = raw;
    const precomputed = Boolean(weaponCtx?.precomputed);
    if (!precomputed && weaponCtx?.enchants) {
      const powLvl = Number(weaponCtx.enchants.power) || 0;
      if (projKind && powLvl > 0) dmg *= 1 + powLvl * 0.25;
      const sharpLvl = Number(weaponCtx.enchants.sharpness) || 0;
      if (!projKind && sharpLvl > 0) dmg += sharpLvl * 1.5;
    }

    if (boss.id === 'sylvan_heartwarden' && boss.phase === 1) {
      if (toolType === 'axe') {
        boss.shellIntegrity = Math.max(0, boss.shellIntegrity - dmg);
      } else if (boss.shellIntegrity > 0) {
        dmg *= 0.85;
      }
    } else if (boss.id === 'crystal_monarch') {
      if (toolType === 'pickaxe') {
        if (!precomputed) dmg *= 2.2;
        boss.shellIntegrity = Math.max(0, boss.shellIntegrity - dmg);
      } else if (boss.shellIntegrity > 0) {
        dmg *= 0.85;
      }
    } else if (boss.id === 'obsidian_colossus' && toolType === 'pickaxe') {
      if (!precomputed) dmg *= 1.8;
    } else if (boss.id === 'ignis_forge_lord') {
      if (projKind === 'frost_orb') {
        this.applyFrostOrb({ x: boss.x, y: boss.y, z: boss.z });
        if (!precomputed) dmg *= 1.5;
      } else if (boss.overheated) {
        dmg *= 0.2;
      } else if (boss.stunTimer > 0) {
        dmg *= 1.4;
      }
    } else if (boss.id === 'astral_weaver') {
      const aliveAnchors = Array.isArray(boss.anchors) && boss.anchors.some(a => a.alive);
      boss.shielded = aliveAnchors;
      if (aliveAnchors) {
        dmg *= 0.15;
      }
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    boss.hp = Math.max(0, boss.hp - finalDmg);
    boss.hitFlash = 0.24;

    if (boss.hp > 0) {
      const hpRatio = boss.hp / Math.max(1, boss.maxHp);
      const prevPhase = boss.phase;
      if (boss.maxPhases >= 3) {
        if (hpRatio <= 0.33 && boss.phase < 3) boss.phase = 3;
        else if (hpRatio <= 0.66 && boss.phase < 2) boss.phase = 2;
      } else if (hpRatio <= 0.50 && boss.phase < 2) {
        boss.phase = 2;
      }
      if (boss.phase !== prevPhase) {
        if (boss.id === 'sylvan_heartwarden') boss.shellIntegrity = 0;
        if (boss.id === 'astral_weaver') {
          boss.gravityPulse = true;
          if (boss.phase === 3 && Array.isArray(boss.anchors)) {
            for (const a of boss.anchors) a.alive = true;
            boss.shielded = true;
          }
        }
        boss._pendingPhaseCb = true;
      }
    }

    if (attackerPos) {
      const dx = boss.x - attackerPos.x;
      const dz = boss.z - attackerPos.z;
      const d = Math.hypot(dx, dz) || 1;
      boss.x += (dx / d) * 0.22;
      boss.z += (dz / d) * 0.22;
    }

    this.floatingEvents.push({
      x: boss.x,
      y: boss.y + boss.height + 0.4,
      z: boss.z,
      vy: 1.4,
      age: 0,
      maxLife: 0.75,
      color: weaponCtx?.isCrit ? [1.0, 0.88, 0.28] : [1.0, 0.92, 0.84],
    });

    if (boss.hp <= 0) {
      boss.dead = true;
      const def = BOSS_DEFS[boss.id];
      const drops = def?.drops ? def.drops.map(d => [d[0], d[1]]) : [];
      if (opts?.defeatedBosses) {
        if (boss.altarKey) opts.defeatedBosses.add(boss.altarKey);
        opts.defeatedBosses.add(boss.id);
      }
      if (boss.altarKey) this.defeatedSet.add(boss.altarKey);
      this.defeatedSet.add(boss.id);
      for (const [did, qty] of drops) {
        opts?.onDrop?.(did, qty);
      }
      const altarPos = { x: boss.homeX, y: boss.homeY, z: boss.homeZ, dim: boss.dim, altarKey: boss.altarKey };
      const defeatedId = boss.id;
      this.activeBoss = null;
      return {
        damage: finalDmg,
        killed: true,
        bossId: defeatedId,
        drops,
        altarPos,
      };
    }

    return {
      damage: finalDmg,
      killed: false,
      shielded: Boolean(boss.shielded),
      overheated: Boolean(boss.overheated),
    };
  }

  step(world, dt, playerCtx = null, options = null) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    this.clock += safeDt;
    for (let i = this.floatingEvents.length - 1; i >= 0; i--) {
      const fe = this.floatingEvents[i];
      fe.age += safeDt;
      fe.y += fe.vy * safeDt;
      if (fe.age >= fe.maxLife) this.floatingEvents.splice(i, 1);
    }
    for (let i = this.vfx.length - 1; i >= 0; i--) {
      const e = this.vfx[i];
      e.age += safeDt;
      if (e.age >= e.duration) this.vfx.splice(i, 1);
    }

    const boss = this.activeBoss;
    if (!boss || boss.dead) return null;

    if (playerCtx?.worldDifficulty === 'peaceful') {
      this.onPlayerDeath(world);
      return null;
    }

    boss.hitFlash = Math.max(0, (boss.hitFlash || 0) - safeDt);
    boss.stunTimer = Math.max(0, (boss.stunTimer || 0) - safeDt);
    boss.animPhase += safeDt * (boss.phase >= 2 ? 5.2 : 3.2);

    // 階段轉換
    const hpRatio = boss.hp / Math.max(1, boss.maxHp);
    const prevPhase = boss.phase;
    if (boss.maxPhases >= 3) {
      if (hpRatio <= 0.33 && boss.phase < 3) boss.phase = 3;
      else if (hpRatio <= 0.66 && boss.phase < 2) boss.phase = 2;
    } else if (hpRatio <= 0.50 && boss.phase < 2) {
      boss.phase = 2;
    }
    if (boss.phase !== prevPhase) {
      if (boss.id === 'sylvan_heartwarden') boss.shellIntegrity = 0;
      if (boss.id === 'astral_weaver') {
        boss.gravityPulse = true;
        if (boss.phase === 3 && Array.isArray(boss.anchors)) {
          for (const a of boss.anchors) a.alive = true;
          boss.shielded = true;
        }
      }
      boss._pendingPhaseCb = true;
    }
    if (boss._pendingPhaseCb) {
      boss._pendingPhaseCb = false;
      options?.onPhaseChange?.(boss);
    }

    // 熾核鍛爐霸主：溫泉冷卻 + 過熱蓄能（覆蓋 boss.y - 0.2 至 boss.y - 2.2 高度）
    if (boss.id === 'ignis_forge_lord') {
      let inHotSpring = false;
      if (world) {
        const bx = Math.floor(boss.x), bz = Math.floor(boss.z);
        for (let dy = 0; dy <= 2; dy++) {
          if (world.get(bx, Math.floor(boss.y - 0.2 - dy), bz) === B.HotSpring) {
            inHotSpring = true;
            break;
          }
        }
      }
      if (inHotSpring) {
        if (boss.overheated) {
          boss.overheated = false;
          boss.stunTimer = Math.max(boss.stunTimer, 2.5);
        }
      } else if (boss.stunTimer <= 0) {
        boss.overheatAcc += safeDt;
        if (boss.overheatAcc >= 14) {
          boss.overheatAcc = 0;
          boss.overheated = true;
        }
      }
    }

    if (boss.stunTimer > 0) return boss;

    const def = BOSS_DEFS[boss.id] || {};
    const pPos = playerCtx?.pos;
    const sameDim = !boss.dim || !playerCtx?.dim || boss.dim === playerCtx.dim;
    if (!sameDim) {
      this.resetActiveBossAltar(world);
      this.clear();
      return null;
    }

    if (pPos) {
      const dEngage = Math.hypot(pPos.x - boss.x, pPos.y - boss.y, pPos.z - boss.z);
      const dHomePlayer = Math.hypot(pPos.x - boss.homeX, pPos.z - boss.homeZ);
      if (dEngage <= BOSS_ENGAGE_RADIUS && dHomePlayer <= BOSS_LEASH_RADIUS) {
        boss.engaged = true;
        boss.disengageTimer = 0;
      } else if (dEngage > BOSS_DISENGAGE_RADIUS || dHomePlayer > BOSS_LEASH_RADIUS) {
        boss.engaged = false;
        boss.disengageTimer = (boss.disengageTimer || 0) + safeDt;
      }
      // 玩家逃遠（>72m）或脫戰過久（>=5s）後重置星壇並收起首領，杜絕無限追擊與遠方懸空
      if (dEngage > BOSS_RESET_RADIUS || dHomePlayer > BOSS_RESET_RADIUS || boss.disengageTimer >= BOSS_RESET_DELAY) {
        this.resetActiveBossAltar(world);
        this.clear();
        return null;
      }
    }

    const applyVerticalPhysics = (targetY = boss.homeY) => {
      if (def.flying) {
        const clampedTarget = Math.max(boss.homeY - 4, Math.min(boss.homeY + 10, targetY));
        const dy = clampedTarget - boss.y;
        boss.y += dy * Math.min(1, safeDt * 3.0);
        boss.vy = 0;
      } else if (def.aquatic) {
        const clampedTarget = Math.max(boss.homeY - 3, Math.min(boss.homeY + 3, targetY));
        boss.y += (clampedTarget - boss.y) * Math.min(1, safeDt * 2.5);
        boss.vy = 0;
      } else {
        const gy = findBossGroundY(world, boss.x, boss.y, boss.z, 24);
        if (gy !== null) {
          if (gy > boss.y && gy - boss.y <= BOSS_STEP_HEIGHT) {
            boss.y = gy;
            boss.vy = 0;
          } else if (boss.y > gy + 0.05) {
            boss.vy = Math.max(-28, (boss.vy || 0) - BOSS_GRAVITY * safeDt);
            boss.y = Math.max(gy, boss.y + boss.vy * safeDt);
            if (boss.y <= gy + 0.02) boss.vy = 0;
          } else {
            boss.vy = 0;
          }
        }
      }
    };

    const tryMoveHorizontal = (nx, nz) => {
      // 嚴禁超出首領巢穴牽制半徑（BOSS_LEASH_RADIUS）
      const hx = nx - boss.homeX;
      const hz = nz - boss.homeZ;
      const hDist = Math.hypot(hx, hz);
      if (hDist > BOSS_LEASH_RADIUS - 2) {
        const scale = (BOSS_LEASH_RADIUS - 2) / hDist;
        nx = boss.homeX + hx * scale;
        nz = boss.homeZ + hz * scale;
      }
      if (def.flying || def.aquatic) {
        if (!isBossChunkLoaded(world, nx, nz)) return;
        boss.x = nx;
        boss.z = nz;
        return;
      }
      const canStep = (tx, tz) => {
        if (isBossBlockedAt(world, tx, boss.y, tz)) return false;
        const gy = findBossGroundY(world, tx, boss.y, tz, 4);
        if (gy === null) return false; // 拒絕踏出懸崖或虛空飄浮
        if (gy - boss.y > BOSS_STEP_HEIGHT) return false;
        return true;
      };
      if (canStep(nx, nz)) {
        boss.x = nx;
        boss.z = nz;
      } else if (canStep(nx, boss.z)) {
        boss.x = nx;
      } else if (canStep(boss.x, nz)) {
        boss.z = nz;
      }
    };

    // 脫戰狀態：取消預警、不追擊玩家、返回星壇並緩慢回血
    if (!boss.engaged) {
      boss.telegraphTimer = 0;
      boss.hp = Math.min(boss.maxHp, boss.hp + boss.maxHp * 0.08 * safeDt);
      const rdx = boss.homeX - boss.x;
      const rdz = boss.homeZ - boss.z;
      const rDist = Math.hypot(rdx, rdz);
      if (rDist > 0.6) {
        boss.yaw = Math.atan2(-rdx, -rdz);
        const retSpd = boss.speed * 1.15;
        const stepLen = Math.min(rDist, retSpd * safeDt);
        tryMoveHorizontal(boss.x + (rdx / rDist) * stepLen, boss.z + (rdz / rDist) * stepLen);
      } else {
        boss.x = boss.homeX;
        boss.z = boss.homeZ;
      }
      applyVerticalPhysics(boss.homeY);
      return boss;
    }

    if (pPos && playerCtx?.mode !== 'spectator') {
      const dx = pPos.x - boss.x;
      const dz = pPos.z - boss.z;
      const dist = Math.hypot(dx, dz) || 1;
      boss.yaw = Math.atan2(-dx, -dz);

      // 移動靠近（含牽制半徑、牆體碰撞與防懸空檢查）
      if (boss.telegraphTimer <= 0 && dist > 3.2) {
        const moveSpd = boss.speed * (boss.phase >= 2 ? 1.25 : 1.0);
        const nx = boss.x + (dx / dist) * moveSpd * safeDt;
        const nz = boss.z + (dz / dist) * moveSpd * safeDt;
        tryMoveHorizontal(nx, nz);
      }
      applyVerticalPhysics(def.flying ? (pPos.y + 2.2) : (def.aquatic ? boss.homeY : pPos.y));

      if (boss.telegraphTimer > 0) {
        boss.telegraphTimer -= safeDt;
        if (boss.telegraphTimer <= 0) {
          boss.telegraphTimer = 0;
          boss.attackCooldown = boss.phase >= 2 ? 1.9 : 2.6;
          const kind = boss.telegraphKind || 'slam';
          const meta = ATTACK_VFX_META[kind] || { dur: 0.85, pStyle: 'radial', pCount: 16, pCols: [[1, 0.4, 0.2]] };
          const ox = boss.telegraphOriginX ?? boss.x;
          const oy = boss.telegraphOriginY ?? (boss.y + boss.height * 0.55);
          const oz = boss.telegraphOriginZ ?? boss.z;
          const beamEnd = (kind === 'hydro_beam' || kind === 'beam')
            ? findFirstObstaclePoint(world, { x: ox, y: oy, z: oz }, { x: boss.telegraphX, y: boss.telegraphY + 1.0, z: boss.telegraphZ })
            : { x: boss.telegraphX, y: boss.telegraphY + 0.9, z: boss.telegraphZ, blocked: false };

          const vfxEntry = {
            bossId: boss.id,
            kind,
            dim: boss.dim || 'overworld',
            x: boss.telegraphX,
            y: boss.telegraphY,
            z: boss.telegraphZ,
            ox,
            oy,
            oz,
            endX: beamEnd.x,
            endY: beamEnd.y,
            endZ: beamEnd.z,
            radius: boss.telegraphRadius || 4.2,
            age: 0,
            duration: meta.dur,
            phase: boss.phase,
            seed: this.clock * 10,
            particleColors: meta.pCols,
            particleCount: meta.pCount,
            particleStyle: meta.pStyle,
          };
          this.vfx.push(vfxEntry);
          if (this.vfx.length > 12) this.vfx.shift();
          options?.onBossVfx?.(boss, vfxEntry);

          const hitDist = Math.hypot(pPos.x - boss.telegraphX, pPos.z - boss.telegraphZ);
          const hitDy = Math.abs((pPos.y || 0) - (boss.y || 0));
          const blockedByPillar = boss.id === 'abyssal_leviathan'
            && (kind === 'hydro_beam' || kind === 'beam')
            && Boolean(beamEnd.blocked);
          if (!blockedByPillar && hitDist <= boss.telegraphRadius && hitDy <= 8.5 && playerCtx?.mode === 'survival') {
            options?.onBossAttack?.(boss, kind, boss.damage + (boss.phase - 1) * 2, { x: boss.x, y: boss.y, z: boss.z });
          }
        }
      } else {
        boss.attackCooldown -= safeDt;
        if (boss.attackCooldown <= 0 && dist <= 22) {
          const moves = BOSS_ATTACK_CATALOG[boss.id] || ['slam'];
          boss.attackIdx = ((Number.isFinite(boss.attackIdx) ? boss.attackIdx : -1) + 1) % moves.length;
          const nextKind = moves[boss.attackIdx];
          const meta = ATTACK_VFX_META[nextKind] || { radius: 4.2, maxTele: 1.1 };
          boss.telegraphMax = meta.maxTele * (boss.phase >= 2 ? 0.80 : 1.0);
          boss.telegraphTimer = boss.telegraphMax;
          boss.telegraphKind = nextKind;
          boss.telegraphOriginX = boss.x;
          boss.telegraphOriginY = boss.y + boss.height * 0.55;
          boss.telegraphOriginZ = boss.z;
          boss.telegraphX = pPos.x;
          boss.telegraphY = pPos.y;
          boss.telegraphZ = pPos.z;
          boss.telegraphRadius = meta.radius;
          options?.onTelegraph?.(boss);
        }
      }
    }
    return boss;
  }

  checkAltarProximity(world, playerPos, dim = 'overworld', defeatedBosses = null, worldDifficulty = 'normal') {
    if (worldDifficulty === 'peaceful' || this.activeBoss || !world?.blockEntities?.map || !playerPos) return null;
    const prefix = `${dim}:`;
    for (const [k, ent] of world.blockEntities.map) {
      if (!k.startsWith(prefix) || ent?.type !== 'boss_altar') continue;
      if (ent.awakened) continue;
      if (defeatedBosses?.has?.(k) || this.defeatedSet.has(k)) continue;
      const [, coords] = k.split(':');
      const [ax, ay, az] = coords.split(',').map(Number);
      if (world.get(ax, ay, az) !== B.BossAltar) continue;
      const hDist = Math.hypot(ax + 0.5 - playerPos.x, az + 0.5 - playerPos.z);
      const dy = Math.abs(ay - playerPos.y);
      // 僅在進入祭壇廳室（水平 <=16m 且垂直 <=8m）時自動覺醒，避免站在地堡外或地表誤喚醒地底首領
      if (hDist <= 16 && dy <= 8) {
        ent.awakened = true;
        world.blockEntities.set(dim, ax, ay, az, ent);
        return this.spawnBoss(ent.bossId, { x: ax + 0.5, y: ay + 1, z: az + 0.5 }, dim, k);
      }
    }
    return null;
  }

  interactAltar(world, x, y, z, dim = 'overworld', opts = null) {
    if (!world?.blockEntities) return { ok: false, reason: 'not_altar' };
    const ent = world.blockEntities.get(dim, x, y, z);
    if (!ent || ent.type !== 'boss_altar') return { ok: false, reason: 'not_altar' };
    if (!BOSS_DEFS[ent.bossId]) return { ok: false, reason: 'invalid_boss' };
    if (this.activeBoss) return { ok: false, reason: 'busy' };
    if (opts?.worldDifficulty === 'peaceful') return { ok: false, reason: 'peaceful' };
    if (opts?.mode === 'survival' && typeof opts?.consumeEssence === 'function') {
      if (!opts.consumeEssence()) return { ok: false, reason: 'need_essence' };
    }
    ent.awakened = true;
    world.blockEntities.set(dim, x, y, z, ent);
    const altarKey = `${dim}:${x},${y},${z}`;
    const boss = this.spawnBoss(ent.bossId, { x: x + 0.5, y: y + 1, z: z + 0.5 }, dim, altarKey);
    return { ok: Boolean(boss), boss };
  }

  buildGeometry(activeDim = null) {
    const pos = [];
    const col = [];
    const boss = this.activeBoss;
    if (boss && !boss.dead && (!activeDim || !boss.dim || boss.dim === activeDim)) {
      const def = BOSS_DEFS[boss.id];
      if (def) {
        const animState = boss.telegraphTimer > 0
          ? 'cast'
          : boss.stunTimer > 0
            ? 'sleep'
            : def.aquatic
              ? 'swim'
              : def.flying
                ? 'glide'
                : 'walk';
        const pose = sampleAnimationPose(def.rigId, animState, boss.animPhase, 0, 0);
        const tint = boss.hitFlash > 0
          ? [1.0, 0.22, 0.22, 0.72]
          : boss.overheated
            ? [1.0, 0.48, 0.14, 0.45]
            : boss.stunTimer > 0
              ? [0.55, 0.92, 1.0, 0.45]
              : null;
        appendRigGeometry(pos, col, def.rigId, pose, { x: boss.x, y: boss.y, z: boss.z }, boss.yaw, boss.scale, def.palette, tint);

        // 共鳴錨點水晶（Astral Weaver）
        if (Array.isArray(boss.anchors)) {
          for (const a of boss.anchors) {
            if (!a.alive) continue;
            pushSolidBox(pos, col, a.x, a.y + 0.6 + Math.sin(this.clock * 2.5 + a.idx) * 0.2, a.z, 0.48, 0.75, 0.48, [0.72, 0.44, 1.0]);
          }
        }

        // 紅色危險預警 + Boss 專屬元素蓄力特效
        if (boss.telegraphTimer > 0) {
          appendTelegraphVfx(pos, col, boss, this.clock);
        }
      }
    }

    // 釋放後的專屬 3D 攻擊特效
    for (const e of this.vfx) {
      if (activeDim && e.dim && e.dim !== activeDim) continue;
      appendReleaseVfx(pos, col, e);
    }

    for (const fe of this.floatingEvents) {
      const sz = 0.09;
      const c = fe.color || [1, 0.85, 0.3];
      pos.push(fe.x - sz, fe.y, fe.z, fe.x + sz, fe.y, fe.z, fe.x, fe.y + sz * 1.8, fe.z);
      for (let v = 0; v < 3; v++) col.push(c[0], c[1], c[2]);
    }

    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
