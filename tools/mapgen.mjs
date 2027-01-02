// 零依賴 CLI 地圖生成器：支援範本、提示詞、外部藍圖 JSON 編譯為 Above the World v2 存檔
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileBlueprint, buildAiSystemPrompt } from '../src/mapBlueprint.js';
import { MAP_PRESETS, getPresetById, composeBlueprintFromPrompt } from '../src/mapPresets.js';

function getArg(flag, fallback = null) {
  const i = process.argv.indexOf(flag);
  if (i >= 0 && i + 1 < process.argv.length && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1];
  return fallback;
}

if (process.argv.includes('--list')) {
  console.log('Available presets:');
  for (const p of MAP_PRESETS) {
    console.log(`  - ${p.id.padEnd(20)} [${p.dim.padEnd(11)}] ${p.name} (${p.enName})`);
  }
  process.exit(0);
}

if (process.argv.includes('--schema')) {
  const promptText = getArg('--prompt', 'Build a stunning sky sanctuary.');
  const dim = getArg('--dim', 'overworld');
  const size = getArg('--size', 'medium');
  console.log(buildAiSystemPrompt({ prompt: promptText, dim, size }));
  process.exit(0);
}

const bpFile = getArg('--blueprint');
const presetId = getArg('--preset');
const promptArg = getArg('--prompt');
const dimArg = getArg('--dim', 'auto');
const sizeArg = getArg('--size', 'medium');
const outFile = getArg('--out');
const exportBpFile = getArg('--export-blueprint');

let blueprint = null;
if (bpFile) {
  blueprint = readFileSync(resolve(bpFile), 'utf8');
} else if (presetId) {
  const found = MAP_PRESETS.find((p) => p.id === presetId);
  if (!found) {
    console.error(`找不到預設地圖：${presetId}`);
    process.exit(1);
  }
  blueprint = found.blueprint;
} else if (promptArg) {
  blueprint = composeBlueprintFromPrompt(promptArg, { dim: dimArg, size: sizeArg });
} else {
  blueprint = MAP_PRESETS[0].blueprint;
}

const res = compileBlueprint(blueprint);
if (!res.ok) {
  console.error('藍圖編譯失敗：', res.errors.join('; '));
  process.exit(1);
}

if (exportBpFile) {
  writeFileSync(resolve(exportBpFile), JSON.stringify(res.blueprint, null, 2));
}

if (outFile) {
  writeFileSync(resolve(outFile), res.saveJson);
  console.log(`已輸出存檔：${resolve(outFile)}`);
} else {
  console.log(`編譯成功：${res.blueprint.name} [${res.stats.dimId}]`);
}
console.log(JSON.stringify(res.stats, null, 2));
if (res.warnings.length > 0) {
  console.warn('Warnings:', res.warnings);
}
