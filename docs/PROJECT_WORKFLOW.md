# Project Workflow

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
   -> implement and verify
   -> write execution result to task doc

5. Accept task
   -> review task doc / diff / verification
   -> recommend Accept / Needs changes / Blocked
   -> human confirm
   -> mark Done only if accepted

6. Sprint summary
   -> summarize sprint outcome and process notes
   -> human confirm
   -> update SUMMARY.md and sprint state
```

## AI 協作六步

每一步都遵循同一個協作節奏：

1. Agent 先讀取指定文件，提出 proposal。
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

- 將新 sprint 寫入 `SPRINTS.md` 的 **Current Sprint**，格式見 [SPRINTS.md § Sprint 區塊格式](./SPRINTS.md#sprint-區塊格式)（`Sprint X 目標`、`並行方式`、進度表、`本 sprint 刻意不包含`）。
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
- 提出 execution plan：scope、non-goals、可能修改檔案、驗證方式、文檔同步。
- 在人類確認前不開始修改程式或文檔，除非人類明確要求直接執行。
- 確認後，先把 plan 寫入 task doc，再執行。
- 執行後跑必要驗證，並將成果、驗證結果、後續注意事項寫入 task doc。

Human confirmation：

- 確認 execution plan。
- 若要跳過確認或調整流程，需明確說明。

Writeback：

- 開始時更新 `SPRINTS.md` 與 task doc 狀態為 `In progress`。
- 完成實作後更新 task doc 的「成果」與「驗證」。
- 不在這一步直接視為驗收通過；驗收由 Step 5 完成。

### 5. Accept task

目的：重新 review 某個 task 是否符合 task doc、scope、驗證與文檔同步要求，決定是否可標為 Done。

Input：

- 指定 task doc
- `SPRINTS.md`
- 本次 diff 或相關修改文件
- 驗證命令結果

Agent 行為：

- 對照 task doc 的 scope、non-goals、驗收標準與 completion checklist。
- 檢查文檔同步是否完成。
- 檢查驗證命令與手動驗證是否足夠。
- 給出 `Accept`、`Needs changes` 或 `Blocked` 建議。
- 未得到確認前不把 task 標為 `Done`。

Human confirmation：

- 確認驗收結果。
- 若 `Needs changes`，確認後續修改方向。

Writeback：

- `Accept` 後更新 task doc 狀態與成果，並更新 `SPRINTS.md` Task List / sprint 表格為 `Done`。
- `Needs changes` 或 `Blocked` 時，回填 task doc 的 open issues 或 blocked reason，不標 Done。

### 6. Sprint summary

目的：收尾當前 sprint，記錄成果、未完成項、主要決策、文檔同步、驗證命令與流程改進點。

Input：

- `SPRINTS.md`
- 當前 sprint 的所有 task docs
- 相關 diff 或驗證結果
- `PROJECT_WORKFLOW.md`

Agent 行為：

- 彙總 completed tasks、incomplete tasks、主要決策、驗證與文檔同步。
- 檢查 workflow 是否有需要優化的地方。
- 流程心得只寫入 summary 的 process notes；若要改規則，需明確提出並等人類確認。
- 未得到確認前不更新 summary 或 workflow。

Human confirmation：

- 確認 sprint summary。
- 確認是否要修改 workflow、prompt 或 template。

Writeback：

- 更新 `docs/sprints/Sprint X/SUMMARY.md`。
- 將該 sprint 從 `SPRINTS.md` **Current Sprint** 移入 **Previous Sprints**（保留 [Sprint 區塊格式](./SPRINTS.md#sprint-區塊格式) 進度表，並加上 `驗收報告` 連結）；**Current Sprint** 改為「無」。
- 若確認要優化流程，再更新 `PROJECT_WORKFLOW.md`、`AI_AGENT_PROMPTS.md` 或 templates。

## 狀態轉移

每次推進狀態時，請同時更新對應文件。這張表是人類與 AI agent 的操作 checklist。

| 轉移 | 觸發 | 必改文件 | 備註 |
|------|------|----------|------|
| 新 idea | 有新的產品或工程想法 | `BRAINSTORM.md` | 加到 Idea Inbox，狀態為 `New`，不用先拆 task |
| Idea review 完成 | 判斷價值、可行性、item 大小與 task 拆分 | `BRAINSTORM.md`、`SPRINTS.md` | 回填 review 結果；`Above the line` 寫入 Above The Line Items 與確認後的 Task List |
| Sprint planning 寫回 | Step 3 確認 sprint 內容 | `SPRINTS.md`、`docs/sprints/Sprint X/*.md`、必要時 `sprints/README.md` | 新 sprint 寫入 **Current Sprint**（見 Sprint 區塊格式）；Task List / 進度表 / task doc 為 `Planned`；建立 task doc skeleton；**不使用 Next Sprint** |
| Task 開始 | Step 4 開始實作或設計 | `SPRINTS.md`、task doc | 狀態改為 `In progress`（進度表與 Task List 同步）；必要時在 task doc 補充最新依賴摘要 |
| Task 執行完成 | scope 內工作、驗證與文檔同步完成 | task doc | 回填 task doc 的「成果」與驗證結果，等待 Step 5 驗收 |
| Task 驗收通過 | acceptance review 為 `Accept` 且人類確認 | `SPRINTS.md`、task doc | 狀態改為 `Done` |
| Sprint 收尾 | sprint 目標完成或決定結束 | `SPRINTS.md`、`docs/sprints/Sprint X/SUMMARY.md` | 更新 sprint summary；若有未完成 task，留下移出、延後或 blocked 的原因 |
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
| 開發流程、task/sprint 狀態規則、commit 規則 | `PROJECT_WORKFLOW.md`、`AI_AGENT_PROMPTS.md`、`SPRINTS.md`，必要時 `docs/sprints/TASK_TEMPLATE.md` |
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

Task execution 完成後，task 仍等待 Step 5 驗收。只有 acceptance review 為 `Accept` 且人類確認後，才能把 task doc 與 `SPRINTS.md` 標為 `Done`。

常用命令：

```pwsh
npm.cmd run check:encoding
npm.cmd run check:format
npm.cmd run build
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
```

Sprint 結束時，在 `docs/sprints/Sprint X/SUMMARY.md` 寫驗收報告，包含完成 task、未完成 task、主要決策、文檔同步、驗證命令、後續承接與流程 notes。

## Commit Message

六步 workflow 的每一次確認寫回都建議形成一個清楚 commit。若同一次 session 完成多個相鄰 workflow step，可以合併成一個 commit，但第一行仍要對應主要完成的 step；commit body 補充包含哪些 step 與文件。

### Commit pattern

| Workflow step | 何時使用 | 第一行格式 |
|---------------|----------|------------|
| Step 1 Brainstorm ideas | 已確認並寫入 `BRAINSTORM.md` 的新 idea 或重開記錄 | `Workflow Step 1 Brainstorm ideas` |
| Step 2 Review brainstorm ideas | 已確認 review 結果，並同步 `BRAINSTORM.md` / `SPRINTS.md` 的 item 與 task | `Workflow Step 2 Review brainstorm ideas` |
| Step 3 Sprint planning | 已確認 sprint planning，更新 `SPRINTS.md` 並建立 task doc skeleton | `Workflow Step 3 Plan Sprint X` |
| Step 4 Execute task | task execution 完成、成果與驗證已回填，但尚未驗收為 Done | `Ixxx Item Name Ixxx-yy Task Name` |
| Step 5 Accept task | task 驗收通過，task doc 與 `SPRINTS.md` 狀態標為 Done | `Ixxx Item Name Ixxx-yy Accept task` |
| Step 6 Sprint summary | sprint summary 確認並寫回，sprint 狀態收尾 | `Workflow Step 6 Sprint X summary` |

`Ixxx Item Name` 使用 `SPRINTS.md` Above The Line Items 的名稱；`Ixxx-yy Task Name` 使用 Task List 的 task 名稱。若一次 commit 涵蓋多個 task，第一行使用主要 task，body 列出其他 task ID。

接著空一行，寫簡短介紹，包含：

- 本次屬於哪個 workflow step。
- 寫回或更新了哪些主要文件。
- 若是 Step 4 / Step 5，列出驗證或驗收結果摘要。

若由 agent 協作完成，在最後加 co-author trailer，不帶 email：

```text
Co-authored-by: CodexAgent
```

或：

```text
Co-authored-by: CursorAgent
```

Initial commit 或純人工 commit 不需要 co-author trailer。

此 trailer 只作為本專案內的協作標記，不期待 GitHub 自動 attribution。若要使用 GitHub attribution，請改用標準 `Co-authored-by: Name <email>` 格式。

## 狀態回填

Task execution 完成後：

1. 回填 task doc 的 `Execution plan`、`成果` 與 `驗證`。
2. 確認文檔同步已完成，或寫明無需同步原因。
3. 保持 task 等待 Step 5 驗收，不直接標 `Done`。

Task 驗收通過後：

1. 更新 task doc 的 `Status` 為 `Done`。
2. 更新 `SPRINTS.md` Task List 與 sprint 表格狀態。
3. 若 sprint 結束，更新 `docs/sprints/Sprint X/SUMMARY.md`。
4. 確認 `docs/README.md` 是否需要新增索引。
