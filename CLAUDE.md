# AI Agent 指南（Claude / Claude Code）

> **人類開發者**請改讀 [docs/README.md](docs/README.md) → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。本頁供 Claude / Claude Code 自動載入。  
> **Workflow 人類速查**（短命令、跳過確認、恢復 session）：[docs/AI_AGENT_SETUP.md](docs/AI_AGENT_SETUP.md)。  
> **Codex / Cursor 入口**：根目錄 [AGENTS.md](AGENTS.md)（Codex）、[.cursor/rules/](`.cursor/rules/`)（Cursor）。

## 必讀（改碼前）

1. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — 技術棧、目錄、資料流、IPC 表、常見修改入口
2. **[docs/ENCODING.md](docs/ENCODING.md)** — UTF-8 無 BOM、LF、pwsh 7+
3. **[docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md)** — **workflow 單一真相**（gate、狀態轉移、commit、diagnostic log）
4. **[docs/AI_AGENT_PROMPTS.md](docs/AI_AGENT_PROMPTS.md)** — 六步 prompt 模板與短命令

## Workflow 五條硬規則（摘要）

**規則全文與狀態轉移**：[docs/PROJECT_WORKFLOW.md § Agent 強制規則](docs/PROJECT_WORKFLOW.md#agent-強制規則)。修改規則先改該文件，再同步本檔與其他入口。

1. **先 proposal，後寫回** — 第一次回覆不得改 repo、不得 commit（可讀檔探索）。
2. **跳過確認** — 僅限同一則訊息明確說 `跳過確認` / `skip confirmation` / `直接执行` / `直接修改` 等；`快点做`、`In progress` **不算**。
3. **`執行 task` = 兩階段** — 第一次只出 execution plan；確認後才實作；**Step 4 不 commit**。
4. **`驗收 task` = 先 review** — 第一次只給 Accept / Needs changes / Blocked；自行讀 `logs/*.log` 對照 task doc；人類確認 Accept 後才標 Done、downgrade log、commit。
5. **改 workflow 規則** — 先改 `PROJECT_WORKFLOW.md`，再同步 `AI_AGENT_PROMPTS.md`、`AI_AGENT_SETUP.md`、本檔（`CLAUDE.md`）、`AGENTS.md`、`.cursor/rules/workflow.mdc`、`.kiro/steering/workflow.md`。

| 短命令 | 第一次回覆 |
|--------|------------|
| `brainstorm` / `review` / `sprint planning` | proposal |
| `執行 task Ixxx-yy` | 階段 A plan |
| `驗收 task Ixxx-yy` | acceptance review |
| `Sprint X summary` | summary proposal |

**Step 5 commit**：第一行 `Ixxx Item Name Ixxx-yy Accept task`；body 含驗收摘要；最後一行 `Co-authored-by: ClaudeAgent`；Windows 用 `git commit -F`（UTF-8 無 BOM）。詳見 [PROJECT_WORKFLOW § Commit Message](docs/PROJECT_WORKFLOW.md#commit-message)。

## 關鍵路徑

完整架構見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。常用入口：

| 用途 | 路徑 |
|------|------|
| IPC 前端入口 | `src/api/tauri.ts` |
| 應用狀態 | `src/app/useOverlayData.ts` |
| Tauri 命令 | `src-tauri/src/lib.rs` |
| 日誌監聽 | `src-tauri/src/watcher.rs`、`log_parser.rs` |
| Sprint / task | `docs/SPRINTS.md`、`docs/sprints/` |
| 型別 | `src/types.ts` |

## 開發命令

```pwsh
npm.cmd run format && npm.cmd run check:format && npm.cmd run check:encoding
npm.cmd run build
npm.cmd run tauri -- dev
cd src-tauri; cargo clippy -- -D warnings
```

Windows：**pwsh 7+** 與 **npm.cmd**。勿用 Windows PowerShell 5.1。
