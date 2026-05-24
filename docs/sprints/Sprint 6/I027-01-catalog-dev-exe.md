# I027-01 Catalog Dev third exe and dev --target

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I027-01 Catalog Dev 第三 exe 与 dev `--target` |
| Parent item | I027 Catalog 开发维护 UI |
| Sprint | Sprint 6 |
| Status | Done |
| Dependencies | 无 |

## 需求

新增 **第三 binary** **`poe2-catalog-dev`**，并提供 dev 启动编排：可单独或组合启动 overlay、BD Manager、catalog-dev。Release / portable build 统一打包全部 exe。

## Scope

- 新增 Rust binary / `tauri.catalog-dev.conf.json`（或等效命名，Step 4 定案）。
- 前端入口：独立 Vite HTML（如 `catalog-dev.html` + `src-catalog-dev/`，Step 4 定案目录）。
- **v1 唯读**：浏览 `data/catalog.db` 中 areas catalog（至少：区名列表 + 选中 entry 的 hint / townHint / rewards 摘要）；gems / modifiers 等可 Phase 2 占位。
- 扩展 dev 脚本：`npm run tauri -- dev --target overlay|bd-manager|catalog-dev|all`（默认 `all` = Vite + 所选 exe）；release build 統一打包全部 exe。
- 打包／便携脚本复制全部 exe：`poe2-area-overlay.exe`、`poe2-bd-manager.exe`、`poe2-catalog-dev.exe`。
- Diagnostic log：catalog-dev 独立 log 文件（对齐 ad-hoc-007 模式，Step 4 定 target 名）。

Non-goals：

- **不** 在本 task 实现 catalog.db **写入** UI（I027-02）；ad-hoc-009 的 Overlay dev 写入走 Overlay IPC。
- 不实现 poe2db 抓取（I029-01）。
- 不改变 Overlay / BD Manager 玩家可见功能。

## 驗證方式

- `npm.cmd run tauri -- dev --target catalog-dev`：仅启动 Vite + catalog-dev exe，可浏览 areas 列表与详情。
- `--target all`：overlay + bd-manager + catalog-dev 同启（或 Step 4 定 `all` 默认子集）。
- `--target overlay`：行为与现 dev 一致（仅 overlay，或 overlay+bd-manager 若 Step 4 定 backward compat）。
- `npm.cmd run tauri -- build` / portable build：产物包含 overlay、BD Manager、catalog-dev 三個 exe。
- `npm.cmd run check:encoding`；Rust 变更 `cargo clippy -- -D warnings`。

## 成功標準

- 维护者有专用 **catalog-dev** 桌面壳读 `catalog.db`；dev `--target` 可控制启动哪些 exe。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（第三 binary、dev 编排、`--target` 表）。
- `README.md` 开发命令（若 ARCHITECTURE 已有可只链 ARCHITECTURE）。
- `docs/SPRINTS.md` 与本 task doc。

## Dependencies

- 无。

## 決策記錄

### Step 4 execution plan（2026-05-23）

- 新增 Rust binary `poe2-catalog-dev`、`tauri.catalog-dev.conf.json`、`catalog-dev` capability；release / portable 統一包含三個 exe。
- 新增 Vite 入口 `catalog-dev.html` + `src-catalog-dev/`；v1 唯讀瀏覽 areas catalog：區名列表、section/town-map 標記、選中 entry 的 `hint` / `townHint` / rewards 摘要；gems / modifiers / 寫入留 Phase 2。
- 保持 catalog 讀取模組化共用：Overlay、BD Manager、catalog-dev 都透過既有 `bd_catalog` + `storage::read_areas_catalog()` / `src/api/tauri.ts` / `src/types.ts` 讀取，不在 catalog-dev 複製 schema 解析或 DB 讀取邏輯。
- 擴展 dev 編排：`npm.cmd run tauri -- dev --target overlay|bd-manager|catalog-dev|all`；未指定 `--target` 預設 `all`，啟動 Vite + 三個 dev exe。
- Release build / portable ZIP 統一產出與拷貝 Overlay + BD Manager + Catalog Dev 三個 exe。
- 同步 `docs/ARCHITECTURE.md`、`README.md`、`docs/SPRINTS.md`。

### Diagnostic logging plan

| 驗收操作 | 預期 log 文件 / target / 關鍵字 | 最低 level |
|----------|----------------------------------|------------|
| `npm.cmd run tauri -- dev --target catalog-dev` 啟動 | `logs/catalog_dev.log` / `catalog-dev-rust-app` / `startup`、`setup complete` | info |
| catalog-dev 載入 areas | `logs/catalog_dev.log` / `catalog-dev-ui-app` / `areas.load.begin`、`areas.load.ready` | info |
| shared catalog 讀取 | `logs/catalog_dev.log` / `shared-rust-catalog` / `load_areas_catalog_summary ready` | debug |
| 點選 area row | `logs/catalog_dev.log` / `catalog-dev-ui-list` / `area.select` | debug |

## 成果

### Step 4 implementation result（2026-05-23）

- 新增第三 binary `poe2-catalog-dev`：
  - Rust entry：`src-tauri/src/catalog_dev_main.rs` → `run_catalog_dev()`。
  - Tauri config：`src-tauri/tauri.catalog-dev.conf.json`。
  - Capability：`src-tauri/capabilities/catalog-dev.json`。
- 新增前端入口 `catalog-dev.html` + `src-catalog-dev/`，v1 唯讀瀏覽 areas catalog：
  - 左側 area/section filterable list。
  - 右側選中 entry 的 `hint` / `townHint` / rewards 摘要。
  - gems / modifiers / 寫入功能保留 Phase 2 占位。
- Catalog 讀取保持模組化共用：
  - Rust 仍走 `bd_catalog::load_areas_catalog_summary()` + `storage::read_areas_catalog()`。
  - 前端仍走共用 `src/api/tauri.ts` 與 `src/types.ts`。
  - Catalog Dev 只新增 app shell / UI，不複製 DB 或 schema 解析。
- Catalog Dev areas UI 調整為 Areas → Sections → Maps；town 作為 `order=0` 的特殊 map entry；`sectionOrder` / `order` 由 shared summary 回傳並遵循 `areas.json` 原始順序。
- Dev 編排支援 `--target overlay|bd-manager|catalog-dev|all`；未指定預設 `all`。
- Release / portable 統一包含 Overlay + BD Manager + Catalog Dev 三個 exe；`npm.cmd run tauri -- build` 是唯一 release build 路徑。
- Build 優化：release script 改為 Vite build 一次 + `cargo build --release --bins` 一次，避免三次 `tauri build` / `cargo clean` / installer bundling 的全量重編。

### Step 4 verification（2026-05-23）

| 項目 | 結果 |
|------|------|
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run build` | Pass；Vite 產出 `catalog-dev.html` 入口 |
| `cargo clippy -- -D warnings` | Pass |
| `npm.cmd run tauri -- dev --target catalog-dev` | Pass smoke；命令為長駐 dev 流程，60s timeout 後手動停止測試進程 |
| `logs/catalog_dev.log` 對照 | Pass；包含 `catalog-dev-rust-app startup`、`setup complete`、`catalog-dev-ui-app areas.load.ready {"count":90}`、`catalog-dev-ui-list area.select` |

### Step 5 acceptance（2026-05-23）

- **Accept**：Catalog Dev 第三 exe、dev `--target`、共享 catalog 讀取、Areas → Sections → Maps 層級、release / portable 三 exe 打包皆符合 task scope。
- Release build 驗證：`npm.cmd run tauri -- build` Pass；一次 Vite build + 一次 `cargo build --release --bins`，產出 `poe2-area-overlay.exe`、`poe2-bd-manager.exe`、`poe2-catalog-dev.exe`。
- Diagnostic log 對照：`logs/catalog_dev.log` 包含 `startup`、`setup complete`、`load_areas_catalog_summary ready areas=90`、`areas.load.ready {"count":90}`、`area.select`。
