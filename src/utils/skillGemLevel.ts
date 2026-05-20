import type { GemReminderConfig } from "../reminders/types";

/** Highest skill-gem level equippable at a character level (from gem_reminders.json). */
export function maxSkillGemLevelAtCharacterLevel(
  characterLevel: number,
  reminders: GemReminderConfig[],
): number {
  const eligible = reminders
    .filter((entry) => entry.reqLevel <= characterLevel)
    .sort((a, b) => b.reqLevel - a.reqLevel);
  return eligible[0]?.skillLevel ?? 1;
}
