// 第一人稱 3D 手持裝備／空手手臂／挖掘揮擊動畫與 3D 地圖光柱信標（純邏輯，不碰 DOM）。
import { B, HEIGHT } from './constants.js';
import { blockTile } from './blocks.js';
import { itemOf } from './items.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { hexToRgb01, DEFAULT_PLAYER_SKIN } from './skins.js';

const SHADES = [0.88, 0.72, 1.0, 0.58, 0.92, 0.78];
const FACES = [
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
];

function camBasis(dir) {
  const fl = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const fx = dir.x / fl, fy = dir.y / fl, fz = dir.z / fl;
  // right = normalize(forward x worldUp)
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-4) { rx = 1; rz = 0; }
  else { rx /= rl; rz /= rl; }
  // up = right x forward
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  return { fx, fy, fz, rx, ry, rz, ux, uy, uz };
}

function pushLocalBox(pos, col, eye, basis, ox, oy, oz, hx, hy, hz, tiltPitch, rgb, faceRgbs = null) {
  const cp = Math.cos(tiltPitch), sp = Math.sin(tiltPitch);
  for (let f = 0; f < 6; f++) {
    const sh = SHADES[f];
    const baseRgb = faceRgbs ? (f === 2 ? faceRgbs.top : f === 3 ? faceRgbs.bottom : faceRgbs.side) : rgb;
    const r = baseRgb[0] * sh, g = baseRgb[1] * sh, b = baseRgb[2] * sh;
    const q = FACES[f].map(c => {
      const lx = c[0] * hx;
      const ly0 = c[1] * hy;
      const lz0 = c[2] * hz;
      const ly = ly0 * cp - lz0 * sp;
      const lz = ly0 * sp + lz0 * cp;
      const cx = ox + lx, cy = oy + ly, cz = oz + lz;
      return [
        eye.x + basis.rx * cx + basis.ux * cy + basis.fx * cz,
        eye.y + basis.ry * cx + basis.uy * cy + basis.fy * cz,
        eye.z + basis.rz * cx + basis.uz * cy + basis.fz * cz,
      ];
    });
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
}

export function buildFirstPersonViewmodel(eye, dir, yaw, pitch, opts = null) {
  if (!eye || !dir) return { positions: new Float32Array(0), colors: new Float32Array(0) };
  void yaw; void pitch;
  const basis = camBasis(dir);
  const pos = [];
  const col = [];

  const skin = opts?.skin || DEFAULT_PLAYER_SKIN;
  const skinCol = hexToRgb01(skin.skinColor, [0.92, 0.78, 0.68]);
  const sleeveCol = hexToRgb01(skin.shirtColor, [0.22, 0.56, 0.54]);
  const heldId = Number(opts?.heldId) || 0;
  const swing = Math.max(0, Math.min(1, Number(opts?.swing) || 0));
  const mineP = Math.max(0, Math.min(1, Number(opts?.mineProgress) || 0));
  const dip = Math.max(0, Math.min(1, Number(opts?.equipDip) || 0));
  const bobPhase = Number(opts?.bobPhase) || 0;
  const moveSpeed = Math.min(1, (Number(opts?.moveSpeed) || 0) / 5.5);
  const enchanted = Boolean(opts?.enchanted);
  const shield = Boolean(opts?.shieldActive);

  const swingArc = Math.sin(swing * Math.PI);
  const mineBob = mineP > 0.01 ? Math.sin(mineP * Math.PI * 10) * 0.07 : 0;
  const bx = Math.sin(bobPhase) * 0.018 * moveSpeed;
  const by = Math.abs(Math.cos(bobPhase)) * -0.016 * moveSpeed;

  const baseX = (shield ? 0.14 : 0.30) + bx - swingArc * 0.14;
  const baseY = -0.26 + by - dip * 0.22 + swingArc * 0.06 + mineBob;
  const baseZ = 0.50 + swingArc * 0.10;
  const tilt = 0.22 - swingArc * 0.95 + (mineP > 0.01 ? Math.cos(mineP * Math.PI * 10) * 0.38 : 0);

  if (!heldId) {
    // 空手右手臂與袖口
    pushLocalBox(pos, col, eye, basis, baseX + 0.03, baseY - 0.04, baseZ - 0.02, 0.055, 0.055, 0.13, tilt, skinCol);
    pushLocalBox(pos, col, eye, basis, baseX + 0.05, baseY - 0.10, baseZ - 0.10, 0.062, 0.062, 0.08, tilt, sleeveCol);
  } else if (heldId < 1000) {
    // 手持 3D 方塊（使用真實頂/側/底色）
    const toRgb = (tIdx) => {
      const c = DEFAULT_TILES_RGB[tIdx];
      return c ? [c[0] / 255, c[1] / 255, c[2] / 255] : [0.68, 0.72, 0.70];
    };
    const faceRgbs = {
      top: toRgb(blockTile(heldId, 2)),
      bottom: toRgb(blockTile(heldId, 3)),
      side: toRgb(blockTile(heldId, 0)),
    };
    pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.02, baseZ + 0.04, 0.09, 0.09, 0.09, tilt, faceRgbs.side, faceRgbs);
    pushLocalBox(pos, col, eye, basis, baseX + 0.04, baseY - 0.09, baseZ - 0.04, 0.048, 0.048, 0.09, tilt * 0.5, skinCol);
  } else {
    const it = itemOf(heldId);
    const colRgb = hexToRgb01(it?.color, [0.76, 0.84, 0.90]);
    const handle = [0.46, 0.30, 0.18];

    if (it?.key === 'HorizonShield') {
      pushLocalBox(pos, col, eye, basis, baseX - 0.04, baseY + 0.03, baseZ - 0.04, 0.14, 0.17, 0.025, tilt * 0.2, colRgb);
      pushLocalBox(pos, col, eye, basis, baseX - 0.04, baseY + 0.03, baseZ - 0.015, 0.06, 0.06, 0.02, tilt * 0.2, [0.95, 0.84, 0.44]);
    } else if (it?.cat === 'weapon' && it?.key !== 'RecurveBow') {
      pushLocalBox(pos, col, eye, basis, baseX, baseY - 0.03, baseZ, 0.020, 0.065, 0.020, tilt, handle);
      pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.03, baseZ + 0.02, 0.055, 0.016, 0.020, tilt, [0.88, 0.74, 0.34]);
      pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.14, baseZ + 0.05, 0.024, 0.115, 0.014, tilt, colRgb);
    } else if (it?.cat === 'tool') {
      pushLocalBox(pos, col, eye, basis, baseX, baseY, baseZ, 0.018, 0.11, 0.018, tilt, handle);
      if (it.toolType === 'pickaxe') {
        pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.11, baseZ + 0.02, 0.11, 0.022, 0.022, tilt, colRgb);
      } else if (it.toolType === 'axe') {
        pushLocalBox(pos, col, eye, basis, baseX - 0.04, baseY + 0.09, baseZ + 0.02, 0.055, 0.048, 0.020, tilt, colRgb);
      } else {
        pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.10, baseZ + 0.02, 0.06, 0.045, 0.022, tilt, colRgb);
      }
    } else if (it?.key === 'RecurveBow') {
      pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.02, baseZ + 0.03, 0.022, 0.16, 0.024, tilt * 0.5, colRgb);
      pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.02, baseZ - 0.02, 0.008, 0.15, 0.008, tilt * 0.5, [0.92, 0.90, 0.84]);
    } else {
      pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.02, baseZ + 0.02, 0.058, 0.068, 0.035, tilt, colRgb);
    }

    if (enchanted) {
      const aura = [0.76, 0.44, 1.0];
      pushLocalBox(pos, col, eye, basis, baseX, baseY + 0.12, baseZ + 0.03, 0.036, 0.036, 0.036, tilt + 0.6, aura);
    }
  }

  return { positions: new Float32Array(pos), colors: new Float32Array(col) };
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
