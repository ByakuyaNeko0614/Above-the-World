// 重力方塊實體與鬆動洞頂坍塌模擬系統（沙、紅沙、礫石、雪；純邏輯，不碰 DOM）。
import { B } from './constants.js';
import { isSolid, blockOf, blockShape } from './blocks.js';

export const GRAVITY_BLOCKS = new Set([B.Sand, B.RedSand, B.Gravel, B.Snow]);
const FRAGILE_CRASH = new Set([B.Torch, B.WildFlower, B.Sign, B.Campfire, B.WoodSlab, B.StoneSlab]);

const COLOR_MAP = {
  [B.Sand]: [0.88, 0.78, 0.56],
  [B.RedSand]: [0.82, 0.46, 0.28],
  [B.Gravel]: [0.54, 0.55, 0.56],
  [B.Snow]: [0.95, 0.98, 0.99],
  [B.Cobblestone]: [0.46, 0.49, 0.51],
};

export class FallingBlockSystem {
  entities = [];
  tremors = [];
  maxEntities = 64;

  clear() {
    this.entities.length = 0;
    this.tremors.length = 0;
  }

  canFallThrough(b) {
    return b === B.Air || b === B.Water || b === B.HotSpring || b === B.Lava || !isSolid(b);
  }

  spawnEntity(blockId, x, y, z) {
    if (this.entities.length >= this.maxEntities) return false;
    this.entities.push({ id: blockId, x: x + 0.5, y: y + 0.01, z: z + 0.5, vy: 0 });
    return true;
  }

  checkSupport(world, wx, wy, wz, onBlockChanged = null) {
    for (let y = wy; y < 190; y++) {
      const b = world.get(wx, y, wz);
      if (!GRAVITY_BLOCKS.has(b)) {
        if (y > wy) break;
        continue;
      }
      const below = world.get(wx, y - 1, wz);
      if (this.canFallThrough(below)) {
        if (this.entities.length >= this.maxEntities) break;
        if (world.set(wx, y, wz, B.Air)) {
          onBlockChanged?.(wx, y, wz, B.Air);
          this.spawnEntity(b, wx, y, wz);
        }
      } else {
        break;
      }
    }
  }

  triggerCaveCollapse(world, wx, wy, wz, enabled) {
    if (!enabled) return;
    // 若開採方塊正上方 2 格內為礫石／浮石且周邊無支撐，觸發 0.6s 震動預警後崩落
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = 1; dy <= 2; dy++) {
          const tx = wx + dx, ty = wy + dy, tz = wz + dz;
          const b = world.get(tx, ty, tz);
          if ((b === B.Gravel || b === B.Sand || b === B.RedSand) && !isSolid(world.get(tx, ty - 1, tz))) {
            if (!this.tremors.some(t => t.x === tx && t.y === ty && t.z === tz)) {
              this.tremors.push({ x: tx, y: ty, z: tz, b, timer: 0.6 });
            }
          }
        }
      }
    }
  }

  step(world, dt, onLand = null, onCrashDrop = null) {
    const safeDt = Math.min(0.05, Math.max(0, dt || 0));
    for (let i = this.tremors.length - 1; i >= 0; i--) {
      const tr = this.tremors[i];
      tr.timer -= safeDt;
      if (tr.timer <= 0) {
        this.tremors.splice(i, 1);
        const cur = world.get(tr.x, tr.y, tr.z);
        if (cur === tr.b && !isSolid(world.get(tr.x, tr.y - 1, tr.z))) {
          if (this.entities.length >= this.maxEntities) continue;
          if (world.set(tr.x, tr.y, tr.z, B.Air)) {
            onLand?.(tr.x, tr.y, tr.z, B.Air);
            this.spawnEntity(cur, tr.x, tr.y, tr.z);
          }
        }
      }
    }

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      e.vy = Math.max(-24, e.vy - 22 * safeDt);
      e.y += e.vy * safeDt;
      if (e.y < 0) {
        this.entities.splice(i, 1);
        continue;
      }
      const gx = Math.floor(e.x), gy = Math.floor(e.y), gz = Math.floor(e.z);
      const here = world.get(gx, gy, gz);
      const below = world.get(gx, Math.max(0, Math.floor(e.y - 0.05)), gz);

      if (FRAGILE_CRASH.has(here) && blockShape(here) !== 'cube') {
        if (here === B.Torch || here === B.WildFlower || here === B.Campfire) {
          world.set(gx, gy, gz, B.Air);
          onLand?.(gx, gy, gz, B.Air);
        }
        onCrashDrop?.(e.id, gx + 0.5, gy + 0.3, gz + 0.5);
        this.entities.splice(i, 1);
        continue;
      }

      if (isSolid(below)) {
        const placeY = Math.max(0, isSolid(world.get(gx, gy, gz)) ? gy + 1 : gy);
        const atTarget = world.get(gx, placeY, gz);
        if (FRAGILE_CRASH.has(atTarget)) {
          onCrashDrop?.(e.id, gx + 0.5, placeY + 0.3, gz + 0.5);
        } else if (atTarget === B.Air || blockOf(atTarget).render === 'liquid') {
          if (world.set(gx, placeY, gz, e.id)) onLand?.(gx, placeY, gz, e.id);
        } else {
          onCrashDrop?.(e.id, gx + 0.5, placeY + 0.5, gz + 0.5);
        }
        this.entities.splice(i, 1);
      }
    }
  }

  buildGeometry() {
    if (!this.entities.length && !this.tremors.length) {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    const pos = [], col = [];
    const pushBox = (cx, cy, cz, h, rgb) => {
      const faces = [
        [[cx - h, cy - h, cz + h], [cx + h, cy - h, cz + h], [cx + h, cy + h, cz + h], [cx - h, cy + h, cz + h], 0.92],
        [[cx + h, cy - h, cz - h], [cx - h, cy - h, cz - h], [cx - h, cy + h, cz - h], [cx + h, cy + h, cz - h], 0.78],
        [[cx - h, cy + h, cz + h], [cx + h, cy + h, cz + h], [cx + h, cy + h, cz - h], [cx - h, cy + h, cz - h], 1.0],
        [[cx - h, cy - h, cz - h], [cx + h, cy - h, cz - h], [cx + h, cy - h, cz + h], [cx - h, cy - h, cz + h], 0.58],
        [[cx + h, cy - h, cz + h], [cx + h, cy - h, cz - h], [cx + h, cy + h, cz - h], [cx + h, cy + h, cz + h], 0.85],
        [[cx - h, cy - h, cz - h], [cx - h, cy - h, cz + h], [cx - h, cy + h, cz + h], [cx - h, cy + h, cz - h], 0.72],
      ];
      for (const [p0, p1, p2, p3, sh] of faces) {
        pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
        const r = rgb[0] * sh, g = rgb[1] * sh, b = rgb[2] * sh;
        for (let k = 0; k < 6; k++) col.push(r, g, b);
      }
    };
    for (const e of this.entities) {
      pushBox(e.x, e.y + 0.5, e.z, 0.48, COLOR_MAP[e.id] || [0.7, 0.7, 0.7]);
    }
    for (const tr of this.tremors) {
      const jit = Math.sin(tr.timer * 42) * 0.05;
      pushBox(tr.x + 0.5 + jit, tr.y + 0.5, tr.z + 0.5 - jit, 0.49, COLOR_MAP[tr.b] || [0.6, 0.6, 0.6]);
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
