# Sprint Task 文檔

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

Step 3 sprint planning 確認後，新 sprint **直接寫入** [`docs/SPRINTS.md`](../SPRINTS.md) 的 `### Current Sprint`（**不使用 `Next Sprint`**）。格式與範例見 [SPRINTS.md § Sprint 區塊格式](../SPRINTS.md#sprint-區塊格式)。

摘要：

- 標題：`#### Sprint X`
- 段落：`Sprint X 目標`、`並行方式`
- 表格：`| ID | Item | Progress | Notes |`（planning 時 `Progress` = `Planned`）
- 結尾：`本 sprint 刻意不包含：...`
- Step 6 收尾後移入 `### Previous Sprints`，並加 `驗收報告` 連結

## Sprint 目錄

| Sprint | 說明 |
|--------|------|
| [Sprint 2](./Sprint%202/)（進行中） | I002-02、I008-02、I001-03、I010-01 |
| [Sprint 1](./Sprint%201/) | I001 監聽狀態；I002 BD Manager IA（獨立 exe）；I008 Profile build 語意；[驗收報告](./Sprint%201/SUMMARY.md) |
