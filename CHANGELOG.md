# Changelog

## v4.0.1 — 修復 AI 方塊工坊與精雕自訂方塊多項渲染錯誤
- **頂點量化精度升級至 `POS_QUANT = 128`（`src/mesh.js`、`src/renderer.js`）**：
  - 將原本 `0.1` 格（`* 10`）之頂點量化改為 `POS_QUANT = 128`（`POS_SCALE = 1 / 128 = 0.0078125`，精確 IEEE-754 float32 且於 `y <= 255.99` 不溢位 `Int16Array`），徹底消除 **7 種自訂方塊共 25 個子盒被壓扁消失或 Z-fighting**（`GrandChandelier` 吊鏈/燭臂/燭盤、`Candelabra` 橫臂/蠟燭/燭焰、`AstralOrreryPedestal` 全數 5 環、`RoyalTapestry` 旗面/流蘇壓成 `dz=0`、`StoneGargoyle` 雙眼、`RoyalThrone` 徽章、`OrnateBookshelf` 飾條），並一併消除 `DragonBrazier` 炭床與金邊 Z-fighting 及區塊縫隙。
- **修正 `metal`／`woodgrain` 塗層洗白與 `pixelGrid` 透明裁切（`src/blockDsl.js`、`src/customBlockDefs.js`、`wiki.html`）**：
  - `woodgrain` 與 `metal` 圖層未指定 `ly.color` 時改為沿用 `baseRgb`（`[st.r, st.g, st.b]`），修正原本寫死 `[200, 200, 200]` 導致 9 種方塊褪色泛白的錯誤，重新編譯後 `IronPortcullis`（`[173,176,183] → [87,93,105]`）、`GrandChandelier` 鐵鏈（`[163,165,172] → [74,78,91]`）／金臂（`[218,207,168] → [238,200,96]`）、`DragonBrazier` 玄鐵身（`[182,163,122] → [128,109,72]`）／金邊（`[221,211,177] → [237,195,88]`）、`OrnateBookshelf` 胡桃木與多項金飾全面恢復深沉金屬與木質色澤。
  - `pixelGrid` 物件調色盤改以 `ly.opacity ?? 1` 作為混合權重，讓明確設定 `alpha: 0` 的像素正確鏤空。
- **修正精雕方塊非發光組件過亮與傾斜子盒未旋轉（`src/mesh.js`）**：
  - 移除 `shape === 'custom'` 寫死的 `bxLt = 0xffd8`（避免 `DragonBrazier` 鐵足在暗處強行發白光），改為僅替具 `bx.emit` 的發光子盒寫入自發光，其餘組件保留真實區塊天空光／方塊光 `cellLt`。
  - 新增 `rotateTiltXZ(dx, dz, dir)`，修正旋轉方向時 `bx.tilt` 偏移量未跟隨旋轉的問題（如 `StoneGargoyle` 展開雙翼）。
- **修正半透明花窗重影、低畫質波光誤套與手持／掉落半透明混合（`src/shaders.js`、`src/renderer.js`）**：
  - `mode == 3` 針對非流體／非星門之半透明固體方塊（`StainedGlass`、`Ice` 等）丟棄背面（`if (!isFluidOrPortal && !gl_FrontFacing) discard;`），徹底消除彩繪花窗前後雙面重疊造成的雙重窗欞重影與混濁發灰，並保留水／熔岩／溫泉／星門雙面顯示。
  - 低畫質 `low` 預設之水面波光改以 `if (isFluidOrPortal)` 保護；`mode == 3` 啟用 `uMaterialTex` 高光與微浮雕凹凸貼圖；`renderer.js` 於 `mode == 8` 貼圖掉落物與手持方塊期間啟用 `BLEND`（`SRC_ALPHA, ONE_MINUS_SRC_ALPHA`）並於著色器將 `mode == 8` 透明裁切閾值分離為 `t.a < 0.08`。
- **統一開關燈 `meta & 8` 與即時體素光照更新（`src/lighting.js`、`src/glider.js`、`src/actions.js`、`src/worker.js`）**：
  - 統一 `toggle_light` 熄滅旗標為 `meta & 8`（修正 `glider.js` 誤檢 `& 4`）；`blockEmission(id, meta)` 熄滅時回傳 `null`；切換燈火時 `actions.js` 與 `worker.js` 主動觸發 `updateLightAround()` 更新區塊光照。
- **同步 AI 方塊工坊預覽管線與圖示／物品模型面貼圖（`src/blockEditorApp.js`、`src/icons.js`、`src/itemModels.js`）**：
  - `blockEditorApp.js` 補齊真實視點 `uEye`、依 `render` 設定 `uAlphaCut`、半像素內縮 `suv` 與夾限高度取樣（防圖集鄰格溢色）、啟用背面剔除 `CULL_FACE`、半透明時關閉 `depthMask`，並改以編譯後 `CUSTOM_TILES_RGB` 顯示色票。
  - `icons.js` 與 `itemModels.js` 於 `bx.faceTile` 省略或為 `'all'` 時正確依面採用 `top`／`side`／`bottom` 獨立圖磚。
- **測試、建置與實機瀏覽器 QA**：
  - 更新 `tests/mesh.test.js`、`tests/v33_visuals_wiki.test.js`、`tests/regression_r1_r4.test.js`、`tests/survival.test.js`、`tests/visuals_r1.test.js` 對齊 `POS_QUANT`，並於 `tests/v40_block_editor_megastructures.test.js` 新增 `v4.0.1 custom block rendering integrity` 專項回歸測試（含 Metal/Woodgrain 保色、`pixelGrid` 鏤空、18 種自訂方塊 0 壓扁／不溢位、暗處鐵足不強制發光與熄滅隱藏火焰、`StoneGargoyle` 翼展旋轉與四階著色器）。
  - 重編 `src/customBlockDefs.js`、`wiki.html`、`block-editor.html`、`editor.html`、`index.html`；全套測試 **251/251 通過**（0 失敗）。
  - 實機瀏覽器 QA（`block-editor.html`、`editor.html`、`index.html?world=w_ai_myajv6xs_vas` 天穹萬神殿浮空巨城，`區塊 49/49 · 待建 0`）全數 **0 console / WebGL / favicon 錯誤**，於 `final_step_88.png` 確認 `DragonBrazier`、`StainedGlass`、`GrandChandelier`、`RoyalTapestry`、`OrnateBookshelf` 渲染清晰正確。

## v4.0.0 — 零 API 金鑰 AI 方塊工坊、18 種精雕自訂方塊與超巨型要塞／Boss 大教堂
- **零 API 金鑰 AI Agent 方塊編輯器與 DSL 編譯管線（`src/blockDsl.js`、`tools/blockgen.mjs`、`blocks/`、`src/customBlockDefs.js`、`block-editor.html`）**：
  - 全新純邏輯方塊 DSL 與驗證／編譯管線（`blocks/*.block.json` → `node tools/blockgen.mjs --build` → 零依賴 `src/customBlockDefs.js`），支援 **Antigravity／Codex／Claude Code** 等 AI Agent 直接編寫高精細 JSON 規格，完全不依賴內部 API Key。
  - 新增獨立單檔離線視覺化 **AI 方塊工坊**（`src/blockEditor.{html,css}`、`src/blockEditorApp.js`、`tools/build_block_editor.mjs` → `block-editor.html`，`146.9 KiB`，零 CDN／零 API 金鑰欄），內建 32×32 四通道 PBR 貼圖預覽、即時 3D 雕刻方盒檢視器（複用持久 VBO 避免即時編輯漏記憶體）、日夜切換、開關燈／閘門互動預覽與一鍵複製 AI Agent 提示詞。附完整規格文件 [`blocks/README.md`](blocks/README.md)。
- **18 種超精細自訂方塊（ID `104..121`，52 枚獨立 32×32 PBR 圖磚，`ATLAS_ROWS = 22`）**：
  - 涵蓋皇家建築石材、光學彩窗、雕塑家具、動態照明與互動機構：`GildedMarble (104)`、`CarvedRunestone (105)`、`ObsidianGildedBrick (106)`、`MossyTempleBrick (107)`、`MosaicFloor (108)`、`StainedGlass (109)`、`RunicArchTrim (110)`、`GildedPillar (111)`、`OrnateBookshelf (112)`、`RoyalCrimsonCarpet (113)`、`RoyalTapestry (114)`、`IronPortcullis (115)`、`GrandChandelier (116)`、`DragonBrazier (117)`、`Candelabra (118)`、`RoyalThrone (119)`、`StoneGargoyle (120)`、`AstralOrreryPedestal (121)`。
  - 完整串接 `constants.js`、`blocks.js`、`pack.js`、`mesh.js`、`textures.js`、`physics.js`（旋轉與閘門切換）、`audio.js`（新增金屬／織品材質音效）、`itemModels.js`、`icons.js`（64×64 多盒雕塑圖示）、`crafting.js`（全數具合成配方）、`i18n.js`（1:1 雙語）、`encyclopedia.js`、`enchanting.js`（`OrnateBookshelf` 附魔書架加成）、`glider.js`（`DragonBrazier` 熱氣流；**修復熄滅火盆仍產生上升氣流之 Bug**）、`game.js`、`hud.js`、`actions.js`。
- **超巨型要塞／Boss 大教堂與全 4 維度程序化 Boss 副本大幅擴建（`src/mapBlueprint.js`、`src/structures.js`、`src/mapPresets.js`、`src/world.js`、`src/editorApp.js`、`maps/`）**：
  - `src/mapBlueprint.js` 新增 4 個巨型建築指令（`cathedral_hall`、`fortress_keep`、`grand_staircase`、`courtyard_fountain`），擴充 `flatten` 夾限並修正旋轉 `meta`、室內掛毯方向與樓梯淨空高度；`World.editLimit` 提升至 `800,000`；地圖工坊提示詞同步 18 種自訂方塊與 4 種新指令，並新增 4 個巨型印章。
  - 全面擴大 `src/structures.js` 全 **6 座程序化 Boss 副本**（主世界：`abyssal_leviathan` 35×35 圓穹、`sylvan_heartwarden` 33×33 大教堂、`crystal_monarch` 29×29 拱頂大廳與南移地表階梯亭；異界：`aether_archon` 35×35 萬神殿浮島、`ignis_forge_lord`/`obsidian_colossus` 35×35 熔岩護城河堡壘、`astral_weaver` 35×35 星穹水晶大教堂），完整保留既有祭壇座標與異界寶箱上限。
  - `MAP_PRESETS` 擴充為 **21 張範本**（`scenic: 9`、`boss_dungeon: 7`、`dungeon: 5`），新增 **3 座超巨型建築**（`sovereign_crown_citadel` `105×46×115`、`infernal_sovereign_cathedral` `109×30×118`、`celestial_pantheon_megacitadel` `111×75×119`）並全面升級 9 座既有要塞／地下城範本；`maps/` 現共匯出 **15 組** `.atw-save.json` 與 `.blueprint.json` 並更新 [`maps/README.md`](maps/README.md)。
- **Wiki 圖示同步、Favicon 清理、測試與實機 QA**：
  - `tools/sync_wiki_data.mjs` 輸出方塊 `bt`／`a`／`bx` 幾何資訊，`wiki.html`（`382.2 KiB`）更新為 `v4.0.0`（`121` 方塊、`158` 道具、`279` 條目、`193` 配方、`35` 熔煉、`228` 配方書按鈕）、補齊 `◈ AI 方塊工坊` 入口、實作 `StainedGlass` 彩繪花窗與 `custom` 多盒雕塑方塊圖示。
  - 為 `src/index.html`、`src/editor.html`、`src/blockEditor.html` 與 `wiki.html` 加入內嵌 SVG favicon，消除 `/favicon.ico` 403/404 錯誤。
  - 重建 `block-editor.html`（`146.9 KiB`）、`editor.html`（`644.7 KiB`）、`index.html`（`2115.0 KiB`）；新增 `tests/v40_block_editor_megastructures.test.js` 並更新相關快照／數量測試，全套 **250/250** 通過（0 失敗）。
  - 實機瀏覽器 QA 全數通過：`block-editor.html`、`editor.html`、`index.html?world=w_ai_my9z7yq3_co0`、`index.html?debug`（`ready: true`、0 console/WebGL/favicon 錯誤）與 `wiki.html`（0 console/favicon 錯誤、`#109` 彩繪星穹花窗、`#119` 星冠王座、`#116` 宮廷星晶吊燈精雕圖示確認於 `final_step_57.png`）。

## v3.10.0 — 合成台配對修復、右鍵優先操作整合、HUD 精簡與音效／打擊感全面重製
- **修復合成台 3×3 居中配方無法產出、4+ 無序配方誤歸類隨身 2×2 與空框 UI（`src/crafting.js`、`src/hud.js`、`src/items.js`）**：
  - `src/crafting.js` 新增 `trimPattern()` 並在 `compileRecipe()` 預先計算裁邊後之 `matchPattern`（保留原 `pattern` 供 JEI／Wiki 居中顯示），修復 `nature_staff`（`森心自然法杖`，`[' H ', ' C ', ' S ']`）因 `trimGrid()` 裁為 `1×3` 而永遠無法通過 `matchPatternRows()` 比對的致命 Bug；`matchGrid()` 與 `autoFillGrid()` 改採 `matchPattern` 與尺寸回退，實測全配方 `autoFillGrid → matchGrid` 0 失敗。
  - 無序配方總槽數 `> 4` 時自動升級為 `station: 'artisan'`，一併修復 `pyro_key`、`astral_key`、`timer_relay`、`sound_sensor` 四組無法在隨身 2×2 合成的配方。
  - `src/hud.js` 僅在 `.station-box` 有內容時掛載（徹底消除 `手藝台` 3×3 網格上方多出的空圓角框）；配方書與 JEI `fillBtn.disabled` 改用 `inventoryWithCraftGrid()` 合併已擺放材料，避免誤判缺料；合成時觸發 `callbacks.onCraftSound?.()`。
- **滑鼠右鍵優先操作整合與底部提示列精簡（`src/actions.js`、`src/relics.js`、`src/input.js`、`src/game.js`、`src/hud.js`、`src/i18n.js`、`src/index.html`、`wiki.html`）**：
  - **統一右鍵語意（`placeBlock()` 優先序重整）**：手持 Boss 聖物（`1090..1097`）可直接右鍵施放主動技（`NatureStaff` 保留普通右鍵射翠綠晶彈回血、蹲下右鍵施放 `古林綻放`）；手持 `晶能鉤索 (1066)` 右鍵直接發射；**對準已放置的礦車／船／飛艇右鍵優先搭乘**（修正原本手持礦車／船時會重覆放置而非搭乘的衝突，潛行右鍵開貨艙）；對準空氣或非互動方塊手持護甲／飾品自動右鍵穿戴並交換。
  - **左鍵收回載具與單鍵下車下馬**：非騎乘狀態左鍵對準礦車／船／飛艇可直接收回並退回貨艙物資（滿格自動掉落）；按 `C` 優先下車／下馬（保留 `ShiftLeft` 控制飛艇下降、`F` 兼作飛行／搭乘切換快捷）。`RelicSystem.trigger` 支援指定 `opts.itemId`；手持滑翔翼（`1062`）亦可於空中按 `Space` 滑翔。
  - **精簡介面與即時準心提示**：底部 `.hints` 從 14 項熱鍵精簡為 6 項核心操作；新增 `getAimInteractionHint()` 顯示準心目標互動提示（搭乘／開貨艙／對話／騎乘／互動／下車下馬）；`updateRelicHud()` 於手持聖物時顯示 `[右鍵/X]`（英文 `[RMB/X]`）；更新 `src/i18n.js`（繁中／英文嚴格 1:1 對等）、`helpDialog`、`src/items.js` 聖物說明與 `wiki.html` 操作表／聖物標題；`src/index.html` 頁尾版號升至 `v3.10.0`。
- **WebAudio 壓縮器、層次音效重製與動作打擊感（`src/audio.js`、`src/entities.js`、`src/viewmodel.js`、`src/actions.js`、`src/game.js`、`src/hud.js`、`src/index.html`、`src/style.css`）**：
  - `AudioEngine` 主匯流排串接 `DynamicsCompressorNode`（防爆音削波），`emitNoise`/`emitTone` 新增平滑起音包絡（`attack`）、延遲（`delay`）、濾波型態（`filterType`）與音高微擾（`jitter`）；修復 `playUpdraftWhoosh()`／`playMonumentChime()` 誤判 `this.muted` 導致靜音無效的 Bug。重製 `playBreak`/`playPlace`/`playStep`/`playHit(crit, opts)`/`playHurt`/`playBlock`/`playRelicSkill`，並新增 `playMineTick`、`playSwing`、`playKill`、`playBowShoot`、`playMagicCast`、`playEat`、`playDrink`、`playEquip`、`playCraft`、`playBoard`、`playGrapple` 共 11 種專屬音效。
  - `MobSystem` 將瞬間水平瞬移擊退升級為具重力拋物線、指數阻尼與實心牆體防穿模的物理速度擊退（`kbVx`/`kbVy`/`kbVz`）；第一人稱視角 `viewmodel.js` 改用非對稱揮砍曲線並加入 `hitRecoil` 後座力（保留靜止姿態與剛體 `cz > 0.12`）。
  - 戰鬥與挖掘加入打擊頓幀（`hitStop`，期間暫停揮砍計時）、渲染層阻尼鏡頭微震與俯仰後座（不飄移準心，`reducedMotion` 下停用）、粒子火花爆發、每 `0.22s` 採礦碎屑音效與火花，以及 `#hitMarker`（一般／暴擊金／弱點青／擊殺紅）與 `#hurtFlash` 受傷紅暈。
- **測試與實機 QA（`tests/v310_craft_controls_feel.test.js`）**：新增 7 項專項測試驗證全配方往返配對、`nature_staff` 左中右欄匹配、4 組 5+ 材料升級 `artisan`、右鍵聖物／鉤索／礦車搭乘／左鍵收回／自動穿戴與準心提示、無頭／Mock `AudioContext` 音效與壓縮器、`MobSystem` 物理擊退防穿牆、以及 `viewmodel` 剛體與 `hitRecoil`。通過 **243/243** 項測試與實機瀏覽器 QA（`wiki.html` 0 JS 錯誤、612 圖片無破圖、操作表與聖物標籤正確；`index.html?debug` `ready: true`、0 JS/WebGL 錯誤、6 項精簡提示列、手藝台無空 `.station-box` 且中欄正確合成顯示 **`森心自然法杖`**，`final_step_62.png`）。

## v3.9.0 — 32×32 方塊貼圖、微浮雕光影、64×64 HD 圖示與 3D 武器／工具／裝備／聖物全面精雕
- **全部 119 枚方塊材質 32×32 無縫重繪（`src/textures.js`、`src/pack.js`）**：重寫 `paintTilePixel` 並導入週期性平滑雜訊（`tileNoise2`、`tileFbm2`）、平方距離優化零配置 `tileVoronoi2`、`sdSeg` 與內聯 `fastHash`（暖機 `119×32×32` 約 `305 ms`），徹底消除舊版重複格點與粗糙噪點：
  - 色相偏移明暗（暖光冷影／晶體冷青影）、自然有機 Voronoi 鵝卵石／礫石／深板岩、錯縫倒角木板與紅磚／黑曜磚、凹陷暗石槽多面晶簇礦石（鑽石／星晶／鐵／金／煤／硫鐵）、層疊樹葉與花瓣剪影、縱槽玄武柱與仙人掌，以及維持四邊 CTM 連紋透明框的玻璃（tile `12`）。
  - 精修 `horizon_ink` 與 `astral_poly` 色盤基礎色調，同時嚴格保留 `palette.length === 119`、三套材質包差異與精確鑽石／星鋼色票（`diamond`/`diamondGlint`/`starSteel`/`starSteelGold`）。
- **微浮雕法線著色、自然巨觀變化與 32×32 貼圖手持方塊（`src/shaders.js`、`src/viewmodel.js`、`src/renderer.js`、`src/game.js`）**：
  - `Medium`/`High`/`Ultra` 著色器啟用**圖磚夾限高度微浮雕凹凸法線**（讀取 `uMaterialTex.g` 並以 `tMin`/`tMax` 夾限防跨磚溢色、`reliefMul = clamp(1.0 + 0.55 * (bNdotL - NdotL), 0.72, 1.32)`）、天然地形磚世界座標**巨觀暖冷微變**（`isNaturalMacro` ±4%）與手持方塊近景補光（`heldFill`）。
  - 升級 `mode == 5` 3D 物件光照：融合近距棚燈主光（`studioKey`）、天空／地面半球色調（`hemiTint`）、金屬高光（`mSpec`）與輪廓邊光（`mRim`）。
  - `src/viewmodel.js` 新增 `buildTexturedHeldBlock()` 讓第一人稱手持立方體改以 **32×32 貼圖網格（`mode == 8`）** 繪製並修正 `camBasis`（`det = -1`）下的三角面繞序為朝外 CCW；手臂新增前臂明暗漸層與金邊袖口。
- **武器、工具、護甲與七大 Boss 聖物 3D 精雕重製（`src/itemModels.js`、`src/models.js`）**：實作 6 階材質色盤（`wood`、`stone`、`iron`、`diamond`、`star_steel`、`astral`），為劍／鎬／斧／鏟／鋤／長矛／法杖／反曲弓／圓盾／釣竿／四件套護甲／寶石／錠塊／鑰匙／藥水重塑 9–22 盒多層次立體模型，並替**全部 7 大 Boss 聖物（`1090, 1092..1097`）** 設計專屬立體雕塑；同步強化第三人稱手持附件。
- **遊戲內與 Wiki 2D 圖示全面升級為 64×64 HiDPI 漸層繪圖（`src/icons.js`、`src/style.css`、`wiki.html`）**：將圖示畫布由 `32×32` 升級為 `64×64`（`ctx.scale(2, 2)`）並把 `src/style.css` 12 處與 `wiki.html` 5 處 `image-rendering:pixelated` 改為 `image-rendering:auto`（僅在貼上等角方塊圖集表面時維持 `imageSmoothingEnabled = false`），全面加上金屬漸層、高光刃線、皮革纏帶、護甲飾條與 7 大 Boss 聖物發光專屬圖示。
- **測試與實機 QA（`tests/v39_visual_craftsmanship.test.js`、`tests/icons_perf.test.js`）**：新增 `v3.9.0` 專項測試驗證 119 枚 × 3 材質包像素合法性、雕塑方塊高度起伏、無縫邊界、玻璃 CTM、著色器微浮雕、6 階工具與 7 聖物獨立剪影、手持方塊朝外法線繞序與 64px 圖示設定，並同步更新 `icons_perf.test.js` 64×64 HiDPI 畫布 mock。重同步 `wiki.html`（`sync_wiki_data.mjs`）並重建 `editor.html` 與 `index.html`（`1950.2 KiB`）；全套 **236/236** 測試通過。實機瀏覽器 QA 確認 `index.html?debug` `ready: true`（0 JS / WebGL 著色器錯誤）、手持紅磚 3D 貼圖立方體與星鑽長劍正常朝外渲染、JEI 與 `wiki.html`（`612/612` 圖片完整載入、0 破圖）64×64 HD 圖示銳利平滑。

## v3.8.0 — 隨機程序化 Boss 副本建築群、首領牽制／防懸空物理修正與地圖工坊 18 張範本
- **全 4 維度程序化 Boss 副本取代露天祭壇（`src/structures.js`）**：改用 `drx/drz ∈ [-1..1]` 鄰區跨區塊無縫拼接與區塊擁有權 `chests.push` 防重複保護，將原本單塊露天召喚盤全面升級為封閉式多廳室副本（保留既有 `findNearestBossAltar` 座標與異界 `chestChunks <= 3` 不變量）：
  - **主世界（Overworld）**：**深海星盤神殿**（`abyssal_leviathan`，`19×19` 封閉圓穹海神殿、玻璃天窗、4 根可遮擋 `hydro_beam` 的玄武石柱、南向拱廊入口）、**古林心殿遺址**（`sylvan_heartwarden`，`19×19` 石木圍城聖殿、四角守望塔、中央採光天窗與南門樓）、**結晶地底試煉殿**（`crystal_monarch`，`y=18` 之 `17×17×9` 寶座大廳、東西側翼工坊／附魔室與直通地表的階梯豎井入口）。
  - **三大異界維度**：**雲穹風暴神殿**（`aether_archon`，錐底浮島、四方拱門柱廊、四角風塔與南向天橋門樓）、**黑曜熔爐堡壘**（`obsidian_colossus`/`ignis_forge_lord`，`21×21` 熔岩護城河堡壘、四角火盆塔樓與四角 `HotSpring` 冷卻池，`y=50..64 ≤ 126`）、**星穹織界聖殿**（`astral_weaver`，八角水晶玻璃圓頂、南向入口玄關與 3 座漂浮共鳴錨點塔）。
- **修復 Boss 無限仇恨距離、穿牆與懸空追擊（`src/bosses.js`）**：新增 `BOSS_LEASH_RADIUS = 42`、`BOSS_RESET_RADIUS = 72`、`BOSS_RESET_DELAY = 5.0`、`BOSS_GRAVITY = 22`、`BOSS_STEP_HEIGHT = 1.6` 及 `isBossChunkLoaded`/`findBossGroundY`/`isBossBlockedAt`/`resetActiveBossAltar`。
  - 脫戰（`>40m` 或離巢 `>42m`）立即取消紅區預警、停止追擊、返回巢穴並緩慢回血（`8%/s`）；玩家逃離 `>72m`、脫戰滿 `5.0s` 或切換維度立即重置星壇並收起首領（同時保留 `<5s` 折返再戰與 `>40m` 隱藏血條遲滯）。
  - `tryMoveHorizontal()` 限制於巢穴牽制半徑內並加入未載入區塊停步、實心牆體碰撞滑行與懸崖禁踏；`applyVerticalPhysics()` 對地面首領施加真實重力與踏階高度、水生首領限制垂直水域範圍、飛行首領平滑夾限懸停。
  - `checkAltarProximity()` 由單純球距 `22m` 收緊為「水平 `<=16m` 且垂直 `<=8m`」，避免地表路過誤喚醒地底首領。
- **AI 地圖工坊新增 6 張跨維度副本／建築／景觀範本（`12 → 18`，涵蓋全部 7 位首領）（`src/mapPresets.js`、`maps/`、`src/editor.html`、`src/editorApp.js`）**：新增 **翡翠藤心神廟**（`overworld`，`boss_dungeon`，`sylvan_heartwarden`，147,423 格）、**日冕金字塔王陵**（`overworld`，`dungeon`，174,499 格）、**霜紗冰川堡壘**（`overworld`，`scenic`，116,790 格）、**雲穹浮空風車聚落**（`aetheris`，`scenic`，49,073 格）、**熾核熔岩礦軌樞紐**（`pyroclasm`，`dungeon`，149,212 格，`y=43..70 ≤ 126`）、**星淵浮空鏡花苑**（`astral_rift`，`scenic`，46,673 格）。全數 6 張已匯出至 `maps/*.{blueprint,atw-save}.json`（現共 12 張匯出地圖）並更新 [`maps/README.md`](maps/README.md)；工坊篩選列自動同步總數（`全部 (18)`）。重新打包 `editor.html`（`523.0 KiB`）與 `index.html`（`1856.3 KiB`）。
- **測試與實機 QA（`tests/bosses.test.js`、`tests/v37_map_editor.test.js`、`tests/worldgen.test.js`）**：新增 `v3.8` 首領物理與牽制重置單元測試（重力落地、牆體阻擋、懸崖停步、脫戰回巢回血／逾時重置、`>72m` 立即重置、切換維度重置與垂直星壇 `dy > 8` 阻擋）；更新 `v37_map_editor.test.js`（18 張範本／9 景觀／5 Boss／4 無 Boss／7 位首領全覆蓋／12 份匯出存檔）及 `worldgen.test.js` 區塊 `(0,0)` 快照（`horizon-08` `35f94bd7→127d8eb7`、`abc` `f3f8b6a2→b37a1349`，反映區域 `(-1,-1)` 擴建之封閉式 Boss 副本外牆，出生點皆距 `(-8,-8)` 達 `90.5m–125.0m`）。全套 **228/228** 測試通過；實機瀏覽器 QA 確認 `editor.html`（0 JS/WebGL 錯誤、分類篩選 `18 / 5 / 4 / 9` 與 4 張新範本載入）與 `index.html?debug`（`ready: true`、`loaded: 81`、`workerActive: true`、0 JS/WebGL 錯誤）。

## v3.7.1 — 6 座大型地下城與要塞（4 座 Boss＋2 座無 Boss）、首領祭壇 DSL 與地圖工坊強化
- **藍圖編譯器地下城／首領擴充與修正（`src/mapBlueprint.js`）**：新增 `VALID_BOSS_IDS`（全部 7 位首領）、`defaultBossForDim()`、`putBossAltar()` 與 4 個高階建築指令（`boss_altar`、`dungeon_room`、`corridor`、`gatehouse`），並於 `portal_plaza` `center: 'altar'` 串接真實 `B.BossAltar`＋`blockEntities`。新增頂層欄位 `starterKit`（最多 36 格生存背包）與 `starterArmor`（6 槽裝備與飾品）、保留 `spawn`/`worldDifficulty`/`starterKit`/`starterArmor` 於編譯藍圖，並於 `stats` 輸出 `bossCount`／`bossIds`；更新 `buildAiSystemPrompt()` 完整文件化。同步修復 `num(v, fallback)` 零值 falsy 問題（解決 `x2: 0`／`z2: 0`／`archHeight: 0`／`pierDepth: 0`／`clearH: 0` 偏移）、`island` 選填 `clearH` 防程序地形穿模、`buildBossAltar` 全圓環清障、`buildDungeonRoom` 門軸柱列避讓與 `starterKit`/`starterArmor` 解包 `resolveItem().id`。
- **12 張預設範本與 6 座大型地下城・要塞（`src/mapPresets.js`、`maps/`）**：修正既有 4 處非正式戰利品鍵名（`HorizonGlider`/`WoodenFishingRod`/`GoldenBread`/`StarfruitCake`）與 `astral_sanctum` 改用 `center: 'monument'`，既有 6 張標記為 `category: 'scenic'`，並新增 **6 座大型地下城／要塞**（全數透過 `node tools/mapgen.mjs` 匯出可玩存檔與藍圖至 `maps/`，並附雙語 [`maps/README.md`](maps/README.md)）：
  - **4 座 Boss 討伐地圖**（皆配顯式安全出生點 `46m–89m` > `22m` 喚醒半徑、`starterArmor` 與 `starterKit`）：**結晶深淵地下城**（`overworld`，34,588 格，雙王 `crystal_monarch`＋`abyssal_leviathan`）、**黑曜熔爐雙王要塞**（`pyroclasm`，149,791 格，嚴格 `y=42..72 ≤ 126`，雙王 `obsidian_colossus`＋`ignis_forge_lord` 附四角 `HotSpring` 冷卻池）、**天穹雷暴競技場**（`aetheris`，63,911 格，`aether_archon`）、**星淵織夢者之城**（`astral_rift`，59,463 格，`astral_weaver`）。
  - **2 座純探索無 Boss 地圖**（`bossCount === 0`）：**鐵冠王朝巨型石堡**（`overworld`，164,729 格，護城河／門樓／四角塔／雙層主堡／軍營／庭園）與 **幽谷迴響地下古城**（`overworld`，29,388 格，市集大廳／礦車大道／沉水釣魚蓄水池／溫泉工坊／星碑書庫）。
- **AI 地圖工坊 UI 強化（`src/editor.html`、`src/editor.css`、`src/editorApp.js`、`editor.html`）**：範本分頁新增分類篩選鈕（`全部 (12)`／`景觀聚落`／`👑 Boss 地下城`／`🛡 無 Boss 要塞`）與 `👑 N Boss`／`🛡 無 Boss` 徽章；3D WebGL 2 預覽於首領祭壇上方繪製緋紅紫光柱信標、2D 切片繪製緋紅菱形與中文名稱標記；診斷列顯示 `👑 首領 N`；新增 4 個一鍵元件印章、2D 首領工具（快捷鍵 `K`）與 `#bossTypeSelect`（7 位首領，≤22m 自動警告）並更新 DSL 快速參考。重新打包 `editor.html`（`489.3 KiB`）、`wiki.html` 與 `index.html`（`1837.9 KiB`）。
- **測試與實機 QA（`tests/v37_map_editor.test.js`）**：擴充驗證全部 12 張範本 0 警告與 `World.fromSave` roundtrip、新 DSL 指令（含 `corridor` `x2: 0` 與 `island` `clearH`）、`starterKit`/`starterArmor` 數值 ID 解包、4 座 Boss 地圖安全出生點與 `BossManager.checkAltarProximity()` 真實喚醒、2 座無 Boss 地圖 `bossCount === 0` 及全部 6 個 `maps/*.atw-save.json` 反序列化。全套 **227/227** 測試通過；實機瀏覽器 QA 確認 `editor.html` 0 console/page 錯誤、分類篩選（12 / 4 / 2）、雙王 3D 信標與 2D 菱形、無 Boss 石堡、以及一鍵開啟 `結晶深淵地下城` 並於 `XYZ 0.0 / 39.0 / 46.0` 完整載入生存背包裝備與 0 JS/WebGL 錯誤。

## v3.7.0 — AI 地圖工坊與藍圖編輯器（`editor.html`、藍圖 DSL、6 大範本、離線/零金鑰/API AI 建圖與 CLI）
- **純邏輯藍圖 DSL 編譯器（`src/mapBlueprint.js`）**：零 DOM 模組，將簡潔高階建築 JSON（`above-the-world-blueprint` v1）編譯為完整 Above the World v2 存檔（經 `save.validate()` 驗證）。支援容錯 JSON 擷取（自動處理 Markdown 程式碼區塊、註解、尾隨逗號）、別名／中文／調色盤 `$alias` 方塊解析、**22+ 種參數化地形與建築指令**（`flatten`、`island`、`hill`、`pond`/`moat`、`path`、`box`、`cylinder`、`dome`/`sphere`、`pyramid`/`cone`、`bridge`/`arch`、`house`、`pagoda`、`tower`、`castle_wall`、`staircase`、`portal_plaza`、`tree` 9 樹種、`grove`、`scatter`、`rail_line`、`chest`、`sign`、`waypoint`、`set`/`line`/`blocks`）、可巢狀對稱與陣列變換（`mirror`/`repeat`/`radial`，含樓梯／門／火把 `meta` 同步旋轉與鏡射）、基岩邊界安全夾限（`y>=1`、`pyroclasm<=126`）、真實 `BlockEntityStore` 寶箱戰利品與告示牌文字、自動計算安全重生點與保留手動編修的 `manualEdits`。
- **6 張大師級預設範本與離線智慧生成（`src/mapPresets.js`）**：內建 **雲穹櫻花天空城**（21,902 格）、**星象古港與燈塔城鎮**（84,349 格）、**熾核黑曜鍛造要塞**（109,057 格）、**星淵雙環觀星聖殿**（25,771 格）、**東方緋櫻溫泉山社**（68,883 格）、**失落星城迷宮試煉**（62,580 格），並提供零聯網、支援繁中／英文關鍵字的 `composeBlueprintFromPrompt()` 離線建築師。
- **獨立單檔離線 AI 地圖工坊（`src/editor.html`、`src/editor.css`、`src/editorApp.js`、`tools/build_editor.mjs` → `editor.html`）**：打包為單一離線檔（433.1 KiB，零外部 CDN），內建 WebGL 2 剔面體素 3D 預覽（含自動 2D 等角降級、旋轉／平移／縮放／等角俯瞰正面視角與即時 Y 軸剖面滑桿）、2D 切片手動編輯器（畫筆／橡皮／填充／吸管／設重生點／加地標、底層殘影、Undo/Redo）、三種 AI 工作流（**零金鑰複製提示詞＋貼上 JSON**、**離線智慧生成**、**選填直連 Gemini / OpenAI / Ollama API**）、方塊調色盤與 10 種建築元件一鍵加入、雙語切換與 **一鍵匯入並遊玩**（共用儲存直寫並開啟 `index.html?world=<id>`）。
- **主遊戲與 CLI 支援（`src/world.js`、`src/menu.js`、`src/game.js`、`src/index.html`、`src/style.css`、`src/i18n.js`、`wiki.html`、`tools/mapgen.mjs`）**：提高 `World.editLimit` 預設至 `400,000` 並於 `World.fromSave()` 動態保留編輯額度；支援 `?world=<id>` 載入至主畫面背景預覽而不觸發 Pointer Lock 拒絶；主畫面與百科新增 `AI 地圖工坊` 入口按鈕；新增零依賴 CLI 工具 `tools/mapgen.mjs`（`--list`／`--preset`／`--prompt`／`--blueprint`／`--out`／`--export-blueprint`／`--schema`）。
- **測試與實機 QA（`tests/v37_map_editor.test.js`）**：通過 **224/224** 項測試（全數 6 張範本與 22+ 指令通過 `World.fromSave` roundtrip、`editor.html` 零 CDN 驗證與 CLI 測試）；實機瀏覽器 QA 確認 WebGL 2 預覽、範本切換、離線生成、2D 繪製、一鍵匯入開窗均 0 JS/WebGL 錯誤，並即時修復 `.canvas-wrap canvas[hidden]{display:none}` 導致 2D／3D 畫布垂直堆疊的排版問題。

## v3.6.0 — 三大異界維度大翻新（9 大子生態、動態現象、星碑祝福、2 座新聚落、6 種新生物與 3 項專屬奇遇）
- **9 大異界子生態與地形充實（`src/dimensions.js`、`src/hud.js`、`src/i18n.js`）**：新增 `dimensionBiomeAt(dimId, wx, wz, baseSeed)` 劃分 **雲穹浮界**（雲穹翠原／風蝕浮石尖塔／古星雲穹遺跡）、**熾核地淵**（熾核玄武荒原／緋紅地熱綠洲含溫泉與緋紅竹海／炎曜熔岩要塞與高架熔岩渠）、**星淵裂境**（星淵螢蕈林／虛空晶簇針塔／觀星古儀台地，並生成天然星光水池供垂釣星淵錦鯉）；羅盤與地點 HUD 即時顯示「維度 · 子生態」，`BIOMES` 雙語表擴充至 **30** 項並維持 1:1 `zh-Hant`/`en` 鍵值對等；嚴格保留 Aetheris `y=0` 無基岩、Pyroclasm `y=0`/`y=127` 雙端基岩封頂不變量。
- **星界紀念碑互動祝福與異界動態現象（`src/dimPhenomena.js`、`src/blocks.js`、`src/audio.js`、`src/actions.js`、`src/game.js`）**：新增零 DOM 模組 `src/dimPhenomena.js`，將 `StarMonument`（ID `86`）升級為可互動 `station: 'monument'`（右鍵共鳴依維度賦予專屬祝福增益、回血／降溫與 XP；首次共鳴贈送獎勵並提示最近地標座標，冷卻 180 秒，搭螺旋粒子與專屬和弦音效）。實作 `DimensionPhenomenaSystem` 驅動三界常駐氛圍微粒（各 36 顆環繞飄浮粒子）、滑翔加速**雲穹風環**、8 秒週期預警／噴發的**地熱岩漿噴泉**（升力＋生存灼燒）及**星淵雙螺旋重力流**，搭配 `playUpdraftWhoosh()` 與 `playMonumentChime()` 音效。
- **高頻無箱地標、2 座異界聚落、委託與跨界 `/locate`（`src/structures.js`、`src/npc.js`、`src/quests.js`、`src/commands.js`）**：每 `6×6` 區塊新增 9 種無寶箱高頻奇觀（維持 `chestChunks <= 3` 平衡不變量）；`SETTLEMENT_CULTURES` 擴充至 **7** 類，新增 **熾核鍛匠據點（`pyro_foundry`）**（溫泉井與鍛造煙囪）及 **星淵觀星隱修院（`astral_enclave`）**（晶柱迴廊與星碑），保留主世界 5 類文化與 `>=384m` 出生點排除不變；新增 5 項異界特色交易與 3 項委託（`q_aether_blossoms`、`q_pyro_foundry_ore`、`q_astral_hunt`）；`/locate structure` 與 `/locate settlement` 支援全部 4 個維度。
- **6 種異界新生物與專屬環境飛靈（`src/models.js`、`src/entities.js`、`src/wildlife.js`）**：新增 `cloud_deer`、`zephyr_sprite`、`ember_salamander`、`cinder_wraith`、`nebula_jelly`、`prism_stalker` 共 6 種生物（`MOB_DEFS` 擴充至 **29** 種），補齊高空浮島與岩漿環境安全生成（`#findAirSpawnPos`、`allowLava`），並讓 `WildlifeManager` 於三大異界天空常駐主題氛圍飛靈（含 `pyroclasm`，主世界鳥群嚴格保留 `BIRD_MIN_Y..BIRD_MAX_Y`）。
- **3 項異界專屬世界奇遇（`src/events.js`）**：`WORLD_EVENT_IDS` 擴充至 **6** 項，新增 **天穹極風潮（`aether_gale`）**（滑翔升力加成＋掉落秘銀／星花）、**熾核炎雨潮（`pyro_eruption`）**（經驗 +45%＋掉落炎鋼／琥珀）與 **星淵萬象匯聚（`astral_convergence`）**（經驗 +60%、附魔 -30%、遺物極速冷卻＋耀石掉落），並附各自 3D 天象特效。
- **百科、測試與實機 QA（`src/encyclopedia.js`、`wiki.html`、`src/index.html`、`tests/v36_dimensions_overhaul.test.js`）**：更新 `BLOCK_DOCS[86]`、`MOB_NAMES`（+6）、`src/index.html` 與 `wiki.html`（`v3.6.0`、擴充第 08 章 `#ch-dims`）；新增 `tests/v36_dimensions_overhaul.test.js` 並同步更新既有數量斷言（`build.test.js`、`i18n.test.js`、`phase20_npc_quests.test.js`、`structures_music.test.js`、`v32_systems.test.js`、`visuals_r1.test.js`）。`node tools/sync_wiki_data.mjs && node tools/build.mjs && node --test "tests/*.test.js"` 通過 **218/218** 項測試；實機瀏覽器 QA 驗證三大異界羅盤子生態、`/locate`、`/event` 橫幅、0 WebGL / JS 錯誤（另記一項既有無圖標 `/favicon.ico` 404），`wiki.html#ch-dims` 612/612 圖片正常載入，並修正 `data-zh`/`data-en` 誤放 HTML 標籤導致字面顯示 `<strong>`/`<code>` 的問題且對齊聚落與奇遇名稱。

## v3.5.0 — 四維度擬真夢幻天空、釣魚迷你遊戲與深海魚鑑、64 項循序引導成就
- **四維度晨昏與夜空全面重製（`src/shaders.js`、`src/renderer.js`）**：`buildSkyShaders()` 新增 `uDimId`、`uWorldTime` 與 `uRainMist`（保留 `uAurora`），重繪立體星場與流星、銀河帶、卷雲層、雙月環形山與極光簾幕，並於 `DIM_SKY_STOPS` / `skyState(time, dimId)` 為四大維度打造獨立天空穹頂——主世界晨曦／晝藍／晚霞／銀河星空、穹頂浮島（`Aetheris`）虹彩幻日與天穹拱弧／蛋白石雲層、熾焰深淵（`Pyroclasm`）熔岩穹蓋與餘燼、星穹裂隙（`Astral Rift`）雙色星雲／行星光環／鑽石星海。
- **互動式釣魚迷你遊戲與深海生態收藏（`src/fishing.js`、`src/items.js`、`src/crafting.js`、`src/stations.js`、`src/itemModels.js`、`src/icons.js`、`src/audio.js`、`src/actions.js`、`src/input.js`、`src/game.js`、`src/hud.js`）**：
  - 新增零 DOM 純邏輯模組 `src/fishing.js`，涵蓋四大維度生態域（含溫泉與熔岩禁釣保護）的 **16 種生態魚種**（含月光水母、星海鸚鵡螺、珊瑚海馬等深海稀有種）、沉沒寶藏掉落表（`SUNKEN_TREASURES`）、浮標與釣線 3D 幾何渲染、`cast`/`onReelTap`/`startDemo`/`step`/`getHudState`/`buildGeometry` 狀態機。
  - 擴充道具 ID `1144..1165`（全圖鑑達 **261** 項：103 方塊＋158 道具），包含旅人木釣竿、星輝深海釣竿、星螢誘餌、14 種魚獲實體（可於熔煉窯烤製成 `CookedFish`）、沉沒珍珠、古海雙耳甕（可開啟獲得寶藏）、王冠碎片、星海豪華海鮮盤與潮汐呼喚護符（`TidecallerCharm`：深海探索者 +1 與水下呼吸被動）。補齊 7 條合成配方、3D 體素模型、32×32 圖示、拋竿／上鉤／捕獲音效、`#fishingHud` 拉線小遊戲介面與 `#codexDialog`「深海魚鑑」分頁。
- **64 項循序引導成就系統（`src/codex.js`、`src/hud.js`、`src/i18n.js`、`src/style.css`、`src/actions.js`、`src/game.js`）**：保留全部 36 項舊成就 ID 向下相容存檔，擴充為 **8 大分類 × 8 項 = 64 項成就**（啟程／採掘／探索／垂釣／工藝／農耕／戰鬥／科技），每項標註 **階段 1–4**（`stage`）與中英文引導提示（`hint`/`enHint`）；新增 `fishSpecies`／`fishBestCm` 紀錄、15 項統計計數器、自動記錄木頭／礦石／工作台／種植／路標／床鋪／滑翔／附魔詞綴／熔煉／同伴／JEI 查詢，以及 `getNextRecommended(limit = 3)` 推薦下一步目標列。
- **圖鑑與 Wiki 同步更新（`src/encyclopedia.js`、`tools/sync_wiki_data.mjs`、`wiki.html`）**：補齊 9 組釣魚連動配對與魚獲／寶藏 `loot` 來源；`tools/sync_wiki_data.mjs` 同步輸出 `stage`／提示、`fishSpecies`（16）與 `sunkenTreasures`；`wiki.html` 升級至 **v3.5.0**（**261** 項圖鑑、**209** 條配方、**16** 種魚類、**64** 項成就），新增釣魚迷你遊戲 SVG 流程圖、`#fishSpeciesCards`、四維度新天空卡片（修正簡體字 `银河`→`銀河`）、成就階段徽章與 `💡` 引導提示及對應圖示渲染器。
- **測試、建置與實機驗證（`tests/v35_sky_fishing_ach.test.js`、`tests/build.test.js` 等）**：新增 `tests/v35_sky_fishing_ach.test.js` 並同步更新舊有數量斷言；`node tools/sync_wiki_data.mjs && node tools/build.mjs && node --test "tests/*.test.js"` 通過 **213/213** 項測試（66 個模組、0 循環引用）。瀏覽器實機驗證 0 JS / WebGL 著色器錯誤（主世界晨曦與夜空、穹頂浮島、星穹裂隙、`#codexDialog` 推薦目標與 8 分類 64 成就／16 種深海魚鑑，以及 `wiki.html` 612 張圖片/圖示全數正常渲染）；註：無頭瀏覽器沙盒不支援 `page.evaluate`，故 `#fishingHud` 拉線中覆蓋層以 DOM 存在與單元測試驗證，未另外擷取主動收線互動截圖。

## v3.4.0 — 遊戲內 JEI 配方與用途查詢系統（支援 R／U／A／Backspace 連續追查）
- **共用純邏輯圖鑑與關聯核心（`src/encyclopedia.js`、`tools/sync_wiki_data.mjs`）**：抽出全部 103 種方塊與 136 項道具（共 239 項）的雙語具體用途（`BLOCK_DOCS`）、23 種生物名稱對照（`MOB_NAMES`）、寶箱戰利品（`LOOT_SOURCES`）、跨系統連動（`SYNERGY_PAIRS`）與完整雙向關聯圖 `buildRelationGraph()` 成為零 DOM 共用模組，同時提供 `getEntryGuide()`（自動對熔煉窯重複單料配方去重）、`classifyEntry()` 與 `searchEncyclopediaEntries()`；`tools/sync_wiki_data.mjs` 改為直接重用該模組，消除資料重複維護。
- **遊戲內 JEI 雙欄查詢視窗與連續追查（`src/hud.js`、`src/index.html`、`src/style.css`、`src/i18n.js`）**：
  - 在背包、NPC 商店、同伴與圖鑑中將滑鼠停於任何方塊／道具上，按 **`R`** 查看合成配方與用途（總覽）、**`U`** 直開用途分頁、**`A`** 加入／取消收藏清單（`localStorage` 持久化），並可於 JEI 視窗內對任何成品、材料、窯爐原料或系統關聯列再次按 **`R`／`U`** 無限追查、`Backspace` 或 `←`/`→` 瀏覽歷史、`Ctrl+F` 聚焦搜尋、`Esc` 關閉返回背包而不誤關背包；野外遊玩中亦可按 **`U`／`I`** 直接查詢準心目標方塊或手持物品（保留 **`R`** 翻滾閃避）。
  - 內建右側 239 項圖鑑瀏覽列（即時搜尋名稱／用途／`#ID`、7 大分類篩選、收藏清單區）、2×2 / 3×3 視覺配方格、生存模式材料持有數量提示與兼容工作站一鍵 **`＋ 填入`** 合成格、風箱熔煉窯卡片、可點擊快速合成條，以及創造模式專屬 **`＋ 拿取 1 組`** 按鈕。
  - 更新 `src/icons.js` 工具提示支援顯示完整方塊用途說明與 JEI 快捷提示（`R 查配方／用途 · U 查用途 · A 收藏`），並於背包標題列新增 `圖鑑 (R/U)` 按鈕、操作指南補齊快捷鍵說明與頁尾版本更新為 `v3.4.0`。
- **測試與實機驗證（`tests/v34_jei.test.js`、`tests/build.test.js`）**：新增 `tests/v34_jei.test.js` 驗證全 239 項中英文用途與分類、`Log → Planks → Stick → Torch → FlareOrb` 與 `DiamondOre → Diamond → DiamondSword / EnchantTable` 連續追查、熔煉重複去重、搜尋篩選與 `#jeiDialog` 堆疊按鍵順序；全套 **208/208** 測試通過，打包 `index.html` 成功。瀏覽器實機驗證 `?debug` 與 `/src/index.html?debug` 均 0 JS / WebGL 錯誤，完整實測 `R` 開窗與追查、`U` 切用途、`A` 收藏、`Backspace` 返回、`火把` 搜尋篩選與 `Esc` 關閉不影響底層背包，並檢視截圖 `final_step_40.png` 確認排版清晰無裁切。

## v3.3.1 — 方塊與道具全圖鑑（239 項用途說明＋雙向系統關聯網路）
- **雙向關聯資料引擎（`tools/sync_wiki_data.mjs`）**：補齊全部 103 種方塊雙語用途說明（`BLOCK_DOCS`）、23 種生物名稱對照（`MOB_NAMES`）、寶箱戰利品來源（`LOOT_SOURCES`）與跨系統連動配對（`SYNERGY_PAIRS`）；直接從遊戲原始模組抽出並壓縮建立涵蓋全部 239 項條目的雙向關聯圖 `WIKI_DATA.rels`（`craftIn`、`usedIn` 含 `anyLog`/`anyLeaf` 展開、`smeltFrom`/`smeltTo`、`fuelSec`、`breaksInto`/`minedFrom` 含額外掉落、`crop` 四季農耕循環、`mobDrops`/`tames`、`bossDrops`/`relicSkill`、`affixes`、`tradesBuy`/`tradesSell`、`loot`、`links`），並補齊方塊硬度／掉落／透光與道具抗寒／抗熱／狀態 buff 屬性。
- **第 04 章全圖鑑與雙向詳情視窗（`wiki.html`）**：新增 `#ch-encyclopedia`（239 項方塊與道具卡片、10 大分類篩選、即時搜尋與載入更多）及 `#jumpEncycBtn`；新增 `<dialog id="entryModal">` 詳情視窗，分區呈現「如何取得」、「可用來合成・熔煉・強化」與「系統與其他物品關聯」，點擊任何關聯標籤即可於視窗內無限跳轉並以 `← 返回` 回溯瀏覽歷史，同時支援從配方書成品標題與反查橫幅一鍵打開詳情。
- **實機 QA 修正與雙語細節優化（`wiki.html`）**：修復 13 條 `st: 'kiln'` 合成配方（如 `diamond_cut`）因缺乏 `inId`/`time` 導致渲染空白格與 `#undefined ×1 · undefineds` 的問題，改為以 `r.st === 'kiln' && r.inId` 區分並支援單材料窯爐合成顯示；縮短 `#encycSearch` 佔位文字避免截斷、修正 `1 recipe` 英文單複數文法，並補齊英雄區標籤、側欄統計與三個搜尋框的中英文切換。
- **測試與驗證（`tests/v33_visuals_wiki.test.js`）**：擴充驗證全部 239 項條目的中英文用途非空、`WIKI_DATA.rels` 完整覆蓋、關鍵雙向關聯（鑽石礦↔星淵鑽石↔裝備/附魔詞條、火把↔照明晶球、櫻花原木 `anyLog` 與木炭、耕地↔作物循環、古林之心、野花馴服與種子額外掉落、星晶幣 NPC 交易）、`#ch-encyclopedia`/`#entryModal` DOM 與 `r.st === 'kiln' && r.inId` 回歸檢查；全套 **204/204** 測試通過，瀏覽器實機驗證 0 JS 錯誤且 `final_step_38.png` 確認顯示無誤。

## v3.3.0 — 全圖解互動百科、插牆火把、3D 掉落與手持視角重製、36 項分類成就
- **Minecraft 式牆面斜插火把（`physics.js`、`mesh.js`、`actions.js`、`entities.js`、`game.js`、`i18n.js`）**：以 8-bit `meta` 編碼地面（`0`）與四向實心牆面（`1..4`），透過 `pushTiltedBox` 產生緊貼牆面且呈約 22° 傾角的雙段火把網格（保留地面火把完全相容）；新增 `resolveTorchMeta`/`isTorchSupported`/`blockHighlightBox`，禁止懸空放置、敲掉支撐方塊時自動彈出火把掉落物，投擲照明晶球同樣依命中面斜插牆面，並提供貼合火把的準星線框。
- **共用 3D 體素物品／非立方體方塊模型與第一人稱視角重製（`itemModels.js`、`entities.js`、`viewmodel.js`）**：新增共用純邏輯模組 `src/itemModels.js`，為鑽石／寶石、錠材、長劍、十字鎬、斧、鏟、鋤、矛、法杖、弓箭、盾牌、護甲、藥水瓶、食物、鑰匙、金幣、載具、礦車、遺物及 `B.Torch`/`B.Lantern`/`B.Rail`/`B.WildFlower` 等非立方體方塊建立多盒立體剪影，同步用於地面 3D 掉落物與第一人稱手持模型；重寫 `viewmodel.js` 採單一剛體樞軸變換（解決揮擊時刀刃/手柄分離）、修正 `skin.skinTone` 讀取、補上手持非空方塊與裝備時的右手臂與袖口、並將原本浮空的巨大紫色附魔方塊改為貼合武器邊緣的細緻微光帶。
- **成就系統擴充至 36 項與進度條介面（`codex.js`、`hud.js`、`actions.js`、`game.js`、`style.css`、`i18n.js`）**：保留原有 16 項成就 ID 向下相容舊存檔，新增 6 大分類（探索冒險／採掘建築／戰鬥討伐／鍛造附魔／農耕料理／科技聚落）共 36 項成就、`dimensions` 與 9 項新統計計數器，並串接放置方塊、插火把、合成、釀造、交易、委託、馴服、礦車、維度與奇遇事件；`#codexDialog` 加入總進度與 XP 統計條、分類篩選鈕與每張卡片的即時進度條。
- **完全圖解離線百科與視覺合成配方書（`tools/sync_wiki_data.mjs`、`wiki.html`）**：新增零依賴同步腳本直接從原始模組抽出 103 種方塊、136 項道具、167 條合成／釀造配方、21 條熔煉公式與燃料、7 種共鳴詞條、36 項成就、4 大慶典、7 大首領與 27 條指令注入 `wiki.html`；內建 32×32 Canvas 圖示渲染器（快取零延遲）、可點擊反查材料的 Minecraft 式 2×2 / 3×3 視覺合成格、新手五分鐘圖解步驟、插牆火把／生存生理／五階裝備／5×5 附魔書架／農耕循環／共鳴自動門與礦車流水線／四大維度／多人 Track A & B 等 SVG 藍圖與實機預覽圖。
- **測試、建置與實機 QA**：更新 3 個硬編碼數量測試並新增 [`tests/v33_visuals_wiki.test.js`](tests/v33_visuals_wiki.test.js)（5 項新測試），全套 **203/203** 測試通過，修正 `wiki.html` 首領鍵名 `ignis_forge_lord` 與標題選單頁尾版本號（`v3.3.0`）。實機瀏覽器驗證 `index.html`（手持星鑽長劍、星淵鑽石、琥珀火把與地面 3D 鑽石掉落物）與 `wiki.html`（504 張圖片/圖示全數載入無破圖、3×3 視覺合成格與木棍反查篩選、7 大首領與 36 項成就分類篩選）均 0 JS 錯誤。

## v3.2.1 — 全面品質審查與效能／穩定性／安全性優化
- **玩法邏輯與防資料遺失（`inventory.js`、`blocks.js`、`physics.js`、`crafting.js`、`enchanting.js`、`codex.js`、`resonance.js`、`bosses.js`、`events.js`、`entities.js`、`rails.js`、`wildlife.js`、`npc.js`、`actions.js`）**：保留附魔與詞綴（背包拖曳、礦車與漏斗轉移），修補漏斗卡料與窯爐吞裝；修正青金石配方改用煤炭、附魔台支援青金石與晶碎片混用；修正季節慶典過濾與 `CodexSystem.fromJSON()` 清空；修正 `TimerRelay` 上緣鎖存、`PressurePlate` 維度過濾、`WarpPad` 摔落重置、Boss AoE 判定高度與重置、跨維度清理與完整世界重置流程；修正 NPC 開門冷卻與遠距裁剪。
- **渲染、模擬與 HUD 效能優化（`storage.js`、`fluid.js`、`world.js`、`lighting.js`、`worker.js`、`workerPool.js`、`farming.js`、`mesh.js`、`minimap.js`、`renderer.js`、`shaders.js`、`hud.js`、`game.js`）**：加入 `OPACITY_LUT`/`EMIT_LUT`、環狀 BFS 佇列與垂直天光衰減；流體佇列改為 O(1) 頭指標；Worker 實作 144 跨維度 LRU 與閒置快路徑；農耕與小地圖改用逐區塊 `changeRev` 快取與節流（`canRenderNow`）；`mesh.js` 八鄰快取與惰性水深計算；`renderer.js` 改用 `bufferSubData` 與獨立 viewmodel/decal VAO，並修正 `billboardQuad` 計算；`shaders.js` 剪枝無效陰影/水體/泡沫取樣並固定植物根部風搖；`hud.js` 以 `WeakMap`/`WeakSet` 修復工具提示監聽器洩漏、名牌改用 `Map`+`translate3d`，並全面加入 dirty-check 減少 DOM 重繪。
- **UI、無障礙、i18n、Wiki 與打包安全（`style.css`、`menu.js`、`input.js`、`i18n.js`、`textures.js`、`tools/build.mjs`、`wiki.html`）**：修正 `#bossBar`/`#eventBanner`/`#compass`/`#notice`/`#questTracker`/`#touchUi` 重疊並去重 `.saddlebag-grid`、擴充 `#hud.hud-min`；修復 `#mpHostTrackA` 重複呼叫導致踢除既有連線並雙語化多人按鈕；`input.js` 補上 `pagehide` 自動存檔與對話框/快捷鍵保護；`i18n.js` 對齊操作說明與 `星塵精華`／`Starlight Dust`；`tools/build.mjs` 跳脫 `</style`；`wiki.html` 跳脫 `c.cmd`/`h.title` 使 `<...>` 參數正確顯示，並更正金穗麥田季節加成（秋季 `+65%`）。
- **儲存與多人聯機安全加固（`storage.js`、`protocol.js`、`net.js`、`server/signaling-worker.js`）**：儲存層讀刪分離並以 `deletedIds` 防止已刪世界從 IndexedDB 復活；`protocol.js` 拒絕 NaN/Infinity 座標並禁止非房主覆蓋或放置基岩；`net.js` 阻擋重複 `HELLO`、對 `PLAYER_STATE` 做有限值/32-bit 環回序號/維度/模式檢查、房主未載入區塊拒絕時省略 `prevB` 以免客端誤清空氣、禁言阻擋路標分享、客端淨化聊天/路標、可靠傳送客端維度切換、實作 `onChunkUnloaded`、`kickPeer` 同步移除後延遲關線、35s 幽靈連線逾時清理，並於 `exportJoinedWorldSave` 補齊 v3.1/v3.2 欄位；`server/signaling-worker.js`（82 行）新增 `X-Host-Token` 鑑權、房間上限 200、SDP 長度上限與僅鑑權請求續命 TTL。
- **回歸測試與驗證**：新增 [`tests/audit_fixes.test.js`](tests/audit_fixes.test.js)（12 項測試），全套 **198/198** 測試通過、`node tools/build.mjs` 產出 `index.html`（`1522.5 KiB`），實機瀏覽器驗證打包版 `?debug`、開發版 `/src/index.html?debug` 與 `wiki.html` 均正常運作且 0 JS/WebGL 錯誤。

## v3.2.0 — 地下礦車自動化、進階共鳴邏輯、限時奇遇事件、指令擴充與分頁式教學百科（wiki.html）
- **地下礦車軌道與自動化搬運系統（`rails.js`、`blocks.js`、`items.js`、`mesh.js`、`hud.js`）**：新增 `B.Rail`、`B.PoweredRail`、`B.HopperChute` 與 `Minecart`／`CargoMinecart`（18 格貨艙）。支援直線、轉角、斜坡、動力加速／斷電煞車、按 `F` 搭乘及漏斗自動在儲物箱／熔煉窯／貨運礦車之間裝卸物資（併修復存檔寫入）。
- **紅石／共鳴邏輯進階元件（`resonance.js`、`actions.js`）**：新增 `B.PressurePlate`（玩家/生物/礦車觸發）、`B.TimerRelay`（右鍵切換 `1s / 2s / 4s / 8s` 延遲）、`B.SoundSensor`（8.5 格內腳步/挖掘/放置/礦車觸發）與 `B.PistonDoor`（通電自動開啟之重型閘門）；修正 `resonance.js` 區塊快取掃描改用 `NODE_BLOCKS.has(b)` 完整支援所有新元件。
- **限時奇遇天氣事件（`events.js`、`hud.js`、`game.js`）**：新增「星墜流星雨（每 12 秒掉落星塵/青金/鑽石）」、「極光星潮（+50% XP、-25% 附魔門檻、遺物冷卻加速）」與「綠洲黑市商隊（空投高階附魔書、星晶幣與樣式捲軸）」，搭配 `#eventBanner` 倒數橫幅與 3D 天空視覺特效。
- **指令擴充至 27 條（`commands.js`）**：新增 `/enchant`、`/xp`、`/effect`、`/fill`（支援 `~` 與上限 4096 安全保護）、`/clear`、`/event`、`/spawnvehicle`、`/fly`、`/home` 與 `/codex`（皆含 Tab 自動補全與雙語說明）。
- **獨立分頁式遊戲教學百科（`wiki.html`）**：離線單檔、零外部 CDN、支援繁中／英文即時切換與搜尋；採側邊欄 8 大獨立章節（新手六階段可勾選目標路線圖、操作與模式、工藝附魔、農耕釀造、共鳴礦車 schematics、四大維度與奇遇、七大首領與遺物攻略、多人聯機與一鍵複製指令大全），並於主選單與操作指南加入快速連結。
- **順手修復兩處潛在問題**：修復 `src/game.js` `nowSec` 宣告順序導致的 TDZ `ReferenceError`，以及 `src/menu.js` `writeCurrentWorld()` 補寫 `xp`、`xpLevel`、`codex`、`vehicles` 與 `rails` 存檔欄位。

## v3.1.0 — Boss 血條範圍修正與六大玩法系統大擴充
- **修正 Boss 血條距離隱藏（`bosses.js`、`game.js`）**：離開 Boss 超過 `40` 格後自動隱藏頂部血條（遲滯區間 `28–40` 格防邊界閃爍），重新接近 `28` 格內再次顯示。
- **農耕畜牧與進階烹飪釀造（`farming.js`、`blocks.js`、`items.js`、`crafting.js`、`stations.js`）**：新增耕地與 4 種季節作物（金穗麥田、星光果藤、螢光茶叢、寒霜雪蓮）、木/鐵鋤頭、灌溉水壺、飼料與動物擠乳採集，以及金穗軟麵包、星光鮮乳蛋糕、急掘螢光茶、雪蓮恆溫靈露、疾風/力量/再生藥水。
- **Minecraft 式多層級附魔台與鐵砧（`enchanting.js`、`hud.js`、`combat.js`、`items.js`）**：新增星紋附魔台（`B.EnchantTable`）、青金星晶、經驗等級條 `#xpBar`、書櫃共鳴（0–15）、12 種多層級附魔（鋒利/火焰附加/掠奪/力量/效率/時運/耐久/經驗修補/保護/摔落緩衝/深海探索者/荊棘）與雙格鐵砧合併強化。
- **七大 Boss 傳奇遺物主動技（`relics.js`）**：按 `X` 施放古林綻放、幽海突進、熾核爆轟、星穹折躍、御風旋嵐、稜鏡護盾與黑曜震碎（含 `#relicSkillHud` 冷卻顯示與 3D 爆發特效）。
- **可建造載具與空艇航海（`vehicles.js`）**：新增木質遠航帆船（9 格貨艙／水上浮航）與共鳴浮空飛艇（18 格貨艙／3D 飛行），支援 `F` 登乘／下船、蹲伏右鍵開貨艙與存檔持久化。
- **第一人稱 3D 手持裝備與 3D 地標光柱信標（`viewmodel.js`、`renderer.js`）**：主畫面右下角顯示獨立深度清除的 3D 手臂／方塊／武器／附魔光暈與揮擊挖掘動畫，並於世界顯示衝天彩色地標光柱與 `B.WaypointBeacon` 方塊（`H` 鍵切換）。
- **探索圖鑑、16 項成就里程碑與 4 大季節慶典（`codex.js`、`hud.js`）**：按 `K` 開啟 `#codexDialog` 查看生態域／方塊／生物／Boss 蒐集進度、16 項 XP 成就與春櫻星燈祭／蔚海揚帆節／金穗豐收祭／極光冬至典四大世界慶典（附飄升天燈與真實加成）。

## v3.0.1 — Q 鍵遠距丟物、可放大拖曳世界地圖、常駐 Boss 血條與七大 Boss 專屬攻擊特效
- **Minecraft 式 Q 鍵丟棄物品與遠距拋擲（`entities.js`、`actions.js`、`input.js`、`hud.js`、`audio.js`）**：
  - 新增 `Q` 丟棄 1 個手持物品、`Ctrl+Q` 丟棄整組（支援背包游標持物狀態），搭配防穿牆檢查與輕脆拋出音效（`playDrop`）。
  - 實作 `EntitySystem.throwDrop`：初速 `5.6`、上揚弧度與 `1.65s` 拾取冷卻（一般破壞方塊仍維持 `0.65s`），落點距離約 `4.2–4.8` 格，不會丟出去立刻被磁吸回來。
- **可放大／縮放／拖曳世界地圖與右上角多段小地圖（`minimap.js`、`hud.js`、`input.js`、`index.html`、`style.css`）**：
  - 按 `M`（或直接點擊右上角小地圖）開啟互動式放大地圖 `#mapDialog`：支援 6 段縮放（`48m–256m`）、滑鼠拖曳平移、滾輪縮放、游標座標預覽、區塊格線、四方位標記與地標／隊友／同伴／聚落／Boss 標籤與圖例。
  - 按 `Z` 可循環切換右上角小地圖模式：`標準 64m` → `放大 128m` → `廣域 192m` → `隱藏`。
- **常駐 Boss 血條與七大 Boss 14 種專屬 3D 攻擊特效（`bosses.js`、`wildlife.js`、`audio.js`、`hud.js`）**：
  - 進入 Boss 交戰範圍（`28` 格）或對 Boss 造成傷害後，血條與元素主題色條會持續常駐顯示於畫面上方（含精確血量數字與招式名稱預警），直到擊殺 Boss 或玩家死亡（死亡後自動重置召喚星壇，可再次挑戰）。
  - 為 7 大 Boss 設計 **14 種完全不重複的專屬招式**（每隻 2 招），包含專屬元素蓄力預警、3D 釋放幾何動畫（如深海高壓水光柱遇石柱截斷、天穹鋸齒落雷、黑曜裂谷推進、灼星隕石墜擊、星軌墜槍、晶脈穿刺、稜鏡折射新星等）、獨立粒子噴發（`spawnBurst`）與差異化 WebAudio 音效。

## v3.0.0 (Phase 21) — WebRTC P2P 多人連線、獨立角色皮膚、玩家碰撞與雙層影子
- **獨立玩家皮膚與造型工作坊（`skins.js`、`models.js`、`menu.js`、`settings.js`）**：
  - 內建 8 套原創風格預設造型（青嵐旅人、星象學者、熾核工匠、櫻林遊俠、深海潛行者、雲穹翼手、琥珀德魯伊、黑曜騎士）、6 種立體髮型頭飾與 5 種披風背飾（圍巾、披風、背包、摺疊滑翔翼）、8 項色票自訂與即時預覽畫布；多人連線時透過網路即時同步每位玩家專屬外觀。
- **玩家對玩家實體碰撞（`physics.js`、`actions.js`）**：
  - 實作掃掠軸向玩家 AABB 碰撞箱（水平阻擋、踩頭站立、蹲伏縮減高度、旁觀者無視碰撞）、重疊防卡牆推離機制（`resolvePlayerOverlap`），並由本地與房主端同步禁止將實心方塊放置在任何玩家身上。
- **玩家 3D 太陽陰影與全等級接地接觸陰影（`shaders.js`、`renderer.js`、`net.js`）**：
  - `High`／`Ultra` 模式將本地與遠端玩家的實際骨骼皮膚幾何寫入 `2048×2048` 太陽陰影深度貼圖並讓遠端玩家接收環境陰影；全 4 階光影與室內皆新增 `mode == 9` 接地柔和接觸圓盤陰影（隨地面碰撞盒與跳躍高度自動衰減）。
- **GitHub Pages 雙軌 WebRTC P2P 多人連線（`protocol.js`、`net.js`、`world.js`、`server/signaling-worker.js`）**：
  - 實作 44-byte 二進位 `PLAYER_STATE` 20Hz 移動同步、100ms 快照插值緩衝、節省 >98% 頻寬的 Chunk Delta 差異同步、房主權威驗證與客端自動回滾、AOI 與跨維度並行探索隔離、Track A 零伺服器邀請碼（`ATW1:`）＋可選 Track B 6 碼邊緣信令（`<100` 行獨立 Worker，不打包進 `index.html`）、聊天／地標分享／頭頂名牌／小地圖彩色隊友箭頭、房主治理指令（`/kick`、`/perm`、`/mute`、`/tp <player>`）與客端離線世界副本匯出。

## v2.2.1 — 擬真海洋光學與 2048px 硬體 PCF 柔影升級
- **硬體 PCF 柔和陰影與樹冠光影（`renderer.js`、`shaders.js`、`textures.js`）**：
  - 將太陽陰影貼圖解析度升級至 `2048×2048`（緊湊 `half=44` 視錐與 texel snapping），改採 WebGL 2 `sampler2DShadow` + `LINEAR` + `COMPARE_REF_TO_TEXTURE` 搭配法線偏移世界投影及 IGN 旋轉 16-tap Poisson 圓盤取樣，消除鋸齒與方格陰影邊緣；並新增專用 `1×1` `dummyShadowTex` 確保 `sampler2DShadow` 綁定安全。
  - 重繪樹葉為雙八度有機葉簇雜訊並降低陰影通道樹葉透空門檻（`alpha < 0.12`），消除樹影碎斑馬賽克；雲層貼圖啟用 `LINEAR` 柔化濾波，並新增樹葉逆光透射與自然 ACES 色調曲線。
- **擬真海面光學與水體著色（`shaders.js`）**：
  - 以多向浪湧＋3-octave FBM 法線（隨距離衰減防遠距摩爾紋）、Beer-Lambert 水深吸收漸變、Schlick Fresnel 天空倒影、太陽／月亮雙層鏡面閃爍、波峰次表面散射、僅限岸邊的有機碎浪泡沬與雙重脊紋水下焦散全面取代原本棋盤狀水面波紋。

## v2.2.0 (Phase 20 + 20-Item Visual, Gameplay & Balance Overhaul)
- **Phase 20 文明聚落、NPC、委託與冒險同伴（`structures.js`、`npc.js`、`quests.js`、`minimap.js`）**：
  - 新增主世界與雲穹浮界 **5 類文化聚落**（海岸木屋漁港、櫻花木構山社、沙漠商隊綠洲帳篷、浮界白色觀星塔、地底晶匠避風營地），具防浮空地基填補、核心結構保護、夜間自動亮燈（不污染玩家 `world.edits`）與原點 384m 出生點排除。
  - 新增 `npc.js`（建築工匠、鍛爐鐵匠、製圖星象師、草藥醫者、定期遷徙之流浪星象商、巡邏護衛「星衛守望者」與可招募冒險同伴），具備日間工作／夜晚或雷暴／遇敵返屋穿門並關上木門（同步 Web Worker `meta`）的作息 AI，以及防負數／防溢位／防滿格吞裝的交易與裝備修補驗證。
  - 新增 `quests.js`（雙語分支對話樹、`StarCoin` 星晶幣＋聚落聲望解鎖、最多追蹤 3 個委託的任務誌 `KeyJ` 與右上角折疊追蹤器、採集／遺跡與生態探索／菁英討伐／商隊護送四類任務，`Minimap` 自動顯示 `!`/`?`/目標與同伴標記）。
  - 新增可招募冒險同伴面板（`KeyV` 互動）：支援跟隨／駐守／主動索敵／手持動態提燈 4 指令切換，以及武器／護甲／提燈槽位與 9 格同伴背包。
- **渲染、視覺與介面修正（R1）**：
  - 為 9 組體素骨骼與全部 23 種動物／怪物模型補上雙眼、瞳孔、口鼻與種族特徵幾何，並修復水母核心遮蔽、水豚口鼻重疊與多處共面 Z-fighting。
  - 實作 `mode == 8` 多面貼圖 3D 方塊掉落物並修正非預設材質包的重複著色；分離冰塊與水體／溫泉網格剔除邏輯、消除跨區塊邊界垂直簾幕與鄰區塊光照／Worker 同步延遲，並修正 5 處 GLSL ES 300 反向 `smoothstep`。
  - 強化鑽石（`#48f8ff` 稜晶青）與星鋼（`#3c5ea8` 深鈷＋`#ffd86b` 金飾）視覺辨識度；將 HUD 狀態明確改為 `WebGL 2 · 運行中（單機）`／`Active (Local)`；重繪 1280×720 版新版雙欄主畫面截圖 `docs/preview.png`（並修正 `<h1>` 垂直溢位裁切）與更新 `README.md`。
- **採集、合成、平衡與機制修正（R2–R3）**：
  - 新增細長雙段「火把」與手持／同伴動態提燈著色器即時光源；煤礦與鑽石礦開採改為直接掉落煤炭與鑽石；嚴格鎖定鐵礦／金礦／異界礦石與煉金鍋配方不可在 2×2/3×3 合成格繞過熔煉窯。
  - 補齊鑽石劍與鑽石四件套護甲（`1098..1102`）；生存受擊正確扣減穿戴護甲耐久度（`dur`/`maxDur`）並於歸零損壞提示；創造模式獨立 6 分類搜尋物品目錄＋27 格 `creativeStorage` 與 9 格快捷欄整理（不干擾生存背包）。
  - 重新校準緊湊礦脈尺寸與分帶密度；全面平衡 5 階武器傷害、4 階護甲、23 種生物血量與夜間敵怪移速／生成節奏；新增 Minecraft 式攻擊冷卻條（`#attackCharge`）、修復遠程彈道實際傷害與 `BossManager` 階段轉換效果；禁止陸地敵怪生成於深海並防止水中重疊卡死玩家；新增禽肉／駝肉／蛙腿等動物掉落肉類與燉湯／塔派／烤串料理（`1103..1116`）；將體溫計嚴格夾限於 `[0, 100]` 並於 `<10` / `>90` 觸發環境傷害。

## v2.1.0 (Phase 19, M4–M6) — 維度充實、骨骼動物生態、戰鬥與七大階梯式 Boss 戰
- **異界維度充實與寶箱合理化（M4）**：新增方塊 ID `85..89`（`BossAltar`、`StarMonument`、`SkyBlossom`、`ObsidianBrick`、`AstralCrystalBlock`）擴充至 `8×14` 三通道圖集；以 `14×14` 區域網格結構（天穹聖殿、風主競技場、熾核鍛造聖殿、黑曜鍛庫、星淵樞紐神殿與 3 座漂浮錨塔）取代高頻隨機寶箱（密度降低約 `85–90%`），並充實雲穹星花草甸、飛瀑晶洞、熔岩拱橋、溫泉壁龕與星螢菌毯島。
- **統一骨骼引擎、動物馴服騎乘與敵對戰鬥（M4–M5）**：實作 `models.js`（9 組體素骨骼樹與右手正交矩陣單幀批次幾何）、`ai.js`（3D 網格 A* 尋路避熔岩／仙人掌／深淵＋群聚轉向＋攻擊前搖）、`entities.js` `MobSystem`（12 種馴服／繁殖／騎乘動物、甲殼駝 18 格鞍袋、天馬滑翔、熔岩行者踏漿、馴獸哨笛 48m 召回、11 種依體素光照生成敵怪，與每區塊上限 8 隻持久化存檔）、`combat.js`（`Peaceful`/`Normal`/`Hardcore` 世界難度、弧形掃擊、跳躍暴擊、`KeyR` 閃避無敵幀與 `HorizonShield` 70% 格擋反彈）。
- **七大階梯式多階段 Boss 戰與遺跡祭壇（M6）**：新增傳奇遺物與武器 ID `1090..1097`（含「森心自然法杖」）與 `bosses.js` `BossManager`，實作 **古林樹心巨像、深海星盤巨獸、熾核鍛爐霸主、星穹織界者（3 階段重力脈衝＋3 座滑翔鉤索破盾錨塔）、雲穹風暴執政官、試煉晶王、黑曜熔岩巨像**；支援接近召喚星壇自動覺醒、右鍵星壇再戰、紅區預警幾何、頂部 `#bossBar`、`boss_epic` 適應配樂與 `defeatedBosses` v2 存檔持久化。

## Phase 18.5 (M1–M3) — 《Above the World》專案更名、體驗修復、三模式／指令面板與主選單重製
- **體驗修復與物理升級（M1）**：改進水中三點取樣游泳與岸邊一格跳躍（`physics.js`）、精確掃掠軸向 AABB 碰撞／對角滑牆／`C` 鍵蹲伏防墜保護、8 階 3D 方塊破壞裂紋覆蓋（`mode == 7`）與加粗準心進度環、6 面 3D 迷你方塊掉落物與 `0.65s` 拾取冷卻、以及床鋪網格／碰撞箱與夜晚休息淡入推進天數並同步清除清晨風暴（`forceClearMorning`）。
- **物品欄拖曳、三模式與指令面板（M2）**：實作 `#cursorItem` 浮動游標拖曳平分／單顆放置（`inventory.js`／`hud.js`）、開放「旁觀模式（`spectator`）」無碰撞 3D 飛行與暫停頁模式切換、新增純邏輯 `commands.js` 與 `/`／`T` 遊戲內指令面板（含歷史紀錄與 Tab 補全），以及頁面載入隨機種子碼（`generateRandomSeed()`）。
- **《Above the World》更名與主畫面重製（M3）**：將專案正式更名為 **Above the World｜穹頂之上**（`package.json`、`atw.*`／`atw_db`、`above-the-world-save`／`-pack`、`__ATW_WORKER_SRC__`、`window.atwDiagnostics`），支援舊版 `bth.*`／`bth_db`／`beyond-the-horizon-*` 無損自動遷移；並重製雙欄工作室主選單介面、自訂 SVG 星象徽章與全套線性圖示，支援桌面與行動端響應式版面。

## v2.0.1 — 全面品質加固、光影／合成／奇幻生態重整與架構整理（Units 1–6）
- **P0 資料安全與關鍵修復（Unit 1）**：修補 Node 22 測試腳本、`low` 光影階級保留、輸入框不觸發 `E`/`B` 關閉視窗、跨維度安全重生點、床鋪晝夜區分、背包滿格防吞道具（溢出掉落地面）、破壞儲物箱／窯爐噴裝、遺跡寶箱防重複生成、`lighting.js` 局部 BFS 環狀佇列與負座標光照及 `mesh.js` 懸空島底面渲染。
- **光影、陰影、水體與天氣升級（Unit 2）**：修復水平樹葉風搖破洞，強化太陽陰影光源空間對齊（texel snapping）與 `cullFace(BACK)+POLYGON_OFFSET_FILL`，加入雙面法線翻轉、夜視／平滑火光混色、與天空對齊之大氣霧效、精確水中焦散、Ultra HDR `RGBA16F` 後處理、真正洞窟暗化、衝突邊框精準標記與新增 `wind_spires`/`glass_salt_flats` 天候及室內防穿雨。
- **生態系視覺重整與遺跡地城升級（Unit 3）**：新增 `AetherGrass` 側面圖磚並調和三套材質包色盤；重繪無棋盤框天然岩石與立體縱槽 `BasaltHex`、去圓點溫泉水、海晶菱格紋、緋紅漆竹、蜜蠟琥珀塊與紫藍菌毯；重塑鹽晶尖塔鹽池、玄武階梯海岸、石岸溫泉池、錐尾浮島、拱帽星螢蕈、`2×2` 琥珀巨木、地基斜坡遺跡與地下迷宮地城。
- **合成系統與 P1 玩法修補（Unit 4）**：`crafting.js`/`hud.js` 重寫雙欄合成工作區（群組材料 `anyLog`/`anyLeaf`、琥珀木板與三種異界礦錠、完整配方書捲動不截斷、投入窯爐與即時進度、Shift+Click 快速移轉、右鍵半組拆分）；修補流體消退與熔岩 3-tick 節流、單軸平滑上階、四向木門／上半磚、多維度體溫、滑翔撞頂／鉤索超時、共鳴邏輯、特殊捲軸／藥水及分門死亡原因。
- **記憶體／打包去重／IndexedDB／雙語觸控全面加固（Unit 5）**：實作 Worker `MAX_WORKER_CHUNKS = 144` LRU 淘汰、未載入區塊 `setOrRecord`/`setMetaOrRecord` 寫穿、單一共享 Worker Blob URL 與 `beforeunload` 釋放、`build.mjs` 提取 `__bthShared()` 縮減單檔體積、延遲圖集建置與鄰區塊快取；`storage.js`/`save.js` 加入 IndexedDB 索引雙寫與時間戳合併、`150%` 超高清 HiDPI、自訂 `#modalPrompt` 對話框及補齊完整繁英翻譯與觸控爪鉤／地圖／地標鍵。
- **P3 架構拆分、色盤統一與適應音效（Unit 6）**：抽出 `workerPool.js` 與 `actions.js` 精簡 `game.js`、以 `DEFAULT_TILES_RGB` 統一 `minimap.js` 與 `wildlife.js` 色表（消除重複定義）、擴充 `music.js`／`audio.js` 異界曲風與生態風聲濾波及 `.onended` 節點釋放，並完成 Chromium 實機 QA。

## v2.0.0 — 原創多維度架構與三大異界探索（雲穹浮界／熾核地淵／星淵裂境）
- **原創多維度核心引擎（`dimensions.js`、`world.js`、`physics.js`、`worker.js`）**：註冊 `overworld`、`aetheris`、`pyroclasm`、`astral_rift` 四個完全隔離的維度桶位、獨立種子鹽、重力倍率、大氣色盤與太陽規則；切換維度自動重建 Worker 目標佇列、播放全螢幕流光過場（`#portalFlash`），並確保安全落腳石台與回程 **異界星門（`DimensionPortal`）**。
- **維度一・雲穹浮界（`aetheris`）**：`0.55×` 微重力浮空群島與低空雲海（無基岩地板）、天穹白石／青金草與 **天穹秘銀礦（`AetheriumOre`）**、天空神殿寶箱；從邊緣墜破 `y < -16` 將觸發穿雲轉場直接將玩家拋回主世界同座標高空 `y = 196`。
- **維度二・熾核地淵（`pyroclasm`）**：`0..127` 雙端基岩封頂立體地下熔洞，遍布滾燙熔岩海（`SEA = 42`）、玄武黒曜石柱、黑石鍛造神殿、暖紅洞窟補光與專屬礦物 **熾核炎鋼（`PyriteOre`）**；放入清水或溫泉水方塊會瞬間汽化冒煙。
- **維度三・星淵裂境（`astral_rift`）**：`0.68×` 微重力永恆極光深空浮空秘境，生成破碎星壇與終階礦物 **星界耀石（`AstraliteOre`）**；可冶煉異界秘銀錠、炎鋼錠與 **星界核心合金**，或合成三把異界鑰匙／使用星門與製圖星盤桌跨界探索（含 `F3` / 羅盤當前界別標示、`Minimap` 熾核切面掃描與跨維度地標傳送）。
- **方塊與圖集擴充＋介面微調**：新增方塊 ID `77..84` 擴充至 `8×13` 三通道圖集；精修戰靴剪影圖示、提亮緋紅竹葉色澤並保持背包／配方書搜尋輸入時的鍵盤焦點不中斷。

## v1.9.0 — 背包辨識度重構、柔和生態色盤、日間光影增強與效能優化
- **32×32 高辨識圖示與懸停工具提示（`icons.js`、`items.js`、`hud.js`）**：全面重繪方塊等距立體稜柱與道具／工具／武器／護甲／飾品／藥水專屬剪影，滑鼠移過或鍵盤聚焦（支援在 `<dialog>` Top Layer 上方顯示 `#itemTooltip`）即時顯示雙語名稱、挖掘階級、防禦／傷害數值與詞條功能說明。
- **柔和奇幻生態與節制粒子（`worldgen.js`、`pack.js`、`wildlife.js`）**：調柔三套材質包奇幻生態色階、調整 `bamboo` 為修長竹幹並略為精簡奇幻植被密度，並改以低飽和度微量蒸氣粒子的 `spawnSteam` 取代誇張水花。
- **日間方向光影與 WebGL 2 效能優化（`shaders.js`、`renderer.js`、`game.js`、`mesh.js`、`resonance.js`）**：白天全面啟用 `dFdx`/`dFdy` 法線強對比太陽光與 3×3 PCF 軟陰影（預設 `shaderPreset: 'high'`、`worldTime = 0.14` 晨光斜角）、修正水體反射與極光照亮平衡；同時以 `_resNodes` 快取、Worker 預計算包圍球、陰影重繪快取及單幀 GPU 上傳限流降低卡頓。

## v1.8.0 — 七大奇幻生態系、跨區塊遺跡地城、寶箱戰利品與適應配樂
- **7 大原創奇幻生態系（`worldgen.js`、`gen: 4`、`blocks.js`）**：接續新增 ID `66..76`（發光星螢菌絲、星蕈柄／蓋、六角玄武岩、浮空磁晶岩、結晶琉璃鹽、古代海晶燈、緋紅竹竿／竹葉、琥珀古木／琥珀塊），共 **21 種生態域**涵蓋 **星螢蕈林**、**玄武晶柱海灣**、**浮石風谷**（高空磁晶浮島）、**琉璃鹽漠**、**沉沒古星城**、**緋紅竹海溫泉**（天然冒煙回血溫泉池）與 **琥珀巨樹冠層**。
- **跨區塊遺跡與試煉地城（`structures.js`、`loot.js`、`world.js`、`worker.js`）**：採 `12×12` 區域網格決定性生成與邊界無縫裁剪，於草原／森林／山巔／深海／地底實作星象觀測環、苔蘚工坊、風車瞭望塔、沉沒星盤聖殿與地下迷宮地城；內附 27 格戰利品寶箱，於主執行緒與 Worker 傳回時自動註冊為可開啟儲物箱實體。
- **程序化適應配樂與洞窟迴音（`music.js`、`settings.js`、`index.html`、`menu.js`）**：以純 WebAudio 五聲音階合成撥弦與低音 Pad，並依水下、深層洞窟（自動啟用延遲混響）、雷暴、夜空極光與白晝自動切換曲風與節奏，設定頁支援獨立開關。

## v1.7.0 — 物理模擬、流體化學交互、3D 物理掉落物、滑翔鉤索與共鳴晶能
- **重力坍塌與洞窟物理（`falling.js`）**：沙子、紅沙、礫石、雪塊懸空自動轉為動態下落方塊並於著地還原；壓落火把、花草與半磚時碎裂為掉落物；設定頁可選開啟「鬆動岩頂」體驗開採震動預警與 0.6 秒後崩落。
- **元胞自動機流體與化學交互（`fluid.js`）**：實作單 Tick 256 格節流之水流（`0..7` 推流與雙源頭無限水源）、熾熱熔岩（`0..3`）與溫泉水（緩慢回血＋乳白蒸氣）；水與靜止熔岩交會生成可高階開採之 **黑曜石（`Obsidian`）**、與流動熔岩凝成深板岩並噴發蒸氣。
- **3D 物理掉落物與拋射物（`entities.js`、`physics.js`）**：挖掘掉落於水面漂浮隨流移動、鄰近 1.5 格自動合併、靠近 1.8 格（配備磁吸指環擴至 4.4 格）平滑吸取入袋（設定保留「直接入袋」選項）；新增弓箭、照明晶球（落地自動插火把）與晶能法杖拋射物；新增冰面慣性滑行與黏土泥濘減速。
- **地平線滑翔翼與晶能鉤索（`glider.js`）**：空中二度按 `Space` 展開滑翔翼進行升阻比俯衝爬升、掠過溫泉／熔岩／營火熱氣流柱獲得垂直抬升；按 `G` 發射 24 格晶能鉤索錨定懸崖快速牽引。
- **原創無線「共鳴晶能」自動化（`resonance.js`）**：新增風車葉輪、太陽聚晶板、地熱共鳴柱（鄰近熔岩）、分束邏輯稜鏡（右鍵切換 `OR / AND / NOT / PULSE`）、浮力升降台、光束門禁閘門與雙向共鳴傳送陣，以可視化空中光束無線供電並天然免疫循環迴路鎖死。

## v1.6.0 — 深度合成系統、五大工藝工作站、道具裝備、建築構件與生存生理
- **獨立道具與 5 階裝備樹（`items.js`、`inventory.js`）**：與方塊分離命名空間新增 ID `1000..1077`（材料、5 階工具十字鎬／斧／鏟＋剪刀、武器長劍／長矛／反曲弓／晶能法杖／照明晶球、三階 4 格護甲、5 種共鳴探索飾品與煉金藥劑／捲軸），支援耐久度耗損、採集等級門檻與挖掘倍率。
- **94 組配方與雙模式深度合成（`crafting.js`、`hud.js`）**：全面重寫為支援 2×2 隨身格與手藝台 **3×3 研發格**（形狀對齊＋水平鏡像＋無序配對），並於背包視窗整合 **7 大頁籤配方書**、即時搜尋、可製作過濾、自動填格、探索解鎖與 `×1 / ×5 / Max` 批次製作。
- **五大工藝工作站與實用家具（`stations.js`、`blockEntities.js`）**：新增 **手藝台**、**風箱熔煉窯**（離線背景計時冶煉）、**晶石共鳴台**（7 種定點詞條強化，如礦脈連鎖／迅捷／避水／輕盈）、**煉金營火鍋**、**製圖星盤桌**（星象遺跡座標推算）與 **27 格儲物箱（支援整理與一鍵轉移）**、**3 行木質告示牌**、**營火／行軍床鋪**。
- **非立方建築構件與完整生理（`blocks.js`、`mesh.js`、`physics.js`）**：新增半磚、四向階梯、玄武石柱、相鄰連桿木柵欄、可開關木門／活板門、晶石燈籠、火把與隨風搖曳的山野晶花，支援 `<= 0.52` 階梯免跳平滑踏上、開門穿行與可選「完整生存生理」（飽食度 0–20 與冷暖體溫環境感知）。

## v1.5.0 — 真體素彩色光照、四段自製光影管線、天氣與四季
- **真體素雙通道彩色光照（`lighting.js`、`mesh.js`、`worker.js`）**：於 `chunk.light`（`Uint16Array`）與 Worker 平行管線實作天光垂直透射＋6 鄰居 BFS 擴散，搭配發光晶石等方塊之 RGB 三通道有色光照與局部 `< 2ms` 增量滅除／重擴散；無透天洞口的地下洞窟呈現真實漆黑並由頂點平滑彩色光照點亮。
- **四段分級原創 WebGL 2 光影（`shaders.js`、`renderer.js`）**：設定頁可即時切換 `Low`（高效體素光照）、`Medium`（Rayleigh/Mie 漸層大氣 Sky Dome、雙月、北方極光、水深吸收漸變／岸緣泡沫／水下焦散／Fresnel 反光與四季樹葉色調）、`High`（1024×1024 太陽單級聯 2×2 PCF 軟陰影＋微風草木擺動）與 `Ultra`（1/4 解析度 Bloom 泛光、晨昏螢幕空間 God Rays、水下折射扭曲與 ACES 色調映射）。
- **動態天氣與四季流轉（`weather.js`、`audio.js`）**：每 12 遊戲日依序循環春／夏／秋／冬，並依種子與生態域自動切換晴朗、晨昏山嵐、細雨、雷暴（含閃電全圖閃爍與低頻雷鳴音效）、寒帶飄雪、沙漠沙塵暴與夜晚星塵雨（設定頁亦支援手動鎖定天氣模式）。

## v1.4.0 — 原創風格化材質包與多通道貼圖圖集
- **原創材質規範與多通道圖集（`pack.js`、`textures.js`）**：淘汰既有細碎寫實噪點貼圖，全面重繪為具手繪筆觸感之原創美術貼圖；新增 `buildAtlases(pack, resolution)` 同步產出 **Albedo（漫反射）**、**Emissive（自發光遮罩）** 與 **Material（粗糙度／微浮雕高度／高光強度）** 三通道圖集，並支援 `32×32`（精緻筆觸）與 `16×16`（流暢）雙解析度即時切換。
- **3 套差異化內建風格包（`pack.js`、`menu.js`、`renderer.js`）**：新增 **青嵐水墨（`horizon_ink`，預設）**、**星塵幾何（`astral_poly`）** 與 **暖陶繪本（`terracotta_storybook`）**，於設定對話框切換立即觸發 GPU 貼圖與 HUD 圖示熱替換，無須重載世界。
- **玻璃相鄰連紋（CTM）與自然紋理旋轉（`mesh.js`、`renderer.js`）**：在 `uv.y` 壓縮位元中納入相鄰玻璃 4-bit CTM 邊框遮罩（消除大面積玻璃窗格線）、自然表面座標雜湊 `90°` UV 旋轉、樹葉搖曳旗標與水深資訊。
- **自訂材質包格式（`.horizon-pack.json`）**：支援匯出範本 JSON、於設定頁匯入套用色票與筆觸參數覆寫並持久化至本機儲存，亦可一鍵還原預設風格。

## v1.3.0 — 引擎架構重構與多維度資料層地基
- **模組化拆分（`state.js`、`hud.js`、`menu.js`、`input.js`、`game.js`）**：將原本超過 1,500 行的 `game.js` 依單向 DAG 清楚拆分為狀態容器、HUD／對話框、主選單／設定與輸入橋接模組，零循環依賴且完整保留既有打包行為。
- **多維度容器與平行區塊資料層（`world.js`、`constants.js`）**：`World` 新增 `activeDim` 與分維度 `dimensions` 桶位，各區塊支援延遲配置的 `meta`（`Uint8Array`）與 `light`（`Uint16Array`）資料層。
- **方塊實體與 v2 存檔遷移（`blockEntities.js`、`save.js`、`storage.js`）**：新增 `BlockEntityStore`（隨區塊存取箱子／工作站／告示牌等資料），存檔升級至 `SAVE_VERSION = 2` 且支援 `v1 → v2` 自動無損遷移，同時新增大存檔與配額滿溢時的 `IndexedDB` 鏡像備援。
- **Web Worker 池與視野優先排程（`game.js`、`worker.js`）**：自動依硬體核心數啟動 `1–4` 組背景 Worker，優先計算鏡頭前方視錐內區塊。

## v1.2.0 — 世界深度／高度擴張與多元生態系
- **世界尺度擴張（`constants.js`、`worldgen.js`）**：世界高度提升至 `192`、海平面提升至 `64`（地形版本 `gen: 3`），高山雪峰可達 `y = 160+`，地底延伸出深板岩層（`DeepSlate`）與大型拱形洞窟（`y = 5..30`）。
- **14 種生態域與 7 種植披（`worldgen.js`、`i18n.js`）**：新增惡地階梯高台、熱帶雨林、熱帶莽原、櫻花林、白樺林、沼澤濕地等共 14 種生態域，並新增叢林木、樺木、櫻花木、金合歡等樹種；HUD 羅盤與效能面板即時顯示雙語生態域名稱。
- **36 種方塊、礦物與合成（`blocks.js`、`textures.js`、`mesh.js`、`inventory.js`、`audio.js`）**：新增 ID 22–35 共 14 種方塊（深板岩、金礦、鑽石礦、陶瓦、紅沙、叢林／樺木／櫻花原木與樹葉、黏土、莽原草地、發光晶石），貼圖圖集擴為 `8×6`（128×96），新增 5 組合成配方（共 13 組）並補齊材質音效分類。
- **渲染、小地圖與生態適配（`renderer.js`、`minimap.js`、`wildlife.js`）**：雲層抬升至 `y = 176` 並擴大 far plane、新增 `eye.y < 34` 地底洞窟氛圍、小地圖支援 36 種方塊色表與 24 格水深著色、鳥群巡航高度調整為 `y = 96..128` 並擴展深海魚群深度。
- **修正與品質（`game.js`、`tests/`）**：修復玩家重生時誤重置地標的問題；補齊生態域／音效／世界／存檔／地形／小地圖／野生生態測試，共 49 項測試全數通過，選單版本更新為 `v1.2`。

## v1.1.0 — 海洋修正與探索體驗升級
- **地形與水文修正（`worldgen.js`）**：透過平滑階躍曲線拉伸大陸高度分布，形成明確的深海盆地（22%–50% 覆蓋）與狹窄沙灘，新增蜿蜒河流生態，並優先將出生點選在安全且鄰近水域的海岸／河岸位置。
- **視覺、水下與氛圍升級（`renderer.js`、`settings.js`）**：預設區塊半徑調整為 `4`；新增霧化距離選項（`far` 遠距／`normal` 標準／`off` 關閉）；新增水下青藍霧化與雙面水面仰視、動態水面波光，以及夜間繁星點綴。
- **探索小地圖與地標（`minimap.js`、`waypoints.js`、`save.js`）**：HUD 右上角新增 128×128 俯視小地圖（支援高程、坡度與水深著色、方向箭頭與邊緣夾限地標），按 `M` 鍵切換顯示、按 `B` 鍵管理最多 32 個彩色地標（自由創造模式支援傳送），並隨存檔持久化且相容舊版存檔。
- **野生生態與粒子特效（`wildlife.js`）**：方塊破壞碎屑與入水／水中放置濺水粒子，高空振翅翱翔的鳥群與水中游動的魚群。
- **介面與多語系**：選單版本更新為 `v1.1`，補齊繁中／英文霧化設定、小地圖與地標翻譯字串。

## v1.0.0 — 正式版發佈
- 完成雙語（繁體中文／English）[README.md](README.md)、正式預覽截圖（`docs/preview.png`）與 GitHub Actions CI（`.github/workflows/ci.yml`）。
- 選單版本更新為 `v1.0`；全模組通過 35 項 `node:test` 單元測試與離線／開發雙模式 WebGL 2 驗證。

## v0.9.0 — 效能優化與背景執行緒（開發中）
- 頂點壓縮（`mesh.js` / `renderer.js`）：區塊相對 `Int16` 位置、`Uint8` 貼圖索引與正規化 AO 顏色、`Uint16` 索引，使 GPU 網格記憶體減少約 71%（10.85 MB → 3.15 MB）。
- 新增 Web Worker（`src/worker.js`）負責地形生成與網格化，主執行緒僅處理 GPU 上傳；打包器自動內嵌 `__BTH_WORKER_SRC__` 供離線 Blob URL 建立 Worker，半徑 2 時主執行緒 `maxJob` 降至 2.5 ms。
- 區塊半徑上限提升至 8（最多 289 區塊），並依半徑動態調整遠距霧化與 far plane。

## v0.8.0 — 觸控、無障礙與多語系（開發中）
- 新增 `touch.js`：觸控裝置（或 `?touch=1`）顯示左虛擬搖桿、右滑動視角與動作按鈕，重構 `enterPlay()` 狀態機不依賴指標鎖定即可遊玩。
- 新增 `i18n.js`：完整支援繁體中文（`zh-Hant`）與英文（`en`）即時切換並記憶於設定。
- 無障礙與快捷鍵：對話框焦點管理與還原、按鈕 `aria-label`、降低動態效果選項（關閉選單預覽旋轉）、`F1` 隱藏 HUD、`F2` 擷取畫面下載、`F3` 切換效能面板。

## v0.7.0 — 音效與氛圍（開發中）
- 新增 `audio.js`（純 WebAudio 即時合成，無外部音檔）：7 種材質破壞／放置音效、著地腳步聲、入水濺水聲、白天微風與夜晚蟋蟀環境音。
- 設定對話框加入主音量滑桿（`settings.volume`）。
- `renderer.js` 於 y=86 新增程序化飄動雲層。

## v0.6.0 — 創造與生存玩法（開發中）
- 建立世界時可選擇「自由創造」或「生存探索」模式。
- 創造模式新增：`E` 開啟方塊選擇器網格、`F` 切換飛行（`Space` 上升／`C` 下降）、滑鼠中鍵吸取方塊。
- 生存模式新增：`inventory.js` 36 格物品欄與堆疊上限 64、長按挖掘進度環與方塊硬度、摔落／水中氧氣與溺水／自動回血／重生（保留背包），以及 8 組簡易合成配方。
- 存檔系統新增保留 `mode`、`health`、`spawn` 與 `inventory`。

## v0.5.0 — 地形生成 v2（開發中）
- `noise.js` 新增 `hash3`、`noise3`、`fbm2` 與 `ridged2`。
- 世界高度提升至 96、海平面 32；新增 7 種生態域（海洋、沙灘、平原、森林、沙漠與仙人掌、雪原針葉林與結冰水域、高聳山地）。
- 新增 3D「義大利麵」洞穴（含海底保護不破水）、煤礦、鐵礦與礫石團塊。
- `meshChunk` 加入最高非空氣高度掃描優化；出生點搜尋避開海洋與洞穴；載入舊版 `gen=1` 存檔時提示地形差異。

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
