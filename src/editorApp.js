// Above the World — AI 地圖工坊前端應用（WebGL 2 3D 預覽、2D 切片編輯器、AI 協作、一鍵匯入遊玩）
import { HEIGHT, B } from './constants.js';
import { BLOCKS, blockOf, blockTile } from './blocks.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { summaryOf } from './save.js';
import { createWorldStorage } from './storage.js';
import { extractJsonFromText, compileBlueprint, buildAiSystemPrompt } from './mapBlueprint.js';
import { MAP_PRESETS, getPresetById, composeBlueprintFromPrompt } from './mapPresets.js';

const $ = (id) => document.getElementById(id);

const API_STORAGE_KEY = 'atw.editor.api.v1';

const BOSS_LABELS = Object.freeze({
  crystal_monarch: '結晶君王',
  abyssal_leviathan: '深淵利維坦',
  obsidian_colossus: '黑曜巨像',
  ignis_forge_lord: '熾焰鍛主',
  aether_archon: '天穹執政官',
  astral_weaver: '星淵織夢者',
  sylvan_heartwarden: '森心守衛',
});

const STAMPS = Object.freeze([
  { id: 'house', label: '🏠 房屋', enLabel: '🏠 House', op: { op: 'house', x: 0, y: 0, z: 14, w: 9, d: 7, stories: 2, floorH: 4, wall: 'Planks', trim: 'Log', foundation: 'Cobblestone', roof: 'WoodStairs', roofStyle: 'gable', facing: 'south', furnished: true } },
  { id: 'pagoda', label: '🏯 寶塔', enLabel: '🏯 Pagoda', op: { op: 'pagoda', x: 0, y: 0, z: 0, tiers: 4, radius: 6, wall: 'AetherStone', pillar: 'CherryLog', roof: 'ObsidianBrick', accent: 'AmberBlock' } },
  { id: 'tower', label: '🗼 圓塔', enLabel: '🗼 Tower', op: { op: 'tower', x: 18, y: 0, z: 0, radius: 4, height: 16, wall: 'AetherStone', trim: 'BasaltPillar', roof: 'ObsidianBrick', glow: 'SeaLanternBlock', roofStyle: 'spire' } },
  { id: 'bridge', label: '🌉 拱橋', enLabel: '🌉 Bridge', op: { op: 'bridge', x1: -12, y1: 1, z1: 10, x2: 12, y2: 1, z2: 10, width: 3, archHeight: 3, deck: 'StoneSlab', arch: 'BasaltHex', rail: 'WoodFence', pierDepth: 4 } },
  { id: 'castle_wall', label: '🏰 城牆', enLabel: '🏰 Wall', op: { op: 'castle_wall', x1: -16, y: 0, z1: -16, x2: 16, z2: -16, height: 7, thickness: 3, wall: 'BasaltHex', trim: 'AetherStone', gate: true } },
  { id: 'island', label: '🏝 浮島', enLabel: '🏝 Island', op: { op: 'island', x: 24, y: 4, z: 0, rx: 9, rz: 9, depth: 9, clearH: 12, top: 'AetherGrass', body: 'AetherStone', crystals: true } },
  { id: 'tree', label: '🌸 櫻花樹', enLabel: '🌸 Sakura Tree', op: { op: 'tree', x: 10, y: 1, z: 8, species: 'cherry', lanterns: true } },
  { id: 'portal_plaza', label: '🌀 星門廣場', enLabel: '🌀 Portal Plaza', op: { op: 'portal_plaza', x: 0, y: 0, z: 18, radius: 7, floor: 'AetherStone', trim: 'BasaltHex', pillar: 'BasaltPillar', glow: 'SeaLanternBlock', center: 'portal' } },
  { id: 'boss_altar', label: '👑 首領星壇', enLabel: '👑 Boss Altar', op: { op: 'boss_altar', x: 0, y: 1, z: -28, bossId: 'crystal_monarch', pedestal: true, ring: true, ringRadius: 4, base: 'ObsidianBrick', pillar: 'BasaltPillar', glow: 'SeaLanternBlock' } },
  { id: 'dungeon_room', label: '🏛 地下城廳室', enLabel: '🏛 Dungeon Room', op: { op: 'dungeon_room', x: 0, y: 0, z: -18, w: 19, h: 9, d: 17, wall: 'DeepSlate', floor: 'BasaltHex', ceiling: 'ObsidianBrick', pillar: 'BasaltPillar', trim: 'SeaLanternBlock', archDoors: ['n', 's', 'e', 'w'], doorW: 5, doorH: 4, lights: true } },
  { id: 'corridor', label: '🕳 拱頂長廊', enLabel: '🕳 Corridor', op: { op: 'corridor', x1: 0, y1: 0, z1: 0, x2: 0, y2: 0, z2: -18, width: 5, height: 6, wall: 'DeepSlate', floor: 'BasaltHex', ceiling: 'ObsidianBrick', trim: 'BasaltPillar', archEvery: 5, lights: true } },
  { id: 'gatehouse', label: '🚪 城堡門樓', enLabel: '🚪 Gatehouse', op: { op: 'gatehouse', x: 0, y: 0, z: 24, w: 19, h: 16, d: 11, gateW: 5, gateH: 6, wall: 'GildedMarble', trim: 'CarvedRunestone', roof: 'ObsidianGildedBrick', facing: 'south', portcullis: true } },
  { id: 'cathedral_hall', label: '⛪ 穹頂聖殿大廳', enLabel: '⛪ Cathedral', op: { op: 'cathedral_hall', x: 0, y: 0, z: -18, w: 31, h: 18, d: 41, wall: 'GildedMarble', pillar: 'GildedPillar', floor: 'MosaicFloor', carpet: 'RoyalCrimsonCarpet', roof: 'ObsidianGildedBrick', archDoors: ['s'], throneDais: true } },
  { id: 'fortress_keep', label: '🏯 皇冠主堡要塞', enLabel: '🏯 Keep', op: { op: 'fortress_keep', x: 0, y: 0, z: -26, w: 29, h: 24, d: 29, wall: 'GildedMarble', trim: 'CarvedRunestone', roof: 'ObsidianGildedBrick', library: true } },
  { id: 'grand_staircase', label: '🪜 御用大階梯', enLabel: '🪜 Grand Stairs', op: { op: 'grand_staircase', x1: 0, y1: 0, z1: 16, x2: 0, y2: 6, z2: 4, width: 7, block: 'GildedMarble', carpet: 'RoyalCrimsonCarpet', pillar: 'GildedPillar' } },
  { id: 'courtyard_fountain', label: '⛲ 皇家噴泉廣場', enLabel: '⛲ Fountain', op: { op: 'courtyard_fountain', x: 0, y: 0, z: 14, radius: 8, floor: 'MosaicFloor', trim: 'GildedMarble' } },
  { id: 'chest', label: '📦 寶箱', enLabel: '📦 Chest', op: { op: 'chest', x: 4, y: 1, z: 4, loot: [['StarCoin', 20], ['Diamond', 4], ['Lantern', 6]] } },
  { id: 'sign', label: '🪧 告示牌', enLabel: '🪧 Sign', op: { op: 'sign', x: 2, y: 1, z: 6, lines: ['歡迎來到此地', 'AI Map Studio', '', ''] } },
]);

const DIM_SKY = Object.freeze({
  overworld: { bgTop: [0.10, 0.24, 0.34], bgBot: [0.32, 0.50, 0.58] },
  aetheris: { bgTop: [0.18, 0.38, 0.52], bgBot: [0.58, 0.78, 0.84] },
  pyroclasm: { bgTop: [0.22, 0.08, 0.06], bgBot: [0.46, 0.17, 0.08] },
  astral_rift: { bgTop: [0.07, 0.05, 0.16], bgBot: [0.22, 0.14, 0.36] },
});

function blockHex(id) {
  const tile = blockTile(id, 2);
  const rgb = DEFAULT_TILES_RGB[tile] || [140, 150, 155];
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function blockRgb01(id, face = 2) {
  const tile = blockTile(id, face);
  const rgb = DEFAULT_TILES_RGB[tile] || [140, 150, 155];
  return [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
}

// 簡單 4x4 矩陣工具（純 JS，零依賴）
function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

function mat4Persp(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const o = new Float32Array(16);
  o[0] = f / aspect;
  o[5] = f;
  o[10] = (far + near) * nf;
  o[11] = -1;
  o[14] = 2 * far * near * nf;
  return o;
}

function mat4LookAt(eye, target) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx;
  let xl = Math.hypot(xx, xy, xz);
  if (xl < 1e-4) { xx = 1; xy = 0; xz = 0; xl = 1; }
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const o = new Float32Array(16);
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
  o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
  o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  o[15] = 1;
  return o;
}

const CUBE_FACES = [
  // [dx,dy,dz, faceIdx, shade, [[x,y,z]...]]
  [1, 0, 0, 0, 0.86, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
  [-1, 0, 0, 1, 0.78, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
  [0, 1, 0, 2, 1.00, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [0, -1, 0, 3, 0.56, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  [0, 0, 1, 4, 0.92, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [0, 0, -1, 5, 0.72, [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
];

function createStudioRenderer(canvas3d, badgeEl) {
  let gl = null;
  let prog = null;
  let posBuf = null;
  let colBuf = null;
  let lineBuf = null;
  let lineColBuf = null;
  let triCount = 0;
  let lineCount = 0;
  let opaqueTriCount = 0;
  let uMvp = null;
  let uFogColor = null;
  let uFogDist = null;
  let use2dFallback = false;
  let ctx2d = null;
  let fallbackCanvas = null;
  let cachedCells = [];
  let cachedBounds = null;
  let cachedSpawn = null;
  let cachedDim = 'aetheris';

  try {
    gl = canvas3d.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('no webgl2');
    const vsSrc = `#version 300 es
      in vec3 aPos;
      in vec4 aCol;
      uniform mat4 uMvp;
      out vec4 vCol;
      out float vDist;
      void main() {
        vec4 p = uMvp * vec4(aPos, 1.0);
        gl_Position = p;
        vCol = aCol;
        vDist = length(p.xyz);
      }`;
    const fsSrc = `#version 300 es
      precision mediump float;
      in vec4 vCol;
      in float vDist;
      uniform vec3 uFogColor;
      uniform float uFogDist;
      out vec4 outCol;
      void main() {
        float f = clamp((vDist - uFogDist * 0.45) / max(1.0, uFogDist * 0.85), 0.0, 0.85);
        vec3 c = mix(vCol.rgb, uFogColor, f);
        outCol = vec4(c, vCol.a);
      }`;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    uMvp = gl.getUniformLocation(prog, 'uMvp');
    uFogColor = gl.getUniformLocation(prog, 'uFogColor');
    uFogDist = gl.getUniformLocation(prog, 'uFogDist');
    posBuf = gl.createBuffer();
    colBuf = gl.createBuffer();
    lineBuf = gl.createBuffer();
    lineColBuf = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (badgeEl) badgeEl.textContent = 'WebGL 2';
  } catch {
    use2dFallback = true;
    const hadGl = Boolean(gl);
    gl = null;
    prog = null;
    ctx2d = hadGl ? null : canvas3d.getContext('2d');
    if (!ctx2d && canvas3d.parentElement) {
      fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
      canvas3d.parentElement.appendChild(fallbackCanvas);
      ctx2d = fallbackCanvas.getContext('2d');
    }
    if (badgeEl) badgeEl.textContent = '2D Iso Fallback';
  }

  function rebuild(canvasData, maxSliceY, spawn, dimId, bossIds = []) {
    cachedDim = dimId || 'aetheris';
    cachedSpawn = spawn || null;
    if (!canvasData) {
      triCount = 0;
      opaqueTriCount = 0;
      lineCount = 0;
      cachedCells = [];
      return;
    }
    const bnds = canvasData.bounds;
    cachedBounds = bnds;

    if (use2dFallback) {
      const arr = [];
      canvasData.forEach((x, y, z, b) => {
        if (b !== B.Air && y <= maxSliceY) arr.push([x, y, z, b]);
      });
      cachedCells = arr;
      return;
    }

    const pos = [];
    const col = [];
    const tPos = [];
    const tCol = [];
    const isTrans = (b) => {
      const r = blockOf(b).render;
      return r === 'liquid' || r === 'translucent' || b === B.Glass;
    };
    const isOpaqueSolid = (x, y, z) => {
      if (y > maxSliceY) return false;
      const c = canvasData.get(x, y, z);
      if (!c || c.b === B.Air) return false;
      return blockOf(c.b).render === 'opaque';
    };

    canvasData.forEach((x, y, z, b) => {
      if (b === B.Air || y > maxSliceY) return;
      const info = blockOf(b);
      const trans = isTrans(b);
      const em = info.emit ? 0.25 : 0;
      const alpha = b === B.Glass ? 0.42 : (info.render === 'liquid' || info.render === 'translucent') ? 0.72 : 1.0;
      const dstP = trans ? tPos : pos;
      const dstC = trans ? tCol : col;

      for (let f = 0; f < 6; f++) {
        const [dx, dy, dz, fIdx, shade, quad] = CUBE_FACES[f];
        const nx = x + dx, ny = y + dy, nz = z + dz;
        if (!trans && isOpaqueSolid(nx, ny, nz)) continue;
        if (trans) {
          const nb = canvasData.get(nx, ny, nz);
          if (nb && nb.b === b && ny <= maxSliceY) continue;
        }
        const rgb = blockRgb01(b, fIdx);
        const r = Math.min(1, rgb[0] * shade + em);
        const g = Math.min(1, rgb[1] * shade + em);
        const bl = Math.min(1, rgb[2] * shade + em);
        // 兩三角形 CCW
        const idxs = [0, 1, 2, 0, 2, 3];
        for (const vi of idxs) {
          const q = quad[vi];
          dstP.push(x + q[0], y + q[1], z + q[2]);
          dstC.push(r, g, bl, alpha);
        }
      }
    });

    const allP = new Float32Array(pos.length + tPos.length);
    allP.set(pos, 0);
    allP.set(tPos, pos.length);
    const allC = new Float32Array(col.length + tCol.length);
    allC.set(col, 0);
    allC.set(tCol, col.length);
    opaqueTriCount = pos.length / 3;
    triCount = allP.length / 3;

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, allP, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
    gl.bufferData(gl.ARRAY_BUFFER, allC, gl.STATIC_DRAW);

    // 地面參考格線、重生光柱與首領祭壇緋紅信標
    const lp = [];
    const lc = [];
    const gy = Math.max(1, bnds.minY > 0 ? Math.min(bnds.maxY, Math.round((bnds.minY + bnds.maxY) * 0.45)) : 64);
    const span = Math.max(32, Math.ceil(Math.max(bnds.width || 32, bnds.depth || 32) / 2) + 8);
    const cx = Math.round((bnds.minX + bnds.maxX) / 2) || 0;
    const cz = Math.round((bnds.minZ + bnds.maxZ) / 2) || 0;
    for (let i = -span; i <= span; i += 4) {
      lp.push(cx + i, gy, cz - span, cx + i, gy, cz + span);
      lc.push(0.52, 0.96, 0.90, 0.14, 0.52, 0.96, 0.90, 0.14);
      lp.push(cx - span, gy, cz + i, cx + span, gy, cz + i);
      lc.push(0.52, 0.96, 0.90, 0.14, 0.52, 0.96, 0.90, 0.14);
    }
    if (spawn) {
      lp.push(spawn.x, spawn.y, spawn.z, spawn.x, spawn.y + 18, spawn.z);
      lc.push(0.98, 0.85, 0.48, 0.95, 0.52, 0.98, 0.92, 0.95);
    }
    if (Array.isArray(bossIds)) {
      for (const b of bossIds) {
        const bx = b.x + 0.5, by = b.y, bz = b.z + 0.5;
        const topY = by + 26;
        lp.push(bx, by, bz, bx, topY, bz);
        lc.push(1.0, 0.22, 0.48, 0.95, 0.95, 0.45, 1.0, 0.95);
        lp.push(bx - 1.5, topY - 1.5, bz, bx + 1.5, topY + 1.5, bz);
        lc.push(1.0, 0.22, 0.48, 0.95, 0.95, 0.45, 1.0, 0.95);
        lp.push(bx, topY - 1.5, bz - 1.5, bx, topY + 1.5, bz + 1.5);
        lc.push(1.0, 0.22, 0.48, 0.95, 0.95, 0.45, 1.0, 0.95);
      }
    }
    lineCount = lp.length / 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lp), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineColBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lc), gl.STATIC_DRAW);
  }

  function render(cam) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(canvas3d.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas3d.clientHeight * dpr));
    if (canvas3d.width !== w || canvas3d.height !== h) {
      canvas3d.width = w;
      canvas3d.height = h;
    }

    if (use2dFallback) {
      if (fallbackCanvas) {
        fallbackCanvas.hidden = canvas3d.hidden;
        if (fallbackCanvas.width !== w || fallbackCanvas.height !== h) {
          fallbackCanvas.width = w;
          fallbackCanvas.height = h;
        }
      }
      if (!ctx2d) return;
      ctx2d.fillStyle = '#091416';
      ctx2d.fillRect(0, 0, w, h);
      const scale = Math.max(2, Math.min(12, 340 / Math.max(12, cam.dist)));
      const cos = Math.cos(cam.yaw), sin = Math.sin(cam.yaw);
      const proj = cachedCells.map(([x, y, z, b]) => {
        const dx = x - cam.target[0], dy = y - cam.target[1], dz = z - cam.target[2];
        const rx = dx * cos - dz * sin;
        const rz = dx * sin + dz * cos;
        return { sx: w * 0.5 + rx * scale, sy: h * 0.52 + (rz * 0.5 - dy * 0.82) * scale, depth: rz + dy * 0.1, b };
      }).sort((a, b) => a.depth - b.depth);
      for (const p of proj) {
        ctx2d.fillStyle = blockHex(p.b);
        ctx2d.fillRect(p.sx, p.sy, scale + 0.8, scale + 0.8);
      }
      return;
    }

    const sky = DIM_SKY[cachedDim] || DIM_SKY.overworld;
    gl.viewport(0, 0, w, h);
    gl.clearColor(sky.bgTop[0], sky.bgTop[1], sky.bgTop[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const eye = [
      cam.target[0] + Math.cos(cam.pitch) * Math.sin(cam.yaw) * cam.dist,
      cam.target[1] + Math.sin(cam.pitch) * cam.dist,
      cam.target[2] + Math.cos(cam.pitch) * Math.cos(cam.yaw) * cam.dist,
    ];
    const mvp = mat4Mul(mat4Persp(Math.PI / 4, w / h, 0.5, 420), mat4LookAt(eye, cam.target));
    gl.useProgram(prog);
    gl.uniformMatrix4fv(uMvp, false, mvp);
    gl.uniform3fv(uFogColor, sky.bgBot);
    gl.uniform1f(uFogDist, Math.max(140, cam.dist * 2.5));

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aCol = gl.getAttribLocation(prog, 'aCol');
    gl.enableVertexAttribArray(aPos);
    gl.enableVertexAttribArray(aCol);

    if (lineCount > 0) {
      gl.depthMask(true);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineColBuf);
      gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, lineCount);
    }

    if (triCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
      gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, 0, 0);
      if (opaqueTriCount > 0) {
        gl.depthMask(true);
        gl.drawArrays(gl.TRIANGLES, 0, opaqueTriCount);
      }
      if (triCount > opaqueTriCount) {
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, opaqueTriCount, triCount - opaqueTriCount);
        gl.depthMask(true);
      }
    }
  }

  return { rebuild, render, isFallback: use2dFallback };
}

function initStudio() {
  const storage = createWorldStorage();
  const state = {
    lang: 'zh-Hant',
    presetId: MAP_PRESETS[0].id,
    presetFilter: 'all',
    bossType: 'crystal_monarch',
    blueprint: structuredClone(MAP_PRESETS[0].blueprint),
    compiled: null,
    viewMode: '3d',
    sliceY: 90,
    maxSliceY: 190,
    selectedBlock: B.AetherStone,
    tool: 'paint',
    ghost: true,
    undoStack: [],
    redoStack: [],
    cam: { yaw: 0.72, pitch: 0.52, dist: 76, target: [0, 90, 0] },
    slicePan: { x: 0, z: 0, cellSize: 12 },
    hover: null,
    rectStart: null,
  };

  const view3d = $('view3d');
  const view2d = $('view2d');
  const ctx2dSlice = view2d.getContext('2d');
  const renderer3d = createStudioRenderer(view3d, $('rendererBadge'));

  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  function pushUndo() {
    state.undoStack.push(JSON.stringify(state.blueprint));
    if (state.undoStack.length > 35) state.undoStack.shift();
    state.redoStack.length = 0;
  }

  function focusCameraToBounds(resetAngle = false) {
    const bnds = state.compiled?.canvas?.bounds;
    if (!bnds || bnds.width === 0) return;
    state.cam.target = [
      (bnds.minX + bnds.maxX) * 0.5,
      (bnds.minY + bnds.maxY) * 0.48,
      (bnds.minZ + bnds.maxZ) * 0.5,
    ];
    state.slicePan.x = Math.round(state.cam.target[0]);
    state.slicePan.z = Math.round(state.cam.target[2]);
    const span = Math.max(bnds.width, bnds.height, bnds.depth, 24);
    state.cam.dist = Math.max(26, Math.min(220, span * 1.35));
    if (resetAngle) {
      state.cam.yaw = 0.72;
      state.cam.pitch = 0.52;
    }
  }

  function render2dSlice() {
    if (state.viewMode !== '2d') return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(view2d.clientWidth * dpr));
    const h = Math.max(1, Math.floor(view2d.clientHeight * dpr));
    if (view2d.width !== w || view2d.height !== h) {
      view2d.width = w;
      view2d.height = h;
    }
    const c = ctx2dSlice;
    c.fillStyle = '#071214';
    c.fillRect(0, 0, w, h);

    const cs = state.slicePan.cellSize * dpr;
    const halfCols = Math.ceil(w / cs / 2) + 1;
    const halfRows = Math.ceil(h / cs / 2) + 1;
    const ox = Math.round(state.slicePan.x);
    const oz = Math.round(state.slicePan.z);
    const canvasData = state.compiled?.canvas;
    const y = state.sliceY;

    for (let dz = -halfRows; dz <= halfRows; dz++) {
      for (let dx = -halfCols; dx <= halfCols; dx++) {
        const wx = ox + dx;
        const wz = oz + dz;
        const sx = w * 0.5 + (dx - 0.5) * cs;
        const sy = h * 0.5 + (dz - 0.5) * cs;
        if (canvasData) {
          if (state.ghost) {
            const below = canvasData.get(wx, y - 1, wz);
            if (below && below.b !== B.Air) {
              c.globalAlpha = 0.30;
              c.fillStyle = blockHex(below.b);
              c.fillRect(sx, sy, cs, cs);
              c.globalAlpha = 1;
            }
          }
          const cell = canvasData.get(wx, y, wz);
          if (cell && cell.b !== B.Air) {
            c.fillStyle = blockHex(cell.b);
            c.fillRect(sx, sy, cs, cs);
          }
        }
        if (cs >= 7) {
          c.strokeStyle = 'rgba(134,250,232,0.08)';
          c.lineWidth = 1;
          c.strokeRect(sx, sy, cs, cs);
        }
      }
    }

    // 重生點標記
    const sp = state.compiled?.saveData?.spawn;
    if (sp) {
      const sx = w * 0.5 + (Math.floor(sp.x) - ox) * cs;
      const sy = h * 0.5 + (Math.floor(sp.z) - oz) * cs;
      c.strokeStyle = '#f3d28f';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(sx, sy, cs * 0.45, 0, Math.PI * 2);
      c.stroke();
    }

    // 首領祭壇緋紅菱形標記
    const bosses = state.compiled?.stats?.bossIds || [];
    for (const b of bosses) {
      const bx = w * 0.5 + (b.x - ox) * cs;
      const bz = h * 0.5 + (b.z - oz) * cs;
      const r = Math.max(5 * dpr, cs * 0.58);
      c.save();
      c.beginPath();
      c.moveTo(bx, bz - r);
      c.lineTo(bx + r, bz);
      c.lineTo(bx, bz + r);
      c.lineTo(bx - r, bz);
      c.closePath();
      c.fillStyle = 'rgba(255,61,122,0.82)';
      c.fill();
      c.strokeStyle = '#ffd0de';
      c.lineWidth = 1.8 * dpr;
      c.stroke();
      if (cs >= 10) {
        c.fillStyle = '#fff0f5';
        c.font = `bold ${Math.round(10 * dpr)}px sans-serif`;
        c.textAlign = 'center';
        c.fillText(BOSS_LABELS[b.bossId] || b.bossId, bx, bz - r - 4 * dpr);
      }
      c.restore();
    }

    // 填充框選預覽
    if (state.rectStart && state.hover) {
      const x0 = Math.min(state.rectStart.x, state.hover.x);
      const x1 = Math.max(state.rectStart.x, state.hover.x);
      const z0 = Math.min(state.rectStart.z, state.hover.z);
      const z1 = Math.max(state.rectStart.z, state.hover.z);
      c.strokeStyle = '#86fae8';
      c.lineWidth = 2;
      c.strokeRect(
        w * 0.5 + (x0 - ox - 0.5) * cs,
        h * 0.5 + (z0 - oz - 0.5) * cs,
        (x1 - x0 + 1) * cs,
        (z1 - z0 + 1) * cs,
      );
    }

    if (state.hover) {
      const sx = w * 0.5 + (state.hover.x - ox - 0.5) * cs;
      const sy = h * 0.5 + (state.hover.z - oz - 0.5) * cs;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1.5;
      c.strokeRect(sx, sy, cs, cs);
    }
  }

  function refreshScene() {
    if (state.viewMode === '3d') {
      renderer3d.rebuild(
        state.compiled?.canvas,
        state.maxSliceY,
        state.compiled?.saveData?.spawn,
        state.compiled?.stats?.dimId,
        state.compiled?.stats?.bossIds || [],
      );
      renderer3d.render(state.cam);
    } else {
      render2dSlice();
    }
  }

  function updateDiagnostics(res) {
    const diag = $('diagBox');
    if (!res.ok) {
      diag.className = 'diag err';
      diag.textContent = `❌ ${res.errors.join('；')}`;
      return;
    }
    const s = res.stats;
    $('statBlocks').textContent = s.blockCount.toLocaleString();
    $('statChunks').textContent = String(s.chunkCount);
    $('statSize').textContent = `${(s.saveBytes / 1024).toFixed(1)} KB`;
    if (res.warnings.length > 0) {
      diag.className = 'diag warn';
      diag.textContent = `⚠ ${res.warnings.slice(0, 4).join(' | ')}`;
    } else {
      diag.className = 'diag ok';
      const bossSeg = s.bossCount > 0 ? ` · 👑 首領 ${s.bossCount}` : '';
      diag.textContent = `✓ ${res.blueprint.name} [${s.dimId}]${bossSeg} · 寶箱 ${s.chestCount} · 告示 ${s.signCount} · 地標 ${s.waypointCount}`;
    }
  }

  function compileAndLoad(input, { syncEditor = true, resetCam = true } = {}) {
    const res = compileBlueprint(input);
    updateDiagnostics(res);
    if (!res.ok) return false;
    state.blueprint = res.blueprint;
    state.compiled = res;
    if (syncEditor) $('jsonEditor').value = JSON.stringify(res.blueprint, null, 2);

    const bnds = res.canvas.bounds;
    const maxAllowedY = res.stats.dimId === 'pyroclasm' ? 126 : HEIGHT - 2;
    const slider = $('ySlider');
    slider.min = String(Math.max(1, bnds.minY - 2));
    slider.max = String(Math.min(maxAllowedY, Math.max(bnds.maxY + 4, 20)));
    if (resetCam) {
      state.maxSliceY = Number(slider.max);
      state.sliceY = Math.max(Number(slider.min), Math.min(Number(slider.max), res.blueprint.origin[1] + 1));
      slider.value = state.viewMode === '3d' ? String(state.maxSliceY) : String(state.sliceY);
      $('yLabel').textContent = state.viewMode === '3d' ? `Y ≤ ${state.maxSliceY}` : `Y = ${state.sliceY}`;
      focusCameraToBounds(false);
    }
    refreshScene();
    return true;
  }

  // ---- 左側 UI 渲染 ----
  function renderPresets() {
    const allChip = document.querySelector('#presetFilters .chip[data-filter="all"]');
    if (allChip) {
      allChip.dataset.zh = `全部 (${MAP_PRESETS.length})`;
      allChip.dataset.en = `All (${MAP_PRESETS.length})`;
      allChip.textContent = state.lang === 'en' ? allChip.dataset.en : allChip.dataset.zh;
    }
    const box = $('presetList');
    box.innerHTML = '';
    const list = MAP_PRESETS.filter((p) => state.presetFilter === 'all' || p.category === state.presetFilter);
    for (const p of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `card preset-card${p.id === state.presetId ? ' selected' : ''}`;
      const head = document.createElement('div');
      head.className = 'preset-head';
      const title = document.createElement('span');
      title.className = 'preset-title';
      title.textContent = state.lang === 'en' ? p.enName : p.name;
      const badges = document.createElement('div');
      badges.className = 'preset-badges';
      const badge = document.createElement('span');
      badge.className = `badge ${p.dim}`;
      badge.textContent = p.dim;
      badges.append(badge);
      if (Array.isArray(p.bosses) && p.bosses.length > 0) {
        const bBadge = document.createElement('span');
        bBadge.className = 'badge boss';
        bBadge.textContent = `👑 ${p.bosses.length} Boss`;
        badges.append(bBadge);
      } else if (p.category === 'dungeon') {
        const bfBadge = document.createElement('span');
        bfBadge.className = 'badge boss-free';
        bfBadge.textContent = state.lang === 'en' ? '🛡 Boss-Free' : '🛡 無 Boss';
        badges.append(bfBadge);
      }
      head.append(title, badges);
      const desc = document.createElement('p');
      desc.className = 'preset-desc';
      desc.textContent = state.lang === 'en' ? p.enDesc : p.desc;
      btn.append(head, desc);
      btn.onclick = () => {
        pushUndo();
        state.presetId = p.id;
        compileAndLoad(structuredClone(p.blueprint));
        renderPresets();
        toast(`已載入範本：${state.lang === 'en' ? p.enName : p.name}`);
      };
      box.append(btn);
    }
  }

  function renderBlocks(filter = '') {
    const grid = $('blockGrid');
    grid.innerHTML = '';
    const q = filter.trim().toLowerCase();
    for (const blk of BLOCKS) {
      if (blk.id === 0) continue;
      if (q && !blk.name.toLowerCase().includes(q) && !(blk.enName || '').toLowerCase().includes(q) && !blk.key.toLowerCase().includes(q) && String(blk.id) !== q) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `blk-btn${blk.id === state.selectedBlock ? ' selected' : ''}`;
      const sw = document.createElement('span');
      sw.className = 'blk-sw';
      sw.style.background = blockHex(blk.id);
      const nm = document.createElement('span');
      nm.className = 'blk-name';
      const disp = state.lang === 'en' ? (blk.enName || blk.key) : blk.name;
      nm.textContent = `${disp} (${blk.id})`;
      btn.append(sw, nm);
      btn.onclick = () => {
        state.selectedBlock = blk.id;
        renderBlocks($('blockSearch').value);
      };
      grid.append(btn);
    }
  }

  function renderStamps() {
    const grid = $('stampGrid');
    grid.innerHTML = '';
    for (const st of STAMPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini';
      const lbl = state.lang === 'en' ? (st.enLabel || st.label) : st.label;
      btn.textContent = lbl;
      btn.onclick = () => {
        pushUndo();
        const next = structuredClone(state.blueprint);
        next.ops = Array.isArray(next.ops) ? next.ops : [];
        next.ops.push(structuredClone(st.op));
        compileAndLoad(next, { resetCam: false });
        toast(state.lang === 'en' ? `Added stamp: ${lbl}` : `已加入元件：${lbl}`);
      };
      grid.append(btn);
    }
  }

  // ---- 2D 切片手動編修 ----
  function addManualEdit(x, y, z, b) {
    if (!Array.isArray(state.blueprint.manualEdits)) state.blueprint.manualEdits = [];
    const idx = state.blueprint.manualEdits.findIndex((e) => e[0] === x && e[1] === y && e[2] === z);
    if (idx >= 0) state.blueprint.manualEdits[idx] = [x, y, z, b, 0];
    else state.blueprint.manualEdits.push([x, y, z, b, 0]);
    state.compiled?.canvas?.set(x, y, z, b, 0);
  }

  function sliceEventToWorld(ev) {
    const rect = view2d.getBoundingClientRect();
    const cs = state.slicePan.cellSize;
    const dx = Math.round((ev.clientX - rect.left - rect.width * 0.5) / cs);
    const dz = Math.round((ev.clientY - rect.top - rect.height * 0.5) / cs);
    return { x: Math.round(state.slicePan.x) + dx, y: state.sliceY, z: Math.round(state.slicePan.z) + dz };
  }

  // ---- 事件綁定 ----
  document.querySelectorAll('.tabbar button').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('active', p.id === `pane-${btn.dataset.tab}`));
    };
  });

  document.querySelectorAll('#styleChips .chip').forEach((ch) => {
    ch.onclick = () => {
      $('aiPrompt').value = ch.dataset.chip;
    };
  });

  $('offlineGenBtn').onclick = () => {
    pushUndo();
    const bp = composeBlueprintFromPrompt($('aiPrompt').value, {
      dim: $('aiDim').value,
      size: $('aiSize').value,
    });
    compileAndLoad(bp);
    toast(`⚡ 已離線生成：${bp.name}`);
  };

  $('copyPromptBtn').onclick = async () => {
    const pText = buildAiSystemPrompt({
      prompt: $('aiPrompt').value,
      dim: $('aiDim').value === 'auto' ? state.blueprint.dim : $('aiDim').value,
      size: $('aiSize').value,
      currentBlueprint: $('refineMode').checked ? state.blueprint : null,
    });
    try {
      await navigator.clipboard.writeText(pText);
      toast('📋 已複製 AI 建築提示詞，貼給任何 AI 即可取得藍圖 JSON！');
    } catch {
      $('aiReplyPaste').value = pText;
      toast('已填入下方文字框（瀏覽器阻擋剪貼簿自動複製）');
    }
  };

  $('compilePasteBtn').onclick = () => {
    const ext = extractJsonFromText($('aiReplyPaste').value);
    if (!ext.ok) {
      toast(`❌ ${ext.error}`);
      return;
    }
    const prevSnap = JSON.stringify(state.blueprint);
    if (compileAndLoad(ext.data)) {
      state.undoStack.push(prevSnap);
      if (state.undoStack.length > 40) state.undoStack.shift();
      state.redoStack.length = 0;
      toast('🧩 已成功編譯 AI 藍圖！');
    }
  };

  // Optional direct LLM API config
  try {
    const savedApi = JSON.parse(localStorage.getItem(API_STORAGE_KEY) || 'null');
    if (savedApi) {
      if (savedApi.provider) $('apiProvider').value = savedApi.provider;
      if (savedApi.model) $('apiModel').value = savedApi.model;
      if (savedApi.endpoint) $('apiEndpoint').value = savedApi.endpoint;
      if (savedApi.key) $('apiKey').value = savedApi.key;
    }
  } catch { /* noop */ }

  $('apiProvider').onchange = () => {
    const p = $('apiProvider').value;
    if (p === 'gemini') $('apiModel').value = 'gemini-2.5-flash';
    else if (p === 'openai') $('apiModel').value = 'gpt-4o-mini';
    else $('apiModel').value = 'qwen2.5-coder:7b';
  };

  $('apiGenBtn').onclick = async () => {
    const provider = $('apiProvider').value;
    const model = $('apiModel').value.trim();
    const endpoint = $('apiEndpoint').value.trim();
    const key = $('apiKey').value.trim();
    const status = $('apiStatus');
    try { localStorage.setItem(API_STORAGE_KEY, JSON.stringify({ provider, model, endpoint, key })); } catch { /* noop */ }
    if (provider !== 'ollama' && !key) {
      status.textContent = '請先填入 API Key，或直接使用上方零金鑰複製提示詞功能。';
      return;
    }
    const promptStr = buildAiSystemPrompt({
      prompt: $('aiPrompt').value,
      dim: $('aiDim').value === 'auto' ? state.blueprint.dim : $('aiDim').value,
      size: $('aiSize').value,
      currentBlueprint: $('refineMode').checked ? state.blueprint : null,
    });
    status.textContent = '呼叫 AI 建築師生成中...';
    const readErrorMsg = async (resp) => {
      const raw = await resp.text().catch(() => '');
      try {
        const j = JSON.parse(raw);
        if (j?.error?.message) return j.error.message;
        if (typeof j?.error === 'string') return j.error;
      } catch { /* plain text */ }
      return raw.slice(0, 160) || `HTTP ${resp.status}`;
    };
    try {
      let text = '';
      if (provider === 'gemini') {
        let url = endpoint || `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        if (endpoint && key && !/[?&]key=/.test(endpoint)) {
          url += `${endpoint.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`;
        }
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptStr }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        });
        if (!resp.ok) throw new Error(await readErrorMsg(resp));
        const data = await resp.json();
        text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else if (provider === 'openai') {
        const url = endpoint || 'https://api.openai.com/v1/chat/completions';
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: promptStr }],
            temperature: 0.7,
          }),
        });
        if (!resp.ok) throw new Error(await readErrorMsg(resp));
        const data = await resp.json();
        text = data?.choices?.[0]?.message?.content || '';
      } else {
        const url = endpoint || 'http://localhost:11434/api/generate';
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, prompt: promptStr, stream: false, format: 'json' }),
        });
        if (!resp.ok) throw new Error(await readErrorMsg(resp));
        const data = await resp.json();
        text = data?.response || '';
      }
      $('aiReplyPaste').value = text;
      const prevSnap = JSON.stringify(state.blueprint);
      if (compileAndLoad(text)) {
        state.undoStack.push(prevSnap);
        if (state.undoStack.length > 40) state.undoStack.shift();
        state.redoStack.length = 0;
        status.textContent = '✓ AI 藍圖生成並編譯完成！';
        toast('✨ AI 地圖已生成！');
      } else {
        status.textContent = '⚠ 收到回覆但 JSON 解析失敗，請於文字框檢視修正。';
      }
    } catch (e) {
      status.textContent = `❌ 連線失敗：${e.message}（建議改用上方零金鑰提示詞模式）`;
    }
  };

  $('blockSearch').oninput = (e) => renderBlocks(e.target.value);

  function setViewMode(mode) {
    state.viewMode = mode;
    state.rectStart = null;
    view3d.hidden = mode !== '3d';
    view2d.hidden = mode !== '2d';
    $('toolPalette').hidden = mode !== '2d';
    $('canvasWrap').classList.toggle('slice-mode', mode === '2d');
    $('mode3dBtn').classList.toggle('active', mode === '3d');
    $('mode2dBtn').classList.toggle('active', mode === '2d');
    if (mode === '3d') {
      $('hoverInfo').textContent = state.lang === 'en'
        ? 'Drag to orbit · Right-drag pan · Scroll zoom · R reset'
        : '拖曳旋轉 · 右鍵平移 · 滾輪縮放 · R 重置';
    }
    const slider = $('ySlider');
    slider.value = mode === '3d' ? String(state.maxSliceY) : String(state.sliceY);
    $('yLabel').textContent = mode === '3d' ? `Y ≤ ${state.maxSliceY}` : `Y = ${state.sliceY}`;
    refreshScene();
  }

  $('mode3dBtn').onclick = () => setViewMode('3d');
  $('mode2dBtn').onclick = () => setViewMode('2d');
  $('camIsoBtn').onclick = () => { state.cam.yaw = 0.72; state.cam.pitch = 0.52; setViewMode('3d'); };
  $('camTopBtn').onclick = () => { state.cam.yaw = 0; state.cam.pitch = 1.48; setViewMode('3d'); };
  $('camFrontBtn').onclick = () => { state.cam.yaw = 0; state.cam.pitch = 0.14; setViewMode('3d'); };
  $('ghostToggle').onchange = (e) => { state.ghost = e.target.checked; render2dSlice(); };

  $('ySlider').oninput = (e) => {
    const val = Number(e.target.value);
    if (state.viewMode === '3d') {
      state.maxSliceY = val;
      $('yLabel').textContent = `Y ≤ ${val}`;
    } else {
      state.sliceY = val;
      $('yLabel').textContent = `Y = ${val}`;
    }
    refreshScene();
  };

  document.querySelectorAll('#presetFilters .chip').forEach((ch) => {
    ch.onclick = () => {
      state.presetFilter = ch.dataset.filter || 'all';
      document.querySelectorAll('#presetFilters .chip').forEach((c) => c.classList.toggle('active', c === ch));
      renderPresets();
    };
  });

  function setTool(toolName) {
    state.tool = toolName;
    state.rectStart = null;
    document.querySelectorAll('#toolPalette button').forEach((b) => b.classList.toggle('active', b.dataset.tool === state.tool));
    $('bossTypeSelect').hidden = state.tool !== 'boss';
  }

  document.querySelectorAll('#toolPalette button').forEach((btn) => {
    btn.onclick = () => setTool(btn.dataset.tool);
  });

  $('bossTypeSelect').onchange = (e) => {
    state.bossType = e.target.value;
  };

  function undo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(JSON.stringify(state.blueprint));
    compileAndLoad(JSON.parse(state.undoStack.pop()), { resetCam: false });
    toast('已復原');
  }
  function redo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(JSON.stringify(state.blueprint));
    compileAndLoad(JSON.parse(state.redoStack.pop()), { resetCam: false });
    toast('已重做');
  }
  $('undoBtn').onclick = undo;
  $('redoBtn').onclick = redo;

  $('compileJsonBtn').onclick = () => {
    const prevSnap = JSON.stringify(state.blueprint);
    if (compileAndLoad($('jsonEditor').value, { syncEditor: false, resetCam: false })) {
      state.undoStack.push(prevSnap);
      if (state.undoStack.length > 40) state.undoStack.shift();
      state.redoStack.length = 0;
      toast('✓ 藍圖編譯成功');
    }
  };
  $('formatJsonBtn').onclick = () => {
    const ext = extractJsonFromText($('jsonEditor').value);
    if (ext.ok) $('jsonEditor').value = JSON.stringify(ext.data, null, 2);
    else toast(`❌ ${ext.error}`);
  };
  $('copyJsonBtn').onclick = async () => {
    try { await navigator.clipboard.writeText($('jsonEditor').value); toast('已複製藍圖 JSON'); }
    catch { toast('無法存取剪貼簿'); }
  };
  $('importBpBtn').onclick = () => $('importBpFile').click();
  $('importBpFile').onchange = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const prevSnap = JSON.stringify(state.blueprint);
    if (compileAndLoad(text)) {
      state.undoStack.push(prevSnap);
      if (state.undoStack.length > 40) state.undoStack.shift();
      state.redoStack.length = 0;
      toast(`已匯入藍圖：${f.name}`);
    }
  };
  $('exportBpBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(state.blueprint, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.blueprint.name || 'map'}.blueprint.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  $('downloadSaveBtn').onclick = () => {
    if (!state.compiled?.ok) return;
    const blob = new Blob([state.compiled.saveJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.blueprint.name || 'ai-map'}.atw-save.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('💾 已下載 Above the World 存檔 JSON');
  };

  $('playMapBtn').onclick = async () => {
    if (!state.compiled?.ok) return;
    const newId = `w_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const res = compileBlueprint(state.blueprint, { id: newId });
    if (!res.ok) return;
    if (storage.putWorldAsync) await storage.putWorldAsync(newId, res.saveJson);
    else storage.putWorld(newId, res.saveJson);
    const list = storage.readIndex().filter((w) => w.id !== newId);
    list.unshift(summaryOf(res.saveData));
    if (storage.writeIndexAsync) await storage.writeIndexAsync(list);
    else storage.writeIndex(list);
    const targetUrl = `index.html?world=${encodeURIComponent(newId)}`;
    const win = window.open(targetUrl, '_blank', 'noopener');
    if (!win) {
      toast(`⚠ 瀏覽器已阻擋新分頁，請允許彈出視窗或前往 ${targetUrl}`);
    } else {
      toast('🚀 已寫入本機世界清單，正在開啟遊戲...');
    }
  };

  // 語言切換
  $('langBtn').onclick = () => {
    state.lang = state.lang === 'zh-Hant' ? 'en' : 'zh-Hant';
    document.documentElement.lang = state.lang;
    $('langBtn').textContent = state.lang === 'en' ? '繁中' : 'EN';
    document.querySelectorAll('[data-zh]').forEach((el) => {
      el.textContent = state.lang === 'en' ? el.dataset.en : el.dataset.zh;
    });
    const isEn = state.lang === 'en';
    if ($('blockSearch')) $('blockSearch').placeholder = isEn ? 'Search blocks…' : '搜尋方塊…';
    if ($('aiPrompt')) $('aiPrompt').placeholder = isEn ? 'Describe your map or structure…' : '描述你想建造的地圖或建築…';
    if ($('aiReplyPaste')) $('aiReplyPaste').placeholder = isEn ? 'Paste AI JSON reply here…' : '在此貼上 AI 回覆的 JSON 藍圖…';
    if (state.viewMode === '3d') {
      $('hoverInfo').textContent = isEn
        ? 'Drag to orbit · Right-drag pan · Scroll zoom · R reset'
        : '拖曳旋轉 · 右鍵平移 · 滾輪縮放 · R 重置';
    }
    renderPresets();
    renderBlocks($('blockSearch').value);
    renderStamps();
  };

  // 3D 滑鼠控制
  let drag3d = null;
  view3d.oncontextmenu = (e) => e.preventDefault();
  view3d.onpointerdown = (e) => {
    drag3d = { btn: e.button, shift: e.shiftKey, x: e.clientX, y: e.clientY, yaw: state.cam.yaw, pitch: state.cam.pitch, tx: state.cam.target[0], ty: state.cam.target[1], tz: state.cam.target[2] };
    view3d.setPointerCapture(e.pointerId);
  };
  view3d.onpointermove = (e) => {
    if (!drag3d) return;
    const dx = e.clientX - drag3d.x;
    const dy = e.clientY - drag3d.y;
    if (drag3d.btn === 2 || drag3d.shift) {
      const panScale = state.cam.dist * 0.0022;
      const cos = Math.cos(state.cam.yaw), sin = Math.sin(state.cam.yaw);
      state.cam.target[0] = drag3d.tx - (dx * cos) * panScale;
      state.cam.target[2] = drag3d.tz + (dx * sin) * panScale;
      state.cam.target[1] = drag3d.ty + dy * panScale;
    } else {
      state.cam.yaw = drag3d.yaw - dx * 0.008;
      state.cam.pitch = Math.max(-1.2, Math.min(1.52, drag3d.pitch + dy * 0.008));
    }
    renderer3d.render(state.cam);
  };
  view3d.onpointerup = () => { drag3d = null; };
  view3d.onpointercancel = () => { drag3d = null; };
  view3d.onwheel = (e) => {
    e.preventDefault();
    state.cam.dist = Math.max(14, Math.min(260, state.cam.dist * (e.deltaY > 0 ? 1.12 : 0.89)));
    renderer3d.render(state.cam);
  };

  // 2D 切片編輯控制
  let drag2d = null;
  view2d.oncontextmenu = (e) => e.preventDefault();
  view2d.onpointerdown = (e) => {
    view2d.setPointerCapture?.(e.pointerId);
    const pos = sliceEventToWorld(e);
    if (e.button === 2 || e.button === 1) {
      drag2d = { pan: true, sx: e.clientX, sy: e.clientY, px: state.slicePan.x, pz: state.slicePan.z };
      return;
    }
    if (state.tool === 'pick') {
      const c = state.compiled?.canvas?.get(pos.x, pos.y, pos.z);
      if (c) { state.selectedBlock = c.b; renderBlocks($('blockSearch').value); toast(`已吸取：${blockOf(c.b).name}`); }
      return;
    }
    if (state.tool === 'spawn') {
      pushUndo();
      state.blueprint.spawn = { x: pos.x + 0.5, y: pos.y + 1, z: pos.z + 0.5, yaw: 0, pitch: -0.08 };
      compileAndLoad(state.blueprint, { resetCam: false });
      toast(`已設定重生點 (${pos.x}, ${pos.y + 1}, ${pos.z})`);
      return;
    }
    if (state.tool === 'wp') {
      pushUndo();
      state.blueprint.ops.push({ op: 'waypoint', x: pos.x - state.blueprint.origin[0], y: pos.y - state.blueprint.origin[1] + 1, z: pos.z - state.blueprint.origin[2], name: `地標 (${pos.x},${pos.z})`, color: '#86fae8' });
      compileAndLoad(state.blueprint, { resetCam: false });
      toast('已新增地標');
      return;
    }
    if (state.tool === 'boss') {
      pushUndo();
      const ox = state.blueprint.origin[0], oy = state.blueprint.origin[1], oz = state.blueprint.origin[2];
      state.blueprint.ops.push({
        op: 'boss_altar',
        x: pos.x - ox,
        y: pos.y - oy,
        z: pos.z - oz,
        bossId: state.bossType,
        pedestal: true,
        ring: true,
        ringRadius: 4,
      });
      compileAndLoad(state.blueprint, { resetCam: false });
      const sp = state.compiled?.saveData?.spawn;
      const dist = sp ? Math.hypot(sp.x - (pos.x + 0.5), sp.y - (pos.y + 1), sp.z - (pos.z + 0.5)) : 999;
      if (dist <= 22) {
        toast(`⚠ 警告：${BOSS_LABELS[state.bossType] || state.bossType} 距重生點僅 ${dist.toFixed(1)}m（≤22m 進場會立即喚醒）`);
      } else {
        toast(`👑 已放置首領祭壇：${BOSS_LABELS[state.bossType] || state.bossType}`);
      }
      return;
    }
    if (state.tool === 'rect') {
      if (e.button !== 0) return;
      state.rectStart = pos;
      return;
    }
    pushUndo();
    drag2d = { pan: false };
    addManualEdit(pos.x, pos.y, pos.z, state.tool === 'erase' ? B.Air : state.selectedBlock);
    render2dSlice();
  };
  view2d.onpointermove = (e) => {
    const pos = sliceEventToWorld(e);
    state.hover = pos;
    const cell = state.compiled?.canvas?.get(pos.x, pos.y, pos.z);
    $('hoverInfo').textContent = `(${pos.x}, ${pos.y}, ${pos.z}) · ${cell ? blockOf(cell.b).name : '空氣'}`;
    if (drag2d?.pan) {
      state.slicePan.x = drag2d.px - (e.clientX - drag2d.sx) / state.slicePan.cellSize;
      state.slicePan.z = drag2d.pz - (e.clientY - drag2d.sy) / state.slicePan.cellSize;
    } else if (drag2d && !drag2d.pan && (state.tool === 'paint' || state.tool === 'erase')) {
      addManualEdit(pos.x, pos.y, pos.z, state.tool === 'erase' ? B.Air : state.selectedBlock);
    }
    render2dSlice();
  };
  view2d.onpointerup = (e) => {
    if (state.rectStart && e.button === 0) {
      const end = sliceEventToWorld(e);
      pushUndo();
      for (let x = Math.min(state.rectStart.x, end.x); x <= Math.max(state.rectStart.x, end.x); x++) {
        for (let z = Math.min(state.rectStart.z, end.z); z <= Math.max(state.rectStart.z, end.z); z++) {
          addManualEdit(x, state.sliceY, z, state.selectedBlock);
        }
      }
      state.rectStart = null;
      compileAndLoad(state.blueprint, { resetCam: false });
    } else if (drag2d && !drag2d.pan) {
      compileAndLoad(state.blueprint, { resetCam: false });
    }
    drag2d = null;
  };
  view2d.onpointercancel = () => {
    state.rectStart = null;
    drag2d = null;
  };
  view2d.onwheel = (e) => {
    e.preventDefault();
    state.slicePan.cellSize = Math.max(4, Math.min(36, state.slicePan.cellSize + (e.deltaY > 0 ? -1 : 1)));
    render2dSlice();
  };

  // 全域快捷鍵
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      $('compileJsonBtn').click();
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    const k = e.key.toLowerCase();
    if (k === 'r') { focusCameraToBounds(true); refreshScene(); }
    else if (k === '[' || k === ']') {
      const slider = $('ySlider');
      const sMin = Number(slider.min) || 1;
      const sMax = Number(slider.max) || (HEIGHT - 2);
      const delta = k === '[' ? -1 : 1;
      if (state.viewMode === '3d') {
        state.maxSliceY = Math.max(sMin, Math.min(sMax, state.maxSliceY + delta));
        slider.value = String(state.maxSliceY);
        $('yLabel').textContent = `Y ≤ ${state.maxSliceY}`;
      } else {
        state.sliceY = Math.max(sMin, Math.min(sMax, state.sliceY + delta));
        slider.value = String(state.sliceY);
        $('yLabel').textContent = `Y = ${state.sliceY}`;
      }
      refreshScene();
    } else if (['b', 'e', 'f', 'i', 'p', 'w', 'k'].includes(k)) {
      const map = { b: 'paint', e: 'erase', f: 'rect', i: 'pick', p: 'spawn', w: 'wp', k: 'boss' };
      setTool(map[k]);
    }
  });

  window.addEventListener('resize', () => refreshScene());

  renderPresets();
  renderBlocks();
  renderStamps();
  compileAndLoad(structuredClone(getPresetById(state.presetId).blueprint));
}

initStudio();
