# I026-01 Onboarding wizard

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I026-01 首次啟動引導 |
| Parent item | I026 首次啟動引導 |
| Sprint | Sprint 3 |
| Status | Done |
| Dependencies | I001-03, I008-02 |

## 需求

第一次啟動（**尚無 `data/settings.json`**）時，在真實 Overlay 上以 **Sample profile + BD 示範資料** 進行 **walkthrough**（高亮目標區塊 + 旁側說明 + 上一步／下一步／退出）。涵蓋互動方式、頂欄、提醒與錯誤、**裝備／技能／天賦三卡各一步**、收集卡、設定入口、浮球與換區提示示範。完成或退出後寫入 `settings.json`，之後不再自動啟動；設定頁可手動重新開啟引導。

## Scope

- 以 `settings_file_exists`（無 `settings.json`）觸發 walkthrough。
- 示範態載入 `data/build/onboarding-sample.json` 與 Sample Ranger 角色／區域，不寫入真實 profile。
- Overlay 內高亮 walkthrough，非獨立 wizard 視窗；右側旁注欄與 overlay 視窗分離。
- 完成／退出時 `save_settings` 建立設定檔（含自動偵測 Client.txt 路徑若可找到）；退出前還原進入引導前的視窗尺寸。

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
- 引導完成語意：無 `settings.json` → 首次 walkthrough；之後僅 **設定頁手動重播**（`walkthroughReplay`）。**不**因 Dev 模式每次啟動；不另加 `onboardingCompleted` 欄位（以是否已有 `settings.json` 為準）。
- 頂欄 **×** 改為 **退出進程**（`quit_application`）；**─** 仍為最小化浮球。Tray 保留顯示／退出選單，但 **× 不再最小化到 tray**。
- 裝備／技能／天賦旁注使用與左側卡片相同的 `build-card__*` 樣式片段，不複製整張卡片、不在左側卡片加標籤。

## 成果

- Rust：`settings_file_exists`；`set_walkthrough_session_active`、`cancel_pending_window_state_saves`、`persist_overlay_window_state`；無 settings 時 bootstrap 不啟動 watcher；`window_state.rs` 浮球 frame 驗證。
- 前端：`OnboardingWalkthrough`（高亮 + 旁注欄）、`OnboardingWalkthroughCalloutBody`（13 步，裝備／技能／天賦分步圖例）、`onboarding-sample.json` 示範 BD、`walkthroughSessionSnapshot` 進／出還原視窗。
- 設定頁 **重新查看功能引導**；Alt+Ctrl 全視窗拖曳；修正 `settingsFileMissing` 與 `settings_file_exists` 語意。
- 文檔：`USER_GUIDE.md`、`ARCHITECTURE.md` IPC 表。
- 驗證：`npm.cmd run build`、`cargo clippy -- -D warnings`；本機與 portable zip 換機測試通過。
- Step 6 清理（2026-05-22）：移除 `settings.devMode` 觸發 walkthrough 的殘留；文檔對齊「僅首次無 settings 或設定頁重播」。
