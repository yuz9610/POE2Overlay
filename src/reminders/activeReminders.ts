import type { CharacterInfo } from "../types";
import { maxSkillGemLevelAtCharacterLevel } from "../utils/skillGemLevel";
import type { FlaskReminderConfig, GemReminderConfig, Reminder } from "./types";

export function getActiveReminders(
  character: CharacterInfo | null,
  flaskConfigs: FlaskReminderConfig[],
  gemConfigs: GemReminderConfig[],
  dismissedFlaskLevels: number[],
  dismissedGemSkillLevels: number[],
): Reminder[] {
  if (!character) {
    return [];
  }

  const reminders: Reminder[] = [];

  const activeFlask = [...flaskConfigs]
    .filter((config) => config.level <= character.level)
    .sort((a, b) => b.level - a.level)[0];

  if (activeFlask && !dismissedFlaskLevels.includes(activeFlask.level)) {
    reminders.push({ kind: "flask", config: activeFlask });
  }

  const maxSkillLevel = maxSkillGemLevelAtCharacterLevel(
    character.level,
    gemConfigs,
  );
  const activeGem = [...gemConfigs]
    .filter((config) => config.skillLevel === maxSkillLevel)
    .sort((a, b) => b.reqLevel - a.reqLevel)[0];

  if (activeGem && !dismissedGemSkillLevels.includes(activeGem.skillLevel)) {
    reminders.push({ kind: "gem", config: activeGem });
  }

  return reminders;
}
