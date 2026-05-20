import type { Reminder } from "../types";
import { FlaskReminderView } from "./FlaskReminderView";
import { GemReminderView } from "./GemReminderView";

interface Props {
  reminder: Reminder;
  onDismissFlask: (level: number) => void;
  onDismissGem: (skillLevel: number) => void;
}

export function ReminderView({ reminder, onDismissFlask, onDismissGem }: Props) {
  switch (reminder.kind) {
    case "flask":
      return (
        <FlaskReminderView config={reminder.config} onDismiss={onDismissFlask} />
      );
    case "gem":
      return <GemReminderView config={reminder.config} onDismiss={onDismissGem} />;
    default:
      return null;
  }
}
