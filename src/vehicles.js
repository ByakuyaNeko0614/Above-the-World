// 可建造載具系統：木質遠航帆船（9 格貨艙／水上浮航）與共鳴浮空飛艇（18 格貨艙／3D 自由飛行；純邏輯，不碰 DOM）。
import { B, SEA, HEIGHT } from './constants.js';
import { isSolid } from './blocks.js';

export const VEHICLE_DEFS = Object.freeze({
  sailboat: Object.freeze({
    kind: 'sailboat',
    itemId: 1137,
    name: '木質遠航帆船',
    enName: 'Wooden Sailboat',
    maxSpeed: 11.5,
    cargoSize: 9,
    flying: false,
  }),
  skyship: Object.freeze({
    kind: 'skyship',
    itemId: 1138,
    name: '共鳴浮空飛艇',
    enName: 'Resonance Skyship',
    maxSpeed: 13.5,
    cargoSize: 18,
    flying: true,
  }),
});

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

export class VehicleSystem {
  vehicles = [];
  pilotedId = null;

  clear() {
    this.vehicles.length = 0;
    this.pilotedId = null;
  }

  spawnVehicle(kind, pos, dim = 'overworld', yaw = 0) {
    const def = VEHICLE_DEFS[kind];
    if (!def || !pos) return null;
    if (this.vehicles.length >= 24) this.vehicles.shift();
    const v = {
      id: `veh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      kind: def.kind,
      dim: dim || 'overworld',
      x: Number(pos.x) || 0,
      y: Number(pos.y) || SEA + 1,
      z: Number(pos.z) || 0,
      yaw: Number(yaw) || 0,
      vx: 0,
      vy: 0,
      vz: 0,
      cargo: Array(def.cargoSize).fill(null),
    };
    this.vehicles.push(v);
    return v;
  }

  getById(id) {
    return this.vehicles.find(v => v.id === id) || null;
  }

  getPiloted() {
    if (!this.pilotedId) return null;
    const v = this.getById(this.pilotedId);
    if (!v) this.pilotedId = null;
    return v;
  }

  findNearest(pos, dim = 'overworld', maxDist = 4.2) {
    if (!pos) return null;
    let best = null, bestD = maxDist;
    for (const v of this.vehicles) {
      if (v.dim !== dim) continue;
      const d = Math.hypot(v.x - pos.x, v.y - pos.y, v.z - pos.z);
      if (d <= bestD) { best = v; bestD = d; }
    }
    return best;
  }

  board(vehicleId) {
    const v = this.getById(vehicleId);
    if (!v) return null;
    this.pilotedId = v.id;
    return v;
  }

  dismount(player = null, world = null) {
    const v = this.getPiloted();
    this.pilotedId = null;
    if (v && player?.pos) {
      let tx = v.x, ty = v.y + 0.55, tz = v.z;
      if (world && typeof world.get === 'function') {
        const bx = Math.floor(tx), bz = Math.floor(tz);
        if (isSolid(world.get(bx, Math.floor(ty + 1.15), bz))) {
          const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (const [ox, oz] of offsets) {
            const nx = bx + ox, nz = bz + oz;
            if (!isSolid(world.get(nx, Math.floor(ty), nz)) && !isSolid(world.get(nx, Math.floor(ty + 1.15), nz))) {
              tx = nx + 0.5;
              tz = nz + 0.5;
              break;
            }
          }
        }
      }
      player.pos.x = tx;
      player.pos.y = ty;
      player.pos.z = tz;
      player.vy = 0;
      player.fallStartY = player.pos.y;
    }
    return Boolean(v);
  }

  packVehicle(vehicleId) {
    const idx = this.vehicles.findIndex(v => v.id === vehicleId);
    if (idx < 0) return null;
    const v = this.vehicles[idx];
    if (this.pilotedId === v.id) this.pilotedId = null;
    this.vehicles.splice(idx, 1);
    const def = VEHICLE_DEFS[v.kind];
    return { itemId: def?.itemId || 1137, cargo: v.cargo.filter(Boolean), x: v.x, y: v.y, z: v.z };
  }

  step(world, dt, activeDim, player = null, keys = null, speedMult = 1.0) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    if (safeDt <= 0) return;

    for (const v of this.vehicles) {
      if (v.dim !== activeDim) continue;
      const def = VEHICLE_DEFS[v.kind];
      const isPiloted = v.id === this.pilotedId && Boolean(player);

      if (!def.flying) {
        // 帆船水面浮力
        const bx = Math.floor(v.x), bz = Math.floor(v.z);
        let waterY = null;
        if (world && typeof world.get === 'function') {
          for (let wy = Math.min(HEIGHT - 1, Math.floor(v.y + 2)); wy >= Math.max(0, Math.floor(v.y - 3)); wy--) {
            const b = world.get(bx, wy, bz);
            if (b === B.Water || b === B.HotSpring) {
              waterY = wy;
              break;
            }
          }
        }
        if (waterY !== null) {
          const targetY = waterY + 0.55;
          v.y += (targetY - v.y) * Math.min(1, safeDt * 8);
          v.vy = 0;
        } else if (world && !isSolid(world.get(bx, Math.floor(v.y - 0.15), bz))) {
          v.vy = Math.max(-14, v.vy - 18 * safeDt);
          v.y += v.vy * safeDt;
        } else {
          v.vy = 0;
        }
        if (v.y < -12) {
          v.y = -12;
          v.vy = 0;
          if (isPiloted) {
            this.pilotedId = null;
            player.pos.y = v.y + 0.55;
            player.vy = 0;
            player.fallStartY = player.pos.y;
          }
        }
      }

      if (isPiloted && keys) {
        const steer = (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);
        const throttle = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
        v.yaw += steer * 2.0 * safeDt;
        const maxSpd = def.maxSpeed * Math.max(0.5, speedMult);
        const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
        if (throttle !== 0) {
          const accel = def.flying ? 18 : 14;
          v.vx += fx * throttle * accel * safeDt;
          v.vz += fz * throttle * accel * safeDt;
        } else {
          const drag = Math.max(0, 1 - (def.flying ? 3.2 : 2.6) * safeDt);
          v.vx *= drag;
          v.vz *= drag;
        }
        const hSpd = Math.hypot(v.vx, v.vz);
        if (hSpd > maxSpd) {
          v.vx = (v.vx / hSpd) * maxSpd;
          v.vz = (v.vz / hSpd) * maxSpd;
        }
        if (def.flying) {
          const lift = (keys.has('Space') ? 1 : 0) - ((keys.has('ShiftLeft') || keys.has('KeyC')) ? 1 : 0);
          v.vy += (lift * 8.5 - v.vy) * Math.min(1, safeDt * 5);
        }
      } else {
        const drag = Math.max(0, 1 - 4.0 * safeDt);
        v.vx *= drag;
        v.vz *= drag;
        if (def.flying) v.vy *= drag;
      }

      const nx = v.x + v.vx * safeDt;
      const ny = v.y + v.vy * safeDt;
      const nz = v.z + v.vz * safeDt;
      if (!world || !isSolid(world.get(Math.floor(nx), Math.floor(v.y + 0.5), Math.floor(v.z)))) v.x = nx;
      else v.vx *= -0.25;
      if (!world || !isSolid(world.get(Math.floor(v.x), Math.floor(v.y + 0.5), Math.floor(nz)))) v.z = nz;
      else v.vz *= -0.25;
      if (def.flying && (!world || (!isSolid(world.get(Math.floor(v.x), Math.floor(ny + 0.2), Math.floor(v.z))) && !isSolid(world.get(Math.floor(v.x), Math.floor(ny + 2.2), Math.floor(v.z)))))) {
        v.y = Math.max(2, Math.min(HEIGHT - 4, ny));
      }

      if (isPiloted && v.id === this.pilotedId) {
        player.pos.x = v.x;
        player.pos.y = v.y + (def.flying ? 0.55 : 0.42);
        player.pos.z = v.z;
        player.vx = v.vx;
        player.vy = 0;
        player.vz = v.vz;
        player.fallStartY = player.pos.y;
        player.grounded = true;
      }
    }
  }

  buildGeometry(activeDim = 'overworld', clock = 0) {
    const pos = [];
    const col = [];
    for (const v of this.vehicles) {
      if (v.dim !== activeDim) continue;
      const bob = Math.sin(clock * 2.4 + v.x * 0.5) * 0.06;
      const y = v.y + bob;
      if (v.kind === 'sailboat') {
        const wood = [0.64, 0.42, 0.22];
        const dark = [0.42, 0.26, 0.14];
        const sail = [0.95, 0.92, 0.84];
        pushRotBox(pos, col, v.x, y + 0.18, v.z, v.yaw, 0, 0, 0, 0.78, 0.20, 1.35, wood);
        pushRotBox(pos, col, v.x, y + 0.42, v.z, v.yaw, -0.72, 0, 0, 0.10, 0.18, 1.32, dark);
        pushRotBox(pos, col, v.x, y + 0.42, v.z, v.yaw, 0.72, 0, 0, 0.10, 0.18, 1.32, dark);
        pushRotBox(pos, col, v.x, y + 0.42, v.z, v.yaw, 0, 0, -1.30, 0.68, 0.20, 0.18, dark);
        pushRotBox(pos, col, v.x, y + 0.42, v.z, v.yaw, 0, 0, 1.28, 0.70, 0.20, 0.12, dark);
        // 桅杆與揚帆
        pushRotBox(pos, col, v.x, y + 1.55, v.z, v.yaw, 0, 0, -0.25, 0.09, 1.35, 0.09, dark);
        pushRotBox(pos, col, v.x, y + 1.80, v.z, v.yaw, 0, 0, -0.38, 0.95, 0.72, 0.07, sail);
      } else {
        const hull = [0.56, 0.38, 0.24];
        const trim = [0.90, 0.74, 0.36];
        const crystal = [0.46, 0.96, 0.96];
        const balloon = [0.84, 0.90, 0.94];
        // 船艙與雙側浮筒
        pushRotBox(pos, col, v.x, y + 0.25, v.z, v.yaw, 0, 0, 0, 0.92, 0.28, 1.65, hull);
        pushRotBox(pos, col, v.x, y + 0.48, v.z, v.yaw, -1.25, 0, 0, 0.26, 0.22, 1.35, trim);
        pushRotBox(pos, col, v.x, y + 0.48, v.z, v.yaw, 1.25, 0, 0, 0.26, 0.22, 1.35, trim);
        // 共鳴浮力核心
        pushRotBox(pos, col, v.x, y + 0.65, v.z, v.yaw, 0, 0, 1.55, 0.32, 0.32, 0.32, crystal);
        // 頂部飛艇氣囊與旋轉槳葉
        pushRotBox(pos, col, v.x, y + 2.45, v.z, v.yaw, 0, 0, 0, 1.12, 0.78, 2.05, balloon);
        pushRotBox(pos, col, v.x, y + 2.45, v.z, v.yaw, 0, 0, 0, 1.16, 0.14, 2.08, trim);
        pushRotBox(pos, col, v.x, y + 1.50, v.z, v.yaw, -0.82, 0, 0, 0.06, 0.85, 0.06, hull);
        pushRotBox(pos, col, v.x, y + 1.50, v.z, v.yaw, 0.82, 0, 0, 0.06, 0.85, 0.06, hull);
        const spinYaw = clock * 9.0;
        pushRotBox(pos, col, v.x, y + 3.38, v.z, spinYaw, 0, 0, 0, 1.45, 0.05, 0.14, trim);
      }
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }

  toJSON() {
    return this.vehicles.map(v => ({
      id: v.id,
      kind: v.kind,
      dim: v.dim,
      x: v.x,
      y: v.y,
      z: v.z,
      yaw: v.yaw,
      cargo: Array.isArray(v.cargo) ? v.cargo.slice(0, VEHICLE_DEFS[v.kind]?.cargoSize || 9) : [],
    }));
  }

  fromJSON(arr) {
    this.clear();
    if (!Array.isArray(arr)) return;
    for (const raw of arr.slice(0, 24)) {
      const def = raw && VEHICLE_DEFS[raw.kind];
      if (!def || !Number.isFinite(raw.x) || !Number.isFinite(raw.z)) continue;
      const cargo = Array(def.cargoSize).fill(null);
      if (Array.isArray(raw.cargo)) {
        for (let i = 0; i < def.cargoSize && i < raw.cargo.length; i++) cargo[i] = raw.cargo[i] || null;
      }
      this.vehicles.push({
        id: String(raw.id || `veh_${this.vehicles.length}`),
        kind: def.kind,
        dim: typeof raw.dim === 'string' && raw.dim ? raw.dim : 'overworld',
        x: Number(raw.x),
        y: Number.isFinite(raw.y) ? Number(raw.y) : SEA + 1,
        z: Number(raw.z),
        yaw: Number.isFinite(raw.yaw) ? Number(raw.yaw) : 0,
        vx: 0,
        vy: 0,
        vz: 0,
        cargo,
      });
    }
  }
}
