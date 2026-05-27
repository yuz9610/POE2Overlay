# Sprint Task 文檔

> **文檔目的**：本文件說明 `docs/sprints/` 的目錄結構、task doc 章節、summary 模板與 handoff 規則。  
> **不負責**：整體 workflow 規則在 [PROJECT_WORKFLOW.md](../PROJECT_WORKFLOW.md)；目前排程狀態在 [SPRINTS.md](../SPRINTS.md)。

本目錄保存每個 sprint 的 task 細節。`docs/SPRINTS.md` 負責排程與狀態追蹤；[docs/PROJECT_WORKFLOW.md](../PROJECT_WORKFLOW.md) 定義流程規則；本目錄負責保存每個 task 的需求、設計、決策、dependency 脈絡、驗收報告與完成成果。

## 結構

```text
docs/sprints/
├── TASK_TEMPLATE.md
└── Sprint X/
    ├── Ixxx-yy-task-name.md
    ├── SUMMARY.md
    └── ...
```

每個排入 sprint 的 task 都必須有獨立 `.md` 文件。task 文件本身是該 task 的驗收條件之一。新 task 請從 [TASK_TEMPLATE.md](./TASK_TEMPLATE.md) 複製，並使用與 Sprint 1 相同的章節命名（見下方「Task doc 章節」）。

## Task doc 章節

排入 sprint 的 task doc 應使用下列章節（與 [Sprint 1](./Sprint%201/) 一致）：

`Metadata` → `需求` → `Scope` → `驗證方式` → `成功標準` → `需要同步哪些文檔` → `Dependencies` → `實作要點` 或 `設計` → `決策記錄` → `成果`

執行 task 時若需記錄計劃，在 task doc 內以 `## 執行計劃` 小節補充，不必在規劃階段預留空殼。`TASK_TEMPLATE.md` 中的 Pre-flight、Execution plan、Completion checklist 為 agent 輔助欄位，寫入正式 task doc 時應折疊為上述章節。

**Commit 時機**：Step 4 執行完成不 commit；Step 5 驗收 `Accept` 確認後才 commit（含 log 清理）。見 [PROJECT_WORKFLOW.md § Commit Message](../PROJECT_WORKFLOW.md#commit-message) 與 [§ Diagnostic logging](../PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)。

## Sprint 區塊格式（`SPRINTS.md`）

Step 3 sprint planning 確認後，新 sprint **直接寫入** [`docs/SPRINTS.md`](../SPRINTS.md) 的 `### Current Sprint`（**不使用 `Next Sprint`**）。本節是 sprint 區塊格式的維護位置。

摘要：

- 標題：`#### Sprint X`
- 段落：`Sprint X 目標`、`並行方式`
- 表格：`| ID | Item | Progress | Notes |`（planning 時 `Progress` = `Planned`）
- 結尾：`本 sprint 刻意不包含：...`
- Step 6 收尾後移入 `SPRINTS.md` 的 `## Sprint History`，並加 `驗收報告` 連結
- Step 6 同步 `SPRINTS.md` Current Snapshot、parent item status、Task List status / sprint 欄位，並重排 Above The Line Items / Task List：兩表 item 順序一致，進行中 / 已開始在前，未開始居中，完成在後

## SUMMARY.md 模板（Step 6）

Step 6 寫入 `docs/sprints/Sprint X/SUMMARY.md` 時使用下列章節（標題與順序固定）。可從 [Sprint 2 SUMMARY](./Sprint%202/SUMMARY.md) 複製起點。

```markdown
# Sprint X Summary

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint X |
| Goal | （一段話） |
| Status | Done |

## Outcome summary

（本 sprint 達成了什麼）

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| Ixxx-yy | … | … |

## Incomplete / moved / blocked tasks

（無則寫「無」；合併／延後 task 在此說明，見下方 Handoff）

## Major decisions

- …

## Docs sync summary

（列出已同步文檔；未改 schema 等可註明「未需更新」）

## Verification summary

（自動命令 + 手動驗收摘要）

## Next sprint handoff

（**僅**列 `SPRINTS.md` Task List 中存在的 ID；每條註明解鎖依賴或建議主軸）

## SPRINTS.md status and ordering writeback

（列出 Step 6 確認後要同步的 Current Snapshot、parent item status、Task List status / sprint 欄位，以及 Above The Line Items / Task List 的共同 item 順序）

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | No action / … | No action / Minor cleanup / Needs brainstorm/review | 無 / … |
| Project structure | No action / … | No action / Minor cleanup / Needs brainstorm/review | 無 / … |
| Docs architecture | No action / … | No action / Minor cleanup / Needs brainstorm/review | 無 / … |
| Agent entrypoints | No action / … | No action / Minor cleanup / Needs brainstorm/review | 無 / … |

分類規則：

- `No action`：只記錄狀態良好或沒有變更需求。
- `Minor cleanup`：小型文檔整理、連結修正、模板微調，可隨 summary 寫回。
- `Needs brainstorm/review`：會改變 workflow、架構、產品方向、task 切分或文檔 ownership 的事項；不要在 summary 發明新 task，先回到 `BRAINSTORM.md` / Step 2 review / Step 3 planning。

## Process notes

（workflow / 規劃心得；不發明新 task ID；若已在上方分類為 Needs brainstorm/review，這裡只留下原因與建議入口）
```

## Handoff 與 Task List

- **Next sprint handoff** 與 Step 3 選 task 共用來源：[`docs/SPRINTS.md`](../SPRINTS.md) **Task List**。
- 勿在 `SUMMARY.md` 列出未登記的 task ID（例如規劃草案 `I001-04`）。若合併 task，寫「原草案 A/B/C 已合併為 `I001-03`」，並確認 Task List 已更新。
- 舊 summary 的 handoff 若與 Task List 不一致，以 **Task List 為準**；必要時修訂舊 `SUMMARY.md`（見 [Sprint 1](./Sprint%201/SUMMARY.md)）。
- Sprint summary 寫回時，Task List 的分組順序必須跟 Above The Line Items 的 item 順序一致；同一 parent item 的 tasks 連續排列，避免 handoff 與 dashboard 顯示分裂。

## Sprint 目錄

| Sprint | 說明 |
|--------|------|
| [Sprint 9](./Sprint%209/) | ad-hoc-014 飾品 item bases 抓取 / 清洗 / 生成 DB（Done）；ad-hoc-015 BD Manager 顯示優化（Deferred）；I032-04 draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion（Done）；ad-hoc-018 draft prompt 優化 + draft JSON schema 調整（In progress） |
| [Sprint 8](./Sprint%208/) | I030-09 Build JSON 1.0 runtime + migration；I030-08 UI chrome i18n（三 app 三 locale baseline，每 binary 獨立 UI locale）；ad-hoc-013 三 app 全 component feature validation + 修復（scope cut，剩餘拆 Sprint 9） — [SUMMARY](./Sprint%208/SUMMARY.md) |
| [Sprint 7](./Sprint%207/) | I030-01、I030-02、I030-04、I030-07 多語言架構、catalog schema、三 app 顯示與 Build JSON schema；I027-03/04 Catalog Dev 全 domain 瀏覽 + 六段式 pipeline；I029-01～04 poe2db 抓取、清洗校驗、diff 與 DB 導入流水線；ad-hoc-010/011/012 areas v2 + 全語系 import + force fallback — [SUMMARY](./Sprint%207/SUMMARY.md) |
| [Sprint 6](./Sprint%206/) | I027-01 Catalog Dev exe + `--target`；ad-hoc-009 Overlay dev 区域卡内联编辑 — [SUMMARY](./Sprint%206/SUMMARY.md) |
| [Sprint 5](./Sprint%205/) | ad-hoc-004／006／007／008；I032-01～02 Done；I032-03／ad-hoc-005 Deferred — [SUMMARY](./Sprint%205/SUMMARY.md) |
| [Sprint 4](./Sprint%204/) | I002-04、I002-05 Done；I013-01 Deferred — [SUMMARY](./Sprint%204/SUMMARY.md) |
| [Sprint 3](./Sprint%203/) | I026-01、I009-01、I002-03、ad-hoc-001～003；[驗收報告](./Sprint%203/SUMMARY.md) |
| [Sprint 2](./Sprint%202/) | I002-02、I008-02、I001-03、I010-01；[驗收報告](./Sprint%202/SUMMARY.md) |
| [Sprint 1](./Sprint%201/) | I001 監聽狀態；I002 BD Manager IA；I008 Profile build 語意；[驗收報告](./Sprint%201/SUMMARY.md) |
