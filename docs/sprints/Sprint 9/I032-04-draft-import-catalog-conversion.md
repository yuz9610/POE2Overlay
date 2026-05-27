# I032-04 draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion

> **文檔目的**：本文件定義 Sprint 9 中 BD Manager 匯入 AI 生成 draft-1 JSON 後，嘗試依 catalog 轉成 Build JSON 1.0、標記無法自動處理項並保存的 workflow。  
> **不負責**：不重寫 AI prompt pack（I032-01）；不做 draft→published 舊 gate（I032-03 保持 Deferred）；不引入雲端服務。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-04 draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion |
| Parent item | I032 |
| Sprint | Sprint 9 |
| Status | Done |
| Dependencies | I032-01、I032-02、I030-09 |

## 需求

BD Manager 需要支援 import draft-1 的 AI 生成 JSON。Import 後系統嘗試用 catalog 對 skill、item base、modifier、area 等內容做解析，生成符合 Build JSON 1.0 規範的 build draft；無法自動處理的點要標記出來，讓使用者手動修改，最後保存為 1.0 schema 版本。

## Scope

- 定義 draft-1 import 後的 conversion pipeline：parse → validate draft-1 → catalog match → produce Build JSON 1.0 candidate → unresolved markers。
- 匹配 catalog refs：至少包含 gems / skills、item bases、modifiers、areas；失敗時保留原文與可手動選擇欄位。
- BD Manager UI 顯示 conversion result：已匹配、低信心、未匹配、schema 缺欄位。
- 使用者可在現有編輯表單修正 unresolved items，再保存為 Build JSON 1.0。
- 保存時不能偷偷吞掉 unresolved 原始資訊；若仍不能符合 1.0 schema，應阻止保存或清楚標記。

## 驗證方式

- 用至少一份 draft-1 AI JSON import smoke：成功生成 1.0 candidate。
- 人為放入模糊 / 無法匹配的 skill、base、modifier、area，UI 能標出並允許手動修正。
- 保存後通過 Build JSON 1.0 validation，BD Manager reload 可正常顯示。
- `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build` Pass；如改 Rust，`cargo clippy -- -D warnings` Pass。

## 成功標準

- draft-1 JSON 可以從 BD Manager import，並生成 Build JSON 1.0 candidate。
- catalog 能自動處理的 refs 被正常轉成 1.0 refs；不能處理的點有可操作標記。
- 使用者完成修正後能保存為 1.0 schema build。

## 需要同步哪些文檔

- `docs/BUILD_JSON.md`：draft-1 → 1.0 conversion support status。
- `docs/CREATE_BUILD.md`：AI 生成 JSON 匯入與人工修正流程。
- `docs/USER_GUIDE.md`：BD Manager import / unresolved marker 使用方式。
- `docs/SPRINTS.md` task status。

## Dependencies

- I032-01 提供 draft-1 prompt / schema。
- I032-02 提供 draft 檢視與編輯基礎。
- I030-09 提供 Build JSON 1.0 runtime / validation 基礎。

## 決策記錄

### Step 4 execution plan

1. 將 task 與 `SPRINTS.md` 狀態更新為 `In progress`，並在本文件記錄 execution plan、diagnostic logging plan、驗收操作與 log 對照表。
2. 在 Rust 端建立 draft-1 → Build JSON 1.0 conversion pipeline：讀取 `data/build/.drafts/<id>.json`、驗證 draft-1、以 `data/catalog.db` 做 gems / item bases / modifier families / areas match，產生 1.0 candidate 與 conversion diagnostics。
3. 匹配策略支援多語與輕量 typo：比對 stable id / slug、localized text、normalized text（大小寫、空白、底線、連字號、標點、常見 gem tier suffix），並將結果標為 `matched`、`lowConfidence` 或 `unmatched`。無法匹配時保留原文於 diagnostics，不寫入假 ref。
4. 新增 BD Manager IPC 與 TS types/API：convert draft、publish converted 1.0 build；Rust publish gate 驗證所有 1.0 refs 都存在於 catalog db。
5. 在 BD Manager Draft detail UI 加入 conversion action 與結果摘要；轉換成功後使用現有 1.0 編輯表單修正 unresolved items，全部 valid 後才允許 publish 至 `data/build/<id>.json`。
6. 加入 BD Manager log：Rust `bd-rust-build` 記錄 conversion / publish milestone 與 match 統計；前端 `bd-ui-editor` 記錄操作與 blocked reason。
7. 同步 `BUILD_JSON.md`、`BUILD_JSON_DRAFT.md`、`CREATE_BUILD.md`、`USER_GUIDE.md`、`ARCHITECTURE.md`，並回填本 task 成果與驗證。
8. 驗證 `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build`；如改 Rust，跑 `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings`。

### Diagnostic logging plan

| 操作 | Log file | Target | Keyword | Level |
|------|----------|--------|---------|-------|
| Draft conversion 開始 | `logs/bd_manager.log` | `bd-rust-build` | `convert_build_draft start` | info |
| Draft conversion 完成 | `logs/bd_manager.log` | `bd-rust-build` | `convert_build_draft complete` | info |
| Conversion UI 觸發 | `logs/bd_manager.log` | `bd-ui-editor` | `draft.convert.start` | info |
| Conversion UI 結果 | `logs/bd_manager.log` | `bd-ui-editor` | `draft.convert.result` | info |
| Publish blocked | `logs/bd_manager.log` | `bd-rust-build` / `bd-ui-editor` | `publish_converted_build blocked` / `draft.publish.blocked` | warn |
| Publish 成功 | `logs/bd_manager.log` | `bd-rust-build` / `bd-ui-editor` | `publish_converted_build ok` / `draft.publish.ok` | info |

### 驗收操作與 log 對照表

| 手動步驟 | 預期 log / UI | 最低 level |
|----------|---------------|------------|
| Import 一份合法 draft-1 JSON | UI 列表出現 Draft；`bd-ui-list import.ok` | info |
| 在 Draft detail 點轉換 | `bd-ui-editor draft.convert.start`；Rust `convert_build_draft start` | info |
| 轉換含可匹配 skill / base / modifier | UI summary 顯示 matched 數；Rust `convert_build_draft complete` 含 matched 統計 | info |
| 轉換含模糊或錯字 ref | UI 顯示 low-confidence / unresolved marker；Rust complete 統計含 warnings | info |
| unresolved 尚未修正時 publish | UI 阻止；`draft.publish.blocked` 或 Rust `publish_converted_build blocked` | warn |
| 修正後 publish | `data/build/<id>.json` 生成 1.0；BD Manager reload 可開啟；`publish_converted_build ok` | info |

## 成果

### Step 4 implementation result

- 新增 `build_conversion.rs`：BD Manager 可透過 `convert_build_draft` 讀取 `.drafts/<id>.json`，依 runtime `data/catalog.db` 建立 gems / item bases / modifier families / areas 索引，將 draft-1 自由文字轉成 Build JSON 1.0 candidate。
- Conversion diagnostics 回傳 matched / low-confidence / unmatched；低信心與未匹配項會在 Draft detail UI 顯示，未匹配 ref 不會被替換成假 ref。
- 新增 `publish_converted_build`：發布前 Rust 端重新驗證 `schemaVersion: "1.0"`、`gemRefs`、`mainSkillRefs`、`baseRefs`、`modFamily`、`areaRef` 都存在於 catalog；空 ref 或無效 ref 會阻止寫入 `data/build/`。
- BD Manager Draft detail 新增 **轉成 1.0**、conversion summary、1.0 candidate 編輯表單與 **發布 1.0**；修正後使用既有技能、裝備、extraHints picker 編輯。
- 同步 `BUILD_JSON.md`、`BUILD_JSON_DRAFT.md`、`CREATE_BUILD.md`、`USER_GUIDE.md`、`ARCHITECTURE.md`，並更新 BD Manager i18n 文案。

### Step 4 verification

| 命令 | 結果 |
|------|------|
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass |
| `cargo test --manifest-path src-tauri/Cargo.toml build_conversion` | Pass |
| `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` | Pass |

### Step 5 acceptance notes

- 需人工在 BD Manager 匯入一份合法 draft-1，點 **轉成 1.0**，確認 `logs/bd_manager.log` 中有 `draft.convert.start`、`convert_build_draft start`、`convert_build_draft complete`、`draft.convert.result`。
- 需用含錯字或模糊名稱的 draft 確認 UI 顯示 low-confidence / unmatched，且 unresolved 未修正時 **發布 1.0** 被阻止並寫入 `draft.publish.blocked` 或 `publish_converted_build blocked`。
- 修正所有 refs 後發布，確認 `data/build/<id>.json` 生成且 BD Manager reload 可開啟，並確認 `publish_converted_build ok`。

### Step 4 followup（2026-05-26 測試回饋）

**現象**（使用者在 BD Manager zh-CN 模式試 `onboarding-sample.json` 時回報）：

1. 武器、副手無法「正常添加 / 選擇標籤」（category 下拉切換後立即被吞掉）。
2. 其他類型（戒指、項鍊、腰帶、鞋子、手套等）能選底材但「不能選詞綴」。
3. 建議：標籤（category）改用詞綴中 group / category 來定義。

**Root cause**：

- `src-tauri/src/bd_catalog.rs::slots_for_group_category()` 只在 `Body_Armours` / `Helmets` 不在的 match 區塊；group fallback 又只支援 zh-TW 的 `"護甲" if category == "鞋子"` 等字面分支，**zh-CN 直接沒有對應**。
- 缺少對應後 `Body_Armours` 與 `Helmets` 從未進入 `slot_options`，BD Manager 對應槽位完全沒得選；其他類型雖然有 `slot_option`，但 `categoryByName`（在地化字串為 key）也會隨 locale 飄移。
- `BuildGearPlan` 沒有「使用者選的 category」欄位；`derivedGearMeta` 在 `baseRefs: []` 時 fallback 到 `slotOptions[0]`，導致武器/副手等多 label 槽切換 label 後立即被覆蓋。

**修法（與使用者建議對齊）**：

1. `bd_catalog.rs`：`GearSlotOption` / `GearCategoryCatalog` 多帶穩定 `category_slug`；slot 分派 `slots_for_category_slug()` 改為 slug-only，補 `Body_Armours -> body` 與 `Helmets -> helm`；`load_gear_catalog` 改以 `category_slug` 為 canonical key，affix 查表用 `base_category_slug(category_slug)` 保證跨屬性變體合併。新增 3 個單元測試。
2. `src/types.ts::BuildGearPlan` 新增 optional `categorySlug?: string`（穩定英文 slug）；`GearSlotOption` / `GearCategoryCatalog` 同步多 `categorySlug` 欄位。
3. `src-bd-manager/gearCatalogUtils.ts`：`indexGearCatalog` 多回傳 `categoryBySlug`；`derivedGearMeta` 優先讀 `plan.categorySlug` → `baseRefs` → `slotOptions` fallback。新增 `affixOptionsForCategorySlug` / `baseEntriesForCategorySlug` / `findSlotOptionBySlug`。
4. `src-bd-manager/GearPlanEditForm.tsx`：`applySlot` / `applyCategorySlug`（取代 `applyLabel`）把 `categorySlug` 寫進 plan；切回相同 category 時保留現有 affixes。
5. `src-bd-manager/characterOptions.ts::GEAR_SLOT_OPTIONS` 補 `helm`、`body`；三語 i18n 同步補 key。
6. `src-tauri/src/build_conversion.rs::convert_gear` 將首個 matched base 的 `category_slug` 前綴寫入轉換結果，讓 draft → 1.0 自動帶上 `categorySlug`。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pass（14 tests，其中 3 為 bd_catalog 新增） |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pass |
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass |

**仍需人工驗收**：

- 用 `onboarding-sample.json` 在 BD Manager 切 zh-TW / zh-CN / en 三個 locale，分別確認武器／副手 label 切換能保留、Body Armour / Helmet 槽能新增、所有十個槽都能挑底材與詞綴。
- 確認既有 1.0 build（無 `categorySlug` 欄位）載入仍正常，fallback 由 `baseRefs` 推導。

### Step 4 followup 2（2026-05-26 詞綴分類顯示）

**需求**（使用者）：BD Manager 與 Catalog Dev 都要按 source-type × generation-type 分類顯示詞綴。Catalog Dev 樹要顯示為 `單手武器 → 法杖 → 基礎 前綴 → ColdDamage`。範圍為 6 個 sub-category（normal / essence / perfect_essence × prefix / suffix）；`desecrated`（褻瀆詞綴 / 亵渎词缀）暫不出現在 BD Manager UI 但保留在 Catalog Dev 樹中。

> 修正紀錄：第一輪把 `desecrated` 中文標籤誤譯為「增幅」（遊戲內 mechanic 名）。poe2db 與社群既有譯名為「褻瀆詞綴」（zh-TW）／「亵渎词缀」（zh-CN），已於同段 followup 內回頭修正 `source_type_label` 與 `modifierSource.desecrated`。英文維持 `Desecrated`。

**Root cause（為何要改）**：

- `affix_options_by_category` 原本以 `(mod_family, generation_type)` 為去重 key，把同一個 `mod_family` 在 `normal` 與 `essence` 兩種 source 視為同一個 option，使用者無法精確指定來源。資料庫內單 Sceptres 就有 41 個 family 同時存在於兩個以上 source_type（如 `ColdDamage` 在 normal 與 essence 同時有，tier 範圍不同）。
- `catalog_dev_browse.rs::browse_modifiers` 把 `generation_type` 放在 `subtitle`，沒有作為樹層級，造成樹只有 3 層（group → category → mod_family）；同 mod_family 不同 source 在樹上會被視覺合併，無法稽核資料管線。

**修法**：

1. `src-tauri/src/bd_catalog.rs`：
   - 新增 `BD_MANAGER_MODIFIER_SOURCES = ["normal", "essence", "perfect_essence"]` 常數 + `modifier_source_order` 排序輔助。
   - `GearAffixOption` 新增 `source_type: String`；`affix_options_by_category` 去重 key 改成 `(mod_family, generation_type, source_type)`，並在迴圈內過濾 `desecrated`；輸出依 source order → generation_type → label 排序。
   - 新增單元測試 `affix_options_split_by_source_type`：驗 ColdDamage 在 Sceptres 出兩個 option（normal/essence）、`desecrated` 被過濾、`perfect_essence` 保留、排序穩定。
2. `src-tauri/src/catalog_dev_browse.rs`：
   - `browse_modifiers` SELECT 增 `source_type`；新增常數函式 `source_type_label(source_type, locale)` 提供 zh-TW / zh-CN / en 三語標籤（DB 內沒有對應 i18n string）；`group_path` 從 3 層改為 4 層 `[group, category, "{source} {generation}", mod_family]`。
   - 新增單元測試 `source_type_label_returns_localized_strings` 與 fallback 行為。
3. `src-tauri/src/build_conversion.rs::convert_gear`：affix output 若 draft 已附 `sourceType` 則 pass-through（draft schema 本身無此概念，僅未來相容用）。
4. `src/types.ts`：新增 `ModifierSourceType` 聯合型別；`BuildGearAffix` 補可選 `sourceType?`；`GearAffixOption` 鏡像補 `sourceType: ModifierSourceType`。
5. `src-bd-manager/gearCatalogUtils.ts`：新增 `BD_MANAGER_MODIFIER_SOURCES` 常數 + `splitAffixOptionsBySourceTab` 助手，輸出固定順序 6 tabs。
6. `src-bd-manager/GearPlanEditForm.tsx`：將原本平鋪的 `EditableMultiSelectField` 改成 6 顆 sub-tab + 動態渲染當前 tab 的 multiselect；新增寫回時自動帶 `(sourceType, generationType)`；舊資料（無 `sourceType`）歸入對應 `normal-{generationType}` tab。
7. `src-bd-manager/GearPlanCard.tsx`：summary card 顯示 `[基礎] / [精髓] / [EssencePerfect 精髓]` badge；affix 排序依 source order，方便玩家瀏覽。
8. `src-bd-manager/styles.css`：新增 `.bd-gear-affix-tabbar` / `.bd-gear-affix-tab` 樣式。
9. i18n（`src/i18n/bd-manager/{zh-TW,zh-CN,en}.ts`）：新增 `gear.affixSubTab.*`、`gear.affixSubTabCount`、`modifierSource.*` 三語字串。
10. Docs：`ARCHITECTURE.md` 更新 `load_catalog_dev_browse_summary` 與 `load_gear_catalog` 描述；`BUILD_JSON.md` 新增 `affixes[].sourceType` 欄位說明；`USER_GUIDE.md` 標註詞綴 sub-tabs 用法。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pass（17 tests，其中 3 為本回合新增：`affix_options_split_by_source_type`、`source_type_label_returns_localized_strings`、`source_type_label_falls_back_for_unknown_source`） |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pass |
| `npm.cmd run check:encoding` | Pass（388 files） |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass |

**仍需人工驗收**：

- BD Manager 開 `onboarding-sample.json`：法杖／弓／身甲／頭盔／戒指各看一次，確認 6 個 sub-tab 都能列出對應詞綴，計數 `已選 / 共` 顯示正確。
- 在 Sceptres 同時把 `ColdDamage` 同時加進 `基礎 前綴` 與 `精髓 前綴`：兩條都保留、summary card 各帶 `[基礎]` / `[精髓]` badge；存檔後 `data/build/*.json` 內 `affixes[]` 各帶 `sourceType: "normal"` / `"essence"`。
- 舊的 1.0 JSON（沒有 `sourceType`）載入後出現在 `基礎 {generationType}` tab；重新編輯該 affix 並切換 tab 後 `sourceType` 寫入。
- Catalog Dev → modifiers，切到 zh-TW / zh-CN / en 三個 locale，確認樹層次 `{group} → {category} → 基礎 前綴 / 精髓 前綴 / EssencePerfect 精髓 前綴 / 褻瀆詞綴 前綴（zh-TW）／亵渎词缀 前缀（zh-CN）／Normal Prefix / Essence Prefix / Perfect Essence Prefix / Desecrated Prefix → {mod_family}`；ColdDamage 在 Sceptres 同時出現於 `基礎 前綴` 與 `精髓 前綴`；`perfect_essence` 因資料極少（Sceptres 僅 1 筆 `AuraEffect` 後綴），多數 category 不會看到該分支。

### Step 4 followup 3（2026-05-26 Catalog Dev 詞綴模板化葉節點）

**需求**（使用者）：Catalog Dev 樹的最後一層原本以 `mod_families` 為葉節點，但同一個 `mod_families`（例如 Wands 的 `WeaponDamageTypePrefix`）會展開成多個語意上不同的詞綴文本（如「增加 #%法術傷害」「增加 #%火焰傷害」「獲得相當於傷害 #% 的額外火焰傷害」⋯⋯）。要求 Catalog Dev 直接以「詞綴」為葉節點顯示，**hide complexity** 不再讓玩家看到 `modifier_family` 與 `tags`。Wands `基礎 前綴` 預期應有 11 個詞綴葉節點（對應使用者列出的 11 條詞綴模板）。

**Root cause**：`browse_modifiers` 把 `mod_families` 當作 `group_path` 第 4 層，導致同 family 不同詞綴模板的 tier 全部塞進同一個樹節點。實際資料庫裡 `mod_text` 內含 `(N-N)` 範圍與裸數字，不同 tier 的同詞綴會因數字不同被誤判為不同葉節點；若直接以 `mod_text` 分組則會出現 ~40 個葉節點。

**修法**：

1. `src-tauri/src/catalog_dev_browse.rs`：
   - 新增純函式 `templatize_mod_text(text: &str) -> String`：以字元掃描將 `(N-N)` 範圍與裸數字統一替換為 `#`（支援 EN/EM dash、`%`、`.`、`,`、空白），不引入 `regex` 依賴；對非數字 `(...)`（如 flavour text）保持原樣；對已模板化字串具冪等性。
   - 新增私有 struct `ModifierBucket`：以 `(category_slug, source_type, generation_type_id, templatize(raw mod_text))` 為桶 key 收斂同範本的所有 tier；桶以最早出現的最低 `tier_number` row 為代表，沿用其 `record_key` 作為 `entry.id`（保持 4 段格式 `category_slug|mod_families|tier_number|generation_type_id`，舊 detail 載入路徑相容）。
   - `browse_modifiers` 重構：SQL 多撈 `requirement_level`；改為單次掃描 → 收桶 → 模板化標籤 → 排序輸出。`group_path` 從 4 層 `[group, category, "{source} {gen}", mod_family]` 改為 3 層 `[group, category, "{source} {gen}"]`，葉節點即 `entry.display_name`（模板字串）；entry `subtitle` 顯示 `T{min}-T{max} · lvl {min}-{max}` 區間；`order` 設為 `-min_level` 讓高等級模板先出。
   - `modifier_detail` 重構：先用 entry id 取出代表 row → 推導模板 → 第二次查詢同 `(category_slug, source_type, generation_type_id)` 全部 row，在 Rust 端再用 `templatize_mod_text` 過濾出同模板的 tier，輸出 `template / group / category / sourceType / generationType / tierRange / levelRange / tierCount / modFamilies / tags / tier1 / tier2 / …` 欄位。`modFamilies` 改顯示集合（同模板可跨 family，例如 `WeaponDamageTypePrefix` + `WeaponSpellDamagePrefix`）。
   - 新增 5 個 Rust 單元測試：`templatize_collapses_zh_tw_ranges_to_hash` / `templatize_collapses_english_ranges_to_hash` / `templatize_collapses_bare_numbers_too` / `templatize_is_idempotent_and_leaves_non_numeric_parens_alone` / `templatize_buckets_the_user_examples_to_distinct_templates`（後者用使用者列出的 11 條 wand 詞綴模板，斷言模板化後不會發生碰撞）。
2. 前端無需改動：`CatalogBrowseList.tsx` 已經以 `entry.groupPath` 長度動態生成樹層級，3 層或 4 層皆可直接消費。
3. `docs/ARCHITECTURE.md`：`load_catalog_dev_browse_summary` 行更新為 3 層樹 + templatize 行為說明。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pass（22 tests，本回合新增 5 個 templatize 測試） |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --lib --tests -- -D warnings` | Pass |
| `npm.cmd run check:encoding` | Pass（388 files） |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass |

**仍需人工驗收**：

- Catalog Dev → modifiers，於 zh-TW 下展開 `單手武器 → 法杖 → 基礎 前綴`，葉節點數量應 ≈ 11 條詞綴（與使用者列出列表一致），每條 `subtitle` 顯示對應 tier 與等級區間。
- 點開「#% 法術傷害提高」detail：`tierRange` / `levelRange` 顯示合理區間、`tierCount` ≥ 2、`tier1` / `tier2` / … 列出各階梯實際 mod_text（含 rolled 範圍）；`modFamilies` 欄位若同模板跨多 family 應同時列出。
- 切到 zh-CN / en：相同葉節點數量、相同 tier 階梯（label 翻譯隨 locale 變動）；詞綴順序在同一 `{source} {gen}` 子樹內保持穩定。
- 切到 `essence` / `desecrated` 子樹：每個葉節點都應對應到資料庫實際存在的詞綴模板（不出現 mod_families 字串）。

### Step 4 followup 4（2026-05-26 BD Manager 詞綴 picker 模板化）

**需求**（使用者）：BD Manager 詞綴 sub-tab 下，要和 Catalog Dev 一樣顯示「詞綴模板」為葉節點，而不是 `modifier_family`。例如法杖 `基礎 前綴` tab 應該列出「#% 法術傷害提高」「增加 #% 火焰傷害」⋯⋯ 等獨立選項，而不是把同 family 的多個詞綴模板鎖死成一個 `WeaponDamageTypePrefix` 選項。

**Root cause**：`affix_options_by_category` 以 `(mod_family, generation_type, source_type)` 為去重 key；Wand `WeaponDamageTypePrefix` 含 5 條不同 templated mod_text 但只會輸出 1 個 picker option，使用者無法區分。前端 `AffixSubTabField` 用 `affix.modFamily` 當 multiselect value，更進一步把同 family 不同模板的詞綴鎖死於同一 chip。

**修法**：

1. `src-tauri/src/catalog_dev_browse.rs`：`templatize_mod_text` 由 `pub(crate)` 提升為 `pub`，供 `bd_catalog` 共用同一份模板化規則。
2. `src-tauri/src/bd_catalog.rs`：
   - `GearAffixOption` 新增 `template: String` 欄位（locale-stable templated mod_text）。
   - 重寫 `affix_options_by_category`：dedupe key 改為 `(template, generation_type, source_type)`；空 mod_text fallback 到 `name_text`、再 fallback 到 `mod_family` 字面（保留 legacy 行為）；其餘 filter / 排序邏輯不變。代表 row 採桶內最早出現的 row（資料源 JSON 已按 tier 排序，等同 catalog dev follow-up 3）。
   - 更新測試 `affix_options_split_by_source_type`：新增斷言 `option.template` 非空且等於 `option.label`。
   - 新增測試 `affix_options_split_by_template_within_family`：Wand `WeaponDamageTypePrefix` fixture（4 row：兩條同模板的 T1/T2 + 兩條不同模板），期望輸出 3 個 option 且各自 `template` 不同、`mod_family` 全部相同。
3. `src/types.ts`：
   - `GearAffixOption` 增 `template: string`。
   - `BuildGearAffix` 增 optional `template?: string`，含 JSdoc 說明 locale-stable 角色 + 1.0 fallback 行為。
4. `src-bd-manager/GearPlanEditForm.tsx::AffixSubTabField`：
   - 新增 `LEGACY_KEY_PREFIX = "legacy:"` 與 `affixPickerValue(affix, tab)` helper：modern affix（`template` 命中 tab options）用 template 當 multiselect value；legacy affix（無 template 或 template 未命中）退到 `legacy:{modFamily}`。
   - 重寫 picker 渲染：catalog options 用 `option.template` 當 value、`option.label`（同 template）當 label；legacy chip 用 `legacy:{modFamily}` 當 value、label 加 `[legacy]` 前綴提示需要重選。
   - 重寫 onChange：解析 value 前綴；`legacy:` → 從 `tabSelected` 取回原 affix（保留任何手動欄位）；template 字串 → 構造 modern affix `{ modFamily, generationType, sourceType, template }`；找不到的 value 過濾掉。
5. `src-bd-manager/GearPlanCard.tsx::affixDisplay`：display label 解析優先比 `(template, sourceType)`，再 fallback 比 `(modFamily, sourceType)`；都不命中時 fallback 順序為 `affix.template → fallbackAffixLabel(modFamily)`，保證任何狀態都有可讀字串。
6. `src-tauri/src/build_conversion.rs::convert_gear`：比照 `sourceType` pass-through，若 draft affix 帶 `template` 字串就轉寫到輸出 affix object，保持 lossless（draft schema 目前無此概念，純為未來相容預留）。
7. Docs：
   - `BUILD_JSON.md`：在 `affixes[]` 欄位表新增 `affixes[].template` 行。
   - `ARCHITECTURE.md::load_gear_catalog`：補上 follow-up 4 template 模板化說明（共用 `catalog_dev_browse::templatize_mod_text`、`GearAffixOption.template` / `BuildGearAffix.template?` 雙端對應、legacy 1.0 fallback 行為）。
   - `USER_GUIDE.md`：在「詳情／編輯 → 詞綴 sub-tabs」段補上「詞綴模板」說明與 legacy chip 行為。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pass（23 tests，本回合 BD 新增 `affix_options_split_by_template_within_family`、`affix_options_split_by_source_type` 加 template 斷言；其他既有測試不受影響） |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --lib --tests -- -D warnings` | Pass |
| `npm.cmd run check:encoding` | Pass（388 files） |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass（TypeScript 嚴格類型通過：新欄位純增量，舊 build JSON 無 `template` 可被 BD Manager 載入） |

**仍需人工驗收**：

- BD Manager 開 `onboarding-sample.json` → Wands / Sceptres 等武器：`基礎 前綴` tab 應列出多條詞綴模板（例：法杖 `基礎 前綴` ≈ 11 條，含「#% 法術傷害提高」「增加 #% 火焰傷害」等），與 Catalog Dev 葉節點一致；計數 `已選 / 共` 隨之變大。
- 在同一 family（如 `WeaponDamageTypePrefix`）下同時選兩條不同模板（如「#% 法術傷害提高」+「增加 #% 火焰傷害」）：兩條都保留、summary card 兩條都帶各自 template label 與 source badge；存檔後 `data/build/*.json` 內兩個 affix object 都帶 `modFamily: "WeaponDamageTypePrefix"`、`template` 為各自字串。
- 載入既有 1.0 build（無 `template`）：
  - 若 `modFamily` 在當前 tab 對應唯一模板 → 自動套用，picker 顯示 catalog label，存檔後 affix 多出 `template` 欄位。
  - 若對應多模板 → 顯示 `[legacy] {modFamily fallback}` chip，picker 內可以選擇保留或刪除；玩家若想升級需先刪除再從模板列表挑一條。
  - 若對應 0 模板（catalog 端已移除該 family）→ 仍顯示 `[legacy] {modFamily}` chip 不丟資料。
- Catalog Dev 一側不受影響：modifiers 樹葉節點數量、subtitle、`tierN` 欄位皆與 follow-up 3 一致（共用 `templatize_mod_text` 純函式，無副作用）。

### Step 4 followup 5（2026-05-26 affix picker UX revert + onboarding-sample 重生）

**需求**（使用者）：BD Manager 詞綴 picker 還是不能選詞綴。實際要的 UX 是「和底材一樣」的單一欄位 + 一個多選 modal，modal 內呈現的列表要和 Catalog Dev 一致。同時 `data/build/onboarding-sample.json` 需要重生為合法 1.0 sample（補上 follow-up 2/4 新增的 `categorySlug` / `sourceType` / `template` 欄位、修掉對不上 catalog 的 `modFamily`）。

**Root cause**：

1. Follow-up 2 把 picker 改成 6 個 sub-tab 是過度設計——使用者期待的 UX 是單欄位（mirror 底材），6-tab 把詞綴選擇切碎了，每個 tab 內各自能挑但跨 tab 的詞綴對使用者「看起來像不同元件」。
2. Follow-up 4 的 picker 雖然 dedupe 改成 template，但對 legacy 1.0 affix（無 `template`，只有 `modFamily`）沒有自動解析；當 `modFamily` 在當前 category 對應**唯一** template option 時應該隱性升級而非掛 `[legacy]` chip。
3. 既有 `data/build/onboarding-sample.json`：
   - `modFamily: "LocalIncreasedAttackSpeed"` 在 catalog.db 不存在（實際 family 是 `IncreasedAttackSpeed`，無 `Local` 前綴），picker 永遠對不上。
   - 無 `categorySlug`、`sourceType`、`template`：載入後 derived 路徑能跑但 picker 看不到對應 catalog option。

**修法**：

1. `src-bd-manager/gearCatalogUtils.ts`：
   - 刪除 `splitAffixOptionsBySourceTab`、`AffixSubTab*`、`SUB_TAB_I18N_KEY`、`AFFIX_SUB_TAB_GENERATION_TYPES`（廢棄符號，現存依賴只剩 task doc 歷史紀錄）。
   - 新增 `affixSubTabI18nKey(sourceType, generationType)`、`affixOptionValue(option)`、`parseAffixOptionValue(value)`、`flatAffixPickerOptions(options, t)`、`AffixPickerOption` 等 API。`affixOptionValue` 採 `${sourceType}|${generationType}|${template}` 作為 picker multiselect 的 opaque key（locale-stable、跨 source 不衝突）。`flatAffixPickerOptions` 回傳排好序的 picker rows（`BD_MANAGER_MODIFIER_SOURCES` × `prefix→suffix` × template 字母升序），label 形如 `[基礎 前綴] # 至 # 物理點傷`。`AFFIX_GENERATION_TYPES = ["prefix", "suffix"]` 保留為 module-public 排序常數。
2. `src-bd-manager/GearPlanEditForm.tsx`：
   - 移除 6-tab UI、`activeTabId` state、`useMemo` 包裝 `splitAffixOptionsBySourceTab`、`AffixSubTabField` 元件、`affixBelongsToTab` helper。
   - 改為單一 `EditableMultiSelectField label={t("gear.fieldAffixLabel")}`，options 來自 `flatAffixPickerOptions(affixOptions, t)`，加上每個無法解析的 affix 作為 `legacy:{modFamily}` chip（label `[legacy] {fallback}`）。
   - 新增 `affixPickerValue(affix, pickerOptions)`：modern affix（template+source+gen 完全匹配）→ `affixOptionValue(option)`；legacy 1-to-1（modFamily + generationType + (effectiveSource=normal) 對應唯一 option）→ 該 option 的 value（隱性升級）；其他 → `legacy:{modFamily}` chip。
   - onChange 解析回值：`legacy:` prefix → 從 `plan.affixes` 回頭取原 affix（保留任何手動欄位）；opaque value → 經 `parseAffixOptionValue` 拿出 `(sourceType, generationType, template)` 再從 `pickerOptions` 取 `modFamily` 組成 modern affix。
3. `src-bd-manager/styles.css`：刪除 `.bd-gear-affix-tabs` / `.bd-gear-affix-tabbar` / `.bd-gear-affix-tab*` 等 sub-tab 樣式，保留註解說明（避免之後若有人 grep 找不到）。
4. `data/build/onboarding-sample.json` 重生：
   - 補 `gear[].categorySlug: "Bows"`、`gear[].weaponSet: "set1"`、`gear[].id: "demo-bow"`、`gear[].slot: "weapon"`（既有），baseRefs 用 catalog.db 驗證過的 slug（`Bows|Crude_Bow`、`Bows|Shortbow`、`Bows|Recurve_Bow`，**注意是 `Shortbow` 不是 `Short_Bow`**）。
   - prefix：`{modFamily: "PhysicalDamage", generationType: "prefix", sourceType: "normal", template: "# 至 # 物理點傷"}`。
   - suffix：`{modFamily: "IncreasedAttackSpeed", generationType: "suffix", sourceType: "normal", template: "增加 #% 攻擊速度"}`（修掉原本不存在的 `LocalIncreasedAttackSpeed`）。
   - 其他欄位（character、stages、skillLinks、extraHints）維持不變。
5. Docs：`USER_GUIDE.md` 把「詞綴 sub-tabs」段改寫為「單一詞綴欄位 + 標籤化模態框」。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pass（23 tests，無變更） |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --lib --tests -- -D warnings` | Pass |
| `npm.cmd run check:encoding` | Pass（388 files） |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass（TS strict：原本 `affix` 參數未使用會 TS6133，已改 `_affix`） |

**仍需人工驗收**：

- 打開 BD Manager → 載入 `onboarding-sample.json` → 點 bow 卡片 **編輯**：
  - 應該看到單一「詞綴」欄位（與「底材」欄位同樣樣式），不再有 6 個 tab。
  - 點 **編輯** 開 modal：modal 內列出 Bows 所有 BD-visible 詞綴模板（normal/essence/perfect_essence × prefix/suffix，按本地化 source/gen prefix 分組排序，例 `[基礎 前綴] # 至 # 冰冷點傷`、`[基礎 前綴] # 至 # 物理點傷`、… `[基礎 後綴] +# 點敏捷`、… `[精髓 前綴] # 至 # 冰冷點傷`、…）。
  - 已選清單：兩條 affix 都對得上 catalog（`PhysicalDamage` template、`IncreasedAttackSpeed` template），picker 顯示為正常勾選的選項而非 `[legacy]` chip。
- 在 modal 內勾選一條新詞綴（如 `[基礎 後綴] +#% 暴擊率`）→ 確定 → 卡片 summary 顯示三條 affix 都帶 `[基礎]` badge + templated 文字；存檔後 `data/build/onboarding-sample.json` 新增的 affix 應同時帶 `modFamily` / `generationType` / `sourceType` / `template`。
- 載入舊 1.0 build（沒有 `template` 也沒有 `sourceType` 的 historical sample）：若 `modFamily` 在當前 category 對應唯一 normal-tab option 應該自動勾選對應模板，存檔後寫回 `template`；對不上的會保留 `[legacy]` chip。
- Catalog Dev 一側不受影響（templating 共用純函式，未動 Rust 後端）。

### Step 4 followup 6（2026-05-26 picker modal 永遠顯示「此分類尚無 catalog 詞綴」regression fix）

**需求**（使用者）：follow-up 5 後 BD Manager 依然不能選詞綴——不管挑哪個槽位、開哪個 affix picker modal，內容永遠是「此分類尚無 catalog 詞綴」空訊息。`onboarding-sample.json` 內容已是合法 1.0，沒有 legacy 欄位。

**Root cause**：`bd_catalog::affix_options_by_category` / `load_modifier_families` 把 catalog SQLite row 的 `generation_type` 欄位（**本地化**字串：zh-TW 下是 `"前綴"` / `"後綴"`、en 下是 `"Prefix"` / `"Suffix"`）直接寫進 `GearAffixOption.generationType`。前端 `flatAffixPickerOptions` 在 `gearCatalogUtils.ts` 內檢查 `option.generationType !== "prefix" && option.generationType !== "suffix"` 就 `continue`——所有選項都不是英文穩定值，因此 picker 在 zh-TW / zh-CN / en 任何 locale 下都會被全部過濾掉，modal 顯示空訊息。`BuildGearAffix.generationType` schema（`docs/BUILD_JSON.md`）規定是 `"prefix" | "suffix"`；同一份 catalog row 也已有 `generation_type_id`（穩定英文）。`build_conversion.rs` 早就讀 `generation_type_id`（line 601 / 620 寫入 `BuildGearAffix.generationType`），整套資料管線只有 `bd_catalog.rs` 兩個函數讀錯欄位。

**修法**：

1. `src-tauri/src/bd_catalog.rs`：
   - `affix_options_by_category`：`entry.get("generation_type")` 改為 `entry.get("generation_type_id").or_else(|| entry.get("generation_type"))`，優先讀穩定英文 ID；fallback 到舊欄位讓只有 `generation_type` 的測試 fixture 仍可運作。
   - `load_modifier_families`：同上修法（雖然目前 `useModifierFamilies` 沒被 BD Manager 載入，但保持兩函數同步，避免未來再開新 picker 又踩到同一坑）。
2. `src-tauri/src/bd_catalog.rs` test fixtures：`sample_modifiers` / `sample_sceptre_modifiers` / `sample_wand_template_modifiers` 內 14 個 modifier row 全部加上 `"generation_type_id": "prefix"` / `"suffix"`，並把舊 `"generation_type"` 改為本地化 `"前綴"` / `"後綴"`，**模擬 production catalog SQLite 真實 row shape**。這樣若有人未來把讀取邏輯回退回 `entry.get("generation_type")`，現有測試（含 `assert_eq!(option.generation_type, "prefix")`）就會立刻 fail。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --lib bd_catalog`（cwd = `src-tauri`） | Pass（5 tests：`affix_options_split_by_template_within_family`、`affix_options_split_by_source_type`、`category_lookup_matches_attribute_suffixed_modifiers`、`slot_options_include_body_and_helm`、`slots_for_category_slug_covers_armour_and_accessories`） |
| `cargo clippy --all-targets -- -D warnings`（cwd = `src-tauri`） | Pass |
| `npm.cmd run check:format` | Pass（含 `check:encoding` 388 files + `cargo fmt --check`） |
| `npm.cmd run build` | Pass（tsc + vite，未變更前端） |

**仍需人工驗收**：

- 重啟 dev server：`npm.cmd run tauri -- dev`，BD Manager → 載入 `onboarding-sample.json` → 編輯 bow → 點「詞綴」欄位的 **編輯**：modal 應出現 Bows 所有 BD-visible 詞綴模板（normal/essence/perfect_essence × prefix/suffix），label 形如 `[基礎 前綴] # 至 # 物理點傷`、`[基礎 後綴] 增加 #% 攻擊速度`，**不再顯示「此分類尚無 catalog 詞綴」**。
- 切換 zh-CN / en locale 重開：modal 內容隨 locale 翻譯；選項分組順序穩定（normal-prefix → normal-suffix → essence-prefix → … → perfect_essence-suffix）。
- 翻其他 categorySlug（Wands、Sceptres、Body_Armours_str_dex、Helmets_str、Boots_str_dex、Rings 等）：每個槽位的 modal 都列出對應 BD-visible 詞綴模板，非空。
- 既有 onboarding sample 兩條 affix（`PhysicalDamage` template、`IncreasedAttackSpeed` template）在 picker 內顯示為正常勾選的選項，**不掛 `[legacy]` chip**；存檔後 JSON 內容不變。

### Step 4 followup 7（2026-05-26 source-priority dedup + attribute_codes display + chip drag-and-drop）

**需求**（使用者）：follow-up 6 修好之後 BD Manager picker 可以顯示詞綴了，但出現三個新問題：

1. **重複出現**：同一詞綴可從多個 source 取得（如 `+# 冰冷點傷` 同時存在於 `normal` 與 `essence`），picker 內就會看到兩條近似的選項。期望：`[基礎 前綴]` / `[基礎 後綴]` 中存在的，不在 `[精髓 前綴]` / `[精髓 後綴]` 中顯示。
2. **屬性壓平錯誤**：`+# 力量` 應該顯示為 `[基礎 後綴] [力，力敏，力智] +# 力量`（列出所及的 attribute variant），原實作把所有變體合併成 `Body_Armours` 一條，attribute 資訊全丟失。只有「該詞綴出現在 base 的所有 attribute variant 上」時才能省略屬性標籤。
3. **無法排序**：使用者選完詞綴後沒有任何方式調整順序，但寫回 BD JSON 的 `affixes[]` 順序對使用者編輯體驗很重要（先看哪條、想保留哪條都需要排序）。

同時希望順手把 `bd_catalog.rs` 與 `catalog_dev_browse.rs` 共享的 modifier 讀取邏輯抽到一個共用模組，避免兩邊各自演化。

**Root cause** / **設計決策**：

- 重複 = `affix_options_by_category` 的 dedupe key 之前是 `(template, generation_type, source_type)`，source_type 本身就是 key 的一部分，所以同一個 template 不會合併跨 source。
- 屬性壓平錯誤 = 之前 attribute_codes 沒有對應欄位，只把 `Gloves_str_dex` → `Gloves` 直接 strip 掉就丟到同一 base bucket，使用者根本看不到屬性。
- 無法排序 = `MultiSelect` 的 chip row 是純粹的 click-to-remove；沒有任何 reorder UI。

**修法**：

1. 新增 `src-tauri/src/storage/catalog/sqlite/modifier_query.rs`：定義 `ModifierRow` struct + `read_modifier_rows(conn, locale)` + 共用 helpers `templatize_mod_text` / `normalize_generation_type_id` / `base_category_slug` / `extract_attribute_code` / `attribute_code_rank`。所有 i18n 解析、generation_type_id 正規化在這一層完成；下游（`bd_catalog` / `catalog_dev_browse`）只看到已正規化的 typed row，不再各自解析 JSON / Value。
2. `bd_catalog.rs::affix_options_by_category` 重寫：
   - 輸入改為 `&[ModifierRow]`；buckets 仍以 `(base_slug, source_type, generation_type, template)` 收集，並額外記錄每個 bucket 對應的 `HashSet<attribute_code>`，以及每個 `base_slug` 在 catalog 中出現過的 `HashSet<attribute_code>`（`attr_universe`，給 universal-tag 判斷用）。
   - **P3 source-priority dedup**：buckets 收完後再以 `(base_slug, generation_type, template)` 為 key 跑一輪 dedup，保留 `modifier_source_order` 最小的 source（順序 `normal > essence > perfect_essence`）；被淘汰的桶整體丟棄，attribute_codes 不合併到優勝桶（嚴格符合「`[基礎]` 中存在的不在 `[精髓]` 中顯示」語意）。
   - **P3-ext attribute_codes**：對每個優勝桶，取桶內 attribute_codes 排序（`attribute_code_rank`：`str < dex < int < str_dex < str_int < dex_int < str_dex_int`），寫入新加的 `GearAffixOption.attribute_codes: Vec<String>`；若桶覆蓋 `attr_universe`（或 base 的 universe size ≤ 1，例 `Bows`）就清空成 `vec![]`，前端不顯示屬性標籤。
3. `bd_catalog.rs::load_modifier_families` / `load_gear_catalog`：改走 `load_modifier_rows_for_bd()` 拿 typed rows（透過 `catalog_db().connection()` + `read_modifier_rows`），不再 `read_catalog_json(CatalogResource::Modifiers)`；info-level diagnostic 全部 downgrade 到 debug（follow-up 6 引入時為了 root-cause 故意拉到 info，picker 已修好不需要這麼吵）。
4. `catalog_dev_browse.rs`：local `templatize_mod_text` 刪除，從 `crate::storage::templatize_mod_text` import 共用版本；`browse_modifiers` 的 `info!` histogram log downgrade 到 `debug!`。其 SQL 仍保留（需要 `group_name` raw 值做 section_id；改用 `read_modifier_rows` 反而需要先把 raw 值加進 `ModifierRow`，多此一舉）。
5. `src/types.ts::GearAffixOption`：加 `attributeCodes: string[]` 欄位（**顯示用，不寫入 BD JSON**）。
6. `src-bd-manager/gearCatalogUtils.ts::flatAffixPickerOptions`：用 `formatAttributeTag(option.attributeCodes, t)` 把 `["str","str_dex","str_int"]` → `[力, 力敏, 力智]` 插入 label 中（位置在 `[基礎 後綴]` 與 templated mod_text 之間），universal 詞綴（`attributeCodes` 為空）保持原 label 格式。每個 attribute_code 對應 i18n key `gear.attributeCode.<code>`。
7. `src/i18n/bd-manager/{zh-TW,zh-CN,en}.ts`：新增 `gear.attributeCode.{str,dex,int,str_dex,str_int,dex_int,str_dex_int}`（中文：`力/敏/智/力敏/力智/敏智/力敏智`；英文：`Str/Dex/Int/Str-Dex/...`）。同時補 `multiSelect.removeChip`（chip 上的 `×` 按鈕 aria-label）。
8. `src-bd-manager/components/MultiSelect.tsx`：chip row 重寫為支援 HTML5 native drag-and-drop 的 `<div className="bd-chip">`，內含 `<span className="bd-chip-label">{label}</span>` + `<button className="bd-chip-remove">×</button>`；`dragstart` / `dragover` / `drop` / `dragend` 透過 `moveItem` 純函式 reorder `selected` 陣列。新增 `reorderable?: boolean`（預設 true）以及 `showSelectedChips?: boolean`（預設 true；affix 場景傳 `false`，因為卡片清單已是排序真相）。
9. `src-bd-manager/styles.css`：新增 `.bd-chip--draggable` / `.bd-chip--dragging` / `.bd-chip--drop-target` / `.bd-chip-remove` 等 class（用 `#8ab4f8` accent + `grab` cursor），`.bd-chip` 改為 `inline-flex` 容納 label + remove button。同時新增 `.bd-affix-card-list` / `.bd-affix-card` / `.bd-affix-card--draggable` / `.bd-affix-card--dragging` / `.bd-affix-card--drop-target` / `.bd-affix-card--legacy` / `.bd-affix-card-handle` / `.bd-affix-card-label` / `.bd-affix-card-remove` 為內嵌卡片清單樣式（row layout，整張卡可拖、`⋮⋮` 顯示拖把、× 按鈕停止冒泡避免誤觸 drag）。

**Follow-up 7 P4 v2（卡片化）**：原本 P4 把 chip row 放在 picker modal 內，使用者反映「並沒有看到 chip」——因為 chip row 藏在 modal 底部、且要先點「編輯」開 modal 才會出現。改為在 gear plan 編輯視圖**內嵌**一個「Affix Card List」，每個已選詞綴渲染成整列的卡片（draggable，含 `[基礎 後綴] [力, 力敏, 力智] +# 力量` 完整 label、`⋮⋮` 把手、`×` 移除），picker modal 則改為只負責「新增 / 移除」，內部 chip row 經 `showSelectedChips={false}` 隱藏避免重複。

10. `src-bd-manager/components/useDragReorder.ts`：將 P4 的 reorder 邏輯抽成 hook `useDragReorder<T, E>(items, onChange, debugContext?)`。**ad-hoc-019** 起改為 **pointer 拖拽**（5px 閾值、`elementsFromPoint`、`bd-ui-dnd` info log）；Tauri WebView2 上 HTML5 `dragover`/`drop` 不可靠。`moveItem` 純函式 export 給 `AffixChain`、`StageSkillTransitionSection` 等重用。
11. `src-bd-manager/components/MultiSelect.tsx`：改用 `useDragReorder` 抽掉內部 drag state；行為等價。
12. `src-bd-manager/components/EditableMultiSelectField.tsx`：新增 `showSelectedChips?: boolean` 透傳到 `MultiSelect`，預設 true 維持 base picker 等既有用法。
13. `src-bd-manager/GearPlanEditForm.tsx`：新增 `AffixCardList` 元件（vertical card list + `useDragReorder`），位於 `EditableMultiSelectField` 上方，inputs 為 `plan.affixes` + 預算好的 labels（從 `pickerOptions` 取，或 legacy fallback 顯示 `[legacy] {modFamily fallback}`），輸出 `onReorder` / `onRemove`；picker 的 `onChange` 改為 merge：保留現有 affix 的順序（讓拖拉結果不會被 modal 確認後重排），新勾選的接在尾端。`EditableMultiSelectField` 的 `label` 改為 `t("gear.affixPickerLabel")`（「新增 / 移除詞綴」），`emptyLabel` 改為 `t("gear.fieldAffixPickerEmptyLabel")`。
14. `src/i18n/bd-manager/{zh-TW,zh-CN,en}.ts`：新增 `gear.affixCardEmpty` / `gear.affixCardRemove` / `gear.affixPickerLabel` / `gear.fieldAffixPickerEmptyLabel` 四個鍵。

**驗證**：

| 命令 | 結果 |
|------|------|
| `cargo test --lib`（cwd = `src-tauri`） | Pass（43 tests，含新增的 `affix_options_source_priority_dedup` / `affix_options_keeps_essence_exclusive_template` / `affix_options_essence_outranks_perfect_essence` / `affix_options_attribute_codes_partial_coverage` / `affix_options_attribute_codes_empty_when_universal` / `affix_options_attribute_codes_empty_for_unsuffixed_base` 6 條 BD 端測試 + `modifier_query` 14 條 helper 測試） |
| `cargo clippy --all-targets -- -D warnings`（cwd = `src-tauri`） | Pass |
| `npm.cmd run check:format` | Pass（含 `check:encoding` 390 files） |
| `npm.cmd run build` | Pass（tsc strict + vite） |

**仍需人工驗收**：

- 重啟 dev server：`npm.cmd run tauri -- dev`，BD Manager → 開任一裝備 BD → 點任一槽位「詞綴」**編輯**：
  - 觀察重複：以前可能看到「[基礎 前綴] # 至 # 冰冷點傷」+「[精髓 前綴] # 至 # 冰冷點傷」兩條；現在應該只剩 `[基礎 前綴]` 那條（除非該模板真的沒有 normal 版本）。
  - 觀察 Gloves / Body_Armours / Boots / Helmets 等 attribute-suffixed 槽位：partial-coverage 詞綴（如 `+# 力量`）label 含 `[力, 力敏, 力智]`；全攻略覆蓋的詞綴（如 `+# 生命`）保持原 label 不加屬性標籤；Bows / Rings / Amulets 等 unsuffixed 槽位永遠不加屬性標籤。
  - 已選詞綴：在 gear plan 編輯視圖中央以**卡片**形式直接呈現（不在 modal 內），整張卡片可拖拉重新排序；順序立即反映；存檔後 `data/build/<id>.json` 的 `affixes[]` 順序也對應改變（schema 1.0 `affixes` 本來就是有序陣列）。卡片上的 × 按鈕可直接移除單一詞綴而不必開 modal。
- 既有 `onboarding-sample.json` 兩條 affix 仍正常勾選，不掛 `[legacy]` chip；存檔後 JSON 內容除順序外不變。
- Catalog Dev modifiers 樹：與 follow-up 3 行為一致（不受 BD 端 dedup / attribute_codes 影響），`browse_modifiers` 的 `info` log 不再每次點 modifier domain 都噴 histogram（轉成 `debug`）。

### Step 4 followup 8（2026-05-26 詞綴取代底材升級依據）

**需求**（使用者）：有些裝備升級不看 item base，而是一條詞綴本身非常重要。原本 Equipment 卡標題用角色等級從 `baseRefs` 推導「應該換哪個底材」；若被詞綴替代，則應顯示「目前等級應該找帶這條詞綴第幾 tier 的物品」。

**修法**：

1. Build JSON 1.0 `gear[]` 新增 optional `upgradeByAffix`（同 `BuildGearAffix` 結構）。缺欄位時保持舊語意；有欄位時 Overlay 裝備標題以這條詞綴的當級 tier 取代底材名稱。
2. `prepareBuildForSave` 的 gear 保留條件從「有 `baseRefs`」改為「有 `baseRefs`、`affixes` 或 `upgradeByAffix`」，避免 affix-driven 裝備被儲存正規化丟掉。
3. Rust `get_equipment_recommendation` 支援 `categorySlug` + `upgradeByAffix`：空 `baseRefs` 也能透過 category 計算 modifier tier；tier 查詢改優先使用 stable `generation_type_id`，並可依 `sourceType` / `template` 精確匹配。
4. BD Manager `GearPlanEditForm` 在詞綴鏈下新增「升級依據」下拉：預設「依底材等級升級」，也可從已選詞綴中挑一條；刪除該詞綴時會自動清除 `upgradeByAffix`。Summary card 顯示目前升級依據。
5. `onboarding-sample.json` 補一條 `upgradeByAffix` 範例；同步 `BUILD_JSON.md`、`BUILD_JSON_DRAFT.md`、`CREATE_BUILD.md`、`USER_GUIDE.md`、`ARCHITECTURE.md`。

**驗證**：

| 命令 | 結果 |
|------|------|
| `npm.cmd run build` | Pass |
| `cargo check --manifest-path src-tauri/Cargo.toml` | Pass |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | Pass（43 tests） |
| `npm.cmd run check:format` | Pass（含 `check:encoding` 392 files + `cargo fmt --check`） |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Pass |

**仍需人工驗收**：

- BD Manager → 開 `onboarding-sample.json` → 編輯 bow：確認「升級依據」下拉可在「依底材等級升級」與已選詞綴之間切換；選詞綴後存檔 JSON 寫入 `upgradeByAffix`。
- Overlay 綁定 `onboarding-sample.json` 並設定角色等級：Equipment 卡 bow 標題應顯示升級依據詞綴 + tier，而不是只顯示當前底材。

## Step 5 acceptance

**Result**：Accept（2026-05-26）。

**Log verification**：

| 驗收點 | Log 對照 | 結果 |
|--------|----------|------|
| BD Manager 載入 sample | `logs/bd_manager.log`：`bd-ui-editor load.begin` / `load.ready` for `onboarding-sample.json` | Pass |
| 裝備 catalog / 詞綴 picker 可用 | `logs/bd_manager.log`：`affix.picker.snapshot` 顯示 `catalogHit: true`、`affixOptionsCount: 27`、`pickerOptionsCount: 27`、`sourceTypes: normal/essence/perfect_essence` | Pass |
| 詞綴 chip 排序 | `logs/bd_manager.log`：`bd-ui-dnd`（info）`pointerdown` → `drag.start` → `pointerover.first` → `pointerup {"applied":true}` → `affix.reorder`；transition bucket 同理 `context=transition-gem` → `transition.reorder`（pointer 路徑，非 HTML5 DnD） | Pass |
| Published build 保存 | `logs/bd_manager.log`：`bd-ui-editor save.begin`、`bd-rust-build save_build_info file=onboarding-sample.json`、`bd-ui-editor save.ready` | Pass |
| 錯誤檢查 | tail 120 行未見 `WARN` / `ERROR` | Pass |

**Acceptance result**：

- `onboarding-sample.json` 的手動驗收存檔加入第二個 offhand / Sceptres 範例，`baseRefs: []` + `categorySlug: "Sceptres"` + `upgradeByAffix`，正好覆蓋「不看底材、看詞綴 tier」的新語意。
- 暫時性 diagnostic log：本回合沒有新增需清理的一次性 trace；既有 BD Manager milestone log 保留。
- 狀態已回填至本 task doc 與 `SPRINTS.md`；變更合併 amend 進 I032-04 followups commit。
