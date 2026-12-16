import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { RIG_PRESETS } from '../src/models.js';
import {
  WORLD_DIFFICULTIES,
  computeWeaponHit,
  sweepMeleeTargets,
  tryDodgeRoll,
  stepDodge,
  applyIncomingDamage,
} from '../src/combat.js';
import {
  MAX_PERSISTED_MOBS_PER_CHUNK,
  MOB_DEFS,
  MobSystem,
  serializeChunkMobs,
  restoreChunkMobs,
} from '../src/entities.js';

function flatWorld(floorY = 64) {
  const w = new World(505);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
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

test('Phase 19.4 combat.js：難度常數、暴擊/弱點/詞條傷害、扇形掃擊、閃避無敵幀與減傷事件', () => {
  assert.deepEqual(WORLD_DIFFICULTIES, ['peaceful', 'normal', 'hardcore']);

  const attacker = { mode: 'survival', player: { pos: { x: 0, y: 65, z: 0 }, yaw: 0 } };
  const ironSword = { id: 1041, count: 1, dur: 250, maxDur: 250 };
  const sharpSword = { id: 1041, count: 1, dur: 250, maxDur: 250, affixes: ['sharpness'] };
  const dummyMob = { id: 1, type: 'dune_scarab', hostile: true, x: 0, y: 65, z: -2 };

  const normalHit = computeWeaponHit(attacker, dummyMob, ironSword, false, null);
  const critHit = computeWeaponHit(attacker, dummyMob, ironSword, true, null);
  const sharpHit = computeWeaponHit(attacker, dummyMob, sharpSword, false, null);
  const dmgOf = (r) => (typeof r === 'number' ? r : r.damage);

  assert.ok(dmgOf(normalHit) >= 6);
  assert.ok(Math.abs(dmgOf(critHit) - Math.round(dmgOf(normalHit) * 1.5)) <= 1, '跳躍暴擊應約為 1.5×');
  assert.ok(dmgOf(sharpHit) > dmgOf(normalHit), '鋒銳詞條應提升近戰傷害');

  // Crystal Golem: immune to arrows, 2.2x vs pickaxe
  const golem = { id: 2, type: 'crystal_golem', hostile: true, x: 0, y: 65, z: -2 };
  const bowHit = computeWeaponHit(attacker, golem, { id: 1045, count: 1, isProjectile: true }, false, null);
  const arrowHit = computeWeaponHit(attacker, golem, { id: 1046, count: 1 }, false, null);
  assert.equal(dmgOf(bowHit), 0, '晶石傀儡應免疫弓箭');
  assert.equal(dmgOf(arrowHit), 0, '晶石傀儡應免疫箭矢');
  const ironPick = { id: 1026, count: 1, dur: 250, maxDur: 250 };
  const pickVsGolem = dmgOf(computeWeaponHit(attacker, golem, ironPick, false, null));
  const pickVsNormal = dmgOf(computeWeaponHit(attacker, dummyMob, ironPick, false, null));
  assert.ok(pickVsGolem >= pickVsNormal * 2.0, `鎬類對晶石傀儡應具 ~2.2× 弱點加成 (${pickVsGolem} vs ${pickVsNormal})`);

  // Umbra Stalker: 2.0x at light >= 9
  const stalkerDark = { id: 3, type: 'umbra_stalker', hostile: true, light: 2, x: 0, y: 65, z: -2 };
  const stalkerLit = { id: 4, type: 'umbra_stalker', hostile: true, light: 12, x: 0, y: 65, z: -2 };
  const darkDmg = dmgOf(computeWeaponHit(attacker, stalkerDark, ironSword, false, null));
  const litDmg = dmgOf(computeWeaponHit(attacker, stalkerLit, ironSword, false, null));
  assert.ok(litDmg >= darkDmg * 1.9, `暗影潛行者在光照 >= 9 時應受 ~2.0× 弱點傷害 (${litDmg} vs ${darkDmg})`);

  // sweepMeleeTargets arc + knockback (yaw=0 -> forward is -Z)
  const player = { pos: { x: 0, y: 65, z: 0 }, yaw: 0 };
  const frontMob = { id: 10, x: 0, y: 65, z: -2.5, hp: 20 };
  const behindMob = { id: 11, x: 0, y: 65, z: 2.0, hp: 20 };
  const farMob = { id: 12, x: 0, y: 65, z: -6.0, hp: 20 };
  const swept = sweepMeleeTargets(player, [frontMob, behindMob, farMob], 3.4, 0.45);
  assert.equal(swept.length, 1);
  assert.equal((swept[0].mob || swept[0]).id, 10);
  const kb = swept[0].knockback || swept[0];
  assert.ok((kb.kz ?? kb.z) < 0, '前向目標擊退向量應朝 -Z');

  // tryDodgeRoll / stepDodge: 0.28s i-frames + 1.1s cooldown
  const dodgeState = {
    mode: 'survival',
    dead: false,
    dodgeIframes: 0,
    dodgeCooldown: 0,
    player: { pos: { x: 5, y: 65, z: 5 }, vx: 0, vz: 0, yaw: 0, grounded: true },
  };
  assert.equal(tryDodgeRoll(dodgeState, new Set(['KeyR', 'KeyW'])), true);
  assert.ok(dodgeState.dodgeIframes >= 0.27 && dodgeState.dodgeIframes <= 0.30);
  assert.ok(dodgeState.dodgeCooldown >= 1.05 && dodgeState.dodgeCooldown <= 1.15);
  assert.equal(tryDodgeRoll(dodgeState, new Set(['KeyR'])), false, '冷卻中不可連續閃避');

  // Incoming damage blocked during i-frames
  const iframeRes = applyIncomingDamage({ ...dodgeState, health: 20, worldDifficulty: 'normal' }, 10, { x: 5, y: 65, z: 3 }, 'mob', { defense: 0 });
  assert.equal(typeof iframeRes === 'number' ? iframeRes : iframeRes.damage, 0, '無敵幀期間應免疫傷害');

  stepDodge(dodgeState, 0.30);
  assert.equal(dodgeState.dodgeIframes, 0, '0.28s 後無敵幀應結束');
  assert.ok(dodgeState.dodgeCooldown > 0.5);
  stepDodge(dodgeState, 0.90);
  assert.equal(dodgeState.dodgeCooldown, 0, '1.1s 後閃避冷卻應歸零');

  // applyIncomingDamage: HorizonShield 70% frontal block + armor + hardcore 1.5x
  const baseState = {
    mode: 'survival',
    dead: false,
    health: 20,
    worldDifficulty: 'normal',
    dodgeIframes: 0,
    player: { pos: { x: 0, y: 65, z: 0 }, yaw: 0 },
  };
  const unarmored = applyIncomingDamage({ ...baseState }, 10, { x: 0, y: 65, z: -2 }, 'mob', { defense: 0 });
  const shielded = applyIncomingDamage(
    { ...baseState, shieldBlocking: true, heldItem: { id: 1085, count: 1 } },
    10,
    { x: 0, y: 65, z: -2 },
    'mob',
    { defense: 0 },
  );
  const hardcore = applyIncomingDamage(
    { ...baseState, worldDifficulty: 'hardcore' },
    10,
    { x: 0, y: 65, z: -2 },
    'mob',
    { defense: 0 },
  );
  assert.ok(dmgOf(shielded) <= dmgOf(unarmored) * 0.35 + 0.5, `星紋圓盾應格擋 ~70% 正面傷害 (${dmgOf(shielded)} vs ${dmgOf(unarmored)})`);
  assert.ok(dmgOf(hardcore) >= dmgOf(unarmored) * 1.4, `硬核難度應套用 1.5× 傷害倍率 (${dmgOf(hardcore)} vs ${dmgOf(unarmored)})`);
  if (typeof unarmored === 'object' && unarmored.event) {
    assert.ok(Number.isFinite(unarmored.event.amount));
  }
});

test('Phase 19.3–19.5 entities.js MobSystem：12 動物、11 敵怪、光照/和平生成、繁殖/馴服/騎乘/鞍袋/哨笛、持久化上限 8 與批次幾何', () => {
  const animals = [
    'stag', 'fox', 'frog', 'capybara', 'camel', 'jellyfish',
    'whale', 'skywing', 'amber_beetle', 'cloud_manta', 'magma_strider', 'star_moth',
  ];
  const hostiles = [
    'crystal_golem', 'umbra_stalker', 'dune_scarab', 'abyssal_wisp', 'spore_stalker',
    'gale_elemental', 'aether_seraph', 'pyrite_sentinel', 'magma_hound', 'astral_shade', 'void_leech',
  ];

  for (const id of [...animals, ...hostiles]) {
    const def = MOB_DEFS[id];
    assert.ok(def, `MOB_DEFS 缺少 ${id}`);
    assert.ok(RIG_PRESETS[def.rigId], `${id} 的 rigId (${def.rigId}) 必須對應 RIG_PRESETS`);
  }
  assert.equal(MAX_PERSISTED_MOBS_PER_CHUNK, 8);

  const w = flatWorld(64);
  const ms = new MobSystem();

  // Peaceful clears hostiles and blocks hostile spawning
  ms.spawnMob('stag', { x: 4, y: 65, z: 4 });
  ms.spawnMob('umbra_stalker', { x: 6, y: 65, z: 6 });
  assert.equal(ms.mobs.length, 2);
  ms.step(w, 0.05, { pos: { x: 5, y: 65, z: 5 }, mode: 'survival', worldDifficulty: 'peaceful', worldTime: 0.75 });
  assert.equal(ms.mobs.filter(m => m.hostile).length, 0, '和平模式應清除敵對怪物');
  assert.equal(ms.mobs.filter(m => !m.hostile).length, 1, '和平模式應保留友善動物');

  // Voxel light < 7 check for dark hostiles
  assert.equal(ms.canSpawnHostileAt(w, 5, 65, 5, 'umbra_stalker', 0.25, 'overworld'), false, '明亮日間表面不應生成暗影敵怪');
  w.setLight(5, 65, 5, 0x0000);
  assert.equal(ms.canSpawnHostileAt(w, 5, 65, 5, 'umbra_stalker', 0.75, 'overworld'), true, '低光 (<7) 夜晚應允許生成暗影敵怪');

  // Feeding + breeding -> baby: true
  const stag1 = ms.spawnMob('stag', { x: 4, y: 65, z: 4 });
  const stag2 = ms.spawnMob('stag', { x: 5, y: 65, z: 4 });
  ms.feedMob(stag1, B.WildFlower);
  const baby = ms.feedMob(stag2, B.WildFlower);
  assert.ok(baby && baby.baby === true, '餵食成對動物應繁殖出 baby: true 幼體');
  assert.ok(baby.scale < 0.75);

  // Taming + Camel 18-slot saddlebag + Skywing / MagmaStrider mount + AnimalWhistle recall
  const camel = ms.spawnMob('camel', { x: 8, y: 65, z: 8 });
  assert.equal(ms.tameMob(camel), true);
  assert.equal(camel.tamed, true);
  assert.equal(ms.equipSaddlebag(camel), true);
  assert.equal(camel.saddlebag.length, 18, '駝獸裝備鞍袋後應具 18 格背包');

  const skywing = ms.spawnMob('skywing', { x: 10, y: 65, z: 8 });
  ms.tameMob(skywing);
  const strider = ms.spawnMob('magma_strider', { x: 12, y: 65, z: 8 });
  ms.tameMob(strider);
  assert.equal(Boolean(MOB_DEFS.magma_strider.lavaSafe), true);

  // AnimalWhistle recalls tamed pets within 48m
  camel.x = 30; camel.z = 30;
  const recalled = ms.recallTamed({ x: 8, y: 65, z: 8 }, 48);
  assert.ok(recalled >= 1);
  assert.ok(Math.hypot(camel.x - 8, camel.z - 8) < 8, '馴獸哨笛應將 48m 內已馴服坐騎召回玩家身旁');

  // Persistence cap = 8 prioritizing tamed animals
  const chunkMobs = [];
  for (let i = 0; i < 8; i++) {
    chunkMobs.push(ms.spawnMob('dune_scarab', { x: 2 + i, y: 65, z: 2 }));
  }
  const tamedList = [camel, skywing, strider];
  const serialized = serializeChunkMobs([...chunkMobs, ...tamedList]);
  assert.equal(serialized.length, MAX_PERSISTED_MOBS_PER_CHUNK, '每區塊持久化生物不得超過 8 隻');
  assert.ok(serialized.filter(m => m.tamed).length === 3, '持久化應優先保留已馴服動物');

  const msRestored = new MobSystem();
  restoreChunkMobs(msRestored, serialized);
  assert.equal(msRestored.mobs.length, MAX_PERSISTED_MOBS_PER_CHUNK);
  assert.equal(msRestored.mobs.filter(m => m.tamed).length, 3);

  // Batched Float32Array geometry
  const geom = ms.buildGeometry();
  assert.ok(geom.positions instanceof Float32Array);
  assert.ok(geom.colors instanceof Float32Array);
  assert.equal(geom.positions.length, geom.colors.length);
  assert.ok(geom.positions.length > 0 && geom.positions.length % 9 === 0);
});

test('Regression (Gate 2): umbra_stalker 夜間戶外 (sky=15, daylight=0.25) 應依日光縮放計算 m.light < 9', () => {
  const w = flatWorld(64);
  // Outdoors sky=15, no block light
  const ms = new MobSystem();
  const stalker = ms.spawnMob('umbra_stalker', { x: 5.5, y: 65, z: 5.5 });
  ms.step(w, 0.04, {
    pos: { x: 20, y: 65, z: 20 },
    mode: 'survival',
    worldDifficulty: 'normal',
    worldTime: 0.75,
    daylight: 0.25,
  });
  assert.ok(stalker.light < 9, `夜間戶外 sky=15, daylight=0.25 時 m.light 應縮放至 < 9，實際 ${stalker.light}`);
});

test('R3.2–R3.6: 武器冷卻縮放、23 種生物數值/肉類掉落、海底禁生、水中減速與防卡死分離', () => {
  // R3.4 charge scaling
  const ironSword = { id: 1041, count: 1, dur: 250, maxDur: 250 };
  const target = { id: 10, type: 'dune_scarab', hostile: true, x: 0, y: 65, z: -2 };
  const fullHit = computeWeaponHit({ charge: 1 }, target, ironSword, true);
  assert.equal(fullHit.damage, Math.round(7 * 1.5));
  assert.equal(fullHit.crit, true);
  assert.equal(fullHit.knockback, true);

  const halfHit = computeWeaponHit({ charge: 0.5 }, target, ironSword, true);
  assert.equal(halfHit.damage, Math.round(7 * (0.2 + 0.8 * 0.25)));
  assert.equal(halfHit.crit, false, '未滿 80% 蓄力不得觸發暴擊');
  assert.equal(halfHit.knockback, false, '未滿 80% 蓄力應抑制擊退');

  // R3.2 & R3.3 speeds + HP/DMG + R3.6 drops
  for (const id of Object.keys(MOB_DEFS)) {
    const d = MOB_DEFS[id];
    assert.ok(Array.isArray(d.palette.eye), `${id} 應定義 eye 色票`);
    assert.ok(Array.isArray(d.palette.pupil), `${id} 應定義 pupil 色票`);
    if (d.hostile) {
      if (d.flying) assert.ok(d.speed >= 3.0 && d.speed <= 3.5, `${id} 飛行敵怪速度應 <= 3.5`);
      else assert.ok(d.speed >= 2.2 && d.speed <= 3.2, `${id} 陸地敵怪速度應介於 2.2..3.2，實際 ${d.speed}`);
    }
  }
  assert.equal(MOB_DEFS.crystal_golem.hp, 38);
  assert.equal(MOB_DEFS.crystal_golem.damage, 7);
  assert.equal(MOB_DEFS.umbra_stalker.hp, 20);
  assert.equal(MOB_DEFS.whale.hp, 44);
  assert.ok(MOB_DEFS.skywing.drops.some(([id]) => id === 1103));
  assert.ok(MOB_DEFS.camel.drops.some(([id]) => id === 1105));
  assert.ok(MOB_DEFS.capybara.drops.some(([id]) => id === 1105));
  assert.ok(MOB_DEFS.frog.drops.some(([id]) => id === 1107));
  assert.ok(MOB_DEFS.stag.drops.some(([id]) => id === 1081));

  // R3.5 forbid land hostiles from spawning underwater on seabed
  const w = flatWorld(58);
  for (let y = 59; y <= 64; y++) {
    w.set(6, y, 6, B.Water);
    w.setLight(6, y, 6, 0x0000);
  }
  const ms = new MobSystem();
  assert.equal(ms.canSpawnHostileAt(w, 6, 59, 6, 'umbra_stalker', 0.75, 'overworld'), false, '陸地敵怪禁止於海底水中生成');
  assert.equal(ms.canSpawnHostileAt(w, 6, 59, 6, 'abyssal_wisp', 0.75, 'overworld'), true, '水棲敵怪仍可於水中生成');

  // R3.5 anti-overlap separation pushes mob away from player, never trapping player
  const pPos = { x: 10.5, y: 59, z: 10.5 };
  const closeMob = ms.spawnMob('umbra_stalker', { x: 10.6, y: 59, z: 10.5 });
  const distBefore = Math.hypot(closeMob.x - pPos.x, closeMob.z - pPos.z);
  for (let i = 0; i < 6; i++) {
    ms.step(w, 0.04, { pos: pPos, mode: 'creative', worldDifficulty: 'normal', worldTime: 0.75 });
  }
  const distAfter = Math.hypot(closeMob.x - pPos.x, closeMob.z - pPos.z);
  assert.ok(distAfter > distBefore && distAfter >= 0.70, `重疊怪物應被輕推遠離玩家 (${distBefore.toFixed(2)} -> ${distAfter.toFixed(2)})`);
});
