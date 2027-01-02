// 元胞自動機流體模擬引擎（水流／熔岩流／無限水源／水岩化合黑曜石與溫泉水；純邏輯，不碰 DOM）。
import { B, HEIGHT } from './constants.js';
import { isSolid } from './blocks.js';

export const MAX_FLUID_UPDATES = 256;
const WASHABLE = new Set([B.Torch, B.WildFlower]);
const HDIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const fKey = (x, y, z) => `${x},${y},${z}`;

export class FluidSystem {
  queue = [];
  queuedSet = new Set();
  accWater = 0;
  lavaTick = 0;

  clear() {
    this.queue.length = 0;
    this.queuedSet.clear();
    this._qHead = 0;
    this.accWater = 0;
    this.lavaTick = 0;
  }

  schedule(x, y, z) {
    if (y <= 0 || y >= HEIGHT) return;
    const k = fKey(x, y, z);
    if (this.queuedSet.has(k) || this.queue.length > 2048) return;
    this.queuedSet.add(k);
    this.queue.push([x, y, z]);
  }

  scheduleAround(x, y, z) {
    this.schedule(x, y, z);
    this.schedule(x, y + 1, z);
    this.schedule(x, y - 1, z);
    for (const [dx, dz] of HDIRS) this.schedule(x + dx, y, z + dz);
  }

  stepCell(world, x, y, z, callbacks = null, allowLavaFlow = true) {
    const b = world.get(x, y, z);
    const isWater = b === B.Water || b === B.HotSpring;
    const isLava = b === B.Lava;
    if (!isWater && !isLava) return;

    const meta = world.getMeta(x, y, z);
    const maxLevel = isLava ? 3 : 7;
    const level = meta & 7;

    // 1. 檢查周圍水與熔岩化學交會（源頭成黑曜石、流動成深板岩）— 每 0.2s tick 皆執行
    for (const [dx, dz] of HDIRS) {
      const nb = world.get(x + dx, y, z + dz);
      if (isWater && nb === B.Lava) {
        const lMeta = world.getMeta(x + dx, y, z + dz) & 7;
        const result = lMeta === 0 ? B.Obsidian : B.DeepSlate;
        if (world.set(x + dx, y, z + dz, result)) {
          callbacks?.onChanged?.(x + dx, y, z + dz, result);
          callbacks?.onSteam?.(x + dx + 0.5, y + 0.9, z + dz + 0.5);
        }
      } else if (isLava && (nb === B.Water || nb === B.HotSpring)) {
        const result = level === 0 ? B.Obsidian : B.DeepSlate;
        if (world.set(x, y, z, result)) {
          callbacks?.onChanged?.(x, y, z, result);
          callbacks?.onSteam?.(x + 0.5, y + 0.9, z + 0.5);
        }
        return;
      }
    }

    const below = world.get(x, y - 1, z);
    if (y > 1 && isLava && (below === B.Water || below === B.HotSpring)) {
      if (world.set(x, y - 1, z, B.DeepSlate)) {
        callbacks?.onChanged?.(x, y - 1, z, B.DeepSlate);
        callbacks?.onSteam?.(x + 0.5, y - 0.1, z + 0.5);
      }
      return;
    }
    if (y > 1 && isWater && below === B.Lava) {
      const bLvl = world.getMeta(x, y - 1, z) & 7;
      const res = bLvl === 0 ? B.Obsidian : B.DeepSlate;
      if (world.set(x, y - 1, z, res)) {
        callbacks?.onChanged?.(x, y - 1, z, res);
        callbacks?.onSteam?.(x + 0.5, y - 0.1, z + 0.5);
      }
      return;
    }

    // 熔岩流動／消退節流至每第 3 個流體週期（約 0.6s）
    if (isLava && !allowLavaFlow) {
      this.schedule(x, y, z);
      return;
    }

    // 非源頭格（level > 0）若上方與水平鄰近較高水位都已消失，則自然消退排空
    if (level > 0) {
      let fed = world.get(x, y + 1, z) === b;
      if (!fed) {
        for (const [dx, dz] of HDIRS) {
          if (world.get(x + dx, y, z + dz) === b && (world.getMeta(x + dx, y, z + dz) & 7) < level) {
            fed = true;
            break;
          }
        }
      }
      if (!fed) {
        if (world.set(x, y, z, B.Air)) {
          world.setMeta?.(x, y, z, 0);
          callbacks?.onChanged?.(x, y, z, B.Air);
          this.scheduleAround(x, y, z);
        }
        return;
      }
    }

    // 2. 向下垂直流動優先
    if (y > 1 && (below === B.Air || (isWater && WASHABLE.has(below)))) {
      if (WASHABLE.has(below)) callbacks?.onWash?.(below, x + 0.5, y - 0.5, z + 0.5);
      if (world.set(x, y - 1, z, b)) {
        world.setMeta(x, y - 1, z, 1);
        callbacks?.onChanged?.(x, y - 1, z, b);
        this.scheduleAround(x, y - 1, z);
      }
      return;
    }

    if (level >= maxLevel) return;

    // 3. 水平擴散＋水雙源頭形成無限水源
    const nextLvl = level + 1;
    for (const [dx, dz] of HDIRS) {
      const nx = x + dx, nz = z + dz;
      const nb = world.get(nx, y, nz);
      if (nb === B.Air || (isWater && WASHABLE.has(nb))) {
        let finalLvl = nextLvl;
        if (b === B.Water) {
          let srcAdj = 0;
          for (const [sx, sz] of HDIRS) {
            if (world.get(nx + sx, y, nz + sz) === B.Water && (world.getMeta(nx + sx, y, nz + sz) & 7) === 0) {
              srcAdj++;
            }
          }
          if (srcAdj >= 2 && isSolid(world.get(nx, y - 1, nz))) finalLvl = 0;
        }
        if (WASHABLE.has(nb)) callbacks?.onWash?.(nb, nx + 0.5, y + 0.3, nz + 0.5);
        if (world.set(nx, y, nz, b)) {
          world.setMeta(nx, y, nz, finalLvl);
          callbacks?.onChanged?.(nx, y, nz, b);
          this.scheduleAround(nx, y, nz);
        }
      }
    }
  }

  step(world, dt, callbacks = null) {
    this.accWater += Math.min(0.05, Math.max(0, dt || 0));
    const qHead0 = this._qHead || 0;
    if (qHead0 >= this.queue.length) {
      this.accWater = Math.min(this.accWater, 0.2);
      return 0;
    }
    if (this.accWater < 0.2) return 0;
    this.accWater -= 0.2;
    this.lavaTick = (this.lavaTick + 1) % 3;
    const allowLavaFlow = this.lavaTick === 0;

    let processed = 0;
    let qHead = qHead0;
    const limit = Math.min(MAX_FLUID_UPDATES, this.queue.length - qHead);
    for (let i = 0; i < limit; i++) {
      const [x, y, z] = this.queue[qHead++];
      this.queuedSet.delete(fKey(x, y, z));
      this.stepCell(world, x, y, z, callbacks, allowLavaFlow);
      processed++;
    }
    if (qHead >= this.queue.length) {
      this.queue.length = 0;
      this._qHead = 0;
    } else if (qHead >= 512) {
      this.queue = this.queue.slice(qHead);
      this._qHead = 0;
    } else {
      this._qHead = qHead;
    }
    return processed;
  }

  flowVectorAt(world, wx, wy, wz) {
    const bx = Math.floor(wx), by = Math.floor(wy), bz = Math.floor(wz);
    const b = world.get(bx, by, bz);
    if (b !== B.Water && b !== B.HotSpring) return { x: 0, z: 0 };
    const lv = world.getMeta(bx, by, bz) & 7;
    let fx = 0, fz = 0;
    for (const [dx, dz] of HDIRS) {
      const nb = world.get(bx + dx, by, bz + dz);
      if (nb === B.Water || nb === B.HotSpring) {
        const nl = world.getMeta(bx + dx, by, bz + dz) & 7;
        const diff = nl - lv;
        if (diff > 0) { fx += dx * diff; fz += dz * diff; }
        else if (diff < 0) { fx -= dx * (-diff); fz -= dz * (-diff); }
      }
    }
    const len = Math.hypot(fx, fz);
    if (len < 0.01) return { x: 0, z: 0 };
    return { x: (fx / len) * 2.4, z: (fz / len) * 2.4 };
  }

  fluidHazardAt(world, pos) {
    const bx = Math.floor(pos.x), by = Math.floor(pos.y + 0.5), bz = Math.floor(pos.z);
    const b = world.get(bx, by, bz);
    return { inLava: b === B.Lava, inHotSpring: b === B.HotSpring };
  }
}
