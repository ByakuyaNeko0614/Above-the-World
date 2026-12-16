import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCKS } from '../src/blocks.js';
import { ITEMS } from '../src/items.js';
import { RECIPES } from '../src/inventory.js';
import { BOSS_DEFS } from '../src/bosses.js';
import { STRINGS, COMPASS, BIOMES, t, localizedBlockName, localizedRecipeName, localizedBiomeName } from '../src/i18n.js';

test('i18n 繁中與英文鍵值完全一致', () => {
  const zhKeys = Object.keys(STRINGS['zh-Hant']).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(enKeys, zhKeys);
  assert.equal(COMPASS['zh-Hant'].length, 8);
  assert.equal(COMPASS.en.length, 8);
  assert.equal(t('en', 'pickedSlot', { slot: 2, name: 'Stone' }), 'Slot 2: Stone');
});

test('所有方塊與配方皆有繁中／英文名稱', () => {
  for (const b of BLOCKS) {
    assert.ok(localizedBlockName(b.id, 'zh-Hant').length > 0);
    assert.ok(localizedBlockName(b.id, 'en').length > 0);
  }
  for (const r of RECIPES) {
    assert.ok(localizedRecipeName(r, 'zh-Hant').length > 0);
    assert.ok(localizedRecipeName(r, 'en').length > 0);
  }
});

test('所有生態域皆有繁中／英文名稱', () => {
  const zhBiomes = Object.keys(BIOMES['zh-Hant']).sort();
  const enBiomes = Object.keys(BIOMES.en).sort();
  assert.deepEqual(enBiomes, zhBiomes);
  assert.equal(zhBiomes.length, 21);
  for (const id of zhBiomes) {
    assert.ok(localizedBiomeName(id, 'zh-Hant').length > 0);
    assert.ok(localizedBiomeName(id, 'en').length > 0);
  }
});

test('src/index.html 所有 data-i18n 鍵值皆存在於繁中與英文字典', () => {
  const htmlPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.html');
  const html = readFileSync(htmlPath, 'utf8');
  const keys = [...html.matchAll(/data-i18n="([A-Za-z0-9_]+)"/g)].map(m => m[1]);
  assert.ok(keys.length > 0, 'src/index.html 應包含 data-i18n 屬性');
  for (const k of keys) {
    assert.ok(Object.hasOwn(STRINGS['zh-Hant'], k), `STRINGS['zh-Hant'] 缺少鍵值 ${k}`);
    assert.ok(Object.hasOwn(STRINGS.en, k), `STRINGS.en 缺少鍵值 ${k}`);
  }
});

test('R2.1 UI 字串與 src/index.html 不含舊版 Beyond the Horizon / 無盡之境品牌字樣', () => {
  const htmlPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.html');
  const html = readFileSync(htmlPath, 'utf8');
  assert.ok(!/beyond\s+the\s+horizon/i.test(html), 'src/index.html 不得殘留 Beyond the Horizon');
  assert.ok(!html.includes('無盡之境'), 'src/index.html 不得殘留 無盡之境');
  assert.ok(html.includes('Above the World'), 'src/index.html 應包含 Above the World');

  for (const [k, v] of Object.entries(STRINGS.en)) {
    assert.ok(!/beyond\s+the\s+horizon/i.test(v), `STRINGS.en.${k} 不可殘留舊品牌名`);
  }
  for (const [k, v] of Object.entries(STRINGS['zh-Hant'])) {
    assert.ok(!/beyond\s+the\s+horizon/i.test(v) && !v.includes('無盡之境'), `STRINGS['zh-Hant'].${k} 不可殘留舊品牌名`);
  }
});

test('Phase 19.6 所有 Boss、遺物 1090..1097 與 Boss HUD 雙語鍵值完整', () => {
  for (let id = 1090; id <= 1097; id++) {
    const it = ITEMS[id];
    assert.ok(it && it.name && it.enName, `道具 ${id} 須具備雙語名稱`);
  }
  for (const [bossId, def] of Object.entries(BOSS_DEFS)) {
    const key = def.i18nKey || `boss_${bossId}`;
    const hasLocale = (Object.hasOwn(STRINGS['zh-Hant'], key) && Object.hasOwn(STRINGS.en, key))
      || (Boolean(def.name) && Boolean(def.enName));
    assert.ok(hasLocale, `Boss ${bossId} 須具備雙語名稱`);
  }
  for (const k of ['bossDefeated', 'bossAwakened', 'bossPhase']) {
    if (Object.hasOwn(STRINGS['zh-Hant'], k) || Object.hasOwn(STRINGS.en, k)) {
      assert.ok(Object.hasOwn(STRINGS['zh-Hant'], k) && Object.hasOwn(STRINGS.en, k));
    }
  }
});

test('R1–R4 新增道具 1098..1116 與雙語鍵值完整性', () => {
  for (let id = 1098; id <= 1116; id++) {
    const it = ITEMS[id];
    assert.ok(it && it.name && it.enName && it.desc && it.enDesc, `道具 ${id} 須具備完整雙語名稱與說明`);
  }
  for (const k of [
    'rendererLocalStatus', 'requiresKilnNotice', 'armorBroke',
    'creativeTitle', 'clearHotbarBtn', 'settlementProtected',
    'questLogTitle', 'npcNoNearby', 'companionTitle', 'stance_holdLantern',
  ]) {
    assert.ok(Object.hasOwn(STRINGS['zh-Hant'], k), `STRINGS['zh-Hant'] 缺少 ${k}`);
    assert.ok(Object.hasOwn(STRINGS.en, k), `STRINGS.en 缺少 ${k}`);
  }
});
