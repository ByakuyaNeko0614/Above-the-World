// Above the World — 離線 AI 方塊工坊前端（零 API 金鑰、WebGL2 3D 凹凸浮雕預覽、32×32 四通道檢視、即時 JSON 驗證）
import { CUSTOM_BLOCK_DEFS, CUSTOM_TILE_SPECS, CUSTOM_TILES_RGB, CUSTOM_BLOCK_DOCS, CUSTOM_RECIPES } from './customBlockDefs.js';
import { BLOCK_FORMAT, BLOCK_VERSION, validateBlockSpec, paintLayerTexture, buildBlockAiPrompt } from './blockDsl.js';

const $ = (id) => document.getElementById(id);

function simpleSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function specFromDef(def) {
  const t = def.tiles;
  const pickTex = (idx) => (idx !== undefined && CUSTOM_TILE_SPECS[idx] ? CUSTOM_TILE_SPECS[idx].spec : null);
  const topTex = pickTex(t.top);
  const sideTex = pickTex(t.side);
  const botTex = pickTex(t.bottom);
  const accTex = t.accent !== undefined ? pickTex(t.accent) : null;
  const sameAll = t.top === t.side && t.side === t.bottom && !accTex;
  const textures = sameAll && topTex
    ? { all: JSON.parse(JSON.stringify(topTex)) }
    : {
        top: JSON.parse(JSON.stringify(topTex || sideTex)),
        side: JSON.parse(JSON.stringify(sideTex || topTex)),
        bottom: JSON.parse(JSON.stringify(botTex || topTex)),
        ...(accTex ? { accent: JSON.parse(JSON.stringify(accTex)) } : {}),
      };

  const out = {
    format: BLOCK_FORMAT,
    version: BLOCK_VERSION,
    id: def.id,
    key: def.key,
    name: def.name,
    enName: def.enName,
    desc: '',
    enDesc: '',
    category: def.category || 'architecture',
    material: def.material || 'stone',
    render: def.render || 'opaque',
    solid: Boolean(def.solid),
    hardness: def.hardness ?? 2.0,
    tool: def.tool || 'pickaxe',
    minTier: def.minTier ?? 1,
  };
  if (def.emit) out.emit = [...def.emit];
  if (def.enchantPower) out.enchantPower = def.enchantPower;
  if (def.thermal) out.thermal = true;
  if (def.heatSource) out.heatSource = true;
  if (def.interact) out.interact = JSON.parse(JSON.stringify(def.interact));
  if (Array.isArray(def.aliases) && def.aliases.length) out.aliases = [...def.aliases];
  if (Array.isArray(def.synergies) && def.synergies.length) out.synergies = JSON.parse(JSON.stringify(def.synergies));
  if (def.anyLog) out.anyLog = true;
  if (def.anyLeaf) out.anyLeaf = true;
  if (def.drop !== undefined && def.drop !== def.id) out.drop = def.drop;
  if (def.breakable === false) out.breakable = false;
  if (def.placeable === false) out.placeable = false;
  out.textures = textures;
  out.geometry = def.shape === 'custom' && Array.isArray(def.boxes)
    ? {
        type: 'sculpted',
        ...(def.rotatable ? { rotatable: true } : {}),
        ...(def.collisionBox ? { collisionBox: [...def.collisionBox] } : {}),
        ...(def.highlightBox ? { highlightBox: [...def.highlightBox] } : {}),
        boxes: JSON.parse(JSON.stringify(def.boxes)),
      }
    : { type: 'cube' };
  return out;
}

function fullSpecForDef(def) {
  const spec = specFromDef(def);
  const doc = CUSTOM_BLOCK_DOCS[def.id];
  if (doc) {
    spec.desc = doc[0];
    spec.enDesc = doc[1];
  }
  const recs = CUSTOM_RECIPES.filter((r) => r.outId === def.id || r.outKey === def.key).map((r) => {
    const o = { id: r.id, category: r.category, station: r.station, qty: r.qty };
    if (r.pattern) { o.pattern = [...r.pattern]; o.key = { ...r.key }; }
    else if (r.ingredients) o.ingredients = JSON.parse(JSON.stringify(r.ingredients));
    return o;
  });
  if (recs.length) spec.recipes = recs;
  return spec;
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function makeTemplateSpec(tpl) {
  const base = {
    format: BLOCK_FORMAT,
    version: BLOCK_VERSION,
    key: 'CustomSpecimen',
    name: '自訂雕刻方塊',
    enName: 'Custom Specimen',
    desc: '可交由 Antigravity / Codex / Claude Code 直接擴充細節並寫入 blocks/*.block.json。',
    enDesc: 'Starter template ready for AI Coding Agents to expand and save into blocks/*.block.json.',
    category: 'architecture',
    material: 'stone',
    render: tpl === 'cube' ? 'opaque' : tpl === 'stained_glass' ? 'translucent' : 'cutout',
    solid: tpl !== 'lamp',
    hardness: 2.2,
    tool: 'pickaxe',
    minTier: 1,
    textures: {
      all: {
        baseRgb: [220, 214, 204],
        rough: 92,
        height: 158,
        spec: 138,
        layers: [
          { type: 'fbm', scale: 0.4, strength: 10, heightStrength: 18 },
          { type: 'masonry', rows: 4, cols: 2, mortar: 0.055, mortarColor: [130, 126, 120], bevel: 0.14 },
          { type: 'border', width: 0.075, color: [232, 188, 72], cornerStuds: true, spec: 236, rough: 44 },
        ],
      },
    },
    geometry: { type: 'cube' },
  };
  if (tpl === 'pillar') {
    base.key = 'FlutedObelisk';
    base.name = '雕刻方尖柱';
    base.enName = 'Fluted Obelisk';
    base.textures = {
      top: { baseRgb: [238, 232, 220], layers: [{ type: 'border', width: 0.12, color: [234, 192, 74], spec: 236 }] },
      side: { baseRgb: [226, 220, 210], layers: [{ type: 'fluting', count: 6, depth: 34, bandY: [0.1, 0.9], bandColor: [234, 192, 74] }] },
      bottom: { baseRgb: [208, 202, 192], layers: [] },
    };
    base.geometry = {
      type: 'sculpted',
      boxes: [
        { min: [0.06, 0, 0.06], max: [0.94, 0.14, 0.94], faceTile: 'top' },
        { min: [0.20, 0.14, 0.20], max: [0.80, 0.86, 0.80], faceTile: 'side' },
        { min: [0.06, 0.86, 0.06], max: [0.94, 1.0, 0.94], faceTile: 'top' },
      ],
    };
  } else if (tpl === 'stained_glass') {
    base.key = 'SolarRoseWindow';
    base.name = '曜陽花窗';
    base.enName = 'Solar Rose Window';
    base.material = 'glass';
    base.emit = [6, 7, 10];
    base.textures = {
      all: {
        baseRgb: [86, 134, 232],
        alpha: 0.72,
        rough: 26,
        spec: 240,
        layers: [{ type: 'stained_glass', style: 'rose', leadWidth: 0.044, paneAlpha: 0.68, emitStrength: 0.8 }],
      },
    };
  } else if (tpl === 'lamp') {
    base.key = 'StarlightSconce';
    base.name = '星輝吊燈';
    base.enName = 'Starlight Sconce';
    base.category = 'lighting';
    base.material = 'metal';
    base.emit = [15, 13, 8];
    base.interact = { kind: 'toggle_light' };
    base.textures = {
      top: { baseRgb: [52, 54, 66], layers: [{ type: 'metal', highlight: [118, 124, 140], rivets: true }] },
      side: { baseRgb: [236, 190, 70], layers: [{ type: 'metal', highlight: [255, 236, 152] }] },
      bottom: { baseRgb: [52, 54, 66], layers: [] },
      accent: { baseRgb: [255, 238, 164], emit: [248, 212, 108], rough: 24, spec: 240, layers: [{ type: 'gradient', dir: 'radial', from: [255, 255, 236], to: [250, 186, 68] }] },
    };
    base.geometry = {
      type: 'sculpted',
      boxes: [
        { min: [0.46, 0.60, 0.46], max: [0.54, 1.0, 0.54], faceTile: 'top' },
        { min: [0.22, 0.50, 0.22], max: [0.78, 0.60, 0.78], faceTile: 'side' },
        { min: [0.34, 0.24, 0.34], max: [0.66, 0.52, 0.66], faceTile: 'accent', litOnly: true, emit: [15, 13, 8] },
      ],
    };
  } else if (tpl === 'furniture' || tpl === 'statue') {
    base.key = tpl === 'furniture' ? 'VelvetBench' : 'EagleStatue';
    base.name = tpl === 'furniture' ? '天鵝絨長椅' : '翼鷹石雕';
    base.enName = tpl === 'furniture' ? 'Velvet Bench' : 'Eagle Statue';
    base.category = tpl === 'furniture' ? 'furniture' : 'decor';
    base.geometry = {
      type: 'sculpted',
      rotatable: true,
      boxes: [
        { min: [0.08, 0, 0.12], max: [0.92, 0.22, 0.88], faceTile: 'top' },
        { min: [0.18, 0.22, 0.22], max: [0.82, 0.66, 0.78], faceTile: 'side' },
      ],
    };
  }
  return base;
}

// 4x4 matrix helpers
function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}
function mat4Persp(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  const o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
  return o;
}
function mat4LookAt(eye, tgt) {
  let zx = eye[0] - tgt[0], zy = eye[1] - tgt[1], zz = eye[2] - tgt[2];
  const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx;
  let xl = Math.hypot(xx, xy, xz);
  if (xl < 1e-4) { xx = 1; xz = 0; xl = 1; }
  xx /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const o = new Float32Array(16);
  o[0] = xx; o[1] = yx; o[2] = zx; o[4] = xy; o[5] = yy; o[6] = zy; o[8] = xz; o[9] = yz; o[10] = zz;
  o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  o[15] = 1;
  return o;
}

const FACE_DEFS = [
  // [normal, [[x,y,z,u,v]...]]
  [[1, 0, 0],  [[1, 0, 1, 0, 1], [1, 0, 0, 1, 1], [1, 1, 0, 1, 0], [1, 1, 1, 0, 0]], 'side'],
  [[-1, 0, 0], [[0, 0, 0, 0, 1], [0, 0, 1, 1, 1], [0, 1, 1, 1, 0], [0, 1, 0, 0, 0]], 'side'],
  [[0, 1, 0],  [[0, 1, 1, 0, 1], [1, 1, 1, 1, 1], [1, 1, 0, 1, 0], [0, 1, 0, 0, 0]], 'top'],
  [[0, -1, 0], [[0, 0, 0, 0, 1], [1, 0, 0, 1, 1], [1, 0, 1, 1, 0], [0, 0, 1, 0, 0]], 'bottom'],
  [[0, 0, 1],  [[0, 0, 1, 0, 1], [1, 0, 1, 1, 1], [1, 1, 1, 1, 0], [0, 1, 1, 0, 0]], 'side'],
  [[0, 0, -1], [[1, 0, 0, 0, 1], [0, 0, 0, 1, 1], [0, 1, 0, 1, 0], [1, 1, 0, 0, 0]], 'side'],
];

let lang = 'zh-Hant';
let filterCat = 'all';
let query = '';
let selectedId = CUSTOM_BLOCK_DEFS[0]?.id ?? null;
let currentSpec = CUSTOM_BLOCK_DEFS[0] ? fullSpecForDef(CUSTOM_BLOCK_DEFS[0]) : makeTemplateSpec('cube');
let activeChannel = 'albedo';
let autoSpin = true;
let nightMode = false;
let toggledState = false;
let yaw = 0.65;
let pitch = 0.36;
let dist = 2.65;
let drag = null;
const specUndoStack = [];

function rasterizeFace(texSpec, seed) {
  const N = 32;
  const albedo = new Uint8Array(N * N * 4);
  const emissive = new Uint8Array(N * N * 4);
  const mat = new Uint8Array(N * N * 4);
  for (let py = 0; py < N; py++) {
    const v = (py + 0.5) / N;
    for (let px = 0; px < N; px++) {
      const u = (px + 0.5) / N;
      const p = paintLayerTexture(texSpec, u, v, seed, null, N);
      const off = (py * N + px) * 4;
      albedo[off] = p.r; albedo[off + 1] = p.g; albedo[off + 2] = p.b; albedo[off + 3] = Math.round(p.alpha * 255);
      emissive[off] = p.er; emissive[off + 1] = p.eg; emissive[off + 2] = p.eb; emissive[off + 3] = 255;
      mat[off] = p.rough; mat[off + 1] = p.height; mat[off + 2] = p.spec; mat[off + 3] = 255;
    }
  }
  return { albedo, emissive, mat };
}

function drawChannelCanvas(canvas, faceData, channel) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!faceData) {
    ctx.fillStyle = '#18222a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#5a707e';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N/A', canvas.width / 2, canvas.height / 2 + 4);
    return;
  }
  const offC = document.createElement('canvas');
  offC.width = 32; offC.height = 32;
  const oCtx = offC.getContext('2d');
  const img = oCtx.createImageData(32, 32);
  const src = channel === 'emissive' ? faceData.emissive : (channel === 'height' || channel === 'spec') ? faceData.mat : faceData.albedo;
  for (let i = 0; i < 32 * 32 * 4; i += 4) {
    if (channel === 'height') {
      const h = src[i + 1];
      img.data[i] = h; img.data[i + 1] = h; img.data[i + 2] = h; img.data[i + 3] = 255;
    } else if (channel === 'spec') {
      img.data[i] = src[i]; img.data[i + 1] = 40; img.data[i + 2] = src[i + 2]; img.data[i + 3] = 255;
    } else {
      img.data[i] = src[i]; img.data[i + 1] = src[i + 1]; img.data[i + 2] = src[i + 2]; img.data[i + 3] = src[i + 3];
    }
  }
  oCtx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(offC, 0, 0, canvas.width, canvas.height);
}

// WebGL2 3D Preview
const canvas3d = $('view3d');
const gl = canvas3d.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
let prog = null;
let uMvp = null, uNight = null, uEye = null, uAlphaCut = null, uLightOff = null;

if (gl) {
  const vs = `#version 300 es
  in vec3 aPos; in vec3 aNrm; in vec2 aUv; in float aSlot; in float aShade; in vec3 aEmit;
  uniform mat4 uMvp;
  out vec3 vNrm; out vec2 vUv; out float vSlot; out float vShade; out vec3 vEmit; out vec3 vWorld;
  void main() {
    vWorld = aPos;
    vNrm = aNrm;
    vUv = aUv;
    vSlot = aSlot;
    vShade = aShade;
    vEmit = aEmit;
    gl_Position = uMvp * vec4(aPos, 1.0);
  }`;
  const fs = `#version 300 es
  precision mediump float;
  in vec3 vNrm; in vec2 vUv; in float vSlot; in float vShade; in vec3 vEmit; in vec3 vWorld;
  uniform sampler2D uAlbedo;
  uniform sampler2D uEmissive;
  uniform sampler2D uMat;
  uniform float uNight;
  uniform vec3 uEye;
  uniform float uAlphaCut;
  uniform float uLightOff;
  out vec4 outCol;
  void main() {
    float slotMinY = (vSlot * 32.0 + 0.5) / 128.0;
    float slotMaxY = (vSlot * 32.0 + 31.5) / 128.0;
    vec2 suv = vec2((0.5 + vUv.x * 31.0) / 32.0, (vSlot * 32.0 + 0.5 + vUv.y * 31.0) / 128.0);
    vec4 a = texture(uAlbedo, suv);
    if (a.a < uAlphaCut) discard;
    vec3 em = texture(uEmissive, suv).rgb * (1.0 - uLightOff);
    vec3 m = texture(uMat, suv).rgb;
    float epsX = 1.0 / 32.0;
    float epsY = 1.0 / 128.0;
    float hC = m.g;
    float hX = texture(uMat, vec2(clamp(suv.x + epsX, 0.5 / 32.0, 31.5 / 32.0), suv.y)).g;
    float hY = texture(uMat, vec2(suv.x, clamp(suv.y + epsY, slotMinY, slotMaxY))).g;
    vec3 N = normalize(vNrm);
    vec3 T = abs(N.y) > 0.7 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), N));
    vec3 B = normalize(cross(N, T));
    vec3 bumpN = normalize(N + (T * (hC - hX) + B * (hC - hY)) * 2.2);
    vec3 L = normalize(mix(vec3(0.6, 0.9, 0.55), vec3(-0.4, 0.65, -0.5), uNight));
    vec3 V = normalize(uEye - vWorld);
    vec3 H = normalize(L + V);
    float diff = max(0.0, dot(bumpN, L));
    float amb = mix(0.46, 0.14, uNight);
    float spec = pow(max(0.0, dot(bumpN, H)), mix(64.0, 12.0, m.r)) * m.b * mix(0.65, 0.25, uNight);
    vec3 light = vec3(amb + diff * mix(0.88, 0.30, uNight)) * mix(vec3(1.0), vec3(0.62, 0.76, 1.0), uNight);
    vec3 emitTerm = vEmit * (1.0 - uLightOff);
    vec3 col = a.rgb * vShade * light + vec3(spec) + em * mix(0.9, 1.35, uNight) + emitTerm * 0.12;
    outCol = vec4(col, a.a);
  }`;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  uMvp = gl.getUniformLocation(prog, 'uMvp');
  uNight = gl.getUniformLocation(prog, 'uNight');
  uEye = gl.getUniformLocation(prog, 'uEye');
  uAlphaCut = gl.getUniformLocation(prog, 'uAlphaCut');
  uLightOff = gl.getUniformLocation(prog, 'uLightOff');
  gl.useProgram(prog);
  gl.uniform1i(gl.getUniformLocation(prog, 'uAlbedo'), 0);
  gl.uniform1i(gl.getUniformLocation(prog, 'uEmissive'), 1);
  gl.uniform1i(gl.getUniformLocation(prog, 'uMat'), 2);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}

const slotTextures = [null, null, null];
function uploadAtlasTex(unit, bytes) {
  if (!gl) return;
  if (!slotTextures[unit]) slotTextures[unit] = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, slotTextures[unit]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

let cachedFaces = { top: null, side: null, bottom: null, accent: null };
let vao = null;
let vbo = null;
let vtxCount = 0;

function updateInteractBtn(spec) {
  const interactBtn = $('interactBtn');
  if (!interactBtn) return;
  if (spec?.interact?.kind === 'toggle_gate' || spec?.interact?.kind === 'toggle_light') {
    interactBtn.hidden = false;
    interactBtn.textContent = spec.interact.kind === 'toggle_gate'
      ? (toggledState ? (lang === 'en' ? 'Lower Gate' : '降下鐵柵') : (lang === 'en' ? 'Raise Gate' : '升起鐵柵'))
      : (toggledState ? (lang === 'en' ? 'Light On' : '點亮燈火') : (lang === 'en' ? 'Light Off' : '熄滅燈火'));
  } else {
    interactBtn.hidden = true;
  }
}

function rebuildPreviewFromSpec(spec) {
  const t = spec.textures || {};
  const topSpec = t.all || t.top || t.side;
  const sideSpec = t.all || t.side || t.top;
  const botSpec = t.all || t.bottom || sideSpec;
  const accSpec = t.accent || null;
  const baseSeed = simpleSeed(spec.key || 'block');
  cachedFaces = {
    top: topSpec ? rasterizeFace(topSpec, baseSeed ^ 0x11) : null,
    side: sideSpec ? rasterizeFace(sideSpec, baseSeed ^ 0x22) : null,
    bottom: botSpec ? rasterizeFace(botSpec, baseSeed ^ 0x33) : null,
    accent: accSpec ? rasterizeFace(accSpec, baseSeed ^ 0x44) : null,
  };
  drawChannelCanvas($('texTop'), cachedFaces.top, activeChannel);
  drawChannelCanvas($('texSide'), cachedFaces.side, activeChannel);
  drawChannelCanvas($('texBottom'), cachedFaces.bottom, activeChannel);
  drawChannelCanvas($('texAccent'), cachedFaces.accent, activeChannel);

  updateInteractBtn(spec);

  const boxes = spec.geometry?.type === 'sculpted' && Array.isArray(spec.geometry.boxes)
    ? spec.geometry.boxes
    : [{ min: [0, 0, 0], max: [1, 1, 1] }];
  $('blockMetaBadge').textContent = `${spec.key} · ${spec.geometry?.type === 'sculpted' ? `${boxes.length} boxes` : 'cube'} · ${spec.render}`;

  if (!gl || !prog) return;
  const aBytes = new Uint8Array(32 * 128 * 4);
  const eBytes = new Uint8Array(32 * 128 * 4);
  const mBytes = new Uint8Array(32 * 128 * 4);
  const order = ['top', 'side', 'bottom', 'accent'];
  for (let s = 0; s < 4; s++) {
    const fd = cachedFaces[order[s]] || cachedFaces.side || cachedFaces.top;
    if (!fd) continue;
    aBytes.set(fd.albedo, s * 32 * 32 * 4);
    eBytes.set(fd.emissive, s * 32 * 32 * 4);
    mBytes.set(fd.mat, s * 32 * 32 * 4);
  }
  uploadAtlasTex(0, aBytes);
  uploadAtlasTex(1, eBytes);
  uploadAtlasTex(2, mBytes);

  const gateOpen = spec.interact?.kind === 'toggle_gate' && toggledState;
  const lightOff = spec.interact?.kind === 'toggle_light' && toggledState;
  const slotMap = { top: 0, side: 1, bottom: 2, accent: accSpec ? 3 : 0 };
  const data = [];
  for (const bx of boxes) {
    if (gateOpen && bx.openHide) continue;
    if (lightOff && bx.litOnly) continue;
    let [x0, y0, z0] = bx.min;
    let [x1, y1, z1] = bx.max;
    if (gateOpen && bx.openLift) { y0 = Math.min(1, y0 + bx.openLift); y1 = Math.min(1, y1 + bx.openLift); if (y1 - y0 < 0.02) continue; }
    const topDx = bx.tilt?.[0] || 0;
    const topDz = bx.tilt?.[1] || 0;
    const em = lightOff ? [0, 0, 0] : (bx.emit ? [bx.emit[0] / 15, bx.emit[1] / 15, bx.emit[2] / 15] : [0, 0, 0]);
    const sh = bx.shade ?? 1;
    for (const [nrm, verts, faceKey] of FACE_DEFS) {
      const sl = bx.faceTile && slotMap[bx.faceTile] !== undefined ? slotMap[bx.faceTile] : slotMap[faceKey];
      const pushV = (v) => {
        const px = (v[0] ? x1 : x0) + (v[1] ? topDx : 0) - 0.5;
        const py = (v[1] ? y1 : y0) - 0.5;
        const pz = (v[2] ? z1 : z0) + (v[1] ? topDz : 0) - 0.5;
        data.push(px, py, pz, nrm[0], nrm[1], nrm[2], v[3], v[4], sl, sh, em[0], em[1], em[2]);
      };
      pushV(verts[0]); pushV(verts[1]); pushV(verts[2]);
      pushV(verts[0]); pushV(verts[2]); pushV(verts[3]);
    }
  }
  const f32 = new Float32Array(data);
  vtxCount = data.length / 13;
  if (!vao) vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  if (!vbo) vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, f32, gl.STATIC_DRAW);
  const stride = 13 * 4;
  const attrs = [['aPos', 3, 0], ['aNrm', 3, 12], ['aUv', 2, 24], ['aSlot', 1, 32], ['aShade', 1, 36], ['aEmit', 3, 40]];
  for (const [name, size, off] of attrs) {
    const loc = gl.getAttribLocation(prog, name);
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
    }
  }
}

function renderInfoCard(spec) {
  const card = $('infoCard');
  const title = lang === 'en' ? spec.enName : `${spec.name} · ${spec.enName}`;
  const desc = lang === 'en' ? spec.enDesc : spec.desc;
  const tags = [
    `ID ${spec.id ?? 'auto'}`,
    spec.category,
    spec.material,
    spec.render,
    spec.solid ? (lang === 'en' ? 'Solid' : '實體') : (lang === 'en' ? 'Passable' : '可穿越'),
  ];
  if (spec.emit) tags.push(`💡 ${Math.max(...spec.emit)}`);
  if (spec.enchantPower) tags.push(`📖 +${spec.enchantPower}`);
  if (spec.thermal) tags.push('🔥 Thermal');
  if (spec.interact?.kind) tags.push(`⚡ ${spec.interact.kind}`);

  let recHtml = '';
  if (Array.isArray(spec.recipes) && spec.recipes.length > 0) {
    recHtml = `<div class="recipe-box"><strong>${lang === 'en' ? 'Crafting Recipe' : '合成配方'}</strong><br>` +
      spec.recipes.map((r) => {
        if (r.pattern && r.key) {
          const mapStr = Object.entries(r.key).map(([k, v]) => `${escHtml(k)}=${escHtml(v)}`).join(', ');
          return `${r.pattern.map(escHtml).join(' / ')} (${mapStr}) → ×${escHtml(r.qty || 1)}`;
        }
        return `${(r.ingredients || []).map(([k, q]) => `${escHtml(k)}×${escHtml(q)}`).join(' + ')} → ×${escHtml(r.qty || 1)}`;
      }).join('<br>') + '</div>';
  }
  card.innerHTML = `<h2>${escHtml(title)}</h2><p class="info-desc">${escHtml(desc || '')}</p><div class="stat-tags">${tags.map((t) => `<span class="stat-tag">${escHtml(t)}</span>`).join('')}</div>${recHtml}`;
}

function swatchStyle(def) {
  const rgb = CUSTOM_TILES_RGB[def.tiles.side - 119] || CUSTOM_TILES_RGB[def.tiles.top - 119] || [140, 160, 180];
  return `background:rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function renderList() {
  const list = $('blockList');
  list.innerHTML = '';
  const q = query.trim().toLowerCase();
  for (const def of CUSTOM_BLOCK_DEFS) {
    if (filterCat !== 'all' && def.category !== filterCat) continue;
    if (q && !def.key.toLowerCase().includes(q) && !def.name.toLowerCase().includes(q) && !def.enName.toLowerCase().includes(q)) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'blk-item' + (def.id === selectedId ? ' active' : '');
    const geom = def.shape === 'custom' ? `${def.boxes.length} boxes` : 'cube';
    btn.innerHTML = `<div class="blk-swatch" style="${swatchStyle(def)}"></div><div class="blk-meta"><div class="blk-name">${escHtml(lang === 'en' ? def.enName : def.name)}</div><div class="blk-sub">#${escHtml(def.id)} ${escHtml(def.key)} · ${escHtml(geom)}</div></div>`;
    btn.onclick = () => selectSpec(fullSpecForDef(def), def.id, true);
    list.append(btn);
  }
}

function syncUndoBtn() {
  const b = $('undoSpecBtn');
  if (b) b.disabled = specUndoStack.length === 0;
}

function selectSpec(spec, id = null, pushHistory = false) {
  if (pushHistory && $('jsonEditor')?.value) {
    specUndoStack.push($('jsonEditor').value);
    if (specUndoStack.length > 30) specUndoStack.shift();
  }
  syncUndoBtn();
  selectedId = id;
  toggledState = false;
  currentSpec = spec;
  $('jsonEditor').value = JSON.stringify(spec, null, 2);
  renderList();
  validateAndApply();
}

function validateAndApply() {
  const box = $('validationBox');
  let parsed = null;
  try {
    parsed = JSON.parse($('jsonEditor').value);
  } catch (err) {
    box.className = 'validation err';
    box.textContent = `JSON Error: ${err.message}`;
    return false;
  }
  const v = validateBlockSpec(parsed);
  if (!v.ok) {
    box.className = 'validation err';
    box.textContent = v.errors.join('\n');
    return false;
  }
  box.className = 'validation ok';
  box.textContent = v.warnings.length ? `OK (warnings: ${v.warnings.join('; ')})` : (lang === 'en' ? 'Valid block spec — ready for blocks/*.block.json' : '規格驗證通過 — 可直接儲存至 blocks/*.block.json');
  currentSpec = parsed;
  renderInfoCard(parsed);
  rebuildPreviewFromSpec(parsed);
  return true;
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 2200);
}

function applyLang() {
  document.documentElement.lang = lang;
  $('langBtn').textContent = lang === 'en' ? '繁中' : 'EN';
  document.querySelectorAll('[data-zh]').forEach((el) => {
    el.textContent = lang === 'en' ? el.dataset.en : el.dataset.zh;
  });
  const steps = $('agentSteps');
  if (steps) {
    steps.innerHTML = lang === 'en'
      ? '<li>Click "Copy AI Agent Prompt" above and paste it to Antigravity / Codex / Claude Code</li><li>Have the Agent edit or add <code>blocks/*.block.json</code></li><li>Run <code>node tools/blockgen.mjs --build</code> to compile into the game, icons, wiki &amp; map studio</li>'
      : '<li>點擊右上「複製 AI Agent 提示詞」貼給 Antigravity / Codex / Claude Code</li><li>讓 Agent 編輯或新增 <code>blocks/*.block.json</code></li><li>執行 <code>node tools/blockgen.mjs --build</code> 編譯進遊戲、圖示、百科與地圖工坊</li>';
  }
  renderList();
  renderInfoCard(currentSpec);
  updateInteractBtn(currentSpec);
  validateAndApply();
}

// Wire UI
$('langBtn').onclick = () => { lang = lang === 'en' ? 'zh-Hant' : 'en'; applyLang(); };
$('blockSearch').oninput = (e) => { query = e.target.value; renderList(); };
$('catFilters').onclick = (e) => {
  const b = e.target.closest('button[data-cat]');
  if (!b) return;
  filterCat = b.dataset.cat;
  $('catFilters').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
  renderList();
};
$('channelPills').onclick = (e) => {
  const b = e.target.closest('button[data-ch]');
  if (!b) return;
  activeChannel = b.dataset.ch;
  $('channelPills').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
  drawChannelCanvas($('texTop'), cachedFaces.top, activeChannel);
  drawChannelCanvas($('texSide'), cachedFaces.side, activeChannel);
  drawChannelCanvas($('texBottom'), cachedFaces.bottom, activeChannel);
  drawChannelCanvas($('texAccent'), cachedFaces.accent, activeChannel);
};
$('tplGrid').onclick = (e) => {
  const b = e.target.closest('button[data-tpl]');
  if (!b) return;
  selectSpec(makeTemplateSpec(b.dataset.tpl), null, true);
  toast(lang === 'en' ? 'Loaded starter template' : '已載入範本規格');
};
$('spinBtn').onclick = () => { autoSpin = !autoSpin; $('spinBtn').classList.toggle('active', autoSpin); };
$('nightBtn').onclick = () => { nightMode = !nightMode; $('nightBtn').classList.toggle('active', nightMode); };
$('interactBtn').onclick = () => { toggledState = !toggledState; rebuildPreviewFromSpec(currentSpec); };
$('resetCamBtn').onclick = () => { yaw = 0.65; pitch = 0.36; dist = 2.65; };
$('jsonEditor').oninput = () => { clearTimeout(validateAndApply._t); validateAndApply._t = setTimeout(validateAndApply, 160); };
$('undoSpecBtn')?.addEventListener('click', () => {
  if (!specUndoStack.length) return;
  $('jsonEditor').value = specUndoStack.pop();
  syncUndoBtn();
  validateAndApply();
  toast(lang === 'en' ? 'Restored previous spec' : '已復原前一份規格');
});
$('importJsonBtn')?.addEventListener('click', () => $('importJsonFile')?.click());
$('importJsonFile')?.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    const text = await f.text();
    const parsed = JSON.parse(text);
    selectSpec(parsed, parsed.id ?? null, true);
    toast(lang === 'en' ? `Imported ${f.name}` : `已匯入 ${f.name}`);
  } catch (err) {
    toast(lang === 'en' ? `Import failed: ${err.message}` : `匯入失敗：${err.message}`);
  }
});
$('copyJsonBtn').onclick = async () => {
  await navigator.clipboard?.writeText($('jsonEditor').value).catch(() => {});
  toast(lang === 'en' ? 'Copied .block.json' : '已複製 JSON');
};
$('downloadJsonBtn').onclick = () => {
  if (!validateAndApply()) {
    toast(lang === 'en' ? 'Fix JSON validation errors before downloading' : '請先修正 JSON 驗證錯誤再下載');
    return;
  }
  const k = currentSpec.key || 'CustomBlock';
  const id = currentSpec.id ?? 'new';
  const blob = new Blob([$('jsonEditor').value], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${id}_${k}.block.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('copyPromptBtn').onclick = async () => {
  const text = buildBlockAiPrompt(CUSTOM_BLOCK_DEFS.map((d) => d.key));
  await navigator.clipboard?.writeText(text).catch(() => {});
  toast(lang === 'en' ? 'Copied AI Agent Prompt!' : '已複製 AI Agent 方塊規範提示詞！');
};

// Orbit controls
canvas3d.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; autoSpin = false; $('spinBtn').classList.remove('active'); canvas3d.setPointerCapture(e.pointerId); });
canvas3d.addEventListener('pointermove', (e) => {
  if (!drag) return;
  yaw = drag.yaw - (e.clientX - drag.x) * 0.01;
  pitch = Math.max(-1.2, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * 0.01));
});
canvas3d.addEventListener('pointerup', () => { drag = null; });
canvas3d.addEventListener('pointercancel', () => { drag = null; });
canvas3d.addEventListener('wheel', (e) => {
  e.preventDefault();
  dist = Math.max(1.4, Math.min(6.0, dist + e.deltaY * 0.002));
}, { passive: false });

function frame() {
  if (autoSpin) yaw += 0.008;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(canvas3d.clientWidth * dpr));
  const h = Math.max(1, Math.floor(canvas3d.clientHeight * dpr));
  if (canvas3d.width !== w || canvas3d.height !== h) { canvas3d.width = w; canvas3d.height = h; }
  if (gl && prog) {
    gl.viewport(0, 0, w, h);
    if (nightMode) gl.clearColor(0.03, 0.05, 0.09, 1);
    else gl.clearColor(0.09, 0.14, 0.19, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (vao && vtxCount > 0) {
      const eye = [Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 0.1, Math.cos(yaw) * Math.cos(pitch) * dist];
      const mvp = mat4Mul(mat4Persp(0.75, w / h, 0.1, 30), mat4LookAt(eye, [0, 0.0, 0]));
      const lightOff = currentSpec?.interact?.kind === 'toggle_light' && toggledState ? 1.0 : 0.0;
      gl.useProgram(prog);
      gl.uniformMatrix4fv(uMvp, false, mvp);
      gl.uniform1f(uNight, nightMode ? 1.0 : 0.0);
      if (uEye) gl.uniform3f(uEye, eye[0], eye[1], eye[2]);
      if (uAlphaCut) gl.uniform1f(uAlphaCut, currentSpec?.render === 'cutout' ? 0.5 : 0.05);
      if (uLightOff) gl.uniform1f(uLightOff, lightOff);
      const isTrans = currentSpec?.render === 'translucent';
      gl.depthMask(!isTrans);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, vtxCount);
      if (isTrans) gl.depthMask(true);
    }
  }
  requestAnimationFrame(frame);
}

selectSpec(currentSpec, selectedId);
frame();
