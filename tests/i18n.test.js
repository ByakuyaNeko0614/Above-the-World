import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS } from '../src/blocks.js';
import { RECIPES } from '../src/inventory.js';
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
  assert.equal(zhBiomes.length, 14);
  for (const id of zhBiomes) {
    assert.ok(localizedBiomeName(id, 'zh-Hant').length > 0);
    assert.ok(localizedBiomeName(id, 'en').length > 0);
  }
});
