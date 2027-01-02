// AI-Agent 方塊 DSL 驗證器與 32×32 多層次 PBR 貼圖合成引擎（純邏輯，零 DOM）。
import { hash, fbm2 } from './noise.js';

export const BLOCK_FORMAT = 'above-the-world-block';
export const BLOCK_VERSION = 1;
export const CUSTOM_BLOCK_ID_MIN = 104;
export const CUSTOM_BLOCK_ID_MAX = 255;
export const CUSTOM_TILE_ID_MIN = 119;
export const CUSTOM_TILE_ID_MAX = 255;

export const VALID_CATEGORIES = Object.freeze(['architecture', 'decor', 'lighting', 'furniture', 'arcane']);
export const VALID_MATERIALS = Object.freeze(['stone', 'wood', 'glass', 'metal', 'crystal', 'fabric', 'leaves']);
export const VALID_RENDERS = Object.freeze(['opaque', 'cutout', 'translucent']);
export const VALID_TOOLS = Object.freeze(['any', 'pickaxe', 'axe', 'shovel', 'shears']);
export const VALID_INTERACTS = Object.freeze(['toggle_gate', 'toggle_light', 'rest_throne', 'buff_aura', 'lore_archive']);
export const VALID_LAYER_TYPES = Object.freeze([
  'fill', 'gradient', 'noise', 'fbm', 'veins', 'masonry', 'fluting',
  'bookshelf', 'stained_glass', 'mosaic', 'woodgrain', 'metal', 'moss',
  'border', 'frame', 'arch', 'filigree', 'rune',
  'rect', 'circle', 'ring', 'diamond', 'line', 'stripes', 'checker', 'pixelGrid',
]);

const clamp = (v, lo = 0, hi = 255) => Math.max(lo, Math.min(hi, Math.round(v)));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const isRgb = (a) => Array.isArray(a) && a.length === 3 && a.every((n) => typeof n === 'number' && Number.isFinite(n));
const isVec3 = (a) => Array.isArray(a) && a.length === 3 && a.every((n) => typeof n === 'number' && Number.isFinite(n));
const isBox6 = (a) => Array.isArray(a) && a.length === 6 && a.every((n) => typeof n === 'number' && Number.isFinite(n));

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
}

function hash1(n, seed) {
  let h = Math.imul(n | 0, 374761393) ^ (seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-8) return Math.hypot(px - x1, py - y1);
  const t = clamp01(((px - x1) * dx + (py - y1) * dy) / len2);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function validateTextureSpec(tex, label, errors) {
  if (!tex || typeof tex !== 'object' || Array.isArray(tex)) {
    errors.push(`${label} must be an object`);
    return;
  }
  if (!isRgb(tex.baseRgb)) {
    errors.push(`${label}.baseRgb must be [r,g,b]`);
  }
  if (tex.alpha !== undefined && (typeof tex.alpha !== 'number' || tex.alpha < 0 || tex.alpha > 1)) {
    errors.push(`${label}.alpha must be 0..1`);
  }
  if (tex.layers !== undefined) {
    if (!Array.isArray(tex.layers)) {
      errors.push(`${label}.layers must be an array`);
      return;
    }
    for (let i = 0; i < tex.layers.length; i++) {
      const ly = tex.layers[i];
      if (!ly || typeof ly !== 'object' || !VALID_LAYER_TYPES.includes(ly.type)) {
        errors.push(`${label}.layers[${i}].type invalid: ${ly?.type}`);
      } else if (ly.type === 'pixelGrid') {
        if (!Array.isArray(ly.rows) || (ly.rows.length !== 16 && ly.rows.length !== 32)) {
          errors.push(`${label}.layers[${i}].rows must have 16 or 32 strings`);
        }
        if (!ly.palette || typeof ly.palette !== 'object') {
          errors.push(`${label}.layers[${i}].palette must be an object`);
        }
      }
    }
  }
}

export function validateBlockSpec(spec) {
  const errors = [];
  const warnings = [];
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return { ok: false, errors: ['Spec must be a JSON object'], warnings };
  }
  if (spec.format !== BLOCK_FORMAT) errors.push(`format must be "${BLOCK_FORMAT}"`);
  if (spec.version !== BLOCK_VERSION) errors.push(`version must be ${BLOCK_VERSION}`);
  if (typeof spec.key !== 'string' || !/^[A-Z][A-Za-z0-9]{1,31}$/.test(spec.key)) {
    errors.push('key must be PascalCase alphanumeric (2..32 chars)');
  }
  if (spec.id !== undefined) {
    if (!Number.isInteger(spec.id) || spec.id < CUSTOM_BLOCK_ID_MIN || spec.id > CUSTOM_BLOCK_ID_MAX) {
      errors.push(`id must be an integer in ${CUSTOM_BLOCK_ID_MIN}..${CUSTOM_BLOCK_ID_MAX}`);
    }
  }
  if (typeof spec.name !== 'string' || !spec.name.trim()) errors.push('name (zh-Hant) is required');
  if (typeof spec.enName !== 'string' || !spec.enName.trim()) errors.push('enName (English) is required');
  if (typeof spec.desc !== 'string' || !spec.desc.trim()) errors.push('desc (zh-Hant) is required');
  if (typeof spec.enDesc !== 'string' || !spec.enDesc.trim()) errors.push('enDesc (English) is required');
  if (!VALID_CATEGORIES.includes(spec.category)) errors.push(`category must be one of ${VALID_CATEGORIES.join('|')}`);
  if (!VALID_MATERIALS.includes(spec.material)) errors.push(`material must be one of ${VALID_MATERIALS.join('|')}`);
  if (!VALID_RENDERS.includes(spec.render)) errors.push(`render must be one of ${VALID_RENDERS.join('|')}`);
  if (typeof spec.solid !== 'boolean') errors.push('solid must be boolean');
  if (typeof spec.hardness !== 'number' || !Number.isFinite(spec.hardness) || spec.hardness < 0) {
    errors.push('hardness must be a non-negative number');
  }
  if (!VALID_TOOLS.includes(spec.tool)) errors.push(`tool must be one of ${VALID_TOOLS.join('|')}`);
  if (!Number.isInteger(spec.minTier) || spec.minTier < 0 || spec.minTier > 5) {
    errors.push('minTier must be an integer in 0..5');
  }
  if (spec.emit !== undefined && spec.emit !== null) {
    if (!isVec3(spec.emit) || !spec.emit.every((v) => v >= 0 && v <= 15)) {
      errors.push('emit must be [r,g,b] in 0..15');
    }
  }
  if (spec.enchantPower !== undefined && (typeof spec.enchantPower !== 'number' || spec.enchantPower < 0 || spec.enchantPower > 5)) {
    errors.push('enchantPower must be 0..5');
  }
  if (spec.interact !== undefined && spec.interact !== null) {
    if (typeof spec.interact !== 'object' || !VALID_INTERACTS.includes(spec.interact.kind)) {
      errors.push(`interact.kind must be one of ${VALID_INTERACTS.join('|')}`);
    }
  }

  // Textures
  if (!spec.textures || typeof spec.textures !== 'object') {
    errors.push('textures object is required');
  } else {
    if (spec.textures.all) {
      validateTextureSpec(spec.textures.all, 'textures.all', errors);
    } else {
      if (!spec.textures.top) errors.push('textures.top is required (or use textures.all)');
      else validateTextureSpec(spec.textures.top, 'textures.top', errors);
      if (!spec.textures.side) errors.push('textures.side is required (or use textures.all)');
      else validateTextureSpec(spec.textures.side, 'textures.side', errors);
      if (!spec.textures.bottom) errors.push('textures.bottom is required (or use textures.all)');
      else validateTextureSpec(spec.textures.bottom, 'textures.bottom', errors);
    }
    if (spec.textures.accent) validateTextureSpec(spec.textures.accent, 'textures.accent', errors);
  }

  // Geometry
  if (!spec.geometry || typeof spec.geometry !== 'object') {
    errors.push('geometry object is required');
  } else if (spec.geometry.type === 'cube') {
    // Valid cube
  } else if (spec.geometry.type === 'sculpted') {
    if (!Array.isArray(spec.geometry.boxes) || spec.geometry.boxes.length === 0) {
      errors.push('sculpted geometry requires non-empty boxes array');
    } else if (spec.geometry.boxes.length > 36) {
      errors.push('sculpted geometry supports at most 36 boxes per block');
    } else {
      for (let i = 0; i < spec.geometry.boxes.length; i++) {
        const bx = spec.geometry.boxes[i];
        if (!bx || !isVec3(bx.min) || !isVec3(bx.max)) {
          errors.push(`geometry.boxes[${i}] requires min/max [x,y,z]`);
          continue;
        }
        if (bx.min[0] >= bx.max[0] || bx.min[1] >= bx.max[1] || bx.min[2] >= bx.max[2]) {
          errors.push(`geometry.boxes[${i}] min must be strictly less than max`);
        }
        if (bx.min.some((v) => v < -0.5 || v > 1.5) || bx.max.some((v) => v < -0.5 || v > 1.5)) {
          errors.push(`geometry.boxes[${i}] coordinates must stay within -0.5..1.5`);
        }
        if (bx.faceTile && !['all', 'top', 'side', 'bottom', 'accent'].includes(bx.faceTile)) {
          errors.push(`geometry.boxes[${i}].faceTile invalid: ${bx.faceTile}`);
        }
        if (bx.emit !== undefined && bx.emit !== null && (!isVec3(bx.emit) || !bx.emit.every((v) => v >= 0 && v <= 15))) {
          errors.push(`geometry.boxes[${i}].emit must be [r,g,b] in 0..15`);
        }
      }
    }
    if (spec.geometry.collisionBox !== undefined && spec.geometry.collisionBox !== null && !isBox6(spec.geometry.collisionBox)) {
      errors.push('geometry.collisionBox must be [x0,y0,z0,x1,y1,z1]');
    }
    if (spec.geometry.highlightBox !== undefined && spec.geometry.highlightBox !== null && !isBox6(spec.geometry.highlightBox)) {
      errors.push('geometry.highlightBox must be [x0,y0,z0,x1,y1,z1]');
    }
  } else {
    errors.push(`geometry.type must be "cube" or "sculpted"`);
  }

  // Recipes
  if (spec.recipes !== undefined) {
    if (!Array.isArray(spec.recipes)) {
      errors.push('recipes must be an array');
    } else {
      for (let i = 0; i < spec.recipes.length; i++) {
        const r = spec.recipes[i];
        if (!r || typeof r !== 'object') {
          errors.push(`recipes[${i}] must be an object`);
          continue;
        }
        if (!r.id || typeof r.id !== 'string') errors.push(`recipes[${i}].id is required`);
        if (!r.pattern && !r.ingredients) errors.push(`recipes[${i}] needs pattern or ingredients`);
        if (r.pattern) {
          if (!Array.isArray(r.pattern) || !r.pattern.length || !r.key || typeof r.key !== 'object') {
            errors.push(`recipes[${i}] shaped recipe needs pattern[] and key{}`);
          }
        }
        if (r.qty !== undefined && (!Number.isInteger(r.qty) || r.qty < 1 || r.qty > 64)) {
          errors.push(`recipes[${i}].qty must be 1..64`);
        }
      }
    }
  }

  if (spec.synergies !== undefined && !Array.isArray(spec.synergies)) {
    errors.push('synergies must be an array');
  }

  if (spec.render === 'opaque' && spec.geometry?.type === 'sculpted') {
    warnings.push('sculpted blocks normally use render: "cutout" so light passes cleanly');
  }

  return { ok: errors.length === 0, errors, warnings };
}

function applyBlend(st, r, g, b, w, ly, emScale = 1) {
  if (w <= 0) return;
  const a = clamp01(w);
  st.r = lerp(st.r, r, a);
  st.g = lerp(st.g, g, a);
  st.b = lerp(st.b, b, a);
  if (ly.alpha !== undefined) st.alpha = lerp(st.alpha, ly.alpha, a);
  if (ly.rough !== undefined) st.rough = lerp(st.rough, ly.rough, a);
  if (ly.height !== undefined) st.height = lerp(st.height, ly.height, a);
  if (ly.spec !== undefined) st.spec = lerp(st.spec, ly.spec, a);
  if (ly.emit && isRgb(ly.emit)) {
    st.er = Math.max(st.er, ly.emit[0] * emScale * a);
    st.eg = Math.max(st.eg, ly.emit[1] * emScale * a);
    st.eb = Math.max(st.eb, ly.emit[2] * emScale * a);
  }
}

function foldSym(u, v, ly) {
  let x = u;
  let y = v;
  if (ly.mirrorX) x = x > 0.5 ? 1 - x : x;
  if (ly.mirrorY) y = y > 0.5 ? 1 - y : y;
  if (ly.radialSym === 4) {
    x = Math.abs(u - 0.5) + 0.5;
    y = Math.abs(v - 0.5) + 0.5;
  } else if (ly.radialSym === 8) {
    let dx = Math.abs(u - 0.5);
    let dy = Math.abs(v - 0.5);
    if (dy > dx) { const tmp = dx; dx = dy; dy = tmp; }
    x = 0.5 + dx;
    y = 0.5 + dy;
  }
  return [x, y];
}

function applyLayer(st, ly, u, v, seed, grainScale, emScale, tileSize) {
  const t = ly.type;
  const col = isRgb(ly.color) ? ly.color : [200, 200, 200];

  if (t === 'fill') {
    applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    return;
  }

  if (t === 'gradient') {
    const c0 = isRgb(ly.from) ? ly.from : [st.r, st.g, st.b];
    const c1 = isRgb(ly.to) ? ly.to : col;
    const dir = ly.dir || 'vertical';
    let gt = v;
    if (dir === 'horizontal') gt = u;
    else if (dir === 'diagonal') gt = (u + v) * 0.5;
    else if (dir === 'radial') gt = clamp01(Math.hypot(u - 0.5, v - 0.5) * 2);
    const w = ly.opacity ?? 1;
    applyBlend(st, lerp(c0[0], c1[0], gt), lerp(c0[1], c1[1], gt), lerp(c0[2], c1[2], gt), w, ly, emScale);
    return;
  }

  if (t === 'noise' || t === 'fbm') {
    const sc = ly.scale ?? 0.25;
    const oct = ly.octaves ?? (t === 'fbm' ? 3 : 1);
    const n = t === 'fbm'
      ? fbm2(u + seed * 0.013, v + seed * 0.029, seed, sc, oct)
      : hash(Math.floor(u * tileSize), Math.floor(v * tileSize), seed);
    const delta = (n - 0.5) * 2 * (ly.strength ?? 14) * grainScale;
    st.r += delta;
    st.g += delta;
    st.b += delta;
    if (ly.heightStrength) st.height += (n - 0.5) * 2 * ly.heightStrength;
    if (ly.roughStrength) st.rough += (n - 0.5) * 2 * ly.roughStrength;
    return;
  }

  if (t === 'veins') {
    const freq = ly.freq ?? 3.6;
    const warp = ly.warp ?? 2.4;
    const thick = ly.thickness ?? 0.065;
    const f1 = fbm2(u * freq, v * freq, seed ^ 0x1234, 0.9, 3);
    const f2 = fbm2(u * freq * 1.9 + 5.3, v * freq * 1.9 + 1.7, seed ^ 0x5678, 0.9, 2);
    const wave = Math.sin((u * 1.3 + v * 0.9) * freq * 3.14159 + (f1 - 0.5) * warp * 6.28318 + (f2 - 0.5) * 2.2);
    const mask = 1 - smoothstep(thick * 0.4, thick * 1.8, Math.abs(wave));
    const secondary = (1 - smoothstep(0.02, 0.14, Math.abs(Math.sin((u * 0.7 - v * 1.4) * freq * 2.6 + f2 * 5.0)))) * 0.45;
    const m = Math.max(mask, secondary) * (ly.opacity ?? 0.95);
    if (m > 0.01) {
      applyBlend(st, col[0], col[1], col[2], m, {
        rough: ly.rough, height: ly.height, spec: ly.spec,
        emit: ly.emit ? [ly.emit[0] * emScale, ly.emit[1] * emScale, ly.emit[2] * emScale] : undefined,
      });
    }
    return;
  }

  if (t === 'masonry') {
    const rows = ly.rows ?? 4;
    const cols = ly.cols ?? 2;
    const mortarW = ly.mortar ?? 0.06;
    const mortarY = mortarW * (cols / rows) * 1.2;
    const mCol = isRgb(ly.mortarColor) ? ly.mortarColor : [188, 182, 170];
    const ry = v * rows;
    const rowIdx = Math.floor(ry);
    const fy = ry - rowIdx;
    const stagger = (rowIdx & 1) ? 0.5 : 0;
    const rx = u * cols + stagger;
    const colIdx = Math.floor(rx);
    const fx = rx - colIdx;
    const inMortar = fx < mortarW || fx > 1 - mortarW || fy < mortarY || fy > 1 - mortarY;
    const bh = hash(colIdx, rowIdx, seed ^ 0x3b71);
    if (inMortar) {
      const mEmit = isRgb(ly.inlayEmit) ? [ly.inlayEmit[0] * emScale, ly.inlayEmit[1] * emScale, ly.inlayEmit[2] * emScale] : undefined;
      applyBlend(st, mCol[0], mCol[1], mCol[2], ly.mortarOpacity ?? 0.95, {
        height: ly.mortarHeight ?? 62,
        rough: ly.mortarRough ?? 220,
        spec: ly.mortarSpec ?? (mEmit ? 210 : 12),
        emit: mEmit,
      });
      return;
    }
    // Brick variation + sculpted bevel
    const vary = (bh - 0.5) * 2 * (ly.vary ?? 14);
    st.r += vary;
    st.g += vary * 0.95;
    st.b += vary * 0.9;
    const edgeDist = Math.min(fx - mortarW, 1 - mortarW - fx, (fy - mortarY) * 1.0, (1 - mortarY - fy) * 1.0);
    const bevel = ly.bevel ?? 0.14;
    if (edgeDist < bevel) {
      const bt = 1 - edgeDist / bevel;
      const topSide = (fy < 0.5 || fx < 0.5) ? 1 : -1;
      const shade = topSide * bt * 20;
      st.r += shade;
      st.g += shade;
      st.b += shade;
      st.height -= bt * 46;
    } else {
      st.height += 24 + (bh - 0.5) * 18;
    }
    if (ly.cornerStudColor && isRgb(ly.cornerStudColor)) {
      const cx = Math.min(fx - mortarW, 1 - mortarW - fx);
      const cy = Math.min(fy - mortarW, 1 - mortarW - fy);
      if (cx > 0.04 && cx < 0.12 && cy > 0.08 && cy < 0.18) {
        applyBlend(st, ly.cornerStudColor[0], ly.cornerStudColor[1], ly.cornerStudColor[2], 0.92, {
          height: 235, rough: 48, spec: 230,
        });
      }
    }
    return;
  }

  if (t === 'fluting') {
    const count = ly.count ?? 6;
    const depth = ly.depth ?? 28;
    const bandY = Array.isArray(ly.bandY) ? ly.bandY : [0.08, 0.92];
    const bandW = ly.bandWidth ?? 0.055;
    const onBand = bandY.some((by) => Math.abs(v - by) < bandW);
    if (onBand && isRgb(ly.bandColor)) {
      const bevel = Math.cos(((v - bandY.find((by) => Math.abs(v - by) < bandW)) / bandW) * Math.PI * 0.5);
      applyBlend(st, ly.bandColor[0] + bevel * 24, ly.bandColor[1] + bevel * 20, ly.bandColor[2] + bevel * 10, 0.96, {
        height: 228 + bevel * 18, rough: 52, spec: ly.bandSpec ?? 225,
      });
      return;
    }
    const ph = u * count * Math.PI * 2;
    const flute = Math.cos(ph);
    const groove = Math.pow(Math.max(0, -flute), 0.7);
    const ridge = Math.pow(Math.max(0, flute), 1.4);
    st.r += ridge * depth * 0.85 - groove * depth * 1.1;
    st.g += ridge * depth * 0.82 - groove * depth * 1.05;
    st.b += ridge * depth * 0.76 - groove * depth * 0.98;
    st.height = clamp(st.height + ridge * 55 - groove * 72);
    st.spec = clamp(st.spec + ridge * 42);
    return;
  }

  if (t === 'bookshelf') {
    const frameC = isRgb(ly.frameColor) ? ly.frameColor : [98, 62, 34];
    const trimC = isRgb(ly.trimColor) ? ly.trimColor : [232, 188, 78];
    const pal = Array.isArray(ly.bookPalette) && ly.bookPalette.length > 0 ? ly.bookPalette : [
      [158, 36, 44], [38, 86, 146], [42, 118, 74], [126, 52, 142],
      [182, 118, 36], [134, 48, 38], [52, 114, 134], [88, 62, 128],
    ];
    // Outer frame & shelf ledges
    const sideBorder = u < 0.08 || u > 0.92;
    const rowIdx = Math.floor(v * 3);
    const fv = (v * 3) - rowIdx;
    const isLedge = v < 0.07 || v > 0.93 || fv < 0.14 || fv > 0.94;
    if (sideBorder || isLedge) {
      const grain = (fbm2(u * 6, v * 18, seed ^ 0x412, 0.8, 2) - 0.5) * 18;
      const isTrim = (Math.abs(u - 0.08) < 0.025 || Math.abs(u - 0.92) < 0.025 || (isLedge && fv > 0.08 && fv < 0.15));
      if (isTrim) {
        applyBlend(st, trimC[0], trimC[1], trimC[2], 0.98, { height: 226, rough: 52, spec: 232 });
      } else {
        applyBlend(st, frameC[0] + grain, frameC[1] + grain * 0.8, frameC[2] + grain * 0.6, 1, { height: 206, rough: 148, spec: 55 });
      }
      return;
    }
    // Recessed shelf dark interior + 7..9 books per shelf
    const innerU = (u - 0.08) / 0.84;
    const bookSlots = 8;
    const slotF = innerU * bookSlots;
    const bi = Math.floor(slotF);
    const bu = slotF - bi;
    const bhHash = hash(bi, rowIdx, seed ^ 0x771);
    const bTop = 0.18 + (bhHash * 0.18);
    if (fv < bTop) {
      // Dark shadow cavity behind books
      applyBlend(st, 22, 16, 20, 1, { height: 28, rough: 245, spec: 0 });
      return;
    }
    const tiltGap = bu < 0.08 || bu > 0.94;
    if (tiltGap) {
      applyBlend(st, 28, 20, 22, 1, { height: 64, rough: 240, spec: 0 });
      return;
    }
    const pc = pal[Math.floor(hash(bi + 3, rowIdx * 5, seed ^ 0x991) * pal.length) % pal.length];
    const spineRound = Math.sin(bu * Math.PI);
    const isBand = Math.abs(fv - (bTop + 0.14)) < 0.045 || Math.abs(fv - 0.78) < 0.045;
    if (isBand) {
      applyBlend(st, trimC[0], trimC[1], trimC[2], 0.96, {
        height: 190 + spineRound * 22, rough: 58, spec: 220,
        emit: [trimC[0] * 0.12 * emScale, trimC[1] * 0.10 * emScale, trimC[2] * 0.04 * emScale],
      });
    } else {
      const sh = 0.74 + spineRound * 0.36;
      const gn = (hash(Math.floor(u * tileSize), Math.floor(v * tileSize), seed) - 0.5) * 10;
      applyBlend(st, pc[0] * sh + gn, pc[1] * sh + gn, pc[2] * sh + gn, 1, {
        height: 145 + spineRound * 35, rough: 155, spec: 48,
      });
    }
    return;
  }

  if (t === 'stained_glass') {
    const leadC = isRgb(ly.leadColor) ? ly.leadColor : [32, 34, 46];
    const leadW = ly.leadWidth ?? 0.042;
    const pAlpha = ly.paneAlpha ?? 0.68;
    const emStr = (ly.emitStrength ?? 0.72) * emScale;
    const style = ly.style || 'rose';
    const pal = Array.isArray(ly.palette) && ly.palette.length > 0 ? ly.palette : [
      [56, 132, 245], [224, 62, 92], [248, 198, 64], [76, 212, 224], [148, 86, 234],
    ];
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const frameEdge = Math.min(u, 1 - u, v, 1 - v);
    let isLead = frameEdge < leadW * 1.45;
    let paneIdx = 0;

    if (style === 'rose') {
      const ring1 = Math.abs(r - 0.17) < leadW * 0.62;
      const ring2 = Math.abs(r - 0.33) < leadW * 0.68;
      const ring3 = Math.abs(r - 0.44) < leadW * 0.78;
      const spokeA = Math.abs(Math.sin(ang * 4)) * r;
      const spokeB = Math.abs(Math.sin(ang * 8)) * r;
      if (ring1 || ring2 || ring3 || (r > 0.17 && r < 0.44 && spokeA < leadW * 0.55) || (r > 0.33 && r < 0.44 && spokeB < leadW * 0.42)) {
        isLead = true;
      }
      const sector = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 8);
      if (r < 0.17) paneIdx = 2; // golden sun center
      else if (r < 0.33) paneIdx = (sector & 1) ? 1 : 0;
      else if (r < 0.44) paneIdx = (sector % 3 === 0) ? 3 : ((sector & 1) ? 4 : 2);
      else paneIdx = ((u > 0.5) ^ (v > 0.5)) ? 0 : 4;
    } else if (style === 'lancet') {
      const archCenter = v < 0.42 ? Math.hypot(dx * 1.08, v - 0.42) : Math.abs(dx * 1.08);
      if (Math.abs(archCenter - 0.36) < leadW * 0.75 || Math.abs(dx) < leadW * 0.55 || Math.abs(v - 0.42) < leadW * 0.55) {
        isLead = true;
      }
      paneIdx = archCenter > 0.36 ? 0 : (Math.floor(v * 5 + Math.abs(dx) * 4) % pal.length);
    } else {
      const dm = Math.abs(dx) + Math.abs(dy);
      if (Math.abs((dm * 4) % 1) < leadW * 2.2) isLead = true;
      paneIdx = Math.floor(dm * 4) % pal.length;
    }

    if (isLead) {
      applyBlend(st, leadC[0], leadC[1], leadC[2], 1, {
        alpha: 1, height: 224, rough: 96, spec: 168,
      });
    } else {
      const pc = pal[paneIdx % pal.length];
      const jewel = 0.84 + 0.24 * fbm2(u * 9, v * 9, seed ^ 0x82a, 0.7, 2);
      const specGlint = Math.pow(Math.max(0, 1 - Math.abs((u + v) - 0.85) * 4.5), 2) * 32;
      st.r = clamp(pc[0] * jewel + specGlint);
      st.g = clamp(pc[1] * jewel + specGlint);
      st.b = clamp(pc[2] * jewel + specGlint);
      st.alpha = pAlpha;
      st.er = clamp(pc[0] * emStr);
      st.eg = clamp(pc[1] * emStr);
      st.eb = clamp(pc[2] * emStr);
      st.height = 108;
      st.rough = 28;
      st.spec = ly.spec ?? 238;
    }
    return;
  }

  if (t === 'mosaic') {
    const pC = isRgb(ly.primary) ? ly.primary : [236, 232, 224];
    const sC = isRgb(ly.secondary) ? ly.secondary : [38, 66, 134];
    const gC = isRgb(ly.gold) ? ly.gold : [238, 194, 72];
    const grC = isRgb(ly.grout) ? ly.grout : [88, 86, 94];
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    const edge = Math.min(u, 1 - u, v, 1 - v);

    // Subtle tile tesserae grout grid
    const gx = (u * 16) % 1;
    const gy = (v * 16) % 1;
    const grout = gx < 0.08 || gy < 0.08;
    const oct = Math.max(adx, ady, (adx + ady) * 0.707);

    let mc = pC;
    let mSpec = 128;
    let mRough = 72;
    let mHeight = 165;
    if (edge < 0.06 || (edge > 0.11 && edge < 0.15) || Math.abs(oct - 0.31) < 0.032 || (r > 0.08 && r < 0.125)) {
      mc = gC; mSpec = 236; mRough = 44; mHeight = 196;
    } else if (edge < 0.11 || (oct < 0.31 && (adx < 0.07 || ady < 0.07 || Math.abs(adx - ady) < 0.055))) {
      mc = sC; mSpec = 178; mRough = 56; mHeight = 174;
    } else if (r < 0.08) {
      mc = gC; mSpec = 244; mRough = 38; mHeight = 204;
    } else if (Math.abs(adx - ady) < 0.14 && adx > 0.25 && ady > 0.25) {
      mc = sC; mSpec = 165; mRough = 60; mHeight = 170;
    }
    if (grout) {
      applyBlend(st, lerp(mc[0], grC[0], 0.55), lerp(mc[1], grC[1], 0.55), lerp(mc[2], grC[2], 0.55), 0.9, {
        height: 112, rough: 195, spec: 24,
      });
    } else {
      const gn = (fbm2(u * 8, v * 8, seed, 0.9, 2) - 0.5) * 14;
      applyBlend(st, mc[0] + gn, mc[1] + gn, mc[2] + gn, 1, {
        height: mHeight, rough: mRough, spec: mSpec,
      });
    }
    return;
  }

  if (t === 'woodgrain') {
    const baseC = isRgb(ly.color) ? ly.color : [st.r, st.g, st.b];
    const dark = isRgb(ly.dark) ? ly.dark : [baseC[0] * 0.65, baseC[1] * 0.65, baseC[2] * 0.65];
    const axis = ly.axis || 'horizontal';
    const a = axis === 'vertical' ? u : v;
    const b = axis === 'vertical' ? v : u;
    const planks = ly.planks ?? 4;
    const pIdx = Math.floor(a * planks);
    const pf = a * planks - pIdx;
    if (pf < 0.05 || pf > 0.95) {
      applyBlend(st, dark[0] * 0.55, dark[1] * 0.55, dark[2] * 0.55, 0.95, { height: 78, rough: 220, spec: 10 });
      return;
    }
    const ring = Math.sin((a * 16 + fbm2(b * 3, a * 12, seed ^ (pIdx * 97), 0.8, 3) * 3.8) * Math.PI);
    const gt = clamp01(0.5 + 0.5 * ring);
    applyBlend(st, lerp(dark[0], baseC[0], gt), lerp(dark[1], baseC[1], gt), lerp(dark[2], baseC[2], gt), ly.opacity ?? 1, {
      height: 128 + gt * 38, rough: ly.rough ?? 156, spec: ly.spec ?? 48,
    });
    return;
  }

  if (t === 'metal') {
    const baseC = isRgb(ly.color) ? ly.color : [st.r, st.g, st.b];
    const hi = isRgb(ly.highlight) ? ly.highlight : [Math.min(255, baseC[0] + 55), Math.min(255, baseC[1] + 55), Math.min(255, baseC[2] + 55)];
    const brush = fbm2(u * 2, v * 28, seed ^ 0x229, 0.6, 2);
    const sheen = Math.pow(Math.max(0, Math.sin((u + v * 0.6) * Math.PI)), 2) * 0.35;
    const gt = clamp01(brush * 0.5 + sheen);
    applyBlend(st, lerp(baseC[0], hi[0], gt), lerp(baseC[1], hi[1], gt), lerp(baseC[2], hi[2], gt), ly.opacity ?? 1, {
      height: 155 + brush * 30, rough: ly.rough ?? 58, spec: ly.spec ?? 228,
    });
    if (ly.rivets) {
      const pts = [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]];
      for (const [rx, ry] of pts) {
        const d = Math.hypot(u - rx, v - ry);
        if (d < 0.055) {
          const dome = Math.sqrt(Math.max(0, 1 - (d / 0.055) ** 2));
          applyBlend(st, hi[0] + dome * 28, hi[1] + dome * 28, hi[2] + dome * 28, 1, {
            height: 215 + dome * 32, rough: 40, spec: 248,
          });
        }
      }
    }
    return;
  }

  if (t === 'moss') {
    const dark = isRgb(ly.dark) ? ly.dark : [36, 74, 34];
    const cov = ly.coverage ?? 0.36;
    const edgeBias = ly.edgeBias ?? 0.55;
    const n = fbm2(u * 5.2, v * 5.2, seed ^ 0x55a1, 0.9, 3);
    const seamBias = Math.max(0, 1 - Math.min(u, 1 - u, v, 1 - v) * 4.5) * edgeBias;
    const dropBias = clamp01((v - 0.55) * 1.4) * edgeBias * 0.65;
    const val = n + seamBias + dropBias;
    if (val > (1 - cov)) {
      const mt = smoothstep(1 - cov, 1.15 - cov, val);
      const leaf = hash(Math.floor(u * tileSize), Math.floor(v * tileSize), seed ^ 0x91);
      applyBlend(st, lerp(dark[0], col[0], leaf * 0.85 + 0.15), lerp(dark[1], col[1], leaf * 0.85 + 0.15), lerp(dark[2], col[2], leaf * 0.85 + 0.15), mt * (ly.opacity ?? 0.92), {
        height: 175 + leaf * 44, rough: 226, spec: 12,
      });
    }
    return;
  }

  if (t === 'border' || t === 'frame') {
    const w = ly.width ?? 0.08;
    const inset = ly.inset ?? 0;
    const dEdge = Math.min(u - inset, 1 - inset - u, v - inset, 1 - inset - v);
    if (w > 0 && dEdge >= 0 && dEdge <= w) {
      const hi = isRgb(ly.highlight) ? ly.highlight : [col[0] + 28, col[1] + 26, col[2] + 18];
      const sh = isRgb(ly.shadow) ? ly.shadow : [col[0] * 0.58, col[1] * 0.58, col[2] * 0.58];
      const isLitSide = (u < 0.5 && v < 0.5) || dEdge < w * 0.35;
      const bc = isLitSide ? hi : sh;
      const bevelT = Math.sin((dEdge / w) * Math.PI);
      applyBlend(st, lerp(bc[0], col[0], 0.55), lerp(bc[1], col[1], 0.55), lerp(bc[2], col[2], 0.55), ly.opacity ?? 0.96, {
        height: (ly.height ?? 206) + bevelT * 28,
        rough: ly.rough ?? 70,
        spec: ly.spec ?? 180,
        emit: ly.emit ? [ly.emit[0] * emScale, ly.emit[1] * emScale, ly.emit[2] * emScale] : undefined,
      });
      if (ly.cornerStuds) {
        const cx = Math.min(u - inset, 1 - inset - u);
        const cy = Math.min(v - inset, 1 - inset - v);
        if (cx < w && cy < w && Math.hypot(cx - w * 0.5, cy - w * 0.5) < w * 0.32) {
          applyBlend(st, hi[0], hi[1], hi[2], 1, { height: 244, rough: 38, spec: 245 });
        }
      }
    }
    return;
  }

  if (t === 'arch') {
    const thick = ly.thickness ?? 0.1;
    const dx = u - 0.5;
    const archR = 0.38;
    const inCurve = v <= 0.52 ? Math.abs(Math.hypot(dx, v - 0.52) - archR) < thick : Math.abs(Math.abs(dx) - archR) < thick;
    if (inCurve) {
      const isKey = v < 0.24 && Math.abs(dx) < 0.085 && isRgb(ly.keystoneColor);
      const ac = isKey ? ly.keystoneColor : col;
      applyBlend(st, ac[0], ac[1], ac[2], ly.opacity ?? 0.95, {
        height: isKey ? 242 : (ly.height ?? 218),
        rough: ly.rough ?? 62,
        spec: isKey ? 236 : (ly.spec ?? 140),
      });
    }
    return;
  }

  if (t === 'filigree') {
    const style = ly.style || 'diamond';
    const dx = Math.abs(u - 0.5);
    const dy = Math.abs(v - 0.5);
    let hit = 0;
    if (style === 'diamond') {
      const dm = dx + dy;
      if (Math.abs(dm - 0.36) < 0.032 || Math.abs(dm - 0.18) < 0.028) hit = 1;
    } else if (style === 'lattice') {
      const p1 = Math.abs(((u + v) * 4) % 1 - 0.5);
      const p2 = Math.abs(((u - v + 4) * 4) % 1 - 0.5);
      if (p1 < 0.075 || p2 < 0.075) hit = 0.92;
    } else if (style === 'crest') {
      const dm = dx + dy;
      const inShield = v > 0.24 && v < 0.78 && dx < (v < 0.54 ? 0.26 : 0.26 * (1 - (v - 0.54) / 0.28));
      const border = inShield && (v < 0.29 || Math.abs(dx - (v < 0.54 ? 0.26 : 0.26 * (1 - (v - 0.54) / 0.28))) < 0.04);
      const star = dm < 0.12 && (dx < 0.032 || dy < 0.032 || Math.abs(dx - dy) < 0.024);
      if (border || star) hit = 1;
    } else if (style === 'crown') {
      const baseBand = v > 0.56 && v < 0.68 && dx < 0.32;
      const spikes = v > 0.30 && v <= 0.58 && (Math.abs(dx) < 0.055 || Math.abs(dx - 0.22) < 0.055) && v > (0.30 + (dx > 0.1 ? 0.08 : 0));
      const orb = Math.hypot(dx, v - 0.26) < 0.055 || Math.hypot(dx - 0.22, v - 0.35) < 0.045;
      if (baseBand || spikes || orb) hit = 1;
    } else {
      const sw = Math.sin(u * Math.PI * 4) * 0.14 + 0.5;
      if (Math.abs(v - sw) < 0.04 || Math.abs((1 - v) - sw) < 0.04) hit = 0.9;
    }
    if (hit > 0) {
      applyBlend(st, col[0], col[1], col[2], hit * (ly.opacity ?? 0.96), {
        height: ly.height ?? 224,
        rough: ly.rough ?? 48,
        spec: ly.spec ?? 232,
        emit: ly.emit ? [ly.emit[0] * emScale, ly.emit[1] * emScale, ly.emit[2] * emScale] : undefined,
      });
    }
    return;
  }

  if (t === 'rune') {
    const style = ly.style || 'sigil';
    const dx = Math.abs(u - 0.5);
    const dy = Math.abs(v - 0.5);
    const r = Math.hypot(dx, dy);
    let mask = 0;
    if (style === 'border') {
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const glyph = ((Math.floor(u * 8) + Math.floor(v * 8)) & 1) === 0;
      if (edge > 0.08 && edge < 0.16 && glyph) mask = 1;
    } else if (style === 'circle') {
      const ring = Math.abs(r - 0.32) < 0.032;
      const cross = (dx < 0.025 || dy < 0.025) && r < 0.32;
      const inner = Math.abs(dx + dy - 0.18) < 0.025;
      if (ring || cross || inner) mask = 1;
    } else if (style === 'diamond') {
      if (Math.abs(dx + dy - 0.34) < 0.032 || Math.abs(dx + dy - 0.16) < 0.025 || (dx < 0.024 && dy < 0.34)) mask = 1;
    } else if (style === 'pillars') {
      if ((Math.abs(u - 0.25) < 0.04 || Math.abs(u - 0.75) < 0.04) && v > 0.16 && v < 0.84) mask = 1;
      if (Math.abs(v - 0.5) < 0.035 && u > 0.22 && u < 0.78) mask = 1;
      if (Math.abs(dx + dy - 0.18) < 0.026) mask = 1;
    } else {
      const line1 = Math.abs(r - 0.28) < 0.028;
      const diag = Math.abs(dx - dy) < 0.026 && r < 0.36;
      const center = r < 0.085;
      const bars = (dx < 0.024 && dy < 0.38) || (Math.abs(v - 0.5) < 0.024 && dx < 0.38);
      if (line1 || diag || center || bars) mask = 1;
    }
    if (mask > 0) {
      const em = isRgb(ly.emit) ? ly.emit : [col[0] * 0.8, col[1] * 0.9, col[2]];
      applyBlend(st, col[0], col[1], col[2], mask * (ly.opacity ?? 0.98), {
        height: ly.height ?? 92,
        rough: 42,
        spec: 215,
        emit: [em[0] * emScale, em[1] * emScale, em[2] * emScale],
      });
    } else if (ly.glow && style !== 'border') {
      const glowW = Math.max(0, 1 - Math.abs(r - 0.28) * 6.5) * 0.22;
      if (glowW > 0.01) {
        const em = isRgb(ly.emit) ? ly.emit : col;
        st.er = Math.max(st.er, em[0] * glowW * emScale);
        st.eg = Math.max(st.eg, em[1] * glowW * emScale);
        st.eb = Math.max(st.eb, em[2] * glowW * emScale);
      }
    }
    return;
  }

  // Vector primitives with optional symmetry
  const [su, sv] = foldSym(u, v, ly);

  if (t === 'rect') {
    const x = ly.x ?? 0.2;
    const y = ly.y ?? 0.2;
    const w = ly.w ?? 0.6;
    const h = ly.h ?? 0.6;
    if (su >= x && su <= x + w && sv >= y && sv <= y + h) {
      applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    }
    return;
  }

  if (t === 'circle') {
    const cx = ly.cx ?? 0.5;
    const cy = ly.cy ?? 0.5;
    const r = ly.r ?? 0.25;
    const d = Math.hypot(su - cx, sv - cy);
    if (d <= r) {
      const edge = ly.soft ? 1 - smoothstep(r * (1 - ly.soft), r, d) : 1;
      applyBlend(st, col[0], col[1], col[2], edge * (ly.opacity ?? 1), ly, emScale);
    }
    return;
  }

  if (t === 'ring') {
    const cx = ly.cx ?? 0.5;
    const cy = ly.cy ?? 0.5;
    const r = ly.r ?? 0.3;
    const w = ly.width ?? 0.06;
    if (Math.abs(Math.hypot(su - cx, sv - cy) - r) <= w * 0.5) {
      applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    }
    return;
  }

  if (t === 'diamond') {
    const cx = ly.cx ?? 0.5;
    const cy = ly.cy ?? 0.5;
    const r = ly.r ?? 0.25;
    if (Math.abs(su - cx) + Math.abs(sv - cy) <= r) {
      applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    }
    return;
  }

  if (t === 'line') {
    const d = pointToSegmentDist(su, sv, ly.x1 ?? 0, ly.y1 ?? 0, ly.x2 ?? 1, ly.y2 ?? 1);
    if (d <= (ly.width ?? 0.05) * 0.5) {
      applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    }
    return;
  }

  if (t === 'stripes') {
    const count = ly.count ?? 6;
    const ratio = ly.ratio ?? 0.5;
    const coord = ly.dir === 'vertical' ? su : (ly.dir === 'diagonal' ? (su + sv) * 0.5 : sv);
    if (((coord * count) % 1) < ratio) {
      applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    }
    return;
  }

  if (t === 'checker') {
    const count = ly.count ?? 4;
    if (((Math.floor(su * count) + Math.floor(sv * count)) & 1) === 0) {
      applyBlend(st, col[0], col[1], col[2], ly.opacity ?? 1, ly, emScale);
    }
    return;
  }

  if (t === 'pixelGrid') {
    const rows = ly.rows;
    const n = rows.length;
    const px = Math.min(n - 1, Math.max(0, Math.floor(su * n)));
    const py = Math.min(n - 1, Math.max(0, Math.floor(sv * n)));
    const ch = rows[py]?.[px];
    if (!ch || ch === '.' || ch === ' ') return;
    const ent = ly.palette[ch];
    if (!ent) return;
    if (isRgb(ent)) {
      applyBlend(st, ent[0], ent[1], ent[2], ly.opacity ?? 1, ly, emScale);
    } else if (ent && isRgb(ent.rgb)) {
      applyBlend(st, ent.rgb[0], ent.rgb[1], ent.rgb[2], ly.opacity ?? 1, {
        alpha: ent.alpha, height: ent.height, rough: ent.rough, spec: ent.spec,
        emit: ent.emit ? [ent.emit[0] * emScale, ent.emit[1] * emScale, ent.emit[2] * emScale] : undefined,
      });
    }
  }
}

export function paintLayerTexture(texSpec, u, v, tileSeed = 0, pack = null, tileSize = 32) {
  const base = isRgb(texSpec?.baseRgb) ? texSpec.baseRgb : [160, 160, 160];
  const grainScale = pack?.brush?.grain ?? 0.72;
  const emScale = pack?.brush?.emissive ?? 1.0;

  let br = base[0];
  let bg = base[1];
  let bb = base[2];
  if (pack?.mode === 'poly') {
    br = br * 0.90 + 10;
    bg = bg * 0.96 + 8;
    bb = bb * 1.06 + 14;
  } else if (pack?.mode === 'storybook') {
    br = br * 1.06 + 10;
    bg = bg * 1.02 + 5;
    bb = bb * 0.90;
  }

  const st = {
    r: br,
    g: bg,
    b: bb,
    alpha: texSpec?.alpha ?? 1,
    er: texSpec?.emit ? texSpec.emit[0] * emScale : 0,
    eg: texSpec?.emit ? texSpec.emit[1] * emScale : 0,
    eb: texSpec?.emit ? texSpec.emit[2] * emScale : 0,
    rough: texSpec?.rough ?? 168,
    height: texSpec?.height ?? 148,
    spec: texSpec?.spec ?? 48,
  };

  const layers = Array.isArray(texSpec?.layers) ? texSpec.layers : [];
  for (let i = 0; i < layers.length; i++) {
    applyLayer(st, layers[i], u, v, (tileSeed ^ (i * 0x9e37)) >>> 0, grainScale, emScale, tileSize);
  }

  // Subtle tile-level micro grain so even bare faces feel handcrafted at 32×32
  const micro = (hash1((Math.floor(u * tileSize) << 6) | Math.floor(v * tileSize), tileSeed ^ 0xbeef) - 0.5) * 4 * grainScale;
  return {
    r: clamp(st.r + micro),
    g: clamp(st.g + micro),
    b: clamp(st.b + micro),
    alpha: clamp01(st.alpha),
    er: clamp(st.er),
    eg: clamp(st.eg),
    eb: clamp(st.eb),
    rough: clamp(st.rough),
    height: clamp(st.height),
    spec: clamp(st.spec),
  };
}

export function buildBlockAiPrompt(existingKeys = []) {
  return `# Above the World — AI-Agent Block Spec Guide (Zero API Key)

Create a new JSON file at \`blocks/<id>_<Key>.block.json\` (e.g. \`blocks/122_SunburstGate.block.json\`), then run:
\`\`\`bash
node tools/blockgen.mjs --build
node tools/sync_wiki_data.mjs
node tools/build_block_editor.mjs
node tools/build_editor.mjs
node tools/build.mjs
\`\`\`

## Existing Custom Block Keys
${existingKeys.join(', ') || '(none yet)'}

## Required Schema (\`format: "above-the-world-block"\`, \`version: 1\`)
- \`id\`: optional integer \`104..255\` (auto-assigned if omitted)
- \`key\`: PascalCase alphanumeric (2..32 chars)
- \`name\` / \`enName\`: bilingual display names
- \`desc\` / \`enDesc\`: bilingual encyclopedia descriptions
- \`category\`: \`"architecture" | "decor" | "lighting" | "furniture" | "arcane"\`
- \`material\`: \`"stone" | "wood" | "glass" | "metal" | "crystal" | "fabric" | "leaves"\`
- \`render\`: \`"opaque" | "cutout" | "translucent"\`
- \`solid\`: boolean, \`hardness\`: number, \`tool\`: \`"any"|"pickaxe"|"axe"|"shovel"|"shears"\`, \`minTier\`: \`0..5\`
- Optional gameplay fields: \`emit: [r,g,b]\` (0..15), \`enchantPower: 0..5\`, \`thermal: bool\`, \`heatSource: bool\`, \`interact: { kind: "toggle_gate"|"toggle_light"|"rest_throne"|"buff_aura"|"lore_archive" }\`
- \`textures\`: \`{ all: TexSpec }\` OR \`{ top: TexSpec, side: TexSpec, bottom: TexSpec, accent?: TexSpec }\`
  - \`TexSpec\`: \`{ baseRgb: [r,g,b], alpha?: 0..1, rough?: 0..255, height?: 0..255, spec?: 0..255, emit?: [r,g,b], layers: [...] }\`
  - Layer types: \`fill\`, \`gradient\`, \`noise\`, \`fbm\`, \`veins\`, \`masonry\`, \`fluting\`, \`bookshelf\`, \`stained_glass\`, \`mosaic\`, \`woodgrain\`, \`metal\`, \`moss\`, \`border\`, \`frame\`, \`arch\`, \`filigree\`, \`rune\`, \`rect\`, \`circle\`, \`ring\`, \`diamond\`, \`line\`, \`stripes\`, \`checker\`, \`pixelGrid\` (16×16 or 32×32).
- \`geometry\`: \`{ type: "cube" }\` OR \`{ type: "sculpted", rotatable?: bool, collisionBox?: [x0,y0,z0,x1,y1,z1], highlightBox?: [...], boxes: [{ min:[x0,y0,z0], max:[x1,y1,z1], faceTile?:"top"|"side"|"bottom"|"accent"|"all", emit?:[r,g,b], shade?:number, tilt?:[dx,dz], openHide?:bool, openLift?:number, litOnly?:bool }] }\`
- \`recipes\`: \`[{ id, category, station?: "pocket"|"artisan", pattern?: string[], key?: { ch: "BlockOrItemKey" }, ingredients?: [[key, qty]], qty: number }]\`
- \`synergies\`: \`[[targetKeyOrId, zhText, enText]]\`
`;
}
