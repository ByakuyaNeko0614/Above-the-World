// 64×64 HiDPI 精緻漸層物品/方塊圖示繪製與懸浮說明工具提示控制器（DOM 層）。
import { B } from './constants.js';
import { BLOCKS, blockOf, blockTile, blockShape } from './blocks.js';
import { itemOf, describeEntry } from './items.js';
import { ATLAS_COLS } from './mesh.js';
import { DEFAULT_TILES_RGB } from './pack.js';

const ICON_PX = 64;
const ICON_SCALE = ICON_PX / 32;

function parseHex(hex, fallback = '#889999') {
  const raw = String(hex || fallback).trim().replace('#', '');
  const full = raw.length === 3 ? raw.split('').map(ch => ch + ch).join('') : raw.slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [136, 153, 153];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbStr(r, g, b, a = 1) {
  const cr = Math.min(255, Math.max(0, Math.round(r)));
  const cg = Math.min(255, Math.max(0, Math.round(g)));
  const cb = Math.min(255, Math.max(0, Math.round(b)));
  return a >= 1 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a})`;
}

function mixHex(hexA, hexB, t, alpha = 1) {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const k = Math.min(1, Math.max(0, t));
  return rgbStr(
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
    alpha,
  );
}

function shadeHex(hex, factor, alpha = 1) {
  const [r, g, b] = parseHex(hex);
  if (factor >= 1) {
    // 亮面帶微暖光感，避免單調死白。
    const t = Math.min(0.82, (factor - 1) * 0.72);
    return rgbStr(
      r + (255 - r) * t,
      g + (250 - g) * t * 0.96,
      b + (236 - b) * t * 0.9,
      alpha,
    );
  }
  // 暗面微冷偏藍紫，強化材質體積層次。
  const k = Math.max(0, factor);
  return rgbStr(r * k * 0.94, g * k * 0.96, Math.min(255, b * k * 1.06 + 6 * (1 - k)), alpha);
}

function polyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function strokeOutlinedPoly(ctx, pts, fill, stroke = '#101b1d', lineWidth = 1.2) {
  polyPath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function gradPoly(ctx, pts, x0, y0, x1, y1, stops, stroke = '#101b1d', lineWidth = 1.15) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [pos, col] of stops) g.addColorStop(pos, col);
  strokeOutlinedPoly(ctx, pts, g, stroke, lineWidth);
}

function radialGlow(ctx, cx, cy, r, colorHex, alpha = 0.45) {
  const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
  g.addColorStop(0, mixHex(colorHex, '#ffffff', 0.45, alpha));
  g.addColorStop(0.5, mixHex(colorHex, colorHex, 0, alpha * 0.45));
  g.addColorStop(1, mixHex(colorHex, colorHex, 0, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawAtlasSlice(ctx, atlasCanvas, tIdx, dx, dy, dw, dh, shadeAlpha = 0) {
  const tilePx = Math.max(16, Math.round(atlasCanvas.width / ATLAS_COLS));
  const sx = (tIdx % ATLAS_COLS) * tilePx;
  const sy = Math.floor(tIdx / ATLAS_COLS) * tilePx;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlasCanvas, sx, sy, tilePx, tilePx, dx, dy, dw, dh);
  ctx.restore();
  if (shadeAlpha > 0) {
    ctx.fillStyle = `rgba(10, 18, 28, ${shadeAlpha})`;
    ctx.fillRect(dx, dy, dw, dh);
  }
}

function drawIsoPrism(ctx, atlasCanvas, entryId, topY = 3.5, leftH = 13) {
  if (!atlasCanvas) return false;
  const tilePx = Math.max(16, Math.round(atlasCanvas.width / ATLAS_COLS));
  const s = ICON_SCALE / tilePx;
  const drawFace = (tIdx, a, b, c, d, e, f, dark = 0, tint = '') => {
    const sx = (tIdx % ATLAS_COLS) * tilePx;
    const sy = Math.floor(tIdx / ATLAS_COLS) * tilePx;
    ctx.save();
    // 僅在等角貼圖取樣時關閉平滑，維持 32×32 方塊表面銳利像素細節。
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(a * s, b * s, c * s, d * s, e * ICON_SCALE, f * ICON_SCALE);
    ctx.drawImage(atlasCanvas, sx, sy, tilePx, tilePx, 0, 0, tilePx, tilePx);
    if (dark > 0) {
      ctx.fillStyle = `rgba(9, 16, 28, ${dark})`;
      ctx.fillRect(0, 0, tilePx, tilePx);
    }
    if (tint) {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, tilePx, tilePx);
    }
    ctx.restore();
  };
  const topT = blockTile(entryId, 2);
  const leftT = blockTile(entryId, 4);
  const rightT = blockTile(entryId, 0);
  drawFace(topT, 12, 5.5, -12, 5.5, 16, topY, 0, 'rgba(255, 250, 232, 0.06)');
  drawFace(leftT, 12, 5.5, 0, leftH, 4, topY + 5.5, 0.14);
  drawFace(rightT, 12, -5.5, 0, leftH, 16, topY + 11, 0.34, 'rgba(20, 38, 66, 0.08)');

  // 恢復抗鋸齒，疊加精緻稜線高光與暗邊輪廓。
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 頂面斜向柔和光暈
  const topG = ctx.createLinearGradient(6, topY + 1, 26, topY + 11);
  topG.addColorStop(0, 'rgba(255,255,245,0.22)');
  topG.addColorStop(0.55, 'rgba(255,255,255,0.03)');
  topG.addColorStop(1, 'rgba(0,0,0,0.08)');
  polyPath(ctx, [[16, topY], [28, topY + 5.5], [16, topY + 11], [4, topY + 5.5]]);
  ctx.fillStyle = topG;
  ctx.fill();

  // 內稜邊高光（頂面與前稜）
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.42)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(4.6, topY + 5.7);
  ctx.lineTo(16, topY + 11);
  ctx.lineTo(27.4, topY + 5.7);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 248, 228, 0.24)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(16, topY + 11);
  ctx.lineTo(16, topY + 10.6 + leftH);
  ctx.stroke();

  // 細緻外輪廓
  ctx.strokeStyle = 'rgba(10, 18, 26, 0.76)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(16, topY);
  ctx.lineTo(28, topY + 5.5);
  ctx.lineTo(28, topY + 5.5 + leftH);
  ctx.lineTo(16, topY + 11 + leftH);
  ctx.lineTo(4, topY + 5.5 + leftH);
  ctx.lineTo(4, topY + 5.5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  return true;
}

function drawCustomSculptedIcon(ctx, blk) {
  const boxes = Array.isArray(blk.boxes) ? blk.boxes : [];
  if (!boxes.length) return false;
  const iso = (x, y, z) => [16 + (x - z) * 11.4, 24.4 + (x + z) * 5.2 - y * 13.0];
  const colorOfFace = (bx, shade, faceFallback = 'side') => {
    const ft = bx.faceTile;
    const tIdx = ft === 'top' ? blk.tiles.top
      : ft === 'bottom' ? blk.tiles.bottom
      : ft === 'accent' ? (blk.tiles.accent ?? blk.tiles.top)
      : ft === 'side' ? blk.tiles.side
      : (faceFallback === 'top' ? blk.tiles.top : blk.tiles.side);
    const raw = DEFAULT_TILES_RGB[tIdx] || [196, 196, 196];
    const s = (bx.shade ?? 1) * shade;
    return rgbStr(raw[0] * s, raw[1] * s, raw[2] * s, 1);
  };
  const sorted = boxes.slice().sort((a, b) => {
    const da = (a.min[0] + a.max[0]) + (a.min[2] + a.max[2]) + (a.min[1] + a.max[1]) * 0.45;
    const db = (b.min[0] + b.max[0]) + (b.min[2] + b.max[2]) + (b.min[1] + b.max[1]) * 0.45;
    return da - db;
  });
  for (const bx of sorted) {
    if (bx.emit) {
      const mid = iso((bx.min[0] + bx.max[0]) * 0.5 - 0.5, (bx.min[1] + bx.max[1]) * 0.5, (bx.min[2] + bx.max[2]) * 0.5 - 0.5);
      const hex = '#' + bx.emit.map((v) => Math.max(0, Math.min(255, Math.round(v * 17))).toString(16).padStart(2, '0')).join('');
      radialGlow(ctx, mid[0], mid[1], 7.5, hex, 0.34);
    }
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.45;
  ctx.strokeStyle = 'rgba(18,22,30,0.45)';
  for (const bx of sorted) {
    const x0 = bx.min[0] - 0.5, x1 = bx.max[0] - 0.5;
    const y0 = bx.min[1], y1 = bx.max[1];
    const z0 = bx.min[2] - 0.5, z1 = bx.max[2] - 0.5;
    const p010 = iso(x0, y1, z0), p110 = iso(x1, y1, z0), p111 = iso(x1, y1, z1), p011 = iso(x0, y1, z1);
    const p001 = iso(x0, y0, z1), p101 = iso(x1, y0, z1), p100 = iso(x1, y0, z0);
    // Left face (+Z)
    polyPath(ctx, [p011, p111, p101, p001]);
    ctx.fillStyle = colorOfFace(bx, 0.80, 'side');
    ctx.fill();
    ctx.stroke();
    // Right face (+X)
    polyPath(ctx, [p111, p110, p100, p101]);
    ctx.fillStyle = colorOfFace(bx, 0.62, 'side');
    ctx.fill();
    ctx.stroke();
    // Top face (+Y)
    polyPath(ctx, [p010, p110, p111, p011]);
    ctx.fillStyle = colorOfFace(bx, bx.emit ? 1.18 : 1.0, 'top');
    ctx.fill();
    ctx.stroke();
  }
  return true;
}

function drawBlockGlyph(ctx, atlasCanvas, entryId) {
  const blk = blockOf(entryId);
  const shape = blockShape(entryId);

  if (shape === 'custom' && Array.isArray(blk.boxes) && drawCustomSculptedIcon(ctx, blk)) {
    return;
  }

  if (blk.key === 'Torch') {
    radialGlow(ctx, 16, 10, 9.5, '#ff9d2e', 0.5);
    gradPoly(ctx, [[13.8, 13.5], [18.2, 13.5], [17.7, 29], [14.3, 29]], 14, 13, 18, 29, [
      [0, '#8d6036'], [0.45, '#724926'], [1, '#4d2f18'],
    ], '#2c190c', 0.9);
    // 木紋細highlight與束鐵環
    ctx.fillStyle = '#c08e58';
    ctx.fillRect(14.7, 14.5, 1.1, 13);
    ctx.fillStyle = '#383f47';
    ctx.fillRect(13.6, 13.8, 4.8, 2.2);
    ctx.fillStyle = '#7e8a94';
    ctx.fillRect(14, 14.2, 2.2, 0.8);
    // 多層火焰
    polyPath(ctx, [[16, 3.5], [21.2, 9.5], [19.4, 13.8], [12.6, 13.8], [10.8, 9.5]]);
    ctx.fillStyle = '#ff7220';
    ctx.fill();
    polyPath(ctx, [[16, 5.8], [19.2, 10.2], [17.8, 13.6], [14.2, 13.6], [12.8, 10.2]]);
    ctx.fillStyle = '#ffcf48';
    ctx.fill();
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.ellipse(16, 11.2, 1.8, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (blk.key === 'Lantern' || blk.key === 'ResonancePrism') {
    const isPrism = blk.key === 'ResonancePrism';
    const glow = isPrism ? '#6ff7e6' : '#ffd876';
    radialGlow(ctx, 16, 17, 12, glow, 0.42);
    // 提環
    ctx.strokeStyle = '#62717e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(16, 6.2, 2.8, Math.PI, 0);
    ctx.stroke();
    // 燈蓋與底座
    gradPoly(ctx, [[11.5, 6.2], [20.5, 6.2], [22.5, 9.2], [9.5, 9.2]], 9.5, 6, 22.5, 9.2, [
      [0, '#6e7e8c'], [0.5, '#46525e'], [1, '#262f38'],
    ], '#151b22', 0.9);
    gradPoly(ctx, [[9, 24], [23, 24], [21.5, 27.5], [10.5, 27.5]], 9, 24, 23, 27.5, [
      [0, '#5a6875'], [0.5, '#3b4652'], [1, '#222a32'],
    ], '#151b22', 0.9);
    // 內部琉璃光芯
    const cg = ctx.createRadialGradient(15.2, 15.5, 1, 16, 16.5, 8.5);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.35, glow);
    cg.addColorStop(1, shadeHex(glow, 0.58));
    strokeOutlinedPoly(ctx, [[10.8, 9.2], [21.2, 9.2], [21.2, 24], [10.8, 24]], cg, '#202a33', 1.0);
    // 鐵籠格條
    ctx.strokeStyle = '#2d3740';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(10.8, 9.2, 10.4, 14.8);
    ctx.beginPath();
    ctx.moveTo(16, 9.2); ctx.lineTo(16, 24);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(12.2, 11.2, 2.2, 5.2);
    return;
  }
  if (blk.key === 'Campfire') {
    radialGlow(ctx, 16, 15, 12.5, '#ff8628', 0.45);
    gradPoly(ctx, [[4.5, 22], [27.5, 22], [26.8, 26.8], [5.2, 26.8]], 4.5, 22, 27.5, 27, [
      [0, '#8a5934'], [0.5, '#643d22'], [1, '#3d2412'],
    ], '#24140a', 0.9);
    gradPoly(ctx, [[7.2, 18.6], [24.8, 18.6], [24, 22.8], [8, 22.8]], 7, 18.5, 25, 23, [
      [0, '#9c683d'], [0.5, '#724626'], [1, '#442815'],
    ], '#24140a', 0.9);
    // 碳灰火星
    ctx.fillStyle = '#ff6b26';
    ctx.fillRect(11, 20.5, 10, 1.8);
    // 多層搖曳火焰
    gradPoly(ctx, [[16, 3.8], [23.8, 14.5], [21.6, 20.5], [10.4, 20.5], [8.2, 14.5]], 16, 4, 16, 20.5, [
      [0, '#ff4818'], [0.45, '#ff8d28'], [1, '#ffd248'],
    ], 'rgba(110,32,8,0.45)', 0.7);
    polyPath(ctx, [[16, 8.6], [20.4, 15.6], [19.0, 20.2], [13.0, 20.2], [11.6, 15.6]]);
    ctx.fillStyle = '#ffe56e';
    ctx.fill();
    ctx.fillStyle = '#fffce0';
    ctx.beginPath();
    ctx.ellipse(16, 17, 2.2, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (blk.key === 'WildFlower') {
    radialGlow(ctx, 16, 11, 8.5, '#7bf0dc', 0.32);
    ctx.strokeStyle = '#337542'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(16, 13); ctx.quadraticCurveTo(15.2, 21, 16, 28); ctx.stroke();
    gradPoly(ctx, [[15, 20], [10, 17.5], [9.5, 20.8], [14.5, 22]], 9.5, 17, 15.5, 22, [
      [0, '#72c97e'], [1, '#398048'],
    ], '#1c4426', 0.7);
    gradPoly(ctx, [[17, 18.5], [22.2, 15.8], [22.8, 19.2], [17.4, 20.6]], 17, 15.5, 23, 21, [
      [0, '#72c97e'], [1, '#398048'],
    ], '#1c4426', 0.7);
    for (const [ox, oy] of [[16, 7.6], [11.6, 10.6], [20.4, 10.6], [13.4, 14.2], [18.6, 14.2]]) {
      const pg = ctx.createRadialGradient(ox - 0.6, oy - 0.6, 0.4, ox, oy, 3.4);
      pg.addColorStop(0, '#cafff5');
      pg.addColorStop(0.55, '#68e8d4');
      pg.addColorStop(1, '#2ca8a0');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(ox, oy, 3.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff08c';
    ctx.beginPath(); ctx.arc(16, 11.2, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c48f20'; ctx.lineWidth = 0.6; ctx.stroke();
    return;
  }
  if (blk.key === 'Sign') {
    gradPoly(ctx, [[14, 16], [18, 16], [18, 29], [14, 29]], 14, 16, 18, 29, [
      [0, '#966b40'], [1, '#58381d'],
    ], '#2c1b0e', 0.9);
    gradPoly(ctx, [[3.8, 6], [28.2, 6], [28.2, 19], [3.8, 19]], 4, 6, 28, 19, [
      [0, '#d6a46e'], [0.55, '#b6824f'], [1, '#845932'],
    ], '#352212', 1.0);
    ctx.fillStyle = 'rgba(255,244,218,0.28)';
    ctx.fillRect(5, 7.2, 22, 1.4);
    ctx.fillStyle = '#4a321e';
    ctx.fillRect(7.5, 10.5, 17, 1.8);
    ctx.fillRect(7.5, 14.2, 12.5, 1.8);
    return;
  }
  if (blk.key === 'Bed') {
    gradPoly(ctx, [[3, 16.5], [29, 16.5], [29, 24.5], [3, 24.5]], 3, 16, 29, 25, [
      [0, '#9e6b40'], [1, '#5c391f'],
    ], '#2c1a0d', 0.9);
    gradPoly(ctx, [[3, 10.5], [7, 10.5], [7, 27.5], [3, 27.5]], 3, 10.5, 7, 27.5, [
      [0, '#ad784a'], [1, '#633d20'],
    ], '#2c1a0d', 0.9);
    gradPoly(ctx, [[25, 14], [29, 14], [29, 27.5], [25, 27.5]], 25, 14, 29, 27.5, [
      [0, '#9c683d'], [1, '#57351b'],
    ], '#2c1a0d', 0.9);
    gradPoly(ctx, [[7, 12.5], [14.5, 12.5], [14.5, 17.5], [7, 17.5]], 7, 12, 14, 18, [
      [0, '#ffffff'], [1, '#cfd9d8'],
    ], '#586e6c', 0.75);
    gradPoly(ctx, [[13.8, 12.5], [25.2, 12.5], [25.2, 19.5], [13.8, 19.5]], 14, 12, 25, 20, [
      [0, '#72c2b2'], [0.6, '#4d9284'], [1, '#31645a'],
    ], '#1c3c36', 0.85);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(14.5, 13.4, 9.8, 1.5);
    return;
  }
  if (blk.key === 'Windmill') {
    gradPoly(ctx, [[14, 15], [18, 15], [18.5, 29], [13.5, 29]], 14, 15, 18, 29, [
      [0, '#946e48'], [1, '#543b25'],
    ], '#2b1d12', 0.9);
    for (const pts of [
      [[14, 3.2], [18, 3.2], [17.4, 14], [14.6, 14]],
      [[14.6, 18], [17.4, 18], [18, 28.8], [14, 28.8]],
      [[3.2, 14], [14, 14.6], [14, 17.4], [3.2, 18]],
      [[18, 14.6], [28.8, 14], [28.8, 18], [18, 17.4]],
    ]) {
      gradPoly(ctx, pts, 3, 3, 29, 29, [
        [0, '#f5efe0'], [0.6, '#ded3b9'], [1, '#b8a88a'],
      ], '#4c3c2d', 0.85);
    }
    const hub = ctx.createRadialGradient(15.2, 15.2, 0.4, 16, 16, 3.6);
    hub.addColorStop(0, '#fff0b2');
    hub.addColorStop(0.6, '#dfb054');
    hub.addColorStop(1, '#8c6422');
    ctx.fillStyle = hub;
    ctx.beginPath(); ctx.arc(16, 16, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3b280e'; ctx.lineWidth = 0.85; ctx.stroke();
    return;
  }
  if (blk.key === 'WarpPad' || blk.key === 'DimensionPortal') {
    const outer = blk.key === 'DimensionPortal' ? '#6be8ff' : '#a87dff';
    radialGlow(ctx, 16, 14.5, 13, outer, 0.46);
    gradPoly(ctx, [[3, 21.5], [29, 21.5], [27.5, 28], [4.5, 28]], 3, 21, 29, 28, [
      [0, '#495268'], [1, '#202634'],
    ], '#10141d', 0.95);
    ctx.strokeStyle = mixHex(outer, '#1a2030', 0.35);
    ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.arc(16, 14, 8.2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = outer;
    ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.arc(16, 14, 8.2, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,255,255,0.6)';
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.arc(16, 14, 5.6, Math.PI * 1.15, Math.PI * 1.9); ctx.stroke();
    ctx.fillStyle = '#eaffff';
    ctx.beginPath(); ctx.arc(16, 14, 3.1, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (shape === 'bamboo') {
    for (const bx of [10, 19]) {
      gradPoly(ctx, [[bx - 1, 3], [bx + 4, 3], [bx + 4, 29], [bx - 1, 29]], bx - 1, 3, bx + 4, 3, [
        [0, '#6a362e'], [0.45, '#be6e5f'], [1, '#70382f'],
      ], '#341915', 0.85);
      ctx.fillStyle = '#47211b';
      ctx.fillRect(bx - 1.2, 10, 5.4, 2.0);
      ctx.fillRect(bx - 1.2, 19, 5.4, 2.0);
    }
    gradPoly(ctx, [[3.5, 6.2], [9.8, 5.2], [9.5, 8.8], [3.8, 8.2]], 3.5, 5, 10, 9, [
      [0, '#df8472'], [1, '#9c4e41'],
    ], '#401e19', 0.7);
    gradPoly(ctx, [[22.5, 8.4], [28.6, 7.2], [28.2, 10.8], [22.8, 10.2]], 22, 7, 29, 11, [
      [0, '#df8472'], [1, '#9c4e41'],
    ], '#401e19', 0.7);
    return;
  }
  if (shape === 'fence') {
    gradPoly(ctx, [[6, 5], [11, 5], [11, 27], [6, 27]], 6, 5, 11, 5, [
      [0, '#bc8b57'], [0.5, '#9d6f40'], [1, '#684726'],
    ], '#362312', 0.9);
    gradPoly(ctx, [[21, 5], [26, 5], [26, 27], [21, 27]], 21, 5, 26, 5, [
      [0, '#bc8b57'], [0.5, '#9d6f40'], [1, '#684726'],
    ], '#362312', 0.9);
    gradPoly(ctx, [[4, 10], [28, 10], [28, 14], [4, 14]], 4, 10, 4, 14, [
      [0, '#d2a26b'], [1, '#845b33'],
    ], '#362312', 0.85);
    gradPoly(ctx, [[4, 18], [28, 18], [28, 22], [4, 22]], 4, 18, 4, 22, [
      [0, '#d2a26b'], [1, '#845b33'],
    ], '#362312', 0.85);
    return;
  }
  if (blk.key === 'PistonDoor') {
    gradPoly(ctx, [[6, 3], [26, 3], [26, 29], [6, 29]], 6, 3, 26, 29, [
      [0, '#5a6878'], [0.5, '#3b4552'], [1, '#232a34'],
    ], '#141a22', 1.1);
    ctx.fillStyle = '#7e8ea0';
    ctx.fillRect(6, 7, 20, 3);
    ctx.fillRect(6, 22, 20, 3);
    gradPoly(ctx, [[12.8, 12.8], [19.2, 12.8], [19.2, 19.2], [12.8, 19.2]], 13, 13, 19, 19, [
      [0, '#ffe480'], [1, '#c88c24'],
    ], '#56380a', 0.85);
    return;
  }
  if (shape === 'door' || shape === 'trapdoor') {
    const isGate = blk.key === 'BeamGate';
    const x0 = isGate ? 6 : 7.5;
    const w = isGate ? 20 : 17;
    gradPoly(ctx, [[x0, 3], [x0 + w, 3], [x0 + w, 29], [x0, 29]], x0, 3, x0 + w, 29, isGate
      ? [[0, '#557594'], [0.5, '#3b546e'], [1, '#223345']]
      : [[0, '#bf8c59'], [0.55, '#9a6b3e'], [1, '#634124']], isGate ? '#6fe6ff' : '#352212', 1.15);
    if (isGate) {
      radialGlow(ctx, 16, 16, 10, '#6cf0ff', 0.35);
      ctx.fillStyle = '#9cf8ff';
      ctx.fillRect(11, 6, 2.2, 20);
      ctx.fillRect(18.8, 6, 2.2, 20);
    } else {
      ctx.fillStyle = '#a8dbe5';
      ctx.fillRect(10.5, 6, 4.6, 6.2);
      ctx.fillRect(16.9, 6, 4.6, 6.2);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(11, 6.6, 1.8, 4.6);
      ctx.fillRect(17.4, 6.6, 1.8, 4.6);
      ctx.strokeStyle = '#4e331b'; ctx.lineWidth = 0.85;
      ctx.strokeRect(10.5, 15, 11, 10.5);
      ctx.fillStyle = '#f6cc56';
      ctx.beginPath(); ctx.arc(21.2, 17.2, 1.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6e4e10'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    return;
  }
  if (shape === 'stairs') {
    drawIsoPrism(ctx, atlasCanvas, entryId, 9, 7);
    if (atlasCanvas) {
      drawAtlasSlice(ctx, atlasCanvas, blockTile(entryId, 2), 9, 4, 14, 8, 0);
      ctx.strokeStyle = 'rgba(255,250,235,0.35)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(9.5, 4.5, 13, 7);
      ctx.strokeStyle = 'rgba(10, 18, 22, 0.72)'; ctx.lineWidth = 0.9;
      ctx.strokeRect(9, 4, 14, 8);
    }
    return;
  }
  if (shape === 'slab') {
    drawIsoPrism(ctx, atlasCanvas, entryId, 9, 7);
    return;
  }
  if (shape === 'pillar' && atlasCanvas && blk.key !== 'Cauldron' && blk.key !== 'Chest') {
    drawAtlasSlice(ctx, atlasCanvas, blockTile(entryId, 0), 9.5, 3, 13, 26, 0.08);
    const pg = ctx.createLinearGradient(9.5, 3, 22.5, 3);
    pg.addColorStop(0, 'rgba(255,250,235,0.22)');
    pg.addColorStop(0.5, 'rgba(255,255,255,0)');
    pg.addColorStop(1, 'rgba(8,16,28,0.32)');
    ctx.fillStyle = pg;
    ctx.fillRect(9.5, 3, 13, 26);
    ctx.strokeStyle = 'rgba(10, 18, 24, 0.76)'; ctx.lineWidth = 0.95;
    ctx.strokeRect(9.5, 3, 13, 26);
    return;
  }
  if (blk.key === 'Rail' || blk.key === 'PoweredRail') {
    for (const ty of [7, 13, 19, 25]) {
      gradPoly(ctx, [[4.5, ty], [27.5, ty], [27.5, ty + 3], [4.5, ty + 3]], 4.5, ty, 4.5, ty + 3, [
        [0, '#8d643f'], [1, '#523821'],
      ], '#2b1b0e', 0.65);
    }
    const rStops = blk.key === 'PoweredRail'
      ? [[0, '#ffdf6b'], [0.5, '#e8ae38'], [1, '#9e6c1a']]
      : [[0, '#e8f0f6'], [0.5, '#aab6c2'], [1, '#687482']];
    gradPoly(ctx, [[7.8, 3], [11.6, 3], [11.6, 29], [7.8, 29]], 7.8, 3, 11.6, 3, rStops, '#202830', 0.75);
    gradPoly(ctx, [[20.4, 3], [24.2, 3], [24.2, 29], [20.4, 29]], 20.4, 3, 24.2, 3, rStops, '#202830', 0.75);
    if (blk.key === 'PoweredRail') {
      ctx.fillStyle = '#7cf6e8';
      ctx.fillRect(14.5, 3, 3, 26);
      ctx.fillStyle = '#ff6b4e';
      ctx.fillRect(14.5, 13.5, 3, 5);
    }
    return;
  }
  if (blk.key === 'HopperChute') {
    gradPoly(ctx, [[4, 6], [28, 6], [22, 17], [10, 17]], 4, 6, 28, 17, [
      [0, '#84909c'], [0.5, '#59636e'], [1, '#343c44'],
    ], '#162028', 1.0);
    gradPoly(ctx, [[11, 17], [21, 17], [19, 27], [13, 27]], 11, 17, 21, 27, [
      [0, '#6a7480'], [1, '#333b42'],
    ], '#162028', 1.0);
    ctx.fillStyle = '#181f26';
    ctx.fillRect(8, 7.2, 16, 4);
    return;
  }
  if (blk.key === 'PressurePlate') {
    gradPoly(ctx, [[4, 20], [10, 14.5], [28, 14.5], [22, 20]], 4, 14.5, 28, 20, [
      [0, '#a8bcc8'], [1, '#687985'],
    ], '#142028', 0.95);
    ctx.fillStyle = '#68e8ea';
    ctx.fillRect(9.5, 16.8, 13, 1.8);
    gradPoly(ctx, [[4, 20], [22, 20], [22, 24], [4, 24]], 4, 20, 4, 24, [
      [0, '#5a6a76'], [1, '#323c45'],
    ], '#142028', 0.9);
    return;
  }
  if (blk.key === 'TimerRelay') {
    gradPoly(ctx, [[3, 17], [29, 17], [25, 25], [7, 25]], 3, 17, 29, 25, [
      [0, '#6c8298'], [1, '#364454'],
    ], '#142028', 0.95);
    ctx.fillStyle = '#78f2e0';
    for (const px of [9, 14, 19, 23]) ctx.fillRect(px, 13.5, 2.5, 4.5);
    return;
  }
  if (blk.key === 'SoundSensor') {
    radialGlow(ctx, 16, 14, 10, '#6ff2ff', 0.35);
    gradPoly(ctx, [[6, 17], [26, 17], [26, 26], [6, 26]], 6, 17, 26, 26, [
      [0, '#425e80'], [1, '#1f2e42'],
    ], '#0f1824', 0.95);
    ctx.strokeStyle = '#7cf2ff'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(16, 14, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(16, 14, 4.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = '#c4fbff';
    ctx.beginPath(); ctx.arc(16, 15, 2.6, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (drawIsoPrism(ctx, atlasCanvas, entryId, 3.5, 13)) return;
  gradPoly(ctx, [[6, 6], [26, 6], [26, 26], [6, 26]], 6, 6, 26, 26, [
    [0, '#9ac0b8'], [1, '#587c74'],
  ], '#1e302d', 1);
}

const STAR_STEEL_KEYS = new Set([
  'StarSteelIngot', 'StarPickaxe', 'StarAxe', 'StarShovel',
  'StarSword', 'StarSpear', 'StarCrown', 'StarArmor', 'StarGreaves', 'StarBoots',
]);
const DIAMOND_KEYS = new Set([
  'Diamond', 'DiamondPickaxe', 'DiamondAxe', 'DiamondShovel',
  'DiamondSword', 'DiamondHelm', 'DiamondChest', 'DiamondGreaves', 'DiamondBoots',
]);
const ASTRAL_KEYS = new Set([
  'AstralIngot', 'AstraliteGem', 'AstralPickaxe', 'AstralAxe', 'AstralShovel',
]);

function getTierStyle(it) {
  const k = it.key || '';
  const base = it.color || '#d5e8a3';
  if (ASTRAL_KEYS.has(k) || k.startsWith('Astral')) {
    return {
      tier: 'astral',
      hi: '#f2e0ff',
      mid: '#b884f8',
      lo: '#5b309e',
      edge: '#2d1459',
      accent: '#7bf8ff',
      handle: '#3c255e',
      handleHi: '#6b499c',
      crest: true,
    };
  }
  if (STAR_STEEL_KEYS.has(k)) {
    return {
      tier: 'star_steel',
      hi: '#88aae8',
      mid: '#3c5ea8',
      lo: '#1f3366',
      edge: '#101d3d',
      accent: '#ffd86b',
      handle: '#4f3a6e',
      handleHi: '#8566ad',
      crest: true,
    };
  }
  if (DIAMOND_KEYS.has(k)) {
    return {
      tier: 'diamond',
      hi: '#dcffff',
      mid: '#48f2ff',
      lo: '#0ea3bd',
      edge: '#084e60',
      accent: '#e8ffff',
      handle: '#6b4a2f',
      handleHi: '#9e724a',
      glint: true,
    };
  }
  if (k.startsWith('Iron') || k === 'Shears' || base.toLowerCase() === '#d0dae0' || base.toLowerCase() === '#c8d2dc') {
    return {
      tier: 'iron',
      hi: '#f2f7fa',
      mid: '#bcc8d4',
      lo: '#6c7a88',
      edge: '#2d3742',
      accent: '#ffffff',
      handle: '#785130',
      handleHi: '#b07b49',
    };
  }
  if (k.startsWith('Stone') || base.toLowerCase() === '#8e9ba0') {
    return {
      tier: 'stone',
      hi: '#c2ccd0',
      mid: '#8b979c',
      lo: '#525d62',
      edge: '#283034',
      accent: '#d8e2e6',
      handle: '#7a5230',
      handleHi: '#ad7848',
    };
  }
  if (k.startsWith('Wood') || k.startsWith('Hide')) {
    return {
      tier: 'wood',
      hi: shadeHex(base, 1.32),
      mid: base,
      lo: shadeHex(base, 0.64),
      edge: shadeHex(base, 0.34),
      accent: '#e8d0aa',
      handle: '#6e4928',
      handleHi: '#9d6c3e',
    };
  }
  return {
    tier: 'default',
    hi: shadeHex(base, 1.34),
    mid: base,
    lo: shadeHex(base, 0.64),
    edge: shadeHex(base, 0.36),
    accent: shadeHex(base, 1.5),
    handle: '#7c5330',
    handleHi: '#b27e4c',
  };
}

function drawGoldStarCrest(ctx, cx, cy, r = 4.2, color = '#ffd86b', stroke = '#6f4e12') {
  const ir = r * 0.34;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + ir, cy - ir);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx + ir, cy + ir);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - ir, cy + ir);
  ctx.lineTo(cx - r, cy);
  ctx.lineTo(cx - ir, cy - ir);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.7;
  ctx.stroke();
}

function drawPrismGlints(ctx, x, y, col = '#ffffff') {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y - 3.2);
  ctx.lineTo(x + 0.9, y - 0.9);
  ctx.lineTo(x + 3.2, y);
  ctx.lineTo(x + 0.9, y + 0.9);
  ctx.lineTo(x, y + 3.2);
  ctx.lineTo(x - 0.9, y + 0.9);
  ctx.lineTo(x - 3.2, y);
  ctx.lineTo(x - 0.9, y - 0.9);
  ctx.closePath();
  ctx.fill();
}

function drawTierHandle(ctx, x0, y0, x1, y1, width, style) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1d130c';
  ctx.lineWidth = width + 1.6;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

  const hg = ctx.createLinearGradient(x0 - 1.5, y0 - 1.5, x0 + 2, y0 + 2);
  hg.addColorStop(0, style.handleHi);
  hg.addColorStop(0.55, style.handle);
  hg.addColorStop(1, shadeHex(style.handle, 0.58));
  ctx.strokeStyle = hg;
  ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();

  // 握把皮革纏帶
  ctx.strokeStyle = style.tier === 'star_steel' ? '#ffd86b' : style.tier === 'astral' ? '#7ef8ff' : '#3d2817';
  ctx.lineWidth = 0.85;
  for (const t of [0.16, 0.30, 0.44]) {
    const wx = x0 + (x1 - x0) * t;
    const wy = y0 + (y1 - y0) * t;
    ctx.beginPath(); ctx.moveTo(wx - 1.2, wy - 1.2); ctx.lineTo(wx + 1.2, wy + 1.2); ctx.stroke();
  }
  ctx.restore();
}

function drawTierCrest(ctx, x, y, style, r = 3.2) {
  if (style.tier === 'astral') {
    drawGoldStarCrest(ctx, x, y, r, '#8cfaff', '#294868');
  } else if (style.tier === 'star_steel') {
    drawGoldStarCrest(ctx, x, y, r, '#ffd86b', '#6f4e12');
  } else if (style.glint) {
    drawPrismGlints(ctx, x, y, '#f0ffff');
  }
}

function drawBossRelicGlyph(ctx, k) {
  if (k === 'HeartOfTheGrove') {
    radialGlow(ctx, 16, 16, 13, '#4ae880', 0.45);
    gradPoly(ctx, [[16, 4.5], [24, 12], [22, 23], [16, 28], [10, 23], [8, 12]], 8, 5, 24, 28, [
      [0, '#b6ffd0'], [0.45, '#46d474'], [1, '#186e3b'],
    ], '#0f381e', 1.1);
    ctx.strokeStyle = '#d4a65e'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(10, 23); ctx.quadraticCurveTo(6, 14, 12, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(22, 23); ctx.quadraticCurveTo(26, 14, 20, 8); ctx.stroke();
    drawPrismGlints(ctx, 16, 14.5, '#eafff0');
    return true;
  }
  if (k === 'AbyssalAquaCore') {
    radialGlow(ctx, 16, 16, 13, '#39d8ff', 0.48);
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.ellipse(16, 16, 10.5, 5.2, -0.5, 0, Math.PI * 2); ctx.stroke();
    const g = ctx.createRadialGradient(13.5, 13.5, 1, 16, 16, 7.6);
    g.addColorStop(0, '#e8ffff'); g.addColorStop(0.5, '#34c4eb'); g.addColorStop(1, '#0e4872');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(16, 16, 7.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0c2c46'; ctx.lineWidth = 1.0; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(13.2, 13.2, 2.0, 0, Math.PI * 2); ctx.fill();
    return true;
  }
  if (k === 'IgnisForgeHeart') {
    radialGlow(ctx, 16, 16, 13, '#ff6828', 0.5);
    gradPoly(ctx, [[16, 4], [25, 11], [23, 24], [16, 28], [9, 24], [7, 11]], 7, 4, 25, 28, [
      [0, '#4d3230'], [0.55, '#2b1d20'], [1, '#181014'],
    ], '#0f080a', 1.15);
    gradPoly(ctx, [[16, 7.5], [21.5, 14], [19, 23], [16, 25], [13, 23], [10.5, 14]], 16, 7, 16, 25, [
      [0, '#fff29c'], [0.45, '#ff9828'], [1, '#d82c12'],
    ], '#ff5822', 0.7);
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath(); ctx.arc(16, 16, 2.6, 0, Math.PI * 2); ctx.fill();
    return true;
  }
  if (k === 'AstralCrownRelic') {
    radialGlow(ctx, 16, 16, 13, '#c486ff', 0.48);
    gradPoly(ctx, [[5, 23], [6.5, 10], [11.5, 15.5], [16, 6.2], [20.5, 15.5], [25.5, 10], [27, 23]], 5, 6, 27, 23, [
      [0, '#ffe89c'], [0.55, '#d49eff'], [1, '#6830a8'],
    ], '#2c124f', 1.1);
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(5.5, 20.5, 21, 2.8);
    drawGoldStarCrest(ctx, 16, 16, 3.6, '#7ef8ff', '#1b4f6e');
    return true;
  }
  if (k === 'ZephyrCrest') {
    radialGlow(ctx, 16, 16, 12.5, '#9cf5e6', 0.45);
    gradPoly(ctx, [[4, 10], [15, 12.5], [16, 24], [8, 20]], 4, 10, 16, 24, [
      [0, '#e8fffb'], [1, '#58b8aa'],
    ], '#1c4d48', 0.9);
    gradPoly(ctx, [[28, 10], [17, 12.5], [16, 24], [24, 20]], 16, 10, 28, 24, [
      [0, '#e8fffb'], [1, '#58b8aa'],
    ], '#1c4d48', 0.9);
    gradPoly(ctx, [[16, 5], [21.5, 14.5], [16, 26], [10.5, 14.5]], 10, 5, 22, 26, [
      [0, '#ffffff'], [0.5, '#a8f8ec'], [1, '#3ca298'],
    ], '#184e4a', 1.0);
    return true;
  }
  if (k === 'MonarchResonanceCore') {
    radialGlow(ctx, 16, 16, 13.5, '#6ff7e6', 0.52);
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(16, 16, 10.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#7bf8ff'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(16, 16, 10.5, 4.4, 0.78, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(16, 16, 10.5, 4.4, -0.78, 0, Math.PI * 2); ctx.stroke();
    const g = ctx.createRadialGradient(14.5, 14.5, 0.6, 16, 16, 6);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#6ef7e6'); g.addColorStop(1, '#1d5e8a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(16, 16, 5.4, 0, Math.PI * 2); ctx.fill();
    return true;
  }
  if (k === 'ColossusEmberPlate') {
    radialGlow(ctx, 16, 16, 12.5, '#ff7d38', 0.36);
    gradPoly(ctx, [[6, 7], [26, 7], [27, 21], [16, 28], [5, 21]], 5, 7, 27, 28, [
      [0, '#d87a58'], [0.5, '#9e4d35'], [1, '#4c241b'],
    ], '#24100c', 1.15);
    ctx.strokeStyle = '#ff9d3b'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(11, 10); ctx.lineTo(15, 17); ctx.lineTo(12, 23);
    ctx.moveTo(21, 11); ctx.lineTo(16, 16); ctx.lineTo(19, 22);
    ctx.stroke();
    ctx.fillStyle = '#ffe580';
    ctx.beginPath(); ctx.arc(16, 16.5, 2.3, 0, Math.PI * 2); ctx.fill();
    return true;
  }
  return false;
}

function drawItemGlyph(ctx, it) {
  const c = it.color || '#d5e8a3';
  const k = it.key || '';
  const st = getTierStyle(it);
  const dark = st.edge;

  if (drawBossRelicGlyph(ctx, k)) return;

  if (it.toolType === 'pickaxe') {
    if (st.crest || st.glint) radialGlow(ctx, 20, 11, 10, st.accent, 0.25);
    drawTierHandle(ctx, 6.5, 25.5, 21.5, 10.5, 3.0, st);
    // 十字鎬頭（外弧高光 + 內弧暗面 + 套箍）
    gradPoly(ctx, [[7.5, 6.5], [14.5, 4.4], [21.5, 6.6], [26.8, 13.0], [25.4, 22.8], [22.2, 21.6], [22.2, 14.4], [17.4, 9.8], [10.4, 8.8]],
      8, 5, 26, 22, [[0, st.hi], [0.42, st.mid], [1, st.lo]], dark, 1.15);
    ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(9.2, 7.0); ctx.quadraticCurveTo(18.5, 5.2, 25.0, 13.5); ctx.stroke();
    // 套箍
    gradPoly(ctx, [[17.8, 9.2], [21.8, 13.2], [20.2, 14.8], [16.2, 10.8]], 16, 9, 22, 15, [
      [0, st.accent], [1, shadeHex(st.mid, 0.72)],
    ], dark, 0.8);
    drawTierCrest(ctx, 20.5, 11.2, st, 3.3);
    return;
  }
  if (it.toolType === 'axe') {
    if (st.crest || st.glint) radialGlow(ctx, 20, 11, 10, st.accent, 0.24);
    drawTierHandle(ctx, 6.5, 25.5, 21.5, 10.5, 3.0, st);
    gradPoly(ctx, [[12.5, 5.5], [19.8, 4.4], [25.6, 8.8], [27.0, 15.8], [20.8, 18.8], [16.5, 14.0], [14.2, 10.8]],
      12, 5, 27, 18, [[0, st.hi], [0.5, st.mid], [1, st.lo]], dark, 1.15);
    // 刃口亮線
    ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.moveTo(20.0, 5.2); ctx.quadraticCurveTo(25.8, 9.5, 26.2, 15.2); ctx.stroke();
    drawTierCrest(ctx, 20.6, 10.8, st, 3.1);
    return;
  }
  if (it.toolType === 'shovel') {
    drawTierHandle(ctx, 6.5, 25.5, 18.8, 13.2, 2.9, st);
    gradPoly(ctx, [[16.4, 12.2], [20.6, 6.4], [25.8, 5.0], [26.2, 10.6], [21.0, 16.4], [17.0, 15.4]],
      16, 5, 26, 16, [[0, st.hi], [0.52, st.mid], [1, st.lo]], dark, 1.1);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(19.2, 11.2); ctx.lineTo(24.6, 6.4); ctx.stroke();
    drawTierCrest(ctx, 21.4, 10.5, st, 2.9);
    return;
  }
  if (it.toolType === 'hoe') {
    drawTierHandle(ctx, 6.8, 25.5, 21.2, 10.5, 2.9, st);
    gradPoly(ctx, [[10.5, 6.2], [20.8, 5.6], [25.6, 8.6], [24.2, 12.2], [17.6, 10.8], [13.2, 13.2]],
      10, 5, 26, 13, [[0, st.hi], [0.5, st.mid], [1, st.lo]], dark, 1.1);
    drawTierCrest(ctx, 21.0, 9.2, st, 2.8);
    return;
  }
  if (it.toolType === 'shears') {
    gradPoly(ctx, [[14.5, 13.8], [26.2, 5.2], [24.2, 13.6], [17.0, 16.0]], 15, 5, 26, 16, [
      [0, '#f4f8fc'], [0.55, '#b6c4d0'], [1, '#687886'],
    ], '#242e38', 1.0);
    gradPoly(ctx, [[16.2, 13.8], [25.8, 21.6], [19.4, 19.6], [14.8, 16.0]], 15, 14, 26, 22, [
      [0, '#e8f0f6'], [0.6, '#9eb0be'], [1, '#586876'],
    ], '#242e38', 1.0);
    ctx.strokeStyle = '#cf6458'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(8.6, 13.0, 3.8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(11.8, 22.8, 3.8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(16.2, 14.8, 1.3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (it.toolType === 'rod') {
    const isStarRod = k === 'StarlightFishingRod';
    if (isStarRod) radialGlow(ctx, 24, 9, 10, '#6ff8ff', 0.36);
    ctx.strokeStyle = isStarRod ? '#96faff' : '#e4edf2'; ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.moveTo(25.2, 5.8); ctx.quadraticCurveTo(25.8, 14, 25, 22.2); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(5.6, 26.2); ctx.quadraticCurveTo(15.2, 9.8, 25.2, 5.8); ctx.stroke();
    ctx.strokeStyle = st.mid; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(5.6, 26.2); ctx.quadraticCurveTo(15.2, 9.8, 25.2, 5.8); ctx.stroke();
    ctx.strokeStyle = st.hi; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(6.2, 25.2); ctx.quadraticCurveTo(15.2, 9.6, 24.4, 5.6); ctx.stroke();
    // 捲線器與浮標
    ctx.fillStyle = isStarRod ? '#ffd86b' : '#c0cdd6';
    ctx.beginPath(); ctx.arc(10.8, 21.2, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#383024'; ctx.lineWidth = 0.8; ctx.stroke();
    const bg = ctx.createRadialGradient(24.2, 22.2, 0.4, 25, 23.2, 3.2);
    bg.addColorStop(0, '#ff9c8a'); bg.addColorStop(0.55, '#e84836'); bg.addColorStop(1, '#ffffff');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(25, 23.2, 2.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#361612'; ctx.lineWidth = 0.7; ctx.stroke();
    if (isStarRod) drawGoldStarCrest(ctx, 25.2, 5.8, 3.0);
    return;
  }

  if (k === 'WoodSword' || k === 'IronSword' || k === 'DiamondSword' || k === 'StarSword') {
    if (st.crest || st.glint) radialGlow(ctx, 19, 13, 12, st.accent, 0.28);
    // 雙斜面劍刃 + 血槽
    gradPoly(ctx, [[10.6, 17.8], [24.8, 4.2], [28.0, 4.0], [27.8, 7.2], [14.2, 21.4]],
      12, 19, 27, 4, [[0, st.lo], [0.46, st.mid], [0.65, st.hi], [1, '#ffffff']], dark, 1.05);
    // 暗面半刃創造銳利脊線
    polyPath(ctx, [[12.4, 19.6], [27.8, 4.2], [27.8, 7.2], [14.2, 21.4]]);
    ctx.fillStyle = mixHex(st.lo, '#0a1220', 0.28, 0.48);
    ctx.fill();
    // 脊線高光
    ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.moveTo(13.0, 19.2); ctx.lineTo(26.2, 5.8); ctx.stroke();
    // 握把與配重球
    drawTierHandle(ctx, 5.6, 26.4, 11.4, 20.6, 3.1, st);
    ctx.fillStyle = st.tier === 'star_steel' ? '#ffd86b' : st.tier === 'diamond' ? '#48f8ff' : '#d8b464';
    ctx.beginPath(); ctx.arc(5.2, 26.8, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 0.85; ctx.stroke();
    // 雕花護手
    gradPoly(ctx, [[7.0, 14.0], [10.0, 12.6], [19.4, 22.0], [18.0, 25.0], [15.4, 24.4], [7.6, 16.6]],
      7, 13, 19, 25, st.tier === 'star_steel'
        ? [[0, '#fff0a4'], [0.55, '#ffd258'], [1, '#9c6e1a']]
        : st.tier === 'diamond'
          ? [[0, '#a8ffff'], [0.55, '#2ec8de'], [1, '#0e586e']]
          : [[0, '#f2d488'], [0.55, '#c49642'], [1, '#6e4e18']], dark, 1.0);
    drawTierCrest(ctx, 13.0, 18.8, st, 3.4);
    if (st.glint) drawPrismGlints(ctx, 21.8, 9.6, '#f2ffff');
    return;
  }
  if (k === 'StoneSpear' || k === 'StarSpear') {
    if (st.crest) radialGlow(ctx, 23, 9, 10, '#ffd86b', 0.3);
    drawTierHandle(ctx, 4.8, 27.2, 20.2, 11.8, 2.5, st);
    gradPoly(ctx, [[16.8, 11.4], [27.6, 3.8], [21.0, 15.0], [18.0, 14.0]], 17, 4, 27, 15, [
      [0, st.hi], [0.5, st.mid], [1, st.lo],
    ], dark, 1.05);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(19.0, 12.2); ctx.lineTo(26.2, 5.2); ctx.stroke();
    drawTierCrest(ctx, 19.6, 12.4, st, 3.2);
    return;
  }
  if (k === 'RecurveBow') {
    ctx.strokeStyle = '#e8f0e4'; ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.moveTo(8.5, 5.8); ctx.lineTo(24.5, 24.2); ctx.stroke();
    ctx.strokeStyle = '#382214'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8.5, 5.8); ctx.quadraticCurveTo(27.0, 5.2, 24.5, 24.2); ctx.stroke();
    ctx.strokeStyle = st.mid; ctx.lineWidth = 2.7;
    ctx.beginPath(); ctx.moveTo(8.5, 5.8); ctx.quadraticCurveTo(27.0, 5.2, 24.5, 24.2); ctx.stroke();
    ctx.strokeStyle = st.hi; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(9.4, 6.2); ctx.quadraticCurveTo(25.2, 6.2, 23.8, 22.8); ctx.stroke();
    // 皮革握段與金屬梢端
    ctx.strokeStyle = '#5a3622'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(19.2, 10.6); ctx.lineTo(21.6, 13.4); ctx.stroke();
    ctx.fillStyle = '#ffd86b';
    ctx.beginPath(); ctx.arc(8.5, 5.8, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(24.5, 24.2, 1.5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (k === 'Arrow') {
    drawTierHandle(ctx, 6.5, 25.5, 23.5, 8.5, 2.0, st);
    gradPoly(ctx, [[20.2, 7.6], [27.4, 4.6], [24.4, 11.8], [22.2, 9.8]], 20, 4.5, 27.5, 12, [
      [0, '#f4f8fc'], [0.5, '#b8c6d2'], [1, '#687482'],
    ], '#202a34', 0.9);
    gradPoly(ctx, [[4.6, 23.2], [10.4, 20.6], [11.4, 21.8], [8.8, 27.4], [6.8, 25.2]], 5, 20, 12, 28, [
      [0, '#ff9c88'], [1, '#c04438'],
    ], '#4e1a14', 0.75);
    return;
  }
  if (k === 'ResonanceStaff' || k === 'NatureStaff') {
    radialGlow(ctx, 22.8, 9.2, 10.5, c, 0.5);
    drawTierHandle(ctx, 6.5, 26.8, 19.8, 12.2, 2.9, st);
    // 爪形托架
    ctx.strokeStyle = k === 'NatureStaff' ? '#8c6236' : '#ffd86b'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(18.0, 13.8); ctx.quadraticCurveTo(17.5, 6.0, 21.5, 4.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(19.6, 14.5); ctx.quadraticCurveTo(26.5, 15.0, 27.5, 10.5); ctx.stroke();
    const og = ctx.createRadialGradient(21.4, 7.8, 0.6, 22.8, 9.2, 5.6);
    og.addColorStop(0, '#ffffff'); og.addColorStop(0.45, c); og.addColorStop(1, shadeHex(c, 0.52));
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.arc(22.8, 9.2, 5.1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shadeHex(c, 0.42); ctx.lineWidth = 0.85; ctx.stroke();
    return;
  }
  if (k === 'HorizonShield') {
    gradPoly(ctx, [[6.2, 4.8], [25.8, 4.8], [25.8, 19.2], [16, 28.4], [6.2, 19.2]], 6, 5, 26, 28, [
      [0, '#b4dee8'], [0.45, c], [1, '#346474'],
    ], '#1c343e', 1.25);
    ctx.strokeStyle = '#e8f0f4'; ctx.lineWidth = 1.8;
    polyPath(ctx, [[7.6, 6.2], [24.4, 6.2], [24.4, 18.4], [16, 26.6], [7.6, 18.4]]);
    ctx.stroke();
    gradPoly(ctx, [[16, 9.8], [20.4, 14.8], [16, 21.2], [11.6, 14.8]], 11, 10, 21, 21, [
      [0, '#fff2b0'], [0.55, '#ffd258'], [1, '#a47018'],
    ], '#58380a', 0.9);
    return;
  }
  if (k === 'FlareOrb' || k === 'FrostCrystalOrb') {
    radialGlow(ctx, 16, 16, 12.5, c, 0.55);
    const og = ctx.createRadialGradient(13.5, 13.5, 0.8, 16, 16, 7.6);
    og.addColorStop(0, '#ffffff'); og.addColorStop(0.45, c); og.addColorStop(1, shadeHex(c, 0.5));
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.arc(16, 16, 7.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shadeHex(c, 0.45); ctx.lineWidth = 0.85; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(13.4, 13.0, 2.2, 1.4, -0.6, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (it.cat === 'armor') {
    if (st.crest || st.glint) radialGlow(ctx, 16, 16, 12, st.accent, 0.22);
    if (it.armorSlot === 'head') {
      gradPoly(ctx, [[6.8, 22.8], [6.4, 12.2], [11.0, 6.2], [21.0, 6.2], [25.6, 12.2], [25.2, 22.8], [20.6, 22.8], [19.8, 15.6], [12.2, 15.6], [11.4, 22.8]],
        6, 6, 26, 23, [[0, st.hi], [0.46, st.mid], [1, st.lo]], dark, 1.15);
      // 護額鼻樑飾條
      ctx.fillStyle = st.tier === 'star_steel' ? '#ffd86b' : st.tier === 'diamond' ? '#c8ffff' : 'rgba(255,255,255,0.35)';
      ctx.fillRect(14.8, 6.8, 2.4, 8.8);
      ctx.fillRect(7.4, 13.0, 17.2, 1.6);
      drawTierCrest(ctx, 16, 10.6, st, 3.6);
    } else if (it.armorSlot === 'chest') {
      gradPoly(ctx, [[4.6, 9.2], [10.6, 5.4], [13.2, 9.4], [18.8, 9.4], [21.4, 5.4], [27.4, 9.2], [25.6, 16.4], [22.2, 15.2], [22.2, 26.2], [9.8, 26.2], [9.8, 15.2], [6.4, 16.4]],
        5, 5, 27, 26, [[0, st.hi], [0.45, st.mid], [1, st.lo]], dark, 1.15);
      // 肩甲立體高光與胸甲稜線
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(6.8, 9.8); ctx.lineTo(10.6, 6.8); ctx.moveTo(21.4, 6.8); ctx.lineTo(25.2, 9.8); ctx.stroke();
      ctx.fillStyle = st.tier === 'star_steel' ? '#ffd86b' : st.tier === 'diamond' ? '#d4ffff' : shadeHex(st.lo, 0.72);
      ctx.fillRect(9.8, 22.6, 12.4, 2.2);
      if (st.crest) drawTierCrest(ctx, 16, 16.2, st, 4.1);
      else if (st.glint) {
        drawPrismGlints(ctx, 13.5, 13.5, '#f2ffff');
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(15.2, 11.2, 1.6, 10.6);
      }
    } else if (it.armorSlot === 'legs') {
      gradPoly(ctx, [[7.0, 5.6], [25.0, 5.6], [24.2, 26.2], [17.8, 26.2], [16, 14.8], [14.2, 26.2], [7.8, 26.2]],
        7, 5, 25, 26, [[0, st.hi], [0.46, st.mid], [1, st.lo]], dark, 1.15);
      ctx.fillStyle = st.tier === 'star_steel' ? '#ffd86b' : st.tier === 'wood' ? '#583820' : shadeHex(st.lo, 0.76);
      ctx.fillRect(7.4, 6.4, 17.2, 2.4);
      // 護膝
      ctx.fillStyle = shadeHex(st.hi, 0.96, 0.55);
      ctx.fillRect(8.4, 16.6, 4.8, 2.8);
      ctx.fillRect(18.8, 16.6, 4.8, 2.8);
      drawTierCrest(ctx, 16, 10.2, st, 3.0);
    } else {
      gradPoly(ctx, [[5.0, 6.6], [12.0, 6.6], [12.2, 17.6], [17.2, 19.2], [17.2, 25.4], [4.0, 25.4]],
        4, 6, 17, 26, [[0, st.hi], [0.5, st.mid], [1, st.lo]], dark, 1.05);
      gradPoly(ctx, [[16.8, 8.6], [23.8, 8.6], [24.0, 18.8], [29.0, 20.4], [29.0, 25.4], [16.0, 25.4]],
        16, 8, 29, 26, [[0, st.hi], [0.5, st.mid], [1, st.lo]], dark, 1.05);
      ctx.fillStyle = '#1f252c';
      ctx.fillRect(4.0, 23.0, 13.2, 2.8);
      ctx.fillRect(16.0, 23.0, 13.0, 2.8);
      ctx.fillStyle = st.tier === 'star_steel' ? '#ffd86b' : st.tier === 'diamond' ? '#e8ffff' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(5.6, 7.6, 5.8, 2.4);
      ctx.fillRect(17.4, 9.6, 5.8, 2.4);
    }
    return;
  }

  if (it.cat === 'acc') {
    if (k === 'HorizonGlider') {
      gradPoly(ctx, [[2.2, 17.2], [16, 6.6], [29.8, 17.2], [22.2, 22.0], [16, 14.8], [9.8, 22.0]],
        2, 6, 30, 22, [[0, '#e8fbff'], [0.5, c], [1, shadeHex(c, 0.58)]], dark, 1.05);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(16, 7.2); ctx.lineTo(16, 14.8); ctx.stroke();
    } else if (k === 'NightCrystalLens') {
      radialGlow(ctx, 16, 16, 12, c, 0.25);
      ctx.fillStyle = c; ctx.fillRect(6, 12, 7.5, 7.5); ctx.fillRect(18.5, 12, 7.5, 7.5);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(7, 13, 2.5, 5); ctx.fillRect(19.5, 13, 2.5, 5);
      ctx.strokeStyle = '#50606e'; ctx.lineWidth = 2.0;
      ctx.strokeRect(5.4, 11.4, 8.6, 8.6);
      ctx.strokeRect(18.0, 11.4, 8.6, 8.6);
      ctx.fillStyle = '#384650'; ctx.fillRect(14, 14.2, 4, 2.2);
    } else if (k === 'AquaTalisman' || k === 'TidecallerCharm') {
      if (k === 'TidecallerCharm') radialGlow(ctx, 16, 19, 10, c, 0.42);
      ctx.strokeStyle = k === 'TidecallerCharm' ? '#ffd86b' : '#d4b66c'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(16, 10, 4.8, Math.PI, 0); ctx.stroke();
      gradPoly(ctx, [[16, 10.6], [23.6, 20.6], [16, 27.6], [8.4, 20.6]], 9, 11, 23, 28, [
        [0, '#e8ffff'], [0.45, c], [1, shadeHex(c, 0.55)],
      ], dark, 1.05);
      if (k === 'TidecallerCharm') drawGoldStarCrest(ctx, 16, 19.6, 3.6);
    } else if (k === 'MagnetRing') {
      ctx.strokeStyle = '#8d6822'; ctx.lineWidth = 5.0;
      ctx.beginPath(); ctx.arc(16, 18.2, 7.2, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f2ce6e'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(16, 18.2, 7.2, 0, Math.PI * 2); ctx.stroke();
      gradPoly(ctx, [[16, 4.5], [20.5, 9.2], [16, 13.8], [11.5, 9.2]], 11, 4, 21, 14, [
        [0, '#ffffff'], [0.5, c], [1, shadeHex(c, 0.55)],
      ], dark, 0.9);
    } else if (k === 'StarlightLantern') {
      radialGlow(ctx, 16, 17, 13, '#ffe078', 0.48);
      ctx.strokeStyle = '#e0ac48'; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.arc(16, 7.2, 3.6, Math.PI, 0); ctx.stroke();
      gradPoly(ctx, [[10, 9], [22, 9], [22, 12], [10, 12]], 10, 9, 22, 12, [[0, '#8a6636'], [1, '#443018']], '#261a0c', 0.8);
      gradPoly(ctx, [[9, 24], [23, 24], [22, 27], [10, 27]], 9, 24, 23, 27, [[0, '#8a6636'], [1, '#443018']], '#261a0c', 0.8);
      gradPoly(ctx, [[10.8, 12], [21.2, 12], [21.2, 24], [10.8, 24]], 11, 12, 21, 24, [
        [0, '#fffce0'], [0.5, c], [1, '#d88e28'],
      ], '#4c381f', 1.0);
      drawGoldStarCrest(ctx, 16, 18, 3.6);
    } else {
      ctx.strokeStyle = '#d6c6a8'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(18, 14); ctx.stroke();
      gradPoly(ctx, [[12, 10], [24, 5], [26, 16], [19, 14]], 12, 5, 26, 16, [
        [0, st.hi], [1, st.lo],
      ], dark, 1.0);
    }
    return;
  }

  if (it.cat === 'alchemy') {
    if (k === 'SeaBreezeSoup') {
      gradPoly(ctx, [[5.5, 16], [26.5, 16], [23, 25.5], [9, 25.5]], 6, 16, 26, 26, [
        [0, '#a88468'], [1, '#5a3e2c'],
      ], dark, 1.0);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.ellipse(16, 16, 9.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e8fafa'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(12, 11.5); ctx.quadraticCurveTo(13.5, 8.5, 12.2, 5.5); ctx.moveTo(19, 11.5); ctx.quadraticCurveTo(20.5, 8.5, 19.2, 5.5); ctx.stroke();
    } else if (k === 'SeafoodPlatter') {
      gradPoly(ctx, [[3, 18], [29, 18], [25, 26], [7, 26]], 3, 18, 29, 26, [
        [0, '#f4f8fa'], [1, '#b8c8d2'],
      ], dark, 0.95);
      gradPoly(ctx, [[6, 17], [13, 10.5], [20, 14.5], [13, 21]], 6, 10, 20, 21, [
        [0, '#ffc494'], [1, '#d86634'],
      ], '#5c2814', 0.85);
      gradPoly(ctx, [[14, 14], [22, 10], [26, 16], [19, 20]], 14, 10, 26, 20, [
        [0, '#b8fff6'], [1, '#2ca8a0'],
      ], '#144e4a', 0.85);
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(16, 11, 2.5, 0, Math.PI * 2); ctx.fill();
    } else {
      radialGlow(ctx, 16, 20, 9.5, c, 0.3);
      gradPoly(ctx, [[13, 3.8], [19, 3.8], [18.5, 7.2], [13.5, 7.2]], 13, 4, 19, 7, [[0, '#c0905e'], [1, '#704c2c']], '#382212', 0.8);
      gradPoly(ctx, [[11.8, 7.2], [20.2, 7.2], [19.4, 12.2], [12.6, 12.2]], 12, 7, 20, 12, [[0, '#e8faff'], [1, '#9ad0da']], '#30545e', 0.85);
      ctx.beginPath(); ctx.arc(16, 19.8, 8.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(210, 244, 250, 0.55)'; ctx.fill();
      ctx.strokeStyle = '#365864'; ctx.lineWidth = 1.1; ctx.stroke();
      const lg = ctx.createRadialGradient(14, 18, 0.8, 16, 20.6, 7.2);
      lg.addColorStop(0, shadeHex(c, 1.38)); lg.addColorStop(0.6, c); lg.addColorStop(1, shadeHex(c, 0.62));
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(16, 20.6, 6.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath(); ctx.ellipse(12.2, 17.6, 1.4, 3.2, 0.25, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }

  if (k === 'EnchantedBook') {
    radialGlow(ctx, 16, 16, 11, '#a868ff', 0.3);
    gradPoly(ctx, [[7, 6], [24, 6], [26, 9], [26, 26], [9, 26], [7, 23]], 7, 6, 26, 26, [[0, '#9658e0'], [1, '#441e78']], '#1f0d3a', 1.0);
    ctx.fillStyle = '#f2e8d2'; ctx.fillRect(10, 9, 13, 14);
    ctx.fillStyle = '#7bf8ff'; ctx.fillRect(13, 13, 7, 2.2); ctx.fillRect(13, 17, 5, 2.2);
    return;
  }

  if (it.cat === 'scroll' || k.endsWith('GateKey')) {
    if (k.endsWith('GateKey')) {
      radialGlow(ctx, 14, 13, 10, c, 0.32);
      ctx.strokeStyle = dark; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.arc(10.2, 12, 5.0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(10.2, 12, 5.0, 0, Math.PI * 2); ctx.stroke();
      gradPoly(ctx, [[14.5, 10.6], [27.2, 10.6], [27.2, 14.0], [14.5, 14.0]], 14, 10.5, 27, 14, [[0, st.hi], [1, st.lo]], dark, 0.8);
      ctx.fillStyle = c;
      ctx.fillRect(20.6, 13.6, 2.4, 5.2);
      ctx.fillRect(24.6, 13.6, 2.2, 4.0);
    } else if (k === 'AncientAmphora') {
      ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(8.8, 14, 3.8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(23.2, 14, 3.8, 0, Math.PI * 2); ctx.stroke();
      gradPoly(ctx, [[12, 6], [20, 6], [19, 11], [24, 18], [21, 27], [11, 27], [8, 18], [13, 11]], 8, 6, 24, 27, [
        [0, st.hi], [0.55, c], [1, st.lo],
      ], dark, 1.0);
      ctx.fillStyle = '#ffd86b'; ctx.fillRect(10.8, 17, 10.4, 2.4); ctx.fillRect(11.6, 5, 8.8, 2.4);
    } else {
      gradPoly(ctx, [[6, 8], [26, 6], [24, 24], [8, 26]], 6, 6, 26, 26, [
        [0, shadeHex(c, 1.24)], [1, shadeHex(c, 0.72)],
      ], '#4c3820', 1.0);
      ctx.fillStyle = '#c94040';
      ctx.beginPath(); ctx.arc(16, 16, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6e1e1e'; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.fillStyle = '#6c5838'; ctx.fillRect(10, 10, 11, 1.6); ctx.fillRect(10, 20.5, 10, 1.6);
    }
    return;
  }

  // Materials, treasures, fish & food
  if (k === 'Stick') {
    drawTierHandle(ctx, 6.5, 25.5, 25.5, 6.5, 3.2, { handle: '#8c6038', handleHi: '#c4925e', tier: 'wood' });
    return;
  }
  if (k.endsWith('Ingot')) {
    if (st.crest) radialGlow(ctx, 16, 17, 11, st.accent, 0.25);
    gradPoly(ctx, [[4.5, 17.5], [13, 9.5], [27.5, 9.5], [19, 17.5]], 5, 10, 27, 17, [
      [0, '#ffffff'], [0.35, st.hi], [1, st.mid],
    ], dark, 1.0);
    gradPoly(ctx, [[4.5, 17.5], [19, 17.5], [19, 24.5], [4.5, 24.5]], 4, 17, 19, 25, [
      [0, st.mid], [1, st.lo],
    ], dark, 1.0);
    gradPoly(ctx, [[19, 17.5], [27.5, 9.5], [27.5, 16.5], [19, 24.5]], 19, 10, 28, 25, [
      [0, shadeHex(st.mid, 0.85)], [1, shadeHex(st.lo, 0.72)],
    ], dark, 1.0);
    if (st.crest) drawTierCrest(ctx, 16, 14.5, st, 3.8);
    return;
  }
  if (k === 'Diamond' || k === 'AstraliteGem') {
    radialGlow(ctx, 16, 16, 12.5, c, 0.44);
    gradPoly(ctx, [[10, 7.2], [22, 7.2], [27.4, 14.5], [16, 27.2], [4.6, 14.5]], 5, 7, 27, 27, [
      [0, '#ffffff'], [0.35, st.hi], [0.72, st.mid], [1, st.lo],
    ], dark, 1.05);
    polyPath(ctx, [[10, 7.2], [22, 7.2], [20.2, 14.5], [11.8, 14.5]]);
    ctx.fillStyle = 'rgba(255,255,255,0.52)'; ctx.fill();
    polyPath(ctx, [[16, 27.2], [20.2, 14.5], [27.4, 14.5]]);
    ctx.fillStyle = mixHex(st.lo, '#081828', 0.35, 0.45); ctx.fill();
    drawPrismGlints(ctx, 12.0, 10.6, '#ffffff');
    return;
  }
  if (k === 'CrystalShard' || k === 'StarEssence' || k === 'AncientRelicShard') {
    radialGlow(ctx, 16, 16, 11, c, 0.38);
    gradPoly(ctx, [[16, 3.8], [22.4, 16.8], [16, 27.2], [9.6, 16.8]], 10, 4, 22, 27, [
      [0, '#ffffff'], [0.45, c], [1, shadeHex(c, 0.56)],
    ], dark, 1.0);
    gradPoly(ctx, [[8.2, 11.8], [13.2, 17.2], [9.2, 25.0], [4.8, 19.6]], 5, 12, 13, 25, [
      [0, shadeHex(c, 1.3)], [1, shadeHex(c, 0.62)],
    ], dark, 0.9);
    if (k === 'AncientRelicShard') drawGoldStarCrest(ctx, 16, 15.2, 3.2);
    return;
  }
  if (k === 'GlassBottle') {
    gradPoly(ctx, [[13, 4.6], [19, 4.6], [19, 7.8], [13, 7.8]], 13, 5, 19, 8, [[0, '#c0905e'], [1, '#704c2c']], '#382212', 0.8);
    gradPoly(ctx, [[13, 7.8], [19, 7.8], [24.2, 17], [22, 26], [10, 26], [7.8, 17]], 8, 8, 24, 26, [
      [0, 'rgba(240,254,255,0.82)'], [0.55, 'rgba(170,226,238,0.52)'], [1, 'rgba(98,162,182,0.68)'],
    ], '#355c68', 1.0);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(11.2, 16, 2.0, 6.8);
    return;
  }
  if (k === 'GlowBait') {
    radialGlow(ctx, 16, 17, 11, c, 0.48);
    const gg = ctx.createRadialGradient(14, 15, 0.8, 16, 17, 6.5);
    gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.5, c); gg.addColorStop(1, shadeHex(c, 0.55));
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.arc(16, 17, 6.0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 1.0; ctx.stroke();
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(16, 9.2, 3.0, Math.PI, 0); ctx.stroke();
    return;
  }
  if (k === 'SunkenPearl') {
    radialGlow(ctx, 16, 16, 11, '#d8f4ff', 0.35);
    const pg = ctx.createRadialGradient(12.8, 12.6, 0.8, 16, 16, 9.6);
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.5, c); pg.addColorStop(1, '#587294');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(16, 16, 9.0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#405876'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.ellipse(12.6, 12.4, 2.8, 1.8, -0.5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (k === 'SunkenCrownShard') {
    gradPoly(ctx, [[5, 22.5], [7, 10], [12, 16], [16, 6.8], [20, 16], [25, 10], [27, 22.5]], 5, 7, 27, 23, [
      [0, '#fff0a4'], [0.55, c], [1, shadeHex(c, 0.62)],
    ], '#5c4014', 1.05);
    ctx.fillStyle = '#4ee6f8'; ctx.beginPath(); ctx.arc(16, 18.8, 2.4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (k === 'RawFish' || k === 'CookedFish' || (it.id >= 1147 && it.id <= 1160)) {
    if (k === 'MoonJellyfish') {
      radialGlow(ctx, 16, 13, 10, c, 0.35);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(16, 13, 8.2, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.0; ctx.stroke();
      ctx.strokeStyle = '#e8e2ff'; ctx.lineWidth = 1.4;
      for (const tx of [11, 16, 21]) {
        ctx.beginPath(); ctx.moveTo(tx, 14); ctx.quadraticCurveTo(tx + 2, 20, tx - 1, 26); ctx.stroke();
      }
      return;
    }
    if (k === 'StarNautilus') {
      const ng = ctx.createRadialGradient(14, 14, 1, 16, 16, 10);
      ng.addColorStop(0, '#fff8e0'); ng.addColorStop(0.55, c); ng.addColorStop(1, shadeHex(c, 0.56));
      ctx.fillStyle = ng;
      ctx.beginPath(); ctx.arc(16, 16, 9.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.05; ctx.stroke();
      ctx.strokeStyle = '#fff5c8'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(17, 16, 4.8, 0, Math.PI * 1.6); ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(16, 16, 2.1, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (k === 'ReefSeahorse') {
      gradPoly(ctx, [[12, 8], [19, 7], [24, 11], [19, 13], [20, 20], [16, 26], [11, 24], [14, 18], [11, 13]], 11, 7, 24, 26, [
        [0, shadeHex(c, 1.32)], [1, shadeHex(c, 0.68)],
      ], dark, 1.0);
      ctx.fillStyle = '#142024'; ctx.fillRect(16, 9, 2, 2);
      return;
    }
    gradPoly(ctx, [[4, 11], [10.4, 15], [20, 8.8], [28.2, 16], [20, 23.2], [10.4, 17], [4, 21]], 10, 9, 20, 23, [
      [0, shadeHex(c, 1.34)], [0.55, c], [1, shadeHex(c, 0.65)],
    ], dark, 1.0);
    if (k === 'AstralKoi' || k === 'AbyssalOarfish' || k === 'HaloAngelfish' || k === 'MagmaCoelacanth') {
      drawGoldStarCrest(ctx, 16.5, 15.2, 2.8);
    }
    ctx.fillStyle = '#142024'; ctx.beginPath(); ctx.arc(22.6, 14.8, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(22.2, 14.4, 0.5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (k === 'RawPoultry' || k === 'RoastedPoultry') {
    ctx.strokeStyle = '#efe5d0'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(6, 25); ctx.lineTo(14, 17); ctx.stroke();
    gradPoly(ctx, [[11, 16], [17, 7], [25, 9], [26, 17], [17, 22]], 11, 7, 26, 22, [
      [0, shadeHex(c, 1.28)], [1, shadeHex(c, 0.68)],
    ], dark, 1.0);
    ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.fillRect(17.5, 10, 4.2, 2.0);
    return;
  }
  if (k === 'RawCamelMeat' || k === 'SpicedRoast' || k === 'Venison' || k === 'CookedVenison') {
    gradPoly(ctx, [[6, 14], [12, 8], [25, 10], [26, 20], [17, 25], [6, 22]], 6, 8, 26, 25, [
      [0, shadeHex(c, 1.25)], [1, shadeHex(c, 0.68)],
    ], dark, 1.05);
    ctx.fillStyle = k.startsWith('Raw') || k === 'Venison' ? '#f0d8d4' : '#ffd27d';
    ctx.fillRect(11, 13, 9, 2.4);
    ctx.fillRect(14, 18, 6, 1.8);
    return;
  }
  if (k === 'RawFrogLegs' || k === 'GrilledFrogLegs') {
    gradPoly(ctx, [[6, 11], [14, 8], [15, 18], [9, 25], [5, 22]], 5, 8, 15, 25, [[0, shadeHex(c, 1.24)], [1, shadeHex(c, 0.68)]], dark, 0.95);
    gradPoly(ctx, [[16, 11], [24, 8], [26, 18], [20, 25], [16, 22]], 16, 8, 26, 25, [[0, shadeHex(c, 1.24)], [1, shadeHex(c, 0.68)]], dark, 0.95);
    return;
  }
  if (k === 'HeartyStew') {
    gradPoly(ctx, [[5, 16], [27, 16], [23, 26], [9, 26]], 5, 16, 27, 26, [[0, '#9a6844'], [1, '#4c301c']], dark, 1.0);
    ctx.fillStyle = c; ctx.fillRect(7, 13, 18, 4);
    ctx.fillStyle = '#9a70d8'; ctx.fillRect(11, 11, 4, 3);
    ctx.fillStyle = '#f2c672'; ctx.fillRect(17, 12, 4, 3);
    return;
  }
  if (k === 'BlossomTart') {
    gradPoly(ctx, [[5, 16], [16, 9], [27, 16], [23, 25], [9, 25]], 5, 9, 27, 25, [[0, '#f0c478'], [1, '#a87234']], dark, 1.0);
    ctx.fillStyle = c; ctx.fillRect(9, 14, 14, 5);
    ctx.fillStyle = '#7bf0dc'; ctx.fillRect(14, 12, 4, 3);
    return;
  }
  if (k === 'GlowfishSkewer') {
    drawTierHandle(ctx, 5, 27, 27, 5, 2.2, { handle: '#8c6038', handleHi: '#c4925e', tier: 'wood' });
    gradPoly(ctx, [[9, 17], [15, 12], [20, 17], [14, 22]], 9, 12, 20, 22, [[0, '#f6be82'], [1, '#b8682e']], dark, 0.9);
    gradPoly(ctx, [[17, 9], [22, 6], [25, 11], [20, 14]], 17, 6, 25, 14, [[0, shadeHex(c, 1.3)], [1, shadeHex(c, 0.65)]], dark, 0.9);
    return;
  }
  if (k === 'StarCoin') {
    radialGlow(ctx, 16, 16, 11, '#ffd86b', 0.35);
    const cg = ctx.createRadialGradient(13, 13, 1, 16, 16, 10.5);
    cg.addColorStop(0, '#fff8c4'); cg.addColorStop(0.55, c); cg.addColorStop(1, '#a67414');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(16, 16, 9.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6c480a'; ctx.lineWidth = 1.2; ctx.stroke();
    drawGoldStarCrest(ctx, 16, 16, 5.0);
    return;
  }
  if (k === 'ContractSeal') {
    gradPoly(ctx, [[7, 6], [25, 6], [25, 26], [16, 22], [7, 26]], 7, 6, 25, 26, [[0, shadeHex(c, 1.2)], [1, shadeHex(c, 0.72)]], dark, 1.0);
    ctx.beginPath(); ctx.arc(16, 15, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = '#c43a3a'; ctx.fill();
    return;
  }
  if (k === 'WateringCan') {
    gradPoly(ctx, [[8, 12], [20, 12], [20, 25], [8, 25]], 8, 12, 20, 25, [[0, st.hi], [1, st.lo]], dark, 1.0);
    ctx.strokeStyle = dark; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(20, 16); ctx.lineTo(27, 11); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, 11, 5, Math.PI, 0); ctx.stroke();
    return;
  }
  if (k === 'WoodenSailboat') {
    gradPoly(ctx, [[4, 19], [28, 19], [24, 26], [8, 26]], 4, 19, 28, 26, [[0, '#bc8650'], [1, '#684020']], dark, 1.0);
    ctx.fillStyle = '#684020'; ctx.fillRect(15, 7, 2.5, 12);
    gradPoly(ctx, [[17, 7.5], [26.5, 14.5], [17, 17]], 17, 7, 27, 17, [[0, '#ffffff'], [1, '#ded6c2']], '#6c624f', 0.85);
    return;
  }
  if (k === 'Minecart' || k === 'CargoMinecart') {
    if (k === 'CargoMinecart') {
      gradPoly(ctx, [[8, 6], [24, 6], [24, 15], [8, 15]], 8, 6, 24, 15, [[0, '#d49d58'], [1, '#7c5224']], dark, 0.9);
      ctx.fillStyle = '#f0cc72'; ctx.fillRect(14, 10, 4, 3);
    }
    gradPoly(ctx, [[4, 13], [28, 13], [25, 23], [7, 23]], 4, 13, 28, 23, [[0, '#b4c2ce'], [1, '#586470']], dark, 1.0);
    ctx.fillStyle = '#252c34';
    ctx.beginPath(); ctx.arc(10, 25, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(22, 25, 3.4, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (k === 'ResonanceSkyship') {
    gradPoly(ctx, [[7, 6], [25, 6], [27, 12], [25, 17], [7, 17], [5, 12]], 5, 6, 27, 17, [[0, '#f4faff'], [1, '#98b4c4']], dark, 0.95);
    gradPoly(ctx, [[10, 20], [22, 20], [20, 26], [12, 26]], 10, 20, 22, 26, [[0, '#bc8650'], [1, '#664020']], dark, 0.95);
    ctx.fillStyle = c; ctx.fillRect(14, 21, 4, 4);
    return;
  }
  if (k === 'LapisCrystal') {
    radialGlow(ctx, 16, 15, 10, '#4478ff', 0.34);
    gradPoly(ctx, [[16, 4], [25, 13], [21, 26], [11, 26], [7, 13]], 7, 4, 25, 26, [[0, '#a4c8ff'], [0.5, '#3b6ef6'], [1, '#1a3690']], '#122258', 1.0);
    ctx.fillStyle = 'rgba(220,238,255,0.65)'; ctx.fillRect(14, 10, 3.8, 6);
    return;
  }
  if (k === 'GoldenBread') {
    gradPoly(ctx, [[4.5, 18.5], [8, 10.5], [24, 10.5], [27.5, 18.5], [25, 24], [7, 24]], 5, 10, 27, 24, [
      [0, '#ffe18b'], [0.55, '#dda24a'], [1, '#945e1e'],
    ], '#4a2b0d', 1.05);
    ctx.strokeStyle = '#ffefb8'; ctx.lineWidth = 1.6;
    for (const sx of [11, 16, 21]) {
      ctx.beginPath(); ctx.moveTo(sx - 2, 13.5); ctx.lineTo(sx + 1.8, 18.2); ctx.stroke();
    }
    return;
  }
  if (k === 'StarfruitCake') {
    gradPoly(ctx, [[5.5, 14.5], [26.5, 14.5], [26.5, 25], [5.5, 25]], 5, 14, 27, 25, [
      [0, '#e8a85a'], [0.55, '#c67d34'], [1, '#7a481a'],
    ], '#42240c', 1.0);
    gradPoly(ctx, [[5.5, 11.5], [26.5, 11.5], [26.5, 16.5], [22, 18.2], [18, 15.8], [14, 18.4], [10, 15.8], [5.5, 17.5]], 5, 11, 27, 19, [
      [0, '#fffdf5'], [1, '#f2e8cc'],
    ], '#7e6c4e', 0.9);
    radialGlow(ctx, 16, 9, 6.5, '#ffe066', 0.45);
    polyPath(ctx, [[16, 5], [17.7, 8.6], [21.6, 9.2], [18.8, 11.9], [19.4, 15.7], [16, 13.9], [12.6, 15.7], [13.2, 11.9], [10.4, 9.2], [14.3, 8.6]]);
    ctx.fillStyle = '#ffd84d'; ctx.fill();
    ctx.strokeStyle = '#8c5e12'; ctx.lineWidth = 0.7; ctx.stroke();
    return;
  }
  if (k === 'Saddlebag') {
    gradPoly(ctx, [[5.5, 10.5], [26.5, 10.5], [27.5, 24.5], [4.5, 24.5]], 5, 10, 27, 25, [
      [0, '#d0965c'], [0.55, '#b0743c'], [1, '#6a401d'],
    ], '#361e0a', 1.05);
    gradPoly(ctx, [[5.5, 10.5], [26.5, 10.5], [24.5, 16.5], [7.5, 16.5]], 6, 10, 26, 17, [
      [0, '#e0ac72'], [1, '#8c5627'],
    ], '#361e0a', 0.9);
    ctx.fillStyle = '#5c3416';
    ctx.fillRect(10, 10.5, 2.6, 14);
    ctx.fillRect(19.4, 10.5, 2.6, 14);
    ctx.fillStyle = '#f2cc64';
    ctx.fillRect(9.5, 15.5, 3.6, 3.2);
    ctx.fillRect(18.9, 15.5, 3.6, 3.2);
    return;
  }
  if (k === 'FreshMilk') {
    gradPoly(ctx, [[12.5, 5], [19.5, 5], [19.5, 9.5], [24, 14], [24, 25.5], [8, 25.5], [8, 14], [12.5, 9.5]], 8, 5, 24, 26, [
      [0, '#d8f0f6'], [0.35, '#ffffff'], [1, '#e0dfd4'],
    ], '#4a646c', 1.05);
    ctx.fillStyle = '#f7f7f0';
    ctx.fillRect(9.5, 14.8, 13, 9.2);
    ctx.fillStyle = '#c88c52';
    ctx.fillRect(12, 3.8, 8, 3.2);
    ctx.fillStyle = '#5a94c8';
    ctx.fillRect(9.5, 17.5, 13, 3.4);
    return;
  }
  if (k === 'Starfruit') {
    radialGlow(ctx, 16, 16, 11, '#ffe46a', 0.4);
    gradPoly(ctx, [[16, 3.8], [19.6, 11.4], [27.8, 12.6], [21.9, 18.4], [23.3, 26.6], [16, 22.7], [8.7, 26.6], [10.1, 18.4], [4.2, 12.6], [12.4, 11.4]], 4, 4, 28, 27, [
      [0, '#fff4a4'], [0.55, '#f8d244'], [1, '#c28416'],
    ], '#6e450a', 1.0);
    ctx.fillStyle = 'rgba(255,255,235,0.58)';
    polyPath(ctx, [[16, 6.8], [18.1, 12], [14.5, 15.2], [11.8, 12.8]]);
    ctx.fill();
    return;
  }
  if (k === 'SnowLotus') {
    radialGlow(ctx, 16, 16, 11, '#a6dcff', 0.4);
    for (const ang of [-1.05, -0.52, 0, 0.52, 1.05]) {
      ctx.save();
      ctx.translate(16, 23);
      ctx.rotate(ang);
      gradPoly(ctx, [[0, 0], [-4.2, -9], [0, -16], [4.2, -9]], -4, -16, 4, 0, [
        [0, '#ffffff'], [0.65, '#bfe6ff'], [1, '#70b4e4'],
      ], '#2b5d82', 0.85);
      ctx.restore();
    }
    ctx.fillStyle = '#ffe994';
    ctx.beginPath(); ctx.arc(16, 18, 2.7, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (k === 'FestivalLantern') {
    radialGlow(ctx, 16, 14, 12, '#ffb84d', 0.46);
    gradPoly(ctx, [[9, 6.5], [23, 6.5], [25.5, 16], [21.5, 24.5], [10.5, 24.5], [6.5, 16]], 6, 6, 26, 25, [
      [0, '#ffe89c'], [0.45, '#ffab42'], [1, '#c84a1e'],
    ], '#5c1f0c', 1.0);
    ctx.fillStyle = '#fff8cf';
    ctx.beginPath(); ctx.ellipse(16, 16.5, 3.8, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6c2b12'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(10.5, 24.5); ctx.lineTo(21.5, 24.5); ctx.stroke();
    ctx.fillStyle = '#ffd66b'; ctx.fillRect(15.2, 24.5, 1.6, 4);
    return;
  }
  if (k === 'AnimalWhistle') {
    gradPoly(ctx, [[5, 13.5], [18, 12], [27, 13.5], [27, 18.5], [18, 20], [5, 18.5]], 5, 12, 27, 20, [
      [0, '#fff0b2'], [0.5, '#e0c068'], [1, '#8c6a24'],
    ], '#46320c', 1.0);
    ctx.fillStyle = '#3b2c10';
    ctx.fillRect(18.2, 12, 4.2, 3.2);
    ctx.fillStyle = '#e0c068';
    ctx.beginPath(); ctx.arc(9.5, 16, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8ef8e8'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(25, 10, 4.2, -1.1, 0.2); ctx.stroke();
    ctx.beginPath(); ctx.arc(25, 10, 7.2, -1.15, 0.25); ctx.stroke();
    return;
  }
  if (it.seedCrop || k === 'GoldenWheat' || k === 'GlowTeaLeaf' || k === 'FeedTroughMix') {
    for (const [ox, oy] of [[10, 14], [18, 12], [14, 20], [21, 21], [9, 21]]) {
      const sg = ctx.createRadialGradient(ox - 1, oy - 1.5, 0.4, ox, oy, 5.2);
      sg.addColorStop(0, shadeHex(c, 1.38)); sg.addColorStop(1, shadeHex(c, 0.68));
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(ox, oy, 3.4, 4.8, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 0.85; ctx.stroke();
    }
    return;
  }
  if (k === 'StyleScroll') {
    gradPoly(ctx, [[6, 9], [26, 7], [24, 23], [8, 25]], 6, 7, 26, 25, [[0, shadeHex(c, 1.2)], [1, shadeHex(c, 0.72)]], dark, 1.0);
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(10, 13, 12, 3);
    ctx.fillStyle = '#7ef0d4'; ctx.fillRect(11, 18, 10, 2);
    return;
  }
  if (k === 'AncientKeyShard') {
    ctx.strokeStyle = c; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(10, 12, 4.8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = c;
    ctx.fillRect(14, 11, 12, 3);
    ctx.fillRect(20, 14, 2, 5);
    return;
  }

  // 預設礦物/素材高質感多面體
  gradPoly(ctx, [[8, 9.5], [20, 6.5], [26.2, 15], [22, 24.5], [9, 24.5], [5.8, 17]], 6, 7, 26, 25, [
    [0, st.hi], [0.48, st.mid], [1, st.lo],
  ], dark, 1.05);
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  polyPath(ctx, [[8, 9.5], [20, 6.5], [16.5, 13.5], [9.5, 14.5]]);
  ctx.fill();
}

export function createIconFactory() {
  const cache = new Map();

  function renderToCache(entryId, atlasCanvas) {
    const off = document.createElement('canvas');
    off.width = off.height = ICON_PX;
    const ctx = off.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.scale(ICON_SCALE, ICON_SCALE);
    if (entryId > 0 && entryId < BLOCKS.length) {
      drawBlockGlyph(ctx, atlasCanvas, entryId);
    } else if (entryId >= 1000) {
      const it = itemOf(entryId);
      if (it) drawItemGlyph(ctx, it);
    }
    cache.set(entryId, off);
    return off;
  }

  function makeIcon(entryId, atlasCanvas, size = 24) {
    const src = cache.get(entryId) || renderToCache(entryId, atlasCanvas);
    const out = document.createElement('canvas');
    out.width = out.height = ICON_PX;
    out.style.width = `${size}px`;
    out.style.height = `${size}px`;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.drawImage(src, 0, 0);
    return out;
  }

  function clearCache() {
    cache.clear();
  }

  return { makeIcon, clearCache };
}

export function createTooltipController() {
  const el = document.createElement('div');
  el.id = 'itemTooltip';
  el.className = 'item-tooltip';
  el.hidden = true;
  document.body.append(el);

  function ensureParent(targetEl) {
    const openDlg = targetEl?.closest?.('dialog[open]') || document.querySelector('dialog[open]');
    const wantParent = openDlg || document.body;
    if (el.parentElement !== wantParent) wantParent.append(el);
  }

  function positionNear(targetEl, cx, cy) {
    const rect = targetEl?.getBoundingClientRect?.();
    const x = Number.isFinite(cx) && cx > 0 ? cx + 14 : (rect ? rect.right + 10 : 40);
    const y = Number.isFinite(cy) && cy > 0 ? cy + 14 : (rect ? rect.top : 40);
    const maxX = Math.max(8, innerWidth - el.offsetWidth - 12);
    const maxY = Math.max(8, innerHeight - el.offsetHeight - 12);
    el.style.left = `${Math.min(maxX, Math.max(8, x))}px`;
    el.style.top = `${Math.min(maxY, Math.max(8, y))}px`;
  }

  function show(targetEl, entryId, slot = null, lang = 'zh-Hant', displayName = '', cx = 0, cy = 0, opts = null) {
    if (!entryId) {
      hide();
      return;
    }
    const info = describeEntry(entryId, slot, lang, displayName);
    if (!info.name) {
      hide();
      return;
    }
    ensureParent(targetEl);
    el.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'tt-head';
    const title = document.createElement('strong');
    title.textContent = info.name;
    const badge = document.createElement('span');
    badge.className = 'tt-cat';
    badge.textContent = info.tierLabel ? `${info.category} · ${info.tierLabel}` : info.category;
    head.append(title, badge);
    el.append(head);

    if (info.stats.length > 0) {
      const statBox = document.createElement('div');
      statBox.className = 'tt-stats';
      statBox.textContent = info.stats.join('\n');
      el.append(statBox);
    }
    if (info.affixes.length > 0) {
      const afBox = document.createElement('div');
      afBox.className = 'tt-affixes';
      afBox.textContent = (lang === 'en' ? 'Affixes: ' : '共鳴詞條：') + info.affixes.join(' · ');
      el.append(afBox);
    }
    const descText = (opts && typeof opts.overrideDesc === 'string' && opts.overrideDesc)
      ? opts.overrideDesc
      : info.desc;
    if (descText) {
      const desc = document.createElement('div');
      desc.className = 'tt-desc';
      desc.textContent = descText;
      el.append(desc);
    }
    if (opts && typeof opts.jeiHint === 'string' && opts.jeiHint) {
      const hint = document.createElement('div');
      hint.className = 'tt-jei-hint';
      hint.textContent = opts.jeiHint;
      el.append(hint);
    }
    el.hidden = false;
    positionNear(targetEl, cx, cy);
  }

  function move(targetEl, cx, cy) {
    if (!el.hidden) positionNear(targetEl, cx, cy);
  }

  function hide() {
    el.hidden = true;
  }

  return { show, move, hide, element: el };
}
