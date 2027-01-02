// 玩家物理、非立方體精確碰撞、自動踏階、流體/摔落與完整生存生理系統（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { isSolid, blockShape, blockOf } from './blocks.js';
import { computeArmorStats } from './items.js';

export const WIDTH = .30;
export const BODY = 1.72;
export const EYE = 1.58;
export const CROUCH_BODY = 1.45;
export const CROUCH_EYE = 1.32;

const isLiquidWater = (b) => b === B.Water || b === B.HotSpring;

export function fallDamage(dist, featherLevel = 0) {
  const safe = 3.5 + featherLevel * 3.0;
  return dist > safe ? Math.max(0, Math.round(dist - safe)) : 0;
}

function rotateUnitBoxXZ(box, dir) {
  const d = dir & 3;
  if (!box || d === 0) return box;
  const [x0, y0, z0, x1, y1, z1] = box;
  if (d === 1) return [1 - z1, y0, x0, 1 - z0, y1, x1];
  if (d === 2) return [1 - x1, y0, 1 - z1, 1 - x0, y1, 1 - z0];
  return [z0, y0, 1 - x1, z1, y1, 1 - x0];
}

export function blockCollisionBox(b, meta = 0) {
  if (!isSolid(b)) return null;
  if (b === B.Bed) return [0, 0, 0, 1, 0.56, 1];
  const info = blockOf(b);
  const shape = blockShape(b);
  if (shape === 'custom') {
    if (info.interact?.kind === 'toggle_gate' && (meta & 4) !== 0) return null;
    const base = info.collisionBox || [0, 0, 0, 1, 1, 1];
    return info.rotatable ? rotateUnitBoxXZ(base, meta) : base;
  }
  if (shape === 'bed') return [0, 0, 0, 1, 0.56, 1];
  if (shape === 'cube' || shape === 'stairs') return [0, 0, 0, 1, 1, 1];
  if (shape === 'timer_slab') return [0, 0, 0, 1, 0.5, 1];
  if (shape === 'slab') {
    return (meta & 1) !== 0 ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1];
  }
  if (shape === 'door') {
    if ((meta & 4) !== 0) return null; // 開門後可直接通行
    const dir = meta & 3;
    if (dir === 1) return [0.75, 0, 0, 1, 1, 1];
    if (dir === 2) return [0, 0, 0.75, 1, 1, 1];
    if (dir === 3) return [0, 0, 0, 0.25, 1, 1];
    return [0, 0, 0, 1, 1, 0.25];
  }
  if (shape === 'trapdoor') {
    return (meta & 4) !== 0 ? [0, 0, 0, 1, 1, 0.22] : [0, 0, 0, 1, 0.22, 1];
  }
  if (shape === 'pillar') return [0.15, 0, 0.15, 0.85, 1, 0.85];
  if (shape === 'bamboo') return [0.36, 0, 0.36, 0.64, 1, 0.64];
  if (shape === 'fence') return [0.25, 0, 0.25, 0.75, 1.35, 0.75];
  if (shape === 'farmland') return [0, 0, 0, 1, 0.94, 1];
  if (shape === 'enchant_table') return [0, 0, 0, 1, 0.75, 1];
  if (shape === 'beacon') return [0.1, 0, 0.1, 0.9, 1, 0.9];
  if (shape === 'hopper') return [0.06, 0, 0.06, 0.94, 1, 0.94];
  return [0, 0, 0, 1, 1, 1];
}

export function isTorchSupported(world, x, y, z, meta = 0) {
  if (!world) return false;
  const m = meta & 7;
  if (m === 1) return isSolid(world.get(x + 1, y, z));
  if (m === 2) return isSolid(world.get(x - 1, y, z));
  if (m === 3) return isSolid(world.get(x, y, z + 1));
  if (m === 4) return isSolid(world.get(x, y, z - 1));
  return isSolid(world.get(x, y - 1, z));
}

export function resolveTorchMeta(world, px, py, pz, hit = null) {
  if (!world) return -1;
  if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.y) && Number.isFinite(hit.z)) {
    const nx = px - hit.x;
    const ny = py - hit.y;
    const nz = pz - hit.z;
    if (ny === 1 && isTorchSupported(world, px, py, pz, 0)) return 0;
    if (nx === -1 && isTorchSupported(world, px, py, pz, 1)) return 1;
    if (nx === 1 && isTorchSupported(world, px, py, pz, 2)) return 2;
    if (nz === -1 && isTorchSupported(world, px, py, pz, 3)) return 3;
    if (nz === 1 && isTorchSupported(world, px, py, pz, 4)) return 4;
  }
  for (const m of [0, 1, 2, 3, 4]) {
    if (isTorchSupported(world, px, py, pz, m)) return m;
  }
  return -1;
}

export function blockHighlightBox(b, meta = 0) {
  const info = blockOf(b);
  const shape = blockShape(b);
  if (shape === 'custom') {
    const base = info.highlightBox || info.collisionBox || [0, 0, 0, 1, 1, 1];
    return info.rotatable ? rotateUnitBoxXZ(base, meta) : base;
  }
  if (isSolid(b)) return blockCollisionBox(b, meta);
  if (shape === 'torch') {
    const m = meta & 7;
    if (m === 1) return [0.62, 0.18, 0.36, 1.0, 0.88, 0.64];
    if (m === 2) return [0.0, 0.18, 0.36, 0.38, 0.88, 0.64];
    if (m === 3) return [0.36, 0.18, 0.62, 0.64, 0.88, 1.0];
    if (m === 4) return [0.36, 0.18, 0.0, 0.64, 0.88, 0.38];
    return [0.36, 0.0, 0.36, 0.64, 0.74, 0.64];
  }
  if (shape === 'rail') return [0, 0, 0, 1, 0.14, 1];
  if (shape === 'plate') return [0.1, 0, 0.1, 0.9, 0.12, 0.9];
  if (shape === 'cross_plant' || shape === 'crop') return [0.15, 0, 0.15, 0.85, 0.85, 0.85];
  return null;
}

function pushBlockWorldBoxes(out, b, meta, x, y, z) {
  if (!isSolid(b)) return;
  if (b !== B.Bed && blockShape(b) === 'stairs') {
    out.push([x, y, z, x + 1, y + 0.5, z + 1]);
    const dir = meta & 3;
    const sx0 = dir === 0 ? x + 0.5 : x, sx1 = dir === 1 ? x + 0.5 : x + 1;
    const sz0 = dir === 2 ? z + 0.5 : z, sz1 = dir === 3 ? z + 0.5 : z + 1;
    out.push([sx0, y + 0.5, sz0, sx1, y + 1, sz1]);
    return;
  }
  const box = blockCollisionBox(b, meta);
  if (!box) return;
  out.push([x + box[0], y + box[1], z + box[2], x + box[3], y + box[4], z + box[5]]);
}

function collectWorldBoxes(w, xMin, yMin, zMin, xMax, yMax, zMax) {
  const boxes = [];
  const hasMeta = typeof w.getMeta === 'function';
  const y0 = Math.floor(yMin - 0.5);
  const y1 = Math.floor(yMax);
  const z0 = Math.floor(zMin);
  const z1 = Math.floor(zMax);
  const x0 = Math.floor(xMin);
  const x1 = Math.floor(xMax);
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const b = w.get(x, y, z, B.Stone);
        if (!isSolid(b)) continue;
        const meta = hasMeta ? w.getMeta(x, y, z) : 0;
        pushBlockWorldBoxes(boxes, b, meta, x, y, z);
      }
    }
  }
  return boxes;
}

export function overlaps(p, x, y, z, blockId = 0, meta = 0, bodyH = BODY) {
  const px0 = p.x - WIDTH, px1 = p.x + WIDTH;
  const py0 = p.y, py1 = p.y + bodyH;
  const pz0 = p.z - WIDTH, pz1 = p.z + WIDTH;
  if (blockId <= 0) {
    return px1 > x && px0 < x + 1 && py1 > y && py0 < y + 1 && pz1 > z && pz0 < z + 1;
  }
  const boxes = [];
  pushBlockWorldBoxes(boxes, blockId, meta, x, y, z);
  for (const b of boxes) {
    if (px1 > b[0] && px0 < b[3] && py1 > b[1] && py0 < b[4] && pz1 > b[2] && pz0 < b[5]) {
      return true;
    }
  }
  return false;
}

export function playerAABB(pos, crouching = false) {
  const x = Number(pos?.x) || 0;
  const y = Number(pos?.y) || 0;
  const z = Number(pos?.z) || 0;
  const h = crouching ? CROUCH_BODY : BODY;
  return [x - WIDTH, y, z - WIDTH, x + WIDTH, y + h, z + WIDTH];
}

export function collectPlayerBoxes(peers, activeDim = 'overworld', excludeId = null) {
  if (!peers) return [];
  const list = typeof peers.values === 'function' && !Array.isArray(peers) ? peers.values() : peers;
  const boxes = [];
  for (const p of list) {
    if (!p || p.dead || p.mode === 'spectator') continue;
    if (excludeId && p.id === excludeId) continue;
    const pDim = p.dim || 'overworld';
    if (activeDim && pDim !== activeDim) continue;
    const pos = p.pos || p;
    if (!Number.isFinite(pos?.x) || !Number.isFinite(pos?.y) || !Number.isFinite(pos?.z)) continue;
    boxes.push(playerAABB(pos, Boolean(p.crouching)));
  }
  return boxes;
}

export function collidesAt(w, x, y, z, bodyH = BODY, extraBoxes = null) {
  const e = 1e-5;
  const xMin = x - WIDTH + e, xMax = x + WIDTH - e;
  const yMin = y + e, yMax = y + bodyH - e;
  const zMin = z - WIDTH + e, zMax = z + WIDTH - e;
  const boxes = collectWorldBoxes(w, xMin, yMin, zMin, xMax, yMax, zMax);
  for (const b of boxes) {
    if (xMax > b[0] && xMin < b[3] && yMax > b[1] && yMin < b[4] && zMax > b[2] && zMin < b[5]) {
      return true;
    }
  }
  if (Array.isArray(extraBoxes)) {
    for (const b of extraBoxes) {
      if (xMax > b[0] && xMin < b[3] && yMax > b[1] && yMin < b[4] && zMax > b[2] && zMin < b[5]) {
        return true;
      }
    }
  }
  return false;
}

export function collides(w, p, bodyH = BODY, extraBoxes = null) {
  return collidesAt(w, p.x, p.y, p.z, bodyH, extraBoxes);
}

export function hasGroundSupport(w, x, y, z) {
  const e = 1e-5;
  const xMin = x - WIDTH + e, xMax = x + WIDTH - e;
  const yMin = y - 0.55, yMax = y + 0.05;
  const zMin = z - WIDTH + e, zMax = z + WIDTH - e;
  const boxes = collectWorldBoxes(w, xMin, yMin, zMin, xMax, yMax, zMax);
  for (const b of boxes) {
    if (xMax > b[0] && xMin < b[3] && yMax > b[1] && yMin < b[4] && zMax > b[2] && zMin < b[5]) {
      return true;
    }
  }
  return false;
}

export class Player {
  pos = { x: .5, y: 90, z: .5 };
  vx = 0;
  vz = 0;
  vy = 0;
  grounded = false;
  flying = false;
  gliding = false;
  crouching = false;
  fallStartY = null;
  lastFallDist = 0;
  yaw = 0;
  pitch = 0;

  direction() {
    const c = Math.cos(this.pitch);
    return { x: -Math.sin(this.yaw) * c, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * c };
  }

  eye() {
    return { ...this.pos, y: this.pos.y + (this.crouching ? CROUCH_EYE : EYE) };
  }

  submerged(w) {
    const eyeH = this.crouching ? CROUCH_EYE : EYE;
    const eyeBlk = w.get(Math.floor(this.pos.x), Math.floor(this.pos.y + eyeH), Math.floor(this.pos.z));
    return isLiquidWater(eyeBlk);
  }

  step(w, dt, keys, envOpts = null) {
    this.lastFallDist = 0;
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      l = Math.hypot(forward, right) || 1;

    const noclip = Boolean(envOpts?.noclip);
    const extraBoxes = !noclip && Array.isArray(envOpts?.solidBoxes) && envOpts.solidBoxes.length > 0
      ? envOpts.solidBoxes
      : null;
    if (noclip) {
      this.flying = true;
      this.gliding = false;
    }

    if (this.flying) {
      if (noclip) this.crouching = false;
      else if (this.crouching) this.crouching = collidesAt(w, this.pos.x, this.pos.y, this.pos.z, BODY, extraBoxes);
      const mult = Number.isFinite(envOpts?.flySpeedMult) && envOpts.flySpeedMult > 0 ? envOpts.flySpeedMult : 1;
      const baseSpeed = noclip
        ? (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 18 : 10) * mult
        : (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 13 : 8.5);
      const speed = baseSpeed / l;
      const dx = (right * Math.cos(this.yaw) - forward * Math.sin(this.yaw)) * speed * dt,
        dz = (-right * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) * speed * dt;
      this.vy = (Number(keys.has('Space')) - Number(keys.has('KeyC') || keys.has('ControlLeft'))) * (noclip ? 10 * mult : 8);
      if (noclip) {
        this.pos.x += dx;
        this.pos.z += dz;
        this.pos.y += this.vy * dt;
      } else {
        this.move(w, 'x', dx, false, BODY, false, false, extraBoxes);
        this.move(w, 'z', dz, false, BODY, false, false, extraBoxes);
        this.move(w, 'y', this.vy * dt, false, BODY, false, false, extraBoxes);
      }
      this.grounded = false;
      this.fallStartY = null;
      return;
    }

    const fx = Math.floor(this.pos.x), fz = Math.floor(this.pos.z);
    const feetBlk = w.get(fx, Math.floor(this.pos.y + 0.08), fz);
    const bodyBlk = w.get(fx, Math.floor(this.pos.y + 0.6), fz);
    const headBlk = w.get(fx, Math.floor(this.pos.y + 1.45), fz);
    const water = isLiquidWater(feetBlk) || isLiquidWater(bodyBlk);

    const crouchPressed = keys.has('KeyC') || keys.has('ControlLeft');
    if (water) {
      if (this.crouching) this.crouching = collidesAt(w, this.pos.x, this.pos.y, this.pos.z, BODY, extraBoxes);
    } else if (crouchPressed) {
      this.crouching = true;
    } else if (this.crouching) {
      this.crouching = collidesAt(w, this.pos.x, this.pos.y, this.pos.z, BODY, extraBoxes);
    }
    const bodyH = this.crouching ? CROUCH_BODY : BODY;

    const footBlk = w.get(fx, Math.floor(this.pos.y - 0.1), fz);
    const onIce = this.grounded && footBlk === B.Ice;
    const inMud = this.grounded && footBlk === B.Clay;
    const allowSprint = envOpts?.canSprint !== false && !this.crouching;
    const sprinting = allowSprint && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
    const swimMult = Number.isFinite(envOpts?.swimSpeedMult) && envOpts.swimSpeedMult > 0 ? envOpts.swimSpeedMult : 1.0;
    const moveMult = Number.isFinite(envOpts?.moveSpeedMult) && envOpts.moveSpeedMult > 0 ? envOpts.moveSpeedMult : 1.0;
    const speed = (water ? 3.3 * swimMult : (this.crouching ? 2.2 : inMud ? 2.6 : sprinting ? 7.5 : 4.5) * moveMult) / l;

    const wishVx = (right * Math.cos(this.yaw) - forward * Math.sin(this.yaw)) * speed;
    const wishVz = (-right * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) * speed;
    if (onIce) {
      const slideLerp = Math.min(1, dt * 3.5);
      this.vx += (wishVx - this.vx) * slideLerp;
      this.vz += (wishVz - this.vz) * slideLerp;
    } else {
      this.vx = wishVx;
      this.vz = wishVz;
    }
    const push = envOpts?.pushVec;
    const dx = (this.vx + (push ? push.x : 0)) * dt;
    const dz = (this.vz + (push ? push.z : 0)) * dt;

    if (water) {
      this.fallStartY = null;
    } else if (!this.grounded) {
      this.fallStartY = this.fallStartY === null ? this.pos.y : Math.max(this.fallStartY, this.pos.y);
    }

    const gravScale = Number.isFinite(envOpts?.gravityScale) && envOpts.gravityScale > 0 ? envOpts.gravityScale : 1.0;
    const gravity = 20 * gravScale;
    const maxFall = -28 * Math.sqrt(gravScale);

    if (keys.has('Space') && this.grounded && !water) {
      this.vy = 7.2;
      this.grounded = false;
      this.fallStartY = this.pos.y;
    }
    if (water) {
      if (keys.has('Space')) {
        this.vy = Math.min(4.4, this.vy + 14 * dt);
        const waterBlockY = isLiquidWater(bodyBlk) ? Math.floor(this.pos.y + 0.6) : Math.floor(this.pos.y + 0.08);
        if (!isLiquidWater(headBlk) && this.pos.y >= waterBlockY + 0.15) {
          const atSurface = !isLiquidWater(bodyBlk) && isLiquidWater(feetBlk);
          let againstLedge = false;
          if (!atSurface && (Math.abs(this.vx) > 0.01 || Math.abs(this.vz) > 0.01)) {
            const hLen = Math.hypot(this.vx, this.vz) || 1;
            const probeX = this.pos.x + (this.vx / hLen) * 0.18;
            const probeZ = this.pos.z + (this.vz / hLen) * 0.18;
            const e = 1e-5;
            const boxes = collectWorldBoxes(
              w,
              probeX - WIDTH + e, this.pos.y + e, probeZ - WIDTH + e,
              probeX + WIDTH - e, this.pos.y + bodyH - e, probeZ + WIDTH - e,
            );
            for (const b of boxes) {
              if (
                probeX + WIDTH - e > b[0] && probeX - WIDTH + e < b[3] &&
                this.pos.y + bodyH - e > b[1] && this.pos.y + e < b[4] &&
                probeZ + WIDTH - e > b[2] && probeZ - WIDTH + e < b[5] &&
                b[4] <= this.pos.y + 1.15
              ) {
                againstLedge = true;
                break;
              }
            }
          }
          if (atSurface || againstLedge) {
            this.vy = Math.max(this.vy, 6.8 * Math.sqrt(gravScale));
          }
        }
      } else if (crouchPressed) {
        this.vy = Math.max(-4.8, this.vy - 14 * dt);
      } else {
        this.vy = Math.max(-2.6, this.vy - 5.2 * dt);
      }
    } else {
      this.vy = Math.max(maxFall, this.vy - gravity * dt);
    }

    const canStep = this.grounded && !water;
    const ledgeSafe = this.crouching && this.grounded && !water;
    const startY = this.pos.y;
    const startX = this.pos.x;
    const startZ = this.pos.z;
    const okX = this.move(w, 'x', dx, canStep, bodyH, ledgeSafe, false, extraBoxes);
    const steppedX = this.pos.y > startY;
    const okZ = this.move(w, 'z', dz, canStep && !steppedX, bodyH, ledgeSafe, false, extraBoxes);
    // Corner-safe sliding: retry residual blocked axis after perpendicular slide
    if (!okX && Math.abs(this.pos.z - startZ) > 1e-6) {
      const remX = dx - (this.pos.x - startX);
      if (Math.abs(remX) > 1e-6) this.move(w, 'x', remX, canStep && this.pos.y === startY, bodyH, ledgeSafe, false, extraBoxes);
    } else if (!okZ && Math.abs(this.pos.x - startX) > 1e-6) {
      const remZ = dz - (this.pos.z - startZ);
      if (Math.abs(remZ) > 1e-6) this.move(w, 'z', remZ, canStep && this.pos.y === startY, bodyH, ledgeSafe, false, extraBoxes);
    }

    const dy = this.vy * dt;
    this.grounded = false;
    if (!this.move(w, 'y', dy, false, bodyH, false, false, extraBoxes)) {
      if (dy < 0) {
        this.grounded = true;
        if (!water && this.fallStartY !== null) {
          this.lastFallDist = Math.max(0, this.fallStartY - this.pos.y);
        }
        this.fallStartY = null;
      } else if (this.fallStartY !== null) {
        this.fallStartY = Math.min(this.fallStartY, this.pos.y);
      }
      this.vy = 0;
    }
  }

  resolveAxis(w, axis, d, bodyH = BODY, extraBoxes = null) {
    const old = this.pos[axis];
    if (!d) return { pos: old, hit: false };
    const e = 1e-5;
    let xMin = this.pos.x - WIDTH + e, xMax = this.pos.x + WIDTH - e;
    let yMin = this.pos.y + e, yMax = this.pos.y + bodyH - e;
    let zMin = this.pos.z - WIDTH + e, zMax = this.pos.z + WIDTH - e;
    if (axis === 'x') {
      if (d > 0) xMax += d; else xMin += d;
    } else if (axis === 'y') {
      if (d > 0) yMax += d; else yMin += d;
    } else {
      if (d > 0) zMax += d; else zMin += d;
    }
    const boxes = collectWorldBoxes(w, xMin, yMin, zMin, xMax, yMax, zMax);
    if (Array.isArray(extraBoxes) && extraBoxes.length > 0) {
      for (const eb of extraBoxes) boxes.push(eb);
    }
    let target = old + d;
    let hit = false;
    for (const b of boxes) {
      if (xMax <= b[0] || xMin >= b[3] || yMax <= b[1] || yMin >= b[4] || zMax <= b[2] || zMin >= b[5]) continue;
      if (axis === 'x') {
        if (d > 0 && old + WIDTH <= b[0] + 1e-3) {
          const lim = Math.max(old, b[0] - WIDTH - 1e-4);
          if (lim < target) { target = lim; hit = true; }
        } else if (d < 0 && old - WIDTH >= b[3] - 1e-3) {
          const lim = Math.min(old, b[3] + WIDTH + 1e-4);
          if (lim > target) { target = lim; hit = true; }
        }
      } else if (axis === 'z') {
        if (d > 0 && old + WIDTH <= b[2] + 1e-3) {
          const lim = Math.max(old, b[2] - WIDTH - 1e-4);
          if (lim < target) { target = lim; hit = true; }
        } else if (d < 0 && old - WIDTH >= b[5] - 1e-3) {
          const lim = Math.min(old, b[5] + WIDTH + 1e-4);
          if (lim > target) { target = lim; hit = true; }
        }
      } else {
        if (d > 0 && old + bodyH <= b[1] + 1e-3) {
          const lim = Math.max(old, b[1] - bodyH - 1e-4);
          if (lim < target) { target = lim; hit = true; }
        } else if (d < 0 && old >= b[4] - 1e-3) {
          const lim = Math.min(old, b[4]);
          if (lim > target) { target = lim; hit = true; }
        }
      }
    }
    return { pos: target, hit };
  }

  move(w, axis, d, allowAutoStep = false, bodyH = BODY, ledgeSafe = false, noclip = false, extraBoxes = null) {
    if (!d) return true;
    if (noclip) {
      this.pos[axis] += d;
      return true;
    }
    const old = this.pos[axis];
    const { pos: resolved, hit } = this.resolveAxis(w, axis, d, bodyH, extraBoxes);

    if (hit && allowAutoStep && (axis === 'x' || axis === 'z')) {
      const oldY = this.pos.y;
      const nx = axis === 'x' ? old + d : this.pos.x;
      const nz = axis === 'z' ? old + d : this.pos.z;
      const e = 1e-5;
      const bx0 = nx - WIDTH + e, bx1 = nx + WIDTH - e;
      const by0 = oldY + e, by1 = oldY + bodyH - e;
      const bz0 = nz - WIDTH + e, bz1 = nz + WIDTH - e;
      const boxes = collectWorldBoxes(w, bx0, by0, bz0, bx1, by1, bz1);
      if (Array.isArray(extraBoxes) && extraBoxes.length > 0) {
        for (const eb of extraBoxes) boxes.push(eb);
      }
      let maxBoxTop = -Infinity;
      for (const b of boxes) {
        if (bx1 > b[0] && bx0 < b[3] && by1 > b[1] && by0 < b[4] && bz1 > b[2] && bz0 < b[5]) {
          if (b[4] > maxBoxTop) maxBoxTop = b[4];
        }
      }
      const stepH = maxBoxTop - oldY;
      if (stepH > 0 && stepH <= 0.58) {
        const liftY = maxBoxTop + 1e-4;
        if (!collidesAt(w, nx, liftY, nz, bodyH, extraBoxes)) {
          this.pos.y = liftY;
          this.pos[axis] = old + d;
          return true;
        }
      }
    }

    let nextVal = resolved;
    if (ledgeSafe && (axis === 'x' || axis === 'z')) {
      const testX = axis === 'x' ? nextVal : this.pos.x;
      const testZ = axis === 'z' ? nextVal : this.pos.z;
      if (hasGroundSupport(w, this.pos.x, this.pos.y, this.pos.z) && !hasGroundSupport(w, testX, this.pos.y, testZ)) {
        let lo = 0, hi = 1;
        const delta = nextVal - old;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) * 0.5;
          const cx = axis === 'x' ? old + delta * mid : this.pos.x;
          const cz = axis === 'z' ? old + delta * mid : this.pos.z;
          if (hasGroundSupport(w, cx, this.pos.y, cz)) lo = mid;
          else hi = mid;
        }
        nextVal = old + delta * lo;
        this.pos[axis] = nextVal;
        return false;
      }
    }

    this.pos[axis] = nextVal;
    return !hit;
  }
}

export function resolvePlayerOverlap(world, player, peers, activeDim = 'overworld', dt = 1 / 60, noclip = false) {
  if (noclip || !player?.pos || !peers) return false;
  const bodyH = player.crouching ? CROUCH_BODY : BODY;
  const list = typeof peers.values === 'function' && !Array.isArray(peers) ? peers.values() : peers;
  let separated = false;
  const stepCap = Math.max(0.015, Math.min(0.25, 4.5 * Math.max(0.001, dt)));

  for (const peer of list) {
    if (!peer || peer.dead || peer.mode === 'spectator') continue;
    const pDim = peer.dim || 'overworld';
    if (activeDim && pDim !== activeDim) continue;
    const pPos = peer.pos || peer;
    if (!Number.isFinite(pPos?.x) || !Number.isFinite(pPos?.y) || !Number.isFinite(pPos?.z)) continue;
    const pH = peer.crouching ? CROUCH_BODY : BODY;
    if (player.pos.y + bodyH <= pPos.y + 0.02 || player.pos.y >= pPos.y + pH - 0.02) continue;

    const dx = player.pos.x - pPos.x;
    const dz = player.pos.z - pPos.z;
    const minSep = WIDTH * 2;
    const dist = Math.hypot(dx, dz);
    if (dist >= minSep - 1e-4) continue;

    let nx, nz;
    if (dist < 1e-4) {
      nx = 1;
      nz = 0;
    } else {
      nx = dx / dist;
      nz = dz / dist;
    }
    const overlap = minSep - dist;
    const push = Math.min(overlap * 0.5 + 0.01, stepCap);
    const tryX = player.pos.x + nx * push;
    const tryZ = player.pos.z + nz * push;
    if (!collidesAt(world, tryX, player.pos.y, player.pos.z, bodyH)) {
      player.pos.x = tryX;
      separated = true;
    }
    if (!collidesAt(world, player.pos.x, player.pos.y, tryZ, bodyH)) {
      player.pos.z = tryZ;
      separated = true;
    }
  }
  return separated;
}

export function stepPhysiology(state, dt, biome = 'plains', daylight = 1, nearHeat = false, activeDim = 'overworld') {
  const curTemp = Math.max(0, Math.min(100, Number.isFinite(state?.temperature) ? state.temperature : 50));
  if (state && typeof state.temperature === 'number') state.temperature = curTemp;
  if (state.mode !== 'survival' || state.survivalDifficulty !== 'full' || state.dead || dt <= 0) {
    return { hungerDmg: 0, tempDmg: 0, coldWarning: curTemp < 20, heatWarning: curTemp > 80, tempWarning: curTemp < 20 ? 'cold' : curTemp > 80 ? 'heat' : null };
  }
  const sprint = (state.keys.has('ShiftLeft') || state.keys.has('ShiftRight')) &&
    (state.keys.has('KeyW') || state.keys.has('KeyS') || state.keys.has('KeyA') || state.keys.has('KeyD'));
  const mining = state.mouseHeld;
  const drain = (sprint ? 0.08 : 0.012) + (mining ? 0.035 : 0);
  state.hunger = Math.max(0, Math.min(20, (state.hunger ?? 20) - drain * dt));

  const { coldResist, heatResist } = computeArmorStats(state.equipment);
  let targetTemp = 50;
  if (activeDim === 'pyroclasm') targetTemp = 88;
  else if (activeDim === 'astral_rift') targetTemp = 18;
  else if (biome === 'taiga' || biome === 'mountain') targetTemp = 20;
  else if (biome === 'desert' || biome === 'badlands') targetTemp = 82;
  if (daylight < 0.4) targetTemp -= 14;
  if (nearHeat) targetTemp += 22;
  targetTemp = Math.max(0, Math.min(100, targetTemp));

  if (targetTemp < 50) targetTemp = Math.min(50, targetTemp + coldResist * 0.65);
  else if (targetTemp > 50) targetTemp = Math.max(50, targetTemp - heatResist * 0.65);
  targetTemp = Math.max(0, Math.min(100, targetTemp));

  state.temperature = Math.max(0, Math.min(100, curTemp + (targetTemp - curTemp) * Math.min(1, dt * 0.15)));

  let hungerDmg = 0;
  let tempDmg = 0;
  state.physAcc = (state.physAcc || 0) + dt;
  if (state.physAcc >= 3.0) {
    state.physAcc -= 3.0;
    if (state.hunger <= 0 && state.health > 1) hungerDmg = 1;
    if (state.temperature < 10 || state.temperature > 90) tempDmg = 1;
  }
  const coldWarning = state.temperature < 20;
  const heatWarning = state.temperature > 80;
  const tempWarning = coldWarning ? 'cold' : heatWarning ? 'heat' : null;
  return { hungerDmg, tempDmg, coldWarning, heatWarning, tempWarning };
}

export function ray(w, o, d, max = 6) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z), t = 0;
  const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z),
    ax = d.x ? Math.abs(1 / d.x) : Infinity, ay = d.y ? Math.abs(1 / d.y) : Infinity, az = d.z ? Math.abs(1 / d.z) : Infinity;
  let tx = d.x ? ((sx > 0 ? x + 1 - o.x : o.x - x) * ax) : Infinity,
    ty = d.y ? ((sy > 0 ? y + 1 - o.y : o.y - y) * ay) : Infinity,
    tz = d.z ? ((sz > 0 ? z + 1 - o.z : o.z - z) * az) : Infinity;
  let prev = { x, y, z };
  for (let i = 0; i < 64 && t <= max; i++) {
    const b = w.get(x, y, z);
    if (b && blockOf(b).render !== 'liquid') return { x, y, z, prev, block: b };
    prev = { x, y, z };
    if (tx <= ty && tx <= tz) {
      x += sx;
      t = tx;
      tx += ax;
    } else if (ty <= tz) {
      y += sy;
      t = ty;
      ty += ay;
    } else {
      z += sz;
      t = tz;
      tz += az;
    }
  }
  return null;
}
