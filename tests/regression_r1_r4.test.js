import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SIZE, HEIGHT, B, SEA, chunkCoord, index } from '../src/constants.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { sampleColumn } from '../src/worldgen.js';
import { Player } from '../src/physics.js';
import { CRAFTING_RECIPES, matchGrid } from '../src/crafting.js';
import { RECIPES as INV_RECIPES } from '../src/inventory.js';
import { EntitySystem, MobSystem } from '../src/entities.js';
import { computeWeaponHit } from '../src/combat.js';
import { BossManager } from '../src/bosses.js';
import { sortChestSlots, ensureKilnEntity, stepKilns } from '../src/stations.js';
import { BlockEntityStore } from '../src/blockEntities.js';
import { meshChunk, POS_QUANT } from '../src/mesh.js';
import { getSettlementsInRange, updateSettlementLighting } from '../src/structures.js';
import { NpcSystem } from '../src/npc.js';
import { QuestSystem } from '../src/quests.js';
import { createGameState } from '../src/state.js';
import { createActions } from '../src/actions.js';
import { t } from '../src/i18n.js';
import { loadSettings } from '../src/settings.js';

function withMockDom(fn) {
  const prevDoc = globalThis.document;
  const prevPerf = globalThis.performance;
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        hidden: true,
        open: false,
        value: '',
        textContent: '',
        innerHTML: '',
        disabled: false,
        classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
        style: {},
        dataset: {},
        children: [],
        append() {},
        setAttribute() {},
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        close() { this.open = false; },
        showModal() { this.open = true; },
      });
    }
    return elements.get(id);
  };
  globalThis.document = {
    getElementById: getEl,
    querySelector: () => null,
    querySelectorAll: () => [],
    activeElement: null,
    pointerLockElement: null,
    body: { classList: { toggle() {} } },
    documentElement: { lang: 'zh-Hant' },
  };
  if (!globalThis.performance) {
    globalThis.performance = { now: () => Date.now() };
  }
  return Promise.resolve()
    .then(() => fn(elements))
    .finally(() => {
      if (prevDoc === undefined) delete globalThis.document;
      else globalThis.document = prevDoc;
      if (prevPerf === undefined) delete globalThis.performance;
      else globalThis.performance = prevPerf;
    });
}

test('R1.5 renderer.js 與 i18n 不含誤導性離線狀態，明確顯示 WebGL 2 單機運行狀態', () => {
  const rSrc = readFileSync(join(process.cwd(), 'src', 'renderer.js'), 'utf8');
  assert.ok(!rSrc.includes('WebGL 2 · 離線'), 'renderer.js 不可包含誤導性「WebGL 2 · 離線」');
  assert.equal(t('zh-Hant', 'rendererLocalStatus'), '運行中（單機）');
  assert.equal(t('en', 'rendererLocalStatus'), 'Active (Local)');
});

test('R2.3 黃金礦與鐵礦不可於合成台直接分解為錠，僅能透過熔煉窯取得', () => {
  for (const r of CRAFTING_RECIPES) {
    if (r.station !== 'kiln' && (r.out[0] === 1003 || r.out[0] === 1004)) {
      const usesOre = r.cost.some(([id]) => id === B.IronOre || id === B.GoldOre);
      assert.equal(usesOre, false, `配方 ${r.id} 不應於熔煉窯外將礦石直接合成錠`);
    }
  }
  for (const r of INV_RECIPES) {
    if (r.out[0] === 1003 || r.out[0] === 1004) {
      assert.fail(`inventory.js 簡易配方不應直接產出金屬錠 (${r.id})`);
    }
  }
});

test('R2.5 生存模式裝備護甲受擊正確扣減 dur/maxDur 並在歸零時損壞，{ ignoreArmor: true } 不扣耐久', async () => {
  await withMockDom(() => {
    const settings = loadSettings();
    const state = createGameState(settings, 'r25-seed', 'survival');
    state.mode = 'survival';
    state.equipment.head = { id: 1099, count: 1, dur: 10, maxDur: 360 };
    state.equipment.chest = { id: 1100, count: 1, dur: 2, maxDur: 480 };
    state.equipment.legs = { id: 1101, count: 1, dur: 10, maxDur: 420 };
    state.equipment.feet = { id: 1102, count: 1, dur: 10, maxDur: 340 };

    const notices = [];
    const actions = createActions(state, { ...settings, language: 'en' }, {
      audio: { playHurt() {}, playBlock() {}, playBreak() {} },
      hud: { resetMining() {}, renderVitals() {}, renderHotbar() {}, show: (m) => notices.push(m) },
      mobSystem: { spawnDamageEvent() {} },
      bossManager: { getActiveBoss: () => null },
      falling: { checkSupport() {}, triggerCaveCollapse() {} },
      fluid: { scheduleAround() {} },
      particles: { spawnBreak() {}, spawnSplash() {}, clear() {} },
      wildlife: { reset() {} },
      weather: { reset() {}, forceClearMorning() {} },
      glider: { reset() {} },
      resonance: { clear() {} },
      minimap: { reset() {} },
      entities: { clear() {}, spawnDrop() {} },
      workerPool: { broadcast() {}, updateTargets() {}, syncReset() {}, count: 0 },
    }, { canvas: null, autosave() {} });

    // 1) 環境傷害 ignoreArmor=true 不應磨耗護甲耐久
    actions.applyDamage(4, 'drown', null, { ignoreArmor: true });
    assert.equal(state.equipment.head.dur, 10);
    assert.equal(state.equipment.chest.dur, 2);

    // 2) 實戰受擊 (amount=8 -> finalDmg >= 4 -> wear >= 1) 應扣減 dur 並破壞 chest (dur=2 -> 0)
    actions.applyDamage(12, 'mob', { x: 2, y: 70, z: 2 }, { combat: true });
    assert.ok(state.equipment.head.dur < 10, '頭盔耐久應扣減');
    assert.equal(state.equipment.chest, null, '胸甲耐久歸零後應清除損壞');
    assert.ok(notices.some(n => n.includes('broke')), '護甲損壞時應顯示通知');
  });
});

test('R3.4 & R3.5 攻擊冷卻縮放、空揮不阻斷採礦與海底重疊擊退保護', async () => {
  await withMockDom(() => {
    const settings = loadSettings();
    const state = createGameState(settings, 'r34-seed', 'survival');
    state.mode = 'survival';
    state.inventory[0] = { id: 1098, count: 1, dur: 520, maxDur: 520 }; // DiamondSword (damage=9, cd=0.55)
    const mobSystem = new MobSystem();
    const w = new World(state.world.seed);
    state.world = w;
    w.load(0, 0);

    const actions = createActions(state, { ...settings, language: 'en' }, {
      audio: { playHurt() {}, playBlock() {}, playHit() {}, playBreak() {} },
      hud: { resetMining() {}, renderVitals() {}, renderHotbar() {}, show() {} },
      mobSystem,
      bossManager: { getActiveBoss: () => null },
      falling: { checkSupport() {}, triggerCaveCollapse() {} },
      fluid: { scheduleAround() {} },
      particles: { spawnBreak() {}, spawnSplash() {}, clear() {} },
      wildlife: { reset() {} },
      weather: { reset() {}, forceClearMorning() {} },
      glider: { reset() {} },
      resonance: { clear() {} },
      minimap: { reset() {} },
      entities: { clear() {}, spawnDrop() {} },
      workerPool: { broadcast() {}, updateTargets() {}, syncReset() {}, count: 0 },
    }, { canvas: null, autosave() {} });

    // 空揮必須回傳 false（確保 input.js 不阻斷挖掘）
    assert.equal(actions.attackMelee(), false);
    assert.equal(actions.triggerMissSwing(), true);
    assert.ok(state.attackCooldown > 0.4, '空揮應觸發冷卻');

    // 冷卻未滿時揮擊同一目標傷害明顯低於滿蓄力
    const m = mobSystem.spawnMob('crystal_golem', { x: 0.5, y: 70, z: -1.5 });
    state.player.pos = { x: 0.5, y: 70, z: 0.5 };
    state.player.yaw = 0;
    state.player.grounded = true;
    state.attackCooldown = 0.50;
    state.attackCooldownMax = 0.55;
    const hp0 = m.hp;
    assert.equal(actions.attackMelee(), true);
    const weakDmg = hp0 - m.hp;
    assert.ok(weakDmg < 9, `冷卻未滿傷害應低於滿蓄力 9，實際=${weakDmg}`);

    // 滿蓄力造成全額 9 點傷害
    state.attackCooldown = 0;
    const hp1 = m.hp;
    assert.equal(actions.attackMelee(), true);
    assert.equal(hp1 - m.hp, 9);

    // 海底重疊受擊不可施加負向 vy，且水平擊退須有方向性
    const p = state.player;
    const wx = 4, wy = SEA - 4, wz = 4;
    for (let y = SEA - 6; y <= SEA; y++) w.set(wx, y, wz, B.Water);
    p.pos = { x: 4.5, y: wy - 1.5, z: 4.5 };
    p.vy = 0.2;
    p.yaw = Math.PI / 3;
    actions.applyDamage(4, 'drown_mob', { x: 4.5, y: p.pos.y, z: 4.5 }, { combat: true });
    assert.ok(p.vy >= 0, `水中受擊不得產生向下 vy，實際=${p.vy}`);
    assert.ok(Math.hypot(p.vx, p.vz) > 0.5, '重疊時應依反方向偏航角擊退');
  });
});

test('R4 Phase 20 整合：聚落防破壞保護、建造加聲望、擊殺推進委託與創造模式背包隔離', async () => {
  await withMockDom(() => {
    const settings = loadSettings();
    const s = seedOf('horizon-08');
    const state = createGameState(settings, 'horizon-08', 'survival');
    state.mode = 'survival';
    state.quests = new QuestSystem();
    const npcSystem = new NpcSystem();
    state.npcs = npcSystem;

    const settlements = getSettlementsInRange(0, 0, 650, 'overworld', s, sampleColumn);
    assert.ok(settlements.length >= 1);
    const st = settlements[0];
    state.world.load(chunkCoord(st.ax), chunkCoord(st.az));
    state.world.load(chunkCoord(st.noticeBoard.x), chunkCoord(st.noticeBoard.z));

    const notices = [];
    const mobSystem = new MobSystem();
    const actions = createActions(state, { ...settings, language: 'en' }, {
      audio: { playHurt() {}, playBlock() {}, playHit() {}, playBreak() {}, playPlace() {}, playSplash() {} },
      hud: { resetMining() {}, renderVitals() {}, renderHotbar() {}, show: (m) => notices.push(m) },
      mobSystem,
      npcSystem,
      bossManager: { getActiveBoss: () => null },
      falling: { checkSupport() {}, triggerCaveCollapse() {} },
      fluid: { scheduleAround() {} },
      particles: { spawnBreak() {}, spawnSplash() {}, clear() {} },
      wildlife: { reset() {} },
      weather: { reset() {}, forceClearMorning() {} },
      glider: { reset() {} },
      resonance: { clear() {} },
      minimap: { reset() {} },
      entities: { clear() {}, spawnDrop() {} },
      workerPool: { broadcast() {}, updateTargets() {}, syncReset() {}, count: 0 },
    }, { canvas: null, autosave() {} });

    // 1) 聚落公告板受保護無法破壞
    const nb = st.noticeBoard;
    const brokeProtected = actions.breakBlock({ x: nb.x, y: nb.y, z: nb.z, block: B.Sign });
    assert.equal(brokeProtected, false);
    assert.equal(state.world.get(nb.x, nb.y, nb.z), B.Sign);
    assert.ok(notices.some(n => n.includes('Protected')), '應提示聚落核心受保護');

    // 2) 擊殺晶蝕傀儡推進委託進度
    state.quests.acceptQuest('q_crystal_golem_hunt');
    const golem = mobSystem.spawnMob('crystal_golem', { x: 0.5, y: 70, z: -1.5 });
    golem.hp = 1;
    state.player.pos = { x: 0.5, y: 70, z: 0.5 };
    state.player.yaw = 0;
    state.attackCooldown = 0;
    assert.equal(actions.attackMelee(), true);
    assert.equal(state.quests.active.q_crystal_golem_hunt.progress, 1);

    // 3) creativeStorage 與生存 inventory 彼此隔離
    assert.equal(state.creativeStorage.length, 27);
    state.inventory[0] = { id: B.DiamondOre, count: 5 };
    state.creativeStorage[0] = { id: B.Lantern, count: 64 };
    assert.equal(state.inventory[0].id, B.DiamondOre);
    assert.equal(state.creativeStorage[0].id, B.Lantern);

    // 4) 食物／藥劑體溫調整夾限於 [0, 100]
    state.temperature = 98;
    state.inventory[0] = { id: 1109, count: 2 }; // HeartyStew (coldBuff: 8)
    state.selected = 1;
    actions.placeBlock();
    assert.ok(state.temperature >= 0 && state.temperature <= 100, `體溫必須維持在 [0, 100]，實際=${state.temperature}`);
  });
});

test('R4 Phase 20 menu.writeCurrentWorld 與 actions.applyLoadedWorld 完整保留委託、聲望與同伴狀態', async () => {
  await withMockDom(async () => {
    const { createMenu } = await import('../src/menu.js');
    const { deserialize } = await import('../src/save.js');
    const settings = loadSettings();
    const state = createGameState(settings, 'p20-save', 'survival');
    state.started = true;
    state.currentWorldId = 'w_p20_roundtrip';
    state.currentWorldName = 'Phase 20 Roundtrip';
    state.quests = new QuestSystem();
    state.quests.acceptQuest('q_timber_supply');
    state.quests.addReputation('coastal_port', 25);
    const npcSystem = new NpcSystem();
    state.npcs = npcSystem;
    npcSystem.recruitCompanion({ free: true, stance: 'holdLantern', lantern: { id: 1113, count: 1 } });

    const saved = new Map();
    let idx = [];
    const storage = {
      storageOk: true,
      putWorld: (id, json) => { saved.set(id, json); return true; },
      getWorld: (id) => saved.get(id) ?? null,
      readIndex: () => idx,
      writeIndex: (l) => { idx = l; return true; },
    };
    const menu = createMenu(state, settings, storage, {
      show() {},
      resetMining() {},
      renderHotbar() {},
      syncModeUI() {},
      renderWpModal() {},
      flushChunkEntities() {},
      applyLoadedWorld() {},
      enterPlay() {},
      updateTargets() {},
      resize() {},
    });
    assert.equal(menu.writeCurrentWorld(), true);
    const parsed = deserialize(saved.get('w_p20_roundtrip'));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.data.reputation.coastal_port, 25);
    assert.ok(parsed.data.quests.active.q_timber_supply);
    assert.equal(parsed.data.companion.stance, 'holdLantern');
    assert.equal(parsed.data.companion.equipment.lantern.id, 1113);

    // Clear and restore via actions.applyLoadedWorld
    const state2 = createGameState(settings, 'other', 'creative');
    const npc2 = new NpcSystem();
    state2.npcs = npc2;
    const actions2 = createActions(state2, settings, {
      renderer: { remove() {} },
      audio: {},
      minimap: { reset() {} },
      particles: { clear() {} },
      wildlife: { reset() {} },
      weather: { reset() {} },
      falling: { clear() {} },
      fluid: { clear() {} },
      entities: { clear() {} },
      mobSystem: { clear() {}, restoreForChunk() {} },
      npcSystem: npc2,
      bossManager: { clear() {} },
      glider: { reset() {} },
      resonance: { clear() {} },
      hud: { resetMining() {}, renderVitals() {}, renderHotbar() {} },
      workerPool: { syncReset() {}, updateTargets() {} },
    }, { canvas: null, autosave() {} });
    actions2.applyLoadedWorld(parsed.data);
    assert.equal(state2.quests.getReputation('coastal_port'), 25);
    assert.ok(state2.quests.active.q_timber_supply);
    assert.equal(npc2.companion.stance, 'holdLantern');
    assert.equal(npc2.companion.equipment.lantern.id, 1113);
  });
});

test('Gate 2 回歸：matchGrid 禁止直接合成熔煉窯／煉金鍋配方，且遠程彈道套用實際傷害', () => {
  assert.equal(matchGrid([{ id: B.IronOre, count: 1 }, null, null, null], 2, false), null);
  assert.equal(matchGrid([{ id: B.GoldOre, count: 1 }, null, null, null, null, null, null, null, null], 3, true), null);
  assert.equal(matchGrid([{ id: 1081, count: 1 }, { id: B.StarShroomCap, count: 1 }, { id: 1000, count: 1 }, null], 2, false), null);

  const arrowHit = computeWeaponHit({ projectileKind: 'arrow' }, { type: 'umbra_stalker' }, { id: 1046, damage: 7, isProjectile: true });
  assert.equal(arrowHit.damage, 7);
  const boltHit = computeWeaponHit({ projectileKind: 'bolt' }, { type: 'umbra_stalker' }, { id: 1047, damage: 9 });
  assert.equal(boltHit.damage, 9);
  const natureHit = computeWeaponHit({ projectileKind: 'nature_bolt' }, { type: 'umbra_stalker' }, { id: 1091, damage: 10 });
  assert.equal(natureHit.damage, 10);
});

test('Gate 2 回歸：Boss 階段轉換觸發錨塔盾／重力脈衝、18 格駝囊排序與窯爐 32 堆疊上限', () => {
  const bm = new BossManager();
  const boss = bm.spawnBoss('astral_weaver', { x: 0, y: 80, z: 0 }, 'astral_rift');
  boss.hp = boss.maxHp;
  for (const a of boss.anchors) a.alive = false;
  boss.shielded = false;
  let phaseCbCount = 0;
  bm.damageBoss(Math.ceil(boss.maxHp * 0.75), { weaponId: 1098 }, { x: 2, y: 80, z: 0 });
  assert.equal(boss.phase, 3);
  assert.equal(boss.gravityPulse, true);
  assert.equal(boss.shielded, true);
  assert.ok(boss.anchors.every(a => a.alive));
  bm.step(null, 0.05, { pos: { x: 4, y: 80, z: 4 }, worldDifficulty: 'normal' }, { onPhaseChange: () => { phaseCbCount++; } });
  assert.equal(phaseCbCount, 1);

  const bag = Array(18).fill(null);
  bag[17] = { id: 1005, count: 3 };
  bag[5] = { id: 1002, count: 8 };
  sortChestSlots(bag);
  assert.equal(bag.length, 18);
  assert.equal(bag[0].id, 1002);
  assert.equal(bag[1].id, 1005);

  const store = new BlockEntityStore();
  const kiln = ensureKilnEntity(store, 'overworld', 1, 65, 1);
  kiln.input = { id: 1103, count: 5 };
  kiln.fuel = { id: 1002, count: 4 };
  kiln.output = { id: 1104, count: 32 }; // RoastedPoultry maxStack === 32
  stepKilns(store, 3.0);
  assert.equal(kiln.output.count, 32, '熔煉窯不可超出熟肉 maxStack=32 上限');
});

test('Gate 2 回歸：貼圖掉落物不重複染色、冰與溫泉不重複出面、聚落點燈不污染 edits 且 NPC 可穿過開門', () => {
  const es = new EntitySystem();
  es.spawnDrop(B.Grass, 1, 0, 70, 0);
  const customPal = [];
  customPal[0] = [10, 200, 180];
  customPal[1] = [10, 200, 180];
  customPal[2] = [10, 200, 180];
  const dropGeo = es.buildTexturedBlockDrops(null, customPal);
  assert.ok(dropGeo.colors.length > 0);
  for (let i = 0; i < dropGeo.colors.length; i += 3) {
    assert.equal(dropGeo.colors[i], dropGeo.colors[i + 1]);
    assert.equal(dropGeo.colors[i + 1], dropGeo.colors[i + 2]);
  }

  const wIce = new World(1);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const ch = { cx: dx, cz: dz, blocks: new Uint8Array(SIZE * SIZE * HEIGHT) };
      wIce.chunks.set(`${dx},${dz}`, ch);
      if (dx === 0 && dz === 0) {
        ch.blocks[index(8, 63, 8)] = B.HotSpring;
        ch.blocks[index(8, 64, 8)] = B.Ice;
        ch.blocks[index(9, 64, 8)] = B.HotSpring;
      }
    }
  }
  const meshRes = meshChunk(wIce, wIce.chunks.get('0,0'));
  let coplanarCount = 0;
  for (let i = 0; i < meshRes.water.indices.length; i += 6) {
    const i0 = meshRes.water.indices[i] * 3;
    const i1 = meshRes.water.indices[i + 1] * 3;
    const i2 = meshRes.water.indices[i + 2] * 3;
    // Shared vertical X=9, Y>=64 plane between Ice(8,64,8) and HotSpring(9,64,8) should only appear ONCE (for Ice)
    const maxY = Math.max(meshRes.water.positions[i0 + 1], meshRes.water.positions[i1 + 1], meshRes.water.positions[i2 + 1]);
    if (meshRes.water.positions[i0] === 9 * POS_QUANT && meshRes.water.positions[i1] === 9 * POS_QUANT && meshRes.water.positions[i2] === 9 * POS_QUANT && maxY > 64 * POS_QUANT) {
      coplanarCount++;
    }
  }
  assert.equal(coplanarCount, 1, '冰與溫泉相鄰側面只應輸出一次（不可共面重複繪製）');

  const s = seedOf('horizon-08');
  const nearby = getSettlementsInRange(0, 0, 650, 'overworld', s, sampleColumn);
  const st = nearby[0];
  const ws = new World(s);
  ws.load(chunkCoord(st.lanterns[0].x), chunkCoord(st.lanterns[0].z));
  const editsBefore = ws.editCount;
  const lit = updateSettlementLighting(ws, 0.25, s, sampleColumn);
  assert.ok(Array.isArray(lit.coords) && lit.coords.length > 0);
  assert.equal(ws.editCount, editsBefore, '聚落自動亮熄燈不得寫入玩家 world.edits');

  // NPC 可通過已開啟木門且僅觸發一次 onDoorMetaChange 並防止同維度重複流浪商
  const npcSys = new NpcSystem();
  npcSys.spawnForSettlement(st, 0, [st]);
  npcSys.spawnForSettlement({ ...st, id: 'overworld:9,9:cherry_shrine', ax: st.ax + 200, az: st.az + 200 }, 0, [st]);
  assert.equal(npcSys.npcs.filter(n => n.role === 'wandering_astrologer').length, 1);

  const wd = new World(2);
  wd.load(chunkCoord(426), chunkCoord(82));
  for (let x = 420; x <= 430; x++) for (let z = 76; z <= 86; z++) {
    wd.set(x, 65, z, B.Planks);
    wd.set(x, 66, z, B.Air);
    wd.set(x, 67, z, B.Air);
    wd.set(x, 68, z, B.Air);
  }
  // 門框上方門楣為實心方塊，驗證 NPC 仍能從開啟木門走入室內並通知 onDoorMetaChange
  wd.set(426, 66, 82, B.WoodDoor);
  wd.setMeta(426, 66, 82, 0x04 | 2);
  wd.set(426, 68, 82, B.Planks);
  const doorSys = new NpcSystem();
  const sDoor = {
    id: 'overworld:1,0:coastal_port', dim: 'overworld', culture: 'coastal_port',
    ax: 426, ay: 65, az: 85,
    homeDoors: [{ x: 426, y: 66, z: 82, dir: 2, inside: { x: 426, y: 66, z: 79 } }],
  };
  doorSys.spawnForSettlement(sDoor, 0, [sDoor]);
  const builder = doorSys.npcs.find(n => n.role === 'builder');
  builder.x = 426.5; builder.y = 66; builder.z = 83.2;
  let doorEvents = 0;
  for (let i = 0; i < 40; i++) {
    doorSys.step(wd, 0.05, {
      worldTime: 0.72, dayCount: 0, weather: 'clear', mobs: [], settlements: [sDoor],
      onDoorMetaChange: () => { doorEvents++; },
    });
  }
  assert.ok(builder.z < 82.0, `NPC 應成功穿過木門進入室內，實際 z=${builder.z}`);
  assert.ok(doorEvents >= 1, '關門應觸發 onDoorMetaChange 同步 Worker');
});
