# AI-Assisted 專案管理 SOP

> **文檔目的**：本文件是從 POE2Overlay 萃取出的通用 AI-assisted 專案管理參考，可複製到下一個專案。  
> **本 repo 內的地位**：這是 reference / playbook，不是 POE2Overlay 的規則單一真相；本 repo 實際規則仍以 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)、[ARCHITECTURE.md](./ARCHITECTURE.md) 為準。

> **來源**：本文件從 [PoE2 Area Overlay](../README.md) 專案審計中提煉，整理可複製到下一個 idea 的 best practice。  
> **讀者**：準備用 Cursor / Codex 等 AI agent 協作開發的個人或小團隊維護者。  
> **與本 repo 的關係**：本 repo 是此 SOP 的**實例**；具體 IPC、模組表仍以 [ARCHITECTURE.md](./ARCHITECTURE.md) 為準；本 repo 的六步 sprint／task 流程見 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)。

---

## 如何使用本文件

| 部分 | 用途 |
|------|------|
| **Part A** | 從 POE2Overlay 學到的模式：做得好（A.1）/ 可改進（A.2）/ Sprint 1 複審（A.3） |
| **Part B** | 新專案從 Day 0 到持續維護的可複製 SOP |
| **Appendix** | 可直接複製的模板骨架 |

新 idea 立項時：先走 **Part B Phase 0–2** 搭腳手架，再依專案規模從 Part A 的「建議補齊項」勾選。

## Executive Summary

AI-assisted 專案管理的核心不是「多寫文檔」，而是建立一套 AI agent 能穩定遵守的**約束、入口、驗證與回饋迴路**。

最小可行配置：

- **Architecture SOT**：架構、資料流、API/IPC、常見修改入口只在一份 canonical doc 維護。
- **Workflow SOT**：idea → sprint → task → accept → summary 規則在 `PROJECT_WORKFLOW.md`；prompt 在 `AI_AGENT_PROMPTS.md`；兩者分離。
- **Agent entrypoint**：`AGENTS.md` / `.cursor/rules` 只放必讀索引、硬性規則、短命令對照與驗證命令。
- **Agent 維護指南**：`AI_AGENT_SETUP.md` 給人類維護者，說明 Codex / Cursor 入口與同步原則。
- **Docs sync matrix**：每種變更對應必改文檔（含 workflow 類變更），避免程式與文檔漂移。
- **Quality gates**：format、encoding、build、lint/test 在本地與 CI 使用同一套命令。
- **Task doc workflow**：`TASK_TEMPLATE.md` + 每 task 的 scope、non-goals、execution plan、acceptance checklist。

最大風險：

- **測試不足**：agent 可能產生看似合理但行為漂移的修改。
- **Schema drift**：結構化資料、範例、生成流程與程式支援範圍不一致。
- **文檔漂移**：README、AGENTS、rules 複製太多 canonical 內容後逐漸不同步。
- **邊界鬆動**：未經決策引入網路、shell、telemetry、用戶資料提交或其他長期維護成本。

---

# Part A — 從 POE2Overlay 學到的模式

## A.1 做得很好的地方

### 1. 文檔分層與單一真相來源（Single Source of Truth）

本專案把知識按**讀者角色**與**知識類型**拆開，且每類只允許一份 canonical doc：

| 知識類型 | Canonical 文件 | 其他文件怎麼做 |
|----------|----------------|----------------|
| 技術架構、IPC、模組 | `ARCHITECTURE.md` | `AGENTS.md`、`.cursor/rules` 只摘要 + 連結 |
| 產品／工程流程 | `PROJECT_WORKFLOW.md` | `AI_AGENT_PROMPTS.md` 只放 prompt；`SPRINTS.md` 只追蹤狀態 |
| Agent 規則維護（人類） | `AI_AGENT_SETUP.md` | 說明 Codex / Cursor 入口與「改哪裡」 |
| 玩家操作 | `USER_GUIDE.md` | 不在 ARCHITECTURE 寫 UI 教學 |
| 資料 schema | `BUILD_JSON.md` | `CREATE_BUILD.md` 只寫流程與 Prompt，不重複 schema |
| 編碼政策 | `ENCODING.md` | `.editorconfig`、`.cursor/rules/encoding.mdc` 對齊 |
| 文檔入口 | `docs/README.md` | 按角色導航，不必從頭讀完 |

**可泛化原則**：Agent 與人類讀**同一份** ARCHITECTURE，避免維護兩套 IPC 表。

---

### 2. AI Agent 三層治理

```
根目錄 AGENTS.md          ← Codex 等工具自動載入的薄入口
       ↓
.cursor/rules/*.mdc       ← Cursor alwaysApply 的強制約束（含 workflow 短命令對照）
       ↓
docs/*.md                 ← 完整規範
  ├── ARCHITECTURE.md     ← 技術 SOT
  ├── PROJECT_WORKFLOW.md ← 流程 SOT
  ├── AI_AGENT_PROMPTS.md ← prompt 操作介面
  └── AI_AGENT_SETUP.md   ← 人類維護 agent 規則時讀
```

本專案的三條 alwaysApply rules：

| Rule | 作用 |
|------|------|
| `architecture.mdc` | Stack、關鍵路徑、驗證命令、設計約束 |
| `encoding.mdc` | UTF-8 無 BOM、LF、pwsh 7+、中文 JSON 位元組一致 |
| `docs-sync.mdc` | **變更類型 → 必更新文檔** 對照表（非空泛提醒） |

**可泛化原則**：Rules 寫**約束與索引**；長表格、IPC 清單放在 markdown canonical doc。

---

### 3. 產品規劃工作流（Brainstorm → 六步 AI 協作 → Task Doc）

適合個人 + AI 協作、需求會持續湧現的 side project。Sprint 1（2026-05）已用此流程跑完一輪 foundation sprint。

```mermaid
flowchart TD
  Idea[Idea Inbox] --> B1[1. Brainstorm]
  B1 --> B2[2. Review + task split]
  B2 -->|Above the line| B3[3. Sprint planning]
  B2 -->|Below / Rejected| Archive[保留決策理由]
  B3 --> B4[4. Execute task]
  B4 --> B5[5. Accept task]
  B5 -->|Accept| Done[Task Done]
  B5 -->|Needs changes| B4
  B4 --> B6[6. Sprint summary]
  B6 --> Next[Next sprint]
  B3 --> TaskDoc[Task doc skeleton]
  TaskDoc --> B4
```

| 階段 | 文件 | 職責 |
|------|------|------|
| 收想法 | `BRAINSTORM.md` | Idea Inbox + review 狀態（Above/Below the line） |
| 流程規則 | `PROJECT_WORKFLOW.md` | 六步行為、狀態轉移、item/task 拆分、DoD |
| Prompt | `AI_AGENT_PROMPTS.md` | 可複製 prompt；短命令對應此處 |
| 排期狀態 | `SPRINTS.md` | Above the line items、Task List、sprint 狀態（**不含**完整流程規則） |
| 實作前 | `docs/sprints/Sprint X/Ixxx-yy-*.md` | scope、dependency、execution plan、成果 |
| 模板 | `docs/sprints/TASK_TEMPLATE.md` | 新建 task doc 複製起點 |
| Sprint 收尾 | `docs/sprints/Sprint X/SUMMARY.md` | 驗收報告、後續承接、process notes |

Task doc 範例（`I001-01-watcher-status-taxonomy.md`）對 agent 特別有用：**明確寫「做什麼 / 不做什麼 / 成功標準」**，避免 agent 自行腦補 scope。

**協作節奏（每一步相同）**：Agent proposal → 人類確認 → 寫回文件 → 依狀態轉移表同步相關文件。除非人類明確說「直接修改」或「跳過確認」。

---

### 4. 編碼與格式基礎設施

本專案在 Windows + 繁體中文 JSON 場景下，把編碼當**一等公民**：

| 層級 | 機制 |
|------|------|
| 編輯器 | `.editorconfig`、`.vscode/settings.json`（關閉 autoGuessEncoding） |
| Git | `.gitattributes`（LF 正規化；bat/cmd 例外 CRLF） |
| 腳本 | `scripts/check_text_conventions.mjs`（BOM、CRLF、final newline、JSON 解析） |
| 文檔 | `ENCODING.md` 含**工具矩陣**（誰會 honor、誰不會） |
| Shell | `.ps1` 僅 pwsh 7+，`#Requires -Version 7.0` |

**可泛化原則**：CJK 或跨平台專案，Day 0 就定編碼政策 + 機器可檢查腳本，不要只靠 README 口頭約定。

---

### 5. CI 與驗證命令對齊

`.github/workflows/ci.yml` 與 `AGENTS.md` / `architecture.mdc` 使用同一套命令：

```pwsh
npm.cmd run check:format   # check:encoding + cargo fmt --check
npm.cmd run build
cargo clippy -- -D warnings
```

**可泛化原則**：Agent post-change checklist 與 CI steps **字面一致**，減少「本地過了 CI 掛」或 agent 漏跑某步。

---

### 6. AI 輔助內容生產

`CREATE_BUILD.md` 是可複製的模式：

- Mermaid 流程圖（收集來源 → Prompt → 校對 → 驗證）
- **建議 @ 哪些 repo 檔案**（範例 JSON、索引表、schema doc）
- Prompt 模板 + 生成後檢查清單
- 明確標示「本文件不重複 BUILD_JSON schema」

**可泛化原則**：凡 agent 會生成的結構化內容，都要有 **Schema SOT + CREATE 流程 doc** 分離。

---

### 7. 架構上對 Agent 友善的程式慣例

本專案在程式層減少 agent 改錯的機會：

| 慣例 | 本專案做法 |
|------|-----------|
| IPC 單一入口 | `src/api/tauri.ts` |
| 狀態集中 | `useOverlayData`；避免重複 `listen` |
| 修改入口表 | ARCHITECTURE「常見修改入口」 |
| 明確邊界 | Rust 無 HTTP/shell；最小 diff |
| 並發 | `sync_util` 處理 lock poison |

---

### 8. 六步 workflow 與 prompt 模板分離

本專案後續把 idea 到驗收流程整理成兩份文件：

| 文件 | 職責 |
|------|------|
| `PROJECT_WORKFLOW.md` | 規則：狀態轉移、哪些步驟要等人類確認、哪些文件要同步 |
| `AI_AGENT_PROMPTS.md` | 可複製 prompt：Brainstorm、Review、Sprint planning、Execute task、Accept task、Sprint summary |

這個分離讓流程能同時服務人類與 agent：

- 人類維護者讀 workflow，知道什麼時候該寫回 `BRAINSTORM.md`、`SPRINTS.md`、task doc 或 summary。
- Agent 讀 prompt 模板，知道每個短命令應輸出 proposal、plan、review 還是 summary。
- `AGENTS.md` 與 `.cursor/rules/architecture.mdc` 只放短命令對照與「未確認前不寫回」規則，不複製整份 workflow。

**可泛化原則**：流程規則與 prompt 模板分開維護。規則是單一真相來源；prompt 是操作介面。

---

### 9. Task execution 與 acceptance 拆開

Sprint 1 後，本專案明確把「做完 task」與「驗收通過」拆成兩步：

| 階段 | Agent 做什麼 | 文件狀態 |
|------|--------------|----------|
| Execute task | 收集資訊、提 execution plan、確認後實作、跑驗證、回填成果 | `In progress` 或完成待驗收 |
| Accept task | 對照 scope、non-goals、文檔同步、驗證結果做 review | 人類確認後才標 `Done` |

這一點對 AI-assisted 專案很關鍵：agent 完成實作時容易「順手」宣告 done，但實際上還缺一次獨立驗收。拆開後，`Done` 代表 scope、驗證與文檔同步都被重新檢查過。

**可泛化原則**：`Done` 不應由同一個 execution 動作自動產生；至少要有 acceptance review，哪怕 review 者仍是同一個 agent，也要用不同 checklist 重新過一遍。

---

### 10. 可替換 storage 要有清楚 ownership 邊界

本專案的 Catalog SQLite 是好的例子：只把讀多寫少的遊戲靜態資料放進可替換後端，settings、profile、build JSON 仍維持模組直接讀寫。

| 範圍 | 做法 |
|------|------|
| Catalog 靜態資料 | `CatalogStore` / `CatalogResource` → `data/catalog.db`（由 JSON 匯入） |
| Areas + season rewards | `read_areas_catalog()` 統一合併讀取 |
| 使用者資料 | `settings`、`profile`、`build` 不進 Catalog，避免 migration 阻塞產品功能 |

**可泛化原則**：抽象 storage 前先定 ownership。不是所有 JSON 都應該被搬進 DB；使用者可編輯資料、runtime profile、schema 還在變的資料，常常先保持簡單檔案更好。

---

### 11. 雙應用與資料 ownership 先定案（Sprint 1 實例）

Sprint 1 的 I002-01、I008-01 都是 **Design task 先於 Implementation**，避免 agent 在錯誤邊界上寫大量程式：

| 決策 | 內容 | 為何重要 |
|------|------|----------|
| BD Manager 獨立 exe | 第二 binary + 一般視窗；Overlay 對 build JSON **只讀** | 避免把編輯 UI 塞進 overlay 或設定頁 |
| Profile build ownership | `profile.buildFile` 為唯一 active build 來源；BD Manager **不**寫 profile | 避免兩個 app 搶寫持久化 |
| Migration 語意先寫 | 舊 `settings.buildFile` 遷移規則、missing build 行為 | I008-02/03 實作前已有契約 |

**可泛化原則**：多 binary、多寫入端、schema migration 這類 item，先拆 **IA / ownership / migration 語意** task，再拆 shell 與 UI task。Sprint planning 不要跳過 design task 直接做列表頁。

---

### 12. Workflow 短命令（Cursor / Codex 約定，非產品功能）

本專案在 `AGENTS.md` 與 `architecture.mdc` 定義短命令對照，例如 `執行 task I002-02`、`review brainstorm`。這**不是** Cursor 內建 slash command，而是：

| 機制 | 說明 |
|------|------|
| Cursor | `.cursor/rules/architecture.mdc`（`alwaysApply`）注入短命令 → 六步 prompt 行為 |
| Codex | 根目錄 `AGENTS.md` 自動載入相同對照 |
| 外部 LLM | 無 repo 上下文時不可靠；需手動貼 `AI_AGENT_PROMPTS.md` 對應 prompt |

短命令價值：agent 不會把「review」誤解成 code review 或直接改文件；維護者可在工具間用同一套節奏。若 agent 未遵循 workflow，補一句「先讀 PROJECT_WORKFLOW 和 AI_AGENT_PROMPTS，使用 Step 4 prompt，先不要改文件」。

人類維護細節見 [AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md)。

---

## A.2 可改進的地方

以下 gap 不否定現有做法；標記為下一個專案 SOP 的取捨參考。

| 類別 | 現狀 | 嚴重度 | 下一個專案建議 |
|------|------|--------|----------------|
| 自動化測試 | 無 unit/integration test；CI 只有 check:format、build、clippy | **高** | 必做：parser、schema、核心 pure function、storage adapter 一致性 |
| 資料驗證腳本 | I013 已規劃未實作；`check:encoding` 只保證文字與 JSON parse | **高** | 有 JSON schema / 外鍵 / 區域名引用就早做 validate 腳本 |
| 前端 lint/format | 無 ESLint / Prettier / Biome；TS 只靠 `tsc --noEmit` | 中 | TS/React 專案 Day 0 加 Biome 或 Prettier |
| Pre-commit | 無 husky / lint-staged | 中 | 建議：至少 hook `check:format` |
| CI 覆蓋 | 無 `cargo test`、無資料 validator、無 doc link check | 中 | CI 加 test job；資料型專案至少加 `validate:data` |
| Catalog SQLite 驗證 | 有文件化手動驗證，未進 CI feature build | 中 | optional feature 加 targeted smoke |
| Migration 實作落差 | I008-01 語意已定，程式仍用 `settings.buildFile`（預期，待 I008-02） | 中 | Design task 與 implementation task 分開時，在 task doc 註明「語意已定、程式未遷移」 |
| 第一版 UI 與產品迭代 | I001-02 已 ship，後續 I001-03～06 簡化玩家 UI（不 rollback） | 低 | 允許 v1 交付 + follow-up presentation tasks；寫進 SUMMARY 與 task Notes |
| 貢獻流程 | 無 CONTRIBUTING.md、PR template | 低 | 大專案才需要 |
| 依賴安全 | 無 Dependabot / audit | 低 | 長期維護專案建議加 |
| 變更記錄 | 無 CHANGELOG | 低 | 對外發版時再加 |

### 取捨三級（下一個專案快速參考）

| 級別 | 項目 |
|------|------|
| **必做** | 編碼 config、format/check 腳本、CI、ARCHITECTURE + AGENTS + cursor rules、**PROJECT_WORKFLOW + AI_AGENT_PROMPTS**、文檔同步表、核心 pure logic / parser / schema validator 測試、資料引用 validator |
| **建議** | 前端 formatter/linter、pre-commit、optional feature CI、前端 component/e2e 測試、打包 smoke test |
| **大專案才需要** | CONTRIBUTING、PR/issue template、Dependabot、CHANGELOG、doc link CI |

---

## A.3 Sprint 1 複審結論（2026-05）

Sprint 1 已收尾（[SUMMARY.md](./sprints/Sprint%201/SUMMARY.md)）；四個 task 全部驗收通過。這一輪驗證了六步 workflow 在 solo + AI 場景可行。

| Task | 類型 | 成果摘要 |
|------|------|----------|
| I001-01 | Design | Watcher 狀態 taxonomy；不需擴充 `watcher-status` payload |
| I001-02 | Implementation | 設定頁監聽狀態 v1；後續由 I001-03～06 簡化玩家 UI，**不 rollback** |
| I002-01 | Design | BD Manager 獨立 exe IA；Overlay 只讀 build |
| I008-01 | Design | `profile.buildFile` ownership 與 migration 語意 |

**流程上驗證有效的做法**：

- Review 階段拆 task、Planning 只選已確認 task——Sprint 1 scope 可控。
- Execute / Accept 分開——`Done` 只在 acceptance 後標記。
- Sprint planning（Step 3）確認後，新 sprint 直接寫入 `SPRINTS.md` **Current Sprint**（`Planned`），不使用 `Next Sprint`；格式見 `SPRINTS.md` § Sprint 區塊格式。
- Sprint summary（Step 6）寫入 `SUMMARY.md`，該 sprint 移入 Previous Sprints、Current Sprint 清空。
- 流程規則從 `SPRINTS.md` 抽到 `PROJECT_WORKFLOW.md`，減少狀態文件膨脹。

**仍待後續 sprint**：I002-02 雙 binary、I008-02 schema 實作、I001-03 header 指示器、I013 資料驗證腳本。

---

## Phase 0 — 立項（Day 0，約 1–2 小時）

- [ ] 寫**一句話目的**與**明確邊界**（例：本機 only、無網路、無 shell）
- [ ] 選 stack，在 `ARCHITECTURE.md` 寫第一版：技術棧表 + 目錄地圖（可後補 IPC 表）
- [ ] 建立 `docs/README.md` 角色索引（玩家 / 開發者 / 資料維護者）
- [ ] 根目錄 `README.md`：入門命令 + 指向 ARCHITECTURE
- [ ] 若含 CJK 或 Windows 為主：Day 0 寫 `ENCODING.md` 草案

**POE2Overlay 參考**：`README.md` 文檔導航表、`ARCHITECTURE.md` § 專案目的。

---

## Phase 1 — Repo 腳手架（Day 0–1）

### 1.1 版本控制與忽略規則

- [ ] `.gitignore`：build 產物、`node_modules`、`target/`、**用戶本地資料**
- [ ] 用 `*.example.json` 或 `settings.example.json` 提交範例，真實設定 gitignore
- [ ] `.gitattributes`：`text=auto eol=lf`；bat/cmd 例外 CRLF

### 1.2 編碼與編輯器

- [ ] `.editorconfig`：charset utf-8、LF、final newline
- [ ] `.vscode/settings.json`：`files.encoding: utf8`、`autoGuessEncoding: false`
- [ ] `docs/ENCODING.md`：規範表 + 工具矩陣 + 日常操作
- [ ] `scripts/check_*` 或 npm script `check:encoding`（BOM、CRLF、JSON）

### 1.3 格式化

- [ ] 後端：`rustfmt` / `gofmt` / `black` 等語言標準 formatter
- [ ] 前端：Prettier 或 Biome（本專案尚未加，**下一專案建議補**）
- [ ] 統一入口：`npm run format`、`npm run check:format`

### 1.4 CI

- [ ] GitHub Actions（或同級 CI）至少跑：
  - `check:format`（或等價）
  - build
  - linter（clippy / eslint 等，`-D warnings` 若適用）
  - 核心測試（parser、schema validator、pure function）
- [ ] Runner 選**主開發平台**（本專案用 `windows-latest`）
- [ ] **建議加**：doc link check、打包 smoke test、前端 component/e2e test

**POE2Overlay 參考**：`.github/workflows/ci.yml`、`package.json` scripts。

### 1.5 Pre-commit（建議）

- [ ] husky + lint-staged 跑 `check:format`，或
- [ ] 簡單 git hook 腳本

---

## Phase 2 — 文檔體系

### 2.1 最小文檔集

```
README.md                 # 入門、安裝、文檔導航
AGENTS.md                 # AI agent 薄入口（根目錄，供 Codex 等自動載入）
docs/
  README.md               # 角色索引
  ARCHITECTURE.md         # 技術 SOT：stack、目錄、資料流、IPC、常見修改入口、文檔同步表
  PROJECT_WORKFLOW.md     # 流程 SOT：六步、狀態轉移、item/task 拆分、DoD、commit 格式
  AI_AGENT_PROMPTS.md     # 六步 prompt 模板（操作介面）
  AI_AGENT_SETUP.md       # 人類維護 agent 規則：Codex / Cursor 入口、改哪裡
  ENCODING.md             # 編碼（CJK / 跨平台時必做）
  USER_GUIDE.md           # 玩家 SOT（有 UI 時）
  BRAINSTORM.md           # Idea inbox（持續迭代時）
  SPRINTS.md              # Sprint 狀態（持續迭代時）
  sprints/
    TASK_TEMPLATE.md      # Task doc 模板
    Sprint X/
      Ixxx-yy-*.md        # Task doc
      SUMMARY.md          # Sprint 驗收報告
  *_SCHEMA.md 或 BUILD_JSON.md  # 資料 schema SOT（有結構化資料時）
  CREATE_*.md             # AI 生成該資料的流程（可選）
```

### 2.2 文檔同步對照表

在 `ARCHITECTURE.md` 設 **§ 文檔同步**，至少包含：

| 變更類型 | 必更新 |
|----------|--------|
| 新/改 API、command、event | 程式三端 + ARCHITECTURE IPC 表 |
| 玩家可見 UI | USER_GUIDE + ARCHITECTURE 修改入口 |
| schema 變更 | SCHEMA doc + 範例 JSON |
| npm / cargo / 腳本工作流 | ARCHITECTURE 開發工作流、README、PROJECT_WORKFLOW、AGENTS |
| task / sprint / commit / 驗收流程 | PROJECT_WORKFLOW、AI_AGENT_PROMPTS、SPRINTS、TASK_TEMPLATE |
| AI agent 規則入口 | AI_AGENT_SETUP、AGENTS、`.cursor/rules/` |
| 新 docs 檔 | `docs/README.md` 索引 |
| 編碼政策 | ENCODING + encoding rule |

複製摘要到 `.cursor/rules/docs-sync.mdc`（`alwaysApply: true`）。

### 2.3 原則

1. **同 PR / 同 session** 完成程式與文檔（agent 也要遵守）
2. **刪功能時 grep 文檔**（命令名、event 名、設定鍵）
3. 純重構零行為變更：PR 註明「無需更新文檔」
4. 改完文檔跑 `check:encoding`

---

## Phase 3 — AI Agent 配置

### 3.1 文件清單

| 文件 | 用途 | Cursor alwaysApply |
|------|------|-------------------|
| `AGENTS.md` | 必讀連結、關鍵路徑、硬性規則、**workflow 短命令**、驗證命令 | N/A（Codex 自動） |
| `.cursor/rules/architecture.mdc` | Stack 摘要、修改入口、workflow 短命令、verify 命令 | 是 |
| `.cursor/rules/encoding.mdc` | 編碼硬性規則 | 是 |
| `.cursor/rules/docs-sync.mdc` | 文檔同步矩陣（含 workflow 類變更） | 是 |
| `AI_AGENT_SETUP.md` | **人類**維護 agent 規則：入口對照、改哪裡、範例指令 | 否 |
| `PROJECT_WORKFLOW.md` | idea → sprint → task → accept → summary **規則 SOT** | 透過 agent 入口連結 |
| `AI_AGENT_PROMPTS.md` | 六步 workflow 可複製 prompt | 透過 agent 入口連結 |
| `.cursor/rules/planning.mdc`（可選） | 僅在 workflow 摘要過長、需獨立 alwaysApply 時才加 | 通常不需要 |

### 3.2 AGENTS.md 應包含

- 一句話專案描述
- 必讀 doc 連結（ARCHITECTURE、ENCODING、**PROJECT_WORKFLOW**、**AI_AGENT_PROMPTS**）
- 關鍵路徑表（5–10 行，含 workflow 文件）
- **Workflow 短命令表**（brainstorm / review / planning / 執行 task / 驗收 / summary）
- 開發 / 驗證命令（與 CI 一致）
- 硬性規則（邊界、最小 diff、IPC 同步）
- 文檔同步摘要 + 指向 ARCHITECTURE 完整表

### 3.3 Agent 任務交付檢查

Agent 完成 feature 前應自檢：

- [ ] 行為變更已更新對應 doc
- [ ] 新 IPC 已同步 Rust + 前端 + types + ARCHITECTURE 表
- [ ] `npm run check:format`（或專案等價命令）
- [ ] `npm run build`
- [ ] 有改 Rust 時跑 clippy
- [ ] 未引入未請求的 refactor / 網路 / shell

### 3.4 Workflow 短命令 SOP

若專案會長期使用 AI 協作，不要只靠自然語言臨場指揮。把常用流程做成短命令，並在 agent entrypoint 寫清楚對應 prompt。

| 短命令 | 行為 |
|--------|------|
| `brainstorm ... idea` | 先讀既有 ideas，提出 candidate，不寫回 |
| `review brainstorm` | review 新 ideas，提出 above/below/rejected/needs evidence 與 task split，不寫回 |
| `sprint planning` | 只從已確認 tasks 中排 sprint，不新增 idea |
| `執行 task Ixxx-yy` | 先提出 execution plan，確認後才改檔與回填 task doc |
| `驗收 task Ixxx-yy` | 做 acceptance review，確認後才標 Done |
| `Sprint X summary` | 先提出 summary proposal，確認後才寫 summary / 更新 sprint 狀態 |

短命令有兩個好處：第一，agent 不會把「review」誤解成 code review 或直接改文件；第二，維護者可以用同一套節奏在 Codex、Cursor、外部 LLM 之間切換。

**Cursor 注意**：短命令靠 `.cursor/rules` 約定，不是 Cursor 內建 slash command。repo-aware Agent 模式下通常有效；若 agent 未提 workflow，要求它先讀 `PROJECT_WORKFLOW.md` 與 `AI_AGENT_PROMPTS.md`。

規則要點：

- 除非使用者明確要求直接修改，workflow 步驟都先 proposal / plan / review。
- 寫回文件時同步狀態轉移表，不只改單一 markdown。
- Prompt 模板可以長；agent entrypoint 只保留短命令對照與連結。

### 3.5 Agent 任務類型 SOP

不同任務應使用不同的最小流程，避免 agent 把 bugfix 做成 feature、把 refactor 做成行為變更。

| 任務類型 | SOP | 文檔要求 |
|----------|-----|----------|
| Bugfix | 復現或定位症狀 → 找根因 → 最小修復 → 加回歸測試或驗證案例 → 跑本地 verify | 若行為或使用者可見錯誤訊息改變，更新 USER_GUIDE / ARCHITECTURE |
| Feature | 讀 ARCHITECTURE + task doc → 先定 API/schema/狀態語意 → 實作 → 同步 docs → 測試/驗證 → 回填 task doc 成果 | 必查文檔同步矩陣 |
| Data / schema | 先改 schema SOT → 改 example / generated data → validator → migration note → 程式讀取支援 | 更新 schema doc、CREATE doc、ARCHITECTURE 資料表 |
| Refactor | 明確列出「不改行為」 → 保持外部 API/UI/schema 不變 → 跑既有測試與格式 → 說明無需文檔更新 | 若實際改到外部語意，改走 Feature SOP |
| Release | 確認版本/資料包 → build/package → smoke test → changelog/release note → USER_GUIDE 或 README 必要更新 | 對外發版才需要完整流程 |

### 3.6 安全與隱私邊界

Agent rules 應把禁止事項寫成硬約束，而不是靠口頭提醒：

- 不提交真實 user path、token、profile、log、cache、資料庫或本機設定。
- 不引入網路、shell、telemetry、雲同步、讀記憶體等能力，除非產品邊界明確批准。
- 生成內容要標資料來源、人工校對責任與適用版本；不要讓 AI 生成資料看起來像官方事實。
- runtime 寫入目錄、log 位置、portable/package 行為要文檔化，避免泄露本機狀態。

---

## Phase 4 — 產品與工程工作流

### 4.1 六步 AI 協作流程

```
1. Brainstorm ideas
2. Review brainstorm ideas
3. Sprint planning
4. Execute task
5. Accept task
6. Sprint summary
```

每一步都遵循同一個節奏：

1. Agent 先讀指定文件，提出 proposal / plan / review。
2. 人類確認或調整。
3. Agent 確認後才寫回文件。
4. 寫回時依狀態轉移表同步所有相關文件。

**關鍵取捨**：Brainstorm、Review、Planning、Acceptance、Summary 預設不直接改文件；Execute task 也先提出 plan。只有人類明確說「直接修改」或「跳過確認」時才改成一段式執行。

### 4.2 Idea → Task → Sprint

```
1. 新 idea → BRAINSTORM.md Idea Inbox（ID: Ixxx）
2. Review → 標狀態 + 理由 + 重開條件
3. Above the line → SPRINTS.md Above The Line Items
4. Review 階段決定 item 大小與 task 拆分（Ixxx-01, Ixxx-02…）
5. Sprint planning 只從 Task List 選已確認 task
6. 每個排期 task → docs/sprints/Sprint N/Ixxx-yy-name.md
7. Execute 完成 → 回填 task doc「成果」，加 diagnostic log 方便驗收，**不 commit**
8. Accept 通過 → 清理暫時性 log、task doc 與 SPRINTS 標 Done、**才 commit**（Step 5 pattern）
```

Review 階段就要處理 task 拆分與 dependency；Sprint planning 不應重新發明 task。這可以避免 agent 在 planning 時為了湊 sprint scope 臨場創造未 review 的工作。

### 4.3 BRAINSTORM review 狀態（可複製）

| 狀態 | 意義 |
|------|------|
| `New` | 尚未 review |
| `Needs evidence` | 需更多驗證 |
| `Above the line` | 值得進 sprint planning |
| `Below the line` | 暫不做 |
| `Rejected` | 明確不做 |
| `Done` | 已完成 |

Review 維度：**價值**（是否值得複雜度）+ **可行性**（資料與技術邊界）。

### 4.4 Item 與 Task 拆分

不要為了形式拆 task。若一個 item 可以在一個 PR / session 內完成，且沒有 schema、IPC、IA、migration 或 ownership 決策風險，維持單一 task。

符合以下任一條件時才拆：

- Item 太大，無法在一個 sprint 內穩定完成。
- 有 schema、IPC、資料 ownership、migration、IA 或跨模組邊界需要先定案。
- 某個前置決策會解鎖多個後續 task。
- 需要先交付 shell / infrastructure，再交付 UI 或核心功能。
- 風險或驗收方式差異很大，放在同一 task 會讓 scope 失控。

### 4.5 SPRINTS planning principles（精簡版）

1. 只規劃 `Above the line` items 的已確認 tasks。
2. Sprint 只收目前能完成的 tasks；不清楚就留 `Unscheduled` / `Blocked`。
3. 不在 planning 階段新增 idea 或重拆 task；回到 review 補清楚。
4. 強依賴不要硬塞同一 sprint。
5. UI 不早於 schema / IPC / ownership 語意定案。
6. **文檔同步是完成條件**。
7. **每個排期 task 必須有 task doc**。

完整規則見 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)，目前 sprint 狀態見 [SPRINTS.md](./SPRINTS.md)。

### 4.6 Task doc 必備章節

見 [sprints/TASK_TEMPLATE.md](./sprints/TASK_TEMPLATE.md) 與 Appendix C；本專案 `I001-01-watcher-status-taxonomy.md` 為 design task 實例，`I001-02-settings-watcher-status.md` 為 implementation task 實例。

### 4.7 Definition of Done

一個 task / PR 可以標為 Done 前，至少確認：

- [ ] 行為完成，且符合 task doc 的 scope 與 non-goals。
- [ ] 對應文檔已同步；若無需更新，已明確說明原因。
- [ ] 本地 verify 與 CI 預期命令通過。
- [ ] 核心行為有測試、validator 或可重複驗證案例；若沒有，已說明原因。
- [ ] Task doc「成果」已回填：主要改動、驗證結果、後續注意事項。
- [ ] 沒有提交本地設定、profile、log、token、cache 或生成資料庫。
- [ ] 沒有引入未討論的產品邊界變更，例如網路、shell、telemetry、雲同步。

---

## Phase 5 — AI 輔助內容工作流（有結構化資料時）

- [ ] Schema 寫在 `*_SCHEMA.md`（單一真相）
- [ ] 另建 `CREATE_*.md`：流程圖、Prompt 模板、@ 檔案清單、校對 checklist
- [ ] 提供 1–2 個**範例資料檔**在 repo 內
- [ ] 規劃 validate 腳本（schema、必填欄位、外鍵引用）
- [ ] CREATE doc **不重複** schema 全文

**POE2Overlay 參考**：`BUILD_JSON.md` + `CREATE_BUILD.md`。

---

## Phase 6 — 持續維護

| 頻率 | 動作 |
|------|------|
| 每次改功能 | 文檔同步 + local verify + CI |
| 每個 sprint 結束 | Step 6 Sprint summary → 寫 `SUMMARY.md` → `SPRINTS.md` 移 sprint 至 Previous、清空 Current → task doc 標 Done |
| 每次改 agent 規則 | 更新 canonical doc → 同步 `AGENTS.md` / `.cursor/rules` → 必要時 `AI_AGENT_SETUP.md` |
| 定期 | Review BRAINSTORM inbox；Below the line 重開條件是否滿足 |
| 定期 | Doc audit：grep command/event/setting/schema 名稱；確認 README / AGENTS / rules 只做摘要 |
| 發版前（若有） | CHANGELOG、打包腳本、USER_GUIDE 更新 |
| 長期 | Dependabot、安全 audit（可選） |

### 文檔漂移防護

- canonical doc 只維護一份；README、AGENTS、rules 保持短摘要 + link。
- 新增 `docs/*.md` 必須更新 `docs/README.md`。
- 刪除或改名 command/event/setting/schema 時，grep 全 repo 文檔與 rules。
- 每個 sprint 結束抽查：task doc 成果、SPRINTS 狀態、USER_GUIDE/ARCHITECTURE 是否一致。

---

## 新專案 Day 0 Checklist（一頁版）

```
□ README + docs/README + ARCHITECTURE v0
□ AGENTS.md + .cursor/rules（architecture, encoding, docs-sync）
□ PROJECT_WORKFLOW.md + AI_AGENT_PROMPTS.md + AI_AGENT_SETUP.md
□ sprints/TASK_TEMPLATE.md
□ .editorconfig + .gitattributes + .vscode/settings.json
□ check:encoding + format scripts
□ CI: check:format + build + lint
□ 核心 parser / schema / pure logic 測試
□ 資料 validator（若有 JSON schema、外鍵或大量資料）
□ .gitignore（用戶資料 vs example）
□ ENCODING.md（CJK / Windows 時）
□ BRAINSTORM.md + SPRINTS.md（若持續迭代）
□ Schema doc + CREATE doc（若有 AI 生成內容）
```

---

# Appendix — 可複製模板

## A. AGENTS.md 骨架

```markdown
# AI Agent 指南

> 人類請讀 [docs/README.md](docs/README.md) → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 必讀
1. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
2. [docs/ENCODING.md](docs/ENCODING.md)（若含 CJK）
3. [docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md)
4. [docs/AI_AGENT_PROMPTS.md](docs/AI_AGENT_PROMPTS.md)

## 專案一句話
（一句描述 + 邊界）

## 關鍵路徑
| 用途 | 路徑 |
|------|------|
| Project workflow | docs/PROJECT_WORKFLOW.md、docs/SPRINTS.md、docs/sprints/ |
| … | … |

## Workflow 短命令
（brainstorm / review brainstorm / sprint planning / 執行 task / 驗收 task / Sprint summary）

## 開發命令
（與 CI 一致）

## 硬性規則
- 編碼：…
- API 變更：同步 …
- 最小 diff；不引入 …
- 改 task/sprint 狀態前讀 PROJECT_WORKFLOW 狀態轉移表

## 文檔同步
見 ARCHITECTURE § 文檔同步；改完跑 check:encoding。
```

---

## B. `.cursor/rules/docs-sync.mdc` 骨架

```markdown
---
description: Keep docs in sync when adding features or changing behavior
alwaysApply: true
---

# Documentation sync

Canonical matrix: docs/ARCHITECTURE.md § 文檔同步

| Change type | Update at minimum |
|-------------|-------------------|
| New/changed API | code + ARCHITECTURE IPC table |
| New UI | USER_GUIDE + ARCHITECTURE |
| Schema change | SCHEMA doc + examples |
| Dev workflow scripts | ARCHITECTURE + README + PROJECT_WORKFLOW + AGENTS |
| Task/sprint/commit workflow | PROJECT_WORKFLOW + AI_AGENT_PROMPTS + SPRINTS + TASK_TEMPLATE |
| Agent rule entrypoints | AI_AGENT_SETUP + AGENTS + .cursor/rules |
| New doc file | docs/README.md index |

Rules:
1. Same PR / session: code + docs together
2. One source of truth: ARCHITECTURE for IPC; PROJECT_WORKFLOW for process
3. Workflow state: follow state transition table before editing BRAINSTORM / SPRINTS / task docs
4. Skip only for pure refactor with zero behavior change

After editing docs: npm run check:encoding
```

---

## C. Task doc 骨架

```markdown
# Ixxx-yy Task title

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | Ixxx |
| Sprint | Sprint N |
| Status | Planned |
| Type | Implementation / Design / Data / Docs / Validation |
| Dependencies | … |

## Pre-flight

- 已閱讀 parent item 與 dependency task 摘要。
- 已確認 PROJECT_WORKFLOW.md 的狀態轉移規則。
- 涉及架構、IPC、資料流或文檔同步時，已對照 ARCHITECTURE.md。
- 涉及中文 JSON、PowerShell 或大量文字檔時，已對照 ENCODING.md。

## 目標

### Parent Item 目標

（大 item 的整體產品或工程目標）

### 本 Task 目標

（本 task 負責哪一段、為什麼現在做、完成後解鎖什麼）

## Dependencies

| Task | Status | Summary |
|------|--------|---------|
| … | … | … |

## Scope

本 task 要做：

- ...

本 task 不做：

- ...

## 可能修改的檔案

| 類型 | 檔案 |
|------|------|
| Code | … |
| Data | … |
| Docs | … |

## 驗收標準

- …

## 實作 / 設計要點

（Implementation task 寫資料流、UI、IPC；Design task 寫候選方案與決策）

## Execution plan

開始執行前，agent 先提出 plan，經人類確認後回填：

- Plan confirmed by:
- Scope:
- Non-goals:
- 可能修改的檔案:
- 文檔同步:
- 驗證方式:

## 文檔同步

- 需要同步：
  - …
- 無需同步，原因：
  - …

## 驗證

- `npm.cmd run check:encoding`
- 依變更範圍補充 build、format、cargo check、clippy 或手動驗證。

## Completion checklist

Execution 完成前確認：

- Scope 內項目已完成。
- Non-goals 沒有被偷偷實作。
- 文檔同步已完成，或已寫明無需同步原因。
- 驗證命令與手動驗證結果已記錄。
- 本文件「成果」已回填。
- Task 尚未標為 `Done`，等待 acceptance。

Acceptance 通過後確認：

- `SPRINTS.md` 的 Task List 狀態已更新為 `Done`。
- 本文件 `Status` 已更新為 `Done`。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|

## 成果
（完成後回填：修改檔案、驗證結果、後續注意事項）
```

---

## D. CI 最小骨架（GitHub Actions）

```yaml
name: CI
on:
  push:
    branches: [master, main]
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest  # 或你的主平台
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: npm
      - run: npm ci
      - run: npm run check:format
      - run: npm run build
      # - run: npm test
      # - run: npm run validate:data
      # - run: cargo test --manifest-path src-tauri/Cargo.toml
      # - run: cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings
```

---

## E. BRAINSTORM.md 最小結構

```markdown
# Brainstorm

## Review 狀態
（狀態表）

## Idea Inbox
| ID | Idea | 描述 | 狀態 | Review 結果與理由 | 重開條件 |
|----|------|------|------|-------------------|----------|
| I001 | … | … | New | … | … |
```

---

## F. 本專案各機制對照表（快速跳轉）

| SOP 項目 | POE2Overlay 實例 |
|----------|------------------|
| 技術 SOT | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| 流程 SOT | [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) |
| Agent prompt 模板 | [AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md) |
| Agent 規則維護（人類） | [AI_AGENT_SETUP.md](./AI_AGENT_SETUP.md) |
| Agent 入口 | [AGENTS.md](../AGENTS.md) |
| Cursor rules | [`.cursor/rules/`](../.cursor/rules/) |
| 編碼 | [ENCODING.md](./ENCODING.md)、`scripts/check_text_conventions.mjs` |
| 文檔索引 | [docs/README.md](./README.md) |
| Idea 流程 | [BRAINSTORM.md](./BRAINSTORM.md) |
| Sprint 狀態 | [SPRINTS.md](./SPRINTS.md)、[sprints/](./sprints/) |
| Task 模板 | [sprints/TASK_TEMPLATE.md](./sprints/TASK_TEMPLATE.md) |
| Sprint 1 驗收 | [sprints/Sprint 1/SUMMARY.md](./sprints/Sprint%201/SUMMARY.md) |
| AI 內容生成 | [CREATE_BUILD.md](./CREATE_BUILD.md) |
| 可選 Catalog DB | [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)、[CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md) |
| CI | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) |

---

## G. PROJECT_WORKFLOW.md 最小骨架

新專案可複製以下章節結構：

```markdown
# Project Workflow

## 文件職責（BRAINSTORM / SPRINTS / sprints / ARCHITECTURE / AI_AGENT_PROMPTS）
## 工作流程（六步文字流程圖）
## AI 協作六步（每步：Input / Agent 行為 / Human confirmation / Writeback）
## 狀態轉移表
## Idea Review 狀態
## Item 與 Task 拆分（何時拆 / 何時不拆）
## Sprint Planning 原則
## Task Doc 說明 + 指向 TASK_TEMPLATE
## 文檔同步（workflow 類 + 指向 ARCHITECTURE）
## Task execution 與驗收 / 常用命令
## Commit Message 格式
## 狀態回填 checklist
```

---

## 修訂記錄

| 日期 | 說明 |
|------|------|
| 2026-05-21 | 初版：自 POE2Overlay 審計提煉 |
| 2026-05-21 | 補充 Executive Summary、任務類型 SOP、Definition of Done、安全邊界與文檔漂移防護 |
| 2026-05-21 | 全專案複審後更新：六步 workflow、execute/accept 拆分、Catalog ownership、gap 表、task doc 模板 |
| 2026-05-21 | Sprint 1 收尾複審：文件分層（workflow/prompt/setup）、短命令機制、雙 app ownership、Sprint 1 結論、Appendix G |
