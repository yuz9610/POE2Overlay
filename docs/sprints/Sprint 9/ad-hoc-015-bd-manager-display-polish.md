# ad-hoc-015 BD Manager 顯示優化

> **文檔目的**：本文件定義 Sprint 9 對 BD Manager 顯示層的多語、fallback、slot / affix polish scope。  
> **不負責**：不補抓取資料本身（見 ad-hoc-014）；不改 draft import workflow（見 I032-04）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-015 BD Manager 顯示優化 |
| Parent item | — |
| Sprint | Sprint 9 |
| Status | Planned |
| Dependencies | ad-hoc-013 |

## 需求

ad-hoc-013 修掉簡中技能 / 底材 / 詞綴顯示的主要 regression，但仍留下更完整的 BD Manager 顯示 polish：raw slug fallback、缺 key、槽位命名一致性、空資料狀態、三語視覺掃描。

## Scope

- 完整掃 BD Manager build list / detail / edit forms 在 zh-TW / zh-CN / en 下的顯示。
- 修 raw slug fallback：例如 modifier family、base category、slot name、catalog lookup failed ref 的使用者可讀 label。
- 檢查 gear slot labels：weapon、offhand、helmet、body、gloves、boots、ring、amulet、belt 等三語 key 是否齊全。
- 修空資料狀態：飾品資料還沒入庫時，picker 應有清楚但不吵的 empty state；資料入庫後正常顯示。
- 檢查保存後 reload 是否保留可讀 label，不把 catalog id / slug 直接露出到主要 UI。

## 驗證方式

- 手動 smoke：zh-TW / zh-CN / en 切換後 build detail、gear edit、skill edit、extraHints area picker 顯示合理。
- logs 不再出現已知 missing i18n key（包含 ad-hoc-013 發現的 `cards.equipment.slot.weapon` 同類問題）。
- 保存一份 build 後 reload，顯示不退回 raw slug。
- `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build` Pass；如改 Rust，`cargo clippy -- -D warnings` Pass。

## 成功標準

- BD Manager 三語顯示無明顯繁簡混雜、英文 slug 直露或 missing key。
- 無資料與 lookup failed 狀態可理解，且不阻塞手動修正。
- ad-hoc-014 完成後，飾品 slot 直接受益；若 ad-hoc-014 尚未完成，empty state 行為也可驗收。

## 需要同步哪些文檔

- `docs/SPRINTS.md` task status。
- 如 UI behavior 對玩家可見，更新 `docs/USER_GUIDE.md`。
- 如 catalog fallback contract 改變，更新 `docs/ARCHITECTURE.md`。

## Dependencies

- ad-hoc-013 已修主要 locale wiring，提供本 task 的基礎。
- ad-hoc-014 會提供飾品底材資料；本 task 可先做其他顯示 polish。

## 決策記錄

待 Step 4 execution plan。

## 成果

待 Step 4 / Step 5 回填。
