// 32×32 高辨識度物品輪廓繪製與懸浮說明工具提示控制器（DOM 層）。
import { B } from './constants.js';
import { BLOCKS, blockOf, blockTile, blockShape } from './blocks.js';
import { itemOf, describeEntry } from './items.js';
import { ATLAS_COLS } from './mesh.js';

function drawAtlasSlice(ctx, atlasCanvas, tIdx, dx, dy, dw, dh, shadeAlpha = 0) {
  const tilePx = Math.max(16, Math.round(atlasCanvas.width / ATLAS_COLS));
  const sx = (tIdx % ATLAS_COLS) * tilePx;
  const sy = Math.floor(tIdx / ATLAS_COLS) * tilePx;
  ctx.drawImage(atlasCanvas, sx, sy, tilePx, tilePx, dx, dy, dw, dh);
  if (shadeAlpha > 0) {
    ctx.fillStyle = `rgba(8, 16, 20, ${shadeAlpha})`;
    ctx.fillRect(dx, dy, dw, dh);
  }
}

function drawIsoPrism(ctx, atlasCanvas, entryId, topY = 3.5, leftH = 13) {
  if (!atlasCanvas) return false;
  const tilePx = Math.max(16, Math.round(atlasCanvas.width / ATLAS_COLS));
  const s = 1 / tilePx;
  const drawFace = (tIdx, a, b, c, d, e, f, dark = 0) => {
    const sx = (tIdx % ATLAS_COLS) * tilePx;
    const sy = Math.floor(tIdx / ATLAS_COLS) * tilePx;
    ctx.save();
    ctx.setTransform(a * s, b * s, c * s, d * s, e, f);
    ctx.drawImage(atlasCanvas, sx, sy, tilePx, tilePx, 0, 0, tilePx, tilePx);
    if (dark > 0) {
      ctx.fillStyle = `rgba(8, 14, 18, ${dark})`;
      ctx.fillRect(0, 0, tilePx, tilePx);
    }
    ctx.restore();
  };
  const topT = blockTile(entryId, 2);
  const leftT = blockTile(entryId, 4);
  const rightT = blockTile(entryId, 0);
  drawFace(topT, 12, 5.5, -12, 5.5, 16, topY, 0);
  drawFace(leftT, 12, 5.5, 0, leftH, 4, topY + 5.5, 0.14);
  drawFace(rightT, 12, -5.5, 0, leftH, 16, topY + 11, 0.34);

  ctx.save();
  ctx.strokeStyle = 'rgba(10, 18, 22, 0.72)';
  ctx.lineWidth = 1;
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

function drawBlockGlyph(ctx, atlasCanvas, entryId) {
  const blk = blockOf(entryId);
  const shape = blockShape(entryId);

  if (blk.key === 'Torch') {
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(14, 14, 4, 15);
    ctx.fillStyle = '#8b613c';
    ctx.fillRect(15, 14, 2, 14);
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.arc(16, 11, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe97d';
    ctx.beginPath();
    ctx.arc(16, 10, 2.8, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (blk.key === 'Lantern' || blk.key === 'ResonancePrism') {
    const glow = blk.key === 'ResonancePrism' ? '#86fae8' : '#ffd876';
    ctx.strokeStyle = '#384652';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 9, 12, 16);
    ctx.fillStyle = '#4f5e6b';
    ctx.fillRect(12, 5, 8, 4);
    ctx.fillRect(9, 24, 14, 3);
    ctx.fillStyle = glow;
    ctx.fillRect(12, 11, 8, 12);
    ctx.fillStyle = '#ffffffcc';
    ctx.fillRect(13, 12, 3, 5);
    return;
  }
  if (blk.key === 'Campfire') {
    ctx.fillStyle = '#6f482b';
    ctx.fillRect(5, 22, 22, 5);
    ctx.fillRect(7, 19, 18, 4);
    ctx.fillStyle = '#ff7d26';
    ctx.beginPath();
    ctx.moveTo(16, 4); ctx.lineTo(24, 20); ctx.lineTo(8, 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe57a';
    ctx.beginPath();
    ctx.moveTo(16, 9); ctx.lineTo(20, 20); ctx.lineTo(12, 20); ctx.closePath(); ctx.fill();
    return;
  }
  if (blk.key === 'WildFlower') {
    ctx.fillStyle = '#4e9b5c';
    ctx.fillRect(15, 14, 2, 14);
    ctx.fillRect(11, 19, 5, 2);
    ctx.fillRect(17, 17, 5, 2);
    ctx.fillStyle = '#7bf0dc';
    for (const [ox, oy] of [[16, 8], [12, 11], [20, 11], [14, 14], [18, 14]]) {
      ctx.beginPath(); ctx.arc(ox, oy, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff5aa';
    ctx.beginPath(); ctx.arc(16, 11, 2.2, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (blk.key === 'Sign') {
    ctx.fillStyle = '#8b6239';
    ctx.fillRect(14, 16, 4, 13);
    ctx.fillStyle = '#b98856';
    ctx.fillRect(4, 6, 24, 13);
    ctx.strokeStyle = '#3b2816';
    ctx.strokeRect(4.5, 6.5, 23, 12);
    ctx.fillStyle = '#4a321e';
    ctx.fillRect(8, 10, 16, 2);
    ctx.fillRect(8, 14, 12, 2);
    return;
  }
  if (blk.key === 'Bed') {
    ctx.fillStyle = '#7d5333';
    ctx.fillRect(3, 16, 26, 10);
    ctx.fillRect(3, 11, 4, 17);
    ctx.fillRect(25, 14, 4, 14);
    ctx.fillStyle = '#eef4f2';
    ctx.fillRect(7, 13, 7, 4);
    ctx.fillStyle = '#569c8e';
    ctx.fillRect(14, 13, 11, 6);
    return;
  }
  if (blk.key === 'Windmill') {
    ctx.fillStyle = '#74563b';
    ctx.fillRect(14, 15, 4, 14);
    ctx.fillStyle = '#e4decb';
    ctx.strokeStyle = '#5d4a3a';
    ctx.fillRect(14, 3, 4, 11);
    ctx.fillRect(14, 18, 4, 11);
    ctx.fillRect(3, 14, 11, 4);
    ctx.fillRect(18, 14, 11, 4);
    ctx.fillStyle = '#e0b868';
    ctx.beginPath(); ctx.arc(16, 16, 3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (blk.key === 'WarpPad' || blk.key === 'DimensionPortal') {
    const outer = blk.key === 'DimensionPortal' ? '#70e8ff' : '#a47dff';
    ctx.fillStyle = '#2d3240';
    ctx.fillRect(3, 21, 26, 7);
    ctx.strokeStyle = outer;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(16, 14, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#dffaff';
    ctx.beginPath();
    ctx.arc(16, 14, 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (shape === 'bamboo') {
    for (const bx of [10, 19]) {
      ctx.fillStyle = '#8b4d42';
      ctx.fillRect(bx - 1, 3, 5, 26);
      ctx.fillStyle = '#ad6456';
      ctx.fillRect(bx, 4, 2, 24);
      ctx.fillStyle = '#4e2720';
      ctx.fillRect(bx - 1, 10, 5, 2);
      ctx.fillRect(bx - 1, 19, 5, 2);
    }
    ctx.fillStyle = '#c46c5c';
    ctx.fillRect(4, 6, 6, 3);
    ctx.fillRect(23, 8, 6, 3);
    return;
  }
  if (shape === 'fence') {
    ctx.fillStyle = '#9c7143';
    ctx.fillRect(6, 5, 5, 22);
    ctx.fillRect(21, 5, 5, 22);
    ctx.fillStyle = '#b98b58';
    ctx.fillRect(4, 10, 24, 4);
    ctx.fillRect(4, 18, 24, 4);
    ctx.strokeStyle = '#3f2b17';
    ctx.strokeRect(6.5, 5.5, 4, 21);
    ctx.strokeRect(21.5, 5.5, 4, 21);
    return;
  }
  if (shape === 'door' || shape === 'trapdoor') {
    const isGate = blk.key === 'BeamGate';
    ctx.fillStyle = isGate ? '#3c546e' : '#9c6e44';
    ctx.fillRect(isGate ? 6 : 8, isGate ? 3 : 3, isGate ? 20 : 16, 26);
    ctx.strokeStyle = isGate ? '#7ce2ff' : '#3c2715';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(isGate ? 6.5 : 8.5, 3.5, isGate ? 19 : 15, 25);
    if (isGate) {
      ctx.fillStyle = '#8af0ff';
      ctx.fillRect(11, 6, 2, 20);
      ctx.fillRect(19, 6, 2, 20);
    } else {
      ctx.fillStyle = '#bfe8ee';
      ctx.fillRect(11, 6, 4, 6);
      ctx.fillRect(17, 6, 4, 6);
      ctx.fillStyle = '#f2cb58';
      ctx.fillRect(20, 16, 2, 3);
    }
    return;
  }
  if (shape === 'stairs') {
    drawIsoPrism(ctx, atlasCanvas, entryId, 9, 7);
    if (atlasCanvas) {
      drawAtlasSlice(ctx, atlasCanvas, blockTile(entryId, 2), 9, 4, 14, 8, 0);
      ctx.strokeStyle = 'rgba(10, 18, 22, 0.72)';
      ctx.strokeRect(9.5, 4.5, 13, 8);
    }
    return;
  }
  if (shape === 'slab') {
    drawIsoPrism(ctx, atlasCanvas, entryId, 9, 7);
    return;
  }
  if (shape === 'pillar' && atlasCanvas && blk.key !== 'Cauldron' && blk.key !== 'Chest') {
    drawAtlasSlice(ctx, atlasCanvas, blockTile(entryId, 0), 10, 3, 12, 26, 0.08);
    ctx.strokeStyle = 'rgba(10, 18, 22, 0.72)';
    ctx.strokeRect(10.5, 3.5, 11, 25);
    return;
  }

  if (drawIsoPrism(ctx, atlasCanvas, entryId, 3.5, 13)) return;
  ctx.fillStyle = '#7da39b';
  ctx.fillRect(6, 6, 20, 20);
}

function strokeOutlinedPoly(ctx, pts, fill, stroke = '#101b1d') {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawItemGlyph(ctx, it) {
  const c = it.color || '#d5e8a3';
  const dark = '#111b1e';
  const wood = '#8f6239';

  if (it.toolType === 'pickaxe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(22, 10); ctx.stroke();
    strokeOutlinedPoly(ctx, [[8, 6], [19, 5], [26, 12], [25, 22], [21, 14], [14, 9]], c, dark);
    return;
  }
  if (it.toolType === 'axe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(22, 10); ctx.stroke();
    strokeOutlinedPoly(ctx, [[13, 5], [23, 6], [26, 14], [18, 17], [14, 11]], c, dark);
    return;
  }
  if (it.toolType === 'shovel') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(19, 13); ctx.stroke();
    strokeOutlinedPoly(ctx, [[17, 7], [25, 5], [24, 14], [19, 16], [16, 12]], c, dark);
    return;
  }
  if (it.toolType === 'shears') {
    strokeOutlinedPoly(ctx, [[15, 14], [26, 6], [23, 14]], c, dark);
    strokeOutlinedPoly(ctx, [[17, 14], [25, 21], [19, 19]], c, dark);
    ctx.strokeStyle = '#cf7468'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(9, 13, 4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(12, 23, 4, 0, Math.PI * 2); ctx.stroke();
    return;
  }

  if (it.key === 'WoodSword' || it.key === 'IronSword' || it.key === 'StarSword') {
    strokeOutlinedPoly(ctx, [[11, 19], [25, 5], [27, 7], [13, 21]], c, dark);
    ctx.strokeStyle = '#d4b26b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8, 15); ctx.lineTo(17, 24); ctx.stroke();
    ctx.strokeStyle = wood;
    ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(11, 21); ctx.stroke();
    return;
  }
  if (it.key === 'StoneSpear' || it.key === 'StarSpear') {
    ctx.strokeStyle = wood; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(5, 27); ctx.lineTo(21, 11); ctx.stroke();
    strokeOutlinedPoly(ctx, [[18, 10], [27, 4], [22, 14]], c, dark);
    return;
  }
  if (it.key === 'RecurveBow') {
    ctx.strokeStyle = '#d9e3d8'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(9, 6); ctx.lineTo(24, 24); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(9, 6); ctx.quadraticCurveTo(25, 7, 24, 24); ctx.stroke();
    return;
  }
  if (it.key === 'Arrow') {
    ctx.strokeStyle = wood; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(24, 8); ctx.stroke();
    strokeOutlinedPoly(ctx, [[21, 7], [27, 5], [25, 11]], '#cfd8e0', dark);
    strokeOutlinedPoly(ctx, [[5, 24], [10, 21], [8, 27]], '#e6786a', dark);
    return;
  }
  if (it.key === 'ResonanceStaff') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 27); ctx.lineTo(20, 12); ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(23, 9, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
    return;
  }
  if (it.key === 'FlareOrb') {
    ctx.fillStyle = 'rgba(255, 224, 120, 0.35)';
    ctx.beginPath(); ctx.arc(16, 16, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(16, 16, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(14, 14, 2.2, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (it.cat === 'armor') {
    if (it.armorSlot === 'head') {
      strokeOutlinedPoly(ctx, [[7, 22], [7, 13], [11, 7], [21, 7], [25, 13], [25, 22], [21, 22], [20, 16], [12, 16], [11, 22]], c, dark);
    } else if (it.armorSlot === 'chest') {
      strokeOutlinedPoly(ctx, [[5, 9], [11, 6], [13, 10], [19, 10], [21, 6], [27, 9], [25, 16], [22, 15], [22, 26], [10, 26], [10, 15], [7, 16]], c, dark);
    } else if (it.armorSlot === 'legs') {
      strokeOutlinedPoly(ctx, [[7, 6], [25, 6], [24, 26], [18, 26], [16, 15], [14, 26], [8, 26]], c, dark);
    } else {
      strokeOutlinedPoly(ctx, [[5, 7], [12, 7], [12, 18], [17, 19], [17, 25], [4, 25]], c, dark);
      strokeOutlinedPoly(ctx, [[17, 9], [24, 9], [24, 19], [29, 20], [29, 25], [16, 25]], c, dark);
      ctx.fillStyle = '#20242a';
      ctx.fillRect(4, 23, 13, 3);
      ctx.fillRect(16, 23, 13, 3);
      ctx.fillStyle = '#ffffff60';
      ctx.fillRect(6, 8, 5, 2.5);
      ctx.fillRect(18, 10, 5, 2.5);
    }
    return;
  }

  if (it.cat === 'acc') {
    if (it.key === 'HorizonGlider') {
      strokeOutlinedPoly(ctx, [[2, 17], [16, 7], [30, 17], [22, 22], [16, 15], [10, 22]], c, dark);
    } else if (it.key === 'NightCrystalLens') {
      ctx.strokeStyle = '#586874'; ctx.lineWidth = 2.4;
      ctx.strokeRect(5, 11, 9, 9);
      ctx.strokeRect(18, 11, 9, 9);
      ctx.fillStyle = c; ctx.fillRect(6, 12, 7, 7); ctx.fillRect(19, 12, 7, 7);
      ctx.fillStyle = '#384650'; ctx.fillRect(14, 14, 4, 2);
    } else if (it.key === 'AquaTalisman') {
      ctx.strokeStyle = '#d4b66c'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(16, 10, 5, Math.PI, 0); ctx.stroke();
      strokeOutlinedPoly(ctx, [[16, 11], [23, 21], [16, 27], [9, 21]], c, dark);
    } else if (it.key === 'MagnetRing') {
      ctx.strokeStyle = '#d6b868'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(16, 18, 7, 0, Math.PI * 2); ctx.stroke();
      strokeOutlinedPoly(ctx, [[16, 5], [20, 9], [16, 13], [12, 9]], c, dark);
    } else {
      ctx.strokeStyle = '#d6c6a8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(18, 14); ctx.stroke();
      strokeOutlinedPoly(ctx, [[12, 10], [24, 5], [26, 16], [19, 14]], c, dark);
    }
    return;
  }

  if (it.cat === 'alchemy') {
    if (it.key === 'SeaBreezeSoup') {
      strokeOutlinedPoly(ctx, [[6, 16], [26, 16], [23, 25], [9, 25]], '#80644e', dark);
      ctx.fillStyle = c; ctx.fillRect(8, 14, 16, 4);
      ctx.strokeStyle = '#e8fafa'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(12, 11); ctx.lineTo(13, 6); ctx.moveTo(19, 11); ctx.lineTo(20, 6); ctx.stroke();
    } else {
      ctx.fillStyle = '#9a7048'; ctx.fillRect(13, 4, 6, 3);
      ctx.fillStyle = '#c8edf2'; ctx.fillRect(12, 7, 8, 4);
      ctx.beginPath(); ctx.arc(16, 20, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#b9e3ea66'; ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(16, 21, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = c; ctx.fill();
      ctx.fillStyle = '#ffffffaa'; ctx.fillRect(12, 17, 2, 4);
    }
    return;
  }

  if (it.cat === 'scroll' || it.key?.endsWith('GateKey')) {
    if (it.key?.endsWith('GateKey')) {
      ctx.strokeStyle = c; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(10, 12, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = c;
      ctx.fillRect(14, 11, 13, 3);
      ctx.fillRect(21, 14, 2, 5);
      ctx.fillRect(25, 14, 2, 4);
    } else {
      strokeOutlinedPoly(ctx, [[6, 8], [26, 6], [24, 24], [8, 26]], c, dark);
      ctx.fillStyle = '#c94c4c';
      ctx.beginPath(); ctx.arc(16, 16, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6c5838'; ctx.fillRect(10, 10, 11, 2); ctx.fillRect(10, 20, 10, 2);
    }
    return;
  }

  // Materials & food
  if (it.key === 'Stick') {
    ctx.strokeStyle = dark; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(25, 7); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(25, 7); ctx.stroke();
    return;
  }
  if (it.key?.endsWith('Ingot')) {
    strokeOutlinedPoly(ctx, [[5, 18], [13, 10], [27, 10], [27, 16], [19, 24], [5, 24]], c, dark);
    ctx.fillStyle = '#ffffff70'; ctx.fillRect(13, 12, 10, 2);
    return;
  }
  if (it.key === 'Diamond' || it.key === 'AstraliteGem') {
    strokeOutlinedPoly(ctx, [[10, 8], [22, 8], [27, 15], [16, 27], [5, 15]], c, dark);
    ctx.fillStyle = '#ffffff88'; ctx.fillRect(11, 10, 5, 3);
    return;
  }
  if (it.key === 'CrystalShard' || it.key === 'StarEssence') {
    strokeOutlinedPoly(ctx, [[16, 4], [22, 17], [16, 27], [10, 17]], c, dark);
    strokeOutlinedPoly(ctx, [[8, 12], [13, 17], [9, 25], [5, 20]], c, dark);
    return;
  }
  if (it.key === 'GlassBottle') {
    ctx.fillStyle = '#9a7048'; ctx.fillRect(13, 5, 6, 3);
    strokeOutlinedPoly(ctx, [[13, 8], [19, 8], [24, 17], [22, 26], [10, 26], [8, 17]], '#bfeaf2aa', dark);
    ctx.fillStyle = '#ffffff88'; ctx.fillRect(11, 16, 2, 7);
    return;
  }
  if (it.key === 'RawFish' || it.key === 'CookedFish') {
    strokeOutlinedPoly(ctx, [[4, 11], [10, 15], [20, 9], [28, 16], [20, 23], [10, 17], [4, 21]], c, dark);
    ctx.fillStyle = '#142024'; ctx.fillRect(22, 14, 2, 2);
    return;
  }
  if (it.key === 'AncientKeyShard') {
    ctx.strokeStyle = c; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(10, 12, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = c;
    ctx.fillRect(14, 11, 12, 3);
    ctx.fillRect(20, 14, 2, 5);
    return;
  }

  // Coal / Charcoal / Fiber / Leather / Brick default faceted icon
  strokeOutlinedPoly(ctx, [[8, 10], [20, 7], [26, 15], [22, 24], [9, 24], [6, 17]], c, dark);
  ctx.fillStyle = '#ffffff40'; ctx.fillRect(10, 10, 8, 2);
}

export function createIconFactory() {
  const cache = new Map();

  function renderToCache(entryId, atlasCanvas) {
    const off = document.createElement('canvas');
    off.width = off.height = 32;
    const ctx = off.getContext('2d');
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
    out.width = out.height = 32;
    out.style.width = `${size}px`;
    out.style.height = `${size}px`;
    out.getContext('2d').drawImage(src, 0, 0);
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

  function show(targetEl, entryId, slot = null, lang = 'zh-Hant', displayName = '', cx = 0, cy = 0) {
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
    if (info.desc) {
      const desc = document.createElement('div');
      desc.className = 'tt-desc';
      desc.textContent = info.desc;
      el.append(desc);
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
