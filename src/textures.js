// 程式繪製貼圖圖集（需要 DOM canvas）。
import { hash } from './noise.js';
import { TILE, TILES } from './mesh.js';

export function atlas() {
  const c = document.createElement('canvas');
  c.width = TILE * TILES;
  c.height = TILE;
  const ctx = c.getContext('2d');
  const base = [[119, 153, 76], [133, 101, 67], [137, 99, 67], [126, 139, 143], [222, 193, 130], [125, 88, 54], [171, 128, 76], [76, 125, 74], [77, 139, 163], [255, 255, 255]];
  for (let t = 0; t < TILES; t++)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        let rgb = base[t], r = hash(x + t * 18, y, 12345), delta = Math.floor((r - .5) * 27);
        if (t === 1 && y < 4 + Math.floor(hash(x, 0, 55) * 3)) {
          rgb = base[0];
          delta += 5;
        }
        if (t === 5) delta += x % 5 === 0 ? -21 : 7;
        if (t === 6) {
          const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          delta += Math.floor(ring) % 3 === 0 ? -23 : 4;
        }
        if (t === 7) delta += r > .75 ? 18 : -6;
        if (t === 8) delta += y % 5 === 0 && hash(x >> 2, y, 17) > .48 ? 22 : -2;
        if (t === 3 && r > .86) delta -= 17;
        ctx.fillStyle = `rgb(${rgb.map(a => Math.max(0, Math.min(255, a + delta))).join(',')})`;
        ctx.fillRect(t * 16 + x, y, 1, 1);
      }
  return c;
}
