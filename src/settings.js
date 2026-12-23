// 玩家設定與本機儲存（含範圍夾限與無 localStorage 時的記憶體降級）。
import { DEFAULT_PLAYER_SKIN, normalizePlayerSkin } from './skins.js';

export const SETTINGS_KEY = 'atw.settings.v1';
export const LEGACY_SETTINGS_KEY = 'bth.settings.v1';

export const DEFAULT_SETTINGS = Object.freeze({
  radius: 4,
  fog: 'far',
  pack: 'horizon_ink',
  texRes: 32,
  shaderPreset: 'high',
  weatherMode: 'auto',
  worldDifficulty: 'normal',
  survivalDifficulty: 'classic',
  showAllRecipes: true,
  looseCaveCeiling: false,
  directPickup: false,
  musicEnabled: true,
  quality: 1,
  showStats: true,
  fov: 70,
  sensitivity: 1,
  invertY: false,
  volume: 0.7,
  language: 'zh-Hant',
  reducedMotion: false,
  playerName: '',
  playerSkin: DEFAULT_PLAYER_SKIN,
  signalingUrl: '',
  iceServers: '',
  showBeacons: true,
  showViewmodel: true,
});

const clamp = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

export function clampSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const q = Number(s.quality);
  const pack = s.pack === 'astral_poly' || s.pack === 'terracotta_storybook' || s.pack === 'custom'
    ? s.pack
    : DEFAULT_SETTINGS.pack;
  const shaderPreset = (s.shaderPreset === 'low' || s.shaderPreset === 'medium' || s.shaderPreset === 'high' || s.shaderPreset === 'ultra')
    ? s.shaderPreset
    : DEFAULT_SETTINGS.shaderPreset;
  const weatherMode = s.weatherMode === 'clear' || s.weatherMode === 'mist' || s.weatherMode === 'rain' ||
    s.weatherMode === 'storm' || s.weatherMode === 'snow' || s.weatherMode === 'sandstorm' || s.weatherMode === 'stardust'
    ? s.weatherMode
    : DEFAULT_SETTINGS.weatherMode;
  const worldDifficulty = s.worldDifficulty === 'peaceful' || s.worldDifficulty === 'hardcore'
    ? s.worldDifficulty
    : DEFAULT_SETTINGS.worldDifficulty;
  return {
    radius: Math.round(clamp(s.radius, 1, 8, DEFAULT_SETTINGS.radius)),
    fog: s.fog === 'normal' || s.fog === 'far' || s.fog === 'off' ? s.fog : DEFAULT_SETTINGS.fog,
    pack,
    texRes: Number(s.texRes) === 16 ? 16 : DEFAULT_SETTINGS.texRes,
    shaderPreset,
    weatherMode,
    worldDifficulty,
    survivalDifficulty: s.survivalDifficulty === 'full' ? 'full' : DEFAULT_SETTINGS.survivalDifficulty,
    showAllRecipes: typeof s.showAllRecipes === 'boolean' ? s.showAllRecipes : DEFAULT_SETTINGS.showAllRecipes,
    looseCaveCeiling: typeof s.looseCaveCeiling === 'boolean' ? s.looseCaveCeiling : DEFAULT_SETTINGS.looseCaveCeiling,
    directPickup: typeof s.directPickup === 'boolean' ? s.directPickup : DEFAULT_SETTINGS.directPickup,
    musicEnabled: typeof s.musicEnabled === 'boolean' ? s.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
    quality: q === 0.5 || q === 0.75 || q === 1 || q === 1.5 ? q : DEFAULT_SETTINGS.quality,
    showStats: typeof s.showStats === 'boolean' ? s.showStats : DEFAULT_SETTINGS.showStats,
    fov: Math.round(clamp(s.fov, 50, 100, DEFAULT_SETTINGS.fov)),
    sensitivity: Math.round(clamp(s.sensitivity, 0.2, 3, DEFAULT_SETTINGS.sensitivity) * 10) / 10,
    invertY: typeof s.invertY === 'boolean' ? s.invertY : DEFAULT_SETTINGS.invertY,
    volume: Math.round(clamp(s.volume, 0, 1, DEFAULT_SETTINGS.volume) * 100) / 100,
    language: s.language === 'en' ? 'en' : 'zh-Hant',
    reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    playerName: typeof s.playerName === 'string' ? s.playerName.trim().slice(0, 20) : DEFAULT_SETTINGS.playerName,
    playerSkin: normalizePlayerSkin(s.playerSkin),
    signalingUrl: typeof s.signalingUrl === 'string' && /^https?:\/\//i.test(s.signalingUrl.trim())
      ? s.signalingUrl.trim().replace(/\/+$/, '').slice(0, 200)
      : DEFAULT_SETTINGS.signalingUrl,
    iceServers: typeof s.iceServers === 'string' ? s.iceServers.trim().slice(0, 400) : DEFAULT_SETTINGS.iceServers,
    showBeacons: typeof s.showBeacons === 'boolean' ? s.showBeacons : DEFAULT_SETTINGS.showBeacons,
    showViewmodel: typeof s.showViewmodel === 'boolean' ? s.showViewmodel : DEFAULT_SETTINGS.showViewmodel,
  };
}

export function loadSettings(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const raw = storage?.getItem(SETTINGS_KEY) || storage?.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.fog === undefined && Number(parsed.radius) === 2) {
      return clampSettings({ ...parsed, radius: DEFAULT_SETTINGS.radius });
    }
    return clampSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const clean = clampSettings(settings);
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
