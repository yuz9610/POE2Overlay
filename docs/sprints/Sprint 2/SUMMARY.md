# Sprint 2 Summary

> **文檔目的**：本文件是 Sprint 2 的收尾摘要，保存 sprint outcome、完成／移出的 task、主要決策、文檔同步與驗證結果。  
> **不負責**：不作為未來 task 的唯一來源；下一步安排以 [SPRINTS.md](../../SPRINTS.md) 的 Task List 為準。

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 2 |
| Goal | 收斂 Sprint 1 foundation，讓 profile/build ownership 落地、Client.txt 健康狀態回到主畫面可見，並建立 PoE2 BD Manager 第二 exe 基礎。 |
| Status | Done |

## Outcome summary

Sprint 2 已完成。這輪把三條核心 foundation 串起來：Overlay 端的 profile-specific build selection、Client.txt 健康狀態、BD Manager 第二 exe 與 dev/build 流程都已落地，另外補上 global overlay hotkey，讓日常使用的操作成本下降。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I002-02 BD Manager 雙 binary 與 dev 同啟 | 新增 BD Manager 第二 exe、一般視窗 shell、雙入口 Vite/Tauri dev/build 腳本、portable suite 打包。 | `check:encoding`、`check:format`、`build`、`cargo check`、`cargo clippy`、手動 dev 同啟與 portable 雙 exe 驗收通過。 |
| I008-02 Profile build schema、切換與設定 UI | `profile.buildFile` 成為唯一 active build selection；完成 legacy `settings.buildFile` migration；設定頁 Profile 區提供 BD 選擇；切 profile 會切 build 與 area hints。 | `check:encoding`、`check:format`、`build`、`cargo clippy`、migration/profile switching/no BD/missing build 手動驗收通過。 |
| I001-03 Client.txt 健康狀態指示器與診斷簡化 | Header 紅／黃／綠健康燈、紅燈開設定、`client-txt-activity` freshness、設定頁診斷降噪。 | `check:encoding`、`check:format`、`build`、紅黃綠、紅燈開設定、60s freshness 手動驗收通過。 |
| I010-01 Overlay 熱鍵 | Global shortcut 預設 F6、設定頁錄製 / 重設 / 啟用、衝突 banner、hotkey IPC/event 與文檔同步。 | `check:encoding`、`check:format`、`build`、`cargo clippy`、手動驗收通過。 |

## Incomplete / moved / blocked tasks

無 Sprint 2 task 未完成。Sprint 2 可收尾，Current Sprint 可改為「無」。

## Major decisions

- BD Manager 是獨立第二 exe，與 Overlay 分開 UI，但共用 Rust library、`data/` 與必要 IPC。
- Active build selection 屬於 profile，不屬於 BD Manager 或 global settings。
- Client.txt 綠燈依 60 秒內新 tailed log line，而不是冷啟動舊 session event。
- Overlay hotkey 採 global shortcut，預設 F6；衝突以 register failure 呈現。
- Sprint 中補強 workflow gate，明確要求 workflow 短命令 first response proposal only。

## Docs sync summary

已同步：

- `docs/ARCHITECTURE.md`
- `docs/USER_GUIDE.md`
- `README.md`
- Sprint 2 task docs
- Workflow 相關文件：`docs/PROJECT_WORKFLOW.md`、`docs/AI_AGENT_PROMPTS.md`、`.cursor/rules/workflow.mdc` 與 agent 規則入口

`BUILD_JSON.md` 未需更新，因為 Sprint 2 沒有修改 build JSON schema。

## Verification summary

Sprint task docs 記錄的驗證涵蓋：

- `npm.cmd run check:encoding`
- `npm.cmd run check:format`
- `npm.cmd run build`
- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings`
- 各 task 的手動驗收

Step 6 寫回後另跑 `npm.cmd run check:encoding` 驗證 summary 與 sprint 狀態文件編碼。

## Next sprint handoff

Ready tasks：

- `I002-03` BD 列表界面，已由 `I002-02` 解鎖。
- `I026-01` 首次啟動引導，已由 `I001-03` 與 `I008-02` 解鎖。
- `I013-01` 資料驗證腳本與命令整合，無硬依賴，且會解鎖 I011/I012/I004 後續資料工作。

下一輪可以選「BD Manager 功能延伸」或「資料驗證 foundation」作為主軸；若要支撐更多區域 / build 資料，`I013-01` 的槓桿較高。

## Process notes

Step 4 / Step 5 的 task doc 回填足夠完整，Sprint 2 summary 可以直接從 task docs 彙總；diagnostic log 清理也都有紀錄。

Workflow gate 在 Sprint 中途補強。Sprint 2 收尾後已落實 **workflow 單一真相**（`PROJECT_WORKFLOW.md` 先改、入口只保留五條摘要）：見 `PROJECT_WORKFLOW.md` § Workflow 文檔維護、`AI_AGENT_SETUP.md` 人類速查、`sprints/README.md` SUMMARY 模板。
