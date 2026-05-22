# Sprint 3 Summary

> **文檔目的**：本文件是 Sprint 3 的收尾摘要，保存 sprint outcome、完成／移出的 task、主要決策、文檔同步與驗證結果。  
> **不負責**：不作為未來 task 的唯一來源；下一步安排以 [SPRINTS.md](../../SPRINTS.md) 的 Task List 為準。

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 3 |
| Goal | 首次啟動與最小化使用體驗（onboarding、浮球換區 hint），BD Manager 推進到可瀏覽 build 列表；並插入 Overlay 體驗 ad-hoc 熱修。 |
| Status | Done |

## Outcome summary

Sprint 3 已完成。新玩家可透過 **13 步 walkthrough**（僅首次無 `settings.json` 或設定頁重播）完成最小設定；**浮球模式**換區提示已對齊完整 overlay（hint、BD extraHint、**rewards**），含四向 placement 與 Alt 交互。**BD Manager** 可列出 `data/build/` 縮略（排除 onboarding sample）。三條 **ad-hoc** 改善裝備卡持久化、詞綴換行與浮球 rewards。

Step 6 審查 commit 後修正殘留：**Dev 模式不再每次啟動 walkthrough**（程式與 USER_GUIDE 已對齊）；**頂欄 × 退出進程**（非 tray 最小化）已在 I026 落地並補充文檔。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I026-01 首次啟動引導 | 13 步旁注、onboarding-sample BD、視窗還原、設定重播；× 退出／─ 浮球 | build、clippy、encoding；portable 換機 |
| I009-01 浮球換區 hint | compact toast、settings、placement、Alt 交互、compact session 持久化 | build、clippy、encoding；手動 Accept |
| I002-03 BD 列表界面 | BuildListView；排除 onboarding-sample.json | build、encoding；手動列表 |
| ad-hoc-001 裝備槽展開持久化 | localStorage 按 **profile 名** 分桶 | build、encoding；Accept |
| ad-hoc-002 詞綴 `/` 邊界換行 | affix-unit + flex wrap | build、encoding；Accept |
| ad-hoc-003 浮球含 rewards | `displayableRewards`；walkthrough sample 未改 | build、encoding；Accept |

## Incomplete / moved / blocked tasks

無 Sprint 3 task 未完成。

## Major decisions

- Walkthrough 觸發：**僅** `settingsFileMissing` 或設定頁 `walkthroughReplay`；**不含** Dev 模式每次啟動（Step 6 移除程式殘留）。
- 完成引導：寫入 `settings.json`；**無** `onboardingCompleted` 欄位。
- 頂欄 **×** → `quit_application` 退出進程；**─** → 浮球 compact；tray 僅選單顯示／退出。
- 浮球 toast：BD extraHint 有 BD 即顯示；rewards 與 overlay 區域卡一致（ad-hoc-003）；walkthrough 示範 toast **不**含 rewards。
- ad-hoc-001：gear 展開按 **profile 名** 分桶（非 `build.id`）。
- I002-03：列表排除 `onboarding-sample.json`；外部改檔刷新留後續。

## Docs sync summary

已同步：

- `docs/ARCHITECTURE.md`
- `docs/USER_GUIDE.md`
- `docs/BRAINSTORM.md`（I026、I009 標 Done 與交付摘要）
- `docs/sprints/README.md`
- Sprint 3 全部 task docs

`BUILD_JSON.md` 未改 schema。

## Verification summary

各 task 普遍涵蓋 `npm.cmd run check:encoding`、`npm.cmd run build`；I026 / I009 另跑 `cargo clippy -- -D warnings`。Step 6 寫回後再跑 `check:encoding`。

## Next sprint handoff

| Task | 說明 |
|------|------|
| **I002-04** | BD 詳情與就地編輯；I002-03 已解鎖；延續 BD Manager 主線 |
| **I013-01** | 資料驗證腳本；無硬依賴；解鎖 I011 / I012 / I004-05 |
| **I004-01** | passives v1 schema；可選 foundation |

Blocked：`I002-05`（等 I002-04）；I011 / I012 多數等 I013-01。

## SPRINTS.md status and ordering writeback

- **Current Sprint** → 無
- **Last completed sprint** → Sprint 3（本 summary）
- **Current Snapshot**：In-progress —；Active parent **I002**（I002-04 待排）
- **Above The Line**：I002 Started → I013/I004/I011/I012 Unscheduled → I026/I001/I008/I010/I009 Done
- **Task List**：同上 parent 順序；Sprint 3 tasks 均 Done；ad-hoc-001～003 列於 I009-01 之後

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | Step 4/5 與 ad-hoc 插入可行 | No action | — |
| Project structure | `src-bd-manager/` 與 overlay 分離清楚 | No action | — |
| Docs architecture | I026 commit message 曾寫 `onboardingCompleted` 但實作從未加入；已以 task doc / summary 澄清 | Minor cleanup | 已完成 Step 6 文檔修正 |
| Agent entrypoints | 無新問題 | No action | — |
| Sprint 3 commits | `App.tsx` 仍含 `settings.devMode \|\|` walkthrough 觸發殘留 | Minor cleanup | Step 6 已移除 |
| Player docs | USER_GUIDE 曾寫 Dev 每次 walkthrough | Minor cleanup | Step 6 已修正 |

## Process notes

Sprint 3 中途插入 ad-hoc task 有效；執行期修訂（profile 分桶、不改 walkthrough sample）均有 task doc 決策記錄。Step 6 commit 審查建議：Accept commit message 若與最終產品語意不符，以 task doc + SUMMARY 為準，不必 amend 舊 commit。
