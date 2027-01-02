// Zero-dependency AI-Agent Block Editor CLI Compiler: blocks/*.block.json → src/customBlockDefs.js
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BLOCK_FORMAT,
  BLOCK_VERSION,
  CUSTOM_BLOCK_ID_MIN,
  CUSTOM_BLOCK_ID_MAX,
  CUSTOM_TILE_ID_MIN,
  CUSTOM_TILE_ID_MAX,
  validateBlockSpec,
  paintLayerTexture,
  buildBlockAiPrompt,
} from '../src/blockDsl.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BLOCKS_DIR = join(ROOT, 'blocks');
const OUT_FILE = join(ROOT, 'src', 'customBlockDefs.js');

function getArg(flag, fallback = null) {
  const i = process.argv.indexOf(flag);
  if (i >= 0 && i + 1 < process.argv.length) return process.argv[i + 1];
  return fallback;
}

function toSnakeCase(str) {
  return str.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

function simpleSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function loadBlockFiles() {
  if (!existsSync(BLOCKS_DIR)) return [];
  const files = readdirSync(BLOCKS_DIR)
    .filter((f) => f.endsWith('.block.json'))
    .sort((a, b) => a.localeCompare(b));
  return files.map((file) => {
    const fullPath = join(BLOCKS_DIR, file);
    const raw = readFileSync(fullPath, 'utf8');
    let json = null;
    try {
      json = JSON.parse(raw);
    } catch (err) {
      throw new Error(`${file}: JSON parse error — ${err.message}`);
    }
    return { file, fullPath, spec: json };
  });
}

function computeAvgRgb(texSpec, seed) {
  let sr = 0, sg = 0, sb = 0, count = 0;
  for (let py = 0; py < 8; py++) {
    for (let px = 0; px < 8; px++) {
      const p = paintLayerTexture(texSpec, (px + 0.5) / 8, (py + 0.5) / 8, seed, null, 32);
      if (p.alpha > 0.15) {
        sr += p.r;
        sg += p.g;
        sb += p.b;
        count++;
      }
    }
  }
  if (!count) return texSpec.baseRgb.map((v) => Math.max(0, Math.min(255, Math.round(v))));
  return [Math.round(sr / count), Math.round(sg / count), Math.round(sb / count)];
}

function buildCustomBlockDefsCode(entries) {
  const usedIds = new Set();
  const ordered = entries.slice().sort((a, b) => {
    const ia = a.spec.id ?? 9999;
    const ib = b.spec.id ?? 9999;
    return ia !== ib ? ia - ib : a.file.localeCompare(b.file);
  });

  // Allocate block IDs
  let nextId = CUSTOM_BLOCK_ID_MIN;
  const allocated = [];
  for (const ent of ordered) {
    const v = validateBlockSpec(ent.spec);
    if (!v.ok) {
      throw new Error(`${ent.file}: validation failed:\n  - ${v.errors.join('\n  - ')}`);
    }
    let id = ent.spec.id;
    if (id !== undefined) {
      if (usedIds.has(id)) throw new Error(`${ent.file}: duplicate block id ${id}`);
    } else {
      while (usedIds.has(nextId)) nextId++;
      id = nextId;
    }
    if (id < CUSTOM_BLOCK_ID_MIN || id > CUSTOM_BLOCK_ID_MAX) {
      throw new Error(`${ent.file}: block id ${id} out of range ${CUSTOM_BLOCK_ID_MIN}..${CUSTOM_BLOCK_ID_MAX}`);
    }
    usedIds.add(id);
    allocated.push({ ...ent, id });
  }

  // Allocate deduplicated tile indices starting at 119
  let nextTile = CUSTOM_TILE_ID_MIN;
  const tileHashMap = new Map();
  const customTilesRgb = [];
  const customTileSpecs = {};

  const allocTile = (texSpec, label) => {
    const sig = JSON.stringify(texSpec);
    if (tileHashMap.has(sig)) return tileHashMap.get(sig);
    if (nextTile > CUSTOM_TILE_ID_MAX) {
      throw new Error(`Exceeded maximum atlas tile index ${CUSTOM_TILE_ID_MAX} while compiling ${label}`);
    }
    const idx = nextTile++;
    const seed = simpleSeed(`${label}:${idx}`);
    tileHashMap.set(sig, idx);
    customTilesRgb.push(computeAvgRgb(texSpec, seed));
    customTileSpecs[idx] = { seed, spec: texSpec };
    return idx;
  };

  const customB = {};
  const customBlockDefs = [];
  const customEnBlocks = {};
  const customBlockDocs = {};
  const customRecipes = [];
  const customSynergies = [];
  const customAliases = {};

  for (const ent of allocated) {
    const s = ent.spec;
    const id = ent.id;
    if (customB[s.key] !== undefined) {
      throw new Error(`${ent.file}: duplicate block key "${s.key}"`);
    }
    customB[s.key] = id;
    customEnBlocks[s.key] = s.enName;
    customBlockDocs[id] = [s.desc, s.enDesc];

    const snake = toSnakeCase(s.key);
    customAliases[s.key.toLowerCase()] = id;
    customAliases[snake] = id;
    if (Array.isArray(s.aliases)) {
      for (const al of s.aliases) {
        if (typeof al === 'string' && al.trim()) customAliases[al.trim().toLowerCase()] = id;
      }
    }

    let tiles;
    if (s.textures.all) {
      const tAll = allocTile(s.textures.all, `${s.key}.all`);
      tiles = { top: tAll, side: tAll, bottom: tAll };
    } else {
      tiles = {
        top: allocTile(s.textures.top, `${s.key}.top`),
        side: allocTile(s.textures.side, `${s.key}.side`),
        bottom: allocTile(s.textures.bottom, `${s.key}.bottom`),
      };
    }
    if (s.textures.accent) {
      tiles.accent = allocTile(s.textures.accent, `${s.key}.accent`);
    }

    const isSculpted = s.geometry.type === 'sculpted';
    const def = {
      id,
      key: s.key,
      name: s.name,
      enName: s.enName,
      category: s.category,
      material: s.material,
      tiles,
      solid: s.solid,
      render: s.render,
      hardness: s.hardness,
      drop: s.drop ?? id,
      breakable: s.breakable !== false,
      placeable: s.placeable !== false,
      tool: s.tool,
      minTier: s.minTier,
      custom: true,
    };
    if (isSculpted) {
      def.shape = 'custom';
      def.boxes = s.geometry.boxes;
      if (s.geometry.rotatable) def.rotatable = true;
      if (s.geometry.collisionBox) def.collisionBox = s.geometry.collisionBox;
      if (s.geometry.highlightBox) def.highlightBox = s.geometry.highlightBox;
    }
    if (s.emit) def.emit = s.emit;
    if (s.enchantPower) def.enchantPower = s.enchantPower;
    if (s.thermal) def.thermal = true;
    if (s.heatSource) def.heatSource = true;
    if (s.interact) def.interact = s.interact;
    customBlockDefs.push(def);

    if (Array.isArray(s.recipes)) {
      for (const r of s.recipes) {
        customRecipes.push({
          id: r.id,
          category: r.category || 'building',
          station: r.station || 'pocket',
          pattern: r.pattern || null,
          key: r.key || null,
          ingredients: r.ingredients || null,
          outKey: s.key,
          outId: id,
          qty: r.qty || 1,
          anyLog: Boolean(r.anyLog),
          anyLeaf: Boolean(r.anyLeaf),
        });
      }
    }
    if (Array.isArray(s.synergies)) {
      for (const syn of s.synergies) {
        if (Array.isArray(syn) && syn.length >= 3) {
          customSynergies.push([id, syn[0], syn[1], syn[2]]);
        }
      }
    }
  }

  const header = `// AUTO-GENERATED by tools/blockgen.mjs from blocks/*.block.json — DO NOT EDIT BY HAND.
// ZERO IMPORTS: safe to import from any module (constants.js, blocks.js, pack.js, mesh.js, textures.js, etc.).
`;
  const code = `${header}
export const CUSTOM_B = Object.freeze(${JSON.stringify(customB, null, 2)});

export const CUSTOM_BLOCK_DEFS = Object.freeze(${JSON.stringify(customBlockDefs, null, 2)});

export const CUSTOM_TILES_RGB = Object.freeze(${JSON.stringify(customTilesRgb)});

export const CUSTOM_TILE_SPECS = Object.freeze(${JSON.stringify(customTileSpecs)});

export const CUSTOM_EN_BLOCKS = Object.freeze(${JSON.stringify(customEnBlocks, null, 2)});

export const CUSTOM_BLOCK_DOCS = Object.freeze(${JSON.stringify(customBlockDocs, null, 2)});

export const CUSTOM_RECIPES = Object.freeze(${JSON.stringify(customRecipes, null, 2)});

export const CUSTOM_SYNERGIES = Object.freeze(${JSON.stringify(customSynergies, null, 2)});

export const CUSTOM_BLOCK_ALIASES = Object.freeze(${JSON.stringify(customAliases, null, 2)});
`;
  return { code, blockCount: allocated.length, tileCount: customTilesRgb.length, nextTile, allocated };
}

function makeStarterTemplate(keyName, template) {
  const base = {
    format: BLOCK_FORMAT,
    version: BLOCK_VERSION,
    key: keyName,
    name: keyName,
    enName: keyName.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
    desc: `${keyName} 自訂精緻建築方塊。`,
    enDesc: `Custom detailed ${keyName} architectural block.`,
    category: 'architecture',
    material: 'stone',
    render: template === 'cube' ? 'opaque' : 'cutout',
    solid: template !== 'lamp',
    hardness: 2.0,
    tool: 'pickaxe',
    minTier: 1,
    textures: {
      all: {
        baseRgb: [212, 206, 196],
        rough: 120,
        height: 150,
        spec: 90,
        layers: [
          { type: 'fbm', scale: 0.45, strength: 10, heightStrength: 18 },
          { type: 'masonry', rows: 4, cols: 2, mortar: 0.05, mortarColor: [148, 142, 132], bevel: 0.14 },
          { type: 'border', width: 0.07, color: [228, 192, 86], cornerStuds: true, spec: 230, rough: 48 },
        ],
      },
    },
    geometry: { type: 'cube' },
    recipes: [{ id: `${toSnakeCase(keyName)}_craft`, category: 'building', station: 'artisan', pattern: ['AA', 'AA'], key: { A: 'Stone' }, qty: 4 }],
  };

  if (template === 'pillar') {
    base.category = 'architecture';
    base.textures = {
      top: { baseRgb: [232, 224, 212], layers: [{ type: 'border', width: 0.12, color: [234, 192, 78], spec: 230, rough: 48 }] },
      side: { baseRgb: [224, 218, 208], layers: [{ type: 'fluting', count: 6, depth: 30, bandY: [0.1, 0.9], bandColor: [234, 192, 78] }] },
      bottom: { baseRgb: [220, 214, 204], layers: [{ type: 'border', width: 0.12, color: [212, 174, 72] }] },
    };
    base.geometry = {
      type: 'sculpted',
      collisionBox: [0.15, 0, 0.15, 0.85, 1, 0.85],
      boxes: [
        { min: [0.06, 0, 0.06], max: [0.94, 0.14, 0.94], faceTile: 'top' },
        { min: [0.18, 0.14, 0.18], max: [0.82, 0.86, 0.82], faceTile: 'side' },
        { min: [0.06, 0.86, 0.06], max: [0.94, 1.0, 0.94], faceTile: 'top' },
      ],
    };
  } else if (template === 'lamp') {
    base.category = 'lighting';
    base.material = 'metal';
    base.emit = [14, 12, 6];
    base.interact = { kind: 'toggle_light' };
    base.textures = {
      top: { baseRgb: [56, 54, 62], layers: [{ type: 'metal', highlight: [110, 108, 120], rivets: true }] },
      side: { baseRgb: [236, 192, 76], layers: [{ type: 'metal', highlight: [255, 232, 148] }] },
      bottom: { baseRgb: [56, 54, 62], layers: [{ type: 'metal', highlight: [110, 108, 120] }] },
      accent: { baseRgb: [255, 236, 152], emit: [240, 204, 102], rough: 24, spec: 230, layers: [{ type: 'gradient', dir: 'radial', from: [255, 252, 224], to: [248, 186, 68] }] },
    };
    base.geometry = {
      type: 'sculpted',
      collisionBox: [0.22, 0.25, 0.22, 0.78, 1, 0.78],
      boxes: [
        { min: [0.46, 0.65, 0.46], max: [0.54, 1.0, 0.54], faceTile: 'top' },
        { min: [0.22, 0.52, 0.22], max: [0.78, 0.65, 0.78], faceTile: 'side' },
        { min: [0.34, 0.30, 0.34], max: [0.66, 0.54, 0.66], faceTile: 'accent', litOnly: true, emit: [15, 13, 8] },
      ],
    };
  } else if (template === 'stained_glass') {
    base.material = 'glass';
    base.render = 'translucent';
    base.emit = [5, 6, 10];
    base.textures = {
      all: {
        baseRgb: [86, 124, 212],
        alpha: 0.72,
        rough: 28,
        spec: 238,
        layers: [{ type: 'stained_glass', style: 'rose', leadWidth: 0.042, paneAlpha: 0.68, emitStrength: 0.75 }],
      },
    };
  } else if (template === 'furniture' || template === 'statue') {
    base.category = template === 'furniture' ? 'furniture' : 'decor';
    base.geometry = {
      type: 'sculpted',
      rotatable: true,
      collisionBox: [0.1, 0, 0.1, 0.9, 1, 0.9],
      boxes: [
        { min: [0.12, 0, 0.12], max: [0.88, 0.22, 0.88], faceTile: 'top' },
        { min: [0.22, 0.22, 0.22], max: [0.78, 0.82, 0.78], faceTile: 'side' },
      ],
    };
  }
  return base;
}

function renderAsciiPreview(spec) {
  const tex = spec.textures.side || spec.textures.all || spec.textures.top;
  const seed = simpleSeed(`${spec.key}.preview`);
  const ramp = ' .:-=+*#%@';
  console.log(`\n${spec.key} — ${spec.name} (${spec.enName})`);
  console.log(`Geometry: ${spec.geometry.type}${spec.geometry.boxes ? ` (${spec.geometry.boxes.length} boxes)` : ''} | Render: ${spec.render}`);
  for (let y = 0; y < 16; y++) {
    let row = '';
    for (let x = 0; x < 16; x++) {
      const p = paintLayerTexture(tex, (x + 0.5) / 16, (y + 0.5) / 16, seed, null, 32);
      if (p.alpha < 0.2) row += '  ';
      else {
        const lum = (0.299 * p.r + 0.587 * p.g + 0.114 * p.b) / 255;
        const ch = ramp[Math.min(ramp.length - 1, Math.floor(lum * ramp.length))];
        row += ch + ch;
      }
    }
    console.log(row);
  }
}

const args = process.argv.slice(2);
if (args.includes('--schema')) {
  const entries = loadBlockFiles();
  console.log(buildBlockAiPrompt(entries.map((e) => e.spec?.key).filter(Boolean)));
  process.exit(0);
}

if (args.includes('--new')) {
  const keyName = getArg('--new');
  const template = getArg('--template', 'cube');
  if (!keyName || !/^[A-Z][A-Za-z0-9]{1,31}$/.test(keyName)) {
    console.error('Usage: node tools/blockgen.mjs --new <PascalCaseKey> [--template cube|pillar|lamp|furniture|stained_glass|statue]');
    process.exit(1);
  }
  if (!existsSync(BLOCKS_DIR)) mkdirSync(BLOCKS_DIR, { recursive: true });
  const existing = loadBlockFiles();
  if (existing.some((e) => e.spec.key?.toLowerCase() === keyName.toLowerCase())) {
    console.error(`Duplicate block key: ${keyName}`);
    process.exit(1);
  }
  const maxId = existing.reduce((m, e) => Math.max(m, e.spec.id ?? CUSTOM_BLOCK_ID_MIN - 1), CUSTOM_BLOCK_ID_MIN - 1);
  const nextId = Math.max(CUSTOM_BLOCK_ID_MIN, maxId + 1);
  if (nextId > 255) {
    console.error(`Cannot create block: max custom block ID 255 reached (${nextId})`);
    process.exit(1);
  }
  const spec = makeStarterTemplate(keyName, template);
  spec.id = nextId;
  const outPath = join(BLOCKS_DIR, `${nextId}_${keyName}.block.json`);
  writeFileSync(outPath, JSON.stringify(spec, null, 2) + '\n');
  console.log(`Created ${outPath}`);
  process.exit(0);
}

if (args.includes('--validate')) {
  const target = getArg('--validate');
  if (target && !target.startsWith('--')) {
    const raw = JSON.parse(readFileSync(resolve(target), 'utf8'));
    const res = validateBlockSpec(raw);
    if (!res.ok) {
      console.error(`INVALID ${target}:\n  - ${res.errors.join('\n  - ')}`);
      process.exit(1);
    }
    console.log(`VALID ${target}${res.warnings.length ? ` (warnings: ${res.warnings.join('; ')})` : ''}`);
    process.exit(0);
  }
  const entries = loadBlockFiles();
  let bad = 0;
  for (const e of entries) {
    const res = validateBlockSpec(e.spec);
    if (!res.ok) {
      bad++;
      console.error(`INVALID ${e.file}:\n  - ${res.errors.join('\n  - ')}`);
    } else {
      console.log(`OK ${e.file} (${e.spec.key})`);
    }
  }
  if (bad > 0) process.exit(1);
  process.exit(0);
}

if (args.includes('--list')) {
  const entries = loadBlockFiles();
  console.log(`Custom blocks (${entries.length}):`);
  for (const e of entries) {
    const s = e.spec;
    const geom = s.geometry?.type === 'sculpted' ? `sculpted(${s.geometry.boxes.length})` : 'cube';
    const act = s.interact?.kind || (s.enchantPower ? `enchant+${s.enchantPower}` : '-');
    console.log(`  [${String(s.id ?? '?').padStart(3)}] ${s.key.padEnd(22)} ${s.name.padEnd(10)} ${geom.padEnd(13)} ${act}`);
  }
  process.exit(0);
}

if (args.includes('--preview')) {
  const keyArg = getArg('--preview');
  if (!keyArg || keyArg.startsWith('--')) {
    console.error('Usage: node tools/blockgen.mjs --preview <KeyOrId>');
    process.exit(1);
  }
  const entries = loadBlockFiles();
  const hit = entries.find((e) => e.spec.key === keyArg || String(e.spec.id) === keyArg || e.file.includes(keyArg));
  if (!hit) {
    console.error(`Block not found: ${keyArg}`);
    process.exit(1);
  }
  renderAsciiPreview(hit.spec);
  process.exit(0);
}

// Default / --build
const entries = loadBlockFiles();
const res = buildCustomBlockDefsCode(entries);
writeFileSync(OUT_FILE, res.code);
console.log(`Compiled ${res.blockCount} custom blocks and ${res.tileCount} unique tiles (atlas tile max ${res.nextTile - 1}/255) → ${OUT_FILE}`);
