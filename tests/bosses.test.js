import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { ITEMS } from '../src/items.js';
import { RIG_PRESETS } from '../src/models.js';
import { BOSS_DEFS, BOSS_ENGAGE_RADIUS, BOSS_DISENGAGE_RADIUS, BOSS_LEASH_RADIUS, BOSS_RESET_RADIUS, BOSS_RESET_DELAY, BOSS_ATTACK_CATALOG, BossManager } from '../src/bosses.js';

function flatBossWorld(floorY = 64) {
  const w = new World(606);
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      const light = new Uint16Array(SIZE * SIZE * HEIGHT);
      light.fill(0xf000);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          blocks[index(x, 0, z)] = B.Bedrock;
          for (let y = 1; y <= floorY; y++) blocks[index(x, y, z)] = B.Stone;
        }
      }
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks, light });
    }
  }
  return w;
}

test('Phase 19.6 傳奇遺物 1090..1097 與 7 大階梯式 Boss 登錄表完整', () => {
  const relicIds = [1090, 1091, 1092, 1093, 1094, 1095, 1096, 1097];
  for (const id of relicIds) {
    const it = ITEMS[id];
    assert.ok(it, `缺少 Boss 遺物道具 ${id}`);
    assert.ok(it.name && it.enName);
  }
  assert.equal(ITEMS[1091].cat, 'weapon');

  const expectedBosses = [
    'sylvan_heartwarden',
    'abyssal_leviathan',
    'ignis_forge_lord',
    'astral_weaver',
    'aether_archon',
    'crystal_monarch',
    'obsidian_colossus',
  ];
  for (const id of expectedBosses) {
    const def = BOSS_DEFS[id];
    assert.ok(def, `BOSS_DEFS 缺少 ${id}`);
    assert.ok(RIG_PRESETS[def.rigId], `${id} rigId (${def.rigId}) 應對應 RIG_PRESETS`);
    assert.ok(def.maxHp >= 100);
    assert.ok((def.phases || 2) >= 2);
  }
  assert.equal(BOSS_DEFS.astral_weaver.phases, 3, '星穹織界者應為 3 階段 Boss');
});

test('Phase 19.6 BossManager：7 Boss 階段轉換、專屬破防機制、紅區預警幾何與遺物掉落', () => {
  const w = flatBossWorld(64);
  const bm = new BossManager();

  // 1) Sylvan Heartwarden: P1 -> P2 + Axe shell break + HeartOfTheGrove/NatureStaff drop
  const sylvan = bm.spawnBoss('sylvan_heartwarden', { x: 8, y: 65, z: 8 }, 'overworld', 'overworld:8,65,8');
  assert.ok(sylvan && bm.getActiveBoss() === sylvan);
  assert.equal(sylvan.phase, 1);

  const axeRes = bm.damageBoss(60, { toolType: 'axe', weaponId: 1027 }, { x: 8, y: 65, z: 10 });
  const swordRes = bm.damageBoss(1, { weaponId: 1041 }, { x: 8, y: 65, z: 10 });
  assert.ok(axeRes.damage > 0 && swordRes !== null);

  // Drop HP below 50% -> P2
  bm.damageBoss(sylvan.maxHp * 0.55, { toolType: 'axe', weaponId: 1027 }, { x: 8, y: 65, z: 10 });
  bm.step(w, 0.05, { pos: { x: 8, y: 65, z: 12 }, mode: 'survival', worldDifficulty: 'normal' });
  assert.ok(sylvan.phase >= 2, '古林樹心守望者半血後應進入 P2');

  // Force telegraph + verify red telegraph geometry + batched Float32Array
  sylvan.telegraphTimer = 0.8;
  sylvan.telegraphMax = 1.0;
  sylvan.telegraphKind = 'slam';
  const gBoss = bm.buildGeometry();
  assert.ok(gBoss.positions instanceof Float32Array && gBoss.colors instanceof Float32Array);
  assert.equal(gBoss.positions.length, gBoss.colors.length);
  assert.ok(gBoss.positions.length > 0 && gBoss.positions.length % 9 === 0);
  let hasRedTelegraph = false;
  for (let i = 0; i < gBoss.colors.length; i += 3) {
    if (gBoss.colors[i] > 0.7 && gBoss.colors[i + 1] < 0.35 && gBoss.colors[i + 2] < 0.35) {
      hasRedTelegraph = true;
      break;
    }
  }
  assert.ok(hasRedTelegraph, 'Boss 預警攻擊應輸出紅色地面/區域警告幾何');

  // Kill boss -> relic drops & defeatedBosses tracking
  const defeatedBosses = new Set();
  const drops = [];
  const killRes = bm.damageBoss(sylvan.hp + 50, { toolType: 'axe', weaponId: 1027 }, { x: 8, y: 65, z: 10 }, {
    defeatedBosses,
    onDrop: (id, count) => drops.push([id, count]),
  });
  assert.equal(killRes.killed, true);
  assert.equal(bm.getActiveBoss(), null);
  assert.ok(defeatedBosses.has('overworld:8,65,8') && defeatedBosses.has('sylvan_heartwarden'));
  assert.ok(drops.some(([id]) => id === 1090 || id === 1091), '擊敗古林樹心守望者應掉落 1090/1091 遺物');

  // 2) Ignis Forge-Lord: overheat armor + FrostCrystalOrb cooling stun
  const ignis = bm.spawnBoss('ignis_forge_lord', { x: 8, y: 65, z: 8 }, 'pyroclasm', 'pyroclasm:8,65,8');
  ignis.overheated = true;
  const coolRes = bm.applyFrostOrb({ x: 8, y: 65, z: 8 });
  assert.equal(coolRes.cooled, true, '冷凍晶彈應能冷卻熾核鍛心者過熱護甲');
  assert.equal(ignis.overheated, false);
  assert.ok(ignis.stunTimer > 0, '冷卻後應進入硬直暈眩狀態');
  bm.damageBoss(ignis.maxHp * 0.6, { weaponId: 1042 }, { x: 8, y: 65, z: 10 });
  bm.step(w, 0.05, { pos: { x: 8, y: 65, z: 12 }, mode: 'survival', worldDifficulty: 'normal' });
  assert.ok(ignis.phase >= 2);
  bm.clear();

  // 3) Astral Weaver: 3 phases + 3 Anchor crystals shield break
  const weaver = bm.spawnBoss('astral_weaver', { x: 8, y: 95, z: 8 }, 'astral_rift', 'astral_rift:8,95,8');
  assert.ok(Array.isArray(weaver.anchors) && weaver.anchors.length === 3, '星穹織界者應具備 3 座共鳴錨點水晶');
  // Shielded while anchors alive
  const shieldedHit = bm.damageBoss(40, { weaponId: 1042 }, { x: 8, y: 95, z: 10 });
  assert.ok(shieldedHit.damage < 40, '未破壞 3 座錨點水晶前應具護盾減傷/免疫');
  for (let i = 0; i < 3; i++) bm.breakAnchor(i);
  const unshieldedHit = bm.damageBoss(weaver.maxHp * 0.4, { weaponId: 1042 }, { x: 8, y: 95, z: 10 });
  assert.ok(unshieldedHit.damage >= 40);
  bm.step(w, 0.05, { pos: { x: 8, y: 95, z: 12 }, mode: 'survival', worldDifficulty: 'normal' });
  assert.ok(weaver.phase >= 2);
  bm.damageBoss(weaver.maxHp * 0.4, { weaponId: 1042 }, { x: 8, y: 95, z: 10 });
  bm.step(w, 0.05, { pos: { x: 8, y: 95, z: 12 }, mode: 'survival', worldDifficulty: 'normal' });
  assert.equal(weaver.phase, 3, '星穹織界者低血量應進入第 3 階段');
  bm.clear();

  // 4) Crystal Monarch: Pickaxe weakness break + P1->P2
  const monarch = bm.spawnBoss('crystal_monarch', { x: 8, y: 20, z: 8 }, 'overworld', 'overworld:8,20,8');
  const pickDmg = bm.damageBoss(20, { toolType: 'pickaxe', weaponId: 1029 }, { x: 8, y: 20, z: 10 });
  const swordDmg = bm.damageBoss(20, { weaponId: 1041 }, { x: 8, y: 20, z: 10 });
  assert.ok(pickDmg.damage > swordDmg.damage * 1.5, '十字鎬對晶王共鳴護盾應造成高額破防傷害');
  bm.clear();

  // 5) Remaining bosses (abyssal_leviathan, aether_archon, obsidian_colossus) phase progression
  for (const id of ['abyssal_leviathan', 'aether_archon', 'obsidian_colossus']) {
    const b = bm.spawnBoss(id, { x: 8, y: 65, z: 8 }, 'overworld', `overworld:${id}`);
    assert.equal(b.phase, 1);
    bm.damageBoss(b.maxHp * 0.6, { weaponId: 1042 }, { x: 8, y: 65, z: 10 });
    bm.step(w, 0.05, { pos: { x: 8, y: 65, z: 12 }, mode: 'survival', worldDifficulty: 'normal' });
    assert.ok(b.phase >= 2, `${id} 半血後應切換至 P2`);
    bm.clear();
  }
});

test('Phase 19.6 召喚星壇接近自動覺醒、已擊敗不重複觸發與手動再戰', () => {
  const w = flatBossWorld(64);
  w.set(10, 65, 10, B.BossAltar);
  w.blockEntities.set('overworld', 10, 65, 10, {
    type: 'boss_altar',
    bossId: 'sylvan_heartwarden',
    awakened: false,
  });

  const bm = new BossManager();
  const defeatedBosses = new Set();

  // Peaceful does not auto-awaken
  bm.checkAltarProximity(w, { x: 10, y: 65, z: 15 }, 'overworld', defeatedBosses, 'peaceful');
  assert.equal(bm.getActiveBoss(), null, '和平模式不應自動喚醒 Boss');

  // Normal within <= 22 blocks auto-awakens
  const awakened = bm.checkAltarProximity(w, { x: 10, y: 65, z: 15 }, 'overworld', defeatedBosses, 'normal');
  assert.ok(awakened && bm.getActiveBoss()?.id === 'sylvan_heartwarden');

  // Defeat marks altar defeated -> does not auto-respawn on approach
  bm.damageBoss(bm.getActiveBoss().hp + 100, { weaponId: 1042 }, { x: 10, y: 65, z: 12 }, { defeatedBosses });
  assert.equal(bm.getActiveBoss(), null);
  const noAuto = bm.checkAltarProximity(w, { x: 10, y: 65, z: 15 }, 'overworld', defeatedBosses, 'normal');
  assert.equal(noAuto, null, '已擊敗星壇不應自動重複召喚 Boss');

  // Manual rematch via interactBossAltar (creative or survival with StarEssence)
  const rematch = bm.interactAltar(w, 10, 65, 10, 'overworld', { mode: 'creative', worldDifficulty: 'normal' });
  assert.equal(rematch.ok, true);
  assert.equal(bm.getActiveBoss()?.id, 'sylvan_heartwarden');
});

test('Regression (Gate 2): ignis_forge_lord 站在上方 (y=54) 跨過 y=52 溫泉池可正常冷卻暈眩，且 damageBoss 不重複疊加暴擊/斧倍率', () => {
  const w = flatBossWorld(50);
  // HotSpring pool at by = 52 (2 blocks below boss y = 54)
  for (let z = 6; z <= 10; z++) {
    for (let x = 6; x <= 10; x++) {
      w.set(x, 51, z, B.Obsidian);
      w.set(x, 52, z, B.HotSpring);
    }
  }
  const bm = new BossManager();
  const ignis = bm.spawnBoss('ignis_forge_lord', { x: 8.5, y: 54, z: 8.5 }, 'pyroclasm', 'pyroclasm:8,54,8');
  ignis.overheated = true;
  bm.step(w, 0.05, { pos: { x: 8.5, y: 54, z: 12.5 }, mode: 'survival', worldDifficulty: 'normal' });
  assert.equal(ignis.overheated, false, 'y=54 上方跨過 by=52 溫泉池應解除過熱');
  assert.ok(ignis.stunTimer > 0, '溫泉冷卻後應進入 stunned 暈眩狀態');
  bm.clear();

  // No double-multiplication of isCrit or axe weakness on top of precomputed computeWeaponHit damage
  const sylvan = bm.spawnBoss('sylvan_heartwarden', { x: 8, y: 65, z: 8 }, 'overworld', 'overworld:8,65,8');
  const hpBefore = sylvan.hp;
  const hitRes = bm.damageBoss(15, { toolType: 'axe', weaponId: 1027, isCrit: true }, { x: 8, y: 65, z: 10 });
  assert.equal(hitRes.damage, 15, 'BossManager.damageBoss 不應在 computeWeaponHit 後重複乘上 isCrit 與 axe 倍率');
  assert.equal(hpBefore - sylvan.hp, 15);
});

test('v3.1.0 Boss 血條離開距離後自動隱藏（含遲滯邊界）且 7 位 Boss 擁有 14 種完全不重複攻擊特效', () => {
  const w = flatBossWorld(64);
  w.set(10, 65, 10, B.BossAltar);
  w.blockEntities.set('overworld', 10, 65, 10, { type: 'boss_altar', bossId: 'sylvan_heartwarden', awakened: true });

  const bm = new BossManager();
  // 未進入範圍前不顯示 HUD 血條；進入範圍後顯示，離開 > BOSS_DISENGAGE_RADIUS (40 格) 後自動隱藏
  bm.spawnBoss('sylvan_heartwarden', { x: 10.5, y: 66, z: 10.5 }, 'overworld', 'overworld:10,65,10', { engaged: false });
  assert.equal(bm.getHudBoss({ x: 10.5, y: 66, z: 10.5 + 60 }, 'overworld'), null);
  const nearPos = { x: 10.5, y: 66, z: 10.5 + BOSS_ENGAGE_RADIUS - 2 };
  bm.step(w, 0.05, { pos: nearPos, dim: 'overworld', mode: 'survival', worldDifficulty: 'normal' });
  assert.ok(bm.getHudBoss(nearPos, 'overworld'), '進入交戰範圍後應顯示 Boss 血條');
  const midPos = { x: 10.5, y: 66, z: 10.5 + 35 };
  bm.step(w, 0.05, { pos: midPos, dim: 'overworld', mode: 'survival', worldDifficulty: 'normal' });
  assert.ok(bm.getHudBoss(midPos, 'overworld'), '在遲滯區間內（<= 40 格）血條不閃爍消失');
  const farPos = { x: 10.5, y: 66, z: 10.5 + BOSS_DISENGAGE_RADIUS + 20 };
  bm.step(w, 0.05, { pos: farPos, dim: 'overworld', mode: 'survival', worldDifficulty: 'normal' });
  assert.equal(bm.getHudBoss(farPos, 'overworld'), null, '離開超過 40 格後應自動隱藏 Boss 血條');
  assert.ok(bm.getHudBoss(nearPos, 'overworld'), '重新走回交戰範圍內應再次顯示 Boss 血條');

  // 玩家死亡應清除 Boss 血條並重置星壇可再次挑戰
  bm.onPlayerDeath(w);
  assert.equal(bm.getHudBoss(), null);
  assert.equal(w.blockEntities.get('overworld', 10, 65, 10)?.awakened, false, '玩家死亡後召喚星壇應重置為未覺醒狀態');

  // 7 大 Boss 各 2 招，共 14 種完全不重複招式與差異化 3D VFX 幾何
  const seenKinds = new Set();
  const vfxSignatures = new Set();
  for (const id of Object.keys(BOSS_DEFS)) {
    const moves = BOSS_ATTACK_CATALOG[id];
    assert.ok(Array.isArray(moves) && moves.length === 2, `${id} 應有 2 個專屬招式`);
    for (const kind of moves) {
      assert.equal(seenKinds.has(kind), false, `招式 ${kind} 不應重複出現在多位 Boss 身上`);
      seenKinds.add(kind);
    }

    bm.clear();
    const b = bm.spawnBoss(id, { x: 0, y: 65, z: 0 }, 'overworld', `overworld:${id}`);
    b.attackCooldown = 0;
    const triggered = [];
    bm.step(w, 0.05, { pos: { x: 0, y: 65, z: 10 }, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' }, {
      onBossVfx: (_boss, entry) => triggered.push(entry),
    });
    assert.equal(moves.includes(b.telegraphKind), true);
    b.telegraphTimer = 0.02;
    bm.step(w, 0.05, { pos: { x: 0, y: 65, z: 10 }, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' }, {
      onBossVfx: (_boss, entry) => triggered.push(entry),
    });
    assert.equal(triggered.length, 1, `${id} 攻擊結束後應產生專屬 VFX 事件`);
    const g = bm.buildGeometry('overworld');
    assert.ok(g.positions.length > 0 && g.positions.length % 9 === 0);
    const sig = `${g.positions.length}:${g.colors.slice(g.colors.length - 12).map(n => n.toFixed(2)).join(',')}`;
    vfxSignatures.add(sig);
  }
  assert.equal(seenKinds.size, 14, '應共有 14 種完全獨立的 Boss 攻擊招式');
  assert.ok(vfxSignatures.size >= 6, `各 Boss 攻擊特效幾何/色盤應顯著不同（實際特徵數 ${vfxSignatures.size}）`);
});

test('v3.8 Boss 牽制距離、脫戰回巢重置、防穿牆、防懸空重力與垂直星壇高度限制', () => {
  // 1) 重力防懸空：地面 Boss 生成在空中 8 格應自然落地至地面 y=65
  const wGrav = flatBossWorld(64);
  const bm = new BossManager();
  const fallen = bm.spawnBoss('sylvan_heartwarden', { x: 0.5, y: 73, z: 0.5 }, 'overworld', 'overworld:0,65,0');
  for (let i = 0; i < 60; i++) {
    bm.step(wGrav, 0.05, { pos: { x: 0.5, y: 65, z: 6.5 }, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' });
  }
  assert.ok(Math.abs(fallen.y - 65) < 0.1, `地面 Boss 應受重力落地至 y=65，實際 y=${fallen.y}`);
  bm.clear();

  // 2) 防穿牆：玩家位於厚牆另一側時，地面 Boss 不得穿過牆體
  const wWall = flatBossWorld(64);
  for (let x = -12; x <= 12; x++) {
    for (let y = 65; y <= 70; y++) {
      wWall.set(x, y, 4, B.Stone);
    }
  }
  const walled = bm.spawnBoss('sylvan_heartwarden', { x: 0.5, y: 65, z: 0.5 }, 'overworld', 'overworld:0,65,0');
  for (let i = 0; i < 40; i++) {
    bm.step(wWall, 0.05, { pos: { x: 0.5, y: 65, z: 9.5 }, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' });
  }
  assert.ok(walled.z < 4, `地面 Boss 不應穿過 z=4 的實心牆體，實際 z=${walled.z}`);
  bm.clear();

  // 3) 防懸空踏崖：前方超過 4 格深的懸崖/虛空時，地面 Boss 應停在崖邊
  const wCliff = flatBossWorld(64);
  for (let z = 5; z <= 16; z++) {
    for (let x = -16; x <= 16; x++) {
      for (let y = 1; y <= 64; y++) {
        wCliff.set(x, y, z, B.Air);
      }
    }
  }
  const cliffBoss = bm.spawnBoss('sylvan_heartwarden', { x: 0.5, y: 65, z: 0.5 }, 'overworld', 'overworld:0,65,0');
  for (let i = 0; i < 40; i++) {
    bm.step(wCliff, 0.05, { pos: { x: 0.5, y: 65, z: 10.5 }, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' });
  }
  assert.ok(cliffBoss.z < 5, `地面 Boss 不應踏出 z=5 懸崖懸空追擊，實際 z=${cliffBoss.z}`);
  assert.ok(Math.abs(cliffBoss.y - 65) < 0.1, `地面 Boss 應維持在 y=65 地面，實際 y=${cliffBoss.y}`);
  bm.clear();

  // 4) 脫戰取消預警、停止追擊並回巢回血；逾時 BOSS_RESET_DELAY 後重置星壇並收起
  const wLeash = flatBossWorld(64);
  wLeash.set(0, 65, 0, B.BossAltar);
  wLeash.blockEntities.set('overworld', 0, 65, 0, { type: 'boss_altar', bossId: 'sylvan_heartwarden', awakened: true });
  const leashed = bm.spawnBoss('sylvan_heartwarden', { x: 0.5, y: 65, z: 0.5 }, 'overworld', 'overworld:0,65,0');
  leashed.x = 0.5;
  leashed.z = 12.5;
  leashed.hp = Math.floor(leashed.maxHp * 0.5);
  leashed.telegraphTimer = 0.9;
  const hpBefore = leashed.hp;
  const zBefore = leashed.z;
  const disengagePos = { x: 0.5, y: 65, z: BOSS_DISENGAGE_RADIUS + 18 };
  for (let i = 0; i < 20; i++) {
    bm.step(wLeash, 0.05, { pos: disengagePos, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' });
  }
  assert.equal(leashed.engaged, false, '超出脫戰距離應進入脫戰狀態');
  assert.equal(leashed.telegraphTimer, 0, '脫戰應立即取消紅區預警');
  assert.ok(leashed.z < zBefore, `脫戰應往巢穴 homeZ 返回，實際 z=${leashed.z} vs ${zBefore}`);
  assert.ok(leashed.hp > hpBefore, `脫戰回巢應緩慢回復生命，實際 ${leashed.hp} vs ${hpBefore}`);
  assert.ok(BOSS_LEASH_RADIUS > BOSS_DISENGAGE_RADIUS && BOSS_RESET_RADIUS > BOSS_LEASH_RADIUS);

  const extraSteps = Math.ceil((BOSS_RESET_DELAY + 0.5) / 0.05);
  for (let i = 0; i < extraSteps; i++) {
    bm.step(wLeash, 0.05, { pos: disengagePos, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' });
  }
  assert.equal(bm.getActiveBoss(), null, '脫戰超過 BOSS_RESET_DELAY 應自動收起首領');
  assert.equal(wLeash.blockEntities.get('overworld', 0, 65, 0)?.awakened, false, '逾時重置應將星壇恢復未覺醒');

  // 5) 玩家逃遠超過 BOSS_RESET_RADIUS 立即重置並收起首領
  wLeash.blockEntities.set('overworld', 0, 65, 0, { type: 'boss_altar', bossId: 'sylvan_heartwarden', awakened: true });
  bm.spawnBoss('sylvan_heartwarden', { x: 0.5, y: 65, z: 0.5 }, 'overworld', 'overworld:0,65,0');
  bm.step(wLeash, 0.05, { pos: { x: 0.5, y: 65, z: BOSS_RESET_RADIUS + 5 }, dim: 'overworld', mode: 'creative', worldDifficulty: 'normal' });
  assert.equal(bm.getActiveBoss(), null, '超過 BOSS_RESET_RADIUS 應立即收起首領');
  assert.equal(wLeash.blockEntities.get('overworld', 0, 65, 0)?.awakened, false, '超遠逃脫應重置星壇');

  // 6) 切換維度立即重置並收起首領
  wLeash.blockEntities.set('overworld', 0, 65, 0, { type: 'boss_altar', bossId: 'sylvan_heartwarden', awakened: true });
  bm.spawnBoss('sylvan_heartwarden', { x: 0.5, y: 65, z: 0.5 }, 'overworld', 'overworld:0,65,0');
  bm.step(wLeash, 0.05, { pos: { x: 0.5, y: 65, z: 2.5 }, dim: 'aetheris', mode: 'creative', worldDifficulty: 'normal' });
  assert.equal(bm.getActiveBoss(), null, '切換維度應立即收起首領');
  assert.equal(wLeash.blockEntities.get('overworld', 0, 65, 0)?.awakened, false, '切換維度應重置星壇');

  // 7) 垂直星壇高度限制：站在地底星壇上方地表（dy > 8）不應誤觸發覺醒
  const wAlt = flatBossWorld(64);
  wAlt.set(10, 18, 10, B.BossAltar);
  wAlt.blockEntities.set('overworld', 10, 18, 10, { type: 'boss_altar', bossId: 'crystal_monarch', awakened: false });
  const defeated = new Set();
  assert.equal(bm.checkAltarProximity(wAlt, { x: 10.5, y: 65, z: 10.5 }, 'overworld', defeated, 'normal'), null, '垂直距離 > 8m 的地表玩家不應誤喚醒地底首領');
  const awakened = bm.checkAltarProximity(wAlt, { x: 10.5, y: 22, z: 14.5 }, 'overworld', defeated, 'normal');
  assert.ok(awakened && awakened.id === 'crystal_monarch', '進入地底祭壇廳室（水平 <=16m 且垂直 <=8m）應正常喚醒首領');
});

