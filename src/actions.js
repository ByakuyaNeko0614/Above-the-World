// 玩家互動動作、世界重置、多維度切換、存檔套用與重生控制（從 game.js 抽出）。
import { HEIGHT, B, chunkCoord } from './constants.js';
import { blockOf, blockShape } from './blocks.js';
import { elevation, findSpawn, sampleColumn } from './worldgen.js';
import { DIMENSION_IDS, getDimension, findSafeDimLanding } from './dimensions.js';
import { findNearestSettlement, isProtectedSettlementBlock } from './structures.js';
import { QuestSystem } from './quests.js';
import { seedOf } from './noise.js';
import { World } from './world.js';
import { updateLightAround } from './lighting.js';
import { Player, BODY, CROUCH_BODY, collides, overlaps, collectPlayerBoxes, ray } from './physics.js';
import { GAME_MODES } from './state.js';
import { itemOf, isBlockId, canHarvest, damageTool, computeArmorStats as getArmorStats, entryMaxStack } from './items.js';
import { computeWeaponHit, sweepMeleeTargets, tryDodgeRoll, applyIncomingDamage } from './combat.js';
import { addItem, removeItem, consumeItems } from './inventory.js';
import { unlockRecipesForItem } from './crafting.js';
import { computeAstrolabeClue } from './stations.js';
import { WAYPOINT_COLORS, addWaypoint, normalizeWaypoints } from './waypoints.js';
import { t, localizedBlockName } from './i18n.js';

const $ = (id) => document.getElementById(id);

export function createActions(state, settings, systems, callbacks) {
  const { renderer, audio, minimap, particles, wildlife, weather, falling, fluid, entities, mobSystem, npcSystem, bossManager, glider, resonance, hud, workerPool } = systems;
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

  function triggerDeath(reason) {
    cancelSleep();
    const cmdOv = $('cmdOverlay');
    if (cmdOv) cmdOv.hidden = true;
    bossManager?.onPlayerDeath?.(state.world);
    hud.updateBossBar?.(null);
    state.dead = true;
    state.modalMode = 'dead';
    state.playing = false;
    state.keys.clear();
    state.mouseHeld = false;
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
      if (res.blocked) {
        audio.playBlock?.();
        hud.show(tr('shieldBlocked'));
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
    if (res.bossId) state.quests?.onKill?.(res.bossId, 1);
    if (res.bossId === 'astral_weaver') {
      state.astralWings = true;
      const mx = Math.floor(res.altarPos.x) + 2;
      const my = Math.floor(res.altarPos.y);
      const mz = Math.floor(res.altarPos.z);
      if (state.world.get(mx, my, mz) === B.Air && state.world.set(mx, my, mz, B.StarMonument)) {
        onWorldBlockChanged(mx, my, mz, B.StarMonument);
      }
      hud.show(tr('bossVictoryMonument'));
    } else {
      hud.show(tr('bossDefeated', { name: tr(`boss_${res.bossId}`) }));
    }
    callbacks.autosave?.(false);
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

    const curCd = Math.max(0, Number(state.attackCooldown) || 0);
    const maxCd = Math.max(0.05, Number(state.attackCooldownMax) || 0.4);
    const charge = Math.max(0, Math.min(1, 1 - curCd / maxCd));
    const cdMax = it?.attackCooldown || 0.4;

    let hitSomething = false;
    if (activeBoss && (!activeBoss.dim || activeBoss.dim === state.world.activeDim)) {
      const origin = state.player.eye();
      const dir = state.player.direction();
      if (Array.isArray(activeBoss.anchors)) {
        for (const a of activeBoss.anchors) {
          if (!a.alive) continue;
          const adx = a.x - origin.x, ady = (a.y + 0.6) - origin.y, adz = a.z - origin.z;
          const ad = Math.hypot(adx, ady, adz);
          if (ad <= 4.0 && ad > 0.1 && (adx * dir.x + ady * dir.y + adz * dir.z) / ad >= 0.55) {
            if (bossManager.breakAnchor(a.idx)) hitSomething = true;
          }
        }
      }
      const bdx = activeBoss.x - origin.x;
      const bdy = (activeBoss.y + activeBoss.height * 0.5) - origin.y;
      const bdz = activeBoss.z - origin.z;
      const bDist = Math.hypot(bdx, bdy, bdz);
      if (bDist <= 4.5 && bDist > 0.1 && (bdx * dir.x + bdy * dir.y + bdz * dir.z) / bDist >= 0.30) {
        const baseHit = computeWeaponHit({ voxelLight: 8, charge }, activeBoss, weaponSlot, isCrit, heldBlock);
        const bossRes = bossManager.damageBoss(
          baseHit.damage,
          { toolType: it?.toolType, weaponId: heldId, isCrit: baseHit.crit, affixes: slot?.affixes, precomputed: true },
          state.player.pos,
          { defeatedBosses: state.defeatedBosses },
        );
        handleBossDefeated(bossRes);
        hitSomething = true;
      }
    }

    if (hits.length === 0 && !hitSomething) return false;

    for (const { mob, knockback } of hits) {
      const dmgInfo = computeWeaponHit({ voxelLight: mob.light || 0, charge }, mob, weaponSlot, isCrit, heldBlock);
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
      if (res.killed) {
        for (const [dropId, qty] of res.drops) {
          entities.spawnDrop(dropId, qty, mob.x, mob.y + 0.5, mob.z);
        }
        state.quests?.onKill?.(mob.type, 1);
      }
      hitSomething = true;
    }
    state.attackCooldownMax = cdMax;
    state.attackCooldown = cdMax;
    audio.playHit?.(isCrit && charge >= 0.8);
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
    const cdMax = it?.attackCooldown || 0.4;
    state.attackCooldownMax = cdMax;
    state.attackCooldown = cdMax;
    return true;
  }

  function onWorldBlockChanged(wx, wy, wz, bVal, skipNet = false) {
    state.ready = false;
    updateLightAround(state.world, wx, wy, wz);
    workerPool.broadcast({ type: 'edit', dim: state.world.activeDim, x: wx, y: wy, z: wz, b: bVal });
    if (!skipNet) {
      const mVal = state.world.getMeta(wx, wy, wz);
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, wx, wy, wz, bVal, mVal);
    }
  }

  function applyRemoteBlockOp(op) {
    if (!op || !state.world) return false;
    const dim = op.dim || state.world.activeDim;
    const bx = Math.floor(op.x), by = Math.floor(op.y), bz = Math.floor(op.z);
    const bv = Number(op.b) || 0;
    const mv = Number(op.meta) & 0xff;
    if (dim !== state.world.activeDim) {
      state.world.setInDim(dim, bx, by, bz, bv);
      state.world.setMetaInDim(dim, bx, by, bz, mv);
      workerPool.broadcast({ type: 'edit', dim, x: bx, y: by, z: bz, b: bv });
      workerPool.broadcast({ type: 'meta', dim, x: bx, y: by, z: bz, v: mv });
      return true;
    }
    state.world.setOrRecord(bx, by, bz, bv);
    state.world.setMetaOrRecord(bx, by, bz, mv);
    state.ready = false;
    updateLightAround(state.world, bx, by, bz);
    workerPool.broadcast({ type: 'edit', dim, x: bx, y: by, z: bz, b: bv });
    workerPool.broadcast({ type: 'meta', dim, x: bx, y: by, z: bz, v: mv });
    minimap.reset();
    return true;
  }

  function setGameMode(nextMode) {
    if (!GAME_MODES.includes(nextMode)) return state.mode;
    state.mode = nextMode;
    if (nextMode === 'spectator') {
      state.player.flying = true;
      state.player.gliding = false;
      state.player.crouching = false;
      state.mouseHeld = false;
      hud.resetMining();
      glider.reset();
      state.dead = false;
      const dOv = $('deathOverlay');
      if (dOv) dOv.hidden = true;
    } else if (nextMode === 'survival') {
      state.player.flying = false;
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
    if (state.mode === 'survival' && heldSlot?.affixes?.includes('vein_mine')) {
      const seen = new Set([`${h.x},${h.y},${h.z}`]);
      for (let i = 0; i < targets.length && targets.length < 8; i++) {
        const cur = targets[i];
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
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
    for (const tb of targets) {
      const ent = state.world.blockEntities.get(activeDim, tb.x, tb.y, tb.z);
      if (!state.world.set(tb.x, tb.y, tb.z, B.Air)) {
        if (!anyBroke) hud.show(tr('editLimit'));
        break;
      }
      anyBroke = true;
      onWorldBlockChanged(tb.x, tb.y, tb.z, B.Air);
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
      falling.triggerCaveCollapse(state.world, tb.x, tb.y, tb.z, settings.looseCaveCeiling);
      fluid.scheduleAround(tb.x, tb.y, tb.z);

      const drop = blockOf(tb.b).drop;
      if (state.mode === 'survival' && harvested && drop > 0) {
        if (settings.directPickup) {
          const rem = addItem(state.inventory, drop, 1);
          if (rem > 0) entities.spawnDrop(drop, rem, tb.x + 0.5, tb.y + 0.4, tb.z + 0.5);
        } else {
          entities.spawnDrop(drop, 1, tb.x + 0.5, tb.y + 0.4, tb.z + 0.5);
        }
        const unlocked = unlockRecipesForItem(state.discoveredRecipes, drop);
        if (!settings.showAllRecipes && unlocked.length > 0) {
          hud.show(tr('blueprintFound', { name: bName(unlocked[0].out[0]) }));
        }
      }
    }
    if (!anyBroke) return false;
    audio.playBreak(h.block);
    particles.spawnBreak(h.x, h.y, h.z, h.block);
    minimap.reset();
    if (state.mode === 'survival') {
      if (heldSlot) state.inventory[state.selected - 1] = damageTool(heldSlot, targets.length);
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
    flushChunkEntities();
    for (const k of state.world.chunks.keys()) renderer.remove(k);
    state.mountedMobId = null;
    state.world.setDimension(dest);
    if (!workerPool.count) {
      for (const k of state.world.chunks.keys()) state.world.dirty.add(k);
    }
    const tx = targetX ?? Math.floor(state.player.pos.x);
    const tz = targetZ ?? Math.floor(state.player.pos.z);
    if (skipPad) {
      state.player.pos = { x: tx, y: 196, z: tz };
    } else if (Number.isFinite(targetY)) {
      state.world.load(chunkCoord(tx), chunkCoord(tz));
      state.player.pos = { x: tx, y: targetY, z: tz };
      while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
      state.player.vy = 0;
    } else {
      const land = findSafeDimLanding(state.world, dest, tx, tz);
      state.player.pos = { x: land.x, y: land.y, z: land.z };
      state.player.vy = 0;
    }
    state.player.fallStartY = state.player.pos.y;
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    bossManager?.onPlayerDeath?.(state.world);
    for (const c of state.world.chunks.values()) {
      mobSystem?.restoreForChunk?.(state.world, dest, c.cx, c.cz);
    }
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
      entities.spawnProjectile('nature_bolt', state.player.eye(), state.player.direction(), 26);
      state.health = Math.min(20, state.health + 3);
      if (state.mode === 'survival' && slot) {
        state.inventory[state.selected - 1] = damageTool(slot, 1);
        hud.renderHotbar();
      }
      hud.renderVitals();
      audio.playSplash();
      hud.show(tr('natureStaffCast'));
      return true;
    }

    if (heldItem && (heldItem.key === 'FlareOrb' || heldItem.key === 'ResonanceStaff' || heldItem.key === 'RecurveBow' || heldItem.key === 'FrostCrystalOrb')) {
      const kind = heldItem.key === 'FlareOrb' ? 'flare'
        : heldItem.key === 'ResonanceStaff' ? 'bolt'
        : heldItem.key === 'FrostCrystalOrb' ? 'frost_orb'
        : 'arrow';
      if (state.mode === 'creative' || kind !== 'arrow' || consumeItems(state.inventory, [[1046, 1]])) {
        entities.spawnProjectile(kind, state.player.eye(), state.player.direction(), kind === 'bolt' ? 28 : 20);
        if (state.mode === 'survival' && (kind === 'flare' || kind === 'frost_orb')) {
          removeItem(state.inventory, state.selected - 1, 1);
          hud.renderHotbar();
        }
        audio.playPlace(B.GlowCrystal);
        return true;
      }
    }

    const aimedNpc = pickAimedNpcOrCompanion(4.2, 0.84);
    if (aimedNpc) {
      if (aimedNpc.kind === 'companion') hud.openCompanionModal?.(aimedNpc.entity);
      else hud.openNpcModal?.(aimedNpc.entity);
      return true;
    }

    const targetMob = mobSystem?.pickTargetMob?.(state.player.eye(), state.player.direction(), 4.2);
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
      if (heldId > 0 && mobSystem.feedMob(targetMob, heldId)) {
        if (state.mode === 'survival') {
          removeItem(state.inventory, state.selected - 1, 1);
          hud.renderHotbar();
        }
        audio.playSplash();
        hud.show(targetMob.tamed ? tr('petTamed', { name: targetMob.type }) : tr('petFed', { name: targetMob.type }));
        return true;
      }
      if (targetMob.tamed) {
        if (state.player.crouching && targetMob.type === 'camel' && targetMob.saddlebag) {
          hud.openInventory({ kind: 'saddlebag', mobId: targetMob.id });
          return true;
        }
        if (targetMob.type === 'camel' || targetMob.type === 'skywing' || targetMob.type === 'magma_strider') {
          state.mountedMobId = targetMob.id;
          state.player.pos.x = targetMob.x;
          state.player.pos.z = targetMob.z;
          state.player.pos.y = targetMob.y + 0.85;
          hud.show(tr('mountedNotice', { name: targetMob.type }));
          return true;
        }
      }
    }

    if (heldItem && heldItem.key === 'HorizonShield') {
      state.shieldUntil = performance.now() / 1000 + 0.65;
      audio.playBlock?.();
      return true;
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

    if (heldItem && (heldItem.key === 'HomeRecallScroll' || heldItem.key === 'AstrolabeMapScroll')) {
      if (heldItem.key === 'HomeRecallScroll') {
        const spawnDim = state.spawn?.dim || 'overworld';
        if (state.world.activeDim !== spawnDim) {
          travelToDimension(spawnDim, state.spawn.x, state.spawn.z, null, false, state.spawn.y);
        } else {
          state.world.load(chunkCoord(state.spawn.x), chunkCoord(state.spawn.z));
          state.player.pos = { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z };
          while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
          state.player.vy = 0;
          state.player.fallStartY = null;
          workerPool.updateTargets();
        }
      } else {
        const clue = computeAstrolabeClue(state.player.pos, state.world.seed, settings.language);
        state.waypoints = addWaypoint(state.waypoints, {
          name: clue.name,
          x: clue.x,
          y: clue.y,
          z: clue.z,
          color: WAYPOINT_COLORS[2] || '#8ad8ff',
          dim: state.world.activeDim,
        });
        minimap.reset();
        hud.show(tr('astrolabePinned', { name: clue.name, x: clue.x, z: clue.z }));
      }
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
        hud.renderVitals();
      }
      audio.playSplash();
      return true;
    }

    if (heldItem && heldItem.key === 'CaveSightElixir') {
      state.nightVisionUntil = performance.now() / 1000 + 180;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      audio.playSplash();
      hud.show(tr('caveSightOn'));
      return true;
    }

    if (heldItem && heldItem.key === 'FeatherDew') {
      state.featherFallUntil = performance.now() / 1000 + 180;
      if (state.mode === 'survival') {
        removeItem(state.inventory, state.selected - 1, 1);
        hud.renderHotbar();
      }
      audio.playSplash();
      hud.show(tr('featherDewOn'));
      return true;
    }

    if (heldItem && state.mode === 'survival' && (heldItem.food || heldItem.heal || heldItem.heatBuff || heldItem.coldBuff)) {
      if (heldItem.food) state.hunger = Math.min(20, (state.hunger ?? 20) + heldItem.food);
      if (heldItem.heal) state.health = Math.min(20, state.health + heldItem.heal);
      if (heldItem.heatBuff) {
        const cur = Math.max(0, Math.min(100, state.temperature ?? 50));
        state.temperature = cur > 40 ? Math.max(40, cur - heldItem.heatBuff) : cur;
      }
      if (heldItem.coldBuff) {
        const cur = Math.max(0, Math.min(100, state.temperature ?? 50));
        state.temperature = cur < 60 ? Math.min(60, cur + heldItem.coldBuff) : cur;
      }
      state.temperature = Math.max(0, Math.min(100, state.temperature ?? 50));
      removeItem(state.inventory, state.selected - 1, 1);
      audio.playSplash();
      hud.renderHotbar();
      hud.renderVitals();
      return true;
    }

    state.hit = ray(state.world, state.player.eye(), state.player.direction());
    if (!state.hit) return false;

    const hitInfo = blockOf(state.hit.block);
    if (hitInfo.station === 'prism') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const nextMode = ((state.world.getMeta(state.hit.x, state.hit.y, state.hit.z) & 3) + 1) & 3;
      state.world.setMeta(state.hit.x, state.hit.y, state.hit.z, nextMode);
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: state.hit.x, y: state.hit.y, z: state.hit.z, v: nextMode });
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, state.hit.x, state.hit.y, state.hit.z, state.hit.block, nextMode);
      hud.show(['OR', 'AND', 'NOT', 'PULSE'][nextMode]);
      audio.playPlace(B.GlowCrystal);
      return true;
    }
    if (hitInfo.station === 'door' || hitInfo.station === 'trapdoor') {
      if (systems.net?.canModifyBlocks?.() === false) { hud.show(tr('mpVisitorReadOnly')); return false; }
      const m = state.world.getMeta(state.hit.x, state.hit.y, state.hit.z);
      state.world.setMeta(state.hit.x, state.hit.y, state.hit.z, m ^ 4);
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: state.hit.x, y: state.hit.y, z: state.hit.z, v: m ^ 4 });
      systems.net?.sendLocalBlockOp?.(state.world.activeDim, state.hit.x, state.hit.y, state.hit.z, state.hit.block, m ^ 4);
      state.ready = false;
      audio.playPlace(state.hit.block);
      return true;
    }
    if (hitInfo.station === 'bed') {
      state.spawn = { x: state.hit.x + 0.5, y: state.hit.y + 0.6, z: state.hit.z + 0.5, dim: state.world.activeDim };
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
      const res = bossManager?.interactAltar?.(state.world, state.hit.x, state.hit.y, state.hit.z, state.world.activeDim, {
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
      const nearSettle = findNearestSettlement(state.hit.x, state.hit.z, state.world.activeDim, state.world.seed, sampleColumn);
      if (nearSettle && nearSettle.noticeBoard.x === state.hit.x && nearSettle.noticeBoard.y === state.hit.y && nearSettle.noticeBoard.z === state.hit.z) {
        hud.openQuestModal?.(nearSettle.culture);
        return true;
      }
      hud.openInventory({ kind: 'sign', x: state.hit.x, y: state.hit.y, z: state.hit.z });
      return true;
    }
    if (hitInfo.station) {
      hud.openInventory({ kind: hitInfo.station, x: state.hit.x, y: state.hit.y, z: state.hit.z });
      return true;
    }

    const p = state.hit.prev;
    if (systems.net?.canModifyBlocks?.() === false) {
      hud.show(tr('mpVisitorReadOnly'));
      return false;
    }
    const b = state.world.get(p.x, p.y, p.z);
    if (b !== B.Air && b !== B.Water && b !== B.Lava && b !== B.HotSpring) return false;

    const blkId = isBlockId(heldId) ? heldId : 0;
    if (!blkId) return false;
    const blkShape = blockShape(blkId);
    let blkMeta = 0;
    if (blkShape === 'stairs' || blkShape === 'door') {
      blkMeta = Math.floor(((-state.player.yaw * 2 / Math.PI) % 4 + 4) % 4) & 3;
    } else if (blkShape === 'slab' && blkId !== B.Bed) {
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

    const ok = state.world.set(p.x, p.y, p.z, blkId);
    if (!ok) {
      hud.show(tr('editLimit'));
      return false;
    }
    if (blkMeta !== 0) {
      state.world.setMeta(p.x, p.y, p.z, blkMeta);
      workerPool.broadcast({ type: 'meta', dim: state.world.activeDim, x: p.x, y: p.y, z: p.z, v: blkMeta });
    }
    onWorldBlockChanged(p.x, p.y, p.z, blkId);
    falling.checkSupport(state.world, p.x, p.y, p.z, onWorldBlockChanged);
    fluid.scheduleAround(p.x, p.y, p.z);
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
    state.health = 20;
    state.hunger = 20;
    state.temperature = 50;
    state.attackCooldown = 0;
    state.attackCooldownMax = 0.4;
    state.creativeStorage = Array(27).fill(null);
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
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    npcSystem?.clear?.();
    npcSystem?.restoreState?.(null, null);
    bossManager?.clear?.();
    glider.reset();
    resonance.clear();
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
    state.creativeStorage = Array(27).fill(null);
    state.quests = QuestSystem.fromJSON(data.quests);
    if (data.reputation && typeof data.reputation === 'object') {
      for (const [k, v] of Object.entries(data.reputation)) {
        if (k in state.quests.reputation && Number.isFinite(v) && v >= 0) {
          state.quests.reputation[k] = Math.max(state.quests.reputation[k], Math.round(v));
        }
      }
    }
    state.survivalDifficulty = data.survivalDifficulty === 'full' ? 'full' : settings.survivalDifficulty;
    state.worldDifficulty = data.worldDifficulty || settings.worldDifficulty || 'normal';
    state.dodgeIframes = 0;
    state.dodgeCooldown = 0;
    state.shieldUntil = 0;
    state.mountedMobId = null;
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
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    npcSystem?.clear?.();
    npcSystem?.restoreState?.(data.companion || null, data.npcStates || null);
    bossManager?.clear?.();
    for (const c of state.world.chunks.values()) {
      mobSystem?.restoreForChunk?.(state.world, state.world.activeDim, c.cx, c.cz);
    }
    glider.reset();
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
    state.shieldUntil = 0;
    state.mountedMobId = null;
    cancelSleep();
    state.modalMode = null;
    particles.clear();
    wildlife.reset();
    falling.clear();
    fluid.clear();
    entities.clear();
    mobSystem?.clear?.();
    bossManager?.clear?.();
    glider.reset();
    resonance.clear();
    weather.reset(state.world.seed, state.worldTime);
    minimap.reset();
    $('deathOverlay').hidden = true;
    const spawnDim = state.spawn?.dim || 'overworld';
    if (spawnDim !== state.world.activeDim) {
      travelToDimension(spawnDim, state.spawn.x, state.spawn.z, tr('respawnBtn'), false, state.spawn.y);
    }
    state.world.load(chunkCoord(state.spawn.x), chunkCoord(state.spawn.z));
    state.player.pos = { x: state.spawn.x, y: state.spawn.y, z: state.spawn.z };
    while (collides(state.world, state.player.pos) && state.player.pos.y < HEIGHT + 1) state.player.pos.y++;
    state.player.vy = 0;
    state.player.fallStartY = null;
    workerPool.updateTargets();
    hud.renderVitals();
    callbacks.autosave?.(false);
    callbacks.enterPlay?.(true);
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
    attackMelee,
    triggerMissSwing,
    interactNpcOrCompanion,
    handleBossDefeated,
    dodgeRoll,
    dismountMob,
    flushChunkEntities,
    clearHostiles,
    travelToDimension,
    resetWorld,
    applyLoadedWorld,
    respawn,
  };
}
