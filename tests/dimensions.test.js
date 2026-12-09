import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, HEIGHT, B, index } from '../src/constants.js';
import { isSolid } from '../src/blocks.js';
import {
  DIMENSION_IDS,
  DIMENSIONS,
  getDimension,
  generateDimensionChunk,
  findSafeDimLanding,
} from '../src/dimensions.js';
import { World } from '../src/world.js';
import { Player } from '../src/physics.js';
import { Minimap } from '../src/minimap.js';
import { serialize, deserialize, SAVE_VERSION } from '../src/save.js';
import { seedOf } from '../src/noise.js';

function makeMockCanvas(width = 64, height = 64) {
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
    putImageData(img) {
      lastImage = img;
    },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText() {},
    fillRect() {},
  };
  return {
    width,
    height,
    getContext(kind) { return kind === '2d' ? ctx : null; },
    get lastImage() { return lastImage; },
  };
}

test('DIMENSIONS 註冊表屬性與種子鹽隔離正確', () => {
  assert.deepEqual(DIMENSION_IDS, ['overworld', 'aetheris', 'pyroclasm', 'astral_rift']);
  assert.equal(DIMENSIONS.aetheris.gravityScale, 0.55);
  assert.equal(DIMENSIONS.pyroclasm.height, 128);
  assert.equal(DIMENSIONS.pyroclasm.sea, 42);
  assert.equal(DIMENSIONS.pyroclasm.vaporizeWater, true);
  assert.equal(DIMENSIONS.astral_rift.gravityScale, 0.68);
  assert.equal(DIMENSIONS.astral_rift.hasSun, false);
  assert.equal(getDimension('unknown_realm').id, 'overworld');
});

test('四大維度區塊生成器決定性一致且各自具備核心地形／礦產／封頂規則', () => {
  const seed = seedOf('horizon-dim-check');

  // 1. 決定性一致
  for (const dimId of DIMENSION_IDS) {
    const a = generateDimensionChunk(dimId, 0, 0, seed);
    const b = generateDimensionChunk(dimId, 0, 0, seed);
    assert.deepEqual(a.blocks, b.blocks, `${dimId} (0,0) 應具完全決定性`);
  }

  // 2. Aetheris：y=0 無基岩、高空浮島含天穹青金草與天穹秘銀礦
  let aetherGrass = 0, aetherOre = 0, aetherBedrock0 = 0;
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const ch = generateDimensionChunk('aetheris', cx, cz, seed);
      for (let z = 0; z < SIZE; z++) {
        for (let x = 0; x < SIZE; x++) {
          if (ch.blocks[index(x, 0, z)] === B.Bedrock) aetherBedrock0++;
          for (let y = 1; y < HEIGHT; y++) {
            const b = ch.blocks[index(x, y, z)];
            if (b === B.AetherGrass) aetherGrass++;
            if (b === B.AetheriumOre) aetherOre++;
          }
        }
      }
    }
  }
  assert.equal(aetherBedrock0, 0, 'Aetheris y=0 不應有基岩地板');
  assert.ok(aetherGrass > 50, 'Aetheris 應生成大片天穹青金草');
  assert.ok(aetherOre > 0, 'Aetheris 應生成天穹秘銀礦');

  // 3. Pyroclasm：上下 y=0 與 y=127 皆為基岩封頂、含岩漿海與熾核炎鋼礦
  const pyro = generateDimensionChunk('pyroclasm', 0, 0, seed);
  let pyroLava = 0, pyroOre = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      assert.equal(pyro.blocks[index(x, 0, z)], B.Bedrock);
      assert.equal(pyro.blocks[index(x, 127, z)], B.Bedrock);
      for (let y = 1; y < 127; y++) {
        const b = pyro.blocks[index(x, y, z)];
        if (b === B.Lava) pyroLava++;
        if (b === B.PyriteOre) pyroOre++;
      }
    }
  }
  assert.ok(pyroLava > 100 || pyroOre > 0, 'Pyroclasm (0,0) 應含熔岩層與炎鋼礦');

  // 4. Astral Rift：星淵晶岩與星界耀石礦
  let astralStone = 0, astralOre = 0;
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const ch = generateDimensionChunk('astral_rift', cx, cz, seed);
      for (let i = 0; i < ch.blocks.length; i++) {
        if (ch.blocks[i] === B.AstralStone) astralStone++;
        if (ch.blocks[i] === B.AstraliteOre) astralOre++;
      }
    }
  }
  assert.ok(astralStone > 100, 'Astral Rift 應生成星淵晶岩浮島');
  assert.ok(astralOre > 0, 'Astral Rift 應生成星界耀石礦');
});

test('World.get 對 y<0 依維度區分空洞跌落與基岩阻擋', () => {
  const w = new World(seedOf('void-check'));
  w.setDimension('aetheris');
  assert.equal(w.get(0, -1, 0), B.Air);
  assert.equal(w.get(5, -20, 5), B.Air);

  w.setDimension('astral_rift');
  assert.equal(w.get(0, -1, 0), B.Air);

  w.setDimension('overworld');
  assert.equal(w.get(0, -1, 0), B.Bedrock);

  w.setDimension('pyroclasm');
  assert.equal(w.get(0, -1, 0), B.Bedrock);
});

test('findSafeDimLanding 保證非液體堅固落腳點並為異界配置回程星門', () => {
  const w = new World(seedOf('landing-test'));

  for (const dimId of DIMENSION_IDS) {
    w.setDimension(dimId);
    const land = findSafeDimLanding(w, dimId, 500, -500);
    const gx = Math.floor(land.x), gz = Math.floor(land.z), gy = Math.floor(land.y);
    const below = w.get(gx, gy - 1, gz);
    assert.ok(isSolid(below), `${dimId} 落腳下方必須為實心方塊`);
    assert.notEqual(below, B.Lava);
    assert.notEqual(below, B.Water);
    assert.equal(w.get(gx, gy, gz), B.Air);
    assert.equal(w.get(gx, gy + 1, gz), B.Air);

    if (dimId !== 'overworld') {
      let portalFound = false;
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          for (let dy = -1; dy <= 2; dy++) {
            if (w.get(gx + dx, gy + dy, gz + dz) === B.DimensionPortal) portalFound = true;
          }
        }
      }
      assert.ok(portalFound, `${dimId} 安全落點旁應備有回程 DimensionPortal`);
    }
  }
});

test('Player.step 低重力倍率（Aetheris 0.55g）可跳得明顯高於主世界（1.0g）', () => {
  const mkFlat = () => {
    const w = new World(99);
    w.load(0, 0);
    w.chunks.get('0,0').blocks.fill(B.Air);
    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) w.set(x, 20, z, B.Stone);
    }
    return w;
  };
  const jumpPeak = (gravityScale) => {
    const w = mkFlat();
    const p = new Player();
    p.pos = { x: 8.5, y: 21, z: 8.5 };
    p.grounded = true;
    let peak = p.pos.y;
    for (let i = 0; i < 60; i++) {
      const keys = i < 3 ? new Set(['Space']) : new Set();
      p.step(w, 0.025, keys, { gravityScale });
      if (p.pos.y > peak) peak = p.pos.y;
    }
    return peak - 21;
  };

  const normalJump = jumpPeak(1.0);
  const lowGravJump = jumpPeak(0.55);
  assert.ok(lowGravJump > normalJump * 1.45, `0.55g 跳高 (${lowGravJump.toFixed(2)}) 應明顯大於 1.0g (${normalJump.toFixed(2)})`);
});

test('Minimap 在熾核地淵採切面掃描而非頂層基岩，並僅繪製當前維度地標', () => {
  const w = new World(seedOf('minimap-pyro'));
  w.setDimension('pyroclasm');
  w.load(0, 0);
  // 確保 (8,y,8) 具明顯岩漿海供區別：y=127 Bedrock、y=115 PyroStone 頂蓋、y=50 Air、y=42 Lava
  for (let y = 96; y < 127; y++) w.set(8, y, 8, B.PyroStone);
  for (let y = 43; y < 96; y++) w.set(8, y, 8, B.Air);
  w.set(8, 42, 8, B.Lava);

  const canvas = makeMockCanvas(64, 64);
  const mm = new Minimap(canvas, 0);
  const ops = [];
  const origArc = canvas.getContext('2d').arc;
  canvas.getContext('2d').arc = (...args) => ops.push(args);

  const waypoints = [
    { id: 'wp_ow', name: 'Overworld', x: 8, y: 70, z: 14, color: '#8ad8ff', dim: 'overworld' },
    { id: 'wp_py', name: 'Forge', x: 10, y: 50, z: 12, color: '#ff8a4c', dim: 'pyroclasm' },
  ];
  mm.render(w, { pos: { x: 8.5, y: 45, z: 8.5 }, yaw: 0 }, waypoints, true);

  // 玩家點於圖中心 (8,8)：若略過天花板成功採到 Lava，R 通道應顯著高於 B 通道
  const data = canvas.lastImage.data;
  const cx = 32, cy = 32;
  const idx = (cy * 64 + cx) * 4;
  assert.ok(data[idx] > data[idx + 2] + 60, `Pyroclasm 中心應描繪岩漿暖橘色 (RGB=${data[idx]},${data[idx + 1]},${data[idx + 2]})`);
  // 僅顯示屬於 pyroclasm 的 1 枚地標（arc 只畫 1 次）
  assert.equal(ops.length, 1);
  assert.equal(origArc.length >= 0, true);
});

test('多維度存檔（save.js + World.fromSave）四界編輯與 activeDim 隔離保存', () => {
  const w = new World(seedOf('save-dim-test'));
  w.setDimension('overworld');
  w.load(0, 0);
  w.set(2, 90, 2, B.Stone);

  w.setDimension('pyroclasm');
  w.load(0, 0);
  w.set(3, 55, 3, B.PyriteOre);

  w.setDimension('astral_rift');
  w.load(0, 0);
  w.set(4, 92, 4, B.AstraliteOre);

  const raw = serialize({
    id: 'w_multi',
    name: '多維世界',
    seed: w.seed,
    world: w,
    player: { x: 4.5, y: 95, z: 4.5 },
    waypoints: [
      { id: 'wp1', name: 'Sky', x: 1, y: 90, z: 1, color: '#8ad8ff', dim: 'aetheris' },
      { id: 'wp2', name: 'Rift', x: 4, y: 92, z: 4, color: '#c4a4ff', dim: 'astral_rift' },
    ],
  });

  const parsed = deserialize(raw);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.version, SAVE_VERSION);
  assert.equal(parsed.data.activeDim, 'astral_rift');
  assert.equal(parsed.data.waypoints.length, 2);

  const w2 = World.fromSave(parsed.data);
  assert.equal(w2.activeDim, 'astral_rift');
  w2.load(0, 0);
  assert.equal(w2.get(4, 92, 4), B.AstraliteOre);

  w2.setDimension('pyroclasm');
  w2.load(0, 0);
  assert.equal(w2.get(3, 55, 3), B.PyriteOre);

  w2.setDimension('overworld');
  w2.load(0, 0);
  assert.equal(w2.get(2, 90, 2), B.Stone);
});

test('R3.1 異界寶箱大幅減量且各維度具備豐富地貌特徵並保持決定性', () => {
  const seed = seedOf('atw-r31-enrich');
  const dims = ['aetheris', 'pyroclasm', 'astral_rift'];
  const counts = {};
  const blocksSeen = {
    aetheris: new Set(),
    pyroclasm: new Set(),
    astral_rift: new Set(),
  };

  for (const dimId of dims) {
    let chestChunks = 0;
    for (let cz = 0; cz < 10; cz++) {
      for (let cx = 0; cx < 10; cx++) {
        const ch = generateDimensionChunk(dimId, cx, cz, seed);
        if (ch.chests && ch.chests.length > 0) chestChunks++;
        for (let i = 0; i < ch.blocks.length; i++) {
          if (ch.blocks[i] !== B.Air) blocksSeen[dimId].add(ch.blocks[i]);
        }
      }
    }
    counts[dimId] = chestChunks;
    assert.ok(chestChunks <= 3, `${dimId} 100 區塊內寶箱區塊應 <= 3（已減量），實際 ${chestChunks}`);
  }

  // Enriched features present across sampled region
  assert.ok(
    blocksSeen.aetheris.has(B.SkyBlossom) || blocksSeen.aetheris.has(B.WildFlower),
    'Aetheris 應包含雲穹星花／野花草甸點綴',
  );
  assert.ok(
    blocksSeen.pyroclasm.has(B.HotSpring) || blocksSeen.pyroclasm.has(B.Obsidian),
    'Pyroclasm 應包含溫泉壁龕或黑曜石地形橋樑',
  );
  assert.ok(
    blocksSeen.astral_rift.has(B.AstralCrystalBlock) || blocksSeen.astral_rift.has(B.MyceliumGrass) || blocksSeen.astral_rift.has(B.StarShroomCap),
    'Astral Rift 應包含星淵晶柱／星螢菌毯生態',
  );
});
