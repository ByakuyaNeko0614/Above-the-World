# Above the World — 大型地下城、要塞與跨維度景觀地圖集 / Dungeons & Landmarks

本目錄收錄由 **AI 地圖工坊 (`editor.html`)** 與 **藍圖 DSL (`src/mapBlueprint.js`)** 生成的 **15 座**大型／超巨型地下城、要塞與跨維度景觀地圖（7 座 Boss 副本涵蓋全部 **7 位首領** + 5 座無 Boss 地下城／要塞 + 3 座跨維度景觀建築），皆提供可直接遊玩的 `.atw-save.json` 存檔與可二次編輯的 `.blueprint.json` 藍圖。

## 地圖目錄 / Map Catalog

| ID | 名稱 / Name | 維度 / Dim | 類型 / Type | 首領 / Bosses | 出生點 / Spawn | 方塊數 / Blocks |
| --- | --- | --- | --- | --- | --- | ---: |
| `sovereign_crown_citadel` | 星冠王朝帝都巨城<br>Sovereign Crown Citadel | `overworld` | 🏰 超巨型皇城 (creative) | None（無首領） | `(0, 69, 54)` | 184,665 |
| `infernal_sovereign_cathedral` | 熾焰霸主黑曜大教堂<br>Infernal Sovereign Cathedral | `pyroclasm` | 👑 超巨型雙王要塞 (survival) | `ignis_forge_lord`<br>`obsidian_colossus` | `(0, 49, 54)` | 153,694 |
| `celestial_pantheon_megacitadel` | 天穹萬神殿浮空巨城<br>Celestial Pantheon Megacitadel | `aetheris` | 👑 超巨型雙王神殿 (survival) | `aether_archon`<br>`astral_weaver` | `(0, 89, 54)` | 160,949 |
| `abyssal_crystal_catacombs` | 結晶深淵地下城<br>Abyssal Crystal Catacombs | `overworld` | 👑 Boss 地城 (survival) | `crystal_monarch`<br>`abyssal_leviathan` | `(0, 39, 50)` | 54,622 |
| `obsidian_forge_bastion` | 黑曜熔爐雙王要塞<br>Obsidian Forge Bastion | `pyroclasm` | 👑 Boss 要塞 (survival) | `obsidian_colossus`<br>`ignis_forge_lord` | `(0, 49, 50)` | 174,895 |
| `aether_storm_colosseum` | 天穹雷暴競技場<br>Aether Storm Colosseum | `aetheris` | 👑 Boss 競技場 (survival) | `aether_archon` | `(0, 89, 50)` | 78,765 |
| `astral_weaver_citadel` | 星淵織夢者之城<br>Astral Weaver Citadel | `astral_rift` | 👑 Boss 要塞 (survival) | `astral_weaver` | `(0, 89, 50)` | 82,479 |
| `emerald_vine_temple` | 翡翠藤心神廟<br>Emerald Heartwarden Temple | `overworld` | 👑 Boss 神廟 (survival) | `sylvan_heartwarden` | `(0, 69, 46)` | 166,571 |
| `ironcrown_grand_fortress` | 鐵冠王朝巨型石堡<br>Ironcrown Grand Fortress | `overworld` | 🛡 無 Boss 要塞 (creative) | None（無首領） | `(0, 69, 48)` | 169,605 |
| `sunken_echo_undercity` | 幽谷迴響地下古城<br>Sunken Echo Undercity | `overworld` | 🛡 無 Boss 地城 (survival) | None（無首領） | `(0, 41, 40)` | 41,573 |
| `sunspire_desert_tomb` | 日冕金字塔王陵<br>Sunspire Desert Tomb | `overworld` | 🛡 無 Boss 王陵 (creative) | None（無首領） | `(0, 69, 40)` | 191,614 |
| `pyro_magma_rail_hub` | 熾核熔岩礦軌樞紐<br>Pyroclasm Rail Station | `pyroclasm` | 🛡 無 Boss 樞紐 (creative) | None（無首領） | `(0, 49, 34)` | 156,025 |
| `frostveil_ice_citadel` | 霜帷冰晶雪堡<br>Frostveil Ice Citadel | `overworld` | 🏰 雪原建築 (creative) | None（無首領） | `(0, 73, 36)` | 116,790 |
| `aether_cloud_village` | 雲海風帆浮島村<br>Aether Cloudhaven Village | `aetheris` | 🏝 浮島聚落 (creative) | None（無首領） | `(0, 92, 26)` | 49,073 |
| `astral_nebula_gardens` | 星淵浮空鏡花苑<br>Astral Nebula Gardens | `astral_rift` | 🌸 景觀庭園 (creative) | None（無首領） | `(0, 88, 30)` | 46,673 |

> **安全出生設計 / Safe Spawn Guarantee**：遊戲中的 `boss_altar` 會在玩家進入 **水平 ≤16m 且垂直 ≤8m** 內自動喚醒首領。所有 Boss 地圖皆配置顯式安全出生點，距離每座祭壇 **50m – 103m**，確保玩家可以在入口大廳／登陸港安心整備（含初始裝備 `starterArmor` 與補給背包 `starterKit`）。

## 遊玩與編輯方式 / How to Play & Edit

1. **從 AI 地圖工坊一鍵遊玩（最簡單）**：
   開啟 `editor.html` → 切換至 **「大師範本」** → 使用分類篩選（`👑 Boss 地下城` / `🛡 無 Boss 要塞` / `景觀聚落`）→ 點選任一地圖 → 按下 **「🚀 一鍵匯入並遊玩」**。
2. **在遊戲主選單匯入存檔**：
   開啟 `index.html` → 匯入本目錄下的任一 `maps/<id>.atw-save.json`。
3. **二次編輯藍圖**：
   在 `editor.html` 右上角按 **「匯入」** 載入 `maps/<id>.blueprint.json`，可自由修改 JSON、在 2D 切片工具使用 `K` 鍵放置首領祭壇，或重新匯出。
4. **CLI 重新生成 / Regenerate via CLI**：
   ```bash
   node tools/mapgen.mjs --preset emerald_vine_temple \
     --export-blueprint maps/emerald_vine_temple.blueprint.json \
     --out maps/emerald_vine_temple.atw-save.json
   ```
