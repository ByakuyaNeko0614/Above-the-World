// 七大階梯式多階段 Boss、專屬破防機制、紅區預警幾何與召喚星壇觸發系統（純邏輯，不碰 DOM；絕不 import entities.js/structures.js）。
import { B } from './constants.js';
import { isSolid } from './blocks.js';
import { itemOf } from './items.js';
import { sampleAnimationPose, appendRigGeometry } from './models.js';

export const BOSS_DEFS = Object.freeze({
  sylvan_heartwarden: Object.freeze({
    id: 'sylvan_heartwarden',
    i18nKey: 'boss_sylvan_heartwarden',
    name: '古林樹心巨像',
    enName: 'Sylvan Heartwarden',
    dim: 'overworld',
    rigId: 'golem',
    maxHp: 280,
    phases: 2,
    scale: 1.55,
    damage: 6,
    speed: 3.2,
    weakTool: 'axe',
    drop: 1090,
    drops: Object.freeze([Object.freeze([1090, 1]), Object.freeze([1013, 2])]),
    palette: Object.freeze({
      body: [0.34, 0.25, 0.16],
      core: [0.28, 0.88, 0.48],
      head: [0.30, 0.44, 0.22],
      armL: [0.36, 0.27, 0.18],
      armR: [0.36, 0.27, 0.18],
      legL: [0.28, 0.21, 0.14],
      legR: [0.28, 0.21, 0.14],
      crown: [0.46, 0.92, 0.56],
    }),
  }),
  abyssal_leviathan: Object.freeze({
    id: 'abyssal_leviathan',
    i18nKey: 'boss_abyssal_leviathan',
    name: '深海星盤巨獸',
    enName: 'Abyssal Leviathan',
    dim: 'overworld',
    rigId: 'aquatic',
    maxHp: 260,
    phases: 2,
    scale: 1.85,
    damage: 7,
    speed: 3.8,
    aquatic: true,
    drop: 1092,
    drops: Object.freeze([Object.freeze([1092, 1]), Object.freeze([1013, 2])]),
    palette: Object.freeze({
      body: [0.14, 0.36, 0.54],
      head: [0.18, 0.48, 0.68],
      finL: [0.32, 0.84, 0.92],
      finR: [0.32, 0.84, 0.92],
      tail: [0.12, 0.32, 0.48],
    }),
  }),
  ignis_forge_lord: Object.freeze({
    id: 'ignis_forge_lord',
    i18nKey: 'boss_ignis_forge_lord',
    name: '熾核鍛爐霸主',
    enName: 'Ignis Forge-Lord',
    dim: 'pyroclasm',
    rigId: 'golem',
    maxHp: 300,
    phases: 2,
    scale: 1.70,
    damage: 8,
    speed: 3.4,
    drop: 1093,
    drops: Object.freeze([Object.freeze([1093, 1]), Object.freeze([1018, 3])]),
    palette: Object.freeze({
      body: [0.24, 0.14, 0.14],
      core: [1.0, 0.44, 0.12],
      head: [0.34, 0.18, 0.16],
      armL: [0.42, 0.20, 0.16],
      armR: [0.85, 0.38, 0.14],
      legL: [0.22, 0.14, 0.14],
      legR: [0.22, 0.14, 0.14],
      crown: [1.0, 0.68, 0.22],
    }),
  }),
  astral_weaver: Object.freeze({
    id: 'astral_weaver',
    i18nKey: 'boss_astral_weaver',
    name: '星穹織界者',
    enName: 'Astral Weaver',
    dim: 'astral_rift',
    rigId: 'weaver',
    maxHp: 360,
    phases: 3,
    scale: 1.85,
    damage: 9,
    speed: 4.0,
    flying: true,
    drop: 1094,
    drops: Object.freeze([Object.freeze([1094, 1]), Object.freeze([1013, 4])]),
    palette: Object.freeze({
      body: [0.22, 0.16, 0.42],
      core: [0.58, 0.92, 1.0],
      head: [0.34, 0.22, 0.62],
      wingL: [0.52, 0.36, 0.88],
      wingR: [0.52, 0.36, 0.88],
      crown: [0.95, 0.82, 0.44],
    }),
  }),
  aether_archon: Object.freeze({
    id: 'aether_archon',
    i18nKey: 'boss_aether_archon',
    name: '雲穹風暴執政官',
    enName: 'Aether Archon',
    dim: 'aetheris',
    rigId: 'avian',
    maxHp: 240,
    phases: 2,
    scale: 1.75,
    damage: 6,
    speed: 4.4,
    flying: true,
    drop: 1095,
    drops: Object.freeze([Object.freeze([1095, 1]), Object.freeze([1017, 3])]),
    palette: Object.freeze({
      body: [0.84, 0.92, 0.96],
      head: [0.92, 0.96, 1.0],
      wingL: [0.52, 0.88, 0.92],
      wingR: [0.52, 0.88, 0.92],
      tail: [0.68, 0.92, 0.95],
      crown: [0.96, 0.84, 0.48],
    }),
  }),
  crystal_monarch: Object.freeze({
    id: 'crystal_monarch',
    i18nKey: 'boss_crystal_monarch',
    name: '試煉晶王',
    enName: 'Crystal Monarch',
    dim: 'overworld',
    rigId: 'golem',
    maxHp: 250,
    phases: 2,
    scale: 1.60,
    damage: 7,
    speed: 3.3,
    weakTool: 'pickaxe',
    drop: 1096,
    drops: Object.freeze([Object.freeze([1096, 1]), Object.freeze([1006, 4])]),
    palette: Object.freeze({
      body: [0.22, 0.56, 0.64],
      core: [0.68, 0.98, 0.96],
      head: [0.32, 0.72, 0.82],
      armL: [0.28, 0.62, 0.72],
      armR: [0.28, 0.62, 0.72],
      legL: [0.20, 0.48, 0.56],
      legR: [0.20, 0.48, 0.56],
      crown: [0.86, 0.98, 1.0],
    }),
  }),
  obsidian_colossus: Object.freeze({
    id: 'obsidian_colossus',
    i18nKey: 'boss_obsidian_colossus',
    name: '黑曜熔岩巨像',
    enName: 'Obsidian Colossus',
    dim: 'pyroclasm',
    rigId: 'golem',
    maxHp: 320,
    phases: 2,
    scale: 1.80,
    damage: 9,
    speed: 3.0,
    weakTool: 'pickaxe',
    drop: 1097,
    drops: Object.freeze([Object.freeze([1097, 1]), Object.freeze([1008, 1])]),
    palette: Object.freeze({
      body: [0.14, 0.12, 0.18],
      core: [0.96, 0.36, 0.14],
      head: [0.20, 0.16, 0.24],
      armL: [0.24, 0.18, 0.26],
      armR: [0.24, 0.18, 0.26],
      legL: [0.14, 0.12, 0.16],
      legR: [0.14, 0.12, 0.16],
      crown: [1.0, 0.52, 0.20],
    }),
  }),
});

function pushSolidBox(pos, col, cx, cy, cz, hx, hy, hz, rgb) {
  const shades = [0.85, 0.72, 1.0, 0.60, 0.90, 0.78];
  const faces = [
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
    [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  for (let f = 0; f < 6; f++) {
    const sh = shades[f];
    const r = rgb[0] * sh, g = rgb[1] * sh, b = rgb[2] * sh;
    const fc = faces[f];
    const q = new Array(4);
    for (let i = 0; i < 4; i++) {
      q[i] = [cx + fc[i][0] * hx, cy + fc[i][1] * hy, cz + fc[i][2] * hz];
    }
    pos.push(
      q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2][0], q[2][1], q[2][2],
      q[0][0], q[0][1], q[0][2], q[2][0], q[2][1], q[2][2], q[3][0], q[3][1], q[3][2],
    );
    for (let v = 0; v < 6; v++) col.push(r, g, b);
  }
}

function hasLineOfSightObstacle(world, a, b) {
  if (!world) return false;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  const steps = Math.max(2, Math.ceil(dist * 2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const bx = Math.floor(a.x + dx * t);
    const by = Math.floor(a.y + dy * t);
    const bz = Math.floor(a.z + dz * t);
    const blk = world.get(bx, by, bz);
    if (isSolid(blk) && blk !== B.Water && blk !== B.HotSpring) return true;
  }
  return false;
}

export class BossManager {
  activeBoss = null;
  floatingEvents = [];
  defeatedSet = new Set();
  clock = 0;

  clear() {
    this.activeBoss = null;
    this.floatingEvents.length = 0;
  }

  getActiveBoss() {
    return this.activeBoss;
  }

  spawnBoss(bossId, pos = { x: 0, y: 70, z: 0 }, dim = 'overworld', altarKey = null) {
    const def = BOSS_DEFS[bossId];
    if (!def) return null;
    const x = Number(pos.x) || 0;
    const y = Number(pos.y) || 70;
    const z = Number(pos.z) || 0;
    const aKey = altarKey || `${dim}:${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
    const anchors = def.id === 'astral_weaver'
      ? [
          { idx: 0, x: x + 11, y: y + 6, z, alive: true, hp: 30 },
          { idx: 1, x: x - 11, y: y + 6, z: z + 6, alive: true, hp: 30 },
          { idx: 2, x: x - 11, y: y + 6, z: z - 6, alive: true, hp: 30 },
        ]
      : null;

    this.activeBoss = {
      id: def.id,
      name: def.name,
      enName: def.enName,
      rigId: def.rigId,
      dim: dim || def.dim || 'overworld',
      altarKey: aKey,
      x,
      y,
      z,
      homeX: x,
      homeY: y,
      homeZ: z,
      yaw: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      phase: 1,
      maxPhases: def.phases || 2,
      scale: def.scale || 1.6,
      height: 2.8 * (def.scale || 1.6),
      damage: def.damage || 6,
      speed: def.speed || 3.4,
      shellIntegrity: (def.id === 'sylvan_heartwarden' || def.id === 'crystal_monarch') ? 100 : 0,
      overheated: false,
      overheatAcc: 0,
      stunTimer: 0,
      shielded: Boolean(anchors),
      anchors,
      gravityPulse: false,
      telegraphTimer: 0,
      telegraphMax: 1.0,
      telegraphKind: 'slam',
      telegraphX: x,
      telegraphY: y,
      telegraphZ: z,
      telegraphRadius: 4.5,
      attackCooldown: 1.6,
      hitFlash: 0,
      animPhase: 0,
      dead: false,
    };
    return this.activeBoss;
  }

  breakAnchor(idx) {
    const boss = this.activeBoss;
    if (!boss || !Array.isArray(boss.anchors) || !boss.anchors[idx]) return false;
    if (!boss.anchors[idx].alive) return false;
    boss.anchors[idx].alive = false;
    boss.shielded = boss.anchors.some(a => a.alive);
    if (!boss.shielded) {
      boss.stunTimer = Math.max(boss.stunTimer || 0, 2.2);
    }
    return true;
  }

  applyFrostOrb(pos = null) {
    const boss = this.activeBoss;
    if (!boss || boss.dead) return { cooled: false, stunned: false };
    if (boss.id !== 'ignis_forge_lord') return { cooled: false, stunned: false };
    if (pos && Math.hypot((pos.x ?? boss.x) - boss.x, (pos.z ?? boss.z) - boss.z) > 14) {
      return { cooled: false, stunned: false };
    }
    boss.overheated = false;
    boss.overheatAcc = 0;
    boss.stunTimer = Math.max(boss.stunTimer || 0, 3.5);
    this.floatingEvents.push({
      x: boss.x,
      y: boss.y + boss.height + 0.5,
      z: boss.z,
      vy: 1.2,
      age: 0,
      maxLife: 0.9,
      color: [0.55, 0.94, 1.0],
    });
    return { cooled: true, stunned: true };
  }

  damageBoss(amount, weaponCtx = {}, attackerPos = null, opts = null) {
    const boss = this.activeBoss;
    if (!boss || boss.dead) return { damage: 0, killed: false, drops: [] };

    const raw = Math.max(1, Number(amount) || 1);
    const it = weaponCtx?.weaponId ? itemOf(weaponCtx.weaponId) : null;
    const toolType = weaponCtx?.toolType || it?.toolType || null;
    const projKind = weaponCtx?.projectileKind || null;

    let dmg = raw;
    const precomputed = Boolean(weaponCtx?.precomputed);

    if (boss.id === 'sylvan_heartwarden' && boss.phase === 1) {
      if (toolType === 'axe') {
        boss.shellIntegrity = Math.max(0, boss.shellIntegrity - dmg);
      } else if (boss.shellIntegrity > 0) {
        dmg *= 0.85;
      }
    } else if (boss.id === 'crystal_monarch') {
      if (toolType === 'pickaxe') {
        if (!precomputed) dmg *= 2.2;
        boss.shellIntegrity = Math.max(0, boss.shellIntegrity - dmg);
      } else if (boss.shellIntegrity > 0) {
        dmg *= 0.85;
      }
    } else if (boss.id === 'obsidian_colossus' && toolType === 'pickaxe') {
      if (!precomputed) dmg *= 1.8;
    } else if (boss.id === 'ignis_forge_lord') {
      if (projKind === 'frost_orb') {
        this.applyFrostOrb({ x: boss.x, y: boss.y, z: boss.z });
        if (!precomputed) dmg *= 1.5;
      } else if (boss.overheated) {
        dmg *= 0.2;
      } else if (boss.stunTimer > 0) {
        dmg *= 1.4;
      }
    } else if (boss.id === 'astral_weaver') {
      const aliveAnchors = Array.isArray(boss.anchors) && boss.anchors.some(a => a.alive);
      boss.shielded = aliveAnchors;
      if (aliveAnchors) {
        dmg *= 0.15;
      }
    }

    const finalDmg = Math.max(1, Math.round(dmg));
    boss.hp = Math.max(0, boss.hp - finalDmg);
    boss.hitFlash = 0.24;

    if (boss.hp > 0) {
      const hpRatio = boss.hp / Math.max(1, boss.maxHp);
      const prevPhase = boss.phase;
      if (boss.maxPhases >= 3) {
        if (hpRatio <= 0.33 && boss.phase < 3) boss.phase = 3;
        else if (hpRatio <= 0.66 && boss.phase < 2) boss.phase = 2;
      } else if (hpRatio <= 0.50 && boss.phase < 2) {
        boss.phase = 2;
      }
      if (boss.phase !== prevPhase) {
        if (boss.id === 'sylvan_heartwarden') boss.shellIntegrity = 0;
        if (boss.id === 'astral_weaver') {
          boss.gravityPulse = true;
          if (boss.phase === 3 && Array.isArray(boss.anchors)) {
            for (const a of boss.anchors) a.alive = true;
            boss.shielded = true;
          }
        }
        boss._pendingPhaseCb = true;
      }
    }

    if (attackerPos) {
      const dx = boss.x - attackerPos.x;
      const dz = boss.z - attackerPos.z;
      const d = Math.hypot(dx, dz) || 1;
      boss.x += (dx / d) * 0.22;
      boss.z += (dz / d) * 0.22;
    }

    this.floatingEvents.push({
      x: boss.x,
      y: boss.y + boss.height + 0.4,
      z: boss.z,
      vy: 1.4,
      age: 0,
      maxLife: 0.75,
      color: weaponCtx?.isCrit ? [1.0, 0.88, 0.28] : [1.0, 0.92, 0.84],
    });

    if (boss.hp <= 0) {
      boss.dead = true;
      const def = BOSS_DEFS[boss.id];
      const drops = def?.drops ? def.drops.map(d => [d[0], d[1]]) : [];
      if (opts?.defeatedBosses) {
        if (boss.altarKey) opts.defeatedBosses.add(boss.altarKey);
        opts.defeatedBosses.add(boss.id);
      }
      if (boss.altarKey) this.defeatedSet.add(boss.altarKey);
      this.defeatedSet.add(boss.id);
      for (const [did, qty] of drops) {
        opts?.onDrop?.(did, qty);
      }
      const altarPos = { x: boss.homeX, y: boss.homeY, z: boss.homeZ, dim: boss.dim, altarKey: boss.altarKey };
      const defeatedId = boss.id;
      this.activeBoss = null;
      return {
        damage: finalDmg,
        killed: true,
        bossId: defeatedId,
        drops,
        altarPos,
      };
    }

    return {
      damage: finalDmg,
      killed: false,
      shielded: Boolean(boss.shielded),
      overheated: Boolean(boss.overheated),
    };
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

    const boss = this.activeBoss;
    if (!boss || boss.dead) return null;

    if (playerCtx?.worldDifficulty === 'peaceful') {
      this.activeBoss = null;
      return null;
    }

    boss.hitFlash = Math.max(0, (boss.hitFlash || 0) - safeDt);
    boss.stunTimer = Math.max(0, (boss.stunTimer || 0) - safeDt);
    boss.animPhase += safeDt * (boss.phase >= 2 ? 5.2 : 3.2);

    // 階段轉換
    const hpRatio = boss.hp / Math.max(1, boss.maxHp);
    const prevPhase = boss.phase;
    if (boss.maxPhases >= 3) {
      if (hpRatio <= 0.33 && boss.phase < 3) boss.phase = 3;
      else if (hpRatio <= 0.66 && boss.phase < 2) boss.phase = 2;
    } else if (hpRatio <= 0.50 && boss.phase < 2) {
      boss.phase = 2;
    }
    if (boss.phase !== prevPhase) {
      if (boss.id === 'sylvan_heartwarden') boss.shellIntegrity = 0;
      if (boss.id === 'astral_weaver') {
        boss.gravityPulse = true;
        if (boss.phase === 3 && Array.isArray(boss.anchors)) {
          for (const a of boss.anchors) a.alive = true;
          boss.shielded = true;
        }
      }
      boss._pendingPhaseCb = true;
    }
    if (boss._pendingPhaseCb) {
      boss._pendingPhaseCb = false;
      options?.onPhaseChange?.(boss);
    }

    // 熾核鍛爐霸主：溫泉冷卻 + 過熱蓄能（覆蓋 boss.y - 0.2 至 boss.y - 2.2 高度）
    if (boss.id === 'ignis_forge_lord') {
      let inHotSpring = false;
      if (world) {
        const bx = Math.floor(boss.x), bz = Math.floor(boss.z);
        for (let dy = 0; dy <= 2; dy++) {
          if (world.get(bx, Math.floor(boss.y - 0.2 - dy), bz) === B.HotSpring) {
            inHotSpring = true;
            break;
          }
        }
      }
      if (inHotSpring) {
        if (boss.overheated) {
          boss.overheated = false;
          boss.stunTimer = Math.max(boss.stunTimer, 2.5);
        }
      } else if (boss.stunTimer <= 0) {
        boss.overheatAcc += safeDt;
        if (boss.overheatAcc >= 14) {
          boss.overheatAcc = 0;
          boss.overheated = true;
        }
      }
    }

    if (boss.stunTimer > 0) return boss;

    const pPos = playerCtx?.pos;
    if (pPos && playerCtx?.mode !== 'spectator') {
      const dx = pPos.x - boss.x;
      const dz = pPos.z - boss.z;
      const dist = Math.hypot(dx, dz) || 1;
      boss.yaw = Math.atan2(-dx, -dz);

      // 移動靠近
      if (boss.telegraphTimer <= 0 && dist > 3.2) {
        const moveSpd = boss.speed * (boss.phase >= 2 ? 1.25 : 1.0);
        const nx = boss.x + (dx / dist) * moveSpd * safeDt;
        const nz = boss.z + (dz / dist) * moveSpd * safeDt;
        boss.x = nx;
        boss.z = nz;
      }

      if (boss.telegraphTimer > 0) {
        boss.telegraphTimer -= safeDt;
        if (boss.telegraphTimer <= 0) {
          boss.telegraphTimer = 0;
          boss.attackCooldown = boss.phase >= 2 ? 1.9 : 2.6;
          const hitDist = Math.hypot(pPos.x - boss.telegraphX, pPos.z - boss.telegraphZ);
          const blockedByPillar = boss.id === 'abyssal_leviathan'
            && boss.telegraphKind === 'beam'
            && hasLineOfSightObstacle(world, { x: boss.x, y: boss.y + 1.4, z: boss.z }, { x: pPos.x, y: pPos.y + 1.0, z: pPos.z });
          if (!blockedByPillar && hitDist <= boss.telegraphRadius && playerCtx?.mode === 'survival') {
            options?.onBossAttack?.(boss, boss.telegraphKind, boss.damage + (boss.phase - 1) * 2, { x: boss.x, y: boss.y, z: boss.z });
          }
        }
      } else {
        boss.attackCooldown -= safeDt;
        if (boss.attackCooldown <= 0 && dist <= 18) {
          boss.telegraphMax = boss.phase >= 2 ? 0.85 : 1.15;
          boss.telegraphTimer = boss.telegraphMax;
          boss.telegraphX = pPos.x;
          boss.telegraphY = pPos.y;
          boss.telegraphZ = pPos.z;
          boss.telegraphRadius = boss.id === 'ignis_forge_lord' ? 5.2 : 4.2;
          boss.telegraphKind = boss.id === 'abyssal_leviathan' ? 'beam'
            : boss.id === 'astral_weaver' ? 'star_barrage'
              : 'slam';
          options?.onTelegraph?.(boss);
        }
      }
    }
    return boss;
  }

  checkAltarProximity(world, playerPos, dim = 'overworld', defeatedBosses = null, worldDifficulty = 'normal') {
    if (worldDifficulty === 'peaceful' || this.activeBoss || !world?.blockEntities?.map || !playerPos) return null;
    const prefix = `${dim}:`;
    for (const [k, ent] of world.blockEntities.map) {
      if (!k.startsWith(prefix) || ent?.type !== 'boss_altar') continue;
      if (ent.awakened) continue;
      if (defeatedBosses?.has?.(k) || this.defeatedSet.has(k)) continue;
      const [, coords] = k.split(':');
      const [ax, ay, az] = coords.split(',').map(Number);
      if (world.get(ax, ay, az) !== B.BossAltar) continue;
      const dist = Math.hypot(ax + 0.5 - playerPos.x, ay - playerPos.y, az + 0.5 - playerPos.z);
      if (dist <= 22) {
        ent.awakened = true;
        world.blockEntities.set(dim, ax, ay, az, ent);
        return this.spawnBoss(ent.bossId, { x: ax + 0.5, y: ay + 1, z: az + 0.5 }, dim, k);
      }
    }
    return null;
  }

  interactAltar(world, x, y, z, dim = 'overworld', opts = null) {
    if (!world?.blockEntities) return { ok: false, reason: 'not_altar' };
    const ent = world.blockEntities.get(dim, x, y, z);
    if (!ent || ent.type !== 'boss_altar') return { ok: false, reason: 'not_altar' };
    if (this.activeBoss) return { ok: false, reason: 'busy' };
    if (opts?.worldDifficulty === 'peaceful') return { ok: false, reason: 'peaceful' };
    if (opts?.mode === 'survival' && typeof opts?.consumeEssence === 'function') {
      if (!opts.consumeEssence()) return { ok: false, reason: 'need_essence' };
    }
    ent.awakened = true;
    world.blockEntities.set(dim, x, y, z, ent);
    const altarKey = `${dim}:${x},${y},${z}`;
    const boss = this.spawnBoss(ent.bossId, { x: x + 0.5, y: y + 1, z: z + 0.5 }, dim, altarKey);
    return { ok: Boolean(boss), boss };
  }

  buildGeometry(activeDim = null) {
    const pos = [];
    const col = [];
    const boss = this.activeBoss;
    if (boss && !boss.dead && (!activeDim || !boss.dim || boss.dim === activeDim)) {
      const def = BOSS_DEFS[boss.id];
      if (def) {
        const animState = boss.telegraphTimer > 0
          ? 'cast'
          : boss.stunTimer > 0
            ? 'sleep'
            : def.aquatic
              ? 'swim'
              : def.flying
                ? 'glide'
                : 'walk';
        const pose = sampleAnimationPose(def.rigId, animState, boss.animPhase, 0, 0);
        const tint = boss.hitFlash > 0
          ? [1.0, 0.22, 0.22, 0.72]
          : boss.overheated
            ? [1.0, 0.48, 0.14, 0.45]
            : boss.stunTimer > 0
              ? [0.55, 0.92, 1.0, 0.45]
              : null;
        appendRigGeometry(pos, col, def.rigId, pose, { x: boss.x, y: boss.y, z: boss.z }, boss.yaw, boss.scale, def.palette, tint);

        // 共鳴錨點水晶（Astral Weaver）
        if (Array.isArray(boss.anchors)) {
          for (const a of boss.anchors) {
            if (!a.alive) continue;
            pushSolidBox(pos, col, a.x, a.y + 0.6 + Math.sin(this.clock * 2.5 + a.idx) * 0.2, a.z, 0.48, 0.75, 0.48, [0.72, 0.44, 1.0]);
          }
        }

        // 紅色地面/區域攻擊預警幾何
        if (boss.telegraphTimer > 0) {
          const rad = boss.telegraphRadius || 4.0;
          const pulse = 0.75 + 0.25 * Math.sin(this.clock * 16);
          const red = [0.98 * pulse, 0.14, 0.12];
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2;
            const wx = boss.telegraphX + Math.cos(ang) * rad;
            const wz = boss.telegraphZ + Math.sin(ang) * rad;
            pushSolidBox(pos, col, wx, boss.telegraphY + 0.12, wz, 0.42, 0.12, 0.42, red);
          }
          pushSolidBox(pos, col, boss.telegraphX, boss.telegraphY + 0.10, boss.telegraphZ, 0.65, 0.08, 0.65, [0.96, 0.18, 0.16]);
        }
      }
    }

    for (const fe of this.floatingEvents) {
      const sz = 0.09;
      const c = fe.color || [1, 0.85, 0.3];
      pos.push(fe.x - sz, fe.y, fe.z, fe.x + sz, fe.y, fe.z, fe.x, fe.y + sz * 1.8, fe.z);
      for (let v = 0; v < 3; v++) col.push(c[0], c[1], c[2]);
    }

    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }
}
