import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { B } from '../src/constants.js';
import { itemOf } from '../src/items.js';
import { buildSkyShaders } from '../src/shaders.js';
import { skyState } from '../src/renderer.js';
import { FISH_SPECIES, FISH_RARITIES, SUNKEN_TREASURES, FishingSystem, pickFishForContext, openSunkenAmphora } from '../src/fishing.js';
import { CodexSystem, ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_DEFS } from '../src/codex.js';
import { buildWikiData } from '../tools/sync_wiki_data.mjs';

test('v3.5.0 sky shaders expose 4-dimension procedural sky uniforms and helpers', () => {
  const { vs, fs } = buildSkyShaders();
  assert.match(vs, /^#version 300 es/);
  assert.match(fs, /^#version 300 es/);
  for (const sym of ['uDimId', 'uWorldTime', 'uRainMist', 'uAurora', 'starField', 'milkyWayBand', 'auroraCurtains']) {
    assert.ok(fs.includes(sym), `sky fragment shader missing ${sym}`);
  }
  for (const dimId of ['overworld', 'aetheris', 'pyroclasm', 'astral_rift']) {
    for (const t of [0.0, 0.25, 0.52, 0.78]) {
      const st = skyState(t, dimId);
      assert.equal(st.sky.length, 3);
      for (const ch of st.sky) {
        assert.ok(Number.isFinite(ch) && ch >= 0 && ch <= 1, `bad sky channel ${ch} for ${dimId}@${t}`);
      }
      assert.ok(Number.isFinite(st.daylight) && st.daylight >= 0 && st.daylight <= 1);
    }
  }
});

test('v3.5.0 fishing ecosystem covers 16 species across all 4 dimensions, hot springs, and magma', () => {
  assert.equal(FISH_SPECIES.length, 16);
  const seenIds = new Set();
  const seenDims = new Set();
  const seenFluids = new Set();
  for (const sp of FISH_SPECIES) {
    assert.ok(!seenIds.has(sp.id), `duplicate fish id ${sp.id}`);
    seenIds.add(sp.id);
    assert.ok(itemOf(sp.itemId), `missing item for fish ${sp.id}: ${sp.itemId}`);
    assert.ok(FISH_RARITIES[sp.rarity], `bad rarity for fish ${sp.id}`);
    for (const d of sp.dims) seenDims.add(d);
    seenFluids.add(sp.fluid);
    assert.ok(sp.minCm > 0 && sp.maxCm > sp.minCm);
  }
  for (const dim of ['overworld', 'aetheris', 'pyroclasm', 'astral_rift']) {
    assert.ok(seenDims.has(dim), `missing fish for dim ${dim}`);
  }
  assert.ok(seenFluids.has('water'));
  assert.ok(seenFluids.has('hot_spring'));
  assert.ok(seenFluids.has('lava'));

  assert.equal(pickFishForContext({ dimId: 'pyroclasm', fluid: 'lava', rng: () => 0.2 }).id, 'magma_coelacanth');
  assert.equal(pickFishForContext({ dimId: 'astral_rift', fluid: 'water', rng: () => 0.2 }).id, 'astral_koi');
  assert.equal(pickFishForContext({ dimId: 'overworld', fluid: 'hot_spring', rng: () => 0.2 }).id, 'spring_goldfish');

  for (const tr of SUNKEN_TREASURES) {
    assert.ok(itemOf(tr.itemId), `missing treasure item ${tr.itemId}`);
  }
  const bundle = openSunkenAmphora(() => 0.15);
  assert.ok(Array.isArray(bundle) && bundle.length >= 1);
  for (const rw of bundle) assert.ok(itemOf(rw.id) && rw.qty >= 1);
});

test('v3.5.0 FishingSystem full cast-splash-bite-hook-reel-catch loop, lava guard, and geometry contract', () => {
  const fs = new FishingSystem();
  const emptyGeom = fs.buildGeometry([0, 70, 0], 0);
  assert.ok(emptyGeom.positions instanceof Float32Array);
  assert.ok(emptyGeom.colors instanceof Float32Array);
  assert.equal(emptyGeom.positions.length, 0);

  // Wooden rod burns in lava
  const lavaWorld = { get: () => B.Lava };
  const cBurn = fs.cast([0, 70, 0], [0, -0.5, 1], lavaWorld, itemOf(1144), { dimId: 'pyroclasm' });
  assert.equal(cBurn.ok, true);
  let burnEv = null;
  for (let i = 0; i < 40 && !burnEv; i++) burnEv = fs.step(0.05, { world: lavaWorld, rodItem: itemOf(1144), dimId: 'pyroclasm' });
  assert.equal(burnEv?.type, 'escape');
  assert.equal(burnEv?.reason, 'lava_burn');

  // Starlight rod catches in water
  const waterWorld = { get: (_x, y) => (y <= 62 ? B.Water : B.Air) };
  const castOk = fs.cast([0, 64, 0], [0, 0, 1], waterWorld, itemOf(1145), { dimId: 'overworld', usedBait: true, rng: () => 0.1 });
  assert.equal(castOk.ok, true);
  let ev = null;
  for (let i = 0; i < 60 && !ev; i++) ev = fs.step(0.05, { world: waterWorld, playerPos: [0, 64, 0], rodItem: itemOf(1145), rng: () => 0.05 });
  assert.equal(ev?.type, 'splash');
  assert.equal(fs.state, 'waiting');

  const geom = fs.buildGeometry([0, 64, 0], 1.2);
  assert.ok(geom.positions instanceof Float32Array && geom.positions.length > 0);
  assert.equal(geom.positions.length, geom.colors.length);

  ev = null;
  for (let i = 0; i < 160 && !ev; i++) ev = fs.step(0.05, { world: waterWorld, playerPos: [0, 64, 0], rodItem: itemOf(1145), rng: () => 0.05 });
  assert.equal(ev?.type, 'bite');
  assert.equal(fs.state, 'bite');

  const hook = fs.onReelTap({ daylight: 0.8, biome: 'ocean', rodItem: itemOf(1145), rng: () => 0.1 });
  assert.equal(hook.type, 'hook');
  assert.equal(fs.state, 'reeling');

  // Keep bar aligned with fish until caught
  let catchEv = null;
  for (let i = 0; i < 200 && !catchEv; i++) {
    fs.reeling.barPos = Math.max(0, Math.min(1 - fs.reeling.barSize, fs.reeling.fishPos - fs.reeling.barSize * 0.5));
    catchEv = fs.step(0.05, { holdingReel: false, rodItem: itemOf(1145), rng: () => 0.5 });
  }
  assert.equal(catchEv?.type, 'catch');
  assert.ok(catchEv.sizeCm > 0);
  assert.equal(fs.state, 'idle');
});

test('v3.5.0 CodexSystem has 64 guided achievements across 8 categories with stages, hints, and fish persistence', () => {
  assert.equal(ACHIEVEMENT_CATEGORIES.length, 8);
  assert.equal(ACHIEVEMENT_DEFS.length, 64);
  for (const cat of ACHIEVEMENT_CATEGORIES) {
    const list = ACHIEVEMENT_DEFS.filter(a => a.cat === cat.id);
    assert.equal(list.length, 8, `category ${cat.id} should have 8 achievements`);
  }
  for (const a of ACHIEVEMENT_DEFS) {
    assert.ok(Number.isInteger(a.stage) && a.stage >= 1 && a.stage <= 4, `bad stage on ${a.id}`);
    assert.ok(typeof a.hint === 'string' && a.hint.trim().length >= 6, `missing ZH hint on ${a.id}`);
    assert.ok(typeof a.enHint === 'string' && a.enHint.trim().length >= 6, `missing EN hint on ${a.id}`);
  }

  const cx = new CodexSystem();
  const recs = cx.getNextRecommended(3);
  assert.equal(recs.length, 3);
  assert.equal(recs[0].def.stage, 1);

  cx.recordBlock(B.Log, true);
  assert.equal(cx.unlocked.has('first_log'), true);
  cx.recordPlace(B.ArtisanBench);
  assert.equal(cx.unlocked.has('bench_placed'), true);
  cx.recordFishCast();
  assert.equal(cx.unlocked.has('first_cast'), true);
  cx.recordFishCatch('abyssal_oarfish', 342.5, 'mythic', true);
  assert.equal(cx.unlocked.has('first_fish'), true);
  assert.equal(cx.unlocked.has('first_treasure'), true);
  assert.equal(cx.unlocked.has('mythic_angler'), true);
  assert.equal(cx.fishBestCm.abyssal_oarfish, 342.5);

  const raw = cx.toJSON();
  const cx2 = new CodexSystem();
  cx2.fromJSON(raw);
  assert.equal(cx2.fishSpecies.has('abyssal_oarfish'), true);
  assert.equal(cx2.fishBestCm.abyssal_oarfish, 342.5);
  assert.equal(cx2.counters.fishCaught, 1);
  assert.equal(cx2.unlocked.has('mythic_angler'), true);
  assert.equal(cx2.getSummary().fishTotal, 16);
});

test('v3.5.0 wiki.html WIKI_DATA embeds 16 fish species, 64 guided achievements, and 261 entries', () => {
  const html = readFileSync(new URL('../wiki.html', import.meta.url), 'utf8');
  const m = html.match(/const WIKI_DATA = (\{[\s\S]*?\});\s*\/\* WIKI_DATA_END \*\//);
  assert.ok(m, 'wiki.html must contain synced WIKI_DATA');
  const data = JSON.parse(m[1]);
  const live = buildWikiData();
  assert.equal(data.generatedCount.totalEntries, 261);
  assert.equal(data.generatedCount.fishSpecies, 16);
  assert.equal(data.fishSpecies.length, 16);
  assert.equal(data.achievements.length, 64);
  assert.equal(data.achievements.length, live.achievements.length);
  for (const a of data.achievements) {
    assert.ok(a.stage >= 1 && a.stage <= 4);
    assert.ok(a.h && a.eh);
  }
  assert.match(html, /id="fishSpeciesCards"/);
});
