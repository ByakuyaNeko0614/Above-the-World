# Changelog

## v0.4.0 — 方塊系統與渲染升級（開發中）
- 新增方塊登錄表 `blocks.js`（22 種方塊，ID 永久固定，包含鵝卵石、木板、玻璃、雪塊、礫石、煤礦、鐵礦、仙人掌、砂岩、紅磚、冰、雲杉等）。
- `textures.js` 改為 8×4 貼圖圖集（128×64），支援樹葉／玻璃 cutout 透明像素與水／冰半透明紋理。
- `mesh.js` 分離不透明與水體網格、水面頂面下降 0.1，並加入逐頂點環境光遮蔽（AO）與對角線翻轉。
- `renderer.js` 加入雙 pass 渲染與日夜循環（天空／霧色漸變、`daylight` 光照與太陽／月亮）。
- 熱鍵列擴充為 9 格（1–9／滾輪），y=0 改為不可破壞的基岩。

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
