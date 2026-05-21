const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta"]);

/** Map keyboard event to Tauri global-shortcut string (e.g. F6, Ctrl+Shift+A, Super+D). */
export function keyboardEventToShortcut(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) {
    return null;
  }
  if (event.key === "F10") {
    return null;
  }

  const parts: string[] = [];
  if (event.ctrlKey) {
    parts.push("Ctrl");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  if (event.shiftKey) {
    parts.push("Shift");
  }
  if (event.metaKey) {
    parts.push("Super");
  }

  let key = event.key;
  if (event.code.startsWith("Key") && event.code.length === 4) {
    key = event.code.slice(3);
  } else if (event.code.startsWith("Digit") && event.code.length === 6) {
    key = event.code.slice(5);
  } else if (key === " ") {
    key = "Space";
  } else if (key.length === 1) {
    key = key.toUpperCase();
  }

  if (!key) {
    return null;
  }

  parts.push(key);
  return parts.join("+");
}

/** User-facing label (Super → Win). */
export function formatShortcutDisplay(shortcut: string): string {
  return shortcut
    .split("+")
    .map((part) => (part === "Super" ? "Win" : part))
    .join("+");
}

export function isOverlayHotkeyConflict(
  status: { enabled: boolean; registered: boolean } | null | undefined,
): boolean {
  return Boolean(status?.enabled && !status.registered);
}
