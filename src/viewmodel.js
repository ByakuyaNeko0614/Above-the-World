// 第一人稱 3D 手持裝備／空手手臂／挖掘揮擊動畫與 3D 地圖光柱信標（純邏輯，不碰 DOM）。
import { HEIGHT, B } from './constants.js';
import { blockTile } from './blocks.js';
import { itemOf } from './items.js';
import { hexToRgb01, DEFAULT_PLAYER_SKIN } from './skins.js';
import { isNonCubeBlockDrop, getItemVoxelBoxes, pushVoxelBoxes } from './itemModels.js';
import { unpackSky, unpackR, unpackG, unpackB } from './lighting.js';

const HELD_BLOCK_FACES = [
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
];
const HELD_BLOCK_SHADE = [0.96, 0.86, 1.0, 0.78, 0.94, 0.84];

function buildTexturedHeldBlock(blockId, transformVertex, playerLight = 0xf000) {
  const pos = [];
  const uv = [];
  const col = [];
  const lt = [];
  const idx = [];
  const packed = Number.isFinite(playerLight) ? playerLight : 0xf000;
  const sky = Math.max(0.55, unpackSky(packed) / 15);
  const lr = unpackR(packed) / 15;
  const lg = unpackG(packed) / 15;
  const lb = unpackB(packed) / 15;
  let base = 0;
  for (let f = 0; f < 6; f++) {
    const tileId = blockTile(blockId, f);
    const sh = HELD_BLOCK_SHADE[f];
    const fc = HELD_BLOCK_FACES[f];
    for (let j = 0; j < 4; j++) {
      const p = transformVertex(fc[j][0] * 0.5, fc[j][1] * 0.5, fc[j][2] * 0.5);
      pos.push(p[0], p[1], p[2]);
      const u = (j === 1 || j === 2) ? 1 : 0;
      const vv = j >= 2 ? 1 : 0;
      uv.push(tileId, (u ? 1 : 0) | (vv ? 2 : 0));
      col.push(sh, sh, sh);
      lt.push(sky, lr, lg, lb);
    }
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    base += 4;
  }
  return {
    positions: new Float32Array(pos),
    uv: new Float32Array(uv),
    colors: new Float32Array(col),
    light: new Float32Array(lt),
    indices: new Uint16Array(idx),
  };
}

function camBasis(dir) {
  const fl = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const fx = dir.x / fl, fy = dir.y / fl, fz = dir.z / fl;
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-4) { rx = 1; rz = 0; }
  else { rx /= rl; rz /= rl; }
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  return { fx, fy, fz, rx, ry, rz, ux, uy, uz };
}

function makeCameraPose(eye, basis, px, py, pz, pitch, yaw, roll, scale = 1) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return (mx, my, mz) => {
    const sx = mx * scale;
    const sy0 = my * scale;
    const sz = mz * scale;
    // 1) Roll around local Z
    const x1 = sx * cr - sy0 * sr;
    const y1 = sx * sr + sy0 * cr;
    const z1 = sz;
    // 2) Pitch around local X (+pitch tilts +Y forward away from camera)
    const x2 = x1;
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;
    // 3) Yaw around local Y (-yaw turns +Z inward toward crosshair)
    const x3 = x2 * cy + z2 * sy;
    const y3 = y2;
    const z3 = -x2 * sy + z2 * cy;
    // 4) Translate to camera space and transform to world space
    const cx = px + x3;
    const cy0 = py + y3;
    const cz = pz + z3;
    return [
      eye.x + basis.rx * cx + basis.ux * cy0 + basis.fx * cz,
      eye.y + basis.ry * cx + basis.uy * cy0 + basis.fy * cz,
      eye.z + basis.rz * cx + basis.uz * cy0 + basis.fz * cz,
    ];
  };
}

function buildArmBoxes(skinCol, sleeveCol, compact = false) {
  const cuff = [sleeveCol[0] * 0.78, sleeveCol[1] * 0.78, sleeveCol[2] * 0.78];
  const trim = [0.92, 0.78, 0.42];
  const forearm = [skinCol[0] * 0.96, skinCol[1] * 0.95, skinCol[2] * 0.94];
  if (compact) {
    return [
      { x: 0.03, y: -0.08, z: -0.025, hx: 0.044, hy: 0.045, hz: 0.092, rgb: skinCol },
      { x: 0.03, y: -0.08, z: 0.068, hx: 0.042, hy: 0.042, hz: 0.018, rgb: forearm },
      { x: 0.04, y: -0.10, z: -0.145, hx: 0.052, hy: 0.054, hz: 0.060, rgb: sleeveCol },
      { x: 0.04, y: -0.10, z: -0.095, hx: 0.055, hy: 0.057, hz: 0.013, rgb: cuff },
      { x: 0.04, y: -0.10, z: -0.084, hx: 0.056, hy: 0.058, hz: 0.005, rgb: trim },
    ];
  }
  return [
    { x: 0.0, y: 0.02, z: 0.02, hx: 0.056, hy: 0.056, hz: 0.140, rgb: skinCol },
    { x: 0.0, y: 0.02, z: 0.155, hx: 0.053, hy: 0.052, hz: 0.022, rgb: forearm },
    { x: 0.0, y: 0.0, z: -0.14, hx: 0.064, hy: 0.064, hz: 0.085, rgb: sleeveCol },
    { x: 0.0, y: 0.0, z: -0.065, hx: 0.067, hy: 0.067, hz: 0.015, rgb: cuff },
    { x: 0.0, y: 0.0, z: -0.052, hx: 0.068, hy: 0.068, hz: 0.006, rgb: trim },
  ];
}

export function buildFirstPersonViewmodel(eye, dir, yaw, pitch, opts = null) {
  if (!eye || !dir) return { positions: new Float32Array(0), colors: new Float32Array(0), textured: null };
  void yaw; void pitch;
  const basis = camBasis(dir);
  const pos = [];
  const col = [];
  let textured = null;

  const skin = opts?.skin || DEFAULT_PLAYER_SKIN;
  const skinCol = hexToRgb01(skin.skinTone || skin.skinColor, [0.92, 0.78, 0.68]);
  const sleeveCol = hexToRgb01(skin.shirtColor, [0.22, 0.56, 0.54]);
  const heldId = Number(opts?.heldId) || 0;
  const swing = Math.max(0, Math.min(1, Number(opts?.swing) || 0));
  const hitRecoil = Math.max(0, Math.min(1, Number(opts?.hitRecoil) || 0));
  const mineP = Math.max(0, Math.min(1, Number(opts?.mineProgress) || 0));
  const dip = Math.max(0, Math.min(1, Number(opts?.equipDip) || 0));
  const bobPhase = Number(opts?.bobPhase) || 0;
  const moveSpeed = Math.min(1, (Number(opts?.moveSpeed) || 0) / 5.5);
  const enchanted = Boolean(opts?.enchanted);
  const shield = Boolean(opts?.shieldActive);
  const clock = Number(opts?.clock) || bobPhase;

  let swingArc = 0;
  if (swing > 0.001) {
    const p = 1 - swing;
    swingArc = p < 0.26 ? Math.pow(p / 0.26, 0.55) : Math.pow(Math.max(0, 1 - (p - 0.26) / 0.74), 2.2);
  }
  const recoil = hitRecoil * hitRecoil;
  const mineOsc = mineP > 0.01 ? Math.sin(mineP * Math.PI * 10) : 0;
  const bobX = Math.sin(bobPhase) * 0.016 * moveSpeed;
  const bobY = -Math.abs(Math.cos(bobPhase)) * 0.014 * moveSpeed;
  const dipY = -dip * 0.24;

  const swPitch = swingArc * 0.94 + mineOsc * 0.36 - recoil * 0.28;
  const swYaw = -swingArc * 0.48 - mineOsc * 0.14 + recoil * 0.16;
  const swRoll = swingArc * 0.32 - recoil * 0.14;
  const swX = -swingArc * 0.14 + recoil * 0.05;
  const swY = -swingArc * 0.07 + mineOsc * 0.03 + recoil * 0.04;
  const swZ = swingArc * 0.07 - recoil * 0.08;

  if (!heldId) {
    const armPose = makeCameraPose(
      eye, basis,
      0.36 + bobX + swX,
      -0.32 + bobY + dipY + swY,
      0.50 + swZ,
      0.44 + swPitch,
      -0.36 + swYaw,
      -0.24 + swRoll,
      1.0,
    );
    pushVoxelBoxes(pos, col, buildArmBoxes(skinCol, sleeveCol, false), armPose);
  } else if (heldId < 1000 && !isNonCubeBlockDrop(heldId)) {
    const blockPose = makeCameraPose(
      eye, basis,
      0.32 + bobX + swX,
      -0.24 + bobY + dipY + swY,
      0.58 + swZ,
      0.14 + swPitch * 0.7,
      -0.68 + swYaw * 0.5,
      0.06 + swRoll * 0.4,
      0.22,
    );
    textured = buildTexturedHeldBlock(heldId, blockPose, opts?.playerLight ?? 0xf000);
    const armPose = makeCameraPose(
      eye, basis,
      0.40 + bobX + swX,
      -0.36 + bobY + dipY + swY,
      0.46 + swZ,
      0.36 + swPitch * 0.5,
      -0.32 + swYaw * 0.4,
      -0.20 + swRoll * 0.3,
      1.0,
    );
    pushVoxelBoxes(pos, col, buildArmBoxes(skinCol, sleeveCol, true), armPose);
  } else {
    const it = itemOf(heldId);
    const isShield = it?.key === 'HorizonShield';
    const isBow = it?.key === 'RecurveBow';
    const isTorchLike = heldId === B.Torch || heldId === B.Lantern || it?.key === 'StarlightLantern' || it?.key === 'FestivalLantern';
    const isToolOrWeapon = Boolean(it && (it.cat === 'weapon' || it.cat === 'tool') && !isShield && !isBow && !it.vehicleKind && !it.cartKind);

    let px, py, pz, rx, ry, rz, itemScale, itemOffsetY;
    if (isShield) {
      px = (shield ? 0.06 : 0.30) + bobX * 0.5;
      py = (shield ? -0.16 : -0.26) + bobY + dipY;
      pz = (shield ? 0.46 : 0.52);
      rx = shield ? 0.04 : 0.12 + swPitch * 0.3;
      ry = shield ? -0.08 : -0.25 + swYaw * 0.3;
      rz = shield ? 0.0 : -0.04;
      itemScale = 0.44;
      itemOffsetY = 0.08;
    } else if (isBow) {
      px = 0.33 + bobX + swX * 0.5;
      py = -0.24 + bobY + dipY + swY * 0.5;
      pz = 0.54 + swZ * 0.5;
      rx = 0.08 + swPitch * 0.4;
      ry = -0.24 + swYaw * 0.3;
      rz = -0.06;
      itemScale = 0.44;
      itemOffsetY = 0.08;
    } else if (isTorchLike) {
      px = 0.34 + bobX + swX * 0.6;
      py = -0.26 + bobY + dipY + swY * 0.6;
      pz = 0.56 + swZ * 0.5;
      rx = 0.12 + swPitch * 0.5;
      ry = -0.28 + swYaw * 0.3;
      rz = -0.06;
      itemScale = 0.40;
      itemOffsetY = 0.22;
    } else if (isToolOrWeapon) {
      px = 0.34 + bobX + swX;
      py = -0.28 + bobY + dipY + swY;
      pz = 0.56 + swZ;
      rx = 0.24 + swPitch;
      ry = -0.58 + swYaw;
      rz = -0.10 + swRoll;
      itemScale = 0.42;
      itemOffsetY = 0.30;
    } else {
      px = 0.33 + bobX + swX;
      py = -0.25 + bobY + dipY + swY;
      pz = 0.56 + swZ;
      rx = 0.16 + swPitch * 0.65;
      ry = -0.48 + swYaw * 0.45;
      rz = 0.04 + swRoll * 0.4;
      itemScale = 0.34;
      itemOffsetY = 0.14;
    }

    const itemBoxes = getItemVoxelBoxes(heldId, opts?.tilePalette).map(b => ({
      ...b,
      y: b.y + itemOffsetY,
    }));
    const itemPose = makeCameraPose(eye, basis, px, py, pz, rx, ry, rz, itemScale);
    pushVoxelBoxes(pos, col, itemBoxes, itemPose);

    if (enchanted) {
      const pulse = Math.sin(clock * 4.0) * 0.06;
      const glint = [0.78 + pulse, 0.52 + pulse * 0.5, 1.0];
      pushVoxelBoxes(pos, col, [
        { x: -0.06, y: itemOffsetY + 0.14 + pulse, z: 0.036, hx: 0.018, hy: 0.16, hz: 0.014, rgb: glint, rotZ: 0.16 },
        { x: 0.06, y: itemOffsetY - 0.02 - pulse, z: -0.036, hx: 0.016, hy: 0.13, hz: 0.014, rgb: [0.68, 0.40, 0.98], rotZ: -0.16 },
      ], itemPose);
    }

    const armPose = makeCameraPose(eye, basis, px + 0.03, py - 0.04, pz - 0.06, 0.28 + swPitch * 0.55, -0.34 + swYaw * 0.4, -0.16 + swRoll * 0.3, 1.0);
    pushVoxelBoxes(pos, col, buildArmBoxes(skinCol, sleeveCol, true), armPose);
  }

  return { positions: new Float32Array(pos), colors: new Float32Array(col), textured };
}

export function buildWaypointBeaconsGeometry(waypoints, activeDim = 'overworld', playerPos = null, clock = 0, enabled = true, beaconBlocks = null) {
  if (!enabled) return { positions: new Float32Array(0), colors: new Float32Array(0) };
  const list = [];
  if (Array.isArray(waypoints)) {
    for (const wp of waypoints) {
      if (!wp || (wp.dim && wp.dim !== activeDim)) continue;
      if (!Number.isFinite(wp.x) || !Number.isFinite(wp.z)) continue;
      list.push({ x: wp.x, y: Number.isFinite(wp.y) ? wp.y : 64, z: wp.z, color: wp.color || '#86fae8' });
    }
  }
  if (Array.isArray(beaconBlocks)) {
    for (const bb of beaconBlocks) {
      if (!bb || (bb.dim && bb.dim !== activeDim)) continue;
      list.push({ x: bb.x + 0.5, y: bb.y + 1, z: bb.z + 0.5, color: bb.color || '#86fae8' });
    }
  }
  if (!list.length) return { positions: new Float32Array(0), colors: new Float32Array(0) };

  const pos = [];
  const col = [];
  for (const b of list) {
    if (playerPos) {
      const d = Math.hypot(b.x - playerPos.x, b.z - playerPos.z);
      if (d < 5 || d > 260) continue;
    }
    const rgb = hexToRgb01(b.color, [0.52, 0.98, 0.92]);
    const y0 = Math.max(0, b.y);
    const y1 = HEIGHT + 24;
    const pulse = 0.22 + 0.06 * Math.sin(clock * 4.0 + b.x);
    const core = [Math.min(1, rgb[0] * 0.55 + 0.45), Math.min(1, rgb[1] * 0.55 + 0.45), Math.min(1, rgb[2] * 0.55 + 0.45)];
    const pushCol = (ox, oz, w, c) => {
      pos.push(
        b.x + ox - w, y0, b.z + oz, b.x + ox + w, y0, b.z + oz, b.x + ox + w, y1, b.z + oz,
        b.x + ox - w, y0, b.z + oz, b.x + ox + w, y1, b.z + oz, b.x + ox - w, y1, b.z + oz,
        b.x + ox, y0, b.z + oz - w, b.x + ox, y0, b.z + oz + w, b.x + ox, y1, b.z + oz + w,
        b.x + ox, y0, b.z + oz - w, b.x + ox, y1, b.z + oz + w, b.x + ox, y1, b.z + oz - w,
      );
      for (let v = 0; v < 12; v++) col.push(c[0], c[1], c[2]);
    };
    pushCol(0, 0, pulse * 1.4, rgb);
    pushCol(0, 0, pulse * 0.55, core);
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col) };
}
