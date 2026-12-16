import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { B, SIZE, HEIGHT, SEA, chunkCoord, index } from '../src/constants.js';
import { isSolid } from '../src/blocks.js';
import { seedOf } from '../src/noise.js';
import { World } from '../src/world.js';
import { generate, sampleColumn } from '../src/worldgen.js';
import { createInventory, addItem, removeItem, countItem } from '../src/inventory.js';
import {
  SETTLEMENT_CULTURES,
  SETTLEMENT_REGION_CHUNKS,
  settlementForRegion,
  findNearestSettlement,
  getSettlementsInRange,
  isProtectedSettlementBlock,
  updateSettlementLighting,
} from '../src/structures.js';
import {
  NPC_ROLES,
  COMPANION_STANCES,
  TRADES_BY_ROLE,
  executeTrade,
  repairGear,
  NpcSystem,
  buildNpcGeometry,
} from '../src/npc.js';
import {
  MAX_ACTIVE_QUESTS,
  QUEST_STATUS,
  DIALOGUE_TREES,
  QUEST_DEFS,
  QuestSystem,
} from '../src/quests.js';
import { Minimap } from '../src/minimap.js';
import { createGameState } from '../src/state.js';
import { bundle } from '../tools/build.mjs';

test('Phase 20 模組符合 §3.1 打包規則、純邏輯零 DOM、且無循環依賴', () => {
  const srcRoot = join(process.cwd(), 'src');
  for (const mod of ['structures.js', 'npc.js', 'quests.js', 'minimap.js', 'state.js', 'save.js']) {
    const src = readFileSync(join(srcRoot, mod), 'utf8');
    assert.ok(!/\b(document|window)\b/.test(src), `${mod} 不得參考 DOM/window`);
  }
  const structSrc = readFileSync(join(srcRoot, 'structures.js'), 'utf8');
  assert.ok(!/from\s+['"]\.\/(worldgen|npc|quests)\.js['"]/.test(structSrc), 'structures.js 不得匯入 worldgen/npc/quests');
  const npcSrc = readFileSync(join(srcRoot, 'npc.js'), 'utf8');
  assert.ok(!/from\s+['"]\.\/(quests|worldgen)\.js['"]/.test(npcSrc), 'npc.js 不得匯入 quests/worldgen');
  const questSrc = readFileSync(join(srcRoot, 'quests.js'), 'utf8');
  assert.ok(!/from\s+['"]\.\/(npc|worldgen)\.js['"]/.test(questSrc), 'quests.js 不得匯入 npc/worldgen');

  const res = bundle('entry.js', (f) => {
    if (f === 'entry.js') {
      return [
        "import { settlementForRegion } from './structures.js';",
        "import { NpcSystem } from './npc.js';",
        "import { QuestSystem } from './quests.js';",
        "import { Minimap } from './minimap.js';",
        "import { createGameState } from './state.js';",
        "import { serialize } from './save.js';",
        'export const ok = [settlementForRegion, NpcSystem, QuestSystem, Minimap, createGameState, serialize];',
      ].join('\n');
    }
    return readFileSync(join(srcRoot, f), 'utf8');
  });
  assert.ok(res.order.includes('structures.js'));
  assert.ok(res.order.includes('npc.js'));
  assert.ok(res.order.includes('quests.js'));
  assert.ok(!/^\s*(import|export)\s/m.test(res.js));
});

test('20.1 聚落排除出生點與測試區塊，且具備防浮空填地、核心保護與夜間自動亮燈', () => {
  const s = seedOf('horizon-08');
  assert.equal(Object.keys(SETTLEMENT_CULTURES).length, 5);

  // 原點鄰近區域必為 null（r < 384 完全排除）
  for (const [rx, rz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
    assert.equal(settlementForRegion(rx, rz, s, sampleColumn, 'overworld'), null);
  }

  // 第一環正側區域可產生於 ~400..480 格附近且一律 >= 384m
  const nearby = getSettlementsInRange(0, 0, 650, 'overworld', s, sampleColumn);
  assert.ok(nearby.length >= 1, '原點 650 格內應至少有一座新手探索聚落');
  for (const st of nearby) {
    assert.ok(Math.hypot(st.ax, st.az) >= 384, `聚落錨點必須距離原點 >= 384m，實際 ${Math.hypot(st.ax, st.az)}`);
  }

  const target = nearby[0];
  const w = new World(s);
  const cx = chunkCoord(target.ax);
  const cz = chunkCoord(target.az);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      w.load(cx + dx, cz + dz);
    }
  }

  // 驗證廣場／水井／公告板方塊與下方防浮空支撐
  assert.equal(w.get(target.noticeBoard.x, target.noticeBoard.y, target.noticeBoard.z), B.Sign);
  assert.equal(w.get(target.stations[0].x, target.stations[0].y, target.stations[0].z), target.stations[0].block);
  assert.ok(isSolid(w.get(target.ax, target.ay, target.az)), '聚落中心地面應為實心方塊');
  assert.ok(isSolid(w.get(target.ax, target.ay - 1, target.az)), '聚落中心下方應有防浮空支撐');

  // 核心保護檢查 vs 周邊開放建造
  assert.equal(isProtectedSettlementBlock(target.noticeBoard.x, target.noticeBoard.y, target.noticeBoard.z, 'overworld', s, sampleColumn), true);
  assert.equal(isProtectedSettlementBlock(target.stations[0].x, target.stations[0].y, target.stations[0].z, 'overworld', s, sampleColumn), true);
  assert.equal(isProtectedSettlementBlock(target.ax + 24, target.ay + 1, target.az + 24, 'overworld', s, sampleColumn), false);

  // 晝夜自動切換燈籠
  const l = target.lanterns[0];
  assert.equal(w.get(l.x, l.y, l.z), B.Lantern);
  const dayRes = updateSettlementLighting(w, 0.25, s, sampleColumn);
  assert.equal(dayRes.isNight, false);
  assert.equal(w.get(l.x, l.y, l.z), B.Glass);
  const nightRes = updateSettlementLighting(w, 0.75, s, sampleColumn);
  assert.equal(nightRes.isNight, true);
  assert.equal(w.get(l.x, l.y, l.z), B.Lantern);
  assert.equal(w.getMeta(l.x, l.y, l.z), 1);
});

test('20.2 NPC 職業、流浪星象商遷徙與日夜／雷暴／遇敵返屋關門作息 AI', () => {
  for (const r of ['builder', 'blacksmith', 'cartographer', 'herbalist', 'wandering_astrologer', 'star_sentinel', 'companion']) {
    assert.ok(NPC_ROLES[r], `應定義角色 ${r}`);
  }

  const s1 = {
    id: 'overworld:1,0:coastal_port',
    dim: 'overworld',
    culture: 'coastal_port',
    ax: 420,
    ay: 65,
    az: 80,
    homeDoors: [{ x: 426, y: 66, z: 82, dir: 2, inside: { x: 426, y: 66, z: 80 } }],
  };
  const s2 = {
    id: 'overworld:0,1:cherry_shrine',
    dim: 'overworld',
    culture: 'cherry_shrine',
    ax: 90,
    ay: 70,
    az: 430,
    homeDoors: [{ x: 96, y: 71, z: 432, dir: 2, inside: { x: 96, y: 71, z: 430 } }],
  };

  const sys = new NpcSystem();
  assert.equal(sys.getWanderingSettlement([s1, s2], 0).id, s1.id);
  assert.equal(sys.getWanderingSettlement([s1, s2], 2).id, s2.id);

  sys.spawnForSettlement(s1, 0, [s1, s2]);
  assert.ok(sys.npcs.some(n => n.role === 'wandering_astrologer'));
  assert.ok(sys.npcs.some(n => n.role === 'star_sentinel'));

  // 建置簡易平坦測試世界與木門（白天開啟 meta = 4|2 = 6）
  const w = new World(1);
  const cx = chunkCoord(426), cz = chunkCoord(82);
  w.load(cx, cz);
  for (let x = 415; x <= 432; x++) {
    for (let z = 74; z <= 88; z++) {
      w.set(x, 65, z, B.Planks);
      w.set(x, 66, z, B.Air);
      w.set(x, 67, z, B.Air);
    }
  }
  w.set(426, 66, 82, B.WoodDoor);
  w.setMeta(426, 66, 82, 0x04 | 2);

  // 夜晚降臨：居民應返屋並將木門關閉（meta &= ~0x04）
  for (let i = 0; i < 60; i++) {
    sys.step(w, 0.05, { worldTime: 0.72, dayCount: 0, weather: 'clear', mobs: [], settlements: [s1, s2] });
  }
  assert.equal(w.getMeta(426, 66, 82) & 0x04, 0, '夜晚應關閉木門 (bit 0x04 清除)');
  assert.equal(sys.npcs.find(n => n.role === 'builder').state, 'shelter');

  // 清晨晴朗：木門應重新開啟（meta |= 0x04）
  sys.step(w, 0.05, { worldTime: 0.20, dayCount: 1, weather: 'clear', mobs: [], settlements: [s1, s2] });
  assert.notEqual(w.getMeta(426, 66, 82) & 0x04, 0, '清晨晴朗應重開木門 (bit 0x04 設回)');

  // 雷暴天氣同樣觸發返屋關門
  sys.step(w, 0.05, { worldTime: 0.25, dayCount: 1, weather: 'storm', mobs: [], settlements: [s1, s2] });
  assert.equal(w.getMeta(426, 66, 82) & 0x04, 0, '雷暴期間應返屋關門');

  // 晴朗白天但 14m 內有敵怪：非星衛 NPC 返屋關門，星衛攻擊敵怪
  const mob = { id: 99, type: 'umbra_stalker', hostile: true, dim: 'overworld', x: 422, y: 66, z: 81, hp: 20 };
  for (let i = 0; i < 45; i++) {
    sys.step(w, 0.05, { worldTime: 0.25, dayCount: 1, weather: 'clear', mobs: [mob], settlements: [s1, s2] });
  }
  assert.equal(w.getMeta(426, 66, 82) & 0x04, 0, '14m 內有敵怪時應返屋關門');
  assert.ok(mob.hp < 20, '星衛守望者應主動攻擊附近敵怪');

  // 第 2 天流浪星象商遷徙至 s2
  sys.step(w, 0.05, { worldTime: 0.25, dayCount: 2, weather: 'clear', mobs: [], settlements: [s1, s2] });
  const wanderer = sys.npcs.find(n => n.role === 'wandering_astrologer');
  assert.equal(wanderer.settlementId, s2.id);
});

test('20.2 交易防作弊負數／NaN／滿格檢核與鐵匠修補', () => {
  const inv = createInventory();
  addItem(inv, 1112, 10); // 10 StarCoin
  const validTrade = TRADES_BY_ROLE.builder.find(t => t.id === 'b_buy_lantern');

  // 非法數量均須被拒且不動庫存
  for (const badQty of [0, -1, -5, 1.5, NaN, Infinity, -Infinity, 999]) {
    const res = executeTrade(validTrade, inv, addItem, removeItem, badQty, 0);
    assert.equal(res.ok, false, `非法 qty=${badQty} 應被拒絕`);
    assert.equal(countItem(inv, 1112), 10);
    assert.equal(countItem(inv, B.Lantern), 0);
  }

  // 負價格或非法定義被拒
  const badPriceTrade = { id: 'cheat', cost: [[1112, -5]], reward: [1005, 1] };
  assert.equal(executeTrade(badPriceTrade, inv, addItem, removeItem, 1, 0).ok, false);
  assert.equal(countItem(inv, 1005), 0);

  // 聲望不足被拒
  const repTrade = TRADES_BY_ROLE.wandering_astrologer.find(t => t.id === 'w_buy_stylescroll');
  addItem(inv, 1112, 20);
  assert.equal(executeTrade(repTrade, inv, addItem, removeItem, 1, 10).ok, false);
  assert.equal(executeTrade(repTrade, inv, addItem, removeItem, 1, 30).ok, true);
  assert.equal(countItem(inv, 1116), 1);

  // 滿格背包應拒絕對話交易且不扣星晶幣
  const fullInv = Array.from({ length: 36 }, () => ({ id: B.Dirt, count: 64 }));
  fullInv[0] = { id: 1112, count: 20 };
  const beforeCoins = countItem(fullInv, 1112);
  const fullRes = executeTrade(validTrade, fullInv, addItem, removeItem, 1, 0);
  assert.equal(fullRes.ok, false);
  assert.equal(fullRes.reason, 'inventory_full');
  assert.equal(countItem(fullInv, 1112), beforeCoins);

  // 正常交易與鐵匠修補
  const okRes = executeTrade(validTrade, inv, addItem, removeItem, 2, 0);
  assert.equal(okRes.ok, true);
  assert.equal(countItem(inv, B.Lantern), 4);

  const wornSword = { id: 1098, count: 1, dur: 120, maxDur: 520 };
  const repRes = repairGear(wornSword, inv, removeItem, 4);
  assert.equal(repRes.ok, true);
  assert.equal(wornSword.dur, 520);
});

test('20.3 對話樹、3 格任務上限、四類任務狀態機、領獎去重與聚落聲望解鎖', () => {
  assert.ok(DIALOGUE_TREES.cartographer.nodes.greet.text['zh-Hant']);
  assert.ok(DIALOGUE_TREES.cartographer.nodes.greet.text.en);
  assert.ok(QUEST_DEFS.some(q => q.kind === 'escort'));
  assert.ok(QUEST_DEFS.some(q => q.kind === 'explore_ruin' && q.targetStructure === 'sunken_astrolabe'));

  const qs = new QuestSystem();
  assert.equal(MAX_ACTIVE_QUESTS, 3);
  assert.equal(qs.acceptQuest('q_timber_supply').ok, true);
  assert.equal(qs.acceptQuest('q_sunken_astrolabe', { x: 500, y: 48, z: -200, dim: 'overworld' }).ok, true);
  assert.equal(qs.acceptQuest('q_caravan_escort', { x: 600, y: 65, z: 100, dim: 'overworld' }).ok, true);

  // 第 4 個進行中任務必被上限擋下
  const fourth = qs.acceptQuest('q_crystal_golem_hunt');
  assert.equal(fourth.ok, false);
  assert.equal(fourth.reason, 'max_active_quests');

  // 探索沉沒古星城（距離 <= 40m）
  assert.equal(qs.getQuestStatus('q_sunken_astrolabe'), QUEST_STATUS.ACTIVE);
  qs.onExplore({ x: 515, y: 48, z: -185 }, 'sunken_ruins');
  assert.equal(qs.getQuestStatus('q_sunken_astrolabe'), QUEST_STATUS.READY);

  // 護送商隊達成條件
  qs.onEscortStep({ x: 598, y: 65, z: 102 }, null, true, 1, { x: 597, y: 65, z: 101 });
  assert.equal(qs.getQuestStatus('q_caravan_escort'), QUEST_STATUS.READY);

  // 領獎與去重檢查
  const inv = createInventory();
  const turn1 = qs.turnInQuest('q_sunken_astrolabe', inv, addItem);
  assert.equal(turn1.ok, true);
  assert.equal(qs.getQuestStatus('q_sunken_astrolabe'), QUEST_STATUS.COMPLETED);
  assert.equal(countItem(inv, 1112), 16);
  assert.equal(countItem(inv, 1114), 2);

  // 重複領獎必失敗且不再發獎勵
  const turnDup = qs.turnInQuest('q_sunken_astrolabe', inv, addItem);
  assert.equal(turnDup.ok, false);
  assert.equal(countItem(inv, 1112), 16);

  // 護送獎勵提升 desert_oasis 聲望至 30 -> 解鎖 style_scroll
  qs.turnInQuest('q_caravan_escort', inv, addItem);
  assert.ok(qs.getReputation('desert_oasis') >= 30);
  assert.ok(qs.unlockedBlueprints.has('style_scroll'));

  // 替聚落建造／點燈提升聲望
  const beforeCoast = qs.getReputation('coastal_port');
  qs.onPlayerBuildInSettlement(B.Lantern, { id: 'overworld:1,0:coastal_port', culture: 'coastal_port' }, 'place');
  assert.ok(qs.getReputation('coastal_port') > beforeCoast);

  // 小地圖標記涵蓋 !、?、青色目標圈與同伴
  qs.onCollect(B.Log, 8);
  const markers = qs.getMinimapMarkers(
    [{ ax: 420, az: 80, dim: 'overworld', culture: 'coastal_port', name: '海岸木屋漁港' }],
    { companion: { recruited: true, x: 10, z: 12, dim: 'overworld' } },
  );
  assert.ok(markers.some(m => m.kind === 'quest_turnin' && m.symbol === '?'));
  assert.ok(markers.some(m => m.kind === 'companion'));

  // Minimap.render 支援 overlayOpts 且維持向下相容
  const ops = [];
  const mockCanvas = {
    width: 128,
    height: 128,
    getContext: () => ({
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      arc() { ops.push('arc'); },
      fill() {},
      stroke() { ops.push('stroke'); },
      fillText(t) { ops.push(`text:${t}`); },
      fillRect() {},
      strokeRect() {},
    }),
  };
  const mm = new Minimap(mockCanvas, 0);
  assert.equal(mm.render(new World(1), { pos: { x: 420, y: 70, z: 80 }, yaw: 0 }, [], true, { markers }), true);
  assert.ok(ops.includes('text:?'));
});

test('20.4 可招募冒險同伴：4 種指令切換、穿裝、主動索敵與手持提燈動態照明 + 模型幾何', () => {
  const sys = new NpcSystem();
  const inv = createInventory();
  addItem(inv, 1115, 1); // ContractSeal

  const rec = sys.recruitCompanion({ inventory: inv, useSeal: true, pos: { x: 10, y: 65, z: 10 }, dim: 'overworld' });
  assert.equal(rec.ok, true);
  assert.equal(countItem(inv, 1115), 0);
  assert.equal(sys.companion.backpack.length, 9);

  // 穿戴武器／護甲／提燈
  assert.equal(sys.equipCompanionSlot('weapon', { id: 1098, count: 1 }).ok, true);
  assert.equal(sys.equipCompanionSlot('armor', { id: 1100, count: 1 }).ok, true);
  assert.equal(sys.equipCompanionSlot('lantern', { id: 1113, count: 1 }).ok, true);

  // 4 種指令切換驗證
  for (const stance of COMPANION_STANCES) {
    assert.equal(sys.setCompanionStance(stance), true);
    assert.equal(sys.companion.stance, stance);
  }

  // holdLantern 提供動態照明
  sys.setCompanionStance('holdLantern');
  const light = sys.getCompanionLight('overworld');
  assert.ok(light && light.range >= 10 && light.r > 0.8);

  // aggro 主動索敵 12m 內敵怪
  sys.setCompanionStance('aggro');
  const enemy = { id: 5, type: 'crystal_golem', hostile: true, dim: 'overworld', x: 11.2, y: 65, z: 10.4, hp: 38 };
  sys.step(null, 0.05, { dim: 'overworld', playerPos: { x: 10, y: 65, z: 10 }, mobs: [enemy] });
  assert.ok(enemy.hp < 38, '同伴 aggro 指令應攻擊 12m 內敵怪');

  // buildNpcGeometry 產出合法骨骼幾何（含臉部細節與手持物）
  const geom = buildNpcGeometry(sys.npcs, sys.companion, 0.5);
  assert.ok(geom.count > 0 && geom.pos.length === geom.col.length);
  for (let i = 0; i < geom.pos.length; i++) {
    assert.ok(Number.isFinite(geom.pos[i]), 'NPC 幾何座標必須有限');
  }

  // state.js 新增欄位檢查
  const st = createGameState({ radius: 4 }, 'horizon-08', 'creative');
  assert.equal(st.creativeStorage.length, 27);
  assert.equal(st.attackCooldown, 0);
  assert.equal(st.attackCooldownMax, 0.4);
  assert.ok('quests' in st && 'npcs' in st);
});
