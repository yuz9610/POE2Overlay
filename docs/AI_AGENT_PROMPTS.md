# AI Agent Prompt 模板

> **文檔目的**：本文件只保存六步 workflow 的可複製 prompt 與必要的短摘要，方便在 Codex / Cursor / 外部 LLM 中使用。  
> **規則來源**：流程規則、狀態轉移與 commit 規範以 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) 為準；本文件不得新增獨有規則。

本文件保存本專案六步 workflow 的**可複製 prompt**。  
**規則單一真相**：[PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)（含 § Agent 強制規則、§ Workflow 文檔維護）。人類速查：[AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md)。Agent 摘要：[AGENTS.md](../AGENTS.md)、[workflow.mdc](../.cursor/rules/workflow.mdc)。

## Agent 強制規則（摘要）

完整條文與狀態轉移見 [PROJECT_WORKFLOW.md § Agent 強制規則](./PROJECT_WORKFLOW.md#agent-強制規則)。修改規則時**先改 PROJECT_WORKFLOW**，再同步本節與其他入口。

1. 先 proposal，後寫回（第一次回覆不改 repo、不 commit）。
2. 跳過確認僅限同一則訊息內的明確用語（見 PROJECT_WORKFLOW 或 AI_AGENT_SETUP）；`In progress` / `Planned` 不跳過。
3. `執行 task` → 階段 A plan，確認後階段 B；Step 4 不 commit。
4. `驗收 task` → 先 review，Accept 確認後 Done + commit + log 清理。
5. Proposal 階段可讀檔，不可寫入 repo。

使用方式：

1. 選擇對應 step 的 prompt。
2. 替換 `{...}` 佔位內容。
3. **預設**等待人類確認後再寫回；若要跳過，使用者必須在**同一則訊息**明確說明（見上第 2 點）。

在 Codex / Cursor 這類會讀取本 repo agent 規則的工具中，可以使用短命令：

| 短命令 | 對應 prompt |
|--------|-------------|
| `brainstorm 3 個新的 idea` | `1. Brainstorm ideas` |
| `review brainstorm ideas` | `2. Review brainstorm ideas` |
| `進行 sprint planning` | `3. Sprint planning` |
| `執行 task Ixxx-yy` | `4. Execute task` |
| `驗收 task Ixxx-yy` | `5. Accept task` |
| `做 Sprint X summary` | `6. Sprint summary` |

## Commit pattern quick reference

詳細規則見 [PROJECT_WORKFLOW.md § Commit Message](./PROJECT_WORKFLOW.md#commit-message)。

| Workflow step | 何時 commit | Commit first line |
|---------------|-------------|-------------------|
| Step 1 Brainstorm ideas | 確認寫回後 | `Workflow Step 1 Brainstorm ideas` |
| Step 2 Review brainstorm ideas | 確認寫回後 | `Workflow Step 2 Review brainstorm ideas` |
| Step 3 Sprint planning | 確認寫回後 | `Workflow Step 3 Plan Sprint X` |
| Step 4 Execute task | **不 commit** | — |
| Step 5 Accept task | `Accept` 確認後（含程式、Done、log 清理） | `Ixxx Item Name Ixxx-yy Accept task` |
| Step 6 Sprint summary | 確認寫回後 | `Workflow Step 6 Sprint X summary` |

**Agent 必做（不可只寫 first line）：**

1. Body：workflow step、主要文件、Step 5 驗收摘要（含 log 清理）；用 prose 段落，對齊 repo 既有 Accept commit（如 `I008 Profile Build I008-02 Accept task`）。
2. 最後一行 co-author trailer（無 email）：
   - Cursor → `Co-authored-by: CursorAgent`
   - Codex → `Co-authored-by: CodexAgent`
   - Claude / Claude Code → `Co-authored-by: ClaudeAgent`
   - Kiro → `Co-authored-by: KiroAgent`
3. Windows：用 `git commit -F` 寫入 UTF-8 無 BOM message 檔；勿依賴 Shell 自動注入含 `<email>` 的 trailer。見 PROJECT_WORKFLOW § Windows / Cursor agent 建議 commit 方式。

若使用的 AI 工具不會讀取 repo 文件，請手動複製下方對應 prompt。

---

## 1. Brainstorm ideas

```text
你作為一個資深產品工程師、桌面工具維護者、PoE2 leveling 輔助工具顧問，以及能照顧 solo maintainer 長期維護成本的技術夥伴，請基於本專案目前的產品邊界與技術架構，brainstorm {N} 個新的 candidate ideas。

請先閱讀：
- docs/PROJECT_WORKFLOW.md
- docs/BRAINSTORM.md
- docs/SPRINTS.md
- docs/ARCHITECTURE.md
- 必要時閱讀 USER_GUIDE.md、BUILD_JSON.md、CREATE_BUILD.md

產品邊界：
- 本工具以 PoE2 leveling / area overlay / local build data 為核心。
- 優先考慮本機、可維護、可驗證的功能。
- 不提出需要讀記憶體、讀背包、雲同步、即時物價或長期外部服務的 idea，除非只是明確說明為什麼不建議做。

要求：
- 從產品、工程、資料、使用者體驗、維護成本中至少兩個角度思考。
- 每個 candidate 都必須先檢查是否和 docs/BRAINSTORM.md 或 docs/SPRINTS.md 中既有 idea / item / task 重複或類似。
- 若類似 idea 已是 Above the line，標記為「duplicate of Ixxx」，不建議新增，只能建議合併 note。
- 若類似 idea 是 Below the line / Rejected / Needs evidence，先引用舊理由的摘要，再判斷是否有新的條件值得 re-review；若沒有新條件，不建議重開。
- 若沒有重複，才標記為 new candidate。
- 不要為了湊滿 {N} 個而硬編低價值 idea；如果不足 {N} 個，說明原因。
- 不要修改文件，先輸出 proposal 等我確認。

輸出格式：
對每個 candidate 使用以下格式：

1. Title
2. One-line summary
3. Source angle: Product / Engineering / Data / UX / Maintenance
4. Similar existing ideas or tasks: Ixxx / Ixxx-yy / none
5. Classification: duplicate / re-review / new
6. Value hypothesis
7. Feasibility note
8. Suggested next action: do not add / re-review existing idea / add as new Idea Inbox item

最後補一段：
- Recommended writeback after confirmation
- Suggested commit first line after confirmed writeback: `Workflow Step 1 Brainstorm ideas`
- Questions for human confirmation
```

---

## 2. Review brainstorm ideas

```text
你作為一個資深產品工程師、技術負責人、PoE2 工具維護者與 solo maintainer advisor，請 review docs/BRAINSTORM.md 中新加入、狀態為 New、或被要求重新 review 的 ideas。

請先閱讀：
- docs/PROJECT_WORKFLOW.md
- docs/BRAINSTORM.md
- docs/SPRINTS.md
- docs/ARCHITECTURE.md
- 相關 task docs（若是舊 idea 重開）

要求：
- 逐個從價值與可行性 review；不要只給結論，要給理由。
- 先檢查是否和既有 `BRAINSTORM.md` idea、`SPRINTS.md` item/task 或 sprint docs 重複。
- 對每個 idea 給出 `Above the line` / `Below the line` / `Rejected` / `Needs evidence` 建議。
- 若建議 `Needs evidence`，要說明需要什麼證據、如何取得、是否需要 spike task。
- 若建議 `Below the line` 或 `Rejected`，要寫清楚重開條件。
- 對 `Above the line` idea，必須在本步完成：
  - parent item 描述
  - item size 判斷
  - 是否需要拆分
  - 具體 tasks
  - dependencies
  - non-goals
  - 初步驗收方式
  - 文檔同步預期
- 若 item 已經具體到「做什麼、改哪裡、怎麼驗收」都清楚，預設提出單一 task；不要為了形式拆成 design / implementation / docs。
- 若 idea 很大、很虛、尚未具體到可直接排 sprint，或有 schema / IPC / IA / migration / ownership / data validation 邊界需要先定案，才拆成多個可驗收 tasks。
- 單一 task 也可以包含必要的小型設計決定、實作、文檔同步與驗證；只有需要獨立 decision gate 或交付順序時才拆。
- Dependencies 只列硬依賴 task ID 或 `無`：沒有完成就不能開始或不能驗收。不要寫「建議先完成」「可選」「最好先做」；若一個 task 真的很需要另一個 task 先完成，就把它列為 dependency，否則不要作為排程前置。若不確定是否為 dependency，放到 Decisions needing human confirmation，不要自行模糊處理。
- Proposed writeback 必須是確定內容：scope、non-goals、dependencies、acceptance notes 都不能含模糊選項；未決事項只放在 Decisions needing human confirmation，等確認後才寫回正式文件。
- 不要決定哪些 task 進下一個 sprint；Sprint Planning 才做這件事。
- 不要修改文件，先輸出 review proposal 等我確認。

輸出格式：
對每個 idea 使用以下格式：

1. Idea ID / title
2. Duplicate check: similar idea/item/task or none
3. Value review
4. Feasibility review
5. Decision recommendation: Above the line / Below the line / Rejected / Needs evidence
6. Rationale
7. Reopen condition or evidence needed

若 recommendation 是 Above the line，追加：

8. Parent item proposal:
   - ID suggestion
   - Name
   - Description
   - Priority suggestion: P0 / P1 / P2
9. Task split proposal:
   - Task ID suggestion
   - Task name
   - Type: Design / Implementation / Data / Docs / Validation
   - Dependencies: hard task IDs only, or 無
   - Scope
   - Non-goals
   - Acceptance notes
   - Expected docs sync
10. Suggested SPRINTS.md writeback:
   - Above The Line Items row
   - Task List rows

最後補一段：
- Decisions needing human confirmation
- Proposed BRAINSTORM.md writeback
- Proposed SPRINTS.md writeback
- Suggested commit first line after confirmed writeback: `Workflow Step 2 Review brainstorm ideas`
```

---

## 3. Sprint planning

```text
你作為一個資深工程 lead、產品 delivery planner 與 solo maintainer 節奏管理者，請基於目前已確認的 items/tasks 進行 sprint planning。

請先閱讀：
- docs/PROJECT_WORKFLOW.md
- docs/SPRINTS.md
- 相關 task docs

要求：
- 不新增 idea。
- 不重新發明 task；只從 `SPRINTS.md` Task List 選。
- 不在這一步拆 task；若發現 task 拆分不清楚，標記為「needs Step 2 rework」，不要硬排進 sprint。
- 根據 priority、dependency、scope、驗收清晰度與 sprint 目標，建議本輪 sprint 包含哪些 tasks。
- 檢查 Task List 的 dependency 欄是否只包含硬依賴 task ID 或 `無`；若看到「建議先完成」「可選」「最好」等模糊依賴，先標記為 needs Step 2 cleanup，要求改成明確 dependency 或移除前置。
- 排程優先序：先完成之前已開始、已排期但未收尾、或從上一個 sprint 承接的 tasks；再推進大型 item 的下一個可驗收 task；若仍有 capacity，才加入小型、獨立、低依賴且驗收清楚的 task。
- 優先選 dependency 已滿足、可並行、能形成清楚 sprint outcome 的 tasks。
- 若 task 彼此有順序依賴，除非前置很小且可在同 sprint 完成，否則通常只排前置 task。
- 明確列出 not included tasks 與原因，例如 dependency 不滿足、scope 過大、驗收不清楚、priority 較低。
- 若 `SPRINTS.md` 已有 Current Sprint 且仍有未完成 task，在 proposal 中說明是否需先 Step 6 收尾、延後移出，或覆蓋排新 sprint。
- 若 task doc 不存在，只建議建立 skeleton；章節用 `需求`、`Scope`、`驗證方式`、`成功標準` 等（見 `docs/sprints/README.md`）；詳細 execution plan 留到 Step 4。
- **確認寫回後，新 sprint 直接成為 `SPRINTS.md` 的 Current Sprint**；不要使用 `Next Sprint`。
- 寫回時 task / 進度表狀態為 `Planned`；不要把 task 標為 `In progress`（只有 Step 4 才改）。
- 寫回的 Current Sprint 必須符合 `docs/sprints/README.md` § Sprint 區塊格式（`Sprint X 目標`、`並行方式`、進度表、`本 sprint 刻意不包含`）。
- 不要修改文件，先輸出 planning proposal 等我確認。

輸出格式：
1. Sprint candidate
   - Sprint number
   - Sprint goal
   - Outcome statement
2. Included tasks
   - Task ID
   - Name
   - Why now
   - Planning role: carry-over / large-item progress / capacity filler
   - Dependency status
   - Expected outcome
   - Existing task doc? yes/no
3. Dependency notes
   - Tasks that must happen before others
   - Tasks safe to run in parallel
4. Not included tasks
   - Task ID
   - Reason
   - What would make it eligible later
5. Proposed Current Sprint block（Markdown）
   - 依 `docs/sprints/README.md` Sprint 區塊格式產出完整 `#### Sprint X` 區段（含進度表與「本 sprint 刻意不包含」）
6. Required writeback after confirmation
   - `SPRINTS.md`：寫入 **Current Sprint**（貼上第 5 節區塊）；**不**建立 `Next Sprint`
   - Task List：`Sprint` 欄與 `Status` = `Planned`
   - `docs/sprints/Sprint X/*.md` task doc skeletons（`Metadata.Status` = `Planned`）
   - 必要時 `docs/sprints/README.md` Sprint 目錄表
7. Suggested commit first line after confirmed writeback
   - `Workflow Step 3 Plan Sprint X`
8. Questions for human confirmation
```

---

## 4. Execute task

```text
請執行 task {TASK_ID}：{TASK_NAME}。

【硬性規則 — 必須遵守】
- 本 prompt 分兩階段；除非我在同一則訊息明確說「直接执行 / 跳过确认 / skip confirmation」等，否則你**第一次回覆只能做階段 A**。
- 階段 A 期間：**禁止**修改任何 repo 文件（含 task doc、SPRINTS.md、程式、文檔）；**禁止** git commit；**禁止**因 task 已是 In progress 而跳過 plan。
- 若工作區已有未驗收的 Step 4 改動：在階段 A 說明現狀與建議後續，仍等我確認再繼續編輯。
- 只有我確認 execution plan 後，才能進入階段 B。

請先閱讀：
- docs/PROJECT_WORKFLOW.md（§ Agent 強制規則、§ 4 Execute task）
- docs/SPRINTS.md
- 該 task doc
- dependency task docs
- docs/ARCHITECTURE.md
- docs/ENCODING.md
- task scope 相關的程式碼與文檔

流程要求：
- 分兩階段執行；**不可合併成一次回覆直接實作**（除非我明確跳過確認）。

階段 A：Plan proposal（本 turn 只做這個）
- 先收集資訊，讀 task doc、dependency、相關程式碼與相關 docs。
- 檢查 task 是否已排入 sprint；若未排入，先指出並等我確認是否仍要執行。
- 檢查 dependency 是否已完成；若未完成，說明是否 blocked。
- 若 task / 工作區已是 In progress，在 plan 中說明已完成與待做，不要假設可以繼續改 code。
- 輸出 execution plan，包含：
  - current understanding
  - scope
  - non-goals
  - likely files to touch
  - docs sync expected
  - verification plan
  - open questions
- **在我確認 plan 前，不要修改程式或文檔。**
- 結尾必須寫：**「等待你確認後才進入階段 B。」**

階段 B：Implementation（僅在我確認 plan 之後的 turn）
- 我確認後，先把 confirmed execution plan 寫入 task doc。
- 將 `SPRINTS.md` 和 task doc 狀態更新為 `In progress`（若尚未）。
- 按 plan 實作，保持最小 diff，不做未請求重構。
- 依 PROJECT_WORKFLOW「Diagnostic logging」：**功能／行为改动须伴随相应 log**；在相关路径加入 diagnostic log（Rust `log::debug!` / `trace!`、前端统一 `appLog` 模组）；task doc 填写 **「验收操作与 log 对照表」**（手動步骤、预期 log 文件/target/关键字、`POE2OVERLAY_LOG` 建议）。
- 若實作中發現 scope、dependency 或設計假設變了，先停下來回報，不要自行擴 scope。
- 執行必要驗證；若不能執行某項驗證，記錄原因。
- 執行完成後，將主要改動、驗證結果、log 觀察方式、未解問題、後續注意事項寫回 task doc。
- 不要直接把 task 標成 Done；Done 由 Step 5 驗收決定。
- **不要**建立 git commit；除非我明確要求，變更留在工作區等待驗收。

若這是第一次回覆本 task：**只輸出階段 A**，並在末尾明確請求確認。不要開始階段 B。

輸出格式（階段 A）：
1. Task context summary
2. Dependency status
3. Proposed scope
4. Non-goals
5. Likely files to touch
6. Docs sync expected
7. Verification plan
8. Diagnostic logging plan（模块／情境、对照表草稿、`POE2OVERLAY_LOG` 建议）
9. 验收操作与 log 对照表（手動步骤 → 预期 log）
10. Open questions
11. Commit timing reminder：Step 4 不 commit；驗收通過後 Step 5 才 commit
12. **Confirmation needed before edits** — 明確寫「等待確認後才進入階段 B」
```

---

## 5. Accept task

```text
請驗收 task {TASK_ID}：{TASK_NAME}。

【硬性規則 — 必須遵守】
- 第一次回覆**只能**輸出 acceptance review；**禁止**修改程式、文檔、task / sprint 狀態、**禁止** git commit。
- 只有我明確確認 Accept（或同一則訊息明確 skip confirmation）後，才能標 Done、清理 log、commit。
- 不要因為 execute 已完成就自動 Accept。

請先閱讀：
- docs/PROJECT_WORKFLOW.md
- docs/SPRINTS.md
- 該 task doc
- dependency task docs（若相關）
- 本次 diff 或相關修改文件
- 驗證命令結果
- **logs/overlay.log** 和／或 **logs/bd_manager.log**（agent **自行读取**，对照 task doc「验收操作与 log 对照表」）

要求：
- 這一步先輸出 acceptance review；除非我明確要求，先不要修改程式、文檔或狀態。
- 人类应已按 task doc 完成手動步骤；若尚未，在 review 中标注并仍可读现有 log 评估。
- 對照 task doc 的 goal、scope、non-goals、驗收標準、execution result 与 completion checklist。
- **Log verification（必须）**：读取对应 log 文件 tail，逐步对照对照表；输出匹配／缺失／异常 warn/error。
- 檢查 execute 期間的 diagnostic log 是否足以支援驗收；若 Accept，确认后续需 downgrade 哪些 log、保留哪些 milestones。
- 檢查 `SPRINTS.md` 中 task 的 sprint/status/dependency 是否一致。
- 檢查文檔同步是否完成；若 task 聲稱無需同步，要判斷理由是否成立。
- 檢查驗證命令與手動驗證是否足夠；若有未跑的驗證，要判斷是否可接受。
- 檢查是否有 scope creep、未記錄決策、或成果沒有回填。
- 給出 `Accept` / `Needs changes` / `Blocked` 建議。
- `Accept` 只代表建議；不要修改文件，先輸出 acceptance review 等我確認。

輸出格式：
1. Task identity
   - Task ID
   - Sprint
   - Current status
2. Scope completion
   - Done
   - Missing
3. Non-goals and scope creep check
4. Dependency check
5. Docs sync check
   - Required docs
   - Updated docs
   - Missing or not needed
6. Verification check
   - Commands run
   - Manual checks（人类是否已完成 task doc 手動步骤）
   - **Log verification**（读取 logs/*.log，对照对照表）
   - Missing checks
7. Task doc quality check
   - Execution plan recorded
   - Results recorded
   - Decisions recorded
8. Residual issues
9. Decision recommendation: Accept / Needs changes / Blocked
10. Diagnostic logging check
   - 对照表是否完整？
   - Agent 读 log 结果：匹配 / 缺失 / warn-error
   - Logs to downgrade after Accept (if any)
   - Milestones to keep at info
11. Proposed writeback after human confirmation
   - downgrade temporary logs（保留 milestones）
   - task doc status/result changes
   - SPRINTS.md status changes
   - git commit (Step 5 only; includes code + docs + Done)
   - follow-up notes if not accepted
12. Suggested full commit message after confirmed Accept writeback
   - First line: `Ixxx Item Name Ixxx-yy Accept task`（Item 名稱取自 SPRINTS.md Above The Line）
   - Body: Step 5、Updated files、Acceptance summary（含 log 清理）
   - Trailer: `Co-authored-by: CursorAgent` 或 `Co-authored-by: CodexAgent`
   - Reminder: do not commit until I confirm Accept
   - Reminder: on Windows use `git commit -F` with UTF-8 message file; include co-author trailer manually
```

---

## 6. Sprint summary

```text
請為 Sprint {SPRINT_NUMBER} 做 sprint summary。

請先閱讀：
- docs/PROJECT_WORKFLOW.md
- docs/SPRINTS.md
- docs/sprints/Sprint {SPRINT_NUMBER}/*.md
- 相關驗證結果或 diff
- 必要時閱讀 docs/README.md、AGENTS.md、.cursor/rules/、AI_AGENT_PROMPTS.md

要求：
- 這一步是 sprint closeout，不是實作新功能。
- 彙總 completed tasks、incomplete / moved / blocked tasks、主要決策、文檔同步、驗證命令與後續承接。
- 對照 `SPRINTS.md` 與 task docs，確認 task 狀態一致。
- 檢查是否有 task 已 execution 完成但尚未 Step 5 驗收；這類 task 不算 completed。
- 固定檢查這個 sprint 中 workflow、項目結構、文檔體系與 agent 入口是否有需要優化的地方。
- 將每個發現分類為 `No action`、`Minor cleanup`、`Needs brainstorm/review`。
- `No action` 或心得寫成 summary；`Minor cleanup` 可列入確認後的 writeback；`Needs brainstorm/review` 不在 summary 直接發明 task ID，需回到 BRAINSTORM / Step 2 / Step 3。
- 固定檢查 `SPRINTS.md` 的 Current Snapshot、Above The Line Items 與 Task List 是否需要更新 status 或排序；proposal 必須列出狀態回推與排序寫回計劃。
- Parent item status 由 Task List 回推：全部已定義 task Done => parent Done；部分完成但仍有未完成 task => Started；尚未排 task => Unscheduled。
- Above The Line Items 與 Task List 必須保持同一 item 順序：先 In progress / Started，再 Unscheduled / 未開始，最後 Done；Task List 內同一 parent 的 tasks 連續排列。
- 如果需要修改 workflow、prompt、template、AGENTS.md 或 Cursor rules，先提出建議，不要直接修改規則文件。
- 不要修改文件，先輸出 summary proposal 等我確認。

輸出格式：
1. Sprint identity
   - Sprint number
   - Sprint goal
   - Current status in SPRINTS.md
2. Outcome summary
3. Completed tasks
   - Task ID
   - Result
   - Verification
4. Incomplete / moved / blocked tasks
   - Task ID
   - Reason
   - Recommended next status
5. Major decisions
6. Docs sync summary
7. Verification summary
8. Next sprint handoff
   - Ready tasks
   - Blocked or needs review
9. Workflow / project / docs review
   - Workflow
   - Project structure
   - Docs architecture
   - Agent entrypoints
   - For each: finding, classification (`No action` / `Minor cleanup` / `Needs brainstorm/review`), follow-up
10. Process notes
   - What worked
   - What was confusing
   - Suggested workflow/prompt/template improvements
11. SPRINTS.md status and ordering writeback
   - Current Snapshot changes
   - Parent item status changes
   - Task List status / sprint changes
   - Item order for Above The Line Items and Task List
12. Proposed writeback after human confirmation
   - SUMMARY.md content
   - SPRINTS.md：該 sprint 移入 Sprint History（保留 Sprint 區塊格式 + `驗收報告` 連結）；Current Sprint 改為「無」
   - SPRINTS.md：同步 Current Snapshot、parent item status、Task List status / sprint 欄位，並重排 Above The Line Items / Task List 使 item 順序一致
   - Any proposed minor workflow/docs cleanup, listed separately
   - Any larger improvements to send back to brainstorm/review/planning
13. Suggested commit first line after confirmed writeback
   - `Workflow Step 6 Sprint X summary`
```
