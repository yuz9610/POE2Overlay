# I002-02 BD Manager 雙 binary 與 dev 同啟

> **文檔目的**：本文件是 Sprint 2 task I002-02 的歷史記錄，保存 BD Manager 第二 exe、dev 同啟、打包與驗收結果。  
> **不負責**：最新雙 binary 開發／打包說明以 [ARCHITECTURE.md](../../ARCHITECTURE.md) 與根目錄 [README.md](../../../README.md) 為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I002 BD 管理 |
| Sprint | Sprint 2 |
| Status | Done |
| Dependencies | I002-01 |

## 需求

I002 要建立獨立 **PoE2 BD Manager** 第二 exe，用一般桌面視窗瀏覽、查看與編輯 `data/build/*.json`；Overlay 對 build JSON 保持只讀，角色使用哪份 BD 由 I008 Profile Build 管理。

本 task 建立 BD Manager 的可啟動 shell：第二 binary、一般視窗配置、Vite / frontend 入口，以及開發時同時啟動 Overlay 與 BD Manager 的流程。完成後解鎖 I002-03 BD 列表界面。

## Scope

本 task 要做：

- 新增 BD Manager 第二 binary 與 Tauri 視窗配置。
- 新增 BD Manager frontend 入口或等價結構，呈現最小可辨識 shell。
- 調整 dev script / Tauri dev 流程，使 `npm.cmd run tauri -- dev` 可同時啟動 Overlay 與 BD Manager。
- 保持兩個 app 共用既有 Rust library 與 `data/` 路徑。
- 同步必要架構與開發命令文檔。

本 task 不做：

- 不實作 BD 列表、詳情、編輯或儲存。
- 不新增 build JSON 寫回 IPC。
- 不提供 active build 選擇或 profile build 寫入。

可能涉及的檔案：`src-tauri/src/main.rs`、`src-tauri/src/bd_manager_main.rs`、`src-tauri/tauri*.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/capabilities/*`、`bd-manager.html`、`src-bd-manager/*`、`package.json`、`vite.config.ts`、`docs/ARCHITECTURE.md`、`README.md`。

## 驗證方式

- `npm.cmd run check:encoding`
- `npm.cmd run check:format`
- `npm.cmd run build`
- `cargo check --manifest-path src-tauri/Cargo.toml`
- 手動驗證 dev 同啟 Overlay 與 BD Manager。

## 成功標準

- 開發命令可啟動 Overlay 與 BD Manager。
- BD Manager 是一般可互動視窗，不使用 overlay 的透明穿透行為。
- Overlay 與 BD Manager 共用既有 `data/` 解析路徑。
- 文檔描述雙 binary 與 dev 同啟方式。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `README.md`（若開發命令或打包行為改變）
- 本 task doc
- `USER_GUIDE.md` 留待 BD Manager 有可用功能後更新。

## Dependencies

[I002-01 BD 管理資訊架構](../Sprint%201/I002-01-bd-management-ia.md) 已完成：已定案 BD Manager 為獨立第二 exe、一般視窗、列表與詳情／編輯 IA；Overlay 對 build JSON 只讀。

## 實作計劃（階段 A，已確認）

1. **Rust 雙 binary**：`Cargo.toml` 兩個 `[[bin]]`；`main.rs` → `run_overlay()`；新增 `bd_manager_main.rs` → `run_bd_manager()`；`app_log::init_for(BdManager)` → `logs/bd_manager.log`。
2. **Tauri 配置**：`tauri.bd-manager.conf.json`（960×640、一般視窗）；`capabilities/bd-manager.json`；Overlay `tauri.conf.json` 限定 `capabilities: ["default"]`。
3. **前端**：`bd-manager.html` + `src-bd-manager/` 最小 shell；Vite 雙入口；共用 `src/api/tauri.ts`。
4. **Dev 編排**：`scripts/dev/tauri-cli.mjs`（`npm run tauri` 入口）；`tauri-dev-dual.mjs` 先 Vite 再雙 `--no-dev-server` tauri dev。
5. **Build**：`scripts/build/tauri-build-dual.mjs`；`npm run tauri -- build` 預設產出雙 exe；更新 `build_portable_zip.ps1` → `PoE2-Overlay-Suite-<version>-win64`。
6. **文檔**：`ARCHITECTURE.md` 七層目錄地圖；`README.md` dev／打包說明。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | Dev 編排用 Node script（`scripts/dev/`），不加 npm 依賴 | 一鍵 `tauri dev` 協調 Vite + 雙 Tauri，避免 port 衝突 |
| 2026-05-21 | 前端 `bd-manager.html` + `src-bd-manager/`；共用 `src/api/`、`types.ts` | 符合 I002-01 IA，Overlay 與 Manager UI 分離 |
| 2026-05-21 | BD Manager 視窗 960×640 | 人類確認 |
| 2026-05-21 | Log 檔 `logs/bd_manager.log`（與 overlay.log 同目錄） | 人類確認 |
| 2026-05-21 | `npm run tauri -- build` 預設雙 exe；便攜包含兩 exe | 人類確認 |
| 2026-05-21 | 便攜包目錄命名 `PoE2-Overlay-Suite-<version>-win64` | 反映雙 app 產物 |

## 成果

### 主要改動

- **Rust**：`run_overlay()` / `run_bd_manager()`；BD Manager 僅註冊 `list_build_files`、`load_build_info`；`app_log::AppLogKind::BdManager`。
- **Tauri**：`tauri.bd-manager.conf.json`、`capabilities/bd-manager.json`。
- **前端**：`bd-manager.html`、`src-bd-manager/` shell（mount 時列出 build 檔數量）。
- **腳本**：`scripts/dev/tauri-cli.mjs`、`tauri-dev-dual.mjs`；`scripts/build/tauri-build-dual.mjs`；`build_portable_zip.ps1` 雙 exe。
- **文檔**：`ARCHITECTURE.md` 目錄七層劃分與 dev/build 說明；`README.md` 本地執行與打包。

### Diagnostic logging（驗收時觀察）

| 位置 | 關鍵字 / target | 觀察方式 |
|------|-----------------|----------|
| Rust BD Manager 啟動 | `target: bd_manager`、`startup data_dir=` | `$env:POE2OVERLAY_LOG='debug'; npm.cmd run tauri -- dev`，查看 `logs/bd_manager.log` |
| Rust setup | `bd_manager setup complete` | 同上 |
| 前端 shell | `[bd-manager] mounted, build files:` | BD Manager 視窗 DevTools Console |

驗收 Accept 後依 workflow 清理上述 diagnostic log（已完成）。

### 驗證結果

| 命令 | 結果 |
|------|------|
| `npm.cmd run check:encoding` | OK（197 files） |
| `npm.cmd run check:format` | OK |
| `npm.cmd run build` | OK（`dist/index.html` + `dist/bd-manager.html`） |
| `cargo check` | OK（雙 binary） |
| `cargo clippy -- -D warnings` | OK |
| 手動 `tauri dev` 同啟 | 通過（Step 5 驗收） |
| 手動打包 portable | 通過（雙 exe 視窗／入口正確） |

### Step 5 驗收（2026-05-21）

- **Accept**；功能、dev 同啟、打包、目錄結構（以 ARCHITECTURE § 目录地图为准）均 OK。
- Diagnostic log 已清理：`lib.rs` build 列表 `debug`、前端 `console.debug`。
- 目錄结构：`src-bd-manager/`、`scripts/dev/`、`scripts/build/` 等已按 task 落地；共用 IPC 仍在 `src/api/`（未另建 `src/shared/`）。

### 後續注意事項

- I002-03 在 `src-bd-manager/` 實作列表 UI；可擴充 `run_bd_manager()` 註冊的 IPC。
- BD Manager 目前不跑 `build_watcher`；I002-04 存檔後 Overlay 仍靠既有 watcher 重載。
- `USER_GUIDE.md` 待 Manager 有玩家可見功能後再寫。
