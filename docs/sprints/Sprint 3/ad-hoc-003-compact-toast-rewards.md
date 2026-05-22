# ad-hoc-003 Compact toast rewards

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-003 浮球換區提示含區域獎勵 |
| Parent item | —（Sprint 3 ad-hoc，無 parent item） |
| Sprint | Sprint 3 |
| Status | Done |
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
- **不修改 sample walkthrough 浮球示範內容**（`ONBOARDING_SAMPLE_COMPACT_TOAST` 維持原 hint／extraHint；`rewards` 為可選欄位）。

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

## Execution plan（已確認）

1. `displayableRewards()` 抽至 `rewardDisplay.ts`；`OverlayCard` 與 `buildCompactAreaToast` 共用。
2. `CompactAreaToastData.rewards?`；`buildCompactAreaToast` 帶入過濾後 rewards；可見性 gate 不變。
3. `CompactAreaToastView` 渲染 divider + reward list（對齊 overlay 順序）。
4. `styles.css` toast rewards 樣式；量測沿用既有 scrollHeight。
5. 不動 walkthrough sample toast 文案／示範 rewards。
6. 同步 USER_GUIDE、ARCHITECTURE。

## 決策記錄

- Sprint 3 ad-hoc 插入；無 parent item、不更新 BRAINSTORM。
- rewards 顯示規則與 overlay 區域卡一致，不另加篩選。
- 執行時確認：**不修改** onboarding sample 浮球示範內容；`rewards` 設為可選以相容既有 sample 物件。

## 成果

### 程式變更

| 檔案 | 變更 |
|------|------|
| `src/utils/rewardDisplay.ts` | `displayableRewards()` |
| `src/cards/components/OverlayCard.tsx` | 改用 shared filter |
| `src/App.tsx` | `buildCompactAreaToast` 帶 rewards |
| `src/components/CompactAreaToastView.tsx` | 渲染 rewards |
| `src/styles.css` | toast divider／reward list |
| `docs/USER_GUIDE.md`、`docs/ARCHITECTURE.md` | 浮球 hint 含 rewards |

### 驗證

- `npm.cmd run check:encoding` — OK（223 text files）
- `npm.cmd run build` — OK

### 手動驗收

- [x] 浮球換區 toast 含 rewards，與區域卡一致
- [x] 完整 overlay 不重复 toast
- [x] 多 rewards 時尺寸／捲動合理
- [x] Walkthrough sample 浮球示範未改動

### Step 5 驗收（2026-05-22）

Accept。人類手動驗收通過；walkthrough sample 浮球內容未修改。無暫時性 diagnostic log 需清理。
