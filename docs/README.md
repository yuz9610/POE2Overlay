# 文檔索引

> **文檔目的**：本文件是 `docs/` 的總入口，說明不同讀者應該先讀哪份文件，以及本專案文檔的目標信息架構。  
> **不承載細節規則**：技術細節以 [ARCHITECTURE.md](./ARCHITECTURE.md) 為準；workflow 規則以 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) 為準；本頁只做導航與分層約束。

依你的角色選擇入口，不必從頭讀完所有文件。

## 目標信息架構

`docs/` 的目標不是把所有資訊寫在一起，而是讓每類知識只有一個主要維護位置，其他文件只摘要與連結。

| 類型 | 單一真相／主要文件 | 其他文件應該怎麼做 |
|------|--------------------|--------------------|
| 文檔導航與整體分層 | **本文件** | 不複製各文件正文，只說明讀者入口與 ownership |
| 技術架構、IPC、資料流、模組 | **[ARCHITECTURE.md](./ARCHITECTURE.md)** | `AGENTS.md`、Cursor rules、task docs 只摘重點並連回本文件 |
| 玩家操作與可見 UI | **[USER_GUIDE.md](./USER_GUIDE.md)** | 架構文件只記錄技術入口，不寫完整使用教學 |
| Build JSON schema 與程式支援範圍 | **[BUILD_JSON.md](./BUILD_JSON.md)**（published v2） | [BUILD_JSON_DRAFT.md](./BUILD_JSON_DRAFT.md) 為 draft-1；[CREATE_BUILD.md](./CREATE_BUILD.md) 為流程與三語 prompt |
| Areas catalog（`areas.json`）schema 與顯示語意 | **[AREAS_JSON.md](./AREAS_JSON.md)** | README 保留短示例；CATALOG_DB_SCHEMA 只描述 DB 表 |
| Catalog SQLite 啟用與 schema | **[CATALOG_SQLITE.md](./CATALOG_SQLITE.md)**、**[CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)** | ARCHITECTURE 只記錄 storage ownership 與讀取方 |
| Catalog domain 多語 schema | **[CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)** | AREAS_JSON / CATALOG_DB_SCHEMA 只摘要現行 schema 與 vNext 連結 |
| 多語言架構、locale resolver、Client.txt aliases | **[LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md)** | 具體 catalog schema 回寫 CATALOG_LOCALE_SCHEMA；Build JSON schema 回寫 BUILD_JSON |
| 編碼與換行政策 | **[ENCODING.md](./ENCODING.md)** | Agent 入口與 rules 只保留硬性摘要 |
| Idea / sprint / task / accept 流程 | **[PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)** | Prompt、agent setup、AGENTS、Cursor rules 只做操作介面或摘要 |
| Prompt 模板 | **[AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)** | 不新增獨有流程規則；規則變更先改 PROJECT_WORKFLOW |
| Agent 規則入口維護 | **[AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md)** | 給人類維護者看；不取代 AGENTS 或 PROJECT_WORKFLOW |
| Idea 狀態 | **[BRAINSTORM.md](./BRAINSTORM.md)** | 只保存想法與 review 理由，不做 sprint 排期 |
| Sprint 狀態 | **[SPRINTS.md](./SPRINTS.md)** | 只保存 item/task/sprint 狀態，不重寫 workflow 規則 |
| Task / sprint 歷史 | **[sprints/](./sprints/)** | 保存每個 task 的需求、決策、驗收與 summary，不作為最新架構 SOT |
| Kiro spec 工作流產生的文件 | **[sprints/](./sprints/)** 同位置（`docs/sprints/Sprint X/Ixxx-yy-task-name.md`） | Spec 工作流（requirements → design → tasks）對應 Step 4 execute + Step 5 accept；spec 文件遵循 [sprints/README.md § Task doc 章節](./sprints/README.md#task-doc-章節) 格式，與一般 task doc 放在同一目錄 |
| 可複製到下一個專案的 SOP | **[AI_ASSISTED_PROJECT_SOP.md](./AI_ASSISTED_PROJECT_SOP.md)** | 參考材料；本 repo 的實際規則仍以 PROJECT_WORKFLOW / ARCHITECTURE 為準 |

### 重複控制原則

1. 新增或修改 `docs/*.md` 時，先確認它屬於上表哪一類。
2. 若只是另一份文件已有的規則，優先連結，不複製長段文字。
3. Agent 入口（`AGENTS.md`、`.cursor/rules/*.mdc`）只保留短摘要；完整規則留在 docs。
4. Task doc 可以記錄當時決策，但最新技術契約仍應同步回對應 SOT。
5. 新增文檔後必須更新本頁的角色入口或「文檔一覽」。

## 我是玩家／使用者

只想知道 overlay 怎麼用、畫面上各區塊代表什麼：

→ **[USER_GUIDE.md](./USER_GUIDE.md)**

想改區域提示、獎勵文字：

→ **[AREAS_JSON.md](./AREAS_JSON.md)**（schema 與語意）；根目錄 [README.md](../README.md) 有最短示例

想編輯或新增 BD（裝備、技能階段）：

→ Schema 與欄位說明：**[BUILD_JSON.md](./BUILD_JSON.md)**  
→ 從 Mobalytics／攻略用 AI 生成：**[CREATE_BUILD.md](./CREATE_BUILD.md)**

---

## 我是開發者（想改程式）

第一次參與本專案，或要理解 Rust / React 怎麼協作：

→ **[ARCHITECTURE.md](./ARCHITECTURE.md)**（技術架構、目錄、資料流、IPC、常見修改入口）

建議閱讀順序：

1. **ARCHITECTURE.md** — 整體地圖（約 10–15 分鐘）
2. **ENCODING.md** — 改含中文的檔案前必讀
3. 依任務深入 **BUILD_JSON.md** 或原始碼
4. 改 task / sprint 狀態前：**[PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)**
5. Catalog DB：**[CATALOG_SQLITE.md](./CATALOG_SQLITE.md)**（啟用與驗證）、**[CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)**（schema）

本地跑起來：根目錄 [README.md](../README.md) 的「前置需求」「本地執行」。

---

## 我是資料維護者（很少碰程式）

| 要做的事 | 文件 | 檔案 |
|----------|------|------|
| 區域提示、收集任務 | [AREAS_JSON.md](./AREAS_JSON.md) | `data/areas.json` |
| BD 裝備／技能卡片 | BUILD_JSON.md | `data/build/*.json` |
| 用 AI 從攻略產 build.json | CREATE_BUILD.md | `data/build/*.json` |
| 藥劑／寶石提醒門檻 | ARCHITECTURE.md § 資料檔 | `data/flask_reminders.json`、`data/gem_reminders.json` |
| 編碼與換行 | ENCODING.md | 全部文字檔 |

改 JSON 後存檔即可；overlay 執行中會熱重載（build 與 areas 依模組而定，見 ARCHITECTURE）。

---

## 我要開下一個 AI 協作專案

從本 repo 提煉的 best practice、審計反思與可複製 SOP：

→ **[AI_ASSISTED_PROJECT_SOP.md](./AI_ASSISTED_PROJECT_SOP.md)**

這份文件是參考材料，不是本 repo 日常開發必讀；若只是在 POE2Overlay 內改功能，通常讀 ARCHITECTURE / PROJECT_WORKFLOW 即可。

想了解本專案的 Codex / Claude / Cursor agent 規則入口、如何新增或修改：

→ **[AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md)**

---

## Brainstorm 與 Idea Review

完整項目流程，包括 idea review、item/task 拆分、task doc、commit message 與 sprint 驗收：

→ **[PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)**

六步 workflow 的 AI agent prompt 模板：

→ **[AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)**

初步 idea、review 結果、是否 above the line 以及決策理由：

→ **[BRAINSTORM.md](./BRAINSTORM.md)**

已通過 review 的 Above the line items、sprint 安排與 progress：

→ **[SPRINTS.md](./SPRINTS.md)**

已排入 sprint 的 task 詳細設計、決策記錄與驗收脈絡：

→ **[sprints/](./sprints/)**

---

## 文檔一覽

| 文件 | 主要讀者 | 內容 |
|------|----------|------|
| [AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md) | 維護者 | 本專案 AI agent 規則入口、同步原則、修改位置 |
| [AI_ASSISTED_PROJECT_SOP.md](./AI_ASSISTED_PROJECT_SOP.md) | 維護者、下一個專案 | 參考材料：AI 協作 SOP、Sprint 1 複審、可複製模板；不作為本 repo 規則 SOT |
| [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) | 維護者、開發者 | 本專案 idea → sprint → task → 驗收 → commit 流程（含 diagnostic logging） |
| [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) | 維護者、AI 使用者 | 六步 workflow 的 AI agent prompt 模板 |
| [BRAINSTORM.md](./BRAINSTORM.md) | 維護者 | 初步 idea、review 結果、above/below the line 理由 |
| [SPRINTS.md](./SPRINTS.md) | 維護者 | Above the line items、sprint planning、progress |
| [sprints/](./sprints/) | 維護者、開發者 | Task template、各 sprint task 的詳細需求、設計、決策、summary 與成果；Kiro spec 工作流產生的文件亦放於此 |
| [USER_GUIDE.md](./USER_GUIDE.md) | 玩家 | 界面、快捷鍵、卡片含義 |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | **開發者** | 技術棧、架構、IPC、工作流 |
| [AREAS_JSON.md](./AREAS_JSON.md) | 開發者、資料維護 | **`areas.json` schema、顯示語意、dev 寫入約定** |
| [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md) | 開發者、資料維護 | 多語言架構、shared locale resolver、Client.txt aliases、UI i18n 分層 |
| [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md) | 開發者、資料維護 | Catalog domain data 多語 schema：areas aliases、rewards、skills、item bases、modifiers |
| [BUILD_JSON.md](./BUILD_JSON.md) | 開發者、BD 編輯 | Published build JSON schema（v2） |
| [BUILD_JSON_DRAFT.md](./BUILD_JSON_DRAFT.md) | 開發者、BD 編輯 | AI build draft schema（draft-1） |
| [CREATE_BUILD.md](./CREATE_BUILD.md) | BD 編輯、AI 使用者 | 攻略 → draft JSON 流程 |
| [prompts/](./prompts/) | BD 編輯、AI 使用者 | 三語 AI prompt（`build-from-guide.*.md`） |
| [ENCODING.md](./ENCODING.md) | 所有人（改檔前） | UTF-8、LF、工具支援 |
| [CATALOG_SQLITE.md](./CATALOG_SQLITE.md) | 開發者 | Catalog SQLite 啟用、匯入、驗證 |
| [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md) | 開發者 | **`catalog.db` 表結構（schema 文件）** |
| [../README.md](../README.md) | 所有人 | 安裝、執行、打包、areas 示例 |
| [../AGENTS.md](../AGENTS.md) | Codex 等 AI 工具 | Agent 精簡入口（人類可略讀） |
| [../CLAUDE.md](../CLAUDE.md) | Claude / Claude Code | Claude 專用 agent 精簡入口（co-author: `ClaudeAgent`） |
| [../.kiro/steering/](../.kiro/steering/) | Kiro | Kiro 自動注入規則（steering；co-author: `KiroAgent`） |

---

## 和 AI agent 文檔的關係

**同一份 ARCHITECTURE.md，人和 agent 都讀。** 差別只在入口：

- **人類**：從本頁或 README 的「文檔導航」進入，按角色選章節
- **Cursor**：`.cursor/rules/architecture.mdc` 自動注入摘要
- **Kiro**：`.kiro/steering/architecture.md` 自動注入摘要
- **Codex**：根目錄 `AGENTS.md` 自動載入後指向 ARCHITECTURE
- **Claude / Claude Code**：根目錄 `CLAUDE.md` 自動載入後指向 ARCHITECTURE

你不需要為了「給 agent 看」而避開 ARCHITECTURE；表格與 IPC 清單對排查問題同樣有用。

若要維護 agent 規則本身，請讀 **[AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md)**。

---

## 貢獻與改程式時

新增功能或修改行為時，請依 **[ARCHITECTURE.md § 文檔同步](./ARCHITECTURE.md#文檔同步)** 更新對應文檔（同一 PR）。使用 Cursor / Codex 時，工具也會依 `.cursor/rules/docs-sync.mdc` 與 `AGENTS.md` 提醒保持文檔一致。
