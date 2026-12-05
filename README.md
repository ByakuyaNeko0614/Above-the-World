# Beyond the Horizon｜無盡之境

瀏覽器體素（voxel）沙盒探索遊戲：每個世界都從一顆種子開始，向地平線盡頭探索、破壞與建造。介面為繁體中文，**單一離線 HTML、不需要伺服器或網路**。

## 遊玩
- 線上遊玩（啟用 GitHub Pages 後）：https://byakuyaneko0614.github.io/Beyond-the-Horizon/
- 離線遊玩：直接雙擊 `index.html`，使用支援 WebGL 2 的瀏覽器（Chrome / Edge / Firefox）。

| 操作 | 按鍵 |
|---|---|
| 移動 | W A S D |
| 環顧 | 滑鼠 |
| 跳躍／游泳上浮 | Space |
| 奔跑 | Shift |
| 破壞／放置方塊 | 左鍵／右鍵 |
| 選擇方塊 | 1–7／滾輪 |
| 暫停 | Esc |

## 開發
只需要 Node.js（不需要 `npm install`，零依賴）：

```powershell
node --test tests/        # 單元與回歸測試
node tools/build.mjs      # 打包成 index.html
node tools/serve.mjs      # 開發伺服器：http://localhost:5173/（打包版）與 /src/index.html（開發版）
```

> Windows PowerShell 若因執行原則無法使用 `npm`，直接用上述 `node` 指令即可。

## 目錄結構
```
index.html                打包產物（直接遊玩，亦為 GitHub Pages 入口）
src/                      原始碼（ES modules）：世界生成、網格化、物理、渲染、遊戲迴圈
tools/                    build.mjs（打包器）、serve.mjs（靜態伺服器）
tests/                    node:test 測試，含與 v0.1 的逐位元組回歸比對
legacy/                   v0.1 原始版本（唯讀，回歸比對用）
PLAN.md                   完整路線圖與交接文件
```

## 計畫與交接
完整路線圖（存檔、方塊擴充、日夜與水、生態域與洞穴、生存模式、音效、觸控、效能）與進度紀錄請見 [PLAN.md](PLAN.md)；AI 協作者請先讀 [AGENTS.md](AGENTS.md)。

## 狀態
v0.2（開發中）：原始碼已還原為模組化專案，遊戲行為與 v0.1 完全一致。
