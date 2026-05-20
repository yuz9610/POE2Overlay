from pathlib import Path

lines = Path("src/App.tsx").read_text(encoding="utf-8").splitlines()

start = next(i for i, line in enumerate(lines) if "const readVisiblePanelKeys" in line)
end = next(i for i, line in enumerate(lines) if "const startMove = async" in line)
lines = lines[:start] + lines[end:]

out = []
skip = False
for line in lines:
    if "const dismissFlaskReminder = (level: number)" in line:
        skip = True
        continue
    if skip:
        if line.strip() == "};":
            skip = False
        continue
    out.append(line)

start = next(i for i, line in enumerate(out) if "const overlayNotifications" in line)
end = next(i for i, line in enumerate(out) if "fitPanelsToStackRef.current = fitPanelsToStack" in line)
pre = next(i for i, line in enumerate(out) if "const watcherRunning" in line)
insert = [
    "  const watcherRunning = watcherStatus.state === \"running\";",
    "  const showReminders = !settingsOpen && reminders.length > 0;",
    "  const characterAscendency = buildInfo?.character?.ascendancies.find(Boolean);",
]
out = out[:pre] + insert + out[end + 1 :]

Path("src/App.tsx").write_text("\n".join(out) + "\n", encoding="utf-8")
print("cleaned", len(out), "lines")
