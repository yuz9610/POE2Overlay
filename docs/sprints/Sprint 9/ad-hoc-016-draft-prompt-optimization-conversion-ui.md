# ad-hoc-016 draft-1 prompt 優化 + conversion 強化 + UI 問題引導

> **文檔目的**：本文件定義對 AI prompt pack（I032-01）、draft-1 schema、conversion pipeline（I032-04 `build_conversion.rs`）與 BD Manager conversion UI 的一次對齊強化，以因應 1.0 build JSON schema 在 I032-04 followup 2–8 中新增的欄位（`categorySlug`、`sourceType`、`template`、`upgradeByAffix`）與 BD Manager 詞綴 picker 重構。  
> **不負責**：不重寫 BD Manager 主要編輯表單（I032-02 範圍）；不增加雲端 / LLM API 呼叫；不改 published 1.0 schema 結構（additive-only）；不實作 I032-03 發布 gate；不做 e2e test infra。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-016 draft-1 prompt 優化 + conversion 強化 + UI 問題引導 |
| Parent item | I032 |
| Sprint | Sprint 9 |
| Status | Done（P1–P5 完成 2026-05-27） |
| Dependencies | I032-01、I032-04 |

## 背景與動機

I032-04 在 Sprint 9 完成了 draft-1 → 1.0 基礎 conversion pipeline，並在八個 followup 中大量擴充 1.0 schema 與 BD Manager：

| Followup | 增加內容 |
|----------|----------|
| 2 | `categorySlug`、slot 分派改 slug-only |
| 3 | Catalog Dev 詞綴模板化 4 層樹 |
| 4 | `GearAffixOption.template`、BD Manager picker 以 template 為 dedupe key |
| 5 | Affix picker 改成單一欄位 + modal、`onboarding-sample.json` 重生 |
| 6 | `generation_type_id` regression fix |
| 7 | source-priority dedup、`attributeCodes` 顯示、affix card list + drag reorder |
| 8 | `upgradeByAffix` 欄位 |

這些變更使 1.0 schema 比 I032-01 當時設計的 draft-1 schema 豐富許多，但 draft-1 prompt 與 conversion pipeline 尚未對齊。主要缺口：

1. **Draft-1 prompt** 沒有引導外部 AI 提供任何 category 分類提示，也沒有要求標記詞綴來源（normal / essence）或升級目標詞綴。外部 AI 生成的 JSON 裡這些信息完全遺失，conversion pipeline 只能依賴 base 名稱推導 categorySlug，失敗率高。
2. **Conversion pipeline** 對 `categorySlug` 的推導完全依賴 base 名稱匹配；無法從 gear 的自由文字 label / category hint 取得分類。對詞綴來源（normal vs essence）也沒有任何解析。
3. **Conversion UI** 呈現 matched / low-confidence / unmatched 三種狀態，但在 I032-04 followup 5–8 大幅重構 BD Manager 之後，UI 問題指示器與 "前往修正" 流程是否仍完整運作需要重新驗證；且目前沒有集中的「問題清單」讓使用者一眼看到還剩幾個問題、各在哪裡。

## 核心設計原則

> **外部 AI 不能做的事**：外部 AI 沒有 catalog DB 存取，無法知道 `Bows|Crude_Bow` 這樣的 item slug，也無法知道 `PhysicalDamage` 這樣的 `modFamily`。prompt 設計不能要求這些。

> **外部 AI 能做的事**：AI 能讀懂攻略文字，識別槽位類型（弓 / 法杖 / 身甲…）、詞綴特性（物理點傷 / 攻擊速度 / 精髓詞綴…）、重要升級目標（「找到帶這條詞綴就換」）。

> **Conversion pipeline 是 heavy lifter**：draft-1 只是盡可能收集這些鬆散信息；實際的 catalog 匹配與 slug 解析全部在 conversion 階段完成，不依賴 draft JSON 做到理想精度。

## Scope

### P1 — Draft-1 schema additive 欄位

在 `gear[]` 增加一個 optional 欄位：

```json
{
  "id": "main-bow",
  "slot": "weapon",
  "label": "弓",
  "category": "弓",
  "bases": ["短弓"],
  "affixes": [
    { "label": "物理点伤", "note": "前缀", "source": "normal", "upgradeTarget": true }
  ]
}
```

| 新欄位 | 型別 | 說明 | AI 寫入指引 |
|--------|------|------|-------------|
| `gear[].category` | `string?` | 物品大類的原文標記（如 `"弓"`、`"法杖"`、`"Wands"`、`"身甲"`）；與 `label` 可相同。Conversion 用來輔助推導 `categorySlug` | AI 填攻略裡對這件裝備最精確的物品類型名稱 |
| `affixes[].source` | `string?` | 詞綴來源提示；可為 `"normal"` / `"essence"` / `"perfect_essence"` 或原文字串（如 `"精髓"` / `"完美精髓"`）。Conversion 正規化為 1.0 `sourceType` | AI 從攻略文字辨別：提到「精髓詞綴」填 `"essence"`；提到「完美精髓」填 `"perfect_essence"`；其他留空或 `"normal"` |
| `affixes[].upgradeTarget` | `boolean?` | 是否為升級依據詞綴（即「找到帶這條詞綴的物品就換」）；最多標一條 | AI 從攻略中「此詞綴優先 / 核心詞綴」語意判斷 |

Schema 驗證（`check:build-draft-schema`）：這三個欄位屬 optional；額外欄位不報錯（schema 使用 `additionalProperties: false` 時要開放這三個）。`BUILD_JSON_DRAFT.md` 同步補充。

### P2 — AI Prompt 更新（三語）

更新 `docs/prompts/build-from-guide.{zh-CN,zh-TW,en}.md`：

1. **裝備物品類型**：`gear[]` 補 `"category"` 欄位說明；例：「`category`: 物品的大類，如弓、法杖、身甲、手套、戒指；攻略未說明時可不填」。
2. **詞綴來源**：`affixes[]` 補 `"source"` 欄位；例：「若攻略提到精髓詞綴（essence）請填 `"essence"`；完美精髓填 `"perfect_essence"`；一般詞綴填 `"normal"` 或省略」。
3. **升級目標詞綴**：`affixes[]` 補 `"upgradeTarget"` 說明；例：「若攻略指出某條詞綴是『找到帶這條詞綴就換』的核心依據，填 `true`；最多一條；其他不填」。
4. **槽位覆蓋範圍**：移除「只寫非生存向槽位」的限制（舊規則遺漏 body / helm 等重要槽位）；改為「所有攻略明確提及需要特定底材或詞綴的槽位都要寫」。
5. 示例 JSON 同步加入新欄位。

**設計守則**（與核心設計原則對齊）：
- prompt 明確禁止 AI 自行編造 catalog slug / modFamily / baseRef。
- 對 `category` 提供一個「可接受錯誤」說明：填錯或用不同語言都沒關係，conversion 會做模糊匹配。
- prompt 預設語氣：「盡量填，填不確定的就省略；不要編造」。

### P3 — Conversion pipeline 強化（`build_conversion.rs`）

#### P3-A Category hint → `categorySlug`

新增 `resolve_category_slug_from_hint(hint: &str) -> Option<&'static str>` 純函式：

- 輸入：draft `gear[].category` 或 `gear[].label` 自由文字
- 正規化：lowercase → 去除全形空白、標點 → 與靜態對照表比對
- 對照表涵蓋繁中 / 簡中 / 英文主要物品大類（約 30–40 條 entry）：

```
弓 / 弓箭 → Bows
法杖 → Wands
权杖 / 權杖 → Sceptres
单手剑 / 單手劍 → One_Hand_Swords
双手武器 → Two_Hand_Swords / Staves（歧義時傳回 None，保留 base-derived 結果）
身甲 / 身体护甲 / 軀甲 → Body_Armours
頭盔 / 头盔 / 战盔 → Helmets
手套 → Gloves
鞋 / 靴 / 護靴 → Boots
戒指 → Rings
项链 / 項鍊 → Amulets
腰帶 / 腰带 → Belts
箭袋 / 箙 → Quivers
（…以此類推）
```

- 對照表無命中時 fallback 到現有的「從 base 名稱推導 categorySlug」路徑。
- 同一個 slot 若已有高信心 base-derived categorySlug，hint 僅在 base 路徑失敗時作為補救；不蓋掉已確定的結果。

#### P3-B Source type 解析

在 `convert_gear_affixes()` 增加 `parse_source_type(hint: &str) -> Option<&'static str>` 純函式：

- 輸入：draft `affixes[].source` 欄位（可能是 `""` / `"normal"` / `"essence"` / `"精髓"` / `"完美精髓"` 等）
- 正規化映射：
  - `"normal"` / `"基礎"` / `"基础"` / `""` → `"normal"`
  - `"essence"` / `"精髓"` / `"精华"` → `"essence"`
  - `"perfect_essence"` / `"完美精髓"` / `"完美精华"` / `"perfect essence"` → `"perfect_essence"`
  - 無法識別 → `None`（conversion diagnostics 記錄 warn，前端顯示 low-confidence）
- 若 `source` 未提供，維持原有行為（`sourceType` 欄位省略，BD Manager 歸入 normal tab）。

#### P3-C `upgradeByAffix` candidate

`convert_gear()` 結束後，若 draft affix 有 `upgradeTarget: true` 且對應轉換結果中有 matched affix：

- 將首個 matched `upgradeTarget` affix 的 `(modFamily, generationType, sourceType, template)` 寫入 `candidateUpgradeByAffix` 回傳欄位（不直接寫入 `BuildGearPlan.upgradeByAffix`；由前端在 candidate form 顯示並讓使用者確認）。
- 若 matched 失敗（unmatched），diagnostics 加一條 `upgradeTargetUnresolved` warning，提示使用者在修正詞綴後手動選擇。

#### P3-D Diagnostic 補齊

確保以下 conversion diagnostic 欄位齊全、前端能消費：

| 欄位 | 說明 |
|------|------|
| `categorySlugSource` | `"baseMatch"` / `"categoryHint"` / `"none"` — 讓前端標示是 AI hint 給的還是 base 推導的 |
| `sourceTypeResolved` | `true` / `false` — 提示「來源類型是否有效解析」 |
| `upgradeTargetUnresolved` | `true` / `false` |
| 既有 `matched` / `lowConfidence` / `unmatched` | 維持不變 |

新增對應單元測試（`cargo test --lib build_conversion`）。

### P4 — BD Manager Conversion UI — Issue navigator

#### P4-A Issue summary panel（Draft detail 頁）

Draft detail 頁「轉成 1.0」成功後，在 conversion result 區塊新增一個 **Issue Summary Panel**：

```
⚠ 3 個問題需要處理（剩餘問題解決前無法發布）
  Skills    ✓ 全部匹配
  裝備      ⚠ 2 個問題 — 1 低信心、1 未匹配
  區域提示  ⚠ 1 個問題 — 未匹配
  [展開問題清單 ↓]
```

問題清單展開後每列：

```
⚠ 弓（主武器）— baseRef 「短弓」低信心
  → 建議：Bows|Short_Bow（信心 72%）、Bows|Crude_Bow（53%）
  [前往修正]
```

- `[前往修正]` 點擊後：若 1.0 candidate 編輯表單已開啟，捲動並高亮對應欄位；若尚未開啟，先開啟編輯表單再定位。
- 每次「發布 1.0」被阻擋時，Issue Summary Panel 重新顯示剩餘問題數（不再重新跑 conversion，只刷新 validation 狀態）。

#### P4-B Per-field 狀態指示（1.0 candidate 編輯表單）

在現有編輯表單各欄位旁補 inline status indicator：

- `gemRefs` picker 旁：各 gem chip 顯示 ✓ matched / ⚠ lowConfidence / ✗ unmatched 小標記
- `baseRefs` picker 旁：同上
- `affixes` card list：card 左側顯示 conversion status icon（matched / low-confidence / unmatched）；affix 卡如果 `sourceType` 來自 hint 但未能驗證，顯示灰色 ⚠
- `areaRef` picker（extraHints）：旁邊顯示 conversion status

這些 status indicator 使用既有 conversion diagnostics 資料（不額外打 IPC）；初次 conversion 後寫入 component state，使用者每次修改後 status 改為「使用者已選擇」（移除 ⚠ 狀態）。

#### P4-C `candidateUpgradeByAffix` 提示

若 conversion 回傳了 `candidateUpgradeByAffix`（P3-C），在 gear plan edit form 的「升級依據」下拉旁顯示一條提示：

```
AI 草稿標記「{{ affix label }}」為升級依據詞綴。確認後設為升級依據。
[確認] [忽略]
```

按 [確認] → 設定 `upgradeByAffix`；按 [忽略] → 清除提示，保持「依底材等級升級」預設。

### P5 — 文檔同步

| 文檔 | 更新內容 |
|------|----------|
| `docs/BUILD_JSON_DRAFT.md` | 補充 `gear[].category`、`affixes[].source`、`affixes[].upgradeTarget` 欄位說明；更新「入庫與校驗」表格；更新「Draft → 1.0 轉換」六步說明 |
| `docs/CREATE_BUILD.md` | 更新流程步驟 7（轉換結果說明）補 Issue Summary Panel；補「槽位覆蓋範圍」說明 |
| `docs/USER_GUIDE.md` | BD Manager Import / conversion section 補 Issue navigator 使用方式 |
| `docs/ARCHITECTURE.md` | `build_conversion.rs` 條目補 category hint / source parse / upgradeTarget candidate 說明 |
| `docs/SPRINTS.md` | 本 task 狀態欄 |

### Non-goals

- 不要求 AI 輸出 catalog slug（`gemRefs`、`baseRefs`、`modFamily`）。
- 不在 import 時做 catalog 查詢（import 只做結構驗證；catalog 匹配仍在「轉成 1.0」步驟）。
- 不改 published 1.0 schema 的任何 breaking 欄位。
- 不加 AI API / LLM 呼叫。
- 不實作 I032-03 舊發布 gate。
- 不重寫 BD Manager 主要 edit form layout。
- `desecrated` source type 仍不出現在 BD Manager UI（維持 I032-04 follow-up 2 決策）。

## 驗證方式

- 用三語 AI prompt（zh-CN / zh-TW / en 各一份）配合範例攻略片段，確認 AI 輸出的 draft JSON 含有 `category`、`affixes[].source`、`affixes[].upgradeTarget` 欄位，且內容合理。
- `npm.cmd run check:build-draft-schema`：帶有新欄位的 draft JSON 通過驗證；沒有新欄位的舊 draft JSON 也通過驗證（向後相容）。
- 用含模糊 category hint（如「弓」、「Bow」、「Wands」）的 draft 做 conversion smoke：conversion result 顯示 `categorySlugSource: "categoryHint"`，BD Manager gear plan 帶有正確 `categorySlug`。
- 用含 `"source": "精髓"` 的 draft affix 做 conversion：affix 轉出正確 `sourceType: "essence"`。
- 用含 `"upgradeTarget": true` 的 draft affix 做 conversion：若匹配成功，Issue Summary Panel 顯示「確認 upgradeByAffix」提示；若匹配失敗，Panel 顯示 `upgradeTargetUnresolved` warning。
- Issue Summary Panel：有未匹配項時 Panel 列出問題，[前往修正] 捲動定位；所有問題修正後 Panel 顯示「可以發布」；發布成功。
- `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build` Pass；`cargo test --lib` Pass；`cargo clippy -- -D warnings` Pass。

## 成功標準

- 外部 AI 用更新後的三語 prompt 生成的 draft JSON，conversion 時 `categorySlug` 推導成功率明顯提升（至少弓 / 法杖 / 權杖 / 身甲 / 頭盔 / 戒指 / 項鍊 / 腰帶等常見類型 `categoryHint` 路徑能命中）。
- Draft 帶有 `source: "精髓"` 的詞綴，conversion 後能自動帶 `sourceType: "essence"`，不再需要使用者手動切 sub-tab 補。
- `upgradeTarget` 詞綴若匹配成功，使用者只需確認一下即完成 `upgradeByAffix` 設定，不必從頭在下拉中選。
- Issue Summary Panel 讓使用者能一眼看到剩餘問題數與類別，`[前往修正]` 捷徑可直接跳到問題欄位，不必自行掃描整個表單。

## 需要同步哪些文檔

見 Scope P5。

## Dependencies

| Task | Status | Summary |
|------|--------|---------|
| I032-01 | Done | AI prompt pack，draft-1 schema SOT，三語 prompt |
| I032-04 | Done | Draft-1 → 1.0 conversion pipeline、BD Manager conversion UI、followup 2–8 schema 擴充 |

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-26 | 新欄位為 optional、不破壞現有 draft-1 驗證 | 外部 AI 可能不填新欄位；缺欄位時 conversion fallback 到舊行為即可 |
| 2026-05-26 | category hint 不蓋掉高信心 base-derived categorySlug | base match 通常比自由文字 category 更精確；只有 base 失敗才用 hint 補救 |
| 2026-05-26 | `candidateUpgradeByAffix` 需使用者確認、不自動寫入 | `upgradeByAffix` 語意強（影響 Equipment 卡顯示方式），AI hint 可能誤判；使用者確認比靜默覆寫安全 |
| 2026-05-26 | Issue navigator 使用 conversion diagnostics 資料、不重打 IPC | conversion 只在「轉成 1.0」時執行；navigator 讀 component state，不引入額外後端查詢 |
| 2026-05-26 | prompt 移除「只寫非生存向槽位」限制 | I032-04 已完整支援所有 10 個 slot；舊限制導致 BD 攻略常見的 body / helm 詞綴被遺漏 |

## 成果

### P1 + P2（2026-05-26）

**Draft-1 schema 新增三個 optional 欄位**：
- `gear[].category`：物品大類自由文字，conversion 用來輔助推導 `categorySlug`（category hint 路徑）
- `affixes[].source`：詞綴來源提示（`"normal"` / `"essence"` / `"perfect_essence"` 或原文字串）
- `affixes[].upgradeTarget`：升級依據詞綴標記，最多一條

**三語 prompt 更新**（`draft.promptVersion` 仍為 **`"1"`**，僅增欄位說明與示例）：
- 新增上述三個欄位的說明段落與 AI 填寫指引
- 移除「只寫非生存向槽位」限制 → 改為「所有攻略明確提及需要特定底材或詞綴的槽位都要寫」
- 示例 JSON 加入 `category`、`source`、`upgradeTarget` 欄位
- 明確禁止 AI 編造 catalog slug / modFamily / baseRef

**文檔更新**：
- `docs/BUILD_JSON_DRAFT.md`：`gear` 結構補 optional 欄位表格、Draft→1.0 轉換第 4–5 步補說明（`promptVersion` 維持 `"1"`）
- `docs/SPRINTS.md`：ad-hoc-016 狀態更新為 In Progress

### P3（2026-05-26）

**`build_conversion.rs` conversion pipeline 強化**：

**P3-A — Category hint → `categorySlug`（`resolve_category_slug_from_hint`）**：
- 新增 `normalize_hint_text` 純函式：lowercase + 過濾非 alphanumeric（保留 CJK 字符）
- 新增 `resolve_category_slug_from_hint` 純函式：繁中 / 簡中 / 英文對照表，35+ entry 涵蓋所有主要裝備類型（弓 / 法杖 / 權杖 / 四分杖 / 身甲 / 頭盔 / 手套 / 靴 / 戒指 / 項鍊 / 腰帶 / 箭袋 / 各單手雙手武器 / 盾 / 圓盾 / 焦點 / 弩等）
- `convert_gear()` 在 base-match 失敗後，先試 `gear[].category`，再試 `gear[].label` 作 hint；hint 命中時同步更新 `derived_slot`
- 高信心 base-derived `categorySlug` 不被 hint 覆蓋

**P3-B — Source type 解析（`parse_source_type`）**：
- 新增 `parse_source_type` 純函式：映射 normal / 基礎 / 基础 / 普通 / 一般 → `"normal"`；essence / 精髓 / 精华 / 精華 → `"essence"`；perfect_essence / 完美精髓 / 完美精华 / 完美精華 → `"perfect_essence"`；無法識別 → `None`
- affix 迴圈改讀 `affixes[].source`（P1 新欄位）並用 `parse_source_type` 解析；無法解析時記 `log::warn!` + 推 `sourceTypeUnresolved` diagnostic，並 fallback 至舊 `sourceType` pass-through（backward compatible）
- 若 `source` 欄位不存在，維持舊 `sourceType` pass-through 行為

**P3-C — `upgradeByAffix` candidate（`candidateUpgradeByAffix`）**：
- affix 迴圈改為 `for` 迴圈以追蹤 mutable 狀態
- `upgradeTarget: true` 且 catalog 匹配成功 → 首個命中 affix 的 `(modFamily, generationType, sourceType, template)` 寫入 `candidateUpgradeByAffix` 回傳欄位（前端確認後再寫入 `upgradeByAffix`）
- `upgradeTarget: true` 但匹配失敗 → 推 `upgradeTargetUnresolved` warning diagnostic

**P3-D — Diagnostic 補齊**：
- 每個 gear item 推一條 `categorySlugSource` diagnostic（status: `"baseMatch"` / `"categoryHint"` / `"none"`；source == "none" 時 severity 為 warning）
- `sourceTypeUnresolved`（per-affix）、`upgradeTargetUnresolved`（per-gear）diagnostic 前端可直接 filter by status 消費
- gear JSON 增加 `categorySlugSource` 欄位（badge 顯示用）與 `candidateUpgradeByAffix`（upgrade 提示用）

**單元測試**：
- `resolve_category_slug_covers_common_types`：24 個 assertions 驗證繁中 / 簡中 / 英文 / 空白
- `parse_source_type_normalizes_all_variants`：18 個 assertions 驗證所有別名與 unrecognised case

**文檔更新**：
- `docs/ARCHITECTURE.md`：`convert_build_draft` 條目補 P3 三個新函式說明
- `docs/SPRINTS.md`：ad-hoc-016 狀態更新

### P4（2026-05-27）— BD Manager Conversion UI

**P4-A — Issue Summary Panel**（`ConversionIssueSummary.tsx`）：
- Draft detail 自動轉換後顯示可折疊 Issue Summary；按 domain 統計 matched / low-confidence / unmatched / warnings
- 展開清單每列含 diagnostic path、建議 `matchedRef`、`[前往修正]` → `ConversionDiagnosticsProvider.scrollToPath`
- 發布被阻擋時仍顯示剩餘 open issues（讀 component state，不重跑 conversion）

**P4-B — Per-field 狀態**（`ConversionDiagnosticsContext` + `ConversionStatusBadge`）：
- `ConversionFieldShell` / `prefixClassName` / `fieldClassName` 高亮 gem、底材、詞綴、區域欄位
- gem chip、底材 label、詞綴 chip、區域名稱旁顯示 ⚠ / ✗（open diagnostic 時）；使用者編輯後 `clearPrefix` / `clearPath` 移除標記
- 詞綴 diagnostic path：`affixes[n].template` / `.modFamily` / `.sourceType`（含 `sourceTypeUnresolved`）

**P4-C — `candidateUpgradeByAffix` 與 template 確認**（`GearPlanEditForm.tsx`）：
- `candidateUpgradeByAffix` 確認 / 忽略條
- 低信心 template：`templateMatchPending` + `draftSourceLabel` chip；橫幅以 **當前 UI locale** catalog label 顯示；**確認模板匹配** 經 `resolveAffixPickerOption`（含同 `modFamily` 多模板消歧：compact + 語意 token 如 projectile↔投射物）

**P3 延伸（2026-05-27）— Template 匹配**（`build_conversion.rs` + `gearCatalogUtils.ts`）：
- `AffixTemplateIndex` 取代僅 `modFamily` 匹配；exact / contains / Levenshtein 低信心
- `localize_affix_template_entry` + `pick_best_affix_template_entry`：雙 locale index（草稿 language vs `areas_loader_locale`）
- 單元測試：`pick_best_affix_template_disambiguates_projectile_vs_attack`

### P5（2026-05-27）— 文檔同步

- `docs/BUILD_JSON_DRAFT.md`：Draft→1.0 第 5–7 步、template 匹配與編輯期欄位
- `docs/CREATE_BUILD.md`：步驟 7–9、Issue Summary、槽位 / 新 draft 欄位
- `docs/USER_GUIDE.md`：Draft 轉換與 Issue navigator
- `docs/ARCHITECTURE.md`：`convert_build_draft`、diagnostics UI
- `docs/SPRINTS.md`：本 task Done
- `prepareBuildForSave`：剝離 `templateMatchPending`、`draftSourceLabel`、`candidateUpgradeByAffix`、`categorySlugSource`
