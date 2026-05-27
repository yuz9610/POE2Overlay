# ad-hoc-019 BD Manager 階段 transition UI + 詞綴／transition 拖拽排序 + Mobalytics shorthand conversion

> **文檔目的**：記錄 BD Manager 技能階段「此階段 transition」面板、詞綴 chip 指標拖拽排序修復，以及 draft conversion 對 Mobalytics 詞綴簡寫的解析。  
> **不負責**：draft prompt／schema 收斂（ad-hoc-018）；詞綴標籤切換保留（ad-hoc-017）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-019 BD Manager transition UI + DnD + Mobalytics shorthand |
| Parent item | I032 |
| Sprint | Sprint 9 |
| Status | Done (Accept 2026-05-27) |
| Dependencies | I032-04, ad-hoc-016 |

## 需求

- Published build 編輯時，技能分頁需顯示並可編輯 `stages[].transition`（依 `lv{n}` 分桶的 supports / skills / spirits）。
- 同一 bucket 內 gem chip、裝備詞綴 chip 應可拖拽改順序並寫回 JSON。
- Tauri WebView2 上 HTML5 `dragover`/`drop` 不可靠；需 pointer 路徑並有可追溯 log。
- Draft conversion 應將 Mobalytics 勾選簡寫（`Life`、`Evasion` 等）映射為 pseudo affix，降低手動補詞綴。

## Scope

- `StageSkillTransitionSection.tsx`、`src/utils/stageSkillTransition.ts`：transition 展示、bucket 內 `gemRefs` 排序。
- `useDragReorder.ts`：指標拖拽（閾值區分點擊／拖曳、`elementsFromPoint`、拖曳源 `pointer-events: none`、window pending 監聽）；`bd-ui-dnd` **info** 級別結構化 log。
- `GearPlanEditForm.tsx` `AffixChain`：詞綴 chip 排序；移除 affix body `onPointerDown` stopPropagation 以便從標籤區拖曳。
- `affix_shorthand.rs` + `build_conversion.rs`：Mobalytics shorthand → `pseudoAffix`。
- `BUILD_JSON.md`：`transition` 欄位說明；`ARCHITECTURE.md` BD Manager／log target 同步。
- `CatalogLoadWarning.tsx`：catalog 載入失敗時 skills／gear 面板提示。

## 驗證方式

| 驗收點 | 操作 | Log 對照（`logs/bd_manager.log`） |
|--------|------|-----------------------------------|
| Transition bucket 排序 | 打開含 transition 的 stage，拖動同 `lv{n}` 下 chip | `bd-ui-dnd` `context=transition-gem`：`pointerdown` → `drag.start` → `pointerover.first` → `pointerup` `applied:true` → `transition.reorder` |
| 詞綴 chip 排序 | 裝備計畫拖動詞綴 chip | `context=affix-chip` 同上 → `affix.reorder` |
| 詞綴點擊替換 | 輕點 chip 主體（移動 &lt;5px） | `pointerup.click`，不應出現 `affix.reorder` |
| Draft shorthand | Import 含 `Life`/`Evasion` 等 label 的 draft | conversion diagnostics 含 pseudo／matched 路徑（Rust 單元測試 `affix_shorthand`） |

```pwsh
npm.cmd run build
cd src-tauri; cargo test affix_shorthand -- --nocapture
cd src-tauri; cargo clippy -- -D warnings
```

## 成功標準

- Transition 與詞綴列表拖拽後順序持久化（保存 reload 不變）。
- 拖拽失敗時可從 `bd-ui-dnd` log 區分「未過閾值」「命中自身」「未命中 target」。
- Mobalytics 常見簡寫在 conversion 中產生可辨識的 pseudo affix，而非空白 unresolved。

## 需要同步哪些文檔

- `docs/BUILD_JSON.md`（`transition`）
- `docs/ARCHITECTURE.md`（BD Manager 模組、`bd-ui-dnd` target）
- `docs/SPRINTS.md`
- `docs/sprints/Sprint 9/I032-04-draft-import-catalog-conversion.md`（詞綴排序 log 說明）

## Dependencies

| Task | Status | Summary |
|------|--------|---------|
| I032-04 | Done | catalog-assisted conversion、affix chip UI baseline |
| ad-hoc-016 | Done | template／Issue Summary |

## 實作要點

- `useDragReorder` 放棄 HTML5 DnD；`debugContext` 觸發 `appLog.info("bd-ui-dnd", …)`。
- 拖曳中對源元素同步 `style.pointerEvents = "none"`，並在 CSS 為 `.bd-skill-transition-chip--dragging` 補 `pointer-events: none`。
- `resolveStageTransition` + `updateTransitionBucketGemRefs` 保留 bucket 內手動順序。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-27 | Pointer DnD + 5px 閾值 | WebView2 無 `dragover`；嵌套 button 需區分點擊替換與拖曳 |
| 2026-05-27 | `bd-ui-dnd` 用 info 級別 | 預設 `POE2OVERLAY_LOG` 為 info，驗收無需開 debug |

## 成果

- `src-bd-manager/components/useDragReorder.ts`：pointer 拖拽、閾值、window pending、`elementsFromPoint`、結構化 log。
- `src-bd-manager/StageSkillTransitionSection.tsx`、`src/utils/stageSkillTransition.ts`、`StageSkillsPanel.tsx`：transition UI 與排序寫回。
- `src-bd-manager/GearPlanEditForm.tsx`、`styles.css`：詞綴／transition chip 樣式與排序。
- `src-tauri/src/affix_shorthand.rs`、`build_conversion.rs`：Mobalytics shorthand conversion。
- `src-bd-manager/CatalogLoadWarning.tsx`：catalog 載入警告。
- 文檔：`BUILD_JSON.md`、`ARCHITECTURE.md`、`I032-04` log 表、`SPRINTS.md`。

## 驗收記錄（Accept 2026-05-27）

- 程式修復與 log 管線已合併；手動 UI 拖拽驗收由使用者於 BD Manager dev 執行，對照 `bd-ui-dnd` / `transition.reorder` / `affix.reorder`。
- `npm.cmd run build` 通過；`cargo test affix_shorthand` 通過。
