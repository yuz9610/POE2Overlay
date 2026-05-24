import type { AreaReward } from "../types";

/** Maps areas.json priority codes: Q=Quest must, M=Must collect, H=High, O=Optional; empty = skippable. */
export type RewardPriority = "quest" | "must" | "high" | "optional" | "normal";

export function rewardPriorityClass(priority: string): RewardPriority {
  switch (priority.trim().toUpperCase()) {
    case "Q": // Quest — must for story/quest, not collection card
      return "quest";
    case "M": // Must — tracked in collection card
      return "must";
    case "H": // High
      return "high";
    case "O": // Optional
      return "optional";
    default:
      return "normal";
  }
}

export function formatRewardLabel(label: string) {
  const trimmed = label.trim();
  if (trimmed.startsWith("【") && trimmed.endsWith("】")) {
    return trimmed;
  }
  return `【${trimmed}】`;
}

export function formatRewardText(reward: AreaReward) {
  return `${formatRewardLabel(reward.label)}${reward.text}`;
}

export function displayableRewards(rewards: AreaReward[]) {
  return rewards.filter(
    (reward) => reward.label.trim().length > 0 || reward.text.trim().length > 0,
  );
}

export function formatCollectionActLabel(section: string) {
  const trimmed = section.trim();
  const actMatch = /^ACT(\d+)$/i.exec(trimmed);
  if (actMatch) {
    return `Act${actMatch[1]}`;
  }
  return trimmed;
}

export function formatCollectionTaskText(
  area: string,
  label: string,
  text: string,
) {
  return `【${area}-${label}】${text}`;
}

export function rewardClassName(priority: string, completed = false) {
  const classes = [
    "overlay-card__reward-item",
    `overlay-card__reward-item--${rewardPriorityClass(priority)}`,
  ];
  if (completed) {
    classes.push("overlay-card__reward-item--completed");
  }
  return classes.join(" ");
}
