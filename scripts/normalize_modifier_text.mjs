import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const modifiersPath = path.join(root, "data", "poe2_modifiers_tw.json");

function convertModDisplayText(text) {
  if (!text) {
    return "";
  }

  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      const added = trimmed.match(/^附加 (.+)傷害$/);
      if (added) {
        return `${added[1]}點傷`;
      }
      const increased = trimmed.match(/^增加 (.+)傷害$/);
      if (increased) {
        return `${increased[1]}inc傷`;
      }
      return line;
    })
    .join("\n");
}

const raw = fs.readFileSync(modifiersPath, "utf8").replace(/^\uFEFF/, "");
const data = JSON.parse(raw);
let changed = 0;

for (const modifier of data) {
  const next = convertModDisplayText(modifier.mod_text);
  if (next !== modifier.mod_text) {
    modifier.mod_text = next;
    changed += 1;
  }
}

fs.writeFileSync(modifiersPath, JSON.stringify(data, null, 4), "utf8");
console.log(`Updated ${changed} modifier mod_text entries.`);
