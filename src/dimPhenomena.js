// 異界動態現象與星界紀念碑祝福引擎（風環氣流、週期性岩漿噴泉、星淵重力流、異界氛圍粒子；純邏輯，不碰 DOM）。
import { hash } from './noise.js';
import { getDimensionPoisInRange, findNearestBossAltar, findNearestSettlement } from './structures.js';

export const MONUMENT_COOLDOWN_SEC = 180;

export const MONUMENT_BLESSINGS = Object.freeze({
  aetheris: Object.freeze({
    id: 'aether_wind',
    name: '雲穹御風祝福',
    enName: 'Aether Wind Blessing',
    buffs: Object.freeze({ swift: 120, regen: 90, feather: 120 }),
    heal: 6,
    coolTemp: false,
    xp: 35,
    firstRewards: Object.freeze([Object.freeze([1017, 1]), Object.freeze([1112, 4])]),
    colors: Object.freeze([
      Object.freeze([0.52, 0.98, 0.94]),
      Object.freeze([0.98, 0.90, 0.52]),
      Object.freeze([0.85, 1.0, 1.0]),
    ]),
  }),
  pyroclasm: Object.freeze({
    id: 'pyro_ward',
    name: '熾核淬火庇護',
    enName: 'Pyroclasm Forge Ward',
    buffs: Object.freeze({ lotus: 150, strength: 120, haste: 120 }),
    heal: 6,
    coolTemp: true,
    xp: 40,
    firstRewards: Object.freeze([Object.freeze([1018, 1]), Object.freeze([1112, 5])]),
    colors: Object.freeze([
      Object.freeze([1.0, 0.58, 0.22]),
      Object.freeze([1.0, 0.86, 0.36]),
      Object.freeze([0.92, 0.30, 0.14]),
    ]),
  }),
  astral_rift: Object.freeze({
    id: 'astral_clarity',
    name: '星穹靈視啟迪',
    enName: 'Astral Starlight Clarity',
    buffs: Object.freeze({ nightVision: 180, swift: 120, regen: 100, feather: 120 }),
    heal: 8,
    coolTemp: false,
    xp: 50,
    firstRewards: Object.freeze([Object.freeze([1013, 3]), Object.freeze([1112, 6])]),
    colors: Object.freeze([
      Object.freeze([0.78, 0.56, 1.0]),
      Object.freeze([0.46, 0.96, 1.0]),
      Object.freeze([1.0, 0.92, 0.62]),
    ]),
  }),
  overworld: Object.freeze({
    id: 'star_sanctuary',
    name: '穹頂星輝庇佑',
    enName: 'Starlight Sanctuary Blessing',
    buffs: Object.freeze({ regen: 90, swift: 90 }),
    heal: 4,
    coolTemp: false,
    xp: 25,
    firstRewards: Object.freeze([Object.freeze([1112, 3])]),
    colors: Object.freeze([
      Object.freeze([0.56, 0.96, 0.82]),
      Object.freeze([0.96, 0.88, 0.56]),
    ]),
  }),
});

export function interactStarMonument(world, x, y, z, dimId = 'overworld', nowSec = 0, sampleColFn = null) {
  const dim = MONUMENT_BLESSINGS[dimId] ? dimId : 'overworld';
  const blessing = MONUMENT_BLESSINGS[dim];
  const be = world?.blockEntities;
  const existing = be ? be.get(dim, x, y, z) : null;
  if (existing && existing.type === 'monument') {
    const lastUsed = Number.isFinite(existing.lastUsedSec) ? existing.lastUsedSec : -9999;
    const elapsed = nowSec - lastUsed;
    if (elapsed >= 0 && elapsed < MONUMENT_COOLDOWN_SEC) {
      return { ok: false, reason: 'cooldown', waitSec: Math.ceil(MONUMENT_COOLDOWN_SEC - elapsed) };
    }
  }
  const firstDiscovery = !existing || !existing.discovered;
  if (be) {
    be.set(dim, x, y, z, {
      type: 'monument',
      discovered: true,
      lastUsedSec: nowSec,
    });
  }
  let pinHint = null;
  if (firstDiscovery && world) {
    const seed = world.seed ?? 0;
    const bossHint = findNearestBossAltar(x, z, dim, seed, sampleColFn);
    const settleHint = dim !== 'overworld' ? findNearestSettlement(x, z, dim, seed, sampleColFn) : null;
    if (bossHint && (!settleHint || bossHint.dist <= settleHint.dist)) {
      pinHint = { kind: 'boss', name: bossHint.bossId, x: bossHint.x, z: bossHint.z, dist: bossHint.dist };
    } else if (settleHint) {
      pinHint = { kind: 'settlement', name: settleHint.name, enName: settleHint.enName, x: settleHint.ax, z: settleHint.az, dist: settleHint.dist };
    }
  }
  return {
    ok: true,
    firstDiscovery,
    blessing,
    xp: firstDiscovery ? blessing.xp : Math.round(blessing.xp * 0.4),
    rewards: firstDiscovery ? blessing.firstRewards : [],
    pinHint,
  };
}

export function getGeyserPhase(clock, seedSalt = 0) {
  const phase = ((Number(clock) + Number(seedSalt)) % 8 + 8) % 8;
  if (phase < 4.0) return 'dormant';
  if (phase < 5.5) return 'rumble';
  return 'erupting';
}

const BOX_FACES = Object.freeze([
  [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
  [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
  [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
]);

function pushMoteBox(pos, col, cx, cy, cz, hx, hy, hz, rgb) {
  for (let f = 0; f < 6; f++) {
    const fc = BOX_FACES[f];
    const q0x = cx + fc[0][0] * hx, q0y = cy + fc[0][1] * hy, q0z = cz + fc[0][2] * hz;
    const q1x = cx + fc[1][0] * hx, q1y = cy + fc[1][1] * hy, q1z = cz + fc[1][2] * hz;
    const q2x = cx + fc[2][0] * hx, q2y = cy + fc[2][1] * hy, q2z = cz + fc[2][2] * hz;
    const q3x = cx + fc[3][0] * hx, q3y = cy + fc[3][1] * hy, q3z = cz + fc[3][2] * hz;
    pos.push(
      q0x, q0y, q0z, q1x, q1y, q1z, q2x, q2y, q2z,
      q0x, q0y, q0z, q2x, q2y, q2z, q3x, q3y, q3z,
    );
    for (let v = 0; v < 6; v++) col.push(rgb[0], rgb[1], rgb[2]);
  }
}

function wrapSigned(val, half) {
  const span = half * 2;
  return (((val + half) % span) + span) % span - half;
}

export class DimensionPhenomenaSystem {
  clock = 0;
  cachedKey = '';
  nearbyPois = [];
  whooshCd = 0;
  scorchCd = 0;

  clear() {
    this.cachedKey = '';
    this.nearbyPois = [];
    this.whooshCd = 0;
    this.scorchCd = 0;
  }

  #ensurePois(dimId, seed, px, pz) {
    if (!dimId || dimId === 'overworld') {
      this.nearbyPois = [];
      this.cachedKey = '';
      return this.nearbyPois;
    }
    const bucketX = Math.floor(px / 8);
    const bucketZ = Math.floor(pz / 8);
    const k = `${dimId}:${seed}:${bucketX},${bucketZ}`;
    if (k !== this.cachedKey) {
      this.cachedKey = k;
      this.nearbyPois = getDimensionPoisInRange(px, pz, 72, dimId, seed);
    }
    return this.nearbyPois;
  }

  step(dt, ctx = null) {
    const safeDt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    this.clock += safeDt;
    this.whooshCd = Math.max(0, this.whooshCd - safeDt);
    this.scorchCd = Math.max(0, this.scorchCd - safeDt);

    const out = {
      liftVy: 0,
      forwardBoost: 0,
      resetFall: false,
      geyserWarn: false,
      geyserScorch: false,
      soundCue: null,
      activePoiKind: null,
    };

    const dimId = ctx?.dimId || 'overworld';
    const playerPos = ctx?.playerPos;
    if (!playerPos || dimId === 'overworld') return out;

    const px = Number(playerPos.x) || 0;
    const py = Number(playerPos.y) || 64;
    const pz = Number(playerPos.z) || 0;
    const seed = ctx?.seed ?? 0;
    const gliding = Boolean(ctx?.gliding);
    const lotusActive = Boolean(ctx?.lotusActive);
    const mode = ctx?.mode || 'creative';

    const pois = this.#ensurePois(dimId, seed, px, pz);
    for (const poi of pois) {
      const hDist = Math.hypot(px - poi.x, pz - poi.z);
      if (poi.kind === 'aether_wind_ring') {
        if (hDist <= 3.8 && py >= poi.y - 3.5 && py <= poi.y + 5.5) {
          out.liftVy = Math.max(out.liftVy, 8.6);
          out.forwardBoost = Math.max(out.forwardBoost, gliding ? 10.5 : 5.5);
          out.resetFall = true;
          out.activePoiKind = poi.kind;
          if (this.whooshCd <= 0) {
            this.whooshCd = 0.85;
            out.soundCue = 'updraft';
          }
        }
      } else if (poi.kind === 'pyro_geyser') {
        if (hDist <= 2.6 && py >= poi.y - 0.5 && py <= poi.y + 11) {
          const salt = poi.prx * 1.7 + poi.prz * 2.3;
          const phase = getGeyserPhase(this.clock, salt);
          if (phase === 'rumble') {
            out.geyserWarn = true;
            out.activePoiKind = poi.kind;
          } else if (phase === 'erupting') {
            out.liftVy = Math.max(out.liftVy, gliding ? 11.5 : 9.2);
            out.resetFall = true;
            out.activePoiKind = poi.kind;
            if (this.whooshCd <= 0) {
              this.whooshCd = 0.85;
              out.soundCue = 'updraft';
            }
            if (py < poi.y + 4.5 && !gliding && !lotusActive && mode === 'survival' && this.scorchCd <= 0) {
              this.scorchCd = 1.2;
              out.geyserScorch = true;
            }
          }
        }
      } else if (poi.kind === 'astral_orrery' || poi.kind === 'astral_lev_spire') {
        if (hDist <= 3.4 && py >= poi.y && py <= poi.y + 12) {
          out.liftVy = Math.max(out.liftVy, 5.4);
          out.resetFall = true;
          out.activePoiKind = poi.kind;
          if (this.whooshCd <= 0) {
            this.whooshCd = 0.85;
            out.soundCue = 'updraft';
          }
        }
      }
    }
    return out;
  }

  buildGeometry(playerPos, dimId = 'overworld', seed = 0, clock = this.clock) {
    if (!playerPos || !dimId || dimId === 'overworld') {
      return { positions: new Float32Array(0), colors: new Float32Array(0) };
    }
    const pos = [];
    const col = [];
    const px = Number(playerPos.x) || 0;
    const py = Number(playerPos.y) || 64;
    const pz = Number(playerPos.z) || 0;
    const t = Number.isFinite(clock) ? clock : this.clock;

    // 1. 異界常駐氛圍微粒（36 顆輕量飄浮粒子，環繞玩家 ±20 XZ / ±10 Y）
    const moteCount = 36;
    for (let i = 0; i < moteCount; i++) {
      const h1 = hash(i, 7, 9103);
      const h2 = hash(i, 19, 4421);
      const h3 = hash(i, 31, 6197);
      let mx, my, mz, sz, rgb;

      if (dimId === 'aetheris') {
        const rx = (h1 - 0.5) * 40 + t * (1.4 + h3 * 0.8);
        const rz = (h2 - 0.5) * 40 + Math.sin(t * 0.7 + i) * 1.6;
        const ry = (h3 - 0.5) * 20 + t * 0.45;
        mx = px + wrapSigned(rx, 20);
        my = py + wrapSigned(ry, 10);
        mz = pz + wrapSigned(rz, 20);
        sz = 0.06 + (i % 3) * 0.02;
        rgb = i % 3 === 0 ? [0.98, 0.92, 0.58] : i % 3 === 1 ? [0.62, 0.98, 0.94] : [0.92, 0.99, 1.0];
      } else if (dimId === 'pyroclasm') {
        const rx = (h1 - 0.5) * 40 + Math.sin(t * 1.5 + i * 1.3) * 1.1;
        const rz = (h2 - 0.5) * 40 + Math.cos(t * 1.2 + i * 0.9) * 1.1;
        const ry = (h3 - 0.5) * 20 + t * (2.6 + h1 * 1.8);
        mx = px + wrapSigned(rx, 20);
        my = py + wrapSigned(ry, 10);
        mz = pz + wrapSigned(rz, 20);
        sz = 0.055 + (i % 2) * 0.03;
        rgb = i % 3 === 0 ? [1.0, 0.82, 0.28] : i % 3 === 1 ? [1.0, 0.44, 0.14] : [0.92, 0.24, 0.12];
      } else {
        // astral_rift
        const rx = (h1 - 0.5) * 40 + Math.sin(t * 0.55 + i * 1.7) * 2.1;
        const rz = (h2 - 0.5) * 40 + Math.cos(t * 0.48 + i * 1.1) * 2.1;
        const ry = (h3 - 0.5) * 20 + Math.sin(t * 0.9 + i) * 1.5;
        mx = px + wrapSigned(rx, 20);
        my = py + wrapSigned(ry, 10);
        mz = pz + wrapSigned(rz, 20);
        const tw = 0.65 + 0.35 * Math.sin(t * 3.8 + i * 2.1);
        sz = 0.065 * tw + 0.025;
        rgb = i % 3 === 0 ? [0.76 * tw, 0.56 * tw, 1.0 * tw] : i % 3 === 1 ? [0.44 * tw, 0.96 * tw, 1.0 * tw] : [1.0 * tw, 0.90 * tw, 0.58 * tw];
      }
      pushMoteBox(pos, col, mx, my, mz, sz, sz, sz, rgb);
    }

    // 2. 近距離互動奇觀特效（48 格內）
    const pois = this.#ensurePois(dimId, seed, px, pz);
    for (const poi of pois) {
      if (Math.hypot(poi.x - px, poi.z - pz) > 48) continue;

      if (poi.kind === 'aether_wind_ring') {
        for (let k = 0; k < 10; k++) {
          const a = t * 2.6 + (k / 10) * Math.PI * 2;
          const rx = poi.x + Math.cos(a) * 2.7;
          const ry = poi.y + Math.sin(a) * 2.7;
          const rz = poi.z + Math.sin(t * 2.0 + k) * 0.55;
          pushMoteBox(pos, col, rx, ry, rz, 0.14, 0.14, 0.32, k % 2 === 0 ? [0.64, 0.98, 0.98] : [1.0, 0.94, 0.68]);
        }
      } else if (poi.kind === 'pyro_geyser') {
        const salt = poi.prx * 1.7 + poi.prz * 2.3;
        const phase = getGeyserPhase(t, salt);
        if (phase === 'rumble') {
          const pulse = 0.55 + 0.45 * Math.sin(t * 14);
          pushMoteBox(pos, col, poi.x, poi.y + 0.65, poi.z, 1.05 * pulse, 0.12, 1.05 * pulse, [1.0, 0.48, 0.12]);
        } else if (phase === 'erupting') {
          for (let k = 0; k < 12; k++) {
            const p = ((t * 2.8 + k / 12) % 1);
            const ex = poi.x + Math.sin(k * 2.4 + t * 5) * (0.3 + p * 0.65);
            const ey = poi.y + 0.6 + p * 9.5;
            const ez = poi.z + Math.cos(k * 1.9 + t * 4) * (0.3 + p * 0.65);
            const s = (1 - p * 0.55) * 0.34;
            pushMoteBox(pos, col, ex, ey, ez, s, s * 1.6, s, k % 2 === 0 ? [1.0, 0.78, 0.22] : [1.0, 0.34, 0.10]);
          }
        }
      } else if (poi.kind === 'astral_orrery' || poi.kind === 'astral_lev_spire') {
        for (let k = 0; k < 10; k++) {
          const p = ((t * 0.8 + k / 10) % 1);
          const a = p * Math.PI * 4 + (k & 1 ? Math.PI : 0) + t * 1.4;
          const ax = poi.x + Math.cos(a) * 1.6;
          const ay = poi.y + 1.0 + p * 9.0;
          const az = poi.z + Math.sin(a) * 1.6;
          pushMoteBox(pos, col, ax, ay, az, 0.14, 0.14, 0.14, k & 1 ? [0.76, 0.52, 1.0] : [0.46, 0.96, 1.0]);
        }
      }
    }

    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
