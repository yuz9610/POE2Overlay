# I002-03 BD list view

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I002-03 BD 列表界面 |
| Parent item | I002 BD 管理 |
| Sprint | Sprint 3 |
| Status | Done |
| Dependencies | I002-02 |

## 需求

在 PoE2 BD Manager 第二 exe 中建立 build 列表界面，瀏覽 `data/build/*.json` 中所有 build 的縮略資訊，讓 BD Manager 從 shell 進入可用的瀏覽狀態。

## Scope

- 在 BD Manager 前端顯示 build 列表。
- 使用既有 `list_build_files` / `load_build_info` 能力取得檔名與縮略資訊。
- 顯示 name、檔名、職業、tags、來源等已可取得欄位。
- 處理空目錄或讀取失敗的基本狀態，足以支援列表驗收。

Non-goals：

- 不做 active build 選擇；profile build ownership 屬 Overlay 設定頁。
- 不做詳情頁、就地編輯或寫回 `data/build/`。
- 不做完整儲存錯誤狀態矩陣；I002-05 後續處理。

## 驗證方式

- BD Manager 啟動後能看到 build 列表。
- 既有 build JSON 至少顯示名稱、檔名與主要 metadata。
- 空資料或讀取失敗有可理解狀態，不造成空白畫面。
- Overlay 的 build 只讀與 profile 選 BD 行為不受影響。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`；若改 Rust IPC，補跑 `cargo clippy -- -D warnings`。

## 成功標準

- BD Manager 已具備可驗收的列表瀏覽能力。
- I002-04 詳情與編輯可在本列表基礎上繼續承接。
- 未引入 BD Manager 選 active build 的產品語意。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`：若新增或調整 BD Manager 前端狀態、IPC 或目錄說明。
- `docs/USER_GUIDE.md`：若玩家/維護者可見的 BD Manager 列表使用方式成形。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

- I002-02：BD Manager 第二 exe、Vite 入口與 dev 同啟已完成。

## 實作要點

- 優先沿用 `src/api/tauri.ts` 與共用 TS 型別。
- 列表 state 應留在 `src-bd-manager/`，不要與 Overlay 的 `useOverlayData.buildInfo` 共用編輯狀態。
- 若需要額外縮略欄位，先確認現有 Rust/TS payload 是否已提供；新增 IPC 欄位須同步架構文檔。

## 決策記錄

- Sprint planning 確認本 task 只推進列表；I002-04 / I002-05 因依賴列表完成而不排入 Sprint 3。
- 2026-05-22：BD Manager 列表**排除** `onboarding-sample.json`（Overlay 引導專用，非維護對象）；`useBuildList` 以本地常數過濾，避免依賴 Overlay 引導模組。
- 2026-05-22：外部改檔自動刷新留待後續；本 task 提供手動「重新整理」，不啟動 `build_watcher`。

## 成果

- 新增 `src-bd-manager/useBuildList.ts`：呼叫 `listBuildFiles` + 平行 `loadBuildInfo`；過濾 `onboarding-sample.json`；per-file `ok` / `error` 狀態。
- 新增 `src-bd-manager/BuildListView.tsx`：表格顯示 name、檔名、職業、tags、來源、語言／版本；空目錄與列表讀取失敗文案；重新整理按鈕。
- 更新 `src-bd-manager/App.tsx`、`styles.css`：整合列表 UI；副標說明 active BD 仍在 Overlay Profile。
- 同步 `docs/ARCHITECTURE.md`、`docs/USER_GUIDE.md`。
- 驗證：`npm.cmd run check:encoding`、`npm.cmd run build` 通過；手動驗收 BD Manager 列表顯示 2 份 build，排除 `onboarding-sample.json`。
