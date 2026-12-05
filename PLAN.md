# Beyond the Horizon — 完善計畫與交接文件（PLAN.md）

> 這份文件是本專案唯一的「事實來源」。任何 AI／開發者接手時，請**先完整閱讀本檔**，再從「§8 進度紀錄」最後一筆和第一個未勾選的任務繼續。
> 每完成一個任務：勾選 checkbox → 在 §8 追加一筆紀錄 → 確認 build 與 test 通過。**不要讓專案停在 build 壞掉的狀態**。

## 1. 專案概況
- 類型：瀏覽器體素（voxel）沙盒探索遊戲，介面為繁體中文。
- 交付物：單一離線 HTML 檔 `index.html`，雙擊即可遊玩，不需伺服器或網路。
- 原始狀態（v0.1 / PHASE 01 PROTOTYPE）：只有一個由 TypeScript 編譯後打包的 HTML，原始碼已遺失。原檔備份在 `legacy/Beyond-the-Horizon.v01.html`（Phase 1 建立）。
- 現有功能：種子化無限地形（區塊 16×16×64，海平面 23）、7 種方塊可無限放置／破壞、碰撞與游泳、指標鎖定操作、畫質設定（區塊半徑、解析度）、效能面板、選單預覽鏡頭、唯讀診斷 API `window.horizonDiagnostics()`。
- 已知缺口：沒有存檔、日夜循環、透明水、環境光遮蔽（AO）、生態域與洞穴，也沒有物品欄、生存模式、音效、觸控、多語系、背景執行緒，文件也只有兩行。

## 2. 核心原則（不可違反）
1. **最終交付物永遠是單一離線 HTML**（所有 CSS、JS、貼圖都內嵌，貼圖用程式繪製，不引用外部圖片或 CDN）。
2. **零執行期依賴、零 npm 依賴**：只用 Node 內建功能（`node:test`、`node:fs`、`node:http`）。不需要 `npm install`。
3. **低硬體需求**：預設設定（區塊半徑 2）在內顯上要維持約 60 FPS；不加即時陰影或後處理。
4. **相容舊存檔**：方塊 ID 一旦定義就永不更改，只能往後新增；存檔格式要帶版本號。
5. UI 文案預設繁體中文（Phase 7 才加英文）。
6. 每個階段結束時：`node --test` 全過、`node tools/build.mjs` 成功、瀏覽器煙霧測試沒有 console 錯誤。

## 3. 目標架構
```
index.html                    ← build 產物（提交它，讓使用者直接玩）
package.json                 ← {"type":"module"}，只有 scripts，沒有 dependencies
PLAN.md / AGENTS.md / README.md / CHANGELOG.md
legacy/Beyond-the-Horizon.v01.html   ← 原始版本，回歸比對用，不可修改
src/
  index.html   開發用頁面：<link rel="stylesheet" href="style.css"> + <script type="module" src="main.js">
  style.css
  main.js      進入點：start(canvas => new Renderer(canvas))
  constants.js SIZE, HEIGHT, SEA, VERSION, B（方塊 ID 物件）
  noise.js     seedOf, hash, noise2（值雜訊）, 之後的 fbm / noise3
  worldgen.js  elevation, tree, generate
  world.js     World 類別（chunks, edits, dirty, get/set/load/unload/target）, key, chunkCoord, index
  blocks.js    （Phase 3）方塊登錄表
  mesh.js      meshChunk（不可碰 DOM，Node 可測）
  textures.js  atlas()（使用 canvas／DOM）
  physics.js   Player, collides, overlaps, ray
  renderer.js  WebGL2 渲染器（原 native.js + render.js 的 SKY/highlight）
  game.js      遊戲主迴圈、輸入、UI（之後可拆成 input.js / hud.js / menu.js）
  save.js / settings.js（Phase 2）, audio.js（Phase 6）, touch.js / i18n.js（Phase 7）, worker.js（Phase 8）
tools/
  build.mjs    零依賴打包器 → 產生 index.html
  serve.mjs    零依賴靜態伺服器（預設 http://localhost:5173）
tests/
  legacy.js    從 legacy HTML 取出舊模組，供回歸比對
  *.test.js
```

### 3.1 模組撰寫規範（打包器依賴這些規則，務必遵守）
- 只用 ES modules，相對路徑必須帶 `.js`：`import { a, b as c } from './x.js';` **一行一個 import**，只能是具名匯入（禁止 `import * as`、default import 和動態 import）。
- 匯出只能寫在宣告前：`export function f`、`export class C`、`export const X = ...`（**一個 export 只宣告一個名稱**）。禁止 `export default`、`export { a, b }` 和 `export let` 後再重新賦值（打包後不是 live binding）。可變狀態要包在物件或類別裡。
- 禁止循環 import（打包器會報錯）。共用常數放 `constants.js`。
- `mesh.js`、`world.js`、`worldgen.js`、`noise.js`、`physics.js`、`save.js` 必須維持「純邏輯、不碰 DOM」，讓 Node 測試可以直接 import。

### 3.2 打包器（tools/build.mjs）行為
1. 從 `src/main.js` 開始解析 import（正則：`^import\s*\{([^}]*)\}\s*from\s*['"](\.\/[^'"]+)['"];?\s*$`，多行模式），DFS 後序得到拓撲順序；發現循環就丟錯。
2. 每個模組：移除 import 行，收集 `^export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)` 的名稱，移除行首 `export `，包成
   `const __m3 = (() => { const { a, b: c } = __m1; …本體… return { x, y }; })();`（`a as c` 轉成 `a: c`）。
3. 整體包進 `(() => { "use strict"; … })();`，先用 `new Function(bundle)` 做語法檢查（不執行）。
4. 讀 `src/index.html`，把 `<link rel="stylesheet" href="style.css">` 換成內嵌 `<style>`，把 `<script type="module" src="main.js"></script>` 換成內嵌 `<script>`（內容中的 `</script` 要跳脫成 `<\/script`）。
5. 寫出根目錄的 `index.html`，印出檔案大小與模組清單。
6. （Phase 8）支援第二個進入點 `src/worker.js`：打包成字串常數，由主程式用 Blob URL 建立 Worker。

## 4. 階段路線圖

### Phase 0 — 交接文件 ✅
- [x] 建立 PLAN.md、AGENTS.md

### Phase 1 — 原始碼還原與工具鏈（地基，最高優先）
- [x] 1.1 把原 HTML 複製到 `legacy/Beyond-the-Horizon.v01.html`（之後不可修改）
- [x] 1.2 依 §3 拆出 `src/`：CSS → `style.css`，markup → `index.html`，各模組改寫成乾淨的 ES module JS（把 `(0, world_js_1.X)` 和 `exports.X` 改成直接引用，`/* B.Air */` 等數字改成 `B.Air`）。**行為必須與原版完全相同**
- [x] 1.3 `tools/build.mjs`（§3.2）與 `tools/serve.mjs`（零依賴，提供 repo 根目錄靜態檔案；`.js` 要回 `text/javascript; charset=utf-8`；要防路徑穿越；port 預設 5173，可用 `--port` 改）
  - 補充：打包產物已改名為 `index.html`，`serve.mjs` 直接對 `/` 提供 `index.html`、對 `/src/` 提供 `src/index.html`
- [x] 1.4 `package.json`：`{"name":"beyond-the-horizon","private":true,"type":"module","scripts":{"build":"node tools/build.mjs","test":"node --test tests/","dev":"node tools/serve.mjs"}}`
- [x] 1.5 `tests/legacy.js`：用正則 `modules\["\.\/([\w]+)\.js"\]=function\(require,module,exports\)\{([\s\S]*?)\n\};\n(?=modules\[|function require)` 取出舊模組，自建 mini require，用 `new Function('require','module','exports', body)` 執行，匯出 `loadLegacy(name)`
- [x] 1.6 回歸測試：
  - `worldgen.test.js`：種子 `seedOf('horizon-08')`、`seedOf('abc')`，區塊 (0,0)、(5,-3)、(-7,12) 的 `generate().blocks` 必須與舊版逐位元組相同；`elevation` 抽樣 200 點相同
  - `mesh.test.js`：在已載入 3×3 區塊的 World 中，(0,0) 的 `meshChunk` 四個陣列與舊版相同
  - `physics.test.js`：`ray`／`collides` 隨機抽樣（固定亂數種子）結果與舊版相同；Player 從空中落下後 `grounded === true`
  - `world.test.js`：set/get、editLimit、邊界標記 dirty 鄰區塊、unload 後 reload 保留修改
- [x] 1.7 把版本字樣改為 `VERSION = '0.2.0'`（選單 footer 改成 `v0.2 · 開發中`），其餘 UI 不變
- [x] 1.8 重寫 README.md（繁中）：簡介、遊玩方式（雙擊 HTML）、開發指令、目錄結構、指向 PLAN.md
- [x] 1.9 建立 `CHANGELOG.md`（v0.1 原型、v0.2 原始碼還原）

**驗收**：`node --test tests/` 全過；`node tools/build.mjs` 成功；用 `node tools/serve.mjs` 開 `http://localhost:5173/` 和 `/src/index.html`，兩者都能顯示選單與預覽地形、沒有 console 錯誤，且 10 秒內 `horizonDiagnostics().ready === true`。

### Phase 2 — 存檔、設定與基礎修正
- [x] 2.1 `settings.js`：localStorage 鍵 `bth.settings.v1`，欄位 `{radius, quality, showStats, fov(50–100, 預設 70), sensitivity(0.2–3, 預設 1), invertY, volume(0–1), language:'zh-Hant'}`；畫質對話框加入 FOV、滑鼠靈敏度、反轉 Y 軸；載入時套用，修改時儲存
- [x] 2.2 `save.js`（純邏輯）：`serialize(state)`／`deserialize(json)`／`validate`。格式：
  `{format:'beyond-the-horizon-save', version:1, gen:1, id, name, seedText, seed, mode:'creative', created, updated, player:{x,y,z,yaw,pitch}, time:0, edits:{"cx,cz":[[i,b],…]}, hotbar:[…], inventory:null}`
  儲存位置：`bth.worlds.v1`（索引陣列：id、name、seedText、updated、mode）與 `bth.world.<id>`（完整資料）。寫入失敗（QuotaExceeded）要顯示通知，不能讓遊戲崩潰
- [x] 2.3 主選單「我的世界」清單：繼續、重新命名、刪除（要確認）、匯出（下載 `<name>.horizon.json`）、匯入（file input + validate）。「新世界」可填名稱與種子
- [x] 2.4 自動存檔：每 30 秒、暫停時、`visibilitychange` 變成 hidden 時、`beforeunload` 時；HUD 短暫顯示「已儲存」
- [x] 2.5 World 支援從存檔載入 edits（`World.fromSave`）並恢復玩家位置與視角
- [x] 2.6 修正：WebGL `webglcontextrestored` 時重建渲染器資源並把所有區塊標記 dirty；操作指南文字依實際按鍵更新；把 game.js 的 `work()` 與 frame 內重複的排程邏輯整合成單一 `scheduleChunkJob()`
- [x] 2.7 除錯 API（只在網址含 `?debug` 時才有）：`window.horizonDebug = {teleport(x,y,z), setBlock(x,y,z,b), setTime(t), save(), state()}`，給自動化測試用（並顯示 `#debugpanel`）
- [x] 2.8 測試：save roundtrip、壞檔／錯版本被拒、settings 範圍夾限

**驗收**：建立世界 → 放幾個方塊 → 重新整理 → 繼續 → 方塊與位置都還在；匯出後匯入成新世界，內容相同。

### Phase 3 — 方塊系統與渲染升級
- [x] 3.1 `blocks.js` 方塊登錄表（**ID 永久固定**）：
  `0 空氣 Air, 1 草地 Grass, 2 泥土 Dirt, 3 石頭 Stone, 4 沙子 Sand, 5 原木 Log, 6 樹葉 Leaves, 7 水 Water, 8 基岩 Bedrock, 9 鵝卵石 Cobblestone, 10 木板 Planks, 11 玻璃 Glass, 12 雪塊 Snow, 13 礫石 Gravel, 14 煤礦 CoalOre, 15 鐵礦 IronOre, 16 仙人掌 Cactus, 17 砂岩 Sandstone, 18 紅磚 Bricks, 19 冰 Ice, 20 雲杉原木 SpruceLog, 21 雲杉葉 SpruceLeaves`
  每筆：`{id, key, name, tiles:{top,side,bottom}, solid, render:'opaque'|'cutout'|'liquid'|'translucent', hardness(秒), drop, breakable, placeable}`。`SOLID`、`NAMES`、`tile()`、`World.set` 的 ID 上限都改成查表
- [x] 3.2 `textures.js` 為每種方塊畫 16×16 程式貼圖，atlas 改成 8 欄 × N 列網格（例如 128×64），mesh 的 UV 計算跟著改；cutout 貼圖（樹葉、玻璃）要有透明像素
- [x] 3.3 生成時 y=0 改用基岩（gen 版本仍是 1；legacy 回歸測試改成比對 y≥1）；基岩不可破壞的判斷改用 `breakable`
- [x] 3.4 meshChunk 輸出兩組 mesh：`opaque`（含 cutout，shader 在 alpha<0.5 時 discard）與 `water`（半透明）。渲染順序：先畫不透明，再開 blending、關 depth write 畫水；水面上方不是水時，頂面下降 0.1
- [x] 3.5 逐頂點環境光遮蔽（AO，經典 side1/side2/corner 公式，跨區塊鄰居用 `w.get`），四角 AO 不對稱時翻轉四邊形對角線
- [x] 3.6 日夜循環：`time ∈ [0,1)`，一天 20 分鐘，暫停時停止；天空色與霧色隨時間漸變（日出橘、白天 SKY、夜晚深藍）；shader 加 `daylight` uniform（最低 0.25）；用 billboard 畫太陽／月亮；time 存進存檔
- [x] 3.7 熱鍵列擴充為 9 格（1–9／滾輪），預設 草地、泥土、石頭、鵝卵石、木板、原木、玻璃、沙子、紅磚
- [x] 3.8 測試：登錄表 ID 唯一且連續；mesh 中水和不透明分開；單一方塊在空世界產生 6 面；AO 值範圍

### Phase 4 — 地形生成 v2（gen: 2）
- [x] 4.1 `noise.js` 加入 `fbm2`（4 octaves）、`noise3`（3D 值雜訊）、`ridged2`
- [x] 4.2 HEIGHT 改為 96、SEA 改為 32（索引公式 y 在最外層，舊 edits 索引仍有效）；meshChunk 只掃到該區塊最高非空氣高度 +1，避免多花時間
- [x] 4.3 生態域（溫度／濕度雜訊，尺度約 400）：海洋、沙灘、平原（稀疏橡樹）、森林（密集橡樹）、沙漠（沙子＋砂岩，有仙人掌、沒有樹）、雪原針葉林（雪頂、雲杉、水面結冰）、山地（ridged 高峰，y>70 覆雪）
- [x] 4.4 洞穴：兩個 3D 雜訊 |n1|<t 且 |n2|<t 形成「義大利麵」洞穴；不能挖穿海底（地表在海平面附近時，距地表 4 格內不開洞）
- [x] 4.5 礦物：煤礦（y<70，較常見）、鐵礦（y<45）、礫石團塊
- [x] 4.6 存檔 `gen` 欄位：載入 gen=1 的舊存檔時顯示「此世界由舊版地形產生，地形將會不同」並詢問是否繼續；新世界一律 gen=2
- [x] 4.7 重新調整出生點搜尋（避開海洋與洞穴）
- [x] 4.8 測試：移除 legacy worldgen 比對，改為快照測試（固定種子與區塊的 FNV-1a 雜湊硬編碼）＋決定性測試＋「出生點腳下是實心、頭上兩格是空氣」

### Phase 5 — 遊玩內容（創造／生存）
- [x] 5.1 建立世界時選擇模式：自由創造（現行）／生存
- [x] 5.2 創造模式：`E` 開方塊選擇器（網格列出所有 placeable 方塊，點選後放進目前熱鍵格）；`F` 切換飛行（Space 上升、C 下降，飛行時不受重力）；滑鼠中鍵「選取方塊」
- [x] 5.3 生存模式物品欄：36 格（9 熱鍵＋27 背包），堆疊上限 64；破壞後掉落物直接進物品欄（`drop`：石頭→鵝卵石、草地→泥土、玻璃→無）；放置會消耗數量
- [x] 5.4 破壞需要時間：按住左鍵 `hardness` 秒，準心旁顯示進度環；放開或換目標就重置
- [x] 5.5 生命值 20（10 顆心）：摔落傷害 `max(0, round(落差-3.5))`；水中氧氣 10 秒，用完每秒扣 1；5 秒沒受傷就每 4 秒回 1；死亡顯示「你倒下了」後在出生點重生（保留物品欄）
- [x] 5.6 簡易合成（物品欄內的「合成」清單，點擊即合成）：原木／雲杉原木→4 木板；4 沙子→1 砂岩；1 沙子＋1 煤礦→1 玻璃；2 泥土＋1 煤礦→1 紅磚；4 鵝卵石→… 可自行擴充，配方寫成資料表
- [x] 5.7 存檔加入 inventory、health、mode、spawn
- [x] 5.8 測試：物品欄堆疊／消耗、合成、摔落傷害計算

### Phase 6 — 音效與氛圍（WebAudio 即時合成，不用音檔）
- [x] 6.1 `audio.js`：在第一次使用者手勢時建立 AudioContext；主音量接 settings.volume
- [x] 6.2 依材質分類（土、石、木、沙、玻璃、葉、雪）的破壞與放置聲（濾波雜訊加包絡）
- [x] 6.3 腳步聲（著地移動時依速度觸發）、入水濺水聲
- [x] 6.4 環境音：白天低音量風聲（濾波噪音），夜晚蟋蟀（短促高頻脈衝）
- [x] 6.5 （可選）簡易雲層：高空一層半透明平面，貼圖用雜訊並緩慢移動

### Phase 7 — 觸控／手機、無障礙、多語系
- [x] 7.1 `touch.js`：`(pointer: coarse)` 時啟用；左半邊虛擬搖桿、右半邊拖曳環顧；按鈕包括 跳躍、破壞、放置、飛行（創造）、暫停、物品欄。不使用指標鎖定時，也要能進入 playing 狀態（重構 game.js 的狀態機，不要只靠 `pointerlockchange`）
- [x] 7.2 `i18n.js`：字串表 `zh-Hant`／`en`，所有 UI 文案改成查表；設定可切換，並存入 settings
- [x] 7.3 無障礙：對話框焦點管理、按鈕 aria-label、提供降低動態選項（關閉選單預覽旋轉）
- [x] 7.4 F1 隱藏 HUD、F2 截圖（canvas.toBlob 下載，需要 `preserveDrawingBuffer` 或在 draw 後立即擷取）、F3 切換效能面板

### Phase 8 — 效能
- [x] 8.1 Web Worker 產生區塊與 mesh（打包器第二進入點，Blob URL；開發模式用 `new Worker('worker.js',{type:'module'})`）；主執行緒只負責上傳 GPU。worker 需要 edits 與鄰區塊資料，用 transferable 傳 `Uint8Array`
- [x] 8.2 頂點壓縮：位置改用 `Int16`／區塊相對座標＋uniform offset，UV 用 `Uint8` tile 索引，顏色／AO 用 `Uint8` normalized，目標是 mesh 記憶體減少 50% 以上
- [x] 8.3 區塊半徑上限提高到 8（設定頁標示「高負載」）；遠距霧化
- [x] 8.4 效能預算：半徑 2 時 Job peak 低於 8 ms；在除錯面板顯示 worker 佇列長度

### Phase 9 — 文件與發佈
- [x] 9.1 README 繁中＋英文、截圖（放 `docs/`）、功能清單、操作表
- [x] 9.2 `.github/workflows/ci.yml`：在 push / PR 時執行 `node --test tests/` 與 `node tools/build.mjs`，再用 `git diff --exit-code index.html` 確認打包產物已更新。GitHub Pages 請在 Settings → Pages → Deploy from branch `main` / root 啟用，遊戲網址：https://byakuyaneko0614.github.io/Beyond-the-Horizon/
- [x] 9.3 CHANGELOG 補齊；選單版本號改為 `v1.0`
- [ ] 9.4 待使用者決定：授權條款（LICENSE）

### Phase 10 — 海洋修正與探索體驗升級（v1.1）
- [x] 10.1 地形水文修正（`worldgen.js`）：大陸高度對比拉伸形成深海（22%–50%）與狹窄沙灘（2 格寬），新增蜿蜒河流並優先於海岸／河畔選擇安全出生點
- [x] 10.2 視覺與氛圍升級（`settings.js`、`renderer.js`）：預設區塊半徑調為 `4`、霧化距離三段設定（`far`／`normal`／`off`）、水下青藍視野與雙面水面、動態水面波光、夜空 64 顆繁星及動態幾何通道
- [x] 10.3 小地圖與地標系統（`waypoints.js`、`minimap.js`、`save.js`）：128×128 俯視小地圖（高程／坡度／水深著色、方向箭頭與邊緣夾限地標）、`M` 鍵切換顯示、`B` 鍵管理地標（含自由創造傳送）與存檔持久化
- [x] 10.4 生態與粒子特效（`wildlife.js`）：方塊破壞碎屑與濺水粒子（上限 180）、天空振翅鳥群（y=58..76）與水中游動魚群（限於 `B.Water`）
- [x] 10.5 整合與發佈（v1.1.0）：更新 `constants.js`、`i18n.js`、UI／HUD、`game.js`、測試與文件；通過全部 48 項測試並完成 `index.html` 打包

### Phase 11 — 世界深度／高度擴張與多元生態系（v1.2）
- [x] 11.1 世界常數與 36 種方塊體系（`constants.js`、`blocks.js`、`textures.js`、`mesh.js`、`physics.js`、`inventory.js`、`audio.js`）：`HEIGHT=192`/`SEA=64`，新增 ID 22–35 共 14 種方塊、8×6（128×96）貼圖圖集、5 組合成配方與材質音效分類
- [x] 11.2 地形生成 v3（`worldgen.js`）：14 種生態域（深海、海洋、沙灘、沼澤、針葉雪原、高山雪峰、惡地峽谷、沙漠、熱帶莽原、熱帶雨林、櫻花林、白樺林、橡樹森林、草原）、深板岩與大型拱形洞窟、金礦／鑽石礦／發光晶石與 7 種植披
- [x] 11.3 渲染、小地圖與生態適配（`renderer.js`、`minimap.js`、`wildlife.js`）：8×6 壓縮 UV 映射、雲層抬升至 y=176 與 far plane 擴大、地底洞窟氛圍、`Minimap` 36 方塊色表與 24 格水深著色、鳥群（y=96..128）與深海魚群
- [x] 11.4 HUD 生態顯示與修正（`game.js`、`i18n.js`、`index.html`、`style.css`）：`gen=3` 存檔升級、羅盤／效能面板／診斷 API 顯示雙語生態域名稱、修復重生時覆寫 `waypoints` 的錯誤、選單版本更新為 `v1.2`
- [x] 11.5 測試與發佈（v1.2.0）：更新 `worldgen`/`minimap`/`wildlife`/`i18n`/`audio`/`world`/`save`/`settings`/`build` 測試（50 項全過）、文件更新與 `index.html` 打包

## 5. 標準指令與驗證流程
```powershell
node --test tests/                 # 單元／回歸測試
node tools/build.mjs               # 產生 index.html
node tools/serve.mjs               # 開發伺服器（背景執行），開啟：
#   http://localhost:5173/                   打包版（index.html）
#   http://localhost:5173/src/index.html     開發版（原始模組）
```
- PowerShell 的 `npm` 被執行原則擋住，**不要修改執行原則**；本專案不需要 npm，直接用 `node`。
- 瀏覽器煙霧測試：開啟上述網址，確認選單與預覽地形有顯示、console 沒有錯誤；在網址加上 `?debug` 可在畫面右下角顯示診斷 JSON（15 秒內 `"ready":true`）。
- 若自動化瀏覽器不支援 WebGL2（畫面顯示「此裝置無法建立 WebGL 2」），請在進度紀錄中註明，改以單元測試為準，交由使用者實機確認。

### Git 與發佈
- Git 路徑（GitHub Desktop 內建）：`$g = "$env:LOCALAPPDATA\GitHubDesktop\app-3.7.2\resources\app\git\cmd\git.exe"`
- 遠端：`https://github.com/ByakuyaNeko0614/Beyond-the-Horizon.git`（branch `main`）
- 規則：commit 訊息用英文、每個 Phase 完成後 commit、交接前 push（不可 `--force`）。
- 若 push 需要登入，會跳出 Git Credential Manager 瀏覽器視窗，需使用者操作；失敗時請使用者用 GitHub Desktop（File → Add local repository → 選此資料夾 → Push origin）推送。

## 6. 交接規則（給下一位 AI）
1. 先讀 §8 最後一筆紀錄，再找第一個未勾選的任務。
2. 一次只做一個子任務；做完就跑測試與 build，勾選後追加紀錄。
3. 如果中途額度可能用完：優先讓程式回到「可 build、測試全過」的狀態，並在紀錄中寫明「做到哪、下一步、已知問題」。
4. 不要修改 `legacy/` 內的檔案；不要變更既有方塊 ID；不要引入外部依賴或 CDN。
5. 調整計畫時（例如發現更好的做法），直接修改本檔對應段落，並在紀錄中說明原因。

## 7. 待使用者決定的事項
- 授權條款（MIT／其他／不開源）
- 生存模式是否要加入飢餓、敵對生物（目前不在範圍內）

## 8. 進度紀錄（只追加，新紀錄寫在最下面）
| 日期 | 執行者 | 完成內容 | 下一步／備註 |
|---|---|---|---|
| 2026-12-05 | Planner (Claude Opus) | 分析原始專案，撰寫 PLAN.md | 開始 Phase 1 |
| 2026-12-05 | Executor (Phase 1) | 完成 Phase 1.1–1.9：legacy 備份、src/ 模組化還原、build.mjs / serve.mjs、package.json、19 項測試（含與 v0.1 逐位元組回歸）全過、README / CHANGELOG。瀏覽器煙霧測試：三個網址皆正常顯示選單與地形、無載入失敗，畫面與 legacy 一致；但自動化瀏覽器無法執行 `horizonDiagnostics()`（無法 evaluate），ready 未以程式驗證，建議使用者實機確認。 | 等待 planner 審查後開始 Phase 2（存檔與設定） |
| 2026-12-05 | Executor (Phase 2) | 改名為 `index.html` 並初始化 git；完成 Phase 2.1–2.8：`settings.js`、`save.js`、我的世界清單（繼續/改名/匯出/匯入/刪除）、自動存檔、`World.fromSave`、`webglcontextrestored` 恢復、`scheduleChunkJob()`、`?debug` 與 `#debugpanel`；23 項測試全過；煙霧測試確認打包版與開發版皆 `ready:true` 且世界存檔可跨重整保留。 | 開始 Phase 3（方塊系統與渲染升級） |
| 2026-12-05 | Executor (Phase 3) | 完成 Phase 3.1–3.8：`blocks.js`（22 種方塊登錄表，保留 `B.Wood` 別名）、8×4 貼圖圖集（含 cutout 透明像素）、y=0 基岩、雙 pass 網格與半透明水體（頂面降 0.1）、逐頂點 AO 與對角線翻轉、日夜循環與太陽月亮 billboard、9 格熱鍵列（含讀檔還原）。舊版 mesh 比對測試已改為結構／AO／水體測試，worldgen 比對改為 y≥1；25 項測試全過，打包版與開發版煙霧測試 `ready:true`、無錯誤。 | 開始 Phase 4（地形生成 v2） |
| 2026-12-05 | Executor (Phase 4) | 完成 Phase 4.1–4.8：`noise.js` 加入 `hash3/noise3/fbm2/ridged2`、`HEIGHT=96`/`SEA=32`、7 種生態域（含寒帶結冰與沙漠仙人掌）、義大利麵洞穴與海底保護、煤礦/鐵礦/礫石、`gen=2` 與舊版 gen=1 警告、`findSpawn`、`meshChunk` maxY 掃描上限優化。測試改為 FNV-1a 快照與獨立物理測試（保留 legacy `seedOf/hash` 比對）；25 項測試全過，煙霧測試 `ready:true`（maxJob 24–33ms）、無錯誤。 | Commit v0.5 並推上 GitHub，接續 Phase 5（創造／生存遊玩內容） |
| 2026-12-05 | Executor (Phase 5) | 完成 Phase 5.1–5.8：自由創造／生存探索模式切換、`inventory.js`（36 格堆疊與 8 組簡易合成配方）、創造模式方塊選擇器／飛行（`F`/`C`）／中鍵吸取方塊、生存模式長按挖掘進度環、摔落／溺水／回血／死亡重生流程、`save.js` 支援 `health`/`spawn`/`inventory`；29 項測試全過，煙霧測試確認打包版與開發版皆 `ready:true` 且模式切換正常、無錯誤。 | Commit v0.6，接續 Phase 6（音效與雲層） |
| 2026-12-05 | Executor (Phase 6) | 完成 Phase 6.1–6.5：`audio.js`（WebAudio 即時合成 7 種材質破壞/放置聲、腳步聲、濺水聲、白天風聲與夜晚蟋蟀）、設定頁主音量滑桿、高空程序化飄動雲層（`renderer.js`）；31 項測試全過，煙霧測試確認打包版與開發版皆 `ready:true`、無錯誤。 | Commit v0.7 並推上 GitHub，接續 Phase 7（觸控、無障礙、多語系） |
| 2026-12-05 | Executor (Phase 7) | 完成 Phase 7.1–7.4：`touch.js`（虛擬搖桿、右半邊拖曳環顧、動作按鈕，並重構 `enterPlay()` 支援無指標鎖定進入遊玩）、`i18n.js`（`zh-Hant` / `en` 全介面切換與方塊/配方翻譯）、無障礙對話框焦點還原與 `reducedMotion` 選項、`F1`/`F2`（draw 後立即擷取截圖下載）/`F3` 快捷鍵；33 項測試全過，煙霧測試（含 `?touch=1` 觸控模式與語言切換）全部通過、無錯誤。 | Commit v0.8，接續 Phase 8（效能優化） |
| 2026-12-05 | Executor (Phase 8) | 完成 Phase 8.1–8.4：頂點壓縮（`Int16` 位置、`Uint8` UV/AO、`Uint16` 索引，GPU mesh 記憶體由 10.85 MB 降至 3.15 MB，減少 71%）、區塊半徑上限提高至 8（動態 far plane／霧化）、Web Worker 背景生成與網格化（打包器嵌入 `__BTH_WORKER_SRC__` 供 Blob URL 使用，開發模式載入 `worker.js` module）；35 項測試全過，煙霧測試（打包版與開發版）皆 `ready:true`、`workerActive:true`、`maxJob` 降為 `2.5 ms`（遠低於 8 ms 預算）、無錯誤。 | Commit v0.9，接續 Phase 9（文件、CI 與 v1.0 發佈） |
| 2026-12-05 | Executor (Phase 9) | 完成 Phase 9.1–9.3：雙語 README、正式預覽截圖 `docs/preview.png`、`.github/workflows/ci.yml`、`CHANGELOG.md` 補齊與選單版本號 `v1.0`；35 項測試全過、build 成功（166.2 KiB）、v1.0 最終煙霧測試（無參數、打包 `?debug`、開發 `?debug`）全數通過、無錯誤，已推送至 `origin/main`。（9.4 LICENSE 依 §7 留待使用者決定） | 交還規劃者總結並回覆使用者 |
| 2026-12-05 | Swarm Integrator (Phase 10) | 完成 Phase 10.1–10.5（v1.1.0）：`worldgen.js` 深海與蜿蜒河流、`settings.js`/`renderer.js` 半徑預設 4／霧化三段／水下視野／水面波光／夜空繁星、`waypoints.js`/`minimap.js`/`save.js` 128×128 小地圖與地標系統（`M`/`B` + 存檔相容）、`wildlife.js` 破壞與濺水粒子／鳥群／魚群，以及 `i18n.js`、`index.html`、`style.css`、`game.js` 整合；48 項測試全過、`node tools/build.mjs` 打包成功（222.3 KiB）。 | 等待協調者驗收與瀏覽器煙霧測試（待 commit/push） |
| 2026-12-05 | Swarm (Phase 11 / Wave 1–3) | 完成 Phase 11.1–11.5（v1.2.0）：`HEIGHT=192`/`SEA=64`、`gen=3` 地形與 14 種生態域、深層洞窟與發光晶石／鑽石礦／金礦、36 種方塊（8×6 貼圖圖集）與 13 組配方、洞窟渲染氛圍與雲層抬升至 176、36 色小地圖與高空鳥群／深海魚群、HUD 雙語生態域標示與重生保留地標修正、`settings.js` 舊版預設半徑 2→4 升級；瀏覽器煙霧與視覺驗證（`/`、`?debug`、`?debug&touch=1`、`/src/index.html?debug` 及高空水域視角皆無 console 錯誤、`ready:true`、`workerActive:true`、`height:192`、`sea:64`，8×6 圖集貼圖、藍色河川海面與遠距霧效畫面確認無誤）；50 項測試全過、`node tools/build.mjs` 打包成功（248.8 KiB）。 | Commit v1.2.0 並推送至 origin/main |
