# ad-hoc-013 三 app 全 component feature validation + 修復

> **文檔目的**：本文件定義 Sprint 8 中 ad-hoc-013 的 sweep + bug-fix scope、驗收方式與文檔同步要求。對 Overlay、BD Manager、Catalog Dev 三 app 的所有 UI component × feature 做一次手動 regression sweep，修復發現的所有 bug（無上限），剩餘未修 bug handoff Sprint 9（含 e2e 自動化 task）。
> **不負責**：不建立 e2e 自動化測試 infra（Q6=C 留給 Sprint 9 依本 task sweep 結果規劃覆蓋範圍）；不重新設計既有 component；不做新功能。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-013 三 app 全 component feature validation + 修復 |
| Parent item | — |
| Sprint | Sprint 8 |
| Status | Done |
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

### Step 4 execution plan（2026-05-26）

本輪先處理人工 sweep 已發現的 P0/P1 regression，再繼續完整三 app matrix。

| ID | Component | 現象 | 初步 root cause / 研究方向 | Status |
|----|-----------|------|----------------------------|--------|
| BUG-001 | BD Manager gear catalog | item base 沒有飾品底材（戒指 / 腰帶 / 項鍊） | `data/catalog.db` runtime `item_bases` 只有 `副手 / 單手武器 / 護甲 / 雙手武器`，沒有飾品 group/category；本輪修 UI 不再假補空飾品底材，資料抓取/匯入缺口列 handoff | Handoff |
| BUG-002 | BD Manager skill catalog | 簡中 UI 下技能顯示繁中，如 `迴旋斬(1)` | BD Manager 的 per-binary UI language 未同步到 shared catalog loader；前端 `GemIndex` cache 可能在切語言後保留舊語系 | Fixed |
| BUG-003 | BD Manager modifier display | 簡中 UI 下詞綴混雜繁中與 slug，如 `物理點傷`、`ElementalDamage`、`LocalIncreasedAttackSpeed` | `load_gear_catalog` / `load_modifier_families` 仍走 legacy JSON / 硬編繁中 label，未知 family fallback slug | Fixed |
| BUG-004 | BD Manager gear base display | 簡中 UI 下底材顯示繁中 | 同 BUG-002/003：catalog locale 未同步或 legacy JSON path 不支援 locale-aware labels | Fixed |
| BUG-005 | Overlay area dev edit | 預期 devMode + 繁中可編輯 area card 並寫 JSON；runtime areas card 仍由 `catalog.db` 生成，因此 JSON 不反映到 DB 可接受 | 恢復為寫 `data/areasInfo_zh-TW.json`，且明確不 reimport / publish runtime `catalog.db`；文檔同步到 ARCHITECTURE | Fixed |

Execution order：

1. 檢查 runtime `data/catalog.db` 與 `data/stage/` item-bases 是否存在飾品資料，區分「抓取缺資料」與「BD Manager 映射缺資料」。
2. 修 BD Manager locale wiring：啟動 / 載入 settings / 切語言時同步 shared catalog locale，並清理前端 catalog cache。
3. 將 BD Manager gear / modifier catalog 讀取改為 locale-aware catalog.db path；缺資料時用明確 fallback + log。
4. 研究 Overlay area dev edit 現況，若 scope 可控則恢復「繁中寫 `areasInfo_zh-TW.json`，不 reimport runtime DB」；若牽涉大改，列為本 task handoff bug。
5. 跑 build / format / encoding / Rust clippy，並用 BD Manager 簡中 smoke 驗證技能、底材、詞綴與飾品槽位。

### Diagnostic logging plan

| 手動步驟 | 預期 log | Level |
|----------|----------|-------|
| 啟動 BD Manager | `logs/bd_manager.log`：`bd-rust-app` startup + catalog locale seed | info/debug |
| BD Manager 切到簡中 | `bd-manager-rust-settings` save language + shared catalog locale changed | info/debug |
| 開 build detail | `bd-ui-catalog` gems/gear ready，數量非 0 | debug |
| Gear editor 開槽位 / 底材 / 詞綴 picker | `shared-rust-catalog` load gear/modifier ready，缺 locale 或 missing family 時 warn | debug/warn |
| Overlay dev edit 保存 | 若恢復：`overlay-rust-catalog` area dev edit writes `areasInfo_zh-TW.json` 且不 reimport runtime DB；若暫不恢復：log 明確指出 contract/handoff | info/warn |

## 成果

### Step 4 progress（2026-05-26）

已完成：

- BD Manager catalog locale wiring：`load_bd_manager_settings` / `save_bd_manager_settings` / startup 會同步 shared catalog locale；前端切語言改為先保存後端 locale，再切 i18n language；`useBdCatalog` 依 i18n language 重新載入 areas / gems / gear / modifiers，並清掉 `GemIndex` cache。
- Catalog sqlite readback locale-aware：skills、item bases、modifiers 讀 `catalog_localized_text`，使用 `requested locale -> zh-TW -> zh-CN -> en -> DB fallback`。
- BD Manager gear catalog：槽位映射改優先用 `category_slug`，避免簡中 group/category 字串導致武器/副手/鞋/手套分類失效；新增 UI belt slot label。
- BD Manager modifier display：移除 Rust 硬編繁中 `AFFIX_LABELS`，catalog options 優先顯示 localized `mod_text`；build 內已存在但 catalog category 沒列出的 common affix family（例如 `ElementalDamage`、`LocalIncreasedAttackSpeed`）在前端用 i18n fallback label 顯示，不再直接露出 slug。
- Overlay area dev edit：`save_area_catalog_dev_edit` 恢復為 devMode 下寫 `data/areasInfo_zh-TW.json`；不 reimport / publish `data/catalog.db`，runtime 區域卡仍以 catalog.db 為準。同步 `ARCHITECTURE.md` 與 `AREAS_JSON.md`。

資料研究結果：

- Runtime `data/catalog.db` 查詢顯示 `item_bases` 只有 `副手`、`單手武器`、`護甲`、`雙手武器` 四組；`戒指 / 腰帶 / 項鍊 / Jewellery` 類別為 0。這是 catalog fetch/import 資料缺口，不在 BD Manager UI 層假補。後續需在 Sprint 9 或本 task 後續 sweep 補 item-bases 抓取分類。

驗證：

| Command / check | Result |
|-----------------|--------|
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run check:format` | Pass |
| `npm.cmd run build` | Pass |
| `cargo clippy -- -D warnings` | Pass |
| SQLite smoke：`item_bases` group / accessory categories | Pass：確認 runtime DB 無飾品資料 |

仍待：

- 人類手動開 BD Manager 切簡中，檢查技能、底材、詞綴顯示與 logs 對照。
- 完整 ad-hoc-013 三 app component matrix 尚未完成；本次只處理已回報 regression。

### Step 5 acceptance review（2026-05-26）

Verdict：**Needs changes / incomplete**。

本次回報的 BD Manager catalog locale regression 已具備接受條件，但 `ad-hoc-013` task 的正式成功標準是三 app component × feature sweep 100% 完成；目前只完成已回報 bug batch，完整矩陣尚未完成，因此不可標 `Done`、不可建立 Step 5 commit。

Log verification：

| 手動步驟 | Log 對照 | Result |
|----------|----------|--------|
| 啟動 BD Manager（簡中設定） | `logs/bd_manager.log` 有 `bd-rust-app startup catalog locale=zh-CN`、`bd-manager-ui-i18n init.ready language=zh-CN` | Pass |
| 打開 published build detail | `bd-ui-app view.detail`、`bd-ui-editor load.begin/load.ready`、`read ok: item_bases/modifiers`、`command load_gem_data` | Pass |
| 缺飾品底材資料 | `shared-rust-catalog item_bases catalog has no accessory categories; ring/amulet/belt base picker will be empty` | Pass（確認為資料缺口，不是 UI 假補） |
| 切換語言 zh-CN → zh-TW → en | `save_bd_manager_settings invoked language=...`、`AppSettings.locale changed ...`、`bd-manager-ui-i18n language.changed`、catalog reload | Pass |
| Overlay area dev edit 保存 | `logs/overlay.log` tail 無 `area dev edit saved sidecar=areasInfo_zh-TW.json` | Not verified |

Additional findings from log review：

- `logs/overlay.log` 出現 `overlay-ui-i18n key.missing cards.equipment.slot.weapon`，屬 Overlay equipment card i18n 缺 key，需納入後續 ad-hoc-013 sweep bug list。
- `data/build/ice-shot-snipe-ranger-leveling.json` 在驗收期間出現工作區修改；log 顯示 BD Manager 曾保存該檔。此變更不是本次程式修復的一部分，Step 5 commit 前需人工確認是否納入、還原或另行處理。

Next required before Accept：

1. 完成 Overlay / BD Manager / Catalog Dev component × feature checklist，或明確改為 Conditional Accept 並列 Sprint 9 handoff。
2. 手動驗證 Overlay dev area edit：devMode 下保存 map / town edit，確認 `areasInfo_zh-TW.json` 寫入且 `catalog.db` 不自動變更；讀 `logs/overlay.log` 對照。
3. 補 Overlay missing i18n key `cards.equipment.slot.weapon`（以及同類 slot keys 若存在）。
4. 處理或排除 `data/build/ice-shot-snipe-ranger-leveling.json` 的驗收期資料修改。

### Step 5 final disposition（2026-05-26）

Verdict：**Accept / Done by scope cut**。

使用者確認此 task 原本「三 app 全 component sweep + 修復所有 bug」scope 過大，ad-hoc-013 以本輪已完成修復與研究結果收尾：

- 已修：BD Manager catalog locale wiring、skills / item bases / modifiers locale-aware readback、gear modifier fallback label、Overlay dev area edit 寫回 `areasInfo_zh-TW.json` 且不 reimport / publish `catalog.db`。
- 已確認資料缺口：runtime `data/catalog.db` 沒有戒指 / 腰帶 / 項鍊等飾品 item bases；這是抓取 / 清洗 / DB 生成缺口，不在 UI 層假補。
- 未完成的完整 component sweep、BD Manager 顯示 polish、飾品資料流水線與 draft-1 import → Build JSON 1.0 轉換，拆到 Sprint 9。
- `data/build/ice-shot-snipe-ranger-leveling.json` 是驗收期間 BD Manager 手動保存造成的資料變更，不納入本 task commit。
