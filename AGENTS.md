# AGENTS.md
本專案的完整計畫、架構規範與進度都在 [PLAN.md](PLAN.md)。開始任何工作前，請先讀 PLAN.md 的 §2（原則）、§3.1（模組規範）、§6（交接規則）與 §8（進度紀錄）。
- 測試：`node --test "tests/*.test.js"`
- 打包：`node tools/build.mjs` → `index.html`
- 開發伺服器：`node tools/serve.mjs`（`http://localhost:5173/` 打包版、`http://localhost:5173/src/index.html` 開發版）
- Git（GitHub Desktop 內建）：`& "$env:LOCALAPPDATA\GitHubDesktop\app-3.7.2\resources\app\git\cmd\git.exe"`，commit 訊息請用英文。
- 不需要 npm、不要修改 PowerShell 執行原則、不要修改 `legacy/`。
