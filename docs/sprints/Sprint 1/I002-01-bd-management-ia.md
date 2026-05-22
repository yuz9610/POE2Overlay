# I002-01 BD 管理資訊架構

> **文檔目的**：本文件是 Sprint 1 task I002-01 的歷史記錄，保存 BD Manager IA、雙 exe 邊界、後續 task 切分與驗收結果。  
> **不負責**：最新雙應用架構以 [ARCHITECTURE.md](../../ARCHITECTURE.md) 為準；最新 workflow 規則見 [PROJECT_WORKFLOW.md](../../PROJECT_WORKFLOW.md)。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I002 BD 管理 |
| Sprint | Sprint 1 |
| Status | Done |
| Dependencies | 無 |

## 需求

維護者需要在 **獨立桌面應用** 裡瀏覽所有 BD、查看單份 BD 詳情、並 **就地編輯** `data/build/*.json`。編輯時需能查看某區域的 catalog 資訊，以決定是否加入 `extraHints` 等 override。

此模組與 **Client.txt 設定**、**遊戲中 Overlay** 分離；Overlay 對 build JSON **只讀**。角色使用哪份 BD 由 **Profile（I008）** 管理，不在 BD 管理內選擇或切換。

## Scope

本 task 要做：

- 定義 **PoE2 BD Manager** 為第二 exe、獨立一般視窗（非 overlay 穿透）。
- 定義 **列表** 與 **詳情／編輯** 兩個界面與導航。
- 定義 build 縮略、詳情、錯誤與空狀態；**不含** active build 選擇。
- 定義 **區域查看** 在 BD 編輯流程中的位置；最新 planning review 後不另設 I003 獨立 item，併入 I002 詳情／編輯 task。
- 定義與 Overlay **共用 `data/` 路徑**、共用 catalog／build 讀取；Overlay **只讀** build。
- 定義 **`cargo tauri dev` 同時啟動 Overlay 與 BD Manager** 的開發體驗目標。
- 與 [I008-01](./I008-01-profile-build-migration-semantics.md) 對齊邊界，並修正 sprint 中錯誤的 task 拆分。

本 task 不做：

- 不實作 BD Manager UI 或第二 binary。
- 不改 build 持久化或 Profile schema。
- 不新增獨立 area query IPC；若 BD 詳情／編輯需要區域 catalog，留給 I002-04 在該編輯脈絡內定義。

## 驗證方式

- 對照現有讀取 IPC：`list_build_files`、`load_build_info`、`reload_area_hints`；規劃寫入 IPC（如 `save_build_info`）留給 I002-04。
- 確認 I002-02～I002-05 可依此拆工；區域查看不再獨立拆為 I003。
- 確認已移除「在 BD 管理選 active build」的錯誤 task（原 I002-03a／I002-03b）。
- Review 與 I008 Profile build 無持久化衝突。

## 成功標準

- I002-02 能實作雙 binary shell 與 dev 同啟。
- I002-03 能實作列表界面。
- I002-04 能實作詳情與就地編輯。
- I002-04 能在 **編輯中 BD** 上下文下提供必要區域 catalog 與 `extraHints` 脈絡。
- ARCHITECTURE 已描述雙應用與資料邊界。

## 需要同步哪些文檔

- 本 task 文檔（決策與成果）。
- `docs/SPRINTS.md`（task 拆分修正）。
- `docs/ARCHITECTURE.md`（雙應用、共用 `data/`、Overlay 只讀 build）。
- `docs/BRAINSTORM.md`（I002 描述；I003 已於 re-review 後取消獨立 item）。
- [I008-01](./I008-01-profile-build-migration-semantics.md)（邊界對齊）。
- 玩家 `USER_GUIDE.md` **留待** I008-02（Profile 選 BD）與 I002-04（BD Manager 可用）實作後更新。

## Dependencies

無。與 [I008-01 Profile build 遷移語意](./I008-01-profile-build-migration-semantics.md) 已在 sprint 內對齊。

---

## 設計

### 產品形態：雙 exe，共用 data

| 可執行檔 | 用途 | 視窗特性 |
|----------|------|----------|
| **PoE2 Area Overlay**（現有） | 遊戲中區域卡、Build 卡片、Client.txt、Profile 設定 | 透明、可穿透、可置頂 |
| **PoE2 BD Manager**（新，如 `poe2-bd-manager.exe`） | 瀏覽／詳情／編輯 `data/build/*.json` | **一般桌面視窗**：不透明、可聚焦、正常點擊 |

兩進程 **共用同一 `data/` 目錄**（依 `paths.rs`：exe 同級 `data/` 或 dev 時 repo `./data`）。  
BD Manager **可寫** `data/build/*.json`；Overlay **只讀** build JSON（載入 profile 綁定的檔案顯示卡片，不提供編輯）。

```text
poe2-area-overlay.exe ──┐
                        ├── data/  (areas.json, build/*.json, profile/*.json, …)
poe2-bd-manager.exe   ──┘
```

### 與 Client.txt、Overlay 的邊界

| 模組 | 職責 | 寫 build JSON |
|------|------|---------------|
| Client.txt / 監聽（Overlay 設定） | 日誌路徑、watcher | 否 |
| Overlay 主界面 | 區域卡、Build 卡（依 `profile.buildFile`） | **否（只讀）** |
| **BD Manager** | BD 列表、詳情、編輯、區域輔助面板 | **是** |
| Profile build 選擇（I008-02） | 設定頁：目前角色綁哪份 BD | 否（寫 `profile.buildFile`） |

BD Manager **沒有**「設為當前角色 BD」「切換 active build」；**不需要** overlay 內入口（兩個 exe 獨立啟動）。

### BD Manager 界面 IA

應用內 **兩個界面**（list → detail，同窗口内導航）：

```text
PoE2 BD Manager（一般窗口）
│
├─ [1] 列表（Browse）
│     list_build_files + 每份 load_build_info 摘要
│     缩略：name、檔名、classes/ascendancy、tags、source、gameVersion
│     點一項 → 進入詳情
│
└─ [2] 詳情／編輯（Detail + Edit in place）
      完整 BuildInfo 展示 + 同頁編輯欄位（或結構化表單／JSON 編輯器，I002-04 定第一版）
      儲存 → 寫回 data/build/<file>.json
      └─ 區域資訊（嵌在詳情頁，屬 I002-04 編輯脈絡）
            選區域 → catalog：hint、townHint、rewards…
            顯示 **此 BD** 是否已有 extraHints override
            使用者決定是否新增／修改 override
```

**導航**：列表 ↔ 詳情 使用應用內路由或 view state；詳情頁提供「返回列表」。

### 列表縮略欄位

| 欄位 | 來源 |
|------|------|
| 顯示名 | `BuildInfo.name` |
| 檔名 | `list_build_files` 項 |
| 職業／昇華 | `BuildInfo.character` |
| 標籤 | `BuildInfo.tags` |
| 來源 | `BuildInfo.source`（site / author） |
| 語言／版本 | `language`、`gameVersion` |

載入失敗的檔案仍在列表顯示，標記錯誤，可進詳情看 parse 錯誤。

### Build 狀態 taxonomy（BD Manager 專用）

前端 derived；**不** 擴充 Rust event。

| 狀態 ID | 條件 | UI label | Severity |
|---------|------|----------|----------|
| `noBuildsInData` | `buildFiles.length === 0` | 尚無 BD 檔案 | info |
| `listItemOk` | 摘要載入成功 | （正常列） | ok |
| `listItemLoadFailed` | 單檔 `load_build_info` 失敗 | 載入失敗 | error |
| `detailLoading` | 進入詳情載入中 | 載入中… | info |
| `detailOk` | 詳情載入成功 | （正常編輯） | ok |
| `detailLoadFailed` | 詳情載入失敗 | 無法開啟此 BD | error |
| `saveInProgress` | 寫檔中 | 儲存中… | info |
| `saveFailed` | 寫檔 IPC 或驗證失敗 | 儲存失敗 | error |
| `diskUpdated` | 收到 `build-changed` 或外部改檔 | 磁碟已更新 | info |

**不含** `activeOk` / `fileMissing`（profile 綁定檔不存在）——那屬 **Overlay + I008** warning，不在 BD Manager 主流程。

### 重載與跨進程同步

| 事件 | BD Manager | Overlay |
|------|------------|---------|
| 使用者在 Manager **儲存** BD | 寫檔 → 可選本地刷新詳情 | `build_watcher` → `build-changed` → 若 profile 正用該檔則重載 |
| 外部編輯 `data/build/` | `build-files-changed` 刷新列表 | 同上 |
| `reload_area_hints` | Manager **不** 呼叫（不跑遊戲 hints 管線） | Profile 切換或 build 變更時由 Overlay 呼叫 |

BD Manager **不需要** `start_build_watcher` 才能工作；可訂閱 `build-files-changed` 刷新列表。Overlay 保留 build watcher 供遊戲中使用。

### 區域查看（併入 I002 編輯脈絡）

| 項目 | 決策 |
|------|------|
| 入口 | **僅** BD 詳情／編輯頁內的區域面板 |
| 上下文 | **正在編輯的 build 檔**，不是 profile 的 active build |
| Payload / UI 脈絡 | base hint、town hint、rewards、**該 BD** 的 `extraHints`、可選 collection 狀態（若需對照 Must）；由 I002-04 實作時決定是否需要新增 IPC |
| 不做 | 獨立頂層「區域搜尋」模組 |

### 共用讀取、狀態隔離

| | Overlay | BD Manager |
|---|---------|------------|
| Catalog 讀取 | ✓ | ✓（同一 Rust 模組／IPC） |
| `load_build_info` | ✓（`profile.buildFile`） | ✓（**editor 選中檔**） |
| 前端 state | `useOverlayData.buildInfo` | **獨立 hook**（如 `useBdManagerEditor`） |
| 寫 build | ✗ | ✓（I002-04：`save_build_info` 等待定義） |

### 技術架構（實作指引，I002-02）

**雙 binary，共享 library crate**（現有 `poe2_area_overlay_lib`）：

```text
src-tauri/
├── src/
│   ├── main.rs              # overlay bin（現有）
│   ├── bd_manager_main.rs   # BD Manager bin（I002-02 新增）
│   └── lib.rs               # 共用 commands
├── tauri.conf.json          # Overlay 窗口
└── tauri.bd-manager.conf.json   # BD Manager 窗口（或等價配置，I002-02 定案）
```

**前端**（I002-02 定案細節）：

- Vite 多入口：`index.html`（Overlay）、`bd-manager.html`（Manager）
- 或獨立 `src-bd-manager/` 目錄；共用 `src/api/tauri.ts`、`src/types.ts`

**BD Manager 窗口**（與 overlay 對比）：

| 屬性 | Overlay | BD Manager |
|------|---------|------------|
| `transparent` | true | false |
| `alwaysOnTop` | true | false |
| `decorations` | false | true（或自訂 chrome，但可正常操作） |
| 穿透 / Alt | 是 | **否** |

**開發同啟**（目標行為，I002-02 實作）：

```pwsh
npm.cmd run tauri -- dev
# 應同時啟動：Vite + Overlay + BD Manager 兩個 Tauri 進程
```

實作選項（I002-02 擇一並寫入 ARCHITECTURE）：

1. npm script 並行跑兩次 `tauri dev`（不同 config / `--bin`）
2. 單 `tauri dev` 配置啟動兩個 window label（若兩 app 合併為單 binary 則不符合「第二 exe」——**首選仍為雙 binary**）

**發佈打包**（I002-02 後）：

```pwsh
npm.cmd run tauri -- build
# 產出 overlay exe + poe2-bd-manager.exe（名稱 I002-02 定案）
```

### 與 I008 的邊界（已定）

- **Active build** = `profile.buildFile`，只在 Overlay／設定 Profile 區（I008-02）。
- BD Manager **不讀寫** `profile.buildFile`、`settings.buildFile`。
- Overlay **只讀** build；缺失檔 warning 見 I008-01。

### 現有 IPC 對照

| 需求 | 現有 | 備註 |
|------|------|------|
| 列表 | `list_build_files` | ✓ |
| 讀取 | `load_build_info` | ✓ |
| 寫回 | — | I002-04 新增 `save_build_info`（或等價） |
| Catalog／區域 | I002-04 若需要則在 BD 編輯脈絡內提供 | Manager 不跑 overlay hints 管線 |
| Overlay 重載 hints | `reload_area_hints` | 僅 Overlay |
| 檔案變更 | `build-changed`、`build-files-changed` | Overlay 訂閱；Manager 可訂閱列表刷新 |

### 後續 task 切分（取代錯誤拆分）

| Task | 內容 | 依賴 |
|------|------|------|
| **I002-02** | 第二 binary、BD Manager 窗口配置、Vite 入口、**dev 同啟 overlay + manager**、打包雙 exe | I002-01 |
| **I002-03** | BD 列表界面（縮略、錯誤標記、進入詳情） | I002-02 |
| **I002-04** | 詳情 + 就地編輯 + 寫回 IPC + 儲存；編輯時查看區域 catalog / `extraHints` 脈絡 | I002-03 |
| **I002-05** | 空目錄、載入／儲存失敗等狀態與文案 | I002-03, I002-04 |
| **I008-02** | Profile build schema、切換與設定 UI（**唯一**選 BD 入口） | I008-01 |

**已取消**（自 Task List 移除）：

- ~~I002-03a Build selection persistence~~ → 併入 I008-01 / I008-02
- ~~I002-03b Build 切換與重載~~ → 併入 I008-02（profile 切換載入 build）

---

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | BD 管理為 **獨立 exe + 一般視窗**，非 Overlay 子面板或設定頁區塊。 | 與穿透 overlay 交互模型分離；編輯 BD 需正常桌面操作。 |
| 2026-05-21 | 應用內 **列表 + 詳情／就地編輯** 兩界面。 | 符合瀏覽→深入→編輯流程。 |
| 2026-05-21 | **Overlay 對 build JSON 只讀**；BD Manager 負責寫 `data/build/`。 | 職責清晰；避免遊戲 overlay 誤改資料。 |
| 2026-05-21 | 雙 exe **共用同一 `data/` 路徑**（`paths.rs`）。 | 編輯即時反映到 overlay 使用的檔案。 |
| 2026-05-21 | **`npm run tauri -- dev` 同時啟動 Overlay 與 BD Manager**。 | 開發時驗證跨進程同步。 |
| 2026-05-21 | **無 active build 選擇**；Profile 綁 BD 僅在 I008-02。 | I008-01 已定 ownership；BD Manager 是資料工作台。 |
| 2026-05-21 | **無「設為當前角色 BD」**；兩 exe 獨立入口。 | 使用者明確要求。 |
| 2026-05-21 | 區域查看 **嵌在 BD 詳情編輯頁**（I003），非獨立大模組。 | 服務 override 決策工作流。 |
| 2026-05-21 | Re-review 後取消 I003 獨立 item；區域查看併入 I002-04 BD 詳情／就地編輯。 | 使用者目前不計劃設立獨立區域查詢功能，BD 編輯時能看到必要區域資訊即可。 |
| 2026-05-21 | 取消 I002-03a／I002-03b，改 I002-02～I002-05 拆分。 | 修正先前錯誤 sprint 規劃。 |

## 成果

- 最終 IA：雙 exe、BD Manager 列表／詳情編輯、Overlay 只讀、區域資訊併入 BD 詳情編輯、dev 同啟。
- ARCHITECTURE、SPRINTS、BRAINSTORM、I008-01 已同步。
- 後續實作入口：**I002-02**（shell + dev 同啟）。
