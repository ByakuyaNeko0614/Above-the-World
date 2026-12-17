// 玩家獨立皮膚系統：8 套原創造型預設、自訂色票、立體髮型／披風／飾品疊層與網路緊湊編碼（純邏輯，不碰 DOM）。

export const HAIR_STYLES = Object.freeze(['short', 'long', 'ponytail', 'hood', 'crown', 'hat']);
export const CLOAK_STYLES = Object.freeze(['none', 'scarf', 'cape', 'backpack', 'wings']);

export const PLAYER_SKIN_PRESETS = Object.freeze([
  Object.freeze({
    id: 'seiran_explorer',
    name: '青嵐旅人',
    enName: 'Seiran Explorer',
    skinTone: '#e6c3a5',
    hairColor: '#23303d',
    hairStyle: 'short',
    eyeColor: '#1b5e6b',
    shirtColor: '#2d7a78',
    accentColor: '#e6bd80',
    pantsColor: '#2b3b44',
    bootsColor: '#453226',
    cloakStyle: 'scarf',
    cloakColor: '#d98a5b',
  }),
  Object.freeze({
    id: 'astral_mage',
    name: '星象學者',
    enName: 'Astral Scholar',
    skinTone: '#edd1b8',
    hairColor: '#cfd9f2',
    hairStyle: 'hood',
    eyeColor: '#5c4ee6',
    shirtColor: '#2a2f66',
    accentColor: '#f2c864',
    pantsColor: '#1f2347',
    bootsColor: '#362d54',
    cloakStyle: 'cape',
    cloakColor: '#3e3582',
  }),
  Object.freeze({
    id: 'forge_artisan',
    name: '熾核工匠',
    enName: 'Forge Artisan',
    skinTone: '#d6a482',
    hairColor: '#6b3222',
    hairStyle: 'short',
    eyeColor: '#8c3b19',
    shirtColor: '#4a3d3b',
    accentColor: '#eb7a38',
    pantsColor: '#2d2829',
    bootsColor: '#211c1c',
    cloakStyle: 'backpack',
    cloakColor: '#7a5438',
  }),
  Object.freeze({
    id: 'sakura_ranger',
    name: '櫻林遊俠',
    enName: 'Sakura Ranger',
    skinTone: '#f2d6c4',
    hairColor: '#d97b93',
    hairStyle: 'ponytail',
    eyeColor: '#4d7a47',
    shirtColor: '#3c6e57',
    accentColor: '#f5b8c8',
    pantsColor: '#33473d',
    bootsColor: '#4f3a2e',
    cloakStyle: 'scarf',
    cloakColor: '#e89eb2',
  }),
  Object.freeze({
    id: 'abyss_diver',
    name: '深海潛行者',
    enName: 'Abyssal Diver',
    skinTone: '#cfa98f',
    hairColor: '#182b3a',
    hairStyle: 'short',
    eyeColor: '#42e8e0',
    shirtColor: '#1c3b52',
    accentColor: '#5ce6de',
    pantsColor: '#15293b',
    bootsColor: '#233c4d',
    cloakStyle: 'backpack',
    cloakColor: '#2d5c73',
  }),
  Object.freeze({
    id: 'aether_pilot',
    name: '雲穹翼手',
    enName: 'Aether Aviator',
    skinTone: '#ebd0ba',
    hairColor: '#8c5e3c',
    hairStyle: 'hat',
    eyeColor: '#2c7da0',
    shirtColor: '#d8e6ed',
    accentColor: '#5ec4cc',
    pantsColor: '#3f5363',
    bootsColor: '#593e2e',
    cloakStyle: 'wings',
    cloakColor: '#7fe3e8',
  }),
  Object.freeze({
    id: 'amber_druid',
    name: '琥珀德魯伊',
    enName: 'Amber Druid',
    skinTone: '#deb999',
    hairColor: '#4a5c32',
    hairStyle: 'long',
    eyeColor: '#c98a2c',
    shirtColor: '#6b7038',
    accentColor: '#e8a838',
    pantsColor: '#453e2c',
    bootsColor: '#382a1e',
    cloakStyle: 'cape',
    cloakColor: '#526130',
  }),
  Object.freeze({
    id: 'obsidian_knight',
    name: '黑曜騎士',
    enName: 'Obsidian Knight',
    skinTone: '#cca68d',
    hairColor: '#1f1c26',
    hairStyle: 'crown',
    eyeColor: '#b366ff',
    shirtColor: '#2b2838',
    accentColor: '#9f78eb',
    pantsColor: '#1e1c29',
    bootsColor: '#16141f',
    cloakStyle: 'cape',
    cloakColor: '#4c3473',
  }),
]);

export const DEFAULT_PLAYER_SKIN = Object.freeze({ ...PLAYER_SKIN_PRESETS[0] });

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanHex(val, fallback) {
  if (typeof val === 'string') {
    const t = val.trim();
    if (HEX_RE.test(t)) return t.toLowerCase();
  }
  return fallback;
}

export function normalizePlayerSkin(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const presetObj = PLAYER_SKIN_PRESETS.find(p => p.id === s.preset || p.id === s.id) || PLAYER_SKIN_PRESETS[0];
  return {
    preset: presetObj.id,
    skinTone: cleanHex(s.skinTone, presetObj.skinTone),
    hairColor: cleanHex(s.hairColor, presetObj.hairColor),
    hairStyle: HAIR_STYLES.includes(s.hairStyle) ? s.hairStyle : presetObj.hairStyle,
    eyeColor: cleanHex(s.eyeColor, presetObj.eyeColor),
    shirtColor: cleanHex(s.shirtColor, presetObj.shirtColor),
    accentColor: cleanHex(s.accentColor, presetObj.accentColor),
    pantsColor: cleanHex(s.pantsColor, presetObj.pantsColor),
    bootsColor: cleanHex(s.bootsColor, presetObj.bootsColor),
    cloakStyle: CLOAK_STYLES.includes(s.cloakStyle) ? s.cloakStyle : presetObj.cloakStyle,
    cloakColor: cleanHex(s.cloakColor, presetObj.cloakColor),
  };
}

function hashString(str) {
  let h = 2166136261;
  const s = String(str ?? 'player');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function skinFromId(idOrName) {
  const h = hashString(idOrName || 'explorer');
  const preset = PLAYER_SKIN_PRESETS[h % PLAYER_SKIN_PRESETS.length];
  const hairStyle = HAIR_STYLES[(h >>> 4) % HAIR_STYLES.length];
  const cloakStyle = CLOAK_STYLES[(h >>> 8) % CLOAK_STYLES.length];
  return normalizePlayerSkin({
    preset: preset.id,
    hairStyle: (h & 7) === 0 ? preset.hairStyle : hairStyle,
    cloakStyle: (h & 3) === 0 ? preset.cloakStyle : cloakStyle,
  });
}

export function hexToRgb01(hex, fallback = [0.7, 0.7, 0.7]) {
  if (typeof hex !== 'string' || !HEX_RE.test(hex.trim())) return [...fallback];
  const n = parseInt(hex.trim().slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function scaleRgb(rgb, k) {
  return [
    Math.max(0, Math.min(1, rgb[0] * k)),
    Math.max(0, Math.min(1, rgb[1] * k)),
    Math.max(0, Math.min(1, rgb[2] * k)),
  ];
}

export function skinToRigPalette(skinInput) {
  const skin = normalizePlayerSkin(skinInput);
  const skinTone = hexToRgb01(skin.skinTone, [0.9, 0.76, 0.65]);
  const shirt = hexToRgb01(skin.shirtColor, [0.22, 0.50, 0.48]);
  const pants = hexToRgb01(skin.pantsColor, [0.18, 0.24, 0.28]);
  const boots = hexToRgb01(skin.bootsColor, [0.25, 0.18, 0.14]);
  const accent = hexToRgb01(skin.accentColor, [0.9, 0.74, 0.48]);
  const eye = hexToRgb01(skin.eyeColor, [0.12, 0.36, 0.42]);
  return {
    body: shirt,
    head: skinTone,
    armL: shirt,
    armR: shirt,
    legL: pants,
    legR: pants,
    limb: pants,
    accent,
    belly: accent,
    belt: boots,
    eye: [0.96, 0.97, 0.99],
    pupil: eye,
    snout: scaleRgb(skinTone, 0.88),
  };
}

export function skinToOverlayBoxes(skinInput) {
  const skin = normalizePlayerSkin(skinInput);
  const skinCol = hexToRgb01(skin.skinTone, [0.9, 0.76, 0.65]);
  const hairCol = hexToRgb01(skin.hairColor, [0.16, 0.18, 0.22]);
  const accentCol = hexToRgb01(skin.accentColor, [0.9, 0.74, 0.48]);
  const bootsCol = hexToRgb01(skin.bootsColor, [0.25, 0.18, 0.14]);
  const cloakCol = hexToRgb01(skin.cloakColor, [0.45, 0.38, 0.62]);

  const headBoxes = [
    // 頭頂與後腦基礎髮量
    { offset: [0, 0.455, 0.01], size: [0.49, 0.11, 0.49], color: hairCol },
    { offset: [0, 0.24, 0.215], size: [0.48, 0.38, 0.08], color: hairCol },
    { offset: [-0.22, 0.30, 0.04], size: [0.06, 0.26, 0.38], color: hairCol },
    { offset: [0.22, 0.30, 0.04], size: [0.06, 0.26, 0.38], color: hairCol },
    { offset: [0, 0.39, -0.225], size: [0.44, 0.10, 0.06], color: hairCol },
  ];

  if (skin.hairStyle === 'long') {
    headBoxes.push(
      { offset: [0, 0.02, 0.23], size: [0.46, 0.42, 0.09], color: hairCol },
      { offset: [-0.22, 0.10, 0.06], size: [0.07, 0.34, 0.32], color: hairCol },
      { offset: [0.22, 0.10, 0.06], size: [0.07, 0.34, 0.32], color: hairCol },
    );
  } else if (skin.hairStyle === 'ponytail') {
    headBoxes.push(
      { offset: [0, 0.29, 0.29], size: [0.14, 0.14, 0.10], color: accentCol },
      { offset: [0, 0.08, 0.34], size: [0.16, 0.40, 0.12], color: hairCol },
    );
  } else if (skin.hairStyle === 'hood') {
    headBoxes.push(
      { offset: [0, 0.48, 0.02], size: [0.54, 0.10, 0.54], color: cloakCol },
      { offset: [0, 0.24, 0.25], size: [0.54, 0.48, 0.08], color: cloakCol },
      { offset: [-0.255, 0.24, 0.01], size: [0.06, 0.48, 0.50], color: cloakCol },
      { offset: [0.255, 0.24, 0.01], size: [0.06, 0.48, 0.50], color: cloakCol },
      { offset: [0, 0.45, -0.23], size: [0.52, 0.08, 0.06], color: accentCol },
    );
  } else if (skin.hairStyle === 'crown') {
    headBoxes.push(
      { offset: [0, 0.51, 0], size: [0.50, 0.07, 0.50], color: accentCol },
      { offset: [0, 0.57, -0.22], size: [0.12, 0.10, 0.06], color: accentCol },
      { offset: [0, 0.57, -0.235], size: [0.06, 0.06, 0.04], color: [0.52, 0.96, 0.98] },
      { offset: [-0.18, 0.56, -0.22], size: [0.07, 0.07, 0.05], color: accentCol },
      { offset: [0.18, 0.56, -0.22], size: [0.07, 0.07, 0.05], color: accentCol },
    );
  } else if (skin.hairStyle === 'hat') {
    headBoxes.push(
      { offset: [0, 0.49, 0], size: [0.76, 0.05, 0.76], color: cloakCol },
      { offset: [0, 0.60, 0], size: [0.48, 0.19, 0.48], color: cloakCol },
      { offset: [0, 0.535, 0], size: [0.50, 0.06, 0.50], color: accentCol },
    );
  }

  const torsoBoxes = [];
  if (skin.cloakStyle === 'scarf') {
    torsoBoxes.push(
      { offset: [0, 0.44, 0], size: [0.62, 0.14, 0.36], color: cloakCol },
      { offset: [0.14, 0.22, 0.19], size: [0.18, 0.38, 0.07], color: cloakCol },
    );
  } else if (skin.cloakStyle === 'cape') {
    torsoBoxes.push(
      { offset: [0, 0.02, 0.19], size: [0.58, 0.92, 0.07], color: cloakCol },
      { offset: [0, 0.42, 0.16], size: [0.60, 0.10, 0.10], color: accentCol },
    );
  } else if (skin.cloakStyle === 'backpack') {
    torsoBoxes.push(
      { offset: [0, 0.10, 0.24], size: [0.44, 0.54, 0.22], color: cloakCol },
      { offset: [0, 0.39, 0.24], size: [0.46, 0.12, 0.24], color: accentCol },
    );
  } else if (skin.cloakStyle === 'wings') {
    torsoBoxes.push(
      { offset: [-0.24, 0.16, 0.22], size: [0.36, 0.58, 0.06], color: cloakCol },
      { offset: [0.24, 0.16, 0.22], size: [0.36, 0.58, 0.06], color: cloakCol },
      { offset: [0, 0.26, 0.18], size: [0.22, 0.22, 0.08], color: accentCol },
    );
  }

  return {
    head: headBoxes,
    torso: torsoBoxes,
    armL: [
      { offset: [0, -0.52, 0], size: [0.205, 0.16, 0.205], color: skinCol },
      { offset: [0, -0.41, 0], size: [0.22, 0.07, 0.22], color: accentCol },
    ],
    armR: [
      { offset: [0, -0.52, 0], size: [0.205, 0.16, 0.205], color: skinCol },
      { offset: [0, -0.41, 0], size: [0.22, 0.07, 0.22], color: accentCol },
    ],
    legL: [
      { offset: [0, -0.56, -0.02], size: [0.235, 0.22, 0.27], color: bootsCol },
    ],
    legR: [
      { offset: [0, -0.56, -0.02], size: [0.235, 0.22, 0.27], color: bootsCol },
    ],
  };
}

export function skinSwatchColor(skinInput) {
  const skin = normalizePlayerSkin(skinInput);
  return skin.accentColor || skin.shirtColor || '#86fae8';
}

export function packSkin(skinInput) {
  const s = normalizePlayerSkin(skinInput);
  return [
    s.preset,
    s.skinTone,
    s.hairColor,
    s.hairStyle,
    s.eyeColor,
    s.shirtColor,
    s.accentColor,
    s.pantsColor,
    s.bootsColor,
    s.cloakStyle,
    s.cloakColor,
  ];
}

export function unpackSkin(raw) {
  if (Array.isArray(raw)) {
    return normalizePlayerSkin({
      preset: raw[0],
      skinTone: raw[1],
      hairColor: raw[2],
      hairStyle: raw[3],
      eyeColor: raw[4],
      shirtColor: raw[5],
      accentColor: raw[6],
      pantsColor: raw[7],
      bootsColor: raw[8],
      cloakStyle: raw[9],
      cloakColor: raw[10],
    });
  }
  return normalizePlayerSkin(raw);
}
