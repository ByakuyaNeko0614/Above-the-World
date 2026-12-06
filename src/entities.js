// 3D 物理掉落物（堆疊合併／漂浮／磁吸拾取）與拋射物系統（弓箭／投擲照明晶球／共鳴彈；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { blockTile, isSolid } from './blocks.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { addItem } from './inventory.js';
import { entryMaxStack, itemOf } from './items.js';
import { ray } from './physics.js';

function hexToRgb(hex) {
  if (typeof hex !== 'string' || hex[0] !== '#') return null;
  const h = hex.length === 4
    ? `${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex.slice(1, 7);
  const n = parseInt(h, 16);
  if (!Number.isFinite(n)) return null;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function dropColor(id) {
  const it = itemOf(id);
  if (it) return hexToRgb(it.color) || [0.7, 0.9, 0.85];
  const c = DEFAULT_TILES_RGB[blockTile(id, 2)] || DEFAULT_TILES_RGB[0];
  return [c[0] / 255, c[1] / 255, c[2] / 255];
}

export const MAX_DROPS = 96;
export const MAX_PROJECTILES = 48;

export class EntitySystem {
  drops = [];
  projectiles = [];
  clock = 0;

  clear() {
    this.drops.length = 0;
    this.projectiles.length = 0;
  }

  spawnDrop(id, count, x, y, z, meta = null) {
    if (!id || count <= 0) return false;
    const lim = entryMaxStack(id);
    if (lim > 1 && !meta?.affixes?.length && typeof meta?.dur !== 'number') {
      for (const d of this.drops) {
        if (d.id === id && d.count < lim && !d.meta && Math.hypot(d.x - x, d.y - y, d.z - z) <= 1.5) {
          const add = Math.min(count, lim - d.count);
          d.count += add;
          count -= add;
          if (count <= 0) return true;
        }
      }
    }
    if (this.drops.length >= MAX_DROPS) this.drops.shift();
    this.drops.push({
      id,
      count,
      meta: meta ? { ...meta } : null,
      x,
      y,
      z,
      vx: (Math.sin(x * 13.7 + y * 5.3) * 0.8),
      vy: 2.6,
      vz: (Math.cos(z * 11.1 - y * 7.1) * 0.8),
      age: 0,
    });
    return true;
  }

  spawnProjectile(kind, pos, dir, speed = 22) {
    if (this.projectiles.length >= MAX_PROJECTILES) this.projectiles.shift();
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
    this.projectiles.push({
      kind,
      x: pos.x + (dir.x / l) * 0.6,
      y: pos.y + (dir.y / l) * 0.6,
      z: pos.z + (dir.z / l) * 0.6,
      vx: (dir.x / l) * speed,
      vy: (dir.y / l) * speed + (kind === 'flare' ? 2.2 : 1.0),
      vz: (dir.z / l) * speed,
      age: 0,
    });
  }

  step(world, dt, playerPos, inv = null, options = null) {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0));
    this.clock += safeDt;
    const magnetDist = options?.magnetRadius ?? 1.85;
    const pickedUp = [];

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += safeDt;
      if (d.age > 180) {
        this.drops.splice(i, 1);
        continue;
      }

      const blkHere = world.get(Math.floor(d.x), Math.floor(d.y), Math.floor(d.z));
      const inWater = blkHere === B.Water || blkHere === B.HotSpring;
      if (inWater) {
        d.vy = Math.min(1.6, d.vy + 14 * safeDt);
        const fv = options?.flowVecFn?.(world, d.x, d.y, d.z);
        if (fv) { d.vx = fv.x; d.vz = fv.z; }
      } else {
        d.vy = Math.max(-18, d.vy - 15 * safeDt);
      }

      const nx = d.x + d.vx * safeDt;
      const ny = d.y + d.vy * safeDt;
      const nz = d.z + d.vz * safeDt;

      if (!isSolid(world.get(Math.floor(nx), Math.floor(d.y + 0.1), Math.floor(d.z)))) d.x = nx;
      else d.vx *= -0.3;

      if (!isSolid(world.get(Math.floor(d.x), Math.floor(d.y + 0.1), Math.floor(nz)))) d.z = nz;
      else d.vz *= -0.3;

      if (d.vy < 0 && isSolid(world.get(Math.floor(d.x), Math.floor(ny), Math.floor(d.z)))) {
        d.y = Math.floor(ny) + 1.02;
        d.vy = 0;
        d.vx *= 0.65;
        d.vz *= 0.65;
      } else {
        d.y = ny;
      }

      if (playerPos && d.age > 0.35) {
        const px = playerPos.x, py = playerPos.y + 0.85, pz = playerPos.z;
        const dist = Math.hypot(px - d.x, py - d.y, pz - d.z);
        if (dist <= magnetDist) {
          if (dist < 0.75 && inv) {
            const rem = addItem(inv, d.id, d.count, d.meta);
            if (rem < d.count) {
              pickedUp.push(d.id);
              if (rem <= 0) {
                this.drops.splice(i, 1);
                continue;
              }
              d.count = rem;
            }
          } else {
            const pull = (6.5 * safeDt) / Math.max(0.25, dist);
            d.x += (px - d.x) * pull;
            d.y += (py - d.y) * pull;
            d.z += (pz - d.z) * pull;
          }
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += safeDt;
      if (p.age > 6.0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (p.kind !== 'bolt') p.vy -= 14 * safeDt;
      const stepDist = Math.hypot(p.vx * safeDt, p.vy * safeDt, p.vz * safeDt);
      const hit = stepDist > 0.001
        ? ray(world, { x: p.x, y: p.y, z: p.z }, { x: p.vx / stepDist * safeDt, y: p.vy / stepDist * safeDt, z: p.vz / stepDist * safeDt }, stepDist + 0.1)
        : null;
      if (hit && isSolid(hit.block)) {
        if (p.kind === 'flare') {
          options?.onFlareLand?.(hit.prev);
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;
    }

    return pickedUp;
  }

  buildGeometry() {
    if (!this.drops.length && !this.projectiles.length) {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    const pos = [], col = [];
    for (const d of this.drops) {
      const ang = this.clock * 2.4 + d.id;
      const bob = Math.sin(this.clock * 3.5 + d.id) * 0.07;
      const cy = d.y + 0.2 + bob;
      const c = Math.cos(ang) * 0.15, s = Math.sin(ang) * 0.15;
      const rgb = dropColor(d.id);
      const top = [d.x, cy + 0.15, d.z];
      const p0 = [d.x + c, cy - 0.12, d.z + s];
      const p1 = [d.x - s, cy - 0.12, d.z + c];
      const p2 = [d.x - c, cy - 0.12, d.z - s];
      const p3 = [d.x + s, cy - 0.12, d.z - c];
      pos.push(...p0, ...p1, ...top, ...p1, ...p2, ...top, ...p2, ...p3, ...top, ...p3, ...p0, ...top);
      for (let v = 0; v < 12; v++) col.push(rgb[0], rgb[1], rgb[2]);
    }
    for (const p of this.projectiles) {
      const h = p.kind === 'flare' ? 0.14 : 0.09;
      const rgb = p.kind === 'flare' ? [1.0, 0.88, 0.42] : p.kind === 'bolt' ? [0.42, 0.95, 0.92] : [0.88, 0.82, 0.68];
      pos.push(
        p.x - h, p.y, p.z,
        p.x + h, p.y, p.z,
        p.x, p.y + h * 2, p.z,
      );
      for (let v = 0; v < 3; v++) col.push(rgb[0], rgb[1], rgb[2]);
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
