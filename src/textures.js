// 多解析度（16×16 / 32×32）與三通道原創風格貼圖圖集生成器（Albedo + Emissive + Material/Height；需要 DOM canvas）。
import { hash } from './noise.js';
import { ATLAS_COLS, ATLAS_ROWS } from './mesh.js';
import { resolvePack } from './pack.js';

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function smoothNoise2(u, v, seed, scale) {
  const gx = u * scale, gy = v * scale;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = gx - ix, fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function paintTilePixel(t, u, v, pack, resolution) {
  const base = pack.palette[t] ?? pack.palette[3];
  const acc = pack.accents;
  const { grain, bevel, stroke, emissive: emStrength } = pack.brush;
  const poly = pack.mode === 'poly';
  const story = pack.mode === 'storybook';

  let r = base[0], g = base[1], b = base[2], alpha = 1;
  let er = 0, eg = 0, eb = 0; // Emissive
  let rough = 205, height = 128, spec = 20; // Material (R=rough, G=height, B=spec)

  const nLow = smoothNoise2(u, v, t * 97 + 13, 6);
  const nMid = smoothNoise2(u, v, t * 151 + 41, 12);
  const nFine = hash(Math.floor(u * 32) + t * 37, Math.floor(v * 32), 7919);

  // 原創風格筆觸基底：水平／斜向柔和色階而非尖銳隨機雜訊
  const wave = poly
    ? ((Math.floor(u * 4) + Math.floor(v * 4)) & 1 ? 6 : -6)
    : (nLow - 0.5) * 20 * stroke + (nFine - 0.5) * 14 * grain;
  let delta = wave;

  const edgeDist = Math.min(u, 1 - u, v, 1 - v);
  const borderWidth = 1.05 / resolution;
  const isBorder = edgeDist < borderWidth;

  // 草頂 & 莽原草頂（手繪草葉簇筆觸）
  if (t === 0 || t === 41) {
    const blade = smoothNoise2(u * 1.4, v * 0.7, t * 53 + 9, 8);
    delta = (blade - 0.5) * 24 * stroke + (nFine - 0.5) * 10 * grain;
    if (blade > 0.72) delta += 10;
    height = 120 + blade * 50;
    rough = 225;
  }

  // 草側 & 莽原草側（自然垂覆草簾邊緣）
  if (t === 1 || t === 42) {
    const overhang = 0.22 + 0.14 * smoothNoise2(u, 0.2, 55, 8);
    if (v < overhang) {
      const topRgb = pack.palette[t === 42 ? 41 : 0];
      r = topRgb[0]; g = topRgb[1]; b = topRgb[2];
      delta += v > overhang - 0.05 ? -10 : 6;
      height = 155;
    } else {
      const dirt = smoothNoise2(u, v, 811, 7);
      delta = (dirt - 0.5) * 20;
      if (v > overhang && v < overhang + 0.06) delta -= 12;
      height = 115 + dirt * 28;
    }
  }

  // 泥土 & 紅沙 & 沙子 & 礫石 & 黏土
  if (t === 2 || t === 14 || t === 40) {
    delta = (nLow - 0.5) * 22 * stroke + (nMid - 0.5) * 14 * grain;
    if (t === 14 && nMid > 0.68) delta += 16;
    if (t === 40) delta *= 0.65;
    height = 110 + nMid * 48;
  }
  if (t === 4 || t === 30) {
    const ripple = Math.sin((u * 3.0 + v * 6.5) * Math.PI) * 7 * stroke;
    delta = ripple + (nFine - 0.5) * 14 * grain;
    height = 118 + ripple * 2;
    rough = 215;
  }

  // 石頭、鵝卵石、深板岩
  if (t === 3 || t === 10 || t === 15 || t === 16 || t === 26 || t === 27 || t === 28) {
    if (poly) {
      const diag = Math.abs(u + v - 1.0) < 0.055 || (t === 10 && isBorder);
      delta = diag ? -14 * bevel : ((u + v > 1 ? 6 : -4) + (nLow - 0.5) * 10);
    } else {
      const strata = smoothNoise2(u * 0.55, v * 1.8, t * 17 + 5, 6);
      delta = (strata - 0.5) * 24 * stroke + (nFine - 0.5) * 8 * grain;
      if (t === 10 && isBorder) delta -= 10 * bevel;
    }
    if (t === 10) {
      const su = (u * 3) % 1, sv = ((v + Math.floor(u * 3) * 0.35) * 3) % 1;
      const seam = su < 0.14 || su > 0.86 || sv < 0.14 || sv > 0.86;
      if (seam) {
        delta -= 26 * bevel;
        height = 85;
      } else {
        delta += 6;
        height = 155;
      }
    }
    if (t === 26) {
      const layer = Math.sin(v * Math.PI * 6) * 8;
      delta += layer;
    }
    rough = 175;
    spec = 42;
  }

  // 礦物脈（煤礦、鐵礦、金礦、鑽石礦）+ Emissive 結晶
  if (t === 15 || t === 16 || t === 27 || t === 28) {
    if (t === 28) {
      // 電光稜鏡青鑽石礦：深青邊緣 + 亮青晶體 + 白青高光棱閃
      const c1 = Math.abs(u - 0.30) + Math.abs(v - 0.34);
      const c2 = Math.abs(u - 0.70) + Math.abs(v - 0.64);
      const c3 = Math.abs(u - 0.36) + Math.abs(v - 0.74);
      const minD = Math.min(c1, c2, c3);
      if (minD < 0.16) {
        const dCore = acc.diamond;
        const dGlint = acc.diamondGlint ?? [232, 255, 255];
        const dEdge = acc.diamondEdge ?? [22, 152, 180];
        if (minD < 0.055) {
          r = dGlint[0]; g = dGlint[1]; b = dGlint[2];
          delta = 16;
          er = 200 * emStrength; eg = 248 * emStrength; eb = 255 * emStrength;
        } else if (minD < 0.115) {
          r = dCore[0]; g = dCore[1]; b = dCore[2];
          delta = 10;
          er = dCore[0] * 0.72 * emStrength; eg = dCore[1] * 0.78 * emStrength; eb = dCore[2] * 0.85 * emStrength;
        } else {
          r = dEdge[0]; g = dEdge[1]; b = dEdge[2];
          delta = -4;
          er = dEdge[0] * 0.35 * emStrength; eg = dEdge[1] * 0.45 * emStrength; eb = dEdge[2] * 0.55 * emStrength;
        }
        height = 205; rough = 42; spec = 235;
      }
    } else {
      const d1 = Math.hypot(u - 0.32, v - 0.34);
      const d2 = Math.hypot(u - 0.70, v - 0.66);
      const d3 = Math.hypot(u - 0.36, v - 0.76);
      const vein = d1 < 0.14 || d2 < 0.15 || (t >= 27 && d3 < 0.11);
      if (vein) {
        const vc = t === 15 ? acc.coal : t === 16 ? acc.iron : acc.gold;
        r = vc[0]; g = vc[1]; b = vc[2];
        const core = d1 < 0.07 || d2 < 0.07 || (t >= 27 && d3 < 0.06);
        delta = core ? 18 : -4;
        height = 190;
        rough = t === 15 ? 160 : 75;
        spec = t === 15 ? 40 : 185;
        if (t === 27 && core) {
          er = 55 * emStrength; eg = 38 * emStrength; eb = 6 * emStrength;
        }
      }
    }
  }

  // 原木側（縱向樹皮紋理與樺木斑痕、叢林青苔）
  if (t === 5 || t === 23 || t === 31 || t === 34 || t === 37) {
    if (t === 34) {
      const m1 = v > 0.16 && v < 0.26 && u > 0.14 && u < 0.48;
      const m2 = v > 0.56 && v < 0.65 && u > 0.50 && u < 0.86;
      const m3 = v > 0.80 && v < 0.87 && u > 0.24 && u < 0.52;
      if (m1 || m2 || m3) {
        r = acc.birchMark[0]; g = acc.birchMark[1]; b = acc.birchMark[2];
        delta = (nFine - 0.5) * 10;
        height = 95;
      } else {
        delta = (nLow - 0.5) * 12;
      }
    } else {
      const bark = smoothNoise2(u * 2.8, v * 0.45, t * 23, 8);
      delta = (bark - 0.5) * 32 * stroke + (Math.sin(u * Math.PI * 10) * 6);
      if (t === 31 && bark > 0.74) {
        r = acc.moss[0]; g = acc.moss[1]; b = acc.moss[2];
      }
    }
    rough = 220;
  }

  // 原木頂（柔和同心年輪）
  if (t === 6 || t === 24 || t === 32 || t === 35 || t === 38) {
    const distC = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
    if (distC > 0.82) {
      const sideRgb = pack.palette[t - 1];
      r = sideRgb[0]; g = sideRgb[1]; b = sideRgb[2];
      delta = -10 * bevel;
    } else {
      const ring = Math.sin(distC * Math.PI * 6);
      delta = ring * 14 * stroke + (nFine - 0.5) * 8 * grain;
    }
  }

  // 原創風格樹葉／櫻花葉（雙八度有機葉簇，消除規律斜向圓點網格）
  if (t === 7 || t === 25 || t === 33 || t === 36 || t === 39) {
    const c1 = smoothNoise2(u, v, t * 71 + 19, 6);
    const c2 = smoothNoise2(u + 0.37, v - 0.21, t * 97 + 7, 11);
    const leafMask = c1 * 0.68 + c2 * 0.32;
    if (leafMask < 0.21) {
      alpha = 0;
    } else if (t === 39 && leafMask > 0.70) {
      r = acc.blossom[0]; g = acc.blossom[1]; b = acc.blossom[2];
      delta = 10;
    } else {
      delta = (leafMask - 0.55) * 42 * stroke + (isBorder ? -8 : 0);
    }
    height = leafMask * 220;
  }

  // 半透明水與冰
  if (t === 8) {
    const ripple = Math.sin((u * 2 + v * 3) * Math.PI) * 0.5 + Math.cos((u * 3 - v * 2) * Math.PI) * 0.5;
    delta = ripple * 16 + (nLow - 0.5) * 12;
    alpha = 0.72;
    rough = 24;
    spec = 220;
  }
  if (t === 22) {
    // 無縫晶冰：對稱週期冰紋＋邊緣歸零無暗框
    const diag = (((u - v) % 0.5) + 0.5) % 0.5;
    const sheen = Math.sin((u + v) * Math.PI * 2) * 5;
    const edgeFade = Math.min(1, edgeDist * 6);
    delta = (diag < 0.065 ? 14 : sheen) * edgeFade;
    alpha = 0.78;
    rough = 36;
    spec = 210;
  }

  // 基岩
  if (t === 9) {
    const crack = smoothNoise2(u, v, 99, 9);
    delta = crack < 0.36 ? -26 : crack > 0.74 ? 18 : (nFine - 0.5) * 18;
    height = crack * 210;
  }

  // 木板
  if (t === 11) {
    const plankEdge = (v * 4) % 1 < 0.09 || ((u + Math.floor(v * 4) * 0.5) % 1) < 0.04;
    delta = plankEdge ? -26 * bevel : (smoothNoise2(u * 0.4, v * 2.5, 111, 8) - 0.5) * 16;
    height = plankEdge ? 90 : 145;
  }

  // 玻璃（清晰畫框＋高光反射＋支援 CTM 連片去內框）
  if (t === 12) {
    const glint1 = Math.abs((u - 0.24) + (v - 0.24)) < 0.09 && u > 0.14 && u < 0.42;
    const glint2 = Math.abs((u - 0.72) + (v - 0.72)) < 0.07 && u > 0.62 && u < 0.82;
    if (!isBorder && !glint1 && !glint2) {
      alpha = 0;
    } else {
      delta = isBorder ? 16 * bevel : 34;
      rough = 20;
      spec = 240;
      if (poly && isBorder) {
        er = 42 * emStrength; eg = 78 * emStrength; eb = 98 * emStrength;
      }
    }
  }

  // 雪塊
  if (t === 13) {
    const drift = smoothNoise2(u, v, 133, 5);
    delta = (drift - 0.5) * 12;
    rough = 190;
    spec = 60;
  }

  // 仙人掌
  if (t === 17 || t === 18) {
    const rib = Math.sin(u * Math.PI * 8);
    delta = t === 17 ? rib * 16 + (nFine > 0.92 ? 32 : 0) : (nLow - 0.5) * 18;
  }

  // 砂岩與陶瓦（柔和沉積沙層，不繪製方框格線）
  if (t === 19 || t === 20 || t === 29) {
    if (t === 29) {
      const waveV = v + smoothNoise2(u, v, 291, 4) * 0.14;
      const band = Math.sin(waveV * Math.PI * 5) * 14 + (nLow - 0.5) * 10;
      delta = band;
      if (Math.sin(waveV * Math.PI * 2.5) > 0.45) {
        r = clamp(r + 16); g = clamp(g - 4); b = clamp(b - 8);
      }
      rough = 185;
    } else {
      const band = v > 0.24 && v < 0.32 ? -14 : (nLow - 0.5) * 16;
      delta = band;
    }
  }

  // 紅磚
  if (t === 21) {
    const row = Math.floor(v * 4);
    const stagger = (row & 1) * 0.5;
    const mortar = (v * 4) % 1 < 0.14 || ((u * 2 + stagger) % 1) < 0.08;
    if (mortar) {
      r = acc.mortar[0]; g = acc.mortar[1]; b = acc.mortar[2];
      delta = (nFine - 0.5) * 8;
      height = 80;
    } else {
      delta = (nLow - 0.5) * 16 + (story ? 4 : 0);
      height = 175;
    }
  }

  // 發光晶石（多角晶面切割＋強 Emissive 自發光）
  if (t === 43) {
    const radial = Math.hypot(u - 0.5, v - 0.5);
    const facet = ((Math.floor((u + v) * 3) + Math.floor((u - v + 1) * 3)) & 1) === 0;
    const highlightCore = radial < 0.24 || isBorder;
    if (highlightCore) {
      r = acc.glow[0]; g = acc.glow[1]; b = acc.glow[2];
      delta = isBorder ? 12 : 16;
    } else if (facet) {
      delta = 14;
    } else {
      delta = -14;
    }
    const glowMul = highlightCore ? 1.0 : facet ? 0.72 : 0.45;
    er = r * glowMul * 0.85 * emStrength;
    eg = g * glowMul * 0.92 * emStrength;
    eb = b * glowMul * 0.90 * emStrength;
    rough = 36;
    height = 230;
    spec = 245;
  }

  // Phase 15：工藝台／家具／建築構件（44..66）
  if (t === 44) {
    // 手藝台頂：工作格線＋刻度邊框
    const gx = Math.floor(u * 4), gy = Math.floor(v * 4);
    if (isBorder || (gx >= 1 && gx <= 2 && gy >= 1 && gy <= 2 && ((Math.floor(u * 12) % 4 === 0) || (Math.floor(v * 12) % 4 === 0)))) {
      delta = -24;
    } else if (u < 0.2 || v < 0.2) delta = 12;
  }
  if (t === 45 || t === 53) {
    // 工藝台側／星盤桌側
    if (v < 0.22) delta = 16;
    else if (Math.abs(u - 0.5) < 0.14 && v > 0.32 && v < 0.78) {
      r = acc.iron[0]; g = acc.iron[1]; b = acc.iron[2];
    }
  }
  if (t === 46) {
    // 熔窯側：爐口橘紅餘燼
    const firebox = Math.abs(u - 0.5) < 0.24 && v > 0.48 && v < 0.86;
    if (firebox) {
      r = 250; g = 132; b = 42;
      er = 245 * emStrength; eg = 112 * emStrength; eb = 32 * emStrength;
      rough = 48; spec = 180;
    } else if ((v * 4) % 1 < 0.12) delta = -16;
  }
  if (t === 48 || t === 49) {
    // 共鳴台：發光青色符文幾何
    const ring = Math.abs(Math.hypot(u - 0.5, v - 0.5) - 0.28) < 0.06;
    if (ring || (t === 49 && Math.abs(v - 0.35) < 0.08 && Math.abs(u - 0.5) < 0.32)) {
      r = acc.glow[0]; g = acc.glow[1]; b = acc.glow[2];
      er = r * 0.9 * emStrength; eg = g * 0.95 * emStrength; eb = b * 0.95 * emStrength;
    }
  }
  if (t === 50) {
    // 煉金鍋頂：冒氣泡青綠藥液
    const radial = Math.hypot(u - 0.5, v - 0.5);
    if (radial > 0.38) { r = 64; g = 70; b = 76; }
    else {
      er = 70 * emStrength; eg = 165 * emStrength; eb = 120 * emStrength;
      if (Math.hypot(u - 0.38, v - 0.44) < 0.07 || Math.hypot(u - 0.62, v - 0.58) < 0.06) delta = 28;
    }
  }
  if (t === 52) {
    // 星盤桌頂：金銅同心圓刻度
    const distR = Math.hypot(u - 0.5, v - 0.5);
    if (Math.abs(distR - 0.32) < 0.04 || Math.abs(u - 0.5) < 0.03 || Math.abs(v - 0.5) < 0.03) {
      r = acc.gold[0]; g = acc.gold[1]; b = acc.gold[2];
      spec = 220; rough = 70;
    }
  }
  if (t === 54 || t === 55) {
    // 儲物箱：深木框＋金銅扣鎖
    if (isBorder) delta = -26;
    else if (t === 54 && Math.abs(u - 0.5) < 0.09 && v > 0.28 && v < 0.52) {
      r = acc.gold[0]; g = acc.gold[1]; b = acc.gold[2]; spec = 210;
    }
  }
  if (t === 57 || t === 60 || t === 66) {
    // 營火 / 燈籠 / 火把：暖琥珀發光核心
    const rad = Math.hypot(u - 0.5, v - (t === 66 ? 0.28 : 0.5));
    if (t === 66) {
      const coreDist = Math.hypot(u - 0.5, v - 0.5);
      alpha = 1;
      if (coreDist < 0.22) {
        r = 255; g = 244; b = 176;
        er = 255 * emStrength; eg = 220 * emStrength; eb = 110 * emStrength;
      } else if (coreDist < 0.44) {
        r = 255; g = 196; b = 76;
        er = 255 * emStrength; eg = 175 * emStrength; eb = 64 * emStrength;
      } else {
        r = 238; g = 128; b = 38;
        er = 225 * emStrength; eg = 112 * emStrength; eb = 32 * emStrength;
      }
      rough = 40; spec = 160;
    } else if (rad < 0.34) {
      er = r * 0.92 * emStrength; eg = g * 0.86 * emStrength; eb = b * 0.72 * emStrength;
      if (rad < 0.16) delta = 22;
    } else if (isBorder) {
      r = 68; g = 74; b = 82;
    }
  }
  if (t === 58 && (u < 0.18 || isBorder)) {
    r = 232; g = 236; b = 228; // 床枕
  }
  if (t === 61 || t === 62) {
    // 玄武石柱：垂直凹槽紋理
    const stripe = Math.floor(u * 8) & 1;
    delta += stripe ? -12 : 10;
  }
  if (t === 63 || t === 64) {
    // 木門 / 活板門：框格鏤空通透窗洞
    const winA = Math.abs(u - 0.33) < 0.12 && v > 0.18 && v < 0.42;
    const winB = Math.abs(u - 0.67) < 0.12 && v > 0.18 && v < 0.42;
    const trapHole = t === 64 && Math.abs(u - 0.5) < 0.22 && Math.abs(v - 0.5) < 0.22 && (Math.abs(u - 0.5) > 0.05 && Math.abs(v - 0.5) > 0.05);
    if ((t === 63 && (winA || winB)) || trapHole) alpha = 0;
    else if (isBorder || (t === 63 && v > 0.48 && v < 0.56)) delta = -20;
  }
  if (t === 65) {
    // 山野晶花（交叉斜片透明貼圖）
    const petal = Math.hypot(u - 0.5, v - 0.32) < 0.22;
    const stem = Math.abs(u - 0.5) < 0.07 && v >= 0.42 && v < 0.96;
    const leaf = v > 0.58 && v < 0.74 && Math.abs(u - 0.5) < 0.22;
    if (!petal && !stem && !leaf) alpha = 0;
    else if (stem || leaf) { r = 68; g = 148; b = 78; }
    else {
      r = 142; g = 242; b = 224;
      er = 86 * emStrength; eg = 188 * emStrength; eb = 172 * emStrength;
    }
  }

  // Phase 16：流體、黑曜石與共鳴晶能機械 (67..76)
  if (t === 67) {
    // 熔岩：橘紅熔漿＋深色凝固裂殼
    const vein = Math.sin(u * 12 + nLow * 6) * Math.cos(v * 12 - nLow * 5);
    if (vein > 0.15) {
      r = 252; g = 132; b = 36;
      er = 240 * emStrength; eg = 96 * emStrength; eb = 24 * emStrength;
    } else {
      r = 128; g = 34; b = 24;
      er = 92 * emStrength; eg = 24 * emStrength; eb = 12 * emStrength;
    }
  }
  if (t === 68) {
    // 溫泉水：柔和流轉玉霧泉流（無刺眼圓點）
    const swirl = Math.sin((u * 2.4 + v * 1.8) * Math.PI + nLow * 3.2) * 12;
    delta = swirl + (nMid - 0.5) * 10;
    alpha = 0.78;
    rough = 28;
    spec = 195;
  }
  if (t === 69) {
    // 黑曜石：紫黑琉璃切面＋晶絲高光
    if ((u + v) > 1.25 && (u + v) < 1.38) { r = 82; g = 58; b = 118; }
    rough = 40; spec = 210;
  }
  if (t >= 71 && t <= 76) {
    // 共鳴晶能方塊家族：發光符文環／能量線
    const edgeRim = Math.abs(u - 0.5) > 0.36 || Math.abs(v - 0.5) > 0.36;
    const center = Math.hypot(u - 0.5, v - 0.5) < 0.18;
    if (edgeRim || center) {
      r = acc.glow[0]; g = acc.glow[1]; b = acc.glow[2];
      er = r * 0.85 * emStrength; eg = g * 0.9 * emStrength; eb = b * 0.95 * emStrength;
      spec = 220;
    }
    if (t === 75 && Math.abs(u - 0.5) < 0.25 && Math.abs(v - 0.5) < 0.25) alpha = 0.85;
  }

  // Phase 17：原創奇幻生態系方塊 (77..90，柔和水彩／青綠山水筆觸)
  if (t === 77) {
    // 星螢菌毯頂：天鵝絨紫藍菌絲毯＋細小星光孢子點綴
    const filament = smoothNoise2(u * 1.5, v * 0.9, 771, 7);
    delta = (filament - 0.5) * 20 * stroke;
    if (filament > 0.73 || (nMid > 0.72 && nFine > 0.78)) {
      r = 128; g = 212; b = 226;
      er = 44 * emStrength; eg = 96 * emStrength; eb = 118 * emStrength;
    }
    rough = 210;
  }
  if (t === 78) {
    // 星螢菌毯側：頂部垂覆紫藍菌毯＋暖褐泥壤
    const overhang = 0.22 + 0.14 * smoothNoise2(u, 0.2, 781, 8);
    if (v < overhang) {
      const topRgb = pack.palette[77];
      r = topRgb[0]; g = topRgb[1]; b = topRgb[2];
      delta = v > overhang - 0.05 ? -8 : 4;
    } else {
      const dirtRgb = pack.palette[2];
      r = dirtRgb[0]; g = dirtRgb[1]; b = dirtRgb[2];
      delta = (nMid - 0.5) * 18;
    }
  }
  if (t === 79) {
    // 星螢蕈柄：溫潤絲質淡紫珠貝縱紋
    delta = Math.sin(u * Math.PI * 6) * 5 + (nLow - 0.5) * 10;
  }
  if (t === 80) {
    // 星螢蕈蓋：深邃紫羅蘭傘面＋柔散星芒孢子（不繪方框硬邊）
    const glowWave = smoothNoise2(u, v, 803, 5);
    const starSpore = glowWave > 0.66 && nFine > 0.84;
    delta = (glowWave - 0.5) * 18 * stroke;
    if (starSpore) {
      r = 152; g = 226; b = 244;
      er = 84 * emStrength; eg = 136 * emStrength; eb = 186 * emStrength;
    } else if (glowWave > 0.64) {
      er = 28 * emStrength; eg = 62 * emStrength; eb = 98 * emStrength;
    }
    rough = 155; spec = 65;
  }
  if (t === 81) {
    // 六角玄武晶柱側：立體火山岩柱縱槽紋理（無方框網格）
    const colWave = Math.cos(u * Math.PI * 6);
    const groove = Math.abs(((u * 3) % 1) - 0.5) < 0.06;
    delta = groove ? -16 * bevel : colWave * 10 * bevel + (nLow - 0.5) * 10;
    rough = 160; spec = 62;
  }
  if (t === 82) {
    // 六角玄武晶柱頂：無縫蜂巢六角岩柱頂面與解理暗縫
    let d1 = 9, d2 = 9;
    for (let ry = -1; ry <= 2; ry++) {
      for (let cx = -1; cx <= 2; cx++) {
        const hx = cx * 0.5 + (ry & 1 ? 0.25 : 0);
        const hy = ry * 0.5;
        const dd = Math.hypot(u - hx, v - hy);
        if (dd < d1) { d2 = d1; d1 = dd; }
        else if (dd < d2) d2 = dd;
      }
    }
    const hexSeam = (d2 - d1) < 0.048;
    delta = hexSeam ? -18 * bevel : (0.26 - d1) * 20 + (nLow - 0.5) * 10;
    rough = 145; spec = 80;
  }
  if (t === 83) {
    // 浮空磁晶岩：沉穩青靛岩層夾帶柔弧青光晶脈（無生硬十字）
    const strata = smoothNoise2(u * 0.7, v * 1.6, 831, 6);
    const vein = Math.abs(Math.sin((u * 1.4 + v * 0.9) * Math.PI * 2 + nLow * 1.6)) < 0.075 && nMid > 0.44;
    delta = (strata - 0.5) * 20;
    if (vein) {
      r = 112; g = 204; b = 198;
      er = 32 * emStrength; eg = 92 * emStrength; eb = 96 * emStrength;
    }
    rough = 175; spec = 65;
  }
  if (t === 84) {
    // 結晶琉璃鹽：柔白琉璃鹽盤多角紋理＋微光結晶閃點
    const pan = smoothNoise2(u, v, 841, 4);
    const seam = Math.abs(pan - 0.52) < 0.032;
    delta = seam ? -10 : (pan - 0.5) * 10 + (nFine > 0.94 ? 14 : 0);
    rough = 42; spec = 205;
  }
  if (t === 85) {
    // 古代海晶燈：雕花海晶菱格紋框架與溫潤翠玉核心光輝
    const lattice = Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.58) < 0.065 || edgeDist < 0.12;
    if (!lattice) {
      er = 74 * emStrength; eg = 172 * emStrength; eb = 160 * emStrength;
      rough = 52; spec = 170;
    } else {
      delta = -18 * bevel;
    }
  }
  if (t === 86) {
    // 緋紅竹竿：朱紅漆竹圓柱陰影＋溫雅金赭竹節環
    const cyl = Math.cos((u - 0.5) * Math.PI) * 16 - 4;
    const node = Math.abs(((v + 0.16) * 3) % 1 - 0.5) < 0.06;
    if (node) { r = 214; g = 178; b = 118; delta = -6; }
    else delta = cyl + (nLow - 0.5) * 10;
    rough = 150; spec = 60;
  }
  if (t === 87) {
    // 緋紅竹葉：秋楓朱紅葉簇剪影＋葉尖暖金微光（不壓方框邊）
    const cluster = smoothNoise2(u, v, 871, 6);
    const curl = Math.sin((u + v) * Math.PI * 3.5) * 0.08 + Math.cos((u - v) * Math.PI * 3.5) * 0.06;
    const leafMask = cluster + curl;
    if (leafMask < 0.30) {
      alpha = 0;
    } else {
      delta = (leafMask - 0.55) * 36 * stroke;
      if (leafMask > 0.76) { r = clamp(r + 22); g = clamp(g + 28); b = clamp(b - 10); }
    }
    height = leafMask * 210;
  }
  if (t === 88 || t === 89) {
    // 琥珀古木：深栗縱向古木樹皮＋金黃松脂細脈
    if (t === 88) {
      const bark = smoothNoise2(u * 2.6, v * 0.48, 881, 7);
      delta = (bark - 0.5) * 28 * stroke + Math.sin(u * Math.PI * 8) * 5;
      if (bark > 0.77) { r = 208; g = 142; b = 54; }
    } else {
      const distC = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
      delta = distC > 0.82 ? -12 : Math.sin(distC * Math.PI * 6) * 10;
    }
  }
  if (t === 90) {
    // 古代琥珀塊：蜜蠟透光漸層與封存金芒（無方框死線）
    const radial = Math.hypot(u - 0.5, v - 0.5);
    const inner = smoothNoise2(u, v, 901, 5);
    delta = (0.45 - radial) * 26 + (nFine > 0.96 ? 18 : 0);
    if (radial < 0.32 || inner > 0.65) {
      er = 128 * emStrength; eg = 82 * emStrength; eb = 22 * emStrength;
    }
    rough = 46; spec = 215;
  }

  // Phase 18：三大原創異界維度方塊 (91..99)
  if (t === 91) {
    // 雲穹青金草：青綠夾淡金柔潤草瓣筆觸
    const tuft = smoothNoise2(u * 1.4, v * 0.8, 911, 7);
    delta = (tuft - 0.5) * 18 * stroke;
    if (tuft > 0.74) { r = 216; g = 210; b = 132; }
  }
  if (t === 92 || t === 93) {
    // 雲穹白石 & 天穹秘銀礦
    const marble = smoothNoise2(u * 0.6, v * 1.5, 921, 6);
    delta = (marble - 0.5) * 18;
    if (t === 93 && (Math.hypot(u - 0.34, v - 0.38) < 0.14 || Math.hypot(u - 0.70, v - 0.64) < 0.13)) {
      r = 126; g = 236; b = 226;
      er = 54 * emStrength; eg = 132 * emStrength; eb = 132 * emStrength;
      rough = 60; spec = 210;
    }
  }
  if (t === 94 || t === 95) {
    // 熾核玄岩 & 熾核炎鋼礦
    const strata = smoothNoise2(u * 1.3, v * 0.7, 941, 7);
    delta = (strata - 0.5) * 20;
    if (t === 95 && (Math.hypot(u - 0.32, v - 0.64) < 0.14 || Math.hypot(u - 0.68, v - 0.34) < 0.14)) {
      r = 242; g = 148; b = 52;
      er = 186 * emStrength; eg = 88 * emStrength; eb = 22 * emStrength;
      rough = 72; spec = 195;
    }
  }
  if (t === 96 || t === 97) {
    // 星淵晶岩 & 星界耀石礦
    const neb = smoothNoise2(u, v, 961, 5);
    delta = (neb - 0.5) * 18;
    if (t === 97 && (Math.hypot(u - 0.35, v - 0.35) < 0.13 || Math.hypot(u - 0.66, v - 0.68) < 0.13)) {
      r = 178; g = 136; b = 246;
      er = 112 * emStrength; eg = 76 * emStrength; eb = 184 * emStrength;
      rough = 48; spec = 230;
    }
  }
  if (t === 98) {
    // 異界星門：流動藍紫星環能量膜
    const distR = Math.hypot(u - 0.5, v - 0.5);
    const swirl = Math.sin(distR * 20 + Math.atan2(v - 0.5, u - 0.5) * 3);
    delta = swirl * 18;
    alpha = 0.78;
    er = 92 * emStrength; eg = 176 * emStrength; eb = 224 * emStrength;
    rough = 24; spec = 240;
  }
  if (t === 99) {
    // 雲穹青金草側：青金柔草垂覆＋雲穹白石岩底
    const overhang = 0.24 + 0.14 * smoothNoise2(u, 0.2, 991, 8);
    if (v < overhang) {
      const topRgb = pack.palette[91];
      r = topRgb[0]; g = topRgb[1]; b = topRgb[2];
      delta = v > overhang - 0.05 ? -8 : 6;
      if (nMid > 0.72) { r = clamp(r + 18); g = clamp(g + 12); }
    } else {
      const stoneRgb = pack.palette[92];
      r = stoneRgb[0]; g = stoneRgb[1]; b = stoneRgb[2];
      delta = (smoothNoise2(u * 0.6, v * 1.5, 921, 6) - 0.5) * 18;
      if (v > overhang && v < overhang + 0.06) delta -= 10;
    }
  }

  // Phase 19：Boss 祭壇、星界紀念碑、雲穹星花、黑曜磚、星淵晶柱 (100..104)
  if (t === 100) {
    // 召喚星壇：玄石祭台＋紫金星紋光環
    const radial = Math.hypot(u - 0.5, v - 0.5);
    const sigil = Math.abs(radial - 0.30) < 0.055 || (Math.abs(u - 0.5) < 0.045 && radial < 0.34) || (Math.abs(v - 0.5) < 0.045 && radial < 0.34);
    if (sigil) {
      r = 216; g = 166; b = 252;
      er = 195 * emStrength; eg = 118 * emStrength; eb = 248 * emStrength;
      rough = 42; spec = 230;
    } else if (isBorder) {
      delta = -16 * bevel;
    }
  }
  if (t === 101) {
    // 星界紀念碑：星輝銘刻白金玉碑
    const obeliskBand = Math.abs(u - 0.5) < 0.14 && v > 0.14 && v < 0.86;
    const rune = obeliskBand && (Math.abs(((v * 5) % 1) - 0.5) < 0.16 || Math.hypot(u - 0.5, v - 0.3) < 0.08);
    if (rune) {
      r = 152; g = 248; b = 238;
      er = 136 * emStrength; eg = 228 * emStrength; eb = 238 * emStrength;
      rough = 36; spec = 235;
    } else {
      delta = (smoothNoise2(u, v, 1011, 5) - 0.5) * 14 + (isBorder ? -12 : 0);
      rough = 85; spec = 160;
    }
  }
  if (t === 102) {
    // 雲穹星花：青白發光星瓣交叉植物
    const dx = u - 0.5, dy = v - 0.32;
    const petal = Math.hypot(dx, dy) < 0.21 || (Math.abs(dx) < 0.28 && Math.abs(dy) < 0.07) || (Math.abs(dy) < 0.28 && Math.abs(dx) < 0.07);
    const stem = Math.abs(u - 0.5) < 0.065 && v >= 0.40 && v < 0.96;
    const leaf = v > 0.60 && v < 0.76 && Math.abs(u - 0.5) < 0.22;
    if (!petal && !stem && !leaf) alpha = 0;
    else if (stem || leaf) { r = 74; g = 164; b = 136; }
    else if (Math.hypot(dx, dy) < 0.09) {
      r = 250; g = 226; b = 148;
      er = 188 * emStrength; eg = 168 * emStrength; eb = 92 * emStrength;
    } else {
      r = 152; g = 238; b = 252;
      er = 92 * emStrength; eg = 188 * emStrength; eb = 224 * emStrength;
    }
  }
  if (t === 103) {
    // 黑曜磚：錯縫黑曜琉璃砌塊＋淡紫晶灰漿
    const row = Math.floor(v * 4);
    const stagger = (row & 1) * 0.5;
    const mortar = (v * 4) % 1 < 0.12 || ((u * 2 + stagger) % 1) < 0.07;
    if (mortar) {
      r = 92; g = 74; b = 124;
      delta = -8;
      height = 88;
    } else {
      delta = (nLow - 0.5) * 12 + ((u + v) > 1.2 && (u + v) < 1.32 ? 14 : 0);
      height = 175;
    }
    rough = 48; spec = 205;
  }
  if (t === 104) {
    // 星淵晶柱：稜面紫藍晶體與內核發光晶脈
    const radial = Math.hypot(u - 0.5, v - 0.5);
    const rib = Math.abs(u - 0.5) < 0.10 || Math.abs(Math.abs(u - 0.5) - Math.abs(v - 0.5)) < 0.06;
    if (radial < 0.22 || rib) {
      r = 186; g = 146; b = 252;
      er = 148 * emStrength; eg = 96 * emStrength; eb = 236 * emStrength;
      delta = 14;
    } else {
      delta = (nLow - 0.5) * 18 - 8;
      er = 54 * emStrength; eg = 32 * emStrength; eb = 96 * emStrength;
    }
    rough = 34; spec = 240; height = 220;
  }

  // 耕地（橫向翻土溝紋）
  if (t === 105) {
    const furrow = Math.sin(v * Math.PI * 8);
    delta = furrow * 18 + (nFine - 0.5) * 14 * grain;
    height = 112 + furrow * 34;
    rough = 235;
  }

  // 四大農作物（cutout 剪影）
  if (t === 106) {
    // 金穗麥田
    const stalk = Math.abs(((u * 4) % 1) - 0.5) < 0.14 && v > 0.16;
    const ear = stalk && v > 0.18 && v < 0.54;
    if (!stalk) alpha = 0;
    else if (ear) { r = 236; g = 204; b = 82; delta = (nFine - 0.5) * 18; }
    else { r = 138; g = 166; b = 68; delta = (nLow - 0.5) * 14; }
    rough = 210;
  }
  if (t === 107) {
    // 星光果藤
    const stem = Math.abs(u - 0.5) < 0.08 && v > 0.25;
    const leaf = Math.hypot(u - 0.30, v - 0.62) < 0.16 || Math.hypot(u - 0.70, v - 0.58) < 0.16;
    const fruit = Math.hypot(u - 0.5, v - 0.34) < 0.18 || Math.hypot(u - 0.34, v - 0.44) < 0.10;
    if (!stem && !leaf && !fruit) alpha = 0;
    else if (fruit) { r = 252; g = 224; b = 96; er = 130 * emStrength; eg = 110 * emStrength; eb = 36 * emStrength; }
    else { r = 74; g = 148; b = 84; delta = (nLow - 0.5) * 16; }
  }
  if (t === 108) {
    // 螢光茶叢
    const bush = Math.hypot(u - 0.5, (v - 0.62) * 1.1) < 0.36;
    const bud = Math.hypot(u - 0.38, v - 0.44) < 0.09 || Math.hypot(u - 0.64, v - 0.48) < 0.09 || Math.hypot(u - 0.50, v - 0.34) < 0.08;
    if (!bush && !bud) alpha = 0;
    else if (bud) { r = 128; g = 250; b = 218; er = 82 * emStrength; eg = 185 * emStrength; eb = 152 * emStrength; }
    else { r = 56; g = 138; b = 104; delta = (nMid - 0.5) * 20; }
  }
  if (t === 109) {
    // 寒霜雪蓮
    const stem = Math.abs(u - 0.5) < 0.07 && v > 0.48;
    const petal = Math.hypot((u - 0.5) * 1.05, (v - 0.42) * 1.35) < 0.30;
    const core = Math.hypot(u - 0.5, v - 0.40) < 0.11;
    if (!stem && !petal) alpha = 0;
    else if (core) { r = 156; g = 236; b = 255; er = 110 * emStrength; eg = 175 * emStrength; eb = 225 * emStrength; }
    else if (petal) { r = 228; g = 244; b = 255; delta = (nLow - 0.5) * 12; er = 48 * emStrength; eg = 76 * emStrength; eb = 102 * emStrength; }
    else { r = 98; g = 154; b = 148; }
  }

  // 星紋附魔台頂面（黑曜紫紅符文毯）
  if (t === 110) {
    const rune = Math.abs(Math.abs(u - 0.5) + Math.abs(v - 0.5) - 0.28) < 0.045;
    const corner = (u < 0.16 || u > 0.84) && (v < 0.16 || v > 0.84);
    if (corner) { r = 72; g = 248; b = 255; er = 90 * emStrength; eg = 185 * emStrength; eb = 220 * emStrength; }
    else if (rune) { r = 242; g = 204; b = 108; er = 128 * emStrength; eg = 96 * emStrength; eb = 32 * emStrength; }
    else { r = 112; g = 52; b = 156; delta = (nLow - 0.5) * 16; }
    rough = 90; spec = 150; height = 185;
  }

  // 星光信標柱核心
  if (t === 111) {
    const edge = u < 0.14 || u > 0.86 || v < 0.14 || v > 0.86;
    const core = Math.hypot(u - 0.5, v - 0.5) < 0.26;
    if (edge) { r = 56; g = 74; b = 96; rough = 85; spec = 180; }
    else if (core) { r = 224; g = 255; b = 252; er = 210 * emStrength; eg = 248 * emStrength; eb = 240 * emStrength; }
    else { r = 102; g = 226; b = 236; er = 120 * emStrength; eg = 196 * emStrength; eb = 208 * emStrength; }
    height = 215;
  }

  // v3.2 鐵軌、動力軌、漏斗搬運槽、壓力板、延遲中繼器、聲波感測器、活塞重門 (112..118)
  if (t === 112) {
    const railBar = Math.abs(u - 0.24) < 0.085 || Math.abs(u - 0.76) < 0.085;
    const tie = ((v * 4) % 1) > 0.25 && ((v * 4) % 1) < 0.62 && u > 0.10 && u < 0.90;
    if (railBar) {
      r = 184; g = 196; b = 206; delta = (nFine - 0.5) * 14;
      rough = 72; spec = 210; height = 210;
    } else if (tie) {
      r = 122; g = 88; b = 56; delta = (nLow - 0.5) * 18;
      rough = 215; height = 140;
    } else {
      r = 66; g = 72; b = 78; delta = (nMid - 0.5) * 12;
      height = 96;
    }
  }
  if (t === 113) {
    const railBar = Math.abs(u - 0.24) < 0.085 || Math.abs(u - 0.76) < 0.085;
    const coil = Math.abs(u - 0.5) < 0.11;
    const tie = ((v * 4) % 1) > 0.25 && ((v * 4) % 1) < 0.62 && u > 0.10 && u < 0.90;
    if (railBar) {
      r = 240; g = 196; b = 78; rough = 52; spec = 230; height = 215;
      er = 92 * emStrength; eg = 62 * emStrength; eb = 18 * emStrength;
    } else if (coil) {
      r = 112; g = 242; b = 238; er = 148 * emStrength; eg = 216 * emStrength; eb = 220 * emStrength;
      rough = 48; spec = 235; height = 190;
    } else if (tie) {
      r = 116; g = 82; b = 56; delta = (nLow - 0.5) * 16;
    } else {
      r = 56; g = 60; b = 68;
    }
  }
  if (t === 114) {
    const rim = u < 0.15 || u > 0.85 || v < 0.15 || v > 0.85;
    const pit = u > 0.28 && u < 0.72 && v > 0.28 && v < 0.72;
    const rivet = (Math.abs(u - 0.09) < 0.035 || Math.abs(u - 0.91) < 0.035) && (Math.abs(v - 0.14) < 0.04 || Math.abs(v - 0.86) < 0.04);
    if (rivet) { r = 178; g = 192; b = 204; height = 220; }
    else if (pit) { r = 34; g = 38; b = 44; delta = (nLow - 0.5) * 10; height = 40; }
    else if (rim) { r = 116; g = 126; b = 136; delta = (nFine - 0.5) * 16; rough = 92; spec = 175; height = 196; }
    else { r = 74; g = 82; b = 92; delta = (nMid - 0.5) * 12; rough = 110; spec = 145; height = 128; }
  }
  if (t === 115) {
    const trim = u < 0.12 || u > 0.88 || v < 0.12 || v > 0.88;
    const groove = Math.abs(u - 0.5) < 0.16 && Math.abs(v - 0.5) < 0.16;
    if (trim) { r = 82; g = 212; b = 214; er = 54 * emStrength; eg = 136 * emStrength; eb = 148 * emStrength; }
    else if (groove) { r = 148; g = 166; b = 178; delta = -10; height = 120; }
    else { delta = (nFine - 0.5) * 14; rough = 96; spec = 160; height = 168; }
  }
  if (t === 116) {
    const border = u < 0.10 || u > 0.90 || v < 0.10 || v > 0.90;
    const pip = Math.abs(v - 0.5) < 0.12 && (Math.abs(u - 0.28) < 0.06 || Math.abs(u - 0.44) < 0.06 || Math.abs(u - 0.60) < 0.06 || Math.abs(u - 0.76) < 0.06);
    if (pip) { r = 112; g = 246; b = 232; er = 142 * emStrength; eg = 224 * emStrength; eb = 214 * emStrength; height = 220; }
    else if (border) { r = 46; g = 58; b = 74; delta = -8; }
    else { delta = (nLow - 0.5) * 18; rough = 104; spec = 145; }
  }
  if (t === 117) {
    const rad = Math.hypot(u - 0.5, v - 0.5);
    const ring1 = Math.abs(rad - 0.19) < 0.045;
    const ring2 = Math.abs(rad - 0.35) < 0.045;
    if (ring1 || ring2 || rad < 0.09) {
      r = 118; g = 236; b = 252; er = 132 * emStrength; eg = 212 * emStrength; eb = 236 * emStrength;
      rough = 36; spec = 235;
    } else {
      r = 42; g = 62; b = 88; delta = (nMid - 0.5) * 14;
    }
  }
  if (t === 118) {
    const bar = Math.abs(v - 0.5) < 0.10 || Math.abs(v - 0.22) < 0.05 || Math.abs(v - 0.78) < 0.05;
    const lock = Math.abs(u - 0.5) < 0.10 && Math.abs(v - 0.5) < 0.16;
    if (lock) { r = 242; g = 186; b = 72; er = 112 * emStrength; eg = 78 * emStrength; eb = 22 * emStrength; height = 225; }
    else if (bar) { r = 98; g = 110; b = 124; rough = 68; spec = 210; height = 200; }
    else { r = 52; g = 60; b = 72; delta = (nFine - 0.5) * 16; rough = 88; spec = 175; }
  }

  return {
    r: clamp(r + delta),
    g: clamp(g + delta),
    b: clamp(b + delta),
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
