// 環境生態與粒子特效（純邏輯，不碰 DOM）：方塊破壞/濺水粒子、天空鳥群與海洋魚群。
import { B, SEA, HEIGHT } from './constants.js';
import { blockOf } from './blocks.js';

const MAX_PARTICLES = 180;
const MAX_CREATURES = 12;
const MAX_BIRDS = 6;
const MAX_FISH = 6;

export const BIRD_MIN_Y = SEA + 32;
export const BIRD_MAX_Y = Math.min(HEIGHT - 28, SEA + 64);

const PARTICLE_COLORS = Object.freeze({
  [B.Air]: [0.70, 0.70, 0.70],
  [B.Grass]: [0.47, 0.60, 0.30],
  [B.Dirt]: [0.54, 0.39, 0.26],
  [B.Stone]: [0.49, 0.55, 0.56],
  [B.Sand]: [0.87, 0.76, 0.51],
  [B.Log]: [0.49, 0.35, 0.21],
  [B.Leaves]: [0.30, 0.49, 0.29],
  [B.Water]: [0.25, 0.54, 0.69],
  [B.Bedrock]: [0.25, 0.27, 0.28],
  [B.Cobblestone]: [0.47, 0.50, 0.51],
  [B.Planks]: [0.70, 0.54, 0.34],
  [B.Glass]: [0.77, 0.91, 0.94],
  [B.Snow]: [0.93, 0.96, 0.97],
  [B.Gravel]: [0.54, 0.53, 0.51],
  [B.CoalOre]: [0.36, 0.39, 0.41],
  [B.IronOre]: [0.63, 0.57, 0.52],
  [B.Cactus]: [0.28, 0.54, 0.29],
  [B.Sandstone]: [0.84, 0.72, 0.49],
  [B.Bricks]: [0.66, 0.34, 0.27],
  [B.Ice]: [0.62, 0.82, 0.91],
  [B.SpruceLog]: [0.31, 0.21, 0.14],
  [B.SpruceLeaves]: [0.19, 0.35, 0.24],
  [B.DeepSlate]: [0.26, 0.27, 0.31],
  [B.GoldOre]: [0.65, 0.56, 0.29],
  [B.DiamondOre]: [0.32, 0.62, 0.66],
  [B.Terracotta]: [0.71, 0.41, 0.27],
  [B.RedSand]: [0.80, 0.44, 0.25],
  [B.JungleLog]: [0.40, 0.31, 0.19],
  [B.JungleLeaves]: [0.19, 0.49, 0.21],
  [B.BirchLog]: [0.89, 0.88, 0.84],
  [B.BirchLeaves]: [0.46, 0.66, 0.28],
  [B.CherryLog]: [0.26, 0.18, 0.21],
  [B.CherryLeaves]: [0.94, 0.64, 0.74],
  [B.Clay]: [0.61, 0.64, 0.70],
  [B.SavannaGrass]: [0.65, 0.64, 0.29],
  [B.GlowCrystal]: [0.58, 0.94, 0.89],
  [B.ArtisanBench]: [0.69, 0.53, 0.34],
  [B.Kiln]: [0.40, 0.42, 0.45],
  [B.ResonanceAltar]: [0.30, 0.52, 0.68],
  [B.Cauldron]: [0.31, 0.58, 0.54],
  [B.AstrolabeTable]: [0.66, 0.54, 0.36],
  [B.Chest]: [0.64, 0.48, 0.28],
  [B.Sign]: [0.68, 0.54, 0.35],
  [B.Campfire]: [0.92, 0.56, 0.22],
  [B.Bed]: [0.36, 0.62, 0.56],
  [B.Lantern]: [0.94, 0.80, 0.46],
  [B.WoodSlab]: [0.69, 0.53, 0.34],
  [B.StoneSlab]: [0.49, 0.53, 0.55],
  [B.WoodStairs]: [0.67, 0.51, 0.32],
  [B.StoneStairs]: [0.46, 0.49, 0.51],
  [B.BasaltPillar]: [0.30, 0.33, 0.37],
  [B.WoodFence]: [0.63, 0.48, 0.30],
  [B.WoodDoor]: [0.61, 0.46, 0.29],
  [B.Trapdoor]: [0.58, 0.44, 0.28],
  [B.WildFlower]: [0.52, 0.85, 0.74],
  [B.Torch]: [0.96, 0.78, 0.38],
  [B.Lava]: [0.94, 0.38, 0.14],
  [B.HotSpring]: [0.38, 0.84, 0.80],
  [B.Obsidian]: [0.18, 0.14, 0.24],
  [B.Windmill]: [0.83, 0.77, 0.66],
  [B.SolarCrystal]: [0.22, 0.38, 0.60],
  [B.ResonancePillar]: [0.32, 0.78, 0.85],
  [B.ResonancePrism]: [0.60, 0.88, 0.96],
  [B.LevitationPad]: [0.38, 0.81, 0.71],
  [B.BeamGate]: [0.35, 0.70, 0.87],
  [B.WarpPad]: [0.65, 0.50, 0.95],
  [B.MyceliumGrass]: [0.31, 0.45, 0.46],
  [B.StarShroomStem]: [0.81, 0.82, 0.83],
  [B.StarShroomCap]: [0.34, 0.42, 0.60],
  [B.BasaltHex]: [0.24, 0.27, 0.30],
  [B.FloatStone]: [0.47, 0.55, 0.57],
  [B.SaltCrust]: [0.79, 0.85, 0.84],
  [B.SeaLanternBlock]: [0.45, 0.73, 0.71],
  [B.CrimsonBamboo]: [0.56, 0.32, 0.27],
  [B.CrimsonLeaves]: [0.73, 0.44, 0.37],
  [B.AmberLog]: [0.45, 0.32, 0.22],
  [B.AmberBlock]: [0.82, 0.59, 0.27],
  [B.AetherGrass]: [0.49, 0.75, 0.60],
  [B.AetherStone]: [0.85, 0.88, 0.85],
  [B.AetheriumOre]: [0.52, 0.88, 0.85],
  [B.PyroStone]: [0.30, 0.24, 0.25],
  [B.PyriteOre]: [0.89, 0.53, 0.20],
  [B.AstralStone]: [0.33, 0.35, 0.50],
  [B.AstraliteOre]: [0.65, 0.49, 0.91],
  [B.DimensionPortal]: [0.41, 0.81, 0.94],
});

const BIRD_PALETTES = Object.freeze([
  Object.freeze({ body: [0.92, 0.93, 0.95], wing: [0.76, 0.80, 0.85], beak: [0.95, 0.74, 0.22] }),
  Object.freeze({ body: [0.54, 0.42, 0.32], wing: [0.40, 0.30, 0.23], beak: [0.88, 0.68, 0.24] }),
  Object.freeze({ body: [0.36, 0.54, 0.78], wing: [0.25, 0.40, 0.64], beak: [0.92, 0.78, 0.30] }),
]);

const FISH_PALETTES = Object.freeze([
  Object.freeze({ body: [0.95, 0.46, 0.18], fin: [0.98, 0.94, 0.88] }),
  Object.freeze({ body: [0.22, 0.62, 0.88], fin: [0.95, 0.84, 0.24] }),
  Object.freeze({ body: [0.58, 0.78, 0.82], fin: [0.38, 0.56, 0.64] }),
  Object.freeze({ body: [0.92, 0.72, 0.24], fin: [0.96, 0.45, 0.26] }),
]);

// Cube face descriptors in local coordinates: 4 CCW corners + directional shade.
const BOX_FACES = Object.freeze([
  { shade: 0.82, c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },     // +X
  { shade: 0.70, c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] }, // -X
  { shade: 1.00, c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]] },     // +Y
  { shade: 0.58, c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] }, // -Y
  { shade: 0.88, c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },     // +Z
  { shade: 0.76, c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] }, // -Z
]);

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function makeRng(seed = 0x51a7b1ad) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function pushBox(posArr, colArr, cx, cy, cz, rx, ry, rz, ux, uy, uz, bx, by, bz, hx, hy, hz, rgb) {
  const r0 = rgb[0], g0 = rgb[1], b0 = rgb[2];
  for (let f = 0; f < 6; f++) {
    const face = BOX_FACES[f];
    const c = face.c;
    const s = face.shade;
    const r = r0 * s, g = g0 * s, b = b0 * s;

    const lx0 = c[0][0] * hx, ly0 = c[0][1] * hy, lz0 = c[0][2] * hz;
    const lx1 = c[1][0] * hx, ly1 = c[1][1] * hy, lz1 = c[1][2] * hz;
    const lx2 = c[2][0] * hx, ly2 = c[2][1] * hy, lz2 = c[2][2] * hz;
    const lx3 = c[3][0] * hx, ly3 = c[3][1] * hy, lz3 = c[3][2] * hz;

    const x0 = cx + rx * lx0 + ux * ly0 + bx * lz0;
    const y0 = cy + ry * lx0 + uy * ly0 + by * lz0;
    const z0 = cz + rz * lx0 + uz * ly0 + bz * lz0;

    const x1 = cx + rx * lx1 + ux * ly1 + bx * lz1;
    const y1 = cy + ry * lx1 + uy * ly1 + by * lz1;
    const z1 = cz + rz * lx1 + uz * ly1 + bz * lz1;

    const x2 = cx + rx * lx2 + ux * ly2 + bx * lz2;
    const y2 = cy + ry * lx2 + uy * ly2 + by * lz2;
    const z2 = cz + rz * lx2 + uz * ly2 + bz * lz2;

    const x3 = cx + rx * lx3 + ux * ly3 + bx * lz3;
    const y3 = cy + ry * lx3 + uy * ly3 + by * lz3;
    const z3 = cz + rz * lx3 + uz * ly3 + bz * lz3;

    posArr.push(
      x0, y0, z0, x1, y1, z1, x2, y2, z2,
      x0, y0, z0, x2, y2, z2, x3, y3, z3,
    );
    colArr.push(
      r, g, b, r, g, b, r, g, b,
      r, g, b, r, g, b, r, g, b,
    );
  }
}

// Compute right-handed basis (R, U, B) where -B points along forward (dx, dy, dz).
function basisFromForward(dx, dy, dz) {
  const len = Math.hypot(dx, dy, dz);
  const fx = len > 1e-6 ? dx / len : 0;
  const fy = len > 1e-6 ? dy / len : 0;
  const fz = len > 1e-6 ? dz / len : -1;

  // R = normalize(F x Up_world)
  let rx = -fz;
  let rz = fx;
  const rLen = Math.hypot(rx, rz);
  if (rLen > 1e-6) {
    rx /= rLen;
    rz /= rLen;
  } else {
    rx = 1;
    rz = 0;
  }
  const ry = 0;

  // U = R x F
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  return { rx, ry, rz, ux, uy, uz, bx: -fx, by: -fy, bz: -fz };
}

export function blockParticleColor(blockId) {
  const blk = blockOf(blockId);
  const base = PARTICLE_COLORS[blk.id] ?? PARTICLE_COLORS[B.Air];
  return [clamp01(base[0]), clamp01(base[1]), clamp01(base[2])];
}

export class ParticleSystem {
  particles = [];
  maxParticles = MAX_PARTICLES;
  #rand;

  constructor(seed = 9001) {
    this.#rand = makeRng(seed);
  }

  get count() {
    return this.particles.length;
  }

  clear() {
    this.particles.length = 0;
  }

  #pushParticle(p) {
    this.particles.push(p);
    if (this.particles.length > this.maxParticles) {
      this.particles.splice(0, this.particles.length - this.maxParticles);
    }
  }

  spawnBreak(x, y, z, blockId) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (!blockId || blockId === B.Air) return;

    const base = blockParticleColor(blockId);
    const n = 10 + Math.floor(this.#rand() * 5); // 10..14 particles
    for (let i = 0; i < n; i++) {
      const ox = (this.#rand() - 0.5) * 0.72;
      const oy = (this.#rand() - 0.5) * 0.72;
      const oz = (this.#rand() - 0.5) * 0.72;
      const tone = 0.84 + this.#rand() * 0.24;
      this.#pushParticle({
        x: x + 0.5 + ox,
        y: y + 0.5 + oy,
        z: z + 0.5 + oz,
        vx: ox * 3.2 + (this.#rand() - 0.5) * 2.2,
        vy: 1.4 + this.#rand() * 2.6,
        vz: oz * 3.2 + (this.#rand() - 0.5) * 2.2,
        gravity: 16,
        size: 0.055 + this.#rand() * 0.035,
        age: 0,
        maxLife: 0.40 + this.#rand() * 0.35,
        color: [clamp01(base[0] * tone), clamp01(base[1] * tone), clamp01(base[2] * tone)],
      });
    }
  }

  spawnSplash(x, y, z) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const n = 10 + Math.floor(this.#rand() * 3); // 10..12 water droplets
    for (let i = 0; i < n; i++) {
      const angle = this.#rand() * Math.PI * 2;
      const speed = 0.9 + this.#rand() * 1.9;
      const foam = this.#rand();
      const r = 0.36 + foam * 0.52;
      const g = 0.70 + foam * 0.26;
      const b = 0.90 + foam * 0.10;
      this.#pushParticle({
        x: x + (this.#rand() - 0.5) * 0.55,
        y: y + this.#rand() * 0.20,
        z: z + (this.#rand() - 0.5) * 0.55,
        vx: Math.cos(angle) * speed,
        vy: 2.0 + this.#rand() * 2.6,
        vz: Math.sin(angle) * speed,
        gravity: 15,
        size: 0.045 + this.#rand() * 0.03,
        age: 0,
        maxLife: 0.32 + this.#rand() * 0.30,
        color: [clamp01(r), clamp01(g), clamp01(b)],
      });
    }
  }

  spawnSteam(x, y, z, count = 1) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const n = Math.max(1, Math.min(4, Math.floor(count)));
    for (let i = 0; i < n; i++) {
      this.#pushParticle({
        x: x + (this.#rand() - 0.5) * 0.75,
        y: y + this.#rand() * 0.15,
        z: z + (this.#rand() - 0.5) * 0.75,
        vx: (this.#rand() - 0.5) * 0.14,
        vy: 0.42 + this.#rand() * 0.36,
        vz: (this.#rand() - 0.5) * 0.14,
        gravity: -0.22,
        size: 0.024 + this.#rand() * 0.016,
        age: 0,
        maxLife: 0.85 + this.#rand() * 0.5,
        color: [0.88, 0.94, 0.94],
      });
    }
  }

  step(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const drag = Math.max(0, 1 - 1.4 * dt);
    let write = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxLife) continue;
      p.vy -= p.gravity * dt;
      p.vx *= drag;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.particles[write++] = p;
    }
    this.particles.length = write;
  }

  appendGeometry(posArr, colArr) {
    const limit = Math.min(this.particles.length, this.maxParticles);
    for (let i = 0; i < limit; i++) {
      const p = this.particles[i];
      const frac = p.age / p.maxLife;
      const shrink = frac > 0.7 ? Math.max(0.18, (1 - frac) / 0.3) : 1;
      const h = p.size * shrink;
      pushBox(posArr, colArr, p.x, p.y, p.z, 1, 0, 0, 0, 1, 0, 0, 0, 1, h, h, h, p.color);
    }
  }
}

function isWaterCell(world, x, y, z) {
  return y < SEA && world.get(Math.floor(x), Math.floor(y), Math.floor(z)) === B.Water;
}

export class WildlifeManager {
  creatures = [];
  maxCreatures = MAX_CREATURES;
  #rand;

  constructor(seed = 2026) {
    this.#rand = makeRng(seed);
  }

  reset() {
    this.creatures.length = 0;
  }

  #countByType(type) {
    let n = 0;
    for (let i = 0; i < this.creatures.length; i++) {
      if (this.creatures[i].type === type) n++;
    }
    return n;
  }

  #spawnBirds(world, px, pz) {
    let birds = this.#countByType('bird');
    if (birds >= MAX_BIRDS || this.creatures.length >= this.maxCreatures) return;

    const targetAdd = Math.min(2, MAX_BIRDS - birds, this.maxCreatures - this.creatures.length);
    let added = 0;
    for (let a = 0; a < 8 && added < targetAdd; a++) {
      // Flock near an existing bird half the time so birds naturally travel in groups.
      let cx = px, cz = pz, minR = 14, maxR = 40;
      if (birds > 0 && this.#rand() < 0.65) {
        const anchor = this.creatures.find((c) => c.type === 'bird');
        if (anchor) {
          cx = anchor.x;
          cz = anchor.z;
          minR = 2;
          maxR = 6;
        }
      }
      const ang = this.#rand() * Math.PI * 2;
      const dist = minR + this.#rand() * (maxR - minR);
      const bx = cx + Math.cos(ang) * dist;
      const bz = cz + Math.sin(ang) * dist;
      const by = BIRD_MIN_Y + 1 + this.#rand() * (BIRD_MAX_Y - BIRD_MIN_Y - 2);

      if (world && typeof world.get === 'function') {
        if (world.get(Math.floor(bx), Math.floor(by), Math.floor(bz)) !== B.Air) continue;
      }

      const heading = ang + Math.PI * 0.5 + (this.#rand() - 0.5) * 0.7;
      const speed = 4.6 + this.#rand() * 2.2;
      this.creatures.push({
        type: 'bird',
        x: bx,
        y: by,
        z: bz,
        vx: Math.cos(heading) * speed,
        vy: (this.#rand() - 0.5) * 0.4,
        vz: Math.sin(heading) * speed,
        speed,
        targetY: BIRD_MIN_Y + 2 + this.#rand() * (BIRD_MAX_Y - BIRD_MIN_Y - 4),
        wingPhase: this.#rand() * Math.PI * 2,
        flapRate: 9 + this.#rand() * 4,
        scale: 0.88 + this.#rand() * 0.24,
        palette: BIRD_PALETTES[Math.floor(this.#rand() * BIRD_PALETTES.length)],
      });
      birds++;
      added++;
    }
  }

  #spawnFish(world, px, py, pz) {
    if (!world || typeof world.get !== 'function') return;
    let fish = this.#countByType('fish');
    if (fish >= MAX_FISH || this.creatures.length >= this.maxCreatures) return;

    const minY = Math.max(4, SEA - 26);
    const maxY = SEA - 0.45;
    if (maxY <= minY) return;

    const probes = 20;
    for (let i = 0; i < probes && fish < MAX_FISH && this.creatures.length < this.maxCreatures; i++) {
      const ang = this.#rand() * Math.PI * 2;
      const dist = i < 10 ? 2 + this.#rand() * 14 : 6 + this.#rand() * 24;
      const fx = px + Math.cos(ang) * dist;
      const fz = pz + Math.sin(ang) * dist;

      // Bias vertical search near player underwater depth when submerged, else near upper ocean.
      const baseDepth = py < SEA - 1 ? py : SEA - 6;
      const fy = i < 10
        ? Math.max(minY, Math.min(maxY, baseDepth + (this.#rand() - 0.5) * 10))
        : minY + this.#rand() * (maxY - minY);

      if (!isWaterCell(world, fx, fy, fz)) continue;

      const heading = this.#rand() * Math.PI * 2;
      const speed = 1.4 + this.#rand() * 1.4;
      this.creatures.push({
        type: 'fish',
        x: fx,
        y: fy,
        z: fz,
        vx: Math.cos(heading) * speed,
        vy: (this.#rand() - 0.5) * 0.3,
        vz: Math.sin(heading) * speed,
        speed,
        targetY: Math.max(minY, Math.min(maxY, fy)),
        tailPhase: this.#rand() * Math.PI * 2,
        scale: 0.85 + this.#rand() * 0.30,
        palette: FISH_PALETTES[Math.floor(this.#rand() * FISH_PALETTES.length)],
      });
      fish++;
    }
  }

  #stepBird(b, world, dt, px, pz, time) {
    b.wingPhase += dt * b.flapRate;

    let ax = 0, ay = 0, az = 0;
    let sepX = 0, sepZ = 0, aliX = 0, aliZ = 0, cohX = 0, cohZ = 0, neighbors = 0;

    for (let i = 0; i < this.creatures.length; i++) {
      const other = this.creatures[i];
      if (other === b || other.type !== 'bird') continue;
      const dx = other.x - b.x;
      const dz = other.z - b.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 12.25 && d2 > 1e-6) {
        const inv = 1 / Math.sqrt(d2);
        sepX -= dx * inv;
        sepZ -= dz * inv;
      }
      if (d2 < 196) {
        aliX += other.vx;
        aliZ += other.vz;
        cohX += dx;
        cohZ += dz;
        neighbors++;
      }
    }

    ax += sepX * 3.5;
    az += sepZ * 3.5;
    if (neighbors > 0) {
      ax += (aliX / neighbors) * 0.45 + (cohX / neighbors) * 0.35;
      az += (aliZ / neighbors) * 0.45 + (cohZ / neighbors) * 0.35;
    }

    // Orbit gently around playerPos so birds stay in view.
    const toPx = px - b.x;
    const toPz = pz - b.z;
    const dist = Math.hypot(toPx, toPz);
    if (dist > 36) {
      const pull = (dist - 36) * 0.25;
      ax += (toPx / dist) * pull;
      az += (toPz / dist) * pull;
    } else if (dist < 10 && dist > 1e-4) {
      ax -= (toPx / dist) * 1.5;
      az -= (toPz / dist) * 1.5;
    }

    // Gentle altitude oscillation strictly within [58, 76].
    const waveY = b.targetY + Math.sin(time * 3.0 + b.wingPhase * 0.08) * 1.4;
    const clampedTargetY = Math.max(BIRD_MIN_Y + 0.8, Math.min(BIRD_MAX_Y - 0.8, waveY));
    ay += (clampedTargetY - b.y) * 1.8;

    b.vx += ax * dt;
    b.vy += ay * dt;
    b.vz += az * dt;

    const hSpeed = Math.hypot(b.vx, b.vz) || 1;
    b.vx = (b.vx / hSpeed) * b.speed;
    b.vz = (b.vz / hSpeed) * b.speed;
    b.vy = Math.max(-2.2, Math.min(2.2, b.vy));

    const nx = b.x + b.vx * dt;
    let ny = b.y + b.vy * dt;
    const nz = b.z + b.vz * dt;

    if (ny < BIRD_MIN_Y) {
      ny = BIRD_MIN_Y;
      b.vy = Math.abs(b.vy);
    } else if (ny > BIRD_MAX_Y) {
      ny = BIRD_MAX_Y;
      b.vy = -Math.abs(b.vy);
    }

    if (world && typeof world.get === 'function' && world.get(Math.floor(nx), Math.floor(ny), Math.floor(nz)) !== B.Air) {
      b.vx = -b.vx;
      b.vz = -b.vz;
      return;
    }

    b.x = nx;
    b.y = ny;
    b.z = nz;
  }

  #stepFish(f, world, dt, px, pz) {
    f.tailPhase += dt * (4.5 + f.speed * 2.2);

    // Gentle wandering & depth keeping below SEA.
    const turn = (this.#rand() - 0.5) * 2.4 * dt;
    const c = Math.cos(turn), s = Math.sin(turn);
    const nvx = f.vx * c - f.vz * s;
    const nvz = f.vx * s + f.vz * c;
    f.vx = nvx;
    f.vz = nvz;

    // Gentle attraction back toward player's horizontal neighborhood if drifting far.
    const toPx = px - f.x;
    const toPz = pz - f.z;
    const pDist = Math.hypot(toPx, toPz);
    if (pDist > 26) {
      f.vx += (toPx / pDist) * 1.6 * dt;
      f.vz += (toPz / pDist) * 1.6 * dt;
    }

    // Look ahead and steer away from non-water blocks before hitting them.
    const hLen = Math.hypot(f.vx, f.vz) || 1;
    const lookX = f.x + (f.vx / hLen) * 1.3;
    const lookZ = f.z + (f.vz / hLen) * 1.3;
    if (!isWaterCell(world, lookX, f.y, lookZ)) {
      const alt = Math.PI * 0.45;
      const ac = Math.cos(alt), as = Math.sin(alt);
      const rx = f.vx * ac - f.vz * as;
      const rz = f.vx * as + f.vz * ac;
      f.vx = rx;
      f.vz = rz;
    }

    f.vy += (f.targetY - f.y) * 1.2 * dt;
    const nLen = Math.hypot(f.vx, f.vz) || 1;
    f.vx = (f.vx / nLen) * f.speed;
    f.vz = (f.vz / nLen) * f.speed;
    f.vy = Math.max(-0.9, Math.min(0.9, f.vy));

    const maxFishY = SEA - 0.15;
    let nx = f.x + f.vx * dt;
    let ny = Math.min(maxFishY, f.y + f.vy * dt);
    let nz = f.z + f.vz * dt;

    if (ny >= maxFishY) {
      ny = maxFishY;
      f.vy = -Math.abs(f.vy) - 0.15;
      f.targetY = Math.max(4, SEA - 3 - this.#rand() * 14);
    }

    if (isWaterCell(world, nx, ny, nz)) {
      f.x = nx;
      f.y = ny;
      f.z = nz;
      return;
    }

    // Axis-separated fallback so fish rebound cleanly off shorelines/seabed without leaving B.Water.
    let cx = f.x, cy = f.y, cz = f.z;
    if (isWaterCell(world, nx, cy, cz)) {
      cx = nx;
    } else {
      f.vx = -f.vx;
    }
    if (isWaterCell(world, cx, cy, nz)) {
      cz = nz;
    } else {
      f.vz = -f.vz;
    }
    if (ny < maxFishY && isWaterCell(world, cx, ny, cz)) {
      cy = ny;
    } else {
      f.vy = -f.vy;
      f.targetY = Math.max(4, Math.min(maxFishY - 0.5, cy + (f.vy >= 0 ? 1.5 : -1.5)));
    }

    if (isWaterCell(world, cx, cy, cz)) {
      f.x = cx;
      f.y = cy;
      f.z = cz;
    } else {
      // Enclosed cell: pick a fresh random direction in place.
      const ang = this.#rand() * Math.PI * 2;
      f.vx = Math.cos(ang) * f.speed;
      f.vz = Math.sin(ang) * f.speed;
    }
  }

  step(world, dt, playerPos, time = 0.25) {
    if (!Number.isFinite(dt) || dt < 0) return;

    const px = Number.isFinite(playerPos?.x) ? playerPos.x : 0;
    const py = Number.isFinite(playerPos?.y) ? playerPos.y : SEA + 8;
    const pz = Number.isFinite(playerPos?.z) ? playerPos.z : 0;
    const t = Number.isFinite(time) ? time : 0.25;

    // Cull creatures that wandered too far or fish whose water cell was displaced.
    let write = 0;
    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      const dist = Math.hypot(c.x - px, c.z - pz);
      if (c.type === 'bird') {
        if (dist > 64) continue;
      } else {
        if (dist > 44 || !world || typeof world.get !== 'function' || !isWaterCell(world, c.x, c.y, c.z)) {
          continue;
        }
      }
      this.creatures[write++] = c;
    }
    this.creatures.length = write;

    // Populate ambient birds & ocean fish up to the 12-creature cap.
    this.#spawnBirds(world, px, pz);
    this.#spawnFish(world, px, py, pz);

    if (dt === 0) return;
    const subSteps = Math.max(1, Math.min(16, Math.ceil(dt / 0.1)));
    const sdt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        if (c.type === 'bird') {
          this.#stepBird(c, world, sdt, px, pz, t);
        } else if (world && typeof world.get === 'function') {
          this.#stepFish(c, world, sdt, px, pz);
        }
      }
    }
  }

  #appendBirdGeometry(posArr, colArr, b) {
    const sc = b.scale;
    const basis = basisFromForward(b.vx, b.vy * 0.35, b.vz);
    const { rx, ry, rz, ux, uy, uz, bx, by, bz } = basis;
    const pal = b.palette;

    // Body
    pushBox(
      posArr, colArr,
      b.x, b.y, b.z,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.13 * sc, 0.11 * sc, 0.30 * sc,
      pal.body,
    );

    // Head (forward is -B)
    const hx = b.x - bx * 0.34 * sc + ux * 0.06 * sc;
    const hy = b.y - by * 0.34 * sc + uy * 0.06 * sc;
    const hz = b.z - bz * 0.34 * sc + uz * 0.06 * sc;
    pushBox(
      posArr, colArr,
      hx, hy, hz,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.10 * sc, 0.10 * sc, 0.12 * sc,
      pal.body,
    );

    // Beak
    pushBox(
      posArr, colArr,
      hx - bx * 0.15 * sc - ux * 0.02 * sc,
      hy - by * 0.15 * sc - uy * 0.02 * sc,
      hz - bz * 0.15 * sc - uz * 0.02 * sc,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.04 * sc, 0.03 * sc, 0.07 * sc,
      pal.beak,
    );

    // Tail (backward is +B)
    pushBox(
      posArr, colArr,
      b.x + bx * 0.34 * sc + ux * 0.02 * sc,
      b.y + by * 0.34 * sc + uy * 0.02 * sc,
      b.z + bz * 0.34 * sc + uz * 0.02 * sc,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.11 * sc, 0.03 * sc, 0.14 * sc,
      pal.wing,
    );

    // Flapping wings: rotate (R, U) around B so right-handed determinant stays +1.
    const flap = Math.sin(b.wingPhase) * 0.65;
    const cf = Math.cos(flap), sf = Math.sin(flap);
    const wingLen = 0.27 * sc;
    const shoulderX = 0.12 * sc;
    const shoulderY = 0.04 * sc;

    // Right wing (+R rotated by +flap)
    const rrx = rx * cf + ux * sf, rry = ry * cf + uy * sf, rrz = rz * cf + uz * sf;
    const rux = -rx * sf + ux * cf, ruy = -ry * sf + uy * cf, ruz = -rz * sf + uz * cf;
    pushBox(
      posArr, colArr,
      b.x + rx * shoulderX + ux * shoulderY + rrx * wingLen,
      b.y + ry * shoulderX + uy * shoulderY + rry * wingLen,
      b.z + rz * shoulderX + uz * shoulderY + rrz * wingLen,
      rrx, rry, rrz, rux, ruy, ruz, bx, by, bz,
      wingLen, 0.025 * sc, 0.15 * sc,
      pal.wing,
    );

    // Left wing (-R rotated by -flap)
    const lrx = rx * cf - ux * sf, lry = ry * cf - uy * sf, lrz = rz * cf - uz * sf;
    const lux = rx * sf + ux * cf, luy = ry * sf + uy * cf, luz = rz * sf + uz * cf;
    pushBox(
      posArr, colArr,
      b.x - rx * shoulderX + ux * shoulderY - lrx * wingLen,
      b.y - ry * shoulderX + uy * shoulderY - lry * wingLen,
      b.z - rz * shoulderX + uz * shoulderY - lrz * wingLen,
      lrx, lry, lrz, lux, luy, luz, bx, by, bz,
      wingLen, 0.025 * sc, 0.15 * sc,
      pal.wing,
    );
  }

  #appendFishGeometry(posArr, colArr, f) {
    const sc = f.scale;
    const basis = basisFromForward(f.vx, f.vy * 0.4, f.vz);
    const { rx, ry, rz, ux, uy, uz, bx, by, bz } = basis;
    const pal = f.palette;

    // Body
    pushBox(
      posArr, colArr,
      f.x, f.y, f.z,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.08 * sc, 0.11 * sc, 0.22 * sc,
      pal.body,
    );

    // Head
    pushBox(
      posArr, colArr,
      f.x - bx * 0.24 * sc, f.y - by * 0.24 * sc, f.z - bz * 0.24 * sc,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.065 * sc, 0.085 * sc, 0.08 * sc,
      pal.body,
    );

    // Dorsal fin
    pushBox(
      posArr, colArr,
      f.x + ux * 0.13 * sc + bx * 0.02 * sc,
      f.y + uy * 0.13 * sc + by * 0.02 * sc,
      f.z + uz * 0.13 * sc + bz * 0.02 * sc,
      rx, ry, rz, ux, uy, uz, bx, by, bz,
      0.018 * sc, 0.055 * sc, 0.10 * sc,
      pal.fin,
    );

    // Animated tail fin rotated around U.
    const wag = Math.sin(f.tailPhase) * 0.45;
    const cw = Math.cos(wag), sw = Math.sin(wag);
    const trx = rx * cw - bx * sw, try_ = ry * cw - by * sw, trz = rz * cw - bz * sw;
    const tbx = rx * sw + bx * cw, tby = ry * sw + by * cw, tbz = rz * sw + bz * cw;
    const tailHalfZ = 0.11 * sc;
    pushBox(
      posArr, colArr,
      f.x + bx * 0.21 * sc + tbx * tailHalfZ,
      f.y + by * 0.21 * sc + tby * tailHalfZ,
      f.z + bz * 0.21 * sc + tbz * tailHalfZ,
      trx, try_, trz, ux, uy, uz, tbx, tby, tbz,
      0.018 * sc, 0.10 * sc, tailHalfZ,
      pal.fin,
    );
  }

  buildGeometry(particles = null) {
    const pos = [];
    const col = [];

    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i];
      if (c.type === 'bird') {
        this.#appendBirdGeometry(pos, col, c);
      } else {
        this.#appendFishGeometry(pos, col, c);
      }
    }

    if (particles && typeof particles.appendGeometry === 'function') {
      particles.appendGeometry(pos, col);
    }

    return {
      positions: new Float32Array(pos),
      colors: new Float32Array(col),
    };
  }
}
