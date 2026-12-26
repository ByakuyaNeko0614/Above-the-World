// 零依賴打包器：src/ → index.html（單一離線檔）。規則見 PLAN.md §3.1 / §3.2。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*['"](\.\/[^'"]+)['"];?[ \t]*$/gm;
const EXPORT_RE = /^export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm;

function analyzeGraph(entry = 'main.js', readSource = (f) => readFileSync(join(SRC, f), 'utf8')) {
  const order = [], state = new Map(), info = new Map();

  function visit(file, stack) {
    if (state.get(file) === 'done') return;
    if (state.get(file) === 'visiting') throw new Error(`循環 import：${[...stack, file].join(' -> ')}`);
    state.set(file, 'visiting');
    const code = readSource(file);
    if (/^\s*import\s+(?!\s*\{)/m.test(code.replace(IMPORT_RE, ''))) throw new Error(`${file}: 只允許 import { ... } from './x.js' 形式`);
    if (/^export\s+default|^export\s*\{/m.test(code)) throw new Error(`${file}: 禁止 export default / export { }`);
    const imports = [];
    for (const m of code.matchAll(IMPORT_RE)) {
      const names = m[1].split(',').map(s => s.trim()).filter(Boolean).map(s => {
        const [a, b] = s.split(/\s+as\s+/);
        return b ? `${a}: ${b}` : a;
      });
      const dep = m[2].slice(2);
      imports.push({ dep, names });
      visit(dep, [...stack, file]);
    }
    const exportsList = [...code.matchAll(EXPORT_RE)].map(m => m[1]);
    info.set(file, { code, imports, exportsList });
    state.set(file, 'done');
    order.push(file);
  }
  visit(entry, []);
  return { order, info };
}

function emitModule(file, info, idMap) {
  const { code, imports, exportsList } = info.get(file);
  const body = code.replace(IMPORT_RE, '').replace(/^export\s+/gm, '');
  const head = imports.map(i => `const { ${i.names.join(', ')} } = ${idMap.get(i.dep)};`).join('\n');
  return `// ---- ${file} ----\nconst ${idMap.get(file)} = (() => {\n${head}\n${body}\nreturn { ${exportsList.join(', ')} };\n})();`;
}

export function bundle(entry = 'main.js', readSource = (f) => readFileSync(join(SRC, f), 'utf8')) {
  const { order, info } = analyzeGraph(entry, readSource);
  const idMap = new Map(order.map((f, i) => [f, `__m${i}`]));
  const parts = order.map(file => emitModule(file, info, idMap));
  const js = `(() => {\n"use strict";\n${parts.join('\n\n')}\n})();\n`;
  new Function(js); // 語法檢查（不執行）
  return { js, order };
}

export function buildHtml() {
  const mainGraph = analyzeGraph('main.js');
  const order = mainGraph.order;
  const hasWorker = existsSync(join(SRC, 'worker.js'));
  let fullJs = '';

  if (hasWorker) {
    const workerGraph = analyzeGraph('worker.js');
    const mainSet = new Set(mainGraph.order);
    const sharedOrder = workerGraph.order.filter(f => mainSet.has(f));
    const sharedSet = new Set(sharedOrder);
    const mainOnlyOrder = mainGraph.order.filter(f => !sharedSet.has(f));
    const workerOnlyOrder = workerGraph.order.filter(f => !sharedSet.has(f));

    const sharedKeys = sharedOrder.map((_, i) => `__s${i}`);
    const sharedIdMap = new Map(sharedOrder.map((f, i) => [f, sharedKeys[i]]));
    const mainIdMap = new Map([...sharedIdMap]);
    mainOnlyOrder.forEach((f, i) => mainIdMap.set(f, `__m${i}`));
    const workerIdMap = new Map([...sharedIdMap]);
    workerOnlyOrder.forEach((f, i) => workerIdMap.set(f, `__w${i}`));

    const sharedInfo = new Map([...mainGraph.info, ...workerGraph.info]);
    const sharedBody = sharedOrder.map(f => emitModule(f, sharedInfo, sharedIdMap)).join('\n\n');
    const sharedFnSrc = `function __atwShared() {\n"use strict";\n${sharedBody}\nreturn { ${sharedKeys.join(', ')} };\n}`;
    const mainBody = mainOnlyOrder.map(f => emitModule(f, mainGraph.info, mainIdMap)).join('\n\n');
    const workerTail = `(() => {\nconst { ${sharedKeys.join(', ')} } = __atwShared();\n${workerOnlyOrder.map(f => emitModule(f, workerGraph.info, workerIdMap)).join('\n\n')}\n})();\n`;

    // 驗證還原出的 Worker 與主程式腳本皆可通過語法檢查
    new Function(`"use strict";\n${sharedFnSrc}\n${workerTail}`);
    fullJs = `(() => {\n"use strict";\n${sharedFnSrc}\nwindow.__ATW_WORKER_SRC__ = '"use strict";\\n' + __atwShared.toString() + '\\n' + ${JSON.stringify(workerTail)};\nconst { ${sharedKeys.join(', ')} } = __atwShared();\n${mainBody}\n})();\n`;
    new Function(fullJs);
  } else {
    fullJs = bundle().js;
  }

  const css = readFileSync(join(SRC, 'style.css'), 'utf8');
  let html = readFileSync(join(SRC, 'index.html'), 'utf8');
  const link = '<link rel="stylesheet" href="style.css">', script = '<script type="module" src="main.js"></script>';
  if (!html.includes(link) || !html.includes(script)) throw new Error('src/index.html 缺少 style.css 或 main.js 的引用標籤');
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const safeJs = fullJs.replace(/<\/script/gi, '<\\/script');
  html = html.replace(link, () => `<style>\n${safeCss}</style>`).replace(script, () => `<script>\n${safeJs}</script>`);
  return { html, order };
}

if (process.argv[1] && /build\.mjs$/.test(process.argv[1])) {
  const { html, order } = buildHtml();
  const out = join(ROOT, 'index.html');
  writeFileSync(out, html);
  console.log(`已輸出 ${out}（${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB）`);
  console.log(`模組順序：${order.map(f => f.replace(/\.js$/, '')).join(', ')}`);
}
