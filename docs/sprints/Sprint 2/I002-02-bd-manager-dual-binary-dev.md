# I002-02 BD Manager 雙 binary 與 dev 同啟

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I002 BD 管理 |
| Sprint | Sprint 2 |
| Status | In progress |
| Dependencies | I002-01 |

## 需求

I002 要建立獨立 **PoE2 BD Manager** 第二 exe，用一般桌面視窗瀏覽、查看與編輯 `data/build/*.json`；Overlay 對 build JSON 保持只讀，角色使用哪份 BD 由 I008 Profile Build 管理。

本 task 建立 BD Manager 的可啟動 shell：第二 binary、一般視窗配置、Vite / frontend 入口，以及開發時同時啟動 Overlay 與 BD Manager 的流程。完成後解鎖 I002-03 BD 列表界面。

## Scope

本 task 要做：

- 新增 BD Manager 第二 binary 與 Tauri 視窗配置。
- 新增 BD Manager frontend 入口或等價結構，呈現最小可辨識 shell。
- 調整 dev script / Tauri dev 流程，使 `npm.cmd run tauri -- dev` 可同時啟動 Overlay 與 BD Manager。
- 保持兩個 app 共用既有 Rust library 與 `data/` 路徑。
- 同步必要架構與開發命令文檔。

本 task 不做：

- 不實作 BD 列表、詳情、編輯或儲存。
- 不新增 build JSON 寫回 IPC。
- 不提供 active build 選擇或 profile build 寫入。

可能涉及的檔案：`src-tauri/src/main.rs`、`src-tauri/src/bd_manager_main.rs`、`src-tauri/tauri*.conf.json`、`src-tauri/Cargo.toml`、`src-tauri/capabilities/*`、`bd-manager.html`、`src-bd-manager/*`、`package.json`、`vite.config.ts`、`docs/ARCHITECTURE.md`、`README.md`。

## 驗證方式

- `npm.cmd run check:encoding`
- `npm.cmd run check:format`
- `npm.cmd run build`
- `cargo check --manifest-path src-tauri/Cargo.toml`
- 手動驗證 dev 同啟 Overlay 與 BD Manager。

## 成功標準

- 開發命令可啟動 Overlay 與 BD Manager。
- BD Manager 是一般可互動視窗，不使用 overlay 的透明穿透行為。
- Overlay 與 BD Manager 共用既有 `data/` 解析路徑。
- 文檔描述雙 binary 與 dev 同啟方式。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `README.md`（若開發命令或打包行為改變）
- 本 task doc
- `USER_GUIDE.md` 留待 BD Manager 有可用功能後更新。

## Dependencies

[I002-01 BD 管理資訊架構](../Sprint%201/I002-01-bd-management-ia.md) 已完成：已定案 BD Manager 為獨立第二 exe、一般視窗、列表與詳情／編輯 IA；Overlay 對 build JSON 只讀。

## 實作要點

- 優先維持 I002-01 決策：雙 exe，而不是單 binary 多 window。
- BD Manager shell 只需要可啟動、可辨識與可供後續列表頁掛載。
- 若 Tauri dev / build 配置有多種可行方案，先在執行計劃中明確提出選擇，經確認後再實作。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| YYYY-MM-DD | ... | ... |

## 成果

完成後回填：

- 主要改動
- 驗證結果
- 後續注意事項
