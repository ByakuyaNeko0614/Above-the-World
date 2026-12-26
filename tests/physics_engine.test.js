import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SIZE, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { Player, stepPhysiology } from '../src/physics.js';
import { createInventory } from '../src/inventory.js';
import { FallingBlockSystem } from '../src/falling.js';
import { FluidSystem } from '../src/fluid.js';
import { EntitySystem } from '../src/entities.js';
import { GliderGrappleController } from '../src/glider.js';
import { ResonanceNetwork } from '../src/resonance.js';

function flatWorld() {
  const w = new World(11);
  w.load(0, 0);
  const c = w.chunks.get('0,0');
  c.blocks.fill(B.Air);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) c.blocks[index(x, 10, z)] = B.Stone;
  }
  return { w, c };
}

test('FallingBlockSystem：沙礫重力下落落地放置、砸上火把轉掉落物與鬆動洞頂崩落', () => {
  const { w } = flatWorld();
  const fs = new FallingBlockSystem();
  w.set(5, 14, 5, B.Sand);
  fs.checkSupport(w, 5, 14, 5);
  assert.equal(w.get(5, 14, 5), B.Air);
  assert.equal(fs.entities.length, 1);

  for (let i = 0; i < 60; i++) fs.step(w, 0.03);
  assert.equal(fs.entities.length, 0);
  assert.equal(w.get(5, 11, 5), B.Sand);

  // 砸落火把上應轉為掉落物而非取代
  w.set(6, 11, 6, B.Torch);
  w.set(6, 14, 6, B.Gravel);
  fs.checkSupport(w, 6, 14, 6);
  const dropped = [];
  for (let i = 0; i < 60; i++) fs.step(w, 0.03, null, (id) => dropped.push(id));
  assert.deepEqual(dropped, [B.Gravel]);

  // 鬆動岩頂預警 0.6s 後掉落
  w.set(8, 13, 8, B.Gravel);
  fs.triggerCaveCollapse(w, 8, 12, 8, true);
  assert.equal(fs.tremors.length, 1);
  for (let i = 0; i < 20; i++) fs.step(w, 0.05);
  assert.equal(fs.tremors.length, 0);
});

test('FluidSystem：水流擴散、雙源頭無限水與水遇熔岩化合生成黑曜石／深板岩', () => {
  const { w } = flatWorld();
  const fl = new FluidSystem();
  w.set(3, 11, 3, B.Water);
  w.set(5, 11, 3, B.Water);
  fl.scheduleAround(3, 11, 3);
  fl.scheduleAround(5, 11, 3);
  for (let i = 0; i < 5; i++) fl.step(w, 0.25);
  // 中間 (4, 11, 3) 受雙源頭鄰接形成無限水源 meta === 0
  assert.equal(w.get(4, 11, 3), B.Water);
  assert.equal(w.getMeta(4, 11, 3), 0);

  // 水遇靜止熔岩源頭化合產生黑曜石（每幀上限 0.05s，累計 0.2s 觸發一次流體模擬）
  const flLava = new FluidSystem();
  w.set(10, 11, 10, B.Water);
  w.set(11, 11, 10, B.Lava);
  flLava.schedule(10, 11, 10);
  for (let i = 0; i < 5; i++) flLava.step(w, 0.05);
  assert.equal(w.get(11, 11, 10), B.Obsidian);

  // 流動熔岩遇水變深板岩
  w.set(12, 11, 12, B.Lava);
  w.setMeta(12, 11, 12, 2);
  w.set(13, 11, 12, B.Water);
  flLava.schedule(12, 11, 12);
  for (let i = 0; i < 5; i++) flLava.step(w, 0.05);
  assert.equal(w.get(12, 11, 12), B.DeepSlate);
});

test('EntitySystem：3D 掉落物近距合併、水流漂浮、磁吸進包與照明晶球抛射', () => {
  const { w } = flatWorld();
  const es = new EntitySystem();
  const inv = createInventory();
  es.spawnDrop(B.Stone, 2, 5.2, 11.2, 5.2);
  es.spawnDrop(B.Stone, 3, 5.5, 11.2, 5.4);
  assert.equal(es.drops.length, 1, '同類相鄰掉落物應自動合併');
  assert.equal(es.drops[0].count, 5);

  const playerPos = { x: 5.3, y: 11, z: 5.3 };
  for (let i = 0; i < 30; i++) es.step(w, 0.04, playerPos, inv, { magnetRadius: 3.0 });
  assert.equal(es.drops.length, 0);
  assert.equal(inv[0].count, 5);

  let flarePlaced = null;
  es.spawnProjectile('flare', { x: 8, y: 14, z: 8 }, { x: 0, y: -1, z: 0 }, 16);
  for (let i = 0; i < 20; i++) es.step(w, 0.04, null, null, { onFlareLand: (p) => { flarePlaced = p; } });
  assert.ok(flarePlaced && flarePlaced.y >= 11);
});

test('GliderGrappleController 與 ResonanceNetwork：滑翔抬升、光束防迴圈鬆弛與傳送升降', () => {
  const { w } = flatWorld();
  const p = new Player();
  p.pos = { x: 8.5, y: 30, z: 8.5 };
  p.grounded = false;
  p.pitch = 0.25;
  for (let dz = 6; dz <= 9; dz++) w.set(8, 22, dz, B.HotSpring);
  const gl = new GliderGrappleController();
  assert.equal(gl.toggleGlide(p, true), true);
  gl.stepGlide(w, p, 0.1);
  assert.ok(p.vy > 0, '經過溫泉熱氣流上方應獲得垂直上升氣流');

  // 共鳴光束網：太陽聚晶 -> 高架稜鏡(NOT) -> 升降台（以黑曜石遮擋直線光束避免跨過稜鏡）
  const res = new ResonanceNetwork();
  w.set(2, 12, 2, B.SolarCrystal);
  w.set(8, 12, 2, B.Obsidian);
  w.set(8, 13, 2, B.Obsidian);
  w.set(8, 14, 2, B.Obsidian);
  w.set(6, 15, 2, B.ResonancePillar);
  w.set(10, 15, 2, B.ResonancePrism);
  w.setMeta(10, 15, 2, 2); // NOT gate
  w.set(12, 12, 2, B.LevitationPad);
  res.scanAndSolve(w, { x: 6, y: 12, z: 2 }, { daylight: 1, weather: 'clear', timeSec: 1 });
  assert.equal(res.isPowered(6, 15, 2), true);
  assert.equal(res.isPowered(10, 15, 2), false);
  assert.equal(res.isPowered(12, 12, 2), false);
  assert.ok(res.buildGeometry(1).positions.length > 0);
});

test('Unit 4 物理流體與機制：非源頭消退、熔岩節流、溫泉游泳、滑翔頂撞、鉤索超時與虛空沙礫清除', () => {
  const { w } = flatWorld();
  // 非源頭流水消退
  const fl = new FluidSystem();
  w.set(5, 11, 5, B.Water);
  w.setMeta(5, 11, 5, 1);
  fl.scheduleAround(5, 11, 5);
  for (let i = 0; i < 6; i++) fl.step(w, 0.25);
  assert.equal(w.get(5, 11, 5), B.Air, '無源頭供水的流動水格應自然消退');

  // 熔岩流動節流（每 3 個流體週期推進一次）
  const flLava = new FluidSystem();
  w.set(8, 11, 8, B.Lava);
  flLava.scheduleAround(8, 11, 8);
  for (let i = 0; i < 4; i++) flLava.step(w, 0.05);
  assert.equal(w.get(9, 11, 8), B.Air, '第 1 次 0.2s tick 應節流尚未擴散熔岩');
  for (let i = 0; i < 12; i++) flLava.step(w, 0.05);
  assert.equal(w.get(9, 11, 8), B.Lava, '經 3 次流體週期後熔岩應擴散至鄰格');

  // 溫泉游泳
  w.set(2, 11, 2, B.HotSpring);
  w.set(2, 12, 2, B.HotSpring);
  const swimmer = new Player();
  swimmer.pos = { x: 2.5, y: 11, z: 2.5 };
  assert.equal(swimmer.submerged(w), true);

  // 滑翔撞天花板應取消滑翔且不設 grounded = true
  w.set(4, 15, 4, B.Stone);
  w.set(4, 15, 3, B.Stone);
  const gp = new Player();
  gp.pos = { x: 4.5, y: 13.2, z: 4.5 };
  gp.grounded = false;
  gp.vy = 4;
  gp.pitch = 0.8;
  const gl = new GliderGrappleController();
  gl.toggleGlide(gp, true);
  gl.stepGlide(w, gp, 0.1);
  assert.equal(gl.gliding, false);
  assert.equal(gp.grounded, false, '往上撞頂不得誤判為著地');

  // 鉤索 4.0s 超時斷線
  w.set(4, 20, 4, B.Stone);
  gl.grappleAnchor = { x: 4.5, y: 20.5, z: 4.5 };
  gl.grappleTimer = 3.95;
  gl.stepGrapple(w, gp, 0.1);
  assert.equal(gl.grappleAnchor, null);

  // 虛空掉落沙礫 e.y < 0 直接丟棄且不強行凝固於 y = 1
  const { w: voidW } = flatWorld();
  voidW.set(7, 10, 7, B.Air);
  const fs = new FallingBlockSystem();
  fs.spawnEntity(B.Sand, 7, 0.4, 7);
  for (let i = 0; i < 20; i++) fs.step(voidW, 0.05);
  assert.equal(fs.entities.length, 0);
  assert.equal(voidW.get(7, 1, 7), B.Air);

  // 共鳴雙向柱、暴風雨風車高度 48 與閘門回呼
  const { w: rw } = flatWorld();
  rw.set(0, 50, 0, B.Windmill);
  rw.set(8, 50, 0, B.ResonancePillar);
  rw.set(14, 50, 0, B.BeamGate);
  rw.set(2, 12, 2, B.ResonancePillar);
  const metaUpdates = [];
  const resNet = new ResonanceNetwork();
  resNet.scanAndSolve(rw, { x: 4, y: 50, z: 0 }, { daylight: 0.9, weather: 'storm', timeSec: 1 });
  assert.equal(resNet.isPowered(0, 50, 0), true, '風雨天氣於 Y=48..59 的風車應啟動');
  assert.equal(resNet.isPowered(14, 50, 0), true);
  resNet.applyActuators(rw, new Player(), 0.05, null, (x, y, z, v) => metaUpdates.push([x, y, z, v]));
  assert.equal(metaUpdates.length, 1);

  // 3D 掉落物顏色區分
  const es = new EntitySystem();
  es.spawnDrop(B.CherryLeaves, 1, 1, 12, 1);
  es.spawnDrop(1078, 1, 3, 12, 1);
  const gDrop = es.buildGeometry();
  assert.notEqual(gDrop.colors[0], gDrop.colors[36]);
});

test('R1.4 3D 迷你方塊掉落物：6 面立方體幾何、0.65s 拾取冷卻、1.10 磁吸半徑與 1.20s 內拾取', () => {
  const { w } = flatWorld();
  const es = new EntitySystem();

  // 1) 6-face shaded cube geometry: 6 faces * 2 triangles * 3 vertices = 36 vertices (108 floats)
  es.spawnDrop(B.Stone, 1, 5.5, 11.2, 5.5);
  const geom = es.buildGeometry();
  assert.equal(geom.positions.length, 108, '方塊掉落物應輸出 6 面立方體幾何（36 頂點 = 108 floats）');
  assert.equal(geom.colors.length, 108);
  // Directional shading varies brightness across faces (e.g. +X vs +Y vs -Y)
  const faceShades = new Set();
  for (let f = 0; f < 6; f++) {
    const idx = f * 18;
    faceShades.add(Math.round((geom.colors[idx] + geom.colors[idx + 1] + geom.colors[idx + 2]) * 1000));
  }
  assert.ok(faceShades.size >= 4, '6 面立方體掉落物應具方向明暗區分');

  // 2) 0.65s pickup cooldown: player standing directly over drop does NOT collect before 0.65s
  const inv = createInventory();
  const esCool = new EntitySystem();
  esCool.spawnDrop(B.Stone, 2, 5.5, 11.0, 5.5);
  const standPos = { x: 5.5, y: 11, z: 5.5 };
  for (let i = 0; i < 15; i++) esCool.step(w, 0.04, standPos, inv); // 0.60s < 0.65s
  assert.equal(esCool.drops.length, 1, '0.65s 冷卻時間內不得直接吸進背包');
  assert.equal(inv[0], null);

  // Collects within 1.20s (30 * 0.04s total) when player stands over drop
  for (let i = 15; i < 30; i++) esCool.step(w, 0.04, standPos, inv);
  assert.equal(esCool.drops.length, 0, '站於掉落物上方應於 1.20s 內完成拾取');
  assert.equal(inv[0]?.id, B.Stone);
  assert.equal(inv[0]?.count, 2);

  // 3) Tighter default magnetRadius = 1.10: drop at 1.45 blocks away is NOT pulled
  const esMag = new EntitySystem();
  const invMag = createInventory();
  esMag.spawnDrop(B.Dirt, 1, 5.5, 11.05, 5.5);
  // Settle drop beyond 0.65s with no player nearby
  for (let i = 0; i < 25; i++) esMag.step(w, 0.04, null, null);
  const settledX = esMag.drops[0].x;
  const settledZ = esMag.drops[0].z;
  const farPlayer = { x: settledX + 1.45, y: 11, z: settledZ };
  for (let i = 0; i < 10; i++) esMag.step(w, 0.04, farPlayer, invMag);
  assert.equal(esMag.drops.length, 1, '預設 1.10 磁吸半徑外（1.45 格）不應吸取');
  assert.ok(Math.abs(esMag.drops[0].x - settledX) < 1e-4, '預設 1.10 半徑外不應產生磁吸位移');

  // Within 1.10 magnetRadius (e.g. 0.95 blocks) pulls and collects
  const nearPlayer = { x: settledX + 0.95, y: 11, z: settledZ };
  for (let i = 0; i < 30; i++) esMag.step(w, 0.04, nearPlayer, invMag);
  assert.equal(esMag.drops.length, 0, '進入預設 1.10 磁吸半徑內應成功吸取進包');
  assert.equal(invMag[0]?.id, B.Dirt);
});

test('R1.2 多面貼圖 3D 掉落物、R3.5 水中游速與 R3.7 體溫夾限/門檻', () => {
  const { w } = flatWorld();
  const es = new EntitySystem();
  es.spawnDrop(B.Grass, 1, 5.5, 11.2, 5.5);
  es.spawnDrop(1003, 1, 7.5, 11.2, 5.5); // item drop

  // Grass cube emits 108 floats; multi-box 3D item drop (IronIngot) emits >= 108 floats divisible by 108
  const gAll = es.buildGeometry();
  assert.ok(gAll.positions.length >= 216 && gAll.positions.length % 108 === 0);
  const topColor = [gAll.colors[2 * 18], gAll.colors[2 * 18 + 1], gAll.colors[2 * 18 + 2]];
  const sideColor = [gAll.colors[0], gAll.colors[1], gAll.colors[2]];
  assert.notDeepEqual(topColor, sideColor, '草地掉落物頂面與側面顏色應不同');

  // skipTexturedBlocks omits cube block drop (< 1000) while keeping 3D item drop (>= 1000)
  const gItemsOnly = es.buildGeometry({ skipTexturedBlocks: true });
  assert.ok(gItemsOnly.positions.length >= 108 && gItemsOnly.positions.length % 108 === 0);
  assert.equal(gAll.positions.length - gItemsOnly.positions.length, 108);

  // buildTexturedBlockDrops emits only block drops (< 1000) with UV tileId & cornerBits
  const td = es.buildTexturedBlockDrops(w);
  assert.ok(td.positions instanceof Float32Array && td.positions.length === 72);
  assert.ok(td.uv instanceof Float32Array && td.uv.length === 48);
  assert.ok(td.colors instanceof Float32Array && td.colors.length === 72);
  assert.ok(td.light instanceof Float32Array && td.light.length === 96);
  assert.ok(td.indices instanceof Uint16Array && td.indices.length === 36);
  // Face 2 (+Y top of B.Grass) is tile 0, Face 0 (+X side of B.Grass) is tile 1, Face 3 (-Y bottom) is tile 2
  assert.equal(td.uv[0], 1);
  assert.equal(td.uv[2 * 8], 0);
  assert.equal(td.uv[3 * 8], 2);

  // R3.5 swim speed >= 3.3
  for (let x = 2; x <= 12; x++) {
    for (let z = 2; z <= 6; z++) {
      for (let y = 11; y <= 14; y++) w.set(x, y, z, B.Water);
    }
  }
  const swimmer = new Player();
  swimmer.pos = { x: 4.5, y: 12.0, z: 4.5 };
  swimmer.yaw = -Math.PI / 2; // +X
  swimmer.step(w, 0.1, new Set(['KeyW']));
  assert.ok(swimmer.vx >= 3.2, `基礎游速應提升至 ~3.3，實際 ${swimmer.vx}`);

  // R3.7 temperature clamp [0, 100] & warning/damage thresholds
  const physState = {
    mode: 'survival',
    survivalDifficulty: 'full',
    dead: false,
    health: 20,
    hunger: 20,
    temperature: 150,
    keys: new Set(),
    mouseHeld: false,
    equipment: { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null },
  };
  const rHot = stepPhysiology(physState, 3.0, 'desert', 1.0, true, 'pyroclasm');
  assert.ok(physState.temperature >= 0 && physState.temperature <= 100, `體溫應被夾限於 [0,100]，實際 ${physState.temperature}`);
  assert.equal(rHot.heatWarning, true);
  assert.equal(rHot.tempDmg, 1);

  physState.temperature = -50;
  physState.physAcc = 0;
  const rCold = stepPhysiology(physState, 3.0, 'taiga', 0.1, false, 'astral_rift');
  assert.ok(physState.temperature >= 0 && physState.temperature <= 100, `體溫應被夾限於 [0,100]，實際 ${physState.temperature}`);
  assert.equal(rCold.coldWarning, true);
  assert.equal(rCold.tempDmg, 1);

  // Normal range [20..80] triggers neither warning nor damage
  physState.temperature = 50;
  physState.physAcc = 2.9;
  const rOk = stepPhysiology(physState, 0.2, 'plains', 0.8, false, 'overworld');
  assert.equal(rOk.coldWarning, false);
  assert.equal(rOk.heatWarning, false);
  assert.equal(rOk.tempDmg, 0);
});

test('v3.0.1 EntitySystem.throwDrop：遠距拋擲、1.65s 拾取冷卻防秒吸回與防穿牆保護', () => {
  const { w } = flatWorld();
  const es = new EntitySystem();
  const inv = createInventory();
  const eye = { x: 4.5, y: 12.6, z: 4.5 };
  const dir = { x: 1, y: 0, z: 0 };

  assert.equal(es.throwDrop(w, B.Bricks, 2, eye, dir), true);
  assert.equal(es.drops.length, 1);
  assert.ok(es.drops[0].pickupDelay >= 1.5, `丟棄冷卻應 >= 1.5s，實際 ${es.drops[0].pickupDelay}`);

  // 玩家站在拋出原地，前 1.4s 內即使靠近也不可吸回
  const standPos = { x: 4.5, y: 11, z: 4.5 };
  for (let i = 0; i < 35; i++) es.step(w, 0.04, standPos, inv);
  assert.equal(es.drops.length, 1, '丟出後 1.4s 內不應被立即吸回');
  const dist = Math.hypot(es.drops[0].x - eye.x, es.drops[0].z - eye.z);
  assert.ok(dist >= 2.8, `拋擲落點應明顯拉開距離 (>=2.8 格)，實際 ${dist.toFixed(2)}`);

  // 前方緊貼實心牆時應回退至眼部位置避免穿牆
  w.set(5, 12, 4, B.Stone);
  const esWall = new EntitySystem();
  esWall.throwDrop(w, B.Sand, 1, eye, dir);
  assert.ok(esWall.drops[0].x < 5.0, `前方有牆時不可直接生成在牆內，實際 x=${esWall.drops[0].x}`);
});

