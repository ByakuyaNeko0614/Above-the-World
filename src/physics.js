// 玩家物理、碰撞、射線檢測、飛行與摔落判定（純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { isSolid } from './blocks.js';

export const WIDTH = .30;
export const BODY = 1.72;
export const EYE = 1.58;

export function fallDamage(dist) {
  return dist > 3.5 ? Math.max(0, Math.round(dist - 3.5)) : 0;
}

export function overlaps(p, x, y, z) {
  return p.x + WIDTH > x && p.x - WIDTH < x + 1 && p.y + BODY > y && p.y < y + 1 && p.z + WIDTH > z && p.z - WIDTH < z + 1;
}

export function collides(w, p) {
  const e = 1e-5;
  for (let y = Math.floor(p.y + e); y <= Math.floor(p.y + BODY - e); y++)
    for (let z = Math.floor(p.z - WIDTH + e); z <= Math.floor(p.z + WIDTH - e); z++)
      for (let x = Math.floor(p.x - WIDTH + e); x <= Math.floor(p.x + WIDTH - e); x++)
        if (isSolid(w.get(x, y, z, B.Stone))) return true;
  return false;
}

export class Player {
  pos = { x: .5, y: 60, z: .5 };
  vy = 0;
  grounded = false;
  flying = false;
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
    return w.get(Math.floor(this.pos.x), Math.floor(this.pos.y + EYE), Math.floor(this.pos.z)) === B.Water;
  }

  step(w, dt, keys) {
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

    const water = w.get(Math.floor(this.pos.x), Math.floor(this.pos.y + .6), Math.floor(this.pos.z)) === B.Water,
      speed = (water ? 2.8 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 7.5 : 4.5) / l;
    const dx = (right * Math.cos(this.yaw) - forward * Math.sin(this.yaw)) * speed * dt,
      dz = (-right * Math.sin(this.yaw) - forward * Math.cos(this.yaw)) * speed * dt;

    if (water) {
      this.fallStartY = null;
    } else if (!this.grounded) {
      this.fallStartY = this.fallStartY === null ? this.pos.y : Math.max(this.fallStartY, this.pos.y);
    }

    if (keys.has('Space') && this.grounded) {
      this.vy = 7.2;
      this.grounded = false;
      this.fallStartY = this.pos.y;
    }
    if (water && keys.has('Space')) this.vy = Math.min(3.3, this.vy + 18 * dt);
    else this.vy = Math.max(water ? -2.4 : -28, this.vy - (water ? 5 : 20) * dt);
    this.move(w, 'x', dx);
    this.move(w, 'z', dz);
    const dy = this.vy * dt;
    this.grounded = false;
    if (!this.move(w, 'y', dy)) {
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

  move(w, axis, d) {
    if (!d) return true;
    const old = this.pos[axis];
    this.pos[axis] = old + d;
    if (!collides(w, this.pos)) return true;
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
    if (isSolid(b)) return { x, y, z, prev, block: b };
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
