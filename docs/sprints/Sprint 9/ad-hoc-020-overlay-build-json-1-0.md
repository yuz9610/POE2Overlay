# ad-hoc-020 Overlay Build JSON 1.0 runtime 對齊（persisted transition）

> **文檔目的**：記錄 Overlay 讀取 Build JSON 1.0 已持久化 `stages[].transition` 的 scope；與 BD Manager（ad-hoc-019）寫入格式對齊，不再以 skillLinks diff 重算為顯示來源。  
> **不負責**：BD Manager 編輯／保存 transition（ad-hoc-019）；v2 migration（I030-09）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-020 Overlay Build JSON 1.0 runtime 對齊（persisted transition） |
| Parent item | I030 |
| Sprint | Sprint 9 |
| Status | Done |
| Dependencies | I030-09, ad-hoc-019 |

## 需求

I030-09 已讓 Overlay 只接受 `schemaVersion: "1.0"`，並支援 `gemRefs` / `baseRefs` / `areaRef` 等欄位。Sprint 9 ad-hoc-019 起，BD Manager 在保存 published 1.0 時會寫入結構化 `stages[].transition`（含 `lv{n}` bucket、`gemRefs` 順序與 `attributes`）。

目前 Overlay Transition 卡片仍呼叫 `computeBuildTransition(fromStage, toStage, …)`，以相鄰 stage 的 `skillLinks` diff 即時計算，**忽略 JSON 內已保存的 transition**，導致與 BD Manager 手動排序／保存結果不一致。`BUILD_JSON.md` 支援表已標 transition「已支援」，實作需對齊。

**契約（本 task 鎖定）**：published 1.0 build 的每個 `stages[i]` **必須**帶有效結構化 `transition`（含 `stages[0]` 進第一階段清單）。Overlay **不提供** skillLinks diff fallback；缺欄或格式不符時記錄 warn／error，UI 顯示可理解錯誤狀態，而非靜默改走重算。

## Scope

- `BuildTransitionCard`（及相關 helper）：以 **`toStage.transition`** 為唯一顯示來源；透過 `resolveStageTransition` 或等價流程將 slug bucket 解析為 catalog 顯示名（`gemIndex`）、保留 bucket 內順序、`mainSkillRefs` 強調、spirit 分類。
- 有 `transition.attributes` 時顯示已存摘要；不再從 skillLinks 重算 attributes 覆蓋作者意圖。
- 載入／正規化：對 published 1.0 可選在 `ensureSupportedBuild` 或 Transition 渲染前 assert 結構化 `transition` 存在（`isStructuredStageTransition`）；違反時 `appLog.warn` + `logs/overlay.log`（`target=overlay-transition`）。
- 回歸：`data/build/onboarding-sample.json`、`data/build/twister-huntress-levelling.json` 等含 `transition` 的內建檔。
- **裝備卡（同輪延伸）**：`src/shared/buildDisplay` 與 BD Manager 共用詞綴標籤；裝備卡顯示 catalog／i18n 詞綴、去掉前綴 `[…]`、每條詞綴與 `upgradeByAffix` 標題／header 顯示 **P/S + tier**；pseudo 詞綴 tier 取涵蓋 mod family 之最佳 tier；Rust template 比對失敗時 fallback 至 modFamily。

**不做：**

- skillLinks diff 作為 Transition 卡片 fallback（明確排除）。
- BD Manager 保存／重算 transition 邏輯（維持 `prepareBuildForSaveWithCatalog` / ad-hoc-019）。
- Legacy v2 或缺 `schemaVersion` 檔案支援。
- `passives[]` 內容渲染、`notes` UI。

## 驗證方式

| 驗收點 | 操作 | 預期 |
|--------|------|------|
| Persisted order | 載入含 `transition` 的 1.0 build，角色等級觸發「下一 stage」Transition 卡 | 顯示 JSON 內 bucket 順序與 `lv{n}` 分組，與 BD Manager 一致 |
| BD 往返 | BD Manager 調整 transition bucket 順序 → 保存 → Overlay 重載同一 build | 順序一致，**不**因 skillLinks diff 改變 |
| 無 fallback | 人造刪除 `toStage.transition` 或留空欄位後載入 | UI 錯誤／空狀態 + `overlay-transition` warn；**不**出現 diff 重算內容 |
| Attributes | build 含 `transition.attributes`（如 onboarding-sample） | 顯示已存 from / to / delta，非重算覆寫 |
| 裝備 tier | twister-huntress 等 1.0 build，有角色等級 | 詞綴列與 upgradeByAffix 標題／header 顯示 P/S+tier；生命／移速／物傷等可查得 tier |

```pwsh
npm.cmd run check:encoding
npm.cmd run build
cd src-tauri; cargo clippy -- -D warnings
```

手動對照 `logs/overlay.log`（缺 transition 或 slug 解析失敗時）。

## 成功標準

- Overlay Transition 卡片完全以 persisted `stages[].transition` 渲染；與 BD Manager 保存結果一致。
- 無 skillLinks diff fallback 路徑（code review 可確認 `BuildTransitionCard` 不再依賴 `computeBuildTransition` 作為顯示 SOT）。
- 缺／壞 transition 時行為可預期（warn + 使用者可見提示），不靜默 fallback。
- 裝備卡詞綴／upgradeByAffix 本地化與 tier 顯示符合驗收。
- `BUILD_JSON.md` / `ARCHITECTURE.md` 與實作一致。

## 需要同步哪些文檔

- `docs/BUILD_JSON.md`（Overlay 讀 persisted transition、必填契約、無 fallback）
- `docs/ARCHITECTURE.md`（Transition / 裝備卡片資料流）
- `docs/SPRINTS.md`

## Dependencies

| Task | Status | Summary |
|------|--------|---------|
| I030-09 | Done | Build JSON 1.0 runtime 型別與 catalog ref 解析 |
| ad-hoc-019 | Done | BD Manager 寫入／編輯 `transition`、bucket 排序 |

## 實作要點

- 新增或共用：`BuildStageTransition` → `TransitionSummary`（slug → `gemIndex` 標籤）；可放在 `buildTransition.ts` 或 `stageSkillTransition.ts`。
- `BuildTransitionCard`：`toStage = nextStage(...)` 後讀 `toStage.transition`，勿以 `computeBuildTransition` 為顯示 SOT。
- `src/shared/buildDisplay/`：詞綴標籤、tier 顯示 helper；`BuildEquipmentCard` + `get_equipment_recommendation` / `pseudo_affix_tier.rs`。
- Rust `build_data.rs` 的 `stages: Vec<Value>` 已保留完整 JSON；裝備 tier 擴充 `item_mod_data` / `equipment_query`。

## 執行計劃

1. `buildTransition.ts`：`transitionSummaryFromStored`、`isValidOverlayTransition`、`warnMissingOverlayTransition`。
2. `BuildTransitionCard`：只讀 `toStage.transition`；缺欄 UI + log。
3. 移除 CardStack → Transition 的 `gemReminderConfigs` 傳遞（已不再用於 diff 計算）。
4. 三語 `cards.transition.missing`；`BUILD_JSON.md` / `ARCHITECTURE.md` 同步。
5. 裝備卡：`formatGearAffixOverlayLabel`、tier 查詢、header upgradeByAffix、pseudo tier。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-27 | Overlay Transition **無 fallback**；published 1.0 必帶 `transition` | BD Manager 保存路徑已保證寫入；避免顯示與作者排序不一致 |
| 2026-05-27 | Parent = I030 | 延續 1.0 runtime 多語／schema 主線 |
| 2026-05-27 | 英文 template 無匹配時 tier 改查 modFamily | catalog `mod_text` 可能為當前語系 |

## 成果

- `src/utils/buildTransition.ts`：`transitionSummaryFromStored`；`computeBuildTransition` 保留供 BD 保存鏈。
- `src/cards/components/BuildTransitionCard.tsx`：讀 `nextStage.transition`；缺欄 `overlay-transition` warn。
- `src/shared/buildDisplay/`：Overlay／BD Manager 共用詞綴顯示；裝備卡 overlay 標籤與 tier。
- `src/cards/components/BuildEquipmentCard.tsx`：詞綴 P/S tier、upgradeByAffix 標題與 header tier。
- `src-tauri/src/item_mod_data.rs`、`pseudo_affix_tier.rs`、`equipment_query.rs`：tier 查詢與 pseudo／template fallback。
- `src/i18n/buildDisplay/*`、`src/i18n/overlay/*`。
- 文檔：`BUILD_JSON.md`、`ARCHITECTURE.md`、`SPRINTS.md`。
- 驗證：`npm.cmd run build`、`npm.cmd run check:encoding`、`cargo clippy` Pass；**Accept 2026-05-27**（手動驗收裝備 tier／upgradeByAffix／transition）。
