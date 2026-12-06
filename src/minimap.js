// 2D 俯視小地圖與路標標記繪製（純 Canvas 2D，支援 node 無 DOM 匯入與 null canvas 防護）。
import { SIZE, HEIGHT, SEA, B, chunkCoord, key, index } from './constants.js';
import { BLOCKS } from './blocks.js';
import { getDimension } from './dimensions.js';
import { waypointBearing } from './waypoints.js';

const DEFAULT_MAP_SIZE = 128;
const SCAN_BLOCKS = 64;
const HALF_SCAN = SCAN_BLOCKS / 2;
const DEFAULT_THROTTLE_MS = 200;

const BLOCK_MAP_RGB = Object.freeze([
  Object.freeze([22, 30, 36]),    // 0 Air
  Object.freeze([106, 168, 79]),  // 1 Grass（鮮明草綠）
  Object.freeze([138, 98, 66]),   // 2 Dirt
  Object.freeze([128, 136, 140]), // 3 Stone
  Object.freeze([226, 200, 134]), // 4 Sand（沙灘暖黃）
  Object.freeze([128, 90, 54]),   // 5 Log
  Object.freeze([66, 132, 64]),   // 6 Leaves（深森林綠）
  Object.freeze([42, 132, 222]),  // 7 Water（鮮明海洋藍）
  Object.freeze([52, 56, 62]),    // 8 Bedrock
  Object.freeze([112, 118, 122]), // 9 Cobblestone
  Object.freeze([182, 140, 88]),  // 10 Planks
  Object.freeze([192, 230, 242]), // 11 Glass
  Object.freeze([242, 247, 252]), // 12 Snow（雪白）
  Object.freeze([146, 140, 134]), // 13 Gravel
  Object.freeze([84, 92, 98]),    // 14 CoalOre
  Object.freeze([152, 138, 128]), // 15 IronOre
  Object.freeze([66, 148, 72]),   // 16 Cactus
  Object.freeze([214, 188, 136]), // 17 Sandstone
  Object.freeze([172, 86, 68]),   // 18 Bricks
  Object.freeze([164, 228, 245]), // 19 Ice（淺冰藍）
  Object.freeze([82, 56, 38]),    // 20 SpruceLog
  Object.freeze([46, 94, 64]),    // 21 SpruceLeaves
  Object.freeze([64, 68, 76]),    // 22 DeepSlate
  Object.freeze([212, 178, 68]),  // 23 GoldOre
  Object.freeze([92, 218, 224]),  // 24 DiamondOre
  Object.freeze([188, 108, 74]),  // 25 Terracotta
  Object.freeze([212, 118, 68]),  // 26 RedSand
  Object.freeze([106, 80, 48]),   // 27 JungleLog
  Object.freeze([42, 128, 56]),   // 28 JungleLeaves
  Object.freeze([224, 222, 212]), // 29 BirchLog
  Object.freeze([124, 178, 76]),  // 30 BirchLeaves
  Object.freeze([72, 50, 58]),    // 31 CherryLog
  Object.freeze([242, 168, 194]), // 32 CherryLeaves（櫻花粉）
  Object.freeze([156, 166, 180]), // 33 Clay
  Object.freeze([170, 164, 74]),  // 34 SavannaGrass
  Object.freeze([122, 232, 218]), // 35 GlowCrystal
  Object.freeze([176, 134, 86]),  // 36 ArtisanBench
  Object.freeze([102, 108, 114]), // 37 Kiln
  Object.freeze([74, 112, 148]),  // 38 ResonanceAltar
  Object.freeze([78, 152, 138]),  // 39 Cauldron
  Object.freeze([168, 138, 92]),  // 40 AstrolabeTable
  Object.freeze([164, 122, 68]),  // 41 Chest
  Object.freeze([174, 138, 90]),  // 42 Sign
  Object.freeze([236, 138, 48]),  // 43 Campfire
  Object.freeze([88, 154, 142]),  // 44 Bed
  Object.freeze([242, 204, 112]), // 45 Lantern
  Object.freeze([176, 136, 84]),  // 46 WoodSlab
  Object.freeze([126, 134, 138]), // 47 StoneSlab
  Object.freeze([172, 132, 82]),  // 48 WoodStairs
  Object.freeze([116, 122, 126]), // 49 StoneStairs
  Object.freeze([72, 80, 90]),    // 50 BasaltPillar
  Object.freeze([162, 124, 76]),  // 51 WoodFence
  Object.freeze([156, 118, 74]),  // 52 WoodDoor
  Object.freeze([148, 112, 70]),  // 53 Trapdoor
  Object.freeze([132, 218, 188]), // 54 WildFlower
  Object.freeze([248, 198, 92]),  // 55 Torch
  Object.freeze([240, 94, 34]),   // 56 Lava
  Object.freeze([94, 212, 206]),  // 57 HotSpring
  Object.freeze([42, 32, 56]),    // 58 Obsidian
  Object.freeze([212, 196, 168]), // 59 Windmill
  Object.freeze([56, 98, 152]),   // 60 SolarCrystal
  Object.freeze([82, 198, 216]),  // 61 ResonancePillar
  Object.freeze([156, 228, 246]), // 62 ResonancePrism
  Object.freeze([96, 206, 182]),  // 63 LevitationPad
  Object.freeze([88, 178, 222]),  // 64 BeamGate
  Object.freeze([166, 128, 242]), // 65 WarpPad
  Object.freeze([82, 118, 122]),   // 66 MyceliumGrass
  Object.freeze([206, 208, 212]), // 67 StarShroomStem
  Object.freeze([86, 106, 152]),  // 68 StarShroomCap
  Object.freeze([62, 68, 76]),    // 69 BasaltHex
  Object.freeze([120, 140, 146]), // 70 FloatStone
  Object.freeze([202, 216, 214]), // 71 SaltCrust
  Object.freeze([116, 186, 182]), // 72 SeaLanternBlock
  Object.freeze([144, 82, 68]),   // 73 CrimsonBamboo
  Object.freeze([186, 112, 94]),  // 74 CrimsonLeaves
  Object.freeze([116, 82, 56]),   // 75 AmberLog
  Object.freeze([208, 150, 68]),  // 76 AmberBlock
  Object.freeze([124, 190, 152]), // 77 AetherGrass
  Object.freeze([218, 224, 218]), // 78 AetherStone
  Object.freeze([132, 224, 216]), // 79 AetheriumOre
  Object.freeze([76, 62, 64]),    // 80 PyroStone
  Object.freeze([226, 134, 52]),  // 81 PyriteOre
  Object.freeze([84, 88, 128]),   // 82 AstralStone
  Object.freeze([166, 124, 232]), // 83 AstraliteOre
  Object.freeze([104, 206, 240]), // 84 DimensionPortal
]);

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

  render(world, player, waypoints = [], force = false) {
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
    const visibleWps = Array.isArray(waypoints)
      ? waypoints.filter(wp => !wp?.dim || wp.dim === activeDim)
      : [];
    this._drawTerrain(ctx, w, h, world, px, pz);
    this._drawNorthBadge(ctx, w);
    this._drawWaypoints(ctx, w, h, px, pz, yaw, visibleWps);
    this._drawPlayerArrow(ctx, w / 2, h / 2, yaw);
    return true;
  }

  _drawTerrain(ctx, w, h, world, px, pz) {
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
    const baseX = Math.floor(px) - HALF_SCAN;
    const baseZ = Math.floor(pz) - HALF_SCAN;
    const chunkCache = new Map();
    const heights = this._heights;
    const scaleX = w / SCAN_BLOCKS;
    const scaleY = h / SCAN_BLOCKS;

    const startY = getDimension(world?.activeDim).minimapStartY ?? (HEIGHT - 1);
    for (let gz = 0; gz < SCAN_BLOCKS; gz++) {
      const wz = baseZ + gz;
      const py0 = Math.floor(gz * scaleY);
      const py1 = Math.floor((gz + 1) * scaleY);
      for (let gx = 0; gx < SCAN_BLOCKS; gx++) {
        const wx = baseX + gx;
        const cellIdx = gz * SCAN_BLOCKS + gx;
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
              const wh = heights[cellIdx - SCAN_BLOCKS];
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

  _drawWaypoints(ctx, w, h, px, pz, yaw, waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) return;
    const halfX = w / 2;
    const halfY = h / 2;
    const scale = Math.min(w, h) / SCAN_BLOCKS;
    const rim = Math.min(halfX, halfY) - 7;

    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      if (!wp || !Number.isFinite(wp.x) || !Number.isFinite(wp.z)) continue;
      const { dist, relAngle } = waypointBearing(px, pz, yaw, wp);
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
        ctx.arc?.(0, 0, 4, 0, Math.PI * 2);
      }
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0e1d1b';
      ctx.lineWidth = 1.6;
      ctx.fill?.();
      ctx.stroke?.();
      ctx.restore?.();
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
