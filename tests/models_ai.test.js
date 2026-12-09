import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { World } from '../src/world.js';
import {
  ANIM_STATES,
  RIG_PRESETS,
  createRig,
  sampleAnimationPose,
  computeBoneWorldMatrices,
  appendRigGeometry,
} from '../src/models.js';
import {
  findPath3D,
  computeFlockSteering,
  stepMobAI,
} from '../src/ai.js';

function flatAIWorld(floorY = 10) {
  const w = new World(404);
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

function mat3Det(m) {
  return (
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[1] * (m[4] * m[10] - m[6] * m[8]) +
    m[2] * (m[4] * m[9] - m[5] * m[8])
  );
}

test('Phase 19.1 models.js：9 組骨骼預設無環樹、9 狀態姿勢、右手正交矩陣 (det=+1) 與幾何批次生成', () => {
  const expectedRigs = [
    'humanoid', 'quadruped', 'frog', 'wing_quadruped',
    'avian', 'aquatic', 'golem', 'beetle', 'weaver',
  ];
  for (const id of expectedRigs) {
    assert.ok(RIG_PRESETS[id], `缺少 RIG_PRESETS.${id}`);
  }

  const states = Array.isArray(ANIM_STATES) ? ANIM_STATES : Object.values(ANIM_STATES);
  for (const s of ['idle', 'walk', 'run', 'jump', 'swim', 'attack', 'cast', 'sleep', 'glide']) {
    assert.ok(states.includes(s), `缺少 ANIM_STATES.${s}`);
  }

  const palette = {
    body: [0.4, 0.7, 0.6],
    head: [0.8, 0.85, 0.8],
    limb: [0.3, 0.5, 0.45],
    accent: [0.9, 0.7, 0.3],
    eye: [0.1, 0.1, 0.15],
  };

  for (const rigId of expectedRigs) {
    const rawPreset = RIG_PRESETS[rigId];
    const rig = Array.isArray(rawPreset?.bones) || rawPreset?.byId ? rawPreset : createRig(rawPreset);
    const bones = Array.isArray(rig) ? rig : (rig.bones || Object.values(rig));
    assert.ok(bones.length >= 2, `${rigId} 骨骼數量應 >= 2`);

    // Verify acyclic bone hierarchy
    const byId = new Map(bones.map(b => [b.id, b]));
    for (const b of bones) {
      const seen = new Set();
      let cur = b;
      while (cur && cur.parent) {
        assert.ok(!seen.has(cur.id), `${rigId} 骨骼 ${b.id} 存在循環父節點`);
        seen.add(cur.id);
        assert.ok(byId.has(cur.parent), `${rigId} 骨骼 ${cur.id} 缺少父節點 ${cur.parent}`);
        cur = byId.get(cur.parent);
      }
    }

    // Verify all animation states yield finite rotations & det=+1 matrices
    for (const st of states) {
      const pose = sampleAnimationPose(rigId, st, 0.75, 0.35, -0.2);
      assert.ok(pose && typeof pose === 'object');
      for (const rot of Object.values(pose)) {
        if (Array.isArray(rot)) {
          for (const v of rot) assert.ok(Number.isFinite(v), `${rigId}/${st} 旋轉值須有限`);
        }
      }

      const matsRaw = computeBoneWorldMatrices(rig, pose, { x: 2.5, y: 70, z: -3.5 }, 0.8, 1.0);
      const mats = matsRaw instanceof Map ? Object.fromEntries(matsRaw) : matsRaw;
      assert.ok(Object.keys(mats).length >= bones.length);
      for (const [boneId, m] of Object.entries(mats)) {
        assert.equal(m.length, 16, `${rigId}.${boneId} 應為 4×4 矩陣`);
        for (let k = 0; k < 16; k++) assert.ok(Number.isFinite(m[k]));
        const det = mat3Det(m);
        assert.ok(Math.abs(det - 1.0) < 1e-5, `${rigId}.${boneId} 行列式應為 +1，實際 ${det}`);
      }
    }

    // Verify geometry batching
    const poseWalk = sampleAnimationPose(rigId, 'walk', 0.4, 0, 0);
    const posArr = [];
    const colArr = [];
    appendRigGeometry(posArr, colArr, rig, poseWalk, { x: 0, y: 65, z: 0 }, 0.5, 1.0, palette, null);
    assert.equal(posArr.length, colArr.length);
    assert.ok(posArr.length > 0 && posArr.length % 18 === 0, `${rigId} 幾何頂點需為整數方盒（18 floats/face 或 9/tri）`);
    for (const c of colArr) {
      assert.ok(Number.isFinite(c) && c >= 0 && c <= 1.001, `${rigId} 顏色分量應在 [0..1]`);
    }

    // Hit-flash tint visibly shifts color output
    const tintPos = [];
    const tintCol = [];
    appendRigGeometry(tintPos, tintCol, rig, poseWalk, { x: 0, y: 65, z: 0 }, 0.5, 1.0, palette, [1.0, 0.15, 0.15]);
    assert.equal(tintPos.length, posArr.length);
    assert.notDeepEqual(tintCol.slice(0, 9), colArr.slice(0, 9), `${rigId} 受擊閃紅應改變頂點顏色`);
  }
});

test('Phase 19.2 ai.js：3D A* 踏階、避開熔岩/仙人掌/深淵、水棲/飛行尋路、群聚轉向與 AI 狀態機', () => {
  const normPt = (p) => (Array.isArray(p) ? { x: p[0], y: p[1], z: p[2] } : p);

  // 1) 1-block step-up
  const wStep = flatAIWorld(10);
  for (let z = 3; z <= 5; z++) {
    for (let x = 6; x <= 9; x++) wStep.set(x, 11, z, B.Stone);
  }
  const stepPath = findPath3D(wStep, { x: 4, y: 11, z: 4 }, { x: 8, y: 12, z: 4 }, { maxNodes: 160, stepUp: 1 });
  assert.ok(Array.isArray(stepPath) && stepPath.length >= 2, '應找到 1 格踏階路徑');
  const endStep = normPt(stepPath.at(-1));
  assert.equal(Math.floor(endStep.x), 8);
  assert.equal(Math.floor(endStep.y), 12);

  // 2) Avoid B.Lava and B.Cactus hazards
  const wHaz = flatAIWorld(10);
  for (let z = 4; z <= 6; z++) wHaz.set(6, 10, z, B.Lava);
  wHaz.set(5, 11, 3, B.Cactus);
  const hazPath = findPath3D(wHaz, { x: 4, y: 11, z: 5 }, { x: 8, y: 11, z: 5 }, { maxNodes: 200 });
  assert.ok(Array.isArray(hazPath) && hazPath.length >= 2, '應繞過熔岩與仙人掌到達目標');
  for (const raw of hazPath) {
    const pt = normPt(raw);
    const blkHere = wHaz.get(Math.floor(pt.x), Math.floor(pt.y), Math.floor(pt.z));
    const blkBelow = wHaz.get(Math.floor(pt.x), Math.floor(pt.y) - 1, Math.floor(pt.z));
    assert.notEqual(blkHere, B.Lava, '尋路不可踩進熔岩');
    assert.notEqual(blkBelow, B.Lava, '尋路不可踩在熔岩上');
    assert.notEqual(blkHere, B.Cactus, '尋路不可撞上仙人掌');
  }

  // 3) Avoid deep cliffs (drop > maxDrop) and route across bridge
  const wCliff = flatAIWorld(1);
  for (let z = 2; z <= 8; z++) {
    for (let x = 3; x <= 9; x++) {
      if (x === 6 && z >= 4) continue; // deep pit at x=6, z=4..8; bridge at z=2..3
      for (let y = 2; y <= 10; y++) wCliff.set(x, y, z, B.Stone);
    }
  }
  const cliffPath = findPath3D(wCliff, { x: 4, y: 11, z: 6 }, { x: 8, y: 11, z: 6 }, { maxNodes: 240, maxDrop: 3 });
  assert.ok(Array.isArray(cliffPath) && cliffPath.length >= 2, '應繞過深坑經由橋樑到達對岸');
  for (const raw of cliffPath) {
    const pt = normPt(raw);
    assert.ok(Math.floor(pt.y) >= 10, '繞路過程不得墜入深淵');
  }

  // 4) Aquatic & flying modes
  const wAqua = flatAIWorld(10);
  for (let z = 3; z <= 6; z++) {
    for (let x = 3; x <= 9; x++) {
      for (let y = 11; y <= 15; y++) wAqua.set(x, y, z, B.Water);
    }
  }
  const aquaPath = findPath3D(wAqua, { x: 4, y: 12, z: 4 }, { x: 8, y: 13, z: 4 }, { aquatic: true, maxNodes: 160 });
  assert.ok(Array.isArray(aquaPath) && aquaPath.length >= 2, '水棲尋路應在水中找到路徑');
  for (const raw of aquaPath) {
    const pt = normPt(raw);
    assert.equal(wAqua.get(Math.floor(pt.x), Math.floor(pt.y), Math.floor(pt.z)), B.Water);
  }

  const wFly = flatAIWorld(1);
  const flyPath = findPath3D(wFly, { x: 4, y: 15, z: 4 }, { x: 8, y: 17, z: 4 }, { flying: true, maxNodes: 160 });
  assert.ok(Array.isArray(flyPath) && flyPath.length >= 2, '飛行尋路應能跨越空洞');

  // 5) Flock steering: separation on close neighbor, cohesion on distant neighbor
  const sep = computeFlockSteering(
    { x: 5, y: 70, z: 5, vx: 0, vy: 0, vz: 0 },
    [{ x: 5.2, y: 70, z: 5, vx: 0, vy: 0, vz: 0 }],
    { separationDist: 2.0 },
  );
  assert.ok(sep.x < 0, `重疊鄰居應產生負 X 分離推力，實際 ${sep.x}`);

  const coh = computeFlockSteering(
    { x: 0, y: 70, z: 0, vx: 0, vy: 0, vz: 0 },
    [{ x: 6, y: 70, z: 0, vx: 1, vy: 0, vz: 0 }, { x: 8, y: 70, z: 0, vx: 1, vy: 0, vz: 0 }],
    { separationDist: 1.5, neighborDist: 12 },
  );
  assert.ok(coh.x > 0, `遠處群體應產生正 X 凝聚拉力，實際 ${coh.x}`);

  // 6) stepMobAI state transitions: idle -> pursue -> telegraph -> attack
  const wMob = flatAIWorld(10);
  const mob = {
    id: 1,
    type: 'crystal_golem',
    hostile: true,
    x: 4.5,
    y: 11,
    z: 4.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    hp: 30,
    maxHp: 30,
    state: 'idle',
    stateTimer: 0,
    telegraphProgress: 0,
    attackCooldown: 0,
    aggroRange: 16,
    attackRange: 2.2,
    speed: 3.2,
  };
  const playerCtx = {
    pos: { x: 9.5, y: 11, z: 4.5 },
    mode: 'survival',
    dead: false,
  };
  const seenStates = new Set();
  for (let i = 0; i < 120; i++) {
    stepMobAI(mob, wMob, playerCtx, 0.05, [mob]);
    seenStates.add(mob.state);
    if (mob.state === 'telegraph') {
      assert.ok(mob.telegraphProgress >= 0 && mob.telegraphProgress <= 1, 'telegraphProgress 須介於 [0, 1]');
    }
    assert.ok(Number.isFinite(mob.x) && Number.isFinite(mob.y) && Number.isFinite(mob.z));
  }
  assert.ok(seenStates.has('pursue') || seenStates.has('telegraph') || seenStates.has('attack'), `應進入追擊／預警／攻擊狀態，實際 ${[...seenStates]}`);
});
