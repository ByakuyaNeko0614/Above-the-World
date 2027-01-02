// 地下礦車軌道與自動化漏斗搬運系統（直線／轉角／斜坡／共鳴動力軌／貨運礦車 18 格；純邏輯，不碰 DOM）。
import { B, HEIGHT } from './constants.js';
import { isSolid } from './blocks.js';
import { entryMaxStack } from './items.js';
import { addItem } from './inventory.js';
import { SMELT_MAP, FUEL_BURN, ensureChestEntity, ensureKilnEntity } from './stations.js';

export const CART_DEFS = Object.freeze({
  passenger: Object.freeze({
    kind: 'passenger',
    itemId: 1142,
    name: '鐵軌礦車',
    enName: 'Minecart',
    cargoSize: 0,
    maxSpeed: 13.5,
  }),
  cargo: Object.freeze({
    kind: 'cargo',
    itemId: 1143,
    name: '貨運礦車',
    enName: 'Cargo Minecart',
    cargoSize: 18,
    maxSpeed: 11.5,
  }),
});

export function isRailBlock(b) {
  return b === B.Rail || b === B.PoweredRail;
}

const SHADES = [0.85, 0.72, 1.0, 0.58, 0.90, 0.78];
const FACES = [
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
];

function pushRotBox(pos, col, wx, wy, wz, yaw, lx, ly, lz, hx, hy, hz, rgb) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  for (let f = 0; f < 6; f++) {
    const sh = SHADES[f];
    const r = rgb[0] * sh, g = rgb[1] * sh, b = rgb[2] * sh;
    const q = FACES[f].map(c => {
      const px = lx + c[0] * hx;
      const py = ly + c[1] * hy;
      const pz = lz + c[2] * hz;
      return [wx + px * cy - pz * sy, wy + py, wz + px * sy + pz * cy];
    });
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
}

function findRailAt(world, bx, by, bz) {
  if (!world || typeof world.get !== 'function') return null;
  for (const dy of [0, -1, 1]) {
    const yy = by + dy;
    if (yy < 0 || yy >= HEIGHT) continue;
    const b = world.get(bx, yy, bz);
    if (isRailBlock(b)) return { x: bx, y: yy, z: bz, b };
  }
  return null;
}

function cloneOneItem(s) {
  const item = { ...s, count: 1 };
  if (Array.isArray(s.affixes)) item.affixes = [...s.affixes];
  if (s.enchants && typeof s.enchants === 'object') item.enchants = { ...s.enchants };
  return item;
}

function transferOneIntoKiln(kiln, slot) {
  if (!slot || !slot.id || slot.count <= 0) return false;
  const lim = entryMaxStack(slot.id);
  if (SMELT_MAP[slot.id]) {
    if (!kiln.input) {
      kiln.input = { id: slot.id, count: 1 };
      return true;
    }
    if (kiln.input.id === slot.id && kiln.input.count < lim) {
      kiln.input.count += 1;
      return true;
    }
  }
  if (FUEL_BURN[slot.id]) {
    if (!kiln.fuel) {
      kiln.fuel = { id: slot.id, count: 1 };
      return true;
    }
    if (kiln.fuel.id === slot.id && kiln.fuel.count < lim) {
      kiln.fuel.count += 1;
      return true;
    }
  }
  return false;
}

function pushBackToKilnOutput(world, dim, x, y, z, item) {
  const kiln = ensureKilnEntity(world.blockEntities, dim, x, y, z);
  const lim = entryMaxStack(item.id);
  if (!kiln.output) {
    kiln.output = { id: item.id, count: 1 };
    world.blockEntities.set(dim, x, y, z, kiln);
    return true;
  }
  if (kiln.output.id === item.id && kiln.output.count < lim) {
    kiln.output.count += 1;
    world.blockEntities.set(dim, x, y, z, kiln);
    return true;
  }
  return false;
}

function canPushIntoArray(arr, item) {
  if (!Array.isArray(arr) || !item?.id) return false;
  const sim = arr.map(s => (s ? { ...s } : null));
  return addItem(sim, item.id, 1, item) === 0;
}

function pullOneFromContainer(world, dim, x, y, z, predicate = null) {
  const b = world.get(x, y, z);
  if (b === B.Chest) {
    const chest = ensureChestEntity(world.blockEntities, dim, x, y, z);
    for (let i = 0; i < chest.slots.length; i++) {
      const s = chest.slots[i];
      if (!s || !s.id || s.count <= 0) continue;
      if (predicate && !predicate(s)) continue;
      const item = cloneOneItem(s);
      s.count -= 1;
      if (s.count <= 0) chest.slots[i] = null;
      world.blockEntities.set(dim, x, y, z, chest);
      return { item, fromKiln: false };
    }
  } else if (b === B.Kiln) {
    const kiln = ensureKilnEntity(world.blockEntities, dim, x, y, z);
    if (kiln.output && kiln.output.id && kiln.output.count > 0) {
      if (predicate && !predicate(kiln.output)) return null;
      const item = cloneOneItem(kiln.output);
      kiln.output.count -= 1;
      if (kiln.output.count <= 0) kiln.output = null;
      world.blockEntities.set(dim, x, y, z, kiln);
      return { item, fromKiln: true };
    }
  }
  return null;
}

function canPushIntoContainer(world, dim, x, y, z, item) {
  if (!item || !item.id) return false;
  const b = world.get(x, y, z);
  if (b === B.Chest) {
    const chest = ensureChestEntity(world.blockEntities, dim, x, y, z);
    const sim = chest.slots.map(s => (s ? { ...s } : null));
    return addItem(sim, item.id, 1, item) === 0;
  }
  if (b === B.Kiln) {
    const kiln = ensureKilnEntity(world.blockEntities, dim, x, y, z);
    const simKiln = {
      input: kiln.input ? { ...kiln.input } : null,
      fuel: kiln.fuel ? { ...kiln.fuel } : null,
    };
    return transferOneIntoKiln(simKiln, item);
  }
  return false;
}

function pushOneIntoContainer(world, dim, x, y, z, item) {
  if (!item || !item.id) return false;
  const b = world.get(x, y, z);
  if (b === B.Chest) {
    const chest = ensureChestEntity(world.blockEntities, dim, x, y, z);
    if (addItem(chest.slots, item.id, 1, item) === 0) {
      world.blockEntities.set(dim, x, y, z, chest);
      return true;
    }
  } else if (b === B.Kiln) {
    const kiln = ensureKilnEntity(world.blockEntities, dim, x, y, z);
    if (transferOneIntoKiln(kiln, item)) {
      world.blockEntities.set(dim, x, y, z, kiln);
      return true;
    }
  }
  return false;
}

function pushOneIntoArray(arr, item) {
  if (!Array.isArray(arr) || !item?.id) return false;
  return addItem(arr, item.id, 1, item) === 0;
}

function pullOneFromArray(arr, predicate = null) {
  if (!Array.isArray(arr)) return null;
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    if (!s || !s.id || s.count <= 0) continue;
    if (predicate && !predicate(s)) continue;
    const item = cloneOneItem(s);
    s.count -= 1;
    if (s.count <= 0) arr[i] = null;
    return item;
  }
  return null;
}

export class RailSystem {
  carts = [];
  riddenId = null;
  hopperAcc = 0;

  clear() {
    this.carts.length = 0;
    this.riddenId = null;
    this.hopperAcc = 0;
  }

  spawnCart(kind, pos, dim = 'overworld', dirX = 1, dirZ = 0) {
    const def = CART_DEFS[kind];
    if (!def || !pos) return null;
    if (this.carts.length >= 32) this.carts.shift();
    const len = Math.hypot(dirX, dirZ) || 1;
    const dx = Math.abs(dirX) >= Math.abs(dirZ) ? Math.sign(dirX || 1) : 0;
    const dz = dx === 0 ? Math.sign(dirZ || (dirZ / len)) : 0;
    const cart = {
      id: `cart_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      kind: def.kind,
      dim: dim || 'overworld',
      x: Math.floor(Number(pos.x) || 0) + 0.5,
      y: Math.floor(Number(pos.y) || 64) + 0.08,
      z: Math.floor(Number(pos.z) || 0) + 0.5,
      dirX: dx,
      dirZ: dz,
      speed: 0,
      yaw: Math.atan2(-dx, -dz),
      cargo: def.cargoSize > 0 ? Array(def.cargoSize).fill(null) : [],
    };
    this.carts.push(cart);
    return cart;
  }

  getById(id) {
    return this.carts.find(c => c.id === id) || null;
  }

  getRidden() {
    if (!this.riddenId) return null;
    const c = this.getById(this.riddenId);
    if (!c) this.riddenId = null;
    return c;
  }

  findNearest(pos, dim = 'overworld', maxDist = 3.6) {
    if (!pos) return null;
    let best = null, bestD = maxDist;
    for (const c of this.carts) {
      if (c.dim !== dim) continue;
      const d = Math.hypot(c.x - pos.x, c.y - pos.y, c.z - pos.z);
      if (d <= bestD) { best = c; bestD = d; }
    }
    return best;
  }

  board(cartId) {
    const c = this.getById(cartId);
    if (!c) return null;
    this.riddenId = c.id;
    return c;
  }

  dismount(player = null, world = null) {
    const c = this.getRidden();
    this.riddenId = null;
    if (c && player?.pos) {
      let tx = c.x, ty = c.y + 0.45, tz = c.z;
      if (world && typeof world.get === 'function') {
        const bx = Math.floor(tx), bz = Math.floor(tz);
        if (isSolid(world.get(bx, Math.floor(ty + 1.15), bz))) {
          const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          let found = false;
          for (const [ox, oz] of offsets) {
            const nx = bx + ox, nz = bz + oz;
            if (!isSolid(world.get(nx, Math.floor(ty), nz)) && !isSolid(world.get(nx, Math.floor(ty + 1.15), nz))) {
              tx = nx + 0.5;
              tz = nz + 0.5;
              found = true;
              break;
            }
          }
          if (!found) ty = Math.max(c.y, Math.floor(ty) + 0.05);
        }
      }
      player.pos.x = tx;
      player.pos.y = ty;
      player.pos.z = tz;
      player.vy = 0;
      player.fallStartY = player.pos.y;
    }
    return Boolean(c);
  }

  packCart(cartId) {
    const idx = this.carts.findIndex(c => c.id === cartId);
    if (idx < 0) return null;
    const c = this.carts[idx];
    if (this.riddenId === c.id) this.riddenId = null;
    this.carts.splice(idx, 1);
    const def = CART_DEFS[c.kind];
    return { itemId: def?.itemId || 1142, cargo: c.cargo.filter(Boolean), x: c.x, y: c.y, z: c.z };
  }

  step(world, dt, activeDim = 'overworld', player = null, keys = null, resonance = null, onSoundEvent = null, hopperCenter = null) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    if (safeDt <= 0 || !world) return;

    for (const cart of this.carts) {
      if (cart.dim !== activeDim) continue;
      const def = CART_DEFS[cart.kind];
      const isRidden = cart.id === this.riddenId && Boolean(player);

      const bx = Math.floor(cart.x), by = Math.floor(cart.y), bz = Math.floor(cart.z);
      const rail = findRailAt(world, bx, by, bz);

      if (rail) {
        if (rail.b === B.PoweredRail) {
          const powered = Boolean(resonance?.isPowered?.(rail.x, rail.y, rail.z));
          if (powered) {
            if (Math.abs(cart.speed) < 0.8) cart.speed = 3.2;
            cart.speed = Math.min(def.maxSpeed, cart.speed + 18 * safeDt);
          } else {
            cart.speed *= Math.max(0, 1 - 6.0 * safeDt);
            if (Math.abs(cart.speed) < 0.12) cart.speed = 0;
          }
        } else {
          cart.speed *= Math.max(0, 1 - 0.35 * safeDt);
          if (isRidden && keys) {
            const push = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
            if (push !== 0) {
              cart.speed = Math.max(-6.8, Math.min(6.8, cart.speed + push * 9.5 * safeDt));
            }
          }
        }

        if (cart.speed < 0) {
          cart.dirX = -cart.dirX;
          cart.dirZ = -cart.dirZ;
          cart.speed = -cart.speed;
        }

        const aheadX = rail.x + cart.dirX;
        const aheadZ = rail.z + cart.dirZ;
        const aheadRail = findRailAt(world, aheadX, rail.y, aheadZ);
        const solidAhead = (isSolid(world.get(aheadX, rail.y, aheadZ)) && !aheadRail)
          || isSolid(world.get(aheadX, rail.y + 1, aheadZ));

        const moveDist = cart.speed * safeDt;
        const cx = rail.x + 0.5;
        const cz = rail.z + 0.5;
        const prog = (cart.x - cx) * cart.dirX + (cart.z - cz) * cart.dirZ;

        if (!aheadRail && (solidAhead || prog >= 0.05)) {
          // 優先轉彎至垂直相鄰軌道，否則反彈折返
          const perpDirs = cart.dirX !== 0 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
          let turned = false;
          for (const [pdx, pdz] of perpDirs) {
            if (findRailAt(world, rail.x + pdx, rail.y, rail.z + pdz)) {
              cart.dirX = pdx;
              cart.dirZ = pdz;
              cart.x = cx;
              cart.z = cz;
              turned = true;
              break;
            }
          }
          if (!turned) {
            const backRail = findRailAt(world, rail.x - cart.dirX, rail.y, rail.z - cart.dirZ);
            if (backRail) {
              cart.dirX = -cart.dirX;
              cart.dirZ = -cart.dirZ;
              cart.x = cx;
              cart.z = cz;
            } else {
              cart.x = cx;
              cart.z = cz;
              cart.speed = 0;
            }
          }
        }

        cart.x += cart.dirX * moveDist;
        cart.z += cart.dirZ * moveDist;
        // 橫向自動對齊軌道中心
        if (cart.dirX !== 0) cart.z += (cz - cart.z) * Math.min(1, safeDt * 14);
        else cart.x += (cx - cart.x) * Math.min(1, safeDt * 14);

        const nextRail = findRailAt(world, Math.floor(cart.x), rail.y, Math.floor(cart.z));
        if (nextRail) {
          cart.y += (nextRail.y + 0.08 - cart.y) * Math.min(1, safeDt * 16);
        } else {
          cart.y += (rail.y + 0.08 - cart.y) * Math.min(1, safeDt * 16);
        }
        cart.yaw = Math.atan2(-cart.dirX, -cart.dirZ);
      } else {
        cart.speed *= Math.max(0, 1 - 5.0 * safeDt);
        if (!isSolid(world.get(bx, Math.floor(cart.y - 0.12), bz))) {
          cart.y = Math.max(1, cart.y - 8 * safeDt);
        }
      }

      if (cart.speed > 1.0) onSoundEvent?.(cart.x, cart.y, cart.z);

      if (isRidden) {
        player.pos.x = cart.x;
        player.pos.y = cart.y + 0.38;
        player.pos.z = cart.z;
        player.vx = cart.dirX * cart.speed;
        player.vy = 0;
        player.vz = cart.dirZ * cart.speed;
        player.fallStartY = player.pos.y;
        player.grounded = true;
      }
    }

    this.hopperAcc += safeDt;
    if (this.hopperAcc >= 0.45) {
      this.hopperAcc -= 0.45;
      this.stepHoppers(world, activeDim, hopperCenter || player?.pos || null);
    }
  }

  stepHoppers(world, activeDim = 'overworld', centerPos = null) {
    if (!world?.blockEntities) return 0;
    let transfers = 0;
    const seen = new Set();
    const visitHopper = (hx, hy, hz) => {
      const k = `${hx},${hy},${hz}`;
      if (seen.has(k)) return;
      seen.add(k);
      if (world.get(hx, hy, hz) !== B.HopperChute) return;

      // 1. 貨運礦車經過漏斗下方 → 漏斗裝載物資進礦車
      const cartBelow = this.carts.find(c => c.dim === activeDim && c.kind === 'cargo' && Math.hypot(c.x - (hx + 0.5), c.z - (hz + 0.5)) <= 1.2 && c.y <= hy && c.y >= hy - 1.75);
      if (cartBelow) {
        for (const [dx, dy, dz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
          const sx = hx + dx, sy = hy + dy, sz = hz + dz;
          const pulled = pullOneFromContainer(world, activeDim, sx, sy, sz, (s) => canPushIntoArray(cartBelow.cargo, s));
          if (pulled) {
            if (pushOneIntoArray(cartBelow.cargo, pulled.item)) {
              transfers++;
              return;
            }
            if (pulled.fromKiln) pushBackToKilnOutput(world, activeDim, sx, sy, sz, pulled.item);
            else pushOneIntoContainer(world, activeDim, sx, sy, sz, pulled.item);
          }
        }
      }

      // 2. 貨運礦車位於漏斗上方 → 漏斗自動卸載進下方／側邊容器
      const cartAbove = this.carts.find(c => c.dim === activeDim && c.kind === 'cargo' && Math.hypot(c.x - (hx + 0.5), c.z - (hz + 0.5)) <= 1.2 && c.y >= hy + 0.65 && c.y <= hy + 2.1);
      if (cartAbove) {
        for (const [dx, dy, dz] of [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
          const item = pullOneFromArray(cartAbove.cargo, (s) => canPushIntoContainer(world, activeDim, hx + dx, hy + dy, hz + dz, s));
          if (item && pushOneIntoContainer(world, activeDim, hx + dx, hy + dy, hz + dz, item)) {
            transfers++;
            return;
          }
        }
      }

      // 3. 獨立漏斗：上方儲物箱/熔窯 → 下方儲物箱/熔窯
      const upB = world.get(hx, hy + 1, hz);
      const dnB = world.get(hx, hy - 1, hz);
      if ((upB === B.Chest || upB === B.Kiln) && (dnB === B.Chest || dnB === B.Kiln)) {
        const pred = (s) => canPushIntoContainer(world, activeDim, hx, hy - 1, hz, s);
        const pulled = pullOneFromContainer(world, activeDim, hx, hy + 1, hz, pred);
        if (pulled) {
          if (pushOneIntoContainer(world, activeDim, hx, hy - 1, hz, pulled.item)) {
            transfers++;
          } else if (pulled.fromKiln) {
            pushBackToKilnOutput(world, activeDim, hx, hy + 1, hz, pulled.item);
          } else {
            pushOneIntoContainer(world, activeDim, hx, hy + 1, hz, pulled.item);
          }
        }
      }
    };

    // 掃描所有貨運礦車附近與玩家周圍的漏斗
    for (const c of this.carts) {
      if (c.dim !== activeDim) continue;
      const cx = Math.floor(c.x), cy = Math.floor(c.y), cz = Math.floor(c.z);
      for (let dy = -2; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (world.get(cx + dx, cy + dy, cz + dz) === B.HopperChute) {
              visitHopper(cx + dx, cy + dy, cz + dz);
            }
          }
        }
      }
    }
    if (centerPos) {
      const px = Math.floor(centerPos.x), py = Math.floor(centerPos.y), pz = Math.floor(centerPos.z);
      for (let dy = -4; dy <= 4; dy++) {
        for (let dz = -8; dz <= 8; dz++) {
          for (let dx = -8; dx <= 8; dx++) {
            if (world.get(px + dx, py + dy, pz + dz) === B.HopperChute) {
              visitHopper(px + dx, py + dy, pz + dz);
            }
          }
        }
      }
    }
    return transfers;
  }

  buildGeometry(activeDim = 'overworld', clock = 0) {
    const pos = [];
    const col = [];
    const iron = [0.54, 0.59, 0.64];
    const rim = [0.72, 0.78, 0.84];
    const wheel = [0.18, 0.20, 0.24];
    const crate = [0.72, 0.50, 0.26];
    const lamp = [0.98, 0.84, 0.42];
    for (const c of this.carts) {
      if (c.dim !== activeDim) continue;
      const bob = c.speed > 0.5 ? Math.sin(clock * 16 + c.x) * 0.015 : 0;
      const y = c.y + bob;
      // 車體底盤與四壁
      pushRotBox(pos, col, c.x, y + 0.16, c.z, c.yaw, 0, 0, 0, 0.42, 0.08, 0.52, iron);
      pushRotBox(pos, col, c.x, y + 0.38, c.z, c.yaw, -0.37, 0, 0, 0.06, 0.22, 0.52, rim);
      pushRotBox(pos, col, c.x, y + 0.38, c.z, c.yaw, 0.37, 0, 0, 0.06, 0.22, 0.52, rim);
      pushRotBox(pos, col, c.x, y + 0.38, c.z, c.yaw, 0, 0, -0.47, 0.38, 0.22, 0.06, rim);
      pushRotBox(pos, col, c.x, y + 0.38, c.z, c.yaw, 0, 0, 0.47, 0.38, 0.22, 0.06, rim);
      // 四個鐵輪與車頭燈
      for (const [wx, wz] of [[-0.44, -0.30], [0.44, -0.30], [-0.44, 0.30], [0.44, 0.30]]) {
        pushRotBox(pos, col, c.x, y + 0.08, c.z, c.yaw, wx, 0, wz, 0.06, 0.09, 0.09, wheel);
      }
      pushRotBox(pos, col, c.x, y + 0.38, c.z, c.yaw, 0, 0, -0.54, 0.09, 0.07, 0.04, lamp);
      if (c.kind === 'cargo') {
        pushRotBox(pos, col, c.x, y + 0.52, c.z, c.yaw, 0, 0, 0, 0.28, 0.26, 0.28, crate);
      }
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }

  toJSON() {
    return this.carts.map(c => ({
      id: c.id,
      kind: c.kind,
      dim: c.dim,
      x: c.x,
      y: c.y,
      z: c.z,
      dirX: c.dirX,
      dirZ: c.dirZ,
      yaw: c.yaw,
      cargo: Array.isArray(c.cargo) ? c.cargo.slice(0, CART_DEFS[c.kind]?.cargoSize || 0) : [],
    }));
  }

  fromJSON(arr) {
    this.clear();
    if (!Array.isArray(arr)) return;
    for (const raw of arr.slice(0, 32)) {
      const def = raw && CART_DEFS[raw.kind];
      if (!def || !Number.isFinite(raw.x) || !Number.isFinite(raw.z)) continue;
      const cargo = def.cargoSize > 0 ? Array(def.cargoSize).fill(null) : [];
      if (def.cargoSize > 0 && Array.isArray(raw.cargo)) {
        for (let i = 0; i < def.cargoSize && i < raw.cargo.length; i++) cargo[i] = raw.cargo[i] || null;
      }
      let dirX = Number.isFinite(raw.dirX) ? Math.sign(raw.dirX) : 1;
      let dirZ = Number.isFinite(raw.dirZ) ? Math.sign(raw.dirZ) : 0;
      if (dirX === 0 && dirZ === 0) dirX = 1;
      this.carts.push({
        id: String(raw.id || `cart_${this.carts.length}`),
        kind: def.kind,
        dim: typeof raw.dim === 'string' && raw.dim ? raw.dim : 'overworld',
        x: Number(raw.x),
        y: Number.isFinite(raw.y) ? Number(raw.y) : 64.08,
        z: Number(raw.z),
        dirX,
        dirZ,
        speed: 0,
        yaw: Number.isFinite(raw.yaw) ? Number(raw.yaw) : 0,
        cargo,
      });
    }
  }
}
