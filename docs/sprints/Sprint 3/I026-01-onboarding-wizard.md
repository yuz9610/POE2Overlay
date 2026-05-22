# I026-01 Onboarding wizard

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I026-01 首次啟動引導 |
| Parent item | I026 首次啟動引導 |
| Sprint | Sprint 3 |
| Status | Planned |
| Dependencies | I001-03, I008-02 |

## 需求

第一次啟動時提供分步引導，幫助玩家完成最小可用設定：確認遊戲會寫入 `Client.txt`、偵測或手動填入 `Client.txt`、可選擇目前 profile 的 BD、理解透明度與浮球入口。完成或略過後寫入持久標記，避免每次啟動重複出現；設定頁需能重新開啟引導。

## Scope

- 定義 `onboardingCompleted`、完成、略過、從設定重新開啟的語意與持久化位置。
- 建立首次啟動 wizard shell 與必要步驟 UI。
- 引導 Client.txt 設定流程，復用既有偵測與健康狀態語意。
- 提供可選 BD 選擇入口，遵守 profile 擁有 `buildFile` 的 ownership。
- 說明透明度與浮球入口。

Non-goals：

- 不建立日常監聽失敗排查精靈。
- 不實作浮球換區 toast；該行為由 I009-01 負責。
- 不改變 BD Manager 對 build 檔的 ownership。

## 驗證方式

- 首次啟動時未完成 onboarding 會出現引導。
- 完成與略過都會持久化，重新啟動不再自動出現。
- 設定頁可重新開啟引導。
- Client.txt 與 BD 步驟能沿用現有設定與 profile build 流程。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`；若改 Rust 設定 schema 或 IPC，補跑 `cargo clippy -- -D warnings`。

## 成功標準

- 新玩家能從引導完成最小設定，不需要先理解設定頁全部欄位。
- onboarding 狀態不會破壞既有 settings/profile migration。
- 引導中的浮球說明不暗示 I009-01 尚未完成的換區 toast 行為。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：玩家如何使用首次啟動引導與重新開啟。
- `docs/ARCHITECTURE.md`：若新增 settings 欄位、IPC 或前端狀態入口。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

- I001-03：Client.txt 健康狀態與設定頁診斷已完成，可被 onboarding 復用。
- I008-02：profile build ownership 已完成，可讓 onboarding 設定目前 profile 的 build。

## 實作要點

- 優先沿用現有 settings/profile IPC 與前端狀態，避免建立第二套設定來源。
- wizard 只承擔首次設定，不承擔後續日常錯誤排查。
- 若新增設定欄位，需同步 Rust settings、TS 型別與玩家文檔。

## 決策記錄

- Sprint planning 確認本 task 與 I009-01 同 sprint，但 scope 分離：本 task 只說明浮球入口，不實作換區 hint toast。

## 成果

待 Step 4 execution 回填。
