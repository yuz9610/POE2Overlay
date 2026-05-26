# Project Workflow

> **文檔目的**：本文件是 idea → sprint → task → execution → acceptance → commit 的流程規則單一真相來源。  
> **不負責**：本文件不保存當前排程狀態；狀態在 [SPRINTS.md](./SPRINTS.md)、[BRAINSTORM.md](./BRAINSTORM.md) 與 [sprints/](./sprints/)。

本文件定義本專案從 idea 到 sprint 驗收的工作流程。`BRAINSTORM.md`、`SPRINTS.md` 與 `docs/sprints/` 保存狀態與成果；本文件保存規則。

## 文件職責

| 文件 | 職責 |
|------|------|
| [BRAINSTORM.md](./BRAINSTORM.md) | 初步 idea、review 結果、above / below / rejected 理由 |
| [SPRINTS.md](./SPRINTS.md) | 已通過 review 的 items、task list、sprint 狀態 |
| [sprints/](./sprints/) | 每個 sprint 的 task doc、summary 與驗收脈絡 |
| [sprints/TASK_TEMPLATE.md](./sprints/TASK_TEMPLATE.md) | 新建 task doc 時使用的模板 |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 技術單一真相來源，包含 IPC、模組、資料流與文檔同步矩陣 |
| [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) | 六步流程的 AI agent prompt 模板 |

## 工作流程

本專案的工作流程以「AI 協作六步」為主軸。下方流程圖只描述六個 stage 的順序；每一步具體要讀哪些文件、agent 做什麼、人類何時確認、確認後寫回哪裡，見下一節「AI 協作六步」。

```text
1. Brainstorm ideas
   -> propose candidate ideas
   -> human confirm
   -> write to BRAINSTORM.md

2. Review brainstorm ideas
   -> review value / feasibility
   -> decide above/below/rejected/needs evidence
   -> decide whether confirmed above-line items are already concrete enough for one task or need splitting
   -> human confirm
   -> write to BRAINSTORM.md and SPRINTS.md

3. Sprint planning
   -> choose tasks by priority / dependency / scope
   -> human confirm
   -> update SPRINTS.md and create task doc skeletons

4. Execute task
   -> gather context and propose execution plan
   -> human confirm
   -> write plan to task doc
   -> implement and verify (verbose diagnostic logging; no git commit)
   -> write execution result to task doc

5. Accept task
   -> review task doc / diff / verification
   -> recommend Accept / Needs changes / Blocked
   -> human confirm
   -> mark Done only if accepted
   -> trim diagnostic logging to production levels
   -> git commit (code + docs + status; first commit for this task)

6. Sprint summary
   -> summarize sprint outcome
   -> review workflow / project / docs structure
   -> human confirm
   -> update SUMMARY.md, sprint state, item/task status, and list order
```

## Agent 強制規則

以下規則對 **所有 AI agent**（Codex、Cursor、Kiro 等）強制適用。Cursor 另見 [`.cursor/rules/workflow.mdc`](../.cursor/rules/workflow.mdc)；Kiro 另見 [`.kiro/steering/workflow.md`](../.kiro/steering/workflow.md)。

### Workflow 文檔維護（單一真相）

| 角色 | 文件 | 維護方式 |
|------|------|----------|
| **規則全文（先改這裡）** | 本文件 `PROJECT_WORKFLOW.md` | 新增／修改 gate、狀態轉移、commit、diagnostic log 等 |
| Prompt 模板 | [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) | 各 step 的可複製 prompt；開頭 5 條硬規則僅摘要，不擴寫獨有規則 |
| Agent 自動載入 | 根目錄 [AGENTS.md](../AGENTS.md) | ≤5 條硬規則 + 連結；不複製長表 |
| Cursor 自動注入 | [`.cursor/rules/workflow.mdc`](../.cursor/rules/workflow.mdc) | 同上；`alwaysApply` |
| Kiro 自動注入 | [`.kiro/steering/workflow.md`](../.kiro/steering/workflow.md) | 同上；`inclusion: always` |
| 人類速查、維護指南 | [AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md) | 短命令對照、跳過確認用語、session 恢復模板 |

**修改 workflow 規則時**：先更新本文件對應章節，再同步上述摘要入口。勿只在 `AGENTS.md` 或 `.mdc` 新增與本文件矛盾的條文。

### 協作節奏（Steps 1–6）

1. Agent 先讀取指定文件，**第一次回覆只輸出 proposal**（plan / review / summary）。
2. 人類確認或調整。
3. Agent **只在確認後**寫回文件或改程式。
4. 寫回後依本文件「狀態轉移」表更新相關狀態。

### 禁止的捷徑

| 情況 | 是否可跳過 proposal |
|------|---------------------|
| 使用者說 `執行 task Ixxx-yy` | **否** — Step 4 階段 A 只輸出 execution plan |
| task doc 已是 `In progress` | **否** — 仍要先 plan（或匯報現狀 + 待做）並等確認 |
| scope 已在 task doc 寫清楚 | **否** — plan 可短，但不能直接實作 |
| 工作區已有未驗收改動 | **否** — 先說明現狀，等確認再繼續 |
| 使用者明確說 `跳过确认` / `直接执行` / `skip confirmation` 等 | **是** — 同一則訊息內有效 |

### Step 4 / Step 5 額外限制

- **Step 4**：確認 plan 前不得改 repo；**不 commit**；不得標 `Done`。
- **Step 5**：第一次回覆不得 commit、不得標 `Done`；Accept 且人類確認後才清理 log + commit。

### Proposal 階段允許的操作

- 讀取：`PROJECT_WORKFLOW.md`、`AI_AGENT_PROMPTS.md`、task doc、程式碼、架構文檔。
- **不允許**：任何文件寫入、程式修改、git commit、把 task 標為 `Done`。

## AI 協作六步

每一步都遵循同一個協作節奏（詳見 § Agent 強制規則）：

1. Agent 先讀取指定文件，提出 proposal（**第一次回覆不寫 repo**）。
2. 人類確認或調整。
3. Agent 只在確認後寫回文件。
4. 寫回後依本文件的「狀態轉移」表更新相關狀態。

正式寫回 workflow 文件時，內容必須是準確且確定的。尚未確認的判斷、模糊 dependency、可能做或不做的 scope，不寫入 `BRAINSTORM.md`、`SPRINTS.md` 或 task doc 的正式欄位；先留在 proposal 的確認問題中，等人類確認後再寫回。

可直接使用的 prompt 見 [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)。

### 1. Brainstorm ideas

目的：從 agent 擅長的產品、工程、資料、使用者體驗或維護角度，提出新的優化方向。

Input：

- `BRAINSTORM.md`
- `SPRINTS.md`
- `ARCHITECTURE.md`
- 相關功能文件（例如 `BUILD_JSON.md`、`USER_GUIDE.md`）

Agent 行為：

- 先檢查既有 ideas，避免重複。
- 若類似 idea 已是 `Above the line`，新 idea 視為重複無效，應建議合併到既有 item，不新增。
- 若類似 idea 是 `Below the line`、`Rejected` 或 `Needs evidence`，先說明舊理由，再判斷現在是否有新條件值得 re-review。
- 若沒有重複，提出新的 candidate idea。
- Brainstorm 階段不直接寫文件。

Human confirmation：

- 確認哪些 candidate ideas 要寫入 `BRAINSTORM.md`。
- 確認是否重開舊 idea review，或新增 linked idea。

Writeback：

- 確認後才更新 `BRAINSTORM.md` 的 Idea Inbox，狀態通常為 `New`。

### 2. Review brainstorm ideas

目的：逐個 review `BRAINSTORM.md` 中新加入或需要重開的 ideas，決定是否 above the line，並在同一步完成 item 大小判斷、是否拆分、task 定義與 dependency 分析。

Input：

- `BRAINSTORM.md`
- `SPRINTS.md`
- `PROJECT_WORKFLOW.md`
- `ARCHITECTURE.md`
- 相關 task docs（若是舊 idea 重開）

Agent 行為：

- 逐個從價值與可行性 review idea。
- 對每個 idea 給出 `Above the line`、`Below the line`、`Rejected` 或 `Needs evidence` 建議。
- 對 `Above the line` idea，明確判斷 item 大小：若 idea 已經具體、邊界清楚、可以一次驗收，維持單一 task；若 idea 很大、很虛、或需要先定義邊界，才拆成多個 task。
- 若需要拆分，在 review 階段就產出具體 tasks、dependency、non-goals 與初步驗收方式；若不需要拆分，也要為單一 task 寫清 scope、non-goals、dependency 與驗收方式。
- Dependency 只能列硬依賴：沒有完成就不能開始或不能驗收的 task。不要在 dependency 欄寫「建議先完成」「可選」「最好先做」等模糊條件；如果真的很需要另一個 task 先完成，就把它列為 dependency，否則不要寫成排程前置。若 agent 不確定，先列為需要人類確認的問題，不自行留下模糊 dependency。
- 寫回 `SPRINTS.md` 前，確認每個 task 的 scope、non-goals、dependency 與驗收方式都是確定語句；未確認的選項不進 Task List。
- Review 階段不決定哪些 task 進下一個 sprint；那是 Sprint Planning 的責任。
- 未得到確認前不寫文件。

Human confirmation：

- 確認每個 idea 的 review 結果。
- 確認 `Above the line` item 的 task 拆分與 dependency。

Writeback：

- 更新 `BRAINSTORM.md` 的 review 結果、理由與重開條件。
- 將 `Above the line` item 寫入 `SPRINTS.md` 的 Above The Line Items。
- 將確認後的具體 tasks 寫入 `SPRINTS.md` Task List，尚未排期的 task 設為 `Unscheduled`。

### 3. Sprint planning

目的：只根據已確認的 items/tasks，依 priority、dependency 與 scope 決定本輪 sprint 包含哪些 task，並將該 sprint 寫入 `SPRINTS.md` 的 **Current Sprint**（不使用 `Next Sprint`）。

Input：

- `SPRINTS.md`
- `PROJECT_WORKFLOW.md`
- 相關 task docs（若 task 曾被排期或已有設計）

Agent 行為：

- 不新增 idea；不重新發明 task。
- 從 Task List 中選出 dependency 已滿足、scope 可控、驗收方式清楚的 tasks。
- 排程優先序：先完成之前已開始、已排期但未收尾、或從上一個 sprint 承接的 task；再推進大型 item 的下一個可驗收 task；若仍有 capacity，才加入小型、獨立、低依賴的 task。
- 產出 sprint goal、included tasks、not included tasks 與原因。
- 若 task doc 不存在，可建議建立 skeleton；詳細計劃在 Step 4 補完。
- task doc skeleton 使用 [sprints/README.md § Task doc 章節](./sprints/README.md#task-doc-章節) 的章節命名，勿使用未折疊的 `TASK_TEMPLATE` 空殼欄位。
- 未得到確認前不寫文件。

Human confirmation：

- 確認 sprint goal。
- 確認 included tasks、not included tasks 與 dependency 理由。
- 若 `SPRINTS.md` 已有 Current Sprint 且仍有未完成 task，確認是否先收尾、延後或覆蓋排新 sprint。

Writeback：

- 將新 sprint 寫入 `SPRINTS.md` 的 **Current Sprint**，格式見 [sprints/README.md § Sprint 區塊格式](./sprints/README.md#sprint-區塊格式sprintsmd)（`Sprint X 目標`、`並行方式`、進度表、`本 sprint 刻意不包含`）。
- **不要**建立或更新 `Next Sprint` 區塊。
- 更新 Task List 中被排入 sprint 的 `Sprint` 欄與 `Status` 為 `Planned`。
- 建立缺失的 `docs/sprints/Sprint X/*.md` task doc skeleton（`Metadata` 中 `Status` 為 `Planned`）。
- 更新 [sprints/README.md](./sprints/README.md) 的 Sprint 目錄表（若需要）。

### 4. Execute task

目的：執行指定 task。這一步先收集資訊、提出計劃，得到確認後寫入 task doc，再開始實作；完成後把結果寫回 task doc。

Input：

- 指定 task doc
- `SPRINTS.md`
- `PROJECT_WORKFLOW.md`
- `ARCHITECTURE.md`
- 與 task scope 相關的程式碼與文檔

Agent 行為：

- 讀取 task doc、dependency task 與相關程式碼。
- **階段 A（預設第一次回覆）**：提出 execution plan；**不得**修改 repo；**不得**因 `In progress` 跳過。
- 在人類確認前不開始修改程式或文檔，除非人類在同一則訊息明確要求跳過確認（見 § Agent 強制規則）。
- **階段 B（確認後）**：先把 plan 寫入 task doc，再執行；將 `SPRINTS.md` 與 task doc 標為 `In progress`（若尚未）。
- 實作期間依「Diagnostic logging」一節加入可协助验收的 log；**功能／行为改动须伴随相应 log**；task doc 须含「验收操作与 log 对照表」；log 内容应能对照手動步骤。
- 執行後跑必要驗證，並將成果、驗證結果、後續注意事項寫入 task doc。
- **不要**建立 git commit；task 的程式與文檔變更留在工作區，等待 Step 5 驗收通過後再 commit。

Human confirmation：

- 確認 execution plan。
- 若要跳過確認或調整流程，需明確說明。

Writeback：

- 開始時更新 `SPRINTS.md` 與 task doc 狀態為 `In progress`。
- 完成實作後更新 task doc 的「成果」與「驗證」。
- 不在這一步直接視為驗收通過；驗收由 Step 5 完成。
- 不在這一步 commit。

### 5. Accept task

目的：重新 review 某個 task 是否符合 task doc、scope、驗證與文檔同步要求，決定是否可標為 Done。

Input：

- 指定 task doc
- `SPRINTS.md`
- 本次 diff 或相關修改文件
- 驗證命令結果

Agent 行為：

- 對照 task doc 的 scope、non-goals、驗收標準、**验收操作与 log 对照表**与 completion checklist。
- **自行读取** workspace 内 `logs/overlay.log` 和／或 `logs/bd_manager.log`（依 task 范围），对照人类已完成的手動步骤与 task doc 预期 log；缺失或矛盾 → 倾向 `Needs changes`。
- 檢查 execute 期間的 diagnostic log 是否足以支援驗收；若 Accept，确认后续需 downgrade 哪些 log、保留哪些 milestones。
- 檢查文檔同步是否完成。
- 檢查驗證命令與手動驗證是否足夠。
- 給出 `Accept`、`Needs changes` 或 `Blocked` 建議。
- 未得到確認前不把 task 標為 `Done`。
- 未得到確認前不 commit task 相關程式與文檔。

Human confirmation：

- 確認驗收結果。
- 若 `Needs changes`，確認後續修改方向。

Writeback：

- `Accept` 且人類確認後：
  1. 依「Diagnostic logging」一節 **downgrade** execute 期间的暂时性 log（删除一次性 trace；临时 info 降为 debug；**保留** milestones 的 info 与所有 warn/error）。
  2. 更新 task doc 狀態與成果，並更新 `SPRINTS.md` Task List / sprint 表格為 `Done`。
  3. **建立 git commit**（本 task 的第一次 commit）：包含程式、文檔、task doc、`SPRINTS.md` 狀態與 log 清理；commit 格式見「Commit Message」。
- `Needs changes` 或 `Blocked` 時，回填 task doc 的 open issues 或 blocked reason，不標 Done，不 commit。

### 6. Sprint summary

目的：收尾當前 sprint，記錄成果、未完成項、主要決策、文檔同步、驗證命令，並固定回顧 workflow、項目結構與文檔體系是否需要優化。

Input：

- `SPRINTS.md`
- 當前 sprint 的所有 task docs
- 相關 diff 或驗證結果
- `PROJECT_WORKFLOW.md`

Agent 行為：

- 彙總 completed tasks、incomplete tasks、主要決策、驗證與文檔同步。
- 固定檢查 workflow、項目結構、文檔體系與 agent 入口是否有維護成本上升、重複、過期或不清楚的地方。
- 將回顧結果分類為：`No action`、`Minor cleanup`、`Needs brainstorm/review`。
- `No action` 或心得寫入 summary；`Minor cleanup` 可在 summary 寫回時同步做小型文檔修正；較大的流程、架構或產品改動必須回到 Step 1/2/3，不在 summary 中直接發明新 task 或大改規則。
- 若要改 workflow 規則、prompt、template、AGENTS 或 Cursor rules，需在 proposal 中明確列出並等人類確認；確認後依「Workflow 文檔維護」同步。
- 固定檢查 `SPRINTS.md` 的 Current Snapshot、Above The Line Items 與 Task List 是否反映本 sprint 結果；proposal 需列出預計的 status 更新與排序更新。
- Parent item 狀態必須由 Task List 回推：已定義 task 全部 `Done` 則 parent item 為 `Done`；部分完成且仍有未完成 task 則為 `Started`；尚未排 task 則維持 `Unscheduled`。
- `SPRINTS.md` 的 Above The Line Items 與 Task List 必須保持同一 item 順序：先 `In progress` / `Started`，再 `Unscheduled` / 未開始，最後 `Done`；Task List 內同一 parent item 的 tasks 連續排列。
- 未得到確認前不更新 summary 或 workflow。

Human confirmation：

- 確認 sprint summary。
- 確認 workflow / project / docs 回顧結果的分類。
- 確認是否要做 `Minor cleanup`，或將較大改進送回 brainstorm / review / planning。

Writeback：

- 更新 `docs/sprints/Sprint X/SUMMARY.md`。
- 將該 sprint 從 `SPRINTS.md` **Current Sprint** 移入 **Sprint History**（保留 [Sprint 區塊格式](./sprints/README.md#sprint-區塊格式sprintsmd) 進度表，並加上 `驗收報告` 連結）；**Current Sprint** 改為「無」。
- 更新 `SPRINTS.md` **Current Snapshot**、Above The Line Items parent status、Task List task status / sprint 欄位；若有未完成 task，明確留下延後、移出或 blocked 原因。
- 重排 `SPRINTS.md` Above The Line Items 與 Task List：兩表使用相同 item 順序，排序為進行中 / 已開始在前，未開始居中，完成在後。
- 若確認要做小型 workflow / docs cleanup，同步更新 `PROJECT_WORKFLOW.md`、`AI_AGENT_PROMPTS.md`、`sprints/README.md`、`AGENTS.md` 或 `.cursor/rules/` 等受影響入口。

## 狀態轉移

每次推進狀態時，請同時更新對應文件。這張表是人類與 AI agent 的操作 checklist。

| 轉移 | 觸發 | 必改文件 | 備註 |
|------|------|----------|------|
| 新 idea | 有新的產品或工程想法 | `BRAINSTORM.md` | 加到 Idea Inbox，狀態為 `New`，不用先拆 task |
| Idea review 完成 | 判斷價值、可行性、item 大小與 task 拆分 | `BRAINSTORM.md`、`SPRINTS.md` | 回填 review 結果；`Above the line` 寫入 Above The Line Items 與確認後的 Task List |
| Sprint planning 寫回 | Step 3 確認 sprint 內容 | `SPRINTS.md`、`docs/sprints/Sprint X/*.md`、必要時 `sprints/README.md` | 新 sprint 寫入 **Current Sprint**（見 Sprint 區塊格式）；Task List / 進度表 / task doc 為 `Planned`；建立 task doc skeleton；**不使用 Next Sprint** |
| Task 開始 | Step 4 開始實作或設計 | `SPRINTS.md`、task doc | 狀態改為 `In progress`（進度表與 Task List 同步）；必要時在 task doc 補充最新依賴摘要 |
| Task 執行完成 | scope 內工作、驗證與文檔同步完成 | task doc | 回填 task doc 的「成果」與驗證結果，等待 Step 5 驗收；**不 commit** |
| Task 驗收通過 | acceptance review 為 `Accept` 且人類確認 | `SPRINTS.md`、task doc、git | 狀態改為 `Done`；清理暫時性 diagnostic log；**建立本 task 的 git commit** |
| Sprint 收尾 | sprint 目標完成或決定結束 | `SPRINTS.md`、`docs/sprints/Sprint X/SUMMARY.md` | 更新 sprint summary、Current Snapshot、task status、parent item status；若有未完成 task，留下移出、延後或 blocked 的原因；重排 Above The Line Items 與 Task List，使兩表 item 順序一致（進行中 / 已開始、未開始、完成）；固定回顧 workflow / project / docs，並將較大改進送回 Step 1/2/3 |
| 新增 docs 文件 | 新文件進入 `docs/` | `docs/README.md` | 加到角色入口或文檔一覽 |

## Idea Review

任何想法先進 `BRAINSTORM.md` 的 Idea Inbox。Review 至少判斷兩件事：

| 維度 | 問題 |
|------|------|
| 價值 | 這個 idea 對玩家或維護者是否有清楚收益，是否值得佔用產品複雜度 |
| 可行性 | 以目前資料來源、技術邊界與維護能力，是否能可靠實作 |

Review 結果：

| 狀態 | 意義 |
|------|------|
| `New` | 新想法，尚未 review |
| `Needs evidence` | 方向可能成立，但需要更多證據或技術驗證 |
| `Above the line` | 有價值，值得進 sprint planning 評估 |
| `Below the line` | 暫時不做；可能未來條件改變後重開 |
| `Rejected` | 明確不做，除非產品定位大幅改變 |
| `Done` | 已完成，保留簡短記錄 |

只有 `Above the line` item 進入 `SPRINTS.md`。Review 階段同時決定 item 大小、是否拆分、dependency 與初步驗收方式；Sprint Planning 只負責從已確認 tasks 中挑選下一個 sprint 的內容。Dependency 欄只放硬依賴；若真的建議先完成到會影響執行或驗收，就應列為 dependency。若不確定是否為 dependency，先問人確認；確認前不寫入正式 Task List。

## Item 與 Task 拆分

Item 是產品或工程方向；Task 是可以排入 sprint、被驗收、被 commit 的具體工作。

預設判斷：

- 如果 idea 很大、很虛、需要先定義產品／資料／技術邊界，先拆成可驗收的 decision / foundation / implementation tasks。
- 如果 idea 已經具體到「做什麼、改哪裡、怎麼驗收」都清楚，預設維持單一 task；不要為了流程完整而拆成 design、implementation、docs。

### 何時不要拆

不要為了形式把小 item 或具體 item 拆成多個 task。若 item 可以在一個 PR / 一個 session 內完成，且 scope、non-goals、驗收方式已清楚，維持單一 task。

「先想清楚、再實作、再更新文檔」通常是同一個 task 的正常流程，不代表需要拆成 Design / Implementation / Docs 三個 task。

單一 task 可以同時包含 schema 小調整、UI、文檔同步與驗證，只要這些工作服務同一個清楚交付，且不需要獨立 decision gate。

### 何時應該拆

符合以下任一條件時，應拆成多個 task：

- Item 太大或太虛，尚未具體到可以直接排進 sprint 並驗收。
- 需要先定義產品語意、資料 ownership、schema、IPC、migration、IA 或跨模組邊界。
- 某個前置決策會解鎖多個後續 task。
- 需要先交付 shell / infrastructure，再交付 UI 或核心功能。
- 風險或驗收方式差異很大，放在同一 task 會讓 scope 失控。

### 拆分範例

合理拆分：

- `I002 BD 管理` -> IA、雙 binary shell、列表、詳情編輯、錯誤狀態。
- `I008 Profile Build` -> migration semantics、schema/type、切換載入、設定 UI、文檔。

避免過度拆分：

- 小型 UI 顯示改動不應只因為存在「狀態定義、UI、文檔」而拆成多個 task。
- 文檔同步通常是 task 的完成條件，不單獨拆 task，除非它是跨多個功能的文檔整理。

## Sprint Planning

`SPRINTS.md` 只追蹤狀態，不承載完整流程規則。

Planning 原則：

1. Sprint 只收目前可以完成的 task。
2. 需求、scope、驗證方式或文檔同步不清楚時，不進 sprint，退回 Step 2 補清楚 task 拆分。
3. Task List 的 dependency 欄只允許硬依賴 task ID 或 `無`；不寫建議性、可選性或條件式依賴。若某前置「真的很建議先完成」，代表它應是 dependency；若判斷不確定，回到 Step 2 請人確認。
4. 優先完成已開始、已排入先前 sprint 但未收尾、或明確承接中的 task，避免一直開新戰線。
5. 大型 item 應持續推進下一個可驗收 task；若當前 sprint 無法完成整個 item，也要讓 sprint goal 清楚說明本次交付哪一段。
6. 若主要承接工作排完後仍有 capacity，可以加入小型、獨立、低依賴且驗收清楚的 task 作為補位；這些補位 task 不應擠掉已開始項目或大型 item 的必要推進。
7. 同一 sprint 內 task 應盡量互相獨立；若 B 必須等 A 完成，通常只排 A。
8. 小型前置可以和主工作同 sprint，但它仍必須是明確 dependency；若不是 dependency，就不作為排程前置。
9. 資料擴張前先考慮驗證能力。
10. UI 工作不早於資料語意、schema 或 IPC payload。
11. 已排 sprint 的 task 若 scope 變大或依賴浮現，可以移回 `Unscheduled`，但要留下原因。

## Task Doc

每個排入 sprint 的 task 都需要 task doc。新 task 使用 [TASK_TEMPLATE.md](./sprints/TASK_TEMPLATE.md)。

Task doc 目的：

- 明確 scope 與 non-goals。
- 先說清楚 parent item 的整體目標，再說明本 task 承接哪一段。
- 記錄硬 dependency task 的狀態與摘要，避免只列 ID 卻失去上下文；若前置足以影響執行或驗收，就列為 dependency。
- 保持正式內容確定：未決問題寫在 Open questions / confirmation，不混入 scope、dependency 或 acceptance criteria。
- 記錄設計與決策，不讓後續 agent 或人類重新猜。
- 保存驗收方式、文檔同步與成果。

Task doc 不應變成大型規格書。普通 implementation task 應短而清楚；只有 design / decision task 才需要較完整的選項與決策記錄。

## 文檔同步

文檔同步是 task execution 與 acceptance 的完成條件，不是可選補充。

具體同步矩陣以 [ARCHITECTURE.md § 文檔同步](./ARCHITECTURE.md#文檔同步) 為準。workflow 只補充流程類文檔：

| 變更類型 | 至少同步 |
|----------|----------|
| 開發流程、task/sprint 狀態規則、commit 規則 | **先**本文件；再 `AI_AGENT_PROMPTS.md` 開頭、`AGENTS.md`、`AI_AGENT_SETUP.md`、`workflow.mdc`、`.kiro/steering/workflow.md`；`SPRINTS.md`、`sprints/README.md` |
| 新增 `docs/` 文件 | `docs/README.md` 索引 |
| 新增或修改 AI agent 規則入口 | `AI_AGENT_SETUP.md`，必要時 `AGENTS.md` 與 `.cursor/rules/` |
| sprint 完成或 scope 調整 | 對應 task doc、`SPRINTS.md`、必要時 `docs/sprints/Sprint X/SUMMARY.md` |

純內部重構且零行為/API/UI/資料語意變更時，可在 task doc 中註明「無需更新文檔」與理由。

## Task execution 與驗收

Task execution 完成前至少確認：

- Scope 內行為完成，non-goals 沒有偷偷擴張。
- 對應文檔已同步。
- task doc 的「成果」已回填。
- 必要命令與手動驗證已執行。
- `npm.cmd run check:encoding` 通過；若改 Rust / TS / frontend，依變更範圍補跑 build、format、cargo 檢查。

Task execution 完成後，task 仍等待 Step 5 驗收。只有 acceptance review 為 `Accept` 且人類確認後，才能把 task doc 與 `SPRINTS.md` 標為 `Done`，並建立 git commit。

## Diagnostic logging（task execute / accept）

Execute 與 Accept 之間，程式应带有足够 log，使**人类手動操作**后 **agent 读 log 文件**即可对照 task doc 验收。规则如下。

**Log 文件（本专案应用 log，非 PoE2 `Client.txt`）**：

| 二进制 | 路径 | 前端 target 前缀示例 |
|--------|------|----------------------|
| Overlay | `logs/overlay.log` | `overlay-ui-app`、`overlay-ui-layout`、`overlay-ui-compact`、… |
| BD Manager | `logs/bd_manager.log` | `bd-ui-app`、`bd-ui-editor`、… |

Level 开关：**`POE2OVERLAY_LOG`**（`error` / `warn` / `info` / `debug` / `trace`）。Release 默认 `info`；`dev_mode` 或 debug 环境可为 `debug`。Rust 使用 `log` crate + `target:`；前端应经统一模组 IPC 写入对应 log 文件，**勿**仅依赖 `console.debug` 或 DevPanel 内存 buffer 作为验收依据。

模组与 target 表见 [ARCHITECTURE.md § 应用 log](./ARCHITECTURE.md#应用-log)。

### Step 4（Execute）— 改动伴随 log

- **行为／功能改动须伴随相应 log**：状态转换、IPC、文件 I/O、用户可见操作的结果摘要。
- Task doc 必须有 **「验收操作与 log 对照表」**（建议表格）：手動步骤 → 预期 log 文件 / target / 关键字 → 最低 level。
- Execution plan 须含 **Diagnostic logging plan**，与上表一致。
- Rust：`log::debug!` / `log::trace!` 用于验收期；里程碑用 `log::info!`；`target:` 使用三段式名（如 `overlay-rust-watcher`、`overlay-rust-window`）。消息含上下文摘要，避免敏感或过大 payload。
- 前端：经 `src/app/appLog.ts`（Overlay）或 `src-bd-manager/appLog.ts`（BD Manager）写入 **各自 log 文件**；DevPanel 可镜像，但 SOT 为文件。
- 在 task doc 注明默认 level 建议（如 `$env:POE2OVERLAY_LOG='info'`）与 agent 读 log 命令（见下）。
- 不要为 log 大幅改变对外 API 或永久提高 release 全域 level。

### Step 5（Accept review）— 人类手動、agent 读 log

- Task doc「验证方式」须列出人类应做的 **逐步手動操作**（checklist）。
- 人类回复已完成手動步骤后，agent **必须自行读取** log 文件（无需人类粘贴全文）：

```pwsh
Get-Content -Path logs/overlay.log -Tail 120 -Encoding utf8
Get-Content -Path logs/bd_manager.log -Tail 80 -Encoding utf8
```

- Acceptance review 须含 **Log verification** 段：逐步对照对照表；检查顺序、是否出现 `error`/`warn`、是否缺行。
- 仅 diff 不足以 Accept；log 与对照表明显不符 → `Needs changes`。

### Step 5（Accept 确认后）— downgrade 但保留追溯

- 移除 **仅用于本次排查** 的 log（一次性 dump、每帧 `trace`、临时 `println!`）。
- 验收期间临时 **`info` 洗版** → **降为 `debug`**（仍可通过 `POE2OVERLAY_LOG=debug` 启用）。
- **保留** 用户操作链 **milestones** 的 `info`（启动、mode 切换、save/load、profile/area 变更、IPC 结果摘要）。
- **保留** 所有 `warn` / `error` 与错误路径。
- Task doc 更新「Accept 后保留的 log」列；log 清理与程式、文档、状态放在 **同一** Step 5 commit。

| 类型 | Accept 后处理 |
|------|----------------|
| 一次性排查 | 删除 |
| 临时 info 细节 | 降为 debug |
| 操作链 milestone | 保留 info |
| 错误路径 | 保留 warn / error |

### Needs changes 时

- 若验收未通过需回到 Step 4 修改，可保留既有 diagnostic log 直到下次 Accept 通过再一并 downgrade 与 commit。

常用命令：

```pwsh
npm.cmd run check:encoding
npm.cmd run check:format
npm.cmd run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
```

Sprint 結束時，在 `docs/sprints/Sprint X/SUMMARY.md` 寫驗收報告；章節格式見 [sprints/README.md § SUMMARY.md 模板](./sprints/README.md#summarymd-模板-step-6)。

**Next sprint handoff 規則**：

- 只列出 [`SPRINTS.md`](./SPRINTS.md) **Task List** 中已存在的 task ID（`Unscheduled` / `Planned` 等）。
- 勿在 summary 發明未登記的 task ID（例如規劃草稿 `I001-04`）；若 sprint planning 時合併 task，在 summary 的 `Incomplete / moved` 或 `Process notes` 註明「原草案 X 已合併為 `Ixxx-yy`」，並確保 Task List 已更新。
- Handoff 與 Step 3 選 task 共用同一來源：Task List，不是舊 summary 的口頭清單。

## Commit Message

### 何時 commit

| 類型 | 時機 | 說明 |
|------|------|------|
| Workflow 文件（Step 1–3、6） | 人類確認寫回後 | `BRAINSTORM.md`、`SPRINTS.md`、task skeleton、`SUMMARY.md` 等 |
| **Task 程式與功能文檔** | **Step 5 驗收 `Accept` 且人類確認後** | 含實作、文檔同步、task doc 成果、`SPRINTS.md` `Done`、diagnostic log 清理 |
| Step 4 Execute task | **不 commit** | 變更留在工作區，供 Step 5 review diff 與手動驗收 |

若同一次 session 完成多個相鄰 **workflow 文件** step，可合併成一個 commit。Task 程式碼勿在 Step 4 先 commit 再在 Step 5 補 commit，避免未驗收變更進入歷史。

人類若明確要求「執行 task 時先 commit」，視為跳過本規則；預設仍為驗收後才 commit。

### Commit pattern

| Workflow step | 何時 commit | 第一行格式 |
|---------------|-------------|------------|
| Step 1 Brainstorm ideas | 已確認並寫入 `BRAINSTORM.md` | `Workflow Step 1 Brainstorm ideas` |
| Step 2 Review brainstorm ideas | 已確認 review 寫回 | `Workflow Step 2 Review brainstorm ideas` |
| Step 3 Sprint planning | 已確認 sprint planning 寫回 | `Workflow Step 3 Plan Sprint X` |
| Step 4 Execute task | **不 commit** | — |
| Step 5 Accept task | `Accept` 確認後（含程式、文檔、Done、log 清理） | `Ixxx Item Name Ixxx-yy Accept task` |
| Step 6 Sprint summary | sprint summary 確認並寫回 | `Workflow Step 6 Sprint X summary` |

`Ixxx Item Name` 使用 `SPRINTS.md` Above The Line Items 的名稱；`Ixxx-yy Task Name` 使用 Task List 的 task 名稱。若一次 commit 涵蓋多個 task（少見），第一行使用主要 task，body 列出其他 task ID。

接著空一行，寫簡短介紹，包含：

- 本次屬於哪個 workflow step。
- 寫回或更新了哪些主要文件。
- Step 5：驗收結果摘要，以及是否已清理暫時性 diagnostic log。

若由 agent 協作完成，在最後加 co-author trailer，不帶 email：

```text
Co-authored-by: CodexAgent
```

或：

```text
Co-authored-by: CursorAgent
```

或：

```text
Co-authored-by: ClaudeAgent
```

或：

```text
Co-authored-by: KiroAgent
```

Initial commit 或純人工 commit 不需要 co-author trailer。

此 trailer 只作為本專案內的協作標記，不期待 GitHub 自動 attribution。若要使用 GitHub attribution，請改用標準 `Co-authored-by: Name <email>` 格式。

### Agent commit checklist（Step 5 / workflow 文件 commit）

Agent 建立 commit 前必須逐項確認：

1. **第一行**符合上表 pattern（Step 5：`Ixxx Item Name Ixxx-yy Accept task`；Item 名稱取自 `SPRINTS.md` Above The Line Items）。
2. **Body**含 workflow step、主要寫回文件、Step 5 驗收摘要（含 diagnostic log 是否已清理）。
3. **最後一行**為 `Co-authored-by: CursorAgent`（Cursor）、`Co-authored-by: CodexAgent`（Codex）、`Co-authored-by: ClaudeAgent`（Claude）或 `Co-authored-by: KiroAgent`（Kiro）；**不可省略**。
4. 使用 **UTF-8 無 BOM** 的 message 檔或腳本，勿在 PowerShell 一行命令內嵌入含 `<` 的 GitHub 標準 trailer（Cursor Shell 自動注入會導致解析失敗）。

Step 5 完整範例（對齊 repo 既有 Accept commit，如 `I008-02`）：

```text
I002 BD 管理 I002-02 Accept task

Step 5 Accept: PoE2 BD Manager second exe, dev dual startup, release dual build,
and portable suite packaging. Sync ARCHITECTURE and README; trim diagnostic logs;
mark task Done.

Co-authored-by: CursorAgent
```

Body 用一段或數段 prose 涵蓋上列三點即可；**不要**自創 `Updated:` / `Acceptance:` 等英文標籤行（除非人類另有要求）。

### Windows / Cursor agent 建議 commit 方式

在 Windows 上，**不要**依賴 Cursor Shell 對 `git commit` 自動附加 `Co-authored-by: Cursor <email>`（PowerShell 會因 `<` 失敗）。建議：

```pwsh
# 1. 寫入 UTF-8 無 BOM message 檔（含 Co-authored-by: CursorAgent）
# 2. 提交
git commit -F .git-commit-msg.txt
# 3. 刪除暫存 message 檔
```

## 狀態回填

Task execution 完成後：

1. 回填 task doc 的 `Execution plan`、`成果` 與 `驗證`（含 diagnostic log 觀察方式）。
2. 確認文檔同步已完成，或寫明無需同步原因。
3. 保持 task 等待 Step 5 驗收，不直接標 `Done`。
4. **不 commit**。

Task 驗收通過後：

1. 清理暫時性 diagnostic log（見「Diagnostic logging」）。
2. 更新 task doc 的 `Status` 為 `Done`。
3. 更新 `SPRINTS.md` Task List 與 sprint 表格狀態。
4. **建立 git commit**（Step 5 pattern）。
5. 若 sprint 結束，更新 `docs/sprints/Sprint X/SUMMARY.md`（可在 Step 6 另 commit）。
6. 確認 `docs/README.md` 是否需要新增索引。
