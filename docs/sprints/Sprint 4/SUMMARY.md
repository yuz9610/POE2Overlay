# Sprint 4 Summary

> **文檔目的**：本文件是 Sprint 4 的收尾摘要，保存 sprint outcome、完成／移出的 task、主要決策、文檔同步與驗證結果。  
> **不負責**：不作為未來 task 的唯一來源；下一步安排以 [SPRINTS.md](../../SPRINTS.md) 的 Task List 為準。

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 4 |
| Goal | 讓 BD Manager 從「只讀列表」推進到 **結構化詳情編輯**（catalog.db 聯動），並補齊載入／儲存錯誤 UX；原計畫的資料驗證命令（I013-01）因 `data/` 遷 DB 方向 **Deferred**。 |
| Status | Done |

## Outcome summary

Sprint 4 **達成 BD 管理主線（I002）全部 task**。**PoE2 BD Manager** 現已具備：列表 → 詳情結構化編輯 → `save_build_info` 寫回；stages 分頁內技能／裝備主從編輯；catalog 聯動（areas、gear、gem）；完整 load/save/`diskUpdated` 錯誤 UX（I002-01 taxonomy）。

**I013-01** 未實作，標為 **Deferred**：多數 `data/` 內容預計遷移至 DB，全資料夾 `check:data` 投資報酬低；build 維護沿用既有 **`npm run check:build-schema`**。

Sprint 4 無 in-progress task；**I002 parent item → Done**。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I002-04 BD 詳情與就地編輯 | `save_build_info` IPC；schema v2 stage gear；`BuildDetailView` + catalog；技能／裝備 UI | `check:encoding`、`build`、clippy；Accept `c959f5c` |
| I002-05 BD 載入與儲存錯誤狀態 | BD Manager `build_watcher`；`diskUpdated` banner；load-failed 面板；save 重試；`build-files-changed` 列表刷新 | 同上；Accept `3f5270c` |

## Incomplete / moved / blocked tasks

| Task | 狀態 | 說明 |
|------|------|------|
| **I013-01** | **Deferred** | 2026-05-22 決策：`data/` 遷 DB 後再定驗證範圍；現用 `check:build-schema`。Commit `1dad6a0`。 |

無其他 Sprint 4 task 未完成。

## Major decisions

- **Build schema v2**：裝備在 `stages[].gear`；`gearSameAsPrevious`；根層 `gear[]` 移除；既有 build JSON 已遷移。
- **BD Manager UI**：skills/gear 在同一 stage 分頁內主從編輯（非獨立頂層 section）；stage 級屬性需求彙總。
- **錯誤 UX（I002-05）**：外部改檔 + 未存編輯 → warn + 重新載入／保留；無未存 → 自動同步；自存 debounce 抑制誤報。
- **I013-01 Deferred**：不做 `check:data`；I011/I012/I004-05 對驗證腳本的依賴暫緩，待 DB 路徑明確後再 review。

## Docs sync summary

已同步（I002-04 / I002-05 / I013 defer）：

- `docs/ARCHITECTURE.md`
- `docs/USER_GUIDE.md`
- `docs/BUILD_JSON.md`、`docs/CREATE_BUILD.md`
- Sprint 4 task docs、`docs/SPRINTS.md`、`docs/sprints/README.md`
- `docs/BRAINSTORM.md`（I002 Done、I013 Deferred 摘要）

## Verification summary

| 命令 | Sprint 4 |
|------|----------|
| `npm.cmd run check:encoding` | I002-04/05 Accept 均通過 |
| `npm.cmd run build` | 通過 |
| `cargo clippy -- -D warnings` | I002-04 Rust 改動時通過 |
| `npm.cmd run check:build-schema` | 既有腳本；I013 defer 後作為 build 維護入口 |

## Next sprint handoff

| Task | 說明 |
|------|------|
| **I004-01** | `passives[]` v1 schema；無硬依賴；可作下一 sprint foundation 候選 |
| **I011-01** | 區域資料補全切分；原依賴 I013-01 → **待 DB／驗證策略 review** |
| **I012-01** | 更多 BD 候選清單；同上 |
| **I013-01** | Deferred；DB 遷移路徑定案後再 brainstorm/review |

**Blocked 更新**：I011/I012 多數 task 的 waiting 從「I013-01」改為「I013-01 Deferred 或 DB 遷移後重定驗證」。

下一 sprint 主軸需 Step 3 **sprint planning** 選定（例如 I004 天賦 foundation，或資料／DB 遷移 spike）。

## SPRINTS.md status and ordering writeback

- **Current Sprint** → 無（見 Planning Pool）
- **Last completed sprint** → Sprint 4（本 summary）
- **Current Snapshot**：In-progress —；Active parent items —
- **Above The Line**：I004 / I011 / I012 Unscheduled → I013 Deferred → I002 Done → I026/I001/I008/I010/I009 Done
- **Task List**：同上 parent 順序；I002-01～I002-05 Done；I013-01 Deferred

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | I002-04/05 兩階段 Accept + defer 文檔 commit 流程正常 | No action | — |
| Project structure | `src-bd-manager/` 與 Overlay 分離清楚；BD Manager 自有 `build_watcher` | No action | — |
| Docs architecture | `check:build-schema` 未在 README/ARCHITECTURE  prominently 文檔化 | Minor cleanup | 可於 README 開發命令加一行 |
| Agent entrypoints | 無新問題 | No action | — |
| Data strategy | `data/` → DB 與 I013 defer 一致；I011/I012 blocked 理由已 handoff 更新 | Needs brainstorm/review | DB 遷移範圍與驗證邊界 — 下輪 planning |

## Process notes

Sprint 4 中途 defer I013 合理；I002 主線未受影響。Sprint 4 **實質完成**（I002 Done）。下一輪 planning 建議先定：**DB 遷移 vs I004 passives** 哪條為主軸。
