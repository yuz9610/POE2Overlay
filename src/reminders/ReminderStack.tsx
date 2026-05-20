import type { Reminder } from "./types";
import { ReminderView } from "./components/ReminderView";

interface Props {
  reminders: Reminder[];
  onDismissFlask: (level: number) => void;
  onDismissGem: (skillLevel: number) => void;
}

function reminderKey(reminder: Reminder) {
  switch (reminder.kind) {
    case "flask":
      return `flask-${reminder.config.level}`;
    case "gem":
      return `gem-${reminder.config.skillLevel}`;
  }
}

export function ReminderStack({ reminders, onDismissFlask, onDismissGem }: Props) {
  if (reminders.length === 0) {
    return null;
  }

  return (
    <div className="reminder-banners">
      {reminders.map((reminder) => (
        <ReminderView
          key={reminderKey(reminder)}
          reminder={reminder}
          onDismissFlask={onDismissFlask}
          onDismissGem={onDismissGem}
        />
      ))}
    </div>
  );
}
