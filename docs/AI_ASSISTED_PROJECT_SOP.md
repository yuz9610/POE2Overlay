# AI-Assisted 專案管理 SOP

> **來源**：本文件從 [PoE2 Area Overlay](../README.md) 專案審計中提煉，整理可複製到下一個 idea 的 best practice。  
> **讀者**：準備用 Cursor / Codex 等 AI agent 協作開發的個人或小團隊維護者。  
> **與本 repo 的關係**：本 repo 是此 SOP 的**實例**；具體 IPC、模組表仍以 [ARCHITECTURE.md](./ARCHITECTURE.md) 為準。

---

## 如何使用本文件

| 部分 | 用途 |
|------|------|
| **Part A** | 從 POE2Overlay 學到的模式：做得好 / 可改進 |
| **Part B** | 新專案從 Day 0 到持續維護的可複製 SOP |
| **Appendix** | 可直接複製的模板骨架 |

新 idea 立項時：先走 **Part B Phase 0–2** 搭腳手架，再依專案規模從 Part A 的「建議補齊項」勾選。

## Executive Summary

AI-assisted 專案管理的核心不是「多寫文檔」，而是建立一套 AI agent 能穩定遵守的**約束、入口、驗證與回饋迴路**。

最小可行配置：

- **Architecture SOT**：架構、資料流、API/IPC、常見修改入口只在一份 canonical doc 維護。
- **Agent entrypoint**：`AGENTS.md` / rules 只放必讀索引、硬性規則與驗證命令。
- **Docs sync matrix**：每種變更對應必改文檔，避免程式與文檔漂移。
- **Quality gates**：format、encoding、build、lint/test 在本地與 CI 使用同一套命令。
- **Task doc workflow**：每個排期 task 寫清楚 scope、non-goals、成功標準與驗證方式。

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
.cursor/rules/*.mdc       ← Cursor alwaysApply 的強制約束
       ↓
docs/*.md                 ← 完整規範（ARCHITECTURE、ENCODING、文檔同步表）
```

本專案的三條 alwaysApply rules：

| Rule | 作用 |
|------|------|
| `architecture.mdc` | Stack、關鍵路徑、驗證命令、設計約束 |
| `encoding.mdc` | UTF-8 無 BOM、LF、pwsh 7+、中文 JSON 位元組一致 |
| `docs-sync.mdc` | **變更類型 → 必更新文檔** 對照表（非空泛提醒） |

**可泛化原則**：Rules 寫**約束與索引**；長表格、IPC 清單放在 markdown canonical doc。

---

### 3. 產品規劃工作流（Brainstorm → Sprint → Task Doc）

適合個人 + AI 協作、需求會持續湧現的 side project：

```mermaid
flowchart LR
  Idea[Idea Inbox] --> Review[BRAINSTORM review]
  Review -->|Above the line| Sprint[SPRINTS 排期]
  Review -->|Below / Rejected| Archive[保留決策理由]
  Sprint --> TaskDoc[Task 規格 .md]
  TaskDoc --> Impl[實作 + 文檔同步]
  Impl --> Done[Task doc 回填成果]
```

| 階段 | 文件 | 職責 |
|------|------|------|
| 收想法 | `BRAINSTORM.md` | Idea Inbox + review 狀態（Above/Below the line） |
| 排期 | `SPRINTS.md` | 只收 Above the line；含 planning principles |
| 實作前 | `docs/sprints/Sprint X/Ixxx-yy-*.md` | 需求、scope、驗證、文檔同步、決策記錄 |

Task doc 範例（`I001-01-watcher-status-taxonomy.md`）對 agent 特別有用：**明確寫「做什麼 / 不做什麼 / 成功標準」**，避免 agent 自行腦補 scope。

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

## A.2 可改進的地方

以下 gap 不否定現有做法；標記為下一個專案 SOP 的取捨參考。

| 類別 | 現狀 | 嚴重度 | 下一個專案建議 |
|------|------|--------|----------------|
| 自動化測試 | 幾乎無 unit/integration test | **高** | 必做：parser、schema、核心 pure function |
| 前端 lint/format | 無 ESLint / Prettier / Biome | 中 | 建議：TS/React 專案 Day 0 加 Biome 或 Prettier |
| Pre-commit | 無 husky / lint-staged | 中 | 建議：至少 hook `check:format` |
| CI 覆蓋 | 無 `cargo test`、無 doc link check | 中 | 建議：CI 加 test job |
| Sprint 目錄命名 | 曾出現 `Sprints/` 與 `sprints/` 並存（Windows 大小寫） | 低 | 必做：統一小寫路徑，連結只用一種 |
| Planning 未進 agent rules | Brainstorm/Sprint 不在 `.cursor/rules` | 低 | 建議：實作 task 時 @ task doc 或加 `planning.mdc` |
| 貢獻流程 | 無 CONTRIBUTING.md、PR template | 低 | 大專案才需要 |
| 資料驗證腳本 | I013 已規劃未實作 | 中 | 有 JSON schema 就早做 validate 腳本 |
| 依賴安全 | 無 Dependabot / audit | 低 | 長期維護專案建議加 |
| 變更記錄 | 無 CHANGELOG | 低 | 對外發版時再加 |
| Python 腳本 | 無 `requirements.txt` | 低 | 有 Python 就 pin 依賴 |

### 取捨三級（下一個專案快速參考）

| 級別 | 項目 |
|------|------|
| **必做** | 編碼 config、format/check 腳本、CI、ARCHITECTURE + AGENTS + cursor rules、文檔同步表、核心 pure logic / parser / schema validator 測試 |
| **建議** | 前端 formatter/linter、pre-commit、資料 validate 腳本、前端 component/e2e 測試、打包 smoke test |
| **大專案才需要** | CONTRIBUTING、PR/issue template、Dependabot、CHANGELOG、doc link CI |

---

# Part B — 新專案 SOP（可複製清單）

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
  ARCHITECTURE.md         # 技術 SOT：stack、目錄、資料流、IPC、常見修改入口
  ENCODING.md             # 編碼（CJK / 跨平台時必做）
  USER_GUIDE.md           # 玩家 SOT（有 UI 時）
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
| `AGENTS.md` | 必讀連結、關鍵路徑、硬性規則、驗證命令 | N/A（Codex 自動） |
| `.cursor/rules/architecture.mdc` | Stack 摘要、修改入口、verify 命令 | 是 |
| `.cursor/rules/encoding.mdc` | 編碼硬性規則 | 是 |
| `.cursor/rules/docs-sync.mdc` | 文檔同步矩陣 | 是 |
| `.cursor/rules/planning.mdc`（可選） | Brainstorm/Sprint 流程 | 否；實作 task 時 @ |

### 3.2 AGENTS.md 應包含

- 一句話專案描述
- 必讀 doc 連結（2–3 個）
- 關鍵路徑表（5–10 行）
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

### 3.4 Agent 任務類型 SOP

不同任務應使用不同的最小流程，避免 agent 把 bugfix 做成 feature、把 refactor 做成行為變更。

| 任務類型 | SOP | 文檔要求 |
|----------|-----|----------|
| Bugfix | 復現或定位症狀 → 找根因 → 最小修復 → 加回歸測試或驗證案例 → 跑本地 verify | 若行為或使用者可見錯誤訊息改變，更新 USER_GUIDE / ARCHITECTURE |
| Feature | 讀 ARCHITECTURE + task doc → 先定 API/schema/狀態語意 → 實作 → 同步 docs → 測試/驗證 → 回填 task doc 成果 | 必查文檔同步矩陣 |
| Data / schema | 先改 schema SOT → 改 example / generated data → validator → migration note → 程式讀取支援 | 更新 schema doc、CREATE doc、ARCHITECTURE 資料表 |
| Refactor | 明確列出「不改行為」 → 保持外部 API/UI/schema 不變 → 跑既有測試與格式 → 說明無需文檔更新 | 若實際改到外部語意，改走 Feature SOP |
| Release | 確認版本/資料包 → build/package → smoke test → changelog/release note → USER_GUIDE 或 README 必要更新 | 對外發版才需要完整流程 |

### 3.5 安全與隱私邊界

Agent rules 應把禁止事項寫成硬約束，而不是靠口頭提醒：

- 不提交真實 user path、token、profile、log、cache、資料庫或本機設定。
- 不引入網路、shell、telemetry、雲同步、讀記憶體等能力，除非產品邊界明確批准。
- 生成內容要標資料來源、人工校對責任與適用版本；不要讓 AI 生成資料看起來像官方事實。
- runtime 寫入目錄、log 位置、portable/package 行為要文檔化，避免泄露本機狀態。

---

## Phase 4 — 產品與工程工作流

### 4.1 Idea → 實作

```
1. 新 idea → BRAINSTORM.md Idea Inbox（ID: Ixxx）
2. Review → 標狀態 + 理由 + 重開條件
3. Above the line → SPRINTS.md 排 sprint
4. 大 item 拆 Ixxx-01, Ixxx-02…
5. 每個排期 task → docs/sprints/Sprint N/Ixxx-yy-name.md
6. Agent / 人類依 task doc 實作
7. 完成 → 回填 task doc「成果」、更新 SPRINTS 狀態
```

### 4.2 BRAINSTORM review 狀態（可複製）

| 狀態 | 意義 |
|------|------|
| `New` | 尚未 review |
| `Needs evidence` | 需更多驗證 |
| `Above the line` | 值得進 sprint planning |
| `Below the line` | 暫不做 |
| `Rejected` | 明確不做 |
| `Done` | 已完成 |

Review 維度：**價值**（是否值得複雜度）+ **可行性**（資料與技術邊界）。

### 4.3 SPRINTS planning principles（精簡版）

1. 只規劃 Above the line items
2. Sprint 只收目前能完成的 items；不清楚就 `Unscheduled` / `Blocked`
3. 大 item 先拆 sub-task（`Ixxx-01`）
4. 強依賴不要硬塞同一 sprint
5. UI 不早於 schema / IPC 語意定案
6. **文檔同步是完成條件**
7. **每個排期 task 必須有 task doc**

完整 12 條見 [SPRINTS.md](./SPRINTS.md)。

### 4.4 Task doc 必備章節

見 Appendix C；本專案 `I001-01-watcher-status-taxonomy.md` 為實例。

### 4.5 Definition of Done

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
| 每個 sprint 結束 | 更新 SPRINTS 狀態；task doc 回填成果 |
| 定期 | Review BRAINSTORM inbox；Below the line 重開條件是否滿足 |
| 定期 | Doc audit：grep command/event/setting/schema 名稱，檢查 README / AGENTS / rules 是否只做摘要 |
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
□ .editorconfig + .gitattributes + .vscode/settings.json
□ check:encoding + format scripts
□ CI: check:format + build + lint
□ 核心 parser / schema / pure logic 測試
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

## 專案一句話
（一句描述 + 邊界）

## 關鍵路徑
| 用途 | 路徑 |
|------|------|
| … | … |

## 開發命令
（與 CI 一致）

## 硬性規則
- 編碼：…
- API 變更：同步 …
- 最小 diff；不引入 …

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
| New doc file | docs/README.md index |

Rules:
1. Same PR / session: code + docs together
2. One source of truth: ARCHITECTURE for IPC
3. Skip only for pure refactor with zero behavior change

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
| Status | Planned / In progress / Done |
| Dependencies | … |

## 需求
（使用者問題）

## Scope
### 本 task 要做
- …
### 本 task 不做
- …

## 驗證方式
- …

## 成功標準
- …

## 需要同步哪些文檔
- …

## 設計
（表格、狀態機、API 草案）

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
| Agent 入口 | [AGENTS.md](../AGENTS.md) |
| Cursor rules | [`.cursor/rules/`](../.cursor/rules/) |
| 編碼 | [ENCODING.md](./ENCODING.md)、`scripts/check_text_conventions.mjs` |
| 文檔索引 | [docs/README.md](./README.md) |
| Idea 流程 | [BRAINSTORM.md](./BRAINSTORM.md) |
| Sprint | [SPRINTS.md](./SPRINTS.md)、[sprints/](./sprints/) |
| AI 內容生成 | [CREATE_BUILD.md](./CREATE_BUILD.md) |
| CI | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) |

---

## 修訂記錄

| 日期 | 說明 |
|------|------|
| 2026-05-21 | 初版：自 POE2Overlay 審計提煉 |
| 2026-05-21 | 補充 Executive Summary、任務類型 SOP、Definition of Done、安全邊界與文檔漂移防護 |
