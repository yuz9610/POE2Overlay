export interface FlaskReminderConfig {
  level: number;
  lifeFlask: string;
  manaFlask: string;
}

export interface GemReminderConfig {
  reqLevel: number;
  skillLevel: number;
  message: string;
}

export type ReminderKind = "flask" | "gem";

export interface FlaskReminder {
  kind: "flask";
  config: FlaskReminderConfig;
}

export interface GemReminder {
  kind: "gem";
  config: GemReminderConfig;
}

export type Reminder = FlaskReminder | GemReminder;
