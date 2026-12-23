// 2D 俯視小地圖與路標標記繪製（純 Canvas 2D，支援 node 無 DOM 匯入與 null canvas 防護）。
import { SIZE, HEIGHT, SEA, B, chunkCoord, key, index } from './constants.js';
import { BLOCKS, blockTile } from './blocks.js';
import { DEFAULT_TILES_RGB } from './pack.js';
import { getDimension } from './dimensions.js';
import { waypointBearing } from './waypoints.js';

const DEFAULT_MAP_SIZE = 128;
const SCAN_BLOCKS = 64;
const DEFAULT_THROTTLE_MS = 200;

export const MAP_ZOOM_SPANS = Object.freeze([48, 64, 96, 128, 192, 256]);
export const CORNER_MAP_MODES = Object.freeze(['normal', 'large', 'wide', 'hidden']);

const MAP_RGB_OVERRIDES = Object.freeze({
  [B.Air]: Object.freeze([22, 30, 36]),    // 空氣／背景底色
  [B.Water]: Object.freeze([42, 132, 222]), // 鮮明海洋藍
});

const BLOCK_MAP_RGB = Object.freeze(
  Array.from({ length: BLOCKS.length }, (_, id) => {
    if (MAP_RGB_OVERRIDES[id]) return MAP_RGB_OVERRIDES[id];
    const rgb = DEFAULT_TILES_RGB[blockTile(id, 2)] ?? [128, 128, 128];
    return Object.freeze([rgb[0], rgb[1], rgb[2]]);
  }),
);

const clampByte = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/**
 * 依方塊 ID 回傳俯視小地圖顏色 `[r, g, b]`（0..255）。
 */
export function blockMapColor(blockId) {
  const id = Number.isInteger(blockId) && blockId >= 0 && blockId < BLOCKS.length ? blockId : 0;
  const rgb = BLOCK_MAP_RGB[id] ?? BLOCK_MAP_RGB[0];
  return [rgb[0], rgb[1], rgb[2]];
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function findColumnSample(readBlock, startY) {
  const top = Math.min(HEIGHT - 1, startY);
  const scanSlice = startY < HEIGHT - 1;
  let seenAir = !scanSlice;
  for (let y = top; y >= 0; y--) {
    const b = readBlock(y);
    if (b === B.Air) {
      seenAir = true;
      continue;
    }
    if (!seenAir) continue;
    let waterDepth = 0;
    if (b === B.Water) {
      for (let wy = y - 1; wy >= 0 && waterDepth < 24; wy--) {
        if (readBlock(wy) !== B.Water) break;
        waterDepth++;
      }
    }
    return { block: b, y, waterDepth };
  }
  if (scanSlice) {
    const midY = Math.min(top, 64);
    const midB = readBlock(midY);
    if (midB !== B.Air) return { block: midB, y: midY, waterDepth: 0 };
  }
  return { block: B.Air, y: 0, waterDepth: 0 };
}

function sampleColumn(world, wx, wz, chunkCache, startY = HEIGHT - 1) {
  const cx = chunkCoord(wx);
  const cz = chunkCoord(wz);
  const ck = key(cx, cz);

  if (world && world.chunks && typeof world.chunks.get === 'function') {
    let chunk = chunkCache.get(ck);
    if (chunk === undefined) {
      chunk = world.chunks.get(ck) ?? null;
      chunkCache.set(ck, chunk);
    }
    if (!chunk || !chunk.blocks) return null;
    const lx = wx - cx * SIZE;
    const lz = wz - cz * SIZE;
    const blocks = chunk.blocks;
    return findColumnSample((y) => blocks[index(lx, y, lz)], startY);
  }

  if (world && typeof world.get === 'function') {
    return findColumnSample((y) => world.get(wx, y, wz), startY);
  }

  return null;
}

/**
 * 128×128 俯視小地圖渲染器（含 200 ms 節流、高程明暗、路標邊緣夾限與玩家方向箭頭）。
 */
export class Minimap {
  constructor(canvas, throttleMs = DEFAULT_THROTTLE_MS) {
    this.canvas = canvas ?? null;
    this.ctx = this.canvas && typeof this.canvas.getContext === 'function'
      ? this.canvas.getContext('2d')
      : null;
    this.throttleMs = Number.isFinite(throttleMs) && throttleMs >= 0 ? throttleMs : DEFAULT_THROTTLE_MS;
    this._lastRender = -Infinity;
    this._img = null;
    this._heights = new Int16Array(SCAN_BLOCKS * SCAN_BLOCKS);
  }

  reset() {
    this._lastRender = -Infinity;
  }

  render(world, player, waypoints = [], force = false, overlayOpts = null) {
    if (!this.canvas || !this.ctx) return false;
    const now = nowMs();
    if (!force && now - this._lastRender < this.throttleMs) return false;
    this._lastRender = now;

    const ctx = this.ctx;
    const w = Math.max(16, Number(this.canvas.width) || DEFAULT_MAP_SIZE);
    const h = Math.max(16, Number(this.canvas.height) || DEFAULT_MAP_SIZE);
    const pos = player?.pos ?? player;
    const px = Number.isFinite(pos?.x) ? pos.x : 0;
    const pz = Number.isFinite(pos?.z) ? pos.z : 0;
    const yaw = Number.isFinite(player?.yaw) ? player.yaw : 0;

    const activeDim = world?.activeDim || 'overworld';
    const scanBlocks = Math.max(32, Math.min(256, Math.round(Number(overlayOpts?.scanBlocks) || SCAN_BLOCKS)));
    const centerX = Number.isFinite(overlayOpts?.centerX) ? overlayOpts.centerX : px;
    const centerZ = Number.isFinite(overlayOpts?.centerZ) ? overlayOpts.centerZ : pz;
    const showLabels = Boolean(overlayOpts?.showLabels);
    const neededCells = scanBlocks * scanBlocks;
    if (this._heights.length < neededCells) this._heights = new Int16Array(neededCells);

    const visibleWps = Array.isArray(waypoints)
      ? waypoints.filter(wp => !wp?.dim || wp.dim === activeDim)
      : [];
    this._drawTerrain(ctx, w, h, world, centerX, centerZ, scanBlocks);
    if (showLabels) this._drawChunkGridAndCompass(ctx, w, h, centerX, centerZ, scanBlocks);
    else this._drawNorthBadge(ctx, w);
    this._drawWaypoints(ctx, w, h, centerX, centerZ, yaw, visibleWps, scanBlocks, showLabels);
    if (overlayOpts) {
      this._drawOverlayMarkers(ctx, w, h, centerX, centerZ, yaw, activeDim, overlayOpts, scanBlocks, showLabels);
    }
    const scaleX = w / scanBlocks;
    const scaleY = h / scanBlocks;
    const pDrawX = Math.max(7, Math.min(w - 7, w / 2 + (px - centerX) * scaleX));
    const pDrawY = Math.max(7, Math.min(h - 7, h / 2 + (pz - centerZ) * scaleY));
    this._drawPlayerArrow(ctx, pDrawX, pDrawY, yaw);
    return true;
  }

  _drawTerrain(ctx, w, h, world, centerX, centerZ, scanBlocks = SCAN_BLOCKS) {
    const canImageData = typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function';
    if (!canImageData) {
      if (typeof ctx.fillRect === 'function') {
        ctx.fillStyle = '#152b27';
        ctx.fillRect(0, 0, w, h);
      }
      return;
    }

    if (!this._img || this._img.width !== w || this._img.height !== h) {
      this._img = ctx.createImageData(w, h);
    }
    const data = this._img.data;
    const halfScan = scanBlocks / 2;
    const baseX = Math.floor(centerX - halfScan);
    const baseZ = Math.floor(centerZ - halfScan);
    const chunkCache = new Map();
    const heights = this._heights;
    const scaleX = w / scanBlocks;
    const scaleY = h / scanBlocks;

    const startY = getDimension(world?.activeDim).minimapStartY ?? (HEIGHT - 1);
    for (let gz = 0; gz < scanBlocks; gz++) {
      const wz = baseZ + gz;
      const py0 = Math.floor(gz * scaleY);
      const py1 = Math.floor((gz + 1) * scaleY);
      for (let gx = 0; gx < scanBlocks; gx++) {
        const wx = baseX + gx;
        const cellIdx = gz * scanBlocks + gx;
        const sample = sampleColumn(world, wx, wz, chunkCache, startY);
        let r, g, b;
        if (!sample) {
          heights[cellIdx] = -1;
          const checker = (gx + gz) & 1 ? 26 : 20;
          r = checker;
          g = checker + 8;
          b = checker + 10;
        } else {
          heights[cellIdx] = sample.y;
          const base = BLOCK_MAP_RGB[sample.block] ?? BLOCK_MAP_RGB[0];
          let shade = 1;
          if (sample.block === B.Water) {
            // 水深著色：淺灘偏亮藍、深海較沉穩（以 SEA=64 周邊 24 格水深對比）
            shade = 1.14 - Math.min(24, sample.waterDepth) * 0.015;
          } else {
            const elev = Math.max(-0.20, Math.min(0.24, (sample.y - (SEA + 4)) * 0.0042));
            let slope = 0;
            if (gx > 0 && gz > 0) {
              const nh = heights[cellIdx - 1];
              const wh = heights[cellIdx - scanBlocks];
              if (nh >= 0 && wh >= 0) {
                const diff = (sample.y - nh) + (sample.y - wh);
                slope = Math.max(-0.14, Math.min(0.14, diff * 0.032));
              }
            }
            shade = 1 + elev + slope;
          }
          r = clampByte(base[0] * shade);
          g = clampByte(base[1] * shade);
          b = clampByte(base[2] * shade);
        }

        const px0 = Math.floor(gx * scaleX);
        const px1 = Math.floor((gx + 1) * scaleX);
        for (let py = py0; py < py1; py++) {
          let row = (py * w + px0) * 4;
          for (let pxPix = px0; pxPix < px1; pxPix++) {
            data[row] = r;
            data[row + 1] = g;
            data[row + 2] = b;
            data[row + 3] = 255;
            row += 4;
          }
        }
      }
    }

    ctx.putImageData(this._img, 0, 0);
  }

  _drawChunkGridAndCompass(ctx, w, h, centerX, centerZ, scanBlocks) {
    const halfScan = scanBlocks / 2;
    const minX = Math.floor(centerX - halfScan);
    const maxX = minX + scanBlocks;
    const minZ = Math.floor(centerZ - halfScan);
    const maxZ = minZ + scanBlocks;
    const scaleX = w / scanBlocks;
    const scaleY = h / scanBlocks;

    if (typeof ctx.stroke === 'function' && typeof ctx.beginPath === 'function') {
      const step = scanBlocks >= 192 ? 32 : 16;
      ctx.save?.();
      ctx.strokeStyle = 'rgba(215, 232, 209, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath?.();
      for (let gx = Math.ceil(minX / step) * step; gx <= maxX; gx += step) {
        const sx = Math.round((gx - minX) * scaleX) + 0.5;
        ctx.moveTo?.(sx, 0);
        ctx.lineTo?.(sx, h);
      }
      for (let gz = Math.ceil(minZ / step) * step; gz <= maxZ; gz += step) {
        const sy = Math.round((gz - minZ) * scaleY) + 0.5;
        ctx.moveTo?.(0, sy);
        ctx.lineTo?.(w, sy);
      }
      ctx.stroke?.();
      ctx.restore?.();
    }

    if (typeof ctx.fillText !== 'function') return;
    ctx.save?.();
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const badges = [
      ['N', w / 2, 11, '#e6bd80'],
      ['S', w / 2, h - 11, '#c9dec4'],
      ['W', 11, h / 2, '#c9dec4'],
      ['E', w - 11, h / 2, '#c9dec4'],
    ];
    for (const [txt, bx, by, col] of badges) {
      ctx.fillStyle = '#0d1a18cc';
      ctx.fillText(txt, bx + 1, by + 1);
      ctx.fillStyle = col;
      ctx.fillText(txt, bx, by);
    }
    ctx.restore?.();
  }

  _drawNorthBadge(ctx, w) {
    if (typeof ctx.fillText !== 'function') return;
    ctx.save?.();
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0d1a18cc';
    ctx.fillText('N', w / 2 + 1, 4);
    ctx.fillStyle = '#e6bd80';
    ctx.fillText('N', w / 2, 3);
    ctx.restore?.();
  }

  _drawLabel(ctx, text, x, y, w, h, color = '#f6f1de') {
    if (!text || typeof ctx.fillText !== 'function') return;
    const label = String(text).slice(0, 14);
    const lx = Math.max(24, Math.min(w - 24, x));
    const ly = y < 18 ? y + 12 : Math.max(12, y - 10);
    ctx.save?.();
    ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#091313d8';
    ctx.fillText(label, lx + 1, ly + 1);
    ctx.fillStyle = color;
    ctx.fillText(label, lx, ly);
    ctx.restore?.();
  }

  _drawWaypoints(ctx, w, h, centerX, centerZ, yaw, waypoints, scanBlocks = SCAN_BLOCKS, showLabels = false) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) return;
    const halfX = w / 2;
    const halfY = h / 2;
    const scale = Math.min(w, h) / scanBlocks;
    const rim = Math.min(halfX, halfY) - (showLabels ? 12 : 7);

    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      if (!wp || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) continue;
      const { dist, relAngle } = waypointBearing(centerX, centerZ, yaw, wp);
      const worldAngle = relAngle - yaw;
      const rawR = dist * scale;
      const clamped = rawR > rim;
      const r = clamped ? rim : rawR;
      const x = halfX + Math.sin(worldAngle) * r;
      const y = halfY - Math.cos(worldAngle) * r;
      const color = typeof wp.color === 'string' && wp.color ? wp.color : '#e6bd80';

      ctx.save?.();
      ctx.translate?.(x, y);
      if (clamped) {
        // 邊緣路標以朝外箭尖菱形提示方向
        ctx.rotate?.(worldAngle);
        ctx.beginPath?.();
        ctx.moveTo?.(0, -5);
        ctx.lineTo?.(4, 3);
        ctx.lineTo?.(0, 1.5);
        ctx.lineTo?.(-4, 3);
        ctx.closePath?.();
      } else {
        ctx.beginPath?.();
        ctx.arc?.(0, 0, showLabels ? 5 : 4, 0, Math.PI * 2);
      }
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0e1d1b';
      ctx.lineWidth = 1.6;
      ctx.fill?.();
      ctx.stroke?.();
      ctx.restore?.();
      if (showLabels && wp.name) {
        this._drawLabel(ctx, wp.name, x, y, w, h, color);
      }
    }
  }

  _drawOverlayMarkers(ctx, w, h, centerX, centerZ, yaw, activeDim, overlayOpts, scanBlocks = SCAN_BLOCKS, showLabels = false) {
    const rawList = Array.isArray(overlayOpts)
      ? overlayOpts
      : (Array.isArray(overlayOpts?.markers) ? [...overlayOpts.markers] : []);
    if (!Array.isArray(overlayOpts) && overlayOpts?.companion?.recruited) {
      const comp = overlayOpts.companion;
      if (!rawList.some(m => m && m.kind === 'companion')) {
        rawList.push({ kind: 'companion', x: comp.x, z: comp.z, dim: comp.dim || 'overworld', color: '#9cf6d8', label: comp.name || '' });
      }
    }
    if (!Array.isArray(overlayOpts) && overlayOpts?.boss && !overlayOpts.boss.dead) {
      const boss = overlayOpts.boss;
      if (!boss.dim || boss.dim === activeDim) {
        rawList.push({
          kind: 'boss',
          x: boss.x,
          z: boss.z,
          dim: boss.dim || activeDim,
          color: '#ff5252',
          label: overlayOpts.bossLabel || boss.name || boss.id,
        });
      }
    }
    if (rawList.length === 0) return;

    const halfX = w / 2;
    const halfY = h / 2;
    const scale = Math.min(w, h) / scanBlocks;
    const rim = Math.min(halfX, halfY) - (showLabels ? 12 : 7);

    for (let i = 0; i < rawList.length; i++) {
      const m = rawList[i];
      if (!m || !Number.isFinite(m.x) || !Number.isFinite(m.z)) continue;
      if (m.dim && m.dim !== activeDim) continue;

      const { dist, relAngle } = waypointBearing(centerX, centerZ, yaw, m);
      const worldAngle = relAngle - yaw;
      const r = Math.min(rim, dist * scale);
      const x = halfX + Math.sin(worldAngle) * r;
      const y = halfY - Math.cos(worldAngle) * r;

      ctx.save?.();
      ctx.translate?.(x, y);
      if (m.kind === 'boss') {
        const sr = showLabels ? 8 : 6.5;
        ctx.beginPath?.();
        ctx.moveTo?.(0, -sr);
        ctx.lineTo?.(sr * 0.72, 0);
        ctx.lineTo?.(0, sr);
        ctx.lineTo?.(-sr * 0.72, 0);
        ctx.closePath?.();
        ctx.fillStyle = m.color || '#ff4d4d';
        ctx.strokeStyle = '#ffd56b';
        ctx.lineWidth = 1.8;
        ctx.fill?.();
        ctx.stroke?.();
      } else if (m.kind === 'quest_target') {
        ctx.beginPath?.();
        ctx.arc?.(0, 0, 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = m.color || '#48f8ff';
        ctx.lineWidth = 1.8;
        ctx.stroke?.();
      } else if (m.kind === 'quest_available' || m.kind === 'quest_turnin') {
        ctx.beginPath?.();
        ctx.arc?.(0, 0, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#0e1d1bd9';
        ctx.fill?.();
        ctx.strokeStyle = m.color || (m.kind === 'quest_turnin' ? '#6effa8' : '#ffd24d');
        ctx.lineWidth = 1.4;
        ctx.stroke?.();
        if (typeof ctx.fillText === 'function') {
          ctx.font = '800 8px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = m.color || (m.kind === 'quest_turnin' ? '#6effa8' : '#ffd24d');
          ctx.fillText(m.kind === 'quest_turnin' ? '?' : '!', 0, 0.5);
        }
      } else if (m.kind === 'player') {
        ctx.rotate?.(-(m.yaw || 0));
        ctx.beginPath?.();
        ctx.moveTo?.(0, -6);
        ctx.lineTo?.(4.2, 4.5);
        ctx.lineTo?.(0, 2.2);
        ctx.lineTo?.(-4.2, 4.5);
        ctx.closePath?.();
        ctx.fillStyle = m.color || '#86fae8';
        ctx.strokeStyle = '#0e1d1b';
        ctx.lineWidth = 1.4;
        ctx.fill?.();
        ctx.stroke?.();
      } else if (m.kind === 'settlement') {
        ctx.fillStyle = m.color || '#f2c879';
        ctx.strokeStyle = '#0e1d1b';
        ctx.lineWidth = 1.2;
        ctx.fillRect?.(-3, -3, 6, 6);
        ctx.strokeRect?.(-3, -3, 6, 6);
      } else {
        ctx.beginPath?.();
        ctx.arc?.(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = m.color || '#9cf6d8';
        ctx.strokeStyle = '#0e1d1b';
        ctx.lineWidth = 1.2;
        ctx.fill?.();
        ctx.stroke?.();
      }
      ctx.restore?.();
      if (showLabels && (m.label || m.name) && (m.kind === 'player' || m.kind === 'boss' || m.kind === 'settlement' || m.kind === 'companion')) {
        this._drawLabel(ctx, m.label || m.name, x, y, w, h, m.color || '#f6f1de');
      }
    }
  }

  _drawPlayerArrow(ctx, cx, cy, yaw) {
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.rotate?.(-yaw);
    ctx.beginPath?.();
    ctx.moveTo?.(0, -7);
    ctx.lineTo?.(5, 5);
    ctx.lineTo?.(0, 2.5);
    ctx.lineTo?.(-5, 5);
    ctx.closePath?.();
    ctx.fillStyle = '#fffdf0';
    ctx.strokeStyle = '#0e1d1b';
    ctx.lineWidth = 1.6;
    ctx.fill?.();
    ctx.stroke?.();
    ctx.restore?.();
  }
}
