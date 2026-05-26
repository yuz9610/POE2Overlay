/**
 * Shared UI chrome strings used by all three binaries (Overlay / BD Manager /
 * Catalog Dev). Keep this list small: only generic verbs / nouns / states
 * that genuinely apply to multiple apps. App-specific strings live in the
 * binary-scoped resource files.
 */
export default {
  action: {
    save: "儲存",
    cancel: "取消",
    close: "關閉",
    confirm: "確認",
    reset: "重置",
    reload: "重新整理",
    delete: "刪除",
    edit: "編輯",
    add: "新增",
    remove: "移除",
    apply: "套用",
    open: "開啟",
    back: "返回",
    next: "下一步",
    previous: "上一步",
    done: "完成",
    skip: "略過",
    retry: "重試",
    browse: "瀏覽…",
    detect: "自動偵測",
    importLabel: "匯入",
    exportLabel: "匯出",
    copy: "複製",
    copied: "已複製",
  },
  state: {
    loading: "載入中…",
    saving: "儲存中…",
    importing: "匯入中…",
    error: "發生錯誤",
    none: "無",
    pending: "待處理",
    ready: "就緒",
    running: "執行中",
    stopped: "已停止",
    retrying: "重試中…",
  },
  language: {
    label: "語言",
    "zh-TW": "繁體中文",
    "zh-CN": "简体中文",
    en: "English",
  },
  common: {
    yes: "是",
    no: "否",
    unknown: "未知",
    optional: "可選",
    required: "必填",
    placeholder: "—",
  },
} as const;
