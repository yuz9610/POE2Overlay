# Brainstorm 與 Idea Review

> **文檔目的**：本文件保存尚未排程的 idea、review 結果、above/below/rejected 理由與重開條件。  
> **不負責**：不做 sprint 排程、不保存 task 執行成果；已確認要做的 item/task 進 [SPRINTS.md](./SPRINTS.md) 與 [sprints/](./sprints/)。

> **用途**：本文件只記錄初步 idea，以及每個 idea review 後的結果與理由。  
> **不在本文件做 sprint 排期**；已確認要做的項目會在 sprint planning 文檔中重新排序與拆分。

## 運作方式

1. 任何初步想法都可以先進 **Idea Inbox**。
2. 定期 review 每個 idea，判斷它是否值得進一步規劃。
3. Review 後只在本文件記錄決策、理由與重開條件。
4. 若判定為 **Above the line**，代表「有產品價值，值得進 sprint planning 評估」，但不代表馬上實作。
5. Sprint planning 會在其他文檔中處理 sprint、依賴、順序與具體拆工。

## Review 狀態

| 狀態 | 意義 |
|------|------|
| `New` | 新想法，尚未 review |
| `Needs evidence` | 方向可能成立，但需要更多玩家反饋、資料驗證或技術驗證 |
| `Above the line` | 確認有價值，值得進 sprint planning 評估 |
| `Below the line` | 暫時不做；可能未來條件改變後重開 |
| `Rejected` | 明確不做，除非產品定位大幅改變 |
| `Done` | 已完成，保留簡短記錄 |

## Review 維度

Review 只看兩件事：

| 維度 | 問題 |
|------|------|
| 價值 | 這個 idea 對玩家或維護者是否有清楚收益，是否值得佔用產品複雜度 |
| 可行性 | 以目前資料來源、技術邊界與維護能力，是否能可靠實作 |

---

## Idea Inbox

| ID | Idea | 描述 | 狀態 | Review 結果與理由 | 重開條件 |
|----|------|------|------|--------------------|----------|
| I001 | 監聽狀態 | 首次啟動與日常使用時，清楚顯示 `Client.txt` 是否已設定、路徑是否有效、是否正在監聽、最後讀到什麼事件。 | Done | Sprint 1～2 已交付 I001-01～I001-03（含主畫面健康燈）。 | — |
| I002 | BD 管理 | 獨立 **PoE2 BD Manager**（第二 exe）：瀏覽、詳情、編輯 `data/build/*.json`；與 Overlay 共用 `data/`；Overlay 對 build 只讀。 | Done | Sprint 4 已交付 I002-01～I002-05：列表、結構化編輯、`save_build_info`、錯誤 UX。 |
| I003 | 區域查詢 | 原規劃為 BD 編輯時查看區域 catalog 與該 BD 的 override，輔助填 `extraHints`。最新 review 後不設獨立區域查詢 item；BD 編輯時需要的區域資訊併入 I002 BD 詳情／就地編輯。 | Rejected | 取消獨立 item：目前不計劃設立獨立區域查詢功能；BD 編輯時可在 I002 的詳情／編輯脈絡中查看必要區域資訊，避免多一條產品與 task 線。 | 若未來需要非 BD 編輯脈絡的獨立區域 catalog / search，再重新 review |
| I004 | 天賦支持 | 在 build 中描述 leveling 天賦（`passivePoints` 摘要已有；`passives[]` 未用）：第一版定案為文字步驟／關鍵節點名／等級段之一或組合，Passives 卡與 [BUILD_JSON.md](./BUILD_JSON.md) 同步更新；不做完整互動天賦樹。 | Above the line | 價值高：天賦是 BD 最大缺口。可行：第一版文字 + 等級段即可。 | 已可移交 sprint planning，需先定 schema（原 B05/06） |
| I005 | 遺漏總覽 | 嘗試總覽當前角色還漏了哪些永久獎勵、支線或重要收集項。 | Below the line | 價值有限：現階段可靠缺漏只有 collections。可行性不足：若做成大型總覽會暗示能追蹤所有任務，但資料不支持。 | 若未來有可靠任務/獎勵資料來源，再重開 |
| I006 | Act 清單 | 將劇情流程整理成 checklist，顯示每章進度與下一步。 | Rejected | 價值低：劇情流程本身線性，額外 checklist 收益不高。可行但不值得做。 | 除非遊戲流程變得非線性或玩家反饋強烈需要 |
| I007 | Build 時間線 | 另做一個時間線視圖，突出下一個等級節點、技能切換或 power spike。 | Below the line | 價值有限：既有 Build 階段顯示已覆蓋主要需求。可行，但目前不是缺口。 | 若 BD 管理 UI 完成後，玩家仍反饋需要更清楚的下一節點視圖，再重看 |
| I008 | Profile Build | 每個 `data/profile/<角色>.json` 綁定一個 `buildFile`（`""` 表示不用 BD、不讀 build JSON）；日誌換角或手動切 Profile 時自動 `load_build_info` + `reload_area_hints`。舊 `settings.buildFile` 只在 active profile 為空時由 Rust 啟動 migration 移入，遷移或忽略後清除；新角色預設空 build。BD 管理只管理 build 檔，不寫 profile 或 settings。 | Done | Sprint 1～2 已交付 I008-01～I008-02。 | — |
| I009 | 浮球 Hint | Overlay 最小化為 **POE 浮球**（`isCompact`）時，**每次換區**短暫彈出 hint、BD `extraHints` 與本區 **rewards**；時長與開關在設定可配。完整 overlay 展開時不重複 toast。 | Done | Sprint 3 已交付 I009-01、ad-hoc-003。 | — |
| I026 | 首次啟動引導 | 第一次啟動的**分步引導**（開遊戲「寫入日誌」、偵測／填 `Client.txt`、可選 BD、透明度／浮球與 I009 說明等）；完成後寫入 `settings.json`（**不是** `onboardingCompleted` 欄位）。**不是**日常監聽失敗排查精靈（見 I020）。 | Done | Sprint 3 已交付 I026-01。 | — |
| I010 | Overlay 熱鍵 | 用快捷鍵快速顯示、隱藏或恢復 overlay。 | Done | Sprint 2 已交付 I010-01。 | — |
| I011 | 區域資料 | 補全 areas catalog（DB）：ACT 後續、終局、Boss／關鍵戰機制提示、城鎮 vs 野外 hint。 | Above the line | 價值高：內容完整度直接影響 overlay。可行：資料維護；驗收可不依 I013-01 全量 `check:data`（見 I029）。 | 已可移交 sprint planning |
| I012 | 更多 BD | 在 `data/build/` 增加更多 build JSON；可搭配 I032 AI 入庫流程。 | Above the line | 價值高：更多 BD 擴大適用面。可行：schema v2 + BD Manager + `check:build-schema`。 | 已可移交 sprint planning |
| I013 | 資料驗證 | 原全 `data/` 驗證；**catalog 範圍已併入 I029**。 | Deferred | Sprint 4 I013-01 Deferred 且不 reopen；build 用 `check:build-schema`；catalog 清洗／校驗／diff／import 見 **I029**。 | 無（parent 保留紀錄） |
| I027 | Catalog 開發維護 UI | 獨立**第三 exe** `poe2-catalog-dev`（**不發布**）：瀏覽／編輯 **`catalog.db`**；dev `--target` 可單啟 overlay／bd-manager／catalog-dev 或全部。 | Above the line | 價值高：維護 catalog 需專用工作台。可行：共用 `CatalogStore`；DB 為 catalog 執行期 SOT。 | 已確認 2026-05-22 |
| I029 | poe2db Catalog 更新流水線 | 抓取 poe2db → **JSON 中間結果** → 清洗 → 校驗 → schema diff → **導入 DB**；半自動（報告 + 人工確認）。 | Above the line | 價值高：新赛季可重複更新本地 catalog。可行：擴展現有 `collect_poe2db_*.ps1` + I027 對照。areas 區名仍可能人工（Client.txt 對齊）。 | 已確認半自動 2026-05-22 |
| I030 | 全鏈路多語言 | UI、build、catalog、areas **全部**支援多語言；執行期 locale 須與 **Client.txt 遊戲語言**一致。 | Above the line | 價值高：簡中／英文玩家可用。可行但工作量大：catalog DB schema、areas 多 locale、Overlay i18n。 | Step 2 先 I030-01 架構決策 |
| I031 | Act／地圖通關計時 | 記錄完成各 Act、每張地圖停留時間；城鎮等重訪地圖 **累計** 時長。 | Above the line | 價值中：leveling／speedrun 自我對照。可行：`Client.txt` 換區 + areas section；Act1 完成 = **首次進入 Act2 任一 map**（I031-01 定案）。 | — |
| I032 | AI build 入庫工作流 | Prompt／工具鏈依 schema 從攻略產 build → BD Manager 瀏覽修改 → **發布**寫入 `data/build/<檔名>.json`；草稿 **`data/build/.drafts/`**。 | Above the line | 價值高：降低 BD 入庫成本；延伸 [CREATE_BUILD.md](./CREATE_BUILD.md)。可行：外部 AI + 本機校驗；不內嵌 LLM API。 | 已確認發布語意 2026-05-22 |
| I014 | 資料版本 | 顯示資料包、BD 作者、更新時間、適用 patch 或來源。 | Below the line | 價值中：長期有用，短期不是核心痛點。可行，但適合等 BD 管理與 schema 穩定後再做。 | 當資料包、BD 分享或多 patch 支持成為需求時重開 |
| I015 | BD 分享 | 匯入或匯出 build JSON，方便玩家分享 BD。 | Below the line | 價值中高：分享 BD 有用。可行性依賴穩定 schema、BD 管理 UI 與驗證工具；現在做太早。 | BD schema 穩定、已有多份可分享 BD 後重開 |
| I016 | 回城提醒 | 回城前提醒 Must collections 尚未勾選完成。 | Rejected | 價值低：收益不夠高。可行但會增加操作干擾。 | 無 |
| I017 | 抗性提醒 | 根據等級或章節提醒玩家注意抗性。 | Rejected | 價值不明：容易變成泛用 build 教練。可行性不足：資料來源與觸發時機不可靠。 | 無 |
| I018 | 收集篩選 | 在 collections 卡片中加入搜尋、未完成置頂或篩選。 | Below the line | 價值低到中：collections 查詢目前足夠。可行，但不是核心缺口。 | 若 collections 數量大到難以掃描，再重看 |
| I019 | 等級里程碑 | 依角色等級顯示通用提醒，例如某級該做什麼或留意什麼。 | Rejected | 價值低：與現有 BD 階段、藥劑、gem 提醒重疊。可行但會造成提醒過多。 | 無 |
| I020 | 排查精靈 | 日常監聽失敗時，用一步步 wizard 幫玩家排查。 | Below the line | 價值有限：監聽狀態與錯誤訊息已能覆蓋主要問題。可行，但不需要做成獨立精靈。 | 若 S01/S02 完成後仍有大量排查問題，再重看 |
| I021 | 精簡模式 | 另做一套常駐但更小的 overlay UI。 | Rejected | 價值低：會變成另一套常駐 UI。可行但不值得；由浮球換區 hint 彈出取代。 | 無 |
| I022 | 即時物價 | 接入網路 API 顯示物價、交易或市場資訊。 | Rejected | 價值可能有，但不符合本工具核心。可行性差：會引入網路依賴與長期維護風險。 | 產品定位大幅改變才重看 |
| I023 | 背包對裝 | 讀背包或記憶體，比對當前裝備與推薦裝備。 | Rejected | 價值可能有，但超出邊界。可行性不接受：目前工具不讀記憶體、不碰背包。 | 無 |
| I024 | 雲同步 | 同步 settings、profile、build 或 collections 到雲端。 | Rejected | 價值有限：目前本機使用足夠。可行性差：會帶來帳號、隱私與服務維護成本。 | 產品定位大幅改變才重看 |
| I025 | 日誌事件 | 解析死亡、任務或其他 Client.txt 事件，用於更多提示。 | Needs evidence | 價值待驗證：可能有用。可行性待驗證：尚未確認日誌格式是否穩定可靠。 | 驗證日誌格式穩定且玩家價值明確後重開 |

---

## Catalog 資料管線（2026-05-22 初版；2026-05-24 改為 6 步 + `data/stage/`）

```text
1 抓取  data/stage/fetch/        poe2db → raw HTML / staging JSON
2 清理  data/stage/clean/         normalized records + validation summary（不作 gate；只診斷）
3 生成  data/stage/catalog-dev/   候選 catalog.db（不 replace runtime）
4 對比  data/stage/diff/          候選 DB ↔ runtime data/catalog.db（DB-only diff）
5 編輯  Catalog Dev UI            就地修候選 DB（I027-04；補譯、欄位修正）
6 發布  data/stage/publish/       通過對比後 replace data/catalog.db；發布前自動備份至 data/stage/backup/

Catalog Dev UI (I027，第三 exe，不發布)  →  瀏覽（I027-03）／編輯（後續）／發布候選 DB
Build JSON (data/build/)  →  仍為獨立檔案；不由 catalog 流水線覆寫
settings / profile JSON  →  維持各模組直接讀寫
```

- **流水線命名（2026-05-24）**：抓取 → 清理 → 生成候選 DB → 對比 → 編輯 → 發布。所有中間產物統一在 `data/stage/<step>/`；舊 `data/poe2db-*/` 為 transitional path，待 task 拆分後遷移。
- **生成（原 import）**：產出 `data/stage/catalog-dev/catalog.db`，**不**自動 replace runtime；強制模式以 fallback 補齊缺 locale（ad-hoc-012）。
- **對比範圍**：只比候選 DB 與 runtime `data/catalog.db`（DB-only），不再對 normalized JSON；對比是發布唯一 gate。
- **清理**：validation 仍計算錯誤／警告，但**只供診斷顯示**，不阻擋生成或發布。
- **編輯**：在 Catalog Dev 內直接寫候選 DB（補譯 / 欄位修正）；操作寫 `data/stage/edit/edit-log.jsonl` 供審計。
- **發布**：替換 `data/catalog.db` 前自動備份舊檔至 `data/stage/backup/catalog-{ISO}.db`；emit `catalog-published` 觸發 Overlay / BD 重讀；保留最近 N 份備份。
- **JSON 角色**：抓取／清理產物，供生成 candidate DB 使用；**不是**執行期維護者手改的主文件（與現行「改 JSON 觸發 re-import」方向相反，實作 I027/I029 時須同步 [ARCHITECTURE.md](./ARCHITECTURE.md)、[CATALOG_SQLITE.md](./CATALOG_SQLITE.md)）。
- **I013-01** 原 `check:data` 全資料夾 scope **維持 Deferred 且不 reopen**；catalog 驗證 **併入 I029**（I013 parent 保留 Deferred 紀錄）；build 用 `npm run check:build-schema`。

---

## I031 計時語意（I031-01 定案 — Step 2 review 2026-05-22）

| 概念 | 定案 |
|------|------|
| **地圖計時區間** | 自 **進入** 區域 A（`[SCENE] Set Source [A]`）起，至 **進入** 下一區域 B 止 |
| **單張地圖時長** | 上述區間 wall-clock 秒數；**同一區域名重訪（如城鎮）→ 累計時間**（非分段覆蓋） |
| **Act 完成（例：Act1）** | **首次進入** catalog 中 **Act2 section 任一 map** 的時刻 = Act1 完成 |
| **Act 總時長（例：Act1）** | 自該 profile **首次進入 Act1 任一 map** 起，至 Act1 完成時刻 |
| **計時 session** | 以 **profile** 為單位 |
| **儲存** | 本機 JSON（路徑由 I031-01 task doc 定：`data/timing/` 或擴充 profile） |
| **UI v1** | 設定頁或專區顯示 Act／地圖累計；無排行榜 |

**I031-02/03** 依上表實作。Non-goals：無雲同步、無 death 分析（除非併 I025）。

---

## I032 發布語意（2026-05-22 確認）

- **發布** = 校驗通過後寫入 **`data/build/<檔名>.json`**（UTF-8 無 BOM、LF、schema v2），並在 **PoE2 BD Manager 列表**立即可見（與手動新建 build 相同）。
- 草稿目錄：**`data/build/.drafts/`**（未發布 JSON 僅在此；發布後移至 `data/build/<檔名>.json`）。

---

## Review 會議確認項對照（2026-05-21）

以下為早期 review 使用的簡稱，**Above the line** 均已對應至 Idea Inbox（sprint planning 拆工時用 I 編號）。

| 簡稱 | 決策 | Idea ID |
|------|------|---------|
| A01 區域補全（含城鎮／野外） | 要做 | I011 |
| A02 Boss／機制提示 | 要做（併 I011 資料） | I011 |
| A04 抗性提醒 | 不做 | I017 |
| A05 Season 額外合併 | 不做（無需另做） | — |
| A06 回城 Must 提醒 | 不做 | I016 |
| A07–A15 其餘區域功能 | 不做 | — |
| B01 更多 BD 檔 | 要做 | I012 |
| B02 每 profile 一 build | 要做 | I008 |
| B03 轉 stage 醒目提示 | 不做 | I007（相關但不同） |
| B04 雙套裝場景提示 | 不做 | — |
| B05/06 天賦支援 | 要做（先 schema） | I004 |
| U01 Overlay 熱鍵 | 要做 | I010 |
| U02 浮球換區 hint | 要做 | I009 |
| S01 首次啟動引導 | 要做 | I026（日常狀態見 I001） |
| 精簡常駐 UI | 不做（由 I009 取代） | I021 |
| 排查精靈 | 不做 | I020 |
| 收集篩選等 | 不做 | I018 |

**技術邊界**（討論時始終成立）：僅讀 `Client.txt` + 本機資料；不讀背包／記憶體、不做即時物價與雲同步（見 I022–I024）。**Catalog 執行期**以 `catalog.db` 為 SOT（I027/I029）；poe2db 抓取 JSON 僅作 pipeline input。**I027 第三 exe 不納入玩家發佈包**。

---

## Review 紀錄

| 日期 | 說明 |
|------|------|
| 2026-05-21 | 建立 brainstorm 流程：Brainstorm 僅保留 idea、review 結果與理由；sprint 排期移出本文件 |
| 2026-05-21 | 四個主方向判定為 Above the line：監聽狀態與首次設定優化、BD 管理 UI、區域搜尋整合進 BD 管理、天賦支持 |
| 2026-05-21 | 對照 review 會議待辦：補 I026（S01）、強化 I008/I009/I011/I004 描述；新增「Review 會議確認項對照」 |
| 2026-05-21 | 重新 review SPRINTS task split：I003 取消獨立 item，併入 I002 的 BD 編輯脈絡；I001、I008、I009、I010、I013、I026 收斂為單 task size；I004 保持大 scope 拆分 |
| 2026-05-22 | Sprint 4 收尾：I002 Done（I002-04/05）；I013-01 Deferred（`data/` 遷 DB）；見 [Sprint 4 SUMMARY](./sprints/Sprint%204/SUMMARY.md) |
| 2026-05-22 | Brainstorm 新增 **I027** Catalog Dev UI（第三 exe、寫 DB）、**I029** poe2db→JSON→DB 流水線、**I030** 全鏈路多語言、**I031** Act／地圖計時（I031-01 定義）、**I032** AI build 入庫；JSON 為抓取 input；I032 發布=寫入 `data/build/` + BD Manager 列表 |
| 2026-05-22 | **Step 2 review**：I031 定案（Act1=首次進 Act2 map；重訪 map 累計）；I013 catalog 併入 I029；I032 草稿 `.drafts/`；I027-01 含 dev `--target`（overlay／bd-manager／catalog-dev／all）；SPRINTS 新增 I027–I032 tasks |
| 2026-05-24 | I029 Catalog 流水線改為 6 步：抓取 → 清理 → 生成候選 DB → 對比 → 編輯 → 發布；所有產物收歸 `data/stage/<step>/`；清理不作 gate、對比只比 DB、發布前自動備份。Sprint 7 描述、ARCHITECTURE.md、I029-04 / I027-03 task doc 同步；後續 task（生成/對比 DB-only、編輯、發布備份）待 sprint planning 拆分 |
