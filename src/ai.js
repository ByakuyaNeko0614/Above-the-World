// 3D 體素 A* 尋路、群聚轉向與生物行為狀態機（純邏輯，不碰 DOM）。
import { HEIGHT, B } from './constants.js';
import { isSolid } from './blocks.js';

export const MOB_AI_STATES = Object.freeze([
  'idle',
  'wander',
  'flee',
  'pursue',
  'kite',
  'telegraph',
  'attack',
  'stunned',
  'dead',
]);

function isHazard(blkId, lavaSafe) {
  return blkId === B.Cactus || blkId === B.Campfire || (!lavaSafe && blkId === B.Lava);
}

function isPassableCell(world, x, y, z, opts) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
  const { aquatic, flying, lavaSafe, clearanceH } = opts;
  if (y < 1 || y + clearanceH > HEIGHT) return false;
  if (aquatic) {
    for (let dy = 0; dy < clearanceH; dy++) {
      const b = world.get(x, y + dy, z);
      if (b !== B.Water && b !== B.HotSpring) return false;
    }
    return true;
  }
  for (let dy = 0; dy < clearanceH; dy++) {
    const b = world.get(x, y + dy, z);
    if (isSolid(b) || isHazard(b, lavaSafe)) return false;
  }
  return true;
}

function isStandable(world, x, y, z, opts) {
  if (!isPassableCell(world, x, y, z, opts)) return false;
  if (opts.flying || opts.aquatic) return true;
  const below = world.get(x, y - 1, z);
  if (isHazard(below, opts.lavaSafe)) return false;
  return isSolid(below) || (opts.lavaSafe && below === B.Lava);
}

class MinHeap {
  items = [];
  push(item) {
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].f <= this.items[i].f) break;
      const tmp = this.items[p];
      this.items[p] = this.items[i];
      this.items[i] = tmp;
      i = p;
    }
  }
  pop() {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const len = this.items.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1, r = l + 1;
        if (l < len && this.items[l].f < this.items[best].f) best = l;
        if (r < len && this.items[r].f < this.items[best].f) best = r;
        if (best === i) break;
        const tmp = this.items[i];
        this.items[i] = this.items[best];
        this.items[best] = tmp;
        i = best;
      }
    }
    return top;
  }
  get size() {
    return this.items.length;
  }
}

export function findPath3D(world, start, goal, opts = {}) {
  if (!world || !start || !goal ||
      !Number.isFinite(start.x) || !Number.isFinite(start.y) || !Number.isFinite(start.z) ||
      !Number.isFinite(goal.x) || !Number.isFinite(goal.y) || !Number.isFinite(goal.z)) {
    return [];
  }
  const cfg = {
    maxNodes: Math.max(8, Number(opts.maxNodes) || 160),
    stepUp: Math.max(0, Number(opts.stepUp ?? 1)),
    maxDrop: Math.max(0, Number(opts.maxDrop ?? 3)),
    aquatic: Boolean(opts.aquatic),
    flying: Boolean(opts.flying),
    lavaSafe: Boolean(opts.lavaSafe),
    clearanceH: Math.max(1, Number(opts.clearanceH ?? 2)),
  };

  const sx = Math.floor(start.x), sy = Math.floor(start.y), sz = Math.floor(start.z);
  const gx = Math.floor(goal.x), gy = Math.floor(goal.y), gz = Math.floor(goal.z);

  if (!isPassableCell(world, sx, sy, sz, cfg)) return [];
  if (sx === gx && sy === gy && sz === gz) {
    return [{ x: sx + 0.5, y: sy, z: sz + 0.5 }];
  }

  const keyOf = (x, y, z) => `${x},${y},${z}`;
  const hCost = (x, y, z) => Math.abs(x - gx) + Math.abs(y - gy) * 1.15 + Math.abs(z - gz);

  const open = new MinHeap();
  const gScore = new Map();
  const cameFrom = new Map();
  const coords = new Map();
  const closed = new Set();

  const startKey = keyOf(sx, sy, sz);
  gScore.set(startKey, 0);
  coords.set(startKey, [sx, sy, sz]);
  open.push({ key: startKey, x: sx, y: sy, z: sz, g: 0, f: hCost(sx, sy, sz) });

  let bestKey = startKey;
  let bestH = hCost(sx, sy, sz);
  let expanded = 0;

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (open.size > 0 && expanded < cfg.maxNodes) {
    const cur = open.pop();
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);
    expanded++;

    const curH = hCost(cur.x, cur.y, cur.z);
    if (curH < bestH) {
      bestH = curH;
      bestKey = cur.key;
    }

    if (cur.x === gx && cur.y === gy && cur.z === gz) {
      bestKey = cur.key;
      break;
    }

    const neighbors = [];
    for (const [dx, dz] of DIRS) {
      const nx = cur.x + dx, nz = cur.z + dz;
      if (cfg.flying || cfg.aquatic) {
        for (const dy of [0, 1, -1]) {
          const ny = cur.y + dy;
          if (isStandable(world, nx, ny, nz, cfg)) {
            neighbors.push([nx, ny, nz, dy === 0 ? 1 : 1.35]);
          }
        }
      } else {
        const maxY = Math.min(HEIGHT - cfg.clearanceH, cur.y + cfg.stepUp);
        const minY = Math.max(1, cur.y - cfg.maxDrop);
        for (let ny = maxY; ny >= minY; ny--) {
          if (!isStandable(world, nx, ny, nz, cfg)) continue;
          // 上階時確認原位頭頂淨空，避免撞頂穿牆
          if (ny > cur.y) {
            let headroom = true;
            for (let hy = cur.y + cfg.clearanceH; hy < ny + cfg.clearanceH; hy++) {
              if (isSolid(world.get(cur.x, hy, cur.z))) { headroom = false; break; }
            }
            if (!headroom) continue;
          }
          neighbors.push([nx, ny, nz, 1 + Math.abs(ny - cur.y) * 0.35]);
          break;
        }
      }
    }
    if (cfg.flying || cfg.aquatic) {
      for (const dy of [1, -1]) {
        const ny = cur.y + dy;
        if (isStandable(world, cur.x, ny, cur.z, cfg)) {
          neighbors.push([cur.x, ny, cur.z, 1.1]);
        }
      }
    }

    for (const [nx, ny, nz, stepCost] of neighbors) {
      const nk = keyOf(nx, ny, nz);
      if (closed.has(nk)) continue;
      const tg = cur.g + stepCost;
      if (tg < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, tg);
        cameFrom.set(nk, cur.key);
        coords.set(nk, [nx, ny, nz]);
        open.push({ key: nk, x: nx, y: ny, z: nz, g: tg, f: tg + hCost(nx, ny, nz) });
      }
    }
  }

  const rev = [];
  let trace = bestKey;
  while (trace) {
    const pt = coords.get(trace);
    if (pt) rev.push({ x: pt[0] + 0.5, y: pt[1], z: pt[2] + 0.5 });
    trace = cameFrom.get(trace);
  }
  rev.reverse();
  return rev;
}

export function computeFlockSteering(entity, neighbors = [], opts = {}) {
  const sepDist = Math.max(0.2, Number(opts.separationDist ?? opts.sepRadius ?? 2.2));
  const neighDist = Math.max(sepDist, Number(opts.neighborDist ?? opts.cohesionRadius ?? 7.5));
  const ex = entity?.x ?? entity?.pos?.x ?? 0;
  const ey = entity?.y ?? entity?.pos?.y ?? 0;
  const ez = entity?.z ?? entity?.pos?.z ?? 0;

  let sx = 0, sy = 0, sz = 0, sepCount = 0;
  let ax = 0, ay = 0, az = 0;
  let cx = 0, cy = 0, cz = 0, flockCount = 0;

  for (const nb of neighbors) {
    if (!nb || nb === entity) continue;
    const nx = nb.x ?? nb.pos?.x ?? 0;
    const ny = nb.y ?? nb.pos?.y ?? 0;
    const nz = nb.z ?? nb.pos?.z ?? 0;
    const dx = ex - nx, dy = ey - ny, dz = ez - nz;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-6 || d > neighDist) continue;

    flockCount++;
    cx += nx; cy += ny; cz += nz;
    ax += Number(nb.vx) || 0;
    ay += Number(nb.vy) || 0;
    az += Number(nb.vz) || 0;

    if (d < sepDist) {
      const push = (sepDist - d) / Math.max(0.15, d);
      sx += (dx / d) * push;
      sy += (dy / d) * push;
      sz += (dz / d) * push;
      sepCount++;
    }
  }

  let rx = 0, ry = 0, rz = 0;
  if (sepCount > 0) {
    rx += (sx / sepCount) * 1.6;
    ry += (sy / sepCount) * 1.2;
    rz += (sz / sepCount) * 1.6;
  }
  if (flockCount > 0) {
    const cohX = (cx / flockCount) - ex;
    const cohY = (cy / flockCount) - ey;
    const cohZ = (cz / flockCount) - ez;
    const cLen = Math.hypot(cohX, cohY, cohZ) || 1;
    rx += (cohX / cLen) * 0.9;
    ry += (cohY / cLen) * 0.5;
    rz += (cohZ / cLen) * 0.9;

    const aLen = Math.hypot(ax, ay, az);
    if (aLen > 1e-5) {
      rx += (ax / aLen) * 0.6;
      ry += (ay / aLen) * 0.3;
      rz += (az / aLen) * 0.6;
    }
  }

  const mLen = Math.hypot(rx, ry, rz);
  if (mLen > 1.0) {
    rx /= mLen;
    ry /= mLen;
    rz /= mLen;
  }
  return { x: rx, y: ry, z: rz };
}

export function stepMobAI(mob, world, playerCtx, dt, allMobs = []) {
  const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (!mob) return { state: 'dead', didAttack: false, telegraphProgress: 0 };

  if ((mob.hp ?? 1) <= 0 || mob.state === 'dead') {
    mob.state = 'dead';
    mob.vx = 0;
    mob.vz = 0;
    mob.telegraphProgress = 0;
    return { state: 'dead', didAttack: false, telegraphProgress: 0 };
  }

  if ((mob.stunTimer || 0) > 0) {
    mob.stunTimer = Math.max(0, mob.stunTimer - stepDt);
    mob.state = 'stunned';
    mob.vx = 0;
    mob.vz = 0;
    mob.telegraphProgress = 0;
    return { state: 'stunned', didAttack: false, telegraphProgress: 0 };
  }

  mob.attackCooldown = Math.max(0, (mob.attackCooldown || 0) - stepDt);
  mob.pathCooldown = Math.max(0, (mob.pathCooldown || 0) - stepDt);
  mob.stateTimer = (mob.stateTimer || 0) + stepDt;

  const isHostile = Boolean(mob.hostile || mob.role === 'hostile');
  const pPos = playerCtx?.pos;
  const playerTargetable = Boolean(
    pPos &&
    !playerCtx.dead &&
    playerCtx.mode !== 'spectator' &&
    playerCtx.mode !== 'creative' &&
    playerCtx.difficulty !== 'peaceful' &&
    playerCtx.worldDifficulty !== 'peaceful'
  );

  const dxP = pPos ? (pPos.x - mob.x) : 0;
  const dyP = pPos ? (pPos.y - mob.y) : 0;
  const dzP = pPos ? (pPos.z - mob.z) : 0;
  const distToPlayer = pPos ? Math.hypot(dxP, dyP, dzP) : Infinity;
  const aggroRange = mob.aggroRange ?? 16;
  const attackRange = mob.attackRange ?? 2.2;
  const speed = mob.speed ?? 3.0;
  const isRanged = mob.attackType === 'ranged' || Boolean(mob.ranged);

  let didAttack = false;
  let moveX = 0;
  let moveZ = 0;

  if (isHostile && playerTargetable && distToPlayer <= aggroRange) {
    const kiteMin = mob.kiteMin ?? 5.0;
    const kiteMax = mob.kiteMax ?? 10.5;
    const teleDur = Math.max(0.15, mob.telegraphDuration ?? 0.45);

    if (mob.state === 'telegraph') {
      mob.telegraphProgress = Math.min(1, (mob.telegraphProgress || 0) + stepDt / teleDur);
      mob.yaw = Math.atan2(-dxP, -dzP);
      if (mob.telegraphProgress >= 1) {
        mob.state = 'attack';
        mob.stateTimer = 0;
        mob.attackCooldown = mob.attackInterval ?? 1.2;
        mob.telegraphProgress = 0;
        didAttack = true;
      }
    } else if (mob.state === 'attack') {
      if (mob.stateTimer >= 0.15) {
        mob.state = isRanged && distToPlayer < kiteMin ? 'kite' : 'pursue';
        mob.stateTimer = 0;
      }
    } else if (isRanged && distToPlayer < kiteMin) {
      mob.state = 'kite';
      mob.telegraphProgress = 0;
      const hLen = Math.hypot(dxP, dzP) || 1;
      moveX = -(dxP / hLen) * speed * 0.9;
      moveZ = -(dzP / hLen) * speed * 0.9;
      mob.yaw = Math.atan2(-dxP, -dzP);
    } else if ((isRanged ? distToPlayer <= kiteMax : distToPlayer <= attackRange) && mob.attackCooldown <= 0) {
      mob.state = 'telegraph';
      mob.stateTimer = 0;
      mob.telegraphProgress = Math.min(1, stepDt / teleDur);
      mob.yaw = Math.atan2(-dxP, -dzP);
    } else {
      mob.state = 'pursue';
      mob.telegraphProgress = 0;
      if (mob.pathCooldown <= 0 || !Array.isArray(mob.path) || mob.path.length === 0) {
        mob.path = findPath3D(world, { x: mob.x, y: mob.y, z: mob.z }, pPos, {
          maxNodes: 160,
          stepUp: 1,
          maxDrop: 3,
          aquatic: Boolean(mob.aquatic),
          flying: Boolean(mob.flying),
          lavaSafe: Boolean(mob.lavaSafe),
        });
        mob.pathCooldown = 0.45;
        mob.pathIdx = mob.path.length > 1 ? 1 : 0;
      }
      const wp = (mob.path && mob.path[mob.pathIdx ?? 0]) || pPos;
      const wx = wp.x - mob.x, wz = wp.z - mob.z;
      const wLen = Math.hypot(wx, wz);
      if (wLen < 0.35 && mob.path && mob.pathIdx + 1 < mob.path.length) {
        mob.pathIdx++;
      }
      const target = (mob.path && mob.path[mob.pathIdx ?? 0]) || pPos;
      const tx = target.x - mob.x, tz = target.z - mob.z;
      const tLen = Math.hypot(tx, tz) || 1;
      moveX = (tx / tLen) * speed;
      moveZ = (tz / tLen) * speed;
      mob.yaw = Math.atan2(-tx, -tz);
    }
  } else {
    mob.telegraphProgress = 0;
    if ((mob.fleeTimer || 0) > 0 && pPos) {
      mob.fleeTimer = Math.max(0, mob.fleeTimer - stepDt);
      mob.state = 'flee';
      const hLen = Math.hypot(dxP, dzP) || 1;
      moveX = -(dxP / hLen) * speed * 1.35;
      moveZ = -(dzP / hLen) * speed * 1.35;
      mob.yaw = Math.atan2(-moveX, -moveZ);
    } else {
      if (mob.state !== 'idle' && mob.state !== 'wander') {
        mob.state = 'idle';
        mob.stateTimer = 0;
      }
      if (mob.state === 'idle' && mob.stateTimer > 2.2) {
        mob.state = 'wander';
        mob.stateTimer = 0;
        const ang = ((mob.id || 1) * 1.618 + mob.x * 0.37) % (Math.PI * 2);
        mob.wanderDir = [Math.cos(ang), Math.sin(ang)];
      } else if (mob.state === 'wander') {
        if (mob.stateTimer > 2.8) {
          mob.state = 'idle';
          mob.stateTimer = 0;
        } else {
          const peers = allMobs.filter(m => m !== mob && m.type === mob.type);
          const flock = computeFlockSteering(mob, peers, { separationDist: 2.0, neighborDist: 8.0 });
          const dir = mob.wanderDir || [1, 0];
          const mx = dir[0] * 0.7 + flock.x * 0.45;
          const mz = dir[1] * 0.7 + flock.z * 0.45;
          const mLen = Math.hypot(mx, mz) || 1;
          moveX = (mx / mLen) * speed * 0.55;
          moveZ = (mz / mLen) * speed * 0.55;
          mob.yaw = Math.atan2(-moveX, -moveZ);
        }
      }
    }
  }

  const inWater = Boolean(
    world &&
    !mob.aquatic &&
    !mob.flying &&
    ((b => b === B.Water || b === B.HotSpring)(world.get(Math.floor(mob.x), Math.floor(mob.y + 0.1), Math.floor(mob.z))) ||
     (b => b === B.Water || b === B.HotSpring)(world.get(Math.floor(mob.x), Math.floor(mob.y + 0.6), Math.floor(mob.z)))),
  );
  if (inWater) {
    moveX *= 0.45;
    moveZ *= 0.45;
  }

  mob.vx = moveX;
  mob.vz = moveZ;
  if (Math.abs(moveX) > 1e-4 || Math.abs(moveZ) > 1e-4) {
    const nx = mob.x + moveX * stepDt;
    const nz = mob.z + moveZ * stepDt;
    const bx = Math.floor(nx), bz = Math.floor(nz), by = Math.floor(mob.y);
    if (!mob.flying && !mob.aquatic) {
      const bodyBlk = world.get(bx, by, bz);
      const headBlk = world.get(bx, by + 1, bz);
      const belowBlk = world.get(bx, by - 1, bz);
      if (isSolid(bodyBlk) && !isSolid(headBlk) && !isSolid(world.get(bx, by + 2, bz)) && !isHazard(bodyBlk, Boolean(mob.lavaSafe))) {
        mob.x = nx;
        mob.y = by + 1;
        mob.z = nz;
      } else if (!isSolid(bodyBlk) && !isHazard(bodyBlk, Boolean(mob.lavaSafe)) && (inWater || bodyBlk === B.Water || bodyBlk === B.HotSpring || isSolid(belowBlk) || isSolid(world.get(bx, by - 2, bz)))) {
        mob.x = nx;
        mob.z = nz;
        if (!inWater && !isSolid(belowBlk) && isSolid(world.get(bx, by - 2, bz))) mob.y = by - 1;
      }
    } else {
      mob.x = nx;
      mob.z = nz;
    }
  }

  return {
    state: mob.state,
    didAttack,
    telegraphProgress: mob.telegraphProgress || 0,
  };
}
