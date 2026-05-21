# Sprint 1 驗收報告

## Sprint 目標

Sprint 1 聚焦基礎決策與第一版可驗收交付：

- 建立 `Client.txt` 監聽狀態 taxonomy，釐清無路徑、錯路徑、停止、重試、正常監聽與等待遊戲事件等狀態。
- 完成設定頁第一版監聽狀態顯示，讓使用者能判斷 overlay 沒反應的主要原因。
- 定案 PoE2 BD Manager 作為獨立第二 exe 的資訊架構與資料邊界。
- 定案 Profile build ownership 與 migration 語意，避免後續 BD Manager 或 Overlay 寫錯持久化位置。

## 驗收範圍

| Task | 狀態 | 驗收結論 |
|------|------|----------|
| I001-01 Watcher 狀態與錯誤 taxonomy | Done | 通過。已定義完整 taxonomy、UI label、severity 與建議行動；確認不需擴充 `watcher-status` payload。 |
| I001-02 設定頁監聽狀態顯示 | Done | 通過。設定頁已整合監聽狀態區塊、derived view model、session 最近事件與玩家文檔。 |
| I002-01 BD 管理資訊架構 | Done | 通過。已定案 BD Manager 為獨立 exe、一般視窗、列表與詳情／編輯流程；Overlay 對 build JSON 只讀。 |
| I008-01 Profile build 遷移語意 | Done | 通過。已定義 `profile.buildFile` ownership、舊 `settings.buildFile` migration、空值與 missing build 行為。 |

## 主要驗收結果

### I001-01

- Taxonomy 覆蓋 `notConfigured`、`pathInvalid`、`stopped`、`retrying`、`running`、`waitingForEvent`。
- `watcher-status` 保持 Rust watcher thread 的機械狀態，只表示 `running` / `retrying` / `stopped` 與 message。
- `pathInvalid` 由 `clientTxtPath` 非空加 `startWatcher` 專屬錯誤推導，不使用 bootstrap 全域 error。
- `running` 與 `waitingForEvent` 只看 watcher 啟動後收到的 `area-changed` / `character-changed`。

### I001-02

- 新增 `src/app/watcherStatusView.ts` 作為設定頁狀態推導來源。
- `useOverlayData` 新增 `watcherStartError`、`sessionAreaEvent`、`sessionCharacterEvent`、`watcherStatusView`。
- 設定頁整合 `WatcherStatusSection`，顯示目前路徑狀態、主要錯誤、建議行動與本次啟動最近事件。
- `docs/USER_GUIDE.md` 已補充 Client.txt 監聽狀態說明。
- 後續產品方向已重新評估：保留現有 derived state，不 rollback；新的 header 紅／黃／綠狀態指示器由後續 task 承接。

### I002-01

- BD Manager 定案為獨立第二 exe，不是 Overlay 子面板或設定頁區塊。
- BD Manager 負責瀏覽、詳情、就地編輯 `data/build/*.json`。
- Overlay 對 build JSON 只讀。
- BD Manager 不提供 active build 選擇、不寫 `profile.buildFile` 或 `settings.buildFile`。
- 已修正後續 task 拆分，取消原本錯誤的 I002-03a / I002-03b，改由 I008 承接 profile build selection。

### I008-01

- `profile.buildFile` 定案為唯一長期 active build selection 來源。
- `settings.buildFile` 不再作為 active build 或新角色 default。
- `""` 表示不用 BD / 不讀取 build JSON。
- 舊 `settings.buildFile` 只在 active profile 的 `buildFile` 為空時遷移；遷移或忽略後清除。
- active profile 指向不存在的 build file 時，前端應顯示 warning、以無 BD 狀態繼續，並保留 profile 原值方便修復。

## 文檔同步

Sprint 1 已同步以下文件：

- `docs/SPRINTS.md`
- `docs/BRAINSTORM.md`
- `docs/ARCHITECTURE.md`
- `docs/USER_GUIDE.md`
- `docs/sprints/README.md`
- `docs/sprints/Sprint 1/I001-01-watcher-status-taxonomy.md`
- `docs/sprints/Sprint 1/I001-02-settings-watcher-status.md`
- `docs/sprints/Sprint 1/I002-01-bd-management-ia.md`
- `docs/sprints/Sprint 1/I008-01-profile-build-migration-semantics.md`

## 自動驗收

已執行並通過：

```pwsh
npm.cmd run check:encoding
npm.cmd run check:format
npm.cmd run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
```

## 後續承接

Sprint 1 完成的是 foundation，後續應由以下 task 承接：

- I001-03 Header Client.txt 狀態指示器
- I001-04 設定頁 Client.txt 診斷簡化
- I001-05 最近事件顯示降噪
- I001-06 Client.txt 健康狀態文檔同步
- I002-02 BD Manager 雙 binary 與 dev 同啟
- I008-02 Profile build schema 與型別
- I008-03 Profile 切換自動切 build
- I008-04 Profile 綁 BD 設定 UI

## 驗收注意事項

- I001-02 是第一版設定頁狀態 UI。後續不應 rollback 現有狀態推導，而應在 presentation layer 上簡化玩家可見 UI。
- I008-01 尚未實作 schema migration；目前程式仍使用 `settings.buildFile` 屬於預期狀態，後續由 I008-02 / I008-03 承接。
- I002-01 只定案 IA 與資料邊界，不包含第二 binary 或 BD Manager UI 實作。
