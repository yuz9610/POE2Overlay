import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnNpmSync } from "../npmProcess.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);

function runNodeScript(relativePath, scriptArgs = []) {
  const scriptPath = path.join(repoRoot, relativePath);
  const result = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd: repoRoot,
    stdio: "inherit",
    env: process.env,
  });
  process.exit(result.status ?? 1);
}

function runTauriCli(tauriArgs) {
  const result = spawnNpmSync(["exec", "--", "tauri", ...tauriArgs], {
    cwd: repoRoot,
    stdio: "inherit",
    env: process.env,
  });
  process.exit(result.status ?? 1);
}

if (args[0] === "dev") {
  runNodeScript("scripts/dev/tauri-dev-dual.mjs", args.slice(1));
} else if (args[0] === "build") {
  runNodeScript("scripts/build/tauri-build-dual.mjs", args.slice(1));
} else {
  runTauriCli(args);
}
