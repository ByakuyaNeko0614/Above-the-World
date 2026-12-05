# Beyond the Horizon｜無盡之境

![Beyond the Horizon Preview](docs/preview.png)

一款輕量級、零依賴的瀏覽器體素（Voxel）沙盒探索遊戲。支援繁體中文與英文介面，打包成單一離線 `index.html`，雙擊即可在任何支援 WebGL 2 的現代瀏覽器遊玩。

A lightweight, zero-dependency procedural voxel sandbox exploration game for the browser. Ships as a single self-contained offline `index.html` with bilingual UI (`zh-Hant` / `en`) and WebGL 2 rendering.

---

## 立即遊玩 / Play

- **線上遊玩（GitHub Pages）**：https://byakuyaneko0614.github.io/Beyond-the-Horizon/
  > 於 GitHub Repo 啟用 **Settings → Pages → Deploy from branch `main` / `/ (root)`** 即可開放線上遊玩。
- **離線遊玩 / Offline**：下載或直接雙擊根目錄的 `index.html`（支援 Chrome / Edge / Firefox）。

---

## 功能亮點 / Features

- **地形生成 v2（`gen: 2`）**：高度 96、海平面 32，包含 7 種生態域（海洋、沙灘、平原、森林、沙漠與仙人掌、雪原針葉林與結冰水域、高聳山地）、3D 洞穴、煤礦／鐵礦／礫石。
- **視覺與氛圍**：22 種程序繪製貼圖方塊、Cutout 透明樹葉／玻璃、半透明水體、逐頂點環境光遮蔽（AO）、日夜循環（太陽／月亮／天空霧色漸變）與飄動雲層。
- **雙遊玩模式**：
  - **自由創造（Creative）**：無限方塊、方塊選擇器（`E`）、飛行模式（`F`／`Space`／`C`）、滑鼠中鍵吸取方塊。
  - **生存探索（Survival）**：36 格物品欄（9 熱鍵 + 27 背包）、方塊硬度長按挖掘進度環、簡易合成配方、生命值／摔落傷害／水中氧氣與溺水／自動回血／重生。
- **存檔與設定**：localStorage 自動存檔、「我的世界」管理清單（繼續／改名／刪除／匯出與匯入 `.horizon.json`）、視野（FOV）／靈敏度／反轉 Y 軸／主音量／區塊半徑（1–8）／解析度／語言切換／降低動態效果。
- **WebAudio 即時合成音效**：7 種材質破壞／放置音效、腳步聲、濺水聲、白天微風與夜晚蟋蟀環境音，無外部音檔。
- **觸控與無障礙**：自動偵測觸控裝置（或加上 `?touch=1` 預覽）顯示虛擬搖桿與動作按鈕；支援鍵盤焦點管理、`F1` 隱藏 HUD、`F2` 截圖下載、`F3` 切換效能面板。
- **背景執行緒優化**：Web Worker 背景執行地形生成與網格化，搭配頂點壓縮（`Int16` 位置、`Uint8` UV/AO、`Uint16` 索引），顯著降低主執行緒停頓與 GPU 記憶體佔用。

---

## 操作說明 / Controls

| 操作 / Action | 按鍵 / Input |
|---|---|
| 移動 / Move | `W A S D` |
| 環顧 / Look | 滑鼠 / Mouse |
| 跳躍 / 游泳 / 飛行上升 | `Space` |
| 奔跑 / 加速飛行 | `Shift` |
| 切換飛行 / 飛行下降（創造） | `F` / `C` |
| 方塊選擇 / 物品欄與合成 | `E` |
| 破壞方塊（生存需按住） | 滑鼠左鍵 / LMB |
| 放置方塊 / 吸取方塊 | 滑鼠右鍵 / 中鍵 (RMB / MMB) |
| 選擇熱鍵欄 | `1 – 9` / 滾輪 (Scroll) |
| 隱藏 HUD / 截圖 / 效能面板 | `F1` / `F2` / `F3` |
| 暫停 / 解除滑鼠鎖定 | `Esc` |

---

## 開發指南 / Development

本專案**零外部依賴、不需 `npm install`**，僅需 Node.js（內建 `node:test`、`node:fs`、`node:http`）：

```powershell
node --test tests/        # 執行單元與快照測試
node tools/build.mjs      # 打包 src/ 與 src/worker.js → index.html
node tools/serve.mjs      # 啟動開發伺服器：
                          #   http://localhost:5173/（打包版）
                          #   http://localhost:5173/src/index.html（開發版）
```

> 加上 `?debug` 參數可開啟畫面右下角除錯資訊面板與 `window.horizonDebug` API；加上 `?touch=1` 可在桌機測試觸控介面。

---

## 目錄結構 / Project Structure

```
index.html                     打包產物（直接離線遊玩，亦為 GitHub Pages 入口）
src/                           原始碼（ES modules）
  constants.js / blocks.js     版本、世界常數與 22 種方塊登錄表
  noise.js / worldgen.js       2D/3D 雜訊、生態域、洞穴、礦物與出生點搜尋
  world.js / save.js           區塊狀態管理與存檔序列化／驗證
  mesh.js / textures.js        壓縮頂點網格化（含 AO）與程序化貼圖圖集
  physics.js / inventory.js    碰撞、射線檢測、飛行／摔落與物品欄合成
  audio.js / renderer.js       WebAudio 即時合成音效與 WebGL 2 雙 pass 渲染器
  i18n.js / touch.js           多語系字串表與觸控虛擬搖桿
  settings.js / worker.js      本機設定夾限儲存與背景執行緒網格化
  game.js / main.js            主迴圈、狀態機與 UI 控制
tools/                         零依賴打包器（build.mjs）與開發伺服器（serve.mjs）
tests/                         node:test 單元與回歸測試
docs/                          預覽截圖（preview.png）
legacy/                        v0.1 原始版本（唯讀）
PLAN.md / AGENTS.md            開發路線圖與 AI 協作交接文件
```

詳細路線圖與開發紀錄請見 [PLAN.md](PLAN.md) 與 [CHANGELOG.md](CHANGELOG.md)。
