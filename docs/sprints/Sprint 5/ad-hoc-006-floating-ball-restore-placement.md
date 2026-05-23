# ad-hoc-006 Floating ball restore placement

> **文檔目的**：Sprint 5 ad-hoc task — 修復浮球在螢幕邊角時 Alt 點擊展開 overlay，視窗大量跑出工作區的問題。  
> **不負責**：浮球換區 hint 四角 placement（已有 `floatingHintLayout.ts`）；完整 overlay layout 上限見 ad-hoc-004／`overlayWindowLayout/`。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-006 浮球展開 overlay 位置反直覺 |
| Parent item | —（Sprint 5 ad-hoc，無 parent item） |
| Sprint | Sprint 5 |
| Status | Done |
| Dependencies | 無（與 ad-hoc-004 `overlayWindowLayout/` 協同，非硬依賴） |

## 需求

玩家 feedback：浮球放在螢幕**左上角**（或其他邊角）時，Alt 點擊展開完整 overlay 後，視窗仍沿最小化時的錨點「向外」展開，導致**大部分內容在螢幕外**，需再拖曳才能使用；體感反直覺。

## Scope

- 浮球 **Alt 點擊還原**（及重啟後 compact session 還原為完整 overlay，若適用）時，依浮球在螢幕上的位置，使展開後的 overlay **整框落在工作區內**（必要時平移；極端情況可縮小至 absolute min，但優先平移）。
- 展開方向應**直覺**：浮球在左上 → overlay 應主要向**右下**展開；在右下 → 向**左上**；其餘邊／角類推（可對齊 hint 的四象限或定義專用 restore placement）。
- 保留使用者熟悉的元素：盡量維持保存的 overlay **尺寸**；僅在無法 fit 時才調整位置（或記錄決策是否允許縮放）。
- 與 `overlayWindowLayout/` work area 25%×90% 上限、`window_state.rs` clamp 行為一致或明確呼叫同一 normalize 入口。

Non-goals：

- 不改浮球換區 hint 的 placement 算法（除非抽出共用 helper 且行為不變）。
- 不改最小化為浮球時的預設錨點（右下角最小化鈕）語意，除非 Step 4 驗收顯示需一併調整。
- 不處理 ad-hoc-005 Alt 前台互動失效（獨立 task）。

## 驗證方式

- 浮球置於**左上、右上、左下、右下**（及邊中），Alt 點擊還原：overlay 主體完整在工作區內，頂欄與卡片可見。
- 最小化前 overlay 在螢幕中央 → 浮球拖到邊角 → 還原：仍 fit，無需手動拖回。
- 100%／125%／150% DPI 下各測一組邊角。
- 重啟後 compact session 還原（若走同一 frame 路徑）行為一致。
- `npm.cmd run build`；若 Rust 變更：`cd src-tauri; cargo clippy -- -D warnings`。

## 成功標準

- 玩家在邊角使用浮球時，展開 overlay 無需額外拖曳即可操作主要 UI。
- 行為與換區 hint「向螢幕內側展開」的直覺一致。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`（浮球 Alt 還原／展開方向說明，若玩家可見行為有變）。
- `docs/ARCHITECTURE.md`（若新增共用 placement 或還原 pipeline 模組）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- 無。Step 4 复用 `floatingHintLayout.ts`／`overlayWindowLayout/environment.ts` 的 work area 與象限思路。

## Open questions

- 還原後是否一律走 Rust `normalize_window_state` IPC，或在前端 `getMonitorWorkArea` 即算好 physical frame。→ **Step 4**：前端 physical frame + `clampFrameToWorkArea` 足夠；Rust 不變。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-22 | 還原恢復 **anchorOffset** 定位 + `clampFrameToWorkArea` | 保留 ─ 鈕錨點語意；僅平移以 fit 工作區 |
| 2026-05-22 | **全局** overlay／浮球不得超出工作區：`Moved` → `enforce_window_in_work_area`；最小化浮球 clamp | 玩家 feedback：浮球／overlay 拖出屏外 |
| 2026-05-22 | 棄用僅象限還原（`resolveOverlayRestoreFrame` 不再用於 restore） | 與 ─ 錨點衝突 |

## 成果

- `floatingHintLayout.ts`：`clampFrameToWorkArea`；hint 共用 placement helpers。
- `tauri.ts`：最小化浮球以 ─ 为中心 + clamp；还原 **anchorOffset + clamp**；`nudgeOverlayWindowIntoWorkArea` 拖曳后贴边。
- `compactBallWindow.ts` / `compactWindowMode.ts`：compact 下真正缩至浮球尺寸；`setMinSize` best-effort（Win borderless 不阻塞）；compact 期间阻断 smart-resize。
- `windowLayoutTrace.ts` 已移除；`src/shared/appLog.ts` + Rust `trace_app_log`；layout 诊断 target 见下表（**ad-hoc-007** 重命名，不双写旧 `wt-layout` / `fe …` 前缀）。
- `window_state.rs`：compact ball 判定、`log_layout_snapshot`；`normalize` 全框 clamp。
- `App.tsx` / `useCardStack.tsx`：compact 过渡 guard、启动 compact session 校验。
- 已同步 `USER_GUIDE.md`、`ARCHITECTURE.md`。
- **验收 2026-05-22**：点 ─ 浮球对齐按钮；Alt+Ctrl 拖曳不 snap 出屏；150% DPI 通过。

## 诊断日志（验收失败排查）

复现后提供 `logs/overlay.log`（**无需 devMode**；`info` 级别即写入）。

| target / event | 含义 |
|--------------|------|
| `overlay-ui-compact` · `minimize.*` | 点 ─：锚点、intended/clamped 浮球框、是否 shift |
| `overlay-ui-compact` · `minimize.button` | ─ 按钮 `getBoundingClientRect` 与 anchor 客户端坐标 |
| `overlay-ui-compact` · `drag.*` | 浮球 Alt+Ctrl 拖曳：`begin` / `moved` / `nudge.scheduled` |
| `overlay-ui-compact` · `nudge.*` | 拖曳结束：`clampBranch`、`willMove`、`noop`（未移动） |
| `overlay-ui-layout` · `layout.apply.*` | `overlayWindowLayout` 改 size/position（hint 展开等） |
| `overlay-ui-compact` · `expand-hint.*` / `collapse-hint.*` | 换区 toast 展开／收回合浮球 |
| `overlay-ui-compact` · `compact-session.restore` | 启动时从 settings 恢复 compact 会话 |
| `overlay-ui-compact` · `work-area` | 前端 `currentMonitor` 的 work area 与 scale |
| `overlay-rust-window` · `snapshot …` | Rust 侧外框 + work area + `is_ball` / `ball_max` |
| `overlay-rust-window` · `pre-save` | debounce 持久化前 Rust 读到的 frame |
| `overlay-rust-window` · `normalize … nudge` | `apply_window_frame` / 启动 normalize 时的贴边 |
| `overlay-rust-window` · `persist_compact_ball_state skipped` | 浮球尺寸未通过 `is_compact_ball_state`（常见 DPI 问题） |

对比 **`overlay-ui-compact` · `work-area`** 与 **`overlay-rust-window` · `snapshot … work_area`** 是否一致；对比 **`nudge.evaluate.outerFrame.h`** 与 **`clampBranch`** 是否误用 overlay 高度。

## 修复（log 根因）

1. **`setMinSize` + 真正缩到 78×78**：`applyCompactBallWindowSize` 在 minimize / nudge / collapse 前降低 min size，避免 Tauri 卡在 overlay 最小尺寸（600×1230 @ 150%）。
2. **compact 期间禁止 smart-resize**：同步 `compactWindowMode` 本地 flag + `scheduleOverlayLayout` / `applyOverlayWindowLayout` 跳过 overlay 模式；`useCardStack` ResizeObserver 不再在 minimize 过渡期把窗口撑回 overlay。
3. **nudge 先 shrink 再 clamp**：若 compact 下 outer size 仍 overlay 级，先 `applyCompactBallWindowSize` 再贴边；`onMoved` 用 `isCompactModeActive()` 避免 minimize 中途 `compact:false`。
4. **restore**：`restoreOverlayWindowSizeConstraints` 恢复 overlay min size。
