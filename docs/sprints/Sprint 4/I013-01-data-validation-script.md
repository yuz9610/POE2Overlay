# I013-01 Data validation script

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I013-01 資料驗證腳本與命令整合 |
| Parent item | I013 資料驗證 |
| Sprint | Sprint 4 |
| Status | Deferred |
| Dependencies | 無 |

## 需求

提供 **單一本機驗證命令**，在 CI／開發機檢查 `data/` 與 repo 文字慣例：JSON 可解析、UTF-8/LF/無 BOM、areas 區域名與文案、build schema／stages／gear／skillLinks／`extraHints` 指向合法區域等，降低資料擴張與 BD Manager 編輯後的 silent break。

## Scope

- 新增 Node 或 Rust 腳本（與 repo 慣例一致；可擴展既有 `scripts/check_text_conventions.mjs` 模式或獨立 `scripts/validate_data.mjs`）。
- 整合 **`npm.cmd run check:data`**（或等價名稱）；與 `check:encoding` 分工清晰（encoding 管 LF/BOM；data 管 schema／引用）。
- 至少涵蓋：
  - 所有 `data/**/*.json` parse 成功。
  - `areas.json` 區域名、priority、文案長度（合理上限 Step 4 定）。
  - `data/build/*.json`：對照 `docs/BUILD_JSON.md` schema；`stages`、`gear`、`skillLinks`；`extraHints[].name` 存在於 areas catalog（可讀 `areas.json` 或 catalog 匯出來源，與 runtime catalog 一致）。
  - 基本檔案存在性（如 `areas.json`、catalog 所需 seed 等，Step 4 定清單）。
- 失敗時非零 exit code + 可讀錯誤列表（檔案路徑 + 原因）。
- 同步 `README.md`、`docs/ARCHITECTURE.md` 開發命令表。

Non-goals：

- 不實作 passives 段落驗證（留 I004-05，依賴 I004-01 schema）。
- 不連網、不讀 Client.txt。
- 不取代 `cargo test` 或完整 clippy；不強制 CI 矩陣（可 doc 建議）。

## 驗證方式

- 故意改壞一份 build JSON 或 area 名 → `npm.cmd run check:data` 失敗並指出路徑。
- 乾淨 repo → 命令通過。
- 與 `npm.cmd run check:encoding` 可連續執行無衝突。
- `npm.cmd run build` 仍通過。

## 成功標準

- 維護者有一條命令可驗證主要資料健康度。
- 解鎖 I011 / I012 後續批次資料 task 的驗收基礎。

## 需要同步哪些文檔

- `README.md`：npm scripts。
- `docs/ARCHITECTURE.md`：驗證命令、資料檢查範圍。
- 必要時 `docs/BUILD_JSON.md`：若驗證規則需文件化約束。
- 本 task doc、`SPRINTS.md`。

## Dependencies

無硬依賴。與 I002-04 並行；若 I002-04 新增欄位，本 task 驗證規則在 Step 4 對齊 BUILD_JSON。

## 實作要點

- 复用 `scripts/text_conventions_util.mjs` 或 Rust build schema 型別（避免雙份 schema 長期漂移 — Step 4 選單一真相）。
- areas 名稱比對須與 `areas.json` **位元組一致**（ENCODING 政策）。

## 決策記錄

- Sprint 4 planning：與 I002-04 / I002-05 同 sprint 並行（I013-01 無硬依賴）。
- 2026-05-22：**Deferred**。多數 `data/` 內容預計遷移至 DB，全資料夾 `check:data` 投資報酬低；維護 build 時沿用既有 **`npm.cmd run check:build-schema`**（`scripts/check_build_schema.mjs`，schema v2 + stage gear 不變量）。待 DB 遷移路徑與驗證邊界定案後再 review 是否重開（可能縮為 build-only 或 DB 匯出校驗）。

## 成果

（未實作 — Deferred）
