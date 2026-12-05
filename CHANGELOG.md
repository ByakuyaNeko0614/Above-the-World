# Changelog

## v0.3.0 — 存檔、設定與基礎修正（開發中）
- 新增世界存檔系統（`save.js`）：自動存檔、主選單「我的世界」清單、重新命名、刪除、匯出／匯入 `.horizon.json`。
- 新增設定系統（`settings.js`）：本機持久化，並於設定對話框加入視野（FOV）、滑鼠靈敏度與反轉 Y 軸。
- 修正 WebGL `webglcontextrestored` 資源重建、整理區塊排程為 `scheduleChunkJob()`，並更新操作指南。
- 新增 `?debug` 模式（`window.horizonDebug` 與 `#debugpanel`）。

## v0.2.0 — 原始碼還原（開發中）
- 由 v0.1 編譯後的單檔 HTML 還原出模組化 ES module 原始碼（`src/`）。
- 新增零依賴打包器 `tools/build.mjs` 與靜態伺服器 `tools/serve.mjs`。
- 新增 `node:test` 測試，與 v0.1（`legacy/`）逐位元組比對地形、網格、物理。
- 選單頁尾版本字樣改為 `v0.2 · 開發中`；遊戲行為不變。
- 新增 PLAN.md / AGENTS.md / README.md 作為交接文件。
- 打包產物改名為 `index.html`。

## v0.1.0 — 原型（PHASE 01 / PROTOTYPE）
- 種子化無限地形、7 種方塊、碰撞與游泳、畫質設定、效能面板。
