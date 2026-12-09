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

const DROP_FACE_SHADE = [0.82, 0.70, 1.0, 0.58, 0.88, 0.76];
const DROP_FACES = [
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],     // +X
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], // -X
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],     // +Y
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], // -Y
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],     // +Z
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], // -Z
];

function pushRotatedBox(pos, col, cx, cy, cz, hx, hy, hz, ang, rgb) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let f = 0; f < 6; f++) {
    const shade = DROP_FACE_SHADE[f];
    const cr = rgb[0] * shade, cg = rgb[1] * shade, cb = rgb[2] * shade;
    const face = DROP_FACES[f];
    const q = new Array(4);
    for (let j = 0; j < 4; j++) {
      const lx = face[j][0] * hx;
      const ly = face[j][1] * hy;
      const lz = face[j][2] * hz;
      q[j] = [cx + lx * ca - lz * sa, cy + ly, cz + lx * sa + lz * ca];
    }
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(cr, cg, cb);
  }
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
    const salt = this.drops.length * 1.37;
    this.drops.push({
      id,
      count,
      meta: meta ? { ...meta } : null,
      x,
      y,
      z,
      vx: Math.sin(x * 13.7 + y * 5.3 + salt) * 0.9,
      vy: 2.8,
      vz: Math.cos(z * 11.1 - y * 7.1 + salt) * 0.9,
      age: 0,
      bounced: false,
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
    const magnetDist = options?.magnetRadius ?? 1.10;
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
        if (!d.bounced && Math.abs(d.vy) > 1.8) {
          d.vy = -d.vy * 0.35;
          d.bounced = true;
        } else {
          d.vy = 0;
        }
        d.vx *= 0.5;
        d.vz *= 0.5;
        if (Math.abs(d.vx) < 0.01) d.vx = 0;
        if (Math.abs(d.vz) < 0.01) d.vz = 0;
      } else {
        d.y = ny;
      }

      if (playerPos && d.age > 0.65) {
        const px = playerPos.x, py = playerPos.y + 0.50, pz = playerPos.z;
        const horizDist = Math.hypot(px - d.x, pz - d.z);
        const vertDist = Math.abs((playerPos.y + 0.55) - d.y);
        const dist = Math.hypot(px - d.x, py - d.y, pz - d.z);
        if (horizDist < 0.85 && vertDist < 1.15 && inv) {
          const rem = addItem(inv, d.id, d.count, d.meta);
          if (rem < d.count) {
            pickedUp.push(d.id);
            if (rem <= 0) {
              this.drops.splice(i, 1);
              continue;
            }
            d.count = rem;
          }
        } else if (dist <= magnetDist) {
          const pull = (4.8 * safeDt) / Math.max(0.25, dist);
          d.x += (px - d.x) * pull;
          d.y += (py - d.y) * pull;
          d.z += (pz - d.z) * pull;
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
      const ang = this.clock * 2.2 + d.id;
      const bob = Math.sin(this.clock * 3.5 + d.id) * 0.055;
      const cy = d.y + 0.16 + bob;
      const rgb = dropColor(d.id);
      if (d.id >= 1000) {
        pushRotatedBox(pos, col, d.x, cy, d.z, 0.15, 0.15, 0.045, ang, rgb);
      } else {
        pushRotatedBox(pos, col, d.x, cy, d.z, 0.14, 0.14, 0.14, ang, rgb);
      }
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
