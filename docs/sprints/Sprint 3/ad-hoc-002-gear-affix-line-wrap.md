# ad-hoc-002 Gear affix line wrap

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-002 裝備詞條 `/` 邊界換行 |
| Parent item | —（Sprint 3 ad-hoc，無 parent item） |
| Sprint | Sprint 3 |
| Status | Planned |
| Dependencies | 無 |

## 需求

裝備卡槽內詞綴以 `/` 分隔顯示；當一行過長時應在 **詞綴與詞綴之間** 換行，不得在單一詞綴文字中間斷行。

期望排版範例：

```text
词缀1/词缀2/词缀3
词缀4
```

而非：

```text
词缀1/词缀2/词缀3/词
缀4
```

## Scope

- 調整 `BuildEquipmentCard` 詞綴 DOM 結構與 `src/styles.css` 中 `.build-card__affix-line` 相關規則。
- 移除整行 `white-space: nowrap` + `text-overflow: ellipsis`；改為 flex（或等效）wrap，每個「詞綴 + 可選後綴 `/`」為不可拆單元。
- 單一 `.build-card__affix` 內 label／tier 仍保持同一行。
- onboarding 圖例中的裝備詞綴樣式一併檢查，避免回歸。

Non-goals：

- 不改 build JSON 詞綴資料結構。
- 不改 tier 推薦邏輯或 SQLite 查詢。

## 驗證方式

- 選一份詞綴較多的 build，縮窄 overlay 寬度：換行僅出現在 `/` 之間。
- 長單一詞綴（無 `/`）可溢出或單行顯示，但不在詞綴中間斷字。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`。

## 成功標準

- 多詞綴裝備槽可讀性明顯改善，無 mid-affix 斷行。

## 需要同步哪些文檔

- 通常無玩家可見行為變更；若 USER_GUIDE 有裝備卡排版描述則同步。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

無硬依賴。可與 ad-hoc-001 並行。

## 實作要點

- 現況：`.build-card__affix-line` 設 `nowrap`（`src/styles.css` 約 1007–1014 行）。
- 渲染：`src/cards/components/BuildEquipmentCard.tsx` 內 `gear.affixes.map` + `build-card__affix-sep`。

## 決策記錄

- Sprint 3 ad-hoc 插入；無 parent item、不更新 BRAINSTORM。

## 成果

（執行後填寫）
