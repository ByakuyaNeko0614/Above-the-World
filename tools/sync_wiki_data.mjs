// 從遊戲原始模組自動同步 Wiki 資料、全 121 方塊＋158 道具用途與雙向關聯圖（零依賴 Node ESM 腳本）。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOCKS, blockTile } from '../src/blocks.js';
import { ITEMS, AFFIXES } from '../src/items.js';
import { DEFAULT_TILES_RGB } from '../src/pack.js';
import { CRAFTING_RECIPES } from '../src/crafting.js';
import { SMELT_MAP, FUEL_BURN } from '../src/stations.js';
import { ACHIEVEMENT_DEFS, ACHIEVEMENT_CATEGORIES, SEASONAL_FESTIVALS } from '../src/codex.js';
import { FISH_SPECIES, FISH_RARITIES, SUNKEN_TREASURES } from '../src/fishing.js';
import { BOSS_DEFS } from '../src/bosses.js';
import { COMMAND_DEFS } from '../src/commands.js';
import { localizedBlockName } from '../src/i18n.js';
import { BLOCK_DOCS, expandRecipeGrid, buildRelationGraph } from '../src/encyclopedia.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WIKI_PATH = join(ROOT, 'wiki.html');

function rgbHex(tIdx) {
  const c = DEFAULT_TILES_RGB[tIdx];
  if (!c) return '#889999';
  return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function buildWikiData() {
  const blocks = {};
  for (const b of BLOCKS) {
    if (!b || b.id === 0) continue;
    const doc = BLOCK_DOCS[b.id] || [`${b.name}方塊，用於探索與建築配置。`, `${localizedBlockName(b.id, 'en')} block for exploration and building.`];
    blocks[b.id] = {
      id: b.id,
      k: b.key,
      n: b.name,
      e: localizedBlockName(b.id, 'en'),
      t: rgbHex(blockTile(b.id, 2)),
      s: rgbHex(blockTile(b.id, 0)),
      bt: rgbHex(b.tiles?.bottom ?? blockTile(b.id, 3)),
      a: b.tiles?.accent !== undefined ? rgbHex(b.tiles.accent) : null,
      bx: Array.isArray(b.boxes) ? b.boxes.map(x => ({
        min: x.min,
        max: x.max,
        f: x.faceTile || 'side',
        sh: x.shade ?? 1,
        em: x.emit || null,
        t: x.tilt || null,
      })) : null,
      sh: b.shape || 'cube',
      mt: b.minTier || 0,
      tl: b.tool || 'any',
      st: b.station || '',
      h: b.hardness ?? 0,
      dr: b.drop || 0,
      em: b.emit ? [...b.emit] : null,
      solid: Boolean(b.solid),
      d: doc[0],
      ed: doc[1],
    };
  }

  const items = {};
  for (const it of Object.values(ITEMS)) {
    items[it.id] = {
      id: it.id,
      k: it.key,
      n: it.name,
      e: it.enName,
      cat: it.cat,
      tt: it.toolType || '',
      as: it.armorSlot || '',
      tr: it.tier || 0,
      dmg: it.damage || 0,
      def: it.defense || 0,
      dur: it.maxDurability || 0,
      cr: it.coldResist || 0,
      hr: it.heatResist || 0,
      fd: it.food || 0,
      hl: it.heal || 0,
      buff: it.buff || '',
      bsec: it.buffSec || 0,
      c: it.color || '#9bb0b8',
      d: it.desc || '',
      ed: it.enDesc || '',
    };
  }

  const recipes = CRAFTING_RECIPES.map((r) => {
    const g = expandRecipeGrid(r);
    return {
      id: r.id,
      cat: r.category,
      st: r.station || 'pocket',
      out: r.out,
      cost: r.cost || r.ingredients || [],
      gs: g ? g.size : 0,
      g: g ? g.grid : null,
      anyLog: Boolean(r.anyLog),
      anyLeaf: Boolean(r.anyLeaf),
    };
  });

  const smelt = Object.entries(SMELT_MAP).map(([inId, info]) => ({
    inId: Number(inId),
    outId: info.out,
    qty: info.qty,
    time: info.time,
  }));

  const fuels = Object.entries(FUEL_BURN)
    .map(([id, sec]) => ({ id: Number(id), sec }))
    .sort((a, b) => b.sec - a.sec);

  const affixes = Object.values(AFFIXES).map(a => ({
    id: a.id,
    n: a.name,
    e: a.enName,
    cost: a.cost,
  }));

  const compactRels = buildRelationGraph();

  const achCategories = ACHIEVEMENT_CATEGORIES.map(c => ({ id: c.id, n: c.name, e: c.enName }));
  const achievements = ACHIEVEMENT_DEFS.map(a => ({
    id: a.id,
    cat: a.cat,
    stage: a.stage || 1,
    t: a.target,
    n: a.name,
    e: a.enName,
    d: a.desc,
    ed: a.enDesc,
    h: a.hint || '',
    eh: a.enHint || '',
    xp: a.xpReward,
  }));

  const fishSpecies = FISH_SPECIES.map(f => ({
    id: f.id,
    itemId: f.itemId,
    n: f.name,
    e: f.enName,
    r: f.rarity,
    rc: FISH_RARITIES[f.rarity]?.color || '#9ec4d8',
    dims: [...f.dims],
    tod: f.timeOfDay,
    fl: f.fluid,
    min: f.minCm,
    max: f.maxCm,
    hab: f.habitat,
    ehab: f.enHabitat,
  }));

  const sunkenTreasures = SUNKEN_TREASURES.map(t => ({
    itemId: t.itemId,
    qty: [...t.qty],
    n: t.name,
    e: t.enName,
  }));

  const festivals = SEASONAL_FESTIVALS.map(f => ({
    id: f.id,
    day: f.dayMod,
    s: f.season,
    n: f.name,
    e: f.enName,
    c: f.color,
    d: f.desc,
    ed: f.enDesc,
  }));

  const bosses = Object.values(BOSS_DEFS).map(b => ({
    id: b.id,
    n: b.name,
    e: b.enName,
    dim: b.dim,
    hp: b.maxHp,
    dmg: b.damage,
    drop: b.drop,
    drops: b.drops,
  }));

  const commands = COMMAND_DEFS.map(c => ({
    name: c.name,
    aliases: c.aliases,
    usage: c.usage,
    desc: c.desc,
    enDesc: c.enDesc,
  }));

  return {
    generatedCount: {
      blocks: Object.keys(blocks).length,
      items: Object.keys(items).length,
      totalEntries: Object.keys(blocks).length + Object.keys(items).length,
      recipes: recipes.length,
      smelt: smelt.length,
      achievements: achievements.length,
      fishSpecies: fishSpecies.length,
      bosses: bosses.length,
      commands: commands.length,
    },
    blocks,
    items,
    rels: compactRels,
    recipes,
    smelt,
    fuels,
    affixes,
    achCategories,
    achievements,
    fishSpecies,
    sunkenTreasures,
    festivals,
    bosses,
    commands,
  };
}

export function injectWikiData(html, data) {
  const start = '/* WIKI_DATA_START */';
  const end = '/* WIKI_DATA_END */';
  const i0 = html.indexOf(start);
  const i1 = html.indexOf(end);
  if (i0 < 0 || i1 < 0 || i1 <= i0) {
    throw new Error('wiki.html 缺少 WIKI_DATA_START / WIKI_DATA_END 標記');
  }
  const safeJson = JSON.stringify(data).replace(/<\/script/gi, '<\\/script');
  return html.slice(0, i0 + start.length) + `\nconst WIKI_DATA = ${safeJson};\n` + html.slice(i1);
}

if (process.argv[1] && /sync_wiki_data\.mjs$/.test(process.argv[1])) {
  const data = buildWikiData();
  const raw = readFileSync(WIKI_PATH, 'utf8');
  const next = injectWikiData(raw, data);
  writeFileSync(WIKI_PATH, next);
  console.log('已同步 wiki.html 資料：', data.generatedCount, `（${(Buffer.byteLength(next) / 1024).toFixed(1)} KiB）`);
}
