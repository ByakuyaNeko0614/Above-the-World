import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, SEA, B, index } from '../src/constants.js';
import { BLOCKS } from '../src/blocks.js';
import { World } from '../src/world.js';
import {
  MAX_WAYPOINTS,
  WAYPOINT_COLORS,
  normalizeWaypoints,
  addWaypoint,
  removeWaypoint,
  waypointBearing,
} from '../src/waypoints.js';
import { blockMapColor, Minimap, MAP_ZOOM_SPANS } from '../src/minimap.js';
import { bundle } from '../tools/build.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function makeMockCanvas(width = 128, height = 128) {
  const ops = [];
  let lastImage = null;
  const ctx = {
    font: '',
    textAlign: '',
    textBaseline: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(img, x, y) {
      lastImage = img;
      ops.push({ op: 'putImageData', x, y });
    },
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    translate(x, y) { ops.push({ op: 'translate', x, y }); },
    rotate(a) { ops.push({ op: 'rotate', a }); },
    beginPath() { ops.push({ op: 'beginPath' }); },
    moveTo(x, y) { ops.push({ op: 'moveTo', x, y }); },
    lineTo(x, y) { ops.push({ op: 'lineTo', x, y }); },
    closePath() { ops.push({ op: 'closePath' }); },
    arc(x, y, r, s, e) { ops.push({ op: 'arc', x, y, r, s, e }); },
    fill() { ops.push({ op: 'fill', fillStyle: this.fillStyle }); },
    stroke() { ops.push({ op: 'stroke', strokeStyle: this.strokeStyle }); },
    fillText(t, x, y) { ops.push({ op: 'fillText', t, x, y }); },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h }); },
  };
  return {
    width,
    height,
    getContext(kind) { return kind === '2d' ? ctx : null; },
    get ops() { return ops; },
    get lastImage() { return lastImage; },
    clearOps() { ops.length = 0; },
  };
}

test('blockMapColor 覆蓋所有 36+ 種方塊且符合視覺語意', () => {
  assert.ok(BLOCKS.length >= 77);
  for (const blk of BLOCKS) {
    const rgb = blockMapColor(blk.id);
    assert.equal(rgb.length, 3, `方塊 ${blk.key} 應回傳 RGB 三元組`);
    for (const ch of rgb) {
      assert.ok(Number.isInteger(ch) && ch >= 0 && ch <= 255, `方塊 ${blk.key} 色階超界: ${ch}`);
    }
  }

  // 回傳新陣列複本，避免外部修改污染查表
  const a = blockMapColor(B.Grass);
  a[0] = 0;
  assert.notEqual(blockMapColor(B.Grass)[0], 0);

  // 關鍵方塊色調檢查
  const water = blockMapColor(B.Water);
  assert.ok(water[2] > water[0] && water[2] > water[1] && water[2] >= 180, `水應為鮮明藍色: ${water}`);

  const ice = blockMapColor(B.Ice);
  assert.ok(ice[2] >= 200 && ice[1] >= 180 && ice[0] >= 120, `冰應為淺青色: ${ice}`);

  const snow = blockMapColor(B.Snow);
  assert.ok(snow[0] >= 220 && snow[1] >= 220 && snow[2] >= 220, `雪應為雪白色: ${snow}`);

  const grass = blockMapColor(B.Grass);
  assert.ok(grass[1] > grass[0] && grass[1] > grass[2], `草地應偏綠: ${grass}`);

  const sand = blockMapColor(B.Sand);
  assert.ok(sand[0] > 180 && sand[1] > 160 && sand[2] < 170, `沙子應偏暖沙黃: ${sand}`);

  const cherry = blockMapColor(B.CherryLeaves);
  assert.ok(cherry[0] >= 220 && cherry[2] >= 170 && cherry[0] > cherry[1], `櫻花葉應為粉紅色: ${cherry}`);

  const terracotta = blockMapColor(B.Terracotta);
  assert.ok(terracotta[0] > 160 && terracotta[1] < 130 && terracotta[2] < 100, `陶瓦應為暖磚橘: ${terracotta}`);

  const deepslate = blockMapColor(B.DeepSlate);
  assert.ok(deepslate[0] < 90 && deepslate[1] < 90 && deepslate[2] < 95 && deepslate[2] >= deepslate[0], `深板岩應為深灰藍: ${deepslate}`);

  const glow = blockMapColor(B.GlowCrystal);
  assert.ok(glow[1] >= 200 && glow[2] >= 190 && glow[0] < glow[2], `發光晶石應為亮青綠: ${glow}`);

  const savanna = blockMapColor(B.SavannaGrass);
  assert.ok(savanna[0] >= 150 && savanna[1] >= 145 && savanna[2] < 100, `莽原草地應為暖黃綠: ${savanna}`);

  // 異常 ID 不會拋錯且回傳合法 RGB
  for (const bad of [-1, 999, NaN, undefined, null]) {
    const fallback = blockMapColor(bad);
    assert.equal(fallback.length, 3);
  }
});

test('normalizeWaypoints 過濾壞資料、補預設並限制 MAX_WAYPOINTS', () => {
  assert.deepEqual(normalizeWaypoints(null), []);
  assert.deepEqual(normalizeWaypoints('bad'), []);
  assert.deepEqual(normalizeWaypoints({}), []);

  const raw = [
    null,
    { name: '壞座標', x: NaN, y: 10, z: 5 },
    { name: '缺Z', x: 10, y: 20 },
    { id: 'dup', name: '  營地  ', x: 12.5, y: 38, z: -7.5, color: '#8ad8ff' },
    { id: 'dup', name: '', x: -4, z: 9, color: 'not-a-color' },
  ];
  const norm = normalizeWaypoints(raw);
  assert.equal(norm.length, 2);
  assert.deepEqual(norm[0], {
    id: 'dup',
    name: '營地',
    x: 12.5,
    y: 38,
    z: -7.5,
    color: '#8ad8ff',
  });
  assert.notEqual(norm[1].id, 'dup', '重複 id 應自動補發唯一值');
  assert.ok(norm[1].name.length > 0);
  assert.equal(norm[1].y, 0);
  assert.ok(WAYPOINT_COLORS.includes(norm[1].color));

  // roundtrip 一致
  assert.deepEqual(normalizeWaypoints(norm), norm);

  // 超過 MAX_WAYPOINTS 會截斷至 32
  const many = Array.from({ length: MAX_WAYPOINTS + 10 }, (_, i) => ({
    id: `w_${i}`,
    name: `P${i}`,
    x: i * 10,
    y: 40,
    z: -i * 5,
    color: WAYPOINT_COLORS[i % WAYPOINT_COLORS.length],
  }));
  assert.equal(normalizeWaypoints(many).length, MAX_WAYPOINTS);
});

test('addWaypoint 上限 MAX_WAYPOINTS 與 removeWaypoint 增刪測試', () => {
  let list = [];
  list = addWaypoint(list, { name: '出生點', x: 0.5, y: 36, z: 0.5 });
  assert.equal(list.length, 1);
  assert.equal(list[0].color, WAYPOINT_COLORS[0]);

  list = addWaypoint(list, { name: '海岸', x: 40, y: 33, z: -25, color: '#ff8f8f' });
  assert.equal(list.length, 2);
  assert.notEqual(list[0].id, list[1].id);

  // 無效新增不改變列表
  const before = list;
  const ignored = addWaypoint(list, { name: '無效', x: Infinity, z: 0 });
  assert.equal(ignored.length, 2);
  assert.equal(before.length, 2);

  // 填滿至 MAX_WAYPOINTS
  while (list.length < MAX_WAYPOINTS) {
    list = addWaypoint(list, { name: `點 ${list.length}`, x: list.length, y: 40, z: 0 });
  }
  assert.equal(list.length, MAX_WAYPOINTS);

  // 第 33 筆應被上限擋下
  const capped = addWaypoint(list, { name: '超限', x: 999, y: 40, z: 999 });
  assert.equal(capped.length, MAX_WAYPOINTS);
  assert.equal(capped.some(w => w.name === '超限'), false);

  // removeWaypoint 依 id 移除且不修改原陣列
  const targetId = list[1].id;
  const removed = removeWaypoint(list, targetId);
  assert.equal(list.length, MAX_WAYPOINTS);
  assert.equal(removed.length, MAX_WAYPOINTS - 1);
  assert.equal(removed.some(w => w.id === targetId), false);
});

test('waypointBearing 距離與相對方位角計算（前向 (-sin(yaw), -cos(yaw))）', () => {
  const eps = 1e-6;

  // yaw = 0 -> 面朝北 (-Z)
  const ahead = waypointBearing(0, 0, 0, { x: 0, z: -10 });
  assert.ok(Math.abs(ahead.dist - 10) < eps);
  assert.ok(Math.abs(ahead.relAngle) < eps, `正前方應為 0，實際 ${ahead.relAngle}`);

  const right = waypointBearing(0, 0, 0, { x: 10, z: 0 });
  assert.ok(Math.abs(right.dist - 10) < eps);
  assert.ok(Math.abs(right.relAngle - Math.PI / 2) < eps, `右側應為 +π/2，實際 ${right.relAngle}`);

  const left = waypointBearing(0, 0, 0, { x: -10, z: 0 });
  assert.ok(Math.abs(left.dist - 10) < eps);
  assert.ok(Math.abs(left.relAngle + Math.PI / 2) < eps, `左側應為 -π/2，實際 ${left.relAngle}`);

  const behind = waypointBearing(0, 0, 0, { x: 0, z: 10 });
  assert.ok(Math.abs(behind.dist - 10) < eps);
  assert.ok(Math.abs(Math.abs(behind.relAngle) - Math.PI) < eps, `正後方應為 ±π，實際 ${behind.relAngle}`);

  // yaw = -π/2 -> 面朝東 (+X)
  const eastAhead = waypointBearing(10, 5, -Math.PI / 2, { x: 20, z: 5 });
  assert.ok(Math.abs(eastAhead.dist - 10) < eps);
  assert.ok(Math.abs(eastAhead.relAngle) < eps);

  const eastRight = waypointBearing(10, 5, -Math.PI / 2, { x: 10, z: 15 });
  assert.ok(Math.abs(eastRight.relAngle - Math.PI / 2) < eps);

  // yaw = π -> 面朝南 (+Z)
  const southAhead = waypointBearing(0, 0, Math.PI, { x: 0, z: 15 });
  assert.ok(Math.abs(southAhead.dist - 15) < eps);
  assert.ok(Math.abs(southAhead.relAngle) < eps);

  const southRight = waypointBearing(0, 0, Math.PI, { x: -15, z: 0 });
  assert.ok(Math.abs(southRight.relAngle - Math.PI / 2) < eps);

  // 斜向距離與原點退化
  const diag = waypointBearing(0, 0, 0, { x: 3, z: -4 });
  assert.ok(Math.abs(diag.dist - 5) < eps);
  assert.deepEqual(waypointBearing(5, 5, 1.2, { x: 5, z: 5 }), { dist: 0, relAngle: 0 });
});

test('Minimap 在 canvas 為 null 時不拋錯，且支援地形高程、路標夾限與節流', (t) => {
  let fakeNow = 1000;
  t.mock.method(performance, 'now', () => fakeNow);

  const nullMap = new Minimap(null);
  assert.equal(nullMap.render(null, null, null), false);
  assert.equal(nullMap.render(null, null, [], true), false);

  const world = new World(1);
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (x < 8) {
        const floor = x < 4 ? SEA - 18 : SEA - 2;
        for (let y = 0; y <= SEA; y++) blocks[index(x, y, z)] = y <= floor ? B.Sand : B.Water;
      } else {
        const top = x >= 12 ? SEA + 20 : SEA + 2;
        for (let y = 0; y <= top; y++) blocks[index(x, y, z)] = y === top ? B.Grass : B.Stone;
      }
    }
  }
  world.chunks.set('0,0', { cx: 0, cz: 0, blocks });

  const canvas = makeMockCanvas(128, 128);
  const minimap = new Minimap(canvas, 200);
  const player = { pos: { x: 8.5, y: SEA + 4, z: 8.5 }, yaw: -Math.PI / 4 };
  const wps = [
    { id: 'near', name: '近點', x: 14.5, y: SEA + 4, z: 4.5, color: '#c8e6a4' },
    { id: 'far', name: '遠點', x: 400.5, y: SEA + 8, z: 8.5, color: '#ff8f8f' },
  ];

  // 首次渲染應立即執行
  assert.equal(minimap.render(world, player, wps, false), true);
  assert.ok(canvas.lastImage);

  // 未滿 200ms 應被節流擋下
  fakeNow = 1150;
  canvas.clearOps();
  assert.equal(minimap.render(world, player, wps, false), false);
  assert.equal(canvas.ops.length, 0);

  // 超過 200ms 應自動允許重新繪製
  fakeNow = 1205;
  assert.equal(minimap.render(world, player, wps, false), true);
  assert.ok(canvas.ops.some(o => o.op === 'putImageData'));

  // force = true 應無視節流強制重繪
  canvas.clearOps();
  assert.equal(minimap.render(world, player, wps, true), true);
  assert.ok(canvas.ops.some(o => o.op === 'putImageData'));

  // reset() 後應可立即重繪
  minimap.reset();
  canvas.clearOps();
  assert.equal(minimap.render(world, player, wps, false), true);

  // 驗證地形上淺水（x=6 -> gx=30 -> px=60）比深水（x=2 -> gx=26 -> px=52）亮、草地高處比低處亮
  const img = canvas.lastImage.data;
  const deepWaterIdx = (64 * 128 + 52) * 4;
  const shallowWaterIdx = (64 * 128 + 60) * 4;
  assert.ok(img[deepWaterIdx + 2] > img[deepWaterIdx] && img[deepWaterIdx + 2] > 170, '地形水像素應呈藍色');
  assert.ok(img[shallowWaterIdx + 2] > img[deepWaterIdx + 2], '淺灘水域應比深海亮');
  const lowGrassIdx = (64 * 128 + 68) * 4; // x=10
  const highGrassIdx = (64 * 128 + 76) * 4; // x=14 (y=48)
  assert.ok(img[highGrassIdx + 1] > img[lowGrassIdx + 1], '較高地形草地應較亮');

  // 驗證有繪製遠端路標夾限（translate 到邊緣）與玩家中心箭頭（translate(64,64), rotate(-yaw)）
  const translates = canvas.ops.filter(o => o.op === 'translate');
  assert.ok(translates.some(t => t.x === 64 && t.y === 64));
  for (const tPos of translates) {
    assert.ok(Math.hypot(tPos.x - 64, tPos.y - 64) <= 64, `標記點不應超出畫布半徑: (${tPos.x}, ${tPos.y})`);
  }
  const rotates = canvas.ops.filter(o => o.op === 'rotate');
  assert.ok(rotates.some(r => Math.abs(r.a - (-player.yaw)) < 1e-6));
});

test('waypoints.js 與 minimap.js 符合打包器（§3.1）規則', () => {
  const srcRoot = join(process.cwd(), 'src');
  const { js, order } = bundle('entry.js', (f) => {
    if (f === 'entry.js') {
      return "import { addWaypoint } from './waypoints.js';\nimport { Minimap } from './minimap.js';\nexport const ok = [addWaypoint, Minimap];\n";
    }
    return readFileSync(join(srcRoot, f), 'utf8');
  });
  assert.ok(order.includes('waypoints.js'));
  assert.ok(order.includes('minimap.js'));
  assert.ok(!/^\s*(import|export)\s/m.test(js));
});

test('v3.0.1 Minimap 支援多段縮放（scanBlocks）、平移中心、格線標籤與 Boss 標記', () => {
  assert.ok(MAP_ZOOM_SPANS.includes(128) && MAP_ZOOM_SPANS.includes(256));
  const world = new World(7);
  const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y <= SEA + 1; y++) blocks[index(x, y, z)] = y === SEA + 1 ? B.Grass : B.Stone;
    }
  }
  world.chunks.set('0,0', { cx: 0, cz: 0, blocks });

  const canvas = makeMockCanvas(256, 256);
  const mm = new Minimap(canvas, 0);
  const player = { pos: { x: 8, y: SEA + 2, z: 8 }, yaw: 0 };
  const ok = mm.render(world, player, [{ id: 'wp1', name: '營地', x: 20, y: SEA + 2, z: -10, color: '#86fae8' }], true, {
    scanBlocks: 192,
    centerX: 20,
    centerZ: -10,
    showLabels: true,
    boss: { id: 'sylvan_heartwarden', name: '古林樹心巨像', x: 40, y: SEA + 2, z: 25, dim: 'overworld', dead: false },
    bossLabel: '古林樹心巨像',
  });
  assert.equal(ok, true);
  const texts = canvas.ops.filter(o => o.op === 'fillText').map(o => o.t);
  assert.ok(texts.includes('N') && texts.includes('S') && texts.includes('E') && texts.includes('W'), '放大地圖應顯示四方位');
  assert.ok(texts.includes('營地'), '放大地圖應顯示地標名稱');
  assert.ok(texts.includes('古林樹心巨像'), '放大地圖應顯示 Boss 標籤');
});
