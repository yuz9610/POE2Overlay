# ad-hoc-018 draft prompt 優化 + draft JSON schema 調整（Sprint 9 延伸）

> **文檔目的**：定義 Sprint 9 在 ad-hoc-016 之後的延伸收斂工作，聚焦 draft prompt 可操作性與 draft schema 可維護性，降低 conversion 歧義與發布阻塞。  
> **不負責**：不重做 ad-hoc-016 已完成 UI；不新增 I032-03 發布 gate；不改 published 1.0 schema 的 breaking 行為。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-018 draft prompt 優化 + draft JSON schema 調整（Sprint 9 延伸） |
| Parent item | I032 |
| Sprint | Sprint 9 |
| Status | Done (Accept 2026-05-27) |
| Dependencies | ad-hoc-016 |

## 需求

- 目前 draft prompt 與 `BUILD_JSON_DRAFT` schema 已支援 `category/source/upgradeTarget`，但仍存在輸入歧義與輸出不一致，導致 conversion 期需要大量人工修正。
- 需要再做一輪 prompt 與 schema 對齊，確保外部 AI「能填就填、不能確定就留空」的原則落地，降低錯填造成的低信心與 unresolved 問題。
- 目標是讓 draft 匯入後的 Issue Summary 更可預期，減少「因 prompt 不清楚而產生的重複修正」。

## Scope

- 收斂並優化三語 prompt（`docs/prompts/build-from-guide.*.md`）：
  - 補強欄位填寫規則與禁止事項（不得編造 catalog slug / modFamily）。
  - 明確 category/source/upgradeTarget 的優先度與留空條件。
  - 更新示例，避免與當前 schema 語意脫節。
- 調整 `docs/BUILD_JSON_DRAFT.md` schema 文檔描述：
  - 補充欄位語意邊界與 fallback 行為。
  - 明確哪些欄位僅作 conversion hint（不代表最終 published 1.0 欄位）。
- 視需要同步 `docs/BUILD_JSON.md` 與 `docs/CREATE_BUILD.md` 的相關引用，避免文檔間規則互相矛盾。

## 驗證方式

- 以同一份攻略文本，使用三語 prompt 各生成一次 draft，檢查關鍵欄位覆蓋率與一致性：
  - `gear[].category`
  - `affixes[].source`
  - `affixes[].upgradeTarget`
- `npm.cmd run check:build-draft-schema` 通過（含新舊 draft 兼容）。
- 在 BD Manager 匯入至少一份 draft，確認 conversion 後 Issue Summary 中「prompt 造成的可避免問題」有下降趨勢（以人工 spot-check 判定）。

## 成功標準

- 三語 prompt 的欄位說明一致，且示例不互相衝突。
- draft schema 文檔清楚區分「hint 欄位」與「最終 published 欄位」。
- 匯入後 conversion 問題中，因 prompt 不清造成的 unresolved/low-confidence 類型明顯減少。

## 需要同步哪些文檔

- `docs/BUILD_JSON_DRAFT.md`
- `docs/prompts/build-from-guide.zh-TW.md`
- `docs/prompts/build-from-guide.zh-CN.md`
- `docs/prompts/build-from-guide.en.md`
- （必要時）`docs/CREATE_BUILD.md`
- （必要時）`docs/BUILD_JSON.md`
- `docs/SPRINTS.md`

## Dependencies

| Task | Status | Summary |
|------|--------|---------|
| ad-hoc-016 | Done | 已完成 draft prompt/schema baseline、conversion 強化與 UI 問題引導；本 task 在其基礎上做可維護性收斂 |

## 實作要點

- 先列出 ad-hoc-016 後仍常見的 draft 輸入歧義，逐條映射到 prompt 指令文案。
- 以「減少錯填、保留可空」為第一優先，避免為了完整度要求 AI 編造不可驗證欄位。
- schema 文檔描述與 prompt 範例要同時改，避免單邊更新造成回歸。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-27 | ad-hoc-015 先 Deferred，優先開 ad-hoc-018 | 目前主要阻塞轉向 draft prompt/schema 對齊；顯示 polish 可後移 |

## 成果

- `docs/BUILD_JSON_DRAFT.md`：移除頂層 `extraHints`、`stages.transition` 文檔；`affixes[]` 僅保留 `label` / `upgradeTarget`；補充 `mainSkills` 預設規則與 `passives` 須為 `[]`。
- `docs/prompts/build-from-guide.{zh-CN,zh-TW,en}.md`：三語同步（刪除 DB 對照／勿自行翻譯／extraHints 必填／transition 規則；改為「不要編造遊戲詞綴」；`mainSkills` 預設含各 link 主技能）。
- `scripts/check_build_draft_schema.mjs`、`src-tauri/src/build_draft.rs`：校驗與 Import 對齊（拒絕 `extraHints`；`passives` 僅允許 `[]`）。
- `src/types.ts`、`src/shared/normalizeBuildDraft.ts`：Draft 型別與正規化不再承載 `extraHints`、`affixes.note` / `affixes.source`。
- `docs/CREATE_BUILD.md`：更新 extraHints 說明。
- Import 路徑加固：`prepare_draft_document`（normalize → validate）用於 **Import**、**save_build_draft**、**convert_build_draft**；舊檔含 `extraHints` / `affixes.note|source` / `transition` 匯入或轉換前會自動剝離。
- Rust 單元測試：`prepare_draft_document_strips_legacy_import_fields`、`validate_draft_document_rejects_extra_hints_without_normalize`。

## 驗收記錄（Accept 2026-05-27）

- `npm.cmd run check:build-draft-schema` 通過。
- `cargo test build_draft` / `prepare_draft_document` 相關測試通過。
- 三語 prompt 與 `BUILD_JSON_DRAFT.md` 已對齊；legacy draft 欄位在 Import／save／convert 前自動剝離。
