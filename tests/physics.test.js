import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, SEA, B, index } from '../src/constants.js';
import { seedOf, generateRandomSeed } from '../src/noise.js';
import { World } from '../src/world.js';
import { Player, WIDTH, BODY, collides, ray, overlaps } from '../src/physics.js';

function flatWorld(floorY = 10) {
  const w = new World(1);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          blocks[index(x, 0, z)] = B.Bedrock;
          for (let y = 1; y <= floorY; y++) blocks[index(x, y, z)] = B.Stone;
        }
      }
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks });
    }
  }
  return w;
}

test('collides 與 overlaps 判斷實心／空氣／水', () => {
  const w = flatWorld(10);
  assert.equal(collides(w, { x: 4.5, y: 11, z: 4.5 }), false);
  assert.equal(collides(w, { x: 4.5, y: 10.5, z: 4.5 }), true);

  w.set(6, 12, 6, B.Water);
  assert.equal(collides(w, { x: 6.5, y: 11, z: 6.5 }), false, '水不阻擋碰撞');

  assert.equal(overlaps({ x: 4.5, y: 11, z: 4.5 }, 4, 11, 4), true);
  assert.equal(overlaps({ x: 4.5, y: 11, z: 4.5 }, 8, 11, 8), false);
});

test('ray 命中方塊、忽略水體並遵守最大距離', () => {
  const w = flatWorld(10);
  w.set(2, 12, 0, B.Water);
  w.set(4, 12, 0, B.Wood);

  const hit = ray(w, { x: 0.5, y: 12.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 6);
  assert.ok(hit);
  assert.equal(hit.x, 4);
  assert.equal(hit.y, 12);
  assert.equal(hit.z, 0);
  assert.equal(hit.block, B.Wood);
  assert.deepEqual(hit.prev, { x: 3, y: 12, z: 0 });

  const miss = ray(w, { x: 0.5, y: 12.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 2);
  assert.equal(miss, null);
});

test('Player 從空中落下後 grounded === true，水中按 Space 上浮', () => {
  const w = flatWorld(10);
  const p = new Player();
  p.pos = { x: 4.5, y: 20, z: 4.5 };
  const none = new Set();
  for (let i = 0; i < 400; i++) p.step(w, 1 / 120, none);
  assert.equal(p.grounded, true);
  assert.ok(Math.abs(p.pos.y - 11) < 1e-4, `預期落地 y=11，實際 ${p.pos.y}`);

  // 水池上浮
  for (let y = 11; y <= 16; y++) w.set(8, y, 8, B.Water);
  p.pos = { x: 8.5, y: 11.5, z: 8.5 };
  p.vy = 0;
  const swim = new Set(['Space']);
  for (let i = 0; i < 60; i++) p.step(w, 1 / 120, swim);
  assert.ok(p.pos.y > 11.5 && p.vy > 0, '水中按 Space 應上浮');
});

test('R1.1 水中躍上岸邊 (SEA + 1) 與水下沉降／潛水／上浮速度', () => {
  // 1) Submerged in B.Water holding Space + forward near a 1-block shoreline ledge (SEA + 1)
  const w = flatWorld(SEA - 2);
  for (let z = 2; z <= 6; z++) {
    for (let x = 4; x <= 8; x++) {
      w.set(x, SEA - 1, z, B.Water);
      w.set(x, SEA, z, B.Water);
    }
    for (let x = 9; x <= 24; x++) {
      w.set(x, SEA - 1, z, B.Stone);
      w.set(x, SEA, z, B.Stone);
    }
  }
  const p = new Player();
  p.pos = { x: 8.3, y: SEA - 0.5, z: 4.5 };
  p.yaw = -Math.PI / 2; // facing +X toward bank x=9
  const swimForward = new Set(['Space', 'KeyW']);
  for (let i = 0; i < 180; i++) {
    p.step(w, 1 / 60, swimForward);
  }
  assert.ok(p.pos.y >= SEA + 1 - 1e-4, `應成功躍上岸邊 SEA+1 (${SEA + 1})，實際 y=${p.pos.y}`);
  assert.ok(p.pos.x >= 9.0, `應跨上岸邊方塊 x>=9，實際 x=${p.pos.x}`);

  // 2) Underwater sink, dive (KeyC), and swim-up speeds in deep pool
  const pw = flatWorld(10);
  for (let z = 4; z <= 8; z++) {
    for (let x = 4; x <= 8; x++) {
      for (let y = 11; y <= 18; y++) pw.set(x, y, z, B.Water);
    }
  }
  const idleP = new Player();
  idleP.pos = { x: 6.5, y: 15, z: 6.5 };
  for (let i = 0; i < 60; i++) idleP.step(pw, 1 / 60, new Set());
  assert.ok(idleP.vy < -1.5 && idleP.vy >= -2.65, `水中靜止緩沉速度異常: ${idleP.vy}`);

  const diveP = new Player();
  diveP.pos = { x: 6.5, y: 16, z: 6.5 };
  const diveKeys = new Set(['KeyC']);
  for (let i = 0; i < 60; i++) diveP.step(pw, 1 / 60, diveKeys);
  assert.ok(diveP.vy < idleP.vy && diveP.vy >= -4.85, `水中按 C 下潛應比靜止更快: dive=${diveP.vy}, idle=${idleP.vy}`);

  const upP = new Player();
  upP.pos = { x: 6.5, y: 12, z: 6.5 };
  const upKeys = new Set(['Space']);
  for (let i = 0; i < 30; i++) upP.step(pw, 1 / 60, upKeys);
  assert.ok(upP.vy > 3.3 && upP.vy <= 4.45, `深水按 Space 上浮應達較高上限: ${upP.vy}`);
});

test('R1.8 精確掃掠 AABB、對角滑牆、半磚踏階無微落、蹲伏與純腳部防墜落保護', () => {
  // 1) Exact swept AABB stops cleanly at walls without clipping/wobble
  const w = flatWorld(10);
  w.set(6, 11, 4, B.Stone);
  w.set(6, 12, 4, B.Stone);
  const p = new Player();
  p.pos = { x: 5.0, y: 11, z: 4.5 };
  p.grounded = true;
  p.yaw = -Math.PI / 2; // +X
  for (let i = 0; i < 60; i++) p.step(w, 1 / 60, new Set(['KeyW']));
  assert.equal(collides(w, p.pos), false, '貼牆不可穿模');
  assert.ok(p.pos.x <= 6 - WIDTH + 1e-5 && p.pos.x >= 6 - WIDTH - 0.005, `應精確停在牆面 6-WIDTH，實際 ${p.pos.x}`);
  const stoppedX = p.pos.x;
  for (let i = 0; i < 10; i++) p.step(w, 1 / 60, new Set(['KeyW']));
  assert.ok(Math.abs(p.pos.x - stoppedX) < 1e-6, '持續推牆不可產生抖動');

  // 2) Smooth corner sliding when moving diagonally past a pillar
  const wc = flatWorld(10);
  wc.set(6, 11, 6, B.Stone);
  wc.set(6, 12, 6, B.Stone);
  const pc = new Player();
  pc.pos = { x: 5.4, y: 11, z: 5.2 };
  pc.grounded = true;
  pc.yaw = -Math.PI / 4; // diagonal +X, +Z
  for (let i = 0; i < 60; i++) pc.step(wc, 1 / 60, new Set(['KeyW']));
  assert.equal(collides(wc, pc.pos), false);
  assert.ok(pc.pos.z > 6.2 || pc.pos.x > 6.2, `對角貼柱應平滑沿邊滑過，實際 (${pc.pos.x}, ${pc.pos.z})`);

  // 3) Step-up <= 0.55 slabs without micro-drop
  const ws = flatWorld(10);
  for (let x = 6; x <= 12; x++) {
    ws.set(x, 11, 4, x % 2 === 0 ? B.WoodSlab : B.StoneSlab);
  }
  const ps = new Player();
  ps.pos = { x: 5.3, y: 11, z: 4.5 };
  ps.grounded = true;
  ps.yaw = -Math.PI / 2;
  let steppedUp = false;
  let microDropAfterStep = false;
  for (let i = 0; i < 60; i++) {
    ps.step(ws, 1 / 60, new Set(['KeyW']));
    if (ps.pos.y >= 11.49) steppedUp = true;
    else if (steppedUp && ps.pos.y < 11.499) microDropAfterStep = true;
  }
  assert.equal(steppedUp, true, '應自動踏上 0.5 高半磚');
  assert.equal(microDropAfterStep, false, '踏上 <= 0.55 半磚後不可出現微落抖動');
  assert.ok(ps.pos.x > 6.5, `應持續走過半磚平台，實際 x=${ps.pos.x}`);

  // 4) Crouch lowers height to 1.45, fits under 1.5-block overhang, retains crouching until BODY=1.72 clears
  const wo = flatWorld(10);
  // Top-half slab at y=12 -> box bottom at 12.5 -> 1.5-block headroom above y=11
  for (let x = 6; x <= 7; x++) {
    wo.set(x, 12, 4, B.WoodSlab);
    wo.setMeta(x, 12, 4, 1);
  }
  const po = new Player();
  po.pos = { x: 5.2, y: 11, z: 4.5 };
  po.grounded = true;
  po.yaw = -Math.PI / 2;
  for (let i = 0; i < 45; i++) po.step(wo, 1 / 60, new Set(['KeyC', 'KeyW']));
  assert.equal(po.crouching, true);
  assert.ok(po.pos.x > 6.0 && po.pos.x < 7.8, `蹲伏應能進入 1.5 格高矮縫，實際 x=${po.pos.x}`);

  // Release KeyC while still under the 1.5-block overhang -> must remain crouching
  for (let i = 0; i < 10; i++) po.step(wo, 1 / 60, new Set());
  assert.equal(po.crouching, true, '頭頂仍受 1.5 格限高遮擋時，鬆開蹲伏鍵應維持 crouching');

  // Walk out past overhang -> once headroom BODY=1.72 clears, crouching turns false
  for (let i = 0; i < 60; i++) po.step(wo, 1 / 60, new Set(['KeyW']));
  assert.ok(po.pos.x > 8.4);
  assert.equal(po.crouching, false, '離開矮縫、頭頂有 BODY=1.72 空間後應自動起身');

  // ControlLeft also activates crouching
  po.step(wo, 1 / 60, new Set(['ControlLeft']));
  assert.equal(po.crouching, true, 'ControlLeft 應可觸發蹲伏');

  // 5) Feet-only ledge protection prevents walking off cliffs even beside a torso-height wall
  const wl = flatWorld(1);
  for (let x = 2; x <= 4; x++) {
    for (let z = 3; z <= 5; z++) {
      for (let y = 2; y <= 10; y++) wl.set(x, y, z, B.Stone);
    }
  }
  // Place torso-height wall at (5, 12, 4) right over the drop-off!
  wl.set(5, 12, 4, B.Stone);
  const pl = new Player();
  pl.pos = { x: 4.5, y: 11, z: 4.5 };
  pl.grounded = true;
  pl.yaw = -Math.PI / 2; // +X toward cliff edge x=5
  for (let i = 0; i < 80; i++) pl.step(wl, 1 / 60, new Set(['KeyC', 'KeyW']));
  assert.equal(pl.crouching, true);
  assert.equal(pl.grounded, true, '蹲伏遇到懸崖時應保持著地不墜落');
  assert.ok(pl.pos.y >= 11 - 1e-4, `即使懸崖旁有半身高度牆壁，純腳部防墜落保護仍不可讓玩家摔下，實際 y=${pl.pos.y}`);
  assert.ok(pl.pos.x < 5.0 + WIDTH, `蹲伏應停在懸崖邊緣內，實際 x=${pl.pos.x}`);
});

test('R1.6 旁觀模式 noclip 自由穿牆飛行', () => {
  const w = flatWorld(10);
  // Build a solid 3-block thick stone wall at x = 6..8, y = 11..15, z = 3..6
  for (let x = 6; x <= 8; x++) {
    for (let y = 11; y <= 15; y++) {
      for (let z = 3; z <= 6; z++) w.set(x, y, z, B.Stone);
    }
  }
  const p = new Player();
  p.pos = { x: 4.5, y: 12, z: 4.5 };
  p.yaw = -Math.PI / 2; // +X through stone wall
  for (let i = 0; i < 40; i++) {
    p.step(w, 1 / 60, new Set(['KeyW']), { noclip: true });
  }
  assert.equal(p.flying, true, 'noclip 旁觀模式應啟用飛行狀態');
  assert.ok(p.pos.x > 9.0, `noclip 應無阻礙穿過實心石牆，實際 x=${p.pos.x}`);
});

test('R1.9 generateRandomSeed 產生非固定隨機字串，且 seedOf("horizon-08") 維持決定性', () => {
  const samples = new Set();
  for (let i = 0; i < 12; i++) {
    const s = generateRandomSeed();
    assert.equal(typeof s, 'string');
    assert.ok(s.length >= 4, `種子碼長度應足夠：${s}`);
    assert.notEqual(s, 'horizon-08');
    samples.add(s);
  }
  assert.ok(samples.size >= 8, '連續呼叫 generateRandomSeed 應產生不同隨機種子');
  assert.equal(seedOf('horizon-08'), seedOf('horizon-08'));
  assert.equal(seedOf('horizon-08'), 2660099567);
});
