import { useEffect, useMemo, useState } from "react";
import {
  dismissFlaskReminderInProfile,
  dismissGemReminderInProfile,
  getDismissedReminders,
} from "../api/tauri";
import type { CharacterInfo } from "../types";
import { getActiveReminders } from "./activeReminders";
import type { FlaskReminderConfig, GemReminderConfig, Reminder } from "./types";

const EMPTY_DISMISSED: number[] = [];

export function useReminders(
  activeProfileName: string,
  character: CharacterInfo | null,
  flaskConfigs: FlaskReminderConfig[],
  gemConfigs: GemReminderConfig[],
) {
  const [dismissedFlaskLevels, setDismissedFlaskLevels] =
    useState<number[]>(EMPTY_DISMISSED);
  const [dismissedGemSkillLevels, setDismissedGemSkillLevels] =
    useState<number[]>(EMPTY_DISMISSED);

  useEffect(() => {
    if (!activeProfileName) {
      setDismissedFlaskLevels(EMPTY_DISMISSED);
      setDismissedGemSkillLevels(EMPTY_DISMISSED);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const dismissed = await getDismissedReminders();
        if (cancelled) {
          return;
        }
        setDismissedFlaskLevels(dismissed.dismissedFlaskLevels);
        setDismissedGemSkillLevels(dismissed.dismissedGemSkillLevels);
      } catch {
        if (!cancelled) {
          setDismissedFlaskLevels(EMPTY_DISMISSED);
          setDismissedGemSkillLevels(EMPTY_DISMISSED);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProfileName]);

  const reminders = useMemo(
    () =>
      getActiveReminders(
        character,
        flaskConfigs,
        gemConfigs,
        dismissedFlaskLevels,
        dismissedGemSkillLevels,
      ),
    [
      character,
      flaskConfigs,
      gemConfigs,
      dismissedFlaskLevels,
      dismissedGemSkillLevels,
    ],
  );

  const dismissFlaskReminder = (level: number) => {
    setDismissedFlaskLevels((current) => {
      const next = [...new Set([...current, level])].sort((a, b) => a - b);
      return next;
    });
    void dismissFlaskReminderInProfile(level);
  };

  const dismissGemReminder = (skillLevel: number) => {
    setDismissedGemSkillLevels((current) => {
      const next = [...new Set([...current, skillLevel])].sort((a, b) => a - b);
      return next;
    });
    void dismissGemReminderInProfile(skillLevel);
  };

  return {
    reminders,
    dismissFlaskReminder,
    dismissGemReminder,
  } satisfies {
    reminders: Reminder[];
    dismissFlaskReminder: (level: number) => void;
    dismissGemReminder: (skillLevel: number) => void;
  };
}
