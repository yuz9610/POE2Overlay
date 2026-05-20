# I002-01 BD 管理資訊架構

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I002 BD 管理 |
| Sprint | Sprint 1 |
| Status | Planned |
| Dependencies | 無 |

## 需求

玩家需要在 UI 裡瀏覽、選擇、切換、重載 build，並確認目前啟用的是哪份 BD。後續還會把區域查詢整合進 BD 管理或資料查看區。因此在實作列表與切換流程前，需要先定義資訊架構與入口，避免 UI 先長出一套之後返工。

## Scope

本 task 要做：

- 定義 BD 管理入口放在哪裡。
- 定義 build 列表、摘要、目前 active build、錯誤與空狀態如何呈現。
- 定義重載操作、build watcher 狀態與區域查詢入口的關係。
- 與 I008-01 對齊 build selection ownership 的待定點。

本 task 不做：

- 不實作完整 BD 管理 UI。
- 不改 build selection 持久化。
- 不新增 area query IPC。

## 驗證方式

- 對照現有 IPC：`list_build_files`、`load_build_info`、`reload_area_hints`、`start_build_watcher`、`set_active_build_watch`。
- 確認 I002-02、I002-03a、I003-01 可以依此拆工。
- Review 是否避免與 Profile Build ownership 衝突。

## 成功標準

- I002-02 能根據此 IA 實作列表與摘要 UI。
- I002-03a 能根據此 IA 決定 build 選擇流程的入口與持久化觸發點。
- I003-01 能知道區域查詢入口要整合在哪個區塊。
- I008-01 的 migration 語意有明確對接點。

## 需要同步哪些文檔

- 若只是 IA 決策，完成本 task 文檔即可。
- 若在同 task 內新增玩家可見 UI 或設定語意，需同步 `docs/USER_GUIDE.md`。
- 若改 IPC 或資料流，需同步 `docs/ARCHITECTURE.md`。

## Dependencies

無。此 task 需要與同 sprint 的 [I008-01 Profile build 遷移語意](./I008-01-profile-build-migration-semantics.md) 在 sprint 收尾時對齊。

## 設計

初步 IA 建議：

- Settings 或主 overlay 中提供 BD 管理入口。
- BD 管理主區塊包含：
  - build list
  - active build summary
  - source / class / overview
  - reload 操作
  - errors and empty states
  - area query / data viewer entry
- Build selection 的保存位置不在此 task 決定，由 I008-01 / I002-03a 定案。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| - | - | - |

## 成果

完成後補：

- 最終 IA。
- 後續 task 的切分調整。
- 與 I008-01 對齊後的 ownership 結論。
