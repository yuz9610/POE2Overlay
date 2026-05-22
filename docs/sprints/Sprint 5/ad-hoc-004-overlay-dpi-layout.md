# ad-hoc-004 Overlay DPI layout

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-004 Overlay UI 分辨率／DPI 顯示不全 |
| Parent item | —（Sprint 5 ad-hoc，無 parent item） |
| Sprint | Sprint 5 |
| Status | Planned |
| Dependencies | 無 |

## 需求

玩家 feedback：在部分分辨率或 Windows 顯示縮放（如 125%／150%）下，Overlay 卡片或頂欄內容被裁切、顯示不全，影響可讀性與操作。

## Scope

- 建立可重現環境矩陣（分辨率、縮放 %、視窗尺寸），記錄裁切位置。
- 修復 Overlay 主要 UI（卡片堆疊、頂欄 chrome）在常見 DPI 下的可讀性：必要時調整 min-size、overflow、scroll、`scaleFactor` 感知。
- 不引入破壞既有 compact／浮球模式的行為變更。

Non-goals：

- 不重做整體 Overlay 視覺設計。
- 不修改 BD Manager UI（本 task 僅 Overlay）。

## 驗證方式

- 在 proposal 列出的 repro 矩陣（Step 4 補齊）下，卡片與頂欄內容完整可讀、無意外裁切。
- `npm.cmd run check:encoding`、`npm.cmd run build`。

## 成功標準

- 常見 1080p／1440p + 100%～150% 縮放下 Overlay 主要內容可正常使用。

## 需要同步哪些文檔

- 必要時 `docs/USER_GUIDE.md`（若使用者可調設定或行為說明變更）。
- 必要時 `docs/ARCHITECTURE.md`（若涉及 window／layout 策略）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- 無。

## Open questions

- Step 4 前補齊玩家回報的具體分辨率／縮放 repro（若尚無固定環境，於執行計劃記錄測試矩陣）。

## 決策記錄

（Step 4／5 填寫）

## 成果

（Step 4／5 填寫）
