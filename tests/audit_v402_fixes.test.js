import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { B } from '../src/constants.js';
import { serialize, deserialize } from '../src/save.js';
import { paintLayerTexture } from '../src/blockDsl.js';
import { extractJsonFromText, compileBlueprint, buildAiSystemPrompt } from '../src/mapBlueprint.js';
import { getPresetById, composeBlueprintFromPrompt } from '../src/mapPresets.js';
import { SYNERGY_PAIRS, classifyEntry } from '../src/encyclopedia.js';
import { STRINGS } from '../src/i18n.js';
import { CRAFTING_RECIPES } from '../src/crafting.js';
import { SMELT_MAP } from '../src/stations.js';
import { CUSTOM_BLOCK_DEFS } from '../src/customBlockDefs.js';
import { blockOf } from '../src/blocks.js';
import worker from '../server/signaling-worker.js';

test('v4.0.2 save preserves creativeStorage across serialize/deserialize', () => {
  const sto = Array(27).fill(null);
  sto[0] = { id: B.DiamondOre, count: 12 };
  const raw = serialize({ id: 'v402_sto', name: 'Test', seedText: 'v402', creativeStorage: sto });
  const res = deserialize(raw);
  assert.equal(res.ok, true);
  assert.equal(res.data.creativeStorage?.length, 27);
  assert.deepEqual(res.data.creativeStorage[0], { id: B.DiamondOre, count: 12 });
});

test('v4.0.2 blockDsl emScale, border width 0, pixelGrid mirrorX, and masonry mortarY', () => {
  const fillSpec = {
    baseRgb: [100, 100, 100],
    layers: [{ type: 'fill', color: [100, 100, 100], opacity: 1, emit: [200, 100, 50] }],
  };
  const pHalf = paintLayerTexture(fillSpec, 0.5, 0.5, 1, { brush: { grain: 1, emissive: 0.5 } }, 32);
  assert.equal(pHalf.er, 100);
  assert.equal(pHalf.eg, 50);
  assert.equal(pHalf.eb, 25);

  const rectSpec = {
    baseRgb: [100, 100, 100],
    layers: [{ type: 'rect', x: 0, y: 0, w: 1, h: 1, color: [80, 80, 80], emit: [100, 0, 200] }],
  };
  const pr = paintLayerTexture(rectSpec, 0.5, 0.5, 1, { brush: { grain: 1, emissive: 0.25 } }, 32);
  assert.equal(pr.er, 25);
  assert.equal(pr.eb, 50);

  const borderZero = {
    baseRgb: [120, 120, 120],
    layers: [{ type: 'border', width: 0, color: [255, 255, 255] }],
  };
  const bare = paintLayerTexture({ baseRgb: [120, 120, 120], layers: [] }, 0.0, 0.0, 1, null, 32);
  const pb = paintLayerTexture(borderZero, 0.0, 0.0, 1, null, 32);
  assert.ok(Number.isFinite(pb.r) && Number.isFinite(pb.height));
  assert.equal(pb.r, bare.r);
  assert.equal(pb.height, bare.height);

  const pgSpec = {
    baseRgb: [0, 0, 0],
    layers: [{
      type: 'pixelGrid',
      mirrorX: true,
      rows: ['AB', 'AB'],
      palette: { A: [255, 0, 0], B: [0, 0, 255] },
    }],
  };
  const left = paintLayerTexture(pgSpec, 0.1, 0.25, 1, null, 32);
  const right = paintLayerTexture(pgSpec, 0.9, 0.25, 1, null, 32);
  assert.equal(left.r, 255);
  assert.equal(right.r, 255);

  const masonrySpec = {
    baseRgb: [150, 150, 150],
    layers: [{ type: 'masonry', rows: 2, cols: 4, mortar: 0.1, mortarColor: [10, 10, 10], mortarOpacity: 1, bevel: 0.14 }],
  };
  const pm = paintLayerTexture(masonrySpec, 0.125, 0.1, 1, { brush: { grain: 0 } }, 32);
  // mortarY = 0.1 * (4/2) * 1.2 = 0.24, so fy = 0.2 must be mortar
  assert.equal(pm.r, 10);
  assert.equal(pm.height, 62);
  const pbk = paintLayerTexture(masonrySpec, 0.125, 0.2, 1, { brush: { grain: 0 } }, 32);
  assert.ok(pbk.r > 100 && pbk.height > 100);
});

test('v4.0.2 DragonBrazier block JSON has accent tile outside all fallback', () => {
  const txt = readFileSync(new URL('../blocks/117_DragonBrazier.block.json', import.meta.url), 'utf8');
  const spec = JSON.parse(txt);
  assert.ok(spec.textures?.accent || spec.textures?.top || spec.textures?.all);
  const braz = blockOf(117);
  assert.equal(braz.key, 'DragonBrazier');
});

test('v4.0.2 mapBlueprint extractJsonFromText prefers blueprint over earlier unrelated object', () => {
  const text = 'Here is metadata {"note": "hi"}\n```json\n{"format":"above-the-world-blueprint","version":1,"ops":[{"op":"set","x":0,"y":0,"z":0,"block":"Stone"}]}\n```';
  const ext = extractJsonFromText(text);
  assert.equal(ext.ok, true);
  assert.equal(ext.data.format, 'above-the-world-blueprint');
  assert.equal(ext.data.ops.length, 1);
});

test('v4.0.2 mapBlueprint gatehouse/cathedral rotation avoids double rotation and uses west=1/east=3', () => {
  const ghWest = compileBlueprint({
    format: 'above-the-world-blueprint',
    version: 1,
    origin: [0, 68, 0],
    ops: [{ op: 'gatehouse', x: 0, y: 0, z: 0, w: 13, h: 12, d: 9, gateW: 5, gateH: 5, facing: 'west', portcullis: true }],
  });
  assert.equal(ghWest.ok, true);
  const portMetas = [];
  ghWest.canvas.forEach((_x, _y, _z, b, m) => {
    if (b === B.IronPortcullis) portMetas.push(m & 3);
  });
  assert.ok(portMetas.length > 0);
  // west => rotSteps = 1; base meta 0 rotated once => 1 (not double-rotated to 2)
  assert.ok(portMetas.every((m) => m === 1), `expected all west portcullis meta=1, got ${portMetas}`);

  const catEast = compileBlueprint({
    format: 'above-the-world-blueprint',
    version: 1,
    origin: [0, 68, 0],
    ops: [{ op: 'cathedral_hall', x: 0, y: 0, z: 0, w: 19, h: 14, d: 25, facing: 'east', throneDais: true }],
  });
  assert.equal(catEast.ok, true);
  const throneMetas = [];
  catEast.canvas.forEach((_x, _y, _z, b, m) => {
    if (b === B.RoyalThrone) throneMetas.push(m & 3);
  });
  assert.ok(throneMetas.length > 0);
  // east => rotSteps = 3; base meta 0 rotated three times => 3 (not double-rotated to 2)
  assert.ok(throneMetas.every((m) => m === 3), `expected east throne meta=3, got ${throneMetas}`);
});

test('v4.0.2 mapBlueprint descending staircase, flatten null radius, hill null snowY, and liquid spawn safety', () => {
  const stairs = compileBlueprint({
    format: 'above-the-world-blueprint',
    version: 1,
    origin: [0, 68, 0],
    ops: [{ op: 'staircase', x1: 0, y1: 6, z1: 0, x2: 0, y2: 0, z2: 6, width: 1, block: 'StoneStairs' }],
  });
  assert.equal(stairs.ok, true);
  const stairMetas = [];
  stairs.canvas.forEach((_x, _y, _z, b, m) => {
    if (b === B.StoneStairs) stairMetas.push(m & 3);
  });
  assert.ok(stairMetas.length > 0);
  // Descending toward +Z (dy < 0) should face high end toward -Z (meta 3)
  assert.ok(stairMetas.every((m) => m === 3), `expected descending +Z stairs meta=3, got ${stairMetas}`);

  const flat = compileBlueprint({
    format: 'above-the-world-blueprint',
    version: 1,
    origin: [0, 68, 0],
    ops: [{ op: 'flatten', x: 0, y: 0, z: 0, radius: null, w: 6, d: 6, top: 'Grass' }],
  });
  assert.equal(flat.ok, true);
  assert.equal(flat.canvas.get(0, 68, 0)?.b, B.Grass);

  const hill = compileBlueprint({
    format: 'above-the-world-blueprint',
    version: 1,
    origin: [0, 68, 0],
    ops: [{ op: 'hill', x: 0, y: 0, z: 0, radius: 6, height: 6, top: 'Grass', body: 'Stone', snowY: null }],
  });
  assert.equal(hill.ok, true);
  let snowCount = 0;
  hill.canvas.forEach((_x, _y, _z, b) => { if (b === B.Snow) snowCount++; });
  assert.equal(snowCount, 0, 'snowY: null should not turn hill into snow');

  const pool = compileBlueprint({
    format: 'above-the-world-blueprint',
    version: 1,
    origin: [0, 68, 0],
    ops: [{ op: 'flatten', x: 0, y: 0, z: 0, radius: 6, top: 'Water' }],
  });
  assert.equal(pool.ok, true);
  const sp = pool.saveData.spawn;
  const gCell = pool.canvas.get(Math.floor(sp.x), Math.floor(sp.y) - 1, Math.floor(sp.z));
  assert.ok(!gCell || blockOf(gCell.b).render !== 'liquid', 'spawn must not rest on liquid');
});

test('v4.0.2 mapBlueprint AI prompt includes all custom blocks dynamically', () => {
  const prompt = buildAiSystemPrompt({ prompt: 'castle' });
  for (const def of CUSTOM_BLOCK_DEFS) {
    assert.ok(prompt.includes(def.key), `AI prompt missing custom block ${def.key}`);
  }
});

test('v4.0.2 mapPresets sky_citadel, astral_sanctum, starlight_labyrinth have explicit spawns and prompt composer sizes bridge', () => {
  for (const id of ['sky_citadel', 'astral_sanctum', 'starlight_labyrinth']) {
    const p = getPresetById(id);
    assert.ok(p?.blueprint?.spawn, `${id} should have explicit spawn`);
    const compiled = compileBlueprint(p.blueprint);
    assert.equal(compiled.ok, true);
    const sp = compiled.saveData.spawn;
    const ground = compiled.canvas.get(Math.floor(sp.x), Math.floor(sp.y) - 1, Math.floor(sp.z));
    assert.ok(ground && blockOf(ground.b).solid && blockOf(ground.b).render !== 'liquid', `${id} spawn ground invalid: ${JSON.stringify(ground)} at ${JSON.stringify(sp)}`);
    const leg = compiled.canvas.get(Math.floor(sp.x), Math.floor(sp.y), Math.floor(sp.z));
    assert.ok(!leg || (!blockOf(leg.b).solid && blockOf(leg.b).render !== 'liquid'), `${id} spawn leg cell blocked: ${JSON.stringify(leg)}`);
  }

  const bp = composeBlueprintFromPrompt('grand pond garden', { size: 'grand' });
  const pond = bp.ops.find((o) => o.op === 'pond');
  const bridge = bp.ops.find((o) => o.op === 'bridge');
  assert.ok(pond && bridge);
  assert.ok(Math.abs(bridge.x2 - bridge.x1) >= pond.rx * 2 + 2);
});

test('v4.0.2 wiki.html inline recipes valid, 64 achievements text, encyclopedia FestivalLantern & Boss Relics', () => {
  const html = readFileSync(new URL('../wiki.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /36 成就/);
  const smeltIds = new Set(Object.entries(SMELT_MAP).map(([inId, info]) => `smelt_${inId}_${info.out}`));
  const craftIds = new Set(CRAFTING_RECIPES.map((r) => r.id));
  for (const m of html.matchAll(/data-inline-recipes="([^"]+)"/g)) {
    for (const rid of m[1].split(',').map((s) => s.trim())) {
      assert.ok(craftIds.has(rid) || smeltIds.has(rid), `Broken inline recipe ID in wiki.html: ${rid}`);
    }
  }
  assert.ok(SYNERGY_PAIRS.some(([a]) => a === 1141), 'FestivalLantern (1141) should have synergy link');
  assert.equal(classifyEntry(1090, true), 'combat');
  assert.equal(classifyEntry(1097, true), 'combat');
});

test('v4.0.2 signaling-worker <100 lines and enforces X-Guest-Token', async () => {
  const src = readFileSync(new URL('../server/signaling-worker.js', import.meta.url), 'utf8');
  const lines = src.trimEnd().split('\n').length;
  assert.ok(lines < 100, `signaling-worker.js must be < 100 lines, got ${lines}`);

  const rCreate = await worker.fetch(new Request('https://sig.test/room', { method: 'POST' }));
  assert.equal(rCreate.status, 200);
  const { code, hostToken } = await rCreate.json();

  const rJoin = await worker.fetch(new Request(`https://sig.test/room/${code}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guestId: 'g1', offer: 'v=0' }),
  }));
  assert.equal(rJoin.status, 200);
  const { guestToken } = await rJoin.json();
  assert.ok(typeof guestToken === 'string' && guestToken.length >= 16);

  const rAnsPost = await worker.fetch(new Request(`https://sig.test/room/${code}/answer/g1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Host-Token': hostToken },
    body: JSON.stringify({ answer: 'v=ans' }),
  }));
  assert.equal(rAnsPost.status, 200);

  const rNoTok = await worker.fetch(new Request(`https://sig.test/room/${code}/answer/g1`));
  assert.equal(rNoTok.status, 401);

  const rOk = await worker.fetch(new Request(`https://sig.test/room/${code}/answer/g1`, {
    headers: { 'X-Guest-Token': guestToken },
  }));
  assert.equal(rOk.status, 200);
  assert.equal((await rOk.json()).answer, 'v=ans');
});

test('v4.0.2 serve.mjs remaps /src/block-editor.html and blocks dot segments', () => {
  const src = readFileSync(new URL('../tools/serve.mjs', import.meta.url), 'utf8');
  assert.match(src, /block-editor\.html/);
  assert.match(src, /blockEditor\.html/);
  assert.match(src, /403/);
  assert.match(src, /127\.0\.0\.1/);
});

test('v4.0.2 i18n zh-Hant/en key parity and zero legacy brand names', () => {
  const zhKeys = Object.keys(STRINGS['zh-Hant']).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(zhKeys, enKeys);
  const raw = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
  assert.doesNotMatch(raw, /Beyond the Horizon|無盡之境/);
});
