// 多解析度（16×16 / 32×32）與三通道無縫手繪風格貼圖圖集生成器（Albedo + Emissive + Material/Height；export paintTilePixel 供純邏輯測試）。
import { hash } from './noise.js';
import { ATLAS_COLS, ATLAS_ROWS } from './mesh.js';
import { resolvePack } from './pack.js';
import { CUSTOM_TILE_SPECS } from './customBlockDefs.js';
import { paintLayerTexture } from './blockDsl.js';

const clamp = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));
const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const wrapI = (i, p) => {
  const m = i % p;
  return m < 0 ? m + p : m;
};
const wrapF = (v) => {
  const m = v - Math.floor(v);
  return m < 0 ? m + 1 : m;
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// 內聯快速種子雜湊（與 noise.js hash 完全同式，消除 119×32×32 熱迴圈函式呼叫開銷）
function fastHash(x, z, seed) {
  let h = (Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

// 週期性平滑雜訊（保證 tile 左右、上下完美無縫銜接）
function tileNoise2(u, v, seed, px, py) {
  const gx = u * px;
  const gy = v * py;
  const ix = gx | 0;
  const iy = gy | 0;
  const fx = gx - ix;
  const fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ix >= 0 ? (ix < px ? ix : ix % px) : ((ix % px) + px) % px;
  const y0 = iy >= 0 ? (iy < py ? iy : iy % py) : ((iy % py) + py) % py;
  const x1 = x0 + 1 >= px ? 0 : x0 + 1;
  const y1 = y0 + 1 >= py ? 0 : y0 + 1;
  const a = fastHash(x0, y0, seed);
  const b = fastHash(x1, y0, seed);
  const c = fastHash(x0, y1, seed);
  const d = fastHash(x1, y1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function tileFbm2(u, v, seed, px, py) {
  return tileNoise2(u, v, seed, px, py) * 0.68
       + tileNoise2(u, v, seed + 131, px * 2, py * 2) * 0.32;
}

// 零配置可重用 Voronoi 暫存物件（迴圈內比對平方距離，僅尾端開根號兩次）
const _vor = { d1: 9, d2: 9, edge: 9, id: 0, dx: 0, dy: 0 };

function tileVoronoi2(u, v, seed, cx, cy, jitter = 0.78) {
  const gx = u * cx;
  const gy = v * cy;
  const ix = gx | 0;
  const iy = gy | 0;
  let d1sq = 81, d2sq = 81, bestWx = 0, bestWy = 0, bdx = 0, bdy = 0;
  for (let oy = -1; oy <= 1; oy++) {
    const iyO = iy + oy;
    const wy = iyO >= 0 ? (iyO < cy ? iyO : iyO - cy) : iyO + cy;
    for (let ox = -1; ox <= 1; ox++) {
      const ixO = ix + ox;
      const wx = ixO >= 0 ? (ixO < cx ? ixO : ixO - cx) : ixO + cx;
      const hx = fastHash(wx, wy, seed);
      const hy = fastHash(wx, wy, seed + 79);
      const px = ixO + 0.5 + (hx - 0.5) * jitter;
      const py = iyO + 0.5 + (hy - 0.5) * jitter;
      const dx = gx - px;
      const dy = gy - py;
      const dd = dx * dx + dy * dy;
      if (dd < d1sq) {
        d2sq = d1sq;
        d1sq = dd;
        bestWx = wx;
        bestWy = wy;
        bdx = dx;
        bdy = dy;
      } else if (dd < d2sq) {
        d2sq = dd;
      }
    }
  }
  const d1 = Math.sqrt(d1sq);
  const d2 = Math.sqrt(d2sq);
  _vor.d1 = d1;
  _vor.d2 = d2;
  _vor.edge = d2 - d1;
  _vor.id = fastHash(bestWx, bestWy, seed + 211);
  _vor.dx = bdx;
  _vor.dy = bdy;
  return _vor;
}

// 2D 線段距離場（用於精緻幾何、武器/工具圖騰、窗格與裂紋）
function sdSeg(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const denom = bax * bax + bay * bay;
  const h = denom > 1e-8 ? clamp01((pax * bax + pay * bay) / denom) : 0;
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  return Math.sqrt(dx * dx + dy * dy);
}

// 色相偏移手繪明暗（避免單調灰暗；coolWarm>0 暖陽冷影，<0 冷晶青影）
const _rgb = { r: 0, g: 0, b: 0 };
function shadeColor(r, g, b, amt, coolWarm = 0.25) {
  if (amt >= 0) {
    const w = coolWarm;
    _rgb.r = r + amt * (1.0 + w * 0.24);
    _rgb.g = g + amt * (1.0 + w * 0.08);
    _rgb.b = b + amt * (1.0 - w * 0.22);
  } else {
    const w = coolWarm;
    _rgb.r = r + amt * (1.0 + w * 0.20);
    _rgb.g = g + amt * (1.0 + w * 0.04);
    _rgb.b = b + amt * (1.0 - w * 0.30);
  }
  return _rgb;
}

// 礦石多面稜晶／礦塊簇繪製（帶凹陷暗石槽、內部亮暗面與左上高光）
function paintOreCluster(u, v, seed, count, mode, accR, accG, accB, hiR, hiG, hiB, edR, edG, edB) {
  // mode: 0 = nugget/chunk (coal/iron/gold/pyrite), 1 = diamond/crystal facet (diamond/aetherium/astralite)
  let best = 0; // 0 none, 1 socket, 2 edge, 3 core, 4 glint
  for (let i = 0; i < count; i++) {
    const cx = 0.19 + hash(i, 1, seed) * 0.62;
    const cy = 0.19 + hash(i, 2, seed) * 0.62;
    const rad = (i < 2 ? 0.145 : i < 4 ? 0.115 : 0.085) * (0.9 + hash(i, 3, seed) * 0.2);
    const dx = u - cx;
    const dy = v - cy;
    let d;
    if (mode === 1) {
      // 銳利八角鑽石晶簇（旋轉約 12° 增加自然感）
      const ang = (hash(i, 4, seed) - 0.5) * 0.55;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const rx = dx * ca - dy * sa;
      const ry = dx * sa + dy * ca;
      d = (Math.abs(rx) * 1.15 + Math.abs(ry) * 0.92);
    } else {
      // 圓角菱形自然礦塊（非正圓點）
      const skewX = dx + dy * (hash(i, 4, seed) - 0.5) * 0.45;
      const skewY = dy - dx * (hash(i, 5, seed) - 0.5) * 0.35;
      d = Math.max(Math.abs(skewX) + Math.abs(skewY) * 0.55, Math.abs(skewY) + Math.abs(skewX) * 0.55);
    }
    if (d < rad + 0.032) {
      if (d < rad * 0.42 && dx + dy < rad * 0.18) {
        best = Math.max(best, 4);
      } else if (d < rad * 0.78) {
        best = Math.max(best, (dx + dy < 0.01) ? 3 : 2);
      } else if (d < rad) {
        best = Math.max(best, 2);
      } else {
        best = Math.max(best, 1);
      }
    }
  }
  return best;
}

// 樹皮縱向裂溝繪製
function paintBark(u, v, seed, baseR, baseG, baseB, stroke, grain, coolWarm = 0.22) {
  const nF = tileFbm2(u, v, seed, 8, 2);
  const ridge = Math.sin(u * Math.PI * 10 + (nF - 0.5) * 2.4);
  const groove = smoothstep(-0.35, -0.85, ridge);
  const crest = smoothstep(0.35, 0.88, ridge);
  const knot = tileVoronoi2(u, v, seed + 55, 2, 2, 0.6);
  const knotDip = knot.d1 < 0.12 && knot.id > 0.72 ? (1 - knot.d1 / 0.12) * -18 : 0;
  const fine = (tileNoise2(u, v, seed + 17, 16, 4) - 0.5) * 10 * grain;
  const delta = (crest * 16 - groove * 26 + (nF - 0.5) * 22) * stroke + knotDip + fine;
  const sc = shadeColor(baseR, baseG, baseB, delta, coolWarm);
  return { r: sc.r, g: sc.g, b: sc.b, height: clamp(132 + crest * 45 - groove * 55 + knotDip * 2) };
}

// 寫實立體石材基底（供石頭與礦石共用）
function paintStoneBase(u, v, seed, baseR, baseG, baseB, poly, stroke, grain, bevel, coolWarm = -0.18) {
  if (poly) {
    const vor = tileVoronoi2(u, v, seed, 3, 3, 0.70);
    const seam = vor.edge < 0.065 ? -18 * bevel : 0;
    const facet = ((vor.id - 0.5) * 24) + (vor.dx + vor.dy) * -12 * bevel + seam;
    const sc = shadeColor(baseR, baseG, baseB, facet, coolWarm);
    return { r: sc.r, g: sc.g, b: sc.b, height: clamp(138 + facet * 1.8) };
  }
  const vor = tileVoronoi2(u, v, seed, 3, 4, 0.72);
  const strata = tileFbm2(u, v, seed + 37, 2, 6);
  const seam = vor.edge < 0.055 ? -(1.0 - vor.edge / 0.055) * 14 * bevel : 0;
  const rimHi = (vor.edge >= 0.055 && vor.edge < 0.11 && (vor.dx + vor.dy) < 0) ? 7 * stroke : 0;
  const speck = hash(wrapI(Math.floor(u * 32), 32), wrapI(Math.floor(v * 32), 32), seed + 99);
  const quartz = speck > 0.968 ? 14 : speck < 0.03 ? -12 : 0;
  const amt = (strata - 0.5) * 24 * stroke + (vor.id - 0.5) * 16 * stroke + seam + rimHi + quartz * grain;
  const sc = shadeColor(baseR, baseG, baseB, amt, coolWarm);
  return { r: sc.r, g: sc.g, b: sc.b, height: clamp(132 + amt * 2.1 + seam * 2) };
}

export function paintTilePixel(t, u, v, pack, resolution = 32) {
  const customSpec = CUSTOM_TILE_SPECS[t];
  if (customSpec) {
    const override = pack?.id === 'custom' && Array.isArray(pack?.palette?.[t]) ? pack.palette[t] : null;
    const specBase = customSpec.spec?.baseRgb;
    const changed = override && (!Array.isArray(specBase) || override[0] !== specBase[0] || override[1] !== specBase[1] || override[2] !== specBase[2]);
    const effSpec = changed ? { ...customSpec.spec, baseRgb: override } : customSpec.spec;
    return paintLayerTexture(effSpec, u, v, customSpec.seed, pack, resolution);
  }
  const base = pack.palette[t] ?? pack.palette[3];
  const acc = pack.accents;
  const { grain, bevel, stroke, emissive: emStrength } = pack.brush;
  const poly = pack.mode === 'poly';
  const story = pack.mode === 'storybook';

  let r = base[0], g = base[1], b = base[2], alpha = 1;
  let er = 0, eg = 0, eb = 0; // Emissive
  let rough = 205, height = 128, spec = 20; // Material (R=rough, G=height, B=spec)

  const nLow = tileFbm2(u, v, t * 97 + 13, 4, 4);
  const nMid = tileNoise2(u, v, t * 151 + 41, 8, 8);
  const nFine = hash(wrapI(Math.floor(u * 32) + t * 37, 256), wrapI(Math.floor(v * 32), 256), 7919);

  // 預設手繪筆觸（若特定材質未覆蓋）
  const wave = poly
    ? ((Math.floor(u * 4) + Math.floor(v * 4)) & 1 ? 6 : -6)
    : (nLow - 0.5) * 18 * stroke + (nFine - 0.5) * 8 * grain;
  let sc0 = shadeColor(r, g, b, wave, 0.22);
  r = sc0.r; g = sc0.g; b = sc0.b;

  const edgeDist = Math.min(u, 1 - u, v, 1 - v);
  const borderWidth = 1.05 / resolution;
  const isBorder = edgeDist < borderWidth;

  // =========================================================================
  // 0, 41: 草頂 & 莽原草頂（層疊手繪草葉簇＋微小三葉草／花苞點綴）
  // =========================================================================
  if (t === 0 || t === 41) {
    const tuft = tileVoronoi2(u, v, t * 53 + 9, 6, 5, 0.85);
    const blade = tileFbm2(u, v, t * 71 + 3, 8, 4);
    const bladeTip = smoothstep(0.62, 0.90, blade);
    const crevice = smoothstep(0.24, 0.02, tuft.d1) * -10 + (tuft.edge < 0.06 ? -12 : 0);
    const clumpVar = (tuft.id - 0.5) * 20;
    const tipWarm = bladeTip * 18 + (tuft.dy < -0.05 ? 5 : -4);
    const s = shadeColor(base[0], base[1], base[2], (clumpVar + tipWarm + crevice) * stroke + (nFine - 0.5) * 8 * grain, 0.42);
    r = s.r; g = s.g; b = s.b;
    if (t === 0 && nMid > 0.88 && nFine > 0.94 && !story) {
      // 極微小三葉草高光點
      r = lerp(r, 224, 0.45); g = lerp(g, 240, 0.45); b = lerp(b, 178, 0.45);
    }
    height = clamp(120 + bladeTip * 68 + clumpVar * 1.4 + crevice * 2);
    rough = 222; spec = 16;
  }

  // =========================================================================
  // 1, 42: 草側 & 莽原草側（自然垂覆鋸齒草簾＋下方 2px 陰影＋卵石壤土）
  // =========================================================================
  else if (t === 1 || t === 42) {
    const dirtBase = pack.palette[2];
    const topRgb = pack.palette[t === 42 ? 41 : 0];
    const lobe = tileNoise2(u, 0.25, 55 + t, 6, 2) * 0.14 + tileNoise2(u, 0.65, 91 + t, 12, 2) * 0.08;
    const overhang = 0.20 + lobe;
    if (v < overhang) {
      const tip = smoothstep(overhang - 0.06, overhang, v);
      const blade = tileFbm2(u, v, t * 29 + 7, 10, 4);
      const s = shadeColor(topRgb[0], topRgb[1], topRgb[2], (blade - 0.45) * 26 * stroke + (tip > 0.6 ? -10 : 8), 0.36);
      r = s.r; g = s.g; b = s.b;
      height = clamp(162 + (1 - tip) * 32 + (blade - 0.5) * 28);
      rough = 218;
    } else {
      const vor = tileVoronoi2(u, v, 811, 5, 5, 0.8);
      const ao = smoothstep(overhang + 0.09, overhang, v) * -28;
      const loam = tileFbm2(u, v, 827, 4, 4);
      let amt = (loam - 0.5) * 24 * stroke + (vor.id - 0.5) * 18 + ao;
      if (vor.d1 < 0.14 && vor.id > 0.78) {
        // 小石礫
        const pb = shadeColor(126, 122, 118, (vor.dx + vor.dy < 0 ? 14 : -14) + ao * 0.5, 0.0);
        r = pb.r; g = pb.g; b = pb.b;
        height = 148;
      } else {
        const s = shadeColor(dirtBase[0], dirtBase[1], dirtBase[2], amt + (nFine - 0.5) * 8 * grain, 0.30);
        r = s.r; g = s.g; b = s.b;
        height = clamp(106 + loam * 38 + ao);
      }
      rough = 232;
    }
  }

  // =========================================================================
  // 2: 泥土（層次團粒＋圓潤小卵石＋細根）
  // =========================================================================
  else if (t === 2) {
    const vor = tileVoronoi2(u, v, 211, 5, 5, 0.82);
    const loam = tileFbm2(u, v, 223, 4, 4);
    if (vor.d1 < 0.16 && vor.id > 0.76) {
      const pv = (vor.dx + vor.dy) < 0 ? 16 : -14;
      const warm = vor.id > 0.88;
      const s = shadeColor(warm ? 156 : 124, warm ? 128 : 124, warm ? 98 : 126, pv, warm ? 0.25 : -0.1);
      r = s.r; g = s.g; b = s.b;
      height = clamp(158 + pv * 1.6);
      rough = 185; spec = 32;
    } else {
      const clod = (vor.d1 < 0.36 ? 8 : -6) * (vor.id > 0.5 ? 1 : -0.5);
      const amt = (loam - 0.5) * 26 * stroke + clod + (vor.edge < 0.06 ? -10 : 0) + (nFine - 0.5) * 10 * grain;
      const s = shadeColor(base[0], base[1], base[2], amt, 0.32);
      r = s.r; g = s.g; b = s.b;
      height = clamp(114 + loam * 44 + clod * 2);
      rough = 235; spec = 10;
    }
  }

  // =========================================================================
  // 14: 礫石（6×6 密集凸面圓潤溪石）
  // =========================================================================
  else if (t === 14) {
    const vor = tileVoronoi2(u, v, 149, 5, 5, 0.84);
    const seam = smoothstep(0.09, 0.0, vor.edge);
    const shadeId = vor.id;
    const tr = shadeId > 0.68 ? 148 : shadeId > 0.34 ? 126 : 104;
    const tg = shadeId > 0.68 ? 144 : shadeId > 0.34 ? 126 : 108;
    const tb = shadeId > 0.68 ? 138 : shadeId > 0.34 ? 128 : 114;
    const dome = (1 - clamp01(vor.d1 * 1.55)) * 18;
    const light = (vor.dx + vor.dy) * -22;
    const s = shadeColor(tr, tg, tb, (dome + light - seam * 38) * (0.7 + stroke * 0.3) + (nFine - 0.5) * 8 * grain, 0.1);
    r = s.r; g = s.g; b = s.b;
    height = clamp(150 + dome * 2.5 - seam * 92);
    rough = seam > 0.4 ? 235 : 168; spec = seam > 0.4 ? 10 : 48;
  }

  // =========================================================================
  // 40: 黏土（滑潤青灰陶土流線＋微潮光澤）
  // =========================================================================
  else if (t === 40) {
    const swirl = Math.sin((u * 2.0 + v * 1.0 + nLow * 1.4) * Math.PI * 2);
    const amt = swirl * 10 * stroke + (nLow - 0.5) * 16 * stroke + (nFine - 0.5) * 5 * grain;
    const s = shadeColor(base[0], base[1], base[2], amt, -0.15);
    r = s.r; g = s.g; b = s.b;
    height = clamp(128 + swirl * 20 + (nLow - 0.5) * 24);
    rough = 148; spec = 68;
  }

  // =========================================================================
  // 4, 30: 沙子 & 紅沙（風雕沙丘波紋＋石英閃粒）
  // =========================================================================
  else if (t === 4 || t === 30) {
    const warp = (tileNoise2(u, v, t * 31 + 5, 2, 4) - 0.5) * 0.42;
    const phase = (u * 1.0 + v * 3.0 + warp) * Math.PI * 2;
    const rip = Math.sin(phase);
    const crest = smoothstep(0.55, 0.98, rip);
    const trough = smoothstep(-0.2, -0.95, rip);
    const glint = nFine > 0.972 ? 22 : nFine < 0.03 ? -10 : 0;
    const amt = (crest * 16 - trough * 15) * stroke + (nLow - 0.5) * 10 + glint * grain;
    const s = shadeColor(base[0], base[1], base[2], amt, 0.42);
    r = s.r; g = s.g; b = s.b;
    height = clamp(126 + rip * 34);
    rough = glint > 10 ? 75 : 212; spec = glint > 10 ? 185 : 24;
  }

  // =========================================================================
  // 13: 雪塊（柔和粉雪丘影＋藍白霜光閃點）
  // =========================================================================
  else if (t === 13) {
    const drift = Math.sin((u * 1.0 + v * 2.0 + nLow * 0.8) * Math.PI * 2) * 0.5 + (nLow - 0.5);
    const glint = nFine > 0.968 ? 14 : 0;
    const s = shadeColor(base[0], base[1], base[2], drift * 12 * stroke + glint, -0.45);
    r = s.r; g = s.g; b = s.b;
    if (glint > 0) { er = 18 * emStrength; eg = 24 * emStrength; eb = 34 * emStrength; }
    height = clamp(136 + drift * 28);
    rough = glint > 0 ? 55 : 178; spec = glint > 0 ? 220 : 72;
  }

  // =========================================================================
  // 3: 石頭（無縫層狀礦物岩塊，消除粗糙噪點）
  // =========================================================================
  else if (t === 3) {
    const st = paintStoneBase(u, v, 307, base[0], base[1], base[2], poly, stroke, grain, bevel, -0.18);
    r = st.r; g = st.g; b = st.b; height = st.height;
    rough = 172; spec = 46;
  }

  // =========================================================================
  // 10: 鵝卵石（4×4 有機凸面砌石＋微苔縫隙）
  // =========================================================================
  else if (t === 10) {
    const vor = tileVoronoi2(u, v, 109, 4, 4, 0.72);
    const mortar = smoothstep(0.095, 0.015, vor.edge);
    const toneVar = (vor.id - 0.5) * 26;
    const dome = (1 - clamp01(vor.d1 * 1.35)) * 18;
    const bevelLight = (vor.dx + vor.dy) * -28 * bevel;
    if (mortar > 0.48) {
      const moss = !poly && tileNoise2(u, v, 193, 6, 6) > 0.64;
      if (moss) {
        r = lerp(acc.moss[0], base[0] * 0.65, 0.35);
        g = lerp(acc.moss[1], base[1] * 0.72, 0.35);
        b = lerp(acc.moss[2], base[2] * 0.65, 0.35);
      } else {
        const ms = shadeColor(base[0] * 0.56, base[1] * 0.58, base[2] * 0.62, (nFine - 0.5) * 10, -0.2);
        r = ms.r; g = ms.g; b = ms.b;
      }
      height = 68; rough = 228; spec = 12;
    } else {
      const amt = toneVar + dome + bevelLight - mortar * 22 + (nLow - 0.5) * 10;
      const s = shadeColor(base[0], base[1], base[2], amt, -0.10);
      r = s.r; g = s.g; b = s.b;
      height = clamp(148 + dome * 2.5 - mortar * 50);
      rough = 162; spec = 58;
    }
  }

  // =========================================================================
  // 26: 深板岩（層疊玄青岩片＋斜角切縫）
  // =========================================================================
  else if (t === 26) {
    const row = Math.floor(v * 4);
    const stag = (row & 1) * 0.5;
    const su = wrapF(u * 2 + stag);
    const sv = wrapF(v * 4);
    const seam = sv < 0.11 || su < 0.055;
    const hi = sv >= 0.11 && sv < 0.18;
    const sh = sv > 0.90;
    const slateN = tileFbm2(u, v, 263, 4, 8);
    const blockTone = (hash(Math.floor(u * 2 + stag) & 1, row, 269) - 0.5) * 18;
    const amt = (seam ? -22 : hi ? 14 : sh ? -10 : 0) * bevel + blockTone + (slateN - 0.5) * 18 * stroke;
    const s = shadeColor(base[0], base[1], base[2], amt, -0.28);
    r = s.r; g = s.g; b = s.b;
    height = seam ? 74 : clamp(148 + (hi ? 24 : 0) + (slateN - 0.5) * 28);
    rough = 140; spec = 82;
  }

  // =========================================================================
  // 9: 基岩（板塊斷裂玄鐵岩石）
  // =========================================================================
  else if (t === 9) {
    const vor = tileVoronoi2(u, v, 97, 4, 4, 0.85);
    const chasm = smoothstep(0.08, 0.0, vor.edge);
    const plate = (vor.id - 0.5) * 32;
    const rim = (vor.edge > 0.08 && vor.edge < 0.14) ? 14 : 0;
    const s = shadeColor(base[0], base[1], base[2], plate + rim - chasm * 34 + (nLow - 0.5) * 14, -0.35);
    r = s.r; g = s.g; b = s.b;
    height = clamp(145 + plate * 2 - chasm * 95);
    rough = 165; spec = 65;
  }

  // =========================================================================
  // 15, 16, 27, 28: 主世界礦石（煤／鐵／金／電光鑽石）
  // =========================================================================
  else if (t === 15 || t === 16 || t === 27 || t === 28) {
    const host = t >= 27
      ? paintStoneBase(u, v, 263, base[0], base[1], base[2], poly, stroke, grain, bevel, -0.26)
      : paintStoneBase(u, v, 307, base[0], base[1], base[2], poly, stroke, grain, bevel, -0.18);
    r = host.r; g = host.g; b = host.b; height = host.height;
    rough = 172; spec = 46;

    const isDia = t === 28;
    const c = paintOreCluster(u, v, t * 73 + 19, isDia ? 5 : 4, isDia ? 1 : 0);
    if (c === 1) {
      // 凹陷岩石暗槽
      const dk = shadeColor(r, g, b, -22, -0.2);
      r = dk.r; g = dk.g; b = dk.b;
      height = 88;
    } else if (c >= 2) {
      if (isDia) {
        const dCore = acc.diamond;
        const dGlint = acc.diamondGlint ?? [232, 255, 255];
        const dEdge = acc.diamondEdge ?? [22, 152, 180];
        if (c === 4) {
          r = dGlint[0]; g = dGlint[1]; b = dGlint[2];
          er = 205 * emStrength; eg = 248 * emStrength; eb = 255 * emStrength;
        } else if (c === 3) {
          r = dCore[0]; g = dCore[1]; b = dCore[2];
          er = dCore[0] * 0.72 * emStrength; eg = dCore[1] * 0.80 * emStrength; eb = dCore[2] * 0.88 * emStrength;
        } else {
          r = dEdge[0]; g = dEdge[1]; b = dEdge[2];
          er = dEdge[0] * 0.36 * emStrength; eg = dEdge[1] * 0.48 * emStrength; eb = dEdge[2] * 0.58 * emStrength;
        }
        height = 220; rough = 32; spec = 248;
      } else {
        const vc = t === 15 ? acc.coal : t === 16 ? acc.iron : acc.gold;
        const amt = c === 4 ? 42 : c === 3 ? 14 : -20;
        const vs = shadeColor(vc[0], vc[1], vc[2], amt, t === 15 ? -0.35 : 0.32);
        r = vs.r; g = vs.g; b = vs.b;
        height = c === 4 ? 218 : c === 3 ? 198 : 172;
        rough = t === 15 ? 115 : c === 4 ? 42 : 72;
        spec = t === 15 ? 95 : c === 4 ? 235 : 192;
        if (t === 27 && c >= 3) {
          er = (c === 4 ? 95 : 46) * emStrength;
          eg = (c === 4 ? 72 : 32) * emStrength;
          eb = (c === 4 ? 18 : 6) * emStrength;
        }
      }
    }
  }

  // =========================================================================
  // 5, 23, 31, 34, 37: 原木側（立體樹皮裂溝／樺木皮紋／叢林青苔／櫻花皮）
  // =========================================================================
  else if (t === 5 || t === 23 || t === 31 || t === 34 || t === 37) {
    if (t === 34) {
      // 樺木：米白紙皮橫紋＋柔和褐色斑痕＋深皮孔
      const peel = tileFbm2(u, v, 341, 2, 8);
      const s = shadeColor(base[0], base[1], base[2], (peel - 0.5) * 16 * stroke + (nFine - 0.5) * 6 * grain, 0.2);
      r = s.r; g = s.g; b = s.b;
      height = 140 + (peel - 0.5) * 18;
      // 樺木特徵橫紋
      const lenticels = [
        [0.14, 0.50, 0.16, 0.25],
        [0.52, 0.86, 0.36, 0.43],
        [0.06, 0.30, 0.58, 0.65],
        [0.44, 0.78, 0.78, 0.85],
        [0.72, 0.96, 0.12, 0.18],
      ];
      for (let i = 0; i < lenticels.length; i++) {
        const [x0, x1, y0, y1] = lenticels[i];
        const yMid = (y0 + y1) * 0.5;
        const tWave = Math.sin(u * Math.PI * 8 + i * 1.7) * 0.012;
        if (u > x0 && u < x1 && Math.abs(v - yMid + tWave) < (y1 - y0) * 0.5) {
          const edge = Math.abs(v - yMid) > (y1 - y0) * 0.28;
          r = edge ? lerp(acc.birchMark[0], 138, 0.45) : acc.birchMark[0];
          g = edge ? lerp(acc.birchMark[1], 124, 0.45) : acc.birchMark[1];
          b = edge ? lerp(acc.birchMark[2], 108, 0.45) : acc.birchMark[2];
          height = edge ? 105 : 82;
        }
      }
    } else {
      const bk = paintBark(u, v, t * 23 + 7, base[0], base[1], base[2], stroke, grain, t === 37 ? -0.1 : 0.26);
      r = bk.r; g = bk.g; b = bk.b; height = bk.height;
      if (t === 31 && tileFbm2(u, v, 319, 4, 4) > 0.66 && height > 125) {
        r = lerp(r, acc.moss[0], 0.78);
        g = lerp(g, acc.moss[1], 0.78);
        b = lerp(b, acc.moss[2], 0.78);
      } else if (t === 37 && tileNoise2(u, v, 379, 2, 12) > 0.76 && nMid > 0.45) {
        // 櫻花原木柔粉橫皮孔
        r = lerp(r, 176, 0.55); g = lerp(g, 114, 0.55); b = lerp(b, 126, 0.55);
      }
    }
    rough = 224; spec = 14;
  }

  // =========================================================================
  // 6, 24, 32, 35, 38: 原木頂（外樹皮環＋淺形成層＋自然扭曲同心年輪＋木裂）
  // =========================================================================
  else if (t === 6 || t === 24 || t === 32 || t === 35 || t === 38) {
    const dx = u - 0.5, dy = v - 0.5;
    const warp = (tileFbm2(u, v, t * 19, 4, 4) - 0.5) * 0.08;
    const distC = Math.max(Math.abs(dx), Math.abs(dy)) * 2 + warp;
    const rad = Math.hypot(dx, dy) * 2 + warp;
    if (distC > 0.84) {
      const sideRgb = pack.palette[t - 1];
      const bs = shadeColor(sideRgb[0], sideRgb[1], sideRgb[2], (nMid - 0.5) * 22 - 8 * bevel, 0.2);
      r = bs.r; g = bs.g; b = bs.b;
      height = 112;
    } else if (distC > 0.76) {
      // 淡色韌皮層過渡
      const sp = shadeColor(base[0], base[1], base[2], 18, 0.28);
      r = sp.r; g = sp.g; b = sp.b;
      height = 142;
    } else {
      const ring = Math.sin(rad * Math.PI * 6.5);
      const heart = smoothstep(0.32, 0.0, rad) * -14;
      const crack = Math.abs(dx - dy * 0.2) < 0.018 && dy > 0.05 && dy < 0.32;
      const amt = ring * 15 * stroke + heart + (crack ? -34 : 0) + (nFine - 0.5) * 6 * grain;
      const s = shadeColor(base[0], base[1], base[2], amt, 0.30);
      r = s.r; g = s.g; b = s.b;
      height = crack ? 75 : clamp(134 + ring * 20);
    }
    rough = 198; spec = 22;
  }

  // =========================================================================
  // 7, 25, 33, 36, 39: 樹葉（高精細植物葉簇剪影／針葉／櫻花五瓣簇）
  // =========================================================================
  else if (t === 7 || t === 25 || t === 33 || t === 36 || t === 39) {
    const cx = t === 25 ? 7 : t === 39 ? 5 : 6;
    const cy = t === 25 ? 7 : t === 39 ? 5 : 6;
    const vor = tileVoronoi2(u, v, t * 71 + 19, cx, cy, 0.86);
    const vor2 = tileVoronoi2(wrapF(u + 0.37), wrapF(v + 0.23), t * 97 + 7, cx, cy, 0.82);
    const leaf1 = smoothstep(0.58, 0.36, vor.d1);
    const leaf2 = smoothstep(0.56, 0.34, vor2.d1);
    const density = Math.max(leaf1, leaf2);
    if (density < 0.16) {
      alpha = 0;
    } else {
      const topHit = (vor.dx + vor.dy < -0.05 || vor2.dx + vor2.dy < -0.05);
      if (t === 39) {
        // 櫻花：深粉阴影＋桃粉主瓣＋奶油白花尖
        if (vor.d1 < 0.22 && vor.id > 0.45) {
          r = acc.blossom[0]; g = acc.blossom[1]; b = acc.blossom[2];
          if (vor.d1 < 0.08 && vor.id > 0.78) { r = 255; g = 232; b = 178; }
        } else {
          const amt = (density - 0.52) * 34 * stroke + (topHit ? 10 : -14) + (vor.id - 0.5) * 18;
          const s = shadeColor(base[0], base[1], base[2], amt, 0.18);
          r = s.r; g = s.g; b = s.b;
        }
      } else {
        const hueVar = (vor.id - 0.5) * 24;
        const rim = topHit && density > 0.45 ? 16 : -14 * (1 - density);
        const amt = (density - 0.5) * 28 * stroke + hueVar + rim;
        const s = shadeColor(base[0], base[1], base[2], amt, 0.42);
        r = s.r; g = s.g; b = s.b;
        if (t === 36 && vor.d1 < 0.22 && topHit) { r = clamp(r + 18); g = clamp(g + 16); } // 樺樹金色葉尖
      }
      height = clamp(85 + density * 135);
      rough = 192; spec = 26;
    }
  }

  // =========================================================================
  // 8, 22: 半透明水與無縫晶冰
  // =========================================================================
  else if (t === 8) {
    const rip = Math.sin((u * 2 + v * 3 + nLow * 0.6) * Math.PI) * 0.5
              + Math.cos((u * 3 - v * 2 + nLow * 0.5) * Math.PI) * 0.5;
    const s = shadeColor(base[0], base[1], base[2], rip * 16 + (nLow - 0.5) * 12, -0.35);
    r = s.r; g = s.g; b = s.b;
    alpha = 0.72; rough = 22; spec = 228;
  }
  else if (t === 22) {
    const sheen = Math.sin((u + v) * Math.PI * 2) * 6;
    const crack1 = Math.abs(wrapF(u - v * 0.8 + nLow * 0.08) - 0.32) < 0.025;
    const crack2 = Math.abs(wrapF(u * 0.7 + v - nLow * 0.06) - 0.70) < 0.022;
    const edgeFade = smoothstep(0.0, 0.14, edgeDist);
    const amt = (crack1 || crack2 ? 22 : sheen) * edgeFade + (nFine > 0.96 ? 16 : 0);
    const s = shadeColor(base[0], base[1], base[2], amt, -0.5);
    r = s.r; g = s.g; b = s.b;
    alpha = 0.78; rough = 28; spec = 224; height = crack1 || crack2 ? 156 : 128;
  }

  // =========================================================================
  // 11: 木板（錯縫實木板＋木紋節眼＋斜角倒角＋暗鐵木榫釘）
  // =========================================================================
  else if (t === 11) {
    const row = Math.floor(v * 4);
    const sv = wrapF(v * 4);
    const jOff = ((row * 3 + 1) & 3) * 0.25;
    const su = wrapF(u + jOff);
    const hSeam = sv < 0.085;
    const vSeam = su < 0.032;
    const hiBevel = sv >= 0.085 && sv < 0.175;
    const shBevel = sv > 0.915;
    const pTone = (hash(row, Math.floor((u + jOff)) & 1, 117) - 0.5) * 20;
    const grainW = Math.sin((sv + (tileFbm2(u, v, 111 + row * 17, 2, 8) - 0.5) * 0.35) * Math.PI * 6) * 6;
    // 微小木釘
    const nail = (Math.abs(su - 0.08) < 0.022 || Math.abs(su - 0.94) < 0.022)
              && (Math.abs(sv - 0.30) < 0.07 || Math.abs(sv - 0.72) < 0.07);
    if (hSeam || vSeam) {
      const s = shadeColor(base[0] * 0.54, base[1] * 0.48, base[2] * 0.42, 0, 0.2);
      r = s.r; g = s.g; b = s.b;
      height = 68; rough = 235;
    } else if (nail) {
      r = 78; g = 70; b = 64; height = 168; rough = 120; spec = 120;
    } else {
      const amt = pTone + grainW * stroke + (hiBevel ? 15 : shBevel ? -12 : 0) * bevel + (nFine - 0.5) * 5 * grain;
      const s = shadeColor(base[0], base[1], base[2], amt, 0.32);
      r = s.r; g = s.g; b = s.b;
      height = clamp(142 + (hiBevel ? 26 : shBevel ? -22 : 0) + grainW * 1.4);
      rough = 186; spec = 28;
    }
  }

  // =========================================================================
  // 12: 玻璃（外框嚴守 edgeDist < 1.05/resolution 以確保 CTM 無縫合併）
  // =========================================================================
  else if (t === 12) {
    const glint1 = Math.abs((u - 0.26) + (v - 0.26)) < 0.075 && u > 0.14 && u < 0.40 && v > 0.14 && v < 0.40;
    const glint2 = Math.abs((u - 0.34) + (v - 0.34)) < 0.032 && u > 0.22 && u < 0.46 && v > 0.22 && v < 0.46;
    const glint3 = Math.abs((u - 0.74) + (v - 0.74)) < 0.055 && u > 0.64 && u < 0.84 && v > 0.64 && v < 0.84;
    if (!isBorder && !glint1 && !glint2 && !glint3) {
      alpha = 0;
    } else if (isBorder) {
      const topLeft = u < v ? (u < 1 - v) : (v < 1 - u);
      const s = shadeColor(base[0], base[1], base[2], topLeft ? 18 : -16, -0.4);
      r = s.r; g = s.g; b = s.b;
      alpha = 0.94; rough = 24; spec = 240; height = 185;
      if (poly) { er = 42 * emStrength; eg = 78 * emStrength; eb = 98 * emStrength; }
    } else {
      r = 246; g = 254; b = 255; alpha = 0.78;
      rough = 14; spec = 250; height = 160;
    }
  }

  // =========================================================================
  // 17, 18: 仙人掌（6 稜縱溝＋尖刺叢）
  // =========================================================================
  else if (t === 17 || t === 18) {
    if (t === 17) {
      const rib = Math.cos(u * Math.PI * 10);
      const isSpine = Math.abs(((u * 5 + 0.5) % 1) - 0.5) < 0.14 && Math.abs(((v * 4 + 0.5) % 1) - 0.5) < 0.12;
      if (isSpine) {
        r = 228; g = 222; b = 182; height = 195;
      } else {
        const s = shadeColor(base[0], base[1], base[2], rib * 18 * stroke + (nLow - 0.5) * 10, 0.28);
        r = s.r; g = s.g; b = s.b; height = clamp(128 + rib * 44);
      }
    } else {
      const ang = Math.atan2(v - 0.5, u - 0.5);
      const rad = Math.hypot(u - 0.5, v - 0.5);
      const star = Math.cos(ang * 5);
      const s = shadeColor(base[0], base[1], base[2], star * 14 * smoothstep(0.1, 0.45, rad) + (0.45 - rad) * 18, 0.30);
      r = s.r; g = s.g; b = s.b; height = clamp(138 + star * 24);
    }
    rough = 198; spec = 22;
  }

  // =========================================================================
  // 19, 20, 29: 砂岩側／頂與陶瓦
  // =========================================================================
  else if (t === 19 || t === 20 || t === 29) {
    if (t === 29) {
      const waveV = v + (tileFbm2(u, v, 291, 2, 4) - 0.5) * 0.16;
      const band = Math.sin(waveV * Math.PI * 5);
      const band2 = Math.sin(waveV * Math.PI * 2.5 + 0.8);
      const tr = lerp(base[0], 152, smoothstep(0.3, 0.9, band2) * 0.45);
      const tg = lerp(base[1], 76, smoothstep(0.3, 0.9, band2) * 0.45);
      const tb = lerp(base[2], 54, smoothstep(0.3, 0.9, band2) * 0.45);
      const s = shadeColor(tr, tg, tb, band * 14 * stroke + (nLow - 0.5) * 10, 0.35);
      r = s.r; g = s.g; b = s.b; height = clamp(128 + band * 24);
      rough = 188; spec = 24;
    } else if (t === 19) {
      // 砂岩側：上方雕花簷口＋層狀細砂沉積紋
      const cornice = v < 0.22;
      const glyph = v > 0.06 && v < 0.16 && (wrapF(u * 4) > 0.24 && wrapF(u * 4) < 0.76);
      const strata = Math.sin((v * 5 + nLow * 0.5) * Math.PI * 2) * 10;
      const amt = cornice ? (glyph ? -18 : 12) : (v > 0.22 && v < 0.28 ? -16 : strata * stroke);
      const s = shadeColor(base[0], base[1], base[2], amt + (nFine - 0.5) * 6 * grain, 0.38);
      r = s.r; g = s.g; b = s.b;
      height = cornice ? (glyph ? 105 : 168) : clamp(124 + strata * 1.8);
      rough = 196; spec = 22;
    } else {
      // 砂岩頂：四分切面石磚微斜角
      const su = wrapF(u * 2), sv = wrapF(v * 2);
      const seam = su < 0.06 || sv < 0.06;
      const hi = !seam && (su < 0.14 || sv < 0.14);
      const amt = (seam ? -18 : hi ? 10 : 0) * bevel + (nLow - 0.5) * 14 * stroke;
      const s = shadeColor(base[0], base[1], base[2], amt, 0.38);
      r = s.r; g = s.g; b = s.b; height = seam ? 82 : hi ? 156 : 136;
      rough = 192; spec = 26;
    }
  }

  // =========================================================================
  // 21, 103: 紅磚 & 黑曜磚（錯縫窯燒色差＋斜角倒角＋灰漿細點）
  // =========================================================================
  else if (t === 21 || t === 103) {
    const isObs = t === 103;
    const row = Math.floor(v * 4);
    const stag = (row & 1) * 0.5;
    const col = Math.floor(u * 2 + stag);
    const su = wrapF(u * 2 + stag);
    const sv = wrapF(v * 4);
    const mortar = sv < 0.125 || su < 0.065;
    if (mortar) {
      if (isObs) {
        r = 98; g = 74; b = 136;
        er = 32 * emStrength; eg = 18 * emStrength; eb = 56 * emStrength;
      } else {
        const ms = shadeColor(acc.mortar[0], acc.mortar[1], acc.mortar[2], (nFine - 0.5) * 10, 0.05);
        r = ms.r; g = ms.g; b = ms.b;
      }
      height = 72; rough = 228; spec = 12;
    } else {
      const bTone = (hash(col & 1, row, t * 31) - 0.5) * (isObs ? 16 : 26);
      const hi = sv < 0.21 || su < 0.115;
      const sh = sv > 0.90 || su > 0.945;
      const sheen = isObs && Math.abs((su + sv) - 1.1) < 0.12 ? 18 : 0;
      const amt = bTone + (hi ? 16 : sh ? -18 : 0) * bevel + sheen + (nLow - 0.5) * 12 * stroke + (nFine - 0.5) * 6 * grain;
      const s = shadeColor(base[0], base[1], base[2], amt, isObs ? -0.35 : 0.36);
      r = s.r; g = s.g; b = s.b;
      height = clamp(168 + (hi ? 26 : sh ? -24 : 0));
      rough = isObs ? 44 : 184; spec = isObs ? 218 : 28;
    }
  }

  // =========================================================================
  // 43: 發光晶石（多切面輝光稜晶簇＋耀眼核心）
  // =========================================================================
  else if (t === 43) {
    const radial = Math.hypot(u - 0.5, v - 0.5);
    const f1 = Math.floor((u + v) * 3.5);
    const f2 = Math.floor((u - v + 1) * 3.5);
    const facet = ((f1 + f2) & 1) === 0;
    const ridge = Math.abs(wrapF((u + v) * 3.5) - 0.5) > 0.44 || Math.abs(wrapF((u - v + 1) * 3.5) - 0.5) > 0.44;
    if (radial < 0.22 || isBorder) {
      r = acc.glow[0]; g = acc.glow[1]; b = acc.glow[2];
      er = r * 0.95 * emStrength; eg = g * 0.98 * emStrength; eb = b * 0.96 * emStrength;
      height = 235;
    } else if (ridge) {
      r = lerp(base[0], 255, 0.55); g = lerp(base[1], 255, 0.55); b = lerp(base[2], 255, 0.55);
      er = r * 0.8 * emStrength; eg = g * 0.9 * emStrength; eb = b * 0.92 * emStrength;
      height = 225;
    } else {
      const s = shadeColor(base[0], base[1], base[2], facet ? 20 : -22, -0.35);
      r = s.r; g = s.g; b = s.b;
      const gm = facet ? 0.78 : 0.46;
      er = r * gm * 0.88 * emStrength; eg = g * gm * 0.95 * emStrength; eb = b * gm * 0.94 * emStrength;
      height = facet ? 210 : 155;
    }
    rough = 28; spec = 248;
  }

  // =========================================================================
  // 44, 45: 手藝台頂／側（拼花硬木＋3×3 鑲嵌工作格＋黃銅角釘＋工具架）
  // =========================================================================
  else if (t === 44) {
    const rim = u < 0.11 || u > 0.89 || v < 0.11 || v > 0.89;
    const brassCorner = (u < 0.11 || u > 0.89) && (v < 0.11 || v > 0.89);
    const inGrid = u >= 0.17 && u <= 0.83 && v >= 0.17 && v <= 0.83;
    const gLine = inGrid && (Math.abs(wrapF((u - 0.17) / 0.22)) < 0.09 || Math.abs(wrapF((v - 0.17) / 0.22)) < 0.09);
    if (brassCorner) {
      r = acc.gold[0]; g = acc.gold[1]; b = acc.gold[2]; rough = 65; spec = 220; height = 195;
    } else if (rim) {
      const s = shadeColor(base[0] * 0.72, base[1] * 0.66, base[2] * 0.60, (u < 0.11 || v < 0.11) ? 14 : -14, 0.28);
      r = s.r; g = s.g; b = s.b; height = 165; rough = 185;
    } else if (gLine) {
      r = 76; g = 54; b = 36; height = 98;
    } else {
      const grainW = Math.sin(u * Math.PI * 10 + nLow * 3) * 6;
      const cellId = hash(Math.floor((u - 0.17) / 0.22), Math.floor((v - 0.17) / 0.22), 443);
      const s = shadeColor(base[0], base[1], base[2], grainW + (cellId - 0.5) * 14, 0.30);
      r = s.r; g = s.g; b = s.b; height = 142; rough = 175; spec = 32;
    }
  }
  else if (t === 45) {
    const topBand = v < 0.18;
    const panel = u > 0.14 && u < 0.86 && v > 0.28 && v < 0.86;
    const panelRim = panel && (u < 0.20 || u > 0.80 || v < 0.34 || v > 0.80);
    const sawBlade = sdSeg(u, v, 0.28, 0.66, 0.50, 0.44) < 0.048;
    const hammer = (Math.abs(u - 0.68) < 0.038 && v > 0.44 && v < 0.74) || (Math.abs(v - 0.44) < 0.048 && u > 0.58 && u < 0.78);
    if (topBand) {
      const s = shadeColor(base[0] * 1.15, base[1] * 1.10, base[2] * 1.02, v < 0.06 ? 14 : -8, 0.28);
      r = s.r; g = s.g; b = s.b; height = 166;
    } else if (sawBlade || (hammer && Math.abs(v - 0.44) < 0.048)) {
      r = acc.iron[0]; g = acc.iron[1]; b = acc.iron[2]; rough = 72; spec = 205; height = 188;
    } else if (hammer) {
      r = 122; g = 84; b = 52; height = 182;
    } else if (panelRim) {
      const s = shadeColor(base[0] * 0.70, base[1] * 0.64, base[2] * 0.58, 0, 0.22);
      r = s.r; g = s.g; b = s.b; height = 110;
    } else {
      const s = shadeColor(base[0], base[1], base[2], Math.sin(u * Math.PI * 10) * 5 + (nLow - 0.5) * 14, 0.28);
      r = s.r; g = s.g; b = s.b; height = 132;
    }
  }

  // =========================================================================
  // 46, 47: 風箱熔煉窯（砌石爐體＋拱門鐵柵＋熾烈炭火餘燼）
  // =========================================================================
  else if (t === 46 || t === 47) {
    const st = paintStoneBase(u, v, 461, base[0], base[1], base[2], false, stroke, grain, bevel, -0.15);
    r = st.r; g = st.g; b = st.b; height = st.height;
    rough = 178; spec = 42;
    if (t === 46) {
      const archD = Math.hypot(u - 0.5, (v - 0.62) * 0.9);
      const inMouth = (v > 0.62 && v < 0.88 && Math.abs(u - 0.5) < 0.26) || (v <= 0.62 && archD < 0.26);
      const keystone = !inMouth && ((v > 0.62 && v < 0.90 && Math.abs(u - 0.5) < 0.34) || (v <= 0.62 && archD < 0.34));
      const grate = inMouth && (Math.abs(u - 0.40) < 0.022 || Math.abs(u - 0.60) < 0.022);
      const band = Math.abs(v - 0.24) < 0.045;
      if (inMouth && !grate) {
        const flameH = 0.86 - v;
        if (flameH < 0.16 && Math.abs(u - 0.5) < 0.14) {
          r = 255; g = 236; b = 132; er = 255 * emStrength; eg = 212 * emStrength; eb = 92 * emStrength;
        } else if (flameH < 0.26) {
          r = 252; g = 136; b = 36; er = 240 * emStrength; eg = 112 * emStrength; eb = 24 * emStrength;
        } else {
          r = 72; g = 26; b = 20; er = 90 * emStrength; eg = 22 * emStrength; eb = 8 * emStrength;
        }
        height = 48; rough = 42; spec = 160;
      } else if (grate || band) {
        r = 58; g = 64; b = 72; height = 192; rough = 92; spec = 175;
      } else if (keystone) {
        const ks = shadeColor(base[0] * 1.18, base[1] * 1.14, base[2] * 1.08, 0, -0.1);
        r = ks.r; g = ks.g; b = ks.b; height = 178;
      }
    } else {
      const vent = Math.hypot(u - 0.5, v - 0.5);
      if (vent < 0.22) { r = 34; g = 32; b = 38; height = 40; }
      else if (vent < 0.32) { r = 74; g = 80; b = 88; height = 195; rough = 95; spec = 165; }
    }
  }

  // =========================================================================
  // 48, 49: 晶石共鳴台（玄石鑲金＋發光青色符文幾何）
  // =========================================================================
  else if (t === 48 || t === 49) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const ring = Math.abs(rad - 0.29) < 0.048 || Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.36) < 0.032;
    const rune = t === 49 && Math.abs(v - 0.36) < 0.065 && Math.abs(u - 0.5) < 0.32 && wrapF(u * 6) > 0.25;
    if (ring || rune || (t === 48 && rad < 0.10)) {
      r = acc.glow[0]; g = acc.glow[1]; b = acc.glow[2];
      er = r * 0.92 * emStrength; eg = g * 0.98 * emStrength; eb = b * 0.96 * emStrength;
      height = 205; rough = 32; spec = 240;
    } else if (isBorder) {
      r = acc.gold[0] * 0.85; g = acc.gold[1] * 0.85; b = acc.gold[2] * 0.85;
      height = 175; rough = 78; spec = 200;
    } else {
      const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 16, -0.25);
      r = s.r; g = s.g; b = s.b; rough = 128; spec = 96;
    }
  }

  // =========================================================================
  // 50, 51: 煉金營火鍋（鑄鐵鉚釘鍋身＋滾沸翡翠秘藥氣泡）
  // =========================================================================
  else if (t === 50) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    if (rad > 0.35) {
      const rim = rad < 0.43;
      r = rim ? 76 : 46; g = rim ? 82 : 52; b = rim ? 90 : 58;
      height = rim ? 198 : 145; rough = 88; spec = 185;
    } else {
      const swirl = Math.sin(rad * 16 + Math.atan2(v - 0.5, u - 0.5) * 2) * 12;
      const bub = Math.hypot(u - 0.38, v - 0.44) < 0.065 || Math.hypot(u - 0.62, v - 0.58) < 0.055 || Math.hypot(u - 0.52, v - 0.32) < 0.04;
      const s = shadeColor(base[0], base[1], base[2], bub ? 42 : swirl, -0.3);
      r = s.r; g = s.g; b = s.b;
      er = (bub ? 120 : 68) * emStrength; eg = (bub ? 225 : 168) * emStrength; eb = (bub ? 185 : 128) * emStrength;
      height = bub ? 156 : 118; rough = 32; spec = 215;
    }
  }
  else if (t === 51) {
    const hoop = Math.abs(v - 0.25) < 0.05 || Math.abs(v - 0.72) < 0.05;
    const rivet = hoop && (Math.abs(u - 0.2) < 0.035 || Math.abs(u - 0.5) < 0.035 || Math.abs(u - 0.8) < 0.035);
    const s = shadeColor(base[0], base[1], base[2], rivet ? 32 : hoop ? 12 : (nLow - 0.5) * 14, -0.2);
    r = s.r; g = s.g; b = s.b; rough = rivet ? 60 : 108; spec = 165; height = rivet ? 195 : hoop ? 168 : 138;
  }

  // =========================================================================
  // 52, 53: 製圖星盤桌（黃銅同心星盤刻度＋天象十字指針＋星辰圖紙）
  // =========================================================================
  else if (t === 52) {
    const dx = u - 0.5, dy = v - 0.5;
    const rad = Math.hypot(dx, dy);
    const ring1 = Math.abs(rad - 0.36) < 0.032;
    const ring2 = Math.abs(rad - 0.20) < 0.025;
    const cross = (Math.abs(dx) < 0.022 || Math.abs(dy) < 0.022) && rad < 0.38;
    const rim = edgeDist < 0.09;
    if (ring1 || ring2 || cross || rad < 0.06) {
      r = acc.gold[0]; g = acc.gold[1]; b = acc.gold[2];
      rough = 52; spec = 232; height = 188;
    } else if (rim) {
      const s = shadeColor(base[0] * 0.68, base[1] * 0.62, base[2] * 0.54, 0, 0.25);
      r = s.r; g = s.g; b = s.b; height = 168;
    } else {
      const paper = Math.sin(u * 22 + v * 10) * 4;
      const s = shadeColor(224, 210, 174, paper + (rad < 0.36 ? -12 : 0), 0.28);
      r = s.r; g = s.g; b = s.b; height = 132; rough = 212;
    }
  }
  else if (t === 53) {
    const trim = v < 0.16;
    const brass = Math.abs(u - 0.5) < 0.12 && v > 0.32 && v < 0.72;
    if (trim) { r = acc.gold[0] * 0.88; g = acc.gold[1] * 0.88; b = acc.gold[2] * 0.88; rough = 68; spec = 210; height = 168; }
    else if (brass) { r = acc.iron[0]; g = acc.iron[1]; b = acc.iron[2]; rough = 76; spec = 195; height = 162; }
    else { const s = shadeColor(base[0], base[1], base[2], Math.sin(u * Math.PI * 10) * 5 + (nLow - 0.5) * 14, 0.25); r = s.r; g = s.g; b = s.b; }
  }

  // =========================================================================
  // 54, 55: 儲物箱（橡木橫紋＋鉚釘深鐵包邊＋雕花金銅鎖扣）
  // =========================================================================
  else if (t === 54 || t === 55) {
    const ironBand = edgeDist < 0.105 || (t === 55 && Math.abs(v - 0.5) < 0.045);
    const rivet = ironBand && ((Math.abs(u - 0.06) < 0.025 || Math.abs(u - 0.94) < 0.025) && (Math.abs(v - 0.16) < 0.03 || Math.abs(v - 0.84) < 0.03));
    const lidSeam = t === 54 && Math.abs(v - 0.34) < 0.03;
    const latch = t === 54 && Math.abs(u - 0.5) < 0.095 && v > 0.25 && v < 0.50;
    const keyhole = t === 54 && Math.abs(u - 0.5) < 0.026 && v > 0.36 && v < 0.44;
    if (keyhole) {
      r = 24; g = 22; b = 28; height = 65;
    } else if (latch) {
      const s = shadeColor(acc.gold[0], acc.gold[1], acc.gold[2], v < 0.32 ? 18 : -10, 0.35);
      r = s.r; g = s.g; b = s.b; rough = 48; spec = 235; height = 212;
    } else if (rivet) {
      r = 148; g = 158; b = 168; rough = 65; spec = 215; height = 205;
    } else if (ironBand || lidSeam) {
      r = 52; g = 58; b = 66; rough = 96; spec = 165; height = lidSeam ? 92 : 178;
    } else {
      const grainW = Math.sin(v * Math.PI * 10 + nLow * 2.5) * 7;
      const s = shadeColor(base[0], base[1], base[2], grainW + (nFine - 0.5) * 6 * grain, 0.32);
      r = s.r; g = s.g; b = s.b; height = 142; rough = 184; spec = 32;
    }
  }

  // =========================================================================
  // 56: 告示牌（斜角木牌＋釘頭）
  // =========================================================================
  else if (t === 56) {
    const rim = edgeDist < 0.08;
    const nail = (Math.abs(u - 0.14) < 0.028 || Math.abs(u - 0.86) < 0.028) && Math.abs(v - 0.5) < 0.032;
    if (nail) { r = 68; g = 74; b = 82; height = 175; }
    else {
      const grainW = Math.sin(v * Math.PI * 12 + nLow * 2) * 6;
      const s = shadeColor(base[0], base[1], base[2], (rim ? -16 : grainW) + (nFine - 0.5) * 5, 0.30);
      r = s.r; g = s.g; b = s.b; height = rim ? 110 : 144;
    }
  }

  // =========================================================================
  // 57, 60, 66: 營火／燈籠／火把核心
  // =========================================================================
  else if (t === 57 || t === 60 || t === 66) {
    if (t === 66) {
      const cd = Math.hypot(u - 0.5, (v - 0.54) * 0.92);
      if (cd < 0.18) {
        r = 255; g = 250; b = 200; er = 255 * emStrength; eg = 232 * emStrength; eb = 138 * emStrength;
      } else if (cd < 0.38) {
        r = 255; g = 198; b = 78; er = 255 * emStrength; eg = 182 * emStrength; eb = 64 * emStrength;
      } else {
        r = 242; g = 118; b = 32; er = 228 * emStrength; eg = 104 * emStrength; eb = 24 * emStrength;
      }
      rough = 36; spec = 165; height = 190;
    } else if (t === 60) {
      const frame = edgeDist < 0.14 || Math.abs(u - 0.5) < 0.045;
      if (frame) {
        r = 46; g = 52; b = 60; rough = 92; spec = 180; height = 198;
      } else {
        const rad = Math.hypot(u - 0.5, v - 0.5);
        r = lerp(255, 242, clamp01(rad * 2.2));
        g = lerp(242, 168, clamp01(rad * 2.2));
        b = lerp(164, 62, clamp01(rad * 2.2));
        er = r * 0.95 * emStrength; eg = g * 0.90 * emStrength; eb = b * 0.72 * emStrength;
        rough = 38; spec = 180; height = 148;
      }
    } else {
      const rad = Math.hypot(u - 0.5, v - 0.52);
      if (rad < 0.22) { r = 255; g = 234; b = 128; er = 255 * emStrength; eg = 210 * emStrength; eb = 92 * emStrength; }
      else if (rad < 0.42) { r = 248; g = 128; b = 34; er = 235 * emStrength; eg = 112 * emStrength; eb = 24 * emStrength; }
      else { r = 74; g = 46; b = 30; }
      rough = 95;
    }
  }

  // =========================================================================
  // 58, 59: 行軍床鋪（菱格絎縫被面＋柔軟折痕枕頭＋雕木床框）
  // =========================================================================
  else if (t === 58) {
    if (u < 0.24) {
      const pv = Math.hypot((u - 0.12) * 1.4, v - 0.5);
      const s = shadeColor(242, 244, 240, (0.35 - pv) * 28, -0.15);
      r = s.r; g = s.g; b = s.b; height = clamp(168 + (0.35 - pv) * 32); rough = 225;
    } else if (u < 0.30 || isBorder) {
      r = 228; g = 222; b = 204; height = 152; rough = 215;
    } else {
      const q = Math.abs(wrapF((u + v) * 4) - 0.5) < 0.08 || Math.abs(wrapF((u - v + 1) * 4) - 0.5) < 0.08;
      const s = shadeColor(base[0], base[1], base[2], q ? -18 : (nLow - 0.5) * 14, 0.2);
      r = s.r; g = s.g; b = s.b; height = q ? 128 : 162; rough = 218;
    }
  }
  else if (t === 59) {
    const leg = u < 0.12 || u > 0.88;
    const s = shadeColor(base[0], base[1], base[2], leg ? -18 : (v < 0.4 ? 14 : -6) + Math.sin(u * 18) * 4, 0.28);
    r = s.r; g = s.g; b = s.b; height = leg ? 168 : 138;
  }

  // =========================================================================
  // 61, 62: 玄武石柱（古典凹槽石柱＋上下柱礎飾環）
  // =========================================================================
  else if (t === 61) {
    const cap = v < 0.12 || v > 0.88;
    const flute = Math.sin(u * Math.PI * 10);
    const amt = cap ? (v < 0.06 || v > 0.94 ? -16 : 16) : flute * 16 * bevel + (nLow - 0.5) * 8;
    const s = shadeColor(base[0], base[1], base[2], amt, -0.2);
    r = s.r; g = s.g; b = s.b; height = cap ? 185 : clamp(128 + flute * 36);
    rough = 148; spec = 78;
  }
  else if (t === 62) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const ring = Math.abs(rad - 0.34) < 0.06 || isBorder;
    const s = shadeColor(base[0], base[1], base[2], ring ? 16 : (nLow - 0.5) * 14 - 8, -0.2);
    r = s.r; g = s.g; b = s.b; height = ring ? 180 : 132;
    rough = 142; spec = 84;
  }

  // =========================================================================
  // 63, 64: 木門／活板門（窗櫺鏤空、鐵鉸鏈、黃銅把手與雕花下板）
  // =========================================================================
  else if (t === 63) {
    const winA = u > 0.18 && u < 0.46 && v > 0.14 && v < 0.42;
    const winB = u > 0.54 && u < 0.82 && v > 0.14 && v < 0.42;
    const mullion = (winA && (Math.abs(u - 0.32) < 0.025 || Math.abs(v - 0.28) < 0.025))
                 || (winB && (Math.abs(u - 0.68) < 0.025 || Math.abs(v - 0.28) < 0.025));
    const hinge = u < 0.14 && (Math.abs(v - 0.26) < 0.038 || Math.abs(v - 0.74) < 0.038);
    const knob = Math.hypot(u - 0.82, v - 0.54) < 0.055;
    const lowPanel = u > 0.18 && u < 0.82 && v > 0.56 && v < 0.88;
    const lowRim = lowPanel && (u < 0.23 || u > 0.77 || v < 0.61 || v > 0.83);
    if ((winA || winB) && !mullion) { alpha = 0; }
    else if (knob) { r = acc.gold[0]; g = acc.gold[1]; b = acc.gold[2]; rough = 52; spec = 230; height = 215; }
    else if (hinge) { r = 54; g = 60; b = 68; rough = 92; spec = 175; height = 195; }
    else {
      const grainW = Math.sin(u * Math.PI * 10 + nLow * 2) * 5;
      const amt = isBorder || mullion || lowRim ? -20 : lowPanel ? grainW - 6 : grainW + 8;
      const s = shadeColor(base[0], base[1], base[2], amt, 0.28);
      r = s.r; g = s.g; b = s.b; height = lowRim ? 102 : 148;
    }
  }
  else if (t === 64) {
    const hole = (Math.abs(u - 0.28) < 0.11 || Math.abs(u - 0.72) < 0.11) && (Math.abs(v - 0.28) < 0.11 || Math.abs(v - 0.72) < 0.11);
    const rivet = isBorder && (Math.abs(u - 0.10) < 0.04 || Math.abs(u - 0.90) < 0.04) && (Math.abs(v - 0.10) < 0.04 || Math.abs(v - 0.90) < 0.04);
    if (hole) alpha = 0;
    else if (rivet) { r = 62; g = 68; b = 76; height = 192; rough = 96; spec = 165; }
    else {
      const s = shadeColor(base[0], base[1], base[2], isBorder ? -20 : Math.sin(v * 20) * 6, 0.28);
      r = s.r; g = s.g; b = s.b; height = isBorder ? 168 : 138;
    }
  }

  // =========================================================================
  // 65, 102: 山野晶花 & 雲穹星花（多瓣精雕交叉植物）
  // =========================================================================
  else if (t === 65 || t === 102) {
    const dx = u - 0.5, dy = v - 0.30;
    const ang = Math.atan2(dy, dx);
    const rad = Math.hypot(dx, dy);
    const petals = t === 102 ? 0.20 + Math.pow(Math.abs(Math.cos(ang * 2)), 2) * 0.10 : 0.17 + Math.abs(Math.cos(ang * 2.5)) * 0.09;
    const inPetal = rad < petals;
    const inStem = Math.abs(u - 0.5 - Math.sin(v * 6) * 0.035) < 0.048 && v >= 0.40 && v < 0.96;
    const inLeaf = (Math.hypot((u - 0.34) * 1.1, (v - 0.66) * 1.8) < 0.14) || (Math.hypot((u - 0.66) * 1.1, (v - 0.62) * 1.8) < 0.14);
    if (!inPetal && !inStem && !inLeaf) alpha = 0;
    else if (inPetal) {
      if (rad < 0.08) {
        r = 255; g = 232; b = 148; er = 210 * emStrength; eg = 185 * emStrength; eb = 96 * emStrength;
      } else {
        const edge = rad / petals;
        r = lerp(222, t === 102 ? 128 : 96, edge);
        g = lerp(255, t === 102 ? 228 : 236, edge);
        b = lerp(252, t === 102 ? 255 : 212, edge);
        er = (t === 102 ? 96 : 82) * emStrength; eg = 192 * emStrength; eb = (t === 102 ? 236 : 174) * emStrength;
      }
      rough = 62; spec = 160;
    } else {
      const s = shadeColor(62, t === 102 ? 162 : 146, t === 102 ? 134 : 78, inStem ? -8 : 12, 0.2);
      r = s.r; g = s.g; b = s.b;
    }
  }

  // =========================================================================
  // 67, 68, 69: 熔岩、溫泉水、黑曜石
  // =========================================================================
  else if (t === 67) {
    const warp = tileFbm2(u, v, 673, 4, 4);
    const vein = Math.sin((u * 2 + warp * 1.4) * Math.PI * 2) * Math.cos((v * 2 - warp * 1.2) * Math.PI * 2);
    if (vein > 0.36) {
      r = 255; g = 218; b = 96; er = 255 * emStrength; eg = 192 * emStrength; eb = 64 * emStrength;
    } else if (vein > 0.08) {
      r = 248; g = 108; b = 28; er = 236 * emStrength; eg = 84 * emStrength; eb = 18 * emStrength;
    } else {
      r = 104; g = 26; b = 22; er = 72 * emStrength; eg = 16 * emStrength; eb = 8 * emStrength;
    }
    height = clamp(128 + vein * 42); rough = 68;
  }
  else if (t === 68) {
    const swirl = Math.sin((u * 2 + v * 2 + nLow * 1.6) * Math.PI * 2) * 14;
    const s = shadeColor(base[0], base[1], base[2], swirl + (nMid - 0.5) * 10, -0.3);
    r = s.r; g = s.g; b = s.b;
    alpha = 0.78; rough = 22; spec = 212;
  }
  else if (t === 69) {
    const vor = tileVoronoi2(u, v, 691, 4, 4, 0.78);
    const glint = vor.edge < 0.06 && (vor.dx + vor.dy < 0);
    const s = shadeColor(base[0], base[1], base[2], glint ? 34 : (vor.id - 0.5) * 20, -0.45);
    r = s.r; g = s.g; b = s.b;
    if (glint) { r = lerp(r, 118, 0.48); g = lerp(g, 82, 0.48); b = lerp(b, 168, 0.48); }
    height = clamp(140 + (vor.id - 0.5) * 35); rough = 34; spec = 224;
  }

  // =========================================================================
  // 70..76: 風車葉輪與共鳴晶能機械家族
  // =========================================================================
  else if (t === 70) {
    const lattice = Math.abs(wrapF(u * 4) - 0.5) < 0.08 || Math.abs(wrapF(v * 4) - 0.5) < 0.08 || isBorder;
    if (lattice) { r = 118; g = 86; b = 54; height = 165; }
    else { const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 14, 0.25); r = s.r; g = s.g; b = s.b; rough = 215; }
  }
  else if (t >= 71 && t <= 76) {
    const rim = edgeDist < 0.12;
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const ring = Math.abs(rad - 0.28) < 0.045;
    const core = rad < 0.14;
    if (ring || core) {
      r = acc.glow[0]; g = acc.glow[1]; b = acc.glow[2];
      er = r * 0.90 * emStrength; eg = g * 0.95 * emStrength; eb = b * 0.98 * emStrength;
      rough = 28; spec = 242; height = 215;
    } else if (rim) {
      const s = shadeColor(56, 72, 92, (u < v ? 12 : -12), -0.2);
      r = s.r; g = s.g; b = s.b; rough = 78; spec = 195; height = 185;
    } else {
      const cell = t === 71 && (Math.abs(wrapF(u * 4)) < 0.06 || Math.abs(wrapF(v * 4)) < 0.06);
      const s = shadeColor(base[0], base[1], base[2], cell ? -20 : (nLow - 0.5) * 14, -0.25);
      r = s.r; g = s.g; b = s.b; rough = 64; spec = 205; height = 140;
    }
    if (t === 75 && Math.abs(u - 0.5) < 0.26 && Math.abs(v - 0.5) < 0.26) alpha = 0.85;
  }

  // =========================================================================
  // 77..90: 原創奇幻生態系方塊
  // =========================================================================
  else if (t === 77) {
    const fil = tileFbm2(u, v, 771, 6, 4);
    const spore = tileVoronoi2(u, v, 779, 5, 5, 0.88);
    if (spore.d1 < 0.12 && spore.id > 0.72) {
      r = 148; g = 232; b = 246; er = 72 * emStrength; eg = 132 * emStrength; eb = 158 * emStrength;
      height = 175;
    } else {
      const s = shadeColor(base[0], base[1], base[2], (fil - 0.5) * 24 * stroke, -0.35);
      r = s.r; g = s.g; b = s.b; height = clamp(128 + fil * 36);
    }
    rough = 208;
  }
  else if (t === 78) {
    const overhang = 0.22 + tileNoise2(u, 0.2, 781, 6, 2) * 0.16;
    if (v < overhang) {
      const topRgb = pack.palette[77];
      const s = shadeColor(topRgb[0], topRgb[1], topRgb[2], v > overhang - 0.05 ? -10 : 8, -0.3);
      r = s.r; g = s.g; b = s.b; height = 160;
    } else {
      const dr = pack.palette[2];
      const ao = smoothstep(overhang + 0.08, overhang, v) * -22;
      const s = shadeColor(dr[0], dr[1], dr[2], (nLow - 0.5) * 20 + ao, 0.2);
      r = s.r; g = s.g; b = s.b; height = 112;
    }
  }
  else if (t === 79) {
    const sil = Math.sin(u * Math.PI * 8) * 7 + (nLow - 0.5) * 10;
    const s = shadeColor(base[0], base[1], base[2], sil, -0.2);
    r = s.r; g = s.g; b = s.b; height = clamp(134 + sil * 2); rough = 168;
  }
  else if (t === 80) {
    const vor = tileVoronoi2(u, v, 803, 4, 4, 0.85);
    const glowSpot = vor.d1 < 0.16 && vor.id > 0.62;
    if (glowSpot) {
      r = lerp(164, 232, 1 - vor.d1 / 0.16);
      g = lerp(228, 252, 1 - vor.d1 / 0.16);
      b = 250;
      er = 98 * emStrength; eg = 152 * emStrength; eb = 204 * emStrength;
      height = 195;
    } else {
      const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 22 * stroke, -0.32);
      r = s.r; g = s.g; b = s.b; height = clamp(132 + (nLow - 0.5) * 28);
      if (nLow > 0.65) { er = 26 * emStrength; eg = 54 * emStrength; eb = 92 * emStrength; }
    }
    rough = 148; spec = 72;
  }
  else if (t === 81) {
    const colWave = Math.cos(u * Math.PI * 6);
    const groove = Math.abs(wrapF(u * 3) - 0.5) < 0.055;
    const amt = groove ? -20 * bevel : colWave * 13 * bevel + (nLow - 0.5) * 10;
    const s = shadeColor(base[0], base[1], base[2], amt, -0.24);
    r = s.r; g = s.g; b = s.b; height = groove ? 80 : clamp(144 + colWave * 30);
    rough = 152; spec = 74;
  }
  else if (t === 82) {
    // 蜂巢六角玄武柱頂
    let d1 = 9, d2 = 9, hid = 0;
    for (let ry = -1; ry <= 2; ry++) {
      for (let cx = -1; cx <= 2; cx++) {
        const hx = cx * 0.5 + (ry & 1 ? 0.25 : 0);
        const hy = ry * 0.5;
        const dd = Math.hypot(u - hx, v - hy);
        if (dd < d1) { d2 = d1; d1 = dd; hid = hash(cx & 3, ry & 3, 823); }
        else if (dd < d2) d2 = dd;
      }
    }
    const hexSeam = d2 - d1 < 0.048;
    const amt = hexSeam ? -22 * bevel : (0.24 - d1) * 26 + (hid - 0.5) * 14;
    const s = shadeColor(base[0], base[1], base[2], amt, -0.22);
    r = s.r; g = s.g; b = s.b; height = hexSeam ? 72 : clamp(164 - d1 * 90);
    rough = 138; spec = 92;
  }
  else if (t === 83) {
    const st = paintStoneBase(u, v, 831, base[0], base[1], base[2], false, stroke, grain, bevel, -0.24);
    r = st.r; g = st.g; b = st.b; height = st.height;
    const vein = Math.abs(Math.sin((u * 1.0 + v * 2.0 + nLow * 1.2) * Math.PI * 2)) < 0.08 && nMid > 0.42;
    if (vein) {
      r = 122; g = 216; b = 208; er = 38 * emStrength; eg = 104 * emStrength; eb = 108 * emStrength;
      rough = 48; spec = 215; height = 195;
    }
  }
  else if (t === 84) {
    const vor = tileVoronoi2(u, v, 841, 4, 4, 0.72);
    const seam = smoothstep(0.06, 0.0, vor.edge);
    const glint = nFine > 0.945 ? 16 : 0;
    const s = shadeColor(base[0], base[1], base[2], -seam * 14 + (vor.id - 0.5) * 12 + glint, -0.2);
    r = s.r; g = s.g; b = s.b; height = clamp(148 - seam * 38);
    rough = 38; spec = 215;
  }
  else if (t === 85) {
    const frame = edgeDist < 0.11 || Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.54) < 0.055;
    if (frame) {
      const s = shadeColor(base[0] * 0.72, base[1] * 0.78, base[2] * 0.80, (edgeDist < 0.05 ? -14 : 10), -0.25);
      r = s.r; g = s.g; b = s.b; height = 195; rough = 120; spec = 110;
    } else {
      const rad = Math.hypot(u - 0.5, v - 0.5);
      r = lerp(228, 128, clamp01(rad * 2.1));
      g = lerp(255, 224, clamp01(rad * 2.1));
      b = lerp(248, 218, clamp01(rad * 2.1));
      er = r * 0.65 * emStrength; eg = g * 0.78 * emStrength; eb = b * 0.74 * emStrength;
      rough = 32; spec = 225; height = 160;
    }
  }
  else if (t === 86) {
    const cyl = Math.cos((u - 0.5) * Math.PI) * 20 - 6;
    const node = Math.abs(wrapF(v * 3 + 0.16) - 0.5) < 0.055;
    if (node) { r = 218; g = 182; b = 118; height = 185; rough = 120; spec = 85; }
    else { const s = shadeColor(base[0], base[1], base[2], cyl + (nLow - 0.5) * 10, 0.26); r = s.r; g = s.g; b = s.b; height = clamp(128 + cyl * 1.8); }
  }
  else if (t === 87) {
    const vor = tileVoronoi2(u, v, 871, 5, 5, 0.86);
    const vor2 = tileVoronoi2(wrapF(u + 0.41), wrapF(v + 0.27), 877, 5, 5, 0.84);
    const density = Math.max(smoothstep(0.56, 0.34, vor.d1), smoothstep(0.54, 0.32, vor2.d1));
    if (density < 0.18) alpha = 0;
    else {
      const tip = (vor.dx + vor.dy < -0.04) && vor.d1 < 0.24;
      const amt = (density - 0.5) * 32 * stroke + (vor.id - 0.5) * 22 + (tip ? 22 : -8);
      const s = shadeColor(base[0], base[1], base[2], amt, 0.48);
      r = s.r; g = s.g; b = s.b; height = clamp(90 + density * 125);
    }
  }
  else if (t === 88 || t === 89) {
    if (t === 88) {
      const bk = paintBark(u, v, 881, base[0], base[1], base[2], stroke, grain, 0.35);
      r = bk.r; g = bk.g; b = bk.b; height = bk.height;
      if (tileFbm2(u, v, 887, 4, 4) > 0.72 && height < 120) {
        r = 224; g = 158; b = 56; er = 68 * emStrength; eg = 42 * emStrength; eb = 10 * emStrength;
        rough = 48; spec = 210;
      }
    } else {
      const distC = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
      const ring = Math.sin(Math.hypot(u - 0.5, v - 0.5) * Math.PI * 13);
      const s = shadeColor(base[0], base[1], base[2], distC > 0.84 ? -16 : ring * 12, 0.32);
      r = s.r; g = s.g; b = s.b;
    }
  }
  else if (t === 90) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const inner = tileFbm2(u, v, 901, 4, 4);
    const glint = Math.abs((u - 0.28) + (v - 0.28)) < 0.08 && rad < 0.36;
    const s = shadeColor(base[0], base[1], base[2], (0.46 - rad) * 38 + (inner - 0.5) * 18 + (glint ? 32 : 0), 0.45);
    r = s.r; g = s.g; b = s.b;
    er = (rad < 0.36 ? 138 : 68) * emStrength; eg = (rad < 0.36 ? 86 : 40) * emStrength; eb = 18 * emStrength;
    rough = 36; spec = 232; height = clamp(160 + (0.46 - rad) * 90);
  }

  // =========================================================================
  // 91..99: 三大原創異界維度方塊
  // =========================================================================
  else if (t === 91) {
    const tuft = tileVoronoi2(u, v, 911, 6, 5, 0.84);
    const s = shadeColor(base[0], base[1], base[2], (tuft.id - 0.5) * 20 + (tuft.dy < 0 ? 10 : -8), 0.25);
    r = s.r; g = s.g; b = s.b;
    if (tuft.d1 < 0.16 && tuft.id > 0.72) { r = 228; g = 218; b = 136; }
    height = clamp(128 + (1 - tuft.d1) * 44);
  }
  else if (t === 92 || t === 93) {
    const marble = Math.abs(Math.sin((u * 1.0 + v * 1.0 + nLow * 1.8) * Math.PI * 2));
    const vein = smoothstep(0.18, 0.0, marble);
    const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 16 - vein * 14, -0.1);
    r = s.r; g = s.g; b = s.b;
    if (vein > 0.3) { r = lerp(r, 178, 0.45); g = lerp(g, 198, 0.45); b = lerp(b, 194, 0.45); }
    rough = 128; spec = 92; height = clamp(136 - vein * 22);
    if (t === 93) {
      const c = paintOreCluster(u, v, 933, 4, 1);
      if (c === 1) { const dk = shadeColor(r, g, b, -18, -0.2); r = dk.r; g = dk.g; b = dk.b; height = 96; }
      else if (c >= 2) {
        r = c === 4 ? 236 : c === 3 ? 132 : 84;
        g = c === 4 ? 255 : c === 3 ? 240 : 196;
        b = c === 4 ? 250 : c === 3 ? 228 : 192;
        er = (c >= 3 ? 64 : 28) * emStrength; eg = (c >= 3 ? 148 : 82) * emStrength; eb = (c >= 3 ? 144 : 84) * emStrength;
        rough = 42; spec = 228; height = 212;
      }
    }
  }
  else if (t === 94 || t === 95) {
    const vor = tileVoronoi2(u, v, 941, 4, 4, 0.80);
    const crack = smoothstep(0.06, 0.0, vor.edge);
    const s = shadeColor(base[0], base[1], base[2], (vor.id - 0.5) * 20 - crack * 22, 0.15);
    r = s.r; g = s.g; b = s.b; height = clamp(136 - crack * 62);
    if (crack > 0.55) { er = 48 * emStrength; eg = 14 * emStrength; eb = 4 * emStrength; }
    rough = 186; spec = 38;
    if (t === 95) {
      const c = paintOreCluster(u, v, 957, 4, 0);
      if (c === 1) { r *= 0.72; g *= 0.68; b *= 0.68; height = 88; }
      else if (c >= 2) {
        r = c === 4 ? 255 : 246; g = c === 4 ? 222 : c === 3 ? 156 : 108; b = c === 4 ? 124 : 44;
        er = (c === 4 ? 230 : 186) * emStrength; eg = (c === 4 ? 156 : 86) * emStrength; eb = 22 * emStrength;
        rough = 52; spec = 218; height = 215;
      }
    }
  }
  else if (t === 96 || t === 97) {
    const st = paintStoneBase(u, v, 961, base[0], base[1], base[2], false, stroke, grain, bevel, -0.35);
    r = st.r; g = st.g; b = st.b; height = st.height;
    if (nFine > 0.96) { r = 186; g = 172; b = 248; er = 68 * emStrength; eg = 54 * emStrength; eb = 132 * emStrength; }
    rough = 148; spec = 88;
    if (t === 97) {
      const c = paintOreCluster(u, v, 977, 4, 1);
      if (c === 1) { r *= 0.72; g *= 0.70; b *= 0.78; height = 88; }
      else if (c >= 2) {
        r = c === 4 ? 242 : c === 3 ? 196 : 142;
        g = c === 4 ? 222 : c === 3 ? 148 : 96;
        b = 255;
        er = (c === 4 ? 192 : 124) * emStrength; eg = (c === 4 ? 148 : 82) * emStrength; eb = 224 * emStrength;
        rough = 34; spec = 242; height = 222;
      }
    }
  }
  else if (t === 98) {
    const distR = Math.hypot(u - 0.5, v - 0.5);
    const swirl = Math.sin(distR * 22 + Math.atan2(v - 0.5, u - 0.5) * 3);
    const s = shadeColor(base[0], base[1], base[2], swirl * 22, -0.45);
    r = s.r; g = s.g; b = s.b;
    alpha = 0.78; er = 96 * emStrength; eg = 184 * emStrength; eb = 236 * emStrength;
    rough = 18; spec = 244;
  }
  else if (t === 99) {
    const overhang = 0.24 + tileNoise2(u, 0.2, 991, 6, 2) * 0.14;
    if (v < overhang) {
      const topRgb = pack.palette[91];
      const s = shadeColor(topRgb[0], topRgb[1], topRgb[2], v > overhang - 0.05 ? -8 : 8, 0.22);
      r = s.r; g = s.g; b = s.b; height = 160;
    } else {
      const stoneRgb = pack.palette[92];
      const ao = smoothstep(overhang + 0.08, overhang, v) * -18;
      const s = shadeColor(stoneRgb[0], stoneRgb[1], stoneRgb[2], (nLow - 0.5) * 16 + ao, -0.1);
      r = s.r; g = s.g; b = s.b; height = 122;
    }
  }

  // =========================================================================
  // 100..104: 祭壇、紀念碑、星淵晶柱
  // =========================================================================
  else if (t === 100) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const sigil = Math.abs(rad - 0.34) < 0.042 || Math.abs(rad - 0.18) < 0.030
               || (Math.abs(u - 0.5) < 0.035 && rad < 0.36) || (Math.abs(v - 0.5) < 0.035 && rad < 0.36);
    if (sigil) {
      r = 228; g = 178; b = 255; er = 212 * emStrength; eg = 132 * emStrength; eb = 255 * emStrength;
      rough = 34; spec = 238; height = 205;
    } else if (edgeDist < 0.09) {
      r = acc.gold[0] * 0.85; g = acc.gold[1] * 0.82; b = acc.gold[2] * 0.72;
      rough = 62; spec = 210; height = 182;
    } else {
      const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 16, -0.35);
      r = s.r; g = s.g; b = s.b; rough = 124; spec = 110;
    }
  }
  else if (t === 101) {
    const band = Math.abs(u - 0.5) < 0.15 && v > 0.12 && v < 0.88;
    const rune = band && (Math.abs(wrapF(v * 5) - 0.5) < 0.14 || Math.hypot(u - 0.5, v - 0.28) < 0.08);
    if (rune) {
      r = 164; g = 252; b = 244; er = 148 * emStrength; eg = 238 * emStrength; eb = 244 * emStrength;
      rough = 28; spec = 242; height = 205;
    } else {
      const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 14 + (isBorder ? -16 : 0), -0.15);
      r = s.r; g = s.g; b = s.b; rough = 78; spec = 172;
    }
  }
  else if (t === 104) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const rib = Math.abs(u - 0.5) < 0.09 || Math.abs(Math.abs(u - 0.5) - Math.abs(v - 0.5)) < 0.055;
    if (rad < 0.22 || rib) {
      r = 198; g = 158; b = 255; er = 156 * emStrength; eg = 104 * emStrength; eb = 242 * emStrength;
      height = 228;
    } else {
      const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 20 - 10, -0.35);
      r = s.r; g = s.g; b = s.b; er = 56 * emStrength; eg = 32 * emStrength; eb = 104 * emStrength;
      height = 178;
    }
    rough = 28; spec = 244;
  }

  // =========================================================================
  // 105..109: 耕地與四季農作物
  // =========================================================================
  else if (t === 105) {
    const furrow = Math.sin(v * Math.PI * 8);
    const s = shadeColor(base[0], base[1], base[2], furrow * 20 + (nLow - 0.5) * 14 + (nFine - 0.5) * 8, 0.28);
    r = s.r; g = s.g; b = s.b; height = clamp(114 + furrow * 42); rough = 232;
  }
  else if (t === 106) {
    const col = Math.floor(u * 4);
    const su = wrapF(u * 4);
    const sway = Math.sin(v * 5 + col * 1.4) * 0.08;
    const stalk = Math.abs(su - 0.5 + sway) < 0.13 && v > 0.14;
    const ear = stalk && v > 0.16 && v < 0.54;
    if (!stalk) alpha = 0;
    else if (ear) {
      const bead = Math.sin(v * 38) * 14;
      const s = shadeColor(238, 206, 82, bead, 0.35);
      r = s.r; g = s.g; b = s.b;
    } else {
      const s = shadeColor(136, 168, 66, (nLow - 0.5) * 16, 0.25);
      r = s.r; g = s.g; b = s.b;
    }
    rough = 205;
  }
  else if (t === 107) {
    const stem = Math.abs(u - 0.5) < 0.065 && v > 0.24;
    const leaf = Math.hypot(u - 0.30, v - 0.62) < 0.16 || Math.hypot(u - 0.70, v - 0.58) < 0.16;
    const f1 = Math.hypot(u - 0.5, v - 0.34);
    const f2 = Math.hypot(u - 0.34, v - 0.44);
    if (!stem && !leaf && f1 >= 0.17 && f2 >= 0.10) alpha = 0;
    else if (f1 < 0.17 || f2 < 0.10) {
      const hi = f1 < 0.07 || f2 < 0.04;
      r = 255; g = hi ? 244 : 220; b = hi ? 168 : 88;
      er = 136 * emStrength; eg = 114 * emStrength; eb = 36 * emStrength;
    } else {
      const s = shadeColor(68, 152, 82, (nLow - 0.5) * 16, 0.25);
      r = s.r; g = s.g; b = s.b;
    }
  }
  else if (t === 108) {
    const bush = Math.hypot(u - 0.5, (v - 0.62) * 1.1) < 0.36;
    const bud = Math.hypot(u - 0.38, v - 0.44) < 0.085 || Math.hypot(u - 0.64, v - 0.48) < 0.085 || Math.hypot(u - 0.50, v - 0.32) < 0.08;
    if (!bush && !bud) alpha = 0;
    else if (bud) {
      r = 140; g = 255; b = 224; er = 96 * emStrength; eg = 198 * emStrength; eb = 166 * emStrength;
    } else {
      const s = shadeColor(52, 140, 102, (nMid - 0.5) * 26, 0.3);
      r = s.r; g = s.g; b = s.b;
    }
  }
  else if (t === 109) {
    const stem = Math.abs(u - 0.5) < 0.06 && v > 0.46;
    const dx = (u - 0.5) * 1.05, dy = (v - 0.42) * 1.35;
    const rad = Math.hypot(dx, dy);
    const petal = rad < 0.26 + Math.abs(Math.cos(Math.atan2(dy, dx) * 3)) * 0.06;
    if (!stem && !petal) alpha = 0;
    else if (rad < 0.10) {
      r = 168; g = 240; b = 255; er = 126 * emStrength; eg = 188 * emStrength; eb = 238 * emStrength;
    } else if (petal) {
      r = 232; g = 246; b = 255; er = 52 * emStrength; eg = 84 * emStrength; eb = 112 * emStrength;
    } else {
      r = 92; g = 156; b = 148;
    }
  }

  // =========================================================================
  // 110..118: 附魔台、信標、鐵軌、自動化紅石元件
  // =========================================================================
  else if (t === 110) {
    const corner = (u < 0.17 || u > 0.83) && (v < 0.17 || v > 0.83);
    const trim = edgeDist < 0.075 && !corner;
    const rune = Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.28) < 0.042;
    if (corner) { r = 72; g = 248; b = 255; er = 104 * emStrength; eg = 205 * emStrength; eb = 235 * emStrength; rough = 32; spec = 242; height = 212; }
    else if (trim || rune) { r = 244; g = 206; b = 108; er = 132 * emStrength; eg = 98 * emStrength; eb = 32 * emStrength; rough = 58; spec = 225; height = 196; }
    else { const s = shadeColor(116, 48, 158, (nLow - 0.5) * 18, -0.2); r = s.r; g = s.g; b = s.b; rough = 92; spec = 145; height = 178; }
  }
  else if (t === 111) {
    const edge = edgeDist < 0.13;
    const core = Math.hypot(u - 0.5, v - 0.5) < 0.26;
    if (edge) { r = 52; g = 70; b = 94; rough = 76; spec = 195; height = 205; }
    else if (core) { r = 232; g = 255; b = 252; er = 218 * emStrength; eg = 252 * emStrength; eb = 244 * emStrength; rough = 24; spec = 246; height = 220; }
    else { r = 102; g = 226; b = 238; er = 128 * emStrength; eg = 202 * emStrength; eb = 218 * emStrength; rough = 38; spec = 225; height = 190; }
  }
  else if (t === 112 || t === 113) {
    const isPow = t === 113;
    const railBar = Math.abs(u - 0.24) < 0.085 || Math.abs(u - 0.76) < 0.085;
    const railHi = Math.abs(u - 0.215) < 0.025 || Math.abs(u - 0.735) < 0.025;
    const coil = isPow && Math.abs(u - 0.5) < 0.105;
    const sv = wrapF(v * 4);
    const tie = sv > 0.24 && sv < 0.62 && u > 0.08 && u < 0.92;
    if (railBar) {
      if (isPow) {
        r = railHi ? 255 : 240; g = railHi ? 236 : 196; b = railHi ? 148 : 74;
        er = 96 * emStrength; eg = 64 * emStrength; eb = 18 * emStrength;
      } else {
        r = railHi ? 230 : 178; g = railHi ? 238 : 192; b = railHi ? 244 : 204;
      }
      rough = 50; spec = 235; height = 218;
    } else if (coil) {
      r = 118; g = 246; b = 242; er = 152 * emStrength; eg = 224 * emStrength; eb = 226 * emStrength;
      rough = 42; spec = 238; height = 192;
    } else if (tie) {
      const s = shadeColor(122, 86, 54, (sv < 0.34 ? 12 : -8) + (nLow - 0.5) * 14, 0.28);
      r = s.r; g = s.g; b = s.b; rough = 212; height = 148;
    } else {
      const s = shadeColor(60, 66, 74, (nMid - 0.5) * 12, -0.15);
      r = s.r; g = s.g; b = s.b; height = 88;
    }
  }
  else if (t === 114) {
    const rim = edgeDist < 0.14;
    const pit = edgeDist > 0.26;
    const rivet = (Math.abs(u - 0.08) < 0.032 || Math.abs(u - 0.92) < 0.032) && (Math.abs(v - 0.14) < 0.036 || Math.abs(v - 0.86) < 0.036);
    if (rivet) { r = 192; g = 204; b = 216; height = 225; rough = 58; spec = 225; }
    else if (pit) { r = 30; g = 34; b = 42; height = 38; }
    else if (rim) { const s = shadeColor(120, 130, 140, (u < v ? 14 : -12), -0.15); r = s.r; g = s.g; b = s.b; rough = 82; spec = 188; height = 202; }
    else { r = 74; g = 82; b = 94; rough = 104; spec = 152; height = 128; }
  }
  else if (t === 115) {
    const trim = edgeDist < 0.10;
    const groove = Math.abs(u - 0.5) < 0.16 && Math.abs(v - 0.5) < 0.16;
    if (trim) { r = 82; g = 216; b = 218; er = 58 * emStrength; eg = 144 * emStrength; eb = 156 * emStrength; rough = 52; spec = 205; }
    else if (groove) { r = 148; g = 166; b = 178; height = 116; }
    else { const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 14, -0.15); r = s.r; g = s.g; b = s.b; rough = 92; spec = 168; height = 172; }
  }
  else if (t === 116) {
    const border = edgeDist < 0.09;
    const pip = Math.abs(v - 0.5) < 0.12 && (Math.abs(u - 0.28) < 0.055 || Math.abs(u - 0.44) < 0.055 || Math.abs(u - 0.60) < 0.055 || Math.abs(u - 0.76) < 0.055);
    if (pip) { r = 118; g = 250; b = 236; er = 148 * emStrength; eg = 228 * emStrength; eb = 220 * emStrength; height = 224; rough = 32; spec = 238; }
    else if (border) { r = 46; g = 58; b = 74; height = 185; }
    else { const s = shadeColor(base[0], base[1], base[2], (nLow - 0.5) * 16, -0.15); r = s.r; g = s.g; b = s.b; rough = 98; spec = 155; }
  }
  else if (t === 117) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const ring1 = Math.abs(rad - 0.19) < 0.042;
    const ring2 = Math.abs(rad - 0.35) < 0.042;
    if (ring1 || ring2 || rad < 0.09) {
      r = 122; g = 238; b = 255; er = 138 * emStrength; eg = 218 * emStrength; eb = 242 * emStrength;
      rough = 28; spec = 240; height = 212;
    } else {
      const s = shadeColor(42, 62, 88, (nLow - 0.5) * 14, -0.25);
      r = s.r; g = s.g; b = s.b; rough = 92; spec = 165;
    }
  }
  else if (t === 118) {
    const bar = Math.abs(v - 0.5) < 0.095 || Math.abs(v - 0.22) < 0.05 || Math.abs(v - 0.78) < 0.05;
    const lock = Math.abs(u - 0.5) < 0.105 && Math.abs(v - 0.5) < 0.16;
    const rivet = bar && (Math.abs(u - 0.12) < 0.032 || Math.abs(u - 0.88) < 0.032);
    if (lock) { r = 246; g = 190; b = 74; er = 118 * emStrength; eg = 82 * emStrength; eb = 22 * emStrength; height = 228; rough = 48; spec = 232; }
    else if (rivet) { r = 188; g = 200; b = 212; height = 218; rough = 58; spec = 225; }
    else if (bar) { r = 102; g = 114; b = 128; rough = 64; spec = 214; height = 200; }
    else { const s = shadeColor(50, 58, 72, (nLow - 0.5) * 16, -0.2); r = s.r; g = s.g; b = s.b; rough = 86; spec = 178; }
  }

  return {
    r: clamp(r),
    g: clamp(g),
    b: clamp(b),
    alpha,
    er: clamp(er),
    eg: clamp(eg),
    eb: clamp(eb),
    rough: clamp(rough),
    height: clamp(height),
    spec: clamp(spec),
  };
}

export function buildAtlases(packOrId = null, resolution = 32) {
  const tileSize = Number(resolution) === 16 ? 16 : 32;
  const pack = packOrId && Array.isArray(packOrId.palette) ? packOrId : resolvePack(packOrId);
  const w = tileSize * ATLAS_COLS;
  const h = tileSize * ATLAS_ROWS;

  const albedo = makeCanvas(w, h);
  const emissive = makeCanvas(w, h);
  const material = makeCanvas(w, h);

  const aCtx = albedo.getContext('2d');
  const eCtx = emissive.getContext('2d');
  const mCtx = material.getContext('2d');

  const aImg = aCtx.createImageData(w, h);
  const eImg = eCtx.createImageData(w, h);
  const mImg = mCtx.createImageData(w, h);

  const aData = aImg.data;
  const eData = eImg.data;
  const mData = mImg.data;

  // Emissive / Material 預填預設不透明黑與中性材質
  for (let i = 0; i < eData.length; i += 4) {
    eData[i + 3] = 255;
    mData[i] = 205;
    mData[i + 1] = 128;
    mData[i + 2] = 20;
    mData[i + 3] = 255;
  }

  for (let t = 0; t < pack.palette.length; t++) {
    const ox = (t % ATLAS_COLS) * tileSize;
    const oy = Math.floor(t / ATLAS_COLS) * tileSize;
    for (let py = 0; py < tileSize; py++) {
      const v = (py + 0.5) / tileSize;
      for (let px = 0; px < tileSize; px++) {
        const u = (px + 0.5) / tileSize;
        const p = paintTilePixel(t, u, v, pack, tileSize);
        const off = ((oy + py) * w + (ox + px)) * 4;
        if (p.alpha > 0) {
          aData[off] = p.r;
          aData[off + 1] = p.g;
          aData[off + 2] = p.b;
          aData[off + 3] = Math.round(p.alpha * 255);
        }
        eData[off] = p.er;
        eData[off + 1] = p.eg;
        eData[off + 2] = p.eb;
        eData[off + 3] = 255;

        mData[off] = p.rough;
        mData[off + 1] = p.height;
        mData[off + 2] = p.spec;
        mData[off + 3] = 255;
      }
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);

  return { albedo, emissive, material, tileSize, cols: ATLAS_COLS, rows: ATLAS_ROWS };
}

export function atlas(packOrId = null, resolution = 32) {
  return buildAtlases(packOrId, resolution).albedo;
}
