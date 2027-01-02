// 3D 物理掉落物、拋射物與 Phase 19 生物系統（12 動物／11 敵怪／馴服騎乘／鞍袋／批次幾何；純邏輯，不碰 DOM；絕不 import bosses.js）。
import { B, SIZE, HEIGHT, chunkCoord } from './constants.js';
import { blockTile, isSolid } from './blocks.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { addItem } from './inventory.js';
import { entryMaxStack, itemOf } from './items.js';
import { ray } from './physics.js';
import { isNonCubeBlockDrop, getItemVoxelBoxes, pushVoxelBoxes } from './itemModels.js';
import { unpackSky, unpackR, unpackG, unpackB } from './lighting.js';
import { sampleAnimationPose, appendRigGeometry } from './models.js';
import { stepMobAI } from './ai.js';
import { biomeAt } from './worldgen.js';
import { WORLD_DIFFICULTIES } from './combat.js';

function hexToRgb(hex) {
  if (typeof hex !== 'string' || hex[0] !== '#') return null;
  const h = hex.length === 4
    ? `${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex.slice(1, 7);
  const n = parseInt(h, 16);
  if (!Number.isFinite(n)) return null;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function dropFaceColors(id, tilePalette = null) {
  const it = itemOf(id);
  if (it) {
    const c = hexToRgb(it.color) || [0.7, 0.9, 0.85];
    return { top: c, bottom: c, side: c };
  }
  const pal = Array.isArray(tilePalette) && tilePalette.length > 0 ? tilePalette : DEFAULT_TILES_RGB;
  const toRgb = (tIdx) => {
    const c = pal[tIdx] || DEFAULT_TILES_RGB[tIdx] || DEFAULT_TILES_RGB[0];
    return [c[0] / 255, c[1] / 255, c[2] / 255];
  };
  return {
    top: toRgb(blockTile(id, 2)),
    bottom: toRgb(blockTile(id, 3)),
    side: toRgb(blockTile(id, 0)),
  };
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

function pushRotatedBox(pos, col, cx, cy, cz, hx, hy, hz, ang, faceRgbs) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const isArr = Array.isArray(faceRgbs);
  for (let f = 0; f < 6; f++) {
    const shade = DROP_FACE_SHADE[f];
    const rgb = isArr ? faceRgbs : (f === 2 ? faceRgbs.top : f === 3 ? faceRgbs.bottom : faceRgbs.side);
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

  spawnDrop(id, count, x, y, z, meta = null, opts = null) {
    if (!id || count <= 0) return false;
    const lim = entryMaxStack(id);
    const noMerge = Boolean(opts?.noImmediateMerge);
    if (!noMerge && lim > 1 && !meta?.affixes?.length && typeof meta?.dur !== 'number') {
      for (const d of this.drops) {
        if ((d.pickupDelay ?? 0.65) > 0.65) continue;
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
    const vx = Number.isFinite(opts?.vx) ? opts.vx : Math.sin(x * 13.7 + y * 5.3 + salt) * 0.9;
    const vy = Number.isFinite(opts?.vy) ? opts.vy : 2.8;
    const vz = Number.isFinite(opts?.vz) ? opts.vz : Math.cos(z * 11.1 - y * 7.1 + salt) * 0.9;
    const pickupDelay = Number.isFinite(opts?.pickupDelay) ? Math.max(0, opts.pickupDelay) : 0.65;
    this.drops.push({
      id,
      count,
      meta: meta ? { ...meta } : null,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      age: 0,
      pickupDelay,
      bounced: false,
    });
    return true;
  }

  throwDrop(world, id, count, eyePos, dir, meta = null, opts = null) {
    if (!id || count <= 0 || !eyePos) return false;
    const rawDx = Number(dir?.x) || 0;
    const rawDy = Number(dir?.y) || 0;
    const rawDz = Number(dir?.z) || 0;
    const len = Math.hypot(rawDx, rawDy, rawDz);
    const dx = len > 1e-4 ? rawDx / len : 0;
    const dy = len > 1e-4 ? rawDy / len : 0;
    const dz = len > 1e-4 ? rawDz / len : -1;

    let sx = eyePos.x + dx * 0.55;
    let sy = eyePos.y - 0.18 + dy * 0.30;
    let sz = eyePos.z + dz * 0.55;
    if (world && typeof world.get === 'function' && isSolid(world.get(Math.floor(sx), Math.floor(sy), Math.floor(sz)))) {
      sx = eyePos.x;
      sy = eyePos.y - 0.22;
      sz = eyePos.z;
    }

    const speed = Number.isFinite(opts?.speed) ? opts.speed : 5.6;
    const vx = dx * speed;
    const vz = dz * speed;
    const vy = Math.max(1.5, dy * 5.0 + 2.0);
    const pickupDelay = Number.isFinite(opts?.pickupDelay) ? Math.max(0, opts.pickupDelay) : 1.65;
    return this.spawnDrop(id, count, sx, sy, sz, meta, {
      vx,
      vy,
      vz,
      pickupDelay,
      noImmediateMerge: true,
    });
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

      const pickupDelay = Number.isFinite(d.pickupDelay) ? d.pickupDelay : 0.65;
      if (playerPos && d.age > pickupDelay) {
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
      if (options?.onProjectileStep?.(p, safeDt)) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (hit && isSolid(hit.block)) {
        if (p.kind === 'flare') {
          options?.onFlareLand?.(hit.prev, hit);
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

  buildGeometry(opts = null) {
    if (!this.drops.length && !this.projectiles.length) {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    const skipTexturedBlocks = Boolean(opts?.skipTexturedBlocks);
    const tilePalette = opts?.tilePalette ?? null;
    const pos = [], col = [];
    for (const d of this.drops) {
      const nonCube = d.id < 1000 && isNonCubeBlockDrop(d.id);
      if (skipTexturedBlocks && d.id < 1000 && !nonCube) continue;
      const ang = this.clock * 2.2 + d.id * 0.7;
      const bob = Math.sin(this.clock * 3.5 + d.id) * 0.055;
      if (d.id >= 1000 || nonCube) {
        const it = d.id >= 1000 ? itemOf(d.id) : null;
        const isTall = Boolean(d.id === B.Torch || d.id === B.Lantern || it?.cat === 'weapon' || it?.cat === 'tool');
        const scale = isTall ? 0.38 : 0.32;
        const tiltZ = (it && (it.cat === 'weapon' || it.cat === 'tool') && it.key !== 'HorizonShield' && !it.vehicleKind && !it.cartKind) ? -0.35 : 0;
        const cy = d.y + (isTall ? 0.28 : 0.23) + bob;
        const ct = Math.cos(tiltZ), st = Math.sin(tiltZ);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const boxes = getItemVoxelBoxes(d.id, tilePalette);
        pushVoxelBoxes(pos, col, boxes, (mx, my, mz) => {
          const sx = mx * scale, sy = my * scale, sz = mz * scale;
          const tx = tiltZ ? sx * ct - sy * st : sx;
          const ty = tiltZ ? sx * st + sy * ct : sy;
          return [d.x + tx * ca - sz * sa, cy + ty, d.z + tx * sa + sz * ca];
        });
      } else {
        const faceRgbs = dropFaceColors(d.id, tilePalette);
        pushRotatedBox(pos, col, d.x, d.y + 0.16 + bob, d.z, 0.14, 0.14, 0.14, ang, faceRgbs);
      }
    }
    for (const p of this.projectiles) {
      const h = p.kind === 'flare' ? 0.14 : p.kind === 'frost_orb' ? 0.13 : 0.09;
      const rgb = p.kind === 'flare'
        ? [1.0, 0.88, 0.42]
        : p.kind === 'frost_orb'
          ? [0.62, 0.95, 1.0]
          : p.kind === 'bolt'
            ? [0.42, 0.95, 0.92]
            : [0.88, 0.82, 0.68];
      pos.push(
        p.x - h, p.y, p.z,
        p.x + h, p.y, p.z,
        p.x, p.y + h * 2, p.z,
      );
      for (let v = 0; v < 3; v++) col.push(rgb[0], rgb[1], rgb[2]);
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }

  buildTexturedBlockDrops(world, tilePalette = null) {
    const pos = [], uv = [], col = [], lt = [], idx = [];
    let vertBase = 0;
    const hx = 0.14, hy = 0.14, hz = 0.14;
    for (const d of this.drops) {
      if (d.id >= 1000 || isNonCubeBlockDrop(d.id)) continue;
      const ang = this.clock * 2.2 + d.id * 0.7;
      const bob = Math.sin(this.clock * 3.5 + d.id) * 0.055;
      const cy = d.y + 0.16 + bob;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const packed = world?.getLight
        ? world.getLight(Math.floor(d.x), Math.floor(d.y), Math.floor(d.z))
        : 0xf000;
      const sky = unpackSky(packed) / 15;
      const lr = unpackR(packed) / 15;
      const lg = unpackG(packed) / 15;
      const lb = unpackB(packed) / 15;
      void tilePalette;

      for (let f = 0; f < 6; f++) {
        const tileId = blockTile(d.id, f);
        const shade = DROP_FACE_SHADE[f];
        const face = DROP_FACES[f];
        for (let j = 0; j < 4; j++) {
          const lx = face[j][0] * hx;
          const ly = face[j][1] * hy;
          const lz = face[j][2] * hz;
          pos.push(d.x + lx * ca - lz * sa, cy + ly, d.z + lx * sa + lz * ca);
          const u = (j === 1 || j === 2) ? 1 : 0;
          const vv = j >= 2 ? 1 : 0;
          uv.push(tileId, (u ? 1 : 0) | (vv ? 2 : 0));
          col.push(shade, shade, shade);
          lt.push(sky, lr, lg, lb);
        }
        idx.push(vertBase, vertBase + 1, vertBase + 2, vertBase, vertBase + 2, vertBase + 3);
        vertBase += 4;
      }
    }
    return {
      positions: new Float32Array(pos),
      uv: new Float32Array(uv),
      colors: new Float32Array(col),
      light: new Float32Array(lt),
      indices: new Uint16Array(idx),
    };
  }
}

export const MAX_PERSISTED_MOBS_PER_CHUNK = 8;

export const MOB_DEFS = Object.freeze({
  // ---- 12 類原創動物 ----
  stag: Object.freeze({
    id: 'stag', rigId: 'quadruped', hostile: false, dim: 'overworld',
    biomes: ['plains', 'forest', 'birch_forest'],
    hp: 18, speed: 3.2, scale: 1.0,
    preferredFood: [B.WildFlower, B.Leaves],
    drops: [[1081, 2], [1011, 1]],
    palette: { body: [0.58, 0.40, 0.26], head: [0.64, 0.46, 0.30], limb: [0.46, 0.30, 0.20], accent: [0.86, 0.80, 0.66], eye: [0.96, 0.96, 0.94], pupil: [0.08, 0.06, 0.05], snout: [0.44, 0.30, 0.20], belly: [0.90, 0.86, 0.78] },
  }),
  fox: Object.freeze({
    id: 'fox', rigId: 'quadruped', hostile: false, dim: 'overworld',
    biomes: ['taiga', 'cherry_grove'],
    hp: 12, speed: 3.8, scale: 0.68,
    preferredFood: [1014, 1081],
    drops: [[1011, 1]],
    palette: { body: [0.92, 0.94, 0.96], head: [0.95, 0.96, 0.98], limb: [0.76, 0.80, 0.85], accent: [0.88, 0.54, 0.32], eye: [0.98, 0.96, 0.88], pupil: [0.08, 0.09, 0.12], snout: [0.84, 0.76, 0.72], belly: [0.98, 0.98, 1.0] },
  }),
  frog: Object.freeze({
    id: 'frog', rigId: 'frog', hostile: false, dim: 'overworld',
    biomes: ['jungle', 'swamp', 'luminescent_mycelia'],
    hp: 8, speed: 2.6, scale: 0.72,
    preferredFood: [B.WildFlower, 1010],
    drops: [[1107, 1], [1006, 1]],
    palette: { body: [0.28, 0.72, 0.44], head: [0.36, 0.82, 0.52], limb: [0.22, 0.58, 0.36], eye: [0.64, 0.98, 0.88], pupil: [0.06, 0.08, 0.10], snout: [0.32, 0.76, 0.48], belly: [0.84, 0.94, 0.72] },
  }),
  capybara: Object.freeze({
    id: 'capybara', rigId: 'quadruped', hostile: false, dim: 'overworld',
    biomes: ['swamp', 'crimson_bamboo'],
    hp: 16, speed: 2.2, scale: 0.82,
    preferredFood: [B.WildFlower, B.CrimsonLeaves],
    drops: [[1105, 1], [1011, 1]],
    palette: { body: [0.54, 0.38, 0.25], head: [0.58, 0.42, 0.28], limb: [0.42, 0.29, 0.19], accent: [0.40, 0.28, 0.20], eye: [0.90, 0.88, 0.84], pupil: [0.06, 0.05, 0.05], snout: [0.46, 0.32, 0.22], belly: [0.68, 0.54, 0.38] },
  }),
  camel: Object.freeze({
    id: 'camel', rigId: 'quadruped', hostile: false, dim: 'overworld',
    biomes: ['desert', 'savanna', 'badlands'],
    hp: 24, speed: 4.8, scale: 1.18,
    tameable: true, rideable: true, saddlebagSize: 18,
    preferredFood: [B.Cactus, 1010],
    drops: [[1105, 2], [1011, 2]],
    palette: { body: [0.78, 0.64, 0.42], head: [0.82, 0.68, 0.46], limb: [0.68, 0.54, 0.34], accent: [0.48, 0.40, 0.32], eye: [0.95, 0.94, 0.90], pupil: [0.08, 0.06, 0.05], snout: [0.72, 0.58, 0.38], belly: [0.88, 0.78, 0.58] },
  }),
  jellyfish: Object.freeze({
    id: 'jellyfish', rigId: 'aquatic', hostile: false, dim: 'overworld',
    biomes: ['ocean', 'deep_ocean', 'sunken_ruins'], aquatic: true,
    hp: 8, speed: 1.6, scale: 0.78,
    preferredFood: [1014],
    drops: [[1006, 1]],
    palette: { body: [0.48, 0.88, 0.96], head: [0.62, 0.95, 1.0], accent: [0.76, 0.58, 0.96], eye: [0.84, 0.98, 1.0], pupil: [0.18, 0.42, 0.68], snout: [0.58, 0.92, 0.98], belly: [0.72, 0.94, 0.98] },
  }),
  whale: Object.freeze({
    id: 'whale', rigId: 'aquatic', hostile: false, dim: 'overworld',
    biomes: ['deep_ocean'], aquatic: true,
    hp: 44, speed: 2.1, scale: 2.1,
    preferredFood: [1014],
    drops: [[1014, 4]],
    palette: { body: [0.22, 0.36, 0.52], head: [0.26, 0.40, 0.56], accent: [0.74, 0.84, 0.92], eye: [0.92, 0.96, 1.0], pupil: [0.06, 0.10, 0.16], snout: [0.28, 0.44, 0.60], belly: [0.74, 0.84, 0.92] },
  }),
  skywing: Object.freeze({
    id: 'skywing', rigId: 'wing_quadruped', hostile: false, dim: 'aetheris',
    biomes: ['wind_spires'],
    hp: 24, speed: 6.2, scale: 1.12,
    tameable: true, rideable: true, glideMount: true,
    preferredFood: [B.SkyBlossom, 1013],
    drops: [[1103, 1], [1013, 1]],
    palette: { body: [0.88, 0.95, 0.96], head: [0.94, 0.98, 1.0], limb: [0.72, 0.86, 0.90], accent: [0.54, 0.92, 0.88], eye: [0.96, 0.98, 1.0], pupil: [0.08, 0.14, 0.24], snout: [0.82, 0.90, 0.94], belly: [0.95, 0.99, 1.0] },
  }),
  amber_beetle: Object.freeze({
    id: 'amber_beetle', rigId: 'beetle', hostile: false, dim: 'overworld',
    biomes: ['amber_canopy'],
    hp: 12, speed: 2.4, scale: 0.85,
    preferredFood: [B.AmberBlock, B.WildFlower],
    drops: [[B.AmberBlock, 1]],
    palette: { body: [0.84, 0.54, 0.18], head: [0.46, 0.28, 0.14], limb: [0.36, 0.22, 0.12], accent: [0.96, 0.72, 0.22], eye: [0.98, 0.86, 0.34], pupil: [0.10, 0.07, 0.05], snout: [0.52, 0.32, 0.16], belly: [0.64, 0.42, 0.18] },
  }),
  cloud_manta: Object.freeze({
    id: 'cloud_manta', rigId: 'avian', hostile: false, dim: 'aetheris',
    biomes: ['wind_spires'], flying: true,
    hp: 16, speed: 4.5, scale: 1.25,
    preferredFood: [B.SkyBlossom],
    drops: [[1010, 2]],
    palette: { body: [0.78, 0.90, 0.96], head: [0.86, 0.95, 0.98], accent: [0.58, 0.88, 0.94], limb: [0.64, 0.78, 0.86], eye: [0.96, 0.99, 1.0], pupil: [0.10, 0.18, 0.28], snout: [0.90, 0.96, 0.98], belly: [0.92, 0.97, 0.99] },
  }),
  magma_strider: Object.freeze({
    id: 'magma_strider', rigId: 'beetle', hostile: false, dim: 'pyroclasm',
    biomes: ['badlands'], lavaSafe: true,
    hp: 24, speed: 4.6, scale: 1.15,
    tameable: true, rideable: true,
    preferredFood: [1002, B.GlowCrystal],
    drops: [[1002, 2]],
    palette: { body: [0.56, 0.24, 0.22], head: [0.86, 0.42, 0.20], limb: [0.32, 0.22, 0.24], accent: [0.98, 0.52, 0.16], eye: [1.0, 0.82, 0.28], pupil: [0.18, 0.06, 0.04], snout: [0.78, 0.36, 0.18], belly: [0.46, 0.18, 0.18] },
  }),
  star_moth: Object.freeze({
    id: 'star_moth', rigId: 'avian', hostile: false, dim: 'astral_rift',
    biomes: ['luminescent_mycelia'], flying: true,
    hp: 12, speed: 4.0, scale: 0.95,
    preferredFood: [1013, B.GlowCrystal],
    drops: [[1013, 1]],
    palette: { body: [0.64, 0.52, 0.88], head: [0.82, 0.72, 0.98], accent: [0.56, 0.94, 0.92], limb: [0.48, 0.38, 0.72], eye: [0.94, 0.98, 1.0], pupil: [0.14, 0.10, 0.24], snout: [0.76, 0.68, 0.92], belly: [0.88, 0.84, 0.98] },
  }),

  // ---- 11 類敵對怪物 ----
  crystal_golem: Object.freeze({
    id: 'crystal_golem', rigId: 'golem', hostile: true, dim: 'overworld',
    darkSpawn: true, maxY: 42,
    hp: 38, damage: 7, speed: 2.2, scale: 1.15, aggroRange: 14, attackRange: 2.4,
    drops: [[1006, 2], [B.GlowCrystal, 1]],
    palette: { body: [0.34, 0.40, 0.46], head: [0.40, 0.46, 0.52], limb: [0.28, 0.34, 0.40], accent: [0.46, 0.96, 0.88], eye: [0.56, 1.0, 0.92], pupil: [0.94, 1.0, 1.0], snout: [0.32, 0.38, 0.44], belly: [0.28, 0.34, 0.40] },
  }),
  umbra_stalker: Object.freeze({
    id: 'umbra_stalker', rigId: 'humanoid', hostile: true, dim: 'overworld',
    darkSpawn: true,
    hp: 20, damage: 4, speed: 2.7, scale: 1.0, aggroRange: 18, attackRange: 2.1,
    drops: [[1013, 1]],
    palette: { body: [0.14, 0.14, 0.22], head: [0.18, 0.16, 0.28], limb: [0.10, 0.10, 0.18], accent: [0.30, 0.22, 0.44], eye: [0.96, 0.36, 0.68], pupil: [0.18, 0.04, 0.12], snout: [0.24, 0.20, 0.34], belly: [0.22, 0.18, 0.32] },
  }),
  dune_scarab: Object.freeze({
    id: 'dune_scarab', rigId: 'beetle', hostile: true, dim: 'overworld',
    biomes: ['desert', 'badlands', 'glass_salt_flats'],
    hp: 18, damage: 4, speed: 3.0, scale: 0.9, aggroRange: 14, attackRange: 2.0,
    drops: [[1011, 1]],
    palette: { body: [0.76, 0.58, 0.30], head: [0.54, 0.36, 0.18], limb: [0.42, 0.28, 0.16], accent: [0.92, 0.76, 0.30], eye: [0.96, 0.72, 0.24], pupil: [0.08, 0.06, 0.04], snout: [0.48, 0.32, 0.16], belly: [0.64, 0.46, 0.24] },
  }),
  abyssal_wisp: Object.freeze({
    id: 'abyssal_wisp', rigId: 'aquatic', hostile: true, dim: 'overworld',
    biomes: ['deep_ocean', 'sunken_ruins'], aquatic: true, attackType: 'ranged',
    hp: 20, damage: 4, speed: 2.8, scale: 0.9, aggroRange: 16, kiteMin: 4.5, kiteMax: 10,
    drops: [[1006, 1]],
    palette: { body: [0.16, 0.42, 0.64], head: [0.24, 0.62, 0.82], accent: [0.54, 0.96, 0.92], eye: [0.74, 1.0, 0.96], pupil: [0.08, 0.22, 0.34], snout: [0.30, 0.68, 0.86], belly: [0.34, 0.74, 0.88] },
  }),
  spore_stalker: Object.freeze({
    id: 'spore_stalker', rigId: 'humanoid', hostile: true, dim: 'overworld',
    biomes: ['luminescent_mycelia', 'swamp'], darkSpawn: true,
    hp: 22, damage: 4, speed: 2.6, scale: 0.95, aggroRange: 15, attackRange: 2.1,
    drops: [[B.StarShroomCap, 1]],
    palette: { body: [0.36, 0.34, 0.58], head: [0.56, 0.42, 0.78], limb: [0.30, 0.28, 0.46], accent: [0.72, 0.96, 0.88], eye: [0.82, 1.0, 0.94], pupil: [0.12, 0.18, 0.24], snout: [0.46, 0.38, 0.64], belly: [0.48, 0.44, 0.72] },
  }),
  gale_elemental: Object.freeze({
    id: 'gale_elemental', rigId: 'avian', hostile: true, dim: 'aetheris',
    flying: true, attackType: 'ranged',
    hp: 24, damage: 5, speed: 3.4, scale: 1.05, aggroRange: 18, kiteMin: 5.0, kiteMax: 11,
    drops: [[1013, 1]],
    palette: { body: [0.64, 0.92, 0.94], head: [0.84, 0.98, 1.0], accent: [0.42, 0.86, 0.92], limb: [0.52, 0.82, 0.88], eye: [0.96, 1.0, 1.0], pupil: [0.12, 0.32, 0.44], snout: [0.76, 0.96, 0.98], belly: [0.88, 0.98, 1.0] },
  }),
  aether_seraph: Object.freeze({
    id: 'aether_seraph', rigId: 'weaver', hostile: true, dim: 'aetheris',
    flying: true, attackType: 'ranged',
    hp: 30, damage: 6, speed: 3.3, scale: 0.95, aggroRange: 20, kiteMin: 6.0, kiteMax: 12,
    drops: [[1017, 1]],
    palette: { body: [0.82, 0.88, 0.94], head: [0.96, 0.94, 0.82], limb: [0.66, 0.76, 0.88], accent: [0.92, 0.80, 0.42], eye: [0.98, 0.94, 0.68], pupil: [0.20, 0.16, 0.34], snout: [0.90, 0.88, 0.78], belly: [0.88, 0.92, 0.96] },
  }),
  pyrite_sentinel: Object.freeze({
    id: 'pyrite_sentinel', rigId: 'golem', hostile: true, dim: 'pyroclasm',
    lavaSafe: true,
    hp: 36, damage: 7, speed: 2.4, scale: 1.05, aggroRange: 16, attackRange: 2.4,
    drops: [[1018, 1]],
    palette: { body: [0.32, 0.24, 0.24], head: [0.44, 0.28, 0.24], limb: [0.24, 0.18, 0.20], accent: [0.96, 0.56, 0.20], eye: [1.0, 0.72, 0.24], pupil: [1.0, 0.96, 0.72], snout: [0.38, 0.24, 0.22], belly: [0.28, 0.20, 0.20] },
  }),
  magma_hound: Object.freeze({
    id: 'magma_hound', rigId: 'quadruped', hostile: true, dim: 'pyroclasm',
    lavaSafe: true,
    hp: 22, damage: 5, speed: 3.2, scale: 0.85, aggroRange: 18, attackRange: 2.0,
    drops: [[1002, 2]],
    palette: { body: [0.46, 0.18, 0.14], head: [0.68, 0.24, 0.14], limb: [0.32, 0.14, 0.14], accent: [0.98, 0.62, 0.18], eye: [1.0, 0.76, 0.22], pupil: [0.20, 0.04, 0.02], snout: [0.52, 0.20, 0.14], belly: [0.82, 0.36, 0.16] },
  }),
  astral_shade: Object.freeze({
    id: 'astral_shade', rigId: 'humanoid', hostile: true, dim: 'astral_rift',
    darkSpawn: true,
    hp: 28, damage: 5, speed: 3.1, scale: 1.02, aggroRange: 20, attackRange: 2.2,
    drops: [[1013, 2]],
    palette: { body: [0.24, 0.22, 0.44], head: [0.38, 0.34, 0.66], limb: [0.18, 0.16, 0.36], accent: [0.68, 0.54, 0.96], eye: [0.74, 0.88, 1.0], pupil: [0.12, 0.10, 0.28], snout: [0.32, 0.28, 0.56], belly: [0.34, 0.30, 0.58] },
  }),
  void_leech: Object.freeze({
    id: 'void_leech', rigId: 'beetle', hostile: true, dim: 'astral_rift',
    flying: true, darkSpawn: true,
    hp: 18, damage: 4, speed: 3.1, scale: 0.88, aggroRange: 18, attackRange: 1.9,
    drops: [[1019, 1]],
    palette: { body: [0.32, 0.20, 0.48], head: [0.46, 0.28, 0.68], limb: [0.22, 0.14, 0.34], accent: [0.82, 0.48, 1.0], eye: [0.88, 0.58, 1.0], pupil: [0.10, 0.04, 0.16], snout: [0.38, 0.22, 0.56], belly: [0.44, 0.28, 0.64] },
  }),
  // ---- v3.6.0 異界生態擴充（+6 生物，共 29 種） ----
  cloud_deer: Object.freeze({
    id: 'cloud_deer', rigId: 'quadruped', hostile: false, dim: 'aetheris',
    biomes: ['wind_spires'],
    hp: 20, speed: 4.2, scale: 1.05,
    tameable: true,
    preferredFood: [B.SkyBlossom, 1013],
    drops: [[1013, 1], [B.SkyBlossom, 1]],
    palette: { body: [0.84, 0.94, 0.98], head: [0.92, 0.98, 1.0], limb: [0.68, 0.82, 0.90], accent: [0.56, 0.96, 0.92], eye: [0.98, 0.90, 0.56], pupil: [0.10, 0.18, 0.28], snout: [0.78, 0.88, 0.94], belly: [0.96, 0.99, 1.0] },
  }),
  zephyr_sprite: Object.freeze({
    id: 'zephyr_sprite', rigId: 'avian', hostile: false, dim: 'aetheris',
    biomes: ['wind_spires'], flying: true,
    hp: 14, speed: 4.6, scale: 0.78,
    preferredFood: [B.SkyBlossom],
    drops: [[1006, 1], [1013, 1]],
    palette: { body: [0.64, 0.96, 0.92], head: [0.92, 1.0, 0.96], limb: [0.52, 0.84, 0.82], accent: [0.98, 0.92, 0.54], eye: [1.0, 0.96, 0.72], pupil: [0.10, 0.26, 0.30], snout: [0.96, 0.86, 0.48], belly: [0.92, 1.0, 0.98] },
  }),
  ember_salamander: Object.freeze({
    id: 'ember_salamander', rigId: 'frog', hostile: false, dim: 'pyroclasm',
    biomes: ['badlands'], lavaSafe: true,
    hp: 14, speed: 2.8, scale: 0.85,
    preferredFood: [1002, B.AmberBlock],
    drops: [[B.AmberBlock, 1], [1002, 1]],
    palette: { body: [0.72, 0.28, 0.16], head: [0.88, 0.42, 0.18], limb: [0.46, 0.18, 0.14], accent: [1.0, 0.72, 0.24], eye: [1.0, 0.88, 0.34], pupil: [0.18, 0.05, 0.03], snout: [0.82, 0.36, 0.16], belly: [0.98, 0.66, 0.28] },
  }),
  cinder_wraith: Object.freeze({
    id: 'cinder_wraith', rigId: 'weaver', hostile: true, dim: 'pyroclasm',
    flying: true, lavaSafe: true, attackType: 'ranged',
    hp: 26, damage: 6, speed: 3.3, scale: 0.96, aggroRange: 19, kiteMin: 5.5, kiteMax: 11.5,
    drops: [[1018, 1], [1013, 1]],
    palette: { body: [0.30, 0.12, 0.12], head: [0.52, 0.18, 0.14], limb: [0.22, 0.10, 0.10], accent: [1.0, 0.56, 0.16], eye: [1.0, 0.88, 0.36], pupil: [0.28, 0.06, 0.04], snout: [0.48, 0.18, 0.14], belly: [0.88, 0.34, 0.12] },
  }),
  nebula_jelly: Object.freeze({
    id: 'nebula_jelly', rigId: 'aquatic', hostile: false, dim: 'astral_rift',
    biomes: ['luminescent_mycelia'], flying: true,
    hp: 16, speed: 2.6, scale: 1.12,
    preferredFood: [B.GlowCrystal, 1013],
    drops: [[1013, 1], [1006, 2]],
    palette: { body: [0.54, 0.38, 0.86], head: [0.68, 0.52, 0.96], limb: [0.38, 0.26, 0.68], accent: [0.76, 0.52, 1.0], eye: [0.52, 0.98, 1.0], pupil: [0.14, 0.10, 0.30], snout: [0.62, 0.46, 0.92], belly: [0.48, 0.90, 0.98] },
  }),
  prism_stalker: Object.freeze({
    id: 'prism_stalker', rigId: 'quadruped', hostile: true, dim: 'astral_rift',
    darkSpawn: true,
    hp: 30, damage: 6, speed: 3.1, scale: 1.02, aggroRange: 18, attackRange: 2.2,
    drops: [[1019, 1], [1013, 1]],
    palette: { body: [0.26, 0.22, 0.46], head: [0.38, 0.32, 0.68], limb: [0.20, 0.16, 0.38], accent: [0.74, 0.50, 1.0], eye: [0.56, 0.98, 1.0], pupil: [0.12, 0.08, 0.26], snout: [0.34, 0.28, 0.58], belly: [0.40, 0.36, 0.72] },
  }),
});

export const ANIMAL_TYPES = Object.freeze(Object.values(MOB_DEFS).filter(d => !d.hostile).map(d => d.id));
export const HOSTILE_TYPES = Object.freeze(Object.values(MOB_DEFS).filter(d => d.hostile).map(d => d.id));

function cloneBagSlots(slots) {
  if (!Array.isArray(slots)) return null;
  return Array.from({ length: 18 }, (_, i) => {
    const s = slots[i];
    return s && s.id && s.count > 0 ? { ...s, affixes: Array.isArray(s.affixes) ? [...s.affixes] : undefined } : null;
  });
}

export function serializeChunkMobs(mobsList, max = MAX_PERSISTED_MOBS_PER_CHUNK) {
  if (!Array.isArray(mobsList) || mobsList.length === 0) return [];
  const priority = (m) => (m.tamed ? 3 : m.name ? 2 : !m.hostile ? 1 : 0);
  const sorted = [...mobsList]
    .filter(m => m && !m.dead && (m.hp ?? 1) > 0 && MOB_DEFS[m.type])
    .sort((a, b) => priority(b) - priority(a));
  return sorted.slice(0, max).map(m => ({
    id: m.id,
    uid: m.uid || `m_${m.type}_${Math.round((Number(m.x) || 0) * 10)}_${Math.round((Number(m.z) || 0) * 10)}_${m.id}`,
    type: m.type,
    x: Number(m.x) || 0,
    y: Number(m.y) || 0,
    z: Number(m.z) || 0,
    yaw: Number(m.yaw) || 0,
    hp: Number(m.hp) || 10,
    maxHp: Number(m.maxHp) || 10,
    tamed: Boolean(m.tamed),
    baby: Boolean(m.baby),
    scale: Number(m.scale) || 1,
    dim: m.dim || 'overworld',
    name: m.name || '',
    saddlebag: cloneBagSlots(m.saddlebag),
  }));
}

export function restoreChunkMobs(mobSystem, records) {
  if (!mobSystem || !Array.isArray(records)) return [];
  const out = [];
  for (const rec of records.slice(0, MAX_PERSISTED_MOBS_PER_CHUNK)) {
    if (!rec || !MOB_DEFS[rec.type]) continue;
    const m = mobSystem.spawnMob(rec.type, { x: rec.x, y: rec.y, z: rec.z }, {
      uid: rec.uid || null,
      yaw: rec.yaw,
      hp: rec.hp,
      tamed: rec.tamed,
      baby: rec.baby,
      scale: rec.scale,
      dim: rec.dim,
      name: rec.name,
      saddlebag: rec.saddlebag,
    });
    if (m) out.push(m);
  }
  return out;
}

export class MobSystem {
  mobs = [];
  floatingEvents = [];
  #nextId = 1;
  clock = 0;
  spawnAcc = 0;
  hostileSpawnAcc = 0;
  maxActiveMobs = 24;

  clear() {
    this.mobs.length = 0;
    this.floatingEvents.length = 0;
  }

  getMobById(id) {
    return this.mobs.find(m => m.id === id) ?? null;
  }

  spawnMob(type, pos = { x: 0, y: 65, z: 0 }, opts = {}) {
    const def = MOB_DEFS[type];
    if (!def) return null;
    const scale = opts.scale ?? (opts.baby ? 0.55 : def.scale);
    const maxHp = def.hp;
    const id = this.#nextId++;
    const mob = {
      id,
      uid: opts.uid || `mob_${Date.now().toString(36)}_${id}_${Math.floor(Math.random() * 1e5).toString(36)}`,
      type: def.id,
      rigId: def.rigId,
      hostile: def.hostile && !opts.tamed,
      dim: opts.dim || def.dim || 'overworld',
      x: Number(pos.x) || 0,
      y: Number(pos.y) || 65,
      z: Number(pos.z) || 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Number(opts.yaw) || 0,
      hp: Math.min(maxHp, Math.max(1, Number(opts.hp ?? maxHp))),
      maxHp,
      damage: def.damage || 0,
      speed: def.speed || 3.0,
      scale,
      height: (def.rigId === 'golem' ? 2.1 : def.rigId === 'frog' ? 0.6 : 1.4) * scale,
      aquatic: Boolean(def.aquatic),
      flying: Boolean(def.flying),
      lavaSafe: Boolean(def.lavaSafe),
      attackType: def.attackType || 'melee',
      aggroRange: def.aggroRange || 16,
      attackRange: def.attackRange || 2.2,
      kiteMin: def.kiteMin || 5.0,
      kiteMax: def.kiteMax || 10.5,
      tamed: Boolean(opts.tamed),
      baby: Boolean(opts.baby),
      name: opts.name || '',
      saddlebag: opts.saddlebag ? cloneBagSlots(opts.saddlebag) : (opts.tamed && def.saddlebagSize ? Array(def.saddlebagSize).fill(null) : null),
      inLove: false,
      breedCooldown: 0,
      state: 'idle',
      stateTimer: 0,
      telegraphProgress: 0,
      attackCooldown: 0,
      hitFlash: 0,
      animPhase: (this.#nextId * 0.7) % 6.28,
      dead: false,
      light: 0,
    };
    this.mobs.push(mob);
    return mob;
  }

  canSpawnHostileAt(world, x, y, z, type, worldTime = 0.75, dim = 'overworld') {
    const def = MOB_DEFS[type];
    if (!def || !def.hostile) return false;
    if (def.dim && def.dim !== dim) return false;
    const bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z);
    if (by < 1 || by >= HEIGHT - 2) return false;
    if (def.maxY !== undefined && by > def.maxY) return false;

    if (def.aquatic) {
      return world.get(bx, by, bz) === B.Water;
    }
    if (!def.flying) {
      const below = world.get(bx, by - 1, bz);
      if (!isSolid(below) && !(def.lavaSafe && below === B.Lava)) return false;
      const bFeet = world.get(bx, by, bz);
      const bHead = world.get(bx, by + 1, bz);
      if (bFeet !== B.Air || bHead !== B.Air) return false;
    } else if (world.get(bx, by, bz) !== B.Air) {
      return false;
    }

    const packed = world.getLight(bx, by, bz);
    const sky = unpackSky(packed);
    const blkMax = Math.max(unpackR(packed), unpackG(packed), unpackB(packed));
    const daylight = (dim === 'overworld' || dim === 'aetheris')
      ? Math.max(0, Math.sin((((worldTime % 1) + 1) % 1) * Math.PI * 2))
      : 0;
    const effLight = Math.max(sky * daylight, blkMax);
    if (def.darkSpawn && effLight > 6) return false;
    return true;
  }

  feedMob(mob, itemId) {
    if (!mob || mob.dead) return false;
    const def = MOB_DEFS[mob.type];
    if (!def || !Array.isArray(def.preferredFood) || !def.preferredFood.includes(itemId)) return false;
    this.spawnHeart(mob.x, mob.y + mob.height + 0.3, mob.z);

    if (def.tameable && !mob.tamed) {
      this.tameMob(mob);
      return true;
    }
    if (mob.baby) {
      mob.scale = Math.min(def.scale, mob.scale + 0.12);
      if (mob.scale >= def.scale * 0.95) {
        mob.baby = false;
        mob.scale = def.scale;
      }
      return true;
    }
    if (mob.breedCooldown > 0) return true;
    mob.inLove = true;
    const mate = this.mobs.find(other =>
      other !== mob &&
      !other.dead &&
      other.type === mob.type &&
      !other.baby &&
      other.inLove &&
      Math.hypot(other.x - mob.x, other.z - mob.z) <= 6.5,
    );
    if (mate) {
      mob.inLove = false;
      mate.inLove = false;
      mob.breedCooldown = 25;
      mate.breedCooldown = 25;
      return this.spawnMob(mob.type, {
        x: (mob.x + mate.x) * 0.5,
        y: Math.max(mob.y, mate.y),
        z: (mob.z + mate.z) * 0.5,
      }, { baby: true, scale: def.scale * 0.55, tamed: mob.tamed || mate.tamed, dim: mob.dim });
    }
    return true;
  }

  tameMob(mob) {
    if (!mob) return false;
    const def = MOB_DEFS[mob.type];
    if (!def) return false;
    mob.tamed = true;
    mob.hostile = false;
    if (def.saddlebagSize && !mob.saddlebag) {
      mob.saddlebag = Array(def.saddlebagSize).fill(null);
    }
    this.spawnHeart(mob.x, mob.y + mob.height + 0.3, mob.z);
    return true;
  }

  equipSaddlebag(mob) {
    if (!mob || mob.dead) return false;
    const def = MOB_DEFS[mob.type];
    if (!def || (!def.saddlebagSize && mob.type !== 'camel')) return false;
    if (!mob.saddlebag) mob.saddlebag = Array(def.saddlebagSize || 18).fill(null);
    return true;
  }

  recallTamed(pos, radius = 48, dim = null) {
    if (!pos) return 0;
    let count = 0;
    for (const m of this.mobs) {
      if (!m || m.dead || !m.tamed) continue;
      if (dim && m.dim !== dim) continue;
      const d = Math.hypot(m.x - pos.x, m.z - pos.z);
      if (d <= radius) {
        const ang = count * 1.4;
        m.x = pos.x + Math.cos(ang) * 2.0;
        m.y = pos.y;
        m.z = pos.z + Math.sin(ang) * 2.0;
        m.vx = 0;
        m.vz = 0;
        count++;
      }
    }
    return count;
  }

  recallTamedMobs(pos, dim, radius = 48) {
    return this.recallTamed(pos, radius, dim);
  }

  clearHostiles() {
    this.mobs = this.mobs.filter(m => !m.hostile);
  }

  clearHostilesNear(pos, radius = 16) {
    if (!pos) return;
    this.mobs = this.mobs.filter(m => !m.hostile || Math.hypot(m.x - pos.x, m.z - pos.z) > radius);
  }

  spawnHeart(x, y, z) {
    this.floatingEvents.push({ x, y, z, vy: 0.9, age: 0, maxLife: 1.1, isHeart: true, color: [1.0, 0.36, 0.56] });
  }

  spawnDamageEvent(evt) {
    if (!evt) return;
    this.floatingEvents.push({
      x: evt.x,
      y: evt.y,
      z: evt.z,
      vy: 1.4,
      age: 0,
      maxLife: 0.75,
      amount: evt.amount,
      color: evt.color || [1.0, 0.35, 0.3],
    });
  }

  damageMob(mob, dmgInfo, knockback = null) {
    if (!mob || mob.dead) return { killed: false, drops: [] };
    const dmg = typeof dmgInfo === 'number' ? dmgInfo : (dmgInfo?.damage ?? 0);
    if (dmg <= 0) return { killed: false, drops: [] };
    mob.hp = Math.max(0, mob.hp - dmg);
    mob.hitFlash = 0.24;
    if (dmgInfo?.stunDuration) mob.stunTimer = Math.max(mob.stunTimer || 0, dmgInfo.stunDuration);
    if (!mob.hostile) mob.fleeTimer = 3.5;
    if (knockback) {
      const kx = knockback.x ?? knockback.kx ?? 0;
      const ky = knockback.y ?? knockback.ky ?? 2.6;
      const kz = knockback.z ?? knockback.kz ?? 0;
      mob.x += kx * 0.04;
      mob.z += kz * 0.04;
      mob.kbVx = (mob.kbVx || 0) * 0.25 + kx * 1.15;
      mob.kbVz = (mob.kbVz || 0) * 0.25 + kz * 1.15;
      if (!mob.aquatic && !mob.flying) {
        mob.kbVy = Math.max(mob.kbVy || 0, Math.min(5.2, ky * 1.15));
      }
    }
    this.spawnDamageEvent({
      x: mob.x,
      y: mob.y + mob.height + 0.35,
      z: mob.z,
      amount: dmg,
      color: dmgInfo?.crit ? [1.0, 0.88, 0.28] : dmgInfo?.weakness ? [0.52, 0.98, 0.92] : [1.0, 0.96, 0.88],
    });
    if (mob.hp <= 0) {
      mob.dead = true;
      mob.state = 'dead';
      const def = MOB_DEFS[mob.type];
      return { killed: true, drops: def?.drops || [] };
    }
    return { killed: false, drops: [] };
  }

  pickTargetMob(origin, dir, maxDist = 4.2) {
    if (!origin || !dir) return null;
    const dl = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const fx = dir.x / dl, fy = dir.y / dl, fz = dir.z / dl;
    let best = null, bestDist = maxDist;
    for (const m of this.mobs) {
      if (!m || m.dead) continue;
      const mx = m.x - origin.x;
      const my = (m.y + m.height * 0.5) - origin.y;
      const mz = m.z - origin.z;
      const d = Math.hypot(mx, my, mz);
      if (d > bestDist || d < 0.1) continue;
      const dot = (mx * fx + my * fy + mz * fz) / d;
      if (dot > 0.80) {
        best = m;
        bestDist = d;
      }
    }
    return best;
  }

  #findGroundSpawnPos(world, px, py, pz, dist, ang, allowLava = false) {
    const sx = Math.floor(px + Math.cos(ang) * dist) + 0.5;
    const sz = Math.floor(pz + Math.sin(ang) * dist) + 0.5;
    const bx = Math.floor(sx), bz = Math.floor(sz);
    for (let y = Math.min(HEIGHT - 4, Math.floor(py + 12)); y >= Math.max(2, Math.floor(py - 16)); y--) {
      const b = world.get(bx, y, bz);
      const a = world.get(bx, y + 1, bz);
      const a2 = world.get(bx, y + 2, bz);
      if ((isSolid(b) || (allowLava && b === B.Lava)) && a === B.Air && a2 === B.Air) {
        return { x: sx, y: y + 1, z: sz, onLava: b === B.Lava };
      }
    }
    return null;
  }

  #findAirSpawnPos(world, px, py, pz, dist, ang, dim = 'overworld') {
    const sx = Math.floor(px + Math.cos(ang) * dist) + 0.5;
    const sz = Math.floor(pz + Math.sin(ang) * dist) + 0.5;
    const bx = Math.floor(sx), bz = Math.floor(sz);
    const dimMax = dim === 'pyroclasm' ? 118 : HEIGHT - 6;
    const dimMin = dim === 'pyroclasm' ? 46 : 24;
    const targetY = Math.max(dimMin, Math.min(dimMax, Math.floor(py + 3 + ((this.clock * 11) % 9))));
    for (let off = 0; off <= 8; off++) {
      for (const y of off === 0 ? [targetY] : [targetY + off, targetY - off]) {
        if (y < dimMin || y > dimMax) continue;
        if (world.get(bx, y, bz) === B.Air && world.get(bx, y + 1, bz) === B.Air) {
          return { x: sx, y: y + 0.2, z: sz };
        }
      }
    }
    return null;
  }

  #findWaterSpawnPos(world, px, py, pz, dist, ang) {
    const sx = Math.floor(px + Math.cos(ang) * dist) + 0.5;
    const sz = Math.floor(pz + Math.sin(ang) * dist) + 0.5;
    const bx = Math.floor(sx), bz = Math.floor(sz);
    for (let y = Math.min(HEIGHT - 4, Math.floor(py + 12)); y >= Math.max(4, Math.floor(py - 20)); y--) {
      if (world.get(bx, y, bz) === B.Water && world.get(bx, y - 1, bz) === B.Water) {
        return { x: sx, y: y - 0.5, z: sz };
      }
    }
    return null;
  }

  #tryHostileSpawn(world, playerCtx) {
    const dim = world.activeDim || 'overworld';
    const diff = WORLD_DIFFICULTIES.includes(playerCtx.worldDifficulty) ? playerCtx.worldDifficulty : 'normal';
    if (diff === 'peaceful') return;

    const dayCount = Math.max(0, Number(playerCtx.dayCount) || 0);
    const hostileCap = diff === 'hardcore' ? 8 : Math.min(6, 3 + Math.floor(dayCount));
    if (this.mobs.filter(m => m.hostile).length >= hostileCap) return;

    const px = playerCtx.pos.x, py = playerCtx.pos.y, pz = playerCtx.pos.z;
    const ang = (this.clock * 7.13 + this.mobs.length * 2.3) % (Math.PI * 2);
    const dist = 20 + ((this.clock * 19) % 12);
    const wt = (((playerCtx.worldTime ?? 0.5) % 1) + 1) % 1;
    const daylight = (dim === 'overworld' || dim === 'aetheris') ? Math.max(0, Math.sin(wt * Math.PI * 2)) : 0;

    // 嘗試水中敵怪（abyssal_wisp）
    if (dim === 'overworld') {
      const wSpot = this.#findWaterSpawnPos(world, px, py, pz, dist, ang);
      if (wSpot && this.canSpawnHostileAt(world, wSpot.x, wSpot.y, wSpot.z, 'abyssal_wisp', wt, dim)) {
        const wBio = biomeAt(Math.floor(wSpot.x), Math.floor(wSpot.z), world.seed);
        const wDef = MOB_DEFS.abyssal_wisp;
        if (!wDef.biomes || wDef.biomes.includes(wBio)) {
          this.spawnMob('abyssal_wisp', wSpot, { dim });
          return;
        }
      }
    }

    const groundSpot = this.#findGroundSpawnPos(world, px, py, pz, dist, ang, dim === 'pyroclasm');
    const tryAirFirst = dim !== 'overworld' && (!groundSpot || ((Math.floor(this.clock * 7) & 1) === 1));
    if (tryAirFirst) {
      const airSpot = this.#findAirSpawnPos(world, px, py, pz, dist, ang, dim);
      if (airSpot) {
        const flyers = HOSTILE_TYPES.filter(t => {
          const d = MOB_DEFS[t];
          return d.dim === dim && d.flying && this.canSpawnHostileAt(world, airSpot.x, airSpot.y, airSpot.z, t, wt, dim);
        });
        if (flyers.length > 0) {
          this.spawnMob(flyers[Math.floor(this.clock * 13) % flyers.length], airSpot, { dim });
          return;
        }
      }
    }

    if (!groundSpot) return;

    const packed = world.getLight(Math.floor(groundSpot.x), Math.floor(groundSpot.y), Math.floor(groundSpot.z));
    const sky = unpackSky(packed);
    const blkMax = Math.max(unpackR(packed), unpackG(packed), unpackB(packed));
    const effLight = Math.max(sky * daylight, blkMax);

    const bio = dim === 'overworld' ? biomeAt(Math.floor(groundSpot.x), Math.floor(groundSpot.z), world.seed) : MOB_DEFS[ANIMAL_TYPES[0]].biomes[0];
    const candidates = HOSTILE_TYPES.filter(t => {
      const d = MOB_DEFS[t];
      if (d.dim !== dim || d.aquatic) return false;
      if (groundSpot.onLava && !d.lavaSafe) return false;
      if (d.darkSpawn && effLight > 6) return false;
      if (dim === 'overworld' && d.biomes && !d.biomes.includes(bio)) return false;
      return this.canSpawnHostileAt(world, groundSpot.x, groundSpot.y, groundSpot.z, t, wt, dim);
    });
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(this.clock * 13) % candidates.length];
      this.spawnMob(pick, groundSpot, { dim });
    }
  }

  #tryAnimalSpawn(world, playerCtx) {
    const dim = world.activeDim || 'overworld';
    if (this.mobs.filter(m => !m.hostile).length >= 10) return;
    const px = playerCtx.pos.x, py = playerCtx.pos.y, pz = playerCtx.pos.z;
    const ang = (this.clock * 5.71 + this.mobs.length * 1.9) % (Math.PI * 2);
    const dist = 14 + ((this.clock * 17) % 14);

    if (dim === 'overworld') {
      const wSpot = this.#findWaterSpawnPos(world, px, py, pz, dist, ang);
      if (wSpot) {
        const wBio = biomeAt(Math.floor(wSpot.x), Math.floor(wSpot.z), world.seed);
        const aqAnimals = ANIMAL_TYPES.filter(t => {
          const d = MOB_DEFS[t];
          return d.dim === dim && d.aquatic && (!d.biomes || d.biomes.includes(wBio));
        });
        if (aqAnimals.length > 0) {
          const pick = aqAnimals[Math.floor(this.clock * 17) % aqAnimals.length];
          this.spawnMob(pick, wSpot, { dim });
          return;
        }
      }
    }

    const spot = this.#findGroundSpawnPos(world, px, py, pz, dist, ang, dim === 'pyroclasm');
    if (dim !== 'overworld' && (!spot || ((Math.floor(this.clock * 5) & 1) === 1))) {
      const airSpot = this.#findAirSpawnPos(world, px, py, pz, dist, ang, dim);
      if (airSpot) {
        const flyers = ANIMAL_TYPES.filter(t => {
          const d = MOB_DEFS[t];
          return d.dim === dim && d.flying;
        });
        if (flyers.length > 0) {
          this.spawnMob(flyers[Math.floor(this.clock * 17) % flyers.length], airSpot, { dim });
          return;
        }
      }
    }
    if (!spot) return;

    const bio = dim === 'overworld' ? biomeAt(Math.floor(spot.x), Math.floor(spot.z), world.seed) : MOB_DEFS[ANIMAL_TYPES[0]].biomes[0];
    const animals = ANIMAL_TYPES.filter(t => {
      const d = MOB_DEFS[t];
      if (d.dim !== dim) return false;
      if (spot.onLava && !d.lavaSafe) return false;
      if (dim === 'overworld' && d.biomes && !d.biomes.includes(bio)) return false;
      return !d.aquatic;
    });
    if (animals.length > 0) {
      const pick = animals[Math.floor(this.clock * 17) % animals.length];
      this.spawnMob(pick, spot, { dim });
    }
  }

  step(world, dt, playerCtx = null, options = null) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    this.clock += safeDt;

    for (let i = this.floatingEvents.length - 1; i >= 0; i--) {
      const fe = this.floatingEvents[i];
      fe.age += safeDt;
      fe.y += fe.vy * safeDt;
      if (fe.age >= fe.maxLife) this.floatingEvents.splice(i, 1);
    }

    const diff = WORLD_DIFFICULTIES.includes(playerCtx?.worldDifficulty) ? playerCtx.worldDifficulty : 'normal';
    if (diff === 'peaceful') {
      this.clearHostiles();
    }

    const activeDim = world?.activeDim || 'overworld';
    const px = playerCtx?.pos?.x ?? 0;
    const py = playerCtx?.pos?.y ?? 0;
    const pz = playerCtx?.pos?.z ?? 0;

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (!m || m.dead) {
        this.mobs.splice(i, 1);
        continue;
      }
      if (m.dim && m.dim !== activeDim) continue;
      if (!m.tamed && playerCtx?.pos && Math.hypot(m.x - px, m.z - pz) > 76) {
        this.mobs.splice(i, 1);
        continue;
      }
      m.hitFlash = Math.max(0, (m.hitFlash || 0) - safeDt);
      m.breedCooldown = Math.max(0, (m.breedCooldown || 0) - safeDt);
      if (world) {
        const p = world.getLight(Math.floor(m.x), Math.floor(m.y), Math.floor(m.z));
        const wt = playerCtx?.worldTime ?? 0.5;
        const daylight = (activeDim === 'overworld' || activeDim === 'aetheris')
          ? Math.max(0, Math.sin((((wt % 1) + 1) % 1) * Math.PI * 2))
          : 0;
        m.light = Math.max(Math.round(unpackSky(p) * daylight), unpackR(p), unpackG(p), unpackB(p));
        if (playerCtx?.playerHeldLightLevel > 0 && playerCtx?.pos) {
          const dHeld = Math.hypot(m.x - px, m.y - py, m.z - pz);
          m.light = Math.max(m.light, Math.max(0, Math.round(playerCtx.playerHeldLightLevel - dHeld)));
        }
      }

      if (playerCtx?.mountedMobId === m.id) {
        m.x = playerCtx.pos.x;
        m.y = Math.max(1, playerCtx.pos.y - 0.8);
        m.z = playerCtx.pos.z;
        m.yaw = playerCtx.yaw ?? m.yaw;
        m.animPhase += safeDt * 6.5;
        continue;
      }

      const aiRes = world ? stepMobAI(m, world, playerCtx, safeDt, this.mobs) : { state: m.state, didAttack: false };

      if ((m.kbVx || 0) !== 0 || (m.kbVz || 0) !== 0 || (m.kbVy || 0) !== 0) {
        const nx = m.x + (m.kbVx || 0) * safeDt;
        const nz = m.z + (m.kbVz || 0) * safeDt;
        const blockedX = world && (isSolid(world.get(Math.floor(nx), Math.floor(m.y + 0.2), Math.floor(m.z))) || isSolid(world.get(Math.floor(nx), Math.floor(m.y + Math.min(1.1, (m.height || 1.2) - 0.1)), Math.floor(m.z))));
        if (!blockedX) m.x = nx; else m.kbVx = 0;
        const blockedZ = world && (isSolid(world.get(Math.floor(m.x), Math.floor(m.y + 0.2), Math.floor(nz))) || isSolid(world.get(Math.floor(m.x), Math.floor(m.y + Math.min(1.1, (m.height || 1.2) - 0.1)), Math.floor(nz))));
        if (!blockedZ) m.z = nz; else m.kbVz = 0;
        const damp = Math.exp(-7.5 * safeDt);
        m.kbVx = (m.kbVx || 0) * damp;
        m.kbVz = (m.kbVz || 0) * damp;
        if (Math.abs(m.kbVx) < 0.05) m.kbVx = 0;
        if (Math.abs(m.kbVz) < 0.05) m.kbVz = 0;
        if (!m.aquatic && !m.flying) {
          const ny = m.y + (m.kbVy || 0) * safeDt;
          if (world && m.kbVy > 0 && isSolid(world.get(Math.floor(m.x), Math.floor(ny + (m.height || 1.2)), Math.floor(m.z)))) {
            m.kbVy = 0;
          } else if (world && m.kbVy <= 0 && isSolid(world.get(Math.floor(m.x), Math.floor(ny - 0.04), Math.floor(m.z)))) {
            m.y = Math.floor(ny - 0.04) + 1;
            m.kbVy = 0;
          } else {
            m.y = Math.max(1, ny);
            m.kbVy = (m.kbVy || 0) - 18 * safeDt;
            if (!world && m.kbVy < -6) m.kbVy = 0;
          }
        } else {
          m.kbVy = 0;
        }
      }

      if (world && !m.aquatic && !m.flying) {
        const bx = Math.floor(m.x), bz = Math.floor(m.z);
        const bFeet = world.get(bx, Math.floor(m.y + 0.1), bz);
        const bBody = world.get(bx, Math.floor(m.y + 0.7), bz);
        if ((bFeet === B.Water || bFeet === B.HotSpring) && (bBody === B.Water || bBody === B.HotSpring)) {
          const bAbove = world.get(bx, Math.floor(m.y + (m.height || 1.4)), bz);
          if (!isSolid(bAbove)) m.y += Math.min(0.14, 1.8 * safeDt);
        }
      }

      if (playerCtx?.pos) {
        const dx = m.x - px;
        const dz = m.z - pz;
        const hDist = Math.hypot(dx, dz);
        const yOverlap = (m.y + (m.height || 1.4)) > py && m.y < (py + 1.75);
        if (hDist < 0.78 && yOverlap) {
          const nx = hDist > 1e-4 ? dx / hDist : Math.cos(m.id || 1);
          const nz = hDist > 1e-4 ? dz / hDist : Math.sin(m.id || 1);
          const push = Math.min(0.35, (0.78 - hDist) + 2.5 * safeDt);
          const tx = m.x + nx * push;
          const tz = m.z + nz * push;
          if (!world || (!isSolid(world.get(Math.floor(tx), Math.floor(m.y), Math.floor(tz))) && !isSolid(world.get(Math.floor(tx), Math.floor(m.y + 1), Math.floor(tz))))) {
            m.x = tx;
            m.z = tz;
          }
        }
      }

      m.animPhase += safeDt * (aiRes.state === 'pursue' || aiRes.state === 'flee' ? 7.5 : aiRes.state === 'wander' ? 4.5 : 2.0);
      if (aiRes.didAttack && m.hostile && playerCtx?.mode === 'survival') {
        options?.onMobAttack?.(m);
      }
    }

    if (world && playerCtx?.pos && this.mobs.length < this.maxActiveMobs) {
      this.spawnAcc += safeDt;
      if (this.spawnAcc >= 2.5) {
        this.spawnAcc = 0;
        this.#tryAnimalSpawn(world, playerCtx);
      }
      const spawnInterval = diff === 'hardcore' ? 4.0 : 6.0;
      this.hostileSpawnAcc += safeDt;
      if (this.hostileSpawnAcc >= spawnInterval) {
        this.hostileSpawnAcc = 0;
        this.#tryHostileSpawn(world, playerCtx);
      }
    }
  }

  saveChunkEntities(world, dim, cx, cz) {
    if (!world?.chunkEntities) return;
    const inChunk = this.mobs.filter(m =>
      !m.dead && (m.dim || 'overworld') === dim && chunkCoord(m.x) === cx && chunkCoord(m.z) === cz,
    );
    const ck = `${cx},${cz}`;
    const bucket = world.getDimensionBucket?.(dim);
    if (!bucket?.chunkEntities) return;
    if (inChunk.length === 0) bucket.chunkEntities.delete(ck);
    else bucket.chunkEntities.set(ck, serializeChunkMobs(inChunk, MAX_PERSISTED_MOBS_PER_CHUNK));
  }

  restoreForChunk(world, dim, cx, cz) {
    const bucket = world?.getDimensionBucket?.(dim);
    const list = bucket?.chunkEntities?.get(`${cx},${cz}`);
    if (!Array.isArray(list) || list.length === 0) return [];
    const existingUids = new Set(this.mobs.map(m => m.uid).filter(Boolean));
    const existingPos = new Set(this.mobs.map(m => `${m.type}:${Math.round(m.x * 4)}:${Math.round(m.z * 4)}`));
    const filtered = list.filter(rec => {
      if (!rec) return false;
      if (rec.uid && existingUids.has(rec.uid)) return false;
      if (!rec.uid && existingPos.has(`${rec.type}:${Math.round(rec.x * 4)}:${Math.round(rec.z * 4)}`)) return false;
      return true;
    });
    return restoreChunkMobs(this, filtered);
  }

  buildGeometry(activeDim = 'overworld') {
    const pos = [];
    const col = [];
    for (const m of this.mobs) {
      if (!m || m.dead) continue;
      if (m.dim && m.dim !== activeDim) continue;
      const def = MOB_DEFS[m.type];
      if (!def) continue;
      const animState = m.state === 'pursue'
        ? 'run'
        : m.state === 'wander' || m.state === 'flee' || m.state === 'kite'
          ? 'walk'
          : m.state === 'attack' || m.state === 'telegraph'
            ? 'attack'
            : m.aquatic
              ? 'swim'
              : m.flying
                ? 'glide'
                : 'idle';
      const pose = sampleAnimationPose(def.rigId, animState, m.animPhase, 0, 0);
      const tint = m.hitFlash > 0
        ? [1.0, 0.18, 0.18, 0.72]
        : (m.state === 'telegraph' ? [1.0, 0.45, 0.18, 0.35 + (m.telegraphProgress || 0) * 0.45] : null);
      appendRigGeometry(pos, col, def.rigId, pose, { x: m.x, y: m.y, z: m.z }, m.yaw, m.scale, def.palette, tint, { species: m.type });
    }

    for (const fe of this.floatingEvents) {
      const sz = fe.isHeart ? 0.10 : 0.08;
      const c = fe.color || [1, 0.4, 0.4];
      pos.push(
        fe.x - sz, fe.y, fe.z,
        fe.x + sz, fe.y, fe.z,
        fe.x, fe.y + sz * 1.8, fe.z,
      );
      for (let v = 0; v < 3; v++) col.push(c[0], c[1], c[2]);
    }

    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
