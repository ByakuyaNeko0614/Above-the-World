# AGENTS.md
本專案的完整計畫、架構規範與進度都在 [PLAN.md](PLAN.md)。開始任何工作前，請先讀 PLAN.md 的 §2（原則）、§3.1（模組規範）、§6（交接規則）與 §8（進度紀錄）。
- 測試：`node --test "tests/*.test.js"`
- 方塊編譯：`node tools/blockgen.mjs --build`（從 `blocks/*.block.json` 生成 `src/customBlockDefs.js`；詳見 `blocks/README.md`）
- Wiki 同步：`node tools/sync_wiki_data.mjs` → `wiki.html`
- 打包：`node tools/build.mjs` → `index.html`、`node tools/build_editor.mjs` → `editor.html`、`node tools/build_block_editor.mjs` → `block-editor.html`
- 開發伺服器：`node tools/serve.mjs`（`http://localhost:5173/` 打包版、`http://localhost:5173/src/index.html` 開發版、`http://localhost:5173/editor.html` 地圖工坊、`http://localhost:5173/block-editor.html` 方塊工坊、`http://localhost:5173/wiki.html` 百科）
- Git（GitHub Desktop 內建）：`& "$env:LOCALAPPDATA\GitHubDesktop\app-3.7.2\resources\app\git\cmd\git.exe"`，commit 訊息請用英文。
- 不需要 npm、不要修改 PowerShell 執行原則、不要修改 `legacy/`。
