/** I002-01 build 狀態 taxonomy — UI 文案（BD Manager 專用）。 */
export const BUILD_STATE_LABELS = {
  noBuildsInData: "尚無 BD 檔案",
  listItemLoadFailed: "載入失敗",
  detailLoading: "載入中…",
  detailLoadFailed: "無法開啟此 BD",
  saveInProgress: "儲存中…",
  saveFailed: "儲存失敗",
  diskUpdated: "磁碟已更新",
  unsavedChanges: "未儲存變更",
  saveSuccess: "已儲存至磁碟。",
} as const;

export type BuildStateLabelId = keyof typeof BUILD_STATE_LABELS;
