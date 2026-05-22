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
| I001 | 監聽狀態 | 首次啟動與日常使用時，清楚顯示 `Client.txt` 是否已設定、路徑是否有效、是否正在監聽、最後讀到什麼事件。 | Above the line | 價值高：新用戶最容易卡在 `Client.txt`、遊戲未寫日誌、overlay 沒反應。可行：已有 watcher 狀態與設定頁，可在現有基礎上補顯示與引導。 | 已可移交 sprint planning |
| I002 | BD 管理 | 獨立 **PoE2 BD Manager**（第二 exe）：瀏覽、詳情、編輯 `data/build/*.json`；與 Overlay 共用 `data/`；Overlay 對 build 只讀。 | Above the line | 價值高：維護 BD 需專用工作台，不宜塞進穿透 overlay 或設定頁。可行：已有 build 讀取 IPC；I002-01 已定 IA。 | 已移交 sprint planning |
| I003 | 區域查詢 | 原規劃為 BD 編輯時查看區域 catalog 與該 BD 的 override，輔助填 `extraHints`。最新 review 後不設獨立區域查詢 item；BD 編輯時需要的區域資訊併入 I002 BD 詳情／就地編輯。 | Rejected | 取消獨立 item：目前不計劃設立獨立區域查詢功能；BD 編輯時可在 I002 的詳情／編輯脈絡中查看必要區域資訊，避免多一條產品與 task 線。 | 若未來需要非 BD 編輯脈絡的獨立區域 catalog / search，再重新 review |
| I004 | 天賦支持 | 在 build 中描述 leveling 天賦（`passivePoints` 摘要已有；`passives[]` 未用）：第一版定案為文字步驟／關鍵節點名／等級段之一或組合，Passives 卡與 [BUILD_JSON.md](./BUILD_JSON.md) 同步更新；不做完整互動天賦樹。 | Above the line | 價值高：天賦是 BD 最大缺口。可行：第一版文字 + 等級段即可。 | 已可移交 sprint planning，需先定 schema（原 B05/06） |
| I005 | 遺漏總覽 | 嘗試總覽當前角色還漏了哪些永久獎勵、支線或重要收集項。 | Below the line | 價值有限：現階段可靠缺漏只有 collections。可行性不足：若做成大型總覽會暗示能追蹤所有任務，但資料不支持。 | 若未來有可靠任務/獎勵資料來源，再重開 |
| I006 | Act 清單 | 將劇情流程整理成 checklist，顯示每章進度與下一步。 | Rejected | 價值低：劇情流程本身線性，額外 checklist 收益不高。可行但不值得做。 | 除非遊戲流程變得非線性或玩家反饋強烈需要 |
| I007 | Build 時間線 | 另做一個時間線視圖，突出下一個等級節點、技能切換或 power spike。 | Below the line | 價值有限：既有 Build 階段顯示已覆蓋主要需求。可行，但目前不是缺口。 | 若 BD 管理 UI 完成後，玩家仍反饋需要更清楚的下一節點視圖，再重看 |
| I008 | Profile Build | 每個 `data/profile/<角色>.json` 綁定一個 `buildFile`（`""` 表示不用 BD、不讀 build JSON）；日誌換角或手動切 Profile 時自動 `load_build_info` + `reload_area_hints`。舊 `settings.buildFile` 只在 active profile 為空時由 Rust 啟動 migration 移入，遷移或忽略後清除；新角色預設空 build。BD 管理只管理 build 檔，不寫 profile 或 settings。 | Above the line | 價值高：多角色時全局 `settings.buildFile` 會錯 BD。可行：profile 已存在，擴 schema 與切換流程；ownership 已由 I008-01 定案。 | 已可移交 sprint planning，與 I002 一併設計 |
| I009 | 浮球 Hint | Overlay 最小化為 **POE 浮球**（`isCompact`）時，**每次換區**（`area-changed`）短暫彈出當前地圖 hint（至少 `areas.json` 主 hint；BD `extraHints` 是否一併顯示待實作前定案），**X 秒**後自動消失；時長與開關在**設定**可配。完整 overlay 展開時仍用區域卡，不重複 toast。無 hint 時對齊 `showWhenNoHint`。 | Above the line | 價值中高：最小化後仍能收到換區提示（取代常駐精簡 UI，見 I021）。可行：已有浮球與 `area-changed`，前端即可。 | 已可移交 sprint planning |
| I026 | 首次啟動引導 | 第一次啟動的**分步引導**（開遊戲「寫入日誌」、偵測／填 `Client.txt`、可選 BD、透明度／浮球與 I009 說明等）；完成後寫持久標記（如 `onboardingCompleted`）。**不是**日常監聽失敗排查精靈（見 I020）。 | Above the line | 價值高：新用戶 onboarding 與 I001 日常狀態顯示互補。可行：設定與 watcher 已有，加 wizard 與標記即可。 | 已可移交 sprint planning；可與 I001 一起設計 |
| I010 | Overlay 熱鍵 | 用快捷鍵快速顯示、隱藏或恢復 overlay。 | Above the line | 價值中高：玩家需要快速隱藏或恢復 overlay。可行：一般視窗熱鍵可做；遊戲焦點下生效需 global shortcut。 | 已可移交 sprint planning |
| I011 | 區域資料 | 補全 `areas.json`：ACT 後續、終局、**Boss／關鍵戰機制**一句提示、**城鎮 vs 野外** hint（含既有 `townHint`／`defaultHint`，不另開模組）。 | Above the line | 價值高：內容完整度直接影響工具價值。可行：資料維護，schema 已有。 | 已可移交 sprint planning 或資料維護清單 |
| I012 | 更多 BD | 在 `data/build/` 增加更多可選 build JSON。 | Above the line | 價值高：更多可用 BD 會擴大工具適用面。可行：現有 build JSON schema 已可承載技能與裝備內容。 | 已可移交 sprint planning 或資料維護清單 |
| I013 | 資料驗證 | 用腳本檢查 build schema、區域名、文案長度、天賦段落等資料問題。 | Above the line | 價值中高：資料變多後能降低錯誤與維護成本。可行：可用本機腳本檢查 schema、區域名、文案長度、天賦段落。 | 已可移交 sprint planning，適合在 schema 穩定後做 |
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

**技術邊界**（討論時始終成立）：僅讀 `Client.txt` + 本機 JSON／poe2db 靜態資料；不讀背包／記憶體、不做即時物價與雲同步（見 I022–I024）。

---

## Review 紀錄

| 日期 | 說明 |
|------|------|
| 2026-05-21 | 建立 brainstorm 流程：Brainstorm 僅保留 idea、review 結果與理由；sprint 排期移出本文件 |
| 2026-05-21 | 四個主方向判定為 Above the line：監聽狀態與首次設定優化、BD 管理 UI、區域搜尋整合進 BD 管理、天賦支持 |
| 2026-05-21 | 對照 review 會議待辦：補 I026（S01）、強化 I008/I009/I011/I004 描述；新增「Review 會議確認項對照」 |
| 2026-05-21 | 重新 review SPRINTS task split：I003 取消獨立 item，併入 I002 的 BD 編輯脈絡；I001、I008、I009、I010、I013、I026 收斂為單 task size；I004 保持大 scope 拆分 |
