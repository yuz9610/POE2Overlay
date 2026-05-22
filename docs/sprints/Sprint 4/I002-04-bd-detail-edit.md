# I002-04 BD detail and structured edit

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I002-04 BD 詳情與就地編輯 |
| Parent item | I002 BD 管理 |
| Sprint | Sprint 4 |
| Status | Done |
| Dependencies | I002-03 |

## 需求

在 PoE2 BD Manager 中，從 build 列表進入 **詳情頁**，以 **結構化表單** 編輯 `data/build/*.json` 主要欄位並 **寫回磁碟**。編輯時需能查閱 **catalog.db**（areas、寶石、詞綴等），使 `extraHints`、gear、skillLinks 等欄位可與目錄資料 **聯動**（選取、校驗、輔助填寫），而非純手打 JSON。

## Scope

- 列表 → 詳情路由；顯示完整 `BuildInfo` 與檔名。
- **第一版編輯 UI = 結構化表單**（非 raw JSON 編輯器）；覆蓋 BUILD_JSON 中 BD Manager 維護者最常改的核心區塊（至少：`name`、`overview`、`character`、`tags`、`source`、`stages`（`skillLinks`、`gear`、`gearSameAsPrevious`）、`extraHints`；`id`／`gameVersion` 唯讀；其餘欄位 read-only 或 Phase 2 擴充）。
- 新增 **`save_build_info`**（或等價）Tauri command：驗證後寫回 `data/build/<file>.json`；UTF-8 無 BOM、LF；觸發既有 `build-files-changed` / Overlay `build-changed` 管線。
- **Catalog 聯動**（依欄位類型）：
  - **`extraHints[].name`**：對照 `read_areas_catalog()`（需 BD Manager 可用 IPC）；選區域時顯示 catalog hint／rewards 摘要；禁止或警告不在 catalog 的區域名。
  - **Gear 詞綴 / modFamily**：對照 `item_mod_data`（catalog）輔助選 family／label（與 Overlay 推薦資料同源）。
  - **Skill links 寶石名**：對照 `gem_data`（catalog）輔助選繁中寶石名。
- 詳情頁 **區域輔助面板**：選中某 `extraHints` 列時，顯示該區在 areas catalog 的現有 hint／rewards，以及本 BD 覆寫內容。
- 儲存前後狀態：loading / saving；基本成功／失敗回饋（完整錯誤矩陣留 I002-05）。

Non-goals：

- 不做 Overlay 內「設為當前 BD」；profile `buildFile` 仍在 Overlay 設定。
- 不做 raw JSON 全檔編輯器（第一版）。
- 不寫 `areas.json` / catalog.db 本身（只讀 catalog 輔助 build 編輯）。
- 不實作 I002-05 的完整錯誤狀態矩陣與 diskUpdated 刷新策略（I002-05 承接）。

## 驗證方式

- 列表點選 build → 詳情顯示與 I002-03 載入資料一致。
- 修改結構化欄位 → 儲存 → 磁碟 JSON 更新；Overlay 若 profile 綁定該檔可收到熱更新。
- `extraHints` 選區域：可從 catalog 選或校驗；非法區域名有明確提示。
- gear / skill 欄位：catalog 聯動可選或帶出建議（至少一條路徑可手動驗收）。
- `npm.cmd run check:encoding`、`npm.cmd run build`；Rust 變更補 `cargo clippy -- -D warnings`。

## 成功標準

- BD Manager 具備可驗收的 **詳情 + 結構化編輯 + 寫回** 能力。
- Catalog 聯動降低 `extraHints`／gear／skill 填錯機率。
- I002-05 可在本 task 的 save/load 路徑上補錯誤 UX。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`：新 IPC（`save_build_info`、areas catalog 查詢等）、BD Manager 模組。
- `docs/BUILD_JSON.md`：若表單暴露的欄位子集需註明 BD Manager 編輯範圍。
- `docs/USER_GUIDE.md`：BD Manager 詳情／編輯與 catalog 輔助說明。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- I002-03 Done：列表與 `useBuildList` 已就緒。

## 實作要點

- 前端：`src-bd-manager/` 詳情路由、表單元件、catalog 查詢 hooks；狀態與 Overlay `useOverlayData` 分離。
- Rust：`save_build_info`；必要時 `list_areas_catalog` / 精簡 areas 查詢 command（包 `read_areas_catalog`）；複用既有 `load_build_info` / catalog store。
- 參考 I002-01 IA：列表 ↔ 詳情導航、build 狀態 taxonomy 之 `detailOk` / `saveInProgress`（完整矩陣 I002-05）。

## 決策記錄

- Sprint 4 planning（2026-05-22）：第一版 **結構化表單**（非 JSON editor）；欄位需與 **catalog.db 聯動**（areas / gem / item_mod）；人類確認。
- Step 4 執行確認（2026-05-22）：寫回接受 **pretty-print**；保留 **`schemaVersion`**；儲存成功後 **留在詳情頁**。
- Schema v2（2026-05-22）：移除根 `gear[]` 與 `gearOverrides`；改 **`stages[].gear[]`** + **`gearSameAsPrevious`**；裝備編輯併入 stage 分頁；基本資訊除 `id`／`gameVersion` 外可編輯。

## Execution plan（階段 B 確認版）

1. Rust：`build_data.rs` 加 `schemaVersion`、`save_build_info`；新 `bd_catalog.rs`（`load_areas_catalog_summary`、`load_modifier_families`）；`run_bd_manager()` 註冊 save + catalog IPC + `load_gem_data`。
2. 前端 API：`tauri.ts` / `types.ts` 擴充；`useBuildEditor`、`useBdCatalog`；`BuildDetailView` + `BuildDetailForms`；列表列可點擊。
3. Catalog 聯動：areas datalist + 右側面板；modFamily datalist；skill link gem autocomplete + 未知寶石警告。
4. 文檔：ARCHITECTURE、BUILD_JSON、USER_GUIDE、SPRINTS。

## 成果

### 主要改動

| 區域 | 內容 |
|------|------|
| Rust | `build_data.rs`（`schemaVersion`、`save_build_info`、移除根 `gear`）、`bd_catalog.rs`、`lib.rs` commands + BD Manager handler |
| 前端 | `src-bd-manager/`：`useBuildEditor`、`StageGearPanel`、`BuildDetailForms`（stage 分頁：skillLinks + gear）；`BuildDetailView`；基本資訊可編輯（除 id／gameVersion） |
| Schema | `src/utils/buildSchema.ts`：`migrateBuildInfo`、`prepareBuildForSave`、`resolveStageGear`；`data/build/*.json` 遷移至 v2 |
| 共用 | `src/api/tauri.ts`、`src/types.ts`；Overlay 載入時自動 migrate |

### 驗證結果

| 命令 | 結果 |
|------|------|
| `npm.cmd run build` | OK |
| `npm.cmd run check:encoding` | OK |
| `cargo clippy -- -D warnings` | OK |

### Diagnostic logging（Step 5 已清理）

- 已移除 `useBuildEditor` 的 `[bd-editor]` `console.debug`。
- `save_build_info` 保留 `log::info!`；已移除寫入位元組的 `log::debug!`。

## 驗收（2026-05-22）

**結論：Accept**

| 項目 | 結果 |
|------|------|
| 列表 → 詳情 → 結構化編輯 → 儲存 | 通過（`save_build_info`、schema v2 stage gear、Overlay 熱更新管線） |
| Catalog 聯動 | 通過（areas datalist、gear catalog、gem 搜尋／屬性需求加總） |
| 技能／裝備 UI | 通過（stage 分頁、主從選取、統一 add/edit/delete 按鈕） |
| `npm.cmd run check:encoding` | OK |
| `npm.cmd run build` | OK |
| `cargo clippy -- -D warnings` | OK |

**留給 I002-05**：完整錯誤狀態矩陣、`diskUpdated`、外部改檔衝突策略。
