// 零依賴打包器：src/blockEditor.html + src/blockEditor.css + src/blockEditorApp.js → block-editor.html（單一離線檔）
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

export function buildBlockEditorHtml() {
  const { js, order } = bundle('blockEditorApp.js');
  const css = readFileSync(join(SRC, 'blockEditor.css'), 'utf8');
  let html = readFileSync(join(SRC, 'blockEditor.html'), 'utf8');
  const link = '<link rel="stylesheet" href="blockEditor.css">';
  const script = '<script type="module" src="blockEditorApp.js"></script>';
  if (!html.includes(link) || !html.includes(script)) {
    throw new Error('src/blockEditor.html 缺少 blockEditor.css 或 blockEditorApp.js 引用標籤');
  }
  const safeCss = css.replace(/<\/style/gi, '<\\/style');
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  html = html.replace(link, () => `<style>\n${safeCss}</style>`).replace(script, () => `<script>\n${safeJs}</script>`);
  return { html, order };
}

if (process.argv[1] && /build_block_editor\.mjs$/.test(process.argv[1])) {
  const { html, order } = buildBlockEditorHtml();
  const out = join(ROOT, 'block-editor.html');
  writeFileSync(out, html);
  console.log(`已輸出 ${out}（${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB）`);
  console.log(`模組順序：${order.map((f) => f.replace(/\.js$/, '')).join(', ')}`);
}
