# 文字編碼與換行規範

> **文檔目的**：本文件定義 repo 內文字檔的編碼、BOM、換行與 PowerShell 寫檔規範，避免中文資料與遊戲日誌匹配出錯。  
> **不負責**：具體 feature 開發流程請看 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)；技術模組與資料流請看 [ARCHITECTURE.md](./ARCHITECTURE.md)。

本專案含大量繁體中文（區域名、提示、資料檔）。所有**可提交到 Git 的文字檔**均遵守下表，避免亂碼與 catalog 資料、遊戲日誌對不上的問題。

## 規範摘要

| 檔案類型 | 字元編碼 | BOM | 換行 |
|----------|----------|-----|------|
| 原始碼（`.rs`、`.ts`、`.tsx`、`.js`、`.mjs`） | UTF-8 | 無 | LF |
| 設定與資料（`.json`、`.toml`、`data/**`） | UTF-8 | 無 | LF |
| 標記與樣式（`.html`、`.css`） | UTF-8 | 無 | LF |
| 文件（`.md`） | UTF-8 | 無 | LF |
| PowerShell（`.ps1`） | UTF-8 | 無 | LF |
| Windows 批次（`.bat`、`.cmd`） | UTF-8 | 無（建議） | CRLF |
| 外部：`Client.txt`（遊戲產生） | UTF-8（程式假設） | 無 | 不限 |

**禁止**：GBK、GB2312、Big5（CP950）、UTF-16、依 Windows「系統預設 ANSI」儲存含中文的專案檔。

**PowerShell 腳本**：僅支援 **PowerShell 7+**（`pwsh`），換行與其他源碼相同為 **LF**。請勿用 Windows PowerShell 5.1（`powershell.exe`）執行 `scripts/*.ps1`。各腳本頂部含 `#Requires -Version 7.0`，並 dot-source `scripts/_InitializeUtf8Console.ps1` 以設定主控台與 `Set-Content`/`Out-File` 的 UTF-8 輸出。

**中文區域名**：`data/catalog.db` areas 的繁中顯示名與 `data/areasInfo_zh-TW.json` 中的字串必須與 `Client.txt` 日誌 `[SCENE] Set Source […]` 內的名稱**位元組一致**（在 UTF-8 下即字元一致）。不要用會改寫 Unicode 或編碼的工具批量轉換。

## 機器可讀設定（倉庫內）

| 檔案 | 作用 |
|------|------|
| [`.editorconfig`](../.editorconfig) | 編輯器：charset、換行、尾隨空白 |
| [`.vscode/settings.json`](../.vscode/settings.json) | Cursor / VS Code 工作區：UTF-8、關閉自動猜測 |
| [`.gitattributes`](../.gitattributes) | Git checkout/commit 時正規化換行 |
| [`.cursor/rules/encoding.mdc`](../.cursor/rules/encoding.mdc) | Cursor Agent 固定遵守的規則 |

## 誰會遵守這些規範？

圖例：**強** = 多數情況自動套用；**部分** = 需安裝外掛或僅部分場景；**弱** = 主要靠文件／人工，不保證。

| 工具 / 環境 | 是否 honor | 說明 |
|-------------|------------|------|
| **Cursor / VS Code**（開啟本工作區） | **強** | 讀取 `.vscode/settings.json`；裝 EditorConfig 外掛後讀 `.editorconfig`（Cursor 通常已內建） |
| **Visual Studio** | **部分** | 支援 `.editorconfig`；需手動確認「以 UTF-8 儲存」 |
| **JetBrains IDE** | **強** | 內建 EditorConfig |
| **Vim / Neovim** | **部分** | 需 `editorconfig` 外掛；否則看 `fileencoding` |
| **Git** | **強**（換行） | `.gitattributes` 的 `eol=lf` / `eol=crlf` 在 commit/checkout 時生效；**不**改寫 UTF-8 與 BOM |
| **Rust 編譯器 `rustc`** | **強**（語意） | 原始碼必須為 UTF-8；非 UTF-8 會編譯失敗 |
| **`cargo` / `rustfmt` / `clippy`** | **強** | 輸出與讀取的 Rust 源碼為 UTF-8 |
| **TypeScript `tsc`** | **強**（語意） | 源碼按 UTF-8 解析 |
| **Vite / esbuild** | **強** | 打包管線預設 UTF-8 |
| **Node.js**（`fs.readFile`/`writeFile`） | **部分** | 預設 UTF-8，但**不**讀 `.editorconfig`；腳本須自己寫 `"utf8"` |
| **PowerShell 7+（`pwsh`）** | **強** | 本專案 `.ps1` 的執行環境；預設以 UTF-8 解析無 BOM 腳本 |
| **Windows PowerShell 5.1** | **不支援** | 請安裝並使用 `pwsh`（例如 `winget install Microsoft.PowerShell`） |
| **Windows 記事本** | **弱** | 不讀專案設定；另存時易選錯「ANSI」 |
| **Cursor / Copilot / 其他 AI Agent** | **部分 → 強** | **不**自動讀 `.editorconfig`；會讀 **`.cursor/rules`** 與你 @ 的 `docs/ENCODING.md`、`docs/ARCHITECTURE.md`。本倉已設 `alwaysApply: true` 的 encoding / architecture 規則；Codex 讀根目錄 **`AGENTS.md`** |
| **CI（GitHub Actions 等）** | **部分** | Git 換行正規化有效；編譯器強制 UTF-8；CI 跑 `.ps1` 時須使用 `pwsh` |
| **Tauri 執行期**（讀 JSON / 日誌） | **強**（語意） | `fs::read_to_string` 僅 UTF-8；日誌為 `from_utf8_lossy` |

### 重要限制

1. **沒有任何設定能強制「記事本」或任意 exe 遵守**——只有團隊流程與 Code Review。
2. **編譯器只保證「源碼是合法 UTF-8」**，不會替你把 GBK 檔轉成 UTF-8。
3. **AI 寫檔**時若未載入 Cursor rules，仍可能產生帶 BOM 的 `.json`；合併前用編輯器右下角編碼與本文件表格自查。
4. **`Client.txt` 不在 Git 內**，編碼由遊戲決定；本程式按 UTF-8 讀取。若區域名對不上，先比對遊戲日誌與 JSON 的實際位元組，不要先改專案編碼為 GBK。
5. **`src-tauri/gen/schemas/`** 為 Tauri build 自動生成（ACL／JSON Schema），**不提交 Git**（見 `.gitignore`）。生成器不保證 final newline；`check:encoding` 與 `format:text` 會跳過此目錄。Capability 源檔為 `src-tauri/capabilities/`。

## 日常操作

### 新建檔案

- 在 Cursor 右下角確認為 **UTF-8**（**不要**選 UTF-8 with BOM）。
- 執行 poe2db 抓取腳本時使用 `pwsh`，例如：`npm.cmd run fetch:poe2db:smoke` 或 Catalog Dev **資料管理 → 抓取**。
- poe2db catalog pipeline：`npm.cmd run fetch:poe2db:smoke` / `fetch:poe2db:full`（抓取 → `data/stage/fetch*`）；`npm.cmd run process:poe2db:smoke` / `process:poe2db`（清洗／校驗 → `data/stage/clean*`）。亦可在 Catalog Dev **Pipeline** 面板觸發。`check:encoding` 跳過 `data/stage/`。
- 提交前執行 `npm.cmd run check:encoding`，確認沒有 BOM、CRLF、缺 final newline 或 JSON 解析錯誤。

### 已有亂碼

1. 用 **Reopen with Encoding** 試 UTF-8、UTF-8 BOM、Big5（僅用於辨識舊檔，不要提交 Big5）。
2. 確認中文正常後 **Save with Encoding → UTF-8**（無 BOM）。
3. 對 `data/areasInfo_zh-TW.json` 或 `catalog.db` areas 繁中顯示名，對照遊戲日誌一行 `[SCENE] Set Source […]` 做字串比對。

### Node 腳本範例

```javascript
const raw = fs.readFileSync(path, "utf8").replace(/^\uFEFF/, "");
fs.writeFileSync(path, JSON.stringify(data, null, 4), "utf8");
```

### PowerShell 範例（pwsh 7+）

新腳本建議開頭：

```powershell
#Requires -Version 7.0

. (Join-Path $PSScriptRoot '_InitializeUtf8Console.ps1')

$ErrorActionPreference = 'Stop'
```

讀寫檔案：

```powershell
Get-Content $path -Encoding utf8
$data | Set-Content -LiteralPath $path -Encoding utf8
```

## 變更本規範

若需調整，請同時修改：

`.editorconfig`、`.vscode/settings.json`、`.gitattributes`、本文件、`.cursor/rules/encoding.mdc`。
