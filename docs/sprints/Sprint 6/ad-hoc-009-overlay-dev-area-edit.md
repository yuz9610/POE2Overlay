# ad-hoc-009 Overlay dev area card inline edit

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-009 Overlay dev 区域卡 hint／rewards 内联编辑 |
| Parent item | —（Sprint 6 ad-hoc，无 parent item） |
| Sprint | Sprint 6 |
| Status | Done |
| Dependencies | 无 |

## 需求

在 Overlay **dev 模式**（`settings.devMode`）下，于 **区域卡 header** 提供可 **toggle** 的编辑按钮。开启后，卡片上的 **catalog hint** 与 **区域 rewards** 可内联编辑，变更 **自动保存**。

## Scope

### 可见性与 toggle

- 仅当 `devMode === true` 且区域卡展开（非 collapsed）时显示 header **编辑** toggle。
- Toggle 状态仅 **当前 session** 保存（建议 `sessionStorage`）；关闭 dev 模式或重启 overlay 后默认关。
- 不含 BD **`extraHint`**（build override）。

### 编辑语义（对齐 `area_hints.rs` 运行时）

| 当前区域类型 | 可编辑内容 | 持久化目标（`data/areas.json`） |
|--------------|------------|----------------------------------|
| **Map**（在野外图） | 本图 `hint` + 本图 `rewards`（不含 town 标签奖励） | 对应 map entry 的 `hint` / `rewards` |
| **Town**（在城镇） | **hint** → 上一张 map 的 **`townHint`**；**rewards** → 上一张 map 上 town 标签项 | **上一张 map** entry 的 `townHint` + 该 map 的 town rewards |

**Town 模式写回细则**：

- 编辑 **hint** → 只写 **`maps[previousMap].townHint`**，不改 `town.defaultHint`。
- 新增 **reward**（例：label `NPC`、text `reward1`）→ 写 **`{当前 town 名}-NPC`**（例：`皆伐營地-NPC`）；若 label 已符合 town 匹配规则则原样写入。
- UI 可显示短 label（`NPC`），保存时必须带 town 前缀（见 [AREAS_JSON.md § Town 模式 reward 的 label 正規化](../AREAS_JSON.md#town-模式-reward-的-label-正規化)）。

- Rewards 支持 **增、删、改**（label / text / priority；`taskId` 可留空或 Step 4 定案）。
- 自动保存：debounce 后写盘；成功／失败有轻量 UI 反馈（如 header 旁 saved / error）。

### 尚无 catalog 配置的 area

- 若进入一张 **尚未在 areas catalog 配置** 的 map（watcher 可能已 ERROR「area not found」），dev 编辑模式下保存后应在 **`data/areas.json` 创建新的 map config**（含 hint / rewards / townHint 等 Step 4 定案的最小字段）。
- 保存后触发 areas catalog **热重载**（写 JSON → 更新 `catalog.db` 或等效 reload，使 overlay 立即反映；具体实现 Step 4 在 task doc「实作要点」定案，须避免下次 JSON import 覆盖 dev 编辑）。

### Rust / IPC

- 新增 Tauri command（名称 Step 4 定案，如 `save_area_catalog_dev_edit`）：接收 area 上下文（当前 area、previous map、编辑 payload）→ 读写 `data/areas.json` → reload hints。
- Diagnostic log：`overlay-rust-catalog`、`overlay-ui-app`；task doc 验收对照表在 Step 4 填写。

Non-goals：

- 非 dev 模式下的任何编辑 UI。
- 编辑 BD `extraHints` 或 build JSON。
- Overlay compact 浮球 toast 内联编辑（仅完整区域卡）。
- Catalog Dev 第三 exe 的全量浏览／编辑（见 I027-01 / I027-02）。
- 赛季奖励已并入 `areas.json`（`label: "赛季奖励"`）；不再单独维护 sidecar。

## 驗證方式

- dev 模式开 → 区域卡 header 见编辑 toggle；关 dev 模式不可见。
- **Map**：改 hint / 增删 reward → 自动保存 → 换区再回来内容仍在；`data/areas.json` 对应 entry 已更新。
- **Town**：从 map A 进 town T → 改 hint 写入 A 的 `townHint`；新增 reward label `NPC` → JSON 中为 `T-NPC`（完整 town 名 + `-` + 短 label）。
- **无 config 的新 map**：dev 编辑保存后 `areas.json` 出现新 entry；overlay 不再仅显示 placeholder。
- Toggle 刷新页面后恢复关（session 级）。
- `npm.cmd run check:encoding`、`npm.cmd run build`；Rust 变更补 `cargo clippy -- -D warnings`。

## 成功標準

- 维护者可在 dev 模式下于真实 overlay 区域卡快速改 catalog hint／rewards，无需离开游戏上下文手动改 JSON 文件结构。

## 需要同步哪些文檔

- `docs/AREAS_JSON.md`（dev 寫入約定；schema 已定案）
- `docs/ARCHITECTURE.md`（新 IPC、dev 编辑与 `areas.json` / catalog reload 数据流）。
- `docs/USER_GUIDE.md`（dev 模式区域卡编辑一句说明，或 dev 小节）。
- `docs/SPRINTS.md` 与本 task doc。

## Dependencies

- 无。

## Open questions（Step 4 定案）

- ~~无 config 新 map：如何推断 section / town~~ → 已定案，见 [AREAS_JSON.md § 維護與 dev 寫入約定](./AREAS_JSON.md#維護與-dev-寫入約定v1)
- JSON 写盘后 `catalog.db` 更新策略：单 area patch vs 触发 `import_from_json_files`（建议后者，与 AREAS_JSON 一致）
- Town 编辑时无 `previous_map`：禁用 town 模式写入（AREAS_JSON 已定案）

## 決策記錄

| 日期 | 决策 |
|------|------|
| 2026-05-23 | Sprint 6 planning：仅 catalog hint + rewards；不含 extraHint。 |
| 2026-05-23 | Town 上下文编辑 **上一张 map → town** 的 hint（`townHint`）与 town 标签 rewards。 |
| 2026-05-23 | Rewards 可增删；toggle 仅 session；无 config 时保存即在 **`areas.json` 创建** entry。 |
| 2026-05-23 | **Schema v1** 定案：[AREAS_JSON.md](../AREAS_JSON.md) 为 SOT；新建 map 默认 `_DevPending` section + `待分配` town。 |
| 2026-05-23 | Town 模式：hint → 上一张 map `townHint`；新增 reward 短 label 自动加 `{town}-` 前缀（例 `NPC` → `皆伐營地-NPC`）。 |

## 执行计划

Plan confirmed by: 用户「开始执行」2026-05-23

- Rust：`save_area_catalog_dev_edit` 写 `areas.json` → `reimport_areas_catalog_from_json` → reload hints；`AreaEvent` 增 `isTown` / `previousMap` / `catalogEditMapName`
- Town reward label 写盘加 `{town}-` 前缀；town hint 写上一张 map 的 `townHint`
- 前端：`OverlayCard` dev toggle（sessionStorage）+ `AreaCatalogDevEditPanel` + debounce 600ms 自动保存
- 文档：`ARCHITECTURE.md` IPC、`USER_GUIDE.md` dev 说明

## 验收操作与 log 对照表

| 手動步骤 | 预期 log |
|----------|----------|
| 设定开 dev 模式 → 区域卡点 **编辑** | `overlay-ui-app` `area catalog edit toggle` |
| 改 hint 等 ~1s | `overlay-ui-app` `area catalog dev edit saved`；`overlay-rust-catalog` `dev edit save` |
| Town：从 map 进 town，新增 reward label `NPC` | JSON 中为 `{town}-NPC`；同上 save log |

建议：`$env:POE2OVERLAY_LOG='debug'`；`Get-Content logs/overlay.log -Tail 120 -Encoding utf8`

## 成果

**Accept 2026-05-23**

- Rust：`save_area_catalog_dev_edit`（`area_catalog_dev_edit.rs`）写 `data/areas.json` → `reimport_areas_catalog_from_json` → reload hints；`AreaEvent` 增 `isTown` / `previousMap` / `catalogEditMapName`。
- 前端：`OverlayCard` dev **编辑** toggle（`sessionStorage`）+ `AreaCatalogDevEditPanel` + debounce 600ms；town 模式写上一张 map 的 `townHint` 与 town 标签 rewards（label 自动加 `{town}-` 前缀）。
- 文档：`docs/AREAS_JSON.md`（schema SOT）、`ARCHITECTURE.md` IPC、`USER_GUIDE.md` dev 说明。
- 验收 log（`logs/overlay.log`）：`area catalog edit toggle`、`dev edit save`（map + town）、`area catalog dev edit saved`、保存后 `hot reload detected`。
- 同批 bundled fixes（非本 task scope，一并 commit）：`season_rewards.json` 并入 `areas.json`；`Q` priority；catalog hot reload（`areas.json` mtime）；Client.txt tail / town `previous_map`；hub-map 回城 `townHint` 显示。
