// 戰鬥傷害運算、弧形掃擊、R 鍵翻滾無敵幀、星紋圓盾格擋與世界難度常數（純邏輯，不碰 DOM；絕不 import bosses.js）。
import { itemOf } from './items.js';

export const WORLD_DIFFICULTIES = Object.freeze(['peaceful', 'normal', 'hardcore']);

export function computeWeaponHit(attackerState, targetMob, weaponSlot, isCrit = false, heldBlock = null) {
  const it = weaponSlot?.id ? itemOf(weaponSlot.id) : null;
  const projKind = attackerState?.projectileKind
    || ((weaponSlot?.id === 1045 || weaponSlot?.id === 1046 || weaponSlot?.isProjectile) ? 'arrow' : null);

  let base = 2;
  if (it) {
    if (typeof it.damage === 'number') base = it.damage;
    else if (typeof weaponSlot?.damage === 'number') base = weaponSlot.damage;
    else if (it.toolType === 'pickaxe') base = 2 + (it.tier || 1);
    else if (it.toolType === 'axe') base = 3 + (it.tier || 1);
    else if (it.toolType === 'shovel') base = 1.5 + (it.tier || 1);
    else base = 2;
  } else if (typeof weaponSlot?.damage === 'number') {
    base = weaponSlot.damage;
  } else if (heldBlock) {
    base = 2;
  }

  if (weaponSlot?.affixes?.includes('sharpness')) {
    base += 3;
  }
  const sharpLvl = Number(weaponSlot?.enchants?.sharpness) || 0;
  if (sharpLvl > 0) base += sharpLvl * 1.5;
  const fireLvl = Number(weaponSlot?.enchants?.fire_aspect) || 0;
  if (fireLvl > 0) base += fireLvl * 2;
  const powLvl = Number(weaponSlot?.enchants?.power) || 0;
  if (projKind === 'arrow' && powLvl > 0) base *= 1 + powLvl * 0.25;
  if (attackerState?.strengthBuff) base *= 1.4;

  const rawCharge = attackerState?.charge;
  const charge = typeof rawCharge === 'number' && Number.isFinite(rawCharge)
    ? Math.max(0, Math.min(1, rawCharge))
    : 1;
  const chargeScale = 0.2 + 0.8 * charge * charge;
  const effectiveCrit = Boolean(isCrit && charge >= 0.8);
  const allowKnockback = charge >= 0.8;

  let mult = effectiveCrit ? 1.5 : 1.0;
  let immune = false;
  let cooled = false;
  let stunDuration = 0;

  const mobType = targetMob?.type || targetMob?.id || '';
  if (mobType === 'crystal_golem') {
    if (projKind === 'arrow') {
      immune = true;
      mult = 0;
    } else if (it?.toolType === 'pickaxe') {
      mult *= 2.2;
    }
  } else if (mobType === 'umbra_stalker') {
    const lightLvl = Math.max(
      Number(attackerState?.voxelLight) || 0,
      Number(targetMob?.light) || 0,
      Number(targetMob?.lightLevel) || 0,
    );
    if (lightLvl >= 9) mult *= 2.0;
  } else if (mobType === 'sylvan_heartwarden' && (targetMob?.phase ?? 1) === 1) {
    if (it?.toolType === 'axe') mult *= 2.0;
  } else if (mobType === 'crystal_monarch') {
    if (it?.toolType === 'pickaxe') mult *= 2.2;
  } else if (mobType === 'obsidian_colossus') {
    if (it?.toolType === 'pickaxe') mult *= 1.8;
  } else if (mobType === 'ignis_forge_lord' && projKind === 'frost_orb') {
    cooled = true;
    stunDuration = 3.5;
    mult *= 1.5;
  }

  const damage = immune ? 0 : Math.max(1, Math.round(base * mult * chargeScale));
  return {
    damage,
    crit: Boolean(effectiveCrit && !immune),
    knockback: allowKnockback && !immune,
    charge,
    immune,
    weakness: mult > (effectiveCrit ? 1.5 : 1.0),
    cooled,
    stunDuration,
    fireAspect: fireLvl,
  };
}

export function sweepMeleeTargets(player, mobs = [], range = 3.4, arcCos = 0.45) {
  if (!player || !Array.isArray(mobs) || mobs.length === 0) return [];
  const origin = typeof player.eye === 'function'
    ? player.eye()
    : { x: player.pos?.x ?? 0, y: (player.pos?.y ?? 0) + 1.4, z: player.pos?.z ?? 0 };
  const dir = typeof player.direction === 'function'
    ? player.direction()
    : { x: -Math.sin(player.yaw || 0), y: 0, z: -Math.cos(player.yaw || 0) };
  const dLen = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const fx = dir.x / dLen, fy = dir.y / dLen, fz = dir.z / dLen;

  const hits = [];
  for (const mob of mobs) {
    if (!mob || mob.dead || (mob.hp ?? 1) <= 0) continue;
    const mx = mob.x ?? 0;
    const my = (mob.y ?? 0) + (mob.height ? mob.height * 0.5 : 0.7);
    const mz = mob.z ?? 0;
    const dx = mx - origin.x;
    const dy = my - origin.y;
    const dz = mz - origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > range) continue;
    const inv = dist > 1e-6 ? 1 / dist : 1;
    const dot = dist > 1e-6 ? (dx * inv * fx + dy * inv * fy + dz * inv * fz) : 1;
    if (dot < arcCos) continue;

    const hDist = Math.hypot(dx, dz) || 1;
    const kx = (dx / hDist) * 5.2;
    const ky = 2.6;
    const kz = (dz / hDist) * 5.2;
    hits.push({
      mob,
      dist,
      dot,
      knockback: { x: kx, y: ky, z: kz, kx, ky, kz },
    });
  }

  hits.sort((a, b) => a.dist - b.dist);
  return hits;
}

export function tryDodgeRoll(state, keys) {
  if (!state || state.dead || state.mode === 'spectator' || (state.sleeping || 0) > 0) return false;
  if ((state.dodgeCooldown || 0) > 0) return false;

  const yaw = state.player?.yaw || 0;
  let fwd = 0;
  let strafe = 0;
  if (keys?.has?.('KeyW')) fwd += 1;
  if (keys?.has?.('KeyS')) fwd -= 1;
  if (keys?.has?.('KeyD')) strafe += 1;
  if (keys?.has?.('KeyA')) strafe -= 1;
  if (fwd === 0 && strafe === 0) fwd = 1;

  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let dx = fx * fwd + rx * strafe;
  let dz = fz * fwd + rz * strafe;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;

  state.dodgeIframes = 0.28;
  state.dodgeCooldown = 1.1;
  state.dodgeDir = { x: dx, z: dz };
  if (state.player) {
    state.player.vx = dx * 9.5;
    state.player.vz = dz * 9.5;
  }
  return true;
}

export function stepDodge(state, dt) {
  if (!state || dt <= 0) {
    return { dodging: (state?.dodgeIframes || 0) > 0, invulnerable: (state?.dodgeIframes || 0) > 0 };
  }
  state.dodgeIframes = Math.max(0, (state.dodgeIframes || 0) - dt);
  state.dodgeCooldown = Math.max(0, (state.dodgeCooldown || 0) - dt);
  return {
    dodging: state.dodgeIframes > 0,
    invulnerable: state.dodgeIframes > 0,
    dir: state.dodgeDir || { x: 0, z: -1 },
  };
}

export function applyIncomingDamage(state, rawDmg, sourcePos = null, reason = 'mob', armorStats = null, opts = null) {
  if (!state || state.mode !== 'survival' || state.dead || rawDmg <= 0) {
    return { damage: 0, applied: 0, blocked: false, reflected: false, dodged: false, event: null, events: [], dead: false };
  }
  if (state.worldDifficulty === 'peaceful') {
    return { damage: 0, applied: 0, blocked: false, reflected: false, dodged: false, event: null, events: [], dead: false };
  }
  if ((state.dodgeIframes || 0) > 0) {
    return { damage: 0, applied: 0, blocked: false, reflected: false, dodged: true, event: null, events: [], dead: false };
  }

  let dmg = rawDmg;
  if (state.worldDifficulty === 'hardcore') {
    dmg *= 1.5;
  }

  let blocked = false;
  let reflected = false;
  const heldSlot = state.heldItem || (Array.isArray(state.inventory) ? state.inventory[(state.selected || 1) - 1] : null);
  const hasShield = heldSlot?.id === 1085;
  const isBlocking = Boolean(state.shieldBlocking || (state.shieldUntil || 0) > (opts?.nowSec ?? 0));

  if (hasShield && isBlocking) {
    let frontal = true;
    if (sourcePos && state.player?.pos) {
      const yaw = state.player.yaw || 0;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const sx = sourcePos.x - state.player.pos.x;
      const sz = sourcePos.z - state.player.pos.z;
      const sLen = Math.hypot(sx, sz);
      if (sLen > 1e-4) {
        frontal = ((sx / sLen) * fx + (sz / sLen) * fz) >= 0.15;
      }
    }
    if (frontal) {
      if (opts?.isProjectile) {
        blocked = true;
        reflected = true;
        return {
          damage: 0,
          applied: 0,
          blocked: true,
          reflected: true,
          dodged: false,
          dead: false,
          thornsDamage: 0,
          event: null,
        };
      }
      dmg *= 0.30; // 星紋圓盾減免 70% 正面傷害
      blocked = true;
    }
  }

  const def = opts?.ignoreArmor ? 0 : Math.max(0, Number(armorStats?.defense) || 0);
  const prot = opts?.ignoreArmor ? 0 : Math.max(0, Number(armorStats?.protLevel) || 0);
  dmg *= Math.max(0.22, 1 - def * 0.032);
  if (prot > 0) dmg *= Math.max(0.52, 1 - prot * 0.04);
  if ((state.prismAegisUntil || 0) > (opts?.nowSec ?? 0)) dmg *= 0.45;
  const finalDmg = Math.max(1, Math.round(dmg));
  const thornsLvl = Number(armorStats?.thorns) || 0;
  const thornsDamage = (!opts?.ignoreArmor && thornsLvl > 0 && sourcePos) ? thornsLvl * 2 : 0;

  state.health = Math.max(0, (state.health ?? 20) - finalDmg);
  state.lastDamageAgo = 0;
  state.regenAcc = 0;

  const px = state.player?.pos?.x ?? 0;
  const py = (state.player?.pos?.y ?? 65) + 1.5;
  const pz = state.player?.pos?.z ?? 0;
  const evt = {
    x: px,
    y: py,
    z: pz,
    amount: finalDmg,
    crit: false,
    blocked,
    reason,
    color: blocked ? [0.45, 0.88, 1.0] : [1.0, 0.30, 0.26],
  };

  return {
    damage: finalDmg,
    applied: finalDmg,
    blocked,
    reflected,
    dodged: false,
    event: evt,
    events: [evt],
    thornsDamage,
    dead: state.health === 0,
  };
}
