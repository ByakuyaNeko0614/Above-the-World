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

- **地形生成 v3（`gen: 3`）**：世界高度 192、海平面 64，包含 **14 種生態域**（深海、海洋、沙灘、沼澤、針葉雪原、高山雪峰、惡地峽谷、沙漠、熱帶莽原、熱帶雨林、櫻花林、白樺林、橡樹森林、草原）、蜿蜒河流、深板岩層與大型拱形深層洞窟，以及金礦／鑽石礦／發光晶石等礦脈。
- **視覺、光影與生態氛圍**：**36 種**程序繪製貼圖方塊（8×6 圖集）、Cutout 透明樹葉／玻璃、半透明動態波光水體、水下青藍視野與地底洞窟氛圍、逐頂點環境光遮蔽（AO）、日夜循環（太陽／月亮／夜空繁星／天空霧色漸變）、高空飄動雲層（y=176），以及天空鳥群、深海魚群與方塊破壞／濺水粒子特效。
- **HUD 生態標示、小地圖與地標導航**：羅盤與效能面板即時顯示所在生態域；右上角 128×128 即時俯視小地圖（`M` 隱藏／顯示）支援高程、坡度與 24 格水深著色；按 `B` 管理最多 32 個自訂顏色地標（超出範圍顯示邊緣方向箭頭，自由創造模式支援傳送），隨存檔保留。
- **雙遊玩模式**：
  - **自由創造（Creative）**：無限方塊、方塊選擇器（`E`）、飛行模式（`F`／`Space`／`C`）、滑鼠中鍵吸取方塊。
  - **生存探索（Survival）**：36 格物品欄（9 熱鍵 + 27 背包）、方塊硬度長按挖掘進度環、13 組簡易合成配方、生命值／摔落傷害／水中氧氣與溺水／自動回血／重生。
- **存檔與設定**：localStorage 自動存檔、「我的世界」管理清單（繼續／改名／刪除／匯出與匯入 `.horizon.json`）、視野（FOV）／靈敏度／反轉 Y 軸／主音量／區塊半徑（1–8，預設 4）／霧化距離（遠距／標準／關閉）／解析度／語言切換／降低動態效果。
- **WebAudio 即時合成音效**：7 種材質破壞／放置音效、腳步聲、濺水聲、白天微風與夜晚蟋蟀環境音，無外部音檔。
- **觸控與無障礙**：自動偵測觸控裝置（或加上 `?touch=1` 預覽）顯示虛擬搖桿與動作按鈕；支援鍵盤焦點管理、`F1` 隱藏 HUD、`F2` 截圖下載、`F3` 切換效能面板。
- **背景執行緒優化**：Web Worker 背景執行地形生成與網格化，搭配頂點壓縮（`Int16` 位置、`Uint8` UV/AO、`Uint16` 索引），顯著降低主執行緒停頓與 GPU 記憶體佔用。

### English Summary

- **Terrain v3 (`gen: 3`)**: `192`-block world height and `SEA = 64` with **14 biomes** (Deep Ocean, Ocean, Beach, Swamp, Snowy Taiga, Alpine Peaks, Badlands, Desert, Savanna, Jungle, Cherry Grove, Birch Forest, Oak Forest, Plains), winding rivers, deep slate strata, vaulted underground caverns, and Gold / Diamond / Glow Crystal ores.
- **Visuals, Atmosphere & Wildlife**: **36** procedural blocks (`8×6` atlas), vertex AO, day/night cycle with sun/moon/stars & drifting clouds (`y=176`), water shimmer, underwater tint & deep-cavern fog, configurable fog distance (`Far` / `Normal` / `Off`), plus soaring birds, ocean fish, and break/splash particles.
- **Navigation & Modes**: Live HUD biome badge on compass and stats, toggleable `128×128` minimap (`M`), colored waypoints (`B`, Creative teleport, saved per world), Creative & Survival modes (`36`-slot inventory, `13` recipes, health/oxygen), WebAudio procedural SFX, touch controls, and Web Worker chunk streaming.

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
| 切換小地圖 / 地標管理 | `M` / `B` |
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
  constants.js / blocks.js     版本、世界常數（192 高度／64 海平面）與 36 種方塊登錄表
  noise.js / worldgen.js       2D/3D 雜訊、14 種生態域、深層洞穴、礦脈與出生點搜尋
  world.js / save.js           區塊狀態管理與存檔序列化／驗證
  mesh.js / textures.js        壓縮頂點網格化（含 AO）與 8×6 程序化貼圖圖集
  physics.js / inventory.js    碰撞、射線檢測、飛行／摔落與物品欄合成
  audio.js / renderer.js       WebAudio 即時合成音效與 WebGL 2 雙 pass 渲染器
  waypoints.js / minimap.js    地標管理計算與 128×128 俯視小地圖
  wildlife.js                  天空鳥群、海洋魚群與破壞／濺水粒子系統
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
