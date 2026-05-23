# ad-hoc-008 Client.txt native file picker

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-008 Overlay Client.txt 原生文件選擇 |
| Parent item | —（Sprint 5 ad-hoc，無 parent item） |
| Sprint | Sprint 5 |
| Status | Done |
| Dependencies | 無（`rfd` 已於 I032-02 引入） |

## 需求

Overlay **設定**頁選擇 `Client.txt` 時，應與 BD Manager **Import** 相同：使用 **系統原生檔案對話框**，而非僅手動貼上路徑。

## Scope

- Overlay IPC：`pick_client_txt_path` → `rfd` 選 `.txt`（預設檔名 `Client.txt`），回傳絕對路徑；取消 → `null`。
- `SettingsPanel`：Client.txt 路徑旁 **瀏覽…** 按鈕；保留文字框與 **自動偵測**。
- 共用 `src-tauri/src/file_dialog.rs`（JSON / Client.txt picker），BD Manager Import 改呼叫同一模組。
- 更新 `watcherStatusView`／`USER_GUIDE` 文案（「瀏覽…」）。

Non-goals：

- 不移动／删除所选文件（与 Import 不同）。
- 不强制档名必须为 `Client.txt`。
- 不改 walkthrough 流程（仍依赖自动侦测完成引导）。

## 執行計劃

1. 新增 `file_dialog.rs`；`build_draft::pick_and_import` 改用 `pick_json_file`。
2. Overlay `pick_client_txt_path` command + `src/api/tauri.ts`。
3. `SettingsPanel` UI + 文案。
4. `ARCHITECTURE.md` IPC 表、`USER_GUIDE.md`。
5. `npm run build`、`cargo clippy`。

## 驗證方式

- 設定 → **瀏覽…** → 选 `Client.txt` → 路径填入 → 储存 → 重启 overlay 路径仍在。
- **自動偵測** 行为不变；取消对话框不改变路径。
- `npm.cmd run check:encoding`、`npm.cmd run build`；Rust `cargo clippy -- -D warnings`。

## 成功標準

- 玩家可在 Overlay 设定内用与 Import 一致的原生 UI 选择 Client.txt，无需复制路径。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（IPC 表）。
- `docs/USER_GUIDE.md`（设定 Client.txt 说明）。
- `docs/SPRINTS.md` 與本 task doc。

## 決策記錄

- **2026-05-23**：与 BD Manager Import 同栈（`rfd`）；仅 Overlay 设定页，walkthrough 不改。
- **2026-05-23 Accept**：`overlay.log` 见浏览选档 → `settings.saved` → watcher 按新路径重启；`build` / `clippy` / `check:encoding` 通过。

## 成果

- `src-tauri/src/file_dialog.rs`：`pick_json_file`、`pick_client_txt_file`（`rfd`）
- `build_draft.rs`：Import 改用共用 `pick_json_file`
- Overlay IPC：`pick_client_txt_path`；`src/api/tauri.ts` → `pickClientTxtPath`
- `SettingsPanel`：**瀏覽…** + **自動偵測**；`watcherStatusView` 文案
- `docs/ARCHITECTURE.md`、`docs/USER_GUIDE.md`
- 验证：`npm run build`、`check:encoding`、`cargo clippy` 通过
