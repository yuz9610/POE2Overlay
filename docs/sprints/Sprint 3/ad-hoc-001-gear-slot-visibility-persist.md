# ad-hoc-001 Gear slot visibility persist

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-001 裝備卡槽展開狀態持久化 |
| Parent item | —（Sprint 3 ad-hoc，無 parent item） |
| Sprint | Sprint 3 |
| Status | Done |
| Dependencies | 無 |

## 需求

裝備卡（Equipment）header 上各 gear 槽位可點擊展開／收合詞綴區塊；目前狀態僅存在 React memory，重啟 overlay 或切換 profile 後會遺失。需持久化「哪些槽位是點開的」。

## Scope

- 將各 gear `id` 的 visible 狀態存入 `localStorage`（key 前綴 `poe2-overlay-gear-visibility`，**按 profile 名（`activeProfileName`）分桶**）。
- `BuildEquipmentCard` 初始化時讀取；`toggleGearVisibility` 時寫回。
- 重啟 overlay、切換 profile 後還原上次點開的槽位；**同一 profile 換 BD 檔共用展開狀態**。
- JSON 新增或未知 gear id：預設**收合**（與現行行為一致）。
- onboarding walkthrough 的 `walkthroughPreviewGearId` 行為不受影響（walkthrough 仍可強制單槽預覽）。

Non-goals：

- 不寫入 `settings.json`、不做 IPC。
- 不按 `build.id` 分桶（執行時改為 profile 分桶，見決策記錄）。
- 不改 build schema。

## 驗證方式

- 點開數個裝備槽 → 重啟 overlay → 槽位展開狀態與重啟前一致。
- 切換至另一 profile → 各 profile 各自記憶展開狀態；同 profile 換 BD 檔仍保留展開 id（新 BD 無對應 id 則不顯示）。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`。

## 成功標準

- 玩家不需每次重開後重新點開常用裝備槽。
- 無破壞既有裝備卡載入與推薦詞綴顯示。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`：若新增 `localStorage` key 或前端狀態說明。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

無硬依賴。

## 實作要點

- 參考 `src/cards/storage.ts` 的 panel expand 持久化模式。
- `loadGearVisibility` / `saveGearVisibility` 置於 `src/cards/storage.ts`。
- `profileKey` 由 `App.tsx` 經 `useCardStack` → `CardStack` → `BuildEquipmentCard` 傳遞（與 `useReminders` 同源：`activeProfileName ?? character.name`）。

## Execution plan（已確認）

1. `storage.ts`：`poe2-overlay-gear-visibility:{profileName}` ↔ `string[]` gear id。
2. `BuildEquipmentCard`：mount / `profileKey` 變更時 load；toggle 時 save（walkthrough 不寫）。
3. Prop 串接：`App` → `useCardStack` → `CardStack` → `BuildEquipmentCard`。
4. 文檔：`ARCHITECTURE.md` localStorage 說明；`SPRINTS.md` 狀態。

## 決策記錄

- Sprint 3 ad-hoc 插入；無 parent item、不更新 BRAINSTORM。
- **執行時修訂**：分桶由 task 原稿的 `build.id` 改為 **profile 名**；同一角色換 BD 共用展開狀態，換角各自記憶（人類確認）。

## 成果

### 程式變更

| 檔案 | 變更 |
|------|------|
| `src/cards/storage.ts` | `loadGearVisibility` / `saveGearVisibility` |
| `src/cards/components/BuildEquipmentCard.tsx` | 讀寫 persistence、`profileKey` prop |
| `src/cards/CardStack.tsx` | 傳遞 `profileKey` |
| `src/cards/useCardStack.tsx` | 接收並傳遞 `profileKey` |
| `src/App.tsx` | 傳入 `profileKey` |
| `docs/ARCHITECTURE.md` | localStorage key 與 `BuildEquipmentCard` 列 |

### 驗證

- `npm.cmd run check:encoding` — OK（223 text files）
- `npm.cmd run build` — OK

### 手動驗收

- [x] 點開槽位 → 重啟 → 還原
- [x] 換 profile → 各自記憶
- [x] 同 profile 換 BD → 共用 gear id 仍展開
- [x] Walkthrough 單槽預覽正常

### Step 5 驗收（2026-05-22）

Accept。人類手動驗收通過；分桶依 profile 名（執行時修訂）。無暫時性 diagnostic log 需清理。
