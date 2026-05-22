# ad-hoc-004 Overlay DPI layout

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-004 Overlay UI 分辨率／DPI 顯示不全 |
| Parent item | —（Sprint 5 ad-hoc，無 parent item） |
| Sprint | Sprint 5 |
| Status | Done |
| Dependencies | 無 |

## 需求

玩家 feedback：在部分分辨率或 Windows 顯示縮放（如 125%／150%）下，Overlay 卡片或頂欄內容被裁切、顯示不全，影響可讀性與操作。

## Scope

- 建立可重現環境矩陣（分辨率、縮放 %、視窗尺寸），記錄裁切位置。
- 修復 Overlay 主要 UI（卡片堆疊、頂欄 chrome）在常見 DPI 下的可讀性：統一視窗 layout 系統（`src/app/overlayWindowLayout/`）。
- 不引入破壞既有 compact／浮球模式的行為變更。

Non-goals：

- 不重做整體 Overlay 視覺設計。
- 不修改 BD Manager UI（本 task 僅 Overlay）。

## 執行計劃

1. 新增 **`overlayWindowLayout/`** 統一 pipeline：`collectLayoutEnvironment`（`scaleFactor` + work area）→ DOM 量測（logical px）→ `resolveWindowFrame` → `applyOverlayWindowLayout`（`LogicalSize` / `PhysicalSize`）。
2. 約束：overlay max 寬 **work area 25%**、高 **90%**（physical 上限，換算為 logical 與 DOM 比較）；absolute min 320×280 logical；啟動 `startup-normalize` 僅抬升極端過小持久化 frame。
3. **智能 resize 門控**：日常 overlay 僅在頂欄 ⇅ 開啟時自動增高視窗（只增不減）；關閉時使用者手動 resize，僅 panel 內分配 + 卡內 scroll。
4. 遷移 walkthrough（`onboardingWalkthroughLayout.ts`）、compact hint（`tauri.ts`）、Rust `window_state.rs`（`scale_factor()` 下限）至同一系統。
5. 驗證：`npm run build`、`cargo clippy`；手動矩陣 100%／125%／150%。

## 驗證方式

- 在 repro 矩陣下，卡片與頂欄內容完整可讀、無意外裁切。
- 100% 存盤 → 150% 啟動：logical 尺寸不低於 absolute min。
- `npm.cmd run check:encoding`、`npm.cmd run build`；Rust `cargo clippy -- -D warnings`。

## 成功標準

- 常見 1080p／1440p + 100%～150% 縮放下 Overlay 主要內容可正常使用。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：智能 resize 說明。
- `docs/ARCHITECTURE.md`：`overlayWindowLayout/` 模組表。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- 無。

## 決策記錄

| 日期 | 決策 |
|------|------|
| 2026-05-22 | 不做零散 CSS hotfix；改為統一 `overlayWindowLayout` 覆蓋 overlay／walkthrough／compact |
| 2026-05-22 | overlay max：work area 寬 25%、高 90%；量測與 UI 用 **logical px**，`setSize` 用 `LogicalSize` 或 × `scaleFactor` |
| 2026-05-22 | 日常 overlay 自動調窗 **僅**在智能 resize 開啟；只增不減 |
| 2026-05-22 | 手動 resize 右下角 handle → 自動關閉智能 resize |
| 2026-05-22 | 預設折疊 passives／transition／collection；localStorage 持久化 collapsed 狀態 |
| 2026-05-22 | walkthrough callout 欄寬不計入 25% overlay 內容寬上限（總窗寬 = overlay 區 + lane） |

## 成果

- 已新增 `src/app/overlayWindowLayout/`（constants、environment、measure、resolve、apply、schedule）。
- 已接入 `useCardStack` smart resize、`App.tsx` startup normalize、walkthrough layout、compact hint／ball（`tauri.ts`）。
- 已更新 `window_state.rs`：`scale_factor()` 感知 min／default／compact ball 判定。
- 已同步 `USER_GUIDE.md`、`ARCHITECTURE.md`。
- 自動驗證：`npm run build`、`cargo clippy -- -D warnings`、`check:encoding` 通過。
- Step 5 Accept（2026-05-22）：統一 layout、智能 resize 門控、手動 resize 關閉智能、卡片預設折疊持久化已交付；`[wt-layout]` 保留 `console.debug`／Rust `wt-layout` trace 供後續 ad-hoc-005 排查，非逐次 info  spam。
