export type OnboardingWalkthroughTarget =
  | "app"
  | "toolbar"
  | "reminders-alerts"
  | "build-equipment"
  | "build-skills"
  | "build-passives"
  | "collection"
  | "settings-btn"
  | "floating-ball-minimize"
  | "floating-ball"
  | "floating-ball-hint";

export interface OnboardingWalkthroughStep {
  target: OnboardingWalkthroughTarget;
  title: string;
  body: string;
}

export const ONBOARDING_WALKTHROUGH_STEPS: OnboardingWalkthroughStep[] = [
  {
    target: "app",
    title: "與 Overlay 互動",
    body: "Overlay 預設會穿透點擊。**按住 Alt** 才能點擊按鈕與卡片；**按住 Alt + Ctrl** 並在視窗任意處拖曳可移動位置。",
  },
  {
    target: "toolbar",
    title: "頂部狀態列",
    body: "左側圓點為 Client.txt 連線狀態（示範為紅色：找不到日誌檔）；中間為角色名稱、職業與等級。右側可開啟智能調整高度、設定，或最小化為浮球。",
  },
  {
    target: "reminders-alerts",
    title: "提醒與錯誤提示",
    body: "嚴重問題會依序出現：**找不到 Client.txt**、**BD 缺失**，接著是藥劑／技能等提醒；部分也會以對話框提示，並可開啟設定處理。",
  },
  {
    target: "build-equipment",
    title: "裝備卡片（Equipment）",
    body: "",
  },
  {
    target: "build-skills",
    title: "技能卡片（Skills）",
    body: "",
  },
  {
    target: "build-passives",
    title: "天賦卡片（Passives）",
    body: "",
  },
  {
    target: "collection",
    title: "收集任務",
    body: "依區域獎勵整理的 Must／High／Optional 收集清單，勾選會寫入角色 Profile，換角後各自保留進度。",
  },
  {
    target: "settings-btn",
    title: "開啟設定",
    body: "請 **按住 Alt** 後點擊右上方 **齒輪** 開啟設定頁，可設定 Client.txt、Profile、BD、透明度與快捷鍵等。",
  },
  {
    target: "floating-ball-minimize",
    title: "進入浮球模式",
    body: "請 **按住 Alt** 後點擊頂欄右側 **─** 最小化按鈕，可將 Overlay 收為右下角浮球；也可按「下一步」查看示範。",
  },
  {
    target: "floating-ball",
    title: "浮球操作",
    body: "**Alt+點擊** 浮球可還原完整 Overlay；**Alt+Ctrl+拖曳** 可移動浮球位置。",
  },
  {
    target: "floating-ball-hint",
    title: "換區浮動提示",
    body: "換區時會短暫彈出區域與 BD 提示（如示範）；提示開關與顯示時長可在設定頁調整。",
  },
  {
    target: "app",
    title: "引導完成",
    body: "之後可隨時從設定再次查看各功能。按「完成」會建立設定檔並結束示範；若尚未在遊戲中開啟「寫入日誌文件」，請先到遊戲內開啟。",
  },
];

export const ONBOARDING_WALKTHROUGH_STEP_COUNT =
  ONBOARDING_WALKTHROUGH_STEPS.length;

export function onboardingStepIndex(
  target: OnboardingWalkthroughTarget,
): number {
  return ONBOARDING_WALKTHROUGH_STEPS.findIndex((step) => step.target === target);
}

export const WALKTHROUGH_REMINDERS_STEP_INDEX = onboardingStepIndex(
  "reminders-alerts",
);
export const WALKTHROUGH_FLOATING_BALL_MINIMIZE_STEP_INDEX = onboardingStepIndex(
  "floating-ball-minimize",
);
export const WALKTHROUGH_FLOATING_BALL_STEP_INDEX = onboardingStepIndex(
  "floating-ball",
);
export const WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX = onboardingStepIndex(
  "floating-ball-hint",
);

export function isWalkthroughCompactPreviewStep(stepIndex: number): boolean {
  return (
    stepIndex === WALKTHROUGH_FLOATING_BALL_STEP_INDEX ||
    stepIndex === WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX
  );
}
