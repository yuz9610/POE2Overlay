# Sprint 8 Summary

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 8 |
| Goal | 收尾 I030 全鏈路多語言：完成 Build JSON 1.0 runtime + migration、三 app UI chrome i18n baseline，並用 ad-hoc-013 修復驗收中發現的 BD Manager catalog locale regression 與 Overlay area dev edit contract。 |
| Status | Done |

## Outcome summary

- Build JSON runtime 切到 1.0 schema：Rust / TS 型別、`areaRef` catalog 解析、內建 build migration、BD Manager 1.0-only 編輯路徑落地。
- 三 app UI chrome i18n baseline 完成：Overlay / BD Manager / Catalog Dev 都有 zh-TW / zh-CN / en resources 與每 binary 獨立 settings。
- ad-hoc-013 修復 BD Manager 簡中 catalog 顯示問題：skills、item bases、modifiers 改為 locale-aware catalog.db readback，切換語言會刷新前端 catalog cache。
- Overlay area dev edit contract 恢復：繁中 dev edit 寫 `data/areasInfo_zh-TW.json`，runtime 區域卡仍由 `catalog.db` 生成，不自動 reimport / publish。
- 飾品底材缺失確認為資料流水線缺口：runtime `catalog.db` 沒有戒指 / 腰帶 / 項鍊 item bases，拆到 Sprint 9。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I030-09 | Build JSON 1.0 runtime + migration；`gemRefs` / `baseRefs` / `areaRef` / `mainSkillRefs` 路徑落地，內建 build 離線轉 1.0。 | Accept 2026-05-26；`npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build`、`cargo clippy -- -D warnings` Pass。 |
| I030-08 | 三 app UI chrome i18n baseline；每 binary 獨立 settings 檔與 language dropdown。 | Accept 2026-05-26；format / encoding / build Pass，手動 smoke 覆蓋三 app 語言切換。 |
| ad-hoc-013 | Scope cut Accept：修 BD Manager catalog locale / gear catalog regression，恢復 Overlay area dev edit sidecar write；剩餘大 scope 拆 Sprint 9。 | Accept 2026-05-26 by scope cut；`npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build`、`cargo clippy -- -D warnings` Pass；logs 確認 BD Manager zh-CN locale reload 與 accessory missing data warning。 |

## Incomplete / moved / blocked tasks

- ad-hoc-013 原本的「三 app 全 component × feature sweep 100%」scope 過大，未完成的完整 sweep 不再保留為單一大 task。
- 飾品 item bases 抓取 / 清洗 / 生成 DB moved to `ad-hoc-014`。
- BD Manager 顯示 polish moved to `ad-hoc-015`。
- draft-1 AI JSON import 後 catalog-assisted 轉 Build JSON 1.0 moved to `I032-04`。
- `data/build/ice-shot-snipe-ranger-leveling.json` 是驗收期間 BD Manager 手動保存造成的未提交變更，不屬 Sprint 8 accept commit。

## Major decisions

- BD Manager UI language 需要同步 shared catalog locale；catalog data 顯示不可只依前端 i18n language cache。
- Skills、item bases、modifiers readback 走 `catalog_localized_text`，fallback 鏈為 requested locale → zh-TW → zh-CN → en → DB fallback。
- BD Manager 不假補飾品底材；若 runtime DB 沒有 ring / belt / amulet，UI 保持空結果並透過 log 警告。
- Overlay dev area edit 寫 JSON sidecar 是 dev authoring 行為；runtime overlay 不讀 sidecar 生成區域卡，`catalog.db` 仍是 runtime source。

## Docs sync summary

- 更新 `docs/SPRINTS.md`：Sprint 8 完成、Sprint 9 開局、Task List handoff。
- 更新 `docs/ARCHITECTURE.md` 與 `docs/AREAS_JSON.md`：Overlay area dev edit sidecar write contract。
- 更新 `docs/sprints/Sprint 8/ad-hoc-013-component-feature-validation.md`：execution plan、成果、accept by scope cut。
- 新增 Sprint 9 task docs：`ad-hoc-014`、`ad-hoc-015`、`I032-04`。

## Verification summary

- `npm.cmd run check:encoding` Pass。
- `npm.cmd run check:format` Pass。
- `npm.cmd run build` Pass。
- `cargo clippy -- -D warnings` Pass。
- Manual / log review：BD Manager zh-CN startup、settings save、catalog locale reload、item_bases / modifiers / gems reload Pass；accessory missing data warning confirms pipeline gap.
- Overlay area dev edit write was code-restored and documented, but not fully manual-log verified before scope cut.

## Next sprint handoff

- `ad-hoc-014`：飾品 item bases 抓取、清洗、生成 DB。
- `ad-hoc-015`：BD Manager 顯示優化，含簡中 / 繁中 / 英文顯示 polish、missing i18n key、raw slug fallback。
- `I032-04`：BD Manager import draft-1 AI JSON，catalog-assisted conversion to Build JSON 1.0，標記需手動處理的點並保存 1.0 schema。

## SPRINTS.md status and ordering writeback

- `Current Sprint` → Sprint 9。
- `Last completed sprint` → Sprint 8 summary。
- `In-progress tasks` → `—`。
- `Active parent items` → I027（Started）、I032（Started）；I030 core scope Done，I030-05 保留 Deferred。
- Task List：I030-08 / I030-09 / ad-hoc-013 Done；新增 Sprint 9 的 `ad-hoc-014`、`ad-hoc-015`、`I032-04` Planned。
- Sprint History：Sprint 8 moved to history and linked to this summary.

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | ad-hoc-013 暴露「全 component sweep + 修所有 bug」scope 過大，容易變成無界 task。 | Minor cleanup | Sprint 9 改拆成資料流水線、顯示 polish、draft import conversion 三個可驗收 task。 |
| Project structure | catalog.db runtime 缺飾品 item bases；目前沒有 item-bases fetch / clean staging 產物可追。 | Needs brainstorm/review | 已排 `ad-hoc-014`。 |
| Docs architecture | Overlay area dev edit JSON sidecar vs runtime catalog.db source 需明確化。 | Minor cleanup | 已同步 `ARCHITECTURE.md` / `AREAS_JSON.md`。 |
| Agent entrypoints | 無新 workflow 入口規則需要同步。 | No action | 無。 |

## Process notes

Sprint 8 把 I030 主要技術債收完，但 ad-hoc-013 證明 regression sweep 不適合無上限打包。後續 sprint 應把「資料缺口」、「顯示 polish」、「匯入 / 轉換 workflow」拆成可獨立驗收的 task，避免同一張 task 同時背資料、UI、migration 和手動測試矩陣。
