# ad-hoc-001 Gear slot visibility persist

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-001 裝備卡槽展開狀態持久化 |
| Parent item | —（Sprint 3 ad-hoc，無 parent item） |
| Sprint | Sprint 3 |
| Status | Planned |
| Dependencies | 無 |

## 需求

裝備卡（Equipment）header 上各 gear 槽位可點擊展開／收合詞綴區塊；目前狀態僅存在 React memory，重啟 overlay 或切換 build 後會遺失。需持久化「哪些槽位是點開的」。

## Scope

- 將各 gear `id` 的 visible 狀態存入 `localStorage`（建議 key 前綴 `poe2-overlay-gear-visibility`，**按 `build.id` 分桶**）。
- `BuildEquipmentCard` 初始化時讀取；`toggleGearVisibility` 時寫回。
- 重啟 overlay、切換 profile／對應 build 後還原上次點開的槽位。
- JSON 新增或未知 gear id：預設**收合**（與現行行為一致）。
- onboarding walkthrough 的 `walkthroughPreviewGearId` 行為不受影響（walkthrough 仍可強制單槽預覽）。

Non-goals：

- 不寫入 `settings.json`、不做 IPC。
- 不按 profile 再分桶（除非執行時發現必要）。
- 不改 build schema。

## 驗證方式

- 點開數個裝備槽 → 重啟 overlay → 槽位展開狀態與重啟前一致。
- 切換至另一份 build → 各 build 各自記憶展開狀態。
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
- 主要修改：`src/cards/components/BuildEquipmentCard.tsx`；可抽小函式至 `src/cards/storage.ts` 或同目錄 helper。

## 決策記錄

- Sprint 3 ad-hoc 插入；無 parent item、不更新 BRAINSTORM。

## 成果

（執行後填寫）
