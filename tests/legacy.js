// 從 legacy/Beyond-the-Horizon.v01.html 取出舊版模組，供回歸比對。
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'legacy', 'Beyond-the-Horizon.v01.html');
const html = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const bodies = new Map();
for (const m of html.matchAll(/modules\["\.\/([\w]+)\.js"\]=function\(require,module,exports\)\{([\s\S]*?)\n\};\n(?=modules\[|function require)/g)) {
  bodies.set(m[1], m[2]);
}
const cache = new Map();

function requireLegacy(id) {
  const name = id.replace(/^\.\//, '').replace(/\.js$/, '');
  if (cache.has(name)) return cache.get(name).exports;
  if (!bodies.has(name)) throw new Error(`legacy 模組不存在：${id}`);
  const module = { exports: {} };
  cache.set(name, module);
  new Function('require', 'module', 'exports', bodies.get(name))(requireLegacy, module, module.exports);
  return module.exports;
}

export function loadLegacy(name) {
  return requireLegacy(name);
}

export const legacyModules = [...bodies.keys()];
