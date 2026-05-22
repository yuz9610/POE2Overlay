# Sprint 1 Summary

> **文檔目的**：本文件是 Sprint 1 的收尾摘要，保存 sprint outcome、完成／移出的 task、主要決策、文檔同步與驗證結果。  
> **不負責**：不作為未來 task 的唯一來源；下一步安排以 [SPRINTS.md](../../SPRINTS.md) 的 Task List 為準。

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 1 |
| Goal | 建立 Client.txt 監聽狀態 taxonomy 與設定頁第一版顯示；定案 BD Manager 獨立 exe IA 與 Profile build ownership／migration 語意。 |
| Status | Done |

## Outcome summary

Sprint 1 完成四項 foundation：watcher 狀態 taxonomy、設定頁監聽狀態 UI、BD Manager 資訊架構、Profile build 遷移語意。尚未實作第二 binary、header 健康燈或 profile schema migration（由 Sprint 2 task 承接）。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I001-01 Watcher 狀態與錯誤 taxonomy | 完整 taxonomy、UI label、severity；不需擴充 `watcher-status` payload。 | Task doc 驗收；`check:encoding`、`build`、clippy（Sprint 1 批次） |
| I001-02 設定頁監聽狀態顯示 | `watcherStatusView`、`WatcherStatusSection`、USER_GUIDE 監聽狀態說明。 | Task doc 驗收；同上 |
| I002-01 BD 管理資訊架構 | 獨立第二 exe、列表／詳情編輯；Overlay 只讀；active build 由 I008 承接。 | Task doc 驗收；同上 |
| I008-01 Profile build 遷移語意 | `profile.buildFile` ownership、legacy `settings.buildFile` 遷移規則、空值與 missing build。 | Task doc 驗收；同上 |

## Incomplete / moved / blocked tasks

無 Sprint 1 task 未完成。

**規劃合併（非 Task List ID）**：Sprint 1 收尾時曾草擬 `I001-04`（設定頁診斷簡化）、`I001-05`（最近事件降噪）、`I001-06`（健康狀態文檔）— 未寫入 Task List。Sprint 2 planning 已合併為單一 task **`I001-03`**（見 [SPRINTS.md](../../SPRINTS.md) Task List）。

## Major decisions

- `watcher-status` 保持機械狀態；`pathInvalid` 等由前端 derived taxonomy 推導。
- I001-02 為第一版設定頁 UI；不 rollback derived state，後續在 presentation 層簡化（由 I001-03 承接）。
- BD Manager = 獨立 exe；不提供 active build 選擇；取消錯誤的 I002-03a/b，改由 I008 承接 profile BD 選擇。
- `profile.buildFile` 為唯一長期 active build 來源；I008-01 僅定語意，schema 實作由 I008-02 承接。

## Docs sync summary

已同步：`SPRINTS.md`、`BRAINSTORM.md`、`ARCHITECTURE.md`、`USER_GUIDE.md`、`sprints/README.md`、Sprint 1 各 task doc。

## Verification summary

```pwsh
npm.cmd run check:encoding
npm.cmd run check:format
npm.cmd run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
```

## Next sprint handoff

以下 ID 均來自 [SPRINTS.md](../../SPRINTS.md) Task List（Sprint 2 已排入並完成者仍列為歷史 handoff 參考）：

| Task | 說明 |
|------|------|
| `I001-03` | Client.txt 健康指示器與診斷簡化（合併原 I001-04～06 草案） |
| `I002-02` | BD Manager 雙 binary 與 dev 同啟 |
| `I008-02` | Profile build schema、切換與設定 UI |

## Process notes

- I008-01 完成時程式仍用 `settings.buildFile` 屬預期，由 I008-02 實作 migration。
- I002-01 僅 IA，不含第二 binary 或 Manager UI。
