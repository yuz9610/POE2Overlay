# I030-08 UI chrome i18n

> **文檔目的**：本文件定義 Sprint 8 中 I030-08 的 task scope、驗收方式與文檔同步要求。為三 app 固定 UI 文案（chrome）建立 i18n framework 與 zh-TW / zh-CN / en 三語 baseline；每 binary 配獨立 UI locale 控制，與 I030-04 的 catalog locale 不共用。
> **不負責**：不承載 catalog / build domain data 的本地化（仍由 shared locale resolver 處理）；不重做 catalog area / gear / build 翻譯內容；不做 OS locale 自動偵測。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-08 UI chrome i18n（三 app 三 locale baseline，每 binary 獨立 UI locale） |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 8 |
| Status | Planned |
| Dependencies | I030-01（locale context / resolver） |

## 需求

Overlay、BD Manager、Catalog Dev 的 UI chrome（按鈕、菜單、Settings label、提示訊息、空狀態文案等）目前多為硬寫繁體中文，無法切英文 / 簡中。本 task 引入前端 i18n framework，把 UI chrome strings 抽成 translation keys，並提供 zh-TW、zh-CN、en 三語 baseline；同時為每 binary 加上獨立的 UI locale 控制（與 I030-04 的 catalog data locale 分離）。

## Scope

- 選定前端 i18n framework（推薦 `react-i18next`；候選與否 Step 4 plan 階段定）；確認與 Vite 6 + React 19 整合無瑕疵。
- 建立 `src/i18n/` 結構：framework init、namespace 切分（建議按 app + shared）、resource 載入策略（bundle vs lazy）。
- 三 app 共用 chrome strings（如 cancel / save / loading / error）放 shared namespace；app-specific strings（Overlay 區域卡 header、BD Manager 編輯欄位、Catalog Dev section 標題等）放各 app 自己的 namespace。
- 抽 Overlay / BD Manager / Catalog Dev 所有 UI chrome 硬寫字串為 translation keys（不含 catalog data / build domain text）。
- 三語 baseline：zh-TW（既有文案）、zh-CN（簡轉繁或重新翻譯，task doc Step 4 定方針）、en。所有 keys 三語齊全；缺鍵時 fallback zh-TW → en。
- **每 binary 獨立 UI locale dropdown**：Overlay Settings、BD Manager Settings、Catalog Dev Settings 各自有 UI locale 設定鍵與 dropdown，互不共用，與 I030-04 catalog locale 也獨立。
- 切換 UI locale 即時生效，不必重啟。
- 更新 `docs/ARCHITECTURE.md`（i18n module 表）、`docs/USER_GUIDE.md`（UI locale 操作）、新增前端 i18n 開發指南於 `docs/ARCHITECTURE.md` 對應段落或新 doc（由 Step 4 決定）。

Non-goals：

- 不翻譯 catalog data（區域名、gear 名、modifier 等）— 屬 I030-02 / I030-04 / I011 範疇。
- 不翻譯 build domain text（build 內 stages / hints 等）— 屬 build 作者責任，未來再決定是否做 build-level 多語。
- 不做 OS locale 自動偵測（v1 維持手動選；未設定時 default zh-TW）。
- 不調整既有 i18n-relevant 邏輯之外的 UI 行為（純 string 抽離）。

## 驗證方式

- `npm.cmd run build`。
- `npm.cmd run check:encoding`。
- `npm.cmd run check:format`。
- `cargo clippy -- -D warnings`（若有 Rust 側 settings 欄位新增）。
- 手動：三 app 各自切 UI locale dropdown（zh-TW / zh-CN / en），所有 UI chrome 即時切換；catalog data locale 不受影響（驗證獨立性）。
- 手動：缺鍵情境 fallback zh-TW → en 顯示。
- 手動：app A 切英文後，app B 仍維持 zh-TW（驗證獨立性）。

## 成功標準

- 三 app 所有 UI chrome 字串可由 translation keys 切換語言。
- 三語 translation 檔案齊全（keys 覆蓋率 100%）。
- 每 binary 獨立 UI locale dropdown 可用且持久化。
- 切換 UI locale 不需重啟 app。
- UI locale 與 catalog locale 解耦，互不影響。
- 文檔同步完成（ARCHITECTURE.md + USER_GUIDE.md）。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（i18n module / SettingsPanel / 三 app 配置）。
- `docs/USER_GUIDE.md`（每 app UI locale 操作）。
- `docs/SPRINTS.md`（status 更新）。
- 若新增 i18n 開發指南 doc，更新 `docs/README.md § 目標信息架構`。

## Dependencies

- I030-01 locale context / resolver（Done Sprint 7）。
- 與 I030-04（catalog locale）刻意解耦：本 task 不修改 catalog locale 邏輯。

## 決策記錄

待 Step 4 execution plan 階段填入：

- i18n framework 選型（`react-i18next` vs `lingui` vs 自製輕量方案）。
- Namespace 切分策略（per-app vs flat vs feature-based）。
- Resource 載入（bundle in JS vs lazy load JSON）。
- zh-CN baseline 來源（zh-TW 自動簡繁轉換 vs 重新翻譯）。
- AppSettings UI locale 欄位 key 命名（避免與 I030-04 catalog locale 混淆）。
- 三 binary 是否共用 translation JSON 還是各自 bundle。

## 成果

待 Step 4 / Step 5 回填。
