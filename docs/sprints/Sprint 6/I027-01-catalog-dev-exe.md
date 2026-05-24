# I027-01 Catalog Dev third exe and dev --target

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I027-01 Catalog Dev 第三 exe 与 dev `--target` |
| Parent item | I027 Catalog 开发维护 UI |
| Sprint | Sprint 6 |
| Status | Planned |
| Dependencies | 无 |

## 需求

新增 **第三 dev binary** **`poe2-catalog-dev`**（**不纳入玩家发布包**），并提供 dev 启动编排：可单独或组合启动 overlay、BD Manager、catalog-dev。

## Scope

- 新增 Rust binary / `tauri.catalog-dev.conf.json`（或等效命名，Step 4 定案）。
- 前端入口：独立 Vite HTML（如 `catalog-dev.html` + `src-catalog-dev/`，Step 4 定案目录）。
- **v1 唯读**：浏览 `data/catalog.db` 中 areas catalog（至少：区名列表 + 选中 entry 的 hint / townHint / rewards 摘要）；gems / modifiers 等可 Phase 2 占位。
- 扩展 dev 脚本：`npm run tauri -- dev --target overlay|bd-manager|catalog-dev|all`（默认 `all` = Vite + 所选 exe）；现有双 exe 行为保持兼容。
- 打包／便携脚本 **不** 复制 `poe2-catalog-dev.exe`（与 I027 不发布一致）。
- Diagnostic log：catalog-dev 独立 log 文件（对齐 ad-hoc-007 模式，Step 4 定 target 名）。

Non-goals：

- **不** 在本 task 实现 catalog.db **写入** UI（I027-02）；ad-hoc-009 的 Overlay dev 写入走 Overlay IPC。
- 不实现 poe2db 抓取（I029-01）。
- 不改变 Overlay / BD Manager 玩家可见功能。

## 驗證方式

- `npm.cmd run tauri -- dev --target catalog-dev`：仅启动 Vite + catalog-dev exe，可浏览 areas 列表与详情。
- `--target all`：overlay + bd-manager + catalog-dev 同启（或 Step 4 定 `all` 默认子集）。
- `--target overlay`：行为与现 dev 一致（仅 overlay，或 overlay+bd-manager 若 Step 4 定 backward compat）。
- `npm.cmd run build` / release build：产物 **不含** catalog-dev exe 于便携包。
- `npm.cmd run check:encoding`；Rust 变更 `cargo clippy -- -D warnings`。

## 成功標準

- 维护者有专用 **catalog-dev** 桌面壳读 `catalog.db`；dev `--target` 可控制启动哪些 exe。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（第三 binary、dev 编排、`--target` 表）。
- `README.md` 开发命令（若 ARCHITECTURE 已有可只链 ARCHITECTURE）。
- `docs/SPRINTS.md` 与本 task doc。

## Dependencies

- 无。

## 決策記錄

（Step 4／5 填写）

## 成果

（Step 4／5 填写）
