# ad-hoc-002 Gear affix line wrap

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-002 裝備詞條 `/` 邊界換行 |
| Parent item | —（Sprint 3 ad-hoc，無 parent item） |
| Sprint | Sprint 3 |
| Status | Done |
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

## Execution plan（已確認）

1. 每個詞綴包在 `.build-card__affix-unit`（首個無 `/`；其後 `sep + affix` 同單元）。
2. `.build-card__affix-line` 改 `flex-wrap`；移除 ellipsis／整行 nowrap。
3. `.build-card__affix-unit`、`.build-card__affix` 設 `inline-flex` + `white-space: nowrap`。
4. onboarding legend CSS 補 `.build-card__affix-unit` 字級繼承。

## 決策記錄

- Sprint 3 ad-hoc 插入；無 parent item、不更新 BRAINSTORM。

## 成果

### 程式變更

| 檔案 | 變更 |
|------|------|
| `src/cards/components/BuildEquipmentCard.tsx` | `.build-card__affix-unit` 包裝 |
| `src/styles.css` | flex wrap；新增 `.build-card__affix-unit` |

### 驗證

- `npm.cmd run check:encoding` — OK
- `npm.cmd run build` — OK

### 手動驗收

- [x] 窄 overlay：換行僅在 `/` 之間
- [x] 長單詞綴不在中間斷字
- [x] Onboarding 裝備圖例正常

### Step 5 驗收（2026-05-22）

Accept。人類手動驗收通過。無暫時性 diagnostic log 需清理。

