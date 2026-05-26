# AI Agent 設定維護指南

> **文檔目的**：本文件給人類維護者快速理解 Codex / Cursor / AGENTS / rules 的入口關係，以及修改 agent 規則時該同步哪些位置。  
> **不負責**：完整 workflow 規則在 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)；可複製 prompt 在 [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)；本文件只做速查與維護索引。

本文件給**人類維護者**閱讀：說明本專案的 AI agent 規則放在哪裡、哪些工具會讀取、以及新增或修改規則時應該改哪些檔案。

若你是 AI agent，精簡入口仍是根目錄 [AGENTS.md](../AGENTS.md)。若你要理解專案架構，請讀 [ARCHITECTURE.md](./ARCHITECTURE.md)。

---

## 人類速查（workflow 短命令）

**規則全文**：[PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)（單一真相）。**Prompt 模板**：[AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)。

| 你對 agent 說 | Agent 第一次回覆應是 | 確認後 agent 可做 |
|---------------|----------------------|-------------------|
| `brainstorm …` / `review brainstorm` / `sprint planning` | proposal | 寫回 BRAINSTORM / SPRINTS |
| `執行 task Ixxx-yy` | **階段 A execution plan**（不改檔） | 寫 plan → `In progress` → 實作；**不 commit** |
| `驗收 task Ixxx-yy` | acceptance review（不標 Done） | Accept 後 downgrade log、標 Done、**commit**；agent **自行讀** `logs/*.log` |
| `做 Sprint X summary` | summary proposal（含 workflow / project / docs review、status / ordering writeback） | 寫 `SUMMARY.md`、移 sprint 至 Sprint History；同步 Current Snapshot、item/task status 並重排 SPRINTS.md；小型 cleanup 可同步，較大改進回 brainstorm / review |

**要 agent 直接改檔**（跳過 proposal）— 必須在**同一則訊息**寫明其一：

`跳过确认` · `跳過確認` · `skip confirmation` · `直接修改` · `直接执行` · `直接實作` · `不用等确认` · `不必等確認`

**不算**跳過：`快点做`、`帮我做完`、task 已是 `In progress` / `Planned`。

**Step 5 commit（agent）**：第一行 `Ixxx Item Name Ixxx-yy Accept task`；body 含驗收、log downgrade 摘要；最後一行 `Co-authored-by: CursorAgent`；Windows 用 `git commit -F`（UTF-8 無 BOM message 檔）。

### 验收读 log（agent）

Step 5 acceptance review 时 agent **自行读取** workspace log（人类只需确认已完成 task doc 手動步骤）：

```pwsh
Get-Content -Path logs/overlay.log -Tail 120 -Encoding utf8
Get-Content -Path logs/bd_manager.log -Tail 80 -Encoding utf8
$env:POE2OVERLAY_LOG='debug'   # 需要更细 log 时
```

对照 task doc「验收操作与 log 对照表」。规则全文：[PROJECT_WORKFLOW.md § Diagnostic logging](./PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)。

### 恢復 session（建議首則訊息）

延續某 task、或工作區已有未提交改動時，可複製並替換 `{ID}`：

```text
繼續 task {ID}。先讀 docs/SPRINTS.md 該 task 狀態、對應 task doc、git status。
若尚未 Accept：先匯報現狀與下一步（等同 Step 4 階段 A），不要直接改檔或 commit。
若要我跳過確認，我會在同一則訊息寫「跳过确认」。
```

範例：`繼續 task I002-03。先讀 …`（其餘同上）。

---

## 目前入口

| 入口 | 讀者／工具 | 用途 |
|------|------------|------|
| [AGENTS.md](../AGENTS.md) | Codex、其他支援 `AGENTS.md` 的工具 | 自動載入的 agent 精簡入口 |
| [CLAUDE.md](../CLAUDE.md) | Claude / Claude Code | 自動載入的 agent 精簡入口（co-author: `ClaudeAgent`） |
| [.cursor/rules/](../.cursor/rules/) | Cursor | Cursor 自動注入規則 |
| [.kiro/steering/](../.kiro/steering/) | Kiro | Kiro 自動注入規則（steering；co-author: `KiroAgent`） |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 人類開發者、AI agent | 技術單一真相來源：架構、IPC、資料流、常見修改入口 |
| [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) | 人類維護者、AI agent | idea、task、sprint、commit 與驗收流程 |
| [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) | 人類維護者、AI 使用者 | 六步 workflow 的 prompt 模板 |
| [ENCODING.md](./ENCODING.md) | 人類與 AI agent | 編碼、換行、PowerShell 版本與工具政策 |
| [README.md](./README.md) | 人類 | 文檔索引，說明不同角色該讀哪裡 |

### Cursor rules

`.cursor/rules/` 目前有四份 `alwaysApply: true` 規則：

| 檔案 | 內容 |
|------|------|
| `workflow.mdc` | **Workflow 強制 gate**：proposal 後才寫回；Step 4 兩階段；Step 4 不 commit |
| `architecture.mdc` | 專案架構摘要、常見路徑、IPC 與狀態慣例 |
| `docs-sync.mdc` | 新功能、行為變更、介面變更時的文檔同步 checklist |
| `encoding.mdc` | UTF-8 無 BOM、LF、PowerShell 7+、中文 JSON 編碼規則 |

### Kiro steering

`.kiro/steering/` 目前有四份 `inclusion: always` 規則（與 Cursor rules 對應）：

| 檔案 | 內容 |
|------|------|
| `workflow.md` | **Workflow 強制 gate**：proposal 後才寫回；Step 4 兩階段；Step 4 不 commit |
| `architecture.md` | 專案架構摘要、常見路徑、IPC 與狀態慣例 |
| `docs-sync.md` | 新功能、行為變更、介面變更時的文檔同步 checklist |
| `encoding.md` | UTF-8 無 BOM、LF、PowerShell 7+、中文 JSON 編碼規則 |

---

## 維護原則

本專案採用「**workflow 規則以 PROJECT_WORKFLOW 為單一真相；入口只放 ≤5 條硬規則與連結**」。

1. **Workflow gate、狀態轉移、commit** — 先改 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)，再同步 [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) 開頭、[AGENTS.md](../AGENTS.md)、[CLAUDE.md](../CLAUDE.md)、[workflow.mdc](../.cursor/rules/workflow.mdc)、[.kiro/steering/workflow.md](../.kiro/steering/workflow.md)、本檔「人類速查」。
2. **架構、IPC、編碼** — 以 [ARCHITECTURE.md](./ARCHITECTURE.md) / [ENCODING.md](./ENCODING.md) 為準；`AGENTS.md` 與 `.mdc` 只摘要。
3. 勿在 `AGENTS.md` 或 `.mdc` 單獨新增與 PROJECT_WORKFLOW 矛盾的長篇規則。
4. Sprint 收尾 handoff 只引用 [SPRINTS.md](./SPRINTS.md) Task List 中存在的 task ID；見 [sprints/README.md § Handoff](./sprints/README.md#handoff與-task-list)。
5. Sprint summary 固定回顧 workflow、項目結構、文檔體系與 agent 入口；較大改進回到 brainstorm / review / planning，不在 summary 直接發明新 task。
6. Sprint summary 確認寫回時必須同步 `SPRINTS.md` Current Snapshot、parent item status、Task List status / sprint 欄位，並重排 Above The Line Items / Task List 使兩表 item 順序一致（進行中 / 已開始、未開始、完成）。

---

## 如何使用六步 workflow

本專案的六步流程見 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)，可複製 prompt 見 [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)。

### 在 Codex / Cursor / Kiro 中

Codex 會讀取 `AGENTS.md`，Cursor 會讀取 `.cursor/rules/`，Kiro 會讀取 `.kiro/steering/`。這些入口已指向 `PROJECT_WORKFLOW.md` 與 `AI_AGENT_PROMPTS.md`，所以你通常可以直接使用短命令，不必手動複製整段 prompt。

推薦短命令：

| 你對 agent 說 | Agent 應使用的 prompt |
|----------------|-----------------------|
| `brainstorm 3 個新的 idea` | `AI_AGENT_PROMPTS.md` 的 `1. Brainstorm ideas` |
| `review brainstorm ideas` / `review 新的 brainstorm items` | `2. Review brainstorm ideas` |
| `進行 sprint planning` | `3. Sprint planning` |
| `執行 task Ixxx-yy` | `4. Execute task` |
| `驗收 task Ixxx-yy` | `5. Accept task` |
| `做 Sprint X summary` | `6. Sprint summary` |

使用短命令時，agent 應該先讀：

1. `docs/PROJECT_WORKFLOW.md`（§ Agent 強制規則）
2. `docs/AI_AGENT_PROMPTS.md`
3. `.cursor/rules/workflow.mdc`（Cursor）/ `.kiro/steering/workflow.md`（Kiro）
4. 該 step 要求的輸入文件

跳過確認與 session 恢復模板見上方 **[人類速查](#人類速查workflow-短命令)**。

### 範例

Brainstorm：

```text
brainstorm 3 個新的 idea。使用預設 workflow prompt，先不要改文件，等我確認。
```

Review：

```text
review 新的 brainstorm items。使用預設 Step 2 prompt，先給 review proposal，確認後再更新 BRAINSTORM.md 和 SPRINTS.md。
```

Sprint planning：

```text
進行 Sprint 3 planning。使用預設 Step 3 prompt，只從 SPRINTS.md Task List 選 task，不新增 idea。確認後寫入 Current Sprint（Planned），格式依 docs/sprints/README.md § Sprint 區塊格式。
```

Execute task：

```text
執行 task I008-02。使用預設 Step 4 prompt，先收集資訊並提出 execution plan，等我確認後再改文件。實作時多加 diagnostic log；完成後不要 commit。
```

Accept task：

```text
驗收 task I008-02。使用預設 Step 5 prompt，先輸出 acceptance review，不要直接標 Done 或 commit。我確認 Accept 後再清理暫時性 log、更新狀態並 commit（Step 5 pattern：first line + body + Co-authored-by: CursorAgent；Windows 用 git commit -F）。
```

Sprint summary：

```text
做 Sprint 2 summary。使用預設 Step 6 prompt，先給 summary proposal，包含 workflow / project / docs review，以及 SPRINTS.md status / ordering writeback，等我確認後再寫入 SUMMARY.md 並同步 SPRINTS.md。
```

### 什麼時候需要手動 copy prompt

如果你使用的 AI 工具**不會自動讀取本 repo 的 `AGENTS.md`、`.cursor/rules/` 或 `docs/` 文件**，短命令就不可靠。這種情況請手動複製 [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) 中對應 step 的 prompt，補上任務細節後發給 AI。

判斷方式：

- 在 Codex / Cursor / Kiro 這類 repo-aware 工具中：通常可用短命令。
- 在普通網頁聊天、外部 LLM、或沒有掛載 repo 文件的工具中：請手動貼 prompt。
- 如果 agent 回覆時沒有提到 `PROJECT_WORKFLOW.md` 或 `AI_AGENT_PROMPTS.md`，你可以要求它「先讀 workflow 和 prompt 模板後重來」。

---

## 要改哪裡

| 你想新增／修改的內容 | 建議修改 |
|----------------------|----------|
| 專案架構、資料流、IPC、模組位置 | `docs/ARCHITECTURE.md`；必要時同步 `AGENTS.md`、`.cursor/rules/architecture.mdc` 摘要 |
| idea、task、sprint、commit、驗收流程 | **先** `docs/PROJECT_WORKFLOW.md`；再同步 `AI_AGENT_PROMPTS.md` 開頭、`AGENTS.md`、`AI_AGENT_SETUP.md` 人類速查、`.cursor/rules/workflow.mdc` |
| 編碼、換行、PowerShell、工具政策 | `docs/ENCODING.md`；同步 `.cursor/rules/encoding.mdc`；若是硬規則也同步 `AGENTS.md` |
| 新功能或行為變更要同步哪些文檔 | `docs/ARCHITECTURE.md` 的「文檔同步」；同步 `.cursor/rules/docs-sync.mdc`；必要時同步 `AGENTS.md` |
| Codex / 通用 agent 啟動時必須知道的短規則 | `AGENTS.md` |
| Claude / Claude Code 啟動時必須知道的短規則 | `CLAUDE.md` |
| Cursor 專用提示或 Cursor 自動規則 | `.cursor/rules/*.mdc` |
| Kiro 自動注入規則 | `.kiro/steering/*.md` |
| 新增人類閱讀的 docs 文件 | 新增 `docs/*.md`，並更新 `docs/README.md` 索引 |
| 新增 AI prompt、資料生成流程 | 對應流程文件，例如 `CREATE_BUILD.md`；必要時在 `AGENTS.md` 或 Cursor rules 加摘要 |

---

## 修改流程

1. 先判斷規則屬於哪一類：架構、編碼、文檔同步、工具專用、或流程文檔。
2. 把完整內容寫在對應 docs，除非它只是非常短的 agent-only 規則。
3. 更新 `AGENTS.md` 或 `.cursor/rules/*.mdc` 的摘要，讓 agent 能自動看到。
4. 若新增 `docs/` 文件，更新 [docs/README.md](./README.md) 的角色入口與文檔一覽。
5. 改完文檔後執行：

```pwsh
npm.cmd run check:encoding
```

若改到程式或工具流程，再依 [ARCHITECTURE.md § 開發工作流](./ARCHITECTURE.md#開發工作流) 執行對應檢查。

---

## 常見情境

### 新增一條所有 agent 都要遵守的硬規則

例如：「Rust 後端不可新增網路請求」。

建議：

1. 在 `ARCHITECTURE.md` 或相關 docs 寫明原因與範圍。
2. 在 `AGENTS.md` 的硬性規則加短句。
3. 若 Cursor 也要自動提醒，在 `.cursor/rules/architecture.mdc` 加摘要。

### 新增一條 Cursor 專用規則

例如：「Cursor 修改某類檔案時要附帶某個 checklist」。

只需要修改 `.cursor/rules/*.mdc`。若這條規則其實也適用其他 agent，請不要只放 Cursor；同時更新 `AGENTS.md` 或對應 docs。

### 新增一份人類文檔

例如新增 `docs/DEPLOYMENT.md`。

至少要：

1. 新增 `docs/DEPLOYMENT.md`。
2. 更新 `docs/README.md` 的角色入口或「文檔一覽」。
3. 如果 agent 做部署任務時必須知道，才在 `AGENTS.md` 或 Cursor rules 加摘要。

### 修改 IPC 或 Tauri command

以 `ARCHITECTURE.md` 的 IPC 表為準：

1. 更新 Rust command / event。
2. 更新 `src/api/tauri.ts`。
3. 必要時更新 `src/types.ts`。
4. 更新 `ARCHITECTURE.md` IPC 表。
5. 若產生新的通用規則，再同步 `AGENTS.md` 或 `.cursor/rules/`。

---

## 避免的做法

- 不要只改 `AGENTS.md`，卻讓 `CLAUDE.md`、Cursor rules 或 Kiro steering 保留舊規則。
- 不要只改 `.cursor/rules/`，卻讓 Codex / Claude / Kiro 看不到同樣重要的硬規則。
- 不要把長篇架構說明複製到多個 agent 入口；請放在 docs，再用摘要連結。
- 不要新增 docs 後忘記更新 `docs/README.md`。
- 不要讓 IPC、資料 schema、使用者操作說明只存在於 agent 規則裡。

---

## 快速判斷

如果你不確定要改哪裡，先問：

1. **這是人類也需要理解的規則嗎？** 是 → 放 docs。
2. **這是 Codex 一開始就必須知道的規則嗎？** 是 → 摘要到 `AGENTS.md`。
3. **這是 Cursor 編輯時必須自動套用的規則嗎？** 是 → 摘要到 `.cursor/rules/*.mdc`。
4. **這只是某個功能的詳細技術說明嗎？** 是 → 放該功能對應的 docs，不要塞進 agent 入口。
