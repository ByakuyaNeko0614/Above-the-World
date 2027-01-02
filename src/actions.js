// 玩家互動動作、世界重置、多維度切換、存檔套用與重生控制（從 game.js 抽出）。
import { HEIGHT, B, chunkCoord } from './constants.js';
import { blockOf, blockShape, DEFAULT_HOTBAR } from './blocks.js';
import { elevation, findSpawn, sampleColumn, biomeAt } from './worldgen.js';
import { DIMENSION_IDS, getDimension, findSafeDimLanding } from './dimensions.js';
import { findNearestSettlement, isProtectedSettlementBlock } from './structures.js';
import { QuestSystem } from './quests.js';
import { seedOf } from './noise.js';
import { World } from './world.js';
import { updateLightAround } from './lighting.js';
import { Player, BODY, CROUCH_BODY, collides, overlaps, collectPlayerBoxes, ray, isTorchSupported, resolveTorchMeta } from './physics.js';
import { GAME_MODES } from './state.js';
import { itemOf, isBlockId, canHarvest, damageTool, computeArmorStats as getArmorStats, entryMaxStack } from './items.js';
import { computeWeaponHit, sweepMeleeTargets, tryDodgeRoll, applyIncomingDamage } from './combat.js';
import { addItem, removeItem, consumeItems, countItem } from './inventory.js';
import { unlockRecipesForItem } from './crafting.js';
import { computeAstrolabeClue } from './stations.js';
import { WAYPOINT_COLORS, addWaypoint, normalizeWaypoints } from './waypoints.js';
import { tillGround, waterFarmlandArea, plantCrop, harvestCrop, isFarmCrop, ranchInteract } from './farming.js';
import { grantXp, getEnchantLevel } from './enchanting.js';
import { getActiveFestival } from './codex.js';
import { openSunkenAmphora } from './fishing.js';
import { interactStarMonument } from './dimPhenomena.js';
import { skyState } from './renderer.js';
import { RELIC_SKILLS } from './relics.js';
import { t, localizedBlockName } from './i18n.js';

const $ = (id) => document.getElementById(id);

export function createActions(state, settings, systems, callbacks) {
  const { renderer, audio, minimap, particles, wildlife, weather, falling, fluid, entities, mobSystem, npcSystem, bossManager, glider, resonance, hud, workerPool, relics, vehicles, codex, rails, worldEvents, fishing } = systems;
  const tr = (k, vars) => t(settings.language, k, vars);
  const bName = (id) => localizedBlockName(id, settings.language);

  function cancelSleep() {
    if ((state.sleeping || 0) > 0) {
      state.sleeping = 0;
      const so = $('sleepOverlay');
      if (so) so.hidden = true;
    }
  }

  function completeSleep() {
    state.sleeping = 0;
    const so = $('sleepOverlay');
    if (so) so.hidden = true;
    if (state.worldTime >= 0.48) state.dayCount = (state.dayCount || 0) + 1;
    state.worldTime = 0.06;
    weather.forceClearMorning(state.dayCount, state.worldTime);
    state.health = Math.min(20, state.health + 4);
    systems.mobSystem?.clearHostilesNear?.(state.player.pos, 16);
    hud.renderVitals();
    hud.show(tr('bedSaved'));
    callbacks.autosave?.(false);
  }

  function dismountAll() {
    state.mountedMobId = null;
    if (vehicles?.getPiloted?.()) vehicles.dismount?.(state.player, state.world);
    else vehicles?.dismount?.();
    if (rails?.getRidden?.()) rails.dismount?.(state.player, state.world);
    else rails?.dismount?.();
    state.pilotedVehicleId = null;
    state.riddenCartId = null;
  }

  function grantScaledXp(baseAmount) {
    const base = Math.max(0, Number(baseAmount) || 0);
    if (base <= 0) return;
    const activeFest = getActiveFestival(state.dayCount || 0, weather?.getSeason?.()?.id);
    const evMult = worldEvents?.getModifiers?.(state.world?.activeDim)?.xpMult || 1;
    const festMult = activeFest?.xpMult || 1;
    grantXp(state, Math.max(1, Math.round(base * festMult * evMult)));
  }

  function placeAtSafeSpawn(spawnObj) {
    const sx = spawnObj.x, sy = spawnObj.y, sz = spawnObj.z;
    state.world.load(chunkCoord(sx), chunkCoord(sz));
    const candidate = { x: sx, y: sy, z: sz };
    if (!collides(state.world, candidate)) {
      state.player.pos = candidate;
      return;
    }
    // For beds in 2-block-tall rooms, try adjacent floor tiles before pushing upward onto the roof
    const bx = Math.floor(sx), by = Math.floor(sy), bz = Math.floor(sz);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const adj = { x: bx + dx + 0.5, y: by, z: bz + dz + 0.5 };
      if (!collides(state.world, adj)) {
        state.player.pos = adj;
        return;
      }
    }
    state.player.pos = candidate;
    while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
  }

  function resetTransientStates() {
    dismountAll();
    fishing?.reset?.();
    glider?.reset?.();
    callbacks.onResetDimPhenomena?.();
    state.activeStation = null;
    state._throneCdUntil = 0;
    state._orreryCdUntil = 0;
    state._readArchives = null;
    state.natureStaffHealAt = 0;
    state.lastFestId = '';
    state.shieldBlocking = false;
    state.shieldUntil = 0;
    state.rmbHeld = false;
    state.physAcc = 0;
    state.burnAcc = 0;
    state.springAcc = 0;
  }

  function triggerDeath(reason) {
    cancelSleep();
    dismountAll();
    fishing?.reset?.();
    glider?.reset?.();
    hud.closeInventory?.(false);
    hud.closeJeiModal?.(false);
    hud.closeMapModal?.(false);
    hud.closeCodexModal?.(false);
    const cmdOv = $('cmdOverlay');
    if (cmdOv) cmdOv.hidden = true;
    bossManager?.onPlayerDeath?.(state.world);
    hud.updateBossBar?.(null);
    state.dead = true;
    state.modalMode = 'dead';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
    state.rmbHeld = false;
    state.shieldBlocking = false;
    hud.resetMining();
    if (document.pointerLockElement === callbacks.canvas) document.exitPointerLock();
    $('deathReason').textContent = tr('deathNote', { reason });
    $('deathOverlay').hidden = false;
    callbacks.autosave?.(false);
  }

  function wearArmor(dmgAmount, opts = null) {
    if (state.mode !== 'survival' || dmgAmount <= 0 || opts?.ignoreArmor) return;
    const wear = Math.max(1, Math.floor(dmgAmount / 4));
    let changed = false;
    for (const k of ['head', 'chest', 'legs', 'feet']) {
      const slot = state.equipment?.[k];
      if (!slot) continue;
      const next = damageTool(slot, wear);
      if (next !== slot) changed = true;
      state.equipment[k] = next;
      if (!next) {
        audio?.playBreak?.(B.IronOre);
        hud?.show?.(tr('armorBroke', { name: bName(slot.id) }));
      }
    }
    if (changed) hud?.renderVitals?.();
  }

  function wearHeldShield() {
    if (state.mode !== 'survival') return;
    const slot = state.inventory?.[state.selected - 1];
    if (slot && slot.id === 1085) {
      state.inventory[state.selected - 1] = damageTool(slot, 1);
      hud?.renderHotbar?.();
    }
  }

  function applyDamage(amount, reason, sourcePos = null, opts = null) {
    if (state.mode !== 'survival' || state.dead || amount <= 0) return;
    const isKillReason = reason === 'kill' || reason === '/kill command' || reason === tr('killCommand');
    const effOpts = isKillReason ? { ...(opts || {}), ignoreArmor: true } : opts;
    if (sourcePos || effOpts?.combat) {
      const res = applyIncomingDamage(
        state,
        amount,
        sourcePos,
        reason,
        getArmorStats(state.equipment),
        { ...effOpts, nowSec: performance.now() / 1000 },
      );
      if (res.dodged) return;
      if (res.reflected && effOpts?.projectile) {
        const prj = effOpts.projectile;
        prj.vx = -prj.vx * 1.15;
        prj.vy = Math.abs(prj.vy) * 0.5 + 0.8;
        prj.vz = -prj.vz * 1.15;
        prj.kind = 'bolt';
        prj.age = 0;
        wearHeldShield();
        audio.playBlock?.(true);
        hud.show(tr('shieldBlocked'));
        hud.renderVitals?.();
        return { reflected: true };
      }
      if (res.blocked) {
        wearHeldShield();
        audio.playBlock?.(false);
        hud.show(tr('shieldBlocked'));
      }
      if (res.thornsDamage > 0 && effOpts?.attackerMob && !effOpts.attackerMob.dead) {
        const thRes = mobSystem?.damageMob?.(effOpts.attackerMob, { damage: res.thornsDamage }, null);
        if (thRes?.killed) {
          for (const [did, qty] of (thRes.drops || [])) entities.spawnDrop(did, qty, effOpts.attackerMob.x, effOpts.attackerMob.y + 0.5, effOpts.attackerMob.z);
          state.quests?.onKill?.(effOpts.attackerMob.type, 1);
          if (codex) grantCodexAchievements(codex.recordMob(effOpts.attackerMob.type, true));
          grantScaledXp(effOpts.attackerMob.hostile ? 5 : 2);
        }
      }
      if (res.event) mobSystem?.spawnDamageEvent?.(res.event);
      if (res.damage > 0) {
        cancelSleep();
        wearArmor(amount, effOpts);
        if (sourcePos && state.player?.pos) {
          const dx = state.player.pos.x - sourcePos.x;
          const dz = state.player.pos.z - sourcePos.z;
          const dist = Math.hypot(dx, dz);
          let kx, kz;
          if (dist < 0.15) {
            const yaw = state.player.yaw || 0;
            kx = Math.sin(yaw);
            kz = Math.cos(yaw);
          } else {
            kx = dx / dist;
            kz = dz / dist;
          }
          const submerged = typeof state.world?.get === 'function' && typeof state.player.submerged === 'function' && state.player.submerged(state.world);
          const pushH = res.blocked ? 2.2 : 4.6;
          state.player.vx = kx * pushH;
          state.player.vz = kz * pushH;
          if (submerged) {
            state.player.vy = Math.max(0, state.player.vy || 0);
          } else {
            state.player.vy = Math.max(state.player.vy || 0, res.blocked ? 1.8 : 3.2);
          }
        }
        state.camPitchKick = -0.032;
        state.camRollKick = (Math.random() < 0.5 ? -1 : 1) * 0.035;
        state.camShake = Math.max(state.camShake || 0, 0.022);
        hud.flashHurt?.(Math.min(1, res.damage / 6));
        audio.playHurt?.();
        hud.renderVitals();
      }
      if (res.dead) triggerDeath(reason);
      return;
    }
    cancelSleep();
    const mult = (state.worldDifficulty === 'hardcore' && !isKillReason) ? 1.5 : 1;
    const dmg = Math.max(1, Math.round(amount * mult));
    state.health = Math.max(0, state.health - dmg);
    state.lastDamageAgo = 0;
    state.regenAcc = 0;
    wearArmor(amount, effOpts);
    state.camPitchKick = -0.032;
    state.camRollKick = (Math.random() < 0.5 ? -1 : 1) * 0.030;
    state.camShake = Math.max(state.camShake || 0, 0.020);
    hud.flashHurt?.(Math.min(1, dmg / 6));
    audio.playHurt?.();
    hud.renderVitals();
    if (state.health === 0) triggerDeath(reason);
  }

  function flushChunkEntities() {
    if (!mobSystem || !state.world) return;
    for (const c of state.world.chunks.values()) {
      mobSystem.saveChunkEntities(state.world, state.world.activeDim, c.cx, c.cz);
    }
  }

  function clearHostiles() {
    mobSystem?.clearHostiles?.();
  }

  function dodgeRoll() {
    if (tryDodgeRoll(state, state.keys)) {
      audio.playDodge?.();
      return true;
    }
    return false;
  }

  function dismountMob() {
    if (!state.mountedMobId) return false;
    state.mountedMobId = null;
    hud.show(tr('dismountNotice'));
    return true;
  }

  function handleBossDefeated(res) {
    if (!res?.killed) return;
    if (Array.isArray(res.drops)) {
      for (const [did, qty] of res.drops) {
        entities.spawnDrop(did, qty, res.altarPos.x, res.altarPos.y + 0.6, res.altarPos.z);
      }
    }
    if (res.altarPos?.altarKey) {
      const [, coords] = res.altarPos.altarKey.split(':');
      const [ax, ay, az] = (coords || '').split(',').map(Number);
      if (Number.isInteger(ax) && Number.isInteger(ay) && Number.isInteger(az)) {
        const ent = state.world.blockEntities.get(res.altarPos.dim || state.world.activeDim, ax, ay, az);
        if (ent && ent.type === 'boss_altar') {
          ent.awakened = false;
          state.world.blockEntities.set(res.altarPos.dim || state.world.activeDim, ax, ay, az, ent);
        }
      }
    }
    if (res.bossId) {
      state.quests?.onKill?.(res.bossId, 1);
      if (codex) grantCodexAchievements(codex.recordBoss(res.bossId));
      grantScaledXp(50);
    }
    if (res.bossId === 'astral_weaver') {
      state.astralWings = true;
      const mx = Math.floor(res.altarPos.x) + 2;
      const my = Math.floor(res.altarPos.y);
      const mz = Math.floor(res.altarPos.z);
      if (state.world.get(mx, my, mz) === B.Air && state.world.set(mx, my, mz, B.StarMonument)) {
        onWorldBlockChanged(mx, my, mz, B.StarMonument, false, B.Air, 0);
      }
      hud.show(tr('bossVictoryMonument'));
    } else {
      hud.show(tr('bossDefeated', { name: tr(`boss_${res.bossId}`) }));
    }
    callbacks.autosave?.(false);
  }

  function pickRayEntity(eye, dir, list, getCenter, radius, maxDist) {
    if (!eye || !dir || !Array.isArray(list) || !list.length) return null;
    const dl = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const fx = dir.x / dl, fy = dir.y / dl, fz = dir.z / dl;
    let best = null;
    let bestT = maxDist;
    for (const ent of list) {
      if (!ent) continue;
      const c = getCenter(ent);
      const ex = c.x - eye.x;
      const ey = c.y - eye.y;
      const ez = c.z - eye.z;
      const proj = ex * fx + ey * fy + ez * fz;
      if (proj < 0 || proj > bestT) continue;
      const perpSq = (ex * ex + ey * ey + ez * ez) - proj * proj;
      if (perpSq <= radius * radius) {
        best = ent;
        bestT = proj;
      }
    }
    return best;
  }

  function pickAimedCart(eye, dir, maxDist = 4.2) {
    if (!rails || !Array.isArray(rails.carts)) return null;
    const dim = state.world?.activeDim || 'overworld';
    const list = rails.carts.filter(c => c && (!c.dim || c.dim === dim));
    return pickRayEntity(eye, dir, list, (c) => ({ x: c.x, y: c.y + 0.45, z: c.z }), 0.85, maxDist);
  }

  function pickAimedVehicle(eye, dir, maxDist = 4.6) {
    if (!vehicles || !Array.isArray(vehicles.vehicles)) return null;
    const dim = state.world?.activeDim || 'overworld';
    const list = vehicles.vehicles.filter(v => v && (!v.dim || v.dim === dim));
    return pickRayEntity(eye, dir, list, (v) => ({ x: v.x, y: v.y + 0.75, z: v.z }), 1.55, maxDist);
  }

  function reclaimPackedResult(packed, blockSoundId) {
    if (!packed) return false;
    const px = packed.x ?? state.player.pos.x;
    const py = (packed.y ?? state.player.pos.y) + 0.5;
    const pz = packed.z ?? state.player.pos.z;
    if (state.mode === 'survival') {
      const rem = addItem(state.inventory, packed.itemId, 1);
      if (rem > 0) entities.spawnDrop(packed.itemId, rem, px, py, pz);
      for (const cg of (packed.cargo || [])) {
        if (!cg || !cg.id || cg.count <= 0) continue;
        const cRem = addItem(state.inventory, cg.id, cg.count, cg);
        if (cRem > 0) entities.spawnDrop(cg.id, cRem, px, py, pz, cg);
      }
      hud.renderHotbar();
    } else {
      for (const cg of (packed.cargo || [])) {
        if (!cg || !cg.id || cg.count <= 0) continue;
        entities.spawnDrop(cg.id, cg.count, px, py, pz, cg);
      }
    }
    audio.playBreak?.(blockSoundId);
    particles.spawnBreak?.(Math.floor(px), Math.floor(py), Math.floor(pz), blockSoundId);
    hud.show(tr('reclaimedItem', { name: bName(packed.itemId) }));
    return true;
  }

  function attackMelee() {
    if (state.mode === 'spectator' || state.dead || (state.sleeping || 0) > 0) return false;
    state.localSwingTimer = 0.28;
    const activeMobs = mobSystem ? mobSystem.mobs.filter(m => !m.dead && (!m.dim || m.dim === state.world.activeDim)) : [];
    const hits = sweepMeleeTargets(state.player, activeMobs, 3.4, 0.45);
    const activeBoss = bossManager?.getActiveBoss?.();

    const slot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const heldId = state.mode === 'survival' ? (slot ? slot.id : 0) : state.hotbar[state.selected - 1];
    const weaponSlot = slot || (heldId >= 1000 ? { id: heldId } : null);
    const heldBlock = heldId > 0 && heldId < 1000 ? heldId : null;
    const isCrit = !state.player.grounded && state.player.vy < -0.5;
    const it = heldId >= 1000 ? itemOf(heldId) : null;
    const strengthBuff = (state.buffs?.strengthUntil || 0) > (performance.now() / 1000);
    const lootingLvl = getEnchantLevel(weaponSlot, 'looting');
    const heavy = Boolean(it && (it.toolType === 'axe' || it.toolType === 'pickaxe' || (it.attackCooldown || 0) >= 0.55));
    const bladed = Boolean(it && (it.cat === 'weapon' || it.toolType === 'axe' || it.toolType === 'shears' || it.key?.includes('Sword') || it.key?.includes('Blade')));

    const curCd = Math.max(0, Number(state.attackCooldown) || 0);
    const maxCd = Math.max(0.05, Number(state.attackCooldownMax) || 0.4);
    const charge = Math.max(0, Math.min(1, 1 - curCd / maxCd));
    const cdMax = it?.attackCooldown || 0.4;

    let hitSomething = false;
    let anyCrit = false;
    let anyWeak = false;
    let anyKill = false;
    let anyImmune = false;
    let lastImpactPos = null;

    if (activeBoss && (!activeBoss.dim || activeBoss.dim === state.world.activeDim)) {
      const origin = state.player.eye();
      const dir = state.player.direction();
      if (Array.isArray(activeBoss.anchors)) {
        for (const a of activeBoss.anchors) {
          if (!a.alive) continue;
          const adx = a.x - origin.x, ady = (a.y + 0.6) - origin.y, adz = a.z - origin.z;
          const ad = Math.hypot(adx, ady, adz);
          if (ad <= 4.0 && ad > 0.1 && (adx * dir.x + ady * dir.y + adz * dir.z) / ad >= 0.55) {
            if (bossManager.breakAnchor(a.idx)) {
              hitSomething = true;
              anyCrit = true;
              lastImpactPos = { x: a.x, y: a.y + 0.6, z: a.z };
            }
          }
        }
      }
      const bdx = activeBoss.x - origin.x;
      const bdy = (activeBoss.y + activeBoss.height * 0.5) - origin.y;
      const bdz = activeBoss.z - origin.z;
      const bDist = Math.hypot(bdx, bdy, bdz);
      if (bDist <= 4.5 && bDist > 0.1 && (bdx * dir.x + bdy * dir.y + bdz * dir.z) / bDist >= 0.30) {
        const baseHit = computeWeaponHit({ voxelLight: 8, charge, strengthBuff }, activeBoss, weaponSlot, isCrit, heldBlock);
        const bossRes = bossManager.damageBoss(
          baseHit.damage,
          { toolType: it?.toolType, weaponId: heldId, isCrit: baseHit.crit, affixes: slot?.affixes, precomputed: true },
          state.player.pos,
          { defeatedBosses: state.defeatedBosses },
        );
        if (bossRes?.killed) anyKill = true;
        if (bossRes?.immune) anyImmune = true;
        if (baseHit.crit) anyCrit = true;
        lastImpactPos = { x: activeBoss.x, y: activeBoss.y + activeBoss.height * 0.5, z: activeBoss.z };
        handleBossDefeated(bossRes);
        hitSomething = true;
      }
    }

    if (hits.length === 0 && !hitSomething) {
      if (!rails?.getRidden?.() && !vehicles?.getPiloted?.()) {
        const aimEye = state.player.eye();
        const aimDir = state.player.direction();
        const preHit = ray(state.world, aimEye, aimDir);
        const blockDist = preHit ? Math.hypot(preHit.x + 0.5 - aimEye.x, preHit.y + 0.5 - aimEye.y, preHit.z + 0.5 - aimEye.z) : Infinity;
        const aimedCart = pickAimedCart(aimEye, aimDir, Math.min(4.2, blockDist + 0.4));
        if (aimedCart && typeof rails?.packCart === 'function') {
          const packed = rails.packCart(aimedCart.id);
          if (state.riddenCartId === aimedCart.id) state.riddenCartId = null;
          return reclaimPackedResult(packed, B.Rail);
        }
        const aimedVeh = pickAimedVehicle(aimEye, aimDir, Math.min(4.6, blockDist + 0.6));
        if (aimedVeh && typeof vehicles?.packVehicle === 'function') {
          const packed = vehicles.packVehicle(aimedVeh.id);
          if (state.pilotedVehicleId === aimedVeh.id) state.pilotedVehicleId = null;
          return reclaimPackedResult(packed, B.Planks);
        }
      }
      return false;
    }

    for (const { mob, knockback } of hits) {
      const dmgInfo = computeWeaponHit({ voxelLight: mob.light || 0, charge, strengthBuff }, mob, weaponSlot, isCrit, heldBlock);
      if (dmgInfo.crit) anyCrit = true;
      if (dmgInfo.weakness) anyWeak = true;
      let kb = null;
      if (dmgInfo.knockback) {
        const dx = mob.x - (state.player.pos?.x ?? 0);
        const dz = mob.z - (state.player.pos?.z ?? 0);
        if (Math.hypot(dx, dz) < 0.15) {
          const yaw = state.player.yaw || 0;
          kb = { x: -Math.sin(yaw) * 5.2, y: 2.6, z: -Math.cos(yaw) * 5.2, kx: -Math.sin(yaw) * 5.2, ky: 2.6, kz: -Math.cos(yaw) * 5.2 };
        } else {
          kb = knockback;
        }
      }
      const res = mobSystem.damageMob(mob, dmgInfo, kb);
      lastImpactPos = { x: mob.x, y: mob.y + (mob.height || 1.2) * 0.55, z: mob.z };
      if (res.killed) {
        anyKill = true;
        for (const [dropId, qty] of res.drops) {
          const extra = lootingLvl > 0 ? Math.floor(Math.random() * (lootingLvl + 1)) : 0;
          entities.spawnDrop(dropId, qty + extra, mob.x, mob.y + 0.5, mob.z);
        }
        state.quests?.onKill?.(mob.type, 1);
        if (codex) grantCodexAchievements(codex.recordMob(mob.type, true));
        grantScaledXp(mob.hostile ? 5 : 2);
      }
      hitSomething = true;
    }
    state.attackCooldownMax = cdMax;
    state.attackCooldown = cdMax;
    const critStrong = anyCrit && charge >= 0.8;
    state.hitStop = anyImmune ? 0.015 : ((critStrong || anyKill) ? 0.055 : 0.035);
    state.hitRecoil = 1.0;
    state.camPitchKick = critStrong ? 0.022 : 0.013;
    state.camShake = Math.max(state.camShake || 0, critStrong ? 0.018 : (heavy ? 0.015 : 0.010));
    if (lastImpactPos && typeof particles?.spawnBurst === 'function') {
      const sparkPalette = anyImmune ? [[0.78, 0.86, 0.94]] : critStrong ? [[1.0, 0.88, 0.28], [1.0, 0.55, 0.22]] : anyWeak ? [[0.46, 0.96, 0.90]] : [[1.0, 0.96, 0.86], [0.95, 0.42, 0.36]];
      particles.spawnBurst(lastImpactPos.x, lastImpactPos.y, lastImpactPos.z, sparkPalette, critStrong ? 14 : 9, 'radial');
    }
    audio.playHit?.(critStrong, { heavy, bladed, weakness: anyWeak, immune: anyImmune });
    if (anyKill) audio.playKill?.();
    hud.flashHitMarker?.(anyKill ? 'kill' : critStrong ? 'crit' : anyWeak ? 'weak' : 'hit');
    if (state.mode === 'survival' && slot) {
      state.inventory[state.selected - 1] = damageTool(slot, 1);
      hud.renderHotbar();
    }
    return hitSomething;
  }

  function triggerMissSwing() {
    if (state.mode === 'spectator' || state.dead || (state.sleeping || 0) > 0) return false;
    state.localSwingTimer = 0.28;
    const slot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const heldId = state.mode === 'survival' ? (slot ? slot.id : 0) : state.hotbar[state.selected - 1];
    const it = heldId >= 1000 ? itemOf(heldId) : null;
    const heavy = Boolean(it && (it.toolType === 'axe' || it.toolType === 'pickaxe' || (it.attackCooldown || 0) >= 0.55));
    const cdMax = it?.attackCooldown || 0.4;
    state.attackCooldownMax = cdMax;
    state.attackCooldown = cdMax;
    audio.playSwing?.(heavy);
    return true;
  }

  function onWorldBlockChanged(wx, wy, wz, bVal, skipNet = false, prevB = undefined, prevMeta = undefined) {
    state.ready = false;
    updateLightAround(state.world, wx, wy, wz);
    workerPool.broadcast({ type: 'edit', dim: state.world.activeDim, x: wx, y: wy, z: wz, b: bVal });
    if (!skipNet) {
      const mVal = state.world.getMeta(wx, wy, wz);
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, wx, wy, wz, bVal, mVal, prevB, prevMeta);
    }
  }

  function popUnsupportedTorches(bx, by, bz, allowDrop = true, skipNet = false) {
    const dim = state.world.activeDim;
    const offsets = [[0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]];
    for (const [dx, dy, dz] of offsets) {
      const nx = bx + dx, ny = by + dy, nz = bz + dz;
      if (state.world.get(nx, ny, nz) !== B.Torch) continue;
      const tm = state.world.getMeta(nx, ny, nz);
      if (!isTorchSupported(state.world, nx, ny, nz, tm)) {
        state.world.set(nx, ny, nz, B.Air);
        state.world.setMeta(nx, ny, nz, 0);
        onWorldBlockChanged(nx, ny, nz, B.Air, skipNet, B.Torch, tm);
        workerPool.broadcast({ type: 'meta', dim, x: nx, y: ny, z: nz, v: 0 });
        if (allowDrop && state.mode === 'survival') {
          if (settings.directPickup) {
            const rem = addItem(state.inventory, B.Torch, 1);
            if (rem > 0) entities.spawnDrop(B.Torch, rem, nx + 0.5, ny + 0.4, nz + 0.5);
          } else {
            entities.spawnDrop(B.Torch, 1, nx + 0.5, ny + 0.4, nz + 0.5);
          }
          particles.spawnBreak(nx, ny, nz, B.Torch);
        }
      }
    }
  }

  function applyRemoteBlockOp(op) {
    if (!op || !state.world) return false;
    const dim = op.dim || state.world.activeDim;
    const bx = Math.floor(op.x), by = Math.floor(op.y), bz = Math.floor(op.z);
    const bv = Number(op.b) || 0;
    const mv = Number(op.meta) & 0xff;
    if (dim !== state.world.activeDim) {
      const prevOff = state.world.getInDim(dim, bx, by, bz);
      if (prevOff !== bv) state.world.blockEntities?.delete?.(dim, bx, by, bz);
      state.world.setInDim(dim, bx, by, bz, bv);
      state.world.setMetaInDim(dim, bx, by, bz, mv);
      workerPool.broadcast({ type: 'edit', dim, x: bx, y: by, z: bz, b: bv });
      workerPool.broadcast({ type: 'meta', dim, x: bx, y: by, z: bz, v: mv });
      return true;
    }
    const prevBlk = state.world.get(bx, by, bz);
    state.world.setOrRecord(bx, by, bz, bv);
    state.world.setMetaOrRecord(bx, by, bz, mv);
    if (prevBlk !== bv) state.world.blockEntities?.delete?.(dim, bx, by, bz);
    if (bv === B.Air) {
      popUnsupportedTorches(bx, by, bz, false, true);
    }
    state.ready = false;
    updateLightAround(state.world, bx, by, bz);
    workerPool.broadcast({ type: 'edit', dim, x: bx, y: by, z: bz, b: bv });
    workerPool.broadcast({ type: 'meta', dim, x: bx, y: by, z: bz, v: mv });
    minimap.reset();
    return true;
  }

  function setGameMode(nextMode) {
    if (!GAME_MODES.includes(nextMode)) return state.mode;
    const prevMode = state.mode;
    state.mode = nextMode;
    if (nextMode === 'spectator') {
      dismountAll();
      fishing?.reset?.();
      state.player.flying = true;
      state.player.gliding = false;
      state.player.crouching = false;
      state.mouseHeld = false;
      state.rmbHeld = false;
      state.shieldBlocking = false;
      hud.resetMining();
      glider.reset();
      state.dead = false;
      const dOv = $('deathOverlay');
      if (dOv) dOv.hidden = true;
    } else if (nextMode === 'survival') {
      state.player.flying = false;
      glider.reset();
      state.player.gliding = false;
    }
    if (prevMode === 'spectator' && nextMode !== 'spectator' && state.world && state.player?.pos) {
      while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
    }
    const modeSel = $('mode');
    if (modeSel) modeSel.value = nextMode;
    hud.syncModeUI();
    hud.renderHotbar();
    hud.renderVitals();
    const mKey = nextMode === 'survival' ? 'modeSurvival' : nextMode === 'spectator' ? 'modeSpectator' : 'modeCreative';
    hud.show(tr('modeChanged', { mode: tr(mKey) }));
    return nextMode;
  }

  const VEIN_MINE_BLOCKS = new Set([
    B.CoalOre, B.IronOre, B.GoldOre, B.DiamondOre, B.GlowCrystal,
    B.AetheriumOre, B.PyriteOre, B.AstraliteOre, B.AmberBlock,
  ]);

  function breakBlock(h) {
    if (state.mode === 'spectator') return false;
    if (systems.net?.canModifyBlocks?.() === false) {
      hud.show(tr('mpVisitorReadOnly'));
      return false;
    }
    state.localSwingTimer = 0.28;
    const activeDim = state.world.activeDim;
    if (isProtectedSettlementBlock(h.x, h.y, h.z, activeDim, state.world.seed, sampleColumn)) {
      hud.show(tr('settlementProtected'));
      return false;
    }
    if (!blockOf(h.block).breakable) {
      hud.show(tr('unbreakable', { name: bName(h.block) }));
      return false;
    }
    const heldSlot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const harvested = state.mode !== 'survival' || canHarvest(h.block, heldSlot);
    if (!harvested) hud.show(tr('tierTooLow', { name: bName(h.block) }));

    const targets = [{ x: h.x, y: h.y, z: h.z, b: h.block }];
    if (state.mode === 'survival' && heldSlot?.affixes?.includes('vein_mine') && VEIN_MINE_BLOCKS.has(h.block)) {
      const seen = new Set([`${h.x},${h.y},${h.z}`]);
      for (let i = 0; i < targets.length && targets.length < 8; i++) {
        const cur = targets[i];
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          if (targets.length >= 8) break;
          const nx = cur.x + dx, ny = cur.y + dy, nz = cur.z + dz;
          const vk = `${nx},${ny},${nz}`;
          if (seen.has(vk)) continue;
          seen.add(vk);
          if (isProtectedSettlementBlock(nx, ny, nz, activeDim, state.world.seed, sampleColumn)) continue;
          if (state.world.get(nx, ny, nz) === h.block) targets.push({ x: nx, y: ny, z: nz, b: h.block });
        }
      }
    }

    let anyBroke = false;
    let brokeCount = 0;
    for (const tb of targets) {
      const fortuneLvl = getEnchantLevel(heldSlot, 'fortune');
      const activeFest = getActiveFestival(state.dayCount || 0, weather?.getSeason?.()?.id);
      const preHarvest = (state.mode === 'survival' && harvested && isFarmCrop(tb.b))
        ? harvestCrop(state.world, tb.x, tb.y, tb.z, fortuneLvl, Boolean(activeFest?.harvestDouble))
        : null;
      const ent = state.world.blockEntities.get(activeDim, tb.x, tb.y, tb.z);
      const prevMeta = state.world.getMeta(tb.x, tb.y, tb.z);
      if (!state.world.set(tb.x, tb.y, tb.z, B.Air)) {
        if (!anyBroke) hud.show(tr('editLimit'));
        break;
      }
      anyBroke = true;
      brokeCount++;
      onWorldBlockChanged(tb.x, tb.y, tb.z, B.Air, false, tb.b, prevMeta);
      if (ent) {
        const contained = [];
        if (ent.type === 'chest' && Array.isArray(ent.slots)) {
          for (const cs of ent.slots) if (cs && cs.id && cs.count > 0) contained.push(cs);
        } else if (ent.type === 'kiln') {
          for (const ks of [ent.input, ent.fuel, ent.output]) if (ks && ks.id && ks.count > 0) contained.push(ks);
        }
        if (state.mode === 'survival') {
          for (const cs of contained) {
            if (settings.directPickup) {
              const rem = addItem(state.inventory, cs.id, cs.count, cs);
              if (rem > 0) entities.spawnDrop(cs.id, rem, tb.x + 0.5, tb.y + 0.45, tb.z + 0.5, cs);
            } else {
              entities.spawnDrop(cs.id, cs.count, tb.x + 0.5, tb.y + 0.45, tb.z + 0.5, cs);
            }
          }
        }
        state.world.blockEntities.delete(activeDim, tb.x, tb.y, tb.z);
      }
      falling.checkSupport(state.world, tb.x, tb.y + 1, tb.z, onWorldBlockChanged);
      popUnsupportedTorches(tb.x, tb.y, tb.z, true);
      falling.triggerCaveCollapse(state.world, tb.x, tb.y, tb.z, settings.looseCaveCeiling);
      fluid.scheduleAround(tb.x, tb.y, tb.z);

      const drop = blockOf(tb.b).drop;
      if (state.mode === 'survival' && harvested && drop > 0) {
        let dropsToGive = [];
        if (isFarmCrop(tb.b)) {
          if (preHarvest) {
            dropsToGive = preHarvest.drops;
            if (preHarvest.mature) {
              if (preHarvest.xp > 0) grantScaledXp(preHarvest.xp);
              if (codex) grantCodexAchievements(codex.recordCrop(tb.b));
            }
          }
        } else {
          let qty = 1;
          const isOre = tb.b === B.CoalOre || tb.b === B.DiamondOre || tb.b === B.GlowCrystal || tb.b === B.AetheriumOre || tb.b === B.PyriteOre || tb.b === B.AstraliteOre;
          if (isOre && fortuneLvl > 0) {
            qty += Math.floor(Math.random() * (fortuneLvl + 1));
          }
          dropsToGive.push([drop, qty]);
          if (tb.b === B.WildFlower && Math.random() < 0.45) dropsToGive.push([1120, 1]);
          else if ((tb.b === B.Leaves || tb.b === B.CherryLeaves) && Math.random() < 0.08) dropsToGive.push([1122, 1]);
          if (isOre) grantScaledXp(2);
        }
        for (const [dId, dQty] of dropsToGive) {
          if (settings.directPickup) {
            const rem = addItem(state.inventory, dId, dQty);
            if (rem > 0) entities.spawnDrop(dId, rem, tb.x + 0.5, tb.y + 0.4, tb.z + 0.5);
          } else {
            entities.spawnDrop(dId, dQty, tb.x + 0.5, tb.y + 0.4, tb.z + 0.5);
          }
          const unlocked = unlockRecipesForItem(state.discoveredRecipes, dId);
          if (!settings.showAllRecipes && unlocked.length > 0) {
            hud.show(tr('blueprintFound', { name: bName(unlocked[0].out[0]) }));
          }
        }
      }
      if (codex) grantCodexAchievements(codex.recordBlock(tb.b, true));
    }
    if (!anyBroke) return false;
    resonance?.emitSound?.(h.x + 0.5, h.y + 0.5, h.z + 0.5, performance.now() / 1000);
    audio.playBreak(h.block);
    particles.spawnBreak(h.x, h.y, h.z, h.block);
    minimap.reset();
    if (state.mode === 'survival') {
      if (heldSlot) state.inventory[state.selected - 1] = damageTool(heldSlot, brokeCount);
      state.quests?.syncInventoryCounts?.(state.inventory);
      hud.renderHotbar();
    }
    return true;
  }

  function pickAimedNpcOrCompanion(maxDist = 4.5, minDot = 0.72) {
    if (!npcSystem || !state.player) return null;
    const dim = state.world?.activeDim || 'overworld';
    const eye = state.player.eye();
    const dir = state.player.direction();
    const candidates = [];
    if (npcSystem.companion && npcSystem.companion.recruited && npcSystem.companion.dim === dim) {
      candidates.push({ kind: 'companion', entity: npcSystem.companion });
    }
    for (const n of (npcSystem.npcs || [])) {
      if (n && n.dim === dim) candidates.push({ kind: 'npc', entity: n });
    }
    let best = null;
    let bestScore = -1;
    for (const c of candidates) {
      const ex = c.entity.x - eye.x;
      const ey = (c.entity.y + 1.0) - eye.y;
      const ez = c.entity.z - eye.z;
      const d = Math.hypot(ex, ey, ez);
      if (d > maxDist || d < 0.05) continue;
      const dot = (ex * dir.x + ey * dir.y + ez * dir.z) / d;
      if (dot >= minDot && dot > bestScore) {
        bestScore = dot;
        best = { ...c, dist: d };
      }
    }
    return best;
  }

  function interactNpcOrCompanion() {
    if (state.mode === 'spectator' || state.dead || (state.sleeping || 0) > 0) return false;
    const target = pickAimedNpcOrCompanion(4.8, 0.55)
      || npcSystem?.findNearestInteractable?.(state.player.pos.x, state.player.pos.y, state.player.pos.z, state.world.activeDim, 4.5);
    if (!target) {
      hud.show(tr('npcNoNearby'));
      return false;
    }
    if (target.kind === 'companion') {
      hud.openCompanionModal?.(target.entity);
      return true;
    }
    hud.openNpcModal?.(target.entity);
    return true;
  }

  function travelToDimension(targetDim, targetX = null, targetZ = null, customNotice = null, skipPad = false, targetY = null) {
    const dest = DIMENSION_IDS.includes(targetDim) ? targetDim : 'overworld';
    const flash = $('portalFlash');
    if (flash) {
      flash.hidden = false;
      flash.classList.add('on');
      setTimeout(() => { flash.classList.remove('on'); setTimeout(() => { flash.hidden = true; }, 450); }, 220);
    }
    const prevDim = state.world.activeDim;
    flushChunkEntities();
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.mountedMobId = null;
    vehicles?.dismount?.();
    rails?.dismount?.();
    state.pilotedVehicleId = null;
    state.riddenCartId = null;
    relics?.clear?.();
    // 釋放舊維度記憶體區塊，避免跨維度累積洩漏
    if (prevDim !== dest) {
      const prevBucket = state.world.getDimensionBucket(prevDim);
      prevBucket.chunks.clear();
      prevBucket.dirty.clear();
    }
    state.world.setDimension(dest);
    if (codex) grantCodexAchievements(codex.recordDimension(dest));
    if (!workerPool.count) {
      for (const k of state.world.chunks.keys()) state.world.dirty.add(k);
    }
    const tx = targetX ?? Math.floor(state.player.pos.x);
    const tz = targetZ ?? Math.floor(state.player.pos.z);
    if (skipPad) {
      state.player.pos = { x: tx, y: 196, z: tz };
    } else if (Number.isFinite(targetY)) {
      placeAtSafeSpawn({ x: tx, y: targetY, z: tz });
      state.player.vy = 0;
    } else {
      const land = findSafeDimLanding(state.world, dest, tx, tz);
      state.player.pos = { x: land.x, y: land.y, z: land.z };
      state.player.vy = 0;
    }
    state.player.fallStartY = state.player.pos.y;
    fishing?.reset?.();
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    callbacks.onResetMobCache?.();
    callbacks.onResetDimPhenomena?.();
    bossManager?.onPlayerDeath?.(state.world);
    glider.reset();
    resonance.clear();
    minimap.reset();
    state.targetKey = '';
    state.lastCompassText = '';
    state.ready = false;
    workerPool.syncReset();
    workerPool.updateTargets();
    hud.updateCompassAndTarget();
    systems.net?.onLocalDimensionChanged?.(dest);
    audio.playPlace(B.GlowCrystal);
    hud.show(customNotice || tr('dimArrivedNotice', { dim: tr(`dim_${dest}`) }));
    return dest;
  }

  function isAimedAtEntity(eye, dir, tx, ty, tz, maxDist, minDot = 0.86) {
    const dx = tx - eye.x, dy = ty - eye.y, dz = tz - eye.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxDist || dist < 0.05) return false;
    return (dx * dir.x + dy * dir.y + dz * dir.z) / dist >= minDot;
  }

  function tryAutoEquipGear(heldItem, slot) {
    if (state.mode !== 'survival' || !slot || !heldItem || !state.equipment) return false;
    let targetSlot = null;
    if (heldItem.armorSlot && ['head', 'chest', 'legs', 'feet'].includes(heldItem.armorSlot)) {
      targetSlot = heldItem.armorSlot;
    } else if (heldItem.accessorySlot) {
      targetSlot = !state.equipment.acc1 ? 'acc1' : !state.equipment.acc2 ? 'acc2' : 'acc1';
    }
    if (!targetSlot) return false;
    const prev = state.equipment[targetSlot] || null;
    state.equipment[targetSlot] = slot;
    state.inventory[state.selected - 1] = prev;
    state.equipDip = 0.65;
    audio.playEquip?.();
    hud.renderHotbar();
    hud.renderVitals();
    hud.updateRelicHud?.();
    hud.show(tr('gearEquippedNotice', { name: bName(heldItem.id) }));
    return true;
  }

  function isDrinkableItem(it) {
    if (!it) return false;
    if (it.cat === 'alchemy') return true;
    const k = it.key || '';
    return /Elixir|Dew|Soup|Tea|Ale|Brew|Tonic|Broth|Water/i.test(k);
  }

  function getAimInteractionHint() {
    if (state.mode === 'spectator' || state.dead || !state.player) return '';
    if (rails?.getRidden?.()) return tr('hintDismount');
    if (vehicles?.getPiloted?.()) return tr('hintDismount');
    if (state.mountedMobId) return tr('hintDismount');

    const aimEye = state.player.eye();
    const aimDir = state.player.direction();
    const preHit = ray(state.world, aimEye, aimDir);
    const blockDist = preHit ? Math.hypot(preHit.x + 0.5 - aimEye.x, preHit.y + 0.5 - aimEye.y, preHit.z + 0.5 - aimEye.z) : Infinity;

    const aimedNpc = pickAimedNpcOrCompanion(4.6, 0.78);
    if (aimedNpc) {
      const nm = settings.language === 'en' ? (aimedNpc.entity.enName || aimedNpc.entity.name || 'NPC') : (aimedNpc.entity.name || '旅人');
      return tr('hintTalkEntity', { name: nm });
    }
    if (rails && !rails.getRidden?.()) {
      const cart = pickAimedCart(aimEye, aimDir, Math.min(4.2, blockDist + 0.4));
      if (cart) {
        const cName = settings.language === 'en' ? (cart.kind === 'cargo' ? 'Cargo Minecart' : 'Minecart') : (cart.kind === 'cargo' ? '貨運礦車' : '鐵軌礦車');
        return tr(cart.kind === 'cargo' ? 'hintBoardCargoCart' : 'hintBoardCart', { name: cName });
      }
    }
    if (vehicles && !vehicles.getPiloted?.()) {
      const veh = pickAimedVehicle(aimEye, aimDir, Math.min(4.6, blockDist + 0.6));
      if (veh) {
        const vName = settings.language === 'en' ? (veh.kind === 'skyship' ? 'Skyship' : 'Sailboat') : (veh.kind === 'skyship' ? '浮空飛艇' : '遠航帆船');
        return tr('hintBoardVehicle', { name: vName });
      }
    }
    const targetMob = mobSystem?.pickTargetMob?.(aimEye, aimDir, 4.2);
    if (targetMob && !targetMob.dead && !targetMob.hostile && targetMob.tamed) {
      if (targetMob.type === 'camel' || targetMob.type === 'skywing' || targetMob.type === 'magma_strider') {
        return tr('hintMountPet', { name: targetMob.type });
      }
    }
    if (preHit) {
      const hitInfo = blockOf(preHit.block);
      if (hitInfo.station || hitInfo.interact || hitInfo.shape === 'door' || hitInfo.shape === 'trapdoor' || preHit.block === B.Bed || preHit.block === B.Chest || preHit.block === B.Sign) {
        return tr('hintUseBlock', { name: bName(preHit.block) });
      }
    }
    return '';
  }

  function isInteractiveBlockInfo(hitInfo) {
    return Boolean(hitInfo && (hitInfo.station || hitInfo.interact || hitInfo.shape === 'door' || hitInfo.shape === 'trapdoor' || hitInfo.id === B.Bed || hitInfo.id === B.Chest || hitInfo.id === B.Sign));
  }

  function tryInteractHitBlock(hit) {
    if (!hit) return false;
    const hitInfo = blockOf(hit.block);
    if (!isInteractiveBlockInfo(hitInfo)) return false;
    if (hitInfo.station === 'beacon') {
      const prevLen = state.waypoints.length;
      state.waypoints = addWaypoint(state.waypoints, {
        name: bName(B.WaypointBeacon),
        x: hit.x + 0.5,
        y: hit.y + 1,
        z: hit.z + 0.5,
        color: '#86fae8',
        dim: state.world.activeDim,
      });
      minimap.reset();
      if (state.waypoints.length > prevLen && codex) grantCodexAchievements(codex.recordWaypoint());
      audio.playEnchant?.();
      hud.show(tr('beaconPinnedNotice'));
      return true;
    }
    if (hitInfo.station === 'monument') {
      const epochSec = Date.now() / 1000;
      const nowSec = performance.now() / 1000;
      const res = interactStarMonument(state.world, hit.x, hit.y, hit.z, state.world.activeDim, epochSec, sampleColumn);
      if (!res.ok) {
        hud.show(tr('monumentCooldown', { s: res.waitSec }));
        return true;
      }
      const b = res.blessing;
      for (const [k, dur] of Object.entries(b.buffs || {})) {
        if (k === 'nightVision') state.nightVisionUntil = Math.max(state.nightVisionUntil || 0, nowSec + dur);
        else if (k === 'feather') state.featherFallUntil = Math.max(state.featherFallUntil || 0, nowSec + dur);
        else if (state.buffs && `${k}Until` in state.buffs) {
          state.buffs[`${k}Until`] = Math.max(state.buffs[`${k}Until`] || 0, nowSec + dur);
        }
      }
      if (b.heal) state.health = Math.min(20, (state.health || 0) + b.heal);
      if (b.coolTemp) state.temperature = 50;
      if (res.xp) grantScaledXp(res.xp);
      if (res.rewards?.length) {
        for (const [rId, rQty] of res.rewards) {
          if (state.mode === 'survival') {
            const rem = addItem(state.inventory, rId, rQty);
            if (rem > 0) entities.spawnDrop(rId, rem, hit.x + 0.5, hit.y + 1.2, hit.z + 0.5);
          } else {
            addItem(state.inventory, rId, rQty);
          }
        }
      }
      if (typeof particles?.spawnBurst === 'function') {
        particles.spawnBurst(hit.x + 0.5, hit.y + 1.2, hit.z + 0.5, b.colors, 18, 'spiral');
      }
      audio.playMonumentChime?.(state.world.activeDim);
      hud.renderVitals?.();
      hud.renderHotbar?.();
      const bTitle = settings.language === 'en' ? b.enName : b.name;
      let hint = '';
      if (res.pinHint) {
        const hName = settings.language === 'en' ? (res.pinHint.enName || res.pinHint.name) : res.pinHint.name;
        hint = settings.language === 'en'
          ? ` · Nearest: ${hName} (${res.pinHint.x}, ${res.pinHint.z}, ${Math.round(res.pinHint.dist)}m)`
          : ` · 最近地標：${hName} (${res.pinHint.x}, ${res.pinHint.z}, ${Math.round(res.pinHint.dist)}m)`;
      }
      hud.show(tr(res.firstDiscovery ? 'monumentFirstBlessed' : 'monumentBlessed', { name: bTitle, xp: res.xp, hint }));
      return true;
    }
    if (hitInfo.station === 'timer_relay') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const oldMeta = state.world.getMeta(hit.x, hit.y, hit.z);
      const nextDelayIdx = ((oldMeta & 3) + 1) & 3;
      state.world.setMeta(hit.x, hit.y, hit.z, nextDelayIdx);
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: hit.x, y: hit.y, z: hit.z, v: nextDelayIdx });
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, hit.x, hit.y, hit.z, hit.block, nextDelayIdx, hit.block, oldMeta);
      hud.show(tr('timerDelaySet', { s: [1, 2, 4, 8][nextDelayIdx] }));
      audio.playPlace(B.GlowCrystal);
      return true;
    }
    if (hitInfo.station === 'prism') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const oldMeta = state.world.getMeta(hit.x, hit.y, hit.z);
      const nextMode = ((oldMeta & 3) + 1) & 3;
      state.world.setMeta(hit.x, hit.y, hit.z, nextMode);
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: hit.x, y: hit.y, z: hit.z, v: nextMode });
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, hit.x, hit.y, hit.z, hit.block, nextMode, hit.block, oldMeta);
      hud.show(['OR', 'AND', 'NOT', 'PULSE'][nextMode]);
      audio.playPlace(B.GlowCrystal);
      return true;
    }
    if (hitInfo.station === 'door' || hitInfo.station === 'trapdoor') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const m = state.world.getMeta(hit.x, hit.y, hit.z);
      state.world.setMeta(hit.x, hit.y, hit.z, m ^ 4);
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: hit.x, y: hit.y, z: hit.z, v: m ^ 4 });
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, hit.x, hit.y, hit.z, hit.block, m ^ 4, hit.block, m);
      state.ready = false;
      audio.playPlace(hit.block);
      return true;
    }
    if (hitInfo.station === 'bed') {
      state.spawn = { x: hit.x + 0.5, y: hit.y + 0.6, z: hit.z + 0.5, dim: state.world.activeDim };
      if (codex) grantCodexAchievements(codex.recordBedUse());
      const dimCfg = getDimension(state.world.activeDim);
      if (dimCfg.hasSun === false) {
        hud.show(tr('bedNoDayCycle'));
        return true;
      }
      const isNight = state.worldTime >= 0.48 || state.worldTime < 0.05;
      if (isNight) {
        state.sleeping = 1.25;
        state.keys.clear();
        state.mouseHeld = false;
        hud.resetMining();
        const so = $('sleepOverlay');
        if (so) so.hidden = false;
      } else {
        hud.show(tr('bedSpawnOnly'));
      }
      hud.renderVitals();
      return true;
    }
    if (hitInfo.station === 'boss_altar') {
      const res = bossManager?.interactAltar?.(state.world, hit.x, hit.y, hit.z, state.world.activeDim, {
        mode: state.mode,
        worldDifficulty: state.worldDifficulty,
        consumeEssence: () => consumeItems(state.inventory, [[1013, 1]]),
      });
      if (!res?.ok) {
        if (res?.reason === 'need_essence') hud.show(tr('bossAltarNeedEssence'));
        else if (res?.reason === 'busy') hud.show(tr('bossAltarBusy'));
        else if (res?.reason === 'peaceful') hud.show(tr('worldDiffPeaceful'));
        return true;
      }
      hud.renderHotbar();
      audio.playBossRoar?.();
      hud.show(tr('bossAwakened', { name: tr(`boss_${res.boss.id}`) }));
      return true;
    }
    if (hitInfo.station === 'sign') {
      const nearSettle = findNearestSettlement(hit.x, hit.z, state.world.activeDim, state.world.seed, sampleColumn);
      if (nearSettle && nearSettle.noticeBoard.x === hit.x && nearSettle.noticeBoard.y === hit.y && nearSettle.noticeBoard.z === hit.z) {
        hud.openQuestModal?.(nearSettle.culture);
        return true;
      }
      hud.openInventory({ kind: 'sign', x: hit.x, y: hit.y, z: hit.z });
      return true;
    }
    if (hitInfo.interact) {
      const ik = hitInfo.interact.kind;
      if (ik === 'toggle_gate') {
        if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
        const m = state.world.getMeta(hit.x, hit.y, hit.z);
        const nm = m ^ 4;
        state.world.setMeta(hit.x, hit.y, hit.z, nm);
        workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: hit.x, y: hit.y, z: hit.z, v: nm });
        systems.net?.sendLocalBlockOp?.(state.world.activeDim, hit.x, hit.y, hit.z, hit.block, nm, hit.block, m);
        state.ready = false;
        audio.playPlace(hit.block);
        hud.show(tr((nm & 4) !== 0 ? 'gateToggledOpen' : 'gateToggledClosed'));
        return true;
      }
      if (ik === 'toggle_light') {
        if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
        const m = state.world.getMeta(hit.x, hit.y, hit.z);
        const nm = m ^ 8;
        state.world.setMeta(hit.x, hit.y, hit.z, nm);
        updateLightAround(state.world, hit.x, hit.y, hit.z);
        workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: hit.x, y: hit.y, z: hit.z, v: nm });
        systems.net?.sendLocalBlockOp?.(state.world.activeDim, hit.x, hit.y, hit.z, hit.block, nm, hit.block, m);
        state.ready = false;
        audio.playPlace(B.GlowCrystal);
        hud.show(tr((nm & 8) !== 0 ? 'lightToggledOff' : 'lightToggledOn'));
        return true;
      }
      if (ik === 'rest_throne') {
        const nowSec = performance.now() / 1000;
        const wait = Math.ceil((state._throneCdUntil || 0) - nowSec);
        if (wait > 0) {
          hud.show(tr('throneCooldown', { s: wait }));
          return true;
        }
        state._throneCdUntil = nowSec + 60;
        state.health = Math.min(20, (state.health || 0) + 4);
        state.temperature = 50;
        if (state.buffs) state.buffs.regenUntil = Math.max(state.buffs.regenUntil || 0, nowSec + 45);
        particles?.spawnBurst?.(hit.x + 0.5, hit.y + 1.1, hit.z + 0.5, [[1.0, 0.85, 0.35], [0.92, 0.28, 0.34]], 14, 'spiral');
        audio.playMonumentChime?.(state.world.activeDim);
        hud.renderVitals?.();
        hud.updateXpAndBuffs?.();
        hud.show(tr('throneRested'));
        return true;
      }
      if (ik === 'buff_aura') {
        const nowSec = performance.now() / 1000;
        const wait = Math.ceil((state._orreryCdUntil || 0) - nowSec);
        if (wait > 0) {
          hud.show(tr('orreryCooldown', { s: wait }));
          return true;
        }
        state._orreryCdUntil = nowSec + 90;
        state.nightVisionUntil = Math.max(state.nightVisionUntil || 0, nowSec + 90);
        if (state.buffs) state.buffs.swiftUntil = Math.max(state.buffs.swiftUntil || 0, nowSec + 90);
        particles?.spawnBurst?.(hit.x + 0.5, hit.y + 1.2, hit.z + 0.5, [[0.52, 0.92, 1.0], [1.0, 0.86, 0.42]], 16, 'spiral');
        audio.playMonumentChime?.(state.world.activeDim);
        hud.updateXpAndBuffs?.();
        hud.show(tr('orreryBlessed'));
        return true;
      }
      if (ik === 'lore_archive') {
        const ARCHIVES = [
          ['皇冠穹頂大要塞昔日守護主世界星象羅盤，十二位柱匠將鎏金注入大理石脈絡。', 'The Sovereign Crown Citadel once guarded the Overworld compass; twelve master masons inlaid gold into marble veins.'],
          ['熾核鍛爐以黑曜鎏金磚封鎖熔漿，龍紋熾火盆的熱氣流足以托起滑翔者的星翼。', 'The Crucible Foundry sealed magma behind gilded obsidian; dragon braziers still lift gliders skyward.'],
          ['星穹織界者曾於彩繪花窗下紡織維度裂隙，星儀共鳴座記錄了四大世界的運行軌道。', 'The Astral Weaver spun dimensional rifts beneath rose stained glass, charted by Astral Orrery Pedestals.'],
          ['典藏書櫃散發古老附魔共鳴，置於附魔台周圍兩格內每座可提供雙倍書櫃加成。', 'These gilded archive shelves carry double enchanting resonance when placed near an Enchanting Table.'],
        ];
        const idx = Math.abs(Math.imul(hit.x, 73) ^ Math.imul(hit.y, 31) ^ Math.imul(hit.z, 97)) % ARCHIVES.length;
        const coordKey = `${state.world.activeDim}:${hit.x},${hit.y},${hit.z}`;
        if (!state._readArchives) state._readArchives = new Set();
        if (!state._readArchives.has(coordKey)) {
          state._readArchives.add(coordKey);
          grantScaledXp(2);
        }
        const txt = settings.language === 'en' ? ARCHIVES[idx][1] : ARCHIVES[idx][0];
        audio.playPlace(B.Planks);
        hud.show(`${tr('loreReadPrefix')}${txt}`);
        return true;
      }
    }
    if (hitInfo.station) {
      hud.openInventory({ kind: hitInfo.station, x: hit.x, y: hit.y, z: hit.z });
      return true;
    }
    return false;
  }

  function placeBlock() {
    if (state.mode === 'spectator') return false;
    const slot = state.mode === 'survival' ? state.inventory[state.selected - 1] : null;
    const heldId = state.mode === 'survival' ? (slot ? slot.id : 0) : state.hotbar[state.selected - 1];
    const heldItem = heldId >= 1000 ? itemOf(heldId) : null;

    if (heldItem && heldItem.key === 'AnimalWhistle') {
      const n = mobSystem?.recallTamed?.(state.player.pos, 48, state.world.activeDim) ?? 0;
      audio.playWhistle?.();
      hud.show(tr('petRecalled', { count: n }));
      return true;
    }

    if (heldItem && heldItem.key === 'NatureStaff') {
      if (state.player.crouching) {
        return useRelicSkill(1091);
      }
      const nowSec = performance.now() / 1000;
      if ((state.natureStaffHealAt || 0) > nowSec) return false;
      state.natureStaffHealAt = nowSec + 2.5;
      entities.spawnProjectile('nature_bolt', state.player.eye(), state.player.direction(), 26);
      const nPrj = entities.projectiles[entities.projectiles.length - 1];
      if (nPrj && slot?.enchants) nPrj.enchants = { ...slot.enchants };
      if (nPrj && slot?.affixes) nPrj.affixes = [...slot.affixes];
      state.health = Math.min(20, state.health + 3);
      if (state.mode === 'survival' && slot) {
        state.inventory[state.selected - 1] = damageTool(slot, 1);
        hud.renderHotbar();
      }
      hud.renderVitals();
      audio.playMagicCast?.('nature');
      hud.show(tr('natureStaffCast'));
      return true;
    }

    if (heldId && RELIC_SKILLS[heldId] && heldId !== 1091) {
      return useRelicSkill(heldId);
    }

    if (heldId === 1066 && !state.player.crouching && glider?.fireGrapple) {
      if (glider.fireGrapple(state.world, state.player, true)) {
        audio.playGrapple?.();
        return true;
      }
    }

    const aimEye = state.player.eye();
    const aimDir = state.player.direction();
    const preHit = ray(state.world, aimEye, aimDir);
    const blockDist = preHit ? Math.hypot(preHit.x + 0.5 - aimEye.x, preHit.y + 0.5 - aimEye.y, preHit.z + 0.5 - aimEye.z) : Infinity;

    const aimedNpc = pickAimedNpcOrCompanion(4.6, 0.78);
    if (aimedNpc) {
      if (aimedNpc.kind === 'companion') hud.openCompanionModal?.(aimedNpc.entity);
      else hud.openNpcModal?.(aimedNpc.entity);
      return true;
    }

    const targetMob = mobSystem?.pickTargetMob?.(aimEye, aimDir, 4.2);
    if (targetMob && !targetMob.dead && !targetMob.hostile) {
      if (heldId === 1083 && targetMob.type === 'camel') {
        if (mobSystem.equipSaddlebag(targetMob)) {
          if (state.mode === 'survival') {
            removeItem(state.inventory, state.selected - 1, 1);
            hud.renderHotbar();
          }
          audio.playPlace(B.Chest);
          hud.openInventory({ kind: 'saddlebag', mobId: targetMob.id });
          return true;
        }
      }
      if (heldId > 0 && (heldId === 1009 || heldId === 1140) && targetMob.tamed) {
        const rRes = ranchInteract(targetMob, heldId, performance.now() / 1000);
        if (rRes.ok) {
          if (rRes.consume && state.mode === 'survival') {
            removeItem(state.inventory, state.selected - 1, 1);
            hud.renderHotbar();
          }
          for (const [dId, dQty] of rRes.drops) {
            if (state.mode === 'survival') {
              const rem = addItem(state.inventory, dId, dQty);
              if (rem > 0) entities.spawnDrop(dId, rem, targetMob.x, targetMob.y + 0.6, targetMob.z);
            } else {
              entities.spawnDrop(dId, dQty, targetMob.x, targetMob.y + 0.6, targetMob.z);
            }
          }
          if (rRes.xp) grantScaledXp(rRes.xp);
          audio.playEquip?.();
          hud.renderHotbar();
          hud.show(tr('ranchSuccess'));
          return true;
        }
        if (rRes.reason === 'cooldown') {
          hud.show(tr('ranchCooldown', { s: rRes.waitSec }));
          return true;
        }
      }
      if (heldId > 0) {
        const wasTamed = Boolean(targetMob.tamed);
        if (mobSystem.feedMob(targetMob, heldId)) {
          if (state.mode === 'survival') {
            removeItem(state.inventory, state.selected - 1, 1);
            hud.renderHotbar();
          }
          const justTamed = !wasTamed && Boolean(targetMob.tamed);
          if (justTamed && codex) grantCodexAchievements(codex.recordTame());
          audio.playEat?.();
          hud.show(justTamed ? tr('petTamed', { name: targetMob.type }) : tr('petFed', { name: targetMob.type }));
          return true;
        }
      }
      if (targetMob.tamed) {
        if (state.player.crouching && targetMob.type === 'camel' && targetMob.saddlebag) {
          hud.openInventory({ kind: 'saddlebag', mobId: targetMob.id });
          return true;
        }
        if (targetMob.type === 'camel' || targetMob.type === 'skywing' || targetMob.type === 'magma_strider') {
          dismountAll();
          state.mountedMobId = targetMob.id;
          state.player.pos.x = targetMob.x;
          state.player.pos.z = targetMob.z;
          state.player.pos.y = targetMob.y + 0.85;
          audio.playBoard?.();
          hud.show(tr('mountedNotice', { name: targetMob.type }));
          return true;
        }
      }
    }

    if (rails && !rails.getRidden?.()) {
      const aimedCart = pickAimedCart(aimEye, aimDir, Math.min(4.2, blockDist + 0.4));
      if (aimedCart) {
        if (state.player.crouching && aimedCart.kind === 'cargo') {
          hud.openInventory({ kind: 'minecart_cargo', cartId: aimedCart.id });
          return true;
        }
        dismountAll();
        rails.board(aimedCart.id);
        state.riddenCartId = aimedCart.id;
        audio.playBoard?.();
        hud.show(tr('cartBoarded', { name: settings.language === 'en' ? (aimedCart.kind === 'cargo' ? 'Cargo Minecart' : 'Minecart') : (aimedCart.kind === 'cargo' ? '貨運礦車' : '鐵軌礦車') }));
        return true;
      }
    }

    if (vehicles && !vehicles.getPiloted?.()) {
      const aimedVeh = pickAimedVehicle(aimEye, aimDir, Math.min(4.6, blockDist + 0.6));
      if (aimedVeh) {
        if (state.player.crouching) {
          hud.openInventory({ kind: 'vehicle_cargo', vehicleId: aimedVeh.id });
          return true;
        }
        dismountAll();
        vehicles.board(aimedVeh.id);
        state.pilotedVehicleId = aimedVeh.id;
        audio.playBoard?.();
        hud.show(tr('vehicleBoarded', { name: settings.language === 'en' ? (aimedVeh.kind === 'skyship' ? 'Skyship' : 'Sailboat') : (aimedVeh.kind === 'skyship' ? '浮空飛艇' : '遠航帆船') }));
        return true;
      }
    }

    if (heldItem && heldItem.key === 'HorizonShield') {
      state.shieldUntil = performance.now() / 1000 + 0.65;
      audio.playBlock?.(false);
      return true;
    }

    // Prioritize interactive blocks (chests/kilns/doors/beds/stations/custom interact) before consuming food/scrolls/keys/rods/bows
    if (!state.player.crouching && preHit) {
      state.hit = preHit;
      if (tryInteractHitBlock(preHit)) return true;
    }

    if (heldItem && (heldItem.key === 'FlareOrb' || heldItem.key === 'ResonanceStaff' || heldItem.key === 'RecurveBow' || heldItem.key === 'FrostCrystalOrb')) {
      const kind = heldItem.key === 'FlareOrb' ? 'flare'
        : heldItem.key === 'ResonanceStaff' ? 'bolt'
        : heldItem.key === 'FrostCrystalOrb' ? 'frost_orb'
        : 'arrow';
      if (state.mode === 'creative' || kind !== 'arrow' || consumeItems(state.inventory, [[1046, 1]])) {
        entities.spawnProjectile(kind, state.player.eye(), state.player.direction(), kind === 'bolt' ? 28 : 20);
        const prj = entities.projectiles[entities.projectiles.length - 1];
        if (prj && (kind === 'arrow' || kind === 'bolt') && slot?.enchants) prj.enchants = { ...slot.enchants };
        if (prj && (kind === 'arrow' || kind === 'bolt') && slot?.affixes) prj.affixes = [...slot.affixes];
        if (state.mode === 'survival') {
          if (kind === 'flare' || kind === 'frost_orb') {
            removeItem(state.inventory, state.selected - 1, 1);
            hud.renderHotbar();
          } else if (slot && (kind === 'arrow' || kind === 'bolt')) {
            state.inventory[state.selected - 1] = damageTool(slot, 1);
            hud.renderHotbar();
          }
        }
        if (kind === 'arrow') audio.playBowShoot?.();
        else audio.playMagicCast?.(kind);
        return true;
      }
    }

    if (heldItem && (heldItem.key === 'AetherGateKey' || heldItem.key === 'PyroGateKey' || heldItem.key === 'AstralGateKey')) {
      const targetDim = heldItem.key === 'AetherGateKey' ? 'aetheris' : heldItem.key === 'PyroGateKey' ? 'pyroclasm' : 'astral_rift';
      const nextDim = state.world.activeDim === targetDim ? 'overworld' : targetDim;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      travelToDimension(nextDim);
      return true;
    }

    if (heldItem && heldItem.cartKind && rails) {
      const hitRail = preHit;
      const spawnPos = hitRail && (hitRail.block === B.Rail || hitRail.block === B.PoweredRail)
        ? { x: hitRail.x + 0.5, y: hitRail.y + 0.08, z: hitRail.z + 0.5 }
        : hitRail
          ? { x: hitRail.prev.x + 0.5, y: hitRail.prev.y + 0.08, z: hitRail.prev.z + 0.5 }
          : { x: state.player.pos.x - Math.sin(state.player.yaw) * 2.0, y: state.player.pos.y + 0.08, z: state.player.pos.z - Math.cos(state.player.yaw) * 2.0 };
      const c = rails.spawnCart(heldItem.cartKind, spawnPos, state.world.activeDim, -Math.sin(state.player.yaw), -Math.cos(state.player.yaw));
      if (c) {
        if (state.mode === 'survival') {
          removeItem(state.inventory, state.selected - 1, 1);
          hud.renderHotbar();
        }
        if (codex) grantCodexAchievements(codex.recordCart());
        audio.playBoard?.();
        hud.show(tr('cartDeployed', { name: bName(heldId) }));
        return true;
      }
    }

    if (heldItem && heldItem.vehicleKind && vehicles) {
      const hitVeh = preHit;
      const spawnPos = hitVeh
        ? { x: hitVeh.prev.x + 0.5, y: hitVeh.prev.y + 0.4, z: hitVeh.prev.z + 0.5 }
        : { x: state.player.pos.x - Math.sin(state.player.yaw) * 2.5, y: state.player.pos.y + 0.8, z: state.player.pos.z - Math.cos(state.player.yaw) * 2.5 };
      const v = vehicles.spawnVehicle(heldItem.vehicleKind, spawnPos, state.world.activeDim, state.player.yaw);
      if (v) {
        if (state.mode === 'survival') {
          removeItem(state.inventory, state.selected - 1, 1);
          hud.renderHotbar();
        }
        audio.playPlace(B.Planks);
        hud.show(tr('vehicleDeployed', { name: bName(heldId) }));
        if (codex) grantCodexAchievements(codex.recordVehicle());
        return true;
      }
    }

    if (heldItem && (heldItem.key === 'HomeRecallScroll' || heldItem.key === 'AstrolabeMapScroll')) {
      if (heldItem.key === 'HomeRecallScroll') {
        dismountAll();
        glider?.reset?.();
        fishing?.reset?.();
        const spawnDim = state.spawn?.dim || 'overworld';
        if (state.world.activeDim !== spawnDim) {
          travelToDimension(spawnDim, state.spawn.x, state.spawn.z, null, false, state.spawn.y);
        } else {
          placeAtSafeSpawn(state.spawn);
          state.player.vy = 0;
          state.player.fallStartY = null;
          minimap.reset();
          workerPool.updateTargets();
        }
      } else {
        const clue = computeAstrolabeClue(state.player.pos, state.world.seed, settings.language, state.world.activeDim);
        const prevLen = state.waypoints.length;
        state.waypoints = addWaypoint(state.waypoints, {
          name: clue.name,
          x: clue.x,
          y: clue.y,
          z: clue.z,
          color: WAYPOINT_COLORS[2] || '#8ad8ff',
          dim: state.world.activeDim,
        });
        minimap.reset();
        if (state.waypoints.length > prevLen && codex) grantCodexAchievements(codex.recordWaypoint());
        hud.show(tr('astrolabePinned', { name: clue.name, x: clue.x, z: clue.z }));
      }
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
        hud.renderVitals();
      }
      audio.playMagicCast?.('bolt');
      return true;
    }

    if (heldItem?.toolType === 'rod' && fishing) {
      if (fishing.state === 'idle') {
        const hasBait = state.mode === 'survival' && countItem(state.inventory, 1146) > 0;
        if (hasBait) consumeItems(state.inventory, [[1146, 1]]);
        const eye = state.player.eye();
        const dir = state.player.direction();
        const castRes = fishing.cast([eye.x, eye.y - 0.25, eye.z], [dir.x, dir.y, dir.z], state.world, heldItem, {
          dimId: state.world.activeDim,
          usedBait: hasBait || state.mode === 'creative',
        });
        if (castRes.ok) {
          audio.playFishCast?.();
          if (codex) grantCodexAchievements(codex.recordFishCast());
          if (state.mode === 'survival' && slot) {
            state.inventory[state.selected - 1] = damageTool(slot, 1);
            hud.renderHotbar();
          }
          hud.show(tr(hasBait ? 'fishCastWaitingBait' : 'fishCastWaiting'));
        }
        return true;
      }
      if (fishing.state === 'casting' || fishing.state === 'waiting' || fishing.state === 'bite') {
        const bx = fishing.bobber ? Math.floor(fishing.bobber.x) : Math.floor(state.player.pos.x);
        const bz = fishing.bobber ? Math.floor(fishing.bobber.z) : Math.floor(state.player.pos.z);
        const dimNow = state.world.activeDim || 'overworld';
        const curBiome = dimNow === 'overworld' ? biomeAt(bx, bz, state.world.seed) : getDimension(dimNow).biomeId;
        const r = fishing.onReelTap({
          daylight: skyState(state.worldTime, dimNow).daylight,
          biome: curBiome,
          seed: state.world.seed,
          rodItem: heldItem,
        });
        if (r?.type === 'hook') {
          audio.playFishBite?.();
          hud.show(tr('fishReelHint'));
        }
        return true;
      }
      if (fishing.state === 'reeling') {
        return true;
      }
    }

    if (heldItem && heldItem.key === 'AncientAmphora') {
      const rewards = openSunkenAmphora();
      const labels = [];
      for (const rw of rewards) {
        const nm = settings.language === 'en' ? (itemOf(rw.id)?.enName || bName(rw.id)) : (itemOf(rw.id)?.name || bName(rw.id));
        labels.push(`${nm} ×${rw.qty}`);
        const extraMeta = rw.enchants ? { enchants: rw.enchants } : undefined;
        if (state.mode === 'survival') {
          const rem = addItem(state.inventory, rw.id, rw.qty, extraMeta);
          if (rem > 0) entities.spawnDrop(rw.id, rem, state.player.pos.x, state.player.pos.y + 0.5, state.player.pos.z, extraMeta);
        } else {
          addItem(state.inventory, rw.id, rw.qty, extraMeta);
        }
      }
      if (state.mode === 'survival') removeItem(state.inventory, state.selected - 1, 1);
      audio.playEnchant?.();
      hud.renderHotbar();
      hud.show(tr('fishAmphoraOpen', { items: labels.join('、') }));
      return true;
    }

    if (heldItem && heldItem.key === 'CaveSightElixir') {
      state.nightVisionUntil = performance.now() / 1000 + 180;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      audio.playDrink?.();
      hud.show(tr('caveSightOn'));
      return true;
    }

    if (heldItem && heldItem.key === 'FeatherDew') {
      state.featherFallUntil = performance.now() / 1000 + 180;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      audio.playDrink?.();
      hud.show(tr('featherDewOn'));
      return true;
    }

    if (heldItem && state.mode === 'survival' && (heldItem.food || heldItem.heal || heldItem.heatBuff || heldItem.coldBuff || heldItem.buff)) {
      const pureFood = Boolean(heldItem.food) && !heldItem.heatBuff && !heldItem.coldBuff && !heldItem.buff;
      if (pureFood && (state.hunger ?? 20) >= 20 && (state.health ?? 20) >= 20) {
        return false;
      }
      if (heldItem.food) {
        state.hunger = Math.min(20, (state.hunger ?? 20) + heldItem.food);
      }
      if (heldItem.heal) state.health = Math.min(20, state.health + heldItem.heal);
      if (heldItem.heatBuff) {
        const cur = Math.max(0, Math.min(100, state.temperature ?? 50));
        state.temperature = cur > 40 ? Math.max(40, cur - heldItem.heatBuff) : cur;
      }
      if (heldItem.coldBuff) {
        const cur = Math.max(0, Math.min(100, state.temperature ?? 50));
        state.temperature = cur < 60 ? Math.min(60, cur + heldItem.coldBuff) : cur;
      }
      if (heldItem.buff && state.buffs) {
        const nowSec = performance.now() / 1000;
        const dur = Number(heldItem.buffSec) || 120;
        state.buffs[`${heldItem.buff}Until`] = Math.max(state.buffs[`${heldItem.buff}Until`] || 0, nowSec + dur);
      }
      state.temperature = Math.max(0, Math.min(100, state.temperature ?? 50));
      removeItem(state.inventory, state.selected - 1, 1);
      if (isDrinkableItem(heldItem)) audio.playDrink?.();
      else audio.playEat?.();
      hud.renderHotbar();
      hud.renderVitals();
      hud.updateXpAndBuffs?.();
      return true;
    }

    state.hit = preHit;
    if (!state.hit) return tryAutoEquipGear(heldItem, slot);

    if (heldItem?.toolType === 'hoe') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const prevTillB = state.world.get(state.hit.x, state.hit.y, state.hit.z);
      const prevTillMeta = state.world.getMeta(state.hit.x, state.hit.y, state.hit.z);
      if (tillGround(state.world, state.hit.x, state.hit.y, state.hit.z)) {
        const farmMeta = state.world.getMeta(state.hit.x, state.hit.y, state.hit.z);
        onWorldBlockChanged(state.hit.x, state.hit.y, state.hit.z, B.Farmland, false, prevTillB, prevTillMeta);
        if (farmMeta !== 0) workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: state.hit.x, y: state.hit.y, z: state.hit.z, v: farmMeta });
        if (state.mode === 'survival' && slot) {
          state.inventory[state.selected - 1] = damageTool(slot, 1);
          hud.renderHotbar();
        }
        audio.playPlace(B.Dirt);
        return true;
      }
    }
    if (heldItem?.toolType === 'watering') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const watered = waterFarmlandArea(state.world, state.hit.x, state.hit.y, state.hit.z, 1);
      if (watered.length > 0) {
        for (const u of watered) {
          workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: u.x, y: u.y, z: u.z, v: u.meta });
        }
        if (state.mode === 'survival' && slot) {
          state.inventory[state.selected - 1] = damageTool(slot, 1);
          hud.renderHotbar();
        }
        state.ready = false;
        particles.spawnSplash(state.hit.x + 0.5, state.hit.y + 1.0, state.hit.z + 0.5);
        audio.playSplash();
        hud.show(tr('farmWatered', { n: watered.length }));
        return true;
      }
    }
    if (heldItem?.seedCrop) {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const prevPlantB = state.world.get(state.hit.prev.x, state.hit.prev.y, state.hit.prev.z);
      const prevPlantMeta = state.world.getMeta(state.hit.prev.x, state.hit.prev.y, state.hit.prev.z);
      if (plantCrop(state.world, state.hit.prev.x, state.hit.prev.y, state.hit.prev.z, heldId)) {
        onWorldBlockChanged(state.hit.prev.x, state.hit.prev.y, state.hit.prev.z, heldItem.seedCrop, false, prevPlantB, prevPlantMeta);
        if (state.mode === 'survival') {
          removeItem(state.inventory, state.selected - 1, 1);
          hud.renderHotbar();
        }
        if (codex) grantCodexAchievements(codex.recordPlant());
        audio.playPlace(B.Grass);
        return true;
      }
    }

    const p = state.hit.prev;
    if (systems.net?.canModifyBlocks?.() === false) {
      hud.show(tr('mpVisitorReadOnly'));
      return false;
    }
    const b = state.world.get(p.x, p.y, p.z);
    if (b !== B.Air && b !== B.Water && b !== B.Lava && b !== B.HotSpring) return false;

    const blkId = isBlockId(heldId) ? heldId : 0;
    if (!blkId) return tryAutoEquipGear(heldItem, slot);
    const blkShape = blockShape(blkId);
    let blkMeta = 0;
    if (blkId === B.Torch) {
      const tm = resolveTorchMeta(state.world, p.x, p.y, p.z, state.hit);
      if (tm < 0) {
        hud.show(tr('torchNeedSupport'));
        return false;
      }
      blkMeta = tm;
    } else if (blkShape === 'stairs' || blkShape === 'door' || (blkShape === 'custom' && blockOf(blkId).rotatable)) {
      const dir = Math.floor(((-state.player.yaw * 2 / Math.PI) + 0.5) % 4 + 4) & 3;
      blkMeta = blkShape === 'stairs' ? [2, 1, 3, 0][dir] : dir;
    } else if (blkId === B.WoodSlab || blkId === B.StoneSlab) {
      const topHalf = p.y < state.hit.y || (p.y === state.hit.y && state.player.pitch > 0.15);
      if (topHalf) blkMeta = 1;
    }
    const bodyH = state.player.crouching ? CROUCH_BODY : BODY;
    if (overlaps(state.player.pos, p.x, p.y, p.z, blkId, blkMeta, bodyH)) {
      hud.show(tr('cantPlaceSelf'));
      return false;
    }
    if (systems.net?.isOnline) {
      const remotePeers = systems.net.getRemotePlayers(Date.now(), state.world.activeDim);
      const rBoxes = collectPlayerBoxes(remotePeers, state.world.activeDim);
      for (const rb of rBoxes) {
        if (rb[3] > p.x && rb[0] < p.x + 1 && rb[4] > p.y && rb[1] < p.y + 1 && rb[5] > p.z && rb[2] < p.z + 1) {
          hud.show(tr('mpCantPlaceOnPlayer'));
          return false;
        }
      }
    }
    state.localSwingTimer = 0.28;
    if (getDimension(state.world.activeDim).vaporizeWater && (blkId === B.Water || blkId === B.HotSpring)) {
      particles.spawnSteam(p.x + 0.5, p.y + 0.5, p.z + 0.5, 4);
      audio.playSplash();
      hud.show(tr('dimPyroWaterNotice'));
      return false;
    }

    const prevPlaceMeta = state.world.getMeta(p.x, p.y, p.z);
    const ok = state.world.set(p.x, p.y, p.z, blkId);
    if (!ok) {
      hud.show(tr('editLimit'));
      return false;
    }
    if (blkMeta !== 0 || blkId === B.Torch) {
      state.world.setMeta(p.x, p.y, p.z, blkMeta);
    }
    onWorldBlockChanged(p.x, p.y, p.z, blkId, false, b, prevPlaceMeta);
    if (blkMeta !== 0 || blkId === B.Torch) {
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: p.x, y: p.y, z: p.z, v: blkMeta });
    }
    resonance?.emitSound?.(p.x + 0.5, p.y + 0.5, p.z + 0.5, performance.now() / 1000);
    falling.checkSupport(state.world, p.x, p.y, p.z, onWorldBlockChanged);
    fluid.scheduleAround(p.x, p.y, p.z);
    if (codex) grantCodexAchievements(codex.recordPlace(blkId));
    audio.playPlace(blkId);
    if (b === B.Water || blkId === B.Water) particles.spawnSplash(p.x + 0.5, p.y + 0.9, p.z + 0.5);
    minimap.reset();
    const nearSettle = findNearestSettlement(p.x, p.z, state.world.activeDim, state.world.seed, sampleColumn);
    if (nearSettle && Math.hypot(p.x - nearSettle.ax, p.z - nearSettle.az) <= 28) {
      const prevRep = state.quests?.getReputation?.(nearSettle.culture) ?? 0;
      const newRep = state.quests?.onPlayerBuildInSettlement?.(blkId, nearSettle, 'place') ?? 0;
      if (newRep > prevRep) {
        const tier = state.quests.getReputationTier(nearSettle.culture);
        const cLabel = settings.language === 'en' ? nearSettle.enName : nearSettle.name;
        const tLabel = settings.language === 'en' ? tier.enName : tier.name;
        hud.show(tr('settlementRepUp', { culture: cLabel, rep: newRep, tier: tLabel }));
      }
    }
    if (state.mode === 'survival') {
      removeItem(state.inventory, state.selected - 1, 1);
      hud.renderHotbar();
    }
    return true;
  }

  function resetWorld(s) {
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.world = new World(seedOf(s));
    state.player = new Player();
    const sp = findSpawn(state.world.seed);
    state.world.load(chunkCoord(sp.x), chunkCoord(sp.z));
    state.player.pos = { x: sp.x + .5, y: sp.y, z: sp.z + .5 };
    while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
    state.spawn = { ...state.player.pos, dim: 'overworld' };
    state.player.pitch = -.08;
    let best = Infinity;
    state.player.yaw = .72;
    for (let j = 0; j < 16; j++) {
      const angle = j * Math.PI / 8;
      const h = elevation(sp.x - Math.round(22 * Math.sin(angle)), sp.z - Math.round(22 * Math.cos(angle)), state.world.seed);
      if (h < best) {
        best = h;
        state.player.yaw = angle;
      }
    }
    state.targetKey = '';
    state.lastCompassText = '';
    state.ready = false;
    state.acc = 0;
    state.hit = null;
    state.preview = true;
    state.dead = false;
    cancelSleep();
    state.modalMode = null;
    state.worldTime = 0.14;
    state.health = 20;
    state.hunger = 20;
    state.temperature = 50;
    state.xp = 0;
    state.xpLevel = 0;
    state.enchantSeed = 1337;
    state.enchantSlot = null;
    state.anvilBase = null;
    state.anvilSacrifice = null;
    state.craftGrid = [null, null, null, null, null, null, null, null, null];
    state.heldCursor = null;
    state.altarItem = null;
    state.hotbar = [...DEFAULT_HOTBAR];
    state.selected = 1;
    state.buffs = { hasteUntil: 0, swiftUntil: 0, strengthUntil: 0, regenUntil: 0, lotusUntil: 0 };
    state.prismAegisUntil = 0;
    state.pilotedVehicleId = null;
    state.riddenCartId = null;
    state.attackCooldown = 0;
    state.attackCooldownMax = 0.4;
    state.creativeStorage = Array(27).fill(null);
    state.quests = new QuestSystem();
    state.equipment = { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null };
    state.discoveredRecipes = new Set();
    state.oxygen = 10;
    state.lastDamageAgo = 99;
    state.drownAcc = 0;
    state.regenAcc = 0;
    state.wasInWater = false;
    state.waypoints = [];
    state.dayCount = 0;
    state.nightVisionUntil = 0;
    state.featherFallUntil = 0;
    state.dodgeIframes = 0;
    state.dodgeCooldown = 0;
    state.shieldUntil = 0;
    state.mountedMobId = null;
    state.defeatedBosses = new Set();
    state.astralWings = false;
    state.worldDifficulty = settings.worldDifficulty || 'normal';
    state.survivalDifficulty = settings.survivalDifficulty || 'classic';
    resetTransientStates();
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    callbacks.onResetMobCache?.();
    npcSystem?.clear?.();
    npcSystem?.restoreState?.(null, null);
    bossManager?.clearAll?.();
    resonance.clear();
    vehicles?.clear?.();
    relics?.clear?.();
    codex?.clear?.();
    rails?.clear?.();
    worldEvents?.clear?.();
    weather.reset(state.world.seed, state.worldTime, 0);
    minimap.reset();
    hud.resetMining();
    systems.net?.setWorld?.(state.world, state.currentSeedText);
    workerPool.syncReset();
    workerPool.updateTargets();
  }

  function applyLoadedWorld(data) {
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.world = World.fromSave(data);
    state.player = new Player();
    state.player.pos = { x: data.player.x, y: data.player.y, z: data.player.z };
    state.player.yaw = data.player.yaw;
    state.player.pitch = data.player.pitch;
    state.currentWorldId = data.id;
    state.currentWorldName = data.name;
    state.currentSeedText = data.seedText;
    state.worldCreated = data.created;
    state.worldTime = data.time;
    state.dayCount = Math.max(0, Math.floor(data.dayCount ?? 0));
    state.nightVisionUntil = 0;
    state.featherFallUntil = 0;
    state.mode = GAME_MODES.includes(data.mode) ? data.mode : 'creative';
    if (state.mode === 'spectator') state.player.flying = true;
    state.health = (data.health ?? 20) <= 0 ? 20 : (data.health ?? 20);
    state.hunger = data.hunger ?? 20;
    state.temperature = Math.max(0, Math.min(100, data.temperature ?? 50));
    state.attackCooldown = 0;
    state.attackCooldownMax = 0.4;
    state.creativeStorage = Array.isArray(data.creativeStorage) ? data.creativeStorage.slice(0, 27) : Array(27).fill(null);
    while (state.creativeStorage.length < 27) state.creativeStorage.push(null);
    state.buffs = { hasteUntil: 0, swiftUntil: 0, strengthUntil: 0, regenUntil: 0, lotusUntil: 0 };
    state.prismAegisUntil = 0;
    state.enchantSeed = 1337;
    state.enchantSlot = null;
    state.anvilBase = null;
    state.anvilSacrifice = null;
    state.craftGrid = [null, null, null, null, null, null, null, null, null];
    state.heldCursor = null;
    state.altarItem = null;
    state.quests = QuestSystem.fromJSON(data.quests);
    if (data.reputation && typeof data.reputation === 'object') {
      for (const [k, v] of Object.entries(data.reputation)) {
        if (k in state.quests.reputation && Number.isFinite(v) && v >= 0) {
          state.quests.reputation[k] = Math.max(state.quests.reputation[k], Math.round(v));
        }
      }
    }
    state.survivalDifficulty = data.survivalDifficulty === 'full' ? 'full' : 'classic';
    state.worldDifficulty = data.worldDifficulty || settings.worldDifficulty || 'normal';
    state.dodgeIframes = 0;
    state.dodgeCooldown = 0;
    state.defeatedBosses = new Set(Array.isArray(data.defeatedBosses) ? data.defeatedBosses : []);
    state.astralWings = Boolean(data.astralWings);
    state.discoveredRecipes = new Set(Array.isArray(data.discoveredRecipes) ? data.discoveredRecipes : []);
    state.oxygen = 10;
    state.lastDamageAgo = 99;
    state.drownAcc = 0;
    state.regenAcc = 0;
    state.wasInWater = false;
    state.dead = false;
    cancelSleep();
    state.modalMode = null;
    state.waypoints = normalizeWaypoints(data.waypoints);
    state.xp = Math.max(0, Math.floor(Number(data.xp) || 0));
    state.xpLevel = Math.max(0, Math.floor(Number(data.xpLevel) || 0));
    resetTransientStates();
    codex?.fromJSON?.(data.codex);
    vehicles?.fromJSON?.(data.vehicles);
    rails?.fromJSON?.(data.minecarts);
    relics?.clear?.();
    worldEvents?.clear?.();
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    callbacks.onResetMobCache?.();
    npcSystem?.clear?.();
    npcSystem?.restoreState?.(data.companion || null, data.npcStates || null);
    bossManager?.clearAll?.();
    if (bossManager?.defeatedSet) {
      for (const db of state.defeatedBosses) bossManager.defeatedSet.add(db);
    }
    resonance.clear();
    weather.reset(state.world.seed, state.worldTime, state.dayCount);
    minimap.reset();
    $('deathOverlay').hidden = true;
    state.spawn = data.spawn
      ? { x: data.spawn.x, y: data.spawn.y, z: data.spawn.z, dim: data.spawn.dim || 'overworld' }
      : { x: data.player.x, y: data.player.y, z: data.player.z, dim: data.activeDim || 'overworld' };
    state.targetKey = '';
    state.lastCompassText = '';
    state.ready = false;
    state.acc = 0;
    state.hit = null;
    state.preview = true;
    state.started = true;
    systems.net?.setWorld?.(state.world, state.currentSeedText);
    workerPool.syncReset();
    workerPool.updateTargets();
  }

  function respawn() {
    state.health = 20;
    state.hunger = 20;
    state.temperature = 50;
    state.oxygen = 10;
    state.lastDamageAgo = 99;
    state.drownAcc = 0;
    state.regenAcc = 0;
    state.wasInWater = false;
    state.dead = false;
    state.dodgeIframes = 0;
    state.dodgeCooldown = 0;
    resetTransientStates();
    relics?.clear?.();
    cancelSleep();
    state.modalMode = null;
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    // Flush pets/Camels & saddlebags before switching dimension or saving; keep living non-hostiles on same-dim respawn
    flushChunkEntities();
    entities.projectiles && (entities.projectiles.length = 0);
    bossManager?.onPlayerDeath?.(state.world);
    resonance.clear();
    weather.reset(state.world.seed, state.worldTime, state.dayCount || 0);
    minimap.reset();
    $('deathOverlay').hidden = true;
    const spawnDim = state.spawn?.dim || 'overworld';
    if (spawnDim !== state.world.activeDim) {
      travelToDimension(spawnDim, state.spawn.x, state.spawn.z, tr('respawnBtn'), false, state.spawn.y);
      // Re-populate mobs for spawn chunk before autosave writes chunkEntities
      const spCx = chunkCoord(state.spawn.x), spCz = chunkCoord(state.spawn.z);
      mobSystem?.restoreForChunk?.(state.world, spawnDim, spCx, spCz);
    } else {
      mobSystem?.clearHostiles?.();
    }
    placeAtSafeSpawn(state.spawn);
    state.player.vy = 0;
    state.player.fallStartY = null;
    workerPool.updateTargets();
    hud.renderVitals();
    callbacks.autosave?.(false);
    callbacks.enterPlay?.(true);
  }

  function grantCodexAchievements(list) {
    if (!Array.isArray(list) || !list.length) return;
    for (const ach of list) {
      grantXp(state, ach.xpReward || 10);
      audio?.playAchievement?.();
      hud.showAchievementToast?.(ach);
    }
    hud.updateXpAndBuffs?.();
  }

  function useRelicSkill(explicitItemId = 0) {
    if (!relics || state.dead || state.mode === 'spectator') return false;
    const res = relics.trigger(state, state.world, mobSystem, bossManager, {
      itemId: explicitItemId,
      nowSec: performance.now() / 1000,
      onBossKilled: (bRes) => handleBossDefeated(bRes),
      onBeforeTeleport: () => dismountAll(),
      onMobKilled: (m, mRes) => {
        for (const [dropId, qty] of (mRes?.drops || [])) {
          entities.spawnDrop(dropId, qty, m.x, m.y + 0.5, m.z);
        }
        state.quests?.onKill?.(m.type, 1);
        if (codex) grantCodexAchievements(codex.recordMob(m.type, true));
        grantScaledXp(m.hostile ? 5 : 2);
        audio.playKill?.();
      },
    });
    if (!res.ok) {
      if (res.reason === 'cooldown') hud.show(tr('relicCooldownMsg', { s: res.waitSec }));
      else hud.show(tr('relicNoneMsg'));
      return false;
    }
    audio.playRelicSkill?.(res.skill.id);
    particles.spawnBurst?.(state.player.pos.x, state.player.pos.y + 0.8, state.player.pos.z, [res.skill.color], 20, 'ring');
    const nm = settings.language === 'en' ? res.skill.enName : res.skill.name;
    hud.show(tr('relicCastMsg', { name: nm }));
    if (codex) grantCodexAchievements(codex.recordRelicUse());
    hud.renderVitals();
    hud.updateRelicHud?.();
    return true;
  }

  function dropHeldItem(dropAll = false) {
    if (state.mode === 'spectator' || state.dead || (state.sleeping || 0) > 0) return false;
    if (state.mode === 'survival') {
      const slotIdx = state.selected - 1;
      const slot = state.inventory[slotIdx];
      if (!slot || !slot.id || slot.count <= 0) return false;
      const qty = dropAll ? slot.count : 1;
      const meta = {
        ...slot,
        ...(Array.isArray(slot.affixes) ? { affixes: [...slot.affixes] } : {}),
      };
      removeItem(state.inventory, slotIdx, qty);
      entities.throwDrop(state.world, slot.id, qty, state.player.eye(), state.player.direction(), meta);
      state.quests?.syncInventoryCounts?.(state.inventory);
      hud.renderHotbar();
    } else {
      const heldId = state.hotbar[state.selected - 1];
      if (!heldId) return false;
      const qty = dropAll ? Math.min(64, entryMaxStack(heldId)) : 1;
      entities.throwDrop(state.world, heldId, qty, state.player.eye(), state.player.direction(), null);
    }
    state.localSwingTimer = 0.18;
    audio.playDrop?.();
    return true;
  }

  return {
    setGameMode,
    applyDamage,
    triggerDeath,
    cancelSleep,
    completeSleep,
    onWorldBlockChanged,
    applyRemoteBlockOp,
    breakBlock,
    placeBlock,
    dropHeldItem,
    useRelicSkill,
    getAimInteractionHint,
    grantCodexAchievements,
    attackMelee,
    triggerMissSwing,
    interactNpcOrCompanion,
    handleBossDefeated,
    dodgeRoll,
    dismountMob,
    dismountAll,
    grantScaledXp,
    flushChunkEntities,
    clearHostiles,
    travelToDimension,
    resetWorld,
    applyLoadedWorld,
    respawn,
  };
}
