# Above the World｜穹頂之上

![Above the World Preview](docs/preview.png)

一款輕量級、零依賴的瀏覽器體素（Voxel）沙盒探索遊戲。支援繁體中文與英文介面，打包成單一離線 `index.html`，雙擊即可在任何支援 WebGL 2 的現代瀏覽器遊玩。

A lightweight, zero-dependency procedural voxel sandbox exploration game for the browser. Ships as a single self-contained offline `index.html` with bilingual UI (`zh-Hant` / `en`) and WebGL 2 rendering.

---

## 立即遊玩 / Play

- **線上遊玩（GitHub Pages）**：https://byakuyaneko0614.github.io/Above-the-World/
  > 於 GitHub Repo 啟用 **Settings → Pages → Deploy from branch `main` / `/ (root)`** 即可開放線上遊玩。
- **離線遊玩 / Offline**：下載或直接雙擊根目錄的 `index.html`（支援 Chrome / Edge / Firefox）。

---

## 功能亮點 / Features

- **地形生成 v4（`gen: 4`）**：世界高度 192、海平面 64，共 **21 種生態域**（14 種自然生態域＋星螢蕈林、玄武晶柱海灣、浮石風谷、琉璃鹽漠、沉沒古星城、緋紅竹海溫泉、琥珀巨樹冠層）、`12×12` 區域跨區塊地表遺跡與地下試煉迷宮地城、蜿蜒河流、深板岩層、平衡礦脈規模與深層拱形洞窟。
- **原創多維度架構（4 大探索界別）**：支援 **主世界（`overworld`）**、**雲穹浮界（`aetheris`，`0.55×` 微重力浮空群島＋雲海墜回主世界高空 `y=196`）**、**熾核地淵（`pyroclasm`，`0..127` 雙端基岩封頂熔洞＋高溫汽化清水＋切面小地圖）** 與 **星淵裂境（`astral_rift`，`0.68×` 微重力永恆極光深空）**，含異界鑰匙／星門／製圖星盤桌跨界傳送、專屬礦物（天穹秘銀／熾核炎鋼／星界耀石）與安全落點回程星門。
- **原創材質風格與四段 WebGL 2 光影**：**90 種方塊（ID `0..89`）**搭配 `8×14` Albedo／Emissive／Material 三通道程序圖集、3 套內建風格（青嵐水墨／星塵幾何／暖陶繪本）與 `.atw-pack.json`（相容舊版 `.horizon-pack.json`）匯入；支援 **Low／Medium／High（預設）／Ultra** 四段光影（16-bit 真體素天光＋RGB 彩色光照、方向性法線照明與 3×3 PCF 軟陰影、大氣 Sky Dome／雙月極光、無縫冰海與水深焦散／Fresnel 反光、細長火把與手持／同伴動態提燈照明、Bloom 泛光與 God Rays）以及四季天候（晴朗／山嵐／雨雪／雷暴／沙塵暴／星塵雨）。
- **高辨識度圖示、深度合成與共鳴自動化**：32×32 立體方塊與武器／工具／護甲／藥水專屬剪影＋懸停工具提示（`#itemTooltip`），獨立道具樹（`109` 項道具，ID `1000..1116`，含鑽石武器護甲階與鮮明區分的星鋼、擴充肉類與料理）、**138 組配方**（2×2／3×3 自由合成與 7 頁籤配方書＋背包拖曳平分/單顆擺放；煤礦與鑽石礦開採直落煤炭/鑽石、鐵金錠限窯爐冶煉）、5 大工藝工作站＋27 格儲物箱／告示牌／床鋪睡眠；重砂坍塌、節流流體（水遇熔岩生黑曜石）、3D 多面貼圖方塊掉落物／拋射物、地平線滑翔翼＋24 格鉤索與無線光束共鳴邏輯網路。
- **骨骼動物生態、敵對戰鬥與七大 Boss 戰**：`models.js`＋`ai.js` 3D A* 尋路驅動 **12 種具臉部與花紋細節之活體動物**（角鹿／雪狐／樹蛙／水豚／甲殼駝 18 格鞍袋／水母／巨鯨／天馬空中滑翔／熔岩行者等，支援餵食繁殖、馴獸哨笛 48m 召回與對應肉類掉落）、**11 種光照與維度敵對怪物**（調整夜間生成與移速節奏並防止海底卡住玩家）、弧形橫掃＋攻擊冷卻條（`#attackCharge`）＋跳躍暴擊＋`R` 鍵翻滾閃避＋星紋圓盾 70% 格擋反彈；並於各維度遺跡生成召喚星壇與 **7 位多階段機制 Boss**（古林樹心巨像、深海星盤巨獸、熾核鍛爐霸主、星穹織界者、雲穹風暴執政官、試煉晶王、黑曜熔岩巨像），附頂部 `#bossBar`、紅區預警與專屬配樂！
- **程序化文明聚落、NPC、任務與冒險同伴（Phase 20 / v2.2.0）**：`structures.js`＋`npc.js`＋`quests.js` 於主世界與雲穹浮界生成 **5 類文化聚落**（海岸木屋漁港、櫻花木構山社、沙漠商隊綠洲帳篷、浮界白色觀星塔、地底晶匠避風營地），配置夜間自動亮燈燈籠與核心保護；**7 種 NPC 角色**（工匠、鐵匠、製圖師、醫者、遷徙星象商、巡邏星衛與可招募 **冒險同伴**），具備白天工作／夜晚或雷暴遇敵返屋關門作息；支援雙語對話樹（`V` 鍵互動）、星晶幣交易與聚落聲望解鎖、最多追蹤 3 個進行中委託的任務誌（`J` 鍵）與小地圖 `!`/`?` 標記，以及同伴 4 種指令（跟隨／駐守／主動索敵／手持動態提燈）與穿裝面板。
- **HUD 維度／生態標示、小地圖與地標導航**：羅盤與效能面板即時顯示雙語生態域、`WebGL 2 · 運行中（單機）` 狀態或當前維度；右上角 128×128 即時俯視小地圖（`M` 隱藏／顯示；熾核地淵自動切面掃描內部熔洞）支援高程、坡度、24 格水深著色與聚落／任務／同伴標記；按 `B` 管理最多 32 個依維度標註的自訂顏色地標（自由創造可跨界傳送），隨 v2 存檔保留。
- **三模式與指令面板／生理生存**：支援自由創造（飛行 `F`/`Space`/`C`、6 分類搜尋物品目錄＋27 格創造整理空間）、生存探索（生命、飽食度、夾限 `0..100` 體溫計、護甲耐久損耗、氧氣、工具階級、3D 破壞裂紋、夜晚睡眠跳過與強化詞條）與旁觀模式（無碰撞 3D 飛行與滾輪調速）；按 `/` 或 `T` 開啟遊戲內指令面板。
- **存檔、音效與適應配樂**：localStorage＋IndexedDB 鏡像備援與 `v1→v2` / `bth.*→atw.*` 自動遷移、`.atw.json`（相容 `.horizon.json`）世界匯出入、WebAudio 即時合成音效與五聲音階適應配樂（含洞窟延遲混響）、觸控介面（`?touch=1`）與 1–4 執行緒 Web Worker 視錐優先串流。
- **WebRTC P2P 多人連線、獨立皮膚、碰撞與影子（Phase 21 / v3.0.0）**：`skins.js`＋`protocol.js`＋`net.js` 提供 GitHub Pages 雙軌免後端連線（**Track A 零伺服器邀請碼**＋可選 **Track B 6 碼邊緣信令**）、8 套預設＋自訂立體髮型／披風色票的 **獨立玩家皮膚**、玩家對玩家 **實體碰撞** 與防壓方塊檢核、**3D 太陽陰影投射＋全畫質接地接觸陰影**、100ms 插值、Chunk Delta 差異同步（節省 >98% 頻寬）、跨維度並行探索、團隊聊天與共享路標、頭頂名牌、小地圖隊友箭頭與房主治理指令（`/kick`、`/perm`、`/mute`）。

### English Summary

- **Terrain v4 (`gen: 4`)**: `192`-block height and `SEA = 64` across **21 biomes** (14 natural biomes + 7 original fantasy biomes including Luminescent Mycelia, Basalt Prism Coast, Wind-Carved Spires, Glass Salt Flats, Sunken Astrolabe Ruins, Crimson Bamboo Springs, and Amber Canopy), cross-chunk ruins & underground dungeons (`12×12` region grid) with procedural loot chests and balanced compact ore veins.
- **Multi-Dimension Architecture (4 Realms)**: **Overworld**, **Aetheris** (`0.55×` low-gravity sky archipelago where falling below `y < -16` drops back into Overworld sky), **Pyroclasm Core** (`0..127` bedrock-capped molten cavern that vaporizes placed water), and **Astral Rift** (`0.68×` aurora starlit void), linked via Dimension Gates, Gate Keys, and the Cartographer Astrolabe.
- **Stylized Texture Packs & Tiered WebGL 2 Shaders**: **90 blocks (`0..89`)** on an `8×14` Albedo/Emissive/Material atlas with 3 built-in styles (`16×16` / `32×32`) + `.atw-pack.json` (and legacy `.horizon-pack.json`) import, **16-bit RGB voxel lighting**, directional `dFdx/dFdy` sun shading + `3×3` PCF soft shadows (`High` default), Sky Dome, Twin Moons, Aurora, seamless ice borders, stylized water caustics, non-cubic slender torches with held dynamic lighting, Bloom & God Rays across a 4-season cycle.
- **High-Contrast Silhouettes, Deep Crafting & Resonance**: 32×32 isometric block & tool/gear icons with hover tooltips, **109 items** (`1000..1116`, including Diamond tier gear, distinct Star-Steel visuals, animal meats & expanded foods), **138 recipes** (2×2 & 3×3 drag-split/move crafting, 7-tab blueprint book, direct coal/diamond drops, kiln-only ingot smelting), 5 crafting stations, falling blocks, obsidian fluid chemistry, 3D textured mini-voxel pickups & projectiles, Horizon Glider + 24-block Grapple, and wireless beam Resonance networks.
- **Skeletal Animals, Hostile Combat & 7 Multi-Phase Bosses**: `models.js` + `ai.js` 3D A* pathfinding driving **12 detailed animals** (with eyes/facial features, meat drops, breeding, taming, 18-slot Camel pack, Skywing glide mount, MagmaStrider lava mount, 48m Beast Whistle recall), **11 paced voxel-light & dimension hostiles** (underwater anti-lock separation & seabed spawn protection), arc sweep + attack cooldown meter (`#attackCharge`) + jump crits + `KeyR` dodge roll + `HorizonShield` 70% block/reflect, Peaceful/Normal/Hardcore modes, and **7 multi-phase Bosses** with Boss Altar triggers, red telegraphs, `#bossBar`, and `boss_epic` music.
- **Cultural Settlements, NPCs, Quests & Companions (Phase 20 / v2.2.0)**: `structures.js` + `npc.js` + `quests.js` add **5 cultural settlements** with anti-floating foundations, night-auto-lit lanterns, and core protection; **7 NPC roles** (Builder, Blacksmith, Cartographer, Herbalist, Migrating Astrologer, Star Sentinel, and recruitable **Companion**) with daytime patrol and night/storm/threat door-closing shelter AI; bilingual dialogue trees (`V` to interact), Star Coin economy & reputation unlocks, 3-slot tracked Quest Log (`J`) with minimap `!`/`?` markers, and 4-stance Companion with dynamic lantern light and equippable gear.
- **Audio, Navigation & Zero-Dependency Build**: Procedural WebAudio SFX + adaptive pentatonic music with cave reverb, bilingual `zh-Hant`/`en` HUD (`WebGL 2 · Active (Local)` status), `128×128` dimension-aware minimap (`M`, cavern slice in Pyroclasm), dimension-tagged waypoints (`B`), Creative (6-tab searchable catalog + 27-slot storage) / Survival (armor durability wear + clamped `[0..100]` body temperature) / Spectator modes, `/` & `T` command panel, v2 IndexedDB-backed saves (`bth.* → atw.*` migration), touch UI, and a 1–4 worker pool bundled into a single offline `index.html`.
- **WebRTC P2P Multiplayer, Skins, Collision & Shadows (Phase 21 / v3.0.0)**: `skins.js` + `protocol.js` + `net.js` add zero-server Track A invite codes (`ATW1:`) and optional Track B 6-char signaling (`server/signaling-worker.js`, not bundled), 8 preset + fully customizable **independent player skins** (hairstyles, cloaks, colors), solid **player-to-player collision** & anti-overlap placement, **3D sun shadow casting + all-tier contact ground shadows**, 44-byte binary movement sync with 100 ms interpolation, >98% bandwidth-saving Chunk Delta sync, cross-dimension multiplayer isolation, in-game chat & shared waypoints, nameplates, teammate minimap arrows, and host governance (`/kick`, `/perm`, `/mute`, `/tp <player>`).

---

## 操作說明 / Controls

| 操作 / Action | 按鍵 / Input |
|---|---|
| 移動 / Move | `W A S D` |
| 環顧 / Look | 滑鼠 / Mouse |
| 跳躍 / 游泳 / 飛行上升 | `Space` |
| 奔跑 / 加速飛行 | `Shift` |
| 切換飛行 / 蹲伏與潛水 / 飛行下降 / 下馬 | `F` / `C` (`Left Ctrl`) |
| 翻滾閃避（短暫無敵幀） / Dodge Roll | `R` |
| 拋射晶能鉤索 / Fire Grapple | `G` |
| 方塊選擇 / 物品欄與合成 | `E` |
| 與 NPC／同伴互動 / Interact NPC | `V` |
| 委託任務誌 / Quest Log | `J` |
| 開啟指令面板 / Command Panel | `/` / `T` |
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
node --test "tests/*.test.js"        # 執行單元與快照測試
node tools/build.mjs      # 打包 src/ 與 src/worker.js → index.html
node tools/serve.mjs      # 啟動開發伺服器：
                          #   http://localhost:5173/（打包版）
                          #   http://localhost:5173/src/index.html（開發版）
```

> 加上 `?debug` 參數可開啟畫面右下角除錯資訊面板與 `window.atwDiagnostics()` API（保留 `window.horizonDiagnostics()` 相容別名）；加上 `?touch=1` 可在桌機測試觸控介面。

---

## 目錄結構 / Project Structure

```
index.html                     打包產物（直接離線遊玩，亦為 GitHub Pages 入口）
src/                           原始碼（ES modules）
  constants.js / blocks.js     版本、世界常數（192 高度／64 海平面）與 90 種方塊登錄表
  dimensions.js                原創 4 維度註冊與雲穹／熾核／星淵地形生成器
  items.js / crafting.js       獨立道具樹（109 項，1000..1116）、鑽石／星鋼裝備與 138 組配方書
  stations.js / blockEntities.js 五大工藝工作站、27 格儲物箱、召喚星壇與區塊實體儲存
  noise.js / worldgen.js       2D/3D 雜訊、21 種生態域、平衡礦脈、奇幻地景與出生點搜尋
  structures.js / loot.js      12×12／14×14 跨界遺跡、5 大文化聚落、Boss 競技場與戰利品表
  npc.js / quests.js           聚落 NPC 日夜作息、星晶幣交易、雙語對話樹、委託任務與冒險同伴
  world.js / save.js           多維度區塊容器、v2 存檔遷移（含聚落聲望／任務／同伴／Boss）
  pack.js / textures.js        3 套原創材質包、自訂匯入與 8×14 三通道程序圖集
  lighting.js / weather.js     16-bit 天光＋RGB 彩色光照與 7 種四季動態天候
  mesh.js / shaders.js / renderer.js 壓縮網格（含 CTM／床鋪／8 階裂紋）與 4 階 WebGL 2 光影管線
  physics.js / falling.js / fluid.js 掃掠碰撞、水中游泳與蹲伏、重力方塊與化學流體
  models.js / ai.js / combat.js / bosses.js 體素骨骼動畫、3D A* 尋路、閃避戰鬥與 7 大多階段 Boss
  entities.js / glider.js / resonance.js 12 動物／11 敵怪 MobSystem、3D 掉落物、滑翔翼與共鳴網路
  inventory.js / commands.js / hud.js / menu.js / input.js 物品欄拖放、指令引擎、UI 視窗與輸入控制模組
  audio.js / music.js          WebAudio 即時合成音效與五聲音階適應配樂引擎
  waypoints.js / minimap.js    地標管理計算與 128×128 俯視小地圖
  wildlife.js                  天空鳥群、海洋魚群與破壞／濺水粒子系統
  i18n.js / touch.js           雙語字典（zh-Hant / en）與觸控虛擬搖桿
  settings.js / worker.js / workerPool.js 設定夾限、Web Worker 與視錐串流池
  skins.js / protocol.js / net.js 獨立玩家皮膚、二進位同步協議與雙軌 WebRTC P2P 連線
  actions.js / state.js / game.js / main.js 玩家動作、狀態、主迴圈協調與入口
server/signaling-worker.js     選配 Track B 免費邊緣信令轉發器（不打包進 index.html）
tools/                         零依賴打包器（build.mjs）與開發伺服器（serve.mjs）
tests/                         node:test 單元與回歸測試
docs/                          預覽截圖（preview.png）
legacy/                        v0.1 原始版本（唯讀）
PLAN.md / AGENTS.md            開發路線圖與 AI 協作交接文件
```

詳細路線圖與開發紀錄請見 [PLAN.md](PLAN.md) 與 [CHANGELOG.md](CHANGELOG.md)。
