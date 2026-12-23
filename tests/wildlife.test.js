import test from 'node:test';
import assert from 'node:assert/strict';
import { B, SEA, HEIGHT } from '../src/constants.js';
import { BLOCKS } from '../src/blocks.js';
import { BIRD_MIN_Y, BIRD_MAX_Y, blockParticleColor, ParticleSystem, WildlifeManager } from '../src/wildlife.js';

function assertValidGeometry(geom, expectNonEmpty = true) {
  assert.ok(geom && typeof geom === 'object');
  assert.ok(geom.positions instanceof Float32Array, 'positions 應為 Float32Array');
  assert.ok(geom.colors instanceof Float32Array, 'colors 應為 Float32Array');
  assert.equal(geom.positions.length, geom.colors.length, 'positions 與 colors 長度必須相等');
  assert.equal(geom.positions.length % 9, 0, '頂點陣列長度必須為 9 的倍數（三角形）');
  if (expectNonEmpty) {
    assert.ok(geom.positions.length > 0, '幾何資料不應為空');
  }
  for (let i = 0; i < geom.positions.length; i++) {
    assert.ok(Number.isFinite(geom.positions[i]), `positions[${i}] 應為有限數值`);
    assert.ok(Number.isFinite(geom.colors[i]), `colors[${i}] 應為有限數值`);
    assert.ok(geom.colors[i] >= 0 && geom.colors[i] <= 1, `colors[${i}] 應在 0..1 之間`);
  }
}

test('blockParticleColor 覆蓋所有方塊且值域為 0..1', () => {
  assert.ok(BLOCKS.length >= 77);
  for (const blk of BLOCKS) {
    const c = blockParticleColor(blk.id);
    assert.equal(c.length, 3, `方塊 ${blk.key} 應回傳 RGB 三元組`);
    for (const ch of c) {
      assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1, `方塊 ${blk.key} 色彩通道需在 0..1`);
    }
  }
  const grass = blockParticleColor(B.Grass);
  assert.ok(grass[1] > grass[0] && grass[1] > grass[2], '草地粒子應偏綠');
  const water = blockParticleColor(B.Water);
  assert.ok(water[2] > water[0], '水體粒子應偏藍');
  const cherry = blockParticleColor(B.CherryLeaves);
  assert.ok(cherry[0] > cherry[1] && cherry[2] > cherry[1], '櫻花葉粒子應偏粉紅');
  const glow = blockParticleColor(B.GlowCrystal);
  assert.ok(glow[1] > 0.8 && glow[2] > 0.8, '發光晶石粒子應明亮青綠');
  const fallback = blockParticleColor(999);
  assert.equal(fallback.length, 3);
});

test('ParticleSystem：spawnBreak 數量、重力、過期清除與 180 上限', () => {
  const ps = new ParticleSystem();

  ps.spawnBreak(4, 30, -2, B.Air);
  assert.equal(ps.count, 0, '空氣方塊不應產生粒子');

  ps.spawnBreak(4, 30, -2, B.Stone);
  assert.ok(ps.count >= 10 && ps.count <= 14, `單次破壞應產生 10–14 個粒子，實際 ${ps.count}`);

  const initialVys = ps.particles.map((p) => p.vy);
  ps.step(0.05);
  for (let i = 0; i < ps.particles.length; i++) {
    assert.ok(ps.particles[i].vy < initialVys[i], '重力應使粒子垂直速度下降');
  }

  const pos = [];
  const col = [];
  ps.appendGeometry(pos, col);
  assert.equal(pos.length, col.length);
  assert.equal(pos.length % 9, 0);
  assert.ok(pos.length > 0);

  // 推進足夠時間後粒子應全數過期消失
  for (let i = 0; i < 25; i++) ps.step(0.05);
  assert.equal(ps.count, 0, '超過生命週期後粒子應全部消失');
  const emptyPos = [];
  const emptyCol = [];
  ps.appendGeometry(emptyPos, emptyCol);
  assert.equal(emptyPos.length, 0);

  // 測試 180 粒子上限
  for (let i = 0; i < 25; i++) ps.spawnBreak(i, 40, 0, B.Bricks);
  assert.equal(ps.count, 180, '粒子總數上限應為 180');
});

test('ParticleSystem：spawnSplash 產生水花粒子並正常衰減', () => {
  const ps = new ParticleSystem();
  ps.spawnSplash(2.5, SEA, -3.5);
  assert.ok(ps.count >= 8 && ps.count <= 16, `濺水應產生多顆水滴粒子，實際 ${ps.count}`);
  for (const p of ps.particles) {
    assert.ok(p.color[2] >= p.color[0], '水滴顏色應偏向藍白色');
  }
  ps.step(0.2);
  assert.ok(ps.count > 0);
  ps.step(1.0);
  assert.equal(ps.count, 0);
});

test('WildlifeManager：於天空生成鳥群並於 BIRD_MIN_Y..BIRD_MAX_Y 振翅飛行', () => {
  assert.equal(BIRD_MIN_Y, SEA + 32);
  assert.equal(BIRD_MAX_Y, Math.min(HEIGHT - 28, SEA + 64));

  const airWorld = {
    get: (_x, y, _z) => (y <= 1 ? B.Bedrock : B.Air),
  };
  const wm = new WildlifeManager();
  const playerPos = { x: 0, y: SEA + 16, z: 0 };

  for (let i = 0; i < 8; i++) {
    wm.step(airWorld, 0.05, playerPos, 0.25 + i * 0.01);
  }

  const birds = wm.creatures.filter((c) => c.type === 'bird');
  assert.ok(birds.length > 0, '天空應生成鳥類');
  assert.ok(wm.creatures.length <= 12, '總生物數量不得超過 12');
  for (const b of birds) {
    assert.ok(
      b.y >= BIRD_MIN_Y && b.y <= BIRD_MAX_Y,
      `鳥類高度應維持在 ${BIRD_MIN_Y}..${BIRD_MAX_Y}，實際 ${b.y}`,
    );
  }

  const g1 = wm.buildGeometry();
  assertValidGeometry(g1, true);

  wm.step(airWorld, 0.08, playerPos, 0.30);
  const g2 = wm.buildGeometry();
  assertValidGeometry(g2, true);
  let moved = false;
  for (let i = 0; i < Math.min(g1.positions.length, g2.positions.length); i++) {
    if (Math.abs(g1.positions[i] - g2.positions[i]) > 1e-5) {
      moved = true;
      break;
    }
  }
  assert.ok(moved, '步進後鳥群飛行與拍翅頂點應更新');
});

test('WildlifeManager：水域中生成魚群且移動時永不離開 B.Water', () => {
  // 有限大小的深水池（x,z ∈ [-6, 5], y ∈ [SEA - 16, SEA - 1] 為水），外圍為石頭與空氣
  const minPoolY = SEA - 16;
  const poolWorld = {
    get: (x, y, z) => {
      if (y < SEA && y >= minPoolY && x >= -6 && x <= 5 && z >= -6 && z <= 5) {
        return B.Water;
      }
      return y < minPoolY ? B.Stone : B.Air;
    },
  };

  const wm = new WildlifeManager();
  const playerPos = { x: 0, y: SEA - 3, z: 0 };

  for (let step = 0; step < 120; step++) {
    wm.step(poolWorld, 0.1, playerPos, 0.25);
    assert.ok(wm.creatures.length <= 12, '生物總數不得超過 12');

    const fish = wm.creatures.filter((c) => c.type === 'fish');
    if (step >= 5) {
      assert.ok(fish.length > 0, '海洋水體內應生成魚群');
    }
    for (const f of fish) {
      assert.ok(f.y < SEA, `魚類應在海平面以下，實際 y=${f.y}`);
      const blk = poolWorld.get(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z));
      assert.equal(blk, B.Water, `魚類所在方塊必須是 B.Water，實際 (${f.x.toFixed(2)}, ${f.y.toFixed(2)}, ${f.z.toFixed(2)}) => ${blk}`);
    }
  }

  // 若魚所在方塊被填實，下次步進不應留下離水魚類
  const drainedWorld = { get: () => B.Stone };
  wm.step(drainedWorld, 0.05, playerPos, 0.25);
  assert.equal(wm.creatures.filter((c) => c.type === 'fish').length, 0, '水體消失時不應留下離水魚類');
});

test('WildlifeManager：buildGeometry 合併野生動物與粒子並支援 reset', () => {
  const oceanWorld = {
    get: (_x, y, _z) => (y < SEA ? B.Water : B.Air),
  };
  const wm = new WildlifeManager();
  const ps = new ParticleSystem();
  const playerPos = { x: 10, y: SEA + 2, z: -10 };

  for (let i = 0; i < 6; i++) {
    wm.step(oceanWorld, 0.05, playerPos, 0.25);
  }
  ps.spawnBreak(10, SEA, -10, B.Sand);
  ps.spawnSplash(10, SEA, -10);

  const onlyWildlife = wm.buildGeometry();
  const combined = wm.buildGeometry(ps);
  assertValidGeometry(onlyWildlife, true);
  assertValidGeometry(combined, true);
  assert.ok(combined.positions.length > onlyWildlife.positions.length, '傳入 ParticleSystem 應合併輸出粒子三角面');

  wm.reset();
  assert.equal(wm.creatures.length, 0, 'reset 後應清空生物');
  const empty = wm.buildGeometry();
  assertValidGeometry(empty, false);
  assert.equal(empty.positions.length, 0);
});

test('v3.0.1 ParticleSystem.spawnBurst 支援 4 種爆發樣式與數量上限保護', () => {
  const ps = new ParticleSystem(42);
  for (const style of ['radial', 'upward', 'ring', 'spiral']) {
    ps.clear();
    ps.spawnBurst(4, 66, 4, [[0.2, 0.9, 1.0], [1.0, 0.4, 0.2]], 16, style);
    assert.equal(ps.count, 16, `${style} 樣式應生成 16 顆粒子`);
    ps.step(0.1);
    assert.ok(ps.count > 0);
  }
  ps.spawnBurst(0, 66, 0, [[1, 1, 1]], 999, 'radial');
  assert.ok(ps.count <= ps.maxParticles, 'spawnBurst 不得突破粒子上限');
});
