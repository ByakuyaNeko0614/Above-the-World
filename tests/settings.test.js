import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_KEY, clampSettings, loadSettings, saveSettings, DEFAULT_SETTINGS } from '../src/settings.js';

test('settings 預設值與範圍夾限正確', () => {
  assert.equal(DEFAULT_SETTINGS.radius, 4);
  assert.equal(DEFAULT_SETTINGS.fog, 'far');
  assert.equal(DEFAULT_SETTINGS.pack, 'horizon_ink');
  assert.equal(DEFAULT_SETTINGS.texRes, 32);
  assert.equal(DEFAULT_SETTINGS.shaderPreset, 'high');
  assert.equal(DEFAULT_SETTINGS.weatherMode, 'auto');
  assert.equal(DEFAULT_SETTINGS.survivalDifficulty, 'classic');
  assert.equal(DEFAULT_SETTINGS.showAllRecipes, true);
  assert.equal(DEFAULT_SETTINGS.looseCaveCeiling, false);
  assert.equal(DEFAULT_SETTINGS.directPickup, false);
  assert.equal(DEFAULT_SETTINGS.musicEnabled, true);

  const d = clampSettings({});
  assert.equal(d.radius, 4);
  assert.equal(d.fog, 'far');
  assert.equal(d.pack, 'horizon_ink');
  assert.equal(d.texRes, 32);
  assert.equal(d.shaderPreset, 'high');
  assert.equal(d.weatherMode, 'auto');

  const s = clampSettings({ radius: 99, fog: 'ultra', quality: 0.3, fov: 150, sensitivity: 0.01, volume: -2, invertY: 'yes', language: 'fr' });
  assert.equal(s.radius, 8);
  assert.equal(s.fog, 'far');
  assert.equal(s.quality, DEFAULT_SETTINGS.quality);
  assert.equal(s.fov, 100);
  assert.equal(s.sensitivity, 0.2);
  assert.equal(s.volume, 0);
  assert.equal(s.invertY, false);
  assert.equal(s.language, 'zh-Hant');

  const s2 = clampSettings({ radius: 0, fog: 'normal', quality: 0.5, fov: 10, sensitivity: 9, volume: 3, invertY: true, language: 'en' });
  assert.equal(s2.radius, 1);
  assert.equal(s2.fog, 'normal');
  assert.equal(s2.quality, 0.5);
  assert.equal(s2.fov, 50);
  assert.equal(s2.sensitivity, 3);
  assert.equal(s2.volume, 1);
  assert.equal(s2.invertY, true);
  assert.equal(s2.language, 'en');
  assert.equal(s2.reducedMotion, false);
  assert.equal(clampSettings({ reducedMotion: true }).reducedMotion, true);
  assert.equal(clampSettings({ fog: 'off' }).fog, 'off');
  assert.equal(clampSettings({ pack: 'astral_poly', texRes: 16 }).pack, 'astral_poly');
  assert.equal(clampSettings({ pack: 'terracotta_storybook', texRes: 16 }).texRes, 16);
  assert.equal(clampSettings({ pack: 'unknown_pack', texRes: 64 }).pack, 'horizon_ink');
  assert.equal(clampSettings({ pack: 'custom', texRes: 64 }).pack, 'custom');
  assert.equal(clampSettings({ pack: 'custom', texRes: 64 }).texRes, 32);
  assert.equal(clampSettings({ shaderPreset: 'low' }).shaderPreset, 'low');
  assert.equal(clampSettings({ shaderPreset: 'ultra', weatherMode: 'storm' }).shaderPreset, 'ultra');
  assert.equal(clampSettings({ shaderPreset: 'ultra', weatherMode: 'storm' }).weatherMode, 'storm');
  assert.equal(clampSettings({ shaderPreset: 'extreme', weatherMode: 'tornado' }).shaderPreset, 'high');
  assert.equal(clampSettings({ shaderPreset: 'extreme', weatherMode: 'tornado' }).weatherMode, 'auto');
  assert.equal(clampSettings({ survivalDifficulty: 'full', showAllRecipes: false }).survivalDifficulty, 'full');
  assert.equal(clampSettings({ survivalDifficulty: 'full', showAllRecipes: false }).showAllRecipes, false);
  assert.equal(clampSettings({ looseCaveCeiling: true, directPickup: true }).looseCaveCeiling, true);
  assert.equal(clampSettings({ looseCaveCeiling: true, directPickup: true }).directPickup, true);
  assert.equal(clampSettings({ musicEnabled: false }).musicEnabled, false);
  assert.equal(clampSettings({ quality: 1.5 }).quality, 1.5);
  assert.equal(clampSettings({ quality: 2 }).quality, DEFAULT_SETTINGS.quality);

  const mem = new Map();
  const mockStore = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(saveSettings({ shaderPreset: 'low' }, mockStore), true);
  assert.equal(loadSettings(mockStore).shaderPreset, 'low');
});

test('settings 讀取壞掉或缺少的 storage 不會崩潰', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  assert.deepEqual(loadSettings(broken), DEFAULT_SETTINGS);
  assert.equal(saveSettings({ fov: 85 }, broken), false);
});

test('settings 自動將 v1.0 舊版 radius=2 升級為預設 4，並保留新版設定', () => {
  const legacyStorage = { getItem: () => JSON.stringify({ radius: 2, fov: 75 }) };
  const upgraded = loadSettings(legacyStorage);
  assert.equal(upgraded.radius, 4);
  assert.equal(upgraded.fog, 'far');
  assert.equal(upgraded.fov, 75);

  const modernStorage = { getItem: () => JSON.stringify({ radius: 2, fog: 'far' }) };
  const preserved = loadSettings(modernStorage);
  assert.equal(preserved.radius, 2);
  assert.equal(preserved.fog, 'far');
});

test('R2.1 SETTINGS_KEY 為 atw.settings.v1 並相容 bth.settings.v1 回退遷移', () => {
  assert.equal(SETTINGS_KEY, 'atw.settings.v1');

  const mem = new Map([
    ['bth.settings.v1', JSON.stringify({ fov: 88, radius: 2, language: 'en' })],
  ]);
  const store = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };

  // Fallback reads bth.settings.v1 when atw.settings.v1 is absent (and upgrades legacy radius=2)
  const fromLegacy = loadSettings(store);
  assert.equal(fromLegacy.fov, 88);
  assert.equal(fromLegacy.radius, 4);
  assert.equal(fromLegacy.language, 'en');

  // Saving writes to atw.settings.v1, and atw.settings.v1 takes precedence over bth.settings.v1
  assert.equal(saveSettings({ fov: 95, radius: 6, language: 'zh-Hant' }, store), true);
  assert.ok(mem.has('atw.settings.v1'));
  const fromModern = loadSettings(store);
  assert.equal(fromModern.fov, 95);
  assert.equal(fromModern.radius, 6);
  assert.equal(fromModern.language, 'zh-Hant');
});
