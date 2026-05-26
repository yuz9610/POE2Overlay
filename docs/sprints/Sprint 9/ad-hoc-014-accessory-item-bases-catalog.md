# ad-hoc-014 飾品 item bases 抓取、清洗、生成 DB

> **文檔目的**：本文件定義 Sprint 9 對戒指、腰帶、項鍊等飾品底材的 catalog pipeline 補齊 scope。  
> **不負責**：不重做 BD Manager 顯示 polish（見 ad-hoc-015）；不改 Build JSON 1.0 schema；不直接手改 runtime `data/catalog.db` 當作正式解法。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-014 飾品 item bases 抓取、清洗、生成 DB |
| Parent item | — (catalog pipeline) |
| Sprint | Sprint 9 |
| Status | Planned |
| Dependencies | I029-01、I029-02、I029-04、ad-hoc-013 |

## 需求

ad-hoc-013 驗證時確認 runtime `data/catalog.db` 的 `item_bases` 沒有戒指、腰帶、項鍊等飾品分類，導致 BD Manager 對相關 slot 無可選 base。Sprint 9 需要從抓取、清洗到候選 DB 生成補齊飾品底材資料，並可透過 Catalog Dev / BD Manager 驗證。

## Scope

- 研究 poe2db item base 來源中飾品頁面 / 分類是否被 discover / fetch 排除。
- 補 item-bases fetch 範圍，至少包含 rings、belts、amulets；若 poe2db 使用不同分類名，記錄對應 stable category。
- 補清洗與 validation summary，確保飾品進入 staging cleaned records。
- 生成 candidate `catalog.db`，確認 `item_bases` 與 `catalog_localized_text` 有 zh-TW / zh-CN / en。
- 發布 runtime DB 前產出 diff / summary；正式 replace 仍走既有 publish flow。

## 驗證方式

- `data/stage/fetch/` 與 cleaned output 可看到飾品 item bases。
- candidate `catalog.db` 查詢到 ring / belt / amulet 類別與三語 localized text。
- BD Manager gear base picker 在戒指、腰帶、項鍊 slot 顯示資料，不再只出現 missing accessory warning。
- `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build` Pass；如改 Rust pipeline，`cargo clippy -- -D warnings` Pass。

## 成功標準

- Runtime 或 candidate `catalog.db` 具備可驗收的飾品底材資料。
- 缺資料 root cause 已記錄在 task doc，包含來源頁面 / pipeline 階段 / 修復方式。
- 不用 UI 假資料補 slot。

## 需要同步哪些文檔

- `docs/SPRINTS.md` task status。
- 若新增或改變 catalog pipeline 命令，更新 `docs/ARCHITECTURE.md` 或既有 pipeline 文檔 SOT。
- 若 item-bases schema / category mapping 有新規則，更新對應 task doc 與 Catalog Dev 說明。

## Dependencies

- I029 pipeline 基礎 task 已 Done。
- ad-hoc-013 已確認缺口並留下 warning 行為。

## 決策記錄

待 Step 4 execution plan。

## 成果

待 Step 4 / Step 5 回填。
