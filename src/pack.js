// 原創風格化材質包管理器與自訂包驗證（純邏輯，不碰 DOM）。
export const PACK_FORMAT = 'beyond-the-horizon-pack';
export const PACK_VERSION = 1;
export const CUSTOM_PACK_KEY = 'bth.customPack.v1';
export const PACK_IDS = Object.freeze(['horizon_ink', 'astral_poly', 'terracotta_storybook']);

export const DEFAULT_TILES_RGB = Object.freeze([
  [104, 162, 114], // 0 草頂
  [124, 96, 68],   // 1 草側
  [126, 95, 67],   // 2 泥土
  [112, 134, 138], // 3 石頭
  [226, 208, 164], // 4 沙子
  [116, 84, 56],   // 5 原木側
  [172, 134, 86],  // 6 原木頂
  [72, 132, 86],   // 7 樹葉
  [58, 152, 178],  // 8 水
  [52, 60, 66],    // 9 基岩
  [108, 122, 126], // 10 鵝卵石
  [184, 146, 98],  // 11 木板
  [208, 240, 244], // 12 玻璃
  [240, 246, 248], // 13 雪塊
  [128, 132, 134], // 14 礫石
  [108, 130, 134], // 15 煤礦
  [110, 132, 136], // 16 鐵礦
  [68, 142, 88],   // 17 仙人掌側
  [92, 162, 98],   // 18 仙人掌頂
  [214, 190, 144], // 19 砂岩側
  [224, 202, 158], // 20 砂岩頂
  [172, 90, 74],   // 21 紅磚
  [162, 222, 238], // 22 冰
  [72, 54, 42],    // 23 雲杉原木側
  [138, 104, 72],  // 24 雲杉原木頂
  [44, 92, 74],    // 25 雲杉葉
  [54, 64, 74],    // 26 深板岩
  [62, 72, 82],    // 27 金礦
  [56, 66, 76],    // 28 鑽石礦
  [184, 108, 78],  // 29 陶瓦
  [202, 118, 72],  // 30 紅沙
  [94, 76, 50],    // 31 叢林原木側
  [148, 118, 74],  // 32 叢林原木頂
  [46, 128, 72],   // 33 叢林葉
  [230, 226, 212], // 34 樺木原木側
  [202, 186, 150], // 35 樺木原木頂
  [120, 174, 88],  // 36 樺木葉
  [70, 48, 58],    // 37 櫻花原木側
  [198, 140, 150], // 38 櫻花原木頂
  [242, 172, 196], // 39 櫻花葉
  [148, 162, 174], // 40 黏土
  [168, 164, 82],  // 41 莽原草頂
  [128, 96, 68],   // 42 莽原草側
  [104, 240, 224], // 43 發光晶石
  [182, 144, 96],  // 44 手藝台頂
  [146, 108, 68],  // 45 手藝台側
  [92, 98, 106],   // 46 熔窯側
  [78, 84, 92],    // 47 熔窯頂
  [68, 86, 104],   // 48 共鳴台頂
  [54, 72, 94],    // 49 共鳴台側
  [64, 152, 138],  // 50 煉金鍋頂
  [66, 72, 78],    // 51 煉金鍋側
  [162, 138, 102], // 52 星盤桌頂
  [126, 98, 66],   // 53 星盤桌側
  [168, 128, 76],  // 54 儲物箱側
  [178, 136, 82],  // 55 儲物箱頂
  [176, 140, 94],  // 56 告示牌
  [240, 148, 52],  // 57 營火
  [84, 158, 146],  // 58 床鋪頂
  [168, 128, 82],  // 59 床鋪側
  [250, 212, 122], // 60 燈籠
  [62, 68, 76],    // 61 玄武石柱側
  [76, 84, 94],    // 62 玄武石柱頂
  [164, 124, 78],  // 63 木門
  [158, 118, 74],  // 64 活板門
  [116, 208, 182], // 65 晶花
  [252, 198, 96],  // 66 火把
  [238, 92, 32],   // 67 熔岩
  [92, 208, 202],  // 68 溫泉水
  [36, 28, 48],    // 69 黑曜石
  [212, 196, 168], // 70 風車葉輪
  [54, 92, 146],   // 71 太陽聚晶板
  [76, 194, 212],  // 72 共鳴柱
  [148, 224, 246], // 73 稜鏡
  [94, 204, 178],  // 74 浮力平台
  [82, 176, 218],  // 75 光束閘門
  [164, 126, 242], // 76 傳送陣
]);

export const BUILTIN_PACKS = Object.freeze({
  horizon_ink: Object.freeze({
    id: 'horizon_ink',
    mode: 'ink',
    palette: DEFAULT_TILES_RGB,
    accents: Object.freeze({
      coal: [34, 42, 46],
      iron: [198, 158, 128],
      gold: [242, 204, 74],
      diamond: [98, 242, 240],
      glow: [218, 255, 248],
      blossom: [255, 214, 228],
      mortar: [216, 212, 200],
      moss: [76, 134, 72],
      birchMark: [52, 58, 62],
    }),
    brush: Object.freeze({ grain: 0.72, bevel: 0.45, stroke: 1.0, emissive: 1.0 }),
  }),
  astral_poly: Object.freeze({
    id: 'astral_poly',
    mode: 'poly',
    palette: Object.freeze([
      [74, 166, 136],  // 0 草頂
      [96, 86, 82],    // 1 草側
      [94, 82, 78],    // 2 泥土
      [92, 106, 132],  // 3 石頭
      [212, 202, 168], // 4 沙子
      [94, 74, 68],    // 5 原木側
      [154, 128, 108], // 6 原木頂
      [56, 138, 112],  // 7 樹葉
      [48, 118, 204],  // 8 水
      [38, 42, 58],    // 9 基岩
      [84, 98, 124],   // 10 鵝卵石
      [158, 128, 102], // 11 木板
      [182, 240, 252], // 12 玻璃
      [226, 238, 252], // 13 雪塊
      [106, 114, 132], // 14 礫石
      [88, 102, 128],  // 15 煤礦
      [90, 104, 130],  // 16 鐵礦
      [56, 146, 116],  // 17 仙人掌側
      [84, 176, 138],  // 18 仙人掌頂
      [196, 182, 146], // 19 砂岩側
      [212, 198, 162], // 20 砂岩頂
      [148, 86, 98],   // 21 紅磚
      [148, 214, 248], // 22 冰
      [64, 54, 62],    // 23 雲杉原木側
      [126, 102, 106], // 24 雲杉原木頂
      [38, 102, 92],   // 25 雲杉葉
      [44, 52, 74],    // 26 深板岩
      [52, 60, 84],    // 27 金礦
      [46, 54, 76],    // 28 鑽石礦
      [164, 102, 96],  // 29 陶瓦
      [186, 104, 82],  // 30 紅沙
      [78, 72, 62],    // 31 叢林原木側
      [134, 116, 92],  // 32 叢林原木頂
      [42, 132, 104],  // 33 叢林葉
      [216, 224, 232], // 34 樺木原木側
      [184, 186, 182], // 35 樺木原木頂
      [102, 172, 128], // 36 樺木葉
      [62, 48, 74],    // 37 櫻花原木側
      [184, 136, 168], // 38 櫻花原木頂
      [228, 162, 218], // 39 櫻花葉
      [126, 142, 166], // 40 黏土
      [152, 158, 92],  // 41 莽原草頂
      [98, 86, 78],    // 42 莽原草側
      [112, 246, 244], // 43 發光晶石
      [164, 134, 108], // 44 手藝台頂
      [126, 98, 82],   // 45 手藝台側
      [74, 84, 108],   // 46 熔窯側
      [62, 70, 92],    // 47 熔窯頂
      [56, 78, 112],   // 48 共鳴台頂
      [48, 66, 98],    // 49 共鳴台側
      [78, 168, 156],  // 50 煉金鍋頂
      [58, 64, 84],    // 51 煉金鍋側
      [148, 132, 124], // 52 星盤桌頂
      [108, 92, 84],   // 53 星盤桌側
      [146, 118, 88],  // 54 儲物箱側
      [156, 126, 94],  // 55 儲物箱頂
      [154, 128, 102], // 56 告示牌
      [252, 156, 64],  // 57 營火
      [92, 146, 184],  // 58 床鋪頂
      [144, 118, 96],  // 59 床鋪側
      [255, 224, 136], // 60 燈籠
      [54, 62, 84],    // 61 玄武石柱側
      [68, 78, 102],   // 62 玄武石柱頂
      [146, 116, 88],  // 63 木門
      [138, 110, 84],  // 64 活板門
      [136, 224, 232], // 65 晶花
      [255, 212, 112], // 66 火把
      [250, 98, 42],   // 67 熔岩
      [98, 222, 218],  // 68 溫泉水
      [30, 26, 52],    // 69 黑曜石
      [204, 198, 186], // 70 風車葉輪
      [48, 86, 158],   // 71 太陽聚晶板
      [88, 212, 232],  // 72 共鳴柱
      [164, 238, 255], // 73 稜鏡
      [104, 226, 196], // 74 浮力平台
      [94, 192, 242],  // 75 光束閘門
      [178, 136, 255], // 76 傳送陣
    ]),
    accents: Object.freeze({
      coal: [28, 32, 46],
      iron: [184, 176, 168],
      gold: [252, 216, 86],
      diamond: [110, 248, 255],
      glow: [232, 255, 255],
      blossom: [248, 206, 244],
      mortar: [188, 198, 220],
      moss: [66, 158, 134],
      birchMark: [48, 56, 76],
    }),
    brush: Object.freeze({ grain: 0.45, bevel: 0.95, stroke: 0.65, emissive: 1.15 }),
  }),
  terracotta_storybook: Object.freeze({
    id: 'terracotta_storybook',
    mode: 'storybook',
    palette: Object.freeze([
      [134, 178, 92],  // 0 草頂
      [146, 106, 72],  // 1 草側
      [148, 104, 68],  // 2 泥土
      [162, 154, 140], // 3 石頭
      [238, 212, 152], // 4 沙子
      [144, 96, 58],   // 5 原木側
      [192, 144, 88],  // 6 原木頂
      [92, 148, 72],   // 7 樹葉
      [62, 164, 214],  // 8 水
      [72, 68, 66],    // 9 基岩
      [152, 142, 128], // 10 鵝卵石
      [202, 152, 92],  // 11 木板
      [216, 244, 248], // 12 玻璃
      [248, 246, 240], // 13 雪塊
      [164, 150, 134], // 14 礫石
      [158, 150, 136], // 15 煤礦
      [160, 152, 138], // 16 鐵礦
      [88, 156, 82],   // 17 仙人掌側
      [114, 180, 96],  // 18 仙人掌頂
      [226, 192, 134], // 19 砂岩側
      [236, 206, 152], // 20 砂岩頂
      [188, 94, 72],   // 21 紅磚
      [172, 224, 242], // 22 冰
      [96, 66, 44],    // 23 雲杉原木側
      [158, 114, 72],  // 24 雲杉原木頂
      [58, 108, 68],   // 25 雲杉葉
      [78, 76, 82],    // 26 深板岩
      [86, 84, 90],    // 27 金礦
      [80, 78, 84],    // 28 鑽石礦
      [194, 108, 72],  // 29 陶瓦
      [216, 124, 74],  // 30 紅沙
      [118, 86, 52],   // 31 叢林原木側
      [168, 126, 74],  // 32 叢林原木頂
      [64, 142, 62],   // 33 叢林葉
      [238, 232, 214], // 34 樺木原木側
      [212, 190, 146], // 35 樺木原木頂
      [142, 186, 84],  // 36 樺木葉
      [84, 56, 62],    // 37 櫻花原木側
      [214, 148, 154], // 38 櫻花原木頂
      [250, 178, 198], // 39 櫻花葉
      [172, 174, 182], // 40 黏土
      [184, 172, 82],  // 41 莽原草頂
      [148, 104, 68],  // 42 莽原草側
      [116, 238, 212], // 43 發光晶石
      [204, 154, 96],  // 44 手藝台頂
      [164, 118, 72],  // 45 手藝台側
      [112, 104, 98],  // 46 熔窯側
      [98, 92, 86],    // 47 熔窯頂
      [84, 104, 118],  // 48 共鳴台頂
      [72, 88, 104],   // 49 共鳴台側
      [74, 162, 136],  // 50 煉金鍋頂
      [82, 78, 76],    // 51 煉金鍋側
      [186, 148, 102], // 52 星盤桌頂
      [146, 106, 68],  // 53 星盤桌側
      [188, 140, 80],  // 54 儲物箱側
      [198, 148, 86],  // 55 儲物箱頂
      [192, 148, 94],  // 56 告示牌
      [246, 146, 54],  // 57 營火
      [212, 112, 92],  // 58 床鋪頂
      [184, 136, 84],  // 59 床鋪側
      [252, 206, 110], // 60 燈籠
      [76, 78, 84],    // 61 玄武石柱側
      [92, 94, 100],   // 62 玄武石柱頂
      [186, 136, 82],  // 63 木門
      [176, 130, 78],  // 64 活板門
      [124, 214, 168], // 65 晶花
      [254, 198, 92],  // 66 火把
      [242, 96, 36],   // 67 熔岩
      [106, 214, 196], // 68 溫泉水
      [48, 36, 56],    // 69 黑曜石
      [226, 206, 172], // 70 風車葉輪
      [62, 102, 156],  // 71 太陽聚晶板
      [82, 192, 204],  // 72 共鳴柱
      [158, 224, 238], // 73 稜鏡
      [102, 212, 176], // 74 浮力平台
      [92, 184, 216],  // 75 光束閘門
      [168, 128, 232], // 76 傳送陣
    ]),
    accents: Object.freeze({
      coal: [48, 46, 48],
      iron: [212, 166, 126],
      gold: [248, 206, 68],
      diamond: [104, 236, 236],
      glow: [228, 255, 246],
      blossom: [255, 224, 232],
      mortar: [232, 224, 208],
      moss: [96, 152, 74],
      birchMark: [72, 64, 58],
    }),
    brush: Object.freeze({ grain: 0.60, bevel: 0.75, stroke: 0.85, emissive: 0.95 }),
  }),
});

const clampByte = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
const clampF = (v, lo, hi, fb) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
};

export function validateCustomPack(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return { ok: false, error: '材質包 JSON 解析失敗' };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: '材質包格式無效' };
  }
  if (obj.format !== PACK_FORMAT) {
    return { ok: false, error: '這不是 Beyond the Horizon 材質包' };
  }
  if (obj.version !== PACK_VERSION) {
    return { ok: false, error: `不支援的材質包版本（v${obj.version}）` };
  }
  const baseStyle = PACK_IDS.includes(obj.baseStyle) ? obj.baseStyle : 'horizon_ink';
  const nameRaw = typeof obj.name === 'string' ? obj.name.trim() : '';
  const name = nameRaw ? nameRaw.slice(0, 40) : '自訂風格包';
  const resolution = Number(obj.resolution) === 16 ? 16 : 32;

  const paletteOverrides = {};
  if (obj.paletteOverrides !== undefined) {
    if (!obj.paletteOverrides || typeof obj.paletteOverrides !== 'object' || Array.isArray(obj.paletteOverrides)) {
      return { ok: false, error: 'paletteOverrides 格式無效' };
    }
    for (const [k, rgb] of Object.entries(obj.paletteOverrides)) {
      const idx = Number(k);
      if (!Number.isInteger(idx) || idx < 0 || idx >= DEFAULT_TILES_RGB.length) continue;
      if (!Array.isArray(rgb) || rgb.length !== 3 || !rgb.every(c => Number.isFinite(Number(c)))) {
        return { ok: false, error: `tile ${k} 的 RGB 色票無效` };
      }
      paletteOverrides[idx] = [clampByte(rgb[0]), clampByte(rgb[1]), clampByte(rgb[2])];
    }
  }

  const baseBrush = BUILTIN_PACKS[baseStyle].brush;
  const rawBrush = obj.brush && typeof obj.brush === 'object' ? obj.brush : {};
  const brush = {
    grain: clampF(rawBrush.grain, 0, 1.5, baseBrush.grain),
    bevel: clampF(rawBrush.bevel, 0, 1.5, baseBrush.bevel),
    stroke: clampF(rawBrush.stroke, 0, 1.5, baseBrush.stroke),
    emissive: clampF(rawBrush.emissive, 0, 2.0, baseBrush.emissive),
  };

  return {
    ok: true,
    pack: {
      format: PACK_FORMAT,
      version: PACK_VERSION,
      name,
      baseStyle,
      resolution,
      paletteOverrides,
      brush,
    },
  };
}

export function exportPackTemplate(styleId = 'horizon_ink') {
  const base = BUILTIN_PACKS[styleId] ?? BUILTIN_PACKS.horizon_ink;
  return JSON.stringify({
    format: PACK_FORMAT,
    version: PACK_VERSION,
    name: `Custom (${base.id})`,
    baseStyle: base.id,
    resolution: 32,
    brush: { ...base.brush },
    paletteOverrides: {
      0: [...base.palette[0]],
      3: [...base.palette[3]],
      8: [...base.palette[8]],
      43: [...base.palette[43]],
    },
  }, null, 2);
}

export function resolvePack(packId, customPack = null) {
  if (packId === 'custom' && customPack) {
    const check = validateCustomPack(customPack);
    if (check.ok) {
      const base = BUILTIN_PACKS[check.pack.baseStyle] ?? BUILTIN_PACKS.horizon_ink;
      const palette = base.palette.map((rgb, i) => check.pack.paletteOverrides[i] ?? rgb);
      return {
        id: 'custom',
        name: check.pack.name,
        mode: base.mode,
        palette,
        accents: base.accents,
        brush: check.pack.brush,
      };
    }
  }
  return BUILTIN_PACKS[packId] ?? BUILTIN_PACKS.horizon_ink;
}
