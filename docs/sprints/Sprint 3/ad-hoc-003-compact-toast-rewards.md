# ad-hoc-003 Compact toast rewards

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-003 浮球換區提示含區域獎勵 |
| Parent item | —（Sprint 3 ad-hoc，無 parent item） |
| Sprint | Sprint 3 |
| Status | Planned |
| Dependencies | 無（行為延續 I009-01，非硬依賴） |

## 需求

浮球（compact）換區短暫提示目前只顯示 `hint` 與 BD `extraHint`；完整 overlay 的區域卡（`OverlayCard`）還會顯示 `areas.json` 的 **rewards**。浮球提示內容應與 overlay 區域卡一致，包含本區獎勵列表。

## Scope

- 擴充 `CompactAreaToastData` 與 `buildCompactAreaToast`（`App.tsx`），帶入 `area.rewards`（過濾與 `OverlayCard` 相同：label 或 text 非空）。
- `CompactAreaToastView` 渲染 rewards：複用 `formatRewardText`、`rewardClassName`（`src/utils/rewardDisplay.ts`）；順序對齊 overlay：hint → extraHint →（有內容時分隔）→ rewards 列表。
- 僅 rewards、無 hint／extraHint 時：對齊既有 `showWhenNoHint` 邏輯（與 `buildCompactAreaToast` 一致）。
- 更新 `floatingHintLayout` 量測，使較高 toast 仍正確 placement／maxHeight。
- 同步 `docs/USER_GUIDE.md`、`docs/ARCHITECTURE.md`（浮球 hint 內容說明）。

Non-goals：

- 不改 `areas.json` schema。
- 不新增「僅顯示 Must 獎勵」等設定開關。
- 不改 I009-01 的 enabled／duration 設定語意。

## 驗證方式

- 浮球模式進入有 rewards 的區域：toast 顯示 hint、extraHint（若有 BD）、rewards 列表，與展開 overlay 時區域卡一致。
- 完整 overlay 展開時仍不重复 toast（I009-01 行為保持）。
- rewards 較多或文案較長時，toast 尺寸與弹出方向仍合理。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`。

## 成功標準

- 最小化浮球狀態下換區提示資訊完整度與 overlay 區域卡對齊（含本區獎勵）。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：浮球換區 hint 含 rewards。
- `docs/ARCHITECTURE.md`：`CompactAreaToastData`、compact toast 資料流。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

無硬依賴。產品上延續 I009-01（Done）。

## 實作要點

- `buildCompactAreaToast`：`src/App.tsx`
- `CompactAreaToastView`：`src/components/CompactAreaToastView.tsx`
- 對照：`src/cards/components/OverlayCard.tsx`
- 量測：`src/app/floatingHintLayout.ts`、`OnboardingCompactPreview`（若有示範 toast 資料需補 rewards）

## 決策記錄

- Sprint 3 ad-hoc 插入；無 parent item、不更新 BRAINSTORM。
- rewards 顯示規則與 overlay 區域卡一致，不另加篩選。

## 成果

（執行後填寫）
