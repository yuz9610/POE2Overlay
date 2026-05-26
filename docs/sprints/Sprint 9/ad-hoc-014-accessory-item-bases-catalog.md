# ad-hoc-014 飾品 item bases 抓取、清洗、生成 DB

> **文檔目的**：本文件定義 Sprint 9 對戒指、腰帶、項鍊等飾品底材的 catalog pipeline 補齊 scope。  
> **不負責**：不重做 BD Manager 顯示 polish（見 ad-hoc-015）；不改 Build JSON 1.0 schema；不直接手改 runtime `data/catalog.db` 當作正式解法。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-014 飾品 item bases 抓取、清洗、生成 DB |
| Parent item | — (catalog pipeline) |
| Sprint | Sprint 9 |
| Status | Done |
| Dependencies | I029-01、I029-02、I029-04、ad-hoc-013 |

## 需求

ad-hoc-013 驗證時確認 runtime `data/catalog.db` 的 `item_bases` 沒有戒指、腰帶、項鍊等飾品分類，導致 BD Manager 對相關 slot 無可選 base。Sprint 9 需要從抓取、清洗到候選 DB 生成補齊飾品底材資料，並可透過 Catalog Dev / BD Manager 驗證。

## Scope

- 研究 poe2db item base 來源中飾品頁面 / 分類是否被 discover / fetch 排除。
- 補 item-bases fetch 範圍，至少包含 rings、belts、amulets；若 poe2db 使用不同分類名，記錄對應 stable category。
- 補清洗與 validation summary，確保飾品進入 staging cleaned records。
- 生成 candidate `catalog.db`，確認 `item_bases` 與 `catalog_localized_text` 有 zh-TW / zh-CN / en。
- 發布 runtime DB 前產出 diff / summary；正式 replace 仍走既有 publish flow。

## 驗證方式

- `data/stage/fetch/` 與 cleaned output 可看到飾品 item bases。
- candidate `catalog.db` 查詢到 ring / belt / amulet 類別與三語 localized text。
- BD Manager gear base picker 在戒指、腰帶、項鍊 slot 顯示資料，不再只出現 missing accessory warning。
- `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build` Pass；如改 Rust pipeline，`cargo clippy -- -D warnings` Pass。

## 成功標準

- Runtime 或 candidate `catalog.db` 具備可驗收的飾品底材資料。
- 缺資料 root cause 已記錄在 task doc，包含來源頁面 / pipeline 階段 / 修復方式。
- 不用 UI 假資料補 slot。

## 需要同步哪些文檔

- `docs/SPRINTS.md` task status。
- 若新增或改變 catalog pipeline 命令，更新 `docs/ARCHITECTURE.md` 或既有 pipeline 文檔 SOT。
- 若 item-bases schema / category mapping 有新規則，更新對應 task doc 與 Catalog Dev 說明。

## Dependencies

- I029 pipeline 基礎 task 已 Done。
- ad-hoc-013 已確認缺口並留下 warning 行為。

## 決策記錄

**根本原因（2026-05-26）**：
- `scripts/poe2db/Fetch-ItemBases.ps1` 的 `Get-Poe2DbItemBaseCategories()` 只列出武器（Claws / Daggers / … / Crossbows）與護甲（Gloves / Boots / Body_Armours / Helmets）類別，從未加入飾品分類，導致 `data/stage/fetch/item-bases/` 從未產生過 Rings / Belts / Amulets artifact。
- `scripts/poe2db/clean-item-bases.mjs` 的 `ITEM_BASE_GROUP_LABELS` 與 `ITEM_BASE_CATEGORY_LABELS` 同樣缺少飾品 mapping，即使有 artifact 也無法正確產生三語 category 文字。

**修復方式**：
1. `Fetch-ItemBases.ps1`：新增 `$jewellery = Get-Poe2DbUnicodeString @(0x98FE, 0x54C1)`（飾品），並在 return 陣列加入 `{ group = $jewellery; slug = "Rings" }`、`"Belts"`、`"Amulets"` 三個 entry。URL 格式與現有 category 一致（`https://poe2db.tw/{locale_path}/{slug}`）。accessories 無屬性需求，parser 找不到 `<div class="requirements">` 時預設 0，行為安全。
2. `clean-item-bases.mjs`：在 `ITEM_BASE_GROUP_LABELS` 加入 Rings / Belts / Amulets → group "Jewellery / 饰品 / 飾品"；在 `ITEM_BASE_CATEGORY_LABELS` 加入各別 category 三語名稱（Rings/戒指、Belts/腰带/腰帶、Amulets/项链/項鍊）。

**Pipeline 執行步驟**（程式碼改動後，使用者在 Windows 上執行）：
```pwsh
# 只抓 item-bases（含新增的 Rings/Belts/Amulets）
npm.cmd run fetch:poe2db:full -- -Domains item-bases
# 清洗
npm.cmd run process:poe2db -- --domains item-bases
# diff
npm.cmd run diff:poe2db -- --domains item-bases
# 生成 candidate catalog.db
node scripts/poe2db/import_poe2db_catalog.mjs --domains item-bases --confirm-warnings
```
或等同地在 Catalog Dev UI 走完 Fetch → Process → Diff → Generate 四步（限 item-bases domain）。

## 追加決策記錄（2026-05-26）

### Catalog DB 完整性驗證

對 `data/catalog.db`（schema v5，36.3 MB）做全域掃描，結果如下：

| 領域 | 狀態 | 說明 |
|------|------|------|
| item_bases | ✅ 完整 | 947 筆，29 分類，三語 localized text 100% 覆蓋，無缺欄位 |
| modifiers | ⚠️ 有問題 | 11,798 筆，詳見下方 |
| gems | ✅ 完整 | 862 筆（skill 281 + support 470 + lineage 58 + spirit 53），三語全覆蓋 |
| areas | ✅ 完整 | 90 entries，7 sections，175 reward mappings，全部有 localized text |

**Modifier 已知問題（記錄待修）**：

1. **7 個 TBD 佔位符**：`陷阱` 後綴 7 筆，`name='TBD'`、`mod_text=''`，poe2db 尚未提供資料。
2. **90 個 `perfect_essence` EN name 拼接錯誤**：`Fetch-Modifiers.ps1` 的 `Convert-Poe2DbModNameParts` 從 modifier 名稱 HTML 的 `<img alt="...">` 抓到技術 ID（如 `LightningEssencePerfect`）後，直接拼接到顯示文字（如 `Perfect Essence of Lightning`），產生 `LightningEssencePerfectPerfect Essence of Lightning`。`clean-modifiers.mjs` 第 93 行優先取 `row.name`（拼接版），導致 EN locale 名稱出現雙重前綴。修復方式：將該行改為 `row.name_text ?? row.name ?? ""`。**本次未修，留下一個 follow-up item**。
3. **3 筆 `generation_type='3'`**：`譫妄先行者碑牌` 3 筆 generation_type_id 為數字 `'3'` 而非文字標籤，屬 poe2db 原始資料問題。

### Category Blacklist 強制執行

**動機**：catalog DB 目前包含大量 overlay 不使用的 modifier 分類（珠寶、碑牌、聖物、藥劑等），以及部分武器分類（匕首、單手劍等）。這些資料佔 modifier 表約 22.5%（2,654 筆），未來每次 fetch 都會抓取並佔 DB 空間，對 overlay 無實際用途。

**實作（2026-05-26）**：

在 `scripts/poe2db/poe2db_catalog_util.mjs` 新增兩個 export 常數作為 canonical source of truth：
- `ITEM_BASE_CATEGORY_SLUG_BLACKLIST`：8 個武器 slug（Claws / Daggers / One_Hand_Swords / One_Hand_Axes / Flails / Two_Hand_Swords / Two_Hand_Axes / Traps）
- `MODIFIER_CATEGORY_SLUG_BLACKLIST`：上述 8 個武器 + 6 珠寶 + 7 碑牌 + 7 聖物 + 3 藥劑 = 31 個 slug

雙重 enforce：
- **Fetch 階段**：`Fetch-Modifiers.ps1` / `Fetch-ItemBases.ps1` 加入對應 PowerShell `HashSet`，在 per-locale plan 的非 smoke 路徑使用 `Where-Object { -not $BLACKLIST.Contains($_.slug) }` 過濾。三個 locale 均套用。
- **Clean 階段**：`clean-modifiers.mjs` / `clean-item-bases.mjs` import blacklist 常數，在 artifact 迴圈最前面加 `if (BLACKLIST.has(categorySlug)) continue`，確保即使 staging 有舊資料也不會進入 clean output。

**修改檔案**：
- `scripts/poe2db/poe2db_catalog_util.mjs`（新增兩個 export 常數）
- `scripts/poe2db/Fetch-Modifiers.ps1`（script-level HashSet + plan 過濾）
- `scripts/poe2db/Fetch-ItemBases.ps1`（script-level HashSet + plan 過濾）
- `scripts/poe2db/clean-modifiers.mjs`（import + 迴圈跳過）
- `scripts/poe2db/clean-item-bases.mjs`（import + 迴圈跳過）

**注意**：現有 `data/catalog.db` 裡的黑名單資料不會自動清除，需要重新跑 fetch → clean → import 才會從下一版 candidate DB 中移除。

## 成果

- Pipeline 程式碼已補齊飾品（Rings / Belts / Amulets）fetch + clean 支援。
- 新增 category blacklist，31 個 modifier slug、8 個 item base slug 在 fetch 與 clean 兩階段均 enforce，三語系全覆蓋。
- Catalog DB 完整性驗證結果已記錄，`perfect_essence` EN name bug 已定位（root cause + fix 路徑記錄，未修）。
- **Accept 2026-05-26**。
