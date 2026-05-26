# ad-hoc-013 三 app 全 component feature validation + 修復

> **文檔目的**：本文件定義 Sprint 8 中 ad-hoc-013 的 sweep + bug-fix scope、驗收方式與文檔同步要求。對 Overlay、BD Manager、Catalog Dev 三 app 的所有 UI component × feature 做一次手動 regression sweep，修復發現的所有 bug（無上限），剩餘未修 bug handoff Sprint 9（含 e2e 自動化 task）。
> **不負責**：不建立 e2e 自動化測試 infra（Q6=C 留給 Sprint 9 依本 task sweep 結果規劃覆蓋範圍）；不重新設計既有 component；不做新功能。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-013 三 app 全 component feature validation + 修復 |
| Parent item | — |
| Sprint | Sprint 8 |
| Status | Planned |
| Dependencies | I030-09、I030-08（軟依賴：建議兩者 Accept 後再開 Step 4，可先掃 pre-I030 component） |

## 需求

I030 系列觸碰了大量 UI（catalog locale、Settings、Build 顯示、UI chrome i18n、Build JSON 1.0），需做一次端對端的手動 sweep 確認三 app 所有 component 在所有 feature combination 下行為正確。發現的所有 bug 都要修，sprint 容量內全修為理想；若無法全修則 Conditional Accept + 把剩餘 bug list handoff Sprint 9。

## Scope

### (a) 手動 sweep（component × feature 矩陣）

對下列每個 component 列出 feature 軸並逐一執行，產出 sweep checklist（task doc Step 4 階段填完整矩陣，下方為起步骨架）：

**Overlay**：
- 區域卡（map / town / 預設）
- Build 顯示卡（Equipment / Skills / Transition / Area extraHints）
- Settings 面板（catalog locale 下拉、UI locale 下拉、其他現有設定）
- Hotkey / always-on-top / 透明度
- 區域 reminder / 自定 hint
- Dev mode 區域編輯（hint / rewards）

**BD Manager**：
- Build list / detail
- Build 編輯（含 extraHints area picker，依賴 catalog area locale）
- 新建 build / 刪除 / 匯入
- AI draft 工作流（若 sprint 8 不動可只做 smoke）
- Settings 面板（UI locale）

**Catalog Dev**：
- Areas section（label / locale 切換）
- 其他 catalog domain section
- DB import / export / diff（若 Sprint 7 流程穩定可只做 smoke）
- Settings 面板（UI locale）

Feature 軸建議至少含：runtime locale = zh-TW / zh-CN / en、catalog locale vs UI locale 不同組合、fallback 顯示、空資料 / 缺鍵情境、Build JSON 1.0 與 v2 並存。

### (b) 修復

- 修復 sweep 發現的所有 bug，**無上限**。
- I030-05 build 顯示 polish 若被 sweep 發現直接在本 ad-hoc 修（不另開 task）。
- 每個 bug fix 必須附 root cause + before/after 驗證；commit 訊息可批次 squash 但 task doc 必須列每個 bug。

### Handoff 規則

- Sprint 8 結束前若仍有未修 bug：Step 5 給 **Conditional Accept** + 剩餘 bug list（含 severity、reproduction、suggested owner）handoff Sprint 9。
- 若 sweep 完成但時間不夠寫 e2e：本 task 仍可 Accept（e2e infra 本來就不在 scope）。

Non-goals：

- 不建立 e2e 自動化測試框架（Tauri-driver / Playwright 等）— 屬 Sprint 9 候選 task。
- 不寫單元測試（本 task 是 manual regression sweep；單元測試需求屬另立 task）。
- 不重新設計既有 component（純 bug fix；架構級重構需另立 task）。
- 不擴 component feature（新功能屬其他 parent item）。

## 驗證方式

- 完成 sweep checklist（task doc 內以勾選表方式追蹤每 component × feature pass / fail / fixed）。
- 所有 sweep 發現 bug 在 task doc 列出（含修復 commit 連結或 handoff 標記）。
- `npm.cmd run build`、`npm.cmd run check:format`、`npm.cmd run check:encoding`、`cargo clippy -- -D warnings` 全綠。
- 三 app 對應 binary 啟動 smoke 通過。
- 若 Conditional Accept：剩餘 bug list 對應 Sprint 9 handoff entry 已建。

## 成功標準

- Sweep checklist 完成度 100%（每 component × feature 都有 status）。
- Sprint 容量內 bug 全修；未修者明確列入 handoff。
- Sprint 結束時三 app 對 I030-08 / I030-09 / I030-04 / I030-07 covered 行為符合預期。

## 需要同步哪些文檔

- `docs/SPRINTS.md`（status 更新、handoff 入帳）。
- 若 sweep 發現 USER_GUIDE / ARCHITECTURE 描述與實際行為不符，順手修。
- 若決定 Sprint 9 e2e infra 範圍，先把候選寫入 `docs/BRAINSTORM.md` 或 Planning Pool（Step 6 sprint summary 階段做）。

## Dependencies

- I030-09 Build JSON 1.0 runtime + migration（同 sprint，軟依賴：影響 Build 顯示 component sweep）。
- I030-08 UI chrome i18n（同 sprint，軟依賴：影響所有 UI chrome sweep）。
- 建議 Step 4 execution plan 在 I030-09 + I030-08 Accept 後啟動，pre-I030 component（hotkey、always-on-top 等）可平行先掃。

## 決策記錄

待 Step 4 execution plan 階段填入：

- Component × feature 矩陣完整版（含 sweep 順序、owner、預期工時）。
- Bug tracking 方式（task doc inline checklist vs 獨立 issue tracker）。
- Handoff 門檻（severity threshold：何種 bug 不接受 handoff？）。
- 是否要在 sweep 中順手記錄 e2e 自動化 candidate（給 Sprint 9 task 規劃用）。

## 成果

待 Step 4 / Step 5 回填。
