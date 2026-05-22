# I008-02 Profile build schema、切換與設定 UI

> **文檔目的**：本文件是 Sprint 2 task I008-02 的歷史記錄，保存 profile build schema、切換、設定 UI、migration 與驗收結果。  
> **不負責**：最新玩家操作以 [USER_GUIDE.md](../../USER_GUIDE.md) 為準；最新技術架構以 [ARCHITECTURE.md](../../ARCHITECTURE.md) 為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I008 Profile Build |
| Sprint | Sprint 2 |
| Status | Done |
| Dependencies | I008-01 |

## 需求

I008 要讓每個 profile 綁定自己的 `buildFile`，換角或手動切 profile 時自動載入對應 build 並重載 area hints。

本 task 把 Sprint 1 定案的 profile build ownership 落地：擴充 profile schema / Rust / TS 型別與 IPC payload，執行舊 `settings.buildFile` migration，並在設定頁 Profile 區提供唯一選 BD 入口。

## Scope

本 task 要做：

- 在 profile JSON / Rust 型別 / TS 型別加入 `buildFile: string`。
- 實作舊 `settings.buildFile` 到 active profile 的 migration 語意，完成後清除舊設定欄位。
- 手動切 profile 或日誌換角時，依目標 profile 的 `buildFile` 載入 build、重載 area hints，並更新 build watcher active file。
- 設定頁 Profile 區提供選 BD / 不用 BD 的唯一入口。
- active profile build file 缺失時顯示 warning，以無 BD 狀態繼續，並保留 profile 原值。
- 同步玩家與架構文檔、migration note。

本 task 不做：

- 不在 BD Manager 中提供 active build 選擇。
- 不修改 build JSON schema 或 BD 編輯流程。
- 不實作首次啟動引導。

可能涉及的檔案：`src-tauri/src/profiles.rs`、`src-tauri/src/settings.rs`、`src-tauri/src/lib.rs`、`src/app/useOverlayData.ts`、`src/components/SettingsPanel.tsx`、`src/api/tauri.ts`、`src/types.ts`、`docs/USER_GUIDE.md`、`docs/ARCHITECTURE.md`。

## 驗證方式

- `npm.cmd run check:encoding`
- `npm.cmd run check:format`
- `npm.cmd run build`
- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings`
- 手動驗證 migration、profile 切換、無 BD、missing build。

## 成功標準

- 新舊 profile 都有明確 `buildFile` 語意；缺欄位視為 `""`。
- 舊 `settings.buildFile` 只在 active profile 空值時遷移，並在遷移或忽略後清除。
- Profile 切換會切換 build 與 area hints；`""` 表示不用 BD。
- Missing build 以 warning + 無 BD 狀態呈現，不清空 profile 原值。
- BD Manager 不參與 active build selection。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`
- `docs/ARCHITECTURE.md`
- 本 task doc
- `BUILD_JSON.md` 不需要同步，因為本 task 不改 build JSON schema。

## Dependencies

[I008-01 Profile build 遷移語意](../Sprint%201/I008-01-profile-build-migration-semantics.md) 已完成：已定案 `profile.buildFile` 是唯一 active build selection；`settings.buildFile` 只用於 migration，之後清除。

## 實作要點

- Migration 應在 Rust 啟動 / profile 載入路徑完成，前端 bootstrap 不負責搬移舊設定。
- 設定頁 Profile 區是唯一選 BD 入口；避免留下全局 build selection 的 UI。
- 若現有 IPC payload 不足以讓前端知道 active profile 的 `buildFile`，本 task 需同步補足 Rust command、`tauri.ts` 與 `types.ts`。

## Execution plan（Step 4）

1. Rust：`CharacterProfile` / `ProfileSummary` / `ProfilesState` 加入 `buildFile`；setup migration；`set_active_profile_build_file`；`save_user_settings` 清除 legacy `buildFile`。
2. 前端：`AppSettings` 移除 `buildFile`；`useOverlayData` 依 `activeBuildFile` 載入；Settings Profile 區 BD 下拉；missing build warning。
3. 文檔：`USER_GUIDE.md`、`ARCHITECTURE.md`。

## Diagnostic logging（驗收觀察）

| 位置 | 關鍵字 / target | 建議 |
|------|-----------------|------|
| Rust migration | `target=profiles` `migrated legacy settings.buildFile` | `POE2OVERLAY_LOG=debug` |
| Rust profile 切換 | `target=profiles` `activeBuildFile=` | INFO |
| 前端 | `[poe2-overlay] bootstrap profile build` / `profile-changed` / `applyEffectiveBuild` | DevTools console |

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | Profile 區 BD 下拉變更後立即 IPC 寫入 | BD 屬 profile 狀態 |
| 2026-05-21 | Missing build 時 effective=`""`，保留 profile 原值 | 依 I008-01 |

## 成果

### 主要改動

- **Rust**：`profiles.rs` `build_file`、`migrate_legacy_settings_build_file`、`set_active_build_file`、`ProfilesState.activeBuildFile`；`lib.rs` setup migration + `set_active_profile_build_file`；`settings.rs` 儲存時清除 legacy `buildFile`。
- **前端**：`useOverlayData`、`SettingsPanel`、`App.tsx` warning、`profileBuild.ts`；`AppSettings` 移除全局 `buildFile`。
- **文檔**：`USER_GUIDE.md`、`ARCHITECTURE.md`。

### 驗證結果

- `npm.cmd run check:encoding` — OK
- `npm.cmd run check:format` — OK（`cargo fmt`）
- `npm.cmd run build` — OK
- `cargo clippy -- -D warnings` — OK
- 手動：migration、profile 切換、無 BD、missing build — Step 5 Accept（由人類確認場景）

### 後續注意事項

- Step 4 暫時性 `console.debug` 已於 Accept 清理；Rust migration / profile 切換保留 `info` 級 log。
