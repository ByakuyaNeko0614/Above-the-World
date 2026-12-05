# Changelog

## v0.2.0 — 原始碼還原（開發中）
- 由 v0.1 編譯後的單檔 HTML 還原出模組化 ES module 原始碼（`src/`）。
- 新增零依賴打包器 `tools/build.mjs` 與靜態伺服器 `tools/serve.mjs`。
- 新增 `node:test` 測試，與 v0.1（`legacy/`）逐位元組比對地形、網格、物理。
- 選單頁尾版本字樣改為 `v0.2 · 開發中`；遊戲行為不變。
- 新增 PLAN.md / AGENTS.md / README.md 作為交接文件。
- 打包產物改名為 `index.html`。

## v0.1.0 — 原型（PHASE 01 / PROTOTYPE）
- 種子化無限地形、7 種方塊、碰撞與游泳、畫質設定、效能面板。
