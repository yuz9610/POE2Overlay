# Ixxx-yy Task Name

> **文檔目的**：本文件是建立新 task doc 時的欄位與 checklist 參考，幫助記錄 scope、non-goals、驗收、文檔同步與 Step 4/5 狀態。  
> **不負責**：實際 workflow 規則以 [PROJECT_WORKFLOW.md](../PROJECT_WORKFLOW.md) 為準；正式 task doc 可依 [README.md](./README.md#task-doc-章節) 使用較精簡章節。

> 寫入 `docs/sprints/Sprint X/` 時，請改用與 Sprint 1 相同的章節命名：`需求`、`驗證方式`、`成功標準`、`需要同步哪些文檔` 等。見 [sprints/README.md](./README.md#task-doc-章節)。下方欄位供規劃與執行時參考，不必全部原樣貼入 task doc。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | Ixxx Item Name |
| Sprint | Sprint X |
| Status | Planned |
| Type | Implementation / Design |
| Dependencies | 無 / Ixxx-yy（只列硬依賴） |

## Pre-flight

開始前確認：

- 已閱讀本 task 的 parent item 與 dependency task 摘要。
- 已確認 [PROJECT_WORKFLOW.md](../PROJECT_WORKFLOW.md) 的狀態轉移規則。
- 涉及架構、IPC、資料流或文檔同步時，已對照 [ARCHITECTURE.md](../ARCHITECTURE.md)。
- 涉及中文 JSON、PowerShell 或大量文字檔時，已對照 [ENCODING.md](../ENCODING.md)。

## 目標

### Parent Item 目標

說明這個大的 item 想達成什麼產品或工程目標。這裡描述的是 `Ixxx` 的整體方向，不只限本 task。

### 本 Task 目標

說明這個 task 在 parent item 中負責完成哪一段、為什麼現在需要做、完成後會解鎖什麼後續工作。

## Dependencies

| Task | Status | Summary |
|------|--------|---------|
| 無 | - | - |

若有 dependency，列出硬 dependency task 的目前狀態與一句話摘要；若 dependency 尚未完成，說明本 task 是否只能先做設計、是否 blocked，或需要等 dependency 完成後才能實作。

Dependency 只列「沒有完成就不能開始或不能驗收」的 task。不要在 dependency 欄寫「建議先完成」「可選」「最好先做」。若不確定是否為 dependency，先放在 confirmation questions，不寫入正式 dependency。

## Scope

本 task 要做：

- ...

本 task 不做：

- ...

若 scope / non-goals 尚未確定，先停在 execution plan proposal，等人類確認後再寫回本文件。

## 可能修改的檔案

| 類型 | 檔案 |
|------|------|
| Rust / Tauri | ... |
| Frontend | ... |
| Data | ... |
| Docs | ... |

## 驗收標準

- ...
- ...
- ...

## 實作 / 設計要點

Implementation task：寫主要檔案、資料流、UI 行為、IPC 或資料更新方式。

Design task：寫候選方案、最後決策、邊界、後續 task 如何承接。

## Execution plan

開始執行前，agent 先提出 plan，經人類確認後回填：

- Plan confirmed by: 人類 / 其他說明
- Scope:
- Non-goals:
- 可能修改的檔案:
- 文檔同步:
- 驗證方式:

## 文檔同步

依 [ARCHITECTURE.md § 文檔同步](../ARCHITECTURE.md#文檔同步) 判斷：

- 需要同步：
  - ...
- 無需同步，原因：
  - ...

## 驗證

- `npm.cmd run check:encoding`
- 依變更範圍補充 `npm.cmd run build`、`npm.cmd run check:format`、`cargo check`、`cargo clippy` 或手動驗證案例。

## Diagnostic logging（execute → accept）

Step 4：**功能／行为改动须伴随相应 log**；填写 **「验收操作与 log 对照表」**（手動步骤 → 预期 log 文件 / target / 关键字 → 最低 level）。Step 5：人类完成手動步骤后，**agent 自行读取** `logs/overlay.log` / `logs/bd_manager.log` 对照验收。Accept 后 **downgrade** 暂时性 log，**保留** milestones 的 `info` 与 warn/error。规则见 [PROJECT_WORKFLOW.md § Diagnostic logging](../PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)。

Execute 完成後在此記錄：

- **验收操作与 log 对照表**（完整版）
- `POE2OVERLAY_LOG` 建议与 agent 读 log 命令

Accept 通過後：

- 已 downgrade／删除哪些 log
- **保留**哪些 milestone `info` / `warn` / `error`

## Completion checklist

Execution 完成前確認：

- Scope 內項目已完成。
- Non-goals 沒有被偷偷實作。
- 文檔同步已完成，或已寫明無需同步原因。
- 驗證命令與手動驗證結果已記錄。
- Diagnostic logging 对照表与 agent 读 log 结果已记录（见上方小節）。
- 本文件「成果」已回填。
- Task 尚未標為 `Done`，等待 Step 5 驗收。
- **尚未** git commit（Step 4 不 commit）。

Acceptance 通過後確認：

- 暂时性 diagnostic log 已适当 **downgrade**（milestones 保留 info）。
- `SPRINTS.md` 的 Task List 狀態已更新為 `Done`。
- 本文件 `Status` 已更新為 `Done`。
- 已建立 git commit；格式見 [PROJECT_WORKFLOW.md § Commit Message](../PROJECT_WORKFLOW.md#commit-message)：
  - First line：`Ixxx Item Name Ixxx-yy Accept task`
  - Body：Step 5、Updated files、Acceptance summary（含 log 清理）
  - Trailer：`Co-authored-by: CursorAgent` 或 `Co-authored-by: CodexAgent`

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| YYYY-MM-DD | ... | ... |

## 成果

完成後回填：

- 主要改動
- 驗證結果
- 後續注意事項
