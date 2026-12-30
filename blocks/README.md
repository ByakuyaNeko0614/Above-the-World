# Above the World — AI-Agent Block Authoring (`blocks/`)

此目錄用於透過 **Antigravity / Codex / Claude Code** 等 AI Coding Agent（**零 API 金鑰**）直接創造極為細緻的自訂方塊。每個 `*.block.json` 檔案都是單一資料來源，編譯後自動同步至：

- 方塊註冊與常數 (`src/constants.js`, `src/blocks.js`)
- 32×32 分層 PBR 貼圖（Albedo / Emissive / Relief Height / Rough / Spec）與三套內建材質風格色票 (`src/textures.js`, `src/pack.js`, `src/mesh.js`)
- 3D 雕刻多方盒模型、碰撞箱與旋轉朝向 (`src/mesh.js`, `src/physics.js`, `src/itemModels.js`)
- 64×64 等角／立體圖示 (`src/icons.js`)
- 合成配方、雙語說明、附魔加成、熱氣流與右鍵互動 (`src/crafting.js`, `src/i18n.js`, `src/encyclopedia.js`, `src/actions.js`, `src/enchanting.js`, `src/glider.js`)
- AI 地圖工坊別名與藍圖指令 (`src/mapBlueprint.js`, `editor.html`)
- Wiki 百科資料 (`wiki.html`)

## 常用 CLI 指令

```bash
# 查看完整 Schema 與 AI 提示指南
node tools/blockgen.mjs --schema

# 建立範本（cube | pillar | lamp | furniture | stained_glass | statue）
node tools/blockgen.mjs --new SunburstGate --template pillar

# 驗證所有自訂方塊
node tools/blockgen.mjs --validate

# 終端 ASCII 預覽材質
node tools/blockgen.mjs --preview GrandChandelier

# 編譯 blocks/*.block.json → src/customBlockDefs.js
node tools/blockgen.mjs --build

# 列出已登錄方塊
node tools/blockgen.mjs --list
```

## 離線視覺化檢視器（零金鑰）

執行 `node tools/build_block_editor.mjs` 會產生單檔離線工具 `block-editor.html`，可即時以 WebGL2 3D 軌道預覽雕刻方塊與 32×32 Albedo / Emissive / Relief Height / Spec 四通道貼圖、編輯 JSON 並複製 AI Agent 提示詞。

## 編譯完整流程

新增或修改 `blocks/*.block.json` 後，請依序執行：

```bash
node tools/blockgen.mjs --build
node tools/sync_wiki_data.mjs
node tools/build_block_editor.mjs
node tools/build_editor.mjs
node tools/build.mjs
node --test "tests/*.test.js"
```
