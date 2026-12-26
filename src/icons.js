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
  if (blk.key === 'Rail' || blk.key === 'PoweredRail') {
    ctx.fillStyle = '#6c4d32';
    for (const ty of [7, 13, 19, 25]) ctx.fillRect(5, ty, 22, 3);
    ctx.fillStyle = blk.key === 'PoweredRail' ? '#f0c44e' : '#c0ccd6';
    ctx.fillRect(8, 3, 3.5, 26);
    ctx.fillRect(20.5, 3, 3.5, 26);
    if (blk.key === 'PoweredRail') {
      ctx.fillStyle = '#7cf6e8';
      ctx.fillRect(14.5, 3, 3, 26);
    }
    return;
  }
  if (blk.key === 'HopperChute') {
    strokeOutlinedPoly(ctx, [[4, 6], [28, 6], [22, 17], [10, 17]], '#5c6670', '#162028');
    strokeOutlinedPoly(ctx, [[11, 17], [21, 17], [19, 27], [13, 27]], '#4a525c', '#162028');
    ctx.fillStyle = '#20262e';
    ctx.fillRect(8, 7, 16, 4);
    return;
  }
  if (blk.key === 'PressurePlate') {
    strokeOutlinedPoly(ctx, [[4, 20], [10, 15], [28, 15], [22, 20]], '#7f929e', '#142028');
    ctx.fillStyle = '#60d6dc';
    ctx.fillRect(9, 17, 14, 2);
    ctx.fillStyle = '#4e5d68';
    ctx.fillRect(4, 20, 18, 4);
    return;
  }
  if (blk.key === 'TimerRelay') {
    strokeOutlinedPoly(ctx, [[3, 17], [29, 17], [25, 25], [7, 25]], '#4d6074', '#142028');
    ctx.fillStyle = '#78f2e0';
    for (const px of [9, 14, 19, 23]) ctx.fillRect(px, 14, 2.5, 4);
    return;
  }
  if (blk.key === 'SoundSensor') {
    ctx.fillStyle = '#2a3d56';
    ctx.fillRect(6, 17, 20, 9);
    ctx.strokeStyle = '#7cf2ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(16, 14, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(16, 14, 4.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = '#a8f8ff';
    ctx.beginPath(); ctx.arc(16, 15, 2.5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (blk.key === 'PistonDoor') {
    ctx.fillStyle = '#38414e';
    ctx.fillRect(6, 3, 20, 26);
    ctx.strokeStyle = '#181f28'; ctx.lineWidth = 1.6;
    ctx.strokeRect(6.5, 3.5, 19, 25);
    ctx.fillStyle = '#6d7b8c';
    ctx.fillRect(6, 7, 20, 3);
    ctx.fillRect(6, 22, 20, 3);
    ctx.fillStyle = '#f0ba48';
    ctx.fillRect(13, 13, 6, 6);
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

const STAR_STEEL_KEYS = new Set([
  'StarSteelIngot', 'StarPickaxe', 'StarAxe', 'StarShovel',
  'StarSword', 'StarSpear', 'StarCrown', 'StarArmor', 'StarGreaves', 'StarBoots',
]);
const DIAMOND_KEYS = new Set([
  'Diamond', 'DiamondPickaxe', 'DiamondAxe', 'DiamondShovel',
  'DiamondSword', 'DiamondHelm', 'DiamondChest', 'DiamondGreaves', 'DiamondBoots',
]);

function drawGoldStarCrest(ctx, cx, cy, r = 4.2) {
  const ir = r * 0.36;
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
  ctx.fillStyle = '#ffd86b';
  ctx.fill();
  ctx.strokeStyle = '#6f4e12';
  ctx.lineWidth = 0.9;
  ctx.stroke();
}

function drawPrismGlints(ctx, x, y) {
  ctx.fillStyle = '#e8ffff';
  ctx.fillRect(x, y, 3, 2);
  ctx.fillRect(x + 2, y - 2, 2, 2);
}

function drawItemGlyph(ctx, it) {
  const c = it.color || '#d5e8a3';
  const isStar = STAR_STEEL_KEYS.has(it.key);
  const isDia = DIAMOND_KEYS.has(it.key);
  const dark = isDia ? '#1698b4' : isStar ? '#162448' : '#111b1e';
  const wood = isStar ? '#5a4a78' : '#8f6239';

  if (it.toolType === 'pickaxe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(22, 10); ctx.stroke();
    strokeOutlinedPoly(ctx, [[8, 6], [19, 5], [26, 12], [25, 22], [21, 14], [14, 9]], c, dark);
    if (isDia) drawPrismGlints(ctx, 18, 8);
    if (isStar) drawGoldStarCrest(ctx, 21, 11, 3.8);
    return;
  }
  if (it.toolType === 'axe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(22, 10); ctx.stroke();
    strokeOutlinedPoly(ctx, [[13, 5], [23, 6], [26, 14], [18, 17], [14, 11]], c, dark);
    if (isDia) drawPrismGlints(ctx, 19, 8);
    if (isStar) drawGoldStarCrest(ctx, 21, 11, 3.6);
    return;
  }
  if (it.toolType === 'shovel') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 25); ctx.lineTo(19, 13); ctx.stroke();
    strokeOutlinedPoly(ctx, [[17, 7], [25, 5], [24, 14], [19, 16], [16, 12]], c, dark);
    if (isDia) drawPrismGlints(ctx, 20, 8);
    if (isStar) drawGoldStarCrest(ctx, 21, 10, 3.4);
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
  if (it.toolType === 'rod') {
    const isStarRod = it.key === 'StarlightFishingRod';
    ctx.strokeStyle = isStarRod ? '#7ef8ff' : '#d8e4e8'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(25, 6); ctx.lineTo(25, 22); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(6, 26); ctx.quadraticCurveTo(16, 10, 25, 6); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(6, 26); ctx.quadraticCurveTo(16, 10, 25, 6); ctx.stroke();
    ctx.fillStyle = isStarRod ? '#ffd86b' : '#b8c4ce';
    ctx.beginPath(); ctx.arc(11, 21, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5c4a';
    ctx.beginPath(); ctx.arc(25, 23, 2.8, 0, Math.PI * 2); ctx.fill();
    if (isStarRod) drawGoldStarCrest(ctx, 25, 6, 3.2);
    return;
  }

  if (it.key === 'WoodSword' || it.key === 'IronSword' || it.key === 'DiamondSword' || it.key === 'StarSword') {
    if (isStar) {
      strokeOutlinedPoly(ctx, [[10, 18], [26, 4], [28, 7], [14, 22]], c, dark);
      ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(7, 14); ctx.lineTo(18, 25); ctx.stroke();
      ctx.strokeStyle = wood;
      ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(11, 21); ctx.stroke();
      drawGoldStarCrest(ctx, 13, 19, 3.6);
    } else {
      strokeOutlinedPoly(ctx, [[11, 19], [25, 5], [27, 7], [13, 21]], c, dark);
      if (isDia) drawPrismGlints(ctx, 19, 10);
      ctx.strokeStyle = isDia ? '#1698b4' : '#d4b26b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(8, 15); ctx.lineTo(17, 24); ctx.stroke();
      ctx.strokeStyle = wood;
      ctx.beginPath(); ctx.moveTo(6, 26); ctx.lineTo(11, 21); ctx.stroke();
    }
    return;
  }
  if (it.key === 'StoneSpear' || it.key === 'StarSpear') {
    ctx.strokeStyle = wood; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(5, 27); ctx.lineTo(21, 11); ctx.stroke();
    strokeOutlinedPoly(ctx, [[18, 10], [27, 4], [22, 14]], c, dark);
    if (isStar) drawGoldStarCrest(ctx, 20, 12, 3.6);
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
  if (it.key === 'ResonanceStaff' || it.key === 'NatureStaff') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, 27); ctx.lineTo(20, 12); ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(23, 9, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
    return;
  }
  if (it.key === 'FlareOrb' || it.key === 'FrostCrystalOrb') {
    ctx.fillStyle = it.key === 'FrostCrystalOrb' ? 'rgba(158, 242, 255, 0.35)' : 'rgba(255, 224, 120, 0.35)';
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
      if (isDia) drawPrismGlints(ctx, 13, 9);
      if (isStar) drawGoldStarCrest(ctx, 16, 11, 3.8);
    } else if (it.armorSlot === 'chest') {
      strokeOutlinedPoly(ctx, [[5, 9], [11, 6], [13, 10], [19, 10], [21, 6], [27, 9], [25, 16], [22, 15], [22, 26], [10, 26], [10, 15], [7, 16]], c, dark);
      if (isDia) {
        drawPrismGlints(ctx, 12, 14);
        ctx.fillStyle = '#e8ffff'; ctx.fillRect(15, 18, 2, 5);
      }
      if (isStar) {
        ctx.fillStyle = '#ffd86b';
        ctx.fillRect(10, 23, 12, 2);
        drawGoldStarCrest(ctx, 16, 17, 4.2);
      }
    } else if (it.armorSlot === 'legs') {
      strokeOutlinedPoly(ctx, [[7, 6], [25, 6], [24, 26], [18, 26], [16, 15], [14, 26], [8, 26]], c, dark);
      if (isDia) drawPrismGlints(ctx, 10, 9);
      if (isStar) {
        ctx.fillStyle = '#ffd86b';
        ctx.fillRect(8, 7, 16, 2.2);
        drawGoldStarCrest(ctx, 16, 11, 3.2);
      }
    } else {
      strokeOutlinedPoly(ctx, [[5, 7], [12, 7], [12, 18], [17, 19], [17, 25], [4, 25]], c, dark);
      strokeOutlinedPoly(ctx, [[17, 9], [24, 9], [24, 19], [29, 20], [29, 25], [16, 25]], c, dark);
      ctx.fillStyle = '#20242a';
      ctx.fillRect(4, 23, 13, 3);
      ctx.fillRect(16, 23, 13, 3);
      ctx.fillStyle = isStar ? '#ffd86b' : isDia ? '#e8ffff' : '#ffffff60';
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
    } else if (it.key === 'AquaTalisman' || it.key === 'TidecallerCharm') {
      ctx.strokeStyle = it.key === 'TidecallerCharm' ? '#ffd86b' : '#d4b66c'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(16, 10, 5, Math.PI, 0); ctx.stroke();
      strokeOutlinedPoly(ctx, [[16, 11], [23, 21], [16, 27], [9, 21]], c, dark);
      if (it.key === 'TidecallerCharm') drawGoldStarCrest(ctx, 16, 20, 3.6);
    } else if (it.key === 'MagnetRing') {
      ctx.strokeStyle = '#d6b868'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(16, 18, 7, 0, Math.PI * 2); ctx.stroke();
      strokeOutlinedPoly(ctx, [[16, 5], [20, 9], [16, 13], [12, 9]], c, dark);
    } else if (it.key === 'StarlightLantern') {
      ctx.fillStyle = 'rgba(255, 223, 120, 0.25)';
      ctx.beginPath(); ctx.arc(16, 17, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8a648'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(16, 7, 3.5, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#5a4326';
      ctx.fillRect(10, 9, 12, 3);
      ctx.fillRect(9, 24, 14, 3);
      ctx.strokeStyle = '#4c381f'; ctx.lineWidth = 1.8;
      ctx.strokeRect(10, 11, 12, 14);
      ctx.fillStyle = c;
      ctx.fillRect(12, 12, 8, 11);
      drawGoldStarCrest(ctx, 16, 17.5, 3.6);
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
    } else if (it.key === 'SeafoodPlatter') {
      strokeOutlinedPoly(ctx, [[3, 18], [29, 18], [25, 26], [7, 26]], '#e6eef2', dark);
      strokeOutlinedPoly(ctx, [[6, 17], [13, 11], [20, 15], [13, 21]], '#f59862', dark);
      strokeOutlinedPoly(ctx, [[14, 14], [22, 10], [26, 16], [19, 20]], '#62e8dc', dark);
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(16, 11, 2.5, 0, Math.PI * 2); ctx.fill();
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
    } else if (it.key === 'AncientAmphora') {
      ctx.strokeStyle = dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(9, 14, 4, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(23, 14, 4, 0, Math.PI * 2); ctx.stroke();
      strokeOutlinedPoly(ctx, [[12, 6], [20, 6], [19, 11], [24, 18], [21, 27], [11, 27], [8, 18], [13, 11]], c, dark);
      ctx.fillStyle = '#ffd86b'; ctx.fillRect(11, 17, 10, 2.5);
      ctx.fillRect(12, 5, 8, 2.5);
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
    ctx.fillStyle = isStar ? '#b4c6e8' : '#ffffff70'; ctx.fillRect(13, 12, 10, 2);
    if (isStar) drawGoldStarCrest(ctx, 16, 18, 3.8);
    return;
  }
  if (it.key === 'Diamond' || it.key === 'AstraliteGem') {
    strokeOutlinedPoly(ctx, [[10, 8], [22, 8], [27, 15], [16, 27], [5, 15]], c, dark);
    ctx.fillStyle = '#e8ffff'; ctx.fillRect(10, 10, 6, 3);
    ctx.fillStyle = '#ffffff99'; ctx.fillRect(13, 14, 3, 7);
    return;
  }
  if (it.key === 'CrystalShard' || it.key === 'StarEssence' || it.key === 'AncientRelicShard') {
    strokeOutlinedPoly(ctx, [[16, 4], [22, 17], [16, 27], [10, 17]], c, dark);
    strokeOutlinedPoly(ctx, [[8, 12], [13, 17], [9, 25], [5, 20]], c, dark);
    if (it.key === 'AncientRelicShard') drawGoldStarCrest(ctx, 16, 15, 3.2);
    return;
  }
  if (it.key === 'GlassBottle') {
    ctx.fillStyle = '#9a7048'; ctx.fillRect(13, 5, 6, 3);
    strokeOutlinedPoly(ctx, [[13, 8], [19, 8], [24, 17], [22, 26], [10, 26], [8, 17]], '#bfeaf2aa', dark);
    ctx.fillStyle = '#ffffff88'; ctx.fillRect(11, 16, 2, 7);
    return;
  }
  if (it.key === 'GlowBait') {
    ctx.fillStyle = 'rgba(123, 248, 224, 0.35)';
    ctx.beginPath(); ctx.arc(16, 17, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(16, 17, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(16, 9, 3, Math.PI, 0); ctx.stroke();
    return;
  }
  if (it.key === 'SunkenPearl') {
    ctx.beginPath(); ctx.arc(16, 16, 9, 0, Math.PI * 2);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = '#5c7896'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(13, 13, 3, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (it.key === 'SunkenCrownShard') {
    strokeOutlinedPoly(ctx, [[5, 22], [7, 10], [12, 16], [16, 7], [20, 16], [25, 10], [27, 22]], c, dark);
    ctx.fillStyle = '#4ee6f8'; ctx.beginPath(); ctx.arc(16, 19, 2.5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (it.key === 'RawFish' || it.key === 'CookedFish' || (it.id >= 1147 && it.id <= 1160)) {
    if (it.key === 'MoonJellyfish') {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(16, 13, 8, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.strokeStyle = '#e8e2ff'; ctx.lineWidth = 1.6;
      for (const tx of [11, 16, 21]) {
        ctx.beginPath(); ctx.moveTo(tx, 14); ctx.quadraticCurveTo(tx + 2, 20, tx - 1, 26); ctx.stroke();
      }
      return;
    }
    if (it.key === 'StarNautilus') {
      ctx.beginPath(); ctx.arc(16, 16, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = c; ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.strokeStyle = '#fff5c8'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(17, 16, 5, 0, Math.PI * 1.6); ctx.stroke();
      ctx.fillStyle = '#ffd86b'; ctx.beginPath(); ctx.arc(16, 16, 2.2, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (it.key === 'ReefSeahorse') {
      strokeOutlinedPoly(ctx, [[12, 8], [19, 7], [24, 11], [19, 13], [20, 20], [16, 26], [11, 24], [14, 18], [11, 13]], c, dark);
      ctx.fillStyle = '#142024'; ctx.fillRect(16, 9, 2, 2);
      return;
    }
    strokeOutlinedPoly(ctx, [[4, 11], [10, 15], [20, 9], [28, 16], [20, 23], [10, 17], [4, 21]], c, dark);
    if (it.key === 'AstralKoi' || it.key === 'AbyssalOarfish' || it.key === 'HaloAngelfish' || it.key === 'MagmaCoelacanth') {
      drawGoldStarCrest(ctx, 16, 15, 2.8);
    }
    ctx.fillStyle = '#142024'; ctx.fillRect(22, 14, 2, 2);
    return;
  }
  if (it.key === 'RawPoultry' || it.key === 'RoastedPoultry') {
    ctx.strokeStyle = '#efe5d0'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(6, 25); ctx.lineTo(14, 17); ctx.stroke();
    strokeOutlinedPoly(ctx, [[11, 16], [17, 7], [25, 9], [26, 17], [17, 22]], c, dark);
    ctx.fillStyle = '#ffffff55'; ctx.fillRect(18, 10, 4, 2);
    return;
  }
  if (it.key === 'RawCamelMeat' || it.key === 'SpicedRoast' || it.key === 'Venison' || it.key === 'CookedVenison') {
    strokeOutlinedPoly(ctx, [[6, 14], [12, 8], [25, 10], [26, 20], [17, 25], [6, 22]], c, dark);
    ctx.fillStyle = it.key.startsWith('Raw') || it.key === 'Venison' ? '#f0d8d4' : '#ffd27d';
    ctx.fillRect(11, 13, 9, 2.5);
    ctx.fillRect(14, 18, 6, 2);
    return;
  }
  if (it.key === 'RawFrogLegs' || it.key === 'GrilledFrogLegs') {
    strokeOutlinedPoly(ctx, [[6, 11], [14, 8], [15, 18], [9, 25], [5, 22]], c, dark);
    strokeOutlinedPoly(ctx, [[16, 11], [24, 8], [26, 18], [20, 25], [16, 22]], c, dark);
    return;
  }
  if (it.key === 'HeartyStew') {
    strokeOutlinedPoly(ctx, [[5, 16], [27, 16], [23, 26], [9, 26]], '#7c5336', dark);
    ctx.fillStyle = c; ctx.fillRect(7, 13, 18, 4);
    ctx.fillStyle = '#9a70d8'; ctx.fillRect(11, 11, 4, 3);
    ctx.fillStyle = '#f2c672'; ctx.fillRect(17, 12, 4, 3);
    return;
  }
  if (it.key === 'BlossomTart') {
    strokeOutlinedPoly(ctx, [[5, 16], [16, 9], [27, 16], [23, 25], [9, 25]], '#d6a45c', dark);
    ctx.fillStyle = c; ctx.fillRect(9, 14, 14, 5);
    ctx.fillStyle = '#7bf0dc'; ctx.fillRect(14, 12, 4, 3);
    return;
  }
  if (it.key === 'GlowfishSkewer') {
    ctx.strokeStyle = wood; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(5, 27); ctx.lineTo(27, 5); ctx.stroke();
    strokeOutlinedPoly(ctx, [[9, 17], [15, 12], [20, 17], [14, 22]], '#e2a266', dark);
    strokeOutlinedPoly(ctx, [[17, 9], [22, 6], [25, 11], [20, 14]], c, dark);
    return;
  }
  if (it.key === 'StarCoin') {
    ctx.beginPath(); ctx.arc(16, 16, 10, 0, Math.PI * 2);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = '#9e7012'; ctx.lineWidth = 1.8; ctx.stroke();
    drawGoldStarCrest(ctx, 16, 16, 5.2);
    return;
  }
  if (it.key === 'ContractSeal') {
    strokeOutlinedPoly(ctx, [[7, 6], [25, 6], [25, 26], [16, 22], [7, 26]], c, dark);
    ctx.beginPath(); ctx.arc(16, 15, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#c44646'; ctx.fill();
    return;
  }
  if (it.toolType === 'hoe') {
    ctx.strokeStyle = wood; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(8, 26); ctx.lineTo(22, 10); ctx.stroke();
    strokeOutlinedPoly(ctx, [[12, 6], [25, 7], [24, 12], [17, 11], [15, 13]], c, dark);
    return;
  }
  if (it.key === 'WateringCan') {
    strokeOutlinedPoly(ctx, [[8, 12], [20, 12], [20, 25], [8, 25]], c, dark);
    ctx.strokeStyle = dark; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(20, 16); ctx.lineTo(27, 11); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, 11, 5, Math.PI, 0); ctx.stroke();
    return;
  }
  if (it.key === 'WoodenSailboat') {
    strokeOutlinedPoly(ctx, [[4, 19], [28, 19], [24, 26], [8, 26]], wood, dark);
    ctx.fillStyle = wood; ctx.fillRect(15, 7, 2.5, 12);
    strokeOutlinedPoly(ctx, [[17, 8], [26, 14], [17, 17]], '#f5f0e2', dark);
    return;
  }
  if (it.key === 'Minecart' || it.key === 'CargoMinecart') {
    if (it.key === 'CargoMinecart') {
      strokeOutlinedPoly(ctx, [[8, 6], [24, 6], [24, 15], [8, 15]], '#b88346', dark);
      ctx.fillStyle = '#e0be6e'; ctx.fillRect(14, 10, 4, 3);
    }
    strokeOutlinedPoly(ctx, [[4, 13], [28, 13], [25, 23], [7, 23]], '#8f9ba6', dark);
    ctx.fillStyle = '#5c6670'; ctx.fillRect(7, 15, 18, 3);
    ctx.fillStyle = '#252c34';
    ctx.beginPath(); ctx.arc(10, 25, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(22, 25, 3.5, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (it.key === 'ResonanceSkyship') {
    strokeOutlinedPoly(ctx, [[7, 6], [25, 6], [27, 12], [25, 17], [7, 17], [5, 12]], '#e0eaf0', dark);
    strokeOutlinedPoly(ctx, [[10, 20], [22, 20], [20, 26], [12, 26]], wood, dark);
    ctx.fillStyle = c; ctx.fillRect(14, 21, 4, 4);
    return;
  }
  if (it.key === 'EnchantedBook') {
    strokeOutlinedPoly(ctx, [[7, 6], [24, 6], [26, 9], [26, 26], [9, 26], [7, 23]], '#6a38a8', dark);
    ctx.fillStyle = '#f2e8d2'; ctx.fillRect(10, 9, 13, 14);
    ctx.fillStyle = '#7bf8ff'; ctx.fillRect(13, 13, 7, 2.5); ctx.fillRect(13, 17, 5, 2.5);
    return;
  }
  if (it.key === 'LapisCrystal') {
    strokeOutlinedPoly(ctx, [[16, 4], [25, 13], [21, 26], [11, 26], [7, 13]], '#3b6ef6', '#162b66');
    ctx.fillStyle = '#8cb4ff'; ctx.fillRect(14, 10, 4, 6);
    return;
  }
  if (it.seedCrop || it.key === 'GoldenWheat' || it.key === 'GlowTeaLeaf' || it.key === 'FeedTroughMix') {
    ctx.fillStyle = c;
    for (const [ox, oy] of [[10, 14], [18, 12], [14, 20], [21, 21], [9, 21]]) {
      ctx.beginPath(); ctx.ellipse(ox, oy, 3.6, 5, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 1; ctx.stroke();
    }
    return;
  }
  if (it.key === 'StyleScroll') {
    strokeOutlinedPoly(ctx, [[6, 9], [26, 7], [24, 23], [8, 25]], c, dark);
    ctx.fillStyle = '#ffd86b'; ctx.fillRect(10, 13, 12, 3);
    ctx.fillStyle = '#7ef0d4'; ctx.fillRect(11, 18, 10, 2);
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
