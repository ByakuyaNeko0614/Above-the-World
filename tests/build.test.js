import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle, buildHtml } from '../tools/build.mjs';
import { BLOCKS } from '../src/blocks.js';
import { ATLAS_ROWS } from '../src/mesh.js';
import { serialize, deserialize } from '../src/save.js';

test('bundle 拓撲順序正確且語法有效', () => {
  const { js, order } = bundle();
  assert.equal(order.at(-1), 'main.js');
  for (const mod of ['constants.js', 'pack.js', 'items.js', 'fishing.js', 'dimPhenomena.js', 'crafting.js', 'stations.js', 'icons.js', 'falling.js', 'fluid.js', 'entities.js', 'glider.js', 'resonance.js', 'rails.js', 'events.js', 'loot.js', 'structures.js', 'dimensions.js', 'music.js', 'lighting.js', 'weather.js', 'shaders.js', 'blockEntities.js', 'world.js', 'skins.js', 'settings.js', 'waypoints.js', 'state.js', 'ai.js', 'combat.js', 'bosses.js', 'enchanting.js', 'farming.js', 'relics.js', 'vehicles.js', 'codex.js', 'viewmodel.js', 'i18n.js', 'commands.js', 'save.js', 'storage.js', 'npc.js', 'quests.js', 'encyclopedia.js', 'hud.js', 'menu.js', 'input.js', 'workerPool.js', 'actions.js', 'protocol.js', 'net.js', 'game.js']) {
    assert.ok(order.includes(mod), `缺少模組 ${mod}`);
  }
  assert.ok(order.indexOf('constants.js') < order.indexOf('world.js'));
  assert.ok(order.indexOf('structures.js') < order.indexOf('npc.js'));
  assert.ok(order.indexOf('structures.js') < order.indexOf('quests.js'));
  assert.ok(order.indexOf('npc.js') < order.indexOf('game.js'));
  assert.ok(order.indexOf('quests.js') < order.indexOf('game.js'));
  assert.ok(order.indexOf('world.js') < order.indexOf('game.js'));
  assert.ok(!/^\s*(import|export)\s/m.test(js));
});

test('循環 import 會被偵測', () => {
  const files = {
    'main.js': "import { a } from './a.js';\n",
    'a.js': "import { b } from './b.js';\nexport const a = 1;\n",
    'b.js': "import { a } from './a.js';\nexport const b = 2;\n",
  };
  assert.throws(() => bundle('main.js', f => files[f]), /循環/);
});

test('buildHtml 產出完整單檔且不含 type="module"', () => {
  const { html } = buildHtml();
  assert.ok(html.includes('atwDiagnostics'));
  assert.ok(html.includes('horizonDiagnostics'));
  assert.ok(html.includes('<title>Above the World'));
  assert.ok(!html.includes('href="style.css"') && !html.includes('src="main.js"'));
  assert.ok(!html.includes('type="module"'));
  assert.ok(html.includes('v3.2'));
  assert.ok(!html.includes('purgeExpired'), 'server/signaling-worker.js 不得被打包進 index.html');
  const wikiPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'wiki.html');
  const wikiHtml = readFileSync(wikiPath, 'utf8');
  assert.ok(!wikiHtml.includes('https://fonts.googleapis') && !wikiHtml.includes('https://fonts.gstatic'));
  assert.ok(!/https?:\/\/cdn\./i.test(wikiHtml), 'wiki.html 不得包含外部 CDN 連結');
  const sigPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'server', 'signaling-worker.js');
  const sigLines = readFileSync(sigPath, 'utf8').trimEnd().split(/\r?\n/).length;
  assert.ok(sigLines < 100, `signaling-worker.js 應小於 100 行，實際 ${sigLines}`);
  assert.ok(!html.includes('https://fonts.googleapis') && !html.includes('https://fonts.gstatic'));
  assert.ok(!/https?:\/\/cdn\./i.test(html), '離線單檔不得包含外部 CDN 連結');
  assert.ok(BLOCKS.length >= 90, '應包含 Phase 19 新增方塊 ID 85..89');
  assert.ok(ATLAS_ROWS >= 15, `ATLAS_ROWS 應 >= 15，實際 ${ATLAS_ROWS}`);
  const mBundle = bundle('models.js');
  assert.equal(mBundle.order.at(-1), 'models.js');
  const aiBundle = bundle('ai.js');
  assert.equal(aiBundle.order.at(-1), 'ai.js');

  // save.js preserves defeatedBosses
  const saved = serialize({
    id: 'w_boss_save',
    name: 'Boss Save',
    seed: 123,
    player: { x: 0, y: 70, z: 0 },
    defeatedBosses: ['overworld:8,65,8', 'sylvan_heartwarden'],
  });
  const loaded = deserialize(saved);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.data.defeatedBosses, ['overworld:8,65,8', 'sylvan_heartwarden']);
});
