# AI Agent 指南

> **人類開發者**請改讀 [docs/README.md](docs/README.md) → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。本頁供 Codex / Cursor 等工具自動載入。

本 repo 的 **技術總覽** 在 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。開始改碼前請先讀該文件；本頁為精簡入口。

## 必讀

1. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — 技術棧、目錄、資料流、IPC 表、常見修改入口
2. **[docs/ENCODING.md](docs/ENCODING.md)** — UTF-8 無 BOM、LF、pwsh 7+；含中文 JSON 勿改編碼
3. **[docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md)** — idea → sprint → task → 驗收 → commit 流程；改 task / sprint 狀態前必讀
4. **[docs/AI_AGENT_PROMPTS.md](docs/AI_AGENT_PROMPTS.md)** — 六步 workflow 的 prompt 模板；**Agent 強制規則**見該文件開頭與 `PROJECT_WORKFLOW.md` § Agent 強制規則

## 專案一句話

Tauri 2 桌面：**PoE2 Area Overlay**（Rust 讀 `Client.txt` → 區域／BD 卡片；build JSON **只讀**）+ 規劃中 **PoE2 BD Manager**（第二 exe，編輯 `data/build/`）。全部本機，無 HTTP。

## 關鍵路徑

| 用途 | 路徑 |
|------|------|
| IPC 前端入口 | `src/api/tauri.ts` |
| 應用狀態 | `src/app/useOverlayData.ts` |
| Tauri 命令 | `src-tauri/src/lib.rs` |
| 日誌監聽 | `src-tauri/src/watcher.rs`、`log_parser.rs` |
| 區域提示 | `src-tauri/src/area_hints.rs`、`data/areas.json` |
| BD 資料（Overlay 只讀） | `docs/BUILD_JSON.md`、`data/build/` |
| BD Manager IA | `docs/sprints/Sprint 1/I002-01-bd-management-ia.md` |
| Project workflow | `docs/PROJECT_WORKFLOW.md`、`docs/AI_AGENT_PROMPTS.md`、`docs/SPRINTS.md`、`docs/sprints/` |
| 型別 | `src/types.ts` |

## Workflow 短命令

當使用者要求以下 workflow 動作時，**必須**先讀 `docs/PROJECT_WORKFLOW.md`（§ Agent 強制規則）、`docs/AI_AGENT_PROMPTS.md` 與 `.cursor/rules/workflow.mdc`，並使用對應 step 的 prompt 行為。

**硬性規則：第一次回覆 = proposal only**，不得改 repo、不得 commit。僅當使用者**同一則訊息**明確說 `直接修改` / `直接执行` / `跳过确认` / `skip confirmation` 等才可跳過。

| 短命令 | 第一次回覆允許 | 禁止（除非已確認 / skip） |
|--------|----------------|---------------------------|
| `brainstorm` / `review` / `sprint planning` | proposal | 寫回 BRAINSTORM / SPRINTS |
| `執行 task Ixxx-yy` | **階段 A execution plan** | 改程式、改 task doc、commit |
| `驗收 task Ixxx-yy` | acceptance review | 標 Done、commit |
| `Sprint X summary` | summary proposal | 寫 SUMMARY / 改 SPRINTS |

**Task commit 與 log**：Step 4 不 commit；Step 5 `Accept` 且人類確認後才 commit（含程式、文檔、`Done`、暫時性 log 清理）。Execute 期間加 diagnostic log；Accept 後清理。見 `PROJECT_WORKFLOW.md` § Diagnostic logging、§ Commit Message。

**Commit message（agent 必做）**：Step 5 第一行 `Ixxx Item Name Ixxx-yy Accept task`；body 用 prose 涵蓋 step、主要文件、驗收與 log 清理（見 `I008-02` 等既有 commit）；**最後一行** `Co-authored-by: CursorAgent`（不可省略）。Windows 用 `git commit -F` 寫 UTF-8 無 BOM message 檔，勿依賴 Shell 自動注入含 `<email>` 的 trailer。

**Sprint planning（Step 3）**：確認後寫入 `SPRINTS.md` **Current Sprint**（`Planned`，不用 `Next Sprint`）；格式見 `docs/SPRINTS.md` § Sprint 區塊格式。

| 使用者短命令 | 使用 prompt |
|--------------|-------------|
| `brainstorm ... idea` / `brain storm ... idea` | Step 1 — Brainstorm ideas |
| `review brainstorm` / `review 新的 brainstorm items` | Step 2 — Review brainstorm ideas |
| `sprint planning` / `進行 sprint planning` | Step 3 — Sprint planning |
| `執行 task Ixxx-yy` | Step 4 — Execute task（**先階段 A**） |
| `驗收 task Ixxx-yy` | Step 5 — Accept task（**先 review**） |
| `Sprint X summary` / `做 Sprint X summary` | Step 6 — Sprint summary |

## 開發命令

```pwsh
npm.cmd run format
npm.cmd run check:format
npm.cmd run check:encoding
npm.cmd run build
npm.cmd run tauri -- dev
# I002-02 完成後：同時啟動 Overlay 與 PoE2 BD Manager
cd src-tauri; cargo clippy -- -D warnings
```

Windows：用 **pwsh** 與 **npm.cmd**。

Codex 在 Windows 執行 shell 命令時，優先使用 PowerShell 7：
`C:\Program Files\PowerShell\7\pwsh.exe`（或 `pwsh -NoProfile -Command ...`），避免落到 Windows PowerShell 5.1 / `powershell.exe`。

## 硬性規則

- **Workflow gate**：workflow 短命令第一次回覆只 proposal；Step 4 兩階段；Step 4 不 commit；Step 5 先 review 再 Accept+commit。見 `PROJECT_WORKFLOW.md` § Agent 強制規則、`.cursor/rules/workflow.mdc`。
- 所有文字檔 **UTF-8 無 BOM**，換行 **LF**（`.bat`/`.cmd` 除外）
- `data/areas.json` 區域名必須與 `Client.txt` 日誌 `[SCENE] Set Source […]` **位元組一致**
- 新增 Tauri 能力：同時改 Rust、`src/api/tauri.ts`、必要時 `src/types.ts`
- 勿在 Rust 加入 shell / 網路；勿把用戶 profile 路徑提交到 git
- 保持最小 diff；不添加未請求的重構

## 文檔同步（feature / 修改必做）

新增功能、變更行為、或移除對外介面時，**同一個改動內**更新對應文檔，勿讓程式與文檔脫節。完整對照表見 **[docs/ARCHITECTURE.md § 文檔同步](docs/ARCHITECTURE.md#文檔同步)**。

若變更 idea、task、sprint、驗收或 commit 流程，先讀 **[docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md)**，並依其「狀態轉移」表同步 `BRAINSTORM.md`、`SPRINTS.md`、task doc 或 sprint summary。

| 變更類型 | 至少更新 |
|----------|----------|
| 新/改 Tauri command 或 event | `lib.rs`、`tauri.ts`、`types.ts`（若需要）、**ARCHITECTURE.md IPC 表** |
| 新 UI、快捷鍵、設定項 | **USER_GUIDE.md**、**ARCHITECTURE.md** |
| 新/改 `data/build/*.json` schema 或 AI 生成流程 | **BUILD_JSON.md**、必要時 **CREATE_BUILD.md**、ARCHITECTURE 資料表 |
| 新模組或目錄 | **ARCHITECTURE.md** 目錄／模組表 |
| 開發流程（npm/cargo 命令） | **ARCHITECTURE.md**、**README.md**、**PROJECT_WORKFLOW.md**、必要時本檔 |
| task / sprint / commit 流程 | **PROJECT_WORKFLOW.md**、**AI_AGENT_PROMPTS.md**、**SPRINTS.md**、必要時 `docs/sprints/TASK_TEMPLATE.md` |
| 新增 `docs/` 文件 | **docs/README.md** 索引 |

原則：

1. **同 PR / 同 session** 完成程式與文檔。
2. IPC 清單以 **ARCHITECTURE.md** 為準；本檔與 cursor rules 僅摘要。
3. 純內部重構且零行為/API/UI 變更時，可明確註明「無需更新文檔」。

改完文檔後執行 `npm.cmd run check:encoding`。

## 其他文檔

- 玩家操作：[docs/USER_GUIDE.md](docs/USER_GUIDE.md)
- 入門與打包：[README.md](README.md)
