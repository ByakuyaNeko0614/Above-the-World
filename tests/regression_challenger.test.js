import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SIZE, HEIGHT, SEA, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import { Player } from '../src/physics.js';
import { findPath3D } from '../src/ai.js';

test('Regression: 所有 src/*.js ESM named imports 必須對應目標模組的實際匯出（修復 /src/index.html 載入崩潰）', () => {
  const srcDir = path.resolve('src');
  const files = fs.readdirSync(srcDir).filter(f => f.endsWith('.js'));
  const exportsByFile = new Map();
  for (const f of files) {
    const code = fs.readFileSync(path.join(srcDir, f), 'utf8');
    const exps = new Set();
    for (const m of code.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm)) {
      exps.add(m[1]);
    }
    exportsByFile.set(`./${f}`, exps);
  }

  const mismatches = [];
  for (const f of files) {
    const code = fs.readFileSync(path.join(srcDir, f), 'utf8');
    for (const m of code.matchAll(/^import\s*\{([^}]*)\}\s*from\s*['"](\.\/[^'"]+)['"]/gm)) {
      const target = m[2];
      const exps = exportsByFile.get(target);
      if (!exps) {
        mismatches.push({ file: f, target, error: 'missing_module' });
        continue;
      }
      for (const spec of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
        const orig = spec.split(/\s+as\s+/)[0].trim();
        if (!exps.has(orig)) {
          mismatches.push({ file: f, target, missingExport: orig });
        }
      }
    }
  }
  assert.deepEqual(mismatches, [], `發現無效 ESM 匯入：${JSON.stringify(mismatches)}`);
});

test('Regression: actions.js 可正常匯入且 survival 戰鬥受傷（applyDamage + sourcePos）不因缺少 getArmorStats 拋錯，且 grounded 玩家不誤判暴擊', async () => {
  const prevDoc = globalThis.document;
  globalThis.document = {
    getElementById: () => ({ hidden: true, textContent: '' }),
    pointerLockElement: null,
  };
  try {
    const { createActions } = await import('../src/actions.js');
    const { MobSystem } = await import('../src/entities.js');
    const mobSystem = new MobSystem();
    const p = new Player();
    p.pos = { x: 4.5, y: 65, z: 4.5 };
    p.grounded = true;
    p.vy = -1.0;

    const state = {
      mode: 'survival',
      dead: false,
      health: 20,
      worldDifficulty: 'normal',
      dodgeIframes: 0,
      sleeping: 0,
      selected: 1,
      inventory: Array(36).fill(null),
      hotbar: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      equipment: { head: null, chest: null, legs: null, feet: null, acc1: null, acc2: null },
      player: p,
      world: { activeDim: 'overworld' },
      keys: new Set(),
      mouseHeld: false,
      lastDamageAgo: 99,
      regenAcc: 0,
    };

    const actions = createActions(
      state,
      { language: 'en' },
      {
        audio: { playHurt() {}, playBlock() {}, playHit() {} },
        hud: { resetMining() {}, renderVitals() {}, renderHotbar() {}, show() {} },
        mobSystem,
        bossManager: { getActiveBoss: () => null },
      },
      { canvas: null, autosave() {} },
    );

    actions.applyDamage(4, 'mob', { x: 4.5, y: 65, z: 2.5 }, { combat: true });
    assert.ok(state.health < 20, `受傷後生命應下降，實際 health=${state.health}`);

    // Grounded player with negative vy must NOT trigger airborne jump-crit
    const targetMob = mobSystem.spawnMob('stag', { x: 4.5, y: 65, z: 2.5 });
    const hpBefore = targetMob.hp;
    actions.attackMelee();
    const dmgDealt = hpBefore - targetMob.hp;
    // Unarmed base damage is 2; crit would deal 3 (2 * 1.5)
    assert.equal(dmgDealt, 2, `著地狀態 (grounded=true) 近戰不應觸發跳躍暴擊，實際傷害=${dmgDealt}`);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('Regression (R1.1): 生存模式水中按 Space + 前進可躍上高於水面 1 格的河岸 (wy = SEA + 1, 頂面 SEA + 2)', () => {
  const w = new World(99);
  for (let dz = 0; dz <= 1; dz++) {
    for (let dx = 0; dx <= 1; dx++) {
      const blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          blocks[index(x, 0, z)] = B.Bedrock;
          for (let y = 1; y <= SEA - 4; y++) blocks[index(x, y, z)] = B.Stone;
        }
      }
      w.chunks.set(`${dx},${dz}`, { cx: dx, cz: dz, blocks });
    }
  }
  for (let z = 2; z <= 6; z++) {
    for (let x = 2; x <= 7; x++) {
      for (let y = SEA - 3; y <= SEA; y++) w.set(x, y, z, B.Water);
    }
    for (let x = 8; x <= 28; x++) {
      for (let y = SEA - 3; y <= SEA + 1; y++) w.set(x, y, z, B.Grass);
    }
  }

  const p = new Player();
  p.pos = { x: 6.5, y: SEA - 2.0, z: 4.5 };
  p.yaw = -Math.PI / 2; // facing +X toward bank at x=8 (top y = SEA + 2 = 66)
  const keys = new Set(['Space', 'KeyW']);
  for (let i = 0; i < 240; i++) {
    p.step(w, 1 / 60, keys);
  }
  assert.ok(p.pos.y >= SEA + 2 - 1e-4, `應成功躍上高於水面 1 格的河岸 (${SEA + 2})，實際 y=${p.pos.y}`);
  assert.ok(p.pos.x >= 8.0, `應踏上河岸 x>=8，實際 x=${p.pos.x}`);
});

test('Regression (Phase 19.2): findPath3D 遇到 NaN 座標時應安全回傳空陣列 [] 而不傳播 NaN 路徑點', () => {
  const w = { get: () => B.Air };
  const path = findPath3D(w, { x: NaN, y: 10, z: 0 }, { x: 5, y: 10, z: 0 });
  assert.deepEqual(path, []);
});
