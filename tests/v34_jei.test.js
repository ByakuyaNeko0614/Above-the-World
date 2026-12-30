import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { B } from '../src/constants.js';
import {
  JEI_CATEGORIES,
  getEncyclopediaIndex,
  getEntryDoc,
  classifyEntry,
  getEntryGuide,
  searchEncyclopediaEntries,
} from '../src/encyclopedia.js';

test('JEI encyclopedia covers all 279 blocks and items with ZH/EN docs and valid categories', () => {
  const idx = getEncyclopediaIndex();
  assert.equal(idx.entries.length, 279);
  const validCats = new Set(JEI_CATEGORIES.filter(c => c !== 'all'));

  for (const id of idx.entries) {
    const zh = getEntryDoc(id, 'zh-Hant');
    const en = getEntryDoc(id, 'en');
    assert.ok(typeof zh === 'string' && zh.trim().length >= 8, `entry ${id} missing ZH doc`);
    assert.ok(typeof en === 'string' && en.trim().length >= 8, `entry ${id} missing EN doc`);
    const cat = classifyEntry(id);
    assert.ok(validCats.has(cat), `entry ${id} invalid category: ${cat}`);
  }
});

test('JEI chained recipe/uses navigation: Log -> Planks -> Stick -> Torch -> FlareOrb and DiamondOre -> Diamond -> Sword/EnchantTable', () => {
  // Chain 1: Oak Log (5) -> Planks (10) -> Stick (1000) -> Torch (55) -> FlareOrb (1048)
  const log = getEntryGuide(B.Log);
  assert.ok(log.useOutputIds.includes(B.Planks), 'Log crafts into Planks');
  assert.ok(log.rel.fuelSec > 0, 'Log has fuel value');

  const planks = getEntryGuide(B.Planks);
  assert.ok(planks.obtainRecipes.some(r => r.cost.some(([id]) => id === B.Log)), 'Planks craftable from Log');
  assert.ok(planks.useOutputIds.includes(1000), 'Planks crafts into Stick (1000)');
  assert.ok(planks.useOutputIds.includes(B.ArtisanBench), 'Planks crafts into ArtisanBench');

  const stick = getEntryGuide(1000);
  assert.ok(stick.obtainRecipes.some(r => r.cost.some(([id]) => id === B.Planks)), 'Stick craftable from Planks');
  assert.ok(stick.useOutputIds.includes(B.Torch), 'Stick crafts into Torch');

  const torch = getEntryGuide(B.Torch);
  assert.ok(torch.obtainRecipes.length >= 2, 'Torch has coal & charcoal recipes');
  assert.ok(torch.rel.links.some(l => l.id === 1048), 'Torch links FlareOrb (1048)');

  // Chain 2: DiamondOre (24) -> Diamond (1005) -> DiamondSword (1098) & EnchantTable (95)
  const diaOre = getEntryGuide(B.DiamondOre);
  assert.equal(diaOre.rel.breaksInto?.id, 1005);
  assert.equal(diaOre.rel.smeltTo?.id, 1005);
  assert.equal(diaOre.useRecipes.some(r => r.station === 'kiln' && r.out[0] === 1005), false, 'dedupes kiln smeltTo recipe from useRecipes');

  const dia = getEntryGuide(1005);
  assert.ok(dia.smeltFrom.some(s => s.id === B.DiamondOre), 'Diamond smeltFrom DiamondOre');
  assert.equal(dia.obtainRecipes.some(r => r.station === 'kiln' && r.cost.length === 1 && r.cost[0][0] === B.DiamondOre), false, 'dedupes kiln smeltFrom recipe from obtainRecipes');
  assert.ok(dia.useOutputIds.includes(1098), 'Diamond crafts DiamondSword');
  assert.ok(dia.useOutputIds.includes(B.EnchantTable), 'Diamond crafts EnchantTable');
  assert.ok(dia.rel.affixes.length >= 2, 'Diamond lists Resonance Altar affixes');
});

test('JEI searchEncyclopediaEntries filters by ZH/EN name, usage doc, ID, and category', () => {
  assert.equal(searchEncyclopediaEntries('', 'zh-Hant', 'all').length, 279);
  assert.ok(searchEncyclopediaEntries('鑽石', 'zh-Hant', 'all').includes(1005));
  assert.ok(searchEncyclopediaEntries('Diamond', 'en', 'all').includes(B.DiamondOre));
  assert.ok(searchEncyclopediaEntries('22° 斜插', 'zh-Hant', 'all').includes(B.Torch));
  assert.ok(searchEncyclopediaEntries('#1005', 'zh-Hant', 'all').includes(1005));

  const techIds = searchEncyclopediaEntries('', 'zh-Hant', 'tech');
  assert.ok(techIds.includes(B.ArtisanBench));
  assert.ok(techIds.includes(B.HopperChute));
  assert.ok(!techIds.includes(B.Grass));

  const farmIds = searchEncyclopediaEntries('', 'zh-Hant', 'farming');
  assert.ok(farmIds.includes(B.Farmland));
  assert.ok(farmIds.includes(1124));
});

test('src/index.html and src/input.js contain JEI dialog markup and stacked key routing', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  for (const id of ['invJeiBtn', 'jeiDialog', 'jeiBackBtn', 'jeiFwdBtn', 'jeiHero', 'jeiTabs', 'jeiContent', 'jeiSearch', 'jeiItemGrid', 'jeiBookmarkWrap']) {
    assert.ok(html.includes(`id="${id}"`), `src/index.html missing #${id}`);
  }
  const inputJs = readFileSync(new URL('../src/input.js', import.meta.url), 'utf8');
  const jeiIdx = inputJs.indexOf("if ($('jeiDialog')?.open)");
  const invIdx = inputJs.indexOf("if ($('invDialog').open)");
  assert.ok(jeiIdx > 0 && invIdx > 0 && jeiIdx < invIdx, 'input.js must handle #jeiDialog before #invDialog');
  assert.match(inputJs, /e\.code === 'KeyU' \|\| e\.code === 'KeyI'/);
  assert.match(inputJs, /callbacks\.onDodgeRoll\?\.\(\)/);
});
