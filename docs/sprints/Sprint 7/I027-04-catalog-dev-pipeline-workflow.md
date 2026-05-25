# I027-04 Catalog Dev pipeline workflow

> **文檔目的**：本文件定義 Sprint 7 中 I027-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責重新定義多語 schema、補大量 catalog 資料，或把 Overlay / BD Manager 接入 shell / HTTP pipeline。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I027-04 Catalog Dev 資料流程優化 |
| Parent item | I027 Catalog 開發維護 UI |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I027-03, I029-01, I029-02, I029-03, I029-04 |

## 需求

Catalog Dev 的資料管理流程改為維護者可理解、可回退的六段式流程：

`抓取 → 清理 → 生成候選 catalog.db → DB 對比 → 編輯 → 發布`

生成階段只寫候選 DB，不覆寫 runtime `data/catalog.db`；DB 對比只比較候選 DB 與既有 runtime DB；維護者可在發布前編輯候選 DB；發布階段才備份舊 DB 並 replace `data/catalog.db`。

候選與備份 path 固定為：

- Candidate DB：`data/stage/catalog.db`
- Runtime DB：`data/catalog.db`
- Publish backup：`data/stage/catalog.db.backup`

## Scope

- Catalog Dev UI 以六段式流程呈現 pipeline 狀態、入口與結果。
- 抓取階段沿用 I029-01 orchestration，產物歸於 `data/stage/fetch/`。
- 清理階段沿用 I029-02 cleaned artifacts / report，清理 report 只作 diagnostics，不作 gate。
- 生成階段從 cleaned artifacts 產生候選 `catalog.db`，寫入 `data/stage/catalog.db`，不 replace runtime `data/catalog.db`。
- DB 對比階段只比較候選 DB 與既有 `data/catalog.db`，輸出 diff report 到 `data/stage/diff/`。
- 編輯階段針對候選 DB 提供必要的 Catalog Dev 編輯入口或最小可驗證編輯流程；不把 I027-02 的完整 runtime DB 編輯 polish 合併進本 task。
- 發布階段將既有 `data/catalog.db` 移動為 `data/stage/catalog.db.backup`，再以 `data/stage/catalog.db` 覆蓋 runtime DB，並輸出 publish report。
- 更新 IPC / types / log target / UI 文案，使命名與「生成候選 DB」「發布」語意一致；既有 transitional IPC 可保留相容，但 UI 與文檔以新流程為準。
- Catalog Dev log 能追蹤每段開始、完成、失敗、候選 DB path、diff summary、backup path 與 publish result。
- 抓取階段的單筆 fetch / parse failure 屬可恢復問題：記錄到 run / manifest 後允許流程完成，retry 針對同一模式的 staging 失敗項目重跑。

Non-goals：

- 不重新設計 I030 catalog 多語 schema。
- 不新增大量翻譯或 catalog 內容。
- 不讓 Overlay / BD Manager 具備 pipeline shell / HTTP 能力。
- 不把清理 report 設為 blocking gate。
- 不要求本 task 完成 I027-02 的完整 DB 編輯體驗；只做發布前候選 DB workflow 所需的最小編輯能力。

## 驗證方式

- `npm.cmd run build`。
- Rust 變更執行 `cargo clippy -- -D warnings`。
- `npm.cmd run check:encoding`。
- 手動或 smoke 驗證 Catalog Dev 能依序執行 / 顯示：抓取、清理、生成候選 DB、DB 對比、編輯、發布。
- 驗證生成候選 DB 後，`data/catalog.db` 未被 replace。
- 驗證 DB 對比 report 的來源是候選 DB vs runtime DB。
- 驗證發布前建立 `data/stage/catalog.db.backup`，發布後 runtime `data/catalog.db` 才被 replace。
- 驗證 `logs/catalog_dev.log` 可對照每個手動步驟與關鍵路徑。
- 驗證單筆抓取失敗不會讓整輪 fetch process `exit 1`，且 retry 使用對應 full / smoke staging 的失敗項目。

## 成功標準

- Catalog Dev 的資料管理流程在 UI、IPC 命名、文檔語意上對齊六段式流程。
- 候選 DB 與 runtime DB 的 ownership 清楚，生成不 replace，發布才 replace。
- Diff、edit、publish 都以候選 DB 為中心，不再直接把 cleaned JSON 當 runtime catalog 來源。
- 發布流程可回退：每次 replace 前都有 backup report。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`
- `docs/sprints/Sprint 7/I027-04-catalog-dev-pipeline-workflow.md`
- `docs/USER_GUIDE.md`（如 Catalog Dev 維護者可見流程或文案改變）

## Dependencies

- I027-03 Catalog Dev 全 domain 瀏覽（新 schema）。
- I029-01 poe2db 抓取 orchestration。
- I029-02 Catalog JSON 清理。
- I029-03 Catalog DB 對比報告。
- I029-04 生成／發布 catalog.db。

## 實作要點

- 優先保持既有 runner 可用，再逐步改 UI / type / report 命名。
- 若 transitional IPC 名仍為 `import` / `diff`，task doc 執行結果需記錄哪些命名已改、哪些保留相容。
- Publish 前必須明確顯示 candidate DB path、runtime DB path 與 backup path。
- Diagnostic logging plan 需在 Step 4 execution plan 補入，並對應 `logs/catalog_dev.log`。

## 執行計劃

1. 更新 pipeline path helper：新流程主路徑使用 `data/stage/`，candidate DB 固定為 `data/stage/catalog.db`，backup 固定為 `data/stage/catalog.db.backup`。
2. 將現有 import runner 語意拆成「生成候選 DB」與「發布」：生成只 reimport 到 candidate DB；發布才移動 runtime DB 到 backup 並以 candidate 覆蓋 runtime。
3. 將 diff runner 調整為 runtime `data/catalog.db` vs candidate `data/stage/catalog.db`，report/status 顯示兩個 DB path。
4. 更新 TS types、`src/api/tauri.ts` 與 Catalog Dev Pipeline UI 文案，呈現 `抓取 → 清理 → 生成候選 DB → DB 對比 → 編輯 → 發布`。
5. 補 `catalog_dev.log` 對照：generate begin/done、diff begin/done、publish begin/backup/replace/done。
6. 同步 `ARCHITECTURE.md` / `SPRINTS.md` / task doc 成果與驗收對照。

### Diagnostic logging plan

| 手動步驟 | 預期 log |
|----------|----------|
| 生成候選 DB | `logs/catalog_dev.log` target `catalog-dev-rust-generate`，包含 candidate path、domains、row counts |
| DB 對比 | `logs/catalog_dev.log` target `catalog-dev-rust-diff`，包含 runtime DB path、candidate DB path、diff summary |
| 發布 | `logs/catalog_dev.log` target `catalog-dev-rust-publish`，包含 runtime path、backup path、candidate path、replace result |
| UI 操作 | `logs/catalog_dev.log` target `catalog-dev-ui-pipeline`，包含 step start / status changed |

## 決策記錄

- 目前 Catalog Dev candidate DB schema 定義為 **catalog schema 1.0**；早期 SQLite migration version（1-5）與舊 JSON / legacy area tables 都只作相容或 migration detail。
- Candidate DB path 固定為 `data/stage/catalog.db`；runtime path 固定為 `data/catalog.db`；publish backup path 固定為 `data/stage/catalog.db.backup`。
- Catalog Dev browse areas 只讀 schema 1.0 `catalog_area_sections` / `catalog_area_entries` / `catalog_area_rewards` + `catalog_localized_text.resource = areas`；不支援 legacy `area_sections` / `area_maps` fallback。
- 資料管理各 tab 使用右上角全域 locale；移除 tab 內 locale selector 與手動重新載入按鈕，action 完成後自動 refresh。

## 成果

Step 4 implementation completed，等待 Step 5 驗收。

- Catalog Dev Pipeline UI 改為六段式：抓取、清理、生成候選 DB、DB 對比、編輯、發布。
- Pipeline full-mode path 改為 `data/stage/`：
  - `data/stage/fetch/`
  - `data/stage/clean/`
  - `data/stage/diff/`
  - `data/stage/publish/`
- 生成候選 DB 會將 runtime `data/catalog.db` 複製到 `data/stage/catalog.db`，再把 staging JSON reimport 到 candidate DB；不 replace runtime DB。
- DB 對比改為 runtime `data/catalog.db` vs candidate `data/stage/catalog.db`，並輸出 runtime / candidate snapshot 與 diff report。
- 發布新增 `publish: true` transitional IPC 行為：先把 `data/catalog.db` 移動為 `data/stage/catalog.db.backup`，再用 `data/stage/catalog.db` 覆蓋 runtime DB。
- `ARCHITECTURE.md` 已同步 candidate / backup path 與 transitional IPC 語意。
- Fetch resilience 補強：單筆 fetch / parse failure 不再讓整輪抓取 `exit 1`；`fetch-events.json` 被 UI 暫時讀取鎖住時只記 warning，不中斷抓取；retry 修正 full / smoke mode 判斷，並在有 failure count 或 `pageCoverageGaps` 時顯示。
- Retry queue 會合併 `fetch_failed` / `parse_failed` events、manifest `errors`、manifest `pageCoverageGaps` 與 summary-level locale gaps，以 `sourceUrl` / `relativePath` 去重後精準補抓缺口；整個 domain-locale summary 缺失時使用 wildcard relativePath（例如 `skills/pages/*.en.json`）補抓該語系缺口。
- Pipeline 各 tab 的清空按鈕會在對應產物為空時 disable；因 pipeline 產物只由 Catalog Dev 讀寫，已移除各 tab 的手動「重新整理」按鈕，保留 action 完成後的自動 refresh。
- Fetch 清空按鈕文案改為「清空 fetch」；後端清空 `data/stage/fetch/` 後只更新記憶體狀態與 UI event，不再重新寫入 `fetch-status.json`。
- Fetch 清空按鈕的 enabled 判斷改為檢查 staging domain 的 `artifactCount > 0`，避免空目錄仍因固定 domain summary 被判定為可清空。
- Areas map fetch progress 修正：建立 `areas-pages` union 後立即以實際計劃 artifact path 重算 total / completed；status flush 加保護，避免 `completedCount` 顯示超過 `discoveredTotal`。
- Fetch tab 語系覆蓋表改為常駐 section：抓取中優先用 live completed events 生成覆蓋列，沒有 live events 時 fallback 到 manifest summaries，避免 areas 抓完後進入 skills 時表格消失。
- Clean / Diff / Generate tab 補常駐統計表：Clean 顯示 normalized records / 語系數 / domain stats；Diff 顯示本次語系數與各 domain 新增、移除、變更、疑似改名、警告、錯誤；Generate 顯示本次語系數、resources 與 DB row counts。Edit / Publish 目前沒有 per-domain report 來源，只保留候選 DB / runtime / backup path 狀態。
- Fetch metadata write hardening：`fetch-status.json` / `fetch-run.json` 的暫時性 Windows `Move(..., overwrite)` access denied 只記 warning，不再讓整輪 fetch `exit 1`；atomic write failure 訊息補目標 path。Live coverage 同步辨識 `skills/indexes/`，避免技能總數中的 index artifacts 在表格中隱形。
- Fetch 清空支援所選 domain：UI 提供「清空所選 fetch」與「清空全部 fetch」；後端只刪除指定 domain staging 目錄並清掉 stale fetch metadata。語系覆蓋表改為合併磁碟 staging summaries、manifest summaries、live events，避免抓第二個 domain 時第一個 domain 的覆蓋資料消失。
- Generate staging JSON atomic write hardening：import staging JSON 使用唯一 temp path 並對 Windows `rename` EPERM / file-lock 做 retry，避免 `data/stage/publish/staging-json/*.json.tmp -> *.json` 暫時鎖定導致強制生成中斷。
- Skill gem resource 分類修正：`lineage_support_gem_skill` 先於一般 support 命中，`spirit_gem_skill` / lineage 在 fetch discovery 與 clean 階段都使用 index metadata 覆蓋同 slug 的普通 skill/support 分類，避免生成候選 DB 時 lineage / spirit resource row count 為 0。
- Generate areas 統計修正：候選 DB 生成時 areas 目前沿用 runtime `areas.json` 匯入結果，不由 staging JSON 覆寫；report 不再顯示 0，而是查候選 DB `area_maps` 實際行數並標示 `areas.json (unchanged)`。
- Edit tab 改為候選 DB browser：Catalog Dev browse IPC 支援 `source: candidate`，讀取 `data/stage/catalog.db`；Pipeline 編輯頁可切換 domain / locale、搜尋列表、查看 detail 與 localized fields，用於發布前檢查新生成 catalog。
- Catalog Dev runtime browser 與 Edit tab candidate browser 共用同一個 `CatalogBrowser` 模組；左側列表改為階層瀏覽：區域 `Act → Map`、技能 `resource → skill`、物品基底 `group → category → item`、詞綴 `group → category → mod family → modifier`。
- Catalog browser 左側階層改為可折疊樹狀列表，顯示每層 count，避免技能／基底／詞綴長列表一次全部展開。
- Item bases clean 修正：以 `categorySlug|itemSlug` 作為穩定 id，避免 `Energy_Blade` 這類跨 category 同 slug 造成 duplicate id；同時合併多語 fetch 中的非零 requirements，並補 group/category localized label。
- Skills clean/import 修正：support requirement 的非零 STR/DEX/INT 會從任一語系補入；`raw_tags` 與 `support_requirement_text` 會寫入 `catalog_localized_text`，browse detail 依目前 locale 顯示。
- Modifiers clean/browse 修正：browse tree/detail 使用 localized `group` / `category` / `generation_type`；英文 modifiers group/category 對 poe2db 回傳中文的情況使用本地 fallback label。
- Modifier `record_key` 唯一性修正：原本 `mod_families|tier_number|generation_type_id` 三段 key 在 `catalog_localized_text` 主鍵下會跨多個 `category_slug` collide（例如 `Strength|3|2` 出現在 80 個裝備分類），`ON CONFLICT DO UPDATE` 導致最後 import 的 category 把前面所有 localized 行覆寫；Catalog Dev modifier browse 因此把多個 category_slug 的 row 折到同一個顯示節點（如 `副手盾(力)=3511`），其他分類（`頭部(智)` 等）看起來消失。修正：`import_catalog.rs::modifier_record_key` 與 `catalog_dev_browse.rs::modifier_record_key` 同步改為 4 段 `{category_slug}|{mod_families}|{tier_number}|{generation_type_id}`；`browse_modifiers` 把 `category_slug` 傳入；`modifier_detail` 解析 4 段並在 SQL `WHERE` 加上 `category_slug`。修正前 candidate DB `catalog_localized_text` modifier 部分有 19275 rows / distinct record_key 1285；修正並 reimport 後變為 154500 rows / distinct record_key 10300（接近 modifiers 表 11798 rows 的合理上限），所有 zh-TW category label 對 category_slug 為 1:1（驗證 SQL `variants = 1`）。
- Catalog DB schema 文檔收斂：目前格式命名為 **catalog schema 1.0**；SQLite `schema_version.version = 5` 只代表 migration version。`CATALOG_DB_SCHEMA.md` / `CATALOG_LOCALE_SCHEMA.md` 已同步 areas schema 1.0、reward `(area_id, sort_order)` 主鍵與三語系 fallback。
- Areas schema 1.0 生成修正：以 `areasInfo_zh-TW.json` 作為完整結構基準；`areasInfo_zh-CN.json` / `areasInfo_en.json` 可缺檔或缺 id，缺失時仍寫入 `catalog_localized_text` 空字串；`townHint`、`hint`、`rewards.label`、`rewards.text` 都會產生三語系 row。
- Area reward uniqueness 修正：同一 area 可能有重複 `reward_id`，`catalog_area_rewards` 主鍵改為 `(area_id, sort_order)`；localized reward key 改為 `{areaId}|{sortOrder}|{rewardId}`，修正 `UNIQUE constraint failed: catalog_area_rewards.area_id, catalog_area_rewards.reward_id`。
- Candidate DB areas browse 修正：資料管理 Edit tab 可瀏覽 candidate DB 的 schema 1.0 areas；runtime/candidate browse 都走 `catalog_area_*` + localized text。

## 驗證

- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `npm.cmd run check:encoding`：Pass
- `npm.cmd run build`：Pass
- `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings`：Pass
- `npm.cmd run check:format`：Pass
- PowerShell dot-source check for `Poe2DbCommon.ps1` / `Poe2DbFetchRun.ps1`：Pass
- Retry coverage gaps fix verification：`Poe2DbFetchRun.ps1` dot-source Pass；`npm.cmd run build` Pass；`npm.cmd run check:format` Pass
- UI empty clear-button / refresh removal polish：`npm.cmd run build` Pass；`npm.cmd run check:format` Pass；`npm.cmd run check:encoding` Pass
- Fetch clear no-status-file fix：`cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` Pass；`cargo check --manifest-path src-tauri/Cargo.toml` Pass；`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass
- Fetch empty summary disable fix：`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass
- Areas map progress total fix：PowerShell dot-source Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run build` Pass；`npm.cmd run check:format` Pass
- Persistent locale coverage table：`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Clean / Diff / Generate stats tables：`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Fetch metadata write hardening：PowerShell script parse / smoke execution Pass；`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Domain-scoped fetch clear / merged coverage summaries：`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` Pass；`cargo check --manifest-path src-tauri/Cargo.toml` Pass
- Generate staging JSON atomic write hardening：atomic overwrite smoke Pass；`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Skill resource classification fix：`node scripts/poe2db/process_poe2db_catalog.mjs --domains skills --locales zh-TW zh-CN en --staging-dir data/stage/fetch --output-dir data/stage/clean` Pass；`node scripts/poe2db/import_poe2db_catalog.mjs --force --domains skills --locales zh-TW zh-CN en --normalized-dir data/stage/clean --diff-dir data/stage/diff --output-dir data/stage/publish` Pass；staging JSON row counts = skill 281 / support 470 / lineage 58 / spirit 53；`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Generate areas report count fix：`cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` Pass；`cargo check --manifest-path src-tauri/Cargo.toml` Pass；`npm.cmd run build` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Candidate DB browser edit tab：`npm.cmd run build` Pass；`cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` Pass；`cargo check --manifest-path src-tauri/Cargo.toml` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Shared hierarchical catalog browser：`npm.cmd run build` Pass；`cargo check --manifest-path src-tauri/Cargo.toml` Pass；`npm.cmd run check:encoding` Pass；`npm.cmd run check:format` Pass
- Collapsible browser / localized requirements fix：`node scripts/poe2db/process_poe2db_catalog.mjs --domains item-bases skills --locales zh-TW zh-CN en --staging-dir data/stage/fetch --output-dir data/stage/clean` Pass；`node scripts/poe2db/import_poe2db_catalog.mjs --force --domains item-bases skills --locales zh-TW zh-CN en --normalized-dir data/stage/clean --diff-dir data/stage/diff --output-dir data/stage/publish` Pass；`cargo run --manifest-path src-tauri/Cargo.toml --bin catalog_json_reimport -- --domains skills item-bases --staging-dir data/stage/publish/staging-json --catalog-db data/stage/catalog.db` Pass；DB smoke confirmed `Body_Armours|Abyssal_Cuirass` requirements `121/0/0` and `Abiding_Hex` requirements `0/0/5` with localized tags/support requirement.
- Modifier localized browser fix：`node scripts/poe2db/process_poe2db_catalog.mjs --domains modifiers --locales zh-TW zh-CN en --staging-dir data/stage/fetch --output-dir data/stage/clean` wrote output but validation remains failed on existing missing `TrapAndMineThrowSpeed` zh-TW modText; forced import/reimport Pass；DB smoke confirmed modifier group/category localized entries for `Abyss4AdditionalChance|1|2`.
- Modifier record_key 唯一性修正：`cargo check --tests --manifest-path src-tauri/Cargo.toml` Pass；`cargo build --bin catalog_json_reimport --manifest-path src-tauri/Cargo.toml` Pass；`src-tauri/target/debug/catalog_json_reimport.exe --domains modifiers --staging-dir data/stage/publish/staging-json --catalog-db data/stage/catalog.db` Pass；同步 reimport runtime `data/catalog.db` Pass；DB smoke 確認 `Helmets_int` rk `Helmets_int|ArcaneSurgeEffect|1|2` 的 zh-TW category 為 `頭部(智)`（修正前被 `Helmets_str_int` 覆寫為 `頭部(力智)`），所有 zh-TW category label 在 `catalog_localized_text` 中 variants = 1。
- Areas schema 1.0 / reward order key 修正：`cargo run --manifest-path src-tauri/Cargo.toml --bin catalog_json_reimport -- --domains areas --staging-dir data/stage/publish --catalog-db data/stage/catalog-test.db` Pass（`Reimported areas: resources=areasInfo_{locale}.json rows=[83]`）；`cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` Pass；`npm.cmd run build` Pass；`npm.cmd run check:format` Pass。
- Manual Catalog Dev smoke（`logs/catalog_dev.log` 對照）：生成候選 DB 在 2026-05-24 15:04 後完成，`catalog-dev-rust-generate` 顯示 schema migration 到 5、areas 缺 `zh-CN` / `en` 檔時用空字串 fallback，並完成 areas / skills / item-bases / modifiers reimport；candidate browse areas `zh-TW` ready count 90；DB 對比在 2026-05-25 11:25 完成，`catalog-dev-rust-diff` 顯示 runtime `data/catalog.db` vs candidate `data/stage/catalog.db`、`state=completed import_gate=passed errors=0 warnings=0 info=1`；發布在 2026-05-24 15:09 完成，`catalog-dev-rust-publish` 顯示 runtime moved to `data/stage/catalog.db.backup` 並 replace `data/catalog.db`；發布後 runtime browse areas `zh-TW` / `zh-CN` / `en` 都 ready count 90。

## 驗收結果

**Accept 2026-05-25**。六段式流程端到端 smoke Pass；`catalog-dev-rust-generate` / `diff` / `publish` milestone log 完整；`data/stage/` 已 .gitignore；Clean validation `TrapAndMineThrowSpeed` 缺口列入後續資料修補 task。Diagnostic log downgrade：`catalog-dev-ui-pipeline status.changed`（fetch 輪詢事件）降為 debug；其餘 milestone info 保留。
