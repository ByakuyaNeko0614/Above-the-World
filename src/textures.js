// 程式繪製貼圖圖集（8×6 網格，128×96，含透明像素；需要 DOM canvas）。
import { hash } from './noise.js';
import { TILE, ATLAS_COLS, ATLAS_ROWS } from './mesh.js';

const BASE = [
  [119, 153, 76],  // 0 草頂
  [133, 101, 67],  // 1 草側
  [137, 99, 67],   // 2 泥土
  [126, 139, 143], // 3 石頭
  [222, 193, 130], // 4 沙子
  [125, 88, 54],   // 5 原木側
  [171, 128, 76],  // 6 原木頂
  [76, 125, 74],   // 7 樹葉 (cutout)
  [65, 138, 175],  // 8 水 (半透明)
  [64, 68, 72],    // 9 基岩
  [120, 127, 130], // 10 鵝卵石
  [178, 137, 86],  // 11 木板
  [196, 232, 240], // 12 玻璃 (cutout)
  [238, 244, 248], // 13 雪塊
  [138, 134, 130], // 14 礫石
  [126, 139, 143], // 15 煤礦
  [126, 139, 143], // 16 鐵礦
  [72, 138, 74],   // 17 仙人掌側
  [92, 158, 86],   // 18 仙人掌頂
  [214, 184, 126], // 19 砂岩側
  [224, 196, 140], // 20 砂岩頂
  [168, 86, 68],   // 21 紅磚
  [158, 208, 232], // 22 冰 (半透明)
  [78, 54, 36],    // 23 雲杉原木側
  [134, 98, 62],   // 24 雲杉原木頂
  [48, 88, 62],    // 25 雲杉葉 (cutout)
  [66, 70, 78],    // 26 深板岩
  [74, 78, 86],    // 27 金礦
  [66, 70, 78],    // 28 鑽石礦
  [182, 104, 70],  // 29 陶瓦
  [204, 112, 64],  // 30 紅沙
  [102, 78, 48],   // 31 叢林原木側
  [146, 112, 66],  // 32 叢林原木頂
  [48, 126, 54],   // 33 叢林葉 (cutout)
  [226, 224, 214], // 34 樺木原木側
  [198, 182, 142], // 35 樺木原木頂
  [118, 168, 72],  // 36 樺木葉 (cutout)
  [66, 46, 54],    // 37 櫻花原木側
  [196, 134, 142], // 38 櫻花原木頂
  [240, 164, 188], // 39 櫻花葉 (cutout)
  [156, 164, 178], // 40 黏土
  [166, 162, 74],  // 41 莽原草頂
  [137, 99, 67],   // 42 莽原草側
  [120, 232, 218], // 43 發光晶石
];

const clamp = (v) => Math.max(0, Math.min(255, v));

export function atlas() {
  const c = document.createElement('canvas');
  c.width = TILE * ATLAS_COLS;
  c.height = TILE * ATLAS_ROWS;
  const ctx = c.getContext('2d');

  for (let t = 0; t < BASE.length; t++) {
    const ox = (t % ATLAS_COLS) * TILE, oy = Math.floor(t / ATLAS_COLS) * TILE;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        let rgb = BASE[t], alpha = 1;
        const r = hash(x + t * 18, y, 12345);
        let delta = Math.floor((r - .5) * 26);

        if (t === 1 && y < 4 + Math.floor(hash(x, 0, 55) * 3)) {
          rgb = BASE[0];
          delta += 5;
        }
        if (t === 3 && r > .86) delta -= 17;
        if (t === 5 || t === 23) delta += x % 5 === 0 ? -21 : 7;
        if (t === 6 || t === 24 || t === 32 || t === 35 || t === 38) {
          const ring = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          delta += Math.floor(ring) % 3 === 0 ? -23 : 4;
        }
        if (t === 7 || t === 25 || t === 36) {
          if (r < 0.24) alpha = 0;
          else delta += r > .75 ? 18 : -6;
        }
        if (t === 8) {
          delta += y % 5 === 0 && hash(x >> 2, y, 17) > .48 ? 24 : -2;
          alpha = 0.72;
        }
        if (t === 9) delta = Math.floor((r - .5) * 58);
        if (t === 10) {
          const seam = (x % 6 === 0 && y % 5 !== 2) || (y % 5 === 0 && x % 4 !== 1);
          delta += seam ? -34 : Math.floor((r - .5) * 20);
        }
        if (t === 11) {
          delta += y % 4 === 0 ? -28 : ((x + (y >> 2) * 5) % 8 === 0 ? -14 : 6);
        }
        if (t === 12) {
          const border = x === 0 || x === 15 || y === 0 || y === 15;
          const glint = (x === 3 && y === 3) || (x === 4 && y === 4) || (x === 11 && y === 11);
          if (!border && !glint) alpha = 0;
          else delta = border ? 18 : 35;
        }
        if (t === 13) delta = Math.floor((r - .5) * 12);
        if (t === 14) delta = Math.floor((r - .5) * 44);
        if (t === 15 && ((x - 5) ** 2 + (y - 6) ** 2 < 7 || (x - 11) ** 2 + (y - 11) ** 2 < 6)) {
          rgb = [34, 38, 42];
          delta = Math.floor((r - .5) * 14);
        }
        if (t === 16 && ((x - 5) ** 2 + (y - 5) ** 2 < 6 || (x - 10) ** 2 + (y - 11) ** 2 < 7)) {
          rgb = [196, 152, 122];
          delta = Math.floor((r - .5) * 18);
        }
        if (t === 17) delta += x % 4 === 0 ? -24 : (r > 0.9 ? 28 : 4);
        if (t === 19) delta += y === 4 || y === 11 ? -22 : 4;
        if (t === 21) {
          const mortar = y % 4 === 0 || (x + (y >> 2) * 4) % 8 === 0;
          if (mortar) {
            rgb = [212, 206, 194];
            delta = 0;
          }
        }
        if (t === 22) {
          delta += (x + y) % 7 === 0 ? 28 : -4;
          alpha = 0.78;
        }
        if (t === 26) {
          delta += y % 4 === 0 ? -18 : (y % 4 === 2 ? 10 : 0);
        }
        if (t === 27 && ((x - 4) ** 2 + (y - 5) ** 2 < 6 || (x - 11) ** 2 + (y - 10) ** 2 < 7 || (x - 7) ** 2 + (y - 12) ** 2 < 4)) {
          rgb = [235, 196, 62];
          delta = Math.floor((r - .5) * 18);
        }
        if (t === 28 && ((x - 5) ** 2 + (y - 4) ** 2 < 5 || (x - 10) ** 2 + (y - 9) ** 2 < 6 || (x - 4) ** 2 + (y - 12) ** 2 < 4)) {
          rgb = [92, 232, 238];
          delta = Math.floor((r - .5) * 20);
        }
        if (t === 29) {
          delta = Math.floor((r - .5) * 14) + ((y >> 1) % 3 === 0 ? -10 : 6);
        }
        if (t === 30) {
          delta = Math.floor((r - .5) * 32);
        }
        if (t === 31) {
          delta += x % 4 === 0 ? -18 : 6;
          if (r > 0.84) {
            rgb = [72, 118, 56];
            delta = Math.floor((r - .5) * 16);
          }
        }
        if (t === 33) {
          if (r < 0.22) alpha = 0;
          else delta += r > .75 ? 18 : -6;
        }
        if (t === 34) {
          const mark = (y % 5 === 1 && ((x >= 2 && x <= 5) || (x >= 10 && x <= 13))) || (y % 7 === 4 && x >= 6 && x <= 9);
          if (mark) {
            rgb = [56, 56, 58];
            delta = Math.floor((r - .5) * 12);
          } else {
            delta = Math.floor((r - .5) * 12);
          }
        }
        if (t === 37) {
          delta += x % 5 === 0 ? -16 : (x % 3 === 1 ? 8 : 0);
        }
        if (t === 39) {
          if (r < 0.24) alpha = 0;
          else if (r > 0.72) {
            rgb = [252, 206, 220];
            delta = Math.floor((r - .5) * 16);
          }
        }
        if (t === 40) {
          delta = Math.floor((r - .5) * 12);
        }
        if (t === 42 && y < 4 + Math.floor(hash(x, 0, 55) * 3)) {
          rgb = BASE[41];
          delta += 5;
        }
        if (t === 43) {
          const border = x === 0 || x === 15 || y === 0 || y === 15;
          const facet = (x + y) % 5 === 0 || (x - y + 16) % 7 === 0 || r > 0.78;
          if (border || facet) {
            rgb = [215, 255, 248];
            delta = border ? 15 : Math.floor((r - .5) * 14);
          } else {
            delta = Math.floor((r - .5) * 20);
          }
        }

        if (alpha === 0) continue;
        ctx.fillStyle = `rgba(${rgb.map(a => clamp(a + delta)).join(',')},${alpha})`;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
  return c;
}
