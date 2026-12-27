# Above the World — 大型地下城與要塞地圖集 / Dungeons & Fortresses

本目錄收錄由 **AI 地圖工坊 (`editor.html`)** 與 **藍圖 DSL (`src/mapBlueprint.js`)** 生成的 6 座大型地下城／要塞地圖（4 座 Boss 討伐地圖 + 2 座純探索無 Boss 地圖），皆提供可直接遊玩的 `.atw-save.json` 存檔與可二次編輯的 `.blueprint.json` 藍圖。

This directory contains 6 large dungeons and fortresses generated with the **AI Map Studio (`editor.html`)** and **Blueprint DSL (`src/mapBlueprint.js`)** — 4 Boss dungeons/fortresses and 2 pure boss-free exploration builds. Each comes with both a ready-to-play `.atw-save.json` save file and an editable `.blueprint.json` blueprint.

## 地圖目錄 / Map Catalog

| ID | 名稱 / Name | 維度 / Dim | 類型 / Type | 首領 / Bosses | 出生點 / Spawn | 方塊數 / Blocks |
| --- | --- | --- | --- | --- | --- | ---: |
| `abyssal_crystal_catacombs` | 結晶深淵地下城<br>Abyssal Crystal Catacombs | `overworld` | 👑 Boss 地城 (survival) | `crystal_monarch`<br>`abyssal_leviathan` | `(0, 39, 46)` | 34,588 |
| `obsidian_forge_bastion` | 黑曜熔爐雙王要塞<br>Obsidian Forge Bastion | `pyroclasm` | 👑 Boss 要塞 (survival) | `obsidian_colossus`<br>`ignis_forge_lord` | `(0, 49, 46)` | 149,791 |
| `aether_storm_colosseum` | 天穹雷暴競技場<br>Aether Storm Colosseum | `aetheris` | 👑 Boss 競技場 (survival) | `aether_archon` | `(0, 89, 46)` | 63,911 |
| `astral_weaver_citadel` | 星淵織夢者之城<br>Astral Weaver Citadel | `astral_rift` | 👑 Boss 要塞 (survival) | `astral_weaver` | `(0, 89, 48)` | 59,463 |
| `ironcrown_grand_fortress` | 鐵冠王朝巨型石堡<br>Ironcrown Grand Fortress | `overworld` | 🛡 無 Boss 要塞 (creative) | None（無首領） | `(0, 69, 46)` | 164,729 |
| `sunken_echo_undercity` | 幽谷迴響地下古城<br>Sunken Echo Undercity | `overworld` | 🛡 無 Boss 地城 (survival) | None（無首領） | `(0, 41, 38)` | 29,388 |

> **安全出生設計 / Safe Spawn Guarantee**：遊戲中的 `boss_altar` 會在玩家進入 **22 格內**自動喚醒首領。所有 Boss 地圖皆配置顯式安全出生點，距離每座祭壇 **46m – 89m**，確保玩家可以在入口大廳／登陸港安心整備（含初始裝備 `starterArmor` 與補給背包 `starterKit`）。

## 遊玩與編輯方式 / How to Play & Edit

1. **從 AI 地圖工坊一鍵遊玩（最簡單）**：
   開啟 `editor.html` → 切換至 **「大師範本」** → 使用分類篩選（`👑 Boss 地下城` / `🛡 無 Boss 要塞`）→ 點選任一地圖 → 按下 **「🚀 一鍵匯入並遊玩」**。
2. **在遊戲主選單匯入存檔**：
   開啟 `index.html` → 匯入本目錄下的任一 `maps/<id>.atw-save.json`。
3. **二次編輯藍圖**：
   在 `editor.html` 右上角按 **「匯入」** 載入 `maps/<id>.blueprint.json`，可自由修改 JSON、在 2D 切片工具使用 `K` 鍵放置首領祭壇，或重新匯出。
4. **CLI 重新生成 / Regenerate via CLI**：
   ```bash
   node tools/mapgen.mjs --preset obsidian_forge_bastion \
     --export-blueprint maps/obsidian_forge_bastion.blueprint.json \
     --out maps/obsidian_forge_bastion.atw-save.json
   ```
