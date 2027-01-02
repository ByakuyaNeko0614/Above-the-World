# Above the World（穹頂之上）— 完善計畫與交接文件（PLAN.md）

> 這份文件是本專案唯一的「事實來源」。任何 AI／開發者接手時，請**先完整閱讀本檔**，再從「§8 進度紀錄」最後一筆和第一個未勾選的任務繼續。
> 每完成一個任務：勾選 checkbox → 在 §8 追加一筆紀錄 → 確認 build 與 test 通過。**不要讓專案停在 build 壞掉的狀態**。

## 1. 專案概況
- 類型：瀏覽器體素（voxel）沙盒探索遊戲，介面支援繁體中文與英文。
- 交付物：單一離線 HTML 檔 `index.html`，雙擊即可遊玩，不需伺服器或網路（GitHub Pages 可直接託管靜態首頁）。
- 原始狀態（v0.1 / PHASE 01 PROTOTYPE）：只有一個由 TypeScript 編譯後打包的 HTML，原始碼已遺失。原檔備份在 `legacy/Beyond-the-Horizon.v01.html`（Phase 1 建立）。
- 現況功能（v1.2.0）：模組化 ES 原始碼架構、`16×16×192` 區塊（`SEA = 64`）、36 種方塊與 `8×6` 程式貼圖圖集、14 種自然生態域與大型洞窟／深層礦脈、13 組簡易合成配方、創造／生存雙模式、WebAudio 程式音效、觸控虛擬搖桿、多語系、Web Worker 背景串流＋壓縮頂點、三段霧距、水下視野與水面波光、夜空繁星、128×128 俯視小地圖與地標（`M`/`B`）、天空鳥群與海洋魚群、50 項單元／整合測試全過，單檔打包 `index.html` 約 `248.8 KiB`。
- 已知待補強缺口（相較成熟體素沙盒與原創願景）：目前美術仍偏傳統方塊像素、缺乏真體素彩色光照與自製光影著色器、合成系統僅 13 組無分類點擊清單（較陽春）、缺乏工作站／方塊實體／建築半磚階梯、缺乏重力落石／流體／3D 掉落物物理、未實作可交互動物／敵怪／Boss／NPC 文明、僅單一主世界維度，且尚未支援部署於 GitHub Pages 時的多人 P2P 聯機。

## 1.5 作品差異化定位宣言（拒絕成為單純 Minecraft 複製品）
本專案的長期目標不是做「瀏覽器版山寨 Minecraft」，而是樹立獨特的作品靈魂：**「失落星象文明 × 東亞青綠山水美學 × 晶石共鳴龐克（Crystal-Resonance）」**。凡是後續新增的美術、玩法、機關、異界與生態，都依循以下五項差異化支柱設計：
1. **原創美術與自製材質包（非 MC 寫實噪點風）**：放棄模仿 Minecraft 早期 16×16 寫實砂石噪點，全面升級為支援 `32×32`（低配可切 `16×16`）與多通道圖集（Albedo 色彩＋Emissive 自發光＋Material 浮雕法線高度）的原創手繪風，並內建三套風格截然不同的程式化材質包（「青嵐水墨」、「星塵幾何」、「暖陶繪本」），搭配相鄰連紋（CTM）與可匯入 `.horizon-pack.json`。
2. **原創風格化光影管線（非外部照搬）**：自製雙通道真體素彩色光照（天空光＋RGB 晶石光色溫）、雙月極光與 Rayleigh/Mie 地平線散射、依水深漸變的翡翠青水體＋近岸泡沫＋焦散，以及分級畫質系統（低配保 60 FPS，中高階開啟單級聯軟陰影、微風葉擺與輕量 Emissive Bloom）。
3. **原創奇幻生態系與異界維度（非地獄／終界照搬）**：在 14 種自然地形外，打造 7 大奇幻生態系（星螢蕈林、玄武晶柱海灣、浮石風谷、琉璃鹽漠、沉沒古星城、緋紅竹海溫泉、琥珀巨樹冠層），並設計 3 個全新原創維度——「**雲穹浮界 Aetheris**（低重力雲海＋墜落穿雲回主世界）」、「**熾核地淵 Pyroclasm Core**（上下基岩熔岩鍛造界）」、「**星淵裂境 Astral Rift**（星象碎片終局空間）」。
4. **原創工藝與核心玩法（跳脫紅石與陽春合成表）**：
   - 以「**共鳴晶能（Resonance Network）**」（風車／聚晶板＋視線光束共鳴柱＋分束稜鏡邏輯＋浮力平台／短距傳送陣）取代鋪滿地面的紅石粉。
   - 以「**地平線滑翔翼＋氣流柱＋晶能鉤索**」強調 `HEIGHT = 192+` 縱向峽谷與浮島探索樂趣。
   - 以「**3×3 自由探索格＋分類藍圖配方書＋五大工藝工作站（手藝台、高爐窯、晶石共鳴台、煉金鍋、製圖星盤桌）**」取代現行 13 組平面按鈕清單。
5. **純靜態 GitHub Pages 也能直接聯機**：針對 GitHub Pages 無後端特性，採用瀏覽器原生 WebRTC DataChannel P2P 雙軌架構（**Tier A 零伺服器邀請碼開箱即用**＋**Tier B 可選極簡免費邊緣信令 6 碼房間連結**），讓靜態網頁也能與好友即時共建與討伐 Boss。

## 1.6 競品對照與補強盤點（vs. Mojang Minecraft 與獨立體素沙盒）
以下盤點正版 *Minecraft（Java/Bedrock）* 與標竿獨立體素作品（如 *Vintage Story*、*Veloren*、*Luanti/Minetest*、主流 Web WebGL 體素引擎）之長處，轉化為本專案的具體補強方向：

| 系統構面 | 本專案現況（v1.2.0） | 正版 Minecraft / 標竿體素作法 | 本專案獨創補強方向（規劃階段） |
|---|---|---|---|
| **材質與美術風格** | `16×16` 單一 RGBA 程式貼圖（36 方塊），顏色近似傳統體素噪點 | MC 為 `16×16` 多版本演化且支援資源包；獨立佳作有連紋與風格化色票 | **Phase 13**：內建 3 套原創程式化材質包（青嵐水墨／星塵幾何／暖陶繪本）、支援 `32×32`、自發光 Emissive／材質通道、相鄰連紋 CTM、`.horizon-pack.json` 匯入 |
| **光照與光影著色器** | 固定單向面明暗 + 逐頂點 AO + 時間線性 `daylight`；無塊體光源與陰影 | MC 有 0–15 天空/方塊光與平滑光照，外部需裝 Iris/OptiFine 光影包；開源引擎自帶水體反射與微風葉動 | **Phase 14**：`lighting.js` 雙通道 **RGB 彩色體素光照**（BFS 即時擴散）、分級光影 Preset（`Low`~`Ultra`）、雙月極光天穹、水深漸層／岸線泡沫／水下焦散、太陽單級聯軟陰影＋Emissive Bloom＋動態天氣四季 |
| **生態系與遺跡地城** | 14 種自然生態域、7 種簡易樹形、義大利麵洞窟＋拱形深窟，無結構遺跡 | MC 與 Veloren 擁有多層神殿、要塞、地下遺跡與區域戰利品表 | **Phase 17**：新增 **7 大原創奇幻生態系**（共 21 種）、跨區塊遺跡結構系統（觀星遺址、沉沒古星城、晶匠工坊、迷宮地城）與自適應程序化配樂 |
| **方塊形狀與方塊實體** | 僅完整正方體 `1×1×1` 方塊（含水體頂面降 0.1）；無方塊附帶資料 | 皆支援半磚、階梯、柵欄、門、箱子容器、告示牌、光源燈具與工作站 | **Phase 12 & 15**：區塊新增 `meta` 層；`mesh.js` 支援 9 種建築幾何形狀；`blockEntities.js` 支援 27 格儲物箱、告示牌、個人重生營火／床鋪 |
| **合成系統與工具進程** | 背包底部 **13 組**固定點擊清單；無手工具區分、無耐久度、無熔煉 | MC 有 3×3 工作台、配方書、多階材質與附魔；Vintage Story 有工作站儀式與鍛造工藝 | **Phase 15**：擴充至 **80+ 配方**；實作「**3×3 自由實驗格＋分類藍圖書＋批次合成**」；新增 **5 階工具裝備**與 **5 大工藝工作站**（含共鳴詞條注入、熔爐、煉金鍋、星盤桌） |
| **物理與移動體驗** | 玩家 AABB 碰撞、重力摔傷、基礎游泳；無流體擴散、無沙礫墜落、無滑翔 | 沙礫下落、水岩流動與交會、3D 掉落物實體、鞘翅滑翔＋三叉戟／鉤索 | **Phase 16**：沙礫雪塊坍塌實體、水／熔岩／溫泉流體自動機、3D 彈跳與磁吸掉落物、拋射物物理、**滑翔翼＋熱氣流＋晶能鉤索** |
| **機關與自動化** | 尚無任何邏輯、機關或能量系統 | MC 使用紅石粉／中繼器／活塞；Create 等模組採旋轉動能傳導 | **Phase 16.5**：原創「**共鳴晶能（Resonance）**」——風車／太陽聚晶供能＋**光束共鳴柱遠距無線傳輸**＋稜鏡邏輯＋浮力升降梯與傳送陣 |
| **多維度世界** | 僅單一主世界（Y=0..191） | MC 有主世界、地獄（下界）、終界 | **Phase 18**：3 個原創異界——**雲穹浮界 Aetheris**（低重力＋墜落穿雲回主世界）、**熾核地淵 Pyroclasm Core**（雙基岩熔岩鍛造界）、**星淵裂境 Astral Rift** |
| **動物生態** | 僅環境裝飾用天空鳥群（y=96..128）與魚群，無碰撞與互動 | 具骨骼動畫、覓食繁殖、馴服與騎乘 | **Phase 19.1–19.3**：統一體素骨骼動畫、陸海空 **7+ 新動物**、餵食繁殖、背包駝獸與可滑翔雲穹天馬 |
| **怪物與 Boss 戰** | 無敵對生物、無戰鬥武器與難度選項 | 依光照生成多種敵怪＋末影龍／凋零等階段 Boss 戰 | **Phase 19.4–19.6**：依真體素光照生成 7+ 原創敵怪、戰鬥連段／閃避／擊退手感、Peaceful/Normal/Hardcore 模式，以及 **4 大階梯式多階段 Boss** |
| **NPC 與聚落文明** | 無村落建築、無 NPC、無交易與任務 | MC 有村民作息與以物易物；RPG 體素作有動態村落、聲望委託與冒險同伴 | **Phase 20**：5 種特色聚落、5 類具日夜作息 NPC（含流浪星象商）、雙語對話樹＋星晶幣經濟＋動態委託、可指派換裝的冒險同伴 |
| **多人聯機（GitHub Pages）** | 純本機單人遊戲（`localStorage`） | Java 版需架獨立 Server；網頁版多半依賴集中式付費 WebSocket 主機 | **Phase 21**：專為靜態託管打造的 **WebRTC DataChannel P2P 雙軌架構**（Chunk Delta 差異同步、Tier A 零伺服器邀請碼＋Tier B 可選免費 6 碼房間連結、遠端 3D 玩家與隊友小地圖） |

## 2. 核心原則（不可違反）
1. **最終交付物永遠是單一離線 HTML**：所有核心 CSS、JS、程式貼圖與預置資料都內嵌於 `index.html`，單機離線遊玩永遠零外部依賴或 CDN；未來 Phase 21 聯機之可選免費邊緣信令僅於主動開啟網路房間時使用，且必須提供零伺服器邀請碼（Tier A）離線降級。
2. **零執行期 npm 依賴**：開發工具鏈只用 Node 內建功能（`node:test`、`node:fs`、`node:http`）。不需要 `npm install`。
3. **分級畫質與低硬體底線**：畫質預設為 `Low`（預設半徑 2–4、無即時陰影與後處理）時於內顯維持約 60 FPS；Phase 14 起的高畫質光影模組（`Medium`／`High`／`Ultra`）必須皆可獨立開關或降級，不強迫低配裝置負擔。
4. **相容舊存檔與 ID 永久制**：方塊 ID（目前 `0..35`）、未來道具／生物／維度命名空間一旦定義就永不更改，只能往後新增；存檔格式需帶 `version` 與 `gen` 並提供自動無損遷移路徑。
5. **雙語介面同步推進**：UI 文案支援繁體中文（預設）與英文，任何新功能與設定項需同步維護 `i18n.js` 兩語鍵值並通過一致性測試。
6. **每階段驗收門檻**：每個階段結束時：`node --test "tests/*.test.js"` 全過、`node tools/build.mjs` 成功、瀏覽器煙霧測試沒有 console 錯誤。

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
  minimap.js / waypoints.js / wildlife.js（Phase 10–11）
tools/
  build.mjs    零依賴打包器 → 產生 index.html
  serve.mjs    零依賴靜態伺服器（預設 http://localhost:5173）
tests/
  legacy.js    從 legacy HTML 取出舊模組，供回歸比對
  *.test.js
```

### 未來擴充模組地圖（Phase 12–21 規劃，仍須遵守 §3.1 打包規則）
```
src/
  state.js / input.js / hud.js / menu.js    （Phase 12：拆解 game.js，只留主迴圈組裝）
  blockEntities.js                          （Phase 12：箱子、工作站、告示牌、傳送陣資料）
  pack.js                                   （Phase 13：原創材質包管理器與 .horizon-pack.json）
  lighting.js / shaders.js / weather.js     （Phase 14：RGB 真體素光照、光影 Preset 與天氣四季）
  items.js / crafting.js / stations.js      （Phase 15：5 階道具裝備、3×3＋配方書、5 大工藝台）
  falling.js / fluid.js / glider.js / resonance.js  （Phase 16：落石物理、流體、滑翔鉤索、共鳴晶能）
  structures.js / loot.js / music.js        （Phase 17：跨區遺跡地城、戰利品表與程序化配樂）
  dimensions.js                             （Phase 18：雲穹浮界、熾核地淵、星淵裂境生成器）
  models.js / entities.js / ai.js / combat.js / bosses.js  （Phase 19：體素骨骼、A*、動物敵怪與 Boss）
  npc.js / quests.js                        （Phase 20：聚落作息、交易經濟、委託與冒險同伴）
  protocol.js / net.js                      （Phase 21：P2P 協議與 WebRTC DataChannel 連線層）
server/
  signaling-worker.js                       （Phase 21 可選：免費邊緣 6 碼房間信令腳本，不進 index.html）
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

---

### Phase 12 — 引擎架構重構與資料層地基（v1.3）
> **目標**：替後續多維度、真光照、工作站、實體 AI 與 P2P 聯機打通資料通道，避免 `game.js` 繼續膨脹。
- [x] 12.1 拆分 `src/game.js`（現行已超過 1,500 行）為 `state.js`（遊戲階段與共用運行時狀態）、`input.js`（鍵盤／滑鼠／指標鎖定／觸控匯流）、`hud.js`（準心、血條氧氣、熱鍵、小地圖、指南針、對話框）、`menu.js`（主選單、世界清單、設定、地標、多人預備頁），`game.js` 僅保留主迴圈與 Worker 排程組裝；嚴格遵守 `§3.1` 零循環引用。
- [x] 12.2 多維度 `World` 容器與平行區塊資料層：
  - `World` 支援 `activeDim`（預設 `'overworld'`）與多維度 `chunks`／`edits` 映射（區塊鍵規範 `dim:cx,cz`）。
  - 每個已載入區塊除 `blocks: Uint8Array` 外，預留平行陣列 `meta: Uint8Array`（儲存 4-bit 朝向／階段＋4-bit 變體／水深）與 `light: Uint16Array`（高 4 bit 存天空光 0–15、低 12 bit 存 RGB 各 4 bit 方塊光 0–15），僅於實際使用時延遲配置以節省記憶體。
- [x] 12.3 `blockEntities.js`（純邏輯）：實作方塊實體登錄表（key 為 `dim:x,y,z`，隨所屬區塊存亡載入與清除），定義通用資料結構供儲物箱（`slots`）、熔爐／高爐（`in`, `fuel`, `out`, `progress`）、工作站、告示牌（`lines`）、晶能共鳴基座與傳送陣（`target`）使用。
- [x] 12.4 `save.js` 升級至 `SAVE_VERSION = 2` 與大容量存檔策略：
  - `deserialize()` 遇到 `version === 1` 舊存檔時自動執行**無損遷移**至 `v2`（將舊 `edits` 歸入 `dimensions.overworld.edits`、`metaEdits` 初始化、waypoints 附上 `dim: 'overworld'`）。
  - 新增 `IndexedDB` 非同步存檔介面（解決大型世界／多維度編輯超過瀏覽器 `localStorage` 5 MB 配額上限的問題），並保留 `localStorage` 自動降級與 `.horizon.json` 完整匯出／匯入。
- [x] 12.5 Web Worker 池與優先級排程（`worker.js`＋`game.js`）：改為依 CPU 核心數建立 `2..min(4, hardwareConcurrency - 1)` 組 Worker（無多執行緒環境仍退回單 Worker），排程優先處理玩家周邊與視錐內區塊、遠距離背景串流。
- [x] 12.6 測試：`tests/save.test.js` 補充 `v1 → v2` 自動遷移、`blockEntities` 與多維度區塊隔離 roundtrip；`tests/world.test.js` 驗證 `meta`/`light` 讀寫與跨區鄰接標記；既有 50 項測試與 `tools/build.mjs` 全過。

**驗收**：`node --test tests/` 全過；舊有 `v1` 存檔匯入可正常遊玩且位置與修改完整保留；4 Worker 並發載入半徑 6 的幀時間無卡頓峰值（主執行緒 `maxJob <= 6 ms`）。

### Phase 13 — 原創美術革命：自製風格化材質包與多通道貼圖系統（v1.4）
> **目標**：徹底擺脫「與 Minecraft 相同的 16×16 寫實噪點貼圖」，建立專屬《無盡之境》的手繪筆觸、青綠礦彩、連紋與可切換／可自訂程式化材質包系統。
- [x] 13.1 建立原創視覺美術規範（Palette & Brush Guide）：淘汰傳統碎裂噪點貼圖，全面重繪方塊圖騰（層疊雲杉針葉筆觸、溫潤宣紙／青嵐石紋、幾何切割金屬與發光晶簇、櫻花飄落花瓣紋、圓潤漸層樹皮）。
- [x] 13.2 `pack.js` 與 `textures.js` 升級為**多解析度＋多通道程式圖集**：
  - 設定頁新增「貼圖解析度（`16×16` 流暢／`32×32` 精緻筆觸）」。
  - 建構三張同步對齊的圖集：
    1. **Albedo Atlas**：基礎漫反射色彩與 alpha cutout。
    2. **Emissive Atlas**：自發光遮罩（僅 `GlowCrystal`、熔岩、星螢蕈、發光水母塊、晶能導管、燈籠發亮區域有值，其餘全黑）。
    3. **Material / Height Atlas**：R 存粗糙度／高光強度、G 存微浮雕高度供高畫質視差／法線推導。
- [x] 13.3 內建 3 套差異化原創風格材質包（全程式繪製，零外部圖片）：
  - **青嵐水墨（Horizon Ink，預設）**：呼應 UI 的深蒼翠、淡青白與暖杏木色，岩石帶柔和山水皴紋、草木呈低飽和青綠。
  - **星塵幾何（Astral Poly）**：俐落斜角切面、發光幾何符文線條與對比清晰的建築色彩，極適合星象建築。
  - **暖陶繪本（Terracotta Storybook）**：高暖度日照粉彩、圓角鵝卵石與童話風手繪描邊。
  - 於設定頁下拉即時切換材質包並觸發 `buildAtlases()` 重建與 GPU 貼圖熱替換，不需重載世界。
- [x] 13.4 相鄰方塊連紋（Connected Textures / CTM）與自然隨機翻轉：
  - 玻璃自動隱藏相鄰內部邊框（大面積採光玻璃窗無格線干擾，透過 `uv.y` 4-bit CTM 遮罩實作）。
  - 草地與自然方塊表面依座標雜湊自動 90° 旋轉紋理，消除重複格子感；預留 `uv.y` 高位元攜帶樹葉搖曳與水深訊號。
- [x] 13.5 玩家自訂材質包格式（`.horizon-pack.json`）：
  - 定義純 JSON 格式（含名稱、基礎風格範本、各 tile 色票／筆觸參數覆寫與解析度設定），設定頁支援「匯入材質包／匯出範本／還原預設」並持久化於本機儲存。
- [x] 13.6 測試：`tests/pack.test.js`、`tests/settings.test.js` 與 `tests/build.test.js` 驗證 `16×16` / `32×32` 材質設定、3 套風格包色票與 `validateCustomPack` 驗證、CTM 玻璃遮罩與 UV 旋轉編碼與單檔打包正確。

**驗收**：在遊戲設定頁即時切換 3 種風格包時無 WebGL 錯誤或卡死；自訂玻璃連片相鄰時確實去除中縫；夜晚中自發光晶石／燈籠在 Emissive 通道下清晰透亮。

### Phase 14 — 原創光影管線、真體素彩色光照與動態天氣季節（v1.5）
> **目標**：以純 WebGL 2 原創光影取代「全場景統一 `daylight` 明暗」，實作真正的洞窟色彩照明、氛圍水體與可分級開啟的光影特效。
- [x] 14.1 `lighting.js`（純邏輯可測，Worker 平行計算）實作**真體素雙通道彩色光照引擎**：
  - **SkyLight（0–15）**：由 `HEIGHT - 1` 向下垂直傳播，穿過 `Air` 不衰減、穿過 `Water`/`Leaves`/`Ice` 按透光率遞減、遇 `opaque` 歸零，並做 6 鄰居 BFS 水平擴散；洞窟深處真正完全漆黑而非僅靠霧效假暗。
  - **RGB BlockLight（每通道 0–15）**：支援帶色溫的多種光源（含 `GlowCrystal` 青碧 `[4, 15, 13]` 與後續可擴充 `blockOf(id).emit` 光源），混合後寫入 `meshChunk` 4-byte 頂點色彩，達成洞窟／海下／室內真實彩色漸層光照與平滑光內插。
  - 玩家挖掉方塊或插上光源時執行增量式局部 BFS 更新（移除鬼光＋重新泛洪）。
- [x] 14.2 `shaders.js` 與 `renderer.js` 重構為**四段分級光影管線（`Low` / `Medium` / `High` / `Ultra`）**：
  - `Low`（內顯預設）：單 pass 前向渲染，僅用真體素頂點光照＋霧效，不建 FBO／陰影貼圖，確保 ~60 FPS。
  - `Medium`（風格水體與大氣光影）：開啟大氣散射天空、雙月極光、動態水體波浪＋深淺色變／近岸泡沫／水下焦散、Emissive 自發光與太陽方向高光。
  - `High`（即時陰影與微風草木）：加入輕量太陽 **Single-Cascade Shadow Map（1024×1024 depth texture + 2×2 PCF 軟陰影）** 隨太陽角度投影建築與山脈陰影，以及頂點層微風吹拂（樹葉隨風擺動）。
  - `Ultra`（FBO 後處理光影）：加入 1/4 解析度離屏 **Emissive + 高光輕量 Bloom 泛光**、晨昏太陽方向螢幕空間 **God Rays（體積光束）**、水下折射扭曲與 ACES-like Filmic 色調映射。
- [x] 14.3 原創大氣天空與天體著色器：全屏 Sky Dome 取代純 `clearColor`，表現地平線 Rayleigh/Mie 晚霞漸層、雙月（主月＋淡紫衛星），以及夜空動態極光緞帶。
- [x] 14.4 風格化水體著色器進化（`Medium+`）：依頂點 `uv.y` 高四位水深呈現淺灘翡翠青→深海靛藍吸收漸變；淺水岸邊產生動態白色泡沫；水底方塊疊加動態晶格焦散光網；平視海面具角度 Fresnel 反光。
- [x] 14.5 `weather.js` 動態天氣與四季流轉（純邏輯狀態機）：
  - 天氣狀態：`Clear（晴朗）`、`Mist（晨昏山嵐）`、`Rain（細雨）`、`Storm（雷暴＋閃電亮光＋雷聲音效）`、`Snow（寒帶飄雪）`、`Sandstorm（沙漠揚塵）`、`Stardust（夜晚星塵雨）`。
  - 四季循環（每 12 遊戲日換一季）：春秋葉色隨季節調色、冬季寒線更易下雪與觸發極光。
- [x] 14.6 測試：`tests/lighting.test.js`、`tests/weather.test.js`、`tests/shaders.test.js` 驗證天光透射與 BFS 收斂、RGB 光源與拆光無鬼光、各 Preset 著色器字串、天氣決定性與設定／打包全過。

**驗收**：進入沒有透天孔洞的地底深穴時呈現真實黑暗（手持提燈或插發光晶石才漸層照亮四周）；將畫質切至 `High` / `Ultra` 可見建築與山體即時太陽投影、水岸泡沫與結晶泛光，切回 `Low` 後幀率立刻回穩。

### Phase 15 — 深度合成系統、工藝工作站、道具裝備與建築方塊形態（v1.6）
> **目標**：徹底解決「目前合成表只有 13 組點擊按鈕太過陽春」的痛點，建立完整而有探索成就感的手藝、冶煉、共鳴詞條注入、進階建築構件與生存進程。
- [x] 15.1 `items.js` 獨立道具與裝備登錄表（ID 與 `BLOCKS` 分離命名空間，支援 `maxStack`、`maxDurability`、`tier`、`stats`、`affixes` 物件結構）：
  - **5 階材質科技樹**：
    1. `木石階`（初始生存工具）
    2. `精鐵階`（需熔爐冶煉鐵錠製得）
    3. `金鑽／深板階`（高耐久，能高效開採高階礦物）
    4. `共鳴星鋼階`（結合發光晶石與星鋼鍛造並可於共鳴台強化詞條）
    5. `異界星核階`（合成與異界擴展進階階梯）
  - **專屬工具與採集規則**：十字鎬、伐木斧、寬頭鏟與修枝剪，依工具類型／階級套用挖掘速度倍率與掉落門檻、消耗工具耐久度。
  - **武器、護甲與原創探索飾品**：長劍、長矛、反曲弓＋箭矢、晶能法杖、投擲照明晶球；4 格防具槽（含禦寒與減傷）與 2 格專屬飾品槽（地平線滑翔翼、夜視晶鏡、避水護符、磁吸指環、晶能鉤索）。
- [x] 15.2 `crafting.js` 徹底重寫合成與藍圖系統（**94 組配方**，雙模式交互）：
  - **模式 A — 2×2 / 3×3 自由研發格**：支援形狀配方（`shaped` 水平鏡像＋對齊）與無序合成（`shapeless`），右側即時預覽成品。
  - **模式 B — 分類藍圖配方書（Recipe Book）**：分 7 大頁籤（`工具`、`建築`、`冶煉`、`共鳴`、`護甲`、`煉金`、`星圖`），提供名稱搜尋、僅顯示可製作、自動填格與 `×1` / `×5` / `Max` 批次製作。
  - **探索解鎖制**：拾取資源自動觸發 `unlockRecipesForItem` 提示發現新藍圖，亦提供設定切換顯示全部藍圖。
- [x] 15.3 `stations.js` 與專屬介面：**五大工藝工作站與實用家具**：
  1. **手藝台（Artisan Bench）**：開啟完整 3×3 合成格與進階配方。
  2. **風箱熔煉窯（Kiln）**：含原料／燃料／產出槽與背景持續燃燒冶煉（隨 `blockEntities` 持久化）。
  3. **晶石共鳴台（Resonance Altar）**：消耗晶粉／發光晶石選擇並疊加 7 種詞條（礦脈連鎖、磁吸、迅捷節拍、水下呼吸、冰霜行者、輕盈減傷、鋒銳穿透）。
  4. **煉金營火鍋（Cauldron）**：熬煮海風清湯、抗熱涼露、抗寒暖釀、夜視與瞬補精華等煉金料理。
  5. **製圖星盤桌（Astrolabe Table）**：推算鄰近遺跡座標並自動寫入地標。
- [x] 15.4 建築細節大解放：`mesh.js` 支援多形態非立方體網格與實用家具：
  - 支援 `slab`（半磚）、`stairs`（4 向旋轉階梯）、`pillar`（玄武石柱）、`fence`（自動連桿木柵欄）、`door`/`trapdoor`（右鍵開關與碰撞切換）、`cross_plant`（山野晶花）、`lantern`/`torch`/`campfire`（含點光源與火光 Emissive）、27 格 `Chest` 儲物箱、3 行文字 `Sign` 告示牌、可設定個人重生與跳過黑夜之 `Bed`。
- [x] 15.5 完整生存生理系統（設定頁可切換經典輕量／完整生理）：加入飽食度 `0..20`、冷暖環境體溫感知與護甲/熱源抵禦。
- [x] 15.6 測試：`tests/crafting.test.js` 與 `tests/stations.test.js` 驗證 94+ 配方唯一性與 3×3 形狀／鏡像配對、五大工作站與 27 格儲物箱／告示牌 `save.js` roundtrip、半磚平滑踏階／木門開關與生理消耗，全數測試與打包皆過。

**驗收**：生存模式開局需自給採木製作手藝台→開採石煤→建窯煉鐵→用高階鎬深入地下採掘鑽石／發光晶石，並在共鳴台強化裝備；用半磚與階梯建造帶有連片玻璃窗、門、燈籠與儲物箱的小屋，存檔重開完全保留。

### Phase 16 — 物理效果引擎、流體模擬、共鳴晶能與立體移動（v1.7）
> **目標**：讓《無盡之境》世界真正「活起來」——方塊會塌落、水岩會流動交會、物品掉在地上會滾動漂浮，並引進原創滑翔、鉤索與光束共鳴自動化。
- [x] 16.1 `falling.js` 重力方塊與洞窟結構物理（純邏輯）：
  - 沙子、紅沙、礫石、鬆雪當下方變成非實心方塊時轉為 `FallingBlock` 動態實體並於著地還原為方塊；若壓在火把／花草／半磚上則碎裂為掉落物。
  - 可選真實開礦物理（「鬆動岩頂」開關）：開採洞窟上方石塊周邊無支撐時觸發震動預警並於 0.6 秒後掉落。
- [x] 16.2 `fluid.js` 元胞自動機流體模擬（純邏輯，單 Tick 上限 256 格保證零掉幀）：
  - **水流（Level 0 源頭 → 1..7 擴散）**：優先垂直流向洞口、雙源頭形成無限水源、計算推動向量並沖毀火把與草花。
  - **熔岩流（Level 0 → 1..3，傳播較慢）**：造成燃燒傷害並附帶熾紅 RGB 光照。
  - **多液體化學交互**：水與熔岩源頭交會生成可高階開採的黑曜石、流動交會凝成深板岩並噴發蒸氣粒子與音效。
  - **原創溫泉水（`HotSpring`）**：持續冒出氣泡並為玩家提供緩慢回血。
- [x] 16.3 實體掉落物、拋射物與地形摩擦（`entities.js`＋`physics.js`）：
  - 旋轉、彈跳碰撞方塊的 3D 掉落物（1.5 格內合併、水面漂浮隨流、1.8–4.4 格磁吸拾取，並保留「直接入袋」設定選項）。
  - 弓箭／投擲照明晶球／晶能法杖彈道；冰面低摩擦滑行與黏土泥濘減速。
- [x] 16.4 `glider.js` 立體探索機動力：空中 `Space` 展開地平線滑翔翼（升阻比＋熱氣流柱抬升）與 `G` 鍵 24 格晶能鉤索牽引與光索繪製。
- [x] 16.5 `resonance.js` 原創自動化機械「共鳴晶能」：風車葉輪／太陽聚晶／地熱、16 格視線光束連線、邏輯稜鏡（OR/AND/NOT/PULSE）、免疫迴圈求解器、浮力升降台、光束閘門與共鳴傳送陣。
- [x] 16.6 測試：`tests/physics_engine.test.js` 驗證沙礫下落與火把碎裂、鬆動岩頂、水流無限源／黑曜石化合、3D 掉落物合併與磁吸、照明晶球落點、滑翔翼熱氣流抬升、共鳴邏輯與防迴圈安全；全數測試與打包全過。

**驗收**：挖空沙坡會整片坍塌捲起沙塵；水與熔岩在洞窟相遇冒出蒸氣並凝成黑曜石；從 Y=160 雪峰展開滑翔翼乘著氣流飛躍海灣，並用共鳴光束從樓頂風車無線供電開啟山腰浮力電梯。

### Phase 17 — 原創奇幻生態系、程序化遺跡地城與動態音景（v1.8）
> **目標**：把世界生態從「自然地理百科（14 種）」推向「《無盡之境》專屬幻想世界（21 種）」，每個生態域都有地標遺跡、專屬礦植與音樂。
- [x] 17.1 在現有 14 種生態域基礎上新增 **7 大原創奇幻生態系**（接續 `ID >= 36` 追加專屬方塊，絕不改動 `0..35`）：
  1. **星螢蕈林（Luminescent Mycelia）**：巨型藍紫發光蕈蓋與菌柄、地面微光菌絲草、漂浮孢子粒子（夜晚美如幻境）。
  2. **玄武晶柱海灣（Basalt Prism Coast）**：火山海岸旁成群階梯狀黑灰六角玄武岩柱、間歇噴發白霧的蒸氣孔、夾生紫／青晶簇的潮汐岩池。
  3. **浮石風谷（Wind-Carved Spires）**：峽谷中風化貫穿的巨大天然石拱橋、靠「反重力磁晶」低空懸浮的大小碎岩塊，搭配天然垂直上升氣流（滑翔翼聖地）。
  4. **琉璃鹽漠（Glass Salt Flats）**：極平坦且呈淡青／淡粉半鏡面反光的結晶鹽殼平原，夾雜高飽和藍綠結晶鹽池與尖銳鹽晶柱。
  5. **沉沒古星城（Sunken Astrolabe Ruins）**：深海底部的巨型環形青白古石柱、透出微光的古代海晶燈塔、氣泡昇騰通道與沉沒寶箱密室。
  6. **緋紅竹海溫泉（Crimson Bamboo & Hot Springs）**：密集拔高 `12–20` 格的朱紅細竹竿與竹葉冠、石階圍繞的冒煙天然溫泉池，空中緩落紅楓葉粒子。
  7. **琥珀巨樹冠層（Amber Canopy）**：遠超普通森林的 `50–70` 格巨型樹脂樹幹、寬達 `24` 格的多層樹冠空中通道，樹皮內嵌結晶金黃「古代琥珀塊（可提煉強效樹脂與化石標本）」。
- [x] 17.2 `structures.js` 與 `loot.js` 跨區塊程序化結構引擎：
  - 採用 deterministic **Region Grid（如 12×12 區塊一網格內雜湊錨點）** 定位並採「對齊邊界裁剪寫入法」，確保橫跨多個區塊的遺跡不管從哪個方向載入都百分百完整拼接。
  - **地上與地下遺跡**：草原「古星象觀測石環」、森林「苔蘚晶匠廢棄工坊」、海底「星盤聖殿」、山巔「古風車瞭望塔」、地下深處「多層試煉迷宮地城（含機關閘門與試煉寶庫）」。
  - `loot.js` 依生態域／難度分級生成寶箱戰利品（稀有工具藍圖、高階共鳴詞條晶、星象線索碎片、維度傳送鑰匙碎片）。
- [x] 17.3 `music.js` 與 `audio.js` 全面進化（零外部音檔，純 WebAudio 合成）：
  - **空間混響與分層環境音**：地下洞窟自動開啟簡化延遲迴音（Delay Reverb）搭配隨機水滴聲；海邊播海浪拍岸濾波白噪、竹林沙沙風聲、溫泉咕嘟冒泡、高空強風嘯聲。
  - **程序化適應配樂引擎**：利用 WebAudio 合成柔和鋼琴／古箏撥弦、溫潤 Pad 弦樂與打擊鼓組，依五聲音階與調式即時生成旋律：和平探索時舒緩留白（不吵雜），入夜轉靜謐空靈，遇敵或 Boss 戰無縫加速疊加低音節奏。
- [x] 17.4 測試：確認世界在合理範圍內生成全數 **21 種生態域**且與既有點位決定性不崩；驗證跨 2×2 區塊邊界的大結構各區塊分別生成時像素級無縫拼接；`loot.js` 機率統計分布合理；`music.js` 在 Node 無 AudioContext 下安全空轉。

**驗收**：探索地圖可親眼見到從地板冒泡的緋紅竹海溫泉、深海透光的沉沒古星城與 60 格高的琥珀巨樹林；走進遺跡開箱可取得藍圖與稀有晶石，且背景音樂依洞窟／海洋／夜晚自然換調。

### Phase 18 — 原創多維度架構與三大異界探索（v2.0）
> **目標**：突破單一平面世界上限，實作 3 個從環境法則、重力、天氣到礦產都截然不同的原創異次元世界。
- [x] 18.1 `dimensions.js` 維度系統核心：
  - 註冊表定義維度屬性：`id`、`seedSalt`、`height`、`sea`、`gravityScale`、`fogColor`、`hasSun`、`biomeSet`、`generator(cx, cz, seed)`。
  - 傳送引擎：切換 `world.activeDim`、清空並重建 Worker 該維度目標佇列、播全螢幕流光過場，並於目標維度落點自動偵測安全地面（若為岩漿或虛空則自動生成堅固落腳石台並鎖定回程門座標配對）。
- [x] 18.2 **維度一：雲穹浮界（Aetheris — 浮空群島與風之聖域）**：
  - **開啟方式**：於主世界高空或以合成之「風之共鳴核（`AetherGateKey`）」／製圖星盤桌／異界星門開啟傳送。
  - **世界規則**：重力降為 **`0.55×`**（跳得極高、配合滑翔翼宛如御風飛行）；底層為無止盡的動態雲海（無岩漿也無基岩地板）；生成青綠＋櫻樺浮島與「白石天空神殿」；專產「**天穹秘銀（`AetheriumOre`／`AetheriumIngot`）**」。
  - **獨特跨維度物理聯動**：從雲穹邊緣失足跌破 `y < -16` 時不會立刻摔死，而是觸發**穿雲下墜轉場直接將玩家拋回主世界對應 `(x, z)` 上空 `y = 196`**，必須及時展開滑翔翼或落水保命！
- [x] 18.3 **維度二：熾核地淵（Pyroclasm Core — 熔岩鍛造的星球心臟）**：
  - **開啟方式**：透過「地脈裂隙印記（`PyroGateKey`）」或異界星門／製圖星盤桌傳送進入。
  - **世界規則**：`0..127` 高度且**上下兩端皆被基岩封頂**的巨大立體地下熔洞世界！中層遍布滾燙熔岩海（`SEA = 42`）、玄武／黑曜熔岩柱與冒著熱氣的黑石鍛造神殿（含熔煉窯與戰利品寶箱）；專產「**熾核炎鋼（`PyriteOre`／`PyriteIngot`）**」。
  - **生存挑戰**：高溫洞窟使普通水方塊與溫泉水放入即瞬間汽化並冒出蒸氣！
- [x] 18.4 **維度三：星淵裂境（Astral Rift — 星象破碎的終局之域）**：
  - **開啟方式**：匯集秘銀與炎鋼鑄造「星淵三核（`AstralGateKey`）」或透過異界星門／星盤桌傳送。
  - **世界規則**：永恆極光星雲深空背景、懸空晶岩浮島與破碎神壇、微重力 **`0.68×`**，專產終階礦物「**星界耀石（`AstraliteOre`／`AstraliteGem`）**」與可冶煉的終局合金。
- [x] 18.5 多維度小地圖與地標適配：每個維度在 `Minimap` 上有獨立視角（熾核地淵切面掃描略過天頂岩層顯示可通行熔洞地形），地標清單按維度標註所屬界別並支援自由創造跨界傳送；羅盤與 F3 HUD 顯示當前維度名稱。
- [x] 18.6 測試：4 個維度生成器決定性測試與高程驗證、雲穹跌破 `-16` 安全轉換與 `y < 0` 空洞判定、低重力跳躍物理、`Minimap` 熾核切面與地標隔離、傳送陣安全落點與回程門生成、多維度存檔 roundtrip。

**驗收**：能從主世界搭建或發現傳送門進入三大異界並攜帶各自專屬礦石往返；從雲穹浮界高空跳落雲層後真能從主世界天際降下；各維度地形編輯與儲物箱獨立保存互不覆蓋。

### Phase 18.5 — 體驗修復、介面重製、專案更名與維度充實
> **目標**：全面修正生存物理與操作互動體驗、支援三模式與指令面板、完成《Above the World》專案更名與主畫面重製，並充實異界維度地貌與合理化寶箱密度。
- [x] **R1.1 生存水中上浮與躍出水面**（`physics.js`）：三點水體取樣（`feetBlk`/`bodyBlk`/`headBlk`）、強化水下沉降與上浮速度、接近水面或抵住岸邊 `1` 格平台時按 `Space` 穩定躍出水面登岸。
- [x] **R1.2 背包與合成台滑鼠拖曳操作**（`inventory.js`、`hud.js`、`style.css`）：實作浮動游標堆疊 `#cursorItem`、左鍵拖曳平均分配／右鍵拖曳單個投放、跨背包／合成格／儲物箱／窯爐拖放與雙擊彙整。
- [x] **R1.3 生存模式方塊破壞進度顯示**（`shaders.js`、`renderer.js`、`hud.js`、`style.css`、`game.js`）：實作 3D 表面 8 階破壞裂紋貼圖覆蓋（`mode == 7`）並強化準心進度環 `#mineRing` 視覺對比與完成脈衝。
- [x] **R1.4 3D 迷你方塊實體掉落物**（`entities.js`、`actions.js`、`game.js`）：改為 6 面方向明暗迷你體素方塊與厚切道具板、彈跳一次後靜止、延長拾取冷卻至 `0.65s` 並收斂預設磁吸半徑至 `1.10` 格。
- [x] **R1.5 跳過黑夜睡眠機制**（`mesh.js`、`physics.js`、`weather.js`、`actions.js`、`game.js`、`hud.js`、`index.html`、`style.css`、`i18n.js`）：為 `Bed` 補上木框床墊枕頭網格與 `[0,0,0,1,0.56,1]` 碰撞箱、日夜維度夜晚入睡淡入轉場、推進 `dayCount` 並同步清除清晨風暴（`forceClearMorning`）。
- [x] **R1.6 創造／生存／旁觀三模式切換**（`state.js`、`physics.js`、`actions.js`、`hud.js`、`menu.js`、`save.js`、`input.js`、`game.js`）：暫停選單開放模式切換、新增無碰撞 3D 飛行旁觀模式（`spectator`）與滾輪調速。
- [x] **R1.7 遊戲內指令面板**（`commands.js`、`hud.js`、`input.js`、`style.css`、`index.html`、`i18n.js`）：支援 `/` 與 `T` 開啟指令列、歷史紀錄與 Tab 補全，實作 `/gamemode`、`/tp`、`/time`、`/weather`、`/give`、`/difficulty`、`/spawnpoint`、`/dim`、`/heal`、`/kill`、`/seed`、`/locate`、`/summon`。
- [x] **R1.8 玩家 AABB 碰撞箱行為改善**（`physics.js`、`actions.js`、`index.html`、`i18n.js`）：精確掃掠軸向碰撞（`resolveAxis`）、對角滑牆、平滑無微落踏階、`C` / `Left Ctrl` 蹲伏（高度 `1.45`、頭頂保留蹲姿）與純腳部防墜落保護（`hasGroundSupport`）。
- [x] **R1.9 載入網頁隨機種子碼**（`noise.js`、`index.html`、`menu.js`、`state.js`、`game.js`）：新增 `generateRandomSeed()` 取代寫死的 `horizon-08`，同時維持輸入固定種子的決定性地形。
- [x] **R2.1 專案更名為《Above the World》**（`package.json`、設定／存檔鍵、`workerPool.js`、`build.mjs`、`serve.mjs`、文件與雙語字串）：全面更新標題與識別符，並對舊 `bth.*`／`bth_db`／`beyond-the-horizon-save` 提供無損自動遷移。
- [x] **R2.2 主畫面 UI 重製**（`index.html`、`style.css`、`menu.js`、`i18n.js`）：依 `ui-ux-pro-max` 與 `impeccable` 規範打造雙欄工作室介面、自訂 SVG 圖示與離線星象徽章，支援桌機與行動端響應式版面。
- [x] **R3.1 異界維度充實與寶箱生成減量**（`dimensions.js`、`structures.js`、`loot.js`）：以 `14×14` 區域網格取代高頻隨機寶箱（減量約 `85–90%`），並為雲穹浮界、熾核地淵與星淵裂境補入多元生態地貌、礦洞遺跡與地標建築。

### Phase 19 — 完整生物實體框架、動物生態、敵對怪物與階梯式 Boss 戰（v2.1）
> **目標**：以統一骨骼動畫與 A* 智慧 AI 取代目前只會單調晃動的簡化鳥魚，補齊陸海空馴服動物、危險敵怪與四大史詩級 Boss 戰。
- [x] 19.1 `models.js` 與 `entities.js` 統一骨骼動畫與實體框架：
  - 抽象出多關節體素骨骼樹（軀幹、可擺動四肢、雙翼、尾鰭、頭部跟隨瞄準方向、右手裝備工具／武器顯示），支援關鍵幀平滑插值（待機呼吸、小跑、狂奔、跳躍、游泳、揮砍／施法）。
  - 採用單幀動態 `Float32Array` 批次合併繪製（全場生物合併 `<= 2` Draw Call），區塊卸載時暫存實體狀態於存檔而不直接憑空消失。
- [x] 19.2 `ai.js` 3D 網格尋路與行為狀態機（純邏輯）：
  - 支援群體（Flock/Herd）移動、受驚四散逃跑、尋路跨 1 格方塊與門檻、主動作為避開懸崖／深淵／熔岩／仙人掌，以及遠程怪物的走位拉打與**清晰攻擊前搖（Telegraph）**。
- [x] 19.3 **動物生態、繁殖與馴服騎乘**：
  - 在既有鳥群與魚群外新增 **7 類原創活體動物**：
    - `角鹿（Horned Stag，草原／森林）`、`雪狐（Frost Fox，雪原／櫻花林偶見）`、`螢光樹蛙（Glow Frog，雨林／星螢蕈林）`、`溫泉水豚（Spring Capybara，沼澤／溫泉旁泡澡）`、`沙漠甲殼駝（Carapace Camel，可餵食馴服並掛載 18 格移動鞍袋！）`、`深海發光水母與巨鯨`、`雲穹天馬（Skywing，雲穹浮界馴服後可騎乘在空中雙段滑翔！）`。
  - 支援餵食偏好食物冒泡愛心繁殖幼體，以及牽繩／笛音召回跟隨。
- [x] 19.4 **敵對怪物與戰鬥系統**（`combat.js`＋`world` 難度：`和平 Peaceful` / `探索 Normal` / `硬派 Hardcore`）：
  - 依**真實體素光照（<7 級）**、時段、生態域與維度刷新原創怪物：
    - `晶蝕傀儡（Crystal Golem，深洞守護珍貴礦脈，免疫箭矢、怕鎬擊破防！）`
    - `影霧潛行者（Umbra Stalker，夜霧中隱現，遇強光／火把照明即現形衰弱）`
    - `沙暴甲蟲（Dune Scarab，沙漠／惡地鑽沙突襲）`
    - `深海燈籠魅影（Abyssal Wisp，深海與沉沒古星城巡遊，發射水波震盪）`
    - `浮界風暴元素（Gale Elemental，雲穹浮界遠距風刃＋擊退）`
    - `熾核鍛甲兵（Pyrite Sentinel，熾核地淵持重錘巡邏）`
    - `星淵虛影（Astral Shade，星淵裂境瞬移襲擊）`
  - `combat.js` 打擊感細節：近戰弧形橫掃判定＋跳躍暴擊（金色星花粒子）、盾牌／武器格擋與靈活翻滾閃避（消費微弱體力與短暫無敵幀）、受擊紅閃＋擊退向量＋3D 飄浮傷害數字。
- [x] 19.5 `bosses.js` **七大階梯式多階段 Boss 戰**（原 4 大＋3 座神殿地城 Boss，各有獨特破防機制而非單純木樁互砍）：
  1. **主世界聖林｜古林樹心巨像（Sylvan Heartwarden）**：
     - P1（100%–50%）：召喚纏繞藤蔓定身＋地震波重踏；需以斧擊或火系晶能打破護木外殼。
     - P2（<50%）：暴露發光樹心弱點並高速衝撞；擊敗掉落「古林生命之心（合成高階回血／自然法杖）」。
  2. **深海遺跡｜深海星盤巨獸（Abyssal Leviathan）**：
     - 水下／海面立體 Boss戰：掀動漩渦水流把玩家拉入深處、蓄力發射青藍水壓光線（可躲於古星城石柱後遮擋）；擊敗掉落「深海避水核」。
  3. **熾核地淵｜熾核鍛爐霸主（Ignis Forge-Lord）**：
     - P1：於熔岩鍛造台揮舞可敲碎地形的巨錘並濺射熔岩球；過熱時護甲無敵，玩家可將冰塊／冷凍晶彈投向或引導他踩入冷卻槽引發蒸氣爆破硬直。
     - P2：暴走三連砸地；擊敗掉落「熾核鍛心」與第二枚星核。
  4. **星淵裂境｜星穹織界者（Astral Weaver — 終局 Boss）**：
     - 三階段機制：階段切換翻轉局部重力方向、施放規律星軌光束彈幕與空間裂隙、需運用滑翔翼＋鉤索躍上漂浮水晶柱擊碎 3 座共鳴錨點破除無敵盾；擊敗解鎖永久稱號、雙翼「星界滑翔」與世界紀念星碑。
  - 專屬頂部 Boss 血條與多階段狀態 HUD、招式紅框／蓄力音預警、獨立 Boss 配樂切換。
- [x] 19.6 測試：骨骼幾何矩陣行列式與輸出合法性（對接 `renderer.js` `extraGeom`）、A* 避開熔岩與單格跳躍路徑正確性、傷害／護甲減傷／閃避無敵幀運算、7 位 Boss 階段轉換與傳奇戰利品掉落。

**驗收**：可騎乘甲殼駝或雲穹天馬探索地圖；在洞窟照明不足處會遭遇守護晶石的晶蝕傀儡；於和平模式完全無怪打擾建築；挑戰四大 Boss 皆能體驗清楚的機制交互並順利取得終局星界紀念。

### Phase 20 — NPC、程序化聚落、交易委託與冒險同伴（v2.2）
> **目標**：讓世界不再只有野生生物與冷冰冰遺跡，而是有活生生的文明聚落、有性格的 NPC 商人／工匠與能並肩作戰的冒險夥伴。
- [x] 20.1 特色文明聚落生成器（擴充 `structures.js`）：依生態域產生 **5 類建築文化聚落**——海岸木屋漁港、櫻花木構山社、沙漠商隊綠洲帳篷、浮界白色觀星塔、地底晶匠避風營地；村內配備道路階梯、夜間自動亮起的燈籠、公告委託板、水井與公共工藝台。
- [x] 20.2 `npc.js` NPC 個體系統與日夜作息（與玩家存檔共存，保留獨特姓名、職業與外觀變體）：
  - **5 大常駐職業**：`村落建築工匠`（收購原石／木材、售特殊建築藍圖）、`鍛爐鐵匠`（修補高階裝備、售鋼錠）、`製圖星象師`（販售未知遺跡／Boss 座標）、`草藥醫者`（醫療回滿、售藥水素材），加上於各聚落間定期遷徙出現的「**流浪星象商**」。
  - **日夜作息 AI**：白天於工坊或廣場巡邏聊天、夜晚或遇雷暴／怪物逼近時自行返屋關門；每座聚落另有 `星衛守望者` 巡邏協助抵抗夜襲怪物。
- [x] 20.3 `quests.js` 對話樹、雙向經濟與動態委託：
  - 資料驅動雙語對話樹（支援選項分支、問候、背景世界觀解說與商鋪介面無縫切換）。
  - **經濟與聲望**：支援「以物易物＋星晶幣（Star Shard Coins）」雙軌交易；為 NPC 建造房屋照明、解決危機或完成委託可提升聚落「聲望等級」，解鎖稀有裝飾方塊藍圖與原創材質樣式捲軸。
  - **委託任務版（最多追蹤 3 個進行中任務）**：採集急需物資、探索指定距離內的未知生態系／沉沒古城、討伐特定精英怪、護送商隊；任務目標位置自動標註於右上角 `Minimap`。
- [x] 20.4 可招募冒險同伴（Companion NPC）：完成關鍵支線或以星晶幣雇用后，開放「跟隨探索／就地駐守／主動索敵／手持提燈（為玩家提供移動照明！）」指令切換，並可打開同伴面板替他穿戴多余護甲與武器。
- [x] 20.5 測試：聚落放置不破壞既定玩家出生點與防浮空填地驗證、NPC 交易價格／庫存與防作弊負數檢核、任務狀態機（可接→進行→滿足條件→領獎去重）與存檔持久化。

**驗收**：探索沿海或櫻花林可遇見燈火通明的聚落，與製圖星象師對話接取「尋找沉沒古星城」委託後地圖出現標記，還能帶著手提發光燈籠的冒險同伴一起下洞窟探險。

### Phase 21 — GitHub Pages 多人連線架構（WebRTC P2P Multiplayer，v3.0）
> **目標**：讓部署在純靜態的 GitHub Pages（`https://byakuyaneko0614.github.io/Above-the-World/`）也能直接開房與朋友即時連線同樂，同時不破壞任何離線單機可用性！
- [x] 21.1 `protocol.js` 精簡／二進位同步協議（純邏輯，零瀏覽器依賴，Node 可測）：
  - 定義緊湊訊息包：`HELLO` / `WELCOME(seed, activeDim, worldTime, weather, hostSettings)` / `CHUNK_DELTAS(dim, cx, cz, deltas)` / `BLOCK_OP(dim, x, y, z, b, meta)` / `PLAYER_STATE(id, dim, x, y, z, yaw, pitch, anim, heldItem)` / `ENTITY_SYNC` / `BOSS_SYNC` / `CHAT` / `WAYPOINT_SHARE` / `PERMISSION` / `KICK`。
  - **關鍵頻寬最佳化（Chunk Delta 同步）**：絕不在網路傳送整塊 `48–96 KiB` 原始陣列；Client 拿到同一組 `world.seed` 后直接用自己的 Web Worker 在本機程序化算出地形，Host 只需傳送該區塊的 `edits` 與 `metaEdits` 差異列表（通常僅數十位元組，節省 **>98%** 頻寬！）。
  - **房主權威模型（Host-Authoritative）**：房主本地模擬世界為主真理，檢核客端方塊距離（`<= 7` 格）、防非法 ID 與生存材料／傷害結算後再廣播給所有同行玩家，確保無多端狀態分歧。
- [x] 21.2 `net.js` **雙軌 WebRTC DataChannel 連線層（專為 GitHub Pages 純靜態部署量身打造）**：
  - 基於瀏覽器原生 `RTCPeerConnection` 建立兩條頻道：`ctrl`（Ordered & Reliable，傳送區塊差異、方塊操作、聊天、交易、路標）與 `move`（Unordered & MaxRetransmits: 0，以 20 Hz 高頻同步移動／朝向／揮臂）。內建公共 STUN 並於設定頁開放自訂 STUN/TURN（應對嚴格對稱型 NAT）。
  - **Track A — 100% 零伺服器邀請碼（Zero-Server SDP Copy-Paste / QR，永遠可用且不依賴任何外部服務）**：
    1. 房主點「建立連線房間」於本地產生經壓縮編碼的 Offer 邀請碼。
    2. 好友貼上邀請碼後產生 Answer 回傳給房主，即直接打洞 P2P 直連遊玩，**零後端成本、雙擊單機 `index.html` 都能連！**
  - **Track B — 一鍵 6 碼房間號／URL 邀請連結（可選極簡免費邊緣信令）**：
    - 在獨立目錄 `server/signaling-worker.js`（**絕不打包進 `index.html`**）撰寫 `<100` 行零依賴免費層 Cloudflare Worker / Deno Deploy 信令轉發器（WebSocket／HTTP 交換一次性 SDP 握手資訊後即離場，**不經手任何遊戲資料或存檔流量**）。
    - 設定頁可填預設公開或個人信令端點；填妥後房主開房一鍵取得分享連結 `https://byakuyaneko0614.github.io/Above-the-World/?room=XXXXXX`，朋友點開瀏覽器直接連線進房；信令斷線時自動提示並降級回 Track A。
- [x] 21.3 網路同步平滑與容錯機制：
  - 本地玩家操作維持 **0 延遲即時預測（Client Prediction）**，遠端玩家與怪物移動採 **100 ms 插值緩衝（Snapshot Interpolation）** 確保絲滑不瞬移。
  - **興趣區（Area of Interest, AOI）過濾**：Host 依每位連線玩家當下的維度與視野半徑只發送周邊範圍的實體與方塊增量，大幅降低 8 人同時在不同地點探索的頻寬壓力。
  - 支援即時 Ping（ms）顯示、房主重啟世界重新同步、**客端離線下載當前聯機世界副本**保留建築紀念，以及 Host 離開時乾淨關閉房間提示。
- [x] 21.4 多人聯機專屬 UI、角色外觀與治理：
  - 主選單與暫停頁加入「**多人連線大廳**」：開房（設定房名、上限 2–8 人、訪客權限：`可共建` / `僅參觀防破壞`、即時踢出／禁言名單）與加入房間（房間號或貼上邀請碼），並可設定個人暱稱與體素人物造型色票。
  - 3D 遠端玩家人物表現：渲染完整體素角色骨骼模型、手持工具／方塊與揮臂／挖掘動畫，頭頂懸浮半透明暱稱標籤與所在小地圖彩色方向圖標。
  - 遊戲內聊天室與團隊協作：`T` 鍵開啟雙語聊天視窗（支援將地標貼進對話發給隊友實現 **團隊共享路標**）、房主管理指令（`/tp`、`/time`、`/weather`、`/mode`、`/kick`）。
- [x] 21.5 跨維度並行聯機支援：允許同房不同玩家各自前往不同維度（如一人在主世界建築、另一人在雲穹浮界採集或熾核地淵探索），Host 按各玩家所在維度獨立維持動態載入區與實體更新，並確保雙方隨時回主世界匯合資料完全一致。
- [x] 21.6 測試：在 Node 測試環境實作可注入的虛擬 `MockLoopbackTransport`，對接 `net.js`＋`protocol.js`＋`World` 跑完整 **2–3 端模擬聯機測試**：種子同步、並發放方塊衝突由 Host 裁決、Chunk Delta 高壓縮率驗證、AOI 維度隔離、聊天／共享路標與斷線清理；確保單人離線無任何連線嘗試或報錯。

**驗收**：部署於 GitHub Pages 後，房主開房分享 `?room=XXXXXX` 連結（或無伺服器貼上邀請碼）即可讓遠端好友瀏覽器直接載入相同種子、互相看見彼此 3D 人物、共同建造與下洞討伐 Boss，斷網環境下單機功能 100% 不受影響。

---

## 5. 標準指令與驗證流程
```powershell
node --test "tests/*.test.js"       # 單元／回歸測試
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
- 遠端：`https://github.com/ByakuyaNeko0614/Above-the-World.git`（branch `main`）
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
- 生存模式與難度偏好：Phase 15 & 19 將正式規劃飢餓、溫度感、敵對怪物與 Boss 戰（開局與設定預設可自由切換 `和平 Peaceful`／`探索 Normal`／`硬派 Hardcore`）
- 預設原創材質包風格偏好（Phase 13）：「青嵐水墨（Horizon Ink）」／「星塵幾何（Astral Poly）」／「暖陶繪本（Terracotta Storybook）」何者作為開局首選
- Phase 21 GitHub Pages 多人連線信令偏好：是否除「Tier A 零伺服器邀請碼」外，另行搭配免費 Cloudflare Worker（`server/signaling-worker.js`）啟用一鍵 `?room=XXXXXX` 房間號邀請（Tier B）

### 未來擴充構想（v3.1+ Backlog，可依喜好逐步製作）
- **遺物主動技能與套裝效果**：讓 7 位 Boss 掉落遺物具備獨特主動技（CD 顯示於 HUD），同階護甲滿 4 件啟動套裝加成（如防燒傷、水下衝刺、星界二段跳）。
- **建築師藍圖魔杖／選區複製**：支援兩點選區記錄建築結構為 `.atw-bp.json` 藍圖，並提供半透明預覽一鍵建造（含多人權限與生存材料消耗檢核）。
- **農耕畜牧與進階烹飪釀造**：耕地播種、灑水灌溉、四季作物輪作、多步驟料理鍋與釀造增益藥劑。
- **多人合作深度強化**：隊伍交易視窗、個人／公會領地防破壞保護、依連線人數動態調整 Boss 血量與掉落（Boss Scaling）、好友表情動作輪盤。
- **可建造載具與空艇航海**：可駕駛木帆船與共鳴飛艇（搭載簡易儲物箱），讓探索海洋群島與雲穹浮界更有冒險感。
- **第一人稱 3D 手持裝備／挖掘揮臂動畫與地圖信標**：在主畫面右下角顯示手持工具／方塊與揮擊動畫，以及可放置的 3D 衝天光柱信標方便遠距集合。
- **圖鑑系統、成就里程碑與季節慶典**：收錄已發現的 21 種生態系、90 種方塊、23 種生物與 7 位首領卡片，解鎖稱號與皮膚配件。

### 下一階段可擴充構想（v3.3+ Backlog）
- **自訂樂器與五聲音階音符方塊**：可設定音高、節奏與音色的晶石音磚，並能搭配計時延遲中繼器自動演奏或於多人房間即時合奏。
- **建築師藍圖魔杖／選區複製**：兩點選區匯出 `.atw-bp.json` 建築藍圖，支援半透明預覽一鍵貼上（含生存材料消耗與權限檢查）。
- **多人合作深度強化**：隊伍交易視窗、個人／公會領地防破壞保護、依連線人數動態調整 Boss 血量與掉落（Boss Scaling）、好友表情動作輪盤。
- **礦場信號燈與自動分流轉轍軌**：讓貨運礦車依車廂內容物自動分岔前往「熔煉窯／倉庫／農場」，打造立體自動化工廠。
- **釣魚迷你遊戲與深海生態收藏**：製作釣竿在各生態域與維度垂釣稀有魚種、沉沒寶藏與古星殘片，並收錄進探索圖鑑。
- **寵物技能樹與裝備外觀染坊**：讓馴服夥伴與冒險同伴隨經驗升級解鎖光環技能，並為護甲與帆船風帆自由染色。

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
| 2026-12-06 | Planner + Executor (Roadmap v1.3–v3.0) | 僅更新文件（未改動任何程式碼）：比對 Mojang 正版 Minecraft 與獨立體素沙盒，寫入「§1.5 原創差異化定位宣言（失落星象文明×青綠山水×晶石共鳴）」、「§1.6 12 面向競品補強對照表」，並擴充 **Phase 12–21（v1.3–v3.0）完整實作路線圖**，涵蓋：`game.js` 拆分與 `blockEntities`/`v2` 存檔（P12）、三套原創 32×32 自製風格材質包與三通道圖集／連紋／自訂匯入（P13）、RGB 真體素彩色光照／分級自製光影／水體焦散／天氣四季（P14）、重寫深度合成系統為 3×3＋80+ 配方書＋5 大工藝台與建築構件（P15）、重力坍塌／流體／3D 掉落物／滑翔鉤索／共鳴晶能自動化（P16）、7 大奇幻生態系／跨區遺跡／程序化配樂（P17）、三大原創異界雲穹浮界／熾核地淵／星淵裂境（P18）、統一骨骼 AI／馴服動物／敵怪／四大階段 Boss（P19）、聚落 NPC 作息／交易委託／同伴（P20）及 GitHub Pages 專用雙軌 WebRTC P2P 聯機架構（P21）。 | 依使用者優先順序從 Phase 12（架構重構）或指定階段開始實作 |
| 2026-12-06 | Executor (Phase 12) | 完成 Phase 12.1–12.6（v1.3.0）：將 `game.js` 依零循環 DAG 拆分為 `state.js`、`hud.js`、`menu.js`、`input.js`、`game.js`；實作多維度 `World` 容器與延遲 `meta`/`light` 資料層；新增 `blockEntities.js` 與 `storage.js`（IndexedDB 大存檔鏡像備援）；`save.js` 升級至 `SAVE_VERSION=2` 含 `v1→v2` 自動無損遷移；實作 1–4 執行緒 Web Worker 池與鏡頭前視錐優先排程；53 項測試全過、`node tools/build.mjs` 打包成功（283.5 KiB）。 | Commit v1.3.0，接續 Phase 13（原創風格材質包與多通道圖集） |
| 2026-12-06 | Executor (Phase 13) | 完成 Phase 13.1–13.6（v1.4.0）：新增 `pack.js` 含 3 套原創風格包（`horizon_ink`、`astral_poly`、`terracotta_storybook`）與 `.horizon-pack.json` 匯入/匯出/還原系統；重寫 `textures.js` 支援 `16×16` / `32×32` 雙解析度與 Albedo / Emissive / Material 三通道圖集；`mesh.js` 與 `renderer.js` 支援相鄰玻璃 4-bit CTM 去邊縫連紋、自然表面 UV 旋轉、Emissive 自發光與熱替換；新增 `pack.test.js` 與設定／打包測試全過、`node tools/build.mjs` 成功。 | Commit v1.4.0，接續 Phase 14（真體素彩色光照、分級自製光影、動態天氣與季節） |
| 2026-12-06 | Executor (Phase 14) | 完成 Phase 14.1–14.6（v1.5.0）：實作 `lighting.js` 真體素 16-bit 天光＋RGB 彩色光照與增量 BFS 局部更新（零鬼光殘留）；實作 `weather.js` 7 種天氣與 12 日四季流轉（含 `audio.js` 雷鳴與風暴加強）；新增 `shaders.js` 與重構 `renderer.js` 支援 Low/Medium/High/Ultra 四段分級 WebGL 2 光影（Sky Dome、雙月極光、深淺/泡沫/焦散/Fresnel 水體、1024×1024 PCF 陰影＋微風樹葉、1/4 Bloom＋God Rays＋ACES）；新增光照／天氣／著色器測試全過並完成瀏覽器驗證。 | Commit v1.5.0，接續 Phase 15（深度合成系統、工藝站、多形態方塊與生理系統） |
| 2026-12-06 | Executor (Phase 15) | 完成 Phase 15.1–15.6（v1.6.0）：新增方塊 ID `36..55`（8×12 圖集）、獨立道具／五階裝備／護甲／飾品系統 `items.js`、94 組 2×2/3×3 自由合成與 7 頁籤配方書 `crafting.js`、五大工作站＋27 格儲物箱／告示牌／床鋪 `stations.js`、`mesh.js` 與 `physics.js` 非立方體建築網格與免跳踏階／開門碰撞／飽食體溫生理，測試與打包全過。 | Commit v1.6.0，接續 Phase 16（重力坍塌、流體模擬、3D 掉落物、滑翔鉤索與共鳴晶能） |
| 2026-12-06 | Executor (Phase 16) | 完成 Phase 16.1–16.6（v1.7.0）：新增方塊 ID `56..65`（熔岩／溫泉水／黑曜石與 7 種共鳴晶能機械）、重力方塊與鬆動洞頂 `falling.js`、256-cell 節流流體與水岩黑曜石反應 `fluid.js`、3D 旋轉合併漂浮磁吸掉落物與拋射物 `entities.js`、地平線滑翔翼＋熱氣流＋24 格鉤索 `glider.js` 及無線光束共鳴網路＋邏輯稜鏡 `resonance.js`，測試與打包全過。 | Commit v1.7.0，接續 Phase 17（7 大奇幻生態系、跨區遺跡地城、戰利品與動態適應配樂） |
| 2026-12-06 | Executor (Phase 17) | 完成 Phase 17.1–17.4（v1.8.0）：`worldgen.js`（`gen: 4`）新增 7 大奇幻生態系（共 21 種生態域）與方塊 ID `66..76`（星螢菌絲、六角玄武柱、浮空磁晶岩、琉璃鹽、海晶燈、緋紅竹、古代琥珀等）；新增 `structures.js`（12×12 區域網格跨區塊星象觀測環／苔蘚工坊／風車塔／海底聖殿與地下試煉迷宮地城）與 `loot.js`（戰利品表，透過 `World.load` / `putChunk` 自動註冊寶箱實體）；新增 `music.js`（純 WebAudio 五聲音階適應配樂＋洞窟延遲混響，支援設定頁開關）；78 項測試全過、`node tools/build.mjs` 打包及瀏覽器煙霧驗證完成。 | Commit v1.8.0 並推送至 origin/main，回應玩家視覺／效能回饋並接續 Phase 18 |
| 2026-12-06 | Executor (v1.9 Polish) | 解決玩家 5 大體驗回饋（v1.9.0）：新增 `icons.js`（等距稜柱 32×32 圖示、工具/護甲/藥水獨立剪影與可跨越 `<dialog>` Top Layer 之懸停工具提示 `#itemTooltip`）、調和奇幻生態系與低溫色盤／修長緋紅竹幹＋減緩溫泉蒸汽粒子、`shaders.js` 補強 `dFdx/dFdy` 方向性日光與 3×3 PCF 軟陰影（預設 `shaderPreset: 'high'`、`worldTime = 0.14`）及修正水體 Fresnel、並以 `resonance.js` `_resNodes` 快取／`mesh.js` Worker 預計算邊界框／`renderer.js` 複用緩衝＋陰影重繪快取與節流大幅優化幀率；83 項測試全過與 Chromium 實測無誤。 | 接續 Phase 18（多維度核心與三大異界） |
| 2026-12-06 | Executor (Phase 18) | 完成 Phase 18.1–18.6（v2.0.0）：新增 `dimensions.js` 與方塊 ID `77..84`（`8×13` 圖集）、道具 `1017..1019`／`1078..1080` 及 5 組異界配方；實作雲穹浮界（`0.55×` 重力＋`y < -16` 穿雲墜落主世界 `y=196`）、熾核地淵（`0..127` 雙端基岩封頂熔洞＋高溫汽化清水＋切面小地圖＋暖紅洞窟補光）與星淵裂境（極光深空＋`0.68×` 微重力）；`hud.js` 支援星門／星盤桌跨界傳送、跨維度地標標籤傳送與背包/配方搜尋保留鍵盤焦點；撰寫 `dimensions.test.js` 並完成 Chromium 四維度視覺與 UI 實機驗證。 | Commit v2.0.0 並推送至 origin/main，下一步 Phase 19（骨骼動物／怪物／Boss） |
| 2026-12-06 | Executor (Unit 1 — P0 Fixes) | 完成 Unit 1 P0 嚴重 Bug 與資料安全修正：修補 Node 22 測試腳本與 CI 指令為 `node --test "tests/*.test.js"`、允許 `settings.js` 保存 `low` 光影階級、修正 `input.js` 輸入框按 `E`/`B` 關閉視窗問題、`world.js` `seedChests` 檢查既有 `edits` 防止破壞遺跡寶箱重複刷取、`state.js`/`save.js`/`game.js` 重生點加入 `dim` 記錄與跨維度安全重生＋床鋪日間僅設重生點、`hud.js`/`stations.js`/`game.js` 滿格防吞道具（溢出掉落地面）、破壞儲物箱／窯爐自動噴裝與清除 `blockEntities`、`lighting.js` 修正局部 BFS 環狀佇列 wrap-around／`HotSpring`/`Lava` 透光與 `wy < 0` 負座標光照、及 `mesh.js` 修正懸空島 `ly < 0` 底面錯誤剔除；91 項測試全過、`node tools/build.mjs` 打包成功（695.3 KiB）。 | Commit Unit 1 並推送至 origin/main，接續 Unit 2（光影、陰影、水體與天氣重整） |
| 2026-12-06 | Executor (Unit 2 — Shader/Lighting/Weather) | 完成 Unit 2 光影、陰影、水體與天氣重整：`mesh.js` 柔化烘焙面權重並為水體鄰面標記 `hi4=2`；`shaders.js` 修復水平樹葉頂點風搖破洞、加入雙面法線翻轉／均衡能量分配／夜視 uniform／平滑火光混色、與天空漸層對齊的大氣霧效、精確水中焦散、緋紅竹葉與草方塊側面季節著色，並補強溫泉/熔岩/星門動態著色器與 Ultra 高閾值 Bloom/ACES；`renderer.js` 實作光源空間 texel snapping、`cullFace(BACK)+POLYGON_OFFSET_FILL` 陰影、HDR `RGBA16F`（自動降級 `RGBA8`）後處理、依 `playerSkyLight` 判斷真洞窟暗化及依碰撞箱顯示目標框；`weather.js`/`save.js`/`game.js` 新增 `wind_spires`/`glass_salt_flats` 氣候、異界與室內天光遮蔽防穿雨及 `dayCount` 存檔保留；91 項測試全過、`node tools/build.mjs` 打包成功（702.0 KiB）。 | Commit Unit 2 並推送至 origin/main，接續 Unit 3（生態系方塊視覺重整與遺跡結構升級） |
| 2026-12-06 | Executor (Unit 3 — Biomes/Textures/Structures) | 完成 Unit 3 生態系方塊材質、地形美觀度與遺跡地城升級：`blocks.js`/`pack.js` 新增 `AetherGrass` 專用側面垂草圖磚 `99` 並調和 3 套材質包奇幻生態系色盤；`textures.js` 消除天然岩石棋盤外框（`Stone`/`DeepSlate`/`FloatStone`/`SaltCrust`/`Terracotta`/`AetherStone`），重繪 `BasaltHex`（立體縱槽柱側＋蜂巢六角柱頂）、去圓點溫泉水、海晶菱格紋、緋紅漆竹、蜜蠟琥珀塊與紫藍菌毯；`worldgen.js` 重塑鹽沼淺鹽池與鹽晶尖塔、玄武階梯海岸、石岸溫泉池、錐尾浮島、拱帽星螢蕈與 `2×2` 樹根含珀琥珀巨木；`structures.js` 加入斜坡地基填充、瞭望塔盤旋階梯、多房地城＋地表豎井入口與真實最近遺跡搜尋 `findNearestStructure`；91 項測試全過、`node tools/build.mjs` 打包成功（721.3 KiB）。 | Commit Unit 3 並推送至 origin/main，接續 Unit 4（合成系統 UI 重寫與 P1 玩法修補） |
| 2026-12-06 | Executor (Unit 4 — Crafting UI & P1 Fixes) | 完成 Unit 4 合成 UI 重構與全套 P1 玩法/流體/物理/共鳴修補：`crafting.js`/`stations.js`/`i18n.js` 實作 `anyLog`/`anyLeaf` 群組配方、琥珀木板與三種異界礦錠冶煉、`canCraftAtStation` 站點檢核及真實星象定位 `computeAstrolabeClue`；`hud.js`/`style.css` 重寫為雙欄工作區（完整可捲動配方書無 40 筆截斷、站點標籤、投入窯爐、清空合成格、Shift+Click 轉移、右鍵半組拆分、捲動與搜尋游標保留、即時窯爐進度條 `refreshKilnUI`）；`fluid.js`/`mesh.js`/`physics.js`/`glider.js`/`falling.js`/`entities.js`/`resonance.js`/`world.js`/`game.js` 修復非源頭流體消退、熔岩 3-tick 節流與高度斜坡、溫泉游泳、單軸平滑上階、四向木門／上半磚、多維度體溫、滑翔撞頂與鉤索 4s 超時、虛空落沙清除、共鳴雙向柱與暴風雨 48m 風車、3D 掉落物調色、`HomeRecallScroll`/`AstrolabeMapScroll`/`CaveSightElixir`/`FeatherDew`/`frost_walker`、分門死亡原因與批次流體光照；95 項測試全過、`node tools/build.mjs` 成功（749.3 KiB）。 | Commit Unit 4 並推送至 origin/main，接續 Unit 5（P2 效能／記憶體洩漏／打包去重／儲存加固／i18n 與觸控） |
| 2026-12-06 | Executor (Unit 5 — P2 Memory/Bundle/Storage/i18n/Touch) | 完成 Unit 5 P2 效能／記憶體／打包／儲存／介面全面加固：`world.js`/`worker.js`/`dimensions.js` 實作 `setOrRecord`／`setMetaOrRecord` 非載入寫穿、`MAX_WORKER_CHUNKS = 144` LRU 淘汰與 `findSafeDimLanding` 掃描暫存卸載；`game.js`/`main.js`/`renderer.js`/`mesh.js` 改用單一共享 Worker Blob URL 與 `beforeunload` 釋放、啟動延遲圖集建置（`deferAtlas`）避免重複貼圖與四鄰區塊快取、`settings.js`/`index.html` 支援 150% 超高清 HiDPI 縮放；`tools/build.mjs` 提取 `__bthShared()` 與主／Worker 共用去重；`storage.js`/`save.js` 實作單一快取 `dbPromise`、IndexedDB 索引雙寫與 `hydrateFromIdb` 時間戳合併及移除 v2 頂層冗餘 `edits`；`menu.js`/`input.js`/`touch.js`/`hud.js`/`style.css`/`i18n.js` 新增自訂 `#modalPrompt` 取代原生彈窗、補齊全部英文／繁中翻譯與 `data-i18n` 覆蓋檢查、新增觸控爪鉤／地圖／地標鍵與搖桿外圈自動衝刺；98 項測試全過、`node tools/build.mjs` 打包縮減至 `643.8 KiB`。 | Commit Unit 5 並推送至 origin/main，接續 Unit 6（P3 架構拆分、統一色盤、適應音效配樂、文件更新與實機 QA） |
| 2026-12-06 | Executor (Unit 6 — P3 Architecture/Palettes/Audio/Docs/QA) | 完成 Unit 6 P3 清理、統一色盤、適應音效配樂與 v2.0.1 收尾：抽出 `workerPool.js`（Worker 生命週期與串流排程）與 `actions.js`（破壞／放置／多維度傳送／重生）並更新 `tests/build.test.js`；`minimap.js` 與 `wildlife.js` 改用 `DEFAULT_TILES_RGB[blockTile(id, 2)]` 統一 85 方塊色盤並保留空氣／水體語義覆寫；`music.js` 與 `audio.js` 加入 `aether_sky`／`pyro_deep`／`astral_void` 維度音階與曲風、生態域風聲濾波及 `.onended` 節點釋放；更新 `constants.js` 至 `2.0.1`、`README.md` 與 `CHANGELOG.md`，通過全部單元測試、單檔打包及 Chromium 實機 QA。 | 全部 6 個修復與優化單元完成並推送至 origin/main |
| 2026-12-10 | Teamwork Swarm (M1–M6 / Phase 18.5 & Phase 19) | 完成 **Phase 18.5 與 Phase 19（v2.1.0）**：`R1.1–R1.9` 水中游泳躍岸、背包拖曳平分／單顆、3D 八階破壞裂紋（`mode == 7`）與加粗準心環、3D 六面迷你掉落物、床鋪睡眠跳夜與清晨晴朗、創造／生存／旁觀三模式、`/`／`T` 指令面板、精確掃掠 AABB 碰撞與 `C` 蹲伏防墜、開局隨機種子碼；`R2.1–R2.2` 更名為《Above the World》含 `bth.*→atw.*` 無損遷移與雙欄工作室主畫面重製；`R3.1` 異界 14×14 區域結構充實與寶箱減量 85–90%；`19.1–19.6` 新增方塊 `85..89`（`8×14` 圖集）與道具 `1081..1097`、`models.js` 骨骼樹、`ai.js` 3D A* 群聚與前搖、12 種馴服／繁殖／騎乘動物與 11 種敵怪、`combat.js` 三難度／`R` 翻滾／圓盾反彈、7 位多階段 Boss 與遺跡祭壇＋頂部 `#bossBar` 與 `boss_epic` 配樂；130 項測試全過、`node tools/build.mjs` 打包成功（`872.9 KiB`）。 | 待接續 Phase 20（NPC 與聚落） |
| 2026-12-17 | Teamwork + Executor (v2.2.0 / 20 Fixes & Phase 20) | 整合 Repair Round 1 修正，解決 20 項實測回饋並完成 **Phase 20（v2.2.0）**：(1) **渲染與視覺**：全數 9 組骨骼與 23 種生物補上眼睛／五官／花紋與 Z-fighting 修正、3D 貼圖多面方塊掉落物（`mode == 8`、去除非預設包重複染色）、消除冰海／溫泉跨區塊共面簾幕與鄰區塊 Light／Worker 同步、強化鑽石（`#48f8ff`）與星鋼（`#3c5ea8`/`#ffd86b`）區分、修正 5 處 GLSL ES 300 反向 `smoothstep`、釐清 `WebGL 2 · 運行中（單機）` HUD 狀態與更新 `docs/preview.png`／`README.md`（併修正 1280×720 主畫面 `<h1>` 垂直置中裁切）；(2) **採集、合成與裝備**：新增細長雙段火把與手持／同伴動態提燈照明、煤礦／鑽石礦直落煤炭與鑽石、鎖定鐵／金錠與鍋釜配方不可在 2×2/3×3 合成格繞過、補齊鑽石劍／四件套（`1098..1102`）、生存受擊扣減護甲耐久度、`creativeStorage` 27 格＋6 分類搜尋創造目錄（與生存背包完全隔離）；(3) **平衡與物理**：壓實礦脈波長與門檻、重算武器傷害／護甲／23 隻生物血量與夜間移速／生成節奏、新增 `#attackCharge` 攻擊冷卻與修復彈道傷害及 Boss 階段觸發、海底禁生陸怪與防卡死分離、動物掉落生禽／駝肉／蛙腿等擴充料理（`1103..1111`）並夾限體溫 `[0, 100]`；(4) **Phase 20**：`structures.js` 5 類聚落（`>=384m` 排除出生點、防浮空、夜間不污染 `edits` 自動亮燈）、`npc.js` 7 種職業＋開門通行／返屋關門 AI＋防作弊交易、`quests.js` 雙語對話／星晶幣／聲望／3 格追蹤與 `Minimap` 標記、4 指令可穿裝冒險同伴；通過 **165/165** 測試、`node tools/build.mjs`（`1092.0 KiB`）與 WebGL 2 瀏覽器實測（`/`、`?debug`、`/src/index.html?debug`、`?debug&touch=1` 0 console 錯誤）。 | 已提交推送至 `origin/main`，下一步可規劃 Phase 21（WebRTC P2P 多人連線） |
| 2026-12-17 | Executor (v2.2.1 — Ocean Optics & Soft Shadows) | 針對玩家回報海面與樹影馬賽克感全面重寫 WebGL 2 水體與陰影管線（`shaders.js`、`renderer.js`、`textures.js`）：(1) **硬體 PCF 柔影**：將 `SHADOW_RES` 升至 `2048×2048`（緊湊 `half=44` 視錐與 texel snapping）、改用 `sampler2DShadow` + `LINEAR` + `COMPARE_REF_TO_TEXTURE` 搭配法線偏移世界投影、IGN 旋轉 16-tap Poisson 圓盤取樣與專用 `1×1` `dummyShadowTex`；(2) **樹葉柔化陰影**：將樹葉貼圖改為雙八度有機雜訊（消除規律菱格點陣），並於陰影着色器替樹葉方塊採用 `alpha < 0.12` 門檻產生連貫樹冠陰影，雲層紋理改用 `LINEAR` 濾波；(3) **擬真海面光學**：移除棋盤狀 `sin(x)*cos(z)` 波紋與全海白塊泡沬，改用多向浪湧＋3-octave FBM 法線、Beer-Lambert 水深吸收漸變、Schlick Fresnel 天空倒影、雙層太陽／月亮高光閃爍、波峰次表面散射、有機邊緣碎浪泡沬（僅限岸邊 `vCtm < 1.5`）、Voronoi 感焦散與水下陰影調制，並替樹葉加入逆光透射與自然 ACES 色調壓縮；通過 **166/166** 測試、`node tools/build.mjs`（`1097.3 KiB`）、真實瀏覽器 `low`/`medium`/`high`/`ultra` 全四階編譯與運行（0 console/WebGL 錯誤，128–136 FPS）及更新 `docs/preview.png`。 | 已提交推送至 `origin/main` |
| 2026-12-18 | Executor (Phase 21 / v3.0 — WebRTC P2P Multiplayer, Skins, Collision & Shadows) | 完成 Phase 21.1–21.6（v3.0.0）並實作每位玩家獨立皮膚、實體碰撞與影子：(1) **獨立玩家皮膚系統（`skins.js`、`models.js`、`settings.js`、`menu.js`）**：內建 8 套原創造型預設、6 種 3D 髮型／頭飾（短髮／長髮／馬尾／兜帽／冠冕／探險帽）、5 種披風背飾（圍巾／披風／背包／摺疊滑翔翼）、8 項色票自訂器與即時 2D 造型預覽室（`#mpSkinCanvas`），並透過 `skinFromId` 為每位玩家自動賦予差異化外觀；(2) **玩家實體碰撞（`physics.js`、`actions.js`、`protocol.js`）**：支援 `solidBoxes` 掃掠軸向 AABB 碰撞（水平阻擋、踩頭站立、蹲伏縮減高度、旁觀者無視碰撞）、`resolvePlayerOverlap` 防穿牆重疊推離與禁止在玩家位置放置實心方塊；(3) **玩家雙層影子（`shaders.js`、`renderer.js`、`net.js`）**：`High`/`Ultra` 啟用本地與遠端玩家 3D 骨骼動態投射至 2048px 太陽陰影貼圖（並替 `mode == 5` 遠端玩家加入環境陰影接收），全 4 階光影與室內皆渲染 `mode == 9` 接地柔和接觸圓盤陰影（依地形碰撞盒與高度衰減）；(4) **P2P 連線與跨維度同步（`protocol.js`、`net.js`、`world.js`、`server/signaling-worker.js`）**：實作 44-byte 二進位 `PLAYER_STATE`、節省 >98% 頻寬的 Chunk Delta 同步、房主權威裁決＋客端回滾、Track A 零伺服器邀請碼（`ATW1:`）＋Track B 6 碼邊緣信令（81 行，不入包）、100ms 插值緩衝、AOI 維度隔離與切換即時通知、聊天室／地標分享／頭頂名牌／小地圖隊友箭頭、房主治理指令（`/kick`、`/perm`、`/mute`、`/tp <player>`）與客端離線副本下載；通過 **172/172** 測試、`node tools/build.mjs`（`1246.0 KiB`）及打包版／開發版瀏覽器實機驗證（0 console/WebGL 錯誤，81–119 FPS）。 | 全路線圖主要階段已完成（9.4 LICENSE 依 §7 留待使用者決定） |
| 2026-12-24 | Executor (v3.0.1 Polish) | 完成玩家 4 項體驗回饋優化（`v3.0.1`）：(1) `Q`/`Ctrl+Q` 丟棄手持或背包游標物品（`EntitySystem.throwDrop` 遠距拋擲＋防穿牆＋`1.65s` 拾取冷卻防立即吸回＋`playDrop` 音效）；(2) 可放大互動式世界地圖 `#mapDialog`（`M` 或點擊小地圖，6 段縮放 `48–256m`／拖曳平移／滾輪縮放／格線與圖例標籤）及 `Z` 循環切換右上角小地圖（標準／放大／廣域／隱藏）；(3) Boss 血條進入交戰範圍（`28` 格）後持續常駐於畫面上方（含精確 HP 數字與主題色條），直到擊殺 Boss 或玩家死亡（`onPlayerDeath` 重置星壇）；(4) 為 7 大 Boss 設計 14 種完全不重複的專屬 3D 攻擊特效、蓄力預警、粒子爆發（`spawnBurst`）與差異化 WebAudio 音效。併補充 `v3.1+` 未來擴充構想清單於 §7。 | 已提交推送至 `origin/main` |
| 2026-12-24 | Executor (v3.1.0 Major Expansion) | 修正 Boss 血條離開 `>40` 格自動隱藏（遲滯邊界 `28–40` 格），並實作六大系統（新增方塊 `90..96`、道具 `1117..1141`、模組 `enchanting.js`/`farming.js`/`relics.js`/`vehicles.js`/`codex.js`/`viewmodel.js`）：農耕畜牧與進階烹飪釀造、Minecraft 式 12 種多層級附魔台＋鐵砧＋XP 等級、七大 Boss 遺物主動技（`X`）、木質帆船與浮空飛艇載具（`F`＋貨艙存檔）、第一人稱 3D 手持裝備／挖掘揮臂與 3D 地標光柱信標（`H`）、探索圖鑑／16 項成就／4 大季節慶典（`K`）。 | 已提交推送至 `origin/main` |
| 2026-12-24 | Executor (v3.2.0 + Wiki) | 實作四大系統與獨立分頁式教學百科 `wiki.html`，並順手修復 `game.js` `nowSec` TDZ 與 `menu.js` 存檔漏欄位兩個潛在問題：新增方塊 `97..103`（`ATLAS_ROWS = 15`，三套色盤擴至 119）、道具 `1142..1143`、`rails.js` 地下礦車軌道與漏斗自動化、`resonance.js` 壓力板／計時延遲／聲波感測／活塞閘門、`events.js` 三大限時奇遇天氣事件、`commands.js` 擴充至 27 條指令，以及離線雙語 8 大分類 `wiki.html`（`impeccable detect` 0 問題）；通過 **186/186** 測試、`node tools/build.mjs`（`1485.1 KiB`）與瀏覽器 QA（`wiki.html`、`?debug`、`/src/index.html?debug` 皆 `ready: true`、`workerActive: true`、0 console 錯誤、60 FPS）。 | 已提交推送至 `origin/main` |
| 2026-12-25 | Audit & Optimization (v3.2.1) | 完成四大領域全面體檢與優化（玩法邏輯／渲染效能／UI 與資安／存檔與連線）：(1) **玩法與防遺失**：`inventory.js`/`rails.js`/`hud.js` 保留附魔與詞綴並修補漏斗卡料與窯爐吞裝、`crafting.js`/`enchanting.js` 修正青金石配方與混合消耗、`codex.js`/`events.js`/`bosses.js`/`resonance.js`/`npc.js`/`wildlife.js`/`actions.js` 修正季節慶典過濾、`fromJSON` 清空、`TimerRelay` 上緣鎖存、`WarpPad` 摔落重置、Boss AoE 高度與重置、跨維度清理與遠距傷害/附魔連動；(2) **引擎與渲染效能**：`lighting.js` LUT 與環狀佇列＋垂直天光衰減、`fluid.js` O(1) 佇列、`world.js` `_activeBucket`/逐區塊 `changeRev`、`worker.js` 144 跨維度 LRU、`workerPool.js` 閒置快路徑與釋放內嵌字串、`farming.js` 區塊快取、`mesh.js` 八鄰快取與惰性水深、`minimap.js` `_mapCache` 與 `canRenderNow`、`renderer.js` `bufferSubData`/獨立 VAO 與 `billboardQuad` 修正、`shaders.js` 移除冗餘投影與條件跳過陰影/水體/泡沫計算、`hud.js` `WeakMap` 修正 tooltip 監聽器洩漏並全面加入 dirty-check 與 `Map`+`translate3d` 名牌；(3) **UI／i18n／Wiki／資安**：`style.css` 修正重疊與擴充 `hud-min`、`menu.js` 雙語按鈕與 Track A 防踢線、`input.js` 對話框與 `pagehide` 存檔、`i18n.js` 修正按鍵與物品名稱、`tools/build.mjs` 跳脫 `</style`、`wiki.html` 跳脫 `<...>` 指令參數與修正金穗麥田季節；(4) **存檔與多人安全**：`storage.js` 讀刪分離與 `deletedIds` 防復活、`protocol.js` 過濾 NaN/Infinity 與禁止客端寫入/覆蓋基岩、`net.js` 去重 `HELLO`/序號環回檢查/未載入區塊不誤回滾/禁言擋路標/淨化聊天/`kickPeer` 延遲關線/逾時剔除與匯出完整 v3.1+v3.2 欄位、`server/signaling-worker.js`（82 行）加入 `X-Host-Token` 與容量/SDP 上限；新增 `tests/audit_fixes.test.js`（12 項回歸測試），通過 **198/198** 測試、`node tools/build.mjs`（`1522.5 KiB`）與瀏覽器實測（`/?debug`、`/src/index.html?debug` 皆 `ready: true`、`workerActive: true`、`loaded: 81`、`wiki.html` `<...>` 正常顯示，0 JS/WebGL 錯誤）。 | 可視需求檢視並 commit/push |
| 2026-12-26 | Executor (v3.3.0 Visuals, Torches, 36 Ach & Wiki) | 完成 5 項玩家回饋大升級：(1) **Minecraft 式牆面斜插火把**（`physics.js`/`mesh.js`/`actions.js`/`entities.js`/`game.js`）：`meta = 0` 地面直立、`meta = 1..4` 四向牆面 22° 斜插、拒絕懸空放置、敲掉支撐方塊自動彈出掉落物、照明晶球支援斜插、精準火把線框；(2) **共用 3D 體素物品模型與手持視角重製**（新增 `itemModels.js`、重寫 `viewmodel.js`、更新 `entities.js`）：鑽石／劍／鎬／斧／藥水／食物／載具／火把等皆具備立體多盒剪影，地面掉落物與手持共用，並修復單一剛體樞軸、`skinTone`、手持右手臂與細緻附魔光帶；(3) **36 項分類成就與進度條**（`codex.js`/`hud.js`/`style.css`/`i18n.js`）：保留 16 舊 ID 向下相容、擴充為 6 分類 36 項成就與完整進度 UI；(4) **全圖解離線百科 & 視覺配方書**（新增 `tools/sync_wiki_data.mjs`、重寫 `wiki.html`）：即時同步 103 方塊、136 道具、167 合成配方、21 熔煉配方、36 成就、7 首領與 27 指令，內建 Canvas 圖示快取、2×2/3×3 視覺合成格與點擊反查、SVG 教學藍圖與實機預覽圖；(5) 修正 `ignis_forge_lord` 鍵名與 `src/index.html` 版本號 `v3.3.0`。通過 **203/203** 測試、打包與實機瀏覽器 QA（`index.html` 與 `wiki.html` 均 0 JS 錯誤）。 | 已完成，待使用者檢視／提交推送 |
| 2026-12-26 | Executor (v3.3.1 Wiki Encyclopedia) | 擴充 `tools/sync_wiki_data.mjs` 與 `wiki.html` 建立 239 項方塊與道具全圖鑑（103 方塊＋136 道具）與雙向系統關聯網路 `WIKI_DATA.rels`（`BLOCK_DOCS`、`MOB_NAMES`、`LOOT_SOURCES`、`SYNERGY_PAIRS`、配方展開 `anyLog`/`anyLeaf`、熔煉／燃料／開採額外掉落／四季農耕／生物掉落與馴服／Boss 遺物主動技／共鳴詞條／NPC 交易／寶箱戰利品）；新增第 04 章 `#ch-encyclopedia`（10 分類篩選、即時搜尋）與可回溯瀏覽的 `#entryModal` 關聯詳情視窗；修復 13 條 `st: 'kiln'` 合成配方於 `renderRecipeCard` 顯示 `#undefined` 空白格的問題，並修正佔位文字截斷、`1 recipe` 單複數與中英文統計／搜尋列本地化；擴充 `tests/v33_visuals_wiki.test.js`，通過 **204/204** 測試、CI 建置一致性檢查與瀏覽器實機覆核（0 JS 錯誤）。 | 已完成並推送至 `origin/main` |
| 2026-12-26 | Executor (v3.4.0 In-Game JEI Inspector) | 新增共用純邏輯模組 `src/encyclopedia.js`（並讓 `tools/sync_wiki_data.mjs` 直接重用），實作遊戲內 Minecraft JEI 式配方與用途查詢系統 `#jeiDialog`（`src/hud.js`、`src/input.js`、`src/icons.js`、`src/index.html`、`src/style.css`、`src/i18n.js`、`src/game.js`）：懸停任何背包／商店／圖鑑／配方格圖示按 **`R`** 查配方與用途、**`U`** 直查用途、**`A`** 切換收藏（`localStorage` 持久化）、`Backspace`/`←`/`→` 瀏覽歷史、`Ctrl+F` 搜尋、`Esc` 關閉且保留底層背包，支援野外 `U`/`I` 查詢（保留 `R` 翻滾閃避）、相容工作站一鍵 **`＋ 填入`** 合成格、創造模式 **`＋ 拿取 1 組`**、右側 239 項圖鑑瀏覽與 7 大分類篩選；更新 `tests/build.test.js` 並新增 `tests/v34_jei.test.js`，通過 **208/208** 測試、單檔打包及實機瀏覽器 QA（`?debug` 與 `/src/index.html?debug` 皆 0 JS/WebGL 錯誤，`final_step_40.png` 畫面確認無誤）。 | 已完成並推送至 `origin/main` |
| 2026-12-26 | Executor (v3.5.0 Skies, Fishing & 64 Guided Ach) | 完成 3 大玩家需求並更新百科：(1) **四維度擬真夢幻天空**（`shaders.js`/`renderer.js`）：新增 `uDimId`/`uWorldTime`/`uRainMist` 與 `DIM_SKY_STOPS`/`skyState(time, dimId)`，重繪銀河、流星、雙月環形山、卷雲、極光及主世界／Aetheris 虹彩天穹拱弧／Pyroclasm 熔岩穹蓋／Astral Rift 雙色星雲與行星光環；(2) **釣魚迷你遊戲與深海生態收藏**（新增 `src/fishing.js`、擴充道具 `1144..1165`、7 條配方、熔煉、3D 模型、圖示、音效、`#fishingHud` 與 `深海魚鑑` 分頁）：涵蓋四大維度 16 種魚類、溫泉與熔岩禁釣、沉沒寶藏、`AncientAmphora` 開箱與 `TidecallerCharm` 護符；(3) **64 項循序引導成就**（`codex.js`/`hud.js`/`i18n.js`/`style.css`）：保留全部 36 舊 ID 向下相容、擴充至 8 分類 × 8 項、加入 `stage`（1–4）徽章、雙語 `hint` 與 `getNextRecommended(3)` 推薦列；(4) **同步更新 `wiki.html` 與 `encyclopedia.js`**（261 項圖鑑、209 配方、16 魚種、64 成就、釣魚 SVG 流程與四維度天空卡片，修正簡體 `银河`→`銀河`）；新增 `tests/v35_sky_fishing_ach.test.js`，通過 **213/213** 測試、66 模組 DAG 無循環打包，實機瀏覽器驗證 0 JS/WebGL 錯誤（主世界晨曦／夜空、Aetheris、Astral Rift、`#codexDialog`、`wiki.html` 全數通過，`final_step_56.png` 確認無誤；註：無頭瀏覽器不支援 `page.evaluate`，未互動觸發 `#fishingHud` 收線 demo）。 | 已完成並推送至 `origin/main` |
| 2026-12-27 | Executor (v3.6.0 Dimensions Overhaul) | 完成三大異界（Aetheris／Pyroclasm／Astral Rift）全面充實：(1) **9 大異界子生態與地形**（`dimensions.js`/`hud.js`/`i18n.js`）：`dimensionBiomeAt`、羅盤即時顯示「維度 · 子生態」、`BIOMES` 雙語擴至 30 項、熾核緋紅地熱綠洲（溫泉／紅竹）與星淵天然星光水池；(2) **動態現象與星界紀念碑祝福**（新增 `src/dimPhenomena.js`、`blocks.js`/`audio.js`/`actions.js`/`game.js`）：`StarMonument` 互動共鳴（增益／回血降溫／XP／首探贈禮與地標提示／螺旋粒子與和弦音效）、三界常駐氛圍微粒、滑翔風環、8 秒週期岩漿噴泉與星淵雙螺旋重力流；(3) **9 種無箱高頻 POI、2 座新聚落與 `/locate`**（`structures.js`/`npc.js`/`quests.js`/`commands.js`）：新增 `pyro_foundry`（熾核鍛匠據點）與 `astral_enclave`（星淵觀星隱修院）共 7 類聚落、5 項交易、3 項委託，`/locate structure\|settlement` 支援全部 4 維度；(4) **6 種新生物、飛靈與 3 項異界專屬奇遇**（`models.js`/`entities.js`/`wildlife.js`/`events.js`）：`MOB_DEFS` 擴至 29 種、修正空中／熔岩安全生成、全異界主題氛圍飛靈（含 `pyroclasm`），新增 `aether_gale`／`pyro_eruption`／`astral_convergence`；(5) **百科與測試**（`encyclopedia.js`/`wiki.html`/`index.html`、`tests/v36_dimensions_overhaul.test.js`）：通過 **218/218** 測試、單檔打包、瀏覽器實機 QA（0 JS/WebGL 錯誤，修正 `#ch-dims` `data-zh`/`data-en` 誤放 HTML 標籤並對齊聚落與奇遇名稱；612/612 圖片無破圖）。 | 待使用者確認是否 commit 與 push 至 GitHub |
| 2026-12-27 | Executor (v3.7.0 AI Map Studio) | 打造完整離線 AI 地圖工坊與藍圖系統（回應「讓 AI 快速建造複雜且有水準的地圖」）：(1) **`src/mapBlueprint.js`**（零 DOM）：`above-the-world-blueprint` v1 DSL 編譯器，含 22+ 參數化指令、`mirror`/`repeat`/`radial` 變換與 meta 旋轉鏡射、容錯 JSON 擷取、別名解析、`BlockEntityStore` 寶箱／告示牌、基岩保護、`manualEdits` 與 `buildAiSystemPrompt`；(2) **`src/mapPresets.js`**：6 張精品預設範本（21k–109k 方塊）與雙語離線智慧生成 `composeBlueprintFromPrompt`；(3) **`editor.html`（`src/editor.{html,css}`、`src/editorApp.js`、`tools/build_editor.mjs`、`433.1 KiB`）**：WebGL 2 剔面 3D 預覽（含 2D 降級、Y 軸剖面）、2D 切片手動編輯（畫筆／橡皮／填充／吸管／重生／地標／Undo/Redo）、三種 AI 模式（零金鑰複製貼上／離線生成／選填 Gemini・OpenAI・Ollama API）、一鍵寫入並跳轉 `index.html?world=<id>`；(4) **主遊戲整合與 CLI**：`World.editLimit` 提升至 400k 並隨存檔擴展、`?world=<id>` 背景預覽載入、主畫面／Wiki 新增入口按鈕，以及 `tools/mapgen.mjs` CLI；新增 `tests/v37_map_editor.test.js`，通過 **224/224** 測試與實機瀏覽器 QA（0 JS/WebGL 錯誤，即時修復 `canvas[hidden]` 堆疊問題）。 | 已完成，接續 v3.7.1 大型地下城與要塞 |
| 2026-12-27 | Executor (v3.7.1 Dungeons & Fortresses) | 藉由 AI 地圖工坊製作並匯出 6 座大型地下城／要塞（4 座 Boss＋2 座無 Boss）：(1) **`src/mapBlueprint.js`**：新增 `boss_altar`（7 位首領）、`dungeon_room`、`corridor`、`gatehouse`、`starterKit`/`starterArmor` 與 `bossCount`/`bossIds` 統計，並修復 `num()` 零值 falsy 座標偏移、`island` 選填 `clearH`、`buildBossAltar` 清障、`buildDungeonRoom` 門軸柱列與 `resolveItem().id` 解包；(2) **`src/mapPresets.js`＋`maps/`**：修正既有戰利品鍵名並擴至 12 張範本，新增 **結晶深淵地下城**（雙王）、**黑曜熔爐雙王要塞**（雙王＋四角溫泉）、**天穹雷暴競技場**（`aether_archon`）、**星淵織夢者之城**（`astral_weaver`）與無 Boss 之 **鐵冠王朝巨型石堡**（164.7k 格）、**幽谷迴響地下古城**（29.4k 格），全數匯出 `.atw-save.json` 與 `.blueprint.json` 至 `maps/` 並附 `maps/README.md`；(3) **工坊 UI 強化**（`src/editor.{html,css}`、`src/editorApp.js`、`editor.html` `489.3 KiB`）：分類篩選鈕、Boss／無 Boss 徽章、3D 緋紅光柱信標、2D 菱形標記、4 新元件印章與 `K` 首領放置工具（含 `≤22m` 警告）；(4) **驗證與發佈**：擴充 `tests/v37_map_editor.test.js`（含 `BossManager.checkAltarProximity` 真實喚醒、安全出生距離與 `maps/*.atw-save.json` 驗證），通過 **227/227** 測試、實機瀏覽器 QA（0 JS/WebGL 錯誤，實機進入 `結晶深淵地下城` 驗證生存裝備與出生點）。 | 整合 v3.6.0–v3.7.1 commit 並 push 至 `origin/main` |
| 2026-12-29 | Executor (v3.8.0 Procedural Boss Dungeons, Boss Physics & 18 Presets) | 完成玩家 3 項核心回饋（`v3.8.0`）：(1) **全 4 維度程序化 Boss 副本（`src/structures.js`）**：改用 `drx/drz ∈ [-1..1]` 跨區拼接與擁有權保護 `chests.push`，將露天祭壇升級為 6 座封閉多廳室副本（主世界：深海星盤神殿、古林心殿遺址、結晶地底試煉殿含直通地表豎井；異界：雲穹風暴神殿、黑曜熔爐堡壘含四角溫泉、星穹織界聖殿），保留既有祭壇座標與異界 `chestChunks <= 3`；(2) **首領牽制與地面物理（`src/bosses.js`）**：新增 `BOSS_LEASH_RADIUS=42`、`BOSS_RESET_RADIUS=72`、`BOSS_RESET_DELAY=5.0`、`BOSS_GRAVITY=22`、`BOSS_STEP_HEIGHT=1.6`，實作脫戰取消預警並回巢回血、逾時/逃遠/跨維度重置星壇收起、巢穴牽制/防穿牆/懸崖禁踏、地面重力落地與水空夾限，並將 `checkAltarProximity` 收緊為水平 `≤16m` 且垂直 `≤8m`；(3) **地圖工坊擴至 18 張範本（`src/mapPresets.js`、`maps/`、`editor.html` `523.0 KiB`）**：新增 6 張跨維度副本／建築／景觀範本（`emerald_vine_temple`、`sunspire_desert_tomb`、`frostveil_ice_citadel`、`aether_cloud_village`、`pyro_magma_rail_hub`、`astral_nebula_gardens`），全 7 位首領覆蓋並匯出至 `maps/`（共 12 張匯出地圖），篩選列自動同步數量；(4) **測試與 QA**：補齊 `tests/bosses.test.js` 物理牽制測試、更新 `tests/v37_map_editor.test.js` 與 `tests/worldgen.test.js` `(0,0)` 快照（`127d8eb7` / `b37a1349`），重打包 `index.html`（`1856.3 KiB`），通過 **228/228** 測試與實機瀏覽器 QA（`editor.html` `18/5/4/9` 與 `index.html?debug` `ready: true`、0 JS/WebGL 錯誤）。 | 已完成，commit 並 push 至 `origin/main` |
| 2026-12-29 | Executor (v3.9.0 Visual Craftsmanship Overhaul) | 全面翻新材質、光影、圖示與 3D 裝備雕塑（`v3.9.0`）：(1) **119 枚 32×32 無縫手繪方塊貼圖（`src/textures.js`、`src/pack.js`）**：週期性雜訊、平方距離 `tileVoronoi2` 與內聯 `fastHash`（暖機 `~305 ms`），色相偏移明暗、多面晶簇礦石、倒角磚木、CTM 玻璃（tile `12`），保留 119 色盤與鑽石／星鋼精確色票；(2) **微浮雕著色與手持貼圖方塊（`src/shaders.js`、`src/viewmodel.js`、`src/renderer.js`、`src/game.js`）**：圖磚夾限 `uMaterialTex.g` 凹凸法線、天然磚世界座標 ±4% 巨觀變化、升級 `mode == 5` 棚燈／半球光／高光／輪廓光，新增 `buildTexturedHeldBlock()`（`mode == 8`、修正朝外 CCW 繞序）；(3) **精雕 3D 裝備／聖物（`src/itemModels.js`、`src/models.js`）**：6 階色盤多部件武器、工具、護甲與 7 大 Boss 聖物專屬雕塑；(4) **64×64 HiDPI 圖示（`src/icons.js`、`src/style.css`、`wiki.html`）**：切換為 `image-rendering:auto`（僅等角圖集貼圖保持 `imageSmoothingEnabled=false`），加上漸層、高光刃線與 7 聖物發光圖示；(5) **測試與 QA**：新增 `tests/v39_visual_craftsmanship.test.js` 並更新 `tests/icons_perf.test.js`，通過 **236/236** 測試、`index.html`（`1950.2 KiB`）打包與實機瀏覽器 QA（0 JS/WebGL 錯誤、`wiki.html` 612/612 圖片無破圖、`final_step_38.png` 確認無誤）。 | 已完成，commit 並 push 至 `origin/main` |
| 2026-12-29 | Executor (v3.10.0 Crafting, RMB Controls & Audio/Hit Feel) | 修復合成台 Bug、統一滑鼠右鍵優先操作並全面重製音效與打擊感（`v3.10.0`）：(1) **合成台修復（`src/crafting.js`、`src/hud.js`）**：新增 `trimPattern()`／`matchPattern` 修復居中 `3×3` 配方（`nature_staff` 左中右欄皆可合成）、4+ 槽無序配方（`pyro_key`/`astral_key`/`timer_relay`/`sound_sensor`）自動升級 `artisan`、隱藏空 `.station-box` 圓角框、配方書與 JEI `fillBtn` 納入合成格既有材料，全配方 `autoFillGrid → matchGrid` 0 失敗；(2) **滑鼠右鍵優先操作與精簡 HUD（`src/actions.js`、`src/relics.js`、`src/input.js`、`src/game.js`、`src/hud.js`、`src/i18n.js`、`src/items.js`、`src/index.html`、`wiki.html`）**：右鍵手持 Boss 聖物／`晶能鉤索` 直接施放、右鍵對準礦車／船／飛艇優先於部署（潛行右鍵開貨艙）、左鍵收回載具並退回貨艙物資、右鍵空地或非互動方塊自動穿戴護甲／飾品、`C` 優先下車下馬、底部提示精簡為 6 項並於 `#target` 顯示即時準心提示，同步更新 1:1 雙語、`helpDialog` 與 `wiki.html`；(3) **音效與打擊感重製（`src/audio.js`、`src/entities.js`、`src/viewmodel.js`、`src/style.css`）**：加入 `DynamicsCompressorNode`、平滑起音包絡／微擾、修復 `volume<=0` 靜音判斷、新增 11 種專屬音效（採礦／揮空／擊殺／射箭／法術／進食／飲用／穿戴／合成／上車／鉤索），實作 `MobSystem` 物理抛物線擊退防穿牆、非對稱揮砍與 `hitRecoil`、`hitStop` 頓幀、阻尼鏡頭微震、採礦碎屑火花、`#hitMarker` 與 `#hurtFlash`；(4) **測試與 QA**：新增 `tests/v310_craft_controls_feel.test.js`，通過 **243/243** 測試、重建 `index.html`/`editor.html`/`wiki.html`，並經實機瀏覽器 QA 確認 `森心自然法杖` 正確於無空框之手藝台輸出格產出（`final_step_62.png`）。 | 已完成，commit 並 push 至 `origin/main` |
| 2026-12-30 | Executor (v4.0.0 AI Block Studio, 18 Custom Blocks & Megastructures) | 完成零 API 金鑰 AI 方塊工坊、18 種精雕自訂方塊與超巨型要塞／Boss 大教堂（`v4.0.0`）：(1) **AI 方塊 DSL 與離線工坊**：新增 `src/blockDsl.js`、`tools/blockgen.mjs`、`blocks/README.md`、`blocks/104..121_*.block.json` → `src/customBlockDefs.js`（18 方塊、52 PBR 圖磚、`ATLAS_ROWS=22`），並以 `src/blockEditor.{html,css}`、`src/blockEditorApp.js`、`tools/build_block_editor.mjs` 打包 `block-editor.html`（`146.9 KiB`，零 CDN／零 API 金鑰／持久化 VBO）；(2) **全引擎串接與修正**：18 種精雕方塊完整串接渲染、物理旋轉與閘門切換、`audio.js` 金屬／織品材質、64×64 雕塑圖示、合成配方、1:1 雙語、附魔書架與 `DragonBrazier` 熱氣流（修復 `glider.js` 熄滅火盆仍吐熱氣流之 Bug）；(3) **超巨型建築與副本擴建**：`src/mapBlueprint.js` 新增 `cathedral_hall`/`fortress_keep`/`grand_staircase`/`courtyard_fountain` 並修正旋轉/淨空，`World.editLimit` 升至 `800k`，擴大 `src/structures.js` 全部 6 座程序化 Boss 副本（29×29–35×35），`MAP_PRESETS` 擴至 21 張（新增 3 座超巨型建築並升級 9 座範本，`maps/` 匯出 15 組存檔與藍圖）；(4) **Wiki、Favicon、測試與 QA**：`sync_wiki_data.mjs` 輸出 `bt`/`a`/`bx`，`wiki.html`（`382.2 KiB`）升至 `v4.0.0`（`121`/`158`/`279`/`228`）並補齊 `StainedGlass` 與 `custom` 多盒雕塑圖示，全 4 頁加入內嵌 SVG favicon；重建 `block-editor.html`/`editor.html`（`644.7 KiB`）/`index.html`（`2115.0 KiB`），通過 **250/250** 測試與實機瀏覽器 QA（`index.html?debug` 與 `wiki.html` 0 console/favicon 錯誤，`final_step_57.png` 確認無誤）。 | 已完成，commit 並 push 至 `origin/main` |
| 2026-12-30 | Executor (v4.0.1 Custom Block Render Fixes) | 修復 AI 方塊工坊與精雕自訂方塊 6 大渲染 Bug（`v4.0.1`）：(1) **`POS_QUANT` `10 → 128`（`src/mesh.js`、`src/renderer.js`）**：消除 7 種方塊共 25 個子盒壓扁／消失、炭床 Z-fighting 與區塊縫隙；(2) **`src/blockDsl.js` 保色與鏤空**：`metal`/`woodgrain` 省略 `color` 時沿用 `baseRgb`（修正 `DragonBrazier`、`IronPortcullis`、`OrnateBookshelf` 與金飾洗白泛灰），`pixelGrid` 保留 `alpha: 0` 鏤空並重編 `src/customBlockDefs.js` 與 `wiki.html`；(3) **光照與旋轉（`src/mesh.js`）**：移除精雕方塊硬編碼 `0xffd8`（僅發光子盒自發光）並新增 `rotateTiltXZ()` 旋轉傾斜雙翼；(4) **半透明著色與混合（`src/shaders.js`、`src/renderer.js`）**：`mode == 3` 丟棄非流體／星門背面（消除 `StainedGlass` 重影）、低畫質波光條件保護、啟用微浮雕凹凸與高光，`mode == 8` 啟用 `BLEND` 與 `t.a < 0.08`；(5) **開關燈同步（`src/lighting.js`、`src/glider.js`、`src/actions.js`、`src/worker.js`）**：統一熄滅位元 `meta & 8` 並即時 `updateLightAround()`；(6) **工坊與圖示對齊（`src/blockEditorApp.js`、`src/icons.js`、`src/itemModels.js`）**：補齊 `uEye`/`uAlphaCut`/半像素 `suv`/`CULL_FACE`/半透明 `depthMask(false)`/編譯後色票與面貼圖；更新測試並新增回歸檢查，全套 **251/251** 通過、實機瀏覽器 QA（`block-editor.html` 與 `index.html?world=w_ai_myajv6xs_vas`，`區塊 49/49 · 待建 0`，0 console/WebGL/favicon 錯誤，`final_step_88.png` 確認無誤）。 | 已完成，commit 並 push 至 `origin/main` |
| 2027-01-02 | Audit & Fixes (v4.0.2) | 完成全專案體檢與五大領域問題修正（`v4.0.2`）：(1) **核心／玩法／儲存**：涵蓋 `dimPhenomena`/`structures`/`entities`/`fluid`/`stations`/`save`/`storage`/`combat`/`relics`/`bosses`/`game`/`commands`/`crafting`/`items`/`enchanting`/`codex`/`resonance`/`glider`/`falling`/`events`/`farming`/`fishing`/`rails`/`vehicles`/`physics`/`npc`（含 `creativeStorage` 序列化保留）；(2) **渲染／光影／音效／模型／圖示**：修正 `lighting`/`world`/`workerPool`/`mesh`/`blocks/117_DragonBrazier.block.json`/`audio`/`renderer`/`shaders`/`textures`/`viewmodel`/`itemModels`/`icons`；(3) **UI／輸入／觸控／i18n／多人**：修正 `touch`/`input`/`server/signaling-worker.js`（`92` 行，強制 `X-Guest-Token`）/`net`/`i18n`/`index.html`/`style.css`/`menu`/`actions`（補齊 `onWorldBlockChanged` `prevB`/`prevMeta`）/`hud`（修正 `bigMapZoomIdx` falsy-`0`、tooltip/rmb 清理、魚鑑 tooltip、`applyAutoFillToGrid`、`isValidEntryId`、捲動保留、季節翻譯、`#jeiDialog` 框外點擊）；(4) **工坊／百科／工具**：修正 `blockDsl`（`emScale`、`border` `w>0`、`pixelGrid` `su/sv`、`masonry` `mortarY`）、`encyclopedia`（`1141` 協同、Boss 遺物分類、季節中文化）、`mapBlueprint`（`extractJsonFromText`、門樓／大廳單次旋轉、下降樓梯、`flatten`/`hill` null 防護、液體安全出生、動態 custom prompt）、`mapPresets`（3 張範本顯式安全出生點與橋寬）、`editor.html`/`editorApp`（透明雙通、2D 降級、`!resp.ok` 錯誤處理、Undo/Redo、雙語切換、非同步存檔啟動）、`blockEditor.html`/`blockEditorApp`（匯入 JSON、復原、`escHtml`、`uLightOff`、指標取消）、`wiki.html`（修正內文配方 ID、`64` 成就、`193`/`35` 敘述、去重 `215` 配方、完整 `11` 燃料卡、Boss 雙語與掉落連結、指令複製本地化）與 `tools/{serve,mapgen,sync_wiki_data,blockgen}.mjs`；(5) **重建與驗證**：重編 `src/customBlockDefs.js`（18 方塊／52 圖磚）並重打包 `wiki.html`（`384.9 KiB`）、`index.html`（`2162.9 KiB`）、`editor.html`（`655.7 KiB`）、`block-editor.html`（`151.6 KiB`）；新增 `tests/audit_v402_fixes.test.js`，通過 **263/263** 測試、靜態檢查（74 模組 `Cycles: []`、0 違規 import/export、`legacy/` 無異動、0 舊品牌字樣）與 5 頁瀏覽器實機 QA（`/?debug`、`/editor.html`、`/block-editor.html`、`/src/block-editor.html`、`/wiki.html` 皆 0 console/WebGL 錯誤）。 | 已完成，待使用者確認是否 commit/push |



