// 玩家物理、非立方體精確碰撞、自動踏階、流體/摔落與完整生存生理系統（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { isSolid, blockShape, blockOf } from './blocks.js';
import { computeArmorStats } from './items.js';

export const WIDTH = .30;
export const BODY = 1.72;
export const EYE = 1.58;

export function fallDamage(dist, featherLevel = 0) {
  const safe = 3.5 + featherLevel * 3.0;
  return dist > safe ? Math.max(0, Math.round(dist - safe)) : 0;
}

export function blockCollisionBox(b, meta = 0) {
  if (!isSolid(b)) return null;
  const shape = blockShape(b);
  if (shape === 'cube' || shape === 'stairs') return [0, 0, 0, 1, 1, 1];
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
  return [0, 0, 0, 1, 1, 1];
}

export function overlaps(p, x, y, z) {
  return p.x + WIDTH > x && p.x - WIDTH < x + 1 && p.y + BODY > y && p.y < y + 1 && p.z + WIDTH > z && p.z - WIDTH < z + 1;
}

export function collides(w, p) {
  const e = 1e-5;
  const xMin = p.x - WIDTH + e, xMax = p.x + WIDTH - e;
  const yMin = p.y + e, yMax = p.y + BODY - e;
  const zMin = p.z - WIDTH + e, zMax = p.z + WIDTH - e;
  const hasMeta = typeof w.getMeta === 'function';

  for (let y = Math.floor(yMin - 0.5); y <= Math.floor(yMax); y++) {
    for (let z = Math.floor(zMin); z <= Math.floor(zMax); z++) {
      for (let x = Math.floor(xMin); x <= Math.floor(xMax); x++) {
        const b = w.get(x, y, z, B.Stone);
        if (!isSolid(b)) continue;
        const meta = hasMeta ? w.getMeta(x, y, z) : 0;
        const shape = blockShape(b);
        if (shape === 'stairs') {
          const dir = meta & 3;
          const hitLower = xMax > x && xMin < x + 1 && yMax > y && yMin < y + 0.5 && zMax > z && zMin < z + 1;
          if (hitLower) return true;
          const sx0 = dir === 0 ? x + 0.5 : x, sx1 = dir === 1 ? x + 0.5 : x + 1;
          const sz0 = dir === 2 ? z + 0.5 : z, sz1 = dir === 3 ? z + 0.5 : z + 1;
          if (xMax > sx0 && xMin < sx1 && yMax > y + 0.5 && yMin < y + 1 && zMax > sz0 && zMin < sz1) return true;
          continue;
        }
        const box = blockCollisionBox(b, meta);
        if (!box) continue;
        if (
          xMax > x + box[0] && xMin < x + box[3] &&
          yMax > y + box[1] && yMin < y + box[4] &&
          zMax > z + box[2] && zMin < z + box[5]
        ) {
          return true;
        }
      }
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
  fallStartY = null;
  lastFallDist = 0;
  yaw = 0;
  pitch = 0;

  direction() {
    const c = Math.cos(this.pitch);
    return { x: -Math.sin(this.yaw) * c, y: Math.sin(this.pitch), z: -Math.cos(this.yaw) * c };
  }

  eye() {
    return { ...this.pos, y: this.pos.y + EYE };
  }

  submerged(w) {
    const eyeBlk = w.get(Math.floor(this.pos.x), Math.floor(this.pos.y + EYE), Math.floor(this.pos.z));
    return eyeBlk === B.Water || eyeBlk === B.HotSpring;
  }

  step(w, dt, keys, envOpts = null) {
    this.lastFallDist = 0;
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      l = Math.hypot(forward, right) || 1;

    if (this.flying) {
      const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 13 : 8.5) / l;
      const dx = (right * Math.cos(this.yaw) - forward * Math.sin(this.yaw)) * speed * dt,
        dz = (-right * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) * speed * dt;
      this.vy = (Number(keys.has('Space')) - Number(keys.has('KeyC'))) * 8;
      this.move(w, 'x', dx);
      this.move(w, 'z', dz);
      this.move(w, 'y', this.vy * dt);
      this.grounded = false;
      this.fallStartY = null;
      return;
    }

    const bodyBlk = w.get(Math.floor(this.pos.x), Math.floor(this.pos.y + .6), Math.floor(this.pos.z));
    const water = bodyBlk === B.Water || bodyBlk === B.HotSpring;
    const footBlk = w.get(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.1), Math.floor(this.pos.z));
    const onIce = this.grounded && footBlk === B.Ice;
    const inMud = this.grounded && footBlk === B.Clay;
    const allowSprint = envOpts?.canSprint !== false;
    const sprinting = allowSprint && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
    const speed = (water ? 2.8 : inMud ? 2.6 : sprinting ? 7.5 : 4.5) / l;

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

    if (keys.has('Space') && this.grounded) {
      this.vy = 7.2;
      this.grounded = false;
      this.fallStartY = this.pos.y;
    }
    if (water && keys.has('Space')) this.vy = Math.min(3.3, this.vy + 18 * dt);
    else this.vy = Math.max(water ? -2.4 : maxFall, this.vy - (water ? 5 : gravity) * dt);

    const canStep = this.grounded && !water;
    const startY = this.pos.y;
    this.move(w, 'x', dx, canStep);
    const steppedX = this.pos.y > startY;
    this.move(w, 'z', dz, canStep && !steppedX);
    const dy = this.vy * dt;
    this.grounded = false;
    if (!this.move(w, 'y', dy, false)) {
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

  move(w, axis, d, allowAutoStep = false) {
    if (!d) return true;
    const old = this.pos[axis];
    this.pos[axis] = old + d;
    if (!collides(w, this.pos)) return true;

    // 遇半磚／階梯（高度 <= 0.52）自動平滑上階，無須按跳躍
    if (allowAutoStep && (axis === 'x' || axis === 'z')) {
      const oldY = this.pos.y;
      const lifted = { x: this.pos.x, y: oldY + 0.52, z: this.pos.z };
      if (!collides(w, lifted)) {
        this.pos.y = oldY + 0.52;
        return true;
      }
    }

    let lo = 0, hi = 1;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      this.pos[axis] = old + d * mid;
      if (collides(w, this.pos)) hi = mid;
      else lo = mid;
    }
    this.pos[axis] = old + d * lo;
    return false;
  }
}

export function stepPhysiology(state, dt, biome = 'plains', daylight = 1, nearHeat = false, activeDim = 'overworld') {
  if (state.mode !== 'survival' || state.survivalDifficulty !== 'full' || state.dead || dt <= 0) {
    return { hungerDmg: 0, tempDmg: 0 };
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

  if (targetTemp < 50) targetTemp = Math.min(50, targetTemp + coldResist * 0.65);
  else if (targetTemp > 50) targetTemp = Math.max(50, targetTemp - heatResist * 0.65);

  state.temperature = (state.temperature ?? 50) + (targetTemp - (state.temperature ?? 50)) * Math.min(1, dt * 0.15);

  let hungerDmg = 0;
  let tempDmg = 0;
  state.physAcc = (state.physAcc || 0) + dt;
  if (state.physAcc >= 3.0) {
    state.physAcc -= 3.0;
    if (state.hunger <= 0 && state.health > 1) hungerDmg = 1;
    if (state.temperature < 10 || state.temperature > 90) tempDmg = 1;
  }
  return { hungerDmg, tempDmg };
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
