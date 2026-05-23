# ad-hoc-007 全项目 logging 模组与验收追溯

> **文檔目的**：Sprint 5 ad-hoc task — 建立可分级、可写入 log 文件、可对照手動验收的统一 logging 模组；覆盖现有 repo 全部程式路径；并固化 workflow 中「改动伴随 log → 手動操作 → agent 读 log 验收 → Accept 后 downgrade」规则。  
> **不負責**：PoE2 `Client.txt` 解析语义（`client_log.rs` / `log_parser.rs` 保持独立）；远程 logging；第三方 log 库。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-007 全项目 logging 模组与验收追溯 |
| Parent item | —（Sprint 5 ad-hoc，无 parent item） |
| Sprint | Sprint 5 |
| Status | Done |
| Dependencies | 无 |

## 需求

整体项目的 logging **不成体系**，难以用 log 追溯「发生了什么」：

- Rust 有 `app_log.rs` → `logs/overlay.log` / `logs/bd_manager.log`，但 coverage 不完整、target 不统一。
- 前端分散：`console.debug`（DEV only）、`overlayDevLog.ts`（内存 DevPanel）、`windowLayoutTrace.ts`（仅 layout IPC）——多数路径**进不了 log 文件**。
- Workflow 虽有 Diagnostic logging，但未要求 task doc 列出**手動验收步骤 + 预期 log**；Step 5 未要求 **agent 读取 log 文件** 对照验收。

本 task 目标：

1. **统一 logging 模组**（Overlay + BD Manager 前端；Rust 侧规范与 IPC）。
2. **全 repo 加 log**：现有所有 Rust 模块、Overlay 前端（`src/`）、BD Manager 前端（`src-bd-manager/`）在关键路径补齐分级 log。
3. **BD Manager 独立 log 文件**：前端经 IPC 写入 `logs/bd_manager.log`（与 Overlay 的 `overlay.log` 分离）。
4. **固化 workflow**：改动伴随 log；验收时人类做手動操作、agent **自行读取** `logs/*.log` 验证；Accept 后 downgrade 但仍保留足够追溯链。

与 Sprint 5 其他 task（I032、ad-hoc-005 等）**并行**，本 sprint **不区分优先级**。

## Scope

### 1. Logging 模组（基础设施）

| 层级 | 交付 |
|------|------|
| Rust | 泛化或扩展 trace IPC（例如 `trace_app_log`）；`app_log.rs` level / target 约定；BD Manager binary 仍用 `AppLogKind::BdManager` |
| Overlay 前端 | `src/app/appLog.ts`（或等价模块）：`trace` / `debug` / `info` / `warn` → IPC → `overlay.log` |
| BD Manager 前端 | `src-bd-manager/appLog.ts`（或共享包）：同上 → `bd_manager.log` |
| DevPanel | `overlayDevLog.ts` 可选**镜像**重要行；**SOT 为文件 log**，非内存 buffer |

**Level 策略**（Accept 后仍遵守）：

| Level | 用途 | Release 默认 | Step 4 验收期 |
|-------|------|--------------|---------------|
| `error` / `warn` | 失败、降级、罕见异常 | 保留 | 保留 |
| `info` | 可追溯里程碑（启动、IPC 结果摘要、状态切换、save/load、area/profile 变更） | 保留 | 保留并补充 |
| `debug` | 分支、中间状态、payload 摘要 | 需 `POE2OVERLAY_LOG=debug` | 鼓励加满 |
| `trace` | 高频细粒度 | 仅 debug 环境 | 排查用 |

环境变量：**`POE2OVERLAY_LOG`**（`error` / `warn` / `info` / `debug` / `trace`）；勿文档化 `RUST_LOG` 为本项目主开关。

### 2. 全 repo log 覆盖（必须逐项完成）

Step 4 结束时，下列区域在**关键路径**均有合理分级 log（非每行代码，但足以还原用户操作与系统响应链）：

**Rust（`src-tauri/src/`）**

| 模块 / 文件 | Target 建议 | 至少应 log 的情境 |
|-------------|-------------|-------------------|
| `app_log.rs` / `lib.rs` | `app` | 启动、IPC 注册、致命初始化 |
| `watcher.rs` / `log_parser.rs` / `client_log.rs` | `watcher` / `client_log` | Client.txt 路径、tail 启停、area/character 变更摘要 |
| `settings.rs` / `profiles.rs` | `settings` / `profiles` | load/save、migration、profile 切换 |
| `window_state.rs` | `overlay-rust-window` | frame normalize、compact/ball、persist |
| `area_hints.rs` / `build_data.rs` | `area_hints` / `build` | hint 解析、build 加载失败 |
| `build_watcher.rs` | `build_watcher` | 监听到 build 变更 |
| `bd_catalog.rs` / `gem_data.rs` / catalog 子树 | `catalog` / `gem_data` / `storage` | 读 catalog、import、超时、迁移 |
| `overlay_hotkey.rs` | `hotkey` | 注册/触发摘要 |
| `bd_manager_main.rs` | `bd_manager` | BD Manager 启动、IPC 边界 |

**Overlay 前端（`src/`）**

| 区域 | Target 建议 | 至少应 log 的情境 |
|------|-------------|-------------------|
| `App.tsx` / `useOverlayData.ts` | `overlay-ui-app` | 启动、settings 应用、事件订阅 |
| `overlayWindowLayout/` | `overlay-ui-layout` | layout apply、smart-resize 门控 |
| `compactBallWindow.ts` / `compactWindowMode.ts` | `overlay-ui-compact` | minimize/restore、compact 切换 |
| `useCardStack.tsx` / cards | `overlay-ui-cards` | 卡片栈显著状态变化 |
| `SettingsPanel` 等设置 UI | `overlay-ui-settings` | 用户保存设置、watcher 路径变更 |
| 其他 `src/app/`、`src/cards/`、`src/components/` | 按域命名 | 用户可见操作与 IPC 调用结果 |

**BD Manager 前端（`src-bd-manager/`）**

| 区域 | Target 建议 | 至少应 log 的情境 |
|------|-------------|-------------------|
| `App.tsx` / `main.tsx` | `bd-ui-app` | 启动、路由/视图切换 |
| `useBuildList.ts` / `BuildListView.tsx` | `bd-ui-list` | 列表加载、打开 build |
| `useBuildEditor.ts` / `BuildDetailView.tsx` | `bd-ui-editor` | load/save、diskUpdated、错误态 |
| catalog / gear / skill 面板 | `bd-ui-catalog` 等 | 加载 catalog、用户编辑显著动作 |

**收敛 / 迁移**

- 删除或替换仅 `console.debug` / DEV-only 且应持久化的路径（如 `overlayWindowLayout/log.ts`）。
- `windowLayoutTrace.ts` 并入统一 logger 或保留为 `fe-layout` 薄封装。
- `walkthroughLayoutLog.ts`、`compactModeDebug.ts` → 统一模组 + 正确 target。

### 3. Workflow 与模板（同 task 写回）

- `docs/PROJECT_WORKFLOW.md` § Diagnostic logging 扩展（手動验收表、agent 读 log、downgrade 矩阵）。
- `docs/AI_AGENT_PROMPTS.md` Step 4/5、`docs/AI_AGENT_SETUP.md`、`docs/sprints/TASK_TEMPLATE.md`、`.cursor/rules/workflow.mdc` 摘要同步。
- `docs/ARCHITECTURE.md` logging 专节（target 表、读 log 命令、Overlay vs BD Manager 文件）。

Non-goals：

- 不引入 HTTP / 外部 log 服务。
- 不改变 `Client.txt` 解析规则或向 log 写入完整 Client 行（仍由现有 dev 事件 / 摘要策略）。
- 不在本 task 改 PoE2 游戏 log 本身。

## 验证方式

### 模组 smoke

```pwsh
# Overlay
$env:POE2OVERLAY_LOG='info'; npm.cmd run tauri -- dev
# 冷启动、切换 profile、最小化浮球、打开设置 → logs/overlay.log 有连续 fe-* / watcher / settings 链

# BD Manager（dev 入口依 repo 脚本）
$env:POE2OVERLAY_LOG='debug'; npm.cmd run tauri -- dev
# 打开列表、编辑、保存 → logs/bd_manager.log 有 bm-* 链，且 overlay.log 无 BD Manager 前端行
```

### 全 repo 覆盖 checklist

Step 4 成果须附 **Coverage checklist**（上表每一行 Done / N/A + 理由）。

### 构建

- `npm.cmd run check:encoding`
- `npm.cmd run build`
- `cd src-tauri; cargo clippy -- -D warnings`

## 验收操作与 log 对照表（Step 4 填完整版）

人类手動验收时按下列步骤操作；agent **自行读取** log 文件对照（无需人类粘贴 log）。

| # | 手動步骤 | 预期 log（文件 / target / 关键字） | 最低 level |
|---|----------|--------------------------------------|------------|
| 1 | Overlay 冷启动 | `overlay.log` · `overlay-rust-app` · `logging initialized` | info |
| 2 | 切换 profile | `overlay.log` · `overlay-ui-app` / `overlay-rust-profiles` · switch / active | info |
| 3 | 最小化浮球再 Alt 还原 | `overlay.log` · `overlay-ui-compact` · minimize / restore | info |
| 4 | BD Manager 打开 build 并 save | `bd_manager.log` · `bd-ui-editor` · load / save | info |
| 5 | 切换 profile | `overlay.log` · `overlay-rust-profiles` · switch | info |
| 6 | 换区 | `overlay.log` · `overlay-ui-app` · area.changed | info |
| 7 | 设置页保存 | `overlay.log` · `overlay-ui-settings` · settings.saved | info |
| 8 | BM 列表加载 | `bd_manager.log` · `bd-ui-list` · loaded | info |

Agent 读 log 示例：

```pwsh
Get-Content -Path logs/overlay.log -Tail 120 -Encoding utf8
Get-Content -Path logs/bd_manager.log -Tail 80 -Encoding utf8
```

### Step 5 验收结果（Accept 2026-05-22）

| # | 结果 | 备注 |
|---|------|------|
| 1 | Pass | `overlay-rust-app: logging initialized`、`overlay-ui-app: bootstrap.complete` |
| 2 / 5 | N/A | 仅 1 个 profile，无法验证切换链 |
| 3 | Pass | `overlay-ui-compact: minimize.begin` / `restore.begin`（含 Alt 还原） |
| 4 | Pass | `bd-ui-editor` load/save + `bd-rust-build: save_build_info` |
| 6 | Pass | `overlay-ui-app: area.changed` |
| 7 | Pass | `overlay-ui-settings: settings.saved`（16:59:30） |
| 8 | Pass | `bd-ui-list: loaded` |

Accept 后已将 `work-area`、`layout.apply.*`、`drag.moved`、window persist 细粒度链等 verbose `info` **downgrade 为 `debug`**；里程碑（bootstrap、area、minimize/restore.begin、settings.saved、BM load/save）保留 `info`。

## 成功标准

- 统一模组可用；Overlay / BD Manager 各写各自 log 文件。
- 上表 **全 repo 覆盖** checklist 全部 Done（或 N/A 有书面理由）。
- 任意 Sprint 5 task 的 Step 5 可按 workflow 用 log 对照手動步骤验收。
- Accept 后 downgrade：`info` 仍能还原主操作链；无永久 `trace` 洗版。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（logging SOT）
- `docs/PROJECT_WORKFLOW.md`
- `docs/AI_AGENT_PROMPTS.md`、`docs/AI_AGENT_SETUP.md`
- `docs/sprints/TASK_TEMPLATE.md`、`.cursor/rules/workflow.mdc`
- `docs/SPRINTS.md`、本 task doc

## Dependencies

- 无。

## Open questions

| 日期 | 问题 | 决议 |
|------|------|------|
| 2026-05-22 | 是否覆盖全 repo？ | **是** — 本 task scope 含现有 repo 全部程式 |
| 2026-05-22 | BD Manager log 文件 | **`logs/bd_manager.log`**，与 overlay 分离 |
| 2026-05-22 | 验收时谁读 log？ | **Agent 自行读** workspace 内 log 文件 |

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-22 | Sprint 5 并行，不区分 ad-hoc-007 与 I032 优先级 | 人類确认 |
| 2026-05-22 | Accept 后 downgrade 但不删 milestones | 保留追溯、控制体积 |

## Execution plan（已确认 2026-05-22）

1. Rust `trace_app_log` + Overlay/BD Manager IPC；删除 `trace_window_layout`。
2. Rust 全模块 target → `{binary}-{layer}-{module}`；补 `log_tail`、`collection_tasks`、`process_stats` 等缺口。
3. 新建 `src/shared/appLog.ts`；迁移 layout/compact/walkthrough 分散 log。
4. Overlay 前端 milestone log（`useOverlayData`、`App`、`Settings` 经 saveSettings、`useCardStack` 等）。
5. BD Manager 前端 log（`App`、`useBuildList`、`useBuildEditor`、`useBdCatalog`）。
6. 文档 + `npm run build` + clippy；**不 commit**（等 Step 5）。

## Coverage checklist

| 区域 | Status | 备注 |
|------|--------|------|
| `app_log.rs` / `lib.rs` | Done | `trace_app_log`、IPC 注册 |
| `watcher.rs` / `log_tail.rs` | Done | tail rotate debug |
| `settings.rs` / `profiles.rs` | Done | rename + 既有 milestone |
| `window_state.rs` | Done | `overlay-rust-window` |
| `area_hints.rs` / `build_data.rs` / `build_watcher.rs` | Done | build_watcher 按 build_file 分 target |
| `catalog` 子树 | Done | `overlay-rust-catalog` |
| `overlay_hotkey.rs` | Done | `overlay-rust-hotkey` |
| `collection_tasks.rs` / `process_stats.rs` | Done | 补 log |
| `bd_manager` setup | Done | `bd-rust-app` / `bd-rust-watcher` |
| `client_log.rs` / `log_parser.rs` | N/A | 摘要由 watcher 记录 |
| `sync_util.rs` / `paths.rs` | N/A | 无运行时路径 |
| Overlay `src/shared/appLog.ts` | Done | 共享模组 |
| Overlay UI 关键路径 | Done | app/layout/compact/settings/cards/walkthrough |
| BD Manager UI | Done | app/list/editor/catalog |
| Workflow 文档 | Done | 上一轮已写回；本 task 同步 ARCHITECTURE / ad-hoc-006 表 |

## 成果

- **`src/shared/appLog.ts`**：`appLog.trace|debug|info|warn|error` + `traceOverlayWindowSnapshot`。
- **Rust `trace_app_log`**：Overlay + BD Manager 均注册；**已删除** `trace_window_layout`。
- **Target 三段式 rename**（不双写）：`overlay-rust-*`、`overlay-ui-*`、`bd-rust-*`、`bd-ui-*`。
- **前端迁移**：`windowLayoutTrace.ts` 删除；`compactModeDebug` / `walkthroughLayoutLog` / `overlayWindowLayout/log` → `appLog`。
- **BD Manager**：`trace_app_log` IPC；`bd_manager.log` 写 `bd-ui-*` / `bd-rust-*`。
- **验证**：`npm.cmd run check:encoding`、`npm.cmd run build`、`cargo clippy -- -D warnings` 通过。
- **Accept 2026-05-22**：手動验收 + agent 读 log 对照表通过；verbose info 已 downgrade 为 debug。
