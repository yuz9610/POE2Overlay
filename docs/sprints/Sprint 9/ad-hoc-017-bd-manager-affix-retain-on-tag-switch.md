# ad-hoc-017 BD Manager 標籤切換保留詞綴

> **文檔目的**：本文件定義 BD Manager 在切換裝備標籤（`categorySlug`）時，對既有詞綴 chip 的保留與「需要修改」標記行為，使其與 draft import / publish 修改時的語意一致。  
> **不負責**：不改動 draft import / conversion pipeline 本身（見 I032-04 / ad-hoc-016）；不新增 catalog 資料；不重寫整體 affix picker UI（I032-02 / I032-04 follow-up 範圍）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-017 BD Manager 標籤切換保留詞綴 |
| Parent item | I032 |
| Sprint | Sprint 9 |
| Status | Done (Conditional Accept 2026-05-27) |
| Dependencies | I032-04 |

## 背景與目前問題

- I032-04 / ad-hoc-016 已經為 BD Manager 建立以 `categorySlug` + catalog 為基礎的 affix picker，並在 draft import / conversion 之後，用「需要修改」樣式標記無法自動對齊的詞綴。  
- 目前在裝備詳情中切換標籤（例如從「長毛」到「弓」、「單手錘」等）時，內部邏輯會在無法匹配時直接清空 `plan.affixes`，導致：  
  - 切到**仍有該詞綴的標籤**時，原本選好的詞綴 chip 被意外移除。  
  - 切到**沒有該詞綴的標籤**時，既有詞綴沒有以「需要修改」樣式保留下來，而是被清空，無法對齊 import draft 之後的 UX。

## 需求：期望行為

### 1. 切換標籤時不刪除既有 affix chip

- 在 BD Manager 的裝備編輯表單中，切換 `categorySlug`（標籤 / 類別）時：  
  - **不再主動清空 `plan.affixes`**。  
  - 已經選好的詞綴 chip 應該盡量保留，並根據新 category 的 catalog 能見度，自動呈現為「正常」或「需要修改」。

### 2. 新標籤仍支援該詞綴時

- 當新標籤下存在相同 template / modFamily 的詞綴（例如「投射物技能等級」在長毛與弓上都可用）：  
  - 對應的 affix chip 應保持存在。  
  - 顯示 label 應依新 category 的 catalog 配置正確更新（例如 tier、來源等文字）。  
  - 保存後 reload，chip 仍存在且顯示正確。

### 3. 新標籤不支援該詞綴時

- 當新標籤下沒有可對應的詞綴（例如「投射物技能等級」在單手錘上不存在）：  
  - 該 affix 仍保留在 `plan.affixes` 中。  
  - UI 以「需要修改：…」樣式顯示（使用既有 `affixNeedChangeChip` 文案與樣式），與 draft import / conversion 之後需要手動處理的詞綴表現一致。  
  - 保存後 reload，chip 仍在且維持「需要修改」狀態，方便之後回到合適標籤或改成其他詞綴。

### 4. import draft / 修改 published 的一致性

- 無論是：  
  - 從 AI draft import 進來的 build，或  
  - 已發布 build 再次用 BD Manager 修改，  
  在同一份 gear plan 上切換標籤時，都遵循上述規則：  
  - **不刪除**既有詞綴 chip；  
  - 能匹配則顯示正常詞綴；無法匹配則顯示「需要修改」。

## 非目標（Out of scope）

- 不改變 `build_conversion.rs` 中 draft→1.0 的 schema 或邏輯。  
- 不新增或重排 catalog 中的 item base / modifier 資料。  
- 不改動 affix chip drag-and-drop / inline picker 的交互設計，只調整切換標籤時 `plan.affixes` 的保留與狀態判斷。

## 驗證方式

### Case A：可匹配標籤切換

1. 在某件裝備上選擇一個標籤 A（例如長毛），添加「投射物技能等級」詞綴 chip。  
2. 將標籤切換到同樣包含該詞綴的標籤 B（例如弓）。  
3. 確認：  
   - 詞綴 chip 仍存在。  
   - 顯示 label 正確（來源、等級等對應新 category）。  
4. 保存並重新載入 build，確認 chip 仍存在且顯示正確。

### Case B：不可匹配標籤切換

1. 在有「投射物技能等級」chip 的狀態下，將標籤切換到不支援該詞綴的標籤（例如單手錘）。  
2. 確認：  
   - 詞綴 chip 仍存在，沒有被自動刪除。  
   - UI 以「需要修改：{{label}}」樣式標記該 chip。  
3. 保存並重新載入 build，chip 仍存在且維持「需要修改」狀態。

### Case C：draft 與 published 一致性

1. 對一份剛 import 的 draft 重現上述 A/B 兩個情境。  
2. 對一份已發布 build（1.0 schema）重現上述 A/B 兩個情境。  
3. 確認兩種來源在標籤切換時的行為一致，且「需要修改」樣式與 import 後其他需要人工處理的詞綴一致。

## 成功標準

- 切換標籤時不會再靜默刪除已選擇的詞綴 chip。  
- 能在新標籤下匹配到的詞綴會自動以正常樣式顯示；無法匹配的詞綴則以「需要修改」樣式保留。  
- import draft 與已發布 build 的標籤切換體驗一致，使用者可以放心嘗試不同標籤而不擔心丟失既有設定。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-27 | 切 slot / category 時一律保留 `plan.affixes`；是否可顯示交給 `AffixChain` + `resolveAffixPickerOption` | 與 draft import「需要修改」語意一致；避免切標籤靜默刪除使用者已選 chip |

## 成果

- `src-bd-manager/GearPlanEditForm.tsx`：`applySlot` / `applyCategorySlug` 不再在 category 變更時清空 `affixes`；`baseRefs` 仍依新 category 過濾。
- `docs/USER_GUIDE.md`：補充切換裝備標籤保留詞綴與「需要修改」行為說明。
- `npm.cmd run build`：通過（TypeScript + Vite production build）。

## 驗收結論（Step 5）

- **Conditional Accept（2026-05-27）**：核心需求（切標籤不刪 affix、不可匹配時保留並顯示「需要修改」）同意驗收通過，task 狀態更新為 Done。
- 條件與後續追蹤：
  - 本 task doc 的「驗收操作與 log 對照表」仍需在後續任務補齊，避免下次同類回歸缺少可比對證據。
  - `logs/bd_manager.log` 仍有既有 i18n missing-key 警告，後續由 ad-hoc-015（BD Manager 顯示優化）集中清理，不阻擋本 task 完成。

