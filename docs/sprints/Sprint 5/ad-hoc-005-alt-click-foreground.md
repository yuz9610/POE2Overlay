# ad-hoc-005 Alt click foreground

> **文檔目的**：Sprint 5 ad-hoc task — 調查並修復 PoE2 前台時 Overlay Alt 互動／拖拽失效。  
> **不負責**：玩家操作說明以 [USER_GUIDE.md](../../USER_GUIDE.md) 為準；全局熱鍵 IPC 以 [ARCHITECTURE.md](../../ARCHITECTURE.md) 為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-005 遊戲前台無法 Alt 互動／拖拽 |
| Parent item | —（Sprint 5 ad-hoc，無 parent item） |
| Sprint | Sprint 5 |
| Status | Deferred |
| Dependencies | 無（**Blocked on player feedback**，見下方問卷） |

## 需求

玩家 feedback：PoE2 在**前台**（全螢幕或 focus 在遊戲）時，Overlay 的 Alt 點擊、Alt+Ctrl 拖拽無效；切出遊戲到桌面後恢復正常。

## Scope

- 調查並修復 `start_alt_click_gate`（`lib.rs`）、`GetAsyncKeyState(VK_MENU)`、全局熱鍵／低層鍵盤輸入、click-through 等與遊戲前台互動相關邏輯。
- 確保遊戲前台時：玩家選定的交互方式（按住鍵和／或 toggle 熱鍵）可正常點擊 Overlay、拖拽視窗。
- **恢復 task 前需先依下方問卷分類失敗模式**（F6／換鍵／Alt／管理員等），再定 implementation。

Non-goals：

- 不改 Overlay **顯示／隱藏**熱鍵（F6）既有語意，除非 feedback 顯示需合併交互 toggle（屆時另記決策）。
- 不引入需要讀遊戲記憶體或注入的方案。
- **Deferred 期間不實作** hit-test 頂欄、keyboard hook、交互模式設定等，待 feedback 回來再排 Step 4。

## 驗證方式

- PoE2 前台：依玩家環境可復現的交互方式（Alt hold 和／或全局熱鍵 toggle）可點擊 Overlay、可拖拽。
- 未進入交互態：整窗 click-through（點擊穿透至遊戲）。
- 切換前台／後台多次後行為一致。
- Rust 變更時：`cd src-tauri; cargo clippy -- -D warnings`；`npm.cmd run build`。

## 成功標準

- 依 feedback 分類的根因，在主流 Windows 環境下可重現並修復；或明確文檔化不可修環境（如管理員遊戲 + UIPI）與 workaround。

## 需要同步哪些文檔

- 必要時 `docs/ARCHITECTURE.md`（交互／click-through gate）。
- 必要時 `docs/USER_GUIDE.md`（Alt／熱鍵／交互模式）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- **Blocked on**：下方 [Feedback 問卷](#feedback-問卷待收集) 至少 1～2 份可對照的回報（含 F6 與換鍵測試）。

## Open questions

- F6 在回報者環境是「註冊失敗」「桌面有效／遊戲無效」還是「誤以為 F6 應可點 overlay」？
- 換用其他全局熱鍵（如 F7、Ctrl+Shift+O）後，遊戲前台是否恢復？
- PoE2 是否以**管理員**啟動？Overlay 是否同權限？
- 未按 Alt 時是否**預期**整窗穿透（含頂栏）— 若確認，驗收與 scope 不再要求頂栏無 Alt 可點。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-22 | **Deferred** — 暫停 Step 4，等待更多玩家 feedback | 開發機無法穩定復現；需先區分全局熱鍵（F6／換鍵）與 Alt 穿透兩條通路是否同時失效 |
| 2026-05-22 | 調查方向暫定：全局熱鍵失敗模式分類 → 再選 keyboard hook／toggle 交互／hold 鍵修復 | F6 亦可能有回報失效；單加 F7 toggle 或 hit-test 頂栏不足以定案 |

## Feedback 問卷（待收集）

請回報者（或維護者代測）逐項填寫；可附 `logs/overlay.log`（設定頁開 **開發者模式** 後操作一次再提供）。

### 環境

| # | 問題 |
|---|------|
| E1 | Windows 版本（如 Win10 22H2 / Win11 24H2） |
| E2 | 顯示器：單屏／雙屏；Windows 顯示縮放 % |
| E3 | PoE2 顯示模式：視窗化／邊框無框／全螢幕 |
| E4 | PoE2 是否「以管理員身份執行」？Overlay 是否同樣？ |
| E5 | Overlay 版本或打包日期 |

### 全局熱鍵（F6／換鍵）

| # | 問題 | 選項／備註 |
|---|------|-----------|
| H1 | 設定 → Overlay 熱鍵：顯示 **已註冊** 還是 **衝突／未註冊**？ | |
| H2 | **桌面**有焦點時，按 F6 能否顯示／隱藏 Overlay？ | 能／不能 |
| H3 | **PoE2 前台**時，按 F6 能否顯示／隱藏 Overlay？ | 能／不能 |
| H4 | 若 H3 為不能：改為 **其他鍵**（如 F7、F8、Ctrl+Shift+O）並在設定頁儲存後，**遊戲前台**是否有效？ | 能／不能／未測 |
| H5 | PoE2 或他程式是否綁定 F6（或你使用的 overlay 熱鍵）？ | |

### Alt 互動

| # | 問題 | 選項／備註 |
|---|------|-----------|
| A1 | PoE2 前台，**按住 Alt** 再點 Overlay 卡片／⚙：能否操作？ | 能／不能 |
| A2 | PoE2 前台，**Alt+Ctrl+拖曳**：能否移動視窗／浮球？ | 能／不能 |
| A3 | **切到桌面**後，A1／A2 是否恢復正常？ | 是／否 |
| A4 | PoE2 內 Alt 是否綁定技能或其他功能？ | |

### 分類用（維護者填）

依 H1～H4、A1～A3 勾選最接近的一類：

| 類型 | 特徵 | 後續修復方向（待 Step 4 定案） |
|------|------|--------------------------------|
| **T1** | H2 能、H3 不能；換鍵 H4 能 | 鍵位衝突 → 文檔＋預設改鍵 |
| **T2** | H2 能、H3 不能；換鍵 H4 仍不能 | 全局熱鍵在遊戲前台被攔截 → keyboard hook／UIPI 提示 |
| **T3** | H2／H3 皆不能；H1 衝突 | 註冊失敗 → 衝突 UX |
| **T4** | F6 正常；僅 A1／A2 失敗 | Alt／穿透門控 → hold 鍵檢測或 toggle 交互（需 hook） |
| **T5** | F6 與 Alt 皆失敗；E4 遊戲管理員 | 可能 UIPI → 同權限或文檔 workaround |
| **T6** | 其他 | 備註 |

## 成果

（Deferred — Step 4／5 未開始）
