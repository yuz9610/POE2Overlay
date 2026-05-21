# I008-02 Profile build schema、切換與設定 UI

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I008 Profile Build |
| Sprint | Sprint 2 |
| Status | In progress |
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

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| YYYY-MM-DD | ... | ... |

## 成果

完成後回填：

- 主要改動
- 驗證結果
- 後續注意事項
