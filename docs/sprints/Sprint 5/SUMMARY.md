# Sprint 5 Summary

> **文檔目的**：本文件是 Sprint 5 的收尾摘要，保存 sprint outcome、完成／移出的 task、主要決策、文檔同步與驗證結果。  
> **不負責**：不作為未來 task 的唯一來源；下一步安排以 [SPRINTS.md](../../SPRINTS.md) 的 Task List 為準。

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 5 |
| Goal | Overlay 體驗热修（DPI／浮球／logging／Client.txt 選檔）+ **I032 AI build 入庫 v1**（對外 prompt + BD Manager draft 管道）。 |
| Status | Done |

## Outcome summary

Sprint 5 **交付可用的 AI → draft 入庫鏈路**，並收尾多項 Overlay UX 改进。

**已達成：**

- **I032 draft 管道（Decision A）**：三語 prompt + `draft-1` schema → BD Manager **Import**（`rfd`）→ `.drafts/` 持久化 → 列表／詳情／編輯。
- **Overlay 热修**：DPI／layout（ad-hoc-004）、浮球展開位置（ad-hoc-006）、全項目 logging（ad-hoc-007）、設定頁 Client.txt **瀏覽…**（ad-hoc-008）。

**刻意未交付（Deferred）：**

- **I032-03** 發布 gate（draft → published v3）— 待 schema v3 + **I030** locale。
- **ad-hoc-005** 遊戲前台 Alt 互動 — 開發机無法復現，等玩家 feedback。

**I032 parent** 仍為 **Started**（I032-03 未 Done）；玩家可「AI 產 JSON → Import → 編輯 draft」，**尚無一鍵發布至 `data/build/`**。

Sprint 5 無 in-progress task。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| ad-hoc-004 | `overlayWindowLayout/`、DPI、智能 resize 門控 | Accept `de098b0` |
| ad-hoc-006 | 浮球锚点 + work area clamp | Accept `ee64ae0` |
| ad-hoc-007 | `appLog` + `trace_app_log`、BD/Overlay 分 log | Accept `e5e8389` |
| I032-01 | draft-1、`BUILD_JSON_DRAFT`、三語 prompt、`check:build-draft-schema` | Accept `9951643` |
| I032-02 | Import、`.drafts/`、Draft 列表／編輯、`pick_and_import_build_json` | Accept `9951643` |
| ad-hoc-008 | Overlay 設定 **瀏覽…**、`file_dialog.rs` | Accept `9a58944` |

## Incomplete / moved / blocked tasks

| Task | 狀態 | 說明 |
|------|------|------|
| **I032-03** | **Deferred** | Sprint 5 不交付；依賴 schema v3、I030。Task doc: [I032-03](./I032-03-publish-gate.md) |
| **ad-hoc-005** | **Deferred** | 2026-05-22；待 F6／換鍵／Alt feedback。Task doc: [ad-hoc-005](./ad-hoc-005-alt-click-foreground.md) |

## Major decisions

- **I032 Decision A**：Sprint 5 只交付 **draft 管道**；發布留 I032-03。
- **draft-1**：鬆散初稿 schema；頂層 `language` = 攻略原文語言。
- **Import**：Rust `rfd` 原生選檔；draft 寫入 `.drafts/` 並移走來源檔。
- **ad-hoc-005**：無法復現即 defer，不阻塞主線。
- **logging**：三段式 target + agent 驗收讀 `logs/*.log`。

## Docs sync summary

已同步：`ARCHITECTURE.md`、`USER_GUIDE.md`、`BUILD_JSON.md`、`BUILD_JSON_DRAFT.md`、`CREATE_BUILD.md`、`docs/prompts/*`、`docs/README.md`、Sprint 5 task docs、`SPRINTS.md`；ad-hoc-007 期間同步 `PROJECT_WORKFLOW.md`。

## Verification summary

| 命令 | Sprint 5 |
|------|----------|
| `npm.cmd run check:encoding` | 各 task Accept 均通過 |
| `npm.cmd run build` | 通過 |
| `cargo clippy -- -D warnings` | I032 / ad-hoc-008 Rust 改動時通過 |
| `npm.cmd run check:build-draft-schema` | I032-01 起可用（dev/CI） |
| 手動 | Import → 重啟 BD Manager 仍見 draft；Overlay 瀏覽… → 儲存 → watcher 重啟 |

## Next sprint handoff

| Task | 說明 |
|------|------|
| **I032-03** | draft → published；**Blocked**：schema v3 + **I030-01** |
| **ad-hoc-005** | 待玩家 feedback 後再 Step 4 |
| **I030-01** | 全鏈路 locale 架構 — 解鎖 I032-03 與多語 |
| **I004-01** | `passives[]` v1 schema — 無硬依賴，可作 foundation 候選 |
| **I027-01** / **I029-01** | Catalog dev / poe2db 流水線 — Planning Pool 候選 |

建議 Step 3 主軸：**I030 locale 定案 + I032-03 發布**，或 **I004 天賦 foundation**；ad-hoc-005 隨 feedback 再開。

## SPRINTS.md status and ordering writeback

- **Current Sprint** → 無（待 Step 3 planning）
- **Last completed sprint** → Sprint 5（本 summary）
- **Current Snapshot**：In-progress —；Deferred — ad-hoc-005、I032-03；Active parent — **I032 Started**
- **Above The Line**：I032 Started → 其餘 Unscheduled／Deferred／Done 順序不變
- **Task List**：I032-03 Deferred → I032-01/02 Done → ad-hoc-005 Deferred → ad-hoc-008/004/006/007 Done（同 parent／sprint 分組）

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | 兩階段 Accept + log 驗收對 I032/ad-hoc-008 運轉正常 | No action | — |
| Project structure | `file_dialog.rs` 共用 rfd；BD Manager / Overlay 分 exe 清晰 | No action | — |
| Docs architecture | `check:build-draft-schema` 已在 package.json | Minor cleanup | README 開發命令可補一行 |
| Product | draft 尚不能一鍵發布 | Minor cleanup | USER_GUIDE 可明示「發布待 I032-03」 |
| I032-03 + I030 | 發布與多語強耦合 | Needs brainstorm/review | Step 3 sprint planning |

## Process notes

Sprint 5 **實質完成** planned deliverables（含 2 Deferred）。下一輪 planning 建議先定：**I030 + I032-03 發布** vs **I004 passives foundation** 哪條為主軸；ad-hoc-005 不阻塞排程。
